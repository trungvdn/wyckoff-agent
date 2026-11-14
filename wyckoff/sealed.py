"""Mã hóa token và thông tin đăng nhập của từng người dùng trong Postgres (roadmap #21, bước 3; docs/database.md).

Dùng cho dữ liệu mà hệ thống phải đọc lại được ở dạng gốc, ví dụ token DNSE (#19) hay token OAuth (#47).
Mật khẩu đăng nhập của người dùng thì băm (`wyckoff/web/auth.py`), không mã hóa.

- Khóa dữ liệu `WYCKOFF_DATA_KEY`: 32 byte ngẫu nhiên viết bằng base64. Trên Azure nằm trong Key Vault
  (`wyckoff-data-key`) và vào container qua file như các khóa khác; máy phát triển đặt trong `.env`.
  Khi đổi khóa, khóa cũ chuyển sang `WYCKOFF_DATA_KEY_OLD` cho tới khi `scripts/rotate_data_key.py` mã hóa lại hết.
- AES-256-GCM, nonce 12 byte ngẫu nhiên cho mỗi lần ghi. Dữ liệu xác thực đi kèm là người dùng và loại khóa,
  nên chép bản mã sang dòng của người khác thì giải mã báo lỗi.
- Giá trị đọc ra là `SecretValue`: in hay `repr` chỉ ra `***`, và được thêm vào bộ lọc log (`logredact.register`).
- Không có route nào trả giá trị gốc. Không gửi cho LLM, không đưa vào tin Telegram (bất biến 4 trong CLAUDE.md).
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import os
from collections.abc import Mapping
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from wyckoff import logredact
from wyckoff.db import Conn, Database, sql_step

KEY_ENV = "WYCKOFF_DATA_KEY"
OLD_KEY_ENV = "WYCKOFF_DATA_KEY_OLD"
FORMAT = "v1"
NONCE_LEN = 12
KEY_LEN = 32

MIGRATIONS = [
    sql_step(1, "khóa bí mật mã hóa theo người dùng",
             """CREATE TABLE IF NOT EXISTS user_secrets (
                 user_key TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 ciphertext TEXT NOT NULL,
                 key_id TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 PRIMARY KEY (user_key, kind))"""),
]


class DataKeyMissing(RuntimeError):
    """Chưa đặt WYCKOFF_DATA_KEY: tính năng cần token báo 503, phần còn lại của app vẫn chạy."""


class DataKeyInvalid(ValueError):
    """Khóa dữ liệu không phải 32 byte viết bằng base64. Thông báo không chứa giá trị khóa."""


class SecretUnreadable(RuntimeError):
    """Không giải mã được: khóa đã dùng không còn, bản mã bị sửa hoặc thuộc người dùng khác."""


class SecretValue:
    """Giá trị đã giải mã. Chỉ `reveal()` trả chuỗi gốc; in, `repr`, f-string đều ra `***`."""

    __slots__ = ("_value",)

    def __init__(self, value: str) -> None:
        self._value = value

    def reveal(self) -> str:
        return self._value

    def __repr__(self) -> str:
        return "SecretValue('***')"

    def __str__(self) -> str:
        return logredact.MASK

    def __format__(self, spec: str) -> str:
        return logredact.MASK

    def __eq__(self, other: object) -> bool:
        return isinstance(other, SecretValue) and other._value == self._value

    def __hash__(self) -> int:
        return hash(self._value)

    def __reduce__(self):   # không cho pickle mang giá trị gốc đi nơi khác
        raise TypeError("SecretValue không pickle được")


def _key_id(key: bytes) -> str:
    """Mã nhận diện khóa, lưu cạnh bản mã. Lấy từ băm nên không lộ khóa."""
    return hashlib.sha256(b"wyckoff-data-key:" + key).hexdigest()[:12]


def parse_key(text: str) -> bytes:
    try:
        raw = base64.urlsafe_b64decode(text.strip().encode("ascii") + b"=" * (-len(text.strip()) % 4))
    except (binascii.Error, UnicodeEncodeError, ValueError):
        raise DataKeyInvalid(f"{KEY_ENV} không phải base64.") from None
    if len(raw) != KEY_LEN:
        raise DataKeyInvalid(f"{KEY_ENV} phải là {KEY_LEN} byte (đang là {len(raw)}).")
    return raw


def new_key() -> str:
    """Khóa mới dạng base64, để đặt vào Key Vault hoặc `.env`."""
    return base64.urlsafe_b64encode(os.urandom(KEY_LEN)).decode("ascii")


def _aad(user: str, kind: str) -> bytes:
    return f"wyckoff:{user}:{kind}".encode("utf-8")


@dataclass(frozen=True)
class Keyring:
    """Khóa hiện tại (dùng để ghi) và các khóa cũ (chỉ để đọc khi đang đổi khóa)."""

    current: bytes | None
    old: tuple[bytes, ...] = ()

    @classmethod
    def from_values(cls, current: str, old: str = "") -> Keyring:
        cur = parse_key(current) if current.strip() else None
        olds = tuple(parse_key(v) for v in old.split(",") if v.strip())
        return cls(cur, tuple(k for k in olds if k != cur))

    @classmethod
    def from_env(cls, environ: Mapping[str, str] | None = None) -> Keyring:
        """Như `Settings`: biến môi trường có giá trị, rồi file khóa (/run/secrets, #21 bước 2), rồi `.env` ở gốc repo.
        Truyền `environ` thì chỉ đọc từ đó (dùng trong test)."""
        if environ is not None:
            return cls.from_values(environ.get(KEY_ENV, ""), environ.get(OLD_KEY_ENV, ""))
        from wyckoff.alerts import read_env_file
        from wyckoff.secret_files import read_secret
        dotenv = read_env_file(Path(__file__).resolve().parents[1] / ".env")

        def value(name: str) -> str:
            return os.environ.get(name) or read_secret(name) or dotenv.get(name, "")
        return cls.from_values(value(KEY_ENV), value(OLD_KEY_ENV))

    @property
    def configured(self) -> bool:
        return self.current is not None

    @property
    def current_id(self) -> str:
        if self.current is None:
            raise DataKeyMissing(f"Chưa đặt {KEY_ENV} (docs/database.md#khóa-bí-mật-của-người-dùng).")
        return _key_id(self.current)

    def _by_id(self, key_id: str) -> bytes | None:
        for key in (self.current, *self.old):
            if key is not None and _key_id(key) == key_id:
                return key
        return None

    def seal(self, value: str, user: str, kind: str) -> str:
        """Bản mã dạng `v1.<mã khóa>.<base64 của nonce + dữ liệu>`."""
        key_id = self.current_id
        assert self.current is not None
        nonce = os.urandom(NONCE_LEN)
        data = AESGCM(self.current).encrypt(nonce, value.encode("utf-8"), _aad(user, kind))
        return f"{FORMAT}.{key_id}.{base64.urlsafe_b64encode(nonce + data).decode('ascii')}"

    def open(self, sealed: str, user: str, kind: str) -> str:
        if not self.configured and not self.old:
            raise DataKeyMissing(f"Chưa đặt {KEY_ENV} (docs/database.md#khóa-bí-mật-của-người-dùng).")
        try:
            fmt, key_id, body = sealed.split(".", 2)
            blob = base64.urlsafe_b64decode(body.encode("ascii"))
        except (ValueError, binascii.Error, UnicodeEncodeError):
            raise SecretUnreadable("Bản mã sai định dạng.") from None
        if fmt != FORMAT:
            raise SecretUnreadable(f"Định dạng bản mã {fmt!r} chưa hỗ trợ.")
        key = self._by_id(key_id)
        if key is None:
            raise SecretUnreadable(f"Không có khóa {key_id} (đã bỏ khóa cũ trước khi mã hóa lại?).")
        try:
            plain = AESGCM(key).decrypt(blob[:NONCE_LEN], blob[NONCE_LEN:], _aad(user, kind))
        except InvalidTag:
            raise SecretUnreadable("Bản mã không khớp khóa, người dùng hoặc loại.") from None
        return plain.decode("utf-8")


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass(frozen=True)
class SecretInfo:
    """Thông tin không bí mật của một khóa đã lưu, để giao diện hiện "đã kết nối" mà không cần giải mã."""

    kind: str
    updated: str


class SecretStore:
    """Khóa bí mật của một người dùng. `for_user(key)` trả store cùng database và khóa cho người khác."""

    def __init__(self, db: Database, user: str, keyring: Keyring | None = None) -> None:
        self.db = db
        self.user = user
        self.keyring = keyring if keyring is not None else Keyring.from_env()

    def for_user(self, user: str) -> SecretStore:
        return SecretStore(self.db, user, self.keyring)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("user_secrets", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def put(self, kind: str, value: str) -> SecretInfo:
        """Ghi đè giá trị của `kind`. Thiếu khóa dữ liệu thì DataKeyMissing, không ghi gì."""
        if not kind or not value:
            raise ValueError("kind và value không được rỗng")
        sealed = self.keyring.seal(value, self.user, kind)
        updated = _now()
        with self._connect(write=True) as c:
            c.execute("INSERT INTO user_secrets (user_key, kind, ciphertext, key_id, updated) VALUES (?, ?, ?, ?, ?) "
                      "ON CONFLICT (user_key, kind) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, "
                      "key_id = EXCLUDED.key_id, updated = EXCLUDED.updated",
                      (self.user, kind, sealed, self.keyring.current_id, updated))
        return SecretInfo(kind, updated)

    def get(self, kind: str) -> SecretValue | None:
        """Giá trị đã giải mã, None khi chưa lưu. Giá trị được thêm vào bộ lọc log của tiến trình."""
        with self._connect() as c:
            row = c.execute("SELECT ciphertext FROM user_secrets WHERE user_key = ? AND kind = ?",
                            (self.user, kind)).fetchone()
        if row is None:
            return None
        value = self.keyring.open(row[0], self.user, kind)
        logredact.register(value)
        return SecretValue(value)

    def list(self) -> list[SecretInfo]:
        with self._connect() as c:
            rows = c.execute("SELECT kind, updated FROM user_secrets WHERE user_key = ? ORDER BY kind",
                             (self.user,)).fetchall()
        return [SecretInfo(r[0], r[1]) for r in rows]

    def delete(self, kind: str) -> bool:
        with self._connect(write=True) as c:
            return c.execute("DELETE FROM user_secrets WHERE user_key = ? AND kind = ?",
                             (self.user, kind)).rowcount > 0

    def delete_all(self) -> int:
        """Xóa mọi khóa của người dùng, ví dụ khi xóa tài khoản hay ngắt kết nối hết."""
        with self._connect(write=True) as c:
            return c.execute("DELETE FROM user_secrets WHERE user_key = ?", (self.user,)).rowcount


@dataclass(frozen=True)
class RotateResult:
    total: int
    current: int       # đã dùng khóa hiện tại
    rewrapped: int     # mã hóa lại bằng khóa hiện tại (hoặc sẽ mã hóa lại, khi chạy thử)
    unreadable: int    # không giải mã được bằng khóa nào đang có


def rotate(db: Database, keyring: Keyring, *, dry_run: bool) -> RotateResult:
    """Mã hóa lại các dòng chưa dùng khóa hiện tại. Dòng không đọc được giữ nguyên và được đếm riêng."""
    current_id = keyring.current_id
    db.migrate("user_secrets", MIGRATIONS)
    total = current = rewrapped = unreadable = 0
    with db.connect(write=True) as c:
        c.lock("user_secrets:rotate")
        rows = c.execute("SELECT user_key, kind, ciphertext, key_id FROM user_secrets ORDER BY user_key, kind").fetchall()
        for user, kind, sealed, key_id in rows:
            total += 1
            if key_id == current_id:
                current += 1
                continue
            try:
                value = keyring.open(sealed, user, kind)
            except SecretUnreadable:
                unreadable += 1
                continue
            rewrapped += 1
            if not dry_run:
                c.execute("UPDATE user_secrets SET ciphertext = ?, key_id = ? WHERE user_key = ? AND kind = ?",
                          (keyring.seal(value, user, kind), current_id, user, kind))
    return RotateResult(total, current, rewrapped, unreadable)
