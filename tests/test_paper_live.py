"""Khớp lệnh Đầu tư giả lập trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên).

Không gọi mạng: tick và nến phút giả. Kiểm tra luật khớp theo tick, không look-ahead, ghi sổ từng lần khớp, hủy giữa phiên
đóng lệnh ngay, phần hở được bù bằng nến phút, job sau phiên chỉ khớp phần sau `live_until`."""
from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta

import pytest

from tests.test_paper_api import client, demo_ref
from tests.test_paper_store import CFG, DAY, at, bars
from wyckoff.paper.calendar import load_holidays
from wyckoff.paper.live import LeaderLock, LiveMark, LiveMatcher, LiveOrder, PaperLive
from wyckoff.paper.matching import Fill
from wyckoff.paper.rules import buy_lock_vnd
from wyckoff.paper.store import Balance, FillRow, OrderRejected, PaperStore, Position
from wyckoff.realtime import Candle, Info, Trade
from wyckoff.symbols import SymbolInfo
from wyckoff.web.paper_routes import _order_dicts, price_state, summary


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def order(side="buy", limit=27.0, remaining=2_000, since=None, floor=25.2, ceiling=28.95, oid=1) -> LiveOrder:
    return LiveOrder(oid, "HPG", side, limit, remaining, since or at(DAY, 10, 0), floor, ceiling)


def ticks(m: LiveMatcher, *rows, low=None, high=None):
    """rows: (giây sau 10:00, giá, KL cổ phiếu); tổng KL tăng dần để không bị lọc lặp."""
    out, vol = [], m._volume.get("HPG", 0.0)
    for sec, price, qty in rows:
        vol += qty
        out += m.on_trade("HPG", price, qty, at(DAY, 10, 0) + timedelta(seconds=sec), volume=vol, low=low, high=high)
    return [(f.fill.price_k, f.fill.quantity) for f in out]


# ------------------------------------------------------------------ luật khớp theo tick


def test_lenh_mua_chu_dong_khop_o_gia_thi_truong_roi_nam_cho_o_gia_dat():
    m = LiveMatcher(CFG)
    m.sync([order()])
    assert ticks(m, (1, 26.9, 5_000)) == [(26.9, 500)]               # P ≤ giá đặt từ đầu: khớp ở P, 10% KL
    assert ticks(m, (2, 27.2, 9_000), (3, 26.95, 3_000)) == [(27.0, 300)]   # đã gặp giá kém: nằm chờ, khớp ở giá đặt
    assert ticks(m, (4, 27.0, 4_000)) == [(27.0, 200)]               # chạm đúng giá đặt: một nửa hạn mức


def test_khong_xet_tick_truoc_luc_vao_so_va_tick_lap():
    m = LiveMatcher(CFG)
    m.sync([order(since=at(DAY, 10, 0, 30))])
    assert ticks(m, (10, 26.5, 50_000)) == []                         # trước lúc đặt lệnh: không look-ahead
    fills = m.on_trade("HPG", 26.5, 5_000, at(DAY, 10, 1), volume=200_000)
    assert [(f.fill.price_k, f.fill.quantity) for f in fills] == [(26.5, 500)]
    assert m.on_trade("HPG", 26.5, 5_000, at(DAY, 10, 1, 5), volume=200_000) == []   # tổng KL không tăng: message lặp


def test_tick_nho_cong_don_toi_du_lo_va_khong_vuot_khoi_luong():
    m = LiveMatcher(CFG)
    m.sync([order(remaining=100)])
    assert ticks(m, (1, 26.9, 400), (2, 26.9, 400)) == []             # 40 + 40 cổ phiếu chưa đủ lô
    assert ticks(m, (3, 26.9, 400)) == [(26.9, 100)]
    assert ticks(m, (4, 26.9, 90_000)) == [] and m.orders[1].remaining == 0


def test_tran_khong_con_ben_ban_thi_lenh_mua_khong_khop():
    m = LiveMatcher(CFG)
    m.sync([order(limit=28.95)])
    assert ticks(m, (1, 28.95, 9_000), low=28.95) == []               # cả ngày chỉ ở trần
    assert ticks(m, (2, 28.95, 9_000), low=28.5) == [(28.95, 900)]


