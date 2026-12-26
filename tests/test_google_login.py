"""Đăng nhập bằng Google (#34 phần 2): kiểm claim id_token, luồng chuyển hướng, gắn với tài khoản cùng email, đăng ký
không cần mã mời, hai lớp, liên kết và hủy ở trang Tài khoản. Google thay bằng client giả, không gọi mạng."""
from __future__ import annotations

import base64
import json
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import PW, VERSIONS, activate, code_from, make, new_user, signup, invite
from tests.test_auth import USER, agree, login
from wyckoff import google_oauth
from wyckoff.google_oauth import GoogleClient, GoogleError, GoogleIdentity, parse_id_token
from wyckoff.web.app import ACTIVATE_COOKIE, GOOGLE_COOKIE, GOOGLE_SIGNUP_COOKIE, MFA_COOKIE, safe_next
from wyckoff.web.auth import COOKIE_NAME

CID = "client-id.apps.googleusercontent.com"
NOW = 1_800_000_000.0


def id_token(**claims) -> str:
    base = {"iss": "https://accounts.google.com", "aud": CID, "sub": "g-1", "email": "lan@vidu.vn",
            "email_verified": True, "nonce": "n-1", "iat": NOW, "exp": NOW + 3600}
    body = base64.urlsafe_b64encode(json.dumps({**base, **claims}).encode()).decode().rstrip("=")
    return f"eyJhbGciOiJSUzI1NiJ9.{body}.chu-ky"


# ------------------------------------------------------------------ kiểm claim

def test_id_token_hop_le():
    who = parse_id_token(id_token(email="Lan@ViDu.vn"), client_id=CID, nonce="n-1", now=NOW)
    assert who == GoogleIdentity("g-1", "lan@vidu.vn", True)


@pytest.mark.parametrize("claims, code", [
    ({"iss": "https://evil.example"}, "failed"),
    ({"aud": "ung-dung-khac"}, "failed"),
    ({"aud": [CID, "khac"], "azp": "khac"}, "failed"),
    ({"exp": NOW - 3600}, "expired"),
    ({"nonce": "n-khac"}, "failed"),
    ({"sub": ""}, "failed"),
    ({"email": ""}, "failed"),
])
def test_id_token_sai_claim_bi_tu_choi(claims, code):
    with pytest.raises(GoogleError) as exc:
        parse_id_token(id_token(**claims), client_id=CID, nonce="n-1", now=NOW)
    assert exc.value.code == code


def test_id_token_khong_dung_dinh_dang():
    for raw in ["", "a.b", "a.!!!.c", f"a.{base64.urlsafe_b64encode(b'[1]').decode()}.c"]:
        with pytest.raises(GoogleError):
            parse_id_token(raw, client_id=CID, nonce="n-1", now=NOW)


def test_email_chua_xac_minh_tra_co_false():
    assert not parse_id_token(id_token(email_verified=False), client_id=CID, nonce="n-1", now=NOW).email_verified


def test_client_doi_ma_gui_verifier_va_secret():
    sent = {}

    def post(url, data):
        sent.update(url=url, **data)
        return {"id_token": id_token(), "access_token": "khong-dung"}

    client = GoogleClient(CID, "bi-mat", "http://localhost:3000/api/auth/google/callback", post)
    assert client.identity("ma", verifier="v", nonce="n-1", now=NOW).subject == "g-1"
    assert sent["url"] == google_oauth.TOKEN_URL and sent["code_verifier"] == "v" and sent["client_secret"] == "bi-mat"
    assert "bi-mat" not in repr(client)
    url = urlparse(client.login_url(state="s", nonce="n", challenge="c"))
    q = parse_qs(url.query)
    assert q["scope"] == ["openid email"] and q["code_challenge_method"] == ["S256"] and q["state"] == ["s"]
    with pytest.raises(GoogleError):
        GoogleClient(CID, "bi-mat", "x", lambda u, d: {"error": "invalid_grant"}).identity("ma", verifier="v", nonce="n", now=NOW)


