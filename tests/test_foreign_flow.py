"""Khối ngoại (#11): tách số DNSE, tải theo phiên, tổng HOSE, số ròng theo cửa sổ, route. Không gọi mạng."""
from __future__ import annotations

import http.client
import importlib.util
import json
from datetime import date, datetime
from pathlib import Path

import pytest

from wyckoff import foreign_flow as ff
from wyckoff.data import dnse_foreign as dn
from wyckoff.data.dnse_ohlc import DnseDataError
from wyckoff.data.fetcher import RateLimitError
from wyckoff.foreign_flow import ForeignDay, ForeignStore
from wyckoff.paper.calendar import TZ
from wyckoff.symbols import SymbolInfo

ROOT = Path(__file__).resolve().parents[1]
DAY = date(2026, 12, 25)
ENV = {"WYCKOFF_DNSE_MD_API_KEY": "k", "WYCKOFF_DNSE_MD_API_SECRET": "s"}


def _row(symbol="HPG", day="2026-12-25", market="STO", **kw):
    return {"marketId": market, "boardId": "G1", "symbol": symbol, "totalBuyVolume": 4_163_200, "totalSellVolume": 2_810_300,
            "totalBuyTradedAmount": 76_394_741_000, "totalSellTradedAmount": 51_576_079_800, "time": f"{day} 15:33:11.164", **kw}


