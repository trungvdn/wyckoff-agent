"""Khớp lệnh Đầu tư giả lập trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên).

Không gọi mạng: tick và nến phút giả. Kiểm tra luật khớp theo tick, không look-ahead, ghi sổ từng lần khớp, hủy giữa phiên
đóng lệnh ngay, phần hở được bù bằng nến phút, job sau phiên chỉ khớp phần sau `live_until`."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta

import pytest

from tests.test_paper_api import client, demo_ref
from tests.test_paper_store import CFG, DAY, at, bars
from wyckoff.paper.calendar import load_holidays
from wyckoff.paper.live import LiveMatcher, LiveOrder, PaperLive
from wyckoff.paper.matching import Fill
from wyckoff.paper.rules import buy_lock_vnd
from wyckoff.paper.store import PaperStore
from wyckoff.realtime import Trade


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
    day = bars(*[(26.8, 26.9, 26.7, 26.8, 10_000)] * 4)               # 9:15 tới 9:18, mỗi phút tối đa 1.000
    done = {x.id: x for x in store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))}
    assert (done[o.id].status, done[o.id].filled) == ("filled", 2_000)
    later = [f for f in store.fills() if f.filled_at >= "2026-11-23T09:17"]
    assert [(f.quantity, f.price) for f in later] == [(1_000, 27.0), (500, 27.0)]   # nằm chờ: giá đặt, không giá mở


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

    c.app.state.paper_live = Engine()
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref,
                                          "quantity": 100}).json()
    assert c.get("/api/paper").json()["live_matching"] is True
    body = c.delete(f"/api/paper/orders/{o['id']}").json()
    assert body["status"] in ("canceled", "pending") and Engine.pokes == 2
