"""Bước giá realtime (#89, docs/paper-trading.md#bước-giá): đọc message `top_price`, `tick_extra`, `foreign`, đơn vị,
dư mua dư bán của HOSE, trạng thái, đăng ký kênh theo người mở khung, route chỉ admin. DNSE là bản giả, không gọi mạng."""
from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from tests.test_accounts import give_plan, new_user
from tests.test_auth import USER, agree
from tests.test_realtime import KEY, SECRET, FakeWs, demo_client
from wyckoff.realtime import (DEPTH_CHANNELS, LEASE_SECONDS, Book, Candle, Foreign, Info, Level, RealtimeHub, Tape,
                              Trade, depth_view, parse_depth, parse_secdef, quote_view)

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
SEEN = datetime(2026, 11, 25, 9, 16, tzinfo=TZ)     # thứ 4, trong phiên
T = {"Nanos": 829000000, "Seconds": 1795572941}       # 25/11/2026 09:15:41

# Message thật phiên 25/11/2026 (output/dnse_probe/20261125_091540.jsonl), bỏ bớt trường
HPG = {"T": "q", "boardId": "G1", "marketId": "STO", "symbol": "HPG", "time": T,
       "bid": [{"price": 20.5, "qtty": 4500}, {"price": 20.45, "qtty": 19870}, {"price": 20.4, "qtty": 23580}],
       "offer": [{"price": 20.55, "qtty": 6660}, {"price": 20.6, "qtty": 2370}, {"price": 20.65, "qtty": 2710}]}
SHS = {"T": "q", "boardId": "G1", "marketId": "STX", "symbol": "SHS", "time": T,
       "bid": [{"price": 13.4, "qtty": 46690}, {"price": 13.3, "qtty": 116990}],
       "offer": [{"price": 13.5, "qtty": 49560}, {"price": 0, "qtty": 0}], "totalBidQtty": 520330, "totalOfferQtty": 771850}
EXTRA = {"T": "te", "avgPrice": 13.41, "boardId": "G1", "grossTradeAmount": 6.52008, "highestPrice": 13.6,
         "lowestPrice": 13.2, "marketId": "STX", "matchPrice": 13.5, "matchQtty": 40, "openPrice": 13.4, "side": "BUY",
         "symbol": "SHS", "time": T, "totalVolumeTraded": 48620}
# `foreign` tính bằng cổ phiếu (HPG 25/11/2026 09:27: NN mua 162.700, bán 567.300 trong tổng KL 1.411.200)
FOREIGN = {"symbol": "HPG", "boardId": "G1", "time": T, "totalBuyVolume": 162700, "totalSellVolume": 567300,
           "foreignerOrderLimitQuantity": 2292445493}


def test_doc_buoc_gia_hose_don_vi_10_co_phieu():
    """Khối lượng mức giá `qtty` theo 10 cổ phiếu; giờ `{Seconds, Nanos}`; HOSE không có dư mua, dư bán."""
    symbol, book = parse_depth(HPG, SEEN)
    assert symbol == "HPG" and isinstance(book, Book)
    assert book.bid[0] == Level(20.5, 45000) and book.offer[-1] == Level(20.65, 27100)
    assert (book.total_bid, book.total_offer) == (None, None)
    assert book.day == date(2026, 11, 25) and book.updated.strftime("%H:%M:%S") == "09:15:41"


def test_doc_buoc_gia_hnx_co_du_mua_bo_muc_trong():
    _, book = parse_depth(SHS, SEEN)
    assert (book.total_bid, book.total_offer) == (5203300, 7718500)
    assert book.offer == (Level(13.5, 495600),)            # mức giá 0 là mức trống


def test_doc_lenh_khop_gia_tri_ty_dong():
    """GT tính bằng tỷ đồng: 486.200 cp x 13,41 nghìn = 6,52 tỷ, khớp với `grossTradeAmount`."""
    _, trade = parse_depth(EXTRA, SEEN)
    assert isinstance(trade, Trade)
    assert (trade.price, trade.qty, trade.volume, trade.side) == (13.5, 400, 486200, "buy")
    assert round(trade.value) == 6_520_080_000
    assert abs(trade.volume * trade.avg * 1000 - trade.value) / trade.value < 0.001