class FakeClient:
    """Trả số theo `data[(mã, ngày)] = (mua, bán)`; mã trong `bad` luôn lỗi; `stop_after` lần gọi thì hết hạn mức."""

    def __init__(self, data=None, bad=(), stop_after=None):
        self.data, self.bad, self.stop_after, self.calls = data or {}, set(bad), stop_after, []

    def day(self, symbol, day, exchange):
        self.calls.append((symbol, day.isoformat()))
        if self.stop_after is not None and len(self.calls) > self.stop_after:
            raise RateLimitError("429")
        if symbol in self.bad:
            raise DnseDataError("mạng lỗi")
        buy, sell = self.data.get((symbol, day.isoformat()), (0, 0))
        return ForeignDay(symbol, day.isoformat(), exchange, buy // 10_000, sell // 10_000, buy, sell)


# ---------------------------------------------------------------- tách số của DNSE

def test_tach_dong_moi_nhat_cua_phien():
    r = dn.parse_day({"foreigners": [_row(), _row(totalBuyVolume=1)]}, "HPG", DAY, "HOSE")
    assert r == ForeignDay("HPG", "2026-12-25", "HOSE", 4_163_200, 2_810_300, 76_394_741_000, 51_576_079_800)
    assert r.buy_vnd - r.sell_vnd == 24_818_661_200


def test_khong_co_giao_dich_la_so_khong_va_san_lay_theo_nguon():
    assert dn.parse_day({"foreigners": []}, "ABC", DAY, "HOSE") == ForeignDay("ABC", "2026-12-25", "HOSE")
    assert dn.parse_day({"foreigners": [_row("SHS", market="STX")]}, "SHS", DAY, "HOSE").exchange == "HNX"


@pytest.mark.parametrize("data", [
    None, {}, {"foreigners": None}, {"foreigners": [_row("VIC")]}, {"foreigners": [_row(day="2026-12-24")]},
    {"foreigners": [_row(totalBuyTradedAmount=None)]}, {"foreigners": [_row(totalSellVolume=-1)]},
])
def test_du_lieu_sai_thi_bao_loi_khong_ghi_so(data):
    with pytest.raises(DnseDataError):
        dn.parse_day(data, "HPG", DAY, "HOSE")


def _client(answers, **kw):
    seen = []

    def send(url, headers):
        seen.append(url)
        a = answers[min(len(seen), len(answers)) - 1]
        if isinstance(a, Exception):
            raise a
        return a
    return dn.ForeignClient(environ=ENV, transport=send, sleep=lambda s: None, **kw), seen


def test_goi_mot_dong_trong_dung_ngay_viet_nam():
    c, seen = _client([(200, json.dumps({"foreigners": [_row()]}).encode())])
    assert c.day("HPG", DAY, "HOSE").buy_vnd == 76_394_741_000
    start = int(datetime(2026, 12, 25, tzinfo=TZ).timestamp())
    assert seen[0].endswith(f"/price/HPG/foreign-trading?from={start}&to={start + 86399}&limit=1")


def test_loi_mang_va_5xx_thi_thu_lai_429_va_sai_khoa_thi_dung():
    ok = (200, json.dumps({"foreigners": [_row()]}).encode())
    c, seen = _client([http.client.IncompleteRead(b""), (503, b""), ok])
    assert c.day("HPG", DAY, "HOSE").traded and len(seen) == 3
    c, seen = _client([(429, b"{}"), ok])
    with pytest.raises(RateLimitError):
        c.day("HPG", DAY, "HOSE")
    assert len(seen) == 1
    c, seen = _client([(401, b"{}"), ok])
    with pytest.raises(DnseDataError) as e:
        c.day("HPG", DAY, "HOSE")
    assert e.value.kind == "auth" and len(seen) == 1


# ---------------------------------------------------------------- phiên và danh sách mã

def test_phien_da_chot_sau_16_15():
    assert ff.last_ready_session(datetime(2026, 12, 25, 16, 14, tzinfo=TZ)) == date(2026, 12, 24)
    assert ff.last_ready_session(datetime(2026, 12, 25, 16, 15, tzinfo=TZ)) == DAY
    assert ff.last_ready_session(datetime(2026, 12, 27, 20, 0, tzinfo=TZ)) == DAY                     # Chủ nhật
    assert ff.last_ready_session(datetime(2026, 12, 25, 20, 0, tzinfo=TZ), [DAY]) == date(2026, 12, 24)   # ngày nghỉ
    assert ff.sessions_between(date(2026, 12, 24), date(2026, 12, 28)) == [date(2026, 12, 28), DAY, date(2026, 12, 24)]


def test_danh_sach_ma_moi_hose_va_ma_trong_cache_theo_san_cua_phien():
    listed = {"HPG": ("HOSE", "Hòa Phát"), "SHS": ("HOSE", "SHS"), "ACV": ("UPCOM", "ACV"), "XYZ": ("UPCOM", "XYZ")}
    infos = {"SHS": SymbolInfo("SHS", "HOSE", "SHS", old_exchange="HNX", moved_at="2026-12-28")}
    cached = ["HPG", "SHS", "ACV"]
    assert ff.universe(DAY, listed, infos, cached) == {"ACV": "UPCOM", "HPG": "HOSE", "SHS": "HNX"}
    assert ff.universe(date(2026, 12, 28), listed, infos, [])["SHS"] == "HOSE"


# ---------------------------------------------------------------- tải một phiên

@pytest.fixture
def small(monkeypatch):
    """Ngưỡng 'phiên có số' hạ xuống 1 mã để thử với vài mã."""
    monkeypatch.setattr(dn, "MIN_TRADED", 1)


HOSE3 = {"AAA": "HOSE", "BBB": "HOSE", "CCC": "HOSE"}


def test_tai_mot_phien_roi_chi_hoi_ma_con_thieu(db, small):
    store = ForeignStore(db)
    data = {("AAA", "2026-12-25"): (5_000_000_000, 1_000_000_000), ("BBB", "2026-12-25"): (0, 3_000_000_000)}
    rep = dn.sync_day(FakeClient(data, bad=["CCC"]), store, DAY, HOSE3)
    assert (rep.asked, rep.failed, rep.empty) == (3, ["CCC"], False)
    assert store.known("2026-12-25") == {"AAA", "BBB"}
    assert store.market_days() == []            # 1/3 mã lỗi: phiên chưa đủ, không hiện tổng

    again = FakeClient(data)
    dn.sync_day(again, store, DAY, HOSE3)
    assert again.calls == [("CCC", "2026-12-25")]
    assert store.market_days() == [{"day": "2026-12-25", "buy": 5_000_000_000, "sell": 4_000_000_000, "asked": 3, "failed": 0}]


def test_het_han_muc_giua_chung_thi_khong_ghi_phien_do(db, small):
    store = ForeignStore(db)
    with pytest.raises(RateLimitError):
        dn.sync_day(FakeClient({("AAA", "2026-12-25"): (1, 0)}, stop_after=1), store, DAY, HOSE3, workers=1)
    assert store.known("2026-12-25") == set() and store.version() == ("", 0)


def test_nguon_chua_co_so_thi_khong_ghi_so_khong(db):
    store = ForeignStore(db)
    rep = dn.sync_day(FakeClient(), store, DAY, HOSE3)
    assert rep.empty and store.known("2026-12-25") == set()


def test_phien_lau_nhat_bo_qua_truoc_khi_niem_yet(db):
    store = ForeignStore(db)
    for d, buy in (("2026-12-23", 0), ("2026-12-24", 0), ("2026-12-25", 7_000)):
        store.save(d, [ForeignDay("AAA", d, "HOSE", 1 if buy else 0, 0, buy, 0)], {"HOSE": (1, 0)}, "x")
    days, since = store.days("AAA", first_day="2026-12-24")
    assert [d.day for d in days] == ["2026-12-24", "2026-12-25"] and since == "2026-12-24"
    assert store.days("ZZZ") == ([], None)


# ---------------------------------------------------------------- tính số

def test_cua_so_chuoi_phien_va_phien_truoc():
    days = [(f"d{i:02}", 10, 4) for i in range(18)] + [("d18", 1, 9), ("d19", 7, 2), ("d20", 6, 5)]
    v = ff.flow_view(days)
    assert v["last"] == {"buy": 6, "sell": 5, "net": 1} and v["prev"] == {"day": "d19", "buy": 7, "sell": 2, "net": 5}
    assert v["windows"]["5"]["net"] == 6 + 6 - 8 + 5 + 1
    assert v["windows"]["20"]["net"] == 17 * 6 - 8 + 5 + 1 and v["windows"]["60"] is None
    assert v["streak"] == {"side": "buy", "sessions": 2, "net": 6, "at_least": False}


def test_chuoi_ban_rong_dut_o_phien_bang_khong_va_khong_co_so():
    assert ff.flow_view([("a", 1, 5), ("b", 2, 2), ("c", 0, 3)])["streak"] == {"side": "sell", "sessions": 1, "net": -3, "at_least": False}
    assert ff.flow_view([("a", 1, 5), ("b", 2, 2)])["streak"] is None
    assert ff.flow_view([("a", 9, 5), ("b", 3, 2)])["streak"]["at_least"] is True      # chạm phiên đầu tiên có số
    empty = ff.flow_view([])
    assert empty["available"] is False and empty["last"] is None and empty["sessions"] == []


def test_khong_noi_cua_so_va_chuoi_qua_phien_thieu_so():
    """Thiếu 21/12 thì phiên trước, 5 phiên, chuỗi phiên chỉ tính từ 22/12; biểu đồ vẫn đủ phiên đã có."""
    have = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]
    gap = ff.latest_gap(have)
    v = ff.flow_view([(d, 3, 1) for d in have], gap)
    assert gap == v["gap"] == "2026-12-21"
    assert v["streak"] == {"side": "buy", "sessions": 4, "net": 8, "at_least": True} and v["windows"]["5"] is None
    assert len(v["sessions"]) == 7
    only_last = ff.flow_view([("2026-12-23", 3, 1), ("2026-12-25", 3, 1)], ff.latest_gap(["2026-12-23", "2026-12-25"]))
    assert only_last["gap"] == "2026-12-24" and only_last["prev"] is None and only_last["last"]["net"] == 2


