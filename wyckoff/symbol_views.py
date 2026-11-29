"""Mã đã xem phân tích Wyckoff trong ngày (docs/subscription.md#giới-hạn-mã-xem-phân-tích).

Hạng có `analysis_max` (bản miễn phí: 5) chỉ xem được phân tích của chừng ấy mã khác nhau mỗi ngày, giờ Việt Nam,
đặt lại lúc 00:00. Mã đã xem trong ngày thì xem lại, đổi khung, hỏi Agent về mã đó đều không tính thêm. Chỉ lưu mã
và ngày; dòng cũ hơn `KEEP_DAYS` ngày bị xóa khi ghi. Hạng không giới hạn thì không ghi gì.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import date, timedelta
from typing import Iterator

from wyckoff.db import Conn, Database, sql_step

KEEP_DAYS = 30

MIGRATIONS = [
    sql_step(1, "mã đã xem phân tích theo ngày",
             """CREATE TABLE IF NOT EXISTS user_symbol_views (
                 user_key TEXT NOT NULL,
                 day TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 first_at TEXT NOT NULL,
                 PRIMARY KEY (user_key, day, symbol))"""),
]


class ViewLimitReached(Exception):
    """Mã mới vượt số mã được xem trong ngày; `viewed`: các mã đã xem hôm nay."""

    def __init__(self, viewed: list[str]) -> None:
        super().__init__(", ".join(viewed))
        self.viewed = viewed


class SymbolViewStore:
    """Mã đã xem phân tích của một người dùng. `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str) -> None:
        self.db = db
        self.user = user

    def for_user(self, user: str) -> "SymbolViewStore":
        return SymbolViewStore(self.db, user)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("symbol_views", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    @staticmethod
    def _today(c: Conn, user: str, day: str) -> list[str]:
        rows = c.execute("SELECT symbol FROM user_symbol_views WHERE user_key = ? AND day = ? ORDER BY first_at, symbol",
                         (user, day)).fetchall()
        return [r[0] for r in rows]

    def today(self, day: str) -> list[str]:
        """Mã đã xem trong ngày `day` (YYYY-MM-DD), theo thứ tự xem lần đầu."""
        with self._connect() as c:
            return self._today(c, self.user, day)

    def claim(self, symbols: list[str], day: str, at: str, limit: int) -> list[str]:
        """Ghi các mã sắp xem. Cả nhóm cùng được hoặc cùng bị từ chối: thêm mã mới mà vượt `limit` thì ViewLimitReached
        và không ghi gì. Kiểm và ghi trong cùng giao dịch có khóa theo người dùng. Trả các mã đã xem hôm nay."""
        with self._connect(write=True) as c:
            c.lock(f"symbol_views:{self.user}")
            viewed = self._today(c, self.user, day)
            new = [s for s in dict.fromkeys(symbols) if s not in viewed]
            if len(viewed) + len(new) > limit:
                raise ViewLimitReached(viewed)
            for s in new:
                c.execute("INSERT INTO user_symbol_views (user_key, day, symbol, first_at) VALUES (?, ?, ?, ?)",
                          (self.user, day, s, at))
            if new:
                cutoff = (date.fromisoformat(day) - timedelta(days=KEEP_DAYS)).isoformat()
                c.execute("DELETE FROM user_symbol_views WHERE user_key = ? AND day < ?", (self.user, cutoff))
        return viewed + new
