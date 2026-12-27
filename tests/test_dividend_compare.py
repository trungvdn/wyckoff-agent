"""Cổ tức hay gửi tiết kiệm (#110, wyckoff/dividend_compare.py, docs/dividend-deposit.md)."""
from __future__ import annotations

import pandas as pd
import pytest

from tests.dividend_cache import LISTED, adjust, real_path, write_cache
from tests.test_accounts import make, new_user
from wyckoff.dividend_compare import (YEARS, CsvData, DepositRate, Dividend, ShortHistory, StaleDividends, compare_view, default_data,
                                      deposit_rate, longest_years, real_closes, simulate)
from wyckoff.indicators.ticks import tick_size

DATA = default_data()
D = pd.Timestamp
RATES = [DepositRate(D("2021-12-31"), 6.0), DepositRate(D("2022-12-31"), 8.0), DepositRate(D("2023-12-31"), 5.0, estimated=True)]


def flat(price: float, start: str = "2021-01-04", end: str = "2023-12-29") -> pd.Series:
    days = pd.bdate_range(start, end)
    return pd.Series(float(price), index=days)


def run(closes, events, *, years=1, reinvest=True, tax=False, fixed=6.0, fee=0.0):
    return simulate(closes, events, RATES, years=years, reinvest=reinvest, tax=tax, fixed_pct=fixed, fee_pct=fee)


# ------------------------------------------------------------------ bảng dữ liệu
@pytest.mark.parametrize("symbol", DATA.symbols())
def test_bang_co_tuc_hop_le(symbol):
    events = DATA.events(symbol)
    days = [e.ex_day for e in events]
    assert days == sorted(set(days)) and days[0] < max(D("2019-01-01"), D(LISTED.get(symbol, "2019-01-01")) + pd.DateOffset(months=18)) and days[-1] >= D("2026-05-01")
    for e in events:
        assert e.pay_day >= e.ex_day and e.ex_day.dayofweek < 5
        assert (e.pay_day - e.ex_day).days < (165 if e.cash else 250)         # cổ phiếu ghi ngày niêm yết bổ sung, có đợt lâu hơn tiền mặt
        assert (e.rights > 0) == (e.rights_price > 0) and e.rights < 1
        assert e.cash >= 0 and 0 <= e.stock < 1.2 and (e.cash or e.stock)
        if e.close_before is None:                                           # đã công bố, chưa tới ngày: chỉ được ở cuối bảng
            assert e is events[-1]
            continue
        step = round(tick_size(e.close_before / 1000) * 1000)
        assert e.close_before % step == 0, f"{symbol} {e.ex_day:%Y-%m-%d}: {e.close_before} không đúng bước giá"
        assert e.cash < e.close_before * 0.2
        if e.anchor:                                                         # phiên neo nằm giữa đợt liền trước và đợt này
            assert max([d for d in days if d < e.ex_day], default=D("2016-12-01")) <= e.anchor[0] < e.ex_day


def test_bang_lai_suat_va_gia_truoc_cache():
    rates = DATA.rates()
    assert [r.day.year for r in rates] == list(range(2016, 2027)) and all(3 < r.pct < 9 for r in rates)
    assert [r.day.year for r in rates if r.estimated] == [2017]
    for symbol in ("VNM", "FPT", "NTP", "DGC", "QNS", "SAS", "TNG", "VCS"):
        early = DATA.early_closes(symbol)
        assert early.index[0] <= D("2016-12-20") and early.index[-1] == D("2019-06-21") and early.index.is_unique
    assert DATA.early_closes("REE") is None