def test_ngay_nghi_va_cuoi_tuan_khong_phai_phien_thieu():
    assert ff.latest_gap(["2026-12-18", "2026-12-21"]) is None
    assert ff.latest_gap(["2026-12-23", "2026-12-25"], [date(2026, 12, 24)]) is None
    assert ff.latest_gap([]) is None and ff.latest_gap(["2026-12-25"]) is None


def test_toan_san_xep_ma_theo_gia_tri_rong():
    rows = [ForeignDay(s, "2026-12-25", "HOSE", 1, 1, b, x) for s, b, x in
            [("VIC", 1, 464), ("FPT", 92, 0), ("MBB", 0, 67), ("CTG", 68, 0), ("HPG", 5, 5)]] + [ForeignDay("YYY", "2026-12-25", "HOSE")]
    v = ff.market_view([{"day": "2026-12-25", "buy": 166, "sell": 536, "asked": 6, "failed": 0}], rows, {"VIC": "Vingroup"})
    assert [(r["symbol"], r["net"]) for r in v["top_sell"]] == [("VIC", -463), ("MBB", -67)] and v["top_sell"][0]["name"] == "Vingroup"
    assert [r["symbol"] for r in v["top_buy"]] == ["FPT", "CTG"]
    assert (v["buyers"], v["sellers"], v["last"]["net"], v["prev"]) == (2, 2, -370, None)


