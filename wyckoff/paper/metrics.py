"""Số đo Đầu tư giả lập theo tuần cho trang quản trị (#85 bước 6, docs/paper-trading.md#đo-lường, chỉ admin).

Chỉ đọc `paper_events` (người dùng, ngày, loại) và ngày khớp đầu tiên của từng người trong `paper_fills`: không số tiền,
mã hay khối lượng, không trả danh sách người dùng. Tuần bắt đầu thứ Hai.

- Mới: người dùng có ngày mở trang đầu tiên trong tuần. Kích hoạt: người có lệnh khớp đầu tiên trong tuần.
- Hoạt động 30 ngày: người mở trang hoặc đặt lệnh trong 30 ngày tính tới cuối tuần (hoặc hôm nay nếu tuần chưa hết).
- Quay lại: trong nhóm người mới của tuần, số người còn hoạt động từ 7 ngày, 30 ngày sau ngày đầu tiên; `eligible_*` là
  số người đã đủ 7, 30 ngày tính tới hôm nay (mẫu số).
- Chơi thử (#88): số phiên chơi thử mở trong tuần và số phiên đó đã thành tài khoản (đăng ký rồi xác minh, hoặc đăng nhập).
- Chuyển đổi (mở tài khoản thật #87, kết nối DNSE #19) chưa đo: trả None.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from wyckoff.db import Database
from wyckoff.paper.store import MIGRATIONS
from wyckoff.trial import MIGRATIONS as TRIAL_MIGRATIONS

WEEKS = 8
ACTIVE_DAYS = 30


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def weekly(db: Database, today: date, weeks: int = WEEKS) -> dict[str, Any]:
    db.migrate("paper", MIGRATIONS)
    db.migrate("trial", TRIAL_MIGRATIONS)
    with db.connect() as c:
        events = [(r[0], date.fromisoformat(r[1])) for r in
                  c.execute("SELECT user_key, day FROM paper_events WHERE kind IN ('open', 'order')").fetchall()]
        fills = {r[0]: date.fromisoformat(r[1][:10]) for r in
                 c.execute("SELECT user_key, MIN(session_date) FROM paper_fills GROUP BY user_key").fetchall()}
        trials = [(date.fromisoformat(r[0][:10]), r[1] is not None) for r in
                  c.execute("SELECT created, claimed_by FROM trial_sessions").fetchall()]
    days: dict[str, set[date]] = {}
    for user, d in events:
        days.setdefault(user, set()).add(d)
    first = {u: min(ds) for u, ds in days.items()}

    out = []
    start = _monday(today)
    for i in range(weeks - 1, -1, -1):
        lo = start - timedelta(weeks=i)
        hi = min(lo + timedelta(days=6), today)
        cohort = [u for u, d in first.items() if lo <= d <= hi]
        window = hi - timedelta(days=ACTIVE_DAYS - 1)
        row: dict[str, Any] = {
            "week": lo.isoformat(), "new": len(cohort),
            "activated": sum(1 for d in fills.values() if lo <= d <= hi),
            "active_30d": sum(1 for ds in days.values() if any(window <= d <= hi for d in ds)),
            "trials": sum(1 for d, _ in trials if lo <= d <= hi),            # phiên chơi thử mở trong tuần (#88)
            "trial_claimed": sum(1 for d, ok in trials if ok and lo <= d <= hi),   # trong số đó, đã thành tài khoản
        }
        for n in (7, 30):
            ok = [u for u in cohort if first[u] + timedelta(days=n) <= today]
            row[f"eligible_{n}"] = len(ok)
            row[f"returned_{n}"] = sum(1 for u in ok if any(d >= first[u] + timedelta(days=n) for d in days[u]))
        out.append(row)
    opened = len(first)
    activated = sum(1 for u in fills if u in first)
    return {"weeks": out, "opened": opened, "activated": activated,
            "activation_pct": round(activated / opened * 100, 1) if opened else None, "conversion": None}