def test_lenh_ban_doi_xung():
    m = LiveMatcher(CFG)
    m.sync([order(side="sell", limit=27.5)])
    assert ticks(m, (1, 27.3, 9_000), (2, 27.6, 4_000), (3, 27.5, 2_000)) == [(27.5, 400), (27.5, 100)]


# ------------------------------------------------------------------ ghi sổ, hủy, job sau phiên


def test_ghi_khop_trong_phien_va_du_khoi_luong_thi_dong_lenh(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 50))
    mid = store.apply_live(o.id, [Fill(at(DAY, 10, 0, 5), 26.9, 600)], at(DAY, 10, 0, 6))
    assert (mid.status, mid.filled, mid.live_until) == ("pending", 600, "2026-11-23T10:00:05+07:00")
    assert store.balance(at(DAY, 10, 1)).locked == buy_lock_vnd("LO", 27.0, 400, 0, CFG)
    done = store.apply_live(o.id, [Fill(at(DAY, 10, 2), 27.0, 700)], at(DAY, 10, 2, 1))   # vượt phần còn lại: cắt
    assert (done.status, done.filled) == ("filled", 1_000)
    assert [f.quantity for f in store.fills()] == [600, 400]
    assert store.apply_live(o.id, [Fill(at(DAY, 10, 3), 27.0, 100)], at(DAY, 10, 3)) is None    # đã đóng: bỏ qua


def test_huy_khi_dang_khop_truc_tiep_dong_lenh_ngay(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 50))
    store.apply_live(o.id, [Fill(at(DAY, 10, 0), 26.9, 300)], at(DAY, 10, 0, 1))
    done = store.cancel(o.id, at(DAY, 10, 5), live=lambda x: x.id == o.id)
    assert (done.status, done.filled, done.reason, done.closed_at) == ("partial", 300, "canceled",
                                                                       "2026-11-23T10:05:00+07:00")
    assert store.balance(at(DAY, 10, 6)).locked == 0
    assert store.live_orders(DAY) == []


def test_sua_khi_dang_khop_truc_tiep_lenh_moi_tru_phan_da_khop(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 50))
    store.apply_live(o.id, [Fill(at(DAY, 10, 0), 26.9, 300)], at(DAY, 10, 0, 1))
    new = store.modify(o.id, 26.8, 1_000, at(DAY, 10, 5), live=True)
    old = next(x for x in store.orders() if x.id == o.id)
    assert (old.status, old.reason) == ("partial", "modified")
    done = store.apply_live(new.id, [Fill(at(DAY, 10, 6), 26.8, 900)], at(DAY, 10, 6))
    assert (done.status, done.filled) == ("filled", 700)                # tổng 1.000 trừ 300 đã khớp của lệnh cũ


def test_job_sau_phien_chi_khop_phan_sau_live_until(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 2_000, ref_k=27.10, now=at(DAY, 9, 14))
    store.apply_live(o.id, [Fill(at(DAY, 9, 16, 30), 26.9, 500)], at(DAY, 9, 16, 31))
    # 9:15 tới 9:18, mỗi phút tối đa 1.000; 9:17 mở 26,9 rồi đi qua giá đặt 27,0; 9:18 cả phút dưới giá đặt
    day = bars(*[(26.8, 26.9, 26.7, 26.8, 10_000)] * 2, (26.9, 27.1, 26.8, 26.9, 10_000), (26.8, 26.9, 26.7, 26.8, 10_000))
    done = {x.id: x for x in store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))}
    assert (done[o.id].status, done[o.id].filled) == ("filled", 2_000)
    later = [f for f in store.fills() if f.filled_at >= "2026-11-23T09:17"]
    assert [(f.quantity, f.price) for f in later] == [(1_000, 27.0), (500, 26.8)]   # nằm chờ: giá đặt; phút không có giá đặt: giá mở


# ------------------------------------------------------------------ vòng chạy


class FakeHub:
    def __init__(self, since: datetime) -> None:
        self.since = since
        self.match_symbols: set[str] = set()
        self.running = 0

    def coverage(self, symbol: str) -> datetime | None:
        return self.since if symbol in self.match_symbols else None

    def ensure_running(self) -> None:
        self.running += 1


