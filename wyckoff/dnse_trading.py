"""Đặt, sửa, hủy lệnh LO cổ phiếu qua DNSE Open API (roadmap #20, docs/broker-dnse.md#đặt-lệnh-20).

Tách khỏi client chỉ đọc `wyckoff/dnse.py` để client #19 vẫn chỉ có GET.

- **Chỉ lệnh LO, cổ phiếu cơ sở** (`marketType=STOCK`, `orderCategory=NORMAL`). Không có lệnh thị trường, phái sinh,
  chốt lời/cắt lỗ tự động hay đảo vị thế. Hệ thống không tự đặt lệnh theo tín hiệu: mỗi lệnh do người dùng nhập và
  xác nhận (`{confirm: true}` ở route).
- Đặt, sửa, hủy cần header `trading-token`, lấy bằng OTP (`POST /registration/trading-token`), hiệu lực 8 giờ. Mã OTP
  chỉ đi qua một lần, không lưu, không ghi log; token lưu mã hóa qua `SecretStore` (`wyckoff/broker.py`).
- Giá phía DNSE tính bằng đồng (`price: 27000`); phần còn lại của app dùng nghìn đồng, đổi ở `to_vnd`.
- Chữ ký như `wyckoff/dnse.py::sign`: chỉ ký đường dẫn, không ký query string.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime
from typing import Any, Callable
from urllib.parse import urlparse

from wyckoff.dnse import _STAMP, TIMEOUT_S, VN_TZ, DnseError, check_response, position_price, rfc2822_now, sign
from wyckoff.indicators.ticks import tick_size

TOKEN_HOURS = 8
LOT = 100
SIDES = {"buy": "NB", "sell": "NS"}
OTP_TYPES = {"email": "email_otp", "smart": "smart_otp"}
MARKETS = {"STO": "HOSE", "STX": "HNX", "UPX": "UPCOM", "HOSE": "HOSE", "HNX": "HNX", "UPCOM": "UPCOM"}
OPEN_STATUSES = {"PendingNew", "New", "PendingReplace", "PartiallyFilled"}
STATUS_LABELS = {
    "PendingNew": "Chờ gửi", "New": "Chờ khớp", "PendingReplace": "Chờ sửa", "PendingCancel": "Chờ hủy",
    "PartiallyFilled": "Khớp một phần", "Filled": "Khớp toàn bộ", "Canceled": "Đã hủy", "Rejected": "Bị từ chối",
    "Expired": "Hết hạn trong phiên", "DoneForDay": "Giải tỏa trong phiên",
}

# (method, url, headers, body) -> (status, body). Test thay bằng hàm giả, không gọi mạng.
Send = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]


class OtpRequired(DnseError):
    """Chưa có trading token, token hết hạn hoặc DNSE không nhận token: người dùng nhập OTP lại."""


def urllib_send(method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
    h = {**headers, "Accept": "application/json"}
    if body is not None:
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:  # noqa: S310 - base_url cố định là https
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read() or b""


def is_sandbox(base_url: str) -> bool:
    """Máy chủ Sandbox của DNSE (`sb-openapi.dnse.com.vn`): tiền và lệnh giả lập."""
    return (urlparse(base_url).hostname or "").startswith("sb-")


def to_vnd(price_k: float) -> int:
    """Nghìn đồng ra đồng, làm tròn tới đồng."""
    return int(round(price_k * 1000))


def _q(value: str) -> str:
    return urllib.parse.quote(str(value), safe="")


class DnseTradingClient:
    """Lệnh ghi (OTP, đặt, sửa, hủy) và các lệnh đọc cần cho bước kiểm tra trước khi gửi."""

    def __init__(self, api_key: str, api_secret: str, base_url: str, send: Send | None = None) -> None:
        if not api_key or not api_secret:
            raise DnseError("Thiếu API key hoặc secret của DNSE.", "dnse_auth")
        self._key = api_key
        self._secret = api_secret
        self._base = base_url.rstrip("/")
        self._send = send or urllib_send

    def __repr__(self) -> str:
        return f"DnseTradingClient(base_url={self._base!r})"

    def _call(self, method: str, path: str, query: dict[str, str] | None = None, body: dict[str, Any] | None = None,
              token: str | None = None) -> dict[str, Any]:
        url = self._base + path + ("?" + urllib.parse.urlencode(query) if query else "")
        headers = sign(method, path, self._key, self._secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
        if token is not None:
            headers["trading-token"] = token
        payload = json.dumps(body).encode("utf-8") if body is not None else None
        try:
            status, raw = self._send(method, url, headers, payload)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise DnseError("Không kết nối được DNSE. Thử lại sau.", "dnse_unavailable") from exc
        if token is not None and status in (401, 403):
            # key, secret vừa dùng được cho lệnh đọc: lỗi xác thực ở lệnh có token là token hết hạn hoặc bị thu hồi
            raise OtpRequired("Phiên đặt lệnh đã hết hạn. Nhập OTP để tiếp tục.", "dnse_otp_required", status)
        return check_response(status, raw)

    # ------------------------------------------------------------------ OTP
    def send_email_otp(self) -> None:
        """`POST /registration/send-email-otp`: DNSE gửi mã OTP tới email của tài khoản."""
        self._call("POST", "/registration/send-email-otp")

    def trading_token(self, otp_type: str, passcode: str) -> str:
        """`POST /registration/trading-token`: đổi OTP lấy trading token (8 giờ)."""
        try:
            data = self._call("POST", "/registration/trading-token", body={"otpType": otp_type, "passcode": passcode})
        except DnseError as exc:
            if exc.status in (400, 401, 403):
                raise DnseError("Mã OTP không đúng hoặc đã hết hạn.", "dnse_otp_invalid", exc.status) from exc
            raise
        # Sandbox trả `tradingToken` (thử ngày 20/11/2026); trang Sandbox của DNSE ghi ví dụ là `trading-token`
        token = data.get("tradingToken") or data.get("trading-token")
        if not isinstance(token, str) or not token:
            raise DnseError("DNSE không trả trading token.", "dnse_error")
        return token

    # ------------------------------------------------------------------ đọc cho bước kiểm tra
    def loan_packages(self, account_no: str, symbol: str) -> list[dict[str, Any]]:
        data = self._call("GET", f"/accounts/{_q(account_no)}/loan-packages", {"marketType": "STOCK", "symbol": symbol})
        return [p for p in data.get("loanPackages") or [] if isinstance(p, dict)]

    def ppse(self, account_no: str, symbol: str, loan_package_id: int, price_vnd: int) -> dict[str, Any]:
        """Sức mua, sức bán: `qmaxBuy`, `qmaxSell` (cổ phiếu) tại giá `price_vnd`."""
        return self._call("GET", f"/accounts/{_q(account_no)}/ppse",
                          {"marketType": "STOCK", "symbol": symbol, "loanPackageId": str(loan_package_id),
                           "price": str(price_vnd)})

    def secdef(self, symbol: str) -> dict[str, Any] | None:
        """Tham chiếu, trần, sàn, sàn niêm yết. Sandbox không có route này (404, thử ngày 19/11/2026): trả None."""
        try:
            return self._call("GET", f"/price/{_q(symbol)}/secdef")
        except DnseError as exc:
            if exc.status == 404:
                return None
            raise

    def orders(self, account_no: str) -> list[dict[str, Any]]:
        """Sổ lệnh trong ngày."""
        data = self._call("GET", f"/accounts/{_q(account_no)}/orders", {"marketType": "STOCK", "orderCategory": "NORMAL"})
        return [o for o in data.get("orders") or [] if isinstance(o, dict)]

    # ------------------------------------------------------------------ ghi
    def place(self, account_no: str, token: str, *, symbol: str, side: str, price_vnd: int, quantity: int,
              loan_package_id: int) -> dict[str, Any]:
        """`POST /accounts/orders`: lệnh LO cổ phiếu. `side`: `NB` mua, `NS` bán."""
        if side not in SIDES.values():
            raise ValueError(f"Chiều lệnh không hợp lệ: {side}")
        return self._call("POST", "/accounts/orders", {"marketType": "STOCK", "orderCategory": "NORMAL"},
                          {"accountNo": account_no, "symbol": symbol, "side": side, "orderType": "LO",
                           "price": price_vnd, "quantity": quantity, "loanPackageId": loan_package_id}, token)

    def replace(self, account_no: str, token: str, order_id: str, *, price_vnd: int, quantity: int) -> dict[str, Any]:
        return self._call("PUT", f"/accounts/{_q(account_no)}/orders/{_q(order_id)}",
                          {"marketType": "STOCK", "orderCategory": "NORMAL"},
                          {"price": price_vnd, "quantity": quantity}, token)

    def cancel(self, account_no: str, token: str, order_id: str) -> dict[str, Any]:
        return self._call("DELETE", f"/accounts/{_q(account_no)}/orders/{_q(order_id)}",
                          {"marketType": "STOCK", "orderCategory": "NORMAL"}, None, token)


# ------------------------------------------------------------------ kiểm tra trước khi gửi

def cash_package(packages: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Gói giao dịch tiền mặt (không ký quỹ): `initialRate` = 1, ví dụ "GD Tiền mặt" trên Sandbox."""
    for p in packages:
        try:
            if float(p.get("initialRate")) == 1.0 and p.get("id") is not None:
                return p
        except (TypeError, ValueError):
            continue
    return None