# ------------------------------------------------------------------ giá thật từ giá điều chỉnh
@pytest.mark.parametrize("symbol", DATA.symbols())
def test_dung_lai_dung_gia_that(symbol):
    events = DATA.events(symbol)
    real = real_path(events, "2019-06-24")
    cached = (adjust(real, events) * 1000).round()
    got = real_closes(cached, events)
    step = pd.concat([real, got], axis=1).max(axis=1).map(lambda p: tick_size(p / 1000) * 1000)
    assert ((got - real).abs() <= step + 5 * real / cached).all()            # một bước giá, cộng sai số hai số lẻ của giá nguồn
    before = [int(real.index.searchsorted(e.ex_day)) - 1 for e in events if real.index[0] < e.ex_day <= real.index[-1]]
    assert (got.iloc[before] == real.iloc[before]).all() and got.iloc[-1] == real.iloc[-1]


def test_nguon_dieu_chinh_kieu_khac_van_dung():
    """Nguồn giá chia sai hệ số ở một đợt cũ: giá thật vẫn đúng vì hệ số lấy từ `close_before`."""
    events = DATA.events("VNM")
    real = real_path(events, "2019-06-24")
    cached = (adjust(real, events) * 1000).round()
    cached[cached.index < D("2021-01-05")] *= 1.02
    got = real_closes(cached.round(), events)
    assert ((got / real - 1).abs() < 0.002).all()


def test_phien_neo_khi_gia_nguon_phien_truoc_ngay_chia_bi_sai():
    """Nguồn giá ghi sai đúng phiên trước ngày chia: neo vào phiên khác thì cả đoạn trước đó không bị lệch theo."""
    event = Dividend(D("2023-03-01"), D("2023-03-15"), 1000, 0, 20_000)
    real = flat(20_000)
    real[real.index >= event.ex_day] = 19_000
    cached = (adjust(real, [event]) * 1000).round()
    cached[D("2023-02-28")] *= 1.02
    old = real.index < D("2023-02-28")
    assert (real_closes(cached, [event])[old] < 19_700).all()                # neo mặc định: lệch 2%
    fixed = Dividend(event.ex_day, event.pay_day, 1000, 0, 20_000, anchor=(D("2023-02-20"), 20_000))
    assert (real_closes(cached, [fixed])[old] == 20_000).all()


def test_dot_chia_chua_co_trong_bang_thi_bao():
    events = DATA.events("FPT")
    cached = (adjust(real_path(events, "2019-06-24"), events) * 1000).round()
    with pytest.raises(StaleDividends):
        real_closes(cached, events[:-1])                                  # thiếu đợt mới nhất: giá cũ đã bị hạ theo đợt đó
    later = Dividend(D("2027-06-01"), D("2027-06-20"), 1000, 0)           # đợt đã công bố, chưa tới ngày: bỏ qua
    assert real_closes(cached, [*events, later]).equals(real_closes(cached, events))
    last = events[-1]
    blank = [*events[:-1], Dividend(last.ex_day, last.pay_day, last.cash, last.stock)]             # chưa điền giá phiên trước: suy từ giá tham chiếu
    i = int(cached.index.searchsorted(last.ex_day)) - 1
    assert abs(real_closes(cached, blank).iloc[i] - last.close_before) <= 100


# ------------------------------------------------------------------ mô phỏng, đối chiếu số tính tay
CASH = Dividend(D("2023-03-01"), D("2023-03-15"), 1000, 0, 20_000)
BOTH = Dividend(D("2023-06-01"), D("2023-06-15"), 500, 0.10, 20_000)
LATE = Dividend(D("2023-12-20"), D("2024-01-10"), 1000, 0, 20_000)


def test_rut_co_tuc():
    r = run(flat(20_000), [CASH, BOTH, LATE], reinvest=False)
    q = 1 / 20_000
    want = [q * 1000, q * 500, q * 1.1 * 1000]                             # tiền tính trên số cổ phiếu trước khi được chia thêm
    assert r["dividends"] == pytest.approx([sum(want)])
    assert r["pending"] == pytest.approx(want[2]) and r["pending_day"] == D("2024-01-10")
    assert r["stock"][-1] == pytest.approx(q * 1.1 * 20_000 + sum(want))   # tiền đang chờ về vẫn là tài sản
    assert r["price_only"] == pytest.approx(1.1) and r["bank"][-1] == pytest.approx(1.06) and r["bank"][0] == pytest.approx(1.0)


