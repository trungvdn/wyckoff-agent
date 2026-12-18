"""Chỉ số realtime cho thẻ chỉ số ở Bảng giá: đọc tin `market_index` (`T: "mi"`) và nến phút `ohlc.1` của chỉ số,
đăng ký kênh theo hạn xem, ghép với REST trong `indices_view`. Tin lấy từ kết nối production ngày 30/11/2026 10:38; DNSE
là bản giả, không gọi mạng."""
from __future__ import annotations

import asyncio
from datetime import date, datetime, time, timedelta

from tests.test_market_indices import Source, bar
from tests.test_realtime import KEY, SECRET, FakeWs
from wyckoff.market_indices import IndexIntraday, indices_view
from wyckoff.paper.calendar import TZ
from wyckoff.realtime import (INDEX_CHANNELS, INDEX_LEASE_SECONDS, INDEX_OHLC_CHANNEL, INDEX_SYMBOLS, RealtimeHub,
                              parse_index_minute, parse_market_index)

DAY = date(2026, 11, 30)
SEEN = datetime(2026, 11, 30, 10, 38, 20, tzinfo=TZ)
MI_VNINDEX = {"T": "mi", "blkTrdAccTrdVal": 794.937888, "blkTrdAccTrdVol": 38301058, "changedRatio": -0.38,
              "changedValue": -6.300000000000182, "contauctAccTrdVal": 2164.98314428, "contauctAccTrdVol": 104601330,
              "currencyCode": "VND", "fluctuationDownIssueCount": 146, "fluctuationDownIssueVolume": 67127953,
              "fluctuationLowerLimitIssueCount": 6, "fluctuationSteadinessIssueCount": 59,
              "fluctuationSteadinessIssueVolume": 20346723, "fluctuationUpIssueCount": 116,
              "fluctuationUpIssueVolume": 55402513, "fluctuationUpperLimitIssueCount": 2,
              "grossTradeAmount": 2959.92103228, "highestValueIndexes": 1666.5, "indexName": "VNINDEX",
              "indexTypeCode": "001", "lowestValueIndexes": 1647.16, "marketId": "STO", "marketIndexClass": "HSX",
              "multicastReceiveTime": {"Nanos": 56563380, "Seconds": 1796009860}, "priorValueIndexes": 1653.9,
              "totalVolumeTraded": 142902388, "tradingSessionId": "40",
              "transactTime": {"Nanos": 15000000, "Seconds": 1796009895}, "valueIndexes": 1647.6}
# VN30 không gửi số mã trần, sàn
MI_VN30 = {"T": "mi", "fluctuationDownIssueCount": 13, "fluctuationSteadinessIssueCount": 4,
           "fluctuationUpIssueCount": 13, "grossTradeAmount": 1782.35847085, "highestValueIndexes": 1767.25,
           "indexName": "VN30", "lowestValueIndexes": 1750.62, "priorValueIndexes": 1753.53,
           "totalVolumeTraded": 63811756, "transactTime": {"Nanos": 4000000, "Seconds": 1796009895},
           "valueIndexes": 1751.09}
B_VNINDEX = {"T": "b", "close": 1647.6, "high": 1647.6, "lastUpdated": 1796009895, "low": 1647.16, "open": 1647.39,
             "resolution": "1", "symbol": "VNINDEX", "time": 1796009880, "type": "INDEX", "volume": 212688}


