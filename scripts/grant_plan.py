"""Cộng hạn dùng bằng tay cho một tài khoản (roadmap #35, docs/subscription.md), dùng trước khi có trang quản trị (#42).

    python scripts/grant_plan.py                       # xem hạn dùng hiện tại của mọi tài khoản đã có trong billing.db
    python scripts/grant_plan.py admin month           # cộng một gói tháng cho tài khoản admin
    python scripts/grant_plan.py admin day --days 7    # cộng 7 ngày, ghi là gói ngày
    python scripts/grant_plan.py local month --dry-run # chỉ in hạn mới, không ghi

Tên tài khoản là WYCKOFF_AUTH_USER; khi chưa bật đăng nhập là `local`. Không tạo đơn hay phiếu thu.
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.billing import BillingStore, load_plans, new_end  # noqa: E402
from wyckoff.db import DatabaseError  # noqa: E402
from wyckoff.web.store import Settings, database  # noqa: E402
from wyckoff.fmt import vn_int  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def vn_date(iso: str | None) -> str:
    return "—" if not iso else f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}"


def main() -> int:
    p = argparse.ArgumentParser(description="Cộng hạn dùng bằng tay")
    p.add_argument("user", nargs="?", help="tên tài khoản")
    p.add_argument("plan", nargs="?", help="id gói trong config/plans.yaml")
    p.add_argument("--days", type=int, default=None, help="số ngày cộng thêm (mặc định theo gói)")
    p.add_argument("--db", default=None, help="file SQLite (mặc định WYCKOFF_BILLING_DB); bỏ qua khi đặt WYCKOFF_DATABASE_URL")
    p.add_argument("--plans", default=os.environ.get("WYCKOFF_PLANS") or None)
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi")
    args = p.parse_args()

    settings = Settings()
    db = database(settings, args.db or settings.billing_db)
    store = BillingStore(db, now=lambda: datetime.now(TZ))
    plans = load_plans(args.plans)
    if not args.user:
        users = store.usernames()
        if not users:
            print(f"Chưa có tài khoản nào trong {db.describe()}.")
        for u in users:
            s = store.subscription(u)
            print(f"{u}: {s['status']}, {s['plan_name'] or '—'}, hết hạn {vn_date(s['end'])}, còn {s['days_left']} ngày")
        print("Gói:", ", ".join(f"{x.id} ({x.days} ngày, {vn_int(x.price)} đ)" for x in plans))
        return 0
    plan = next((x for x in plans if x.id == args.plan), None)
    if plan is None:
        print(f"Không có gói {args.plan!r}. Chọn: {', '.join(x.id for x in plans)}", file=sys.stderr)
        return 2
    if args.days is not None and args.days <= 0:
        print("--days phải dương.", file=sys.stderr)
        return 2
    if args.dry_run:
        start, end = new_end(store.current_end(args.user), store.today(), args.days or plan.days)
        print(f"[dry-run] {args.user}: {plan.name}, {vn_date(start.isoformat())} – {vn_date(end.isoformat())}")
        return 0
    try:
        period = store.grant(args.user, plan, args.days)
    except DatabaseError as exc:
        print(f"Không ghi được {db.describe()}: {type(exc).__name__}", file=sys.stderr)
        return 1
    print(f"{args.user}: {plan.name}, {vn_date(period.start)} – {vn_date(period.end)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