def test_doc_nuoc_ngoai_va_bo_bang_khac():
    _, f = parse_depth(FOREIGN, SEEN)
    assert isinstance(f, Foreign) and (f.buy, f.sell, f.room) == (162700, 567300, 2292445493)
    assert parse_depth({**HPG, "boardId": "G4"}, SEEN) is None          # lô lẻ
    assert parse_depth({"symbol": "HPG", "T": "x"}, SEEN) is None
    assert parse_depth({**HPG, "time": 1795572941}, SEEN)[1].updated == datetime.fromtimestamp(1795572941, TZ)


def test_secdef_co_tran_san():
    row = {"boardId": "G1", "basicPrice": 20.45, "ceilingPrice": 21.85, "floorPrice": 19.05, "marketId": "STO"}
    assert parse_secdef([row]) == Info(20.45, "HOSE", 21.85, 19.05)


def test_khung_hose_cong_cac_muc_va_chua_khop_thi_lay_nen():
    """HOSE: dư mua, dư bán cộng các mức đang hiện và báo `totals_from_levels`; chưa có lệnh khớp trên luồng thì thấp,
    cao, KL lấy từ nến hôm nay, không có TB, GT."""
    _, book = parse_depth(HPG, SEEN)
    candle = Candle(SEEN.date(), 20.4, 20.6, 20.35, 20.5, 1_234_500, SEEN)
    out = depth_view(book, None, None, Info(20.45, "HOSE", 21.85, 19.05), candle, SEEN)
    assert out["status"] == "live" and (out["ref"], out["ceiling"], out["floor"]) == (20.45, 21.85, 19.05)
    assert out["total_bid"] == 45000 + 198700 + 235800 and out["totals_from_levels"]
    assert out["bid"][0] == {"price": 20.5, "qty": 45000}
    assert out["trade"]["low"] == 20.35 and out["trade"]["volume"] == 1_234_500 and out["trade"]["avg"] is None
    assert out["foreign"] is None


def test_khung_trang_thai_theo_phien_va_bo_du_lieu_hom_truoc():
    _, book = parse_depth(SHS, SEEN)
    _, trade = parse_depth(EXTRA, SEEN)
    out = depth_view(book, trade, None, None, None, SEEN)
    assert not out["totals_from_levels"] and out["trade"]["avg"] == 13.41
    assert depth_view(book, trade, None, None, None, SEEN.replace(hour=15, minute=30))["status"] == "closed"
    tomorrow = depth_view(book, trade, None, None, None, SEEN + timedelta(days=1))
    assert tomorrow["status"] == "waiting" and tomorrow["bid"] == [] and tomorrow["trade"] is None


def test_hub_dang_ky_kenh_buoc_gia_rieng_va_bo_khi_dong_khung():
    """Mở khung Bước giá chỉ đăng ký ba kênh bước giá, không đăng ký nến; hết hạn thì đóng kết nối."""
    clock = {"t": 0.0}
    ws = FakeWs([{"action": "welcome"}, {"action": "auth_success"}, HPG, FOREIGN])

    async def connect(url: str) -> FakeWs:
        return ws

    hub = RealtimeHub(KEY, SECRET, connect=connect, clock=lambda: SEEN, monotonic=lambda: clock["t"])

    async def scenario() -> None:
        hub.touch_depth("HPG")
        task = asyncio.create_task(hub.run())
        for _ in range(100):
            await asyncio.sleep(0.01)
            if "HPG" in hub.foreigns:
                break
        out = hub.depth("HPG")
        assert out["status"] == "live" and out["bid"][0]["qty"] == 45000 and out["foreign"]["buy"] == 162700
        clock["t"] = LEASE_SECONDS + 1
        await asyncio.wait_for(task, timeout=3)

    asyncio.run(scenario())
    sub = ws.sent[1]
    assert sub["action"] == "subscribe"
    assert [c["name"] for c in sub["channels"]] == list(DEPTH_CHANNELS) and sub["channels"][0]["symbols"] == ["HPG"]
    assert all(m["channels"][0]["name"] != "ohlc.1D.json" for m in ws.sent[1:])
    assert ws.closed and hub.depth_subscribed == set()


