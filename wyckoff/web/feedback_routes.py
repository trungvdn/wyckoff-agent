"""Route Hỗ trợ và góp ý (docs/feedback.md#api).

Người đã đăng nhập và phiên chơi thử (#88) đều gửi được (`trial_allows`). Gửi báo cho admin qua webhook là thao tác ra
ngoài nên thân JSON cần `confirm: true` (nút Gửi của hộp thoại là bước xác nhận). Webhook chạy sau khi trả phản hồi,
lỗi webhook không làm hỏng lần gửi. Giới hạn 10 lần mỗi giờ cho mỗi người dùng, 30 lần cho mỗi IP.
"""
from __future__ import annotations

from typing import Any, Callable, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from pydantic import BaseModel, Field

from wyckoff.feedback import (CLIENT_MAX, CONTACT_MAX, MESSAGE_MAX, PAGE_MAX, FeedbackStore, WebhookNotifier,
                              notice_text)


class FeedbackBody(BaseModel):
    category: Literal["question", "idea", "bug"]
    message: str = Field(max_length=MESSAGE_MAX + 200)
    rating: int | None = Field(default=None, ge=1, le=5)
    contact: str | None = Field(default=None, max_length=CONTACT_MAX + 50)
    page: str | None = Field(default=None, max_length=PAGE_MAX + 50)
    # Thiết bị do trình duyệt gửi (cỡ màn hình, giao diện); User-Agent lấy từ header
    screen: str | None = Field(default=None, max_length=60)
    confirm: Literal[True]


def feedback_router(*, store: FeedbackStore, current_user: Callable[[], str],
                    notifier: Callable[[], WebhookNotifier | None], throttle: Callable[..., None],
                    client_ip: Callable[[Request], str]) -> APIRouter:
    r = APIRouter()

    @r.post("/api/feedback")
    def send(body: FeedbackBody, request: Request, tasks: BackgroundTasks) -> dict[str, Any]:
        user = current_user()
        throttle(f"feedback:{user}", 10, 3600, "Bạn đã gửi nhiều góp ý trong giờ qua.")
        throttle(f"feedback-ip:{client_ip(request)}", 30, 3600, "Gửi quá nhiều góp ý.")
        ua = request.headers.get("user-agent", "")
        client = " · ".join(x for x in (ua, body.screen or "") if x)
        try:
            item = store.add(user, body.category, body.message, rating=body.rating, contact=body.contact,
                             page=body.page, client=client)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        hook = notifier()
        if hook is not None:
            tasks.add_task(hook.send, notice_text(item))
        return {"id": item.id, "created_at": item.created_at}

    return r
