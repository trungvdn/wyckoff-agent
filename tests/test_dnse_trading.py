"""Đặt lệnh qua DNSE (#20, docs/broker-dnse.md#đặt-lệnh-20): chữ ký và trading token, kiểm tra trước khi gửi, chỉ admin,
tắt mặc định, chặn ngoài Sandbox, OTP không lưu, nhật ký lệnh. DNSE được thay bằng bản giả, không gọi mạng."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import urllib.parse
from datetime import datetime, timedelta, timezone

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree, login
from wyckoff.broker import BrokerStore
from wyckoff.dnse_trading import (DnseTradingClient, OtpRequired, blocked, cash_package, check_order, exchange_of,
                                  is_sandbox, parse_orders, to_vnd)
from wyckoff.sealed import Keyring, SecretStore, new_key

KEY = "khoa-dnse-thu-1234"
SECRET = "bi-mat-dnse-thu-5678"
BASE = "https://sb-openapi.dnse.test"
OTP = "123456"
TOKEN = "trading-token-thu-9999"
CASH = {"id": 8386, "name": "GD Tiền mặt", "initialRate": 1}
MARGIN = {"id": 7979, "name": "RocketX", "initialRate": 0.5}


class FakeBroker:
    """DNSE giả cho cả client đọc (#19, `transport`) và client đặt lệnh (`send`): kiểm chữ ký trên đường dẫn không
    kèm query, kiểm trading token; ghi lại (method, đường dẫn, body) đã gọi."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict | None]] = []
        self.orders: list[dict] = []
        self.secdef: dict | None = None          # None: như Sandbox, route secdef trả 404
        self.qmax_buy = 10_000
        self.reject_token = False

    def transport(self, url: str, headers: dict[str, str]) -> tuple[int, bytes]:
        return self.send("GET", url, headers, None)

    def send(self, method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
        full = url.removeprefix(BASE)
        path = full.split("?")[0]
        data = json.loads(body) if body else None
        self.calls.append((method, full, data))
        sig = headers["X-Signature"]
        nonce = sig.rsplit('nonce="', 1)[1].rstrip('"')
        text = f"(request-target): {method.lower()} {path}\nx-aux-date: {headers['X-Aux-Date']}\nnonce: {nonce}"
        want = urllib.parse.quote(base64.b64encode(hmac.new(SECRET.encode(), text.encode(), hashlib.sha256).digest()).decode(), safe="")
        if f'signature="{want}"' not in sig or headers["X-API-Key"] != KEY:
            return 401, b'{"code": "OA-001"}'
        needs_token = method != "GET" and not path.startswith("/registration")
        if needs_token and (self.reject_token or headers.get("trading-token") != TOKEN):
            return 401, b'{"code": "OA-401", "message": "invalid trading token"}'
        if path == "/accounts":
            return self.ok({"accounts": [{"id": "0001", "dealAccount": False}]})
        if path == "/registration/send-email-otp":
            return self.ok({})
        if path == "/registration/trading-token":
            return self.ok({"tradingToken": TOKEN}) if data and data.get("passcode") == OTP else (400, b'{"code": "OTP"}')
        if path.endswith("/loan-packages"):
            return self.ok({"loanPackages": [MARGIN, CASH]})
        if path.endswith("/ppse"):
            return self.ok({"qmaxBuy": self.qmax_buy, "qmaxSell": 0, "price": 27000})
        if path.startswith("/price/") and path.endswith("/secdef"):
            return self.ok(self.secdef) if self.secdef else (404, b"404 page not found")
        if path == "/accounts/orders" and method == "POST":
            order = {"id": 900 + len(self.orders), "symbol": data["symbol"], "side": data["side"], "orderType": "LO",
                     "orderStatus": "New", "price": data["price"], "quantity": data["quantity"], "fillQuantity": 0,
                     "leaveQuantity": data["quantity"], "canceledQuantity": 0, "accountNo": data["accountNo"],
                     "createdDate": f"2026-11-20T02:3{len(self.orders)}:00Z"}
            self.orders.append(order)
            return self.ok(order)
        if path == "/accounts/0001/orders" and method == "GET":
            return self.ok({"orders": self.orders})
        if path.startswith("/accounts/0001/orders/"):
            oid = int(path.rsplit("/", 1)[1])
            order = next((o for o in self.orders if o["id"] == oid), None)
            if order is None:
                return 404, b"{}"
            if method == "PUT":
                order.update(price=data["price"], quantity=data["quantity"], leaveQuantity=data["quantity"])
            elif method == "DELETE":
                order.update(orderStatus="Canceled", canceledQuantity=order["leaveQuantity"], leaveQuantity=0)
            return self.ok(order)
        return 404, b"{}"

    @staticmethod
    def ok(body: dict) -> tuple[int, bytes]:
        return 200, json.dumps(body).encode()

    def posted(self) -> list[tuple[str, str, dict | None]]:
        return [c for c in self.calls if c[0] != "GET" and not c[1].startswith("/registration")]


# ------------------------------------------------------------------ client và kiểm tra trước khi gửi

def test_client_dat_lenh_ky_duong_dan_va_gui_token():
    fake = FakeBroker()
    c = DnseTradingClient(KEY, SECRET, BASE, fake.send)
    order = c.place("0001", TOKEN, symbol="HPG", side="NB", price_vnd=27050, quantity=200, loan_package_id=8386)
    method, full, body = fake.calls[-1]
    assert (method, full) == ("POST", "/accounts/orders?marketType=STOCK&orderCategory=NORMAL")
    assert body == {"accountNo": "0001", "symbol": "HPG", "side": "NB", "orderType": "LO", "price": 27050,
                    "quantity": 200, "loanPackageId": 8386}
    assert order["orderStatus"] == "New"
    with pytest.raises(OtpRequired):                                      # token sai: phải nhập OTP lại
        c.place("0001", "token-cu", symbol="HPG", side="NB", price_vnd=27050, quantity=200, loan_package_id=8386)
    with pytest.raises(ValueError):
        c.place("0001", TOKEN, symbol="HPG", side="BUY", price_vnd=27050, quantity=200, loan_package_id=8386)
    assert c.secdef("HPG") is None                                        # Sandbox không có secdef
    assert c.trading_token("email_otp", OTP) == TOKEN
    fake.ok = lambda body: (200, json.dumps({"trading-token": TOKEN} if "tradingToken" in body else body).encode())
    assert c.trading_token("smart_otp", OTP) == TOKEN                   # tên trường như ví dụ trên trang Sandbox
    assert KEY not in repr(c) and SECRET not in repr(c)


def test_doi_don_vi_va_nhan_sandbox():
    assert to_vnd(27.05) == 27050 and to_vnd(9.99) == 9990
    assert is_sandbox("https://sb-openapi.dnse.com.vn") and not is_sandbox("https://openapi.dnse.com.vn")
    assert cash_package([MARGIN, CASH]) == CASH and cash_package([MARGIN]) is None
    assert exchange_of({"marketId": "STO"}) == "HOSE" and exchange_of({"marketId": "STX"}) == "HNX"
    assert exchange_of(None) is None


def _status(checks: list[dict]) -> dict[str, str]:
    return {c["name"]: c["status"] for c in checks}


def test_kiem_tra_lenh_truoc_khi_gui():
    hose = {"marketId": "STO", "basicPrice": 27000, "ceilingPrice": 28850, "floorPrice": 25150}
    ppse = {"qmaxBuy": 1000, "qmaxSell": 300}
    ok = check_order("buy", 27.05, 500, secdef=hose, ppse=ppse)
    assert _status(ok) == {"lot": "ok", "tick": "ok", "band": "ok", "power": "ok"} and not blocked(ok)
    assert _status(check_order("buy", 27.05, 150, secdef=hose, ppse=ppse))["lot"] == "fail"      # lô 100
    assert _status(check_order("buy", 27.02, 100, secdef=hose, ppse=ppse))["tick"] == "fail"     # HOSE bước 50đ
    assert _status(check_order("buy", 28.9, 100, secdef=hose, ppse=ppse))["band"] == "fail"      # trên trần
    assert _status(check_order("buy", 27.05, 2000, secdef=hose, ppse=ppse))["power"] == "fail"   # vượt sức mua
    assert _status(check_order("sell", 27.05, 400, secdef=hose, ppse=ppse))["power"] == "fail"   # vượt sức bán
    hnx = {**hose, "marketId": "STX"}
    assert _status(check_order("buy", 27.05, 100, secdef=hnx, ppse=ppse))["tick"] == "fail"      # HNX bước 100đ
    sandbox = check_order("buy", 27.05, 100, secdef=None, ppse=ppse)                              # không có secdef
    assert _status(sandbox) == {"lot": "ok", "tick": "unknown", "band": "unknown", "power": "ok"} and not blocked(sandbox)
    assert _status(check_order("buy", 27.055, 100, secdef=None, ppse=ppse))["tick"] == "fail"    # lẻ đồng


def test_so_lenh_doi_ra_nghin_dong():
    rows = parse_orders([{"id": 1, "symbol": "hpg", "side": "NB", "orderStatus": "PartiallyFilled", "price": 27050,
                          "quantity": 500, "fillQuantity": 200, "leaveQuantity": 300, "createdDate": "2026-11-20T02:30:00Z"},
                         {"id": 2, "symbol": "FPT", "side": "NS", "orderStatus": "Filled", "price": 98000, "quantity": 100,
                          "fillQuantity": 100, "createdDate": "2026-11-20T03:00:00Z"}])
    assert [r["id"] for r in rows] == ["2", "1"]                                    # mới nhất trước
    assert rows[1] == {**rows[1], "symbol": "HPG", "side": "buy", "price": 27.05, "filled": 200, "remaining": 300,
                       "open": True, "status_label": "Khớp một phần"}
    assert rows[0]["open"] is False and rows[0]["side"] == "sell"
    assert rows[0]["created"] == "2026-11-20T10:00:00+07:00"                       # UTC ra giờ Việt Nam
    assert parse_orders([{"id": 3, "createdDate": "2026-11-20T02:30:00.761151529Z"}])[0]["created"] == "2026-11-20T09:30:00+07:00"


def test_token_het_han_sau_8_gio_va_nhat_ky_tach_nguoi_dung(db):
    keyring = Keyring.from_values(new_key(), "")
    store = BrokerStore(db, "an", SecretStore(db, "an", keyring))
    store.save_trading_token(TOKEN)
    now = datetime.now(timezone.utc)
    value, expires = store.trading_token(now, 8)
    assert value.reveal() == TOKEN and expires - now < timedelta(hours=8)
    assert store.trading_token(now + timedelta(hours=8), 8) is None                    # hết hạn thì xóa
    assert store.trading_token(now, 8) is None
    store.log_order(account_no="0001", action="place", symbol="HPG", side="buy", price=27.05, quantity=100,
                    result="ok", sandbox=True, at="2026-11-20T09:30:00+07:00", order_id="900")
    assert [e.symbol for e in store.order_log()] == ["HPG"]
    assert store.for_user("binh").order_log() == []


# ------------------------------------------------------------------ route

def app_client(tmp_path, db_url, monkeypatch, *, trading: bool = True, base: str = BASE, live: bool = False):
    monkeypatch.setenv("WYCKOFF_DATA_KEY", new_key())
    c, mailer = make(tmp_path, db_url, dnse_base_url=base, dnse_trading=trading, dnse_trading_live=live)
    fake = FakeBroker()
    if base != BASE:   # máy chủ không phải Sandbox: FakeBroker vẫn trả lời như cũ
        fake_send = fake.send

        def send(method, url, headers, body):
            return fake_send(method, url.replace(base, BASE), headers, body)
        fake.send = send
    c.app.state.dnse_transport = fake.transport
    c.app.state.dnse_send = fake.send
    assert login(c).status_code == 200
    agree(c)
    assert c.put("/api/broker/dnse", json={"api_key": KEY, "api_secret": SECRET, "confirm": True}).status_code == 200
    return c, mailer, fake


ORDER = {"symbol": "HPG", "side": "buy", "price": 27.05, "quantity": 200}


def test_tat_mac_dinh(tmp_path, db_url, monkeypatch):
    c, _, fake = app_client(tmp_path, db_url, monkeypatch, trading=False)
    assert c.get("/api/broker/dnse/trading").json()["enabled"] is False
    r = c.post("/api/broker/dnse/orders", json={**ORDER, "confirm": True})
    assert r.status_code == 403 and r.json()["code"] == "dnse_trading_disabled"
    assert fake.posted() == []


def test_ngoai_sandbox_can_co_co_live(tmp_path, db_url, monkeypatch):
    c, _, _ = app_client(tmp_path, db_url, monkeypatch, base="https://openapi.dnse.test")
    status = c.get("/api/broker/dnse/trading").json()
    assert status["enabled"] is False and status["sandbox"] is False
    assert c.post("/api/broker/dnse/orders/check", json=ORDER).json()["code"] == "dnse_trading_disabled"


def test_co_live_bat_ngoai_sandbox(tmp_path, db_url, monkeypatch):
    c, _, _ = app_client(tmp_path, db_url, monkeypatch, base="https://openapi.dnse.test", live=True)
    assert c.get("/api/broker/dnse/trading").json()["enabled"] is True


def test_luong_dat_sua_huy_lenh_tren_sandbox(tmp_path, db_url, monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    c, _, fake = app_client(tmp_path, db_url, monkeypatch)
    status = c.get("/api/broker/dnse/trading").json()
    assert status == {**status, "enabled": True, "sandbox": True, "account_no": "0001", "token_expires": None}

    check = c.post("/api/broker/dnse/orders/check", json=ORDER).json()
    assert check["blocked"] is False and check["value"] == pytest.approx(5410)
    assert check["loan_package"] == {"id": 8386, "name": "GD Tiền mặt"}
    assert _status(check["checks"]) == {"lot": "ok", "tick": "unknown", "band": "unknown", "power": "ok"}

    r = c.post("/api/broker/dnse/orders", json={**ORDER, "confirm": True})            # chưa có OTP
    assert r.status_code == 409 and r.json()["code"] == "dnse_otp_required" and fake.posted() == []
    assert c.post("/api/broker/dnse/orders", json=ORDER).status_code == 422          # thiếu confirm

    assert c.post("/api/broker/dnse/otp", json={"confirm": True}).json() == {"sent": True}
    r = c.post("/api/broker/dnse/trading-token", json={"otp_type": "email", "passcode": "000000", "confirm": True})
    assert r.status_code == 400 and r.json()["code"] == "dnse_otp_invalid"
    r = c.post("/api/broker/dnse/trading-token", json={"otp_type": "email", "passcode": OTP, "confirm": True})
    assert r.status_code == 200 and r.json()["token_expires"]
    assert TOKEN not in r.text

    r = c.post("/api/broker/dnse/orders", json={**ORDER, "confirm": True})
    assert r.status_code == 200, r.text
    placed = r.json()
    assert placed["order"] == {**placed["order"], "symbol": "HPG", "side": "buy", "price": 27.05, "quantity": 200}
    assert fake.posted()[-1][2]["price"] == 27050 and fake.posted()[-1][2]["loanPackageId"] == 8386
    oid = placed["order"]["id"]

    book = c.get("/api/broker/dnse/orders").json()
    assert [o["id"] for o in book["orders"]] == [oid] and book["orders"][0]["open"] is True

    r = c.put(f"/api/broker/dnse/orders/{oid}", json={"price": 27.1, "quantity": 300, "confirm": True})
    assert r.status_code == 200 and r.json()["order"]["price"] == 27.1
    r = c.post(f"/api/broker/dnse/orders/{oid}/cancel", json={"confirm": True})
    assert r.status_code == 200 and r.json()["order"]["status"] == "Canceled"
    r = c.post(f"/api/broker/dnse/orders/{oid}/cancel", json={"confirm": True})        # đã hủy thì không hủy lại
    assert r.status_code == 409 and r.json()["code"] == "dnse_order_closed"

    log = c.get("/api/broker/dnse/orders").json()["log"]
    assert [(e["action"], e["result"]) for e in log] == [("cancel", "ok"), ("replace", "ok"), ("place", "ok")]
    assert all(e["sandbox"] for e in log)
    for secret in (OTP, TOKEN, SECRET):                                               # không ghi log mã OTP, token, secret
        assert secret not in caplog.text


def test_lenh_sai_bi_chan_khong_gui(tmp_path, db_url, monkeypatch):
    c, _, fake = app_client(tmp_path, db_url, monkeypatch)
    c.post("/api/broker/dnse/trading-token", json={"otp_type": "smart", "passcode": OTP, "confirm": True})
    r = c.post("/api/broker/dnse/orders", json={**ORDER, "quantity": 150, "confirm": True})
    assert r.status_code == 400 and r.json()["code"] == "dnse_order_blocked" and "bội số của 100" in r.json()["detail"]
    fake.qmax_buy = 100
    r = c.post("/api/broker/dnse/orders", json={**ORDER, "confirm": True})
    assert r.status_code == 400 and "Vượt khối lượng mua tối đa (100 cổ phiếu)" in r.json()["detail"]
    assert fake.posted() == []
    log = c.get("/api/broker/dnse/orders").json()["log"]
    assert [(e["action"], e["result"]) for e in log] == [("place", "error"), ("place", "error")]


def test_dnse_tu_choi_token_thi_xin_otp_lai(tmp_path, db_url, monkeypatch):
    c, _, fake = app_client(tmp_path, db_url, monkeypatch)
    c.post("/api/broker/dnse/trading-token", json={"otp_type": "email", "passcode": OTP, "confirm": True})
    fake.reject_token = True
    r = c.post("/api/broker/dnse/orders", json={**ORDER, "confirm": True})
    assert r.status_code == 409 and r.json()["code"] == "dnse_otp_required"
    assert c.get("/api/broker/dnse/trading").json()["token_expires"] is None            # token đã bị xóa
    assert c.get("/api/broker/dnse/orders").json()["log"][0]["result"] == "error"


def test_chi_admin_dat_lenh(tmp_path, db_url, monkeypatch):
    c, mailer, fake = app_client(tmp_path, db_url, monkeypatch)
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    agree(c)
    assert c.get("/api/broker/dnse/trading").json()["enabled"] is False
    r = c.post("/api/broker/dnse/orders/check", json=ORDER)
    assert r.status_code == 403 and r.json()["code"] == "admin_required"
    assert c.get("/api/broker/dnse/orders").status_code == 403
    assert fake.posted() == []


def test_so_lenh_nhac_lenh_khop_chua_dong_bo(tmp_path, db_url, monkeypatch):
    """#74: lệnh có phần khớp chưa đồng bộ thì `unsynced` > 0; đồng bộ rồi thì về 0, khớp thêm chỉ đếm phần mới."""
    from wyckoff.db import open_database
    from tests.test_auth import USER

    c, _, fake = app_client(tmp_path, db_url, monkeypatch)
    base = {"symbol": "HPG", "orderType": "LO", "price": 27000, "quantity": 500, "canceledQuantity": 0, "accountNo": "0001"}
    fake.orders = [
        {**base, "id": 901, "side": "NB", "orderStatus": "Filled", "fillQuantity": 500, "leaveQuantity": 0,
         "createdDate": "2026-11-20T02:30:00Z"},
        {**base, "id": 902, "side": "NS", "orderStatus": "New", "fillQuantity": 0, "leaveQuantity": 500,
         "createdDate": "2026-11-20T02:31:00Z"},
    ]
    book = c.get("/api/broker/dnse/orders").json()
    assert {o["id"]: o["unsynced"] for o in book["orders"]} == {"901": 500, "902": 0}
    assert book["unsynced_count"] == 1

    store = BrokerStore(open_database(db_url), USER, SecretStore(open_database(db_url), USER, Keyring.from_values(new_key())))
    store.record_fills([("901", "HPG", "buy", 500, 1)], "2026-11-20T10:00:00+07:00")
    book = c.get("/api/broker/dnse/orders").json()
    assert book["unsynced_count"] == 0 and book["orders"][-1]["unsynced"] == 0

    fake.orders[1].update(orderStatus="PartiallyFilled", fillQuantity=200, leaveQuantity=300)
    store.record_fills([("902", "HPG", "close", 100, 2)], "2026-11-20T10:05:00+07:00")
    book = c.get("/api/broker/dnse/orders").json()
    assert {o["id"]: o["unsynced"] for o in book["orders"]} == {"901": 0, "902": 100}
    assert book["unsynced_count"] == 1
    assert store.for_user("nguoi-khac").used_fills() == {}
