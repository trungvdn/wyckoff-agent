"""Báo ở chuông khi bộ lọc đã lưu có mã mới khớp (docs/screener.md#báo-ở-chuông).

Người dùng bật từng bộ lọc ở trang Lọc cổ phiếu (bảng `user_filter_alerts`). Sau lượt quét cuối ngày, `scripts/scan_market.py` gọi
`notify_all`: lọc lượt quét mới nhất và lượt liền trước bằng `scan_filter` (cùng kết quả với trang), mã khớp ở lượt mới mà không khớp
ở lượt trước thì ghi một tin. Mỗi bộ lọc mỗi phiên tối đa một tin; không có mã mới thì không có tin.

- Bộ lọc dùng điều kiện Wyckoff chỉ so khi hai lượt quét cùng bộ quy tắc (`engine`), giống lịch sử bộ lọc trên trang.
- `since`: phiên mới nhất lúc bật hoặc lúc sửa bộ lọc. Phiên đó người dùng đã thấy trên trang nên chỉ báo các phiên sau.
- Tin chỉ nằm ở chuông, không ra Telegram hay email; chỉ kể mã nào khớp điều kiện người dùng tự đặt, không khuyến nghị.
"""
from __future__ import annotations

import logging
import traceback
from collections.abc import Callable, Iterable, Iterator, Mapping
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from wyckoff import notifications as nt
from wyckoff.db import Conn, sql_step
from wyckoff.fmt import vn_int
from wyckoff.fundamentals import Fundamental
from wyckoff.market_breadth import OTHER_SECTOR, Sector
from wyckoff.scan_filter import Cond, FilterContext, ltsr_version, matches, needs_ltsr, needs_rules, normalize
from wyckoff.scan_listing import size_of
from wyckoff.scanner import SavedFilter, ScanStore, migrations

logger = logging.getLogger(__name__)

BODY_SYMBOLS = 8                # số mã kể tên trong dòng nội dung
DATA_SYMBOLS = 60               # số mã giữ lại cho màn hình chi tiết

MIGRATIONS = [
    sql_step(1, "bộ lọc đang bật báo ở chuông",
             """CREATE TABLE IF NOT EXISTS user_filter_alerts (
                 filter_id BIGINT PRIMARY KEY REFERENCES user_filters(id) ON DELETE CASCADE,
                 user_key TEXT NOT NULL,
                 since TEXT NOT NULL)""",
             "CREATE INDEX IF NOT EXISTS user_filter_alerts_user ON user_filter_alerts (user_key)"),
]


class FilterAlertStore:
    """Công tắc báo chuông theo bộ lọc của người dùng `scans.user`. `for_user(key)` đổi người dùng."""

    def __init__(self, scans: ScanStore) -> None:
        self.scans = scans
        self.user = scans.user

    def for_user(self, user: str) -> "FilterAlertStore":
        return FilterAlertStore(self.scans.for_user(user))

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        db = self.scans.db
        db.migrate("scanner", migrations(self.scans.owner))         # bảng user_filters phải có trước
        nt.ensure(db)
        db.migrate("filter_alerts", MIGRATIONS)
        with db.connect(write=write) as c:
            yield c

    def users(self) -> list[str]:
        with self._connect() as c:
            return [r[0] for r in c.execute("SELECT DISTINCT user_key FROM user_filter_alerts ORDER BY user_key").fetchall()]

    def enabled(self) -> dict[int, str]:
        """Bộ lọc đang bật -> phiên mà sau đó mới báo."""
        with self._connect() as c:
            return {int(r[0]): r[1] for r in c.execute("SELECT filter_id, since FROM user_filter_alerts WHERE user_key = ?", (self.user,)).fetchall()}

    def set(self, filter_id: int, on: bool) -> bool:
        """Bật hoặc tắt. Bật lại (hoặc sửa bộ lọc đang bật) thì tính từ phiên quét mới nhất. False: không có bộ lọc này."""
        with self._connect(write=True) as c:
            if c.execute("SELECT 1 FROM user_filters WHERE id = ? AND user_key = ?", (filter_id, self.user)).fetchone() is None:
                return False
            if on:
                c.execute("INSERT INTO user_filter_alerts (filter_id, user_key, since) "
                          "VALUES (?, ?, COALESCE((SELECT MAX(as_of) FROM scans), '')) "
                          "ON CONFLICT (filter_id) DO UPDATE SET since = EXCLUDED.since", (filter_id, self.user))
            else:
                c.execute("DELETE FROM user_filter_alerts WHERE filter_id = ? AND user_key = ?", (filter_id, self.user))
        return True

    def record(self, filter_id: int, since: str, notice: dict[str, Any], now: datetime) -> bool:
        """Ghi tin và dời `since` trong một giao dịch. Bộ lọc vừa bị sửa, tắt, xóa hoặc đã được lượt khác báo thì bỏ qua."""
        day = notice["data"]["day"]
        with self._connect(write=True) as c:
            if not c.execute("UPDATE user_filter_alerts SET since = ? WHERE filter_id = ? AND user_key = ? AND since = ?",
                             (day, filter_id, self.user, since)).rowcount:
                return False
            nt.push(c, self.user, "risk", "screener_match", notice["title"], notice["body"], key=f"screener:{filter_id}:{day}", at=now,
                    data=notice["data"], link=f"/loc-co-phieu?bo-loc={filter_id}")
        return True


@dataclass(frozen=True)
class ScanPair:
    """Lượt quét mới nhất và lượt liền trước, dòng đã có đủ trường để lọc."""
    day: str
    before: str
    rows: list[dict[str, Any]]
    rows_before: list[dict[str, Any]]
    same_rules: bool
    same_ltsr: bool = False         # cùng bộ ngưỡng mẫu hình LTSR