def test_vong_chay_nhan_tick_ghi_khop_va_bu_phan_ho(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 9, 16, 10))
    now = {"t": at(DAY, 9, 20, 5)}
    hub = FakeHub(at(DAY, 9, 20))                                     # luồng tick bắt đầu trễ 4 phút
    calls = []

    def minutes(sym, day):
        calls.append((sym, day))
        return bars(*[(26.8, 26.9, 26.7, 26.8, 6_000)] * 7)           # 9:15 tới 9:21

    live = PaperLive(store, lambda: hub, lambda: now["t"], CFG, minutes=minutes, in_session=lambda t: True)

    async def scenario() -> None:
        await live.step()
        assert hub.match_symbols == {"HPG"} and hub.running == 1 and calls == [("HPG", DAY)]
        mid = next(x for x in store.orders() if x.id == o.id)
        # Bù bằng nến 9:17, 9:18, 9:19 (trọn phút trước 9:20, mỗi nến 600); nến 9:20, 9:21 để luồng tick lo.
        # Luồng tick nghe liên tục từ 9:20 nên mốc đã xét là lúc chạy bước (9:20:05)
        assert mid.filled == 1_800 and mid.live_until == "2026-11-23T09:20:05+07:00"
        assert live.covers(mid)
        live.on_trade("HPG", Trade(DAY, 26.95, 12_000.0, None, None, 26.7, None, 1e6, None, "sell", at(DAY, 9, 20, 30)))
        now["t"] = at(DAY, 9, 20, 31)
        await live.step()

    asyncio.run(scenario())
    done = next(x for x in store.orders() if x.id == o.id)
    assert (done.status, done.filled) == ("filled", 3_000)
    assert live.matcher.orders == {}


def test_api_huy_luc_dang_khop_truc_tiep_va_co_co_live(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert c.get("/api/paper").json()["live_matching"] is False

    class Engine:
        pokes = 0

        def covers(self, o):
            return True

        def poke(self):
            Engine.pokes += 1

        def watch(self, symbols):
            pass

        def mark(self, symbol, last_close):
            return None

        def in_session(self, now):
            return False

    c.app.state.paper_live = Engine()
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref,
                                          "quantity": 100}).json()
    assert c.get("/api/paper").json()["live_matching"] is True
    body = c.delete(f"/api/paper/orders/{o['id']}").json()
    assert body["status"] in ("canceled", "pending") and Engine.pokes == 2


# ---------------------------------------------------------------- giá trực tiếp của danh mục


def fill(symbol, side, qty, price, fee=0, tax=0) -> FillRow:
    value = round(qty * price * 1000)
    return FillRow(1, 1, symbol, side, qty, price, value, fee, tax, "2026-11-26T10:00:00+07:00", "2026-11-26",
                   "2026-11-28T15:00:00+07:00")


def test_summary_gia_truc_tiep_va_lai_lo_trong_phien():
    # HPG: giữ 1.000 từ trước, mua thêm 200 hôm nay giá 20,1 (phí 4.000); VRE: bán hết 100 hôm nay giá 23,2
    bal = Balance(cash=50_000_000, locked=0, pending_cash=0, positions={
        "HPG": Position("HPG", quantity=1_200, available=1_000, pending=200, cost_vnd=24_000_000),
        "VRE": Position("VRE", quantity=0, realized_vnd=100_000)})
    closes = {"HPG": 20.0, "VRE": 23.0}
    marks = {"HPG": LiveMark(20.3, 20.0, "2026-11-26T10:30:00+07:00"), "VRE": LiveMark(23.4, 23.0, "x")}
    out = summary(bal, 80_000_000, closes.get, marks=lambda s, _c: marks.get(s),
                  today_fills=[fill("HPG", "buy", 200, 20.1, fee=4_000), fill("VRE", "sell", 100, 23.2, fee=500, tax=200)])
    hpg, vre = out["positions"]
    assert (hpg["price"], hpg["close"], hpg["price_source"]) == (20.3, 20.0, "live")
    assert hpg["market_value"] == 24_360_000 and hpg["unrealized_vnd"] == 360_000
    # 1.200 × 20,3 − 1.000 × 20,0 − (4.020.000 + 4.000) = 336.000
    assert hpg["day_pnl_vnd"] == 336_000
    # 0 − 100 × 23,0 + (2.320.000 − 700) = 19.300
    assert vre["day_pnl_vnd"] == 19_300 and vre["market_value"] == 0
    assert out["day_pnl_vnd"] == 355_300
    assert out["stock_value"] == 24_360_000 and out["total"] == 74_360_000
    # % (.claude/rules/money.md): chưa chốt so với giá vốn, trong phiên so với giá trị đầu phiên + tiền mua hôm nay
    assert hpg["unrealized_pct"] == 1.5                     # 360.000 / 24.000.000
    assert hpg["day_pnl_pct"] == 1.4                        # 336.000 / (1.000 × 20.000 + 4.024.000)
    assert vre["day_pnl_pct"] == 0.84 and vre["unrealized_pct"] is None
    assert vre["realized_pct"] is None                      # Position dựng tay, không có giá vốn phần đã bán
    assert out["day_pnl_pct"] == 0.48                       # 355.300 / (74.360.000 − 355.300)
    assert out["pnl_pct"] == -7.05


