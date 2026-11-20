"""Client chỉ đọc cho DNSE Open API (roadmap #19, docs/broker-dnse.md).

- Xác thực bằng API key và secret của chính người dùng (tạo trên Entrade X, mục Light Speed). Mỗi yêu cầu ký
  HMAC-SHA256 trên `(request-target)`, ngày và nonce, gửi qua `X-API-Key`, `X-Aux-Date`, `X-Signature`
  (đặc tả `dnseopenapi-en.yaml` và `_hmac_signer.py` của SDK chính thức `dnse-tech/dnse-py`, đọc ngày 19/11/2026).
- **Chỉ GET.** Client không có hàm nào gửi POST, PUT, DELETE và không gọi `/registration/*` (OTP, trading token), nên
  không đặt, sửa, hủy lệnh được qua đây. Đặt lệnh là #20, làm riêng.
- Giá DNSE trả bằng đồng (ví dụ lệnh HPG `price: 27200`); `position_price` đổi ra nghìn đồng như phần còn lại.
- Không ghi log giá trị trả về (số dư, vị thế là dữ liệu riêng), chỉ ghi mã lỗi.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any, Callable
from zoneinfo import ZoneInfo

DEFAULT_BASE_URL = "https://openapi.dnse.com.vn"
DATE_HEADER = "x-aux-date"
TIMEOUT_S = 15.0
PAGE_SIZE = 200
VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
_SYMBOL = re.compile(r"^[A-Z0-9]{3,10}$")


class DnseError(RuntimeError):
    """Lỗi từ DNSE hoặc đường mạng. `code`: mã máy đọc được cho API của mình; thông báo không chứa khóa."""

    def __init__(self, message: str, code: str = "dnse_error", status: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


class DnseAuthError(DnseError):
    """Key hoặc secret sai, đã thu hồi, hay chưa đăng ký Open API."""


def rfc2822_now() -> str:
    return datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S %z")


def sign(method: str, path: str, api_key: str, api_secret: str, *, date_value: str, nonce: str) -> dict[str, str]:
    """Header xác thực cho một yêu cầu, giống `build_signature_headers` của SDK. `path` **không** gồm query string:
    SDK ghi là có, nhưng DNSE (Sandbox, thử ngày 19/11/2026) trả 401 khi ký cả query và chấp nhận khi chỉ ký đường dẫn."""
    parts = [f"(request-target): {method.lower()} {path}", f"{DATE_HEADER}: {date_value}", f"nonce: {nonce}"]
    raw = hmac.new(api_secret.encode(), "\n".join(parts).encode(), hashlib.sha256).digest()
    sig = urllib.parse.quote(base64.b64encode(raw).decode(), safe="")
    header = (f'Signature keyId="{api_key}",algorithm="hmac-sha256",headers="(request-target) {DATE_HEADER}",'
              f'signature="{sig}",nonce="{nonce}"')
    return {"X-API-Key": api_key, "X-Aux-Date": date_value, "X-Signature": header}


def dnse_message(data: Any) -> str:
    """Mã và lời báo lỗi DNSE gửi về (không chứa khóa), rút gọn để hiện cho người dùng."""
    if not isinstance(data, dict):
        return ""
    code = str(data.get("code") or "").strip()
    msg = str(data.get("message") or data.get("error") or "").strip()[:200]
    return f"{code}: {msg}" if code and msg else code or msg


def check_response(status: int, body: bytes) -> dict[str, Any]:
    """JSON của một phản hồi DNSE; mã HTTP lỗi thành `DnseError` có `code` cho API của mình."""
    try:
        data = json.loads(body.decode("utf-8")) if body else {}
    except (UnicodeDecodeError, json.JSONDecodeError):
        data = {}
    if status in (401, 403):
        raise DnseAuthError("DNSE từ chối API key hoặc secret (sai, đã thu hồi hoặc chưa đăng ký Open API).",
                            "dnse_auth", status)
    if status == 429:
        raise DnseError("DNSE đang giới hạn số yêu cầu. Thử lại sau ít phút.", "dnse_rate_limited", status)
    if status >= 400:
        detail = dnse_message(data)
        raise DnseError(f"DNSE báo lỗi {status}{f' ({detail})' if detail else ''}.", "dnse_error", status)
    return data if isinstance(data, dict) else {"data": data}


# (url, headers) -> (status, body). Test thay bằng hàm giả, không gọi mạng.
Transport = Callable[[str, dict[str, str]], tuple[int, bytes]]


def urllib_transport(url: str, headers: dict[str, str]) -> tuple[int, bytes]:
    req = urllib.request.Request(url, headers={**headers, "Accept": "application/json"}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:  # noqa: S310 - base_url cố định là https
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read() or b""


class DnseClient:
    """Các lệnh đọc tài khoản. Mỗi phương thức là một GET; không có phương thức ghi."""

    def __init__(self, api_key: str, api_secret: str, base_url: str = DEFAULT_BASE_URL,
                 transport: Transport | None = None) -> None:
        if not api_key or not api_secret:
            raise DnseAuthError("Thiếu API key hoặc secret của DNSE.", "dnse_auth")
        self._key = api_key
        self._secret = api_secret
        self._base = base_url.rstrip("/")
        self._transport = transport or urllib_transport

    def __repr__(self) -> str:
        return f"DnseClient(base_url={self._base!r})"

    def _get(self, path: str, query: dict[str, str] | None = None) -> dict[str, Any]:
        full = path + ("?" + urllib.parse.urlencode(query) if query else "")
        headers = sign("GET", path, self._key, self._secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
        try:
            status, body = self._transport(self._base + full, headers)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise DnseError("Không kết nối được DNSE. Thử lại sau.", "dnse_unavailable") from exc
        return check_response(status, body)

    def accounts(self) -> dict[str, Any]:
        """`GET /accounts`: họ tên, các tiểu khoản."""
        return self._get("/accounts")

    def balances(self, account_no: str) -> dict[str, Any]:
        """`GET /accounts/{accountNo}/balances`."""
        return self._get(f"/accounts/{urllib.parse.quote(account_no, safe='')}/balances")

    def positions(self, account_no: str) -> list[dict[str, Any]]:
        """`GET /accounts/{accountNo}/positions?marketType=STOCK`: vị thế cơ sở."""
        data = self._get(f"/accounts/{urllib.parse.quote(account_no, safe='')}/positions",
                         {"marketType": "STOCK", "pageSize": str(PAGE_SIZE)})
        items = data.get("positions") or data.get("deals") or []   # đặc tả ghi `positions`, Sandbox trả `deals`
        return [p for p in items if isinstance(p, dict)]

    def order_history(self, account_no: str, from_date: str, to_date: str) -> dict[str, Any]:
        """`GET /accounts/{accountNo}/orders/history?marketType=STOCK&from=&to=` (yyyy-mm-dd, tối đa 1 năm tính từ hôm
        nay, `to` không sau hôm nay): lệnh đã đặt kèm khối lượng, giá khớp (#69). Đặc tả không có tham số phân trang, chỉ
        có `total`; `parse_fills` báo lịch sử thiếu khi `total` lớn hơn số dòng nhận được."""
        return self._get(f"/accounts/{urllib.parse.quote(account_no, safe='')}/orders/history",
                         {"marketType": "STOCK", "from": from_date, "to": to_date})


@dataclass(frozen=True)
class Account:
    id: str
    deal: bool


@dataclass(frozen=True)
class RemoteHolding:
    """Vị thế cổ phiếu trên DNSE, đã gộp các deal cùng mã. Giá vốn nghìn đồng, bình quân gia quyền."""
    symbol: str
    quantity: int
    cost: float
    bought_on: str   # YYYY-MM-DD giờ Việt Nam, deal mở sớm nhất


def parse_accounts(data: dict[str, Any]) -> list[Account]:
    out = []
    for a in data.get("accounts") or []:
        if isinstance(a, dict) and a.get("id"):
            out.append(Account(str(a["id"]), bool(a.get("dealAccount"))))
    return out


def position_price(raw: Any) -> float | None:
    """Giá DNSE (đồng) ra nghìn đồng. Giá dưới 500 coi là đã tính bằng nghìn đồng: cổ phiếu niêm yết không có giá
    dưới 500 đồng nên không nhầm được hai đơn vị."""
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return None
    if v <= 0:
        return None
    return round(v / 1000, 4) if v >= 500 else v


_STAMP = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$")


def _day(raw: Any, today: date) -> str:
    """Ngày (giờ Việt Nam) của mốc thời gian DNSE, ví dụ `2026-03-24T04:09:50.761151529Z` (9 chữ số lẻ, Python chỉ
    đọc 6). Không đọc được thì là hôm nay; không bao giờ sau hôm nay."""
    m = _STAMP.match(raw.strip()) if isinstance(raw, str) else None
    if not m:
        return today.isoformat()
    try:
        if m.group(2) is None:
            d = date.fromisoformat(m.group(1))
        else:
            tz = m.group(4) or ""
            dt = datetime.fromisoformat(f"{m.group(1)}T{m.group(2)}{(m.group(3) or '')[:7]}{'+00:00' if tz == 'Z' else tz}")
            d = (dt.astimezone(VN_TZ) if dt.tzinfo else dt).date()
    except ValueError:
        return today.isoformat()
    return min(d, today).isoformat()


def parse_positions(items: list[dict[str, Any]], today: date) -> list[RemoteHolding]:
    """Vị thế OPEN của thị trường cơ sở, gộp theo mã; bỏ dòng thiếu mã, số lượng hay giá."""
    acc: dict[str, list[tuple[int, float, str]]] = {}
    for p in items:
        if str(p.get("marketType") or "STOCK").upper() != "STOCK":
            continue
        if str(p.get("status") or "OPEN").upper() != "OPEN":
            continue
        symbol = str(p.get("symbol") or "").strip().upper()
        try:
            qty = int(float(p.get("openQuantity") or 0))
        except (TypeError, ValueError):
            qty = 0
        price = position_price(p.get("costPrice"))
        if not _SYMBOL.match(symbol) or qty <= 0 or price is None:
            continue
        acc.setdefault(symbol, []).append((qty, price, _day(p.get("createdDate"), today)))
    out = []
    for symbol, rows in sorted(acc.items()):
        qty = sum(r[0] for r in rows)
        cost = round(sum(r[0] * r[1] for r in rows) / qty, 4)
        out.append(RemoteHolding(symbol, qty, cost, min(r[2] for r in rows)))
    return out


HISTORY_DAYS = 364   # đặc tả: tra cứu tối đa 1 năm tính từ hôm nay


@dataclass(frozen=True)
class Fill:
    """Phần đã khớp của một lệnh cổ phiếu trong lịch sử lệnh DNSE (#69). Giá nghìn đồng."""
    order_id: str
    symbol: str
    side: str        # buy | sell
    quantity: int    # khối lượng đã khớp
    price: float     # giá khớp trung bình; DNSE không trả thì là giá đặt
    day: str         # YYYY-MM-DD ngày giao dịch, giờ Việt Nam
    at: str          # thời điểm tạo lệnh (chuỗi DNSE), chỉ để xếp thứ tự trong ngày


def parse_fills(data: dict[str, Any], today: date) -> tuple[list[Fill], bool]:
    """Các lệnh có khớp (kể cả khớp một phần rồi hủy), xếp theo ngày giao dịch rồi thời điểm tạo. Trả kèm `complete`:
    False khi `total` lớn hơn số dòng nhận được (lịch sử thiếu, không dùng để khớp)."""
    items = [o for o in data.get("data") or data.get("orders") or [] if isinstance(o, dict)]
    try:
        total = int(data.get("total")) if data.get("total") is not None else len(items)
    except (TypeError, ValueError):
        total = len(items)
    out = []
    for o in items:
        if str(o.get("marketType") or "STOCK").upper() != "STOCK":
            continue
        side = {"NB": "buy", "NS": "sell"}.get(str(o.get("side") or "").upper())
        symbol = str(o.get("symbol") or "").strip().upper()
        try:
            qty = int(float(o.get("fillQuantity") or 0))
        except (TypeError, ValueError):
            qty = 0
        price = position_price(o.get("averagePrice")) or position_price(o.get("price"))
        oid = str(o.get("id") or "").strip()
        if side is None or not _SYMBOL.match(symbol) or qty <= 0 or price is None or not oid:
            continue
        day = _day(o.get("transDate") or o.get("createdDate"), today)
        out.append(Fill(oid, symbol, side, qty, price, day, str(o.get("createdDate") or "")))
    out.sort(key=lambda f: (f.day, f.at, f.order_id))
    return out, total <= len(items)


BALANCE_FIELDS = ("totalCash", "availableCash", "withdrawableCash", "totalDebt", "cashDividendReceiving")


def parse_balances(data: dict[str, Any]) -> dict[str, float | None]:
    """Số dư tiền của tiểu khoản cơ sở, đồng. Trường thiếu thì None."""
    stock = data.get("stock") if isinstance(data.get("stock"), dict) else data
    out: dict[str, float | None] = {}
    for f in BALANCE_FIELDS:
        try:
            out[f] = float(stock[f]) if stock.get(f) is not None else None
        except (TypeError, ValueError):
            out[f] = None
    return out
