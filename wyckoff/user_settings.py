"""Cài đặt cá nhân của từng tài khoản (roadmap #73, trang /tai-khoan/cai-dat).

Hiện có một tùy chọn: giao diện Tối (mặc định), Sáng hoặc Theo hệ thống. Lựa chọn lưu theo tài khoản và được chép
vào cookie `THEME_COOKIE` (lúc lưu và lúc đăng nhập) để giao diện web đặt `<html data-theme>` ngay khi server dựng
trang, không nháy màu. Cookie chỉ chứa tên giao diện, không có thông tin tài khoản.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterator

from wyckoff.db import Conn, Database, sql_step

THEMES = ("dark", "light", "system")
DEFAULT_THEME = "dark"
THEME_COOKIE = "wyckoff_theme"
THEME_COOKIE_MAX_AGE = 400 * 24 * 3600   # trần của trình duyệt cho cookie lâu dài

MIGRATIONS = [
    sql_step(1, "cài đặt cá nhân",
             """CREATE TABLE IF NOT EXISTS user_settings (
                 user_key TEXT PRIMARY KEY,
                 theme TEXT NOT NULL,
                 updated TEXT NOT NULL)"""),
]


@dataclass(frozen=True)
class UserSettings:
    theme: str = DEFAULT_THEME


class SettingsStore:
    """Cài đặt của một người dùng. `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str) -> None:
        self.db = db
        self.user = user

    def for_user(self, user: str) -> "SettingsStore":
        return SettingsStore(self.db, user)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("user_settings", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def get(self) -> UserSettings:
        """Chưa lưu lần nào thì trả mặc định (Tối)."""
        with self._connect() as c:
            row = c.execute("SELECT theme FROM user_settings WHERE user_key = ?", (self.user,)).fetchone()
        theme = row[0] if row and row[0] in THEMES else DEFAULT_THEME
        return UserSettings(theme=theme)

    def set_theme(self, theme: str) -> UserSettings:
        if theme not in THEMES:
            raise ValueError(f"giao diện không hợp lệ: {theme}")
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            c.execute("""INSERT INTO user_settings (user_key, theme, updated) VALUES (?, ?, ?)
                         ON CONFLICT (user_key) DO UPDATE SET theme = excluded.theme, updated = excluded.updated""",
                      (self.user, theme, now))
        return UserSettings(theme=theme)
