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