def test_tai_dau_tu_tru_phi_va_thue():
    r = run(flat(20_000), [CASH, BOTH, LATE], tax=True, fee=0.15)
    q = 1 / 1.0015 / 20_000
    a = q * 1000 * 0.95
    q2 = q + a / 1.0015 / 20_000
    b = q2 * 500 * 0.95
    q3 = q2 * 1.1 + b / 1.0015 / 20_000
    c = q3 * 1000 * 0.95
    assert r["dividends"] == pytest.approx([a + b + c]) and r["pending"] == pytest.approx(c)
    assert r["stock"][-1] == pytest.approx(q3 * 20_000 + c)
    assert r["price_only"] == pytest.approx(1.1 / 1.0015)
    assert r["stock"][0] == pytest.approx(1 / 1.0015)                      # ngay lúc mua đã mất phí


def test_mua_dung_ngay_khong_huong_quyen_thi_khong_co_co_tuc():
    closes = flat(20_000)
    start = closes.index[closes.index.searchsorted(closes.index[-1] - pd.DateOffset(years=1), side="right") - 1]
    r = run(closes, [Dividend(start, start + pd.Timedelta(days=10), 1000, 0, 20_000)])
    assert r["days"][0] == start and r["dividends"] == [0.0]


def test_ngay_khong_huong_quyen_thieu_trong_gia_thi_tinh_phien_sau():
    closes = flat(20_000).drop(D("2023-03-01"))
    assert run(closes, [CASH], reinvest=False)["dividends"] == pytest.approx([1000 / 20_000])


def test_cac_buoc_tinh_cua_tung_ky():
    """Cổ tức chốt ở kỳ này mà trả ở kỳ sau: tiền tính vào kỳ này, cổ phiếu mua thêm nằm ở kỳ sau."""
    late = Dividend(D("2022-12-20"), D("2023-01-10"), 1000, 0.10, 20_000)
    r = run(flat(20_000, "2020-01-01"), [late], years=2, tax=True, fee=0.15)
    q = 1 / 1.0015 / 20_000
    first, second = r["moves"]
    assert [m["kind"] for m in first] == ["buy", "cash", "stock"] and [m["kind"] for m in second] == ["reinvest"]
    assert first[1]["held"] == pytest.approx(q) and first[1]["amount"] == pytest.approx(q * 1000 * 0.95) and first[1]["pay_day"] == late.pay_day
    assert first[2]["shares"] == pytest.approx(q * 0.10) and second[0]["ex_day"] == late.ex_day and second[0]["day"] == D("2023-01-10")
    assert r["held_at"] == pytest.approx([q, q * 1.1, q * 1.1 + q * 950 / 1.0015 / 20_000])


