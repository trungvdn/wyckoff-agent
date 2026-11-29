"""Đăng nhập bằng Google (#34 phần 2, docs/accounts.md#đăng-nhập-bằng-google): OpenID Connect, luồng Authorization Code
có PKCE. Chỉ lấy danh tính (`sub`, email đã xác minh), không xin quyền đọc dữ liệu Google nên không lưu token nào.

`id_token` nhận thẳng từ endpoint token của Google qua TLS, bằng client secret, nên theo OpenID Connect Core 3.1.3.7 không
cần kiểm chữ ký; vẫn kiểm `iss`, `aud`, `exp`, `nonce` và `email_verified`.
Không ghi `code`, `id_token`, client secret hay `state` ra log.
"""
from __future__ import annotations

import base64
import hashlib
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Callable

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = frozenset({"https://accounts.google.com", "accounts.google.com"})
PROVIDER = "google"
CALLBACK_PATH = "/api/auth/google/callback"
STATE_TTL = 600            # từ lúc bấm nút tới lúc Google gọi lại
CLOCK_SKEW = 120           # lệch giờ cho phép khi kiểm `exp`, `iat`
TIMEOUT = 10


class GoogleError(Exception):
    """Không lấy được danh tính từ Google. `code` là mã ngắn để giao diện hiện thông báo; không chứa dữ liệu nhạy cảm."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True)
class GoogleIdentity:
    subject: str          # `sub`: mã tài khoản Google, không đổi kể cả khi người dùng đổi email
    email: str            # đã chuẩn hóa chữ thường
    email_verified: bool


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def pkce_pair() -> tuple[str, str]:
    """(code_verifier, code_challenge) theo RFC 7636, phương thức S256."""
    verifier = secrets.token_urlsafe(48)
    return verifier, _b64(hashlib.sha256(verifier.encode("ascii")).digest())


def authorize_url(client_id: str, redirect_uri: str, *, state: str, nonce: str, challenge: str,
                  login_hint: str | None = None) -> str:
    params = {"client_id": client_id, "redirect_uri": redirect_uri, "response_type": "code", "scope": "openid email",
              "state": state, "nonce": nonce, "code_challenge": challenge, "code_challenge_method": "S256",
              "prompt": "select_account"}
    if login_hint:
        params["login_hint"] = login_hint
    return f"{AUTH_URL}?{urllib.parse.urlencode(params)}"


def parse_id_token(id_token: str, *, client_id: str, nonce: str, now: float) -> GoogleIdentity:
    """Đọc và kiểm các claim của `id_token` (đã nhận thẳng từ Google, xem docstring module)."""
    parts = id_token.split(".") if isinstance(id_token, str) else []
    if len(parts) != 3:
        raise GoogleError("failed", "id_token không đúng định dạng.")
    try:
        claims = json.loads(_unb64(parts[1]))
    except (ValueError, UnicodeDecodeError):
        raise GoogleError("failed", "id_token không đọc được.") from None
    if not isinstance(claims, dict):
        raise GoogleError("failed", "id_token không đọc được.")
    aud = claims.get("aud")
    auds = aud if isinstance(aud, list) else [aud]
    if claims.get("iss") not in ISSUERS or client_id not in auds:
        raise GoogleError("failed", "id_token không dành cho ứng dụng này.")
    if isinstance(aud, list) and len(auds) > 1 and claims.get("azp") != client_id:
        raise GoogleError("failed", "id_token không dành cho ứng dụng này.")
    try:
        exp, iat = float(claims.get("exp", 0)), float(claims.get("iat", 0))
    except (TypeError, ValueError):
        raise GoogleError("failed", "id_token thiếu thời hạn.") from None
    if exp + CLOCK_SKEW < now or iat - CLOCK_SKEW > now:
        raise GoogleError("expired", "id_token đã hết hạn.")
    if not nonce or not secrets.compare_digest(str(claims.get("nonce", "")), nonce):
        raise GoogleError("failed", "nonce không khớp.")
    subject, email = str(claims.get("sub") or ""), str(claims.get("email") or "").strip().lower()
    if not subject or len(subject) > 255 or not email or len(email) > 254:
        raise GoogleError("failed", "Google không trả mã tài khoản hoặc email.")
    verified = claims.get("email_verified") in (True, "true")
    return GoogleIdentity(subject, email, verified)


def _post_form(url: str, data: dict[str, str]) -> dict[str, Any]:
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode("ascii"), method="POST",
                                 headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:   # noqa: S310 - URL cố định của Google
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise GoogleError("failed", f"Google trả lỗi HTTP {exc.code} khi đổi mã.") from None
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise GoogleError("unavailable", "Không kết nối được Google.") from None
    if not isinstance(body, dict):
        raise GoogleError("failed", "Google trả dữ liệu không đọc được.")
    return body


@dataclass(frozen=True)
class GoogleClient:
    """Client OAuth của ứng dụng. `post` thay được trong test để không gọi mạng."""
    client_id: str
    client_secret: str
    redirect_uri: str
    post: Callable[[str, dict[str, str]], dict[str, Any]] = _post_form

    def __repr__(self) -> str:   # không để client secret lọt vào log
        return f"GoogleClient(client_id={self.client_id!r}, redirect_uri={self.redirect_uri!r})"

    def login_url(self, *, state: str, nonce: str, challenge: str, login_hint: str | None = None) -> str:
        return authorize_url(self.client_id, self.redirect_uri, state=state, nonce=nonce, challenge=challenge,
                             login_hint=login_hint)

    def identity(self, code: str, *, verifier: str, nonce: str, now: float) -> GoogleIdentity:
        """Đổi `code` lấy `id_token` rồi kiểm claim. Lỗi thì GoogleError."""
        body = self.post(TOKEN_URL, {"code": code, "client_id": self.client_id, "client_secret": self.client_secret,
                                     "redirect_uri": self.redirect_uri, "grant_type": "authorization_code",
                                     "code_verifier": verifier})
        token = body.get("id_token")
        if not isinstance(token, str):
            raise GoogleError("failed", "Google không trả id_token.")
        return parse_id_token(token, client_id=self.client_id, nonce=nonce, now=now)


def make_client(client_id: str, client_secret: str, public_url: str) -> GoogleClient | None:
    """None khi chưa đặt đủ hai khóa: nút Google ẩn, các route trả 404."""
    client_id, client_secret = client_id.strip(), client_secret.strip()
    if not (client_id and client_secret):
        return None
    return GoogleClient(client_id, client_secret, public_url.rstrip("/") + CALLBACK_PATH)