def test_demo_tat_dinh_va_tien_la_so_nguyen():
    bars = [("2026-12-24", 25.45, 1_234_567.0), ("2026-12-25", 25.5, 2_000_000.0)]
    a, b = ff.demo_days(bars), ff.demo_days(bars)
    assert a == b and all(isinstance(x, int) for d in a for x in (d.buy_volume, d.sell_vnd, d.buy_vnd))
    assert a[0].buy_vnd == a[0].buy_volume * 25_450


# ---------------------------------------------------------------- script

@pytest.fixture(scope="module")
def script():
    spec = importlib.util.spec_from_file_location("sync_foreign", ROOT / "scripts" / "sync_foreign.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.MIN_HOSE = 1         # danh sách thử chỉ có hai mã
    return module


NOW = datetime(2026, 12, 25, 16, 30, tzinfo=TZ)
LISTED = {"AAA": ("HOSE", "A"), "BBB": ("HOSE", "B")}


def _run(script, client, **kw):
    args = {"dry_run": False, "backfill": None, "workers": 1, "max_calls": 1000, "now": NOW, "client": client, "listed": LISTED}
    return script.run(**{**args, **kw})


def _some(days):
    return {("AAA", d): (3_000_000_000, 1_000_000_000) for d in days}


FIVE = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]


def test_script_tai_nam_phien_roi_lan_sau_khong_goi_lai(script, pg_env, db, small, capsys):
    client = FakeClient(_some(FIVE))
    assert _run(script, client) == 0
    assert {d for _, d in client.calls} == set(FIVE) and len(client.calls) == 10
    assert "ròng 2,0 tỷ đồng" in capsys.readouterr().out
    again = FakeClient(_some(FIVE))
    assert _run(script, again) == 0
    assert again.calls == [] and "Đã đủ số" in capsys.readouterr().out
    assert [d["day"] for d in ForeignStore(db).market_days()] == FIVE


def test_script_dry_run_khong_dung_database(script, monkeypatch, small, capsys):
    import wyckoff.web.store as ws
    monkeypatch.setattr(ws, "database", lambda s: pytest.fail("dry-run không được mở database"))
    client = FakeClient(_some(FIVE))
    assert _run(script, client, dry_run=True, backfill=date(2026, 12, 21)) == 0
    assert {d for _, d in client.calls} == {"2026-12-25"}
    assert "chưa ghi gì" in capsys.readouterr().out


def test_script_dung_o_gioi_han_va_khi_het_han_muc(script, pg_env, db, small, capsys):
    assert _run(script, FakeClient(_some(FIVE)), max_calls=4) == 0
    assert "Chạy lại để tải tiếp từ phiên 23/12/2026" in capsys.readouterr().out
    assert [d["day"] for d in ForeignStore(db).market_days()] == FIVE[3:]
    assert _run(script, FakeClient(_some(FIVE), stop_after=3)) == 0         # xong 23/12, hết hạn mức ở 22/12; phiên mới nhất đã có
    assert [d["day"] for d in ForeignStore(db).market_days()] == FIVE[2:]


def test_script_bao_loi_khi_phien_moi_nhat_chua_du_so(script, pg_env, small):
    assert _run(script, FakeClient(_some(FIVE), stop_after=1)) == 1          # hết hạn mức ngay ở phiên mới nhất
    assert _run(script, FakeClient(_some(FIVE), bad=["BBB"])) == 1           # một nửa số mã lỗi
    assert _run(script, FakeClient(_some(FIVE))) == 0                        # lượt sau hỏi lại đúng mã lỗi


def test_script_bao_loi_khi_nguon_chua_co_so_phien_moi_nhat(script, pg_env, small, capsys):
    assert _run(script, FakeClient(_some(FIVE[:4]))) == 1
    assert "nguồn chưa có số" in capsys.readouterr().out


def test_script_danh_sach_ma_thieu_thi_bao_loi(script, monkeypatch, pg_env, small, capsys):
    monkeypatch.setattr(script, "MIN_HOSE", 300)
    client = FakeClient(_some(FIVE))
    assert _run(script, client) == 1 and _run(script, client, listed={}) == 1
    assert client.calls == [] and "danh sách thiếu" in capsys.readouterr().err


