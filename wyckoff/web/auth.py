"""Đăng nhập một tài khoản cho API: băm mật khẩu (scrypt), phiên lưu trong SQLite, khóa tạm khi sai nhiều lần.

Tài khoản cấu hình bằng WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH (tạo bằng scripts/set_password.py).
Không ghi mật khẩu, chuỗi băm hay token phiên vào log.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import math
import secrets
import threading
import time
from pathlib import Path
from typing import Callable

from wyckoff.db import Database, open_database, sql_step

COOKIE_NAME = "wyckoff_session"
MAX_FAILURES = 5          # số lần sai liên tiếp trước khi khóa
LOCK_SECONDS = 60
MIN_PASSWORD_CHARS = 10
MAX_PASSWORD_CHARS = 256  # chặn thân yêu cầu quá dài làm tốn CPU khi băm

# scrypt: N=2^15, r=8, p=1 cần khoảng 32 MB cho mỗi lần băm
_N, _R, _P, _DKLEN = 2 ** 15, 8, 1, 32
_MAXMEM = 128 * 1024 * 1024
# Giới hạn tham số đọc từ chuỗi băm, để một chuỗi sai trong .env không làm treo máy
_MAX_N, _MAX_R, _MAX_P = 2 ** 17, 16, 4


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def hash_password(password: str, *, n: int = _N) -> str:
    """Chuỗi `scrypt:N:r:p:salt:hash`. Dùng dấu hai chấm vì `$` bị Docker Compose thay thế khi đọc .env."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=_R, p=_P, dklen=_DKLEN, maxmem=_MAXMEM)
    return f"scrypt:{n}:{_R}:{_P}:{_b64(salt)}:{_b64(digest)}"


def parse_hash(encoded: str) -> tuple[int, int, int, bytes, bytes]:
    """Ném ValueError nếu chuỗi băm không đúng định dạng."""
    parts = encoded.split(":")
    if len(parts) != 6 or parts[0] != "scrypt":
        raise ValueError("Chuỗi băm phải có dạng scrypt:N:r:p:salt:hash.")
    n, r, p = (int(x) for x in parts[1:4])
    if not (2 <= n <= _MAX_N and n & (n - 1) == 0 and 1 <= r <= _MAX_R and 1 <= p <= _MAX_P):
        raise ValueError("Tham số scrypt trong chuỗi băm không hợp lệ.")
    salt, digest = _unb64(parts[4]), _unb64(parts[5])
    if len(salt) < 8 or len(digest) < 16:
        raise ValueError("Chuỗi băm quá ngắn.")
    return n, r, p, salt, digest


def verify_password(password: str, encoded: str) -> bool:
    try:
        n, r, p, salt, digest = parse_hash(encoded)
    except ValueError:
        return False
    got = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=len(digest), maxmem=_MAXMEM)
    return hmac.compare_digest(got, digest)


MIGRATIONS = [
    sql_step(1, "phiên đăng nhập",
             "CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, cred TEXT NOT NULL, "
             "created {real} NOT NULL, expires {real} NOT NULL)"),
]


class AuthConfigError(RuntimeError):
    """Cấu hình đăng nhập thiếu hoặc sai; ứng dụng không khởi động."""


class Auth:
    """Kiểm tra mật khẩu và quản lý phiên. `enabled` là False khi chưa đặt tài khoản: API mở như trước."""

    def __init__(self, user: str, password_hash: str, db: str | Path | Database, *, session_days: float = 30,
                 required: bool = False, now: Callable[[], float] = time.time):
        user, password_hash = user.strip(), password_hash.strip()
        if bool(user) != bool(password_hash):
            raise AuthConfigError("Cần đặt cả WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH (scripts/set_password.py).")
        if password_hash:
            try:
                parse_hash(password_hash)
            except ValueError as exc:
                raise AuthConfigError(f"WYCKOFF_AUTH_PASSWORD_HASH không hợp lệ: {exc} Tạo lại bằng scripts/set_password.py.") from exc
        elif required:
            raise AuthConfigError(
                "Máy chủ lắng nghe ngoài máy này nên bắt buộc có đăng nhập: chạy `python scripts/set_password.py` "
                "rồi đặt WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH trong .env.")
        self.user = user
        self.enabled = bool(password_hash)
        self._hash = password_hash
        self._ttl = session_days * 86400
        self._now = now
        self._lock = threading.Lock()
        self._failures = 0
        self._locked_until = 0.0
        # Đổi tên hoặc mật khẩu thì mọi phiên cũ hết hiệu lực
        self._cred = hashlib.sha256(f"{user}\n{password_hash}".encode("utf-8")).hexdigest()[:32]
        self._db = open_database(db)
        if self.enabled:
            with self._conn(write=True) as c:
                c.execute("DELETE FROM sessions WHERE expires <= ? OR cred != ?", (self._now(), self._cred))

    def _conn(self, *, write: bool = False):
        self._db.migrate("auth", MIGRATIONS)
        return self._db.connect(write=write)

    @staticmethod
    def _digest(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    @property
    def max_age(self) -> int:
        return int(self._ttl)

    def locked_for(self) -> int:
        """Số giây còn bị khóa đăng nhập (0: không khóa)."""
        with self._lock:
            return max(0, math.ceil(self._locked_until - self._now()))

    def login(self, username: str, password: str) -> str | None:
        """Trả token phiên khi đúng, None khi sai. Gọi `locked_for()` trước để biết có đang bị khóa."""
        if not self.enabled or self.locked_for():
            return None
        # Luôn băm, kể cả khi sai tên, để thời gian phản hồi không lộ tên đăng nhập
        ok_password = verify_password(password, self._hash)
        ok_user = hmac.compare_digest(username.strip().encode("utf-8"), self.user.encode("utf-8"))
        with self._lock:
            if not (ok_user and ok_password):
                self._failures += 1
                if self._failures >= MAX_FAILURES:
                    self._failures = 0
                    self._locked_until = self._now() + LOCK_SECONDS
                return None
            self._failures = 0
        token = secrets.token_urlsafe(32)
        now = self._now()
        with self._conn(write=True) as c:
            c.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            c.execute("INSERT INTO sessions (token_hash, cred, created, expires) VALUES (?, ?, ?, ?)",
                      (self._digest(token), self._cred, now, now + self._ttl))
        return token

    def valid(self, token: str | None) -> bool:
        if not self.enabled:
            return True
        if not token or len(token) > 200:
            return False
        with self._conn() as c:
            row = c.execute("SELECT expires FROM sessions WHERE token_hash = ? AND cred = ?",
                            (self._digest(token), self._cred)).fetchone()
        return row is not None and row[0] > self._now()

    def logout(self, token: str | None) -> None:
        if self.enabled and token and len(token) <= 200:
            with self._conn(write=True) as c:
                c.execute("DELETE FROM sessions WHERE token_hash = ?", (self._digest(token),))

