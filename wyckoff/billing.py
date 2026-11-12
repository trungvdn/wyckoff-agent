"""Gói đăng ký (roadmap #35): danh sách gói, đơn thanh toán, hạn dùng và phiếu thu; lưu SQLite trong `data/billing.db`.

Quy tắc chính (chi tiết ở docs/subscription.md):
- Hạn dùng tính theo ngày lịch giờ Việt Nam, ngày hết hạn được dùng trọn ngày.
- Gia hạn khi gói còn hạn thì cộng tiếp từ ngày hết hạn; đã hết hạn thì tính từ ngày thanh toán.
- Chỉ cộng hạn khi cổng báo đã nhận đúng số tiền của đơn (thông báo có chữ ký hợp lệ, kiểm ở `payments.py`).
  Thông báo gửi lặp cho cùng đơn chỉ được cộng một lần.

Bảng `users` là bản tối thiểu cho tới khi có đăng ký tài khoản (#34): hiện chỉ có tài khoản đăng nhập duy nhất
(hoặc `local` khi chưa bật đăng nhập).
"""
from __future__ import annotations

import math
import sqlite3
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable

import yaml

LOCAL_USER = "local"         # tên dùng khi máy chủ chưa bật đăng nhập (chỉ chạy trên 127.0.0.1)
ORDER_TTL_MINUTES = 15       # mã QR của một đơn có hiệu lực bấy nhiêu phút
EXPIRING_DAYS = 3            # còn từ bấy nhiêu ngày trở xuống thì báo "sắp hết hạn"
DEFAULT_PLANS_PATH = Path(__file__).resolve().parents[1] / "config" / "plans.yaml"

ORDER_STATUSES = ("pending", "paid", "expired", "canceled", "failed")


class BillingError(ValueError):
    """Lỗi nghiệp vụ, thông báo hiển thị được cho người dùng."""


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    days: int
    price: int    # đồng, đã gồm thuế


@dataclass(frozen=True)
class Order:
    id: int
    code: int              # mã số gửi cho cổng (PayOS cần số nguyên), ví dụ 202611120007
    user: str
    plan_id: str
    plan_name: str
    days: int
    amount: int            # đồng, chốt theo giá gói lúc tạo đơn
    status: str
    gateway: str
    created: str           # ISO, giờ Việt Nam
    expires: str
    checkout_url: str | None = None
    qr: str | None = None  # chuỗi VietQR để giao diện vẽ mã QR
    paid_at: str | None = None
    reference: str | None = None
    invoice_id: int | None = None

    @property
    def display_code(self) -> str:
        s = str(self.code)
        return f"DH-{s[:8]}-{s[8:]}"

    @property
    def transfer_note(self) -> str:
        """Nội dung chuyển khoản: ngắn, không dấu, không chứa thông tin cá nhân."""
        return f"DH{self.code}"


@dataclass(frozen=True)
class Period:
    id: int
    user: str
    plan_id: str
    plan_name: str
    start: str      # YYYY-MM-DD
    end: str        # YYYY-MM-DD, dùng trọn ngày này
    source: str     # "payment" hoặc "manual"
    order_id: int | None = None


@dataclass(frozen=True)
class Invoice:
    id: int
    number: str     # HD-2026-000012
    order_id: int
    user: str
    issued: str     # ISO, giờ Việt Nam
    plan_name: str
    days: int
    start: str
    end: str
    amount: int
    gateway: str
    reference: str | None


def load_plans(path: str | Path | None = None) -> list[Plan]:
    """Đọc `config/plans.yaml`. Sai định dạng thì ném BillingError để máy chủ không khởi động với giá sai."""
    raw = yaml.safe_load(Path(path or DEFAULT_PLANS_PATH).read_text(encoding="utf-8")) or {}
    plans: list[Plan] = []
    for item in raw.get("plans") or []:
        try:
            plan = Plan(str(item["id"]), str(item["name"]), int(item["days"]), int(item["price"]))
        except (KeyError, TypeError, ValueError) as exc:
            raise BillingError(f"Gói trong plans.yaml thiếu id, name, days hoặc price: {item!r}") from exc
        if not plan.id.isascii() or not plan.id.replace("_", "").isalnum() or plan.days <= 0 or plan.price <= 0:
            raise BillingError(f"Gói {plan.id!r}: id chỉ gồm chữ, số, '_'; days và price phải dương.")
        if not item.get("enabled", True):
            continue
        plans.append(plan)
    if not plans:
        raise BillingError("plans.yaml chưa có gói nào đang bật.")
    if len({p.id for p in plans}) != len(plans):
        raise BillingError("plans.yaml có id gói bị trùng.")
    return sorted(plans, key=lambda p: p.days)


