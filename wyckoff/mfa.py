"""Xác thực hai lớp (#78): mã TOTP theo RFC 6238 và mã khôi phục (docs/accounts.md#xác-thực-hai-lớp).

- Khóa TOTP: 20 byte ngẫu nhiên viết bằng base32. Lưu mã hóa qua `SecretStore` (wyckoff/sealed.py): kind `totp` khi đã
  bật, `totp_pending` trong lúc cài (chưa nhập mã xác nhận).
- Mã 6 số, bước 30 giây, HMAC-SHA1: mặc định của Google Authenticator, Microsoft Authenticator và các app tương tự.
  Nhận lệch một bước mỗi phía cho đồng hồ điện thoại lệch giờ.
- Mỗi bước chỉ dùng được một lần: `accounts.mfa_last_step` giữ bước cuối đã dùng (wyckoff/web/auth.py).
- Mã khôi phục: 10 mã, mỗi mã 10 ký tự ngẫu nhiên, chỉ lưu SHA-256. Mã đủ ngẫu nhiên (khoảng 50 bit) nên không cần băm
  chậm như mật khẩu. Mỗi mã dùng một lần.

Chỉ dùng thư viện chuẩn, trừ QR (segno, không có phụ thuộc nào khác).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import re
import secrets
import struct
from urllib.parse import quote

ISSUER = "Wyckoff Agent"
PERIOD = 30
DIGITS = 6
WINDOW = 1                       # số bước lệch cho phép mỗi phía
SECRET_BYTES = 20
SECRET_KIND, PENDING_KIND = "totp", "totp_pending"   # kind trong SecretStore
RECOVERY_COUNT = 10
RECOVERY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"   # bỏ 0, 1, I, O dễ nhầm
RECOVERY_CHARS = 10
REAUTH_SECONDS = 600             # xác nhận lại có hiệu lực 10 phút
CHALLENGE_SECONDS = 300          # từ lúc nhập đúng mật khẩu tới lúc nhập mã
_CODE_RE = re.compile(r"^\d{6}$")


def new_secret() -> str:
    """Khóa TOTP mới, base32 không có dấu `=` (32 ký tự cho 20 byte)."""
    return base64.b32encode(secrets.token_bytes(SECRET_BYTES)).decode("ascii").rstrip("=")


def _key(secret: str) -> bytes:
    clean = re.sub(r"\s+", "", secret).upper()
    return base64.b32decode(clean + "=" * (-len(clean) % 8))


def hotp(key: bytes, counter: int, digits: int = DIGITS) -> str:
    """RFC 4226: HMAC-SHA1 của bộ đếm 8 byte, cắt động lấy 31 bit."""
    mac = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = mac[-1] & 0x0F
    value = struct.unpack(">I", mac[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(value % 10 ** digits).zfill(digits)


def step_at(now: float) -> int:
    return int(now // PERIOD)


def totp(secret: str, now: float, digits: int = DIGITS) -> str:
    return hotp(_key(secret), step_at(now), digits)


def normalize_code(raw: str) -> str:
    """Bỏ khoảng trắng và gạch nối người dùng gõ kèm."""
    return re.sub(r"[\s-]", "", raw or "")


def is_totp_code(raw: str) -> bool:
    return bool(_CODE_RE.match(normalize_code(raw)))


def match_step(secret: str, code: str, now: float) -> int | None:
    """Bước khớp với mã (trong cửa sổ ±WINDOW), None khi không khớp. Người gọi chặn dùng lại bước đã dùng."""
    code = normalize_code(code)
    if not _CODE_RE.match(code):
        return None
    key, current = _key(secret), step_at(now)
    for step in range(current - WINDOW, current + WINDOW + 1):
        if hmac.compare_digest(hotp(key, step), code):
            return step
    return None


def otpauth_uri(secret: str, label: str) -> str:
    """URI cho app xác thực quét bằng QR (định dạng Key Uri của Google Authenticator)."""
    name = quote(f"{ISSUER}:{label}", safe=":@")
    return (f"otpauth://totp/{name}?secret={secret}&issuer={quote(ISSUER)}"
            f"&algorithm=SHA1&digits={DIGITS}&period={PERIOD}")


def qr_svg(text: str) -> str:
    """QR dạng SVG (không có khai báo XML), nền trắng, để nhúng thẳng vào trang."""
    import segno

    buf = io.BytesIO()
    segno.make(text, error="m").save(buf, kind="svg", scale=5, border=2, xmldecl=False, nl=False,
                                     dark="#000000", light="#ffffff")
    return buf.getvalue().decode("utf-8")


def group_secret(secret: str) -> str:
    """Khóa chia nhóm 4 ký tự cho người nhập tay."""
    return " ".join(secret[i:i + 4] for i in range(0, len(secret), 4))


def new_recovery_codes(count: int = RECOVERY_COUNT) -> list[str]:
    """Mã dạng `ABCDE-FGHJK`. Chỉ trả cho người dùng một lần, database giữ bản băm."""
    out = []
    for _ in range(count):
        raw = "".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(RECOVERY_CHARS))
        out.append(f"{raw[:5]}-{raw[5:]}")
    return out


def hash_recovery(code: str) -> str:
    return hashlib.sha256(normalize_code(code).upper().encode("ascii", "ignore")).hexdigest()
