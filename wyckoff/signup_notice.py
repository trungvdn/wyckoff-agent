"""Tin báo admin khi có người dùng mới (docs/accounts.md#báo-admin-khi-có-người-dùng-mới).

Chỉ báo khi email được chứng minh lần đầu (`Account.just_verified`); người đăng ký dở không báo. Tin có email và thời điểm
đăng ký, gửi tới webhook riêng `WYCKOFF_SIGNUP_WEBHOOK_URL` (tách khỏi kênh góp ý vì có dữ liệu cá nhân); không có mật khẩu,
mã mời hay dữ liệu danh mục. Log không ghi nội dung tin.
"""
from __future__ import annotations

from datetime import datetime, tzinfo

from wyckoff.feedback import WebhookNotifier, make_notifier

STATUS_LABELS = {"active": "đang hoạt động", "awaiting_invite": "chờ nhập mã mời"}


def make_signup_notifier(url: str) -> WebhookNotifier | None:
    return make_notifier(url, env="WYCKOFF_SIGNUP_WEBHOOK_URL", label="đăng ký")


def signup_text(email: str, created: str, status: str, tz: tzinfo, *, method: str, from_trial: bool) -> str:
    """`created`: thời điểm đăng ký (ISO, UTC) như cột `accounts.created`; tin hiện theo `tz`."""
    at = datetime.fromisoformat(created).astimezone(tz)
    return "\n".join([
        "[Paper2Pro] Người dùng mới đăng ký",
        f"Email: {email}",
        f"Thời gian đăng ký: {at:%d/%m/%Y %H:%M} (giờ Việt Nam)",
        f"Cách đăng ký: {method}{' · từ chơi thử' if from_trial else ''}",
        f"Trạng thái: đã xác minh email, {STATUS_LABELS.get(status, status)}",
    ])