def test_summary_thieu_gia_truc_tiep_thi_theo_dong_cua_va_khong_co_tong_trong_phien():
    bal = Balance(cash=0, locked=0, pending_cash=0, positions={
        "HPG": Position("HPG", quantity=100, available=100, cost_vnd=2_000_000)})
    out = summary(bal, 2_000_000, {"HPG": 21.0}.get, marks=lambda s, c: None, today_fills=[])
    row = out["positions"][0]
    assert (row["price"], row["price_source"], row["day_pnl_vnd"]) == (21.0, "close", None)
    assert out["day_pnl_vnd"] is None and out["day_pnl_pct"] is None and out["total"] == 2_100_000
    assert row["day_pnl_pct"] is None and row["unrealized_pct"] == 5.0
    plain = summary(bal, 2_000_000, {"HPG": 21.0}.get)
    assert plain["day_pnl_vnd"] is None and plain["total"] == 2_100_000



def day_fill(symbol, side, qty, price, day, fee=0, tax=0, oid=1) -> FillRow:
    value = round(qty * price * 1000)
    return FillRow(oid, oid, symbol, side, qty, price, value, fee, tax, f"{day}T10:00:00+07:00", day,
                   f"{day}T15:00:00+07:00")


def test_lai_lo_trong_phien_theo_dong_cua_khi_khong_co_gia_truc_tiep():
    # Phiên 26/11 (đóng cửa 20,5, tham chiếu 20,0): giữ 1.000 từ trước, mua 200 trong phiên 26/11 giá 20,2 (phí 6.060);
    # phiên 27/11 (cache chưa có nến) mua thêm 100: không tính vào phiên 26/11
    bal = Balance(cash=0, locked=0, pending_cash=0, positions={
        "HPG": Position("HPG", quantity=1_300, available=1_000, pending=300, cost_vnd=26_000_000)})
    mark = LiveMark(20.5, 20.0, None, "2026-11-26", "close")
    fills = [day_fill("HPG", "buy", 200, 20.2, "2026-11-26", fee=6_060, oid=1),
             day_fill("HPG", "buy", 100, 20.6, "2026-11-27", oid=2)]
    out = summary(bal, 30_000_000, {"HPG": 20.5}.get, marks=lambda s, c: mark, today_fills=fills,
                  exchange_of=lambda s, day=None: "HOSE")
    row = out["positions"][0]
    # 1.200 × 20,5 − 1.000 × 20,0 − (4.040.000 + 6.060) = 553.940
    assert row["day_pnl_vnd"] == 553_940 and out["day_pnl_vnd"] == 553_940
    assert row["day_pnl_pct"] == round(553_940 / 24_046_060 * 100, 2)
    assert (row["day_session"], out["day_session"], row["price_source"]) == ("2026-11-26", "2026-11-26", "close")
    assert (row["ref"], row["floor"], row["ceiling"], row["price_state"]) == (20.0, 18.6, 21.4, "up")


