"""Đăng nhập bằng Facebook: lấy danh tính qua Graph API (giả, không gọi mạng), không tự gắn theo email vì Facebook không
xác nhận email, đăng ký mới phải xác nhận qua link gửi tới email, liên kết và hủy ở trang Tài khoản, lệnh xóa dữ liệu."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
from urllib.parse import parse_qs, urlencode, urlparse

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import PW, VERSIONS, activate, make, new_user, token_from
from wyckoff import facebook_oauth
from wyckoff.facebook_oauth import FacebookClient, FacebookError, FacebookIdentity, parse_signed_request
from wyckoff.web.app import FACEBOOK_COOKIE, FACEBOOK_SIGNUP_COOKIE

APP_ID, SECRET = "1234567890", "bi-mat-facebook"


def signed(payload: dict, secret: str = SECRET) -> str:
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    sig = base64.urlsafe_b64encode(hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()).decode().rstrip("=")
    return f"{sig}.{body}"


# ------------------------------------------------------------------ client

def test_client_doi_ma_roi_doc_me_va_khong_lo_secret():
    calls = []

    def get(url, params):
        calls.append((url, params))
        return {"access_token": "tok"} if url == facebook_oauth.TOKEN_URL else {"id": "fb-1", "email": "Lan@ViDu.vn"}

    client = FacebookClient(APP_ID, SECRET, "http://localhost:3000/api/auth/facebook/callback", get)
    assert client.identity("ma", verifier="v") == FacebookIdentity("fb-1", "lan@vidu.vn")
    assert calls[0][1]["code_verifier"] == "v" and calls[0][1]["client_secret"] == SECRET
    me = calls[1][1]
    assert me["fields"] == "id,email" and me["appsecret_proof"] == client.proof("tok")
    assert SECRET not in repr(client)
    q = parse_qs(urlparse(client.login_url(state="s", challenge="c")).query)
    assert q["scope"] == ["public_profile,email"] and q["code_challenge_method"] == ["S256"] and q["state"] == ["s"]


def test_khong_co_email_van_co_danh_tinh():
    client = FacebookClient(APP_ID, SECRET, "x", lambda u, p: {"access_token": "t"} if "oauth" in u else {"id": "fb-2"})
    assert client.identity("ma", verifier="v") == FacebookIdentity("fb-2", "")


def test_loi_tu_facebook_thanh_facebook_error():
    with pytest.raises(FacebookError):
        FacebookClient(APP_ID, SECRET, "x", lambda u, p: {"error": "x"}).identity("ma", verifier="v")
    with pytest.raises(FacebookError):
        FacebookClient(APP_ID, SECRET, "x", lambda u, p: {"access_token": "t"} if "oauth" in u else {}).identity("m", verifier="v")


def test_make_client_can_du_hai_khoa():
    assert facebook_oauth.make_client("", "s", "http://x") is None
    assert facebook_oauth.make_client("id", "", "http://x") is None
    assert facebook_oauth.make_client("id", "s", "https://web.vn/").redirect_uri == "https://web.vn/api/auth/facebook/callback"


def test_signed_request_kiem_chu_ky():
    ok = signed({"algorithm": "HMAC-SHA256", "user_id": "fb-1"})
    assert parse_signed_request(ok, SECRET) == "fb-1"
    assert parse_signed_request(ok, "bi-mat-khac") is None
    assert parse_signed_request(signed({"algorithm": "none", "user_id": "fb-1"}), SECRET) is None
    for bad in ["", "abc", "a.b.c", "!!.!!"]:
        assert parse_signed_request(bad, SECRET) is None


# ------------------------------------------------------------------ luồng qua API

class FakeFacebook:
    """Thay FacebookClient: `code` gửi về callback chọn danh tính trong `people`."""

    app_secret = SECRET

    def __init__(self) -> None:
        self.people: dict[str, FacebookIdentity] = {}

    def login_url(self, *, state, challenge):
        return f"https://www.facebook.com/dialog/oauth?state={state}"

    def identity(self, code, *, verifier):
        if code not in self.people:
            raise FacebookError("failed")
        return self.people[code]


def make_fb(tmp_path, db_url, **kw):
    c, mailer = make(tmp_path, db_url, **kw)
    fake = FakeFacebook()
    c.app.state.facebook = fake
    return c, mailer, fake


def facebook(c: TestClient, code: str, *, intent: str = "login", nxt: str = "/"):
    r = c.get("/api/auth/facebook/start", params={"intent": intent, "next": nxt}, follow_redirects=False)
    assert r.status_code == 302, r.text
    if not r.headers["location"].startswith("https://www.facebook.com"):
        return r
    state = parse_qs(urlparse(r.headers["location"]).query)["state"][0]
    return c.get("/api/auth/facebook/callback", params={"code": code, "state": state}, follow_redirects=False)


def person(fake: FakeFacebook, code: str, subject: str, email: str = "") -> None:
    fake.people[code] = FacebookIdentity(subject, email)


def fb_signup(c: TestClient, email: str, **kw):
    return c.post("/api/auth/facebook/signup", json={"email": email, "versions": VERSIONS, "confirm": True, **kw})


def test_tat_khi_chua_dat_khoa(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/auth/session").json()["facebook"] is False
    assert c.get("/api/auth/facebook/start", follow_redirects=False).status_code == 404
    assert c.get("/api/auth/facebook/callback", follow_redirects=False).status_code == 404
    assert c.post("/api/auth/facebook/deletion", content=b"").status_code == 404


def test_che_do_ma_moi_co_email_thi_sang_thang_trang_nhap_ma(tmp_path, db_url):
    """Chỉ một email (mã mời): không có link xác nhận riêng. Email tính là đã xác minh khi nhập đúng mã gửi tới nó."""
    c, mailer, fake = make_fb(tmp_path, db_url)
    person(fake, "m1", "fb-1", "lan@vidu.vn")
    assert facebook(c, "m1").headers["location"] == "/kich-hoat"
    auth = c.app.state.auth
    account = auth.account_by_email("lan@vidu.vn")
    assert account.awaiting_invite and account.verified_at is None and len(mailer.sent) == 1
    # Mã không gắn email này (admin tạo tay) không kích hoạt được tài khoản chưa chứng minh email
    r = c.post("/api/auth/activate", json={"code": auth.create_invite(), "versions": VERSIONS})
    assert r.status_code == 400 and r.json()["code"] == "invite_invalid"
    activate(c, mailer, VERSIONS)
    assert auth.account_by_email("lan@vidu.vn").verified_at is not None
    c.cookies.clear()
    assert facebook(c, "m1").headers["location"] == "/dau-tu-gia-lap/bang-gia"


@pytest.mark.parametrize("cach", ["google", "quen-mat-khau"])
def test_chu_email_chung_minh_truoc_thi_go_facebook_cua_nguoi_tao(tmp_path, db_url, cach):
    """Ai đó tạo tài khoản bằng Facebook mang email của người khác rồi bỏ đó: khi chủ email chứng minh mình, Facebook kia
    và cookie kích hoạt của người tạo hết hiệu lực."""
    c, mailer, fake = make_fb(tmp_path, db_url)
    person(fake, "ke-xau", "fb-xau", "nan-nhan@vidu.vn")
    facebook(c, "ke-xau")
    auth = c.app.state.auth
    if cach == "google":
        auth.login_identity("google", "g-1", "nan-nhan@vidu.vn", awaiting=True)
    else:
        c.cookies.clear()
        assert c.post("/api/auth/forgot", json={"email": "nan-nhan@vidu.vn"}).status_code == 202
        r = c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": PW})
        assert r.status_code == 200, r.text
    account = auth.account_by_email("nan-nhan@vidu.vn")
    assert auth.identity(account, "facebook") is None and account.verified_at is not None


def test_che_do_mo_phai_xac_nhan_email_roi_moi_co_tai_khoan(tmp_path, db_url):
    c, mailer, fake = make_fb(tmp_path, db_url, signup_mode="open")
    assert c.get("/api/auth/session").json()["facebook"] is True
    person(fake, "m1", "fb-1", "lan@vidu.vn")
    r = facebook(c, "m1")
    assert r.headers["location"] == "/dang-ky/facebook" and FACEBOOK_SIGNUP_COOKIE in c.cookies
    assert c.get("/api/auth/facebook/pending").json()["email"] == "lan@vidu.vn"
    assert fb_signup(c, "lan@vidu.vn").status_code == 202
    assert len(mailer.sent) == 1 and "Facebook" in mailer.sent[0][2]
    # Chưa bấm link thì chưa đăng nhập được và chưa gắn Facebook
    auth = c.app.state.auth
    assert auth.account_by_email("lan@vidu.vn").status == "pending"
    c.cookies.clear()
    r = facebook(c, "m1")
    assert r.headers["location"] == "/dang-ky/facebook"
    # Bấm link: tài khoản kích hoạt, Facebook được gắn
    c.cookies.clear()
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[0])}).status_code == 200
    account = auth.account_by_email("lan@vidu.vn")
    assert auth.identity(account, "facebook")["email"] == "lan@vidu.vn"
    # Lần sau bấm nút Facebook là vào thẳng
    c.cookies.clear()
    r = facebook(c, "m1")
    assert r.status_code == 302 and r.headers["location"] == "/dau-tu-gia-lap/bang-gia"
    assert c.get("/api/auth/session").json()["authenticated"] is True


def test_email_trung_tai_khoan_co_san_khong_tu_gan(tmp_path, db_url):
    """Facebook không xác nhận email: ai có tài khoản Facebook với email của người khác cũng không vào được tài khoản đó."""
    c, mailer, fake = make_fb(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    c.cookies.clear()
    person(fake, "ke-xau", "fb-xau", "lan@vidu.vn")
    r = facebook(c, "ke-xau")
    assert r.headers["location"] == "/dang-ky/facebook"          # không đăng nhập, không gắn, không tạo
    sent = len(mailer.sent)
    assert fb_signup(c, "lan@vidu.vn").status_code == 202        # cùng phản hồi như email mới
    assert len(mailer.sent) == sent + 1 and "đã có tài khoản" in mailer.sent[-1][2].lower()
    auth = c.app.state.auth
    assert auth.identity(auth.account_by_email("lan@vidu.vn"), "facebook") is None
    assert c.get("/api/auth/session").json()["authenticated"] is False


def test_link_xac_minh_tu_dang_ky_mat_khau_khong_gan_facebook(tmp_path, db_url):
    """Kẻ nhập email người khác rồi chủ email đăng ký bằng mật khẩu: link xác minh mới không mang danh tính Facebook."""
    c, mailer, fake = make_fb(tmp_path, db_url)
    person(fake, "ke-xau", "fb-xau", "")
    facebook(c, "ke-xau")
    assert fb_signup(c, "nan-nhan@vidu.vn").status_code == 202
    c.cookies.clear()
    assert c.post("/api/auth/resend", json={"email": "nan-nhan@vidu.vn"}).status_code == 202
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])}).status_code == 200
    auth = c.app.state.auth
    assert auth.identity(auth.account_by_email("nan-nhan@vidu.vn"), "facebook") is None
    # Link đầu (đã bị thay bằng link mới) không còn dùng được
    assert c.post("/api/auth/verify", json={"token": token_from(mailer.sent[0])}).status_code == 400


def test_khong_co_email_van_nhap_duoc_va_email_sai_giu_phien(tmp_path, db_url):
    c, mailer, fake = make_fb(tmp_path, db_url)
    person(fake, "m2", "fb-2", "")
    facebook(c, "m2")
    assert c.get("/api/auth/facebook/pending").json()["email"] == ""
    r = fb_signup(c, "khong-phai-email")
    assert r.status_code == 400 and r.json()["code"] == "facebook_email"
    assert fb_signup(c, "moi@vidu.vn").status_code == 202        # phiên chờ còn nguyên để nhập lại
    assert fb_signup(c, "moi@vidu.vn").status_code == 404        # dùng một lần


def test_dang_ky_dong_thi_khong_tao_phien_cho(tmp_path, db_url):
    c, _, fake = make_fb(tmp_path, db_url, signup_mode="off")
    person(fake, "m3", "fb-3", "a@vidu.vn")
    assert facebook(c, "m3").headers["location"] == "/dang-nhap?facebook=dong"
    assert FACEBOOK_SIGNUP_COOKIE not in c.cookies


def test_state_sai_va_huy(tmp_path, db_url):
    c, _, fake = make_fb(tmp_path, db_url)
    person(fake, "m4", "fb-4", "a@vidu.vn")
    c.get("/api/auth/facebook/start", follow_redirects=False)
    r = c.get("/api/auth/facebook/callback", params={"code": "m4", "state": "gia"}, follow_redirects=False)
    assert r.headers["location"] == "/dang-nhap?facebook=het-han"
    c.get("/api/auth/facebook/start", follow_redirects=False)
    r = c.get("/api/auth/facebook/callback", params={"error": "access_denied"}, follow_redirects=False)
    assert r.headers["location"] == "/dang-nhap?facebook=huy"
    assert FACEBOOK_COOKIE not in c.cookies
    assert c.get("/api/auth/facebook/callback", params={"code": "m4", "state": "x"}, follow_redirects=False) \
        .headers["location"] == "/dang-nhap?facebook=het-han"


def test_lien_ket_va_huy_o_trang_tai_khoan(tmp_path, db_url):
    c, mailer, fake = make_fb(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get("/api/account").json()["facebook"] == {"available": True, "linked": None}
    person(fake, "m5", "fb-5", "")
    r = facebook(c, "m5", intent="link", nxt="/tai-khoan")
    assert r.headers["location"] == "/tai-khoan?facebook=da-lien-ket"
    linked = c.get("/api/account").json()["facebook"]["linked"]
    assert linked["email"] == ""
    # Người khác không gắn trùng cùng một Facebook được
    c2, mailer2, fake2 = make_fb(tmp_path, db_url)
    new_user(c2, mailer2, "minh@vidu.vn")
    person(fake2, "m5", "fb-5", "")
    assert facebook(c2, "m5", intent="link", nxt="/tai-khoan").headers["location"] == "/tai-khoan?facebook=taken"
    # Hủy liên kết: đã có mật khẩu nên được
    assert c.post("/api/account/facebook/unlink", json={"confirm": True}).json() == {"unlinked": True}
    assert c.get("/api/account").json()["facebook"]["linked"] is None
    assert c.post("/api/account/facebook/unlink", json={}).status_code == 422   # cần confirm


def test_link_can_dang_nhap(tmp_path, db_url):
    c, _, _ = make_fb(tmp_path, db_url)
    r = c.get("/api/auth/facebook/start", params={"intent": "link"}, follow_redirects=False)
    assert r.headers["location"].startswith("/dang-nhap")
    assert c.get("/api/auth/facebook/start", params={"intent": "reauth"}, follow_redirects=False).status_code == 422


def test_lenh_xoa_du_lieu_go_lien_ket(tmp_path, db_url):
    c, mailer, fake = make_fb(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    person(fake, "m6", "fb-6", "")
    facebook(c, "m6", intent="link", nxt="/tai-khoan")
    c.cookies.clear()
    body = urlencode({"signed_request": signed({"algorithm": "HMAC-SHA256", "user_id": "fb-6"})}).encode()
    r = c.post("/api/auth/facebook/deletion", content=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    assert r.status_code == 200 and r.json()["confirmation_code"] and "xoa-facebook=" in r.json()["url"]
    auth = c.app.state.auth
    assert auth.identity(auth.account_by_email("lan@vidu.vn"), "facebook") is None
    assert auth.account_by_email("lan@vidu.vn") is not None            # tài khoản Paper2Pro vẫn còn
    bad = urlencode({"signed_request": signed({"algorithm": "HMAC-SHA256", "user_id": "fb-6"}, "khac")}).encode()
    assert c.post("/api/auth/facebook/deletion", content=bad).status_code == 400


def test_dang_nhap_admin_khong_lien_ket(tmp_path, db_url):
    from tests.test_auth import USER, agree, login
    c, _, _ = make_fb(tmp_path, db_url)
    assert login(c, USER).status_code == 200
    agree(c)
    assert c.get("/api/account").json()["facebook"]["available"] is False
