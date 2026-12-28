"""Cài đặt cá nhân của từng tài khoản (roadmap #73, trang /tai-khoan/cai-dat).

Giao diện Tối (mặc định), Sáng hoặc Theo hệ thống; bố cục thẻ trang Vĩ mô (#83, `macro_cards`); khóa học sắp ra mắt
muốn nhận thông báo (`course_waitlist`, trang /khoa-hoc); hồ sơ hiển thị (tên hiển thị, ảnh đại diện chọn trong bộ có
sẵn hoặc ảnh tải lên đã thu nhỏ ở trình duyệt, trang /tai-khoan). Lựa chọn lưu theo tài khoản và được chép
vào cookie `THEME_COOKIE` (lúc lưu và lúc đăng nhập) để giao diện web đặt `<html data-theme>` ngay khi server dựng
trang, không nháy màu. Cookie chỉ chứa tên giao diện, không có thông tin tài khoản.
"""
from __future__ import annotations

import base64
import json
import re
import unicodedata
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterator

from wyckoff.db import Conn, Database, sql_step

THEMES = ("dark", "light", "system")
DEFAULT_THEME = "dark"
THEME_COOKIE = "wyckoff_theme"
THEME_COOKIE_MAX_AGE = 400 * 24 * 3600   # trần của trình duyệt cho cookie lâu dài
# Khóa đang biên soạn ở trang /khoa-hoc (cùng mã với web/components/course/UpcomingCourses.tsx)
UPCOMING_COURSES = ("ky-thuat", "rui-ro", "dong-tien")
# Hồ sơ hiển thị: tên tối đa 40 ký tự; ảnh đại diện có sẵn là tám huy hiệu khiên của giải nhóm
# (cùng mã với web/lib/crests.ts); bộ cũ không còn cho chọn nhưng ai đang dùng vẫn giữ (OLD_PRESETS ở web/lib/profile.ts);
# ảnh tải lên đã thu nhỏ còn 160px ở trình duyệt nên giới hạn 96 KB, chỉ PNG, JPEG, WebP nhận theo chữ ký file
DISPLAY_NAME_MAX = 40
AVATAR_PRESETS = ("chim-ung", "dai-bang", "soi", "bo-tot", "cao", "cu", "ca-heo", "cuu")
AVATAR_PRESETS_OLD = ("hat-mam", "bieu-do", "ngoi-sao", "dong-xu", "ten-lua", "la-chan", "la-ban", "vuong-mien")
AVATAR_MAX_BYTES = 96 * 1024

MIGRATIONS = [
    sql_step(1, "cài đặt cá nhân",
             """CREATE TABLE IF NOT EXISTS user_settings (
                 user_key TEXT PRIMARY KEY,
                 theme TEXT NOT NULL,
                 updated TEXT NOT NULL)"""),
    # Bố cục thẻ trang Vĩ mô (#83): JSON {vùng: [mã chỉ số]}; vùng chưa có là bố cục mặc định
    sql_step(2, "bố cục thẻ vĩ mô", "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS macro_cards TEXT"),
    # Đăng ký nhận thông báo khi mở lớp: JSON [mã khóa sắp ra mắt]
    sql_step(3, "khóa chờ mở lớp", "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS course_waitlist TEXT"),
    # Hồ sơ hiển thị: tên, ảnh đại diện (`preset:<mã>` hoặc `image`), ảnh tải lên base64 kèm loại, lúc đổi ảnh
    sql_step(4, "hồ sơ hiển thị",
             "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS display_name TEXT",
             "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS avatar TEXT",
             "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS avatar_image TEXT",
             "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS avatar_mime TEXT",
             "ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS avatar_updated TEXT"),
]


def clean_display_name(raw: str | None) -> str | None:
    """Gộp khoảng trắng, bỏ ký tự điều khiển; rỗng là None (về tên đăng nhập). Quá dài thì ValueError."""
    text = unicodedata.normalize("NFC", raw or "")
    text = "".join(" " if ch.isspace() else ch for ch in text if ch.isspace() or unicodedata.category(ch)[0] != "C")
    text = re.sub(r" +", " ", text).strip()
    if len(text) > DISPLAY_NAME_MAX:
        raise ValueError(f"Tên hiển thị tối đa {DISPLAY_NAME_MAX} ký tự.")
    return text or None