def test_tran_san_danh_muc_theo_san_cua_phien():
    """Mã chuyển HNX sang HOSE từ 28/12/2026: giá còn là của phiên 23/12 thì trần, sàn là biên độ HNX."""
    shs = SymbolInfo("SHS", "HOSE", "SHS", "", "HNX", "2026-12-28")
    bal = Balance(cash=0, locked=0, pending_cash=0, positions={
        "SHS": Position("SHS", quantity=100, available=100, cost_vnd=1_150_000)})
    got = [summary(bal, 2_000_000, {"SHS": 11.5}.get, marks=lambda s, c, d=day: LiveMark(11.5, 11.5, None, d, "close"),
                   exchange_of=lambda s, day=None: shs.exchange_on(day))["positions"][0] for day in ("2026-12-23", "2026-12-28", None)]
    assert [(r["floor"], r["ceiling"]) for r in got] == [(10.4, 12.6), (10.7, 12.3), (10.7, 12.3)]


def test_dung_gia_thi_lai_lo_trong_phien_bang_0():
    bal = Balance(cash=0, locked=0, pending_cash=0, positions={
        "HPG": Position("HPG", quantity=100, available=100, cost_vnd=2_000_000)})
    out = summary(bal, 2_000_000, {"HPG": 20.0}.get, marks=lambda s, c: LiveMark(20.0, 20.0, None, "2026-11-26", "close"))
    row = out["positions"][0]
    assert (row["day_pnl_vnd"], row["day_pnl_pct"], row["price_state"]) == (0, 0.0, "ref")
    assert (out["day_pnl_vnd"], out["day_pnl_pct"]) == (0, 0.0)
    assert row["ceiling"] is None          # không biết sàn thì không có trần, sàn


def test_trang_thai_gia_so_voi_tham_chieu():
    assert price_state(21.4, 20.0, 18.6, 21.4) == "ceiling"
    assert price_state(18.6, 20.0, 18.6, 21.4) == "floor"
    assert price_state(20.0, 20.0, 18.6, 21.4) == "ref"
    assert price_state(20.5, 20.0, None, None) == "up" and price_state(19.5, 20.0, None, None) == "down"
    assert price_state(None, 20.0, None, None) is None


def test_gia_trong_phien_luu_moi_ma_mot_dong(store):
    store.save_day_mark("hpg", DAY, 20.3, 20.0, "10:30")
    store.save_day_mark("HPG", DAY, 20.4, 20.0, "10:31")
    assert store.day_marks(["HPG", "VRE"]) == {"HPG": (DAY, 20.4, 20.0, "10:31")}
    nxt = DAY + timedelta(days=1)
    store.save_day_mark("HPG", nxt, 20.1, 20.4, None)           # phiên mới ghi đè phiên cũ
    assert store.day_marks(["HPG"]) == {"HPG": (nxt, 20.1, 20.4, None)}
    with store._connect() as c:
        assert c.execute("SELECT COUNT(*) FROM paper_day_marks").fetchone()[0] == 1


def test_lenh_kem_tong_phi_thue_cua_cac_lan_khop(store):
    now = at(DAY, 8, 30)
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 200, ref_k=27.1, now=now)
    fills = [FillRow(1, o.id, "HPG", "buy", 100, 27.0, 2_700_000, 4_050, 0, "x", DAY.isoformat(), "y"),
             FillRow(2, o.id, "HPG", "buy", 100, 26.9, 2_690_000, 4_035, 0, "x", DAY.isoformat(), "y")]
    d = _order_dicts(store.orders(), CFG, fills)[0]
    assert (d["fill_value"], d["fill_fee"], d["fill_tax"], d["avg_fill_price"]) == (5_390_000, 8_085, 0, 26.95)
    assert _order_dicts(store.orders(), CFG)[0]["avg_fill_price"] is None


class _Hub:
    def __init__(self, ref):
        self.info = {"HPG": Info(ref, "HOSE")}
        self.touched: list[str] = []
        self.running = 0

    def quote(self, symbol):
        return {"price": 20.3, "ref": self.info["HPG"].ref, "updated": "2026-11-26T10:30:00+07:00"} if symbol == "HPG" else None

    def candle(self, symbol):
        return Candle(DAY, 20.0, 20.4, 19.9, 20.3, 1e6, at(DAY, 10, 30))

    def touch(self, symbol):
        self.touched.append(symbol)

    def needs_prime(self, symbol):
        return False

    def ensure_running(self):
        self.running += 1


