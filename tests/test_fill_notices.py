"""Báo lệnh DNSE khớp (#75, docs/alerts.md#lệnh-dnse-khớp): loại tin, mỗi loại một lần, không báo lệnh cũ hơn lúc bật,
gửi lỗi thì lần sau báo lại, tin không có số lượng hay giá, công tắc theo người dùng. DNSE và kênh gửi là bản giả."""
from __future__ import annotations

from datetime import datetime, timezone

from tests.test_accounts import make
from tests.test_auth import agree, login
from tests.test_dnse_trading import app_client
from wyckoff.alert_channels import MIGRATIONS as CHANNEL_MIGRATIONS, ChannelStore
from wyckoff.alerts import AlertSendError, Channel
from wyckoff.dnse import DnseError
from wyckoff.fill_notices import (Account, FillNoticeStore, format_notices, in_session, notice_kind, pending_notices,
                                  run_fill_notices)

SINCE = "2026-11-20T02:00:00+00:00"   # 09:00 giờ Việt Nam


def order(oid: str, status: str, filled: int, modified: str = "2026-11-20T10:32:00+07:00", side: str = "buy",
          symbol: str = "HPG") -> dict:
    return {"id": oid, "symbol": symbol, "side": side, "status": status, "filled": filled, "quantity": 500,
            "price": 27.05, "average_price": 27.1, "created": "2026-11-20T09:15:00+07:00", "modified": modified}


def test_loai_tin_theo_trang_thai():
    assert notice_kind(order("1", "Filled", 500)) == "filled"
    assert notice_kind(order("1", "PartiallyFilled", 200)) == "partial"
    assert notice_kind(order("1", "Canceled", 200)) == "partial"        # khớp một phần rồi hủy
    assert notice_kind(order("1", "Rejected", 0)) == "rejected"
    assert notice_kind(order("1", "New", 0)) is None
    assert notice_kind(order("1", "Canceled", 0)) is None


def test_moi_loai_bao_mot_lan_va_khong_bao_lenh_cu():
    orders = [order("1", "PartiallyFilled", 200), order("2", "Filled", 500, side="sell", symbol="FPT"),
              order("3", "Filled", 500, modified="2026-11-20T08:59:00+07:00"),        # cập nhật trước lúc bật
              order("4", "New", 0)]
    got = pending_notices(orders, set(), SINCE)
    assert [(n.order_id, n.kind) for n in got] == [("1", "partial"), ("2", "filled")]
    assert pending_notices(orders, {("1", "partial"), ("2", "filled")}, SINCE) == []
    orders[0] = order("1", "Filled", 500, modified="2026-11-20T10:40:00+07:00")
    assert [(n.order_id, n.kind) for n in pending_notices(orders, {("1", "partial"), ("2", "filled")}, SINCE)] == [("1", "filled")]
    # đã báo khớp hết thì không báo khớp một phần (ví dụ sổ lệnh trả trạng thái cũ)
    assert pending_notices([order("5", "PartiallyFilled", 100)], {("5", "filled")}, SINCE) == []


def test_tin_khong_co_so_luong_hay_gia():
    text = format_notices(pending_notices([order("1", "Filled", 500), order("2", "Rejected", 0, side="sell", symbol="FPT",
                                                                         modified="2026-11-20T03:35:00Z")], set(), SINCE))
    assert text.splitlines() == ["🔔 LỆNH DNSE", "HPG  Mua · Khớp hết · 10:32", "FPT  Bán · Bị từ chối · 10:35"]
    for leak in ("500", "27", "giá"):
        assert leak not in text.split("\n", 1)[1].replace("10:32", "").replace("10:35", "")


def test_khung_gio_giao_dich():
    vn = lambda s: datetime.fromisoformat(s)   # noqa: E731
    assert in_session(vn("2026-11-20T09:00:00+07:00")) and in_session(vn("2026-11-20T15:05:00+07:00"))
    assert not in_session(vn("2026-11-20T08:59:00+07:00")) and not in_session(vn("2026-11-20T15:06:00+07:00"))
    assert not in_session(vn("2026-11-21T10:00:00+07:00"))                    # thứ Bảy
    assert in_session(datetime(2026, 11, 20, 3, 0, tzinfo=timezone.utc))      # 10:00 giờ Việt Nam


