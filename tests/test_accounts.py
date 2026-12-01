"""Đăng ký tài khoản (#34): mã mời, xác minh email, quên mật khẩu, giới hạn tần suất, tách dữ liệu theo người dùng.
Email gửi qua FakeMailer, không gọi mạng."""
from __future__ import annotations

import json
import re

import pytest
from fastapi.testclient import TestClient

from tests.test_auth import HASH, PASSWORD, USER, agree, login, settings
from wyckoff.billing import load_plans
from wyckoff.legal import load_docs
from wyckoff.db import open_database
from wyckoff.mailer import FakeMailer
from wyckoff.portfolio import Holding, PortfolioStore
from wyckoff.web.app import create_app
from wyckoff.web.auth import Auth, SignupError, hash_password

PW = "mat-khau-cua-lan"
VERSIONS = {d.slug: d.version for d in load_docs().values()}


def make(tmp_path, db_url, **kw):
    mailer = FakeMailer()
    app = create_app(settings(tmp_path, db_url, auth_user=USER, auth_password_hash=HASH, **kw), mailer_override=mailer)
    return TestClient(app), mailer


def invite(c: TestClient, **kw) -> str:
    return c.app.state.auth.create_invite(**kw)


def signup(c: TestClient, email: str, code: str, password: str = PW, **kw):
    body = {"email": email, "password": password, "invite": code, "versions": VERSIONS, "confirm": True, **kw}
    return c.post("/api/auth/signup", json=body)


def token_from(mail: tuple[str, str, str]) -> str:
    return re.search(r"token=(\S+)", mail[2]).group(1)


def new_user(c: TestClient, mailer: FakeMailer, email: str, plan: str | None = None) -> None:
    """Đăng ký, xác minh; sau hàm này cookie của client là phiên của người dùng mới.
    `plan`: cộng sẵn một gói (id trong config/plans.yaml) để dùng các tính năng cần gói (#36)."""
    assert signup(c, email, invite(c)).status_code == 202
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])}).status_code == 200
    if plan:
        give_plan(c, email, plan)


def give_plan(c: TestClient, login: str, plan_id: str = "month") -> None:
    plan = next(p for p in load_plans(include_disabled=True) if p.id == plan_id)   # cả gói ngày đã ngừng bán
    c.app.state.billing.grant(login, plan)


# ------------------------------------------------------------------ đăng ký và xác minh

def test_dang_ky_can_ma_moi_xac_minh_roi_moi_dang_nhap(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert signup(c, "lan@vidu.vn", "WYK-SAI0-0000").status_code == 422
    assert signup(c, "lan@vidu.vn", invite(c), password="ngan").status_code == 422
    assert signup(c, "khong-phai-email", invite(c)).status_code == 422
    assert signup(c, "lan@vidu.vn", invite(c), versions={"dieu-khoan": 1}).status_code == 409
    c.app.state.limiter.reset("signup-ip:testclient")   # lần sai cũng tính vào giới hạn 5 lần/giờ mỗi IP
    code = invite(c)
    r = signup(c, "Lan@ViDu.vn", code)
    assert r.status_code == 202 and r.json() == {"sent": True}
    to, subject, body = mailer.sent[-1]
    assert to == "lan@vidu.vn" and "Xác minh" in subject and "/xac-minh-email?token=" in body
    assert signup(c, "khac@vidu.vn", code).status_code == 422          # mã mời một lần đã dùng
    r = login(c, "lan@vidu.vn", PW)
    assert r.status_code == 403 and r.json()["code"] == "email_unverified"
    r = c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    assert r.status_code == 200 and r.json()["username"] == "lan@vidu.vn" and r.json()["role"] == "user"
    assert r.json()["consent_pending"] is False                        # đã đồng ý điều khoản lúc đăng ký
    assert c.get("/api/analysis/DEMO").status_code == 200
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])}).json()["code"] == "invalid_token"
    c.post("/api/auth/logout")
    assert login(c, "LAN@vidu.vn", PW).status_code == 200