def test_mark_bo_gia_khi_cache_cho_dieu_chinh_quyen(store):
    hub = _Hub(ref=20.0)
    live = PaperLive(store, lambda: hub, lambda: at(DAY, 10, 30), CFG, in_session=lambda t: True)
    assert live.mark("HPG", 20.0) == LiveMark(20.3, 20.0, "2026-11-26T10:30:00+07:00")
    assert live.mark("VRE", 23.0) is None
    hub.info["HPG"] = Info(10.0, "HOSE")         # giá tham chiếu đã điều chỉnh, cache chưa
    assert live.mark("HPG", 20.0) is None


def test_watch_giu_hub_nghe_ma_danh_muc_trong_phien(store):
    hub = _Hub(ref=20.0)
    clock = {"m": 100.0}
    live = PaperLive(store, lambda: hub, lambda: at(DAY, 10, 30), CFG, in_session=lambda t: True)
    live._monotonic = lambda: clock["m"]
    live.watch({"HPG"})
    asyncio.run(live._keep_watching(hub))
    assert hub.touched == ["HPG"] and hub.running == 1
    clock["m"] += 61                              # quá hạn nghe: không giữ kết nối cho mã nữa
    asyncio.run(live._keep_watching(hub))
    assert hub.touched == ["HPG"] and live.watched == {}


def test_chot_mot_nguoi_khop_chi_mot_tien_trinh_giu_khoa(db):
    a, b = LeaderLock(db.url), LeaderLock(db.url)
    try:
        assert a.held() and a.held()              # giữ rồi thì gọi lại vẫn đúng
        assert not b.held()                       # tiến trình thứ hai không khớp được
        a.release()
        assert b.held() and not a.held()          # tiến trình giữ khóa dừng thì tiến trình kia nhận
    finally:
        a.release()
        b.release()


def test_chot_mat_khoa_khi_ket_noi_dut(db):
    a, b = LeaderLock(db.url), LeaderLock(db.url)
    try:
        assert a.held()
        a._conn.close()                           # mất kết nối: Postgres nhả khóa
        assert not a.held()                       # a biết mình đã mất khóa, không khớp tiếp
        assert b.held()
    finally:
        a.release()
        b.release()


def test_paper_live_khong_giu_khoa_thi_khong_khop_va_khong_nap_so(store):
    hub = _Hub(ref=20.0)

    class Never:
        def held(self):
            return False

    live = PaperLive(store, lambda: hub, lambda: at(DAY, 10, 30), CFG, in_session=lambda t: True, leader=Never())
    live.matcher.orders[1] = object()
    live.state.queue = [object()]
    asyncio.run(live.step())
    assert live.matcher.orders == {} and live.state.queue == [] and live.state.last_step is None


# ------------------------------------------------------------------ lệnh thị trường MTL


def test_mtl_tick_dau_dat_gia_lo_roi_theo_nhu_lo():
    m = LiveMatcher(CFG)
    m.sync([LiveOrder(1, "HPG", "buy", None, 2_000, at(DAY, 10, 0), 25.25, 28.95, exchange="HOSE")])
    assert ticks(m, (1, 26.9, 5_000)) == [(26.9, 500)] and m.orders[1].limit == 26.95
    m.sync([LiveOrder(1, "HPG", "buy", None, 1_500, at(DAY, 10, 0), 25.25, 28.95, exchange="HOSE")])   # nạp lại sổ
    assert m.orders[1].limit == 26.95                                  # chưa kịp ghi thì giá đã chuyển vẫn giữ
    assert ticks(m, (2, 27.2, 9_000), (3, 26.9, 3_000)) == [(26.95, 300)]


