"""Hỗ trợ và góp ý (docs/feedback.md): lưu góp ý, kiểm tra đầu vào, chơi thử gửi được, webhook không lộ email."""
from __future__ import annotations

from datetime import datetime

import pytest

from tests.test_accounts import make, new_user
from tests.test_trial import site, start
from wyckoff.feedback import FeedbackStore, WebhookNotifier, make_notifier, notice_text

NOW = datetime(2026, 12, 2, 9, 30)


class FakeNotifier:
    def __init__(self) -> None:
        self.sent: list[str] = []

    def send(self, text: str) -> None:
        self.sent.append(text)


def body(**kw):
    return {"category": "bug", "message": "Bảng giá không tải được mã HPG", "rating": 2, "contact": "lan@example.com",
            "page": "/dau-tu-gia-lap/bang-gia", "screen": "390x844 · dark", "confirm": True, **kw}


def test_luu_gop_y_va_kiem_tra_dau_vao(db):
    store = FeedbackStore(db, lambda: NOW)
    item = store.add("lan", "idea", "  Thêm biểu đồ \x00tuần  ", rating=5, contact="  ", page="/hanh-trinh")
    assert item.message == "Thêm biểu đồ tuần" and item.contact is None and item.created_at == "2026-12-02T09:30:00"
    assert store.recent()[0] == item
    for kw in ({"category": "spam"}, {"message": "abc"}, {"rating": 6}):
        args = {"category": "question", "message": "Chỉ số RSI là gì?", **kw}
        with pytest.raises(ValueError):
            store.add("lan", args.pop("category"), args.pop("message"), **args)
    long = store.add("lan", "question", "x" * 5000)
    assert len(long.message) == 2000


def test_tin_bao_admin_khong_co_email_hay_ten_dang_nhap(db):
    item = FeedbackStore(db, lambda: NOW).add("lan", "bug", "Lỗi " + "a" * 900, rating=1, contact="lan@example.com",
                                              page="/khoa-hoc", client="Mozilla/5.0")
    text = notice_text(item)
    assert f"#{item.id}" in text and "Báo lỗi" in text and "1/5" in text and "/khoa-hoc" in text and "tài khoản" in text
    assert "lan@example.com" not in text and "lan" not in text.split("\n")[0] and "Mozilla" not in text
    assert text.endswith("…") and len(text) < 800


def test_webhook_theo_dich_vu():
    assert WebhookNotifier("https://api.telegram.org/bot1:x/sendMessage?chat_id=5").payload("hi") == {"text": "hi"}
    assert WebhookNotifier("https://discord.com/api/webhooks/1/x").payload("hi") == {"content": "hi", "text": "hi"}
    assert make_notifier("  ") is None
    with pytest.raises(ValueError):
        make_notifier("http://example.com/hook")