def test_quyen_mua_khong_lam_mat_tien_va_khong_phai_co_tuc():
    """10 cổ phiếu được mua thêm 1 ở 10.000 khi giá 20.000: giá tham chiếu còn 19.090,9. Bán quyền rồi mua lại cổ phiếu thì tài sản
    không đổi; cổ tức và cột cổ tức cổ phiếu không tính phần này."""
    e = Dividend(D("2023-06-01"), D("2023-06-15"), 0, 0, 20_000, 0.1, 10_000)
    closes = flat(20_000)
    closes[closes.index >= e.ex_day] = 21_000 / 1.1
    r = run(closes, [e])
    assert r["stock"] == pytest.approx([1.0] * len(r["stock"])) and r["price_only"] == pytest.approx(1.0)
    assert r["dividends"] == [0.0] and r["shares"] == [1.0] and r["rights"] == [e.ex_day]
    mixed = Dividend(e.ex_day, e.pay_day, 500, 0.2, 20_000, 0.1, 10_000)      # chốt cùng ngày với cổ tức, như FTS 25/07/2022
    closes[closes.index >= e.ex_day] = mixed.reference(20_000)
    r = run(closes, [mixed])
    assert r["stock"][-1] == pytest.approx(1.0) and r["dividends"] == pytest.approx([500 / 20_000]) and r["shares"] == pytest.approx([1.2])
    assert Dividend(e.ex_day, e.pay_day, 0, 0, None, 0.1, 25_000).rights_shares(20_000) == 0          # giá mua cao hơn giá sàn: quyền không có giá trị
    late = Dividend(e.ex_day, e.pay_day, 500, 0.2, None, 0.1, 10_000)         # chưa điền giá phiên trước vẫn dựng lại được
    adjusted = closes.copy()
    adjusted[adjusted.index < e.ex_day] *= mixed.reference(20_000) / 20_000
    assert abs(real_closes(adjusted, [late]).iloc[0] - 20_000) <= 50


def test_so_nam_dai_nhat():
    last = D("2026-12-25")
    assert [longest_years(d, last) for d in (None, D("2026-06-01"), D("2025-12-25"), D("2018-04-19"), D("2016-12-26"), D("2016-12-25"))] == [0, 0, 1, 5, 5, 10]


def test_co_tuc_vao_dung_nam():
    closes = flat(20_000, "2020-01-01")
    r = run(closes, [Dividend(D("2022-12-29"), D("2023-01-20"), 1000, 0), Dividend(D("2022-12-30"), D("2023-01-20"), 200, 0)], years=3, reinvest=False)
    q = 1 / 20_000
    assert r["marks"][2] == D("2022-12-29") and r["dividends"] == pytest.approx([0, 1000 * q, 200 * q])


def test_co_phieu_duoc_chia_tung_nam():
    """Hai đợt trong một kỳ thì nhân dồn; kỳ không chia là 1.0. Không phụ thuộc tái đầu tư, và không cộng vào tiền mặt."""
    events = [Dividend(D("2021-06-01"), D("2021-06-15"), 0, 0.15), Dividend(D("2021-09-01"), D("2021-09-15"), 0, 0.10), Dividend(D("2023-03-01"), D("2023-03-15"), 0, 0.20)]
    for reinvest in (True, False):
        r = run(flat(20_000, "2020-01-01"), events, years=3, reinvest=reinvest)
        assert r["shares"] == pytest.approx([1.15 * 1.10, 1.0, 1.2]) and r["dividends"] == [0, 0, 0]
        assert r["price_only"] == pytest.approx(1.15 * 1.10 * 1.2)          # giá đứng yên thì tài sản tăng đúng bằng số cổ phiếu


def test_so_tiet_kiem():
    closes = flat(20_000, "2020-01-01")
    r = run(closes, [], years=2, fixed=None)                                # mở 29/12/2021 (6%), 29/12/2022 (8%)
    assert [b["rate"] for b in r["books"]] == [6.0, 8.0] and r["bank"][-1] == pytest.approx(1.06 * 1.08)
    assert run(closes, [], years=2, fixed=None, reinvest=False)["bank"][-1] == pytest.approx(1.14)
    assert run(closes, [], years=3, fixed=5.5)["bank"][-1] == pytest.approx(1.055 ** 3)
    assert run(closes, [], years=3, fixed=0.0)["bank"][-1] == 1.0
    assert all(b >= a for a, b in zip(r["bank"], r["bank"][1:]))
    assert deposit_rate(RATES, D("2022-01-05")).pct == 6.0                  # đầu tháng 1 dùng mức cuối tháng 12 liền trước


def test_chua_du_nam():
    with pytest.raises(ShortHistory, match="04/01/2021"):
        run(flat(20_000), [], years=3)