def _mtl_live(store, trades, *, now, hub=None, minutes=None):
    """Một `PaperLive` mới (như server vừa khởi động): nạp sổ, nhận các `(giây sau 10:00, giá, KL, tổng KL)`, ghi khớp."""
    clock = {"t": now}
    hub = hub or FakeHub(at(DAY, 9, 0))
    live = PaperLive(store, lambda: hub, lambda: clock["t"], CFG, minutes=minutes, in_session=lambda t: True)

    async def go() -> None:
        await live.step()
        for sec, price, qty, vol in trades:
            t = at(DAY, 10, 0) + timedelta(seconds=sec)
            live.on_trade("HPG", Trade(DAY, price, qty, None, None, 26.5, 27.5, vol, None, "sell", t))
            clock["t"] = t + timedelta(seconds=1)
        await live.step()

    asyncio.run(go())
    return live


def test_mtl_khop_trong_phien_luu_gia_lo_va_tra_phan_phong_toa_thua(store):
    o = store.place("HPG", "HOSE", "buy", "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    assert store.balance(at(DAY, 10, 0, 1)).locked == buy_lock_vnd("MTL", None, 1_000, 28.95, CFG)
    _mtl_live(store, [(5, 26.9, 5_000.0, 1e6)], now=at(DAY, 10, 0, 1))
    mid = store.orders()[0]
    assert (mid.id, mid.status, mid.filled, mid.price, mid.limit_price) == (o.id, "pending", 500, None, 26.95)
    assert store.balance(at(DAY, 10, 1)).locked == buy_lock_vnd("LO", 26.95, 500, 28.95, CFG)     # hết giữ theo giá trần


def test_mtl_khoi_dong_lai_giua_phien_giu_gia_lo_cu(store):
    """Tick đầu chưa đủ một lô: chưa khớp gì nhưng giá LO đã lưu, tiến trình mới khớp tiếp ở giá đó, không lấy giá mới."""
    store.place("HPG", "HOSE", "buy", "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    _mtl_live(store, [(5, 26.9, 400.0, 1e6)], now=at(DAY, 10, 0, 1))
    mid = store.orders()[0]
    assert (mid.filled, mid.limit_price) == (0, 26.95) and mid.live_until >= "2026-11-23T10:00:05"
    _mtl_live(store, [(20, 27.3, 50_000.0, 1.1e6), (30, 26.9, 9_000.0, 1.2e6)], now=at(DAY, 10, 0, 10))
    after = store.orders()[0]
    assert after.limit_price == 26.95 and [(f.price, f.quantity) for f in store.fills()] == [(26.95, 900)]


def test_mtl_phan_con_lai_job_sau_phien_khop_nhu_lo(store):
    store.place("HPG", "HOSE", "buy", "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    _mtl_live(store, [(5, 26.9, 5_000.0, 1e6)], now=at(DAY, 10, 0, 1))
    day = bars((27.2, 27.3, 27.1, 27.2, 90_000), (27.0, 27.0, 26.9, 26.9, 90_000), start=(10, 1))
    done = store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))
    assert [(x.status, x.filled, x.limit_price) for x in done] == [("filled", 1_000, 26.95)]
    assert sorted((f.price, f.quantity) for f in store.fills()) == [(26.9, 500), (26.95, 500)]
    assert store.balance(at(DAY, 15, 31)).locked == 0


def test_mtl_bu_phan_ho_bang_nen_phut_cung_luu_gia_lo(store):
    store.place("HPG", "HOSE", "buy", "MTL", None, 3_000, ref_k=27.10, now=at(DAY, 9, 16, 10))
    _mtl_live(store, [], now=at(DAY, 9, 20, 5), hub=FakeHub(at(DAY, 9, 20)),
              minutes=lambda s, d: bars((26.8, 26.9, 26.7, 26.8, 90_000), (27.0, 27.2, 27.0, 27.1, 6_000),
                                        (27.3, 27.3, 27.2, 27.3, 6_000), (27.1, 27.1, 27.0, 27.0, 4_000)))
    mid = store.orders()[0]
    # Nến 9:15, 9:16 trước lúc đặt bị bỏ; 9:17 đặt giá LO 27,3 + 0,05; 9:18 cả phút dưới giá LO: khớp ở giá mở
    assert mid.limit_price == 27.35 and [(f.price, f.quantity) for f in store.fills()] == [(27.3, 600), (27.1, 400)]
    assert mid.status == "pending" and mid.filled == 1_000


def test_mtl_nen_bu_da_dat_gia_lo_thi_so_trong_ram_theo_gia_do(store):
    """Lệnh đã vào sổ mà chưa gặp tick nào, WebSocket đăng ký lại, phần hở được bù bằng nến và đặt giá LO 26,05: tick sau
    đó ở 27,0 không được đặt giá mới hay khớp cao hơn giá đã lưu (tiền phong tỏa đã hạ theo 26,05)."""
    store.place("HPG", "HOSE", "buy", "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    clock, hub = {"t": at(DAY, 10, 0, 5)}, FakeHub(at(DAY, 9, 0))
    live = PaperLive(store, lambda: hub, lambda: clock["t"], CFG, in_session=lambda t: True,
                     minutes=lambda s, d: bars((26.0, 26.0, 26.0, 26.0, 400), start=(10, 2)))

    def tick(sec: int, price: float, vol: float) -> None:
        t = at(DAY, 10, 5) + timedelta(seconds=sec)
        live.on_trade("HPG", Trade(DAY, price, 50_000.0, None, None, 25.9, 27.5, vol, None, "sell", t))

    async def go() -> None:
        await live.step()                                             # vào sổ, chưa có tick
        assert live.matcher.orders[1].limit is None
        hub.since, clock["t"] = at(DAY, 10, 5), at(DAY, 10, 5, 2)      # đăng ký lại: hở từ 10:00 tới 10:05
        await live.step()
        assert live.matcher.orders[1].limit == 26.05 and live.matcher.converted == {}
        tick(3, 27.0, 1e6)
        clock["t"] = at(DAY, 10, 5, 4)
        await live.step()

    asyncio.run(go())
    after = store.orders()[0]
    assert (after.limit_price, after.filled, store.fills()) == (26.05, 0, [])
    assert store.balance(at(DAY, 10, 6)).locked == buy_lock_vnd("LO", 26.05, 1_000, 28.95, CFG)


@pytest.mark.parametrize("side, stored, bad, good", [("buy", 26.05, 27.0, 26.0), ("sell", 28.0, 27.0, 28.05)])
def test_ghi_khop_bo_gia_xau_hon_gia_lo_da_luu(store, side, stored, bad, good):
    """Tick tới đúng lúc đang bù bằng nến có thể đã tính theo giá LO khác: lần khớp xấu hơn giá đã lưu không được ghi."""
    if side == "sell":
        store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(date(2026, 11, 18), 9, 30))
        store.settle_session(date(2026, 11, 18), "HPG", bars((27.0, 27.0, 26.9, 27.0, 90_000), start=(9, 31)),
                             now=at(date(2026, 11, 18), 15, 30))
    o = store.place("HPG", "HOSE", side, "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    store.apply_live(o.id, [], at(DAY, 10, 1), covered=at(DAY, 10, 1), limit_k=stored)
    after = store.apply_live(o.id, [Fill(at(DAY, 10, 2), bad, 300), Fill(at(DAY, 10, 2), good, 200)], at(DAY, 10, 2))
    assert after.filled == 200 and [f.price for f in store.fills() if f.order_id == o.id] == [good]


def test_mtl_huy_giua_phien_sau_khi_khop_ngay_trong_phut_dat(store):
    o = store.place("HPG", "HOSE", "buy", "MTL", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    _mtl_live(store, [(5, 26.9, 5_000.0, 1e6)], now=at(DAY, 10, 0, 1))
    done = store.cancel(o.id, at(DAY, 10, 0, 30), live=True)          # trước 10:01, nến đầu tiên được xét
    assert (done.status, done.filled, done.reason) == ("partial", 500, "canceled")
    assert store.balance(at(DAY, 10, 1)).locked == 0


def test_mtl_ngoai_gio_bi_tu_choi_khong_luu(store):
    for t in (at(DAY, 8, 30), at(DAY, 9, 10), at(DAY, 12, 0), at(DAY, 14, 31), at(DAY, 15, 30)):
        with pytest.raises(OrderRejected) as err:
            store.place("HPG", "HOSE", "buy", "MTL", None, 100, ref_k=27.10, now=t)
        assert [x["name"] for x in err.value.check.checks if x["status"] == "fail"] == ["session"]
    assert store.orders() == []