def test_email_da_co_tai_khoan_tra_ket_qua_giong_nhau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    code = invite(c)
    r = signup(c, "lan@vidu.vn", code, password="mat-khau-khac-han")
    assert r.status_code == 202 and r.json() == {"sent": True}
    assert "đã có tài khoản" in mailer.sent[-1][1]
    assert len(c.app.state.auth.accounts()) == 2                      # admin và lan, không tạo thêm
    assert signup(c, "moi@vidu.vn", code).status_code == 202            # mã mời chưa bị dùng


def test_che_do_dang_ky(tmp_path, db_url):
    c, _ = make(tmp_path, db_url, signup_mode="off")
    assert signup(c, "lan@vidu.vn", "").status_code == 403
    c, _ = make(tmp_path, db_url, signup_mode="open")
    assert c.get("/api/auth/session").json()["signup"] == "open"
    assert signup(c, "lan@vidu.vn", "").status_code == 202              # không cần mã mời
    with pytest.raises(Exception):
        create_app(settings(tmp_path, db_url, signup_mode="ai-cung-duoc"))


def test_ma_moi_nhieu_lan_va_thu_hoi(tmp_path, db_url):
    a = Auth(USER, HASH, open_database(db_url), hash_cost=2 ** 4)
    code = a.create_invite(max_uses=2, note="nhóm thử")
    assert re.fullmatch(r"WYK-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}", code)
    a.signup("a@vd.vn", PW, code.lower())                 # nhập thường hay hoa đều được
    a.signup("b@vd.vn", PW, code)
    with pytest.raises(SignupError):
        a.signup("c@vd.vn", PW, code)
    other = a.create_invite()
    assert a.revoke_invite(other)
    with pytest.raises(SignupError):
        a.signup("c@vd.vn", PW, other)
    assert [i.used for i in a.invites()] == [2, 0]


def test_gui_lai_link_va_link_cu_het_hieu_luc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    signup(c, "lan@vidu.vn", invite(c))
    old = token_from(mailer.sent[-1])
    assert c.post("/api/auth/resend", json={"email": "lan@vidu.vn"}).status_code == 202
    assert c.post("/api/auth/resend", json={"email": "khong-co@vidu.vn"}).status_code == 202   # không lộ email
    assert len(mailer.sent) == 2
    assert c.post("/api/auth/verify", json={"token": old}).status_code == 400
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])}).status_code == 200