def test_gui_gop_y_khi_da_dang_nhap(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    hook = FakeNotifier()
    c.app.state.feedback_notifier = hook
    assert c.post("/api/feedback", json=body()).status_code == 401          # chưa đăng nhập
    new_user(c, mailer, "lan@example.com")
    assert len(hook.sent) == 1 and "Người dùng mới" in hook.sent.pop()       # chung kênh với tin người dùng mới
    assert c.post("/api/feedback", json=body(confirm=False)).status_code == 422
    assert c.post("/api/feedback", json=body(category="khac")).status_code == 422
    assert c.post("/api/feedback", json=body(message="ok")).status_code == 422
    r = c.post("/api/feedback", json=body(), headers={"User-Agent": "TestBrowser/1.0"})
    assert r.status_code == 200
    saved = c.app.state.feedback.recent()[0]
    assert saved.id == r.json()["id"] and saved.contact == "lan@example.com" and saved.rating == 2
    assert saved.client == "TestBrowser/1.0 · 390x844 · dark" and saved.page == "/dau-tu-gia-lap/bang-gia"
    assert saved.user_key != "local" and not saved.user_key.startswith("trial:")
    assert len(hook.sent) == 1 and "lan@example.com" not in hook.sent[0]


def test_gioi_han_tan_suat(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    c.app.state.feedback_notifier = None
    new_user(c, mailer, "lan@example.com")
    for _ in range(10):
        assert c.post("/api/feedback", json=body()).status_code == 200
    r = c.post("/api/feedback", json=body())
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_choi_thu_gui_duoc_gop_y(tmp_path, db_url):
    c, _ = site(tmp_path, db_url)
    hook = FakeNotifier()
    c.app.state.feedback_notifier = hook
    start(c, "Lan")
    r = c.post("/api/feedback", json=body(contact=None))
    assert r.status_code == 200
    assert c.get("/api/feedback").status_code == 401                         # chỉ POST
    saved = c.app.state.feedback.recent()[0]
    assert saved.user_key.startswith("trial:") and saved.contact is None
    assert "chơi thử" in hook.sent[0]


# Trạng thái xử lý và hạn phản hồi 24 giờ (beta kín, docs/feedback.md#hạn-phản-hồi) -----------------------------------

def test_migrate_gop_y_cu_giu_du_lieu_va_mac_dinh_la_moi(db):
    """Bảng cũ (bước 1) chưa có cột trạng thái: mở bằng code mới thì dòng cũ còn nguyên, trạng thái `new`."""
    from wyckoff.feedback import MIGRATIONS
    db.migrate("feedback", [m for m in MIGRATIONS if m.version < 2])
    with db.connect(write=True) as c:
        c.execute("INSERT INTO feedback (user_key, category, message, created_at) VALUES ('lan', 'bug', 'Lỗi cũ lắm', '2026-12-01T08:00:00')")
    db._migrated.discard("feedback")
    got = FeedbackStore(db, lambda: NOW).admin_list()
    assert [(i["message"], i["status"], i["answered_at"]) for i in got["items"]] == [("Lỗi cũ lắm", "new", None)]


def test_doi_trang_thai_ghi_lan_dau_phan_hoi_va_mo_lai_thi_xoa(db):
    store = FeedbackStore(db, lambda: NOW)
    item = store.add("lan", "bug", "Bảng giá không tải")
    done = store.set_status(item.id, "ack")
    assert done["before"] == "new" and done["answered_at"] == "2026-12-02T09:30:00"
    later = FeedbackStore(db, lambda: datetime(2026, 12, 3, 8, 0))
    assert later.set_status(item.id, "fixed")["answered_at"] == "2026-12-02T09:30:00"   # giữ lần phản hồi đầu
    assert later.set_status(item.id, "new")["answered_at"] is None
    with pytest.raises(ValueError):
        store.set_status(item.id, "xong")
    with pytest.raises(LookupError):
        store.set_status(999, "ack")


def test_qua_han_24_gio_va_chi_bao_mot_lan(db):
    old = FeedbackStore(db, lambda: datetime(2026, 12, 1, 9, 0)).add("lan", "bug", "Gửi từ hôm qua")
    answered = FeedbackStore(db, lambda: datetime(2026, 12, 1, 9, 0)).add("lan", "idea", "Đã trả lời rồi")
    now = FeedbackStore(db, lambda: datetime(2026, 12, 2, 10, 0))
    fresh = now.add("lan", "question", "Vừa gửi sáng nay")
    now.set_status(answered.id, "ack")
    view = now.admin_list()
    assert (view["waiting"], view["overdue"]) == (2, 1)
    assert [i["id"] for i in view["items"]] == [fresh.id, old.id, answered.id]       # chưa phản hồi lên đầu
    assert {i["id"]: i["overdue"] for i in view["items"]} == {old.id: True, answered.id: False, fresh.id: False}
    assert [i.id for i in now.overdue_unnotified()] == [old.id]
    now.mark_overdue_notified([old.id])
    assert now.overdue_unnotified() == []
    from wyckoff.feedback import overdue_text
    text = overdue_text([old])
    assert f"#{old.id}" in text and "Gửi từ hôm qua" not in text and "lan" not in text.split("\n")[1]


def test_admin_xem_va_doi_trang_thai_gop_y(tmp_path, db_url):
    from tests.test_admin import CONFIRM, admin_client
    c, _ = admin_client(tmp_path, db_url)
    c.app.state.feedback_notifier = None
    fid = c.app.state.feedback.add("lan@vidu.vn", "bug", "Không đặt được lệnh", rating=1).id
    data = c.get("/api/admin").json()["feedback"]
    assert data["waiting"] == 1 and data["items"][0]["id"] == fid and data["items"][0]["user"] == "lan@vidu.vn"
    assert c.post(f"/api/admin/feedback/{fid}/status", json={"status": "ack"}).status_code == 422   # thiếu confirm
    assert c.post(f"/api/admin/feedback/{fid}/status", json={"status": "khac", **CONFIRM}).status_code == 422
    assert c.post("/api/admin/feedback/999/status", json={"status": "ack", **CONFIRM}).status_code == 404
    r = c.post(f"/api/admin/feedback/{fid}/status", json={"status": "fixed", **CONFIRM})
    assert r.status_code == 200 and r.json()["status"] == "fixed" and r.json()["answered_at"]
    assert c.get("/api/admin").json()["feedback"]["waiting"] == 0
    log = c.get("/api/admin").json()["log"][0]
    assert log["action"] == "feedback_status" and log["target"] == f"#{fid}" and log["detail"]["status"] == "fixed"


def test_nguoi_dung_thuong_khong_doi_duoc_trang_thai(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@example.com")
    fid = c.app.state.feedback.add("lan@example.com", "bug", "Lỗi giao diện").id
    r = c.post(f"/api/admin/feedback/{fid}/status", json={"status": "fixed", "confirm": True})
    assert r.status_code == 403
    assert c.app.state.feedback.admin_list()["items"][0]["status"] == "new"
