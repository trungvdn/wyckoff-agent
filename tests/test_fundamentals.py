"""Tab Thông tin của Đầu tư giả lập: cache chỉ số cơ bản, chỉ số từ OHLCV, route `/api/stocks/{mã}/summary`."""
from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from tests.test_symbols import listing_file
from wyckoff import fundamentals as fu
from wyckoff.data.cache import cache_path, save_cache
from wyckoff.synthetic import make_wyckoff_accumulation
from wyckoff.web.app import trial_allows

ROOT = Path(__file__).resolve().parents[1]


def frame(closes: list[float], *, start: str = "2026-01-05", spread: float = 1.0) -> pd.DataFrame:
    idx = pd.bdate_range(start, periods=len(closes), name="date")
    c = pd.Series(closes, index=idx, dtype=float)
    return pd.DataFrame({"open": c, "high": c + spread, "low": c - spread, "close": c,
                         "volume": [1000.0 * (i + 1) for i in range(len(c))]}, index=idx)


def test_chi_so_tu_ohlcv():
    closes = [10.0 + i * 0.1 for i in range(100)]
    s = fu.ohlcv_stats(frame(closes))
    last = closes[-1]
    assert s["price"] == round(last, 2) and s["as_of"] == pd.bdate_range("2026-01-05", periods=100)[-1].date().isoformat()
    assert s["low_52w"] == round(closes[0] - 1, 2) and s["high_52w"] == round(last + 1, 2)
    assert s["avg_vol_20d"] == round(sum(1000 * (i + 1) for i in range(80, 100)) / 20)
    assert s["prev_close"] == round(closes[-2], 2) and s["last_volume"] == 100_000
    assert s["last_value"] == round(last * 1000 * 100_000)                   # ước tính theo giá đóng cửa
    assert s["perf_1m"] == round((last / closes[-22] - 1) * 100, 2)
    assert s["perf_3m"] == round((last / closes[-64] - 1) * 100, 2)
    # true range = max(H-L, |H-C trước|, |L-C trước|) = max(2; 1,1; 0,9) = 2
    assert s["atr"] == 2.0 and s["atr_pct"] == pytest.approx(2 / last * 100, abs=0.01)
    gap = fu.ohlcv_stats(frame([10.0] * 20 + [14.0]))          # nhảy giá: |H-C trước| = 5 lớn hơn H-L = 2
    assert gap["atr_pct"] == pytest.approx((13 * 2 + 5) / 14 / 14 * 100, abs=0.01)


def test_bien_do_52_tuan_chi_tinh_365_ngay():
    # 10 phiên đầu (đỉnh 51) cũ hơn 365 ngày so với phiên cuối nên không tính
    s = fu.ohlcv_stats(frame([50.0] * 10 + [20.0] * 300))
    assert s["high_52w"] == 21.0 and s["low_52w"] == 19.0


def test_thieu_phien_thi_khong_co_hieu_suat():
    s = fu.ohlcv_stats(frame([10.0] * 15))
    assert s["perf_1m"] is None and s["perf_3m"] is None and s["avg_vol_20d"] is None
    assert s["atr_pct"] is not None and s["atr"] == 2.0


def test_von_hoa_va_pe():
    df = frame([25.0] * 30, spread=0.5)
    fund = fu.Fundamental("HPG", 1_000_000, "Thép", 2500.0, "Q3/2026", "2026-11-27")
    s = fu.stock_summary("HPG", df, fund, "Hòa Phát", "HOSE")
    assert s["market_cap"] == 25_000 * 1_000_000 and s["pe"] == 10.0 and s["eps_ttm"] == 2500
    assert s["industry"] == "Thép" and s["exchange"] == "HOSE" and s["eps_period"] == "Q3/2026"
    lo = fu.stock_summary("HPG", df, fu.Fundamental("HPG", None, "", -300.0, "", ""))
    assert lo["pe"] is None and lo["eps_ttm"] == -300 and lo["market_cap"] is None and lo["industry"] is None
    none = fu.stock_summary("HPG", df, None)
    assert none["pe"] is None and none["eps_ttm"] is None and none["name"] is None