def _account(login: str, orders: list[dict], sent: list[str], *, fail: bool = False) -> Account:
    def send(text: str) -> None:
        if fail:
            raise AlertSendError("Telegram lỗi")
        sent.append(text)
    return Account(login, "0001", SINCE, [Channel("telegram", send)], lambda: orders)


def test_mot_luot_gui_danh_dau_va_tach_nguoi_dung(db):
    store = FillNoticeStore(db, "an")
    orders = [order("1", "Filled", 500)]
    sent_an, sent_binh = [], []

    # gửi lỗi: không đánh dấu, lượt sau báo lại
    r = run_fill_notices([_account("an", orders, sent_an, fail=True)], store, dry_run=False)
    assert r[0].status == "error" and store.notified() == set()
    # chạy thử: không gửi, không đánh dấu
    assert run_fill_notices([_account("an", orders, sent_an)], store, dry_run=True)[0].status == "dry_run"
    assert sent_an == [] and store.notified() == set()

    r = run_fill_notices([_account("an", orders, sent_an), _account("binh", [order("1", "Rejected", 0)], sent_binh)],
                         store, dry_run=False)
    assert [x.status for x in r] == ["sent", "sent"]
    assert store.notified() == {("1", "filled")} and store.for_user("binh").notified() == {("1", "rejected")}
    assert "Khớp hết" in sent_an[0] and "Bị từ chối" in sent_binh[0]
    assert run_fill_notices([_account("an", orders, sent_an)], store, dry_run=False)[0].status == "quiet"
    assert len(sent_an) == 1


def test_loi_dnse_khong_dung_tai_khoan_khac(db):
    def broken() -> list[dict]:
        raise DnseError("Không kết nối được DNSE. Thử lại sau.", "dnse_unavailable")
    sent: list[str] = []
    r = run_fill_notices([Account("an", "0001", SINCE, [], broken), _account("binh", [order("2", "Filled", 100)], sent)],
                         FillNoticeStore(db, "an"), dry_run=False)
    assert [x.status for x in r] == ["error", "sent"] and len(sent) == 1


def test_cong_tac_ghi_luc_bat(db):
    clock = [1_795_132_800.0]   # 2026-11-20T00:00:00Z
    a = ChannelStore(db, "an", now=lambda: clock[0])
    assert a.settings().fills_enabled is False
    first = a.update(fills_enabled=True).fills_since
    assert first == "2026-11-20T00:00:00+00:00"
    clock[0] += 3600
    assert a.update(fills_enabled=True).fills_since == first                 # bật lại khi đang bật: giữ lúc cũ
    assert a.update(near_enabled=False).fills_since == first
    assert a.for_user("binh").settings().fills_enabled is False
    assert a.update(fills_enabled=False).fills_since is None
    assert a.update(fills_enabled=True).fills_since == "2026-11-20T01:00:00+00:00"


def test_migrate_tu_schema_cu_giu_du_lieu(db):
    db.migrate("alert_channels", CHANNEL_MIGRATIONS[:2])
    with db.connect(write=True) as c:
        c.execute("INSERT INTO user_alert_channels (user_key, telegram_chat_id, email_enabled, near_enabled, forward_enabled) "
                  "VALUES (?, ?, ?, ?, ?)", ("an", "123", 1, 0, 0))
    db._migrated.discard("alert_channels")
    s = ChannelStore(db, "an").settings()
    assert (s.telegram_chat_id, s.email_enabled, s.near_enabled, s.forward_enabled) == ("123", True, False, False)
    assert s.fills_enabled is False


def test_route_bat_tat_can_ket_noi_dnse(tmp_path, db_url, monkeypatch):
    c, _, _ = app_client(tmp_path, db_url, monkeypatch)
    s = c.get("/api/alerts/settings").json()["fills"]
    assert s == {"enabled": False, "since": None, "allowed": True, "connected": True}
    s = c.put("/api/alerts/settings", json={"fills_enabled": True}).json()["fills"]
    assert s["enabled"] is True and s["since"]
    assert c.put("/api/alerts/settings", json={"fills_enabled": False}).json()["fills"]["enabled"] is False


def test_route_chua_ket_noi_khong_bat_duoc(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    assert c.get("/api/alerts/settings").json()["fills"]["connected"] is False
    r = c.put("/api/alerts/settings", json={"fills_enabled": True})
    assert r.status_code == 422
    assert c.get("/api/alerts/settings").json()["fills"]["enabled"] is False