def test_api_buoc_gia_cho_admin(tmp_path, db_url):
    c, _, rest, last, now = demo_client(tmp_path, db_url)
    out = c.get("/api/realtime/DEMO/depth").json()
    assert out["status"] == "waiting" and out["bid"] == [] and out["ref"] == last["c"]
    assert out["trade"]["volume"] == 3000                           # nến 1 phút REST khi chưa có lệnh khớp trên luồng
    hub = c.app.state.realtime_hub
    assert "DEMO" in hub.depth_leases and "DEMO" not in hub.leases
    hub.on_message({**HPG, "symbol": "DEMO", "time": now.timestamp()})
    assert c.get("/api/realtime/DEMO/depth").json()["status"] == "live"
    rows = c.app.state.realtime_log.sessions(USER)
    assert len(rows) == 1 and rows[0]["started_at"].startswith(now.date().isoformat())


def test_api_buoc_gia_chi_admin_thanh_vien_va_khi_bat(tmp_path, db_url):
    """#98: thành viên kích hoạt bằng mã mời xem được Bước giá; tài khoản chưa kích hoạt thì 403."""
    c, mailer, rest, _, _ = demo_client(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    agree(c)
    assert c.get("/api/realtime/DEMO/depth").status_code == 200
    with c.app.state.auth._db.connect(write=True) as conn:
        conn.execute("UPDATE accounts SET activated_at = NULL WHERE login = ?", ("lan@vidu.vn",))
    r = c.get("/api/realtime/DEMO/depth")
    assert r.status_code == 403 and r.json()["code"] == "realtime_members_only"
    (tmp_path / "tat").mkdir()
    off, *_ = demo_client(tmp_path / "tat", db_url, enabled=False)
    r = off.get("/api/realtime/DEMO/depth")
    assert r.status_code == 403 and r.json()["code"] == "realtime_disabled"


def tick(second: int, price: float, qtty: int, total: int, side: str = "BUY") -> dict:
    return {**EXTRA, "matchPrice": price, "matchQtty": qtty, "totalVolumeTraded": total, "side": side,
            "time": {"Seconds": T["Seconds"] + second, "Nanos": 0}}


def test_lenh_khop_theo_thoi_gian_va_muc_gia():
    """Danh sách khớp mới nhất trước, chênh so với tham chiếu; KL theo mức giá cao xuống thấp; tổng mua, bán chủ động;
    message lặp (tổng KL không tăng) và message của ngày khác bị bỏ."""
    msgs = [tick(0, 13.5, 40, 48620), tick(1, 13.5, 40, 48620), tick(2, 13.4, 190, 48810, "SELL"),
            tick(3, 13.6, 10, 48820), tick(4, 13.4, 5, 48825, "")]
    trades = [parse_depth(m, SEEN)[1] for m in msgs]
    tape = Tape(trades[0].day, trades[0].updated)
    assert [tape.add(x) for x in trades] == [True, False, True, True, True]
    out = depth_view(None, trades[-1], None, Info(13.4, "HNX"), None, SEEN, tape)
    assert [x["price"] for x in out["trades"]] == [13.4, 13.6, 13.4, 13.5]
    assert out["trades"][1] == {"time": "2026-11-25T09:15:44+07:00", "price": 13.6, "qty": 100, "side": "buy",
                                "change": 0.2}
    assert out["price_levels"] == [{"price": 13.6, "qty": 100, "buy": 100, "sell": 0},
                                   {"price": 13.5, "qty": 400, "buy": 400, "sell": 0},
                                   {"price": 13.4, "qty": 1950, "buy": 0, "sell": 1900}]   # KL không rõ bên vẫn cộng
    assert out["active"] == {"buy": 500, "sell": 1900} and out["since"] == "2026-11-25T09:15:41+07:00"
    assert depth_view(None, None, None, None, None, SEEN + timedelta(days=1), tape)["trades"] == []


def test_hub_gom_lenh_khop_va_dem_lai_khi_mo_lai_khung():
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    hub.on_message([tick(0, 13.5, 40, 48620), tick(2, 13.4, 190, 48810, "SELL")])
    assert len(hub.depth("SHS")["trades"]) == 2

    async def resubscribe() -> None:
        hub.depth_subscribed = set()
        await hub._sync(FakeWs([]), set(), {"SHS"})

    asyncio.run(resubscribe())
    assert hub.depth("SHS")["trades"] == [] and hub.depth("SHS")["active"] is None


def test_hub_hoi_tham_chieu_cho_ma_chi_nghe_lenh_khop_moi_ngay_mot_lan():
    """Mã chỉ được nghe cả phiên (chưa ai mở Bước giá) không qua `prime`: thiếu tham chiếu thì +/- và màu giá trống."""
    import json
    calls = []

    def transport(url: str, headers: dict) -> tuple[int, bytes]:
        calls.append(url)
        row = {"boardId": "G1", "basicPrice": 13.2, "ceilingPrice": 14.5, "floorPrice": 11.9, "marketId": "STX"}
        return 200, json.dumps([row]).encode()

    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN, transport=transport)
    assert hub.fill_info() == 0                       # chưa có lệnh khớp: không hỏi
    hub.on_message([EXTRA])
    assert hub.depth("SHS")["ref"] is None
    assert hub.fill_info() == 1 and calls[-1].endswith("/price/SHS/secdef")
    out = hub.depth("SHS")
    assert (out["ref"], out["ceiling"], out["floor"]) == (13.2, 14.5, 11.9)
    assert out["trades"][0]["change"] == 0.3
    assert hub.fill_info() == 0 and len(calls) == 1   # mỗi ngày một lần