def test_dung_cache_tu_file_niem_yet_va_file_nhap_tay(tmp_path):
    xlsx = listing_file(tmp_path / "hose.xlsx", [("HPG", "Hòa Phát"), ("VNM", "Vinamilk")])
    manual = tmp_path / "fundamentals.csv"
    manual.write_text("symbol,industry,eps_ttm,eps_period\nhpg,Thép,2500,Q3/2026\nFPT,Công nghệ,,\n", encoding="utf-8")
    rows = fu.build_rows(fu.read_shares(xlsx), fu.read_manual(manual), date(2026, 11, 27))
    fu.write_cache(rows, tmp_path)
    got = fu.load_cache(tmp_path)
    assert set(got) == {"FPT", "HPG", "VNM"}
    assert got["HPG"] == fu.Fundamental("HPG", 100, "Thép", 2500.0, "Q3/2026", "2026-11-27")
    assert got["FPT"].shares is None and got["FPT"].eps_ttm is None and got["VNM"].industry == ""
    assert fu.load_cache(tmp_path / "khong-co") == {}


def test_file_nhap_tay_trong_repo_doc_duoc():
    assert isinstance(fu.read_manual(), dict)


def test_script_dry_run_khong_ghi(tmp_path, capsys):
    spec = importlib.util.spec_from_file_location("sync_fundamentals", ROOT / "scripts" / "sync_fundamentals.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    xlsx = listing_file(tmp_path / "hose.xlsx", [("HPG", "Hòa Phát")])
    args = ["--listing", str(xlsx), "--manual", str(tmp_path / "khong-co.csv"), "--cache-dir", str(tmp_path / "c")]
    assert script.main([*args, "--dry-run"]) == 0
    assert not (tmp_path / "c" / fu.FILE_NAME).exists() and "1 có cổ phiếu lưu hành" in capsys.readouterr().out
    assert script.main(args) == 0
    assert fu.load_cache(tmp_path / "c")["HPG"].shares == 100
    sys.modules.pop("sync_fundamentals", None)


def test_api_tom_tat_ma(tmp_path, db_url):
    cache = tmp_path / "cache"
    df = make_wyckoff_accumulation()
    save_cache(df, cache_path(cache, "HPG"))
    fu.write_cache([fu.Fundamental("HPG", 1_000_000, "Thép", 4000.0, "Q3/2026", "2026-11-27")], cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    assert c.get("/api/stocks/HPG/summary").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/stocks/hpg/summary")
    assert r.status_code == 200, r.text
    s = r.json()
    close = float(df["close"].iloc[-1])
    assert s["symbol"] == "HPG" and s["exchange"] == "HOSE" and "Hòa Phát" in s["name"] and s["industry"] == "Thép"
    assert s["price"] == round(close, 2) and s["market_cap"] == round(close * 1000) * 1_000_000
    assert s["pe"] == round(round(close * 1000) / 4000, 2)
    assert s["low_52w"] <= s["price"] <= s["high_52w"]
    assert c.get("/api/stocks/VNM/summary").status_code == 404
    assert c.get("/api/stocks/x!/summary").status_code == 422
    demo = c.get("/api/stocks/DEMO/summary").json()
    assert demo["perf_3m"] is not None
    # DEMO: vốn hóa, EPS 4 quý, P/E, P/B, ngành lấy từ báo cáo tổng hợp (financials.demo_fundamental)
    assert demo["shares"] == 200_000_000 and demo["market_cap"] > 0
    assert abs(demo["market_cap"] - demo["price"] * 1000 * 200_000_000) <= 0.01 * demo["market_cap"]
    assert demo["eps_ttm"] > 0 and demo["eps_period"] == "Q3/2026" and demo["industry"]
    assert abs(demo["pe"] - demo["price"] * 1000 / demo["eps_ttm"]) <= 0.01 * demo["pe"]
    assert demo["book_value_per_share"] > 0 and demo["pb"] is not None
    # Margin: HPG thuộc rổ VN30 (50%), DEMO thì không; chưa có ảnh chụp Bước giá thì Room ngoại trống
    assert s["margin_ratio_pct"] == 50.0 and demo["margin_ratio_pct"] == 0.0
    assert s["foreign_room"] is None and s["foreign_room_pct"] is None
    from datetime import date
    c.app.state.ticks.save_snapshots([("HPG", date(2026, 11, 27), "2026-11-27T14:45:00+07:00",
                                       {"bid": [], "offer": [], "foreign": {"buy": 1, "sell": 2, "room": 250_000}})])
    s = c.get("/api/stocks/HPG/summary").json()
    assert s["foreign_room"] == 250_000 and s["foreign_room_pct"] == 25.0 and s["foreign_room_day"] == "2026-11-27"


def test_phien_choi_thu_doc_duoc_tom_tat_ma():
    assert trial_allows("GET", "/api/stocks/HPG/summary")
    assert not trial_allows("POST", "/api/stocks/HPG/summary") and not trial_allows("GET", "/api/stocks/HPG/x")


# ------------------------------------------------------------------ FHSC qua vnstock 6 (client giả, không gọi mạng)

from wyckoff.data import fhsc_fundamentals as fh  # noqa: E402


class RateLimitedError(Exception):
    """Cùng tên lớp với vnstock.errors: được thử lại."""


class CredentialError(Exception):
    """Cùng tên lớp với vnstock.errors: dừng cả lượt."""


def ratio_frame(rows: list[tuple[int, int, float]]) -> pd.DataFrame:
    return pd.DataFrame([{"year": y, "quarter": q, "eps": e, "pe": 10.0} for y, q, e in rows])


# EPS từng quý; FHSC giả lập trả EPS riêng từng quý, screener trả EPS 4 quý
QUARTERLY = {"HPG": [(2026, 3, 700.0), (2026, 2, 600.0), (2026, 1, 500.0), (2025, 4, 400.0), (2025, 3, 300.0)],
             "FPT": [(2026, 3, 1500.0), (2026, 2, 1400.0), (2026, 1, 1300.0), (2025, 4, 1200.0)],
             "VNM": [(2026, 3, 1100.0), (2026, 2, 1000.0), (2026, 1, 900.0), (2025, 4, 800.0)],
             "SHB": [(2026, 3, 2000.0), (2026, 2, -100.0), (2026, 1, 50.0), (2025, 4, 30.0)]}


class FakeClient:
    def __init__(self, fail: dict[str, list[Exception]] | None = None):
        self.fail = fail or {}
        self.calls: list[str] = []

    def _maybe_fail(self, key: str) -> None:
        self.calls.append(key)
        if self.fail.get(key):
            raise self.fail[key].pop(0)

    def screener(self, exchange):
        self._maybe_fail(f"screener {exchange}")
        rows = {"HOSE": [("HPG", "hpg-slug", 6_000_000_000), ("FPT", "cntt", 1_400_000_000), ("VNM", "thuc-pham", None),
                         ("E1VFVN30", "etf", 1)],
                "HNX": [("SHB", "ngan-hang", 3_000_000_000)], "UPCOM": []}[exchange]
        return pd.DataFrame([{"symbol": s, "name": s, "exchange": exchange, "sector_slug": slug, "outstanding_shares": n,
                              "eps": sum(e for _, _, e in QUARTERLY[s][:4]) if s in QUARTERLY else None}
                             for s, slug, n in rows])

    def sectors(self):
        self._maybe_fail("sectors")
        return pd.DataFrame([{"sector_slug": "hpg-slug", "name": "Thép", "sector_level": 3},
                             {"sector_slug": "cntt", "name": "Công nghệ thông tin", "sector_level": 2}])

    def ratio(self, symbol):
        self._maybe_fail(f"ratio {symbol}")
        return ratio_frame(QUARTERLY[symbol])


def quiet_caller() -> fh.Caller:
    return fh.Caller(min_interval=0, backoff=0.01, sleep=lambda s: None)


def test_doc_eps_theo_quy():
    qs = fh.quarters(ratio_frame([(2025, 4, 400.0), (2026, 1, 500.0), (2026, 3, 700.0), (2026, 2, 600.0),
                                  (2026, 0, 9999.0)]))            # dòng năm (quý 0) bỏ
    assert qs[0] == (2026, 3, 700.0) and len(qs) == 4
    assert fh.eps_ttm(qs, "ttm") == (700.0, "Q3/2026")
    assert fh.eps_ttm(qs, "sum4") == (2200.0, "Q3/2026")
    gap = fh.quarters(ratio_frame([(2026, 3, 1.0), (2026, 2, 1.0), (2025, 4, 1.0), (2025, 3, 1.0)]))
    assert fh.sum_last4(gap) is None and fh.eps_ttm([], "ttm") == (None, "")


def test_chon_cach_doc_eps_bang_screener():
    samples = [(fh.quarters(ratio_frame(QUARTERLY[s])), sum(e for _, _, e in QUARTERLY[s][:4])) for s in QUARTERLY]
    assert fh.vote_mode(samples)[0] == "sum4"
    as_ttm = [(qs, qs[0][2]) for qs, _ in samples]
    assert fh.vote_mode(as_ttm)[0] == "ttm"
    assert fh.vote_mode(samples[:2])[0] is None                     # dưới 3 phiếu thì chưa chốt


def test_phan_loai_loi():
    assert fh.classify(RateLimitedError()) == "retry" and fh.classify(CredentialError()) == "fatal"
    assert fh.classify(TimeoutError()) == "retry" and fh.classify(ValueError()) == "skip"


def test_fetch_ghi_trang_thai_va_doc_lai(tmp_path, monkeypatch):
    monkeypatch.setattr(fh, "AUTO_PROBES", 3)
    state = tmp_path / "fhsc.json"
    client = FakeClient(fail={"ratio FPT": [RateLimitedError("429")]})   # bị giới hạn một lần rồi qua
    rep = fh.fetch(client, state, caller=quiet_caller())
    assert rep.universe == 4 and rep.fetched == 4 and not rep.failed and not rep.aborted
    assert rep.eps_mode == "sum4" and client.calls.count("ratio FPT") == 2
    got = fh.read_state(state)
    assert set(got) == {"FPT", "HPG", "SHB", "VNM"}                      # ETF mã dài bị bỏ
    assert got["HPG"] == {"industry": "Thép", "shares": 6_000_000_000, "exchange": "HOSE", "eps_ttm": 2200.0,
                          "eps_period": "Q3/2026"}
    assert got["SHB"]["industry"] == "ngan-hang" and got["VNM"]["shares"] is None   # thiếu tên ngành thì giữ slug

    # Chạy lại: mã còn mới bỏ qua; max_age_days=0 (--refresh) thì lấy lại
    again = FakeClient()
    rep2 = fh.fetch(again, state, caller=quiet_caller())
    assert rep2.skipped_fresh == 4 and rep2.fetched == 0 and not any(c.startswith("ratio") for c in again.calls)
    rep3 = fh.fetch(FakeClient(), state, caller=quiet_caller(), max_age_days=0, eps_mode="ttm")
    assert rep3.fetched == 4 and fh.read_state(state)["HPG"]["eps_ttm"] == 700.0


def test_fetch_loi_khoa_dung_va_giu_tien_do(tmp_path):
    state = tmp_path / "fhsc.json"
    client = FakeClient(fail={"ratio SHB": [CredentialError("thiếu FHSC_API_KEY")]})
    rep = fh.fetch(client, state, caller=quiet_caller(), eps_mode="sum4")
    assert "CredentialError" in rep.aborted
    done = {s for s, r in fh.load_state(state)["symbols"].items() if r.get("eps_ttm") is not None}
    assert done == {"FPT", "HPG"}                                       # theo thứ tự chữ cái, dừng ở SHB
    rep2 = fh.fetch(FakeClient(), state, caller=quiet_caller(), eps_mode="sum4")
    assert rep2.skipped_fresh == 2 and rep2.fetched == 2 and not rep2.aborted


def test_fetch_loi_rieng_mot_ma_chay_tiep(tmp_path):
    state = tmp_path / "fhsc.json"
    rep = fh.fetch(FakeClient(fail={"ratio HPG": [ValueError("schema lạ")]}), state, caller=quiet_caller(),
                   eps_mode="sum4")
    assert rep.failed == ["HPG"] and rep.fetched == 4
    assert fh.load_state(state)["symbols"]["HPG"]["error"].startswith("ValueError")
    rep2 = fh.fetch(FakeClient(), state, caller=quiet_caller(), eps_mode="sum4")   # mã lỗi được lấy lại
    assert rep2.fetched == 1 and fh.read_state(state)["HPG"]["eps_ttm"] == 2200.0


def test_caller_giu_khoang_cach_va_het_luot_thu():
    slept: list[float] = []
    t = [0.0]

    def sleep(s: float) -> None:
        slept.append(s)
        t[0] += s

    def limited():
        raise RateLimitedError("429")

    c = fh.Caller(min_interval=2.0, retries=2, backoff=1.0, sleep=sleep, clock=lambda: t[0])
    assert c("a", lambda: 1) == 1 and c("b", lambda: 2) == 2 and slept == [2.0]
    with pytest.raises(RateLimitedError):
        c("c", limited)
    assert c.calls == 5                                                 # 2 lần đầu, 1 lần, 2 lần thử lại


def test_uu_tien_nguon_va_pe(tmp_path):
    fetched = {"HPG": {"industry": "Thép", "shares": 5, "eps_ttm": 2000.0, "eps_period": "Q3/2026"},
               "FPT": {"industry": "CNTT", "shares": 7, "eps_ttm": -50.0, "eps_period": "Q3/2026"},
               "VNM": {"industry": "", "shares": None, "eps_ttm": None, "eps_period": ""}}
    manual = {"HPG": {"industry": "Thép xây dựng", "eps_ttm": 2500.0, "eps_period": "Q2/2026"}}
    rows = {r.symbol: r for r in fu.build_rows({"HPG": 100}, manual, date(2026, 11, 28), fetched)}
    assert rows["HPG"] == fu.Fundamental("HPG", 100, "Thép xây dựng", 2500.0, "Q2/2026", "2026-11-28")
    assert rows["FPT"] == fu.Fundamental("FPT", 7, "CNTT", -50.0, "Q3/2026", "2026-11-28")
    assert rows["VNM"].eps_ttm is None and rows["VNM"].eps_period == ""

    for sym, close in (("HPG", 25.0), ("FPT", 100.0)):
        save_cache(frame([close - 1, close]), cache_path(tmp_path, sym))
    pes = {p["symbol"]: p for p in fu.pe_rows(rows.values(), tmp_path)}
    assert set(pes) == {"FPT", "HPG"}                                   # VNM không có giá
    assert pes["HPG"]["pe"] == 10.0 and pes["HPG"]["close"] == 25.0 and pes["FPT"]["pe"] is None
    fu.write_pe(list(pes.values()), tmp_path)
    lines = (tmp_path / fu.PE_FILE_NAME).read_text(encoding="utf-8").splitlines()
    assert lines[0] == "symbol,date,close,eps_ttm,pe" and any(x.startswith("HPG,") and x.endswith(",10.0") for x in lines)