def test_token_chi_luu_ban_bam(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    signup(c, "lan@vidu.vn", invite(c))
    token = token_from(mailer.sent[-1])
    with c.app.state.auth._db.connect() as conn:
        stored = " ".join(str(v) for t in ("auth_tokens", "accounts", "sessions")
                          for row in conn.execute(f"SELECT * FROM {t}").fetchall() for v in row)
    assert token not in stored and PW not in stored


# ------------------------------------------------------------------ quên mật khẩu

def test_quen_va_dat_lai_mat_khau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    old_session = dict(c.cookies)
    sent = len(mailer.sent)
    assert c.post("/api/auth/forgot", json={"email": "khong-co@vidu.vn"}).json() == {"sent": True}
    assert len(mailer.sent) == sent                                     # không gửi cho email lạ, phản hồi như nhau
    assert c.post("/api/auth/forgot", json={"email": "lan@vidu.vn"}).json() == {"sent": True}
    token = token_from(mailer.sent[-1])
    assert "/dat-lai-mat-khau?token=" in mailer.sent[-1][2]
    assert c.post("/api/auth/reset/info", json={"token": token}).json() == {"email": "lan@vidu.vn"}
    assert c.post("/api/auth/reset", json={"token": token, "password": "ngan"}).status_code == 422
    r = c.post("/api/auth/reset", json={"token": token, "password": "mat-khau-moi-cua-lan"})
    assert r.status_code == 200 and r.json()["username"] == "lan@vidu.vn"
    assert c.post("/api/auth/reset", json={"token": token, "password": "mat-khau-moi-nua"}).status_code == 400
    c.cookies.clear()
    c.cookies.update(old_session)
    assert c.get("/api/portfolio").status_code == 401                   # phiên cũ bị đăng xuất
    assert login(c, "lan@vidu.vn", PW).status_code == 401
    assert login(c, "lan@vidu.vn", "mat-khau-moi-cua-lan").status_code == 200


def test_trang_tai_khoan_thong_tin_cua_chinh_minh(tmp_path, db_url):
    """#50: /api/account chỉ trả thông tin của phiên đang dùng, không có chuỗi băm hay token."""
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/account")
    assert r.status_code == 200
    info = r.json()
    assert info["login"] == "lan@vidu.vn" and info["role"] == "user" and info["status"] == "active"
    assert info["verified_at"] and info["can_change_password"] is True
    assert info["holdings"] == 0 and info["watchlist"] == 0
    assert info["sessions"]["count"] == 1 and info["sessions"]["current_expires"]
    assert "password_hash" not in json.dumps(info) and "token" not in json.dumps(info)
    c.cookies.clear()
    assert c.get("/api/account").status_code == 401


def test_doi_mat_khau_khi_dang_nhap(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    other = TestClient(c.app)                                           # thiết bị thứ hai
    assert login(other, "lan@vidu.vn", PW).status_code == 200
    assert c.get("/api/account").json()["sessions"]["count"] == 2
    assert c.post("/api/account/password", json={"current": "sai-mat-khau", "password": "mat-khau-moi-cua-lan"}).status_code == 400
    assert c.post("/api/account/password", json={"current": PW, "password": "ngan"}).status_code == 422
    r = c.post("/api/account/password", json={"current": PW, "password": "mat-khau-moi-cua-lan"})
    assert r.status_code == 200 and r.json()["username"] == "lan@vidu.vn"
    assert c.get("/api/account").json()["sessions"]["count"] == 1      # thiết bị này nhận phiên mới
    assert other.get("/api/portfolio").status_code == 401              # thiết bị khác bị đăng xuất
    c.cookies.clear()
    assert login(c, "lan@vidu.vn", PW).status_code == 401
    assert login(c, "lan@vidu.vn", "mat-khau-moi-cua-lan").status_code == 200


def test_doi_mat_khau_sai_nhieu_lan_bi_khoa_tam(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    for _ in range(5):
        assert c.post("/api/account/password", json={"current": "sai", "password": "mat-khau-moi-cua-lan"}).status_code == 400
    r = c.post("/api/account/password", json={"current": PW, "password": "mat-khau-moi-cua-lan"})
    assert r.status_code == 429


def test_admin_khong_doi_mat_khau_qua_api(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    assert c.get("/api/account").json()["can_change_password"] is False
    r = c.post("/api/account/password", json={"current": PASSWORD, "password": "mat-khau-moi-khac"})
    assert r.status_code == 403 and r.json()["code"] == "admin_env_password"
    assert login(c).status_code == 200


def test_dang_xuat_thiet_bi_khac(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")   # có Danh mục
    other = TestClient(c.app)
    assert login(other, "lan@vidu.vn", PW).status_code == 200
    stranger = TestClient(c.app)
    new_user(stranger, mailer, "minh@vidu.vn")
    assert c.post("/api/account/logout-others", json={}).status_code == 422    # cần {confirm: true}
    r = c.post("/api/account/logout-others", json={"confirm": True})
    assert r.status_code == 200 and r.json()["closed"] == 1 and r.json()["sessions"]["count"] == 1
    assert other.get("/api/portfolio").status_code == 401
    assert c.get("/api/portfolio").status_code == 200
    assert stranger.get("/api/watchlist").status_code == 200           # phiên của người khác không bị đụng tới


def test_admin_khong_dat_lai_qua_email(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    c.post("/api/auth/forgot", json={"email": USER})
    assert mailer.sent == []


# ------------------------------------------------------------------ giới hạn tần suất

def test_gioi_han_dang_ky_theo_ip(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    codes = [invite(c) for _ in range(6)]
    for i, code in enumerate(codes[:5]):
        assert signup(c, f"u{i}@vidu.vn", code).status_code == 202
    r = signup(c, "u9@vidu.vn", codes[5])
    assert r.status_code == 429 and "Retry-After" in r.headers


# ------------------------------------------------------------------ tách dữ liệu theo người dùng

def test_hai_nguoi_dung_khong_thay_du_lieu_cua_nhau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "a@vidu.vn", plan="month")
    a_cookie = dict(c.cookies)
    assert c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 10, "bought_on": "2026-01-02"}).status_code == 201
    rule = c.post("/api/rules", json={"symbol": "DEMO", "kind": "profit_pct", "value": 10}).json()
    flt = c.post("/api/filters", json={"name": "Lọc của A", "filters": {}}).json()

    c.cookies.clear()
    new_user(c, mailer, "b@vidu.vn", plan="month")
    assert c.get("/api/portfolio").json()["rows"] == []
    assert c.get("/api/filters").json() == []
    assert c.put(f"/api/rules/{rule['id']}", json={"kind": "profit_pct", "value": 20}).status_code == 404
    assert c.delete(f"/api/rules/{rule['id']}").status_code == 404
    assert c.put(f"/api/filters/{flt['id']}", json={"name": "Đổi", "filters": {}}).status_code == 404
    assert c.delete(f"/api/filters/{flt['id']}").status_code == 404
    assert c.delete("/api/portfolio/DEMO").status_code == 404
    # Cùng mã, cùng tên bộ lọc với người khác vẫn được
    assert c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 5, "cost": 9, "bought_on": "2026-01-02"}).status_code == 201
    assert c.post("/api/filters", json={"name": "Lọc của A", "filters": {}}).status_code == 201

    c.cookies.clear()
    c.cookies.update(a_cookie)
    rows = c.get("/api/portfolio").json()["rows"]
    assert [(r["symbol"], r["quantity"]) for r in rows] == [("DEMO", 100)]
    assert [f["name"] for f in c.get("/api/filters").json()] == ["Lọc của A"]


def test_du_lieu_mot_nguoi_dung_cu_thuoc_ve_admin(tmp_path, db_url):
    """Dữ liệu tạo trước #34 (bảng holdings không có user_key) được gán cho admin trong .env."""
    path = open_database(db_url)
    with path.connect() as conn:   # bảng một người dùng như trước #34, chưa có schema_version
        conn.execute("CREATE TABLE holdings (symbol TEXT PRIMARY KEY, quantity BIGINT NOT NULL, cost DOUBLE PRECISION NOT NULL, bought_on TEXT NOT NULL)")
        conn.execute("INSERT INTO holdings VALUES ('DEMO', 300, 12.5, '2026-01-02')")
        conn.execute("CREATE TABLE rules (id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, symbol TEXT NOT NULL, kind TEXT NOT NULL, value DOUBLE PRECISION)")
        conn.execute("INSERT INTO rules VALUES (7, 'DEMO', 'profit_pct', 10)")
    c, mailer = make(tmp_path, db_url)
    login(c)
    agree(c)
    assert [(r["symbol"], r["quantity"]) for r in c.get("/api/portfolio").json()["rows"]] == [("DEMO", 300)]
    assert PortfolioStore(path, USER).rules()["DEMO"][0].id == 7          # giữ id quy tắc
    c.post("/api/auth/logout")
    new_user(c, mailer, "lan@vidu.vn", plan="month")
    assert c.get("/api/portfolio").json()["rows"] == []
    assert PortfolioStore(path, "lan@vidu.vn").list() == []
    assert PortfolioStore(path, USER).list() == [Holding("DEMO", 300, 12.5, "2026-01-02")]


def test_doi_mat_khau_admin_trong_env_dang_xuat_phien_cu(tmp_path, db_url):
    a = Auth(USER, HASH, open_database(db_url), hash_cost=2 ** 4)
    token = a.login(USER, PASSWORD)
    assert a.valid(token)
    b = Auth(USER, hash_password("mat-khau-moi-khac", n=2 ** 4), open_database(db_url), hash_cost=2 ** 4)
    assert not b.valid(token) and b.login(USER, "mat-khau-moi-khac")


def test_tien_do_khoa_hoc_tach_theo_nguoi_dung(tmp_path, db_url):
    """Tiến độ khóa học và điểm quiz (#45) của người này không hiện với người khác."""
    src = tmp_path / "course"
    src.mkdir()
    (src / "chapter-01-intro.md").write_text("# Chương 1 – Thử\n\n## 1. Một\n\n- a\n\n## 2. Hai\n\n- b\n", encoding="utf-8")
    quiz = [{"question": f"Câu {k}?", "options": ["a", "b", "c"], "answer": 1, "explain": "Vì bài ghi b.", "evidence": "b"}
            for k in range(3)]
    (tmp_path / "slides" / "quiz").mkdir(parents=True)
    (tmp_path / "slides" / "quiz" / "1-2.json").write_text(json.dumps({"version": 1, "questions": quiz}), encoding="utf-8")
    c, mailer = make(tmp_path, db_url, course_dir=str(src), course_slides_dir=str(tmp_path / "slides"))
    new_user(c, mailer, "a@vidu.vn")
    a_cookie = dict(c.cookies)
    body = {"lesson_id": "1-2", "slide": 1, "finished": True}
    assert c.put("/api/courses/wyckoff/progress", json=body).json()["done"] == ["1-2"]
    assert c.post("/api/courses/wyckoff/1-2/quiz/attempts", json={"answers": [1, 1, 0]}).json()["score"] == 2

    c.cookies.clear()
    new_user(c, mailer, "b@vidu.vn")
    assert c.get("/api/courses/wyckoff/progress").json() == {"done": [], "last": None, "quiz": {}}
    assert c.get("/api/courses/wyckoff/1-2/quiz").json()["result"] is None
    c.put("/api/courses/wyckoff/progress", json={"lesson_id": "1-1", "slide": 0})

    c.cookies.clear()
    c.cookies.update(a_cookie)
    mine = c.get("/api/courses/wyckoff/progress").json()
    assert (mine["done"], mine["last"]) == (["1-2"], {"id": "1-2", "slide": 1})
    assert {k: mine["quiz"]["1-2"][k] for k in ("count", "score", "total", "best")} == {"count": 1, "score": 2, "total": 3, "best": 2}


def test_bai_tap_tach_theo_nguoi_dung(tmp_path, db_url):
    """Lượt làm bài tập (#45) của người này không hiện với người khác."""
    c, mailer = make(tmp_path, db_url, course_dir=str(tmp_path / "none"), course_slides_dir=str(tmp_path / "slides"))
    new_user(c, mailer, "a@vidu.vn", plan="month")
    a_cookie = dict(c.cookies)
    assert c.post("/api/courses/wyckoff/exercises/demo/attempts", json={"marks": [{"i": 0, "kind": "SC"}]}).status_code == 200

    c.cookies.clear()
    new_user(c, mailer, "b@vidu.vn", plan="month")
    assert c.get("/api/courses/wyckoff/exercises").json()["exercises"][0]["attempt"] is None
    assert c.get("/api/courses/wyckoff/exercises/demo").json()["attempt"] is None

    c.cookies.clear()
    c.cookies.update(a_cookie)
    assert c.get("/api/courses/wyckoff/exercises/demo").json()["attempt"]["count"] == 1


def test_gia_lap_da_thanh_toan_chi_cho_admin(tmp_path, db_url):
    """Người dùng thường (kể cả khách mời) không tự cấp gói bằng nút giả lập; admin vẫn dùng được."""
    c, mailer = make(tmp_path, db_url, sales_open=True)
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    assert c.get("/api/billing").json()["can_simulate"] is False
    order = c.post("/api/orders", json={"plan_id": "month", "confirm": True}).json()
    r = c.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True})
    assert r.status_code == 403 and r.json()["code"] == "admin_required"
    assert c.get("/api/subscription").json()["status"] == "none"
    c.cookies.clear()
    assert login(c, USER, PASSWORD).status_code == 200
    agree(c)
    assert c.get("/api/billing").json()["can_simulate"] is True
    order = c.post("/api/orders", json={"plan_id": "month", "confirm": True}).json()
    assert c.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True}).status_code == 200
