"""Nơi nhận cảnh báo của từng người dùng (#44): chat Telegram tự liên kết, email, bật/tắt từng kênh (docs/alerts.md).

Liên kết Telegram: máy chủ phát mã dùng một lần (chỉ lưu bản băm, có hạn), người dùng mở
https://t.me/<bot>?start=<mã> và bấm Start; `sync_telegram_links` đọc tin của bot, khớp mã rồi lưu chat ID.
Chat ID là dữ liệu cá nhân: chỉ đọc theo `user_key`, hủy liên kết thì xóa.
"""
from __future__ import annotations

import hashlib
import re
import secrets
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Iterator

from wyckoff.alerts import AlertSendError, Channel, TelegramSender, email_channel, telegram_channel
from wyckoff.db import Conn, Database, add_column_step, sql_step
from wyckoff.portfolio import LOCAL_USER

LINK_TTL_S = 900   # mã liên kết có hạn 15 phút
LINKED_TEXT = "Wyckoff Agent: đã liên kết. Cảnh báo danh mục của bạn sẽ được gửi vào cuộc trò chuyện này."
_START = re.compile(r"^/start(?:@\w+)?\s+([A-Za-z0-9_-]{16,64})$")

MIGRATIONS = [
    sql_step(1, "kênh nhận cảnh báo theo người dùng",
             # near_enabled NULL: theo mặc định của máy chủ (WYCKOFF_ALERT_NEAR)
             """CREATE TABLE IF NOT EXISTS user_alert_channels (
                 user_key TEXT PRIMARY KEY,
                 telegram_chat_id TEXT,
                 telegram_name TEXT NOT NULL DEFAULT '',
                 telegram_linked_at TEXT,
                 telegram_enabled INTEGER NOT NULL DEFAULT 1,
                 email_enabled INTEGER NOT NULL DEFAULT 0,
                 near_enabled INTEGER)""",
             """CREATE TABLE IF NOT EXISTS user_telegram_links (
                 code_hash TEXT PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 expires DOUBLE PRECISION NOT NULL)"""),
    # #64: báo vị thế giả định đạt quy tắc; NULL là bật
    add_column_step(2, "cảnh báo vị thế giả định", "user_alert_channels", "forward_enabled", "INTEGER"),
    # #75: báo lệnh DNSE khớp; NULL là tắt, có giá trị là bật từ thời điểm đó (UTC, ISO) để không báo lệnh cũ hơn
    add_column_step(3, "báo lệnh DNSE khớp", "user_alert_channels", "fills_since", "TEXT"),
]


@dataclass(frozen=True)
class ChannelSettings:
    telegram_chat_id: str | None = None
    telegram_name: str = ""
    telegram_linked_at: str | None = None
    telegram_enabled: bool = True
    email_enabled: bool = False
    near_enabled: bool = True
    forward_enabled: bool = True   # #64: vị thế giả định đạt quy tắc lần đầu
    fills_since: str | None = None  # #75: bật báo lệnh DNSE khớp từ lúc này (UTC, ISO); None là tắt

    @property
    def fills_enabled(self) -> bool:
        return self.fills_since is not None