def exchange_of(secdef: dict[str, Any] | None) -> str | None:
    if not secdef:
        return None
    return MARKETS.get(str(secdef.get("marketId") or "").upper())


def _price_k(raw: Any) -> float | None:
    return position_price(raw)


def _check(name: str, label: str, status: str, detail: str) -> dict[str, str]:
    return {"name": name, "label": label, "status": status, "detail": detail}


def check_order(side: str, price_k: float, quantity: int, *, secdef: dict[str, Any] | None,
                ppse: dict[str, Any] | None) -> list[dict[str, str]]:
    """Kiểm tra lệnh trước khi gửi. Mỗi mục: `ok`, `fail` (chặn gửi) hoặc `unknown` (không có dữ liệu để kiểm tra,
    DNSE kiểm tra lần cuối). Giá nghìn đồng; `side`: `buy` / `sell`."""
    out = []
    lot_ok = quantity > 0 and quantity % LOT == 0
    out.append(_check("lot", "Lô 100", "ok" if lot_ok else "fail",
                      f"{quantity} cổ phiếu" if lot_ok else f"Khối lượng phải là bội số của {LOT} (lô lẻ chưa hỗ trợ)."))

    vnd = to_vnd(price_k)
    exchange = exchange_of(secdef)
    if price_k <= 0:
        out.append(_check("tick", "Bước giá", "fail", "Giá phải lớn hơn 0."))
    elif exchange is None:
        ok10 = vnd % 10 == 0
        out.append(_check("tick", "Bước giá", "unknown" if ok10 else "fail",
                          "Chưa biết sàn niêm yết nên chưa kiểm tra được bước giá." if ok10
                          else "Giá phải là bội số của 10 đồng."))
    else:
        tick = to_vnd(tick_size(price_k, exchange))
        ok = vnd % tick == 0
        out.append(_check("tick", "Bước giá", "ok" if ok else "fail",
                          f"Sàn {exchange}, bước {tick} đồng" if ok else f"Sàn {exchange}: giá phải là bội số của {tick} đồng."))

    ceiling = _price_k(secdef.get("ceilingPrice")) if secdef else None
    floor = _price_k(secdef.get("floorPrice")) if secdef else None
    if ceiling is None or floor is None:
        out.append(_check("band", "Trần, sàn", "unknown", "Không lấy được giá trần, sàn từ DNSE."))
    else:
        ok = floor - 1e-9 <= price_k <= ceiling + 1e-9
        out.append(_check("band", "Trần, sàn", "ok" if ok else "fail",
                          f"Trong khoảng sàn {floor:g} – trần {ceiling:g}" if ok
                          else f"Giá ngoài khoảng sàn {floor:g} – trần {ceiling:g}."))

    key, word = ("qmaxBuy", "mua") if side == "buy" else ("qmaxSell", "bán")
    qmax = None
    if ppse is not None:
        try:
            qmax = int(float(ppse.get(key)))
        except (TypeError, ValueError):
            qmax = None
    if qmax is None:
        out.append(_check("power", f"Sức {word}", "unknown", f"Không lấy được khối lượng {word} tối đa."))
    else:
        ok = quantity <= qmax
        out.append(_check("power", f"Sức {word}", "ok" if ok else "fail",
                          f"Tối đa {qmax} cổ phiếu" if ok else f"Vượt khối lượng {word} tối đa ({qmax} cổ phiếu)."))
    return out