def image_mime(data: bytes) -> str | None:
    """Loại ảnh theo chữ ký đầu file, không tin loại trình duyệt khai."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@dataclass(frozen=True)
class Profile:
    """Hồ sơ hiển thị. `avatar`: None (chữ cái đầu), `preset:<mã>` hoặc `image`; `updated` đổi mỗi lần đổi ảnh."""
    display_name: str | None = None
    avatar: str | None = None
    updated: str | None = None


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

    def macro_cards(self, region: str) -> list[str] | None:
        """Bố cục thẻ vĩ mô đã lưu của vùng; None là chưa tùy chỉnh (dùng mặc định). Mã kiểm tra ở `macro_view`."""
        with self._connect() as c:
            row = c.execute("SELECT macro_cards FROM user_settings WHERE user_key = ?", (self.user,)).fetchone()
        cards = json.loads(row[0]).get(region) if row and row[0] else None
        return [k for k in cards if isinstance(k, str)] if isinstance(cards, list) else None

    def set_macro_cards(self, region: str, cards: list[str] | None) -> None:
        """Lưu bố cục của vùng; None xóa bố cục vùng đó (về mặc định). Giữ nguyên giao diện và vùng khác."""
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            c.lock("user_settings")
            row = c.execute("SELECT macro_cards FROM user_settings WHERE user_key = ?", (self.user,)).fetchone()
            data = json.loads(row[0]) if row and row[0] else {}
            if cards is None:
                data.pop(region, None)
            else:
                data[region] = list(cards)
            c.execute("""INSERT INTO user_settings (user_key, theme, updated, macro_cards) VALUES (?, ?, ?, ?)
                         ON CONFLICT (user_key) DO UPDATE SET macro_cards = excluded.macro_cards,
                         updated = excluded.updated""",
                      (self.user, DEFAULT_THEME, now, json.dumps(data) if data else None))

    def course_waitlist(self) -> list[str]:
        """Khóa sắp ra mắt người dùng muốn nhận thông báo, theo thứ tự `UPCOMING_COURSES`; mã đã mở lớp thì bỏ."""
        with self._connect() as c:
            row = c.execute("SELECT course_waitlist FROM user_settings WHERE user_key = ?", (self.user,)).fetchone()
        saved = json.loads(row[0]) if row and row[0] else []
        return [k for k in UPCOMING_COURSES if k in saved]

    def set_course_waitlist(self, course: str, on: bool) -> list[str]:
        """Bật hoặc tắt nhận thông báo cho một khóa sắp ra mắt; giữ nguyên cài đặt khác."""
        if course not in UPCOMING_COURSES:
            raise ValueError(f"không có khóa sắp ra mắt: {course}")
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            c.lock("user_settings")
            row = c.execute("SELECT course_waitlist FROM user_settings WHERE user_key = ?", (self.user,)).fetchone()
            saved = set(json.loads(row[0]) if row and row[0] else [])
            saved = saved | {course} if on else saved - {course}
            chosen = [k for k in UPCOMING_COURSES if k in saved]
            c.execute("""INSERT INTO user_settings (user_key, theme, updated, course_waitlist) VALUES (?, ?, ?, ?)
                         ON CONFLICT (user_key) DO UPDATE SET course_waitlist = excluded.course_waitlist,
                         updated = excluded.updated""",
                      (self.user, DEFAULT_THEME, now, json.dumps(chosen) if chosen else None))
        return chosen

    def profile(self) -> Profile:
        with self._connect() as c:
            row = c.execute("SELECT display_name, avatar, avatar_updated FROM user_settings WHERE user_key = ?",
                            (self.user,)).fetchone()
        if not row:
            return Profile()
        avatar = row[1]
        if avatar and avatar.startswith("preset:") and avatar[7:] not in AVATAR_PRESETS + AVATAR_PRESETS_OLD:
            avatar = None   # mã đã bỏ khỏi bộ ảnh: về chữ cái đầu
        return Profile(display_name=row[0], avatar=avatar, updated=row[2])

    def _upsert(self, c: Conn, columns: dict[str, str | None]) -> None:
        """Ghi các cột hồ sơ, giữ nguyên giao diện và cài đặt khác. Tên cột chỉ lấy từ code, không từ người dùng."""
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        names = list(columns)
        c.execute(f"""INSERT INTO user_settings (user_key, theme, updated, {", ".join(names)})
                      VALUES (?, ?, ?, {", ".join("?" for _ in names)})
                      ON CONFLICT (user_key) DO UPDATE SET {", ".join(f"{n} = excluded.{n}" for n in names)},
                      updated = excluded.updated""",
                  (self.user, DEFAULT_THEME, now, *columns.values()))

    def set_display_name(self, raw: str | None) -> Profile:
        name = clean_display_name(raw)
        with self._connect(write=True) as c:
            self._upsert(c, {"display_name": name})
        return self.profile()

    def set_avatar_preset(self, preset: str | None) -> Profile:
        """Chọn ảnh trong bộ có sẵn; None về chữ cái đầu. Xóa ảnh tải lên trước đó."""
        if preset is not None and preset not in AVATAR_PRESETS:
            raise ValueError(f"không có ảnh đại diện: {preset}")
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            self._upsert(c, {"avatar": f"preset:{preset}" if preset else None, "avatar_image": None,
                             "avatar_mime": None, "avatar_updated": now})
        return self.profile()

    def set_avatar_image(self, data: bytes) -> Profile:
        mime = image_mime(data)
        if mime is None:
            raise ValueError("Ảnh phải là PNG, JPEG hoặc WebP.")
        if len(data) > AVATAR_MAX_BYTES:
            raise ValueError("Ảnh quá lớn, tối đa 96 KB sau khi thu nhỏ.")
        now = datetime.now(timezone.utc).isoformat(timespec="microseconds")
        with self._connect(write=True) as c:
            self._upsert(c, {"avatar": "image", "avatar_image": base64.b64encode(data).decode("ascii"),
                             "avatar_mime": mime, "avatar_updated": now})
        return self.profile()

    def avatar_image(self) -> tuple[str, bytes] | None:
        """(loại, nội dung) của ảnh tải lên đang dùng; None khi dùng bộ có sẵn hoặc chữ cái đầu."""
        with self._connect() as c:
            row = c.execute("SELECT avatar, avatar_image, avatar_mime FROM user_settings WHERE user_key = ?",
                            (self.user,)).fetchone()
        if not row or row[0] != "image" or not row[1] or not row[2]:
            return None
        return row[2], base64.b64decode(row[1])

    def set_theme(self, theme: str) -> UserSettings:
        if theme not in THEMES:
            raise ValueError(f"giao diện không hợp lệ: {theme}")
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect(write=True) as c:
            c.execute("""INSERT INTO user_settings (user_key, theme, updated) VALUES (?, ?, ?)
                         ON CONFLICT (user_key) DO UPDATE SET theme = excluded.theme, updated = excluded.updated""",
                      (self.user, theme, now))
        return UserSettings(theme=theme)
