"""Trang quản trị (#42): chỉ admin, danh sách người dùng, doanh thu tách cổng giả lập, khóa, mở khóa, gia hạn, nhật ký."""
from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from tests.test_accounts import make, new_user
from tests.test_auth import agree, login
from tests.test_llm_usage import PRICES, used
from wyckoff.admin import AdminStore, _months_back
from wyckoff.billing import BillingStore, Plan
from wyckoff.llm_usage import UsageStore
from wyckoff.web.auth import Auth, hash_password

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
CONFIRM = {"confirm": True}


def admin_client(tmp_path, db_url):
    """Client đăng nhập bằng admin; có sẵn một người dùng thường lan@vidu.vn (đã đăng xuất)."""
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.post("/api/auth/logout")
    assert login(c).status_code == 200
    agree(c)
    return c, mailer


def test_nguoi_dung_thuong_khong_vao_duoc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    for r in (c.get("/api/admin"), c.get("/api/admin/users/lan@vidu.vn"),
              c.post("/api/admin/users/trung/lock", json=CONFIRM),
              c.post("/api/admin/users/lan@vidu.vn/grant", json={"plan_id": "month", **CONFIRM})):
        assert r.status_code == 403 and r.json()["code"] == "admin_required"


def test_admin_xem_tong_quan_va_nguoi_dung(tmp_path, db_url):
    c, _ = admin_client(tmp_path, db_url)
    data = c.get("/api/admin").json()
    users = {u["login"]: u for u in data["users"]}
    assert set(users) == {"trung", "lan@vidu.vn"}
    lan = users["lan@vidu.vn"]
    assert lan["status"] == "active" and lan["verified"] and lan["last_login"] and lan["plan"]["status"] == "none"
    assert lan["last_login"].endswith("+07:00")                     # giờ Việt Nam
    o = data["overview"]
    assert o["accounts"] == 2 and o["active"] == 2 and o["with_plan"] == 0 and o["revenue_month"] == 0
    assert data["log"] == [] and [p["id"] for p in data["plans"]] == ["day", "month", "year"]
    assert len(data["revenue"]["months"]) == 12
    # Không trả dữ liệu riêng: mật khẩu, danh mục
    assert "password_hash" not in lan and "holdings" not in data


def test_khoa_dang_xuat_ngay_mo_khoa_va_nhat_ky(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")                               # c đang là phiên của lan
    agree(c)
    admin = make(tmp_path, db_url)[0]
    assert login(admin).status_code == 200
    agree(admin)
    assert admin.post("/api/admin/users/lan@vidu.vn/lock", json={}).status_code == 422   # thiếu confirm
    r = admin.post("/api/admin/users/lan@vidu.vn/lock", json=CONFIRM)
    assert r.status_code == 200 and r.json()["status"] == "locked"
    assert c.get("/api/portfolio").status_code == 401                # phiên của lan hết hiệu lực
    assert login(c, "lan@vidu.vn", "mat-khau-cua-lan").status_code == 401
    assert admin.post("/api/admin/users/trung/lock", json=CONFIRM).status_code == 422     # không tự khóa
    assert admin.post("/api/admin/users/khong-co@vidu.vn/lock", json=CONFIRM).status_code == 404
    r = admin.post("/api/admin/users/lan@vidu.vn/unlock", json=CONFIRM)
    assert r.json()["status"] == "active"
    assert login(c, "lan@vidu.vn", "mat-khau-cua-lan").status_code == 200
    log = admin.get("/api/admin").json()["log"]
    assert [(e["actor"], e["action"], e["target"]) for e in log] == [("trung", "unlock", "lan@vidu.vn"), ("trung", "lock", "lan@vidu.vn")]


def test_khong_khoa_duoc_admin_khac(db):
    auth = Auth("trung", hash_password("mat-khau-thu-nghiem", n=2 ** 4), db, hash_cost=2 ** 4)
    try:
        auth.set_locked("trung", True)
    except ValueError as exc:
        assert "admin" in str(exc)
    else:
        raise AssertionError("phải từ chối khóa admin")
    assert auth.set_locked("khong-co", True) is None


def test_mo_khoa_tai_khoan_chua_xac_minh_ve_pending(db):
    auth = Auth("trung", hash_password("mat-khau-thu-nghiem", n=2 ** 4), db, hash_cost=2 ** 4)
    code = auth.create_invite()
    account, _ = auth.signup("lan@vidu.vn", "mat-khau-cua-lan", code)
    assert auth.set_locked(account.login, True).status == "locked"
    assert auth.set_locked(account.login, False).status == "pending"


def test_gia_han_bang_tay_va_chi_tiet(tmp_path, db_url):
    c, _ = admin_client(tmp_path, db_url)
    assert c.post("/api/admin/users/lan@vidu.vn/grant", json={"plan_id": "khong-co", **CONFIRM}).status_code == 422
    r = c.post("/api/admin/users/lan@vidu.vn/grant", json={"plan_id": "month", "days": 7, **CONFIRM})
    assert r.status_code == 200 and r.json()["subscription"]["days_left"] == 7
    c.post("/api/admin/users/lan@vidu.vn/grant", json={"plan_id": "month", **CONFIRM})
    d = c.get("/api/admin/users/lan@vidu.vn").json()
    assert d["subscription"]["days_left"] == 37 and len(d["periods"]) == 2 and d["periods"][0]["source"] == "manual"
    assert d["quota"]["tier"] == "paid" and d["orders"] == []
    data = c.get("/api/admin").json()
    assert data["overview"]["with_plan"] == 1
    assert data["log"][0]["detail"]["days"] == 30 and data["log"][1]["detail"]["days"] == 7


def test_doanh_thu_tach_cong_gia_lap_va_luot_dung(db):
    clock = lambda: datetime(2026, 11, 13, 10, 0, tzinfo=TZ)   # noqa: E731
    billing = BillingStore(db, now=clock)
    month = Plan("month", "Gói tháng", 30, 199000)
    year = Plan("year", "Gói năm", 365, 1990000)
    for user, plan, gw in (("lan", month, "sandbox"), ("minh", year, "payos"), ("minh", month, "payos")):
        order = billing.create_order(user, plan, gw)
        assert billing.apply_payment(gw, order.code, order.amount, "ref") == "credited"
    usage = UsageStore(db, clock, PRICES)
    usage.finish_ask(usage.reserve_ask("lan", None), "fake-model", used(), "llm")
    store = AdminStore(db, clock)
    rev = store.revenue()
    nov = rev["months"][0]
    assert nov["month"] == "2026-11" and nov["amount"] == 2189000 and nov["orders"] == 2
    assert nov["sandbox_amount"] == 199000 and nov["sandbox_orders"] == 1
    assert {g["gateway"]: g["sandbox"] for g in rev["gateways"]} == {"payos": False, "sandbox": True}
    assert rev["plans"][0]["plan_name"] == "Gói năm"
    o = store.overview(store.users(), rev)
    assert o["revenue_month"] == 2189000 and o["sandbox_month"] == 199000 and o["revenue_last_month"] == 0
    assert o["llm_cost_today_usd"] > 0


def test_cac_thang_gan_nhat():
    from datetime import date
    assert _months_back(date(2026, 1, 31), 3) == ["2026-01", "2025-12", "2025-11"]