def day_value_vnd(orders: list[dict[str, Any]], exclude_id: str | None = None) -> int:
    """Giá trị lệnh đã dùng trong ngày (#76), đồng: giá đặt × (đã khớp + còn chờ) của mọi lệnh mua và bán trong sổ lệnh
    DNSE, kể cả lệnh đặt trong app DNSE. Lệnh bị từ chối và phần đã hủy chưa khớp không tính. `exclude_id`: lệnh đang sửa."""
    total = 0
    for o in orders:
        if o.get("status") == "Rejected" or (exclude_id is not None and o.get("id") == exclude_id) or o.get("price") is None:
            continue
        total += to_vnd(o["price"]) * (int(o.get("filled") or 0) + int(o.get("remaining") or 0))
    return total


def _vnd(x: int) -> str:
    """Số tiền đồng kiểu Việt Nam: 50.000.000 đồng."""
    return f"{x:,}".replace(",", ".") + " đồng"


def limit_checks(value_vnd: int, used_vnd: int | None, order_max_vnd: int | None, daily_max_vnd: int | None, *,
                 required: bool) -> list[dict[str, str]]:
    """Hai mục giới hạn an toàn (#76). `used_vnd` None: không đọc được sổ lệnh, chặn. `required`: ngoài Sandbox, chưa đặt
    trần thì chặn; trên Sandbox chưa đặt thì chỉ báo."""
    out = []
    if order_max_vnd is None:
        out.append(_check("order_cap", "Trần một lệnh", "fail" if required else "unknown",
                          "Chưa đặt giới hạn an toàn: đặt trần một lệnh trước khi đặt lệnh thật." if required
                          else "Chưa đặt trần một lệnh."))
    else:
        ok = value_vnd <= order_max_vnd
        out.append(_check("order_cap", "Trần một lệnh", "ok" if ok else "fail",
                          f"{_vnd(value_vnd)}, trần {_vnd(order_max_vnd)}" if ok
                          else f"Lệnh {_vnd(value_vnd)} vượt trần một lệnh {_vnd(order_max_vnd)}."))
    if daily_max_vnd is None:
        out.append(_check("daily_cap", "Trần trong ngày", "fail" if required else "unknown",
                          "Chưa đặt giới hạn an toàn: đặt trần trong ngày trước khi đặt lệnh thật." if required
                          else "Chưa đặt trần trong ngày."))
    elif used_vnd is None:
        out.append(_check("daily_cap", "Trần trong ngày", "fail", "Không đọc được sổ lệnh để tính giá trị đã dùng hôm nay."))
    else:
        after = used_vnd + value_vnd
        ok = after <= daily_max_vnd
        out.append(_check("daily_cap", "Trần trong ngày", "ok" if ok else "fail",
                          f"Đã dùng {_vnd(used_vnd)}, sau lệnh này {_vnd(after)} / {_vnd(daily_max_vnd)}" if ok
                          else f"Sau lệnh này tổng trong ngày {_vnd(after)} vượt trần {_vnd(daily_max_vnd)}."))
    return out


