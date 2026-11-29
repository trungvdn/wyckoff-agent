"""Gói đăng ký (#35): cộng hạn, đơn, thông báo thanh toán có chữ ký, phiếu thu và API. Không gọi mạng."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from wyckoff.billing import BillingError, BillingStore, Period, Plan, load_plans, new_end, plan_rows, subscription_view
from wyckoff.payments import (GatewayConfigError, InvalidSignature, PayOSGateway, SandboxGateway, hmac_hex,
                              make_gateway, payos_signature_data)
from wyckoff.web.app import Settings, create_app

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
MONTH = Plan("month", "Gói tháng", 30, 199_000)
DAY = Plan("day", "Gói ngày", 1, 15_000)
YEAR = Plan("year", "Gói năm", 365, 1_990_000)


class Clock:
    def __init__(self, t: datetime) -> None:
        self.t = t

    def __call__(self) -> datetime:
        return self.t


@pytest.fixture
def clock() -> Clock:
    return Clock(datetime(2026, 11, 12, 14, 5, tzinfo=TZ))


@pytest.fixture
def store(db, clock) -> BillingStore:
    return BillingStore(db, now=clock)


def pay(store: BillingStore, gw: SandboxGateway, order, **kw) -> str:
    notice = gw.parse_webhook(gw.paid_notice(order, **kw))
    assert notice is not None
    return store.apply_payment(gw.name, notice.order_code, notice.amount, notice.reference)


# ------------------------------------------------------------------ quy tắc hạn dùng

def test_new_end_cong_don_khi_con_han_va_tinh_tu_ngay_tra_khi_het_han():
    assert new_end(date(2026, 11, 27), date(2026, 11, 12), 30) == (date(2026, 11, 28), date(2026, 12, 27))
    assert new_end(date(2026, 11, 12), date(2026, 11, 12), 1) == (date(2026, 11, 13), date(2026, 11, 13))   # hết hạn cuối hôm nay vẫn là còn hạn
    assert new_end(date(2026, 11, 1), date(2026, 11, 12), 1) == (date(2026, 11, 12), date(2026, 11, 12))
    assert new_end(None, date(2026, 11, 12), 30) == (date(2026, 11, 12), date(2026, 12, 11))


def test_subscription_view_trang_thai_va_so_ngay_con_lai():
    today = date(2026, 11, 12)
    assert subscription_view([], today)["status"] == "none"
    p = lambda i, s, e: Period(i, "u", "month", "Gói tháng", s, e, "payment")
    v = subscription_view([p(1, "2026-10-28", "2026-11-26")], today)
    assert v["status"] == "active" and v["days_left"] == 15 and v["total_days"] == 30
    assert subscription_view([p(1, "2026-10-16", "2026-11-14")], today)["status"] == "expiring"   # còn 3 ngày
    v = subscription_view([p(1, "2026-10-01", "2026-11-11")], today)
    assert v["status"] == "expired" and v["days_left"] == 0
    # Hai lần gia hạn nối liền: ngày bắt đầu là của lần đầu, gói hiện tại là lần đang chạy
    v = subscription_view([p(1, "2026-10-28", "2026-11-26"), Period(2, "u", "year", "Gói năm", "2026-11-27", "2027-11-26", "payment")], today)
    assert (v["start"], v["end"], v["plan_name"]) == ("2026-10-28", "2027-11-26", "Gói tháng")


def test_plan_rows_gia_moi_ngay_tiet_kiem_va_han_moi():
    rows = {r["id"]: r for r in plan_rows([DAY, MONTH, YEAR], date(2026, 11, 26), date(2026, 11, 12))}
    assert rows["month"]["per_day"] == 6633 and rows["month"]["savings_pct"] is None
    assert rows["year"]["savings_pct"] == 17 and rows["year"]["per_day"] == 5452
    assert rows["day"]["savings_pct"] is None
    assert rows["month"]["new_start"] == "2026-11-27" and rows["month"]["new_end"] == "2026-12-26"


def test_load_plans_mac_dinh_va_loi_cau_hinh(tmp_path):
    plans = load_plans()
    assert [p.id for p in plans] == ["month", "year"]                       # gói ngày ngừng bán (enabled: false)
    assert [p.id for p in load_plans(include_disabled=True)] == ["day", "month", "year"]
    # Nhãn và quyền lợi thêm chỉ để hiển thị trên thẻ chọn gói, đi kèm dòng của plan_rows
    by_id = {p.id: p for p in plans}
    assert by_id["month"].badge == "Phổ biến nhất" and by_id["year"].badge is None
    assert by_id["year"].perks and by_id["month"].perks == ()
    row = {r["id"]: r for r in plan_rows(plans, None, date(2026, 11, 29))}["year"]
    assert row["badge"] is None and list(row["perks"]) == list(by_id["year"].perks)
    bad = tmp_path / "plans.yaml"
    bad.write_text("plans:\n  - {id: a, name: A, days: 1, price: 10, perks: abc}\n", encoding="utf-8")
    with pytest.raises(BillingError):
        load_plans(bad)
    bad.write_text("plans:\n  - {id: a, name: A, days: 0, price: 10}\n", encoding="utf-8")
    with pytest.raises(BillingError):
        load_plans(bad)
    bad.write_text("plans:\n  - {id: a, name: A, days: 1, price: 10, enabled: false}\n", encoding="utf-8")
    with pytest.raises(BillingError, match="chưa có gói"):
        load_plans(bad)


# ------------------------------------------------------------------ đơn và thanh toán

def test_thanh_toan_cong_han_tao_phieu_thu_va_khong_cong_lap(store, clock):
    gw = SandboxGateway()
    order = store.create_order("admin", MONTH, gw.name)
    assert order.status == "pending" and order.code == 202611120001 and order.display_code == "DH-20261112-0001"
    assert order.transfer_note == "DH202611120001" and order.amount == 199_000
    assert pay(store, gw, order) == "credited"
    assert pay(store, gw, order) == "duplicate"           # cổng gửi lại thông báo
    periods = store.periods("admin")
    assert len(periods) == 1 and (periods[0].start, periods[0].end) == ("2026-11-12", "2026-12-11")
    paid = store.order("admin", order.id)
    assert paid.status == "paid" and paid.invoice_id is not None
    inv = store.invoice("admin", paid.invoice_id)
    assert inv.number == "HD-2026-000001" and inv.amount == 199_000 and inv.end == "2026-12-11"
    assert store.invoice("nguoi-khac", paid.invoice_id) is None
    assert store.has_active_plan("admin")
    # Gia hạn khi còn hạn: nối tiếp ngày hết hạn
    order2 = store.create_order("admin", MONTH, gw.name)
    assert order2.code == 202611120002
    assert pay(store, gw, order2) == "credited"
    assert store.subscription("admin")["end"] == "2027-01-10"
    assert store.invoice("admin", store.order("admin", order2.id).invoice_id).number == "HD-2026-000002"


def test_sai_so_tien_hoac_don_la_khong_cong_han(store):
    gw = SandboxGateway()
    order = store.create_order("admin", MONTH, gw.name)
    assert pay(store, gw, order, amount=19_900) == "amount_mismatch"
    assert store.periods("admin") == [] and store.order("admin", order.id).status == "pending"
    assert store.apply_payment(gw.name, 123, 199_000, None) == "unknown_order"
    assert store.apply_payment("payos", order.code, 199_000, None) == "wrong_gateway"
    assert not store.has_active_plan("admin")


def test_don_het_han_qr_va_don_moi_huy_don_cu(store, clock):
    gw = SandboxGateway()
    first = store.create_order("admin", MONTH, gw.name)
    second = store.create_order("admin", DAY, gw.name)
    assert store.order("admin", first.id).status == "canceled"
    clock.t += timedelta(minutes=16)
    assert store.order("admin", second.id).status == "expired"
    assert not store.cancel_order("admin", second.id)
    # Tiền vẫn về đúng số sau khi QR hết hạn: người dùng đã trả nên vẫn cộng hạn
    assert pay(store, gw, second) == "credited"
    assert store.subscription("admin")["end"] == "2026-11-12"


def test_huy_don_chi_cua_chinh_nguoi_do(store):
    order = store.create_order("admin", MONTH, "sandbox")
    assert store.order("khach", order.id) is None
    assert not store.cancel_order("khach", order.id)
    assert store.cancel_order("admin", order.id)


def test_cong_han_bang_tay(store):
    store.grant("admin", MONTH)
    p = store.grant("admin", DAY, days=7)
    assert (p.start, p.end, p.source) == ("2026-12-12", "2026-12-18", "manual")


# ------------------------------------------------------------------ chữ ký

def test_chu_ky_webhook_sai_bi_tu_choi():
    gw = SandboxGateway()
    store_order = type("O", (), {"code": 1, "amount": 10, "transfer_note": "DH1", "id": 1})()
    body = gw.paid_notice(store_order)
    body["data"]["amount"] = 1_000_000
    with pytest.raises(InvalidSignature):
        gw.parse_webhook(body)
    with pytest.raises(InvalidSignature):
        SandboxGateway().parse_webhook(gw.paid_notice(store_order))   # khóa khác
    with pytest.raises(InvalidSignature):
        gw.parse_webhook({"data": {}})


def test_payos_chuoi_ky_va_giao_dich_khong_thanh_cong():
    data = {"orderCode": 123, "amount": 3000, "description": "VQRIO123", "reference": None, "ok": True, "list": [1]}
    assert payos_signature_data(data) == "amount=3000&description=VQRIO123&list=[1]&ok=true&orderCode=123&reference="
    gw = PayOSGateway("client", "api", "checksum")
    data = {"orderCode": 123, "amount": 3000, "code": "01", "desc": "fail"}
    assert gw.parse_webhook({"success": False, "data": data, "signature": hmac_hex("checksum", payos_signature_data(data))}) is None


def test_payos_than_yeu_cau_tao_link_co_chu_ky(store):
    order = store.create_order("admin", MONTH, "payos")
    body = PayOSGateway("client", "api", "checksum").request_body(order, "https://vd.vn/goi-dang-ky")
    signed = (f"amount=199000&cancelUrl=https://vd.vn/goi-dang-ky&description=DH{order.code}"
              f"&orderCode={order.code}&returnUrl=https://vd.vn/goi-dang-ky")
    assert body["signature"] == hmac_hex("checksum", signed) and body["description"] == order.transfer_note
    assert len(body["description"]) <= 25


def test_cong_that_mac_dinh_tat():
    assert make_gateway("sandbox").sandbox
    keys = ("client", "api", "checksum")
    with pytest.raises(GatewayConfigError, match="WYCKOFF_PAYMENTS_LIVE"):
        make_gateway("payos", payos=keys)   # đủ khóa nhưng chưa có cờ xác nhận
    with pytest.raises(GatewayConfigError, match="WYCKOFF_PAYOS"):
        make_gateway("payos", live=True)    # có cờ nhưng thiếu khóa
    with pytest.raises(GatewayConfigError):
        make_gateway("momo")
    gw = make_gateway("payos", live=True, payos=keys)
    assert isinstance(gw, PayOSGateway) and not gw.sandbox


def test_payos_webhook_ky_dung_cong_don_khop_tien(store):
    gw = PayOSGateway("client", "api", "checksum")
    order = store.create_order("admin", MONTH, "payos")
    data = {"orderCode": order.code, "amount": order.amount, "code": "00", "desc": "success", "reference": "FT1"}
    notice = gw.parse_webhook({"success": True, "data": data, "signature": hmac_hex("checksum", payos_signature_data(data))})
    assert notice is not None
    assert store.apply_payment("payos", notice.order_code, notice.amount, notice.reference) == "credited"
    assert store.apply_payment("payos", notice.order_code, notice.amount, notice.reference) == "duplicate"
    with pytest.raises(InvalidSignature):   # ký bằng khóa khác
        gw.parse_webhook({"success": True, "data": data, "signature": hmac_hex("khac", payos_signature_data(data))})


def test_payos_webhook_lech_tien_khong_cong_han(store):
    gw = PayOSGateway("client", "api", "checksum")
    order = store.create_order("admin", MONTH, "payos")
    data = {"orderCode": order.code, "amount": order.amount - 1000, "code": "00", "desc": "success"}
    notice = gw.parse_webhook({"success": True, "data": data, "signature": hmac_hex("checksum", payos_signature_data(data))})
    assert notice is not None
    assert store.apply_payment("payos", notice.order_code, notice.amount, None) == "amount_mismatch"


def test_payos_dang_ky_webhook_gui_dung_khoa(monkeypatch):
    sent = {}

    class Resp:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self): return b'{"code":"00","desc":"success"}'

    def fake_urlopen(req, timeout):
        sent["url"], sent["body"], sent["id"] = req.full_url, req.data, req.get_header("X-client-id")
        return Resp()

    monkeypatch.setattr("wyckoff.payments.urllib.request.urlopen", fake_urlopen)
    PayOSGateway("client", "api", "checksum").confirm_webhook("https://vd.vn/api/payments/webhook")
    assert sent["url"].endswith("/confirm-webhook") and b"https://vd.vn/api/payments/webhook" in sent["body"]
    assert sent["id"] == "client"


# ------------------------------------------------------------------ API

@pytest.fixture
def client(tmp_path, db_url) -> TestClient:
    s = Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=db_url)
    return TestClient(create_app(s))


def test_api_luong_dang_ky_gia_lap(client):
    data = client.get("/api/billing").json()
    assert data["sandbox"] and data["user"] == "local" and data["subscription"]["status"] == "none"
    assert [p["id"] for p in data["plans"]] == ["month", "year"] and data["orders"] == []
    assert client.post("/api/orders", json={"plan_id": "month"}).status_code == 422          # thiếu confirm
    assert client.post("/api/orders", json={"plan_id": "vip", "confirm": True}).status_code == 422
    r = client.post("/api/orders", json={"plan_id": "month", "confirm": True})
    assert r.status_code == 201
    order = r.json()
    assert order["status"] == "pending" and order["qr"].startswith("SANDBOX|") and order["amount"] == 79_000
    assert client.post(f"/api/orders/{order['id']}/simulate-paid", json={}).status_code == 422
    r = client.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True})
    assert r.status_code == 200 and r.json()["status"] == "paid" and r.json()["invoice_id"]
    assert client.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True}).status_code == 409
    sub = client.get("/api/subscription").json()
    assert sub["status"] == "active" and sub["days_left"] == 30
    inv = client.get(f"/api/invoices/{r.json()['invoice_id']}").json()
    assert inv["sandbox"] and inv["order_code"] == order["display_code"]
    assert client.get("/api/invoices/999").status_code == 404
    assert client.get("/api/orders/999").status_code == 404


def test_api_webhook_kiem_chu_ky(client):
    order = client.post("/api/orders", json={"plan_id": "month", "confirm": True}).json()
    gw = client.app.state.gateway
    store = client.app.state.billing
    body = gw.paid_notice(store.order("local", order["id"]))
    forged = {**body, "data": {**body["data"], "amount": 1}}
    assert client.post("/api/payments/webhook", json=forged).status_code == 400
    assert client.post("/api/payments/webhook", content=b"khong-phai-json").status_code == 400
    assert client.post("/api/payments/webhook", json=body).json() == {"success": True}
    assert client.post("/api/payments/webhook", json=body).json() == {"success": True}   # gửi lặp
    assert len(store.periods("local")) == 1
    assert client.post(f"/api/orders/{order['id']}/cancel").status_code == 409


def test_api_huy_don(client):
    order = client.post("/api/orders", json={"plan_id": "month", "confirm": True}).json()
    r = client.post(f"/api/orders/{order['id']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "canceled"
