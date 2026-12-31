"""Tin báo admin khi có người dùng mới (docs/accounts.md#báo-admin-khi-có-người-dùng-mới).

Chỉ báo khi email được chứng minh lần đầu (`Account.just_verified`); người đăng ký dở không báo. Tin có email và thời điểm
đăng ký, gửi chung kênh báo admin của góp ý (`WYCKOFF_FEEDBACK_WEBHOOK_URL`); không có mật khẩu, mã mời hay dữ liệu danh mục.
"""
from __future__ import annotations

from datetime import datetime, tzinfo

STATUS_LABELS = {"active": "đang hoạt động", "awaiting_invite": "chờ nhập mã mời"}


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
