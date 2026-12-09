"""Trang quản trị (roadmap #42, docs/admin.md): người dùng, gói, hạn dùng, doanh thu, lượt dùng và chi phí Agent,
nhật ký thao tác của admin.

Chỉ đọc các bảng của `auth` (tài khoản), `billing` (đơn, hạn dùng) và `llm_usage` (#41) trong cùng database; thao tác
khóa, mở khóa, gia hạn đi qua `Auth.set_locked` và `BillingStore.grant` rồi ghi vào `admin_log`.
Không đọc danh mục, quy tắc bán, bộ lọc hay cảnh báo của người dùng.

Doanh thu chỉ cộng đơn `paid` qua cổng thật; đơn của cổng giả lập (`sandbox`) đếm riêng là "thử".
"""
from __future__ import annotations

import json
from collections import defaultdict
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from typing import Any, Callable, Iterator
from zoneinfo import ZoneInfo

from wyckoff import billing as billing_mod
from wyckoff import llm_usage as usage_mod
from wyckoff.billing import EXPIRING_DAYS, Period, subscription_view
from wyckoff.db import ID, Conn, Database, sql_step
from wyckoff.llm_usage import month_start
from wyckoff.web import auth as auth_mod

SANDBOX = "sandbox"
ACTIONS = ("lock", "unlock", "grant", "invite_approve", "invite_reject",   # duyệt, từ chối yêu cầu mã mời (#59)
           "contest_orders", "contest_disqualify", "contest_reinstate", "contest_award",   # giải đấu (#86 bước 7a)
           "contest_ceremony", "contest_ceremony_cancel", "contest_reveal",       # lịch lễ, công bố bảng (#86 bước 7c)
           "contest_ceremony_pause", "contest_ceremony_resume",                   # tạm dừng kịch bản (#86 bước 7d)
           "contest_speech",                                                     # duyệt lời phát biểu ở lễ
           "feedback_status")                                                    # đổi trạng thái góp ý (beta kín)
LOG_LIMIT = 50

MIGRATIONS = [
    sql_step(1, "nhật ký quản trị",
             f"""CREATE TABLE IF NOT EXISTS admin_log (
                 id {ID},
                 created TEXT NOT NULL,
                 actor TEXT NOT NULL,
                 action TEXT NOT NULL,
                 target TEXT NOT NULL,
                 detail TEXT NOT NULL DEFAULT '{{}}')"""),
]


def _months_back(today: date, n: int) -> list[str]:
    """`n` tháng gần nhất dạng YYYY-MM, mới nhất trước."""
    out, d = [], month_start(today)
    for _ in range(n):
        out.append(d.strftime("%Y-%m"))
        d = month_start(d - timedelta(days=1))
    return out