def filter_rows(rows: Iterable[dict[str, Any]], names: Mapping[str, Any], sectors: Iterable[Sector], funds: Mapping[str, Fundamental]) -> list[dict[str, Any]]:
    """Dòng quét kèm sàn, ngành, vốn hóa, vòng quay, tính như danh sách trên trang (`scan_listing.describe_rows`)."""
    sector_of = {s: x.id for x in sectors for s in x.symbols}
    out = []
    for r in rows:
        sym = r["symbol"]
        cap, turnover = size_of(r, funds.get(sym))
        out.append({**r, "exchange": (names[sym].exchange or None) if sym in names else None, "sector": sector_of.get(sym, OTHER_SECTOR[0]),
                    "cap": cap, "turnover_pct": turnover})
    return out


def load_pair(scans: ScanStore, names: Mapping[str, Any], sectors: Iterable[Sector], funds: Mapping[str, Fundamental]) -> ScanPair | None:
    """None khi chưa đủ hai lượt quét."""
    latest, prev = scans.latest_two()
    if latest is None or prev is None:
        return None
    sectors = list(sectors)
    return ScanPair(latest["as_of"], prev["as_of"], filter_rows(latest["rows"], names, sectors, funds), filter_rows(prev["rows"], names, sectors, funds),
                    bool(latest.get("engine")) and latest.get("engine") == prev.get("engine"),
                    (v := ltsr_version(latest["rows"])) is not None and v == ltsr_version(prev["rows"]))


@dataclass(frozen=True)
class Moves:
    entered: list[str]
    left: list[str]
    count: int


def compare(pair: ScanPair, conds: list[Cond], ctx: FilterContext) -> Moves | None:
    """Mã mới khớp, không còn khớp (GTGD lớn trước) và số mã đang khớp. Chỉ tính mã có trong cả hai lượt quét, như
    `compareSessions` ở web/lib/screenerHistory.ts. None: hai phiên khác bộ quy tắc nên không so được."""
    if (needs_rules(conds) and not pair.same_rules) or (needs_ltsr(conds) and not pair.same_ltsr):
        return None
    was = {r["symbol"]: matches(r, conds, ctx) for r in pair.rows_before}
    entered, left, count = [], [], 0
    for r in sorted(pair.rows, key=lambda r: -(r.get("value20") or 0)):
        now = matches(r, conds, ctx)
        count += now
        old = was.get(r["symbol"])
        if old is None or old == now:
            continue
        (entered if now else left).append(r["symbol"])
    return Moves(entered, left, count)


def _day(iso: str) -> str:
    """'2026-12-25' -> '25/12/2026'."""
    y, m, d = iso.split("-")
    return f"{d}/{m}/{y}"


def notice(f: SavedFilter, pair: ScanPair, moves: Moves) -> dict[str, Any]:
    more = len(moves.entered) - BODY_SYMBOLS
    names = ", ".join(moves.entered[:BODY_SYMBOLS]) + (f" và {vn_int(more)} mã khác" if more > 0 else "")
    gone = f", {vn_int(len(moves.left))} mã không còn khớp" if moves.left else ""
    return {"title": f"“{f.name}”: {vn_int(len(moves.entered))} mã mới khớp",
            "body": f"Phiên {_day(pair.day)} so với phiên {_day(pair.before)}: {names} mới khớp{gone}. Bộ lọc đang khớp {vn_int(moves.count)} mã.",
            "data": {"filter_id": f.id, "name": f.name, "day": pair.day, "before": pair.before, "count": moves.count,
                     "entered": moves.entered[:DATA_SYMBOLS], "entered_n": len(moves.entered), "left": moves.left[:DATA_SYMBOLS], "left_n": len(moves.left)}}


def check_filters(mine: FilterAlertStore, pair: ScanPair, ctx: Callable[[], FilterContext], now: datetime, *, dry_run: bool = False) -> list[dict[str, Any]]:
    """Các tin của một người dùng ở phiên `pair.day`; `dry_run` thì không ghi. `ctx` chỉ gọi khi có bộ lọc cần xét."""
    since = mine.enabled()
    due = [f for f in mine.scans.filters() if f.id in since and since[f.id] < pair.day]
    if not due:
        return []
    lists, out = ctx(), []
    for f in due:
        moves = compare(pair, normalize(f.filters), lists)
        if moves is None or not moves.entered:
            continue
        n = notice(f, pair, moves)
        if dry_run or mine.record(f.id, since[f.id], n, now):
            out.append(n)
    return out


def notify_all(alerts: FilterAlertStore, pair: ScanPair, allows: Callable[[str], bool], ctx: Callable[[str], FilterContext], now: datetime, *,
               dry_run: bool = False) -> tuple[dict[str, list[dict[str, Any]]], int]:
    """(tin theo tài khoản, số tài khoản lỗi). `allows`: tài khoản đang hoạt động và gói mở Lọc cổ phiếu; không thì bỏ qua, công tắc giữ nguyên."""
    out: dict[str, list[dict[str, Any]]] = {}
    errors = 0
    for user in alerts.users():
        try:
            if not allows(user):
                continue
            out[user] = check_filters(alerts.for_user(user), pair, lambda u=user: ctx(u), now, dry_run=dry_run)
        except Exception as exc:  # noqa: BLE001 - một tài khoản lỗi không dừng các tài khoản khác
            errors += 1
            at = traceback.extract_tb(exc.__traceback__)[-1]     # chỗ lỗi, không ghi nội dung lỗi vì có thể có dữ liệu của người dùng
            logger.error("Không xét được bộ lọc của một tài khoản: %s ở %s:%s", type(exc).__name__, Path(at.filename).name, at.lineno)
    return out, errors
