"""Thông báo nhóm Tài khoản (`account` của `wyckoff/notifications.py`, docs/notifications.md#tài-khoản).

- `activated`: tài khoản kích hoạt bằng mã mời (#98), ghi trong giao dịch của `Auth.activate`.
- `granted`: cộng hạn gói (thanh toán, admin cộng tay, gói Khách mời, phần thưởng giải đấu), ghi trong giao dịch của
  `BillingStore` nên tiền về mà chưa cộng hạn thì không có tin.
- `plan_notices`: gói sắp hết hạn (còn `EXPIRING_DAYS` ngày trở xuống, như trang Gói đăng ký) và đã hết hạn (tới 7 ngày
  sau ngày cuối, để lần chạy đầu không ghi tin cho gói hết hạn đã lâu); `scripts/send_alerts.py` gọi mỗi ngày.

Khóa theo ngày cuối của gói: gia hạn thì ngày cuối đổi, lần sắp hết hạn sau có tin mới.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import TYPE_CHECKING

from wyckoff import notifications as nt
from wyckoff.db import Conn

if TYPE_CHECKING:
    from wyckoff.billing import BillingStore

CATEGORY = "account"
BILLING_LINK = "/goi-dang-ky"
EXPIRED_DAYS = 7     # đã hết hạn quá bấy nhiêu ngày thì không ghi tin nữa
SOURCES = {"payment": "Đã nhận thanh toán", "manual": "Quản trị viên cộng hạn", "guest": "Gói Khách mời",
           "contest": "Phần thưởng giải đấu"}


def _d(iso: str) -> str:
    """'2026-12-31' -> '31/12/2026'."""
    y, m, d = iso[:10].split("-")
    return f"{d}/{m}/{y}"


def activated(c: Conn, user: str, now: datetime) -> None:
    nt.push(c, user, CATEGORY, "activated", "Tài khoản đã kích hoạt",
            "Mã mời hợp lệ, tài khoản đã dùng được đầy đủ.", key="account:activated", at=now,
            data={"activated_at": now.isoformat(timespec="seconds")}, link="/hanh-trinh")


def granted(c: Conn, user: str, *, period_id: int, plan_name: str, start: str, end: str, days: int, source: str,
            now: datetime) -> None:
    """Một lần cộng hạn (dòng `periods`)."""
    origin = SOURCES.get(source, "Cộng hạn")
    nt.push(c, user, CATEGORY, "plan_granted", f"Gói {plan_name}: dùng tới {_d(end)}",
            f"{origin}: cộng {days} ngày, gói {plan_name} dùng tới hết {_d(end)}.",
            key=f"period:{period_id}", at=now,
            data={"plan_name": plan_name, "start": start, "end": end, "days": days, "source": source}, link=BILLING_LINK)


def plan_notices(notes: nt.NotificationStore, billing: BillingStore, users: list[str], now: datetime, *,
                 dry_run: bool = False) -> int:
    """Ghi tin gói sắp hết hạn, đã hết hạn cho từng người dùng. Trả số tin (đã có thì không ghi lại)."""
    from wyckoff.billing import EXPIRING_DAYS

    today = now.date()
    count = 0
    for user in users:
        periods = billing.periods(user)
        if not periods:
            continue
        last = max(periods, key=lambda p: (p.end, p.id))
        end = date.fromisoformat(last.end)
        left = (end - today).days + 1        # tính cả hôm nay, như trang Gói đăng ký
        data = {"plan_name": last.plan_name, "end": last.end, "days_left": max(0, left)}
        if 1 <= left <= EXPIRING_DAYS:
            kind, title = "plan_expiring", f"Gói {last.plan_name} còn {left} ngày"
            body = f"Gói {last.plan_name} dùng tới hết {_d(last.end)}. Hết hạn thì dữ liệu vẫn giữ, một số tính năng tạm khóa."
        elif end < today and today - end <= timedelta(days=EXPIRED_DAYS):
            kind, title = "plan_expired", f"Gói {last.plan_name} đã hết hạn"
            body = f"Gói {last.plan_name} hết hạn sau ngày {_d(last.end)}. Dữ liệu vẫn giữ; gia hạn để mở lại tính năng."
        else:
            continue
        count += 1
        if not dry_run:
            notes.for_user(user).add(CATEGORY, kind, title, body, key=f"plan:{last.end}:{kind}", data=data,
                                     link=BILLING_LINK, at=now)
    return count
