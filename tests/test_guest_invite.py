"""Mã mời qua email và gói khách mời (#59): xin mã, admin duyệt hoặc từ chối, mã gắn email, 7 ngày khách mời
khi kích hoạt, ẩn khỏi bảng giá, quyền đầy đủ trừ Quản trị. Từ #98 mã không nhập lúc đăng ký mà dán ở trang Kích hoạt
sau khi xác minh email. Email gửi qua FakeMailer, không gọi mạng."""
from __future__ import annotations

import re
from datetime import date, timedelta

from fastapi.testclient import TestClient

from tests.test_accounts import PW, VERSIONS, make, signup, token_from
from tests.test_auth import HASH, USER, agree, login
from wyckoff.billing import GUEST_PLAN_ID, load_guest_plan, load_plans
from wyckoff.db import Database
from wyckoff.web import auth as auth_mod
from wyckoff.web.auth import Auth

CONFIRM = {"confirm": True}


def ask_code(c: TestClient, email: str):
    return c.post("/api/auth/invite-request", json={"email": email, **CONFIRM})


def as_admin(c: TestClient) -> None:
    c.post("/api/auth/logout")
    assert login(c).status_code == 200
    agree(c)


def pending_id(c: TestClient, email: str) -> int:
    reqs = c.get("/api/admin").json()["invite_requests"]
    return next(r["id"] for r in reqs if r["email"] == email and r["status"] == "pending")


def verify_then(c: TestClient, mailer, email: str, code: str):
    """#98: đăng ký, mở link xác minh (về bước nhập mã mời), rồi nhập `code` ở trang Kích hoạt. Trả phản hồi kích hoạt."""
    assert signup(c, email, "").status_code == 202
    r = c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    assert r.status_code == 200 and r.json()["activation_required"] is True
    return c.post("/api/auth/activate", json={"code": code})


def code_in(mail: tuple[str, str, str]) -> str:
    return re.search(r"Mã mời: (WYK-[0-9A-Z]{4}-[0-9A-Z]{4})", mail[2]).group(1)


def approved_code(c: TestClient, mailer, email: str) -> str:
    """Người dùng xin mã, admin duyệt; trả mã trong email. Sau hàm này client đã đăng xuất."""
    assert ask_code(c, email).status_code == 202
    as_admin(c)
    r = c.post(f"/api/admin/invite-requests/{pending_id(c, email)}/approve", json=CONFIRM)
    assert r.status_code == 200 and r.json()["status"] == "approved"
    c.post("/api/auth/logout")
    to, subject, _ = mailer.sent[-1]
    assert to == email and "Mã mời" in subject
    return code_in(mailer.sent[-1])


# ------------------------------------------------------------------ xin mã và duyệt

