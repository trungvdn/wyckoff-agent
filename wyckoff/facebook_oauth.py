"""Đăng nhập bằng Facebook (docs/accounts.md#đăng-nhập-bằng-facebook): OAuth 2.0 Authorization Code có PKCE trên Graph API.
Chỉ xin `public_profile` và `email`, chỉ đọc mã người dùng (`id`) và email; không lưu token nào của Facebook.

Khác Google: Facebook không có `id_token` và **không cho biết email đã xác minh hay chưa**, nên email này không đủ để
tự gắn vào tài khoản có sẵn hay tạo tài khoản; việc đó đi qua email xác nhận (`Auth.start_identity_signup`).
Không ghi `code`, access token, app secret hay `state` ra log.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Callable

from wyckoff.google_oauth import pkce_pair   # noqa: F401 - dùng chung PKCE S256 (RFC 7636)

GRAPH_VERSION = "v23.0"   # kiểm tra lại trên Meta for Developers (Settings > Advanced) mỗi năm: bản cũ bị ngừng sau ~2 năm
AUTH_URL = f"https://www.facebook.com/{GRAPH_VERSION}/dialog/oauth"
TOKEN_URL = f"https://graph.facebook.com/{GRAPH_VERSION}/oauth/access_token"
ME_URL = f"https://graph.facebook.com/{GRAPH_VERSION}/me"
PROVIDER = "facebook"
CALLBACK_PATH = "/api/auth/facebook/callback"
STATE_TTL = 600
TIMEOUT = 10


class FacebookError(Exception):
    """Không lấy được danh tính từ Facebook. `code` là mã ngắn để giao diện hiện thông báo; không chứa dữ liệu nhạy cảm."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True)
class FacebookIdentity:
    subject: str   # `id`: mã người dùng theo ứng dụng, không đổi kể cả khi người dùng đổi email
    email: str     # chữ thường; rỗng khi người dùng không cấp quyền email hoặc tài khoản chỉ có số điện thoại. CHƯA xác minh


def authorize_url(app_id: str, redirect_uri: str, *, state: str, challenge: str) -> str:
    params = {"client_id": app_id, "redirect_uri": redirect_uri, "response_type": "code", "scope": "public_profile,email",
              "state": state, "code_challenge": challenge, "code_challenge_method": "S256"}
    return f"{AUTH_URL}?{urllib.parse.urlencode(params)}"


def _get_json(url: str, params: dict[str, str]) -> dict[str, Any]:
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:   # noqa: S310 - URL cố định của Facebook
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise FacebookError("failed", f"Facebook trả lỗi HTTP {exc.code}.") from None
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise FacebookError("unavailable", "Không kết nối được Facebook.") from None
    if not isinstance(body, dict):
        raise FacebookError("failed", "Facebook trả dữ liệu không đọc được.")
    return body


@dataclass(frozen=True)
class FacebookClient:
    """Ứng dụng Facebook. `get` thay được trong test để không gọi mạng."""
    app_id: str
    app_secret: str
    redirect_uri: str
    get: Callable[[str, dict[str, str]], dict[str, Any]] = _get_json

    def __repr__(self) -> str:   # không để app secret lọt vào log
        return f"FacebookClient(app_id={self.app_id!r}, redirect_uri={self.redirect_uri!r})"

    def login_url(self, *, state: str, challenge: str) -> str:
        return authorize_url(self.app_id, self.redirect_uri, state=state, challenge=challenge)

    def proof(self, access_token: str) -> str:
        """`appsecret_proof`: token bị lộ cũng không dùng được ở nơi khác nếu ứng dụng bật yêu cầu bằng chứng này."""
        return hmac.new(self.app_secret.encode(), access_token.encode(), hashlib.sha256).hexdigest()

    def identity(self, code: str, *, verifier: str) -> FacebookIdentity:
        """Đổi `code` lấy access token, đọc `id` và email rồi bỏ token. Lỗi thì FacebookError."""
        body = self.get(TOKEN_URL, {"client_id": self.app_id, "client_secret": self.app_secret,
                                    "redirect_uri": self.redirect_uri, "code": code, "code_verifier": verifier})
        token = body.get("access_token")
        if not isinstance(token, str) or not token:
            raise FacebookError("failed", "Facebook không trả access token.")
        me = self.get(ME_URL, {"fields": "id,email", "access_token": token, "appsecret_proof": self.proof(token)})
        subject = str(me.get("id") or "")
        email = str(me.get("email") or "").strip().lower()
        if not subject or len(subject) > 255:
            raise FacebookError("failed", "Facebook không trả mã người dùng.")
        return FacebookIdentity(subject, email if len(email) <= 254 else "")


def parse_signed_request(signed: str, app_secret: str) -> str | None:
    """Mã người dùng trong `signed_request` mà Facebook gửi tới lệnh xóa dữ liệu; chữ ký HMAC-SHA256 sai thì None."""
    if not isinstance(signed, str) or signed.count(".") != 1 or len(signed) > 4000 or not app_secret:
        return None
    sig, payload = signed.split(".")
    pad = lambda text: text + "=" * (-len(text) % 4)   # noqa: E731
    try:
        want = hmac.new(app_secret.encode(), payload.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(want, base64.urlsafe_b64decode(pad(sig))):
            return None
        data = json.loads(base64.urlsafe_b64decode(pad(payload)))
    except (ValueError, UnicodeError):
        return None
    if not isinstance(data, dict) or str(data.get("algorithm", "")).upper() != "HMAC-SHA256":
        return None
    user = str(data.get("user_id") or "")
    return user if user and len(user) <= 255 else None


def make_client(app_id: str, app_secret: str, public_url: str) -> FacebookClient | None:
    """None khi chưa đặt đủ hai khóa: nút Facebook ẩn, các route trả 404."""
    app_id, app_secret = app_id.strip(), app_secret.strip()
    if not (app_id and app_secret):
        return None
    return FacebookClient(app_id, app_secret, public_url.rstrip("/") + CALLBACK_PATH)
