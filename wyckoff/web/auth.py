"""Tài khoản và đăng nhập cho API (#10, #34, docs/accounts.md): băm mật khẩu (scrypt), phiên, mã mời,
token xác minh email và đặt lại mật khẩu. Lưu trong SQLite hoặc Postgres (wyckoff/db.py).

Tài khoản admin cấu hình bằng WYCKOFF_AUTH_USER và WYCKOFF_AUTH_PASSWORD_HASH (scripts/set_password.py); để trống
thì không bật đăng nhập. Người khác tự đăng ký bằng email (cần mã mời khi WYCKOFF_SIGNUP=invite).
Không ghi mật khẩu, chuỗi băm hay token (phiên, xác minh, đặt lại) vào log; database chỉ lưu bản băm của token.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from wyckoff.db import Conn, Database, IntegrityError, add_column_step, open_database, sql_step

COOKIE_NAME = "wyckoff_session"
MAX_FAILURES = 5          # số lần sai trong LOCK_SECONDS cho một tên đăng nhập trước khi khóa tạm
LOCK_SECONDS = 60
VERIFY_TTL = 24 * 3600    # link xác minh email
RESET_TTL = 3600          # link đặt lại mật khẩu
MAX_EMAIL_CHARS = 254
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"   # bỏ 0, 1, I, O dễ nhầm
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
    # #34: nhiều tài khoản. `login` là email (chữ thường) hoặc tên của admin cấu hình trong .env
    sql_step(2, "tài khoản, mã mời, token",
             """CREATE TABLE IF NOT EXISTS accounts (
                 id {id},
                 login TEXT NOT NULL UNIQUE,
                 email TEXT UNIQUE,
                 password_hash TEXT NOT NULL,
                 role TEXT NOT NULL DEFAULT 'user',
                 status TEXT NOT NULL DEFAULT 'pending',
                 verified_at TEXT,
                 created TEXT NOT NULL)""",
             """CREATE TABLE IF NOT EXISTS invites (
                 code TEXT PRIMARY KEY,
                 max_uses INTEGER NOT NULL DEFAULT 1,
                 used INTEGER NOT NULL DEFAULT 0,
                 expires TEXT,
                 note TEXT NOT NULL DEFAULT '',
                 revoked INTEGER NOT NULL DEFAULT 0,
                 created TEXT NOT NULL)""",
             """CREATE TABLE IF NOT EXISTS auth_tokens (
                 token_hash TEXT PRIMARY KEY,
                 account_id BIGINT NOT NULL,
                 kind TEXT NOT NULL,
                 expires {real} NOT NULL,
                 used_at {real},
                 created {real} NOT NULL)"""),
    add_column_step(3, "phiên gắn với tài khoản", "sessions", "account_id", "BIGINT NOT NULL DEFAULT 0"),
]
TABLES = ["accounts", "invites", "auth_tokens", "sessions"]


class AuthConfigError(RuntimeError):
    """Cấu hình đăng nhập thiếu hoặc sai; ứng dụng không khởi động."""


class SignupError(ValueError):
    """Đăng ký không hợp lệ (mã mời, email, mật khẩu); thông báo hiển thị được cho người dùng."""


@dataclass(frozen=True)
class Account:
    id: int
    login: str
    email: str | None
    password_hash: str
    role: str        # admin | user
    status: str      # pending (chưa xác minh email) | active | locked
    verified_at: str | None
    created: str

    @property
    def active(self) -> bool:
        return self.status == "active"


@dataclass(frozen=True)
class Invite:
    code: str
    max_uses: int
    used: int
    expires: str | None
    note: str
    revoked: bool
    created: str


def normalize_email(raw: str) -> str:
    return raw.strip().lower()


def valid_email(email: str) -> bool:
    return len(email) <= MAX_EMAIL_CHARS and bool(EMAIL_RE.match(email))


def password_problem(password: str) -> str | None:
    if len(password) < MIN_PASSWORD_CHARS:
        return f"Mật khẩu cần ít nhất {MIN_PASSWORD_CHARS} ký tự."
    if len(password) > MAX_PASSWORD_CHARS:
        return "Mật khẩu quá dài."
    return None


def normalize_invite(raw: str) -> str:
    return re.sub(r"[^0-9A-Z]", "", raw.upper())


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")


_ACCOUNT_COLS = "id, login, email, password_hash, role, status, verified_at, created"


class Auth:
    """Tài khoản, phiên và token. `enabled` là False khi chưa đặt tài khoản admin: API mở như trước, không có đăng ký.

    `user` là tên đăng nhập của admin cấu hình trong .env (chủ dữ liệu một người dùng có từ trước #34).
    """

    def __init__(self, user: str, password_hash: str, db: str | Path | Database, *, session_days: float = 30,
                 required: bool = False, now: Callable[[], float] = time.time, hash_cost: int = _N):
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
        self._ttl = session_days * 86400
        self._now = now
        self._hash_cost = hash_cost
        # Băm thử khi tên đăng nhập không tồn tại, để thời gian phản hồi không lộ tài khoản nào có thật
        self._dummy_hash = hash_password(secrets.token_urlsafe(16), n=hash_cost)
        self._db = open_database(db)
        if self.enabled:
            self._sync_admin(password_hash)
            with self._conn(write=True) as c:
                c.execute("DELETE FROM sessions WHERE expires <= ?", (self._now(),))
                c.execute("DELETE FROM auth_tokens WHERE expires <= ?", (self._now() - 7 * 86400,))

    # Kết nối -------------------------------------------------------------------

    def _conn(self, *, write: bool = False):
        self._db.migrate("auth", MIGRATIONS)
        return self._db.connect(write=write)

    @staticmethod
    def _digest(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    @staticmethod
    def _cred(account: Account) -> str:
        """Gắn phiên với mật khẩu hiện tại: đổi mật khẩu thì mọi phiên cũ hết hiệu lực."""
        return hashlib.sha256(f"{account.id}\n{account.password_hash}".encode("utf-8")).hexdigest()[:32]

    @property
    def max_age(self) -> int:
        return int(self._ttl)

    def _sync_admin(self, password_hash: str) -> None:
        """Tài khoản admin theo .env: tạo nếu chưa có; đổi mật khẩu trong .env thì cập nhật (phiên cũ hết hiệu lực)."""
        with self._conn(write=True) as c:
            c.lock("accounts")
            row = c.execute("SELECT id, password_hash FROM accounts WHERE login = ?", (self.user,)).fetchone()
            if row is None:
                c.insert("INSERT INTO accounts (login, password_hash, role, status, created) VALUES (?, ?, 'admin', 'active', ?)",
                         (self.user, password_hash, _iso(self._now())))
            elif row[1] != password_hash:
                c.execute("UPDATE accounts SET password_hash = ?, role = 'admin', status = 'active' WHERE id = ?",
                          (password_hash, row[0]))

    # Tài khoản -----------------------------------------------------------------

    def _account(self, c: Conn, where: str, value: object) -> Account | None:
        row = c.execute(f"SELECT {_ACCOUNT_COLS} FROM accounts WHERE {where} = ?", (value,)).fetchone()
        return Account(int(row[0]), *row[1:]) if row else None

    def account_by_login(self, login: str) -> Account | None:
        key = login.strip()
        with self._conn() as c:
            return self._account(c, "login", key) or self._account(c, "login", normalize_email(key))

    def account_by_email(self, email: str) -> Account | None:
        with self._conn() as c:
            return self._account(c, "email", normalize_email(email))

    def accounts(self) -> list[Account]:
        with self._conn() as c:
            rows = c.execute(f"SELECT {_ACCOUNT_COLS} FROM accounts ORDER BY id").fetchall()
        return [Account(int(r[0]), *r[1:]) for r in rows]

    def authenticate(self, login: str, password: str) -> Account | None:
        """Tài khoản nếu đúng mật khẩu (kể cả chưa xác minh hay bị khóa: người gọi xét `status`), không thì None."""
        account = self.account_by_login(login) if login.strip() else None
        ok = verify_password(password, account.password_hash if account else self._dummy_hash)
        return account if account and ok else None

    # Phiên ---------------------------------------------------------------------

    def create_session(self, account: Account) -> str:
        token = secrets.token_urlsafe(32)
        now = self._now()
        with self._conn(write=True) as c:
            c.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            c.execute("INSERT INTO sessions (token_hash, cred, created, expires, account_id) VALUES (?, ?, ?, ?, ?)",
                      (self._digest(token), self._cred(account), now, now + self._ttl, account.id))
        return token

    def login(self, username: str, password: str) -> str | None:
        """Token phiên khi đúng mật khẩu và tài khoản đang hoạt động, không thì None."""
        if not self.enabled:
            return None
        account = self.authenticate(username, password)
        return self.create_session(account) if account and account.active else None

    def session_account(self, token: str | None) -> Account | None:
        if not self.enabled or not token or len(token) > 200:
            return None
        with self._conn() as c:
            row = c.execute("SELECT account_id, cred, expires FROM sessions WHERE token_hash = ?", (self._digest(token),)).fetchone()
            if row is None or row[2] <= self._now():
                return None
            account = self._account(c, "id", int(row[0]))
        if account is None or not account.active or not hmac.compare_digest(row[1], self._cred(account)):
            return None
        return account

    def valid(self, token: str | None) -> bool:
        return True if not self.enabled else self.session_account(token) is not None

    def logout(self, token: str | None) -> None:
        if self.enabled and token and len(token) <= 200:
            with self._conn(write=True) as c:
                c.execute("DELETE FROM sessions WHERE token_hash = ?", (self._digest(token),))

    # Đăng ký -------------------------------------------------------------------

    def create_invite(self, *, max_uses: int = 1, days: float | None = 14, note: str = "") -> str:
        if max_uses < 1:
            raise ValueError("Số lần dùng phải từ 1.")
        raw = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(8))
        code = f"WYK-{raw[:4]}-{raw[4:]}"
        expires = _iso(self._now() + days * 86400) if days else None
        with self._conn(write=True) as c:
            c.execute("INSERT INTO invites (code, max_uses, expires, note, created) VALUES (?, ?, ?, ?, ?)",
                      (normalize_invite(code), max_uses, expires, note.strip()[:200], _iso(self._now())))
        return code

    def invites(self) -> list[Invite]:
        with self._conn() as c:
            rows = c.execute("SELECT code, max_uses, used, expires, note, revoked, created FROM invites ORDER BY created").fetchall()
        return [Invite(r[0], int(r[1]), int(r[2]), r[3], r[4], bool(r[5]), r[6]) for r in rows]

    def revoke_invite(self, code: str) -> bool:
        with self._conn(write=True) as c:
            return c.execute("UPDATE invites SET revoked = 1 WHERE code = ?", (normalize_invite(code),)).rowcount > 0

    def _usable_invite(self, c: Conn, code: str) -> bool:
        row = c.execute("SELECT max_uses, used, expires, revoked FROM invites WHERE code = ?", (normalize_invite(code),)).fetchone()
        return bool(row) and not row[3] and int(row[1]) < int(row[0]) and (row[2] is None or row[2] > _iso(self._now()))

    def signup(self, email: str, password: str, invite: str | None) -> tuple[Account, bool]:
        """Tạo tài khoản chờ xác minh. Trả (tài khoản, đã có từ trước). Email đã có thì không tạo, không dùng mã mời.

        `invite` None: không cần mã mời (WYCKOFF_SIGNUP=open). Ném SignupError khi dữ liệu không hợp lệ.
        """
        if not self.enabled:
            raise SignupError("Máy chủ chưa bật đăng nhập nên chưa mở đăng ký.")
        email = normalize_email(email)
        if not valid_email(email):
            raise SignupError("Email không hợp lệ.")
        problem = password_problem(password)
        if problem:
            raise SignupError(problem)
        password_hash = hash_password(password, n=self._hash_cost)
        with self._conn(write=True) as c:
            c.lock("accounts")
            if invite is not None and not self._usable_invite(c, invite):
                raise SignupError("Mã mời không đúng, đã hết hạn hoặc đã dùng hết.")
            existing = self._account(c, "email", email) or self._account(c, "login", email)
            if existing:
                return existing, True
            try:
                aid = c.insert("INSERT INTO accounts (login, email, password_hash, role, status, created) "
                               "VALUES (?, ?, ?, 'user', 'pending', ?)", (email, email, password_hash, _iso(self._now())))
            except IntegrityError:   # hai yêu cầu cùng email cùng lúc
                raise SignupError("Không tạo được tài khoản, thử lại.") from None
            if invite is not None:
                c.execute("UPDATE invites SET used = used + 1 WHERE code = ?", (normalize_invite(invite),))
            account = self._account(c, "id", aid)
        assert account is not None
        return account, False

    # Token xác minh email và đặt lại mật khẩu ----------------------------------

    def issue_token(self, account: Account, kind: str) -> str:
        """Token dùng một lần; token cùng loại phát trước đó của tài khoản hết hiệu lực."""
        ttl = VERIFY_TTL if kind == "verify" else RESET_TTL
        token = secrets.token_urlsafe(32)
        now = self._now()
        with self._conn(write=True) as c:
            c.execute("DELETE FROM auth_tokens WHERE account_id = ? AND kind = ? AND used_at IS NULL", (account.id, kind))
            c.execute("INSERT INTO auth_tokens (token_hash, account_id, kind, expires, created) VALUES (?, ?, ?, ?, ?)",
                      (self._digest(token), account.id, kind, now + ttl, now))
        return token

    def _token_account(self, c: Conn, token: str, kind: str) -> Account | None:
        if not token or len(token) > 200:
            return None
        row = c.execute("SELECT account_id, expires, used_at FROM auth_tokens WHERE token_hash = ? AND kind = ?",
                        (self._digest(token), kind)).fetchone()
        if row is None or row[2] is not None or row[1] <= self._now():
            return None
        return self._account(c, "id", int(row[0]))

    def peek_token(self, token: str, kind: str) -> Account | None:
        with self._conn() as c:
            return self._token_account(c, token, kind)

    def verify_email(self, token: str) -> Account | None:
        """Kích hoạt tài khoản; token sai, đã dùng hoặc hết hạn thì None."""
        with self._conn(write=True) as c:
            account = self._token_account(c, token, "verify")
            if account is None or account.status == "locked":
                return None
            c.execute("UPDATE auth_tokens SET used_at = ? WHERE token_hash = ?", (self._now(), self._digest(token)))
            c.execute("UPDATE accounts SET status = 'active', verified_at = COALESCE(verified_at, ?) WHERE id = ?",
                      (_iso(self._now()), account.id))
            return self._account(c, "id", account.id)

    def reset_password(self, token: str, password: str) -> Account | None:
        """Đặt mật khẩu mới, đăng xuất mọi phiên cũ. Mở link trong email cũng chứng minh sở hữu email nên kích hoạt luôn."""
        problem = password_problem(password)
        if problem:
            raise SignupError(problem)
        password_hash = hash_password(password, n=self._hash_cost)
        with self._conn(write=True) as c:
            account = self._token_account(c, token, "reset")
            if account is None or account.status == "locked" or account.login == self.user:
                return None   # mật khẩu admin đặt bằng scripts/set_password.py
            c.execute("UPDATE auth_tokens SET used_at = ? WHERE token_hash = ?", (self._now(), self._digest(token)))
            c.execute("UPDATE accounts SET password_hash = ?, status = 'active', verified_at = COALESCE(verified_at, ?) WHERE id = ?",
                      (password_hash, _iso(self._now()), account.id))
            c.execute("DELETE FROM sessions WHERE account_id = ?", (account.id,))
            return self._account(c, "id", account.id)