class AdminStore:
    """`now` trả datetime có múi giờ (giờ Việt Nam). Mở kết nối theo từng thao tác."""

    def __init__(self, db: Database, now: Callable[[], datetime]) -> None:
        self.db = db
        self.now = now

    @contextmanager
    def _connect(self) -> Iterator[Conn]:
        for area, steps in (("auth", auth_mod.MIGRATIONS), ("billing", billing_mod.MIGRATIONS),
                            ("llm_usage", usage_mod.MIGRATIONS), ("admin", MIGRATIONS)):
            self.db.migrate(area, steps)
        with self.db.connect() as c:
            yield c

    def today(self) -> date:
        return self.now().date()

    def local(self, iso: str | None) -> str | None:
        """Giờ UTC của bảng tài khoản -> giờ Việt Nam, để giao diện hiện như các thời điểm khác."""
        if not iso:
            return None
        tz = self.now().tzinfo or ZoneInfo("Asia/Ho_Chi_Minh")
        try:
            return datetime.fromisoformat(iso).astimezone(tz).isoformat(timespec="seconds")
        except ValueError:
            return iso

    # Đọc ---------------------------------------------------------------------------

    def _periods(self, c: Conn) -> dict[str, list[Period]]:
        rows = c.execute('SELECT p.id, u.username, p.plan_id, p.plan_name, p.start, p."end", p.source, p.order_id '
                         "FROM periods p JOIN users u ON u.id = p.user_id").fetchall()
        out: dict[str, list[Period]] = defaultdict(list)
        for r in rows:
            out[r[1]].append(Period(int(r[0]), *r[1:7], None if r[7] is None else int(r[7])))
        return out

    def users(self) -> list[dict[str, Any]]:
        """Mọi tài khoản kèm gói, hạn dùng, tổng đã trả và lượt dùng Agent; mới đăng ký trước."""
        today = self.today()
        with self._connect() as c:
            accounts = c.execute("SELECT id, login, email, role, status, verified_at, created, last_login FROM accounts "
                                 "ORDER BY id DESC").fetchall()
            periods = self._periods(c)
            paid = {(r[0], r[1] == SANDBOX): (int(r[2]), int(r[3])) for r in c.execute(
                "SELECT u.username, o.gateway, COALESCE(SUM(o.amount), 0), COUNT(*) FROM orders o JOIN users u ON u.id = o.user_id "
                "WHERE o.status = 'paid' GROUP BY u.username, o.gateway").fetchall()}
            asks = {r[0]: (int(r[1]), int(r[2])) for r in c.execute(
                "SELECT user_key, SUM(CASE WHEN day = ? THEN 1 ELSE 0 END), COUNT(*) FROM llm_usage "
                "WHERE kind = 'ask' AND counted = 1 AND day >= ? GROUP BY user_key",
                (today.isoformat(), month_start(today).isoformat())).fetchall()}
            cost = {r[0]: float(r[1] or 0) for r in c.execute(
                "SELECT user_key, SUM(cost_usd) FROM llm_usage WHERE day >= ? GROUP BY user_key",
                ((today - timedelta(days=29)).isoformat(),)).fetchall()}
        out = []
        for a in accounts:
            login = a[1]
            sub = subscription_view(periods.get(login, []), today)
            real = [v for (u, sb), v in paid.items() if u == login and not sb]
            test = [v for (u, sb), v in paid.items() if u == login and sb]
            out.append({
                "id": int(a[0]), "login": login, "email": a[2], "role": a[3], "status": a[4],
                "verified": a[5] is not None, "created": self.local(a[6]), "last_login": self.local(a[7]),
                "plan": {"status": sub["status"], "plan_name": sub["plan_name"], "end": sub["end"], "days_left": sub["days_left"]},
                "paid_total": sum(v[0] for v in real), "paid_orders": sum(v[1] for v in real),
                "sandbox_total": sum(v[0] for v in test),
                "asks_today": asks.get(login, (0, 0))[0], "asks_month": asks.get(login, (0, 0))[1],
                "cost_30d_usd": cost.get(login, 0.0),
            })
        return out

    def revenue(self, months: int = 12) -> dict[str, Any]:
        """Doanh thu theo tháng (đơn `paid`, theo ngày thanh toán) và theo gói; tách cổng thật và cổng giả lập."""
        keys = _months_back(self.today(), months)
        with self._connect() as c:
            rows = c.execute("SELECT SUBSTR(paid_at, 1, 7), plan_name, gateway, SUM(amount), COUNT(*) FROM orders "
                             "WHERE status = 'paid' AND paid_at IS NOT NULL AND SUBSTR(paid_at, 1, 7) >= ? "
                             "GROUP BY SUBSTR(paid_at, 1, 7), plan_name, gateway", (keys[-1],)).fetchall()
        empty = {"amount": 0, "orders": 0, "sandbox_amount": 0, "sandbox_orders": 0}
        by_month = {k: dict(empty) for k in keys}
        by_plan: dict[str, dict[str, int]] = defaultdict(lambda: dict(empty))
        by_gateway: dict[str, dict[str, int]] = defaultdict(lambda: {"amount": 0, "orders": 0})
        for month, plan, gateway, amount, count in rows:
            prefix = "sandbox_" if gateway == SANDBOX else ""
            for bucket in (by_month.get(month), by_plan[plan]):
                if bucket is None:   # ngày thanh toán sau hôm nay (lệch giờ máy): không xếp vào tháng nào
                    continue
                bucket[prefix + "amount"] += int(amount)
                bucket[prefix + "orders"] += int(count)
            by_gateway[gateway]["amount"] += int(amount)
            by_gateway[gateway]["orders"] += int(count)
        return {"months": [{"month": k, **by_month[k]} for k in keys],
                "plans": [{"plan_name": k, **v} for k, v in sorted(by_plan.items(), key=lambda kv: -kv[1]["amount"])],
                "gateways": [{"gateway": k, "sandbox": k == SANDBOX, **v} for k, v in sorted(by_gateway.items())]}

    def overview(self, users: list[dict[str, Any]], revenue: dict[str, Any]) -> dict[str, Any]:
        """Số tổng hợp cho hàng ô đầu trang, tính từ kết quả `users()` và `revenue()`."""
        today = self.today()
        status = defaultdict(int)
        for u in users:
            status[u["status"]] += 1
        with self._connect() as c:
            cost_today, cost_month = c.execute(
                "SELECT COALESCE(SUM(CASE WHEN day = ? THEN cost_usd ELSE 0 END), 0), COALESCE(SUM(cost_usd), 0) "
                "FROM llm_usage WHERE day >= ?", (today.isoformat(), month_start(today).isoformat())).fetchone()
        months = revenue["months"]
        return {
            "accounts": len(users), "active": status["active"], "pending": status["pending"], "locked": status["locked"],
            "with_plan": sum(1 for u in users if u["plan"]["status"] in ("active", "expiring")),
            "expiring": sum(1 for u in users if u["plan"]["status"] == "expiring"), "expiring_days": EXPIRING_DAYS,
            "revenue_month": months[0]["amount"], "revenue_last_month": months[1]["amount"] if len(months) > 1 else 0,
            "sandbox_month": months[0]["sandbox_amount"],
            "llm_cost_today_usd": float(cost_today), "llm_cost_month_usd": float(cost_month),
        }

    def log(self, limit: int = LOG_LIMIT) -> list[dict[str, Any]]:
        with self._connect() as c:
            rows = c.execute("SELECT id, created, actor, action, target, detail FROM admin_log ORDER BY id DESC LIMIT ?",
                             (limit,)).fetchall()
        return [{"id": int(r[0]), "created": r[1], "actor": r[2], "action": r[3], "target": r[4],
                 "detail": json.loads(r[5] or "{}")} for r in rows]

    # Ghi ---------------------------------------------------------------------------

    def add_log(self, actor: str, action: str, target: str, detail: dict[str, Any] | None = None) -> None:
        if action not in ACTIONS:
            raise ValueError(f"Thao tác không hợp lệ: {action}")
        with self._connect() as c:
            c.execute("INSERT INTO admin_log (created, actor, action, target, detail) VALUES (?, ?, ?, ?, ?)",
                      (self.now().isoformat(timespec="seconds"), actor, action, target,
                       json.dumps(detail or {}, ensure_ascii=False, sort_keys=True)))