def test_make_client_can_du_hai_khoa():
    assert google_oauth.make_client("", "s", "http://x") is None
    assert google_oauth.make_client("id", "", "http://x") is None
    assert google_oauth.make_client("id", "s", "https://web.vn/").redirect_uri == "https://web.vn/api/auth/google/callback"


def test_safe_next_chan_dia_chi_ngoai():
    assert safe_next("/co-phieu/HPG?tf=1D") == "/co-phieu/HPG?tf=1D"
    for bad in ["https://evil.example", "//evil.example", "/\\evil", "", None, "/api/auth/logout", "/a\r\nb"]:
        assert safe_next(bad) == "/"


# ------------------------------------------------------------------ luồng qua API

class FakeGoogle:
    """Thay GoogleClient: `code` gửi về callback chọn danh tính trong `people`; ghi lại nonce đã dùng."""

    def __init__(self) -> None:
        self.people: dict[str, GoogleIdentity] = {}

    def login_url(self, *, state, nonce, challenge, login_hint=None):
        return f"https://accounts.google.com/o/oauth2/v2/auth?state={state}"

    def identity(self, code, *, verifier, nonce, now):
        if code not in self.people:
            raise GoogleError("failed")
        return self.people[code]


BOARD = "/dau-tu-gia-lap/bang-gia"   # trang mặc định sau khi đăng nhập


def make_google(tmp_path, db_url, **kw):
    c, mailer = make(tmp_path, db_url, **kw)
    fake = FakeGoogle()
    c.app.state.google = fake
    return c, mailer, fake


def google(c: TestClient, code: str, *, intent: str = "login", nxt: str = "/", state: str | None = None):
    """Bấm nút rồi Google gọi lại với `code`. Trả phản hồi của callback (302)."""
    r = c.get("/api/auth/google/start", params={"intent": intent, "next": nxt}, follow_redirects=False)
    assert r.status_code == 302, r.text
    if not r.headers["location"].startswith("https://accounts.google.com"):
        return r
    got = parse_qs(urlparse(r.headers["location"]).query)["state"][0]
    return c.get("/api/auth/google/callback", params={"code": code, "state": state or got}, follow_redirects=False)


def person(fake: FakeGoogle, code: str, sub: str, email: str, verified: bool = True) -> None:
    fake.people[code] = GoogleIdentity(sub, email, verified)


def google_member(c: TestClient, mailer, code: str) -> None:
    """Đăng ký bằng Google rồi kích hoạt bằng mã mời tự gửi tới email (#98); xong thì đang đăng nhập."""
    assert google(c, code).headers["location"] == "/kich-hoat"
    activate(c, mailer, VERSIONS)