# ------------------------------------------------------------------ dữ liệu trả về
@pytest.mark.parametrize("symbol", DATA.symbols())
@pytest.mark.parametrize("years", YEARS)
def test_cac_so_cong_khop_nhau(symbol, years, tmp_path):
    path, = write_cache(tmp_path, [symbol])
    adjusted = (pd.read_csv(path, index_col="date", parse_dates=["date"])["close"] * 1000).round()
    if years == 10 and symbol in LISTED:
        with pytest.raises(ShortHistory):
            compare_view(symbol, adjusted, DATA, DATA, years=years, reinvest=True, tax=True, fee_pct=0.15)
        return
    for reinvest in (True, False):
        v = compare_view(symbol, adjusted, DATA, DATA, years=years, reinvest=reinvest, tax=True, fee_pct=0.15)
        assert len(v["periods"]) == years and v["periods"][-1]["to"] == v["to"] == "2026-12-25"
        assert sum(p["dividend"] for p in v["periods"]) == pytest.approx(v["stock"]["dividends"], abs=1e-10)
        assert sum(p["interest"] for p in v["periods"]) == pytest.approx(v["bank"]["interest"], abs=1e-10)
        assert v["bank"]["total"] == pytest.approx(1 + v["bank"]["interest"], abs=1e-10)
        assert v["series"]["stock"][-1] == pytest.approx(v["stock"]["total"], abs=1e-8) and v["series"]["bank"][-1] == pytest.approx(v["bank"]["total"], abs=1e-8)
        assert len({len(x) for x in v["series"].values()}) == 1 and v["series"]["days"][0] == v["from"]
        for n, p in enumerate(v["periods"]):                                # các bước tính cộng lại đúng bằng số ở bảng
            of = {kind: [m for m in p["moves"] if m["kind"] == kind] for kind in ("buy", "cash", "stock", "rights", "reinvest")}
            assert sum(map(len, of.values())) == len(p["moves"]) and len(of["buy"]) == (n == 0) and (reinvest or not of["reinvest"])
            assert [m["day"] for m in p["moves"]] == sorted(m["day"] for m in p["moves"]) and all(p["from"] < m["day"] <= p["to"] for m in p["moves"] if m["kind"] != "buy")
            assert sum(m["amount"] for m in of["cash"]) == pytest.approx(p["dividend"], abs=1e-10)
            assert all(m["held"] * m["per_share"] * 0.95 == pytest.approx(m["amount"]) for m in of["cash"])
            assert all(m["shares"] * m["price"] * 1.0015 == pytest.approx(m["amount"]) for m in of["reinvest"])
            assert p["held"][0] + sum(m["shares"] for m in p["moves"] if m["kind"] not in ("buy", "cash")) == pytest.approx(p["held"][1])
            assert p["principal"] * p["rate_pct"] / 100 == pytest.approx(p["interest"]) and (n == 0 or v["periods"][n - 1]["held"][1] == p["held"][0])
        if not reinvest:                                                    # không tái đầu tư: cổ tức chỉ cộng vào, không tự sinh lời
            assert v["stock"]["total"] - v["stock"]["price_only"] == pytest.approx(v["stock"]["dividends"], abs=1e-10)


def test_thue_chi_lam_giam_co_tuc(tmp_path):
    path, = write_cache(tmp_path, ["DPM"])
    adjusted = (pd.read_csv(path, index_col="date", parse_dates=["date"])["close"] * 1000).round()
    gross, net = (compare_view("DPM", adjusted, DATA, DATA, years=5, reinvest=False, tax=t, fee_pct=0.15) for t in (False, True))
    assert net["stock"]["dividends"] == pytest.approx(gross["stock"]["dividends"] * 0.95) and net["stock"]["price_only"] == gross["stock"]["price_only"]
    assert net["bank"] == gross["bank"]                                     # lãi tiết kiệm không chịu thuế
    with pytest.raises(ValueError):
        compare_view("DPM", adjusted, DATA, DATA, years=2, reinvest=True, tax=True, fee_pct=0.15)