def test_dong_gia_so_voi_tham_chieu_va_khoi_luong():
    info = Info(13.2, "HNX", 14.5, 11.9)
    _, trade = parse_depth(EXTRA, SEEN)
    q = quote_view(trade, None, info, SEEN)
    assert q["price"] == 13.5 and q["ref"] == 13.2 and q["change"] == 0.3 and q["change_pct"] == 2.27
    assert q["qty"] == 400 and q["side"] == "buy" and q["volume"] == 486200 and round(q["value"]) == 6_520_080_000
    assert q["ceiling"] == 14.5 and q["floor"] == 11.9
    # Chưa có lệnh khớp trên luồng: lấy nến hôm nay, không có KL lệnh cuối, GT
    candle = Candle(SEEN.date(), 13.4, 13.6, 13.1, 13.1, 50000, SEEN)
    q = quote_view(None, candle, info, SEEN)
    assert q["price"] == 13.1 and q["change"] == -0.1 and q["change_pct"] == -0.76 and q["qty"] is None
    assert q["volume"] == 50000 and q["value"] is None
    # Dữ liệu hôm trước thì không có dòng giá
    assert quote_view(trade, candle, info, SEEN + timedelta(days=1)) is None


def test_api_nen_realtime_kem_dong_gia(tmp_path, db_url):
    c, _, _, last, now = demo_client(tmp_path, db_url)
    out = c.get("/api/realtime/DEMO").json()
    assert out["status"] == "live" and out["quote"]["price"] == last["c"] and out["quote"]["change"] == 0
    assert out["quote"]["volume"] == 3000 and out["quote"]["qty"] is None
    hub = c.app.state.realtime_hub
    assert "DEMO" in hub.depth_leases                   # đăng ký `tick_extra` để có KL lệnh khớp cuối
    hub.on_message({**EXTRA, "symbol": "DEMO", "matchPrice": round(last["c"] + 0.5, 2), "time": now.timestamp()})
    q = c.get("/api/realtime/DEMO").json()["quote"]
    assert q["change"] == 0.5 and q["qty"] == 400 and q["side"] == "buy" and q["value"] is not None


def test_hub_hoi_tham_chieu_cho_ma_moi_co_buoc_gia():
    """Đầu phiên mã Bảng giá mới có dư mua bán, chưa khớp: vẫn hỏi `secdef` để dòng có Trần, Sàn, TC hôm nay."""
    import json
    calls = []

    def transport(url: str, headers: dict) -> tuple[int, bytes]:
        calls.append(url)
        row = {"boardId": "G1", "basicPrice": 20.3, "ceilingPrice": 21.7, "floorPrice": 18.9, "marketId": "STO"}
        return 200, json.dumps([row]).encode()

    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN, transport=transport)
    hub.on_message([HPG])
    assert hub.fill_info() == 1 and calls[-1].endswith("/price/HPG/secdef")
    assert hub.depth("HPG")["ref"] == 20.3 and hub.depth("HPG")["trade"] is None
    assert hub.fill_info() == 0 and len(calls) == 1
