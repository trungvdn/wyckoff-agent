"""Nến realtime từ DNSE (#70, docs/broker-dnse.md#nến-realtime-70): đọc message và REST, trạng thái, gộp nến tuần, giá
đã điều chỉnh, kết nối theo người xem, chỉ admin, nhật ký, không đụng phân tích. DNSE là bản giả, không gọi mạng."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import USER, agree, login
from wyckoff.realtime import (LEASE_SECONDS, Candle, Info, RealtimeHub, candle_from_minutes,
                              in_session, parse_ohlc, parse_secdef, realtime_bar)

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
KEY = "khoa-md-thu-1234"
SECRET = "bi-mat-md-thu-5678"
FRIDAY = datetime(2026, 11, 20, 11, 1, 36, tzinfo=TZ)


def stamp(d: datetime) -> int:
    return int(d.timestamp())


# Message thật của kênh ohlc.1D (thử ngày 20/11/2026, output/dnse_probe/20261120_110125.jsonl)
OHLC = {"T": "b", "close": 20.35, "high": 20.45, "lastUpdated": stamp(FRIDAY), "low": 20.15, "open": 20.3,
        "resolution": "1D", "symbol": "HPG", "time": stamp(FRIDAY.replace(hour=9, minute=0, second=0)), "type": "STOCK",
        "volume": 5613500}
TICK = {"T": "t", "symbol": "HPG", "matchPrice": 20.35, "matchQtty": 10, "totalVolumeTraded": 561350}


def test_doc_message_nen_ngay():
    """Giá nghìn đồng, `time` là đầu phiên, `volume` tổng từ đầu ngày tính bằng cổ phiếu; message tick bị bỏ qua."""
    symbol, candle = parse_ohlc(OHLC)
    assert symbol == "HPG"
    assert (candle.day, candle.o, candle.h, candle.l, candle.c, candle.v) == (date(2026, 11, 20), 20.3, 20.45, 20.15, 20.35, 5613500)
    assert candle.updated == FRIDAY
    assert parse_ohlc(TICK) is None
    assert parse_ohlc({**OHLC, "resolution": "1W"}) is None
    assert parse_ohlc({**OHLC, "close": None}) is None


def test_gop_nen_1_phut_cua_hom_nay():
    """Ảnh chụp ban đầu: chỉ lấy nến 1 phút của ngày đó, mở cửa phút đầu, đóng cửa phút cuối, volume cộng dồn."""
    nine = FRIDAY.replace(hour=9, minute=0, second=0)
    yesterday = nine - timedelta(days=1)
    data = {"t": [stamp(yesterday), stamp(nine + timedelta(minutes=2)), stamp(nine), stamp(nine + timedelta(minutes=1))],
            "o": [99, 20.4, 20.3, 20.35], "h": [99, 20.5, 20.35, 20.4], "l": [1, 20.3, 20.2, 20.3],
            "c": [99, 20.45, 20.35, 20.3], "v": [5, 300, 100, 200]}
    c = candle_from_minutes(data, nine.date())
    assert (c.o, c.h, c.l, c.c, c.v) == (20.3, 20.5, 20.2, 20.45, 600)
    assert c.updated == nine + timedelta(minutes=3)
    assert candle_from_minutes({"t": [], "o": [], "h": [], "l": [], "c": [], "v": []}, nine.date()) is None


def test_doc_secdef_lay_bang_lo_chan():
    rows = [{"boardId": "G4", "basicPrice": 1, "marketId": "STO"}, {"boardId": "G1", "basicPrice": 20.45, "marketId": "STO"}]
    assert parse_secdef(rows) == Info(20.45, "HOSE")
    assert parse_secdef([]) == Info(None, None)
    assert parse_secdef({"boardId": "G1", "basicPrice": 10.5, "marketId": "UPX"}) == Info(10.5, "UPCOM")


def test_gio_giao_dich():
    assert in_session(FRIDAY)
    assert not in_session(FRIDAY.replace(hour=8, minute=59))
    assert not in_session(FRIDAY.replace(hour=15, minute=5))
    assert not in_session(FRIDAY + timedelta(days=1))   # thứ 7


def candle(**kw) -> Candle:
    base = dict(day=FRIDAY.date(), o=20.3, h=20.45, l=20.15, c=20.35, v=5613500, updated=FRIDAY)
    return Candle(**{**base, **kw})


LAST = {"t": "2026-11-19", "o": 20.45, "h": 20.6, "l": 20.3, "c": 20.45, "v": 15354200}
WEEK = {"t": "2026-11-19", "o": 21.1, "h": 21.2, "l": 20.3, "c": 20.45, "v": 60197600}


def test_trang_thai_va_nen_ngay():
    out = realtime_bar(candle(), Info(20.45, "HOSE"), LAST, None, "1D", FRIDAY)
    assert out["status"] == "live" and out["note"] is None
    assert out["bar"] == {"t": "2026-11-20", "o": 20.3, "h": 20.45, "l": 20.15, "c": 20.35, "v": 5613500}
    assert out["updated"] == "2026-11-20T11:01:36+07:00"
    assert realtime_bar(None, None, LAST, None, "1D", FRIDAY)["status"] == "waiting"
    assert realtime_bar(None, None, LAST, None, "1D", FRIDAY.replace(hour=16))["status"] == "closed"
    stale = candle(day=date(2026, 11, 19))   # nến của hôm qua còn trong RAM
    assert realtime_bar(stale, None, LAST, None, "1D", FRIDAY)["status"] == "waiting"


def test_cache_da_co_nen_hom_nay_thi_dong():
    out = realtime_bar(candle(), None, {**LAST, "t": "2026-11-20"}, None, "1D", FRIDAY)
    assert out["status"] == "closed" and out["bar"] is None


def test_gop_vao_nen_tuan_hien_tai():
    """Khung 1W: server gộp nến hôm nay vào nến tuần (nhãn là phiên cuối), sang tuần mới thì nến tuần chỉ có hôm nay."""
    out = realtime_bar(candle(), Info(20.45, "HOSE"), LAST, WEEK, "1W", FRIDAY)
    assert out["bar"] == {"t": "2026-11-20", "o": 21.1, "h": 21.2, "l": 20.15, "c": 20.35, "v": 60197600 + 5613500}
    old = {**WEEK, "t": "2026-11-13"}
    assert realtime_bar(candle(), Info(20.45, "HOSE"), LAST, old, "1W", FRIDAY)["bar"]["o"] == 20.3


def test_gia_da_dieu_chinh_thi_giu_lai():
    """Giá tham chiếu lệch giá đóng cửa cuối quá một bước giá, hoặc không có tham chiếu mà mở cửa vượt biên độ sàn."""
    assert realtime_bar(candle(), Info(20.5, "HOSE"), LAST, None, "1D", FRIDAY)["status"] == "live"   # đúng một bước
    held = realtime_bar(candle(), Info(18.6, "HOSE"), LAST, None, "1D", FRIDAY)
    assert held["status"] == "held" and held["bar"] is None and "điều chỉnh" in held["note"]
    assert realtime_bar(candle(o=18.9), None, LAST, None, "1D", FRIDAY)["status"] == "held"          # -7,6% trên HOSE
    assert realtime_bar(candle(o=19.1), None, LAST, None, "1D", FRIDAY)["status"] == "live"          # -6,6%
    assert realtime_bar(candle(o=18.9), Info(None, "UPCOM"), LAST, None, "1D", FRIDAY)["status"] == "live"


class FakeWs:
    """Kết nối WebSocket giả: phát lần lượt các message trong `script`, rồi im lặng; ghi lại message đã gửi."""

    def __init__(self, script: list[dict]) -> None:
        self.script = list(script)
        self.sent: list[dict] = []
        self.closed = False

    async def recv(self) -> str:
        if self.script:
            return json.dumps(self.script.pop(0))
        await asyncio.sleep(3600)

    async def send(self, raw: str) -> None:
        self.sent.append(json.loads(raw))

    async def close(self) -> None:
        self.closed = True


def test_hub_xac_thuc_dang_ky_va_dong_khi_het_nguoi_xem():
    """Một kết nối cho mọi người xem: xác thực, đăng ký đúng mã, giữ nến mới nhất; hết hạn xem thì đóng và dừng."""
    clock = {"t": 0.0}
    ws = FakeWs([{"action": "welcome", "session_id": "s"}, {"action": "auth_success"}, OHLC, TICK])
    opened: list[str] = []

    async def connect(url: str) -> FakeWs:
        opened.append(url)
        return ws

    hub = RealtimeHub(KEY, SECRET, "wss://md.dnse.test/v1/stream", connect=connect, clock=lambda: FRIDAY,
                      monotonic=lambda: clock["t"])

    async def scenario() -> None:
        hub.touch("HPG")
        task = asyncio.create_task(hub.run())
        for _ in range(50):
            await asyncio.sleep(0.01)
            if hub.candle("HPG"):
                break
        assert hub.candle("HPG").c == 20.35
        clock["t"] = LEASE_SECONDS + 1   # không ai gọi API nữa
        await asyncio.wait_for(task, timeout=3)

    asyncio.run(scenario())
    assert opened == ["wss://md.dnse.test/v1/stream"]
    auth = ws.sent[0]
    assert auth["action"] == "auth" and auth["api_key"] == KEY
    raw = f"{KEY}:{auth['timestamp']}:{auth['nonce']}".encode()
    assert auth["signature"] == hmac.new(SECRET.encode(), raw, hashlib.sha256).hexdigest()
    assert ws.sent[1] == {"action": "subscribe", "channels": [{"name": "ohlc.1D.json", "symbols": ["HPG"]}]}
    assert ws.closed and hub.subscribed == set()


def test_hub_khong_ket_noi_ngoai_gio():
    async def connect(url: str):
        raise AssertionError("không được kết nối ngoài giờ giao dịch")

    hub = RealtimeHub(KEY, SECRET, connect=connect, clock=lambda: FRIDAY.replace(hour=16), monotonic=lambda: 10**6)

    async def scenario() -> None:
        hub.touch("HPG")
        hub.leases["HPG"] = 0   # hết hạn ngay để vòng lặp dừng
        await asyncio.wait_for(hub.run(), timeout=3)

    asyncio.run(scenario())


class FakeRest:
    """REST giả của DNSE production: secdef và nến 1 phút; ghi lại đường dẫn đã gọi, kiểm có chữ ký."""

    def __init__(self, ref: float, minutes: dict) -> None:
        self.ref, self.minutes, self.calls = ref, minutes, []

    def __call__(self, url: str, headers: dict[str, str]) -> tuple[int, bytes]:
        assert KEY in headers["X-Signature"]
        self.calls.append(url)
        if "/secdef" in url:
            return 200, json.dumps([{"boardId": "G1", "basicPrice": self.ref, "marketId": "STO"}]).encode()
        return 200, json.dumps(self.minutes).encode()


def demo_client(tmp_path, db_url, *, enabled: bool = True):
    kw = dict(realtime=enabled, dnse_md_api_key=KEY if enabled else "", dnse_md_api_secret=SECRET if enabled else "")
    c, mailer = make(tmp_path, db_url, **kw)
    assert login(c).status_code == 200
    agree(c)
    last = c.get("/api/analysis/DEMO").json()["bars"][-1]
    day = date.fromisoformat(last["t"]) + timedelta(days=1)
    while day.weekday() >= 5:
        day += timedelta(days=1)
    now = datetime(day.year, day.month, day.day, 10, 30, tzinfo=TZ)
    nine = now.replace(hour=9, minute=0)
    rest = FakeRest(last["c"], {"t": [stamp(nine), stamp(nine + timedelta(minutes=1))], "o": [last["c"], last["c"]],
                                "h": [last["c"] * 1.01] * 2, "l": [last["c"] * 0.99] * 2, "c": [last["c"]] * 2, "v": [1000, 2000]})
    c.app.state.realtime_transport = rest
    c.app.state.realtime_clock = lambda: now
    c.app.state.realtime_autostart = False
    return c, mailer, rest, last, now


def test_tat_mac_dinh(tmp_path, db_url):
    c, _, rest, _, _ = demo_client(tmp_path, db_url, enabled=False)
    assert c.get("/api/realtime").json() == {"enabled": False, "market_open": True}
    r = c.get("/api/realtime/DEMO")
    assert r.status_code == 403 and r.json()["code"] == "realtime_disabled"
    assert rest.calls == []


def test_admin_xem_nen_realtime_va_ghi_nhat_ky(tmp_path, db_url):
    c, _, rest, last, now = demo_client(tmp_path, db_url)
    before = c.get("/api/analysis/DEMO").json()["bars"]
    out = c.get("/api/realtime/DEMO").json()
    assert out["status"] == "live"
    assert out["bar"]["t"] == now.date().isoformat() and out["bar"]["v"] == 3000 and out["bar"]["o"] == last["c"]
    assert len(rest.calls) == 2   # secdef và nến 1 phút, chỉ một lần trong ngày
    c.get("/api/realtime/DEMO")
    assert len(rest.calls) == 2
    # Phân tích không thấy nến realtime: view model vẫn dừng ở nến đã đóng
    assert c.get("/api/analysis/DEMO").json()["bars"] == before
    rows = c.app.state.realtime_log.sessions(USER)
    assert len(rows) == 1 and rows[0]["started_at"].startswith(now.date().isoformat())
    hub = c.app.state.realtime_hub
    assert KEY not in repr(hub) and SECRET not in repr(hub)


def test_chi_admin_va_thanh_vien_kich_hoat_bang_ma_moi_xem_duoc(tmp_path, db_url):
    """#98: tài khoản đã kích hoạt bằng mã mời (nhóm thử nghiệm) xem được nến realtime; tài khoản chưa kích hoạt thì không."""
    c, mailer, rest, _, _ = demo_client(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    agree(c)
    assert c.get("/api/realtime").status_code == 200
    assert c.get("/api/realtime/DEMO").json()["status"] == "live"
    assert c.app.state.realtime_log.sessions("lan@vidu.vn")
    with c.app.state.auth._db.connect(write=True) as conn:   # tài khoản không thuộc nhóm thử nghiệm
        conn.execute("UPDATE accounts SET activated_at = NULL WHERE login = ?", ("lan@vidu.vn",))
    calls = len(rest.calls)
    for path in ("/api/realtime", "/api/realtime/DEMO"):
        r = c.get(path)
        assert r.status_code == 403 and r.json()["code"] == "realtime_members_only", path
    assert len(rest.calls) == calls


def test_khoa_khong_lot_vao_repr_settings(tmp_path, db_url):
    c, *_ = demo_client(tmp_path, db_url)
    from tests.test_auth import settings
    text = repr(settings(tmp_path, db_url, dnse_md_api_key=KEY, dnse_md_api_secret=SECRET))
    assert KEY not in text and SECRET not in text