def _d(iso: str) -> date:
    return date.fromisoformat(iso[:10])


def new_end(current_end: date | None, paid_on: date, days: int) -> tuple[date, date]:
    """Khoảng (bắt đầu, kết thúc) của lần gia hạn: còn hạn thì nối tiếp ngày hết hạn, hết hạn thì từ ngày thanh toán."""
    start = current_end + timedelta(days=1) if current_end is not None and current_end >= paid_on else paid_on
    return start, start + timedelta(days=days - 1)


def plan_rows(plans: list[Plan], current_end: date | None, today: date) -> list[dict[str, Any]]:
    """Gói kèm giá mỗi ngày, mức tiết kiệm so với gói tháng và hạn mới nếu mua hôm nay."""
    ref = next((p for p in plans if p.days >= 30), None)
    ref_per_day = ref.price / ref.days if ref else None
    rows = []
    for p in plans:
        per_day = p.price / p.days
        savings = None
        if ref_per_day and p.days > ref.days and per_day < ref_per_day:
            savings = math.floor((1 - per_day / ref_per_day) * 100)
        start, end = new_end(current_end, today, p.days)
        rows.append({**asdict(p), "per_day": round(per_day), "savings_pct": savings or None,
                     "new_start": start.isoformat(), "new_end": end.isoformat()})
    return rows


def subscription_view(periods: list[Period], today: date) -> dict[str, Any]:
    """Trạng thái gói: none, active, expiring, expired. `days_left` tính cả hôm nay."""
    if not periods:
        return {"status": "none", "plan_id": None, "plan_name": None, "start": None, "end": None,
                "days_left": 0, "total_days": 0, "expiring_days": EXPIRING_DAYS}
    periods = sorted(periods, key=lambda p: (p.end, p.id))
    last = periods[-1]
    end = _d(last.end)
    # Chuỗi các lần gia hạn nối liền nhau kết thúc ở `last`: ngày bắt đầu của chuỗi là ngày bắt đầu hiển thị
    start = _d(last.start)
    for p in reversed(periods[:-1]):
        if _d(p.end) >= start - timedelta(days=1):
            start = min(start, _d(p.start))
        else:
            break
    current = next((p for p in periods if _d(p.start) <= today <= _d(p.end)), last)
    days_left = max(0, (end - today).days + 1)
    if end < today:
        status = "expired"
    elif days_left <= EXPIRING_DAYS:
        status = "expiring"
    else:
        status = "active"
    return {"status": status, "plan_id": current.plan_id, "plan_name": current.plan_name,
            "start": start.isoformat(), "end": end.isoformat(), "days_left": days_left,
            "total_days": (end - start).days + 1, "expiring_days": EXPIRING_DAYS}


