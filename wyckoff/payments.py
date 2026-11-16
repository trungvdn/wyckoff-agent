"""Cổng thanh toán cho gói đăng ký (#35). Giao diện chung `PaymentGateway`, hai bản:

- `SandboxGateway` (mặc định, giai đoạn 1): giả lập trong máy, không gọi mạng, không có tiền thật.
  Thông báo thanh toán được ký HMAC như cổng thật nên đi qua đúng đường kiểm tra chữ ký của webhook.
- `PayOSGateway`: tạo link thanh toán VietQR qua PayOS và kiểm tra chữ ký webhook. Thu tiền thật nên mặc định tắt:
  chỉ bật khi đặt `WYCKOFF_PAYMENTS_LIVE=1` cùng ba khóa PayOS (xem `make_gateway`).

Không ghi khóa API hay checksum key vào log, thông báo lỗi hay cơ sở dữ liệu.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from wyckoff.billing import Order


class InvalidSignature(ValueError):
    """Thông báo thanh toán không có chữ ký hợp lệ."""


class GatewayError(RuntimeError):
    """Cổng thanh toán không tạo được link thanh toán."""


@dataclass(frozen=True)
class Checkout:
    checkout_url: str | None
    qr: str | None


@dataclass(frozen=True)
class PaymentNotice:
    order_code: int
    amount: int
    reference: str | None


class PaymentGateway(Protocol):
    name: str
    sandbox: bool

    def create(self, order: Order, return_url: str) -> Checkout: ...

    def parse_webhook(self, body: dict[str, Any]) -> PaymentNotice | None:
        """Kiểm tra chữ ký. Trả None nếu thông báo hợp lệ nhưng không phải giao dịch thành công."""
        ...


def payos_signature_data(data: dict[str, Any]) -> str:
    """Chuỗi ký của PayOS cho dữ liệu webhook: khóa xếp theo bảng chữ cái, `k=v` nối bằng `&`, giá trị rỗng thành ''."""
    parts = []
    for key in sorted(data):
        value = data[key]
        if value is None or value in ("null", "undefined"):
            value = ""
        elif isinstance(value, (list, dict)):
            value = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
        elif isinstance(value, bool):
            value = "true" if value else "false"
        parts.append(f"{key}={value}")
    return "&".join(parts)


def hmac_hex(key: str, message: str) -> str:
    return hmac.new(key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def _verified_notice(body: dict[str, Any], key: str) -> PaymentNotice | None:
    data, signature = body.get("data"), body.get("signature")
    if not isinstance(data, dict) or not isinstance(signature, str):
        raise InvalidSignature("Thiếu data hoặc signature.")
    if not hmac.compare_digest(hmac_hex(key, payos_signature_data(data)), signature.lower()):
        raise InvalidSignature("Chữ ký không khớp.")
    if str(data.get("code", "")) != "00" or body.get("success") is False:
        return None   # giao dịch không thành công: không cộng hạn
    try:
        return PaymentNotice(int(data["orderCode"]), int(data["amount"]), str(data.get("reference") or "") or None)
    except (KeyError, TypeError, ValueError) as exc:
        raise InvalidSignature("Thiếu orderCode hoặc amount.") from exc


class SandboxGateway:
    """Cổng giả lập. Khóa ký sinh ngẫu nhiên mỗi lần chạy nếu không truyền vào."""

    name = "sandbox"
    sandbox = True

    def __init__(self, key: str | None = None) -> None:
        self._key = key or secrets.token_hex(32)

    def create(self, order: Order, return_url: str) -> Checkout:
        # Chuỗi theo dạng nội dung VietQR rút gọn, chỉ để vẽ mã QR; ngân hàng không quét được
        return Checkout(None, f"SANDBOX|WYCKOFF|{order.transfer_note}|{order.amount}")

    def paid_notice(self, order: Order, *, amount: int | None = None, now: datetime | None = None) -> dict[str, Any]:
        """Thân webhook giả như PayOS gửi khi nhận được tiền, đã ký bằng khóa của cổng giả lập."""
        when = now or datetime.now()
        data = {"orderCode": order.code, "amount": order.amount if amount is None else amount,
                "description": order.transfer_note, "accountNumber": "SANDBOX", "currency": "VND",
                "reference": f"SBX-{order.code}", "transactionDateTime": when.strftime("%Y-%m-%d %H:%M:%S"),
                "paymentLinkId": f"sandbox-{order.id}", "code": "00", "desc": "success"}
        return {"code": "00", "desc": "success", "success": True, "data": data,
                "signature": hmac_hex(self._key, payos_signature_data(data))}

    def parse_webhook(self, body: dict[str, Any]) -> PaymentNotice | None:
        return _verified_notice(body, self._key)


class PayOSGateway:
    """PayOS (VietQR). Cần client id, api key, checksum key của kênh thanh toán.

    Đặc tả theo tài liệu PayOS (`POST /v2/payment-requests`, chữ ký HMAC-SHA256); chưa chạy thử với tài khoản thật.
    """

    name = "payos"
    sandbox = False
    BASE_URL = "https://api-merchant.payos.vn"

    def __init__(self, client_id: str, api_key: str, checksum_key: str, *, timeout: float = 15) -> None:
        if not (client_id and api_key and checksum_key):
            raise GatewayError("Thiếu WYCKOFF_PAYOS_CLIENT_ID, WYCKOFF_PAYOS_API_KEY hoặc WYCKOFF_PAYOS_CHECKSUM_KEY.")
        self._client_id, self._api_key, self._key = client_id, api_key, checksum_key
        self._timeout = timeout

    def request_body(self, order: Order, return_url: str) -> dict[str, Any]:
        expires = int(datetime.fromisoformat(order.expires).timestamp())
        signed = (f"amount={order.amount}&cancelUrl={return_url}&description={order.transfer_note}"
                  f"&orderCode={order.code}&returnUrl={return_url}")
        return {"orderCode": order.code, "amount": order.amount, "description": order.transfer_note,
                "cancelUrl": return_url, "returnUrl": return_url, "expiredAt": expires,
                "items": [{"name": order.plan_name, "quantity": 1, "price": order.amount}],
                "signature": hmac_hex(self._key, signed)}

    def create(self, order: Order, return_url: str) -> Checkout:
        req = urllib.request.Request(
            f"{self.BASE_URL}/v2/payment-requests", data=json.dumps(self.request_body(order, return_url)).encode("utf-8"),
            headers={"x-client-id": self._client_id, "x-api-key": self._api_key, "Content-Type": "application/json"},
            method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            raise GatewayError(f"Không tạo được link thanh toán PayOS ({type(exc).__name__}).") from None
        data = body.get("data") if isinstance(body, dict) else None
        if str(body.get("code")) != "00" or not isinstance(data, dict):
            raise GatewayError(f"PayOS từ chối tạo link thanh toán: {str(body.get('desc', ''))[:120]}")
        return Checkout(data.get("checkoutUrl"), data.get("qrCode"))

    def parse_webhook(self, body: dict[str, Any]) -> PaymentNotice | None:
        return _verified_notice(body, self._key)

    def confirm_webhook(self, webhook_url: str) -> None:
        """Đăng ký địa chỉ webhook với PayOS (`POST /confirm-webhook`); PayOS gọi thử địa chỉ đó khi đăng ký."""
        req = urllib.request.Request(
            f"{self.BASE_URL}/confirm-webhook", data=json.dumps({"webhookUrl": webhook_url}).encode("utf-8"),
            headers={"x-client-id": self._client_id, "x-api-key": self._api_key, "Content-Type": "application/json"},
            method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            raise GatewayError(f"Không đăng ký được webhook PayOS ({type(exc).__name__}).") from None
        if not isinstance(body, dict) or str(body.get("code")) != "00":
            raise GatewayError(f"PayOS từ chối webhook: {str(body.get('desc', '') if isinstance(body, dict) else '')[:120]}")


class GatewayConfigError(RuntimeError):
    """Cấu hình cổng thanh toán sai hoặc chưa được phép ở giai đoạn hiện tại; máy chủ không khởi động."""


GATEWAYS = ("sandbox", "payos")


def make_gateway(name: str, *, live: bool = False, payos: tuple[str, str, str] | None = None) -> PaymentGateway:
    """Mặc định là cổng giả lập. Cổng thật (PayOS) thu tiền thật nên chỉ bật khi có cờ `live`
    (`WYCKOFF_PAYMENTS_LIVE=1`) và đủ ba khóa `payos` = (client id, api key, checksum key); thiếu thì ném lỗi."""
    if name == "sandbox":
        return SandboxGateway()
    if name == "payos":
        if not live:
            raise GatewayConfigError("WYCKOFF_PAYMENT_GATEWAY=payos thu tiền thật: phải đặt thêm WYCKOFF_PAYMENTS_LIVE=1 "
                                     "để xác nhận. Không đặt cờ thì chỉ chạy cổng giả lập (sandbox).")
        try:
            return PayOSGateway(*(payos or ("", "", "")))
        except GatewayError as exc:
            raise GatewayConfigError(str(exc)) from None
    raise GatewayConfigError(f"WYCKOFF_PAYMENT_GATEWAY không hợp lệ: {name!r}. Chọn một trong {', '.join(GATEWAYS)}.")