def test_doc_tin_market_index_va_nen_phut_chi_so():
    t = parse_market_index(MI_VNINDEX)
    assert (t.name, t.value, t.prior, t.high, t.low) == ("VNINDEX", 1647.6, 1653.9, 1666.5, 1647.16)
    assert t.volume == 142_902_388 == 104_601_330 + 38_301_058          # khớp lệnh cộng thỏa thuận
    assert t.value_vnd == 2_959_921_032_280                              # tỷ đồng -> đồng
    assert (t.advances, t.declines, t.unchanged, t.ceilings, t.floors) == (116, 146, 59, 2, 6)
    assert t.updated == datetime(2026, 11, 30, 10, 38, 15, 15000, tzinfo=TZ)
    v30 = parse_market_index(MI_VN30)
    assert (v30.advances, v30.declines, v30.unchanged, v30.ceilings, v30.floors) == (13, 13, 4, None, None)
    sym, b = parse_index_minute(B_VNINDEX)
    assert sym == "VNINDEX" and b.at == datetime(2026, 11, 30, 10, 38, tzinfo=TZ) and (b.close, b.volume) == (1647.6, 212688)
    # Nến ngày của cổ phiếu (`ohlc.1D`) không phải nến phút chỉ số; tin khác loại thì bỏ
    assert parse_index_minute({**B_VNINDEX, "resolution": "1D"}) is None
    assert parse_index_minute({**B_VNINDEX, "type": "STOCK"}) is None
    assert parse_market_index({**MI_VNINDEX, "valueIndexes": None}) is None


def test_hub_giu_tin_moi_nhat_va_nen_phut_trong_ngay():
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    hub.on_message([MI_VNINDEX, B_VNINDEX, {**B_VNINDEX, "close": 1647.7, "volume": 244304}])
    older = {**MI_VNINDEX, "valueIndexes": 1600.0, "transactTime": {"Seconds": 1796009800, "Nanos": 0}}
    hub.on_message(older)                                               # tin cũ đến sau không đè tin mới
    tick, bars = hub.index_live("VNINDEX", DAY)
    assert tick.value == 1647.6 and [(b.close, b.volume) for b in bars] == [(1647.7, 244304)]   # cùng phút: tin sau thay
    assert hub.index_live("VNINDEX", DAY + timedelta(days=1)) == (None, [])
    assert hub.index_live("VN30", DAY) == (None, [])


def test_hub_dang_ky_kenh_chi_so_theo_han_xem():
    now = [0.0]
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN, monotonic=lambda: now[0])
    ws = FakeWs([])
    assert not hub.wanted_index()
    hub.touch_index()
    assert hub.wanted_index()

    async def sync(index: bool) -> None:
        await hub._sync(ws, set(), set(), set(), index)

    asyncio.run(sync(True))
    sub = ws.sent[-1]
    assert sub["action"] == "subscribe"
    names = {c["name"]: c["symbols"] for c in sub["channels"]}
    assert all(names[n] == [] for n in INDEX_CHANNELS) and names[INDEX_OHLC_CHANNEL] == list(INDEX_SYMBOLS)
    assert hub.index_subscribed and hub.index_since == SEEN
    asyncio.run(sync(True))
    assert len(ws.sent) == 1                                            # đã đăng ký: không gửi lại
    now[0] = INDEX_LEASE_SECONDS + 1
    assert not hub.wanted_index()
    asyncio.run(sync(False))
    assert ws.sent[-1]["action"] == "unsubscribe" and not hub.index_subscribed