class BillingStore:
    """Mở kết nối theo từng thao tác như PortfolioStore. `now` trả datetime có múi giờ (giờ Việt Nam)."""

    def __init__(self, path: str | Path, now: Callable[[], datetime]) -> None:
        self.path = Path(path)
        self.now = now

    def _connect(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path, timeout=10)
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY,
                code INTEGER NOT NULL UNIQUE,
                user_id INTEGER NOT NULL REFERENCES users(id),
                plan_id TEXT NOT NULL,
                plan_name TEXT NOT NULL,
                days INTEGER NOT NULL CHECK (days > 0),
                amount INTEGER NOT NULL CHECK (amount > 0),
                status TEXT NOT NULL,
                gateway TEXT NOT NULL,
                created TEXT NOT NULL,
                expires TEXT NOT NULL,
                checkout_url TEXT,
                qr TEXT,
                paid_at TEXT,
                reference TEXT);
            CREATE TABLE IF NOT EXISTS periods (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id),
                order_id INTEGER UNIQUE REFERENCES orders(id),
                plan_id TEXT NOT NULL,
                plan_name TEXT NOT NULL,
                start TEXT NOT NULL,
                end TEXT NOT NULL,
                source TEXT NOT NULL,
                created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS invoices (
                id INTEGER PRIMARY KEY,
                number TEXT NOT NULL UNIQUE,
                order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
                user_id INTEGER NOT NULL REFERENCES users(id),
                issued TEXT NOT NULL,
                plan_name TEXT NOT NULL,
                days INTEGER NOT NULL,
                start TEXT NOT NULL,
                end TEXT NOT NULL,
                amount INTEGER NOT NULL,
                gateway TEXT NOT NULL,
                reference TEXT);
            CREATE TABLE IF NOT EXISTS payment_events (
                id INTEGER PRIMARY KEY,
                received TEXT NOT NULL,
                gateway TEXT NOT NULL,
                order_code INTEGER,
                amount INTEGER,
                reference TEXT,
                outcome TEXT NOT NULL);
        """)
        return conn

    def _now_iso(self) -> str:
        return self.now().isoformat(timespec="seconds")

    def today(self) -> date:
        return self.now().date()

    # Người dùng ----------------------------------------------------------------

    def _user_id(self, conn: sqlite3.Connection, username: str) -> int:
        row = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if row:
            return row[0]
        return conn.execute("INSERT INTO users (username, created) VALUES (?, ?)", (username, self._now_iso())).lastrowid

    # Đơn ------------------------------------------------------------------------

    _ORDER_SQL = """SELECT o.id, o.code, u.username, o.plan_id, o.plan_name, o.days, o.amount, o.status, o.gateway,
                           o.created, o.expires, o.checkout_url, o.qr, o.paid_at, o.reference, i.id
                    FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN invoices i ON i.order_id = o.id"""

    def _expire_stale(self, conn: sqlite3.Connection) -> None:
        conn.execute("UPDATE orders SET status = 'expired' WHERE status = 'pending' AND expires <= ?", (self._now_iso(),))

    def create_order(self, username: str, plan: Plan, gateway: str) -> Order:
        """Tạo đơn chờ thanh toán; đơn chờ cũ của người này bị hủy để chỉ còn một mã QR có hiệu lực."""
        now = self.now()
        prefix = int(now.strftime("%Y%m%d")) * 10000
        with closing(self._connect()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            uid = self._user_id(conn, username)
            self._expire_stale(conn)
            conn.execute("UPDATE orders SET status = 'canceled' WHERE user_id = ? AND status = 'pending'", (uid,))
            last = conn.execute("SELECT MAX(code) FROM orders WHERE code >= ? AND code < ?", (prefix, prefix + 10000)).fetchone()[0]
            code = (last or prefix) + 1
            if code >= prefix + 10000:
                raise BillingError("Đã hết mã đơn trong ngày.")
            expires = (now + timedelta(minutes=ORDER_TTL_MINUTES)).isoformat(timespec="seconds")
            oid = conn.execute(
                "INSERT INTO orders (code, user_id, plan_id, plan_name, days, amount, status, gateway, created, expires) "
                "VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
                (code, uid, plan.id, plan.name, plan.days, plan.price, gateway, now.isoformat(timespec="seconds"), expires)).lastrowid
        order = self.order(username, oid)
        assert order is not None
        return order

    def set_checkout(self, order_id: int, checkout_url: str | None, qr: str | None) -> None:
        with closing(self._connect()) as conn, conn:
            conn.execute("UPDATE orders SET checkout_url = ?, qr = ? WHERE id = ?", (checkout_url, qr, order_id))

    def mark_failed(self, order_id: int) -> None:
        with closing(self._connect()) as conn, conn:
            conn.execute("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'", (order_id,))

    def order(self, username: str, order_id: int) -> Order | None:
        with closing(self._connect()) as conn, conn:
            self._expire_stale(conn)
            row = conn.execute(self._ORDER_SQL + " WHERE o.id = ? AND u.username = ?", (order_id, username)).fetchone()
        return Order(*row) if row else None

    def orders(self, username: str, limit: int = 50) -> list[Order]:
        with closing(self._connect()) as conn, conn:
            self._expire_stale(conn)
            rows = conn.execute(self._ORDER_SQL + " WHERE u.username = ? ORDER BY o.id DESC LIMIT ?", (username, limit)).fetchall()
        return [Order(*r) for r in rows]

    def cancel_order(self, username: str, order_id: int) -> bool:
        with closing(self._connect()) as conn, conn:
            self._expire_stale(conn)
            cur = conn.execute("UPDATE orders SET status = 'canceled' WHERE id = ? AND status = 'pending' "
                               "AND user_id = (SELECT id FROM users WHERE username = ?)", (order_id, username))
            return cur.rowcount > 0

    # Thanh toán -----------------------------------------------------------------

    def apply_payment(self, gateway: str, order_code: int, amount: int, reference: str | None) -> str:
        """Ghi nhận tiền về cho một đơn. Trả kết quả: credited, duplicate, unknown_order, amount_mismatch, wrong_gateway.

        Đơn đã hết hạn QR hoặc bị hủy mà tiền vẫn về đúng số thì vẫn cộng hạn: người dùng đã trả tiền.
        """
        now = self.now()
        with closing(self._connect()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")   # hai thông báo cùng lúc cho một đơn không cộng hạn hai lần
            row = conn.execute("SELECT id, user_id, plan_id, plan_name, days, amount, status, gateway FROM orders WHERE code = ?",
                               (order_code,)).fetchone()
            if row is None:
                outcome = "unknown_order"
            elif row[7] != gateway:
                outcome = "wrong_gateway"
            elif row[6] == "paid":
                outcome = "duplicate"
            elif amount != row[5]:
                outcome = "amount_mismatch"
            else:
                outcome = "credited"
                oid, uid, plan_id, plan_name, days, amt = row[:6]
                last_end = conn.execute("SELECT MAX(end) FROM periods WHERE user_id = ?", (uid,)).fetchone()[0]
                start, end = new_end(_d(last_end) if last_end else None, now.date(), days)
                ts = now.isoformat(timespec="seconds")
                conn.execute("UPDATE orders SET status = 'paid', paid_at = ?, reference = ? WHERE id = ?", (ts, reference, oid))
                conn.execute("INSERT INTO periods (user_id, order_id, plan_id, plan_name, start, end, source, created) "
                             "VALUES (?, ?, ?, ?, ?, ?, 'payment', ?)", (uid, oid, plan_id, plan_name, start.isoformat(), end.isoformat(), ts))
                year = now.year
                seq = conn.execute("SELECT COUNT(*) FROM invoices WHERE number LIKE ?", (f"HD-{year}-%",)).fetchone()[0] + 1
                conn.execute("INSERT INTO invoices (number, order_id, user_id, issued, plan_name, days, start, end, amount, gateway, reference) "
                             "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                             (f"HD-{year}-{seq:06d}", oid, uid, ts, plan_name, days, start.isoformat(), end.isoformat(), amt, gateway, reference))
            conn.execute("INSERT INTO payment_events (received, gateway, order_code, amount, reference, outcome) VALUES (?, ?, ?, ?, ?, ?)",
                         (now.isoformat(timespec="seconds"), gateway, order_code, amount, reference, outcome))
        return outcome

    def grant(self, username: str, plan: Plan, days: int | None = None) -> Period:
        """Cộng hạn bằng tay (scripts/grant_plan.py), không tạo đơn hay phiếu thu."""
        now = self.now()
        with closing(self._connect()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            uid = self._user_id(conn, username)
            last_end = conn.execute("SELECT MAX(end) FROM periods WHERE user_id = ?", (uid,)).fetchone()[0]
            start, end = new_end(_d(last_end) if last_end else None, now.date(), days or plan.days)
            pid = conn.execute("INSERT INTO periods (user_id, plan_id, plan_name, start, end, source, created) "
                               "VALUES (?, ?, ?, ?, ?, 'manual', ?)",
                               (uid, plan.id, plan.name, start.isoformat(), end.isoformat(), now.isoformat(timespec="seconds"))).lastrowid
        return Period(pid, username, plan.id, plan.name, start.isoformat(), end.isoformat(), "manual")

    # Hạn dùng và phiếu thu -------------------------------------------------------

    def periods(self, username: str) -> list[Period]:
        with closing(self._connect()) as conn:
            rows = conn.execute("SELECT p.id, u.username, p.plan_id, p.plan_name, p.start, p.end, p.source, p.order_id "
                                "FROM periods p JOIN users u ON u.id = p.user_id WHERE u.username = ? ORDER BY p.end, p.id",
                                (username,)).fetchall()
        return [Period(*r) for r in rows]

    def subscription(self, username: str) -> dict[str, Any]:
        return subscription_view(self.periods(username), self.today())

    def current_end(self, username: str) -> date | None:
        periods = self.periods(username)
        return max(_d(p.end) for p in periods) if periods else None

    def has_active_plan(self, username: str) -> bool:
        """Cho phân quyền ở #36: còn hạn tới hết hôm nay."""
        end = self.current_end(username)
        return end is not None and end >= self.today()

    def invoice(self, username: str, invoice_id: int) -> Invoice | None:
        with closing(self._connect()) as conn:
            row = conn.execute("SELECT i.id, i.number, i.order_id, u.username, i.issued, i.plan_name, i.days, i.start, i.end, "
                               "i.amount, i.gateway, i.reference FROM invoices i JOIN users u ON u.id = i.user_id "
                               "WHERE i.id = ? AND u.username = ?", (invoice_id, username)).fetchone()
        return Invoice(*row) if row else None


def order_view(o: Order) -> dict[str, Any]:
    return {**asdict(o), "display_code": o.display_code, "transfer_note": o.transfer_note}