def test_script_hoi_lai_mot_phien_thi_ghi_de(script, pg_env, db, small, capsys):
    """Số 0 đã ghi vì nguồn chậm thì `--refresh` sửa được; mã lỗi lúc hỏi lại giữ số cũ và phiên vẫn đủ."""
    store = ForeignStore(db)
    assert _run(script, FakeClient(_some(FIVE))) == 0
    client = FakeClient({("AAA", "2026-12-24"): (8_000_000_000, 0)}, bad=["BBB"])
    _run(script, client, refresh=date(2026, 12, 24))
    assert {d for _, d in client.calls} == {"2026-12-24"} and len(client.calls) == 2
    day = next(d for d in store.market_days() if d["day"] == "2026-12-24")
    assert (day["buy"], day["sell"], day["failed"]) == (8_000_000_000, 0, 0)
    capsys.readouterr()
    assert _run(script, client, refresh=date(2026, 12, 26)) == 1        # thứ Bảy
    assert _run(script, client, refresh=date(2026, 12, 28)) == 1        # chưa tới


# ---------------------------------------------------------------- route

def _bars(path, start="2026-12-23"):
    import pandas as pd
    pd.DataFrame([{"date": d, "open": 10, "high": 10.2, "low": 9.9, "close": 10, "volume": 1e6}
                  for d in ("2026-12-23", "2026-12-24", "2026-12-25") if d >= start]).to_csv(path, index=False)


@pytest.fixture
def client(tmp_path, pg_env, db):
    from fastapi.testclient import TestClient

    from wyckoff.data.cache import cache_path
    from wyckoff.web.app import create_app
    from wyckoff.web.store import Settings
    cache = tmp_path / "cache"
    cache.mkdir()
    for sym, start in (("AAA", "2026-12-23"), ("NEW", "2026-12-25"), ("VNINDEX", "2026-12-23")):
        _bars(cache_path(cache, sym), start)
    return TestClient(create_app(Settings(cache_dir=cache, out_dir=tmp_path / "out", offline=True, no_llm=True)))


def test_route_toan_san_cap_nhat_sau_lan_dong_bo(client, db):
    r = client.get("/api/market/foreign").json()
    assert r["available"] is False and r["top_buy"] == []
    store = ForeignStore(db)
    store.save("2026-12-24", [ForeignDay("AAA", "2026-12-24", "HOSE", 1, 0, 9_000_000_000, 0)], {"HOSE": (1, 0)}, "t1")
    assert client.get("/api/market/foreign").json()["last"]["net"] == 9_000_000_000
    store.save("2026-12-25", [ForeignDay("AAA", "2026-12-25", "HOSE", 0, 1, 0, 4_000_000_000)], {"HOSE": (1, 0)}, "t2")
    r = client.get("/api/market/foreign").json()
    assert (r["session_day"], r["last"]["net"], r["prev"]["net"]) == ("2026-12-25", -4_000_000_000, 9_000_000_000)
    assert r["top_sell"][0]["symbol"] == "AAA"


def test_route_tung_ma(client, db):
    store = ForeignStore(db)
    for d in ("2026-12-24", "2026-12-25"):
        store.save(d, [ForeignDay(s, d, "HOSE", 1, 0, 2_000, 0) for s in ("AAA", "NEW")], {"HOSE": (2, 0)}, d)
    r = client.get("/api/stocks/aaa/foreign").json()
    assert (r["symbol"], r["since"], r["streak"]["sessions"], r["synthetic"]) == ("AAA", "2026-12-24", 2, False)
    assert client.get("/api/stocks/NEW/foreign").json()["since"] == "2026-12-25"      # phiên trước ngày niêm yết bị bỏ
    demo = client.get("/api/stocks/DEMO/foreign").json()
    assert demo["synthetic"] and len(demo["sessions"]) == 60 and demo["windows"]["60"] is not None
    assert client.get("/api/stocks/VNINDEX/foreign").status_code == 404
    assert client.get("/api/stocks/ZZZ/foreign").status_code == 404


def test_route_khoa_khi_chua_dang_nhap_va_ngoai_choi_thu():
    from wyckoff.web.app import TRIAL_READ, is_public_path
    assert not is_public_path("/api/market/foreign") and not is_public_path("/api/stocks/HPG/foreign")
    assert "/api/market/foreign" not in TRIAL_READ