def _digest(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


class ChannelStore:
    """Cài đặt kênh nhận của một người dùng (`user`); `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str = LOCAL_USER, *, now: Callable[[], float] = time.time,
                 default_near: bool = True) -> None:
        self.db, self.user, self._now, self.default_near = db, user, now, default_near

    def for_user(self, user: str) -> "ChannelStore":
        return ChannelStore(self.db, user, now=self._now, default_near=self.default_near)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("alert_channels", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def _read(self, c: Conn) -> ChannelSettings:
        row = c.execute("SELECT telegram_chat_id, telegram_name, telegram_linked_at, telegram_enabled, email_enabled, near_enabled, "
                        "forward_enabled, fills_since FROM user_alert_channels WHERE user_key = ?", (self.user,)).fetchone()
        if row is None:
            return ChannelSettings(near_enabled=self.default_near)
        return ChannelSettings(row[0] or None, row[1], row[2], bool(row[3]), bool(row[4]),
                               self.default_near if row[5] is None else bool(row[5]), row[6] is None or bool(row[6]),
                               row[7] or None)

    def settings(self) -> ChannelSettings:
        with self._connect() as c:
            return self._read(c)

    def update(self, *, telegram_enabled: bool | None = None, email_enabled: bool | None = None,
               near_enabled: bool | None = None, forward_enabled: bool | None = None,
               fills_enabled: bool | None = None) -> ChannelSettings:
        """Đổi các công tắc được truyền vào; công tắc để None giữ nguyên. Bật báo lệnh khớp (#75) ghi thời điểm bật,
        bật lại khi đang bật thì giữ thời điểm cũ."""
        with self._connect(write=True) as c:
            c.lock(f"alert_channels:{self.user}")
            c.execute("INSERT INTO user_alert_channels (user_key) VALUES (?) ON CONFLICT (user_key) DO NOTHING", (self.user,))
            for column, value in (("telegram_enabled", telegram_enabled), ("email_enabled", email_enabled), ("near_enabled", near_enabled),
                                  ("forward_enabled", forward_enabled)):
                if value is not None:
                    c.execute(f"UPDATE user_alert_channels SET {column} = ? WHERE user_key = ?", (int(value), self.user))
            if fills_enabled is not None:
                since = datetime.fromtimestamp(self._now(), timezone.utc).isoformat(timespec="seconds") if fills_enabled else None
                c.execute("UPDATE user_alert_channels SET fills_since = " + ("COALESCE(fills_since, ?)" if fills_enabled else "?")
                          + " WHERE user_key = ?", (since, self.user))
            return self._read(c)

    def issue_link_code(self) -> str:
        """Mã liên kết mới cho người dùng này; mã cũ của họ hết hiệu lực. Database chỉ giữ bản băm."""
        code = secrets.token_urlsafe(24)
        with self._connect(write=True) as c:
            c.execute("DELETE FROM user_telegram_links WHERE user_key = ? OR expires <= ?", (self.user, self._now()))
            c.execute("INSERT INTO user_telegram_links (code_hash, user_key, expires) VALUES (?, ?, ?)",
                      (_digest(code), self.user, self._now() + LINK_TTL_S))
        return code

    def claim(self, code: str, chat_id: str, name: str = "") -> str | None:
        """Dùng một mã liên kết: gắn chat cho người đã xin mã (không phụ thuộc `self.user`). Trả tài khoản, hoặc None
        khi mã sai, đã dùng hay hết hạn."""
        with self._connect(write=True) as c:
            row = c.execute("DELETE FROM user_telegram_links WHERE code_hash = ? AND expires > ? RETURNING user_key",
                            (_digest(code), self._now())).fetchone()
            if row is None:
                return None
            user = row[0]
            linked_at = datetime.fromtimestamp(self._now(), timezone.utc).isoformat(timespec="seconds")
            c.execute("INSERT INTO user_alert_channels (user_key, telegram_chat_id, telegram_name, telegram_linked_at, telegram_enabled) "
                      "VALUES (?, ?, ?, ?, 1) ON CONFLICT (user_key) DO UPDATE SET telegram_chat_id = EXCLUDED.telegram_chat_id, "
                      "telegram_name = EXCLUDED.telegram_name, telegram_linked_at = EXCLUDED.telegram_linked_at, telegram_enabled = 1",
                      (user, chat_id, name[:80], linked_at))
            return user

    def unlink(self) -> bool:
        """Xóa chat ID và mã liên kết đang chờ của người dùng này."""
        with self._connect(write=True) as c:
            c.execute("DELETE FROM user_telegram_links WHERE user_key = ?", (self.user,))
            return c.execute("UPDATE user_alert_channels SET telegram_chat_id = NULL, telegram_name = '', telegram_linked_at = NULL "
                             "WHERE user_key = ? AND telegram_chat_id IS NOT NULL", (self.user,)).rowcount > 0


def sync_telegram_links(bot: TelegramSender, store: ChannelStore) -> list[str]:
    """Đọc tin mới của bot, gắn chat cho những mã liên kết hợp lệ, trả các tài khoản vừa liên kết.

    Chỉ nhận chat riêng với bot (không nhận nhóm, vì tin cảnh báo là thông tin riêng). Sau khi đọc thì báo
    Telegram bỏ các tin đó; mã chỉ dùng một lần nên đọc lại cũng không liên kết lần hai.
    """
    claimed: list[str] = []
    last: int | None = None
    for update in bot.updates():
        if isinstance(update.get("update_id"), int):
            last = update["update_id"] if last is None else max(last, update["update_id"])
        message: dict[str, Any] = update.get("message") or {}
        chat: dict[str, Any] = message.get("chat") or {}
        match = _START.match((message.get("text") or "").strip())
        if not match or chat.get("type") != "private" or chat.get("id") is None:
            continue
        name = chat.get("first_name") or chat.get("username") or ""
        user = store.claim(match.group(1), str(chat["id"]), name)
        if user is None:
            continue
        claimed.append(user)
        try:
            bot.to(str(chat["id"])).send(LINKED_TEXT)
        except AlertSendError:
            pass   # đã liên kết; tin xác nhận không tới thì người dùng vẫn thấy trạng thái trên trang
    if last is not None:
        try:
            bot.updates(offset=last + 1)
        except AlertSendError:
            pass
    return claimed


def user_channels(cfg: ChannelSettings, *, bot: TelegramSender | None, env_sender: TelegramSender | None,
                  mailer: Any | None, email: str | None) -> list[Channel]:
    """Các kênh đang dùng được của một người dùng.

    `env_sender`: chat trong .env (TELEGRAM_CHAT_ID), chỉ truyền cho chủ hệ thống và chỉ dùng khi họ chưa tự liên kết.
    `email`: địa chỉ đã xác minh của tài khoản; `mailer` None khi máy chủ chưa cấu hình SMTP.
    """
    channels: list[Channel] = []
    if cfg.telegram_enabled:
        if cfg.telegram_chat_id and bot is not None:
            channels.append(telegram_channel(bot.to(cfg.telegram_chat_id)))
        elif not cfg.telegram_chat_id and env_sender is not None:
            channels.append(telegram_channel(env_sender))
    if cfg.email_enabled and email and mailer is not None:
        channels.append(email_channel(mailer, email))
    return channels