def test_the_chi_so_lay_so_tu_luong_va_noi_duong_diem():
    """10:38: REST trễ chưa có nến hôm nay (đã lùi về phiên trước), luồng có `market_index` và nến phút: thẻ dùng số của
    luồng (giá trị thật, độ rộng trong phiên), đường điểm của hôm nay, không còn cờ phiên trước."""
    prev = date(2026, 11, 27)
    src = Source({prev: [bar(prev, 14, 45, 1653.9, 500)], DAY: []})
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    hub.on_message([MI_VNINDEX, B_VNINDEX])
    out = indices_view(IndexIntraday(src.minutes, src.ref), {"rows": [], "session_day": prev.isoformat()}, {}, SEEN,
                       hub.index_live)
    cards = {c["id"]: c for c in out["indices"]}
    vn = cards["VNINDEX"]
    assert vn["source"] == "realtime" and not vn["previous_session"] and vn["points_day"] == DAY.isoformat()
    assert (vn["current_index"], vn["ref_index"], vn["change"], vn["change_pct"]) == (1647.6, 1653.9, -6.3, -0.38)
    assert vn["total_volume"] == 142_902_388 and vn["total_value"] == 2_959_921_032_280 and not vn["value_estimated"]
    assert vn["breadth"] == {"advances": 116, "ceilings": 2, "unchanged": 59, "declines": 146, "floors": 6}
    assert vn["breadth_session"] == DAY.isoformat() and [{k: p[k] for k in ("t", "index", "volume")} for p in vn["points"]] == [{"t": "10:35", "index": 1647.6, "volume": 212688}]
    # Chỉ số chưa có gì trên luồng vẫn đi đường REST (ở đây lùi về phiên trước)
    assert cards["VN30"]["source"] == "rest" and cards["VN30"]["previous_session"]


def test_ghep_duong_diem_rest_va_luong():
    """REST đã có 09:15–09:20, luồng bắt đầu nghe giữa khung 09:20: khung trùng lấy đóng cửa của luồng, KL lớn hơn."""
    src = Source({DAY: [bar(DAY, 9, 15, 1650.0, 1000), bar(DAY, 9, 21, 1648.0, 300)]})
    hub = RealtimeHub(KEY, SECRET, clock=lambda: SEEN)
    minute = lambda hh, mm, close, vol: {**B_VNINDEX, "time": int(datetime.combine(DAY, time(hh, mm), TZ).timestamp()),   # noqa: E731
                                         "close": close, "volume": vol}
    hub.on_message([minute(9, 23, 1649.0, 100), minute(9, 26, 1651.0, 50)])
    out = indices_view(IndexIntraday(src.minutes, src.ref), {"rows": [], "session_day": None}, {},
                       datetime.combine(DAY, time(9, 27), TZ), hub.index_live)
    vn = out["indices"][0]
    assert [(p["t"], p["index"], p["volume"]) for p in vn["points"]] == [
        ("09:15", 1650.0, 1000), ("09:20", 1649.0, 300), ("09:25", 1651.0, 50)]
    assert vn["ref_index"] == 1640.0 and vn["current_index"] == 1651.0 and vn["total_volume"] == 1350
    assert vn["total_value"] is None                                    # chưa có `market_index`: không ước tính lại


def test_api_moi_nguoi_dung_nhan_chi_so_tu_luong(tmp_path, db_url):
    """Máy chủ bật realtime: người dùng thường (không phải admin) gọi thẻ chỉ số thì hub gia hạn nghe kênh chỉ số và thẻ
    lấy số của luồng."""
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url, realtime=True, dnse_md_api_key=KEY, dnse_md_api_secret=SECRET)
    src = Source({DAY: []})
    c.app.state.index_intraday = IndexIntraday(src.minutes, src.ref)
    c.app.state.paper_clock = lambda: SEEN
    c.app.state.realtime_clock = lambda: SEEN
    c.app.state.realtime_autostart = False
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/market/indices-intraday").json()
    hub = c.app.state.realtime_hub
    assert hub.wanted_index() and body["indices"][0]["source"] == "rest"     # chưa có tin nào trên luồng
    hub.on_message(MI_VNINDEX)
    vn = c.get("/api/market/indices-intraday").json()["indices"][0]
    assert vn["source"] == "realtime" and vn["current_index"] == 1647.6 and vn["total_value"] == 2_959_921_032_280


def test_api_tat_realtime_khong_tao_hub(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url, realtime=False)
    src = Source()
    c.app.state.index_intraday = IndexIntraday(src.minutes, src.ref)
    c.app.state.paper_clock = lambda: SEEN
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/market/indices-intraday").json()
    assert c.app.state.realtime_hub is None and all(x["source"] == "rest" for x in body["indices"])
