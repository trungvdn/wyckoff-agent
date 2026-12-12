"""Danh sách theo dõi (roadmap #43, docs/watchlist.md): mã quan tâm, tách khỏi danh mục nắm giữ.

Mỗi dòng chỉ có mã và ngày thêm, không có số lượng hay giá vốn. Trạng thái (giá, giai đoạn, pha, mức gần nhất,
thay đổi trong phiên, sự kiện gần nhất, vị trí trong range) lấy từ view model phân tích như trang danh mục (`watch_row`). Số mã tối đa theo hạng gói
(`watchlist_max` trong `config/plans.yaml`, wyckoff/access.py), kiểm trong cùng giao dịch có khóa theo người dùng.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Iterator

from wyckoff.db import Conn, Database, IntegrityError, sql_step
from wyckoff.portfolio import nearest_levels, session_changes
from wyckoff.scanner import range_position, recent_events

MIGRATIONS = [
    sql_step(1, "danh sách theo dõi",
             """CREATE TABLE IF NOT EXISTS user_watchlist (
                 user_key TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 added TEXT NOT NULL,
                 PRIMARY KEY (user_key, symbol))"""),
]


class DuplicateWatch(ValueError):
    pass


class WatchlistFull(ValueError):
    pass


@dataclass(frozen=True)
class Watch:
    symbol: str
    added: str   # YYYY-MM-DD, giờ Việt Nam


class WatchlistStore:
    """Danh sách theo dõi của một người dùng. `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str) -> None:
        self.db = db
        self.user = user

    def for_user(self, user: str) -> "WatchlistStore":
        return WatchlistStore(self.db, user)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("watchlist", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def list(self) -> list[Watch]:
        """Mới thêm trước."""
        with self._connect() as c:
            rows = c.execute("SELECT symbol, added FROM user_watchlist WHERE user_key = ? ORDER BY added DESC, symbol",
                             (self.user,)).fetchall()
        return [Watch(r[0], r[1]) for r in rows]

    def add(self, symbol: str, added: str, limit: int | None = None) -> Watch:
        """Thêm một mã; `limit` None là không giới hạn. Trùng thì DuplicateWatch, đủ số mã thì WatchlistFull."""
        try:
            with self._connect(write=True) as c:
                c.lock(f"watchlist:{self.user}")
                if c.execute("SELECT 1 FROM user_watchlist WHERE user_key = ? AND symbol = ?", (self.user, symbol)).fetchone():
                    raise DuplicateWatch(symbol)
                if limit is not None:
                    n = c.execute("SELECT COUNT(*) FROM user_watchlist WHERE user_key = ?", (self.user,)).fetchone()[0]
                    if n >= limit:
                        raise WatchlistFull(symbol)
                c.execute("INSERT INTO user_watchlist (user_key, symbol, added) VALUES (?, ?, ?)", (self.user, symbol, added))
        except IntegrityError as exc:
            raise DuplicateWatch(symbol) from exc
        return Watch(symbol, added)

    def delete(self, symbol: str) -> bool:
        with self._connect(write=True) as c:
            return c.execute("DELETE FROM user_watchlist WHERE user_key = ? AND symbol = ?", (self.user, symbol)).rowcount > 0


def last_event(events: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Sự kiện mới nhất (`kind`, `ago` số phiên trước) từ danh sách đã sắp mới nhất trước của `recent_events`."""
    return {"kind": events[0]["kind"], "ago": events[0]["ago"]} if events else None


def watch_row(w: Watch, view: dict[str, Any], prev_view: dict[str, Any] | None) -> dict[str, Any]:
    """Một dòng của bảng Theo dõi từ view model phân tích: không có số lượng, giá vốn hay lãi lỗ."""
    bars = view["bars"]
    price = bars[-1]["c"]
    prev_close = bars[-2]["c"] if len(bars) > 1 else price
    return {
        "symbol": w.symbol, "added": w.added, "as_of": view["as_of"],
        "price": price, "prev_close": prev_close, "day_pct": round((price / prev_close - 1) * 100, 2),
        "stage": view["stage"]["title"], "phase": view["phase"]["title"],
        "last_event": last_event(recent_events(view)), "range_pos": range_position(view, price),
        **nearest_levels(view, price),
        "changes": session_changes(view, prev_view, price, prev_close) if prev_view is not None else None,
        "error": None,
    }


def locked_watch_row(row: dict[str, Any]) -> dict[str, Any]:
    """Mã chưa nằm trong số mã được xem phân tích hôm nay (`analysis_max`, wyckoff/symbol_views.py): giữ giá và % ngày,
    bỏ mọi phần do engine Wyckoff tính (giai đoạn, pha, mức gần nhất, thay đổi trong phiên, sự kiện, vị trí trong range)."""
    return {**row, "stage": None, "phase": None, "below": None, "above": None, "changes": None,
            "last_event": None, "range_pos": None, "locked": True}


def error_watch_row(w: Watch, message: str) -> dict[str, Any]:
    """Mã không tải được dữ liệu: vẫn hiện để xóa."""
    return {"symbol": w.symbol, "added": w.added, "changes": None, "error": message}
