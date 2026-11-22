"""Báo lệnh DNSE khớp qua kênh cảnh báo của từng người dùng (#75, docs/alerts.md#lệnh-dnse-khớp).

`scripts/notify_fills.py` hỏi sổ lệnh trong ngày (`GET /accounts/{tiểu khoản}/orders`, chỉ cần key HMAC) theo lịch trong
giờ giao dịch, so với các lệnh đã báo trong bảng `user_order_notices`, rồi gửi tin. Mỗi lệnh báo tối đa một lần cho mỗi
loại: khớp một phần, khớp hết, bị từ chối. Tin chỉ có mã, chiều, loại và giờ: không số lượng, giá hay giá vốn.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, time as dtime, timezone
from typing import Any, Iterable, Iterator
from zoneinfo import ZoneInfo

from wyckoff.db import Conn, Database, sql_step

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
SESSION_START, SESSION_END = dtime(9, 0), dtime(15, 5)   # giống khung giờ nến realtime (#70)
KIND_LABELS = {"partial": "Khớp một phần", "filled": "Khớp hết", "rejected": "Bị từ chối"}
SIDE_LABELS = {"buy": "Mua", "sell": "Bán"}
TITLE = "🔔 LỆNH DNSE"

MIGRATIONS = [
    sql_step(1, "lệnh DNSE đã báo (#75)",
             """CREATE TABLE IF NOT EXISTS user_order_notices (
                 user_key TEXT NOT NULL,
                 order_id TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 at TEXT NOT NULL,
                 PRIMARY KEY (user_key, order_id, kind))"""),
]


@dataclass(frozen=True)
class Notice:
    order_id: str
    symbol: str
    side: str      # buy | sell
    kind: str      # partial | filled | rejected
    at: str        # giờ cập nhật của lệnh trên DNSE, giờ Việt Nam ISO


def in_session(now: datetime) -> bool:
    """Thứ Hai đến thứ Sáu, 09:00–15:05 giờ Việt Nam. Ngoài khung này script không gọi DNSE."""
    local = now.astimezone(VN_TZ)
    return local.weekday() < 5 and SESSION_START <= local.time() <= SESSION_END


def notice_kind(order: dict[str, Any]) -> str | None:
    """Loại tin của một dòng sổ lệnh (`parse_order`). Khớp một phần rồi hủy, hết hạn vẫn là khớp một phần."""
    status = order.get("status")
    if status == "Filled":
        return "filled"
    if status == "Rejected":
        return "rejected"
    if int(order.get("filled") or 0) > 0:
        return "partial"
    return None


def _stamp(raw: str) -> datetime | None:
    try:
        dt = datetime.fromisoformat(raw)
    except (TypeError, ValueError):
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=VN_TZ)


def pending_notices(orders: Iterable[dict[str, Any]], notified: set[tuple[str, str]], since: str) -> list[Notice]:
    """Các tin cần gửi: loại chưa báo của từng lệnh, lệnh cập nhật từ lúc bật công tắc (`since`). Lệnh đã báo khớp hết
    thì không báo khớp một phần; lệnh không đọc được giờ thì bỏ qua."""
    start = _stamp(since)
    out = []
    for o in orders:
        kind, oid = notice_kind(o), str(o.get("id") or "")
        if kind is None or not oid or (oid, kind) in notified or (kind == "partial" and (oid, "filled") in notified):
            continue
        raw = o.get("modified") or o.get("created") or ""
        at = _stamp(raw)
        if at is None or start is None or at < start:
            continue
        out.append((at, Notice(oid, str(o.get("symbol") or ""), str(o.get("side") or ""), kind, raw)))
    return [n for _, n in sorted(out, key=lambda x: (x[0], x[1].order_id))]


def format_notices(notices: list[Notice]) -> str:
    lines = [TITLE]
    for n in notices:
        at = _stamp(n.at)
        clock = at.astimezone(VN_TZ).strftime("%H:%M") if at else ""
        parts = [SIDE_LABELS.get(n.side, n.side), KIND_LABELS[n.kind]] + ([clock] if clock else [])
        lines.append(f"{n.symbol}  {' · '.join(parts)}")
    return "\n".join(lines)


class FillNoticeStore:
    """Các lệnh đã báo của một người dùng; `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str) -> None:
        self.db, self.user = db, user

    def for_user(self, user: str) -> "FillNoticeStore":
        return FillNoticeStore(self.db, user)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("fill_notices", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def notified(self) -> set[tuple[str, str]]:
        with self._connect() as c:
            rows = c.execute("SELECT order_id, kind FROM user_order_notices WHERE user_key = ?", (self.user,)).fetchall()
        return {(r[0], r[1]) for r in rows}

    def mark(self, notices: Iterable[Notice], at: datetime | None = None) -> None:
        stamp = (at or datetime.now(timezone.utc)).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            for n in notices:
                c.execute("INSERT INTO user_order_notices (user_key, order_id, kind, symbol, at) VALUES (?, ?, ?, ?, ?) "
                          "ON CONFLICT DO NOTHING", (self.user, n.order_id, n.kind, n.symbol, stamp))


@dataclass(frozen=True)
class Account:
    """Một tài khoản cần hỏi sổ lệnh: đã bật công tắc, đã kết nối DNSE. `channels` có thể rỗng khi chạy thử."""
    login: str
    account_no: str
    since: str
    channels: list[Any]
    orders: Any    # () -> list[dict] dòng sổ lệnh đã `parse_orders`; ném DnseError khi lỗi


@dataclass
class RunResult:
    login: str
    status: str    # sent | quiet | dry_run | no_channel | error
    text: str = ""
    message: str = ""


def run_fill_notices(accounts: Iterable[Account], store: FillNoticeStore, *, dry_run: bool,
                     now: datetime | None = None) -> list[RunResult]:
    """Một lượt cho mọi tài khoản. Chỉ đánh dấu đã báo sau khi ít nhất một kênh gửi được; chạy thử không gửi, không đánh
    dấu. Lỗi của một tài khoản (DNSE, kênh gửi) không dừng tài khoản khác; lần sau thử lại."""
    from wyckoff.alerts import AlertSendError, deliver
    from wyckoff.dnse import DnseError

    out = []
    for acc in accounts:
        mine = store.for_user(acc.login)
        try:
            notices = pending_notices(acc.orders(), mine.notified(), acc.since)
        except DnseError as exc:
            out.append(RunResult(acc.login, "error", message=str(exc)))
            continue
        if not notices:
            out.append(RunResult(acc.login, "quiet"))
            continue
        text = format_notices(notices)
        if dry_run:
            out.append(RunResult(acc.login, "dry_run", text))
            continue
        if not acc.channels:
            out.append(RunResult(acc.login, "no_channel", text))
            continue
        try:
            deliver(text, acc.channels)
        except AlertSendError as exc:
            out.append(RunResult(acc.login, "error", text, str(exc)))
            continue
        mine.mark(notices, now)
        out.append(RunResult(acc.login, "sent", text))
    return out