def blocked(checks: list[dict[str, str]]) -> bool:
    return any(c["status"] == "fail" for c in checks)


# ------------------------------------------------------------------ sổ lệnh

def _int(raw: Any) -> int:
    try:
        return int(float(raw))
    except (TypeError, ValueError):
        return 0


def vn_time(raw: Any) -> str:
    """Mốc thời gian DNSE (UTC, có thể 9 chữ số lẻ) ra giờ Việt Nam `YYYY-MM-DDTHH:MM:SS+07:00`; không đọc được thì giữ."""
    m = _STAMP.match(raw.strip()) if isinstance(raw, str) else None
    if not m or m.group(2) is None:
        return str(raw or "")
    tz = m.group(4) or "+00:00"
    try:
        dt = datetime.fromisoformat(f"{m.group(1)}T{m.group(2)}{(m.group(3) or '')[:7]}{'+00:00' if tz == 'Z' else tz}")
    except ValueError:
        return str(raw)
    return dt.astimezone(VN_TZ).isoformat(timespec="seconds")


def parse_order(o: dict[str, Any]) -> dict[str, Any]:
    """Một dòng sổ lệnh cho giao diện; giá nghìn đồng."""
    status = str(o.get("orderStatus") or "")
    side = str(o.get("side") or "")
    return {
        "id": str(o.get("id") or ""),
        "symbol": str(o.get("symbol") or "").upper(),
        "side": "buy" if side == "NB" else "sell" if side == "NS" else side,
        "order_type": str(o.get("orderType") or ""),
        "status": status,
        "status_label": STATUS_LABELS.get(status, status or "—"),
        "open": status in OPEN_STATUSES,
        "price": _price_k(o.get("price")),
        "average_price": _price_k(o.get("averagePrice")),
        "quantity": _int(o.get("quantity")),
        "filled": _int(o.get("fillQuantity")),
        "remaining": _int(o.get("leaveQuantity")),
        "canceled": _int(o.get("canceledQuantity")),
        "created": vn_time(o.get("createdDate")),
        "modified": vn_time(o.get("modifiedDate")),
    }


def parse_orders(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Mới nhất trước."""
    rows = [parse_order(o) for o in items]
    return sorted(rows, key=lambda r: (r["created"], r["id"]), reverse=True)
