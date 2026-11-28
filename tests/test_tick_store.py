"""Lệnh khớp cả ngày cho Bước giá (#89, docs/paper-trading.md#lệnh-khớp-cả-ngày): lưu, bỏ lặp, trang, mức giá, khoảng
đã nghe, dọn phiên cũ, vòng ghi từ 09:00 khi không ai xem, route Bước giá đọc từ database. DNSE là bản giả."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta

import pytest

from tests.test_realtime import KEY, SECRET, FakeWs, demo_client
from tests.test_realtime_depth import EXTRA, HPG, SEEN, SHS, tick
from wyckoff.realtime import Info, RealtimeHub, parse_depth
from wyckoff.ticks import TickRecorder, TickStore


@pytest.fixture
def ticks(db):
    return TickStore(db)


def trades(*msgs, symbol="SHS", now=SEEN):
    return [(symbol, parse_depth(m, now)[1]) for m in msgs]


def test_luu_lenh_khop_bo_lap_va_phan_trang(ticks):
    """Lệnh lặp (cùng KL cộng dồn, kể cả gửi lại sau khi đăng ký lại) chỉ lưu một lần; mới nhất trước, trang theo `seq`."""
    first = trades(tick(0, 13.5, 40, 48620), tick(1, 13.5, 40, 48620), tick(2, 13.4, 190, 48810, "SELL"))
    assert ticks.add(first) == 2
    assert ticks.add(trades(tick(2, 13.4, 190, 48810, "SELL"), tick(3, 13.6, 10, 48820), tick(4, 13.4, 5, 48825, ""))) == 2
    day = SEEN.date()
    page = ticks.trades("SHS", day, 13.4, limit=2)
    assert [(x["price"], x["qty"], x["side"]) for x in page] == [(13.4, 50, None), (13.6, 100, "buy")]
    assert page[1] == {"time": "2026-11-25T09:15:44+07:00", "price": 13.6, "qty": 100, "side": "buy",
                       "seq": 488200, "change": 0.2}
    rest = ticks.trades("SHS", day, 13.4, before=page[-1]["seq"], limit=10)
    assert [x["seq"] for x in rest] == [488100, 486200]
    assert ticks.trades("SHS", day + timedelta(days=1), 13.4) == []


def test_muc_gia_tong_chu_dong_va_khoang_da_nghe(ticks):
    ticks.add(trades(tick(0, 13.5, 40, 48620), tick(2, 13.4, 190, 48810, "SELL"), tick(3, 13.6, 10, 48820),
                     tick(4, 13.4, 5, 48825, "")))
    nine = SEEN.replace(hour=9, minute=0, second=2)
    ticks.cover([("SHS", nine, nine + timedelta(minutes=30))])
    ticks.cover([("SHS", nine, nine + timedelta(minutes=60))])            # cùng khoảng: kéo dài
    later = nine.replace(hour=10, minute=15)
    ticks.cover([("SHS", later, later + timedelta(minutes=5))])            # nghe lại sau khi mất kết nối
    out = ticks.tape("SHS", SEEN.date(), 13.4)
    assert out["price_levels"] == [{"price": 13.6, "qty": 100, "buy": 100, "sell": 0},
                                   {"price": 13.5, "qty": 400, "buy": 400, "sell": 0},
                                   {"price": 13.4, "qty": 1950, "buy": 0, "sell": 1900}]   # KL không rõ bên vẫn cộng
    assert out["active"] == {"buy": 500, "sell": 1900} and out["count"] == 4 and len(out["trades"]) == 4
    assert out["coverage"] == [{"from": "2026-11-25T09:00:02+07:00", "to": "2026-11-25T10:00:02+07:00"},
                               {"from": "2026-11-25T10:15:02+07:00", "to": "2026-11-25T10:20:02+07:00"}]
    assert out["since"] == "2026-11-25T09:00:02+07:00"
    empty = ticks.tape("HPG", SEEN.date(), 20.0)
    assert empty == {"trades": [], "price_levels": [], "active": None, "count": 0, "coverage": [], "since": None}


def test_don_giu_so_phien_gan_nhat(ticks):
    for k in range(4):
        now = SEEN + timedelta(days=k)
        ticks.add(trades(tick(k * 86400, 13.5, 40, 48620), now=now))
        ticks.cover([("SHS", now, now)])
    days, n = ticks.purge(2, dry_run=True)
    assert days == ["2026-11-26", "2026-11-25"] and n == 2 and len(ticks.days()) == 4
    days, n = ticks.purge(2)
    assert n == 2 and ticks.days() == ["2026-11-28", "2026-11-27"]
    assert ticks.tape("SHS", SEEN.date(), 13.4)["coverage"] == []
    assert ticks.purge(2) == ([], 0)


def test_hub_chi_gom_de_ghi_khi_bat_va_nho_ma_da_mo_buoc_gia():
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    hub.on_message(tick(0, 13.5, 40, 48620))
    assert hub.recorded == []
    hub.record = True
    hub.on_message([tick(1, 13.5, 40, 48620), tick(2, 13.4, 190, 48810, "SELL")])   # lặp bị bỏ
    assert [(s, t.volume) for s, t in hub.recorded] == [("SHS", 48810.0 * 10)]
    hub.touch_depth("VRE")
    assert hub.depth_seen == {"VRE": SEEN.date()}


def test_hub_nghe_ma_ca_ngay_khi_khong_ai_xem():
    """Mã của `tape_symbols` được đăng ký `tick_extra` dù không có người xem; hết mã thì đóng kết nối và dừng."""
    ws = FakeWs([{"action": "welcome", "session_id": "s"}, {"action": "auth_success"}])

    async def connect(url: str) -> FakeWs:
        return ws

    hub = RealtimeHub(KEY, SECRET, connect=connect, clock=lambda: SEEN, monotonic=lambda: 0.0)

    async def scenario() -> None:
        hub.tape_symbols = {"HPG"}
        task = asyncio.create_task(hub.run())
        for _ in range(50):
            await asyncio.sleep(0.01)
            if "HPG" in hub.tick_since:
                break
        assert hub.coverage("HPG") == SEEN
        hub.tape_symbols = set()
        await asyncio.wait_for(task, timeout=3)

    asyncio.run(scenario())
    assert {"action": "subscribe", "channels": [{"name": "tick_extra.G1.json", "symbols": ["HPG"]}]} in ws.sent
    assert ws.closed


class _Hub:
    def __init__(self) -> None:
        self.record = False
        self.recorded: list = []
        self.tape_symbols: set[str] = set()
        self.depth_seen = {"VRE": SEEN.date(), "SSI": SEEN.date() - timedelta(days=1)}
        self.tick_since: dict[str, datetime] = {}
        self.running = 0
        self.snaps: list = []

    def snapshots(self) -> list:
        return self.snaps

    def fill_info(self) -> int:
        return 0

    def ensure_running(self) -> None:
        self.running += 1


def test_vong_ghi_giao_ma_trong_phien_ghi_lenh_khop_va_khoang_da_nghe(ticks):
    hub, clock, loads = _Hub(), {"t": SEEN}, []

    def symbols() -> set[str]:
        loads.append(clock["t"])
        return {"HPG", "FPT"}

    rec = TickRecorder(ticks, lambda: hub, lambda: clock["t"], symbols, lambda t: t.hour < 15)
    hub.recorded = trades(tick(0, 13.5, 40, 48620))
    hub.tick_since = {"SHS": SEEN.replace(minute=0)}
    asyncio.run(rec.step())
    assert hub.record and hub.tape_symbols == {"HPG", "FPT", "VRE"} and hub.running == 1   # SSI mở hôm qua: bỏ
    assert hub.recorded == [] and ticks.tape("SHS", SEEN.date(), 13.4)["count"] == 1
    assert ticks.tape("SHS", SEEN.date(), 13.4)["coverage"][0]["to"] == "2026-11-25T09:16:00+07:00"
    clock["t"] = SEEN + timedelta(seconds=30)
    asyncio.run(rec.step())
    assert len(loads) == 1                                     # danh sách mã nạp lại mỗi phút
    clock["t"] = SEEN.replace(hour=15, minute=10)
    asyncio.run(rec.step())
    assert hub.tape_symbols == set()


def test_api_buoc_gia_doc_lenh_khop_da_luu_va_trang_cu_hon(tmp_path, db_url):
    c, _, _, last, now = demo_client(tmp_path, db_url)
    store = c.app.state.ticks
    rows = [("DEMO", parse_depth({**tick(0, 13.5, 40 + k, 48620 + 100 * k), "symbol": "DEMO",
                                  "time": now.timestamp() - 600 + k}, now)[1]) for k in range(60)]
    store.add(rows)
    store.cover([("DEMO", now.replace(hour=9, minute=0), now)])
    out = c.get("/api/realtime/DEMO/depth").json()
    assert out["count"] == 60 and len(out["trades"]) == 50 and out["trades"][0]["seq"] == (48620 + 5900) * 10
    assert out["since"] == now.replace(hour=9, minute=0).isoformat(timespec="seconds")
    older = c.get(f"/api/realtime/DEMO/trades?before={out['trades'][-1]['seq']}").json()["trades"]
    assert len(older) == 10 and older[-1]["seq"] == 486200
    assert c.app.state.realtime_hub.depth_seen == {"DEMO": now.date()}


# ------------------------------------------------------------------ ảnh chụp Bước giá cuối phiên

SNAP = {"updated": "2026-11-25T14:45:02+07:00", "exchange": "HNX", "ref": 13.4, "ceiling": 14.7, "floor": 12.1,
        "bid": [{"price": 13.4, "qty": 466900}], "offer": [{"price": 13.5, "qty": 495600}], "total_bid": 5203300,
        "total_offer": 7718500, "totals_from_levels": False,
        "trade": {"price": 13.5, "qty": 400, "open": 13.4, "high": 13.6, "low": 13.2, "avg": 13.41, "volume": 486200,
                  "value": 6520080000.0, "side": "buy"}, "foreign": None}


def test_anh_chup_ghi_de_theo_phien_va_doc_phien_gan_nhat(ticks):
    day = SEEN.date()
    assert ticks.save_snapshots([("SHS", day, SNAP["updated"], SNAP)]) == 1
    later = {**SNAP, "updated": "2026-11-25T14:59:58+07:00", "trade": {**SNAP["trade"], "price": 13.6}}
    ticks.save_snapshots([("SHS", day, later["updated"], later)])
    assert ticks.save_snapshots([("SHS", day, SNAP["updated"], SNAP)]) == 0          # bản cũ hơn không đè bản mới
    got_day, data = ticks.snapshot("SHS", day + timedelta(days=3))                 # cuối tuần: phiên gần nhất
    assert got_day == day and data["trade"]["price"] == 13.6 and data["bid"] == SNAP["bid"]
    assert ticks.snapshot("SHS", day - timedelta(days=1)) is None and ticks.snapshot("HPG", day) is None
    ticks.save_snapshots([("SHS", day + timedelta(days=k), SNAP["updated"], SNAP) for k in (1, 2)])
    assert ticks.purge(1)[0] == ["2026-11-26", "2026-11-25"]                      # dọn cùng lệnh khớp
    assert ticks.snapshot("SHS", day + timedelta(days=1)) is None


def test_hub_tao_anh_chup_tu_buoc_gia_va_lenh_khop():
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    hub.info["SHS"] = Info(13.4, "HNX", 14.7, 12.1)
    assert hub.snapshots() == []
    hub.on_message([SHS, EXTRA, HPG])
    snaps = {s: (d, updated, data) for s, d, updated, data in hub.snapshots()}
    day, updated, data = snaps["SHS"]
    assert day == SEEN.date() and updated == "2026-11-25T09:15:41+07:00"
    assert data["ref"] == 13.4 and data["total_bid"] == 5203300 and data["trade"]["volume"] == 486200
    assert "trades" not in data and "status" not in data                        # lệnh khớp ở realtime_ticks
    assert snaps["HPG"][2]["totals_from_levels"] is True


def test_vong_ghi_luu_anh_chup_khi_co_so_lieu_moi(ticks):
    hub = _Hub()
    saved: list = []
    real = ticks.save_snapshots
    ticks.save_snapshots = lambda rows: saved.append([r[0] for r in rows]) or real(rows)
    rec = TickRecorder(ticks, lambda: hub, lambda: SEEN.replace(hour=15, minute=2), lambda: set(), lambda t: False)
    hub.snaps = [("SHS", SEEN.date(), SNAP["updated"], SNAP)]
    asyncio.run(rec.step())
    asyncio.run(rec.step())                                    # không đổi: không ghi lại
    hub.snaps = [("SHS", SEEN.date(), "2026-11-25T15:00:01+07:00", SNAP)]
    asyncio.run(rec.step())
    assert saved == [["SHS"], ["SHS"]] and ticks.snapshot("SHS", SEEN.date())[0] == SEEN.date()


def test_api_ngoai_gio_tra_anh_chup_phien_gan_nhat_va_lenh_khop_cua_phien_do(tmp_path, db_url):
    """Sáng hôm sau (RAM trống): Bước giá trả ảnh chụp đã lưu, `session_day` là phiên đó, +/- theo tham chiếu đã lưu."""
    c, _, _, _, now = demo_client(tmp_path, db_url)
    store = c.app.state.ticks
    store.save_snapshots([("DEMO", now.date(), now.isoformat(timespec="seconds"), {**SNAP, "exchange": "HOSE"})])
    store.add([("DEMO", parse_depth({**tick(0, 13.5, 40 + k, 48620 + 100 * k), "symbol": "DEMO",
                                     "time": now.timestamp() + k}, now)[1]) for k in range(3)])
    morning = (now + timedelta(days=1)).replace(hour=8, minute=0)
    c.app.state.realtime_clock = lambda: morning
    out = c.get("/api/realtime/DEMO/depth").json()
    assert out["status"] == "closed" and out["session_day"] == now.date().isoformat()
    assert out["bid"] == SNAP["bid"] and out["trade"]["high"] == 13.6 and out["ref"] == 13.4
    assert out["count"] == 3 and out["trades"][0]["change"] == 0.1
    older = c.get(f"/api/realtime/DEMO/trades?before={out['trades'][0]['seq']}").json()["trades"]
    assert len(older) == 2 and older[0]["change"] == 0.1
    empty = c.get("/api/realtime/HPG/depth").json()                          # mã chưa có ảnh chụp nào
    assert empty["session_day"] is None and empty["bid"] == [] and empty["trades"] == []


def test_ma_bang_gia_dang_ky_ca_ba_kenh_buoc_gia_khong_can_nguoi_xem():
    """Bảng giá (#85): mã trong `board_symbols` đăng ký `top_price`, `tick_extra`, `foreign` dù không ai mở Bước giá."""
    from wyckoff.realtime import DEPTH_CHANNELS
    ws = FakeWs([{"action": "welcome", "session_id": "s"}, {"action": "auth_success"}])

    async def connect(url: str) -> FakeWs:
        return ws

    hub = RealtimeHub(KEY, SECRET, connect=connect, clock=lambda: SEEN, monotonic=lambda: 0.0)

    async def scenario() -> None:
        hub.board_symbols = {"HPG"}
        task = asyncio.create_task(hub.run())
        for _ in range(50):
            await asyncio.sleep(0.01)
            if "HPG" in hub.depth_subscribed:
                break
        hub.board_symbols = set()
        await asyncio.wait_for(task, timeout=3)

    asyncio.run(scenario())
    sub = next(m for m in ws.sent if m.get("action") == "subscribe")
    assert [c["name"] for c in sub["channels"]] == list(DEPTH_CHANNELS) and sub["channels"][0]["symbols"] == ["HPG"]
    assert ws.closed


def test_vong_ghi_giao_ma_bang_gia_trong_phien(ticks):
    hub, clock = _Hub(), {"t": SEEN}
    hub.board_symbols = set()
    rec = TickRecorder(ticks, lambda: hub, lambda: clock["t"], lambda: {"FPT"}, lambda t: t.hour < 15,
                       board=lambda: {"HPG", "VCB"})
    asyncio.run(rec.step())
    assert hub.board_symbols == {"HPG", "VCB"} and hub.running == 1
    clock["t"] = SEEN.replace(hour=15, minute=10)
    asyncio.run(rec.step())
    assert hub.board_symbols == set()


def test_anh_chup_theo_phien_cho_bang_gia(ticks):
    ticks.save_snapshots([("SHS", SEEN.date(), SNAP["updated"], SNAP), ("HPG", SEEN.date(), SNAP["updated"], SNAP),
                          ("HPG", (SEEN - timedelta(days=1)).date(), "2026-11-24T14:45:00+07:00", SNAP)])
    assert set(ticks.snapshots_on(SEEN.date())) == {"SHS", "HPG"}
    assert ticks.snapshots_on((SEEN - timedelta(days=2)).date()) == {}