def test_tat_khi_chua_dat_khoa(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/auth/session").json()["google"] is False
    assert c.get("/api/auth/google/start", follow_redirects=False).status_code == 404
    assert c.get("/api/auth/google/callback", follow_redirects=False).status_code == 404


def test_email_moi_sang_thang_trang_nhap_ma_moi_roi_vao(tmp_path, db_url):
    """#98: đăng ký bằng Google, Google xác minh email xong chuyển thẳng tới trang nhập mã mời; mã tự gửi tới email đó,
    không cần admin duyệt; đồng ý điều khoản ở bước nhập mã."""
    c, mailer, fake = make_google(tmp_path, db_url)   # WYCKOFF_SIGNUP=invite mặc định
    assert c.get("/api/auth/session").json()["google"] is True
    person(fake, "ma-lan", "g-lan", "lan@vidu.vn")
    r = google(c, "ma-lan")
    assert r.headers["location"] == "/kich-hoat"
    assert c.cookies.get(GOOGLE_COOKIE) is None and c.cookies.get(GOOGLE_SIGNUP_COOKIE) is None
    assert c.cookies.get(COOKIE_NAME) is None and c.cookies.get(ACTIVATE_COOKIE)
    assert c.get("/api/auth/activate").json() == {"email": "l***@vidu.vn", "full": False, "hours": 24, "consent": True}
    assert c.get("/api/analysis/DEMO").status_code == 401             # chưa vào được hệ thống
    account = c.app.state.auth.account_by_email("lan@vidu.vn")
    assert account.status == "awaiting_invite" and account.verified_at and account.activated_at is None
    to, subject, _ = mailer.sent[-1]
    assert to == "lan@vidu.vn" and code_from(mailer.sent[-1]) in subject
    assert len(mailer.sent) == 1                                       # chỉ email mã mời, không có link xác minh
    # Mã gắn email: mã của email khác không dùng được
    other = c.app.state.auth.create_invite(email="khac@vidu.vn")
    assert c.post("/api/auth/activate", json={"code": other, "versions": VERSIONS}).json()["code"] == "invite_invalid"
    # Chưa đồng ý điều khoản (hoặc phiên bản cũ) thì chưa nhập mã được
    code = code_from(mailer.sent[-1])
    for body in ({"code": code}, {"code": code, "versions": {"dieu-khoan": 1}}):
        r = c.post("/api/auth/activate", json=body)
        assert r.status_code == 409 and r.json()["code"] == "consent_required"
    r = activate(c, mailer, VERSIONS)
    assert r.json()["authenticated"] and r.json()["username"] == "lan@vidu.vn" and r.json()["consent_pending"] is False
    assert r.json()["has_password"] is False and c.cookies.get(ACTIVATE_COOKIE) is None
    assert c.get("/api/analysis/DEMO").status_code == 200
    info = c.get("/api/account").json()
    assert info["verified_at"] and info["google"]["linked"]["email"] == "lan@vidu.vn"
    assert info["can_change_password"] is False
    assert c.app.state.auth.account_by_email("lan@vidu.vn").activated_at
    # Đăng nhập bằng mật khẩu không được vì chưa có mật khẩu
    c.post("/api/auth/logout")
    assert login(c, "lan@vidu.vn", "").status_code == 422
    assert login(c, "lan@vidu.vn", "chuoi-bat-ky-1").status_code == 401
    # Lần sau vào thẳng
    r = google(c, "ma-lan", nxt="/co-phieu/HPG")
    assert r.headers["location"] == "/co-phieu/HPG" and c.cookies.get(COOKIE_NAME)
    assert c.get("/api/auth/session").json()["username"] == "lan@vidu.vn"


def test_dang_nhap_google_chua_kich_hoat_gui_ma_moi_va_ve_trang_kich_hoat(tmp_path, db_url):
    """#98: tài khoản đã tạo nhưng chưa nhập mã: đăng nhập bằng Google thì gửi mã mới (mã cũ bị thu hồi), về /kich-hoat."""
    c, mailer, fake = make_google(tmp_path, db_url)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    google(c, "ma")
    old = code_from(mailer.sent[-1])
    c.cookies.clear()
    r = google(c, "ma")
    assert r.headers["location"] == "/kich-hoat" and c.cookies.get(COOKIE_NAME) is None
    assert len(mailer.sent) == 1                                        # vừa gửi trong 60 giây: không gửi lại
    c.app.state.limiter.reset("activate-mail:lan@vidu.vn")
    google(c, "ma")
    assert len(mailer.sent) == 2 and code_from(mailer.sent[-1]) != old
    r = c.post("/api/auth/activate", json={"code": old, "versions": VERSIONS})
    assert r.json()["code"] == "invite_invalid"                         # mã cũ bị thu hồi
    assert activate(c, mailer, VERSIONS).json()["authenticated"] is True


def test_gioi_han_so_tai_khoan_kich_hoat(tmp_path, db_url):
    """#98: đủ WYCKOFF_INVITE_CAP tài khoản thì không gửi mã, báo hết chỗ và ghi danh sách chờ; mã đã gửi trước đó cũng
    không làm vượt giới hạn."""
    c, mailer, fake = make_google(tmp_path, db_url, invite_cap=1)
    person(fake, "a", "g-a", "a@vidu.vn")
    person(fake, "b", "g-b", "b@vidu.vn")
    google(c, "a")
    code_a = code_from(mailer.sent[-1])
    a_cookie = c.cookies.get(ACTIVATE_COOKIE)
    c.cookies.clear()
    google(c, "b")
    activate(c, mailer, VERSIONS)                                       # b lấy chỗ cuối cùng
    c.cookies.clear()
    c.cookies.set(ACTIVATE_COOKIE, a_cookie, path="/api/auth/activate")
    assert c.get("/api/auth/activate").json()["full"] is True
    r = c.post("/api/auth/activate", json={"code": code_a, "versions": VERSIONS})
    assert r.status_code == 409 and r.json()["code"] == "invite_cap_full"
    sent = len(mailer.sent)
    r = c.post("/api/auth/activate/resend", json={"confirm": True})
    assert r.json() == {"sent": False, "full": True} and len(mailer.sent) == sent
    assert [(q.email, q.status) for q in c.app.state.auth.invite_requests()] == [("a@vidu.vn", "waitlist")]
    # Người mới đăng ký lúc đã hết chỗ: không nhận mã
    person(fake, "m", "g-m", "moi@vidu.vn")
    c.cookies.clear()
    assert google(c, "m").headers["location"] == "/kich-hoat"
    assert c.get("/api/auth/activate").json()["full"] is True and len(mailer.sent) == sent
    assert c.app.state.auth.activated_count() == 1


def test_che_do_mo_dong_y_dieu_khoan_roi_vao_luon(tmp_path, db_url):
    """Chế độ `open`: email Google mới qua trang /dang-ky/google đồng ý điều khoản, tạo xong vào luôn, không mã mời."""
    c, mailer, fake = make_google(tmp_path, db_url, signup_mode="open")
    person(fake, "ma-lan", "g-lan", "lan@vidu.vn")
    assert google(c, "ma-lan").headers["location"] == "/dang-ky/google"
    assert c.cookies.get(GOOGLE_SIGNUP_COOKIE)
    assert c.app.state.auth.account_by_email("lan@vidu.vn") is None    # chưa tạo khi chưa đồng ý
    assert c.get("/api/auth/google/pending").json() == {"email": "lan@vidu.vn", "trial": False}
    body = {"versions": VERSIONS, "confirm": True}
    assert c.post("/api/auth/google/signup", json={**body, "versions": {"dieu-khoan": 1}}).status_code == 409
    r = c.post("/api/auth/google/signup", json=body)
    assert r.status_code == 200 and r.json()["authenticated"] is True and r.json()["consent_pending"] is False
    assert c.post("/api/auth/google/signup", json=body).status_code == 400   # token chờ dùng một lần
    assert mailer.sent == []


def test_dang_ky_dong_thi_khong_tao_tai_khoan_qua_google(tmp_path, db_url):
    c, _, fake = make_google(tmp_path, db_url, signup_mode="off")
    person(fake, "ma", "g-1", "moi@vidu.vn")
    assert google(c, "ma").headers["location"] == "/dang-nhap?google=dong"


def test_tu_gan_tai_khoan_da_xac_minh_cung_email(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.post("/api/auth/logout")
    person(fake, "ma", "g-lan", "LAN@vidu.vn")
    r = google(c, "ma")
    assert r.headers["location"] == BOARD and c.get("/api/auth/session").json()["username"] == "lan@vidu.vn"
    c.post("/api/auth/logout")
    assert login(c, "lan@vidu.vn", PW).status_code == 200               # mật khẩu cũ giữ nguyên
    assert c.get("/api/account").json()["has_password"] is True


def test_tai_khoan_chua_xac_minh_bi_xoa_mat_khau_cu(tmp_path, db_url):
    """Người khác đăng ký trước bằng email của Lan (chưa xác minh): Lan vào bằng Google thì mật khẩu kia mất hiệu lực."""
    c, mailer, fake = make_google(tmp_path, db_url)
    assert signup(c, "lan@vidu.vn", "").status_code == 202
    cookie = c.cookies.get(ACTIVATE_COOKIE)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    assert google(c, "ma").headers["location"] == "/kich-hoat"         # #98: email đã xác minh, còn bước mã mời
    account = c.app.state.auth.account_by_email("lan@vidu.vn")
    assert account.status == "awaiting_invite" and account.verified_at
    c.post("/api/auth/logout")
    assert login(c, "lan@vidu.vn", PW).status_code == 401
    c.cookies.clear()
    c.cookies.set(ACTIVATE_COOKIE, cookie, path="/api/auth/activate")
    assert c.get("/api/auth/activate").status_code == 401               # cookie kích hoạt của người kia hết hiệu lực


def test_email_google_chua_xac_minh_bi_tu_choi(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.post("/api/auth/logout")
    person(fake, "ma", "g-lan", "lan@vidu.vn", verified=False)
    assert google(c, "ma").headers["location"] == "/dang-nhap?google=chua-xac-minh"
    assert c.app.state.auth.identity(c.app.state.auth.account_by_email("lan@vidu.vn"), "google") is None


def test_state_sai_huy_hoac_mo_callback_truc_tiep(tmp_path, db_url):
    c, _, fake = make_google(tmp_path, db_url)
    person(fake, "ma", "g-1", "moi@vidu.vn")
    assert google(c, "ma", state="state-gia").headers["location"] == "/dang-nhap?google=het-han"
    r = c.get("/api/auth/google/callback", params={"code": "ma", "state": "x"}, follow_redirects=False)
    assert r.headers["location"] == "/dang-nhap?google=het-han"         # không có cookie của lần bấm nút
    r = c.get("/api/auth/google/start", follow_redirects=False)
    got = parse_qs(urlparse(r.headers["location"]).query)["state"][0]
    r = c.get("/api/auth/google/callback", params={"error": "access_denied", "state": got}, follow_redirects=False)
    assert r.headers["location"] == "/dang-nhap?google=huy"
    assert google(c, "ma-khong-co").headers["location"] == "/dang-nhap?google=loi"
    assert c.cookies.get(COOKIE_NAME) is None


def test_next_ngoai_trang_ve_trang_mac_dinh(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.post("/api/auth/logout")
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    assert google(c, "ma", nxt="https://evil.example/").headers["location"] == BOARD


def test_admin_khong_dang_nhap_bang_google(tmp_path, db_url):
    c, _, fake = make_google(tmp_path, db_url)
    person(fake, "ma", "g-admin", USER)
    assert google(c, "ma").headers["location"] == "/dang-nhap?google=admin"
    assert login(c).status_code == 200
    agree(c)
    assert c.get("/api/account").json()["google"]["available"] is False
    assert google(c, "ma", intent="link").headers["location"] == "/tai-khoan?google=admin"


def test_tai_khoan_bi_khoa(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.post("/api/auth/logout")
    c.app.state.auth.set_locked("lan@vidu.vn", True)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    assert google(c, "ma").headers["location"] == "/dang-nhap?google=khoa"
    assert c.cookies.get(COOKIE_NAME) is None


def test_hai_lop_van_can_ma_sau_google(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    account = c.app.state.auth.account_by_email("lan@vidu.vn")
    c.app.state.auth.mfa_enable(account, 1, [])
    c.post("/api/auth/logout")
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    r = google(c, "ma", nxt="/danh-muc")
    assert r.headers["location"] == "/dang-nhap?buoc=ma&next=/danh-muc"
    assert c.cookies.get(COOKIE_NAME) is None and c.cookies.get(MFA_COOKIE)
    assert c.get("/api/auth/session").json()["authenticated"] is False


def test_lien_ket_va_huy_lien_ket_o_trang_tai_khoan(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    person(fake, "ma", "g-lan", "lan.gmail@gmail.com")   # email Google khác email tài khoản vẫn liên kết được
    assert google(c, "ma", intent="link").headers["location"] == "/tai-khoan?google=da-lien-ket"
    assert c.get("/api/account").json()["google"]["linked"]["email"] == "lan.gmail@gmail.com"
    c.post("/api/auth/logout")
    assert google(c, "ma").headers["location"] == BOARD
    assert c.get("/api/auth/session").json()["username"] == "lan@vidu.vn"
    assert c.post("/api/account/google/unlink", json={"confirm": True}).json() == {"unlinked": True}
    assert c.get("/api/account").json()["google"]["linked"] is None
    c.post("/api/auth/logout")
    assert google(c, "ma").headers["location"] == "/kich-hoat"   # không còn gắn: thành đăng ký mới, chờ mã mời


def test_mot_tai_khoan_google_chi_gan_mot_tai_khoan(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    person(fake, "ma", "g-chung", "chung@gmail.com")
    person(fake, "ma2", "g-khac", "khac@gmail.com")
    assert google(c, "ma", intent="link").headers["location"] == "/tai-khoan?google=da-lien-ket"
    assert google(c, "ma2", intent="link").headers["location"] == "/tai-khoan?google=other"
    c.post("/api/auth/logout")
    new_user(c, mailer, "minh@vidu.vn")
    assert google(c, "ma", intent="link").headers["location"] == "/tai-khoan?google=taken"


def test_lien_ket_can_dang_nhap(tmp_path, db_url):
    c, _, _ = make_google(tmp_path, db_url)
    r = c.get("/api/auth/google/start", params={"intent": "link", "next": "/tai-khoan"}, follow_redirects=False)
    assert r.headers["location"] == "/dang-nhap?next=/tai-khoan"
    assert c.post("/api/account/google/unlink", json={"confirm": True}).status_code == 401


def test_chua_co_mat_khau_khong_huy_lien_ket_va_xac_nhan_lai_bang_google(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    google_member(c, mailer, "ma")
    r = c.post("/api/account/google/unlink", json={"confirm": True})
    assert r.status_code == 409 and r.json()["code"] == "password_required"
    auth = c.app.state.auth
    token = c.cookies.get(COOKIE_NAME)
    auth._now = lambda: 4_000_000_000.0   # quá 10 phút xác nhận lại (phiên 30 ngày vẫn còn tính theo đồng hồ này)
    with auth._conn(write=True) as conn:
        conn.execute("UPDATE sessions SET expires = ?", (5_000_000_000.0,))
    assert not auth.recent(token, 600)
    r = google(c, "ma", intent="reauth", nxt="/tai-khoan/ket-noi")
    assert r.headers["location"] == "/tai-khoan/ket-noi?google=da-xac-nhan"
    assert auth.recent(token, 600)
    person(fake, "ma2", "g-nguoi-khac", "khac@gmail.com")
    assert google(c, "ma2", intent="reauth", nxt="/tai-khoan").headers["location"] == "/tai-khoan?google=khac-tai-khoan"


def test_dat_mat_khau_qua_quen_mat_khau(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    google_member(c, mailer, "ma")
    c.post("/api/auth/logout")
    assert c.post("/api/auth/forgot", json={"email": "lan@vidu.vn"}).status_code == 202
    token = mailer.sent[-1][2].split("token=")[1].split()[0]
    assert c.post("/api/auth/reset", json={"token": token, "password": PW}).status_code == 200
    assert c.get("/api/account").json()["has_password"] is True
    c.post("/api/auth/logout")
    assert login(c, "lan@vidu.vn", PW).status_code == 200


def test_routes_google_mo_khi_chua_dang_nhap_nhung_khong_tra_du_lieu(tmp_path, db_url):
    c, _, _ = make_google(tmp_path, db_url)
    r = c.get("/api/auth/google/pending")
    assert r.status_code == 404 and r.json()["code"] == "google_expired"
    r = c.post("/api/auth/google/signup", json={"versions": VERSIONS, "confirm": True})
    assert r.status_code == 400 and r.json()["code"] == "google_expired"