def test_nguon_khac_cam_vao_duoc(tmp_path):
    """Nguồn API thật chỉ cần các hàm của DividendSource, DepositSource."""
    class Api:
        def symbols(self): return ["AAA"]
        def events(self, symbol): return [CASH]
        def early_closes(self, symbol): return None
        def rates(self): return RATES
    v = compare_view("AAA", flat(19_000), Api(), Api(), years=1, reinvest=False, tax=False, fee_pct=0.0)
    assert v["stock"]["dividends"] == pytest.approx(1000 / 20_000)          # giá phiên trước theo `close_before`, không theo giá đã điều chỉnh
    assert CsvData().symbols() == DATA.symbols()


# ------------------------------------------------------------------ route
@pytest.fixture
def site(tmp_path, db_url):
    cache = tmp_path / "gia"
    cache.mkdir()
    write_cache(cache, ["VNM", "REE", "VCB", "TPB"])
    old = pd.read_csv(cache / "VCB_1D.csv")
    old.loc[old["date"] < "2026-12-01", ["open", "high", "low", "close"]] *= 0.98          # như vừa có đợt chia mới mà bảng chưa có
    old.to_csv(cache / "VCB_1D.csv", index=False)
    return lambda **kw: make(tmp_path, db_url, cache_dir=str(cache), **kw)


def test_route(site):
    c, mailer = site(analysis_demo_only=False)
    url = "/api/stocks/{}/dividends-vs-deposit"
    assert c.get(url.format("VNM")).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")                                      # bản miễn phí xem được
    d = c.get(url.format("vnm")).json()
    assert (d["symbol"], d["years"], d["reinvest"], d["tax"], d["fixed_rate_pct"], d["fee_pct"]) == ("VNM", 5, True, True, None, 0.15)
    assert [s["symbol"] for s in d["symbols"]] == DATA.symbols() and {s["symbol"]: s["name"] for s in d["symbols"]}["VNM"] == "Vinamilk"
    assert {s["symbol"]: s["max_years"] for s in d["symbols"] if s["max_years"]} == {"VNM": 10, "REE": 10, "VCB": 10, "TPB": 5}
    assert d["rights_days"] == []
    e = c.get(url.format("REE"), params={"years": 10, "reinvest": "false", "tax": "false", "rate": 5.5}).json()
    assert not e["reinvest"] and not e["tax"] and [p["rate_pct"] for p in e["periods"]] == [5.5] * 10 and e["bank"]["total"] == pytest.approx(1.55)
    for bad in ({"years": 2}, {"rate": 21}, {"rate": -1}, {"rate": "nan"}):
        assert c.get(url.format("VNM"), params=bad).status_code == 422, bad
    r = c.get(url.format("HPG"))
    assert r.status_code == 404 and "Hiện có " + ", ".join(DATA.symbols()) in r.json()["detail"]
    assert c.get(url.format("DPM")).status_code == 404                      # có bảng cổ tức nhưng chưa có giá
    r = c.get(url.format("TPB"), params={"years": 10})
    assert r.status_code == 404 and r.json()["code"] == "dividends_short" and "19/04/2018" in r.json()["detail"]
    r = c.get(url.format("VCB"))
    assert r.status_code == 409 and r.json()["code"] == "dividends_stale"


def test_chi_mo_demo_va_choi_thu(site):
    c, mailer = site(trial_enabled=True, analysis_demo_only=True)
    url = "/api/stocks/VNM/dividends-vs-deposit"
    assert c.post("/api/trial/start", json={"name": "Lan", "confirm": True}).status_code == 200
    assert c.get(url).json()["code"] == "trial_limited"
    c.cookies.clear()
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get(url)
    assert r.status_code == 403 and r.json()["code"] == "demo_only"