def test_xin_ma_cho_admin_duyet_roi_moi_gui_email(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    r = ask_code(c, "Lan@ViDu.vn")
    assert r.status_code == 202 and r.json() == {"sent": True}
    assert ask_code(c, "lan@vidu.vn").json() == {"sent": True}       # xin lại khi đang chờ: vẫn một yêu cầu
    assert mailer.sent == []                                          # chưa duyệt thì chưa gửi gì
    as_admin(c)
    data = c.get("/api/admin").json()
    assert [r["email"] for r in data["invite_requests"]] == ["lan@vidu.vn"]
    assert data["invite_requests"][0]["status"] == "pending" and "code" not in data["invite_requests"][0]
    assert data["guest"] == {"name": "Khách mời", "days": 7, "code_hours": 48}
    rid = pending_id(c, "lan@vidu.vn")
    assert c.post(f"/api/admin/invite-requests/{rid}/approve", json={}).status_code == 422   # cần {confirm: true}
    assert c.post(f"/api/admin/invite-requests/{rid}/approve", json=CONFIRM).status_code == 200
    assert c.post(f"/api/admin/invite-requests/{rid}/approve", json=CONFIRM).status_code == 409   # đã xử lý
    assert c.post("/api/admin/invite-requests/999999/approve", json=CONFIRM).status_code == 404
    to, _, body = mailer.sent[-1]
    assert to == "lan@vidu.vn" and "/dang-ky?invite=WYK-" in body and "7 ngày" in body
    log = c.get("/api/admin").json()["log"][0]
    assert log["action"] == "invite_approve" and log["target"] == "lan@vidu.vn" and log["detail"] == {"guest_days": 7}


def test_tu_choi_khong_gui_gi_xin_lai_cung_khong(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    ask_code(c, "lan@vidu.vn")
    as_admin(c)
    rid = pending_id(c, "lan@vidu.vn")
    r = c.post(f"/api/admin/invite-requests/{rid}/reject", json=CONFIRM)
    assert r.status_code == 200 and r.json()["status"] == "rejected" and r.json()["actor"] == USER
    assert c.get("/api/admin").json()["log"][0]["action"] == "invite_reject"
    c.post("/api/auth/logout")
    assert ask_code(c, "lan@vidu.vn").json() == {"sent": True}         # trả như mọi lần, không lộ đã bị từ chối
    assert mailer.sent == []
    as_admin(c)
    assert [r["status"] for r in c.get("/api/admin").json()["invite_requests"]] == ["rejected"]


def test_email_da_co_tai_khoan_nhan_thu_bao_khong_tao_yeu_cau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    code = approved_code(c, mailer, "lan@vidu.vn")
    assert signup(c, "lan@vidu.vn", code).status_code == 202
    n = len(mailer.sent)
    assert ask_code(c, "lan@vidu.vn").json() == {"sent": True}
    assert len(mailer.sent) == n + 1 and "đã có tài khoản" in mailer.sent[-1][1]
    as_admin(c)
    assert all(r["status"] != "pending" for r in c.get("/api/admin").json()["invite_requests"])


def test_chi_admin_duyet_duoc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    ask_code(c, "khach@vidu.vn")
    code = approved_code(c, mailer, "lan@vidu.vn")
    assert verify_then(c, mailer, "lan@vidu.vn", code).status_code == 200
    agree(c)
    for action in ("approve", "reject"):
        r = c.post(f"/api/admin/invite-requests/1/{action}", json=CONFIRM)
        assert r.status_code == 403 and r.json()["code"] == "admin_required"
    c.post("/api/auth/logout")
    assert c.post("/api/admin/invite-requests/1/approve", json=CONFIRM).status_code == 401


def test_xin_ma_kiem_tra_dau_vao_che_do_va_gioi_han(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.post("/api/auth/invite-request", json={"email": "lan@vidu.vn"}).status_code == 422   # thiếu confirm
    assert ask_code(c, "khong-phai-email").status_code == 422
    for i in range(4):                                                   # lần email sai ở trên cũng tính
        assert ask_code(c, f"u{i}@vidu.vn").status_code == 202
    r = ask_code(c, "u9@vidu.vn")
    assert r.status_code == 429 and "Retry-After" in r.headers                     # 5 lần mỗi IP trong 1 giờ
    c_open, _ = make(tmp_path / "open", db_url, signup_mode="open")
    assert ask_code(c_open, "lan@vidu.vn").status_code == 403


def test_ma_gan_email_chi_dung_cho_dung_email(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    code = approved_code(c, mailer, "lan@vidu.vn")
    assert verify_then(c, mailer, "khac@vidu.vn", code).json()["code"] == "invite_invalid"
    c.cookies.clear()
    assert verify_then(c, mailer, "LAN@vidu.vn", code.lower()).status_code == 200


def test_ma_het_han_xin_lai_thanh_yeu_cau_moi(db):
    now = [1_800_000_000.0]
    a = Auth(USER, HASH, db, hash_cost=2 ** 4, now=lambda: now[0])
    assert a.request_invite("lan@vidu.vn") == "created"
    assert a.request_invite("lan@vidu.vn") == "pending"
    rid = a.invite_requests()[0].id
    req, code = a.decide_invite_request(rid, True, USER, guest_days=7)
    assert code and req.status == "approved" and req.code
    assert a.request_invite("lan@vidu.vn") == "approved"                 # mã còn hạn: không tạo yêu cầu mới
    inv = next(i for i in a.invites() if i.email == "lan@vidu.vn")
    assert inv.guest_days == 7 and inv.max_uses == 1
    now[0] += auth_mod.REQUEST_INVITE_HOURS * 3600 + 1
    assert a.request_invite("lan@vidu.vn") == "created"                  # hết hạn: chờ duyệt lại
    assert a.invite_requests()[0].status == "pending" and a.invite_requests()[0].code is None


# ------------------------------------------------------------------ gói khách mời

def test_dang_ky_bang_ma_duoc_khach_moi_7_ngay_quyen_day_du_tru_quan_tri(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    code = approved_code(c, mailer, "lan@vidu.vn")
    assert signup(c, "lan@vidu.vn", "").status_code == 202
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])}).json()["activation_required"]
    assert c.app.state.billing.periods("lan@vidu.vn") == []               # chưa kích hoạt: chưa cộng
    assert c.post("/api/auth/activate", json={"code": code}).status_code == 200
    agree(c)
    sub = c.get("/api/subscription").json()
    assert sub["plan_id"] == GUEST_PLAN_ID and sub["plan_name"] == "Khách mời" and sub["days_left"] == 7
    features = sub["access"]["features"]
    assert sub["access"]["tier"] == "guest" and features.pop("broker") is False   # Kết nối DNSE tạm chỉ admin (28/11/2026)
    assert all(features.values())
    assert sub["access"]["course_chapters"] is None
    assert c.app.state.billing.periods("lan@vidu.vn")[0].source == "guest"
    assert GUEST_PLAN_ID not in [p["id"] for p in c.get("/api/plans").json()]   # không có trong bảng giá
    assert GUEST_PLAN_ID not in [p["id"] for p in c.get("/api/billing").json()["plans"]]
    assert c.get("/api/filters").status_code == 200                       # Lọc cổ phiếu cần gói: mở
    assert c.get("/api/usage").json()["day"]["limit"] == 20
    r = c.get("/api/admin")
    assert r.status_code == 403 and r.json()["code"] == "admin_required"


def test_khach_moi_chi_cong_mot_lan(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    code = approved_code(c, mailer, "lan@vidu.vn")
    verify_then(c, mailer, "lan@vidu.vn", code)
    c.post("/api/auth/logout")
    c.post("/api/auth/forgot", json={"email": "lan@vidu.vn"})
    r = c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": PW + "-moi"})
    assert r.status_code == 200
    assert len(c.app.state.billing.periods("lan@vidu.vn")) == 1


def test_dat_lai_mat_khau_truoc_khi_xac_minh_roi_kich_hoat_cung_cong_khach_moi(tmp_path, db_url):
    """Link đặt lại mật khẩu chứng minh email như link xác minh; #98: sau đó vẫn phải nhập mã mời."""
    c, mailer = make(tmp_path, db_url)
    code = approved_code(c, mailer, "lan@vidu.vn")
    signup(c, "lan@vidu.vn", "")
    c.post("/api/auth/forgot", json={"email": "lan@vidu.vn"})
    r = c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": PW})
    assert r.status_code == 200 and r.json()["activation_required"] is True
    assert c.post("/api/auth/activate", json={"code": code}).status_code == 200
    assert c.app.state.billing.subscription("lan@vidu.vn")["plan_id"] == GUEST_PLAN_ID


def test_ma_admin_tao_tay_khong_kem_khach_moi_khi_guest_days_0(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    verify_then(c, mailer, "lan@vidu.vn", c.app.state.auth.create_invite())
    assert c.app.state.billing.periods("lan@vidu.vn") == []
    c.cookies.clear()
    verify_then(c, mailer, "minh@vidu.vn", c.app.state.auth.create_invite(guest_days=3))
    sub = c.app.state.billing.subscription("minh@vidu.vn")
    assert sub["plan_id"] == GUEST_PLAN_ID and sub["days_left"] == 3


def test_het_han_ve_mien_phi_mua_goi_noi_tiep(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    verify_then(c, mailer, "lan@vidu.vn", c.app.state.auth.create_invite(guest_days=7))
    billing = c.app.state.billing
    end = date.fromisoformat(billing.subscription("lan@vidu.vn")["end"])
    month = next(p for p in load_plans() if p.id == "month")
    period = billing.grant("lan@vidu.vn", month)
    assert date.fromisoformat(period.start) == end + timedelta(days=1)   # nối tiếp sau ngày hết hạn khách mời
    access = c.app.state.access
    assert access.tier("lan@vidu.vn").id == "guest"
    real_now = billing.now
    billing.now = lambda: real_now() + timedelta(days=8)
    try:
        assert access.tier("lan@vidu.vn").id == "paid"
        billing.now = lambda: real_now() + timedelta(days=60)
        assert access.tier("lan@vidu.vn").id == "free"                    # hết hạn: về miễn phí, không xóa dữ liệu
    finally:
        billing.now = real_now


def test_goi_khach_moi_trong_plans_yaml(tmp_path):
    guest = load_guest_plan()
    assert guest is not None and guest.days == 7 and guest.tier == "guest" and guest.price == 0
    assert GUEST_PLAN_ID not in [p.id for p in load_plans(include_disabled=True)]
    p = tmp_path / "plans.yaml"
    p.write_text("plans:\n  - {id: month, name: Tháng, days: 30, price: 1}\n", encoding="utf-8")
    assert load_guest_plan(p) is None


# ------------------------------------------------------------------ migration

def test_migration_giu_ma_moi_va_tai_khoan_cu(db_url):
    old = Database(db_url)
    old.migrate("auth", auth_mod.MIGRATIONS[:4])                         # schema trước #59
    with old.connect(write=True) as c:
        c.execute("INSERT INTO invites (code, max_uses, created) VALUES ('WYKABCDEFGH', 1, '2026-11-01T00:00:00+00:00')")
        c.execute("INSERT INTO accounts (login, email, password_hash, role, status, created) "
                  "VALUES ('cu@vidu.vn', 'cu@vidu.vn', 'x', 'user', 'active', '2026-11-01T00:00:00+00:00')")
    old.close()
    new = Database(db_url)
    a = Auth(USER, HASH, new, hash_cost=2 ** 4)
    inv = next(i for i in a.invites() if i.code == "WYKABCDEFGH")
    assert inv.guest_days == 0 and inv.email is None and inv.used == 0
    cu = a.account_by_login("cu@vidu.vn")
    assert cu is not None and cu.status == "active"
    assert a.claim_guest_days(cu) == 0
    assert a.invite_requests() == []
    new.close()


def test_dang_ky_khong_can_ma_van_dung_duoc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, signup_mode="open")
    body = {"email": "lan@vidu.vn", "password": PW, "invite": "", "versions": VERSIONS, "confirm": True}
    assert c.post("/api/auth/signup", json=body).status_code == 202
    c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    assert c.app.state.billing.periods("lan@vidu.vn") == []
