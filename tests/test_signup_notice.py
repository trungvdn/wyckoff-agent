"""Tin báo admin khi có người dùng mới (docs/accounts.md#báo-admin-khi-có-người-dùng-mới): chỉ khi email được xác minh lần
đầu, mỗi tài khoản một tin, ở mọi đường đăng ký. Notifier giả, không gọi mạng."""
from __future__ import annotations

import logging
import urllib.error
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import PW, VERSIONS, activate, make, signup, token_from
from tests.test_facebook_login import facebook, make_fb
from tests.test_facebook_login import person as fb_person
from tests.test_feedback import FakeNotifier
from tests.test_google_login import google, make_google
from tests.test_google_login import person as g_person
from tests.test_trial import site, start
from wyckoff.signup_notice import make_signup_notifier, signup_text

VN = ZoneInfo("Asia/Ho_Chi_Minh")
EMAIL = "lan@vidu.vn"


def hook_of(c) -> FakeNotifier:
    c.app.state.signup_notifier = hook = FakeNotifier()
    return hook


def test_noi_dung_tin_gio_viet_nam():
    text = signup_text(EMAIL, "2026-12-31T17:05:00+00:00", "awaiting_invite", VN, method="Google", from_trial=True)
    assert text.splitlines() == [
        "[Paper2Pro] Người dùng mới đăng ký", "Email: lan@vidu.vn", "Thời gian đăng ký: 01/01/2027 00:05 (giờ Việt Nam)",
        "Cách đăng ký: Google · từ chơi thử", "Trạng thái: đã xác minh email, chờ nhập mã mời"]


def test_ma_moi_chi_bao_khi_nhap_dung_ma(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    hook = hook_of(c)
    assert signup(c, "bo-do@vidu.vn", "").status_code == 202   # đăng ký dở: không bao giờ báo
    assert signup(c, EMAIL, "").status_code == 202
    assert hook.sent == []
    assert signup(c, EMAIL, "").status_code == 202              # đăng ký lại cùng email
    assert c.post("/api/auth/activate", json={"code": "WYK-SAI1-SAI2"}).status_code == 400
    assert hook.sent == []
    activate(c, mailer)
    assert len(hook.sent) == 1
    assert f"Email: {EMAIL}\n" in hook.sent[0] and "Cách đăng ký: email\n" in hook.sent[0] and "đang hoạt động" in hook.sent[0]
    assert "WYK-" not in hook.sent[0]


def test_che_do_mo_bao_khi_bam_link_mot_lan(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, signup_mode="open")
    hook = hook_of(c)
    signup(c, EMAIL, "")
    assert hook.sent == []
    token = token_from(mailer.sent[-1])
    assert c.post("/api/auth/verify", json={"token": token}).status_code == 200
    assert c.post("/api/auth/verify", json={"token": token}).status_code == 400
    assert len(hook.sent) == 1
    # Quên mật khẩu sau khi đã xác minh không phải người dùng mới
    c.post("/api/auth/forgot", json={"email": EMAIL})
    assert c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": PW}).status_code == 200
    assert len(hook.sent) == 1


def test_dat_lai_mat_khau_truoc_khi_xac_minh_cung_bao(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, signup_mode="open")
    hook = hook_of(c)
    signup(c, EMAIL, "")
    c.post("/api/auth/forgot", json={"email": EMAIL})
    assert c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": PW}).status_code == 200
    assert len(hook.sent) == 1


def test_google_ma_moi_bao_ngay_va_khong_bao_lai_khi_kich_hoat(tmp_path, db_url):
    c, mailer, fake = make_google(tmp_path, db_url)
    hook = hook_of(c)
    g_person(fake, "ma", "g-1", EMAIL)
    assert google(c, "ma").headers["location"] == "/kich-hoat"
    assert len(hook.sent) == 1 and "Cách đăng ký: Google\n" in hook.sent[0] and "chờ nhập mã mời" in hook.sent[0]
    assert mailer.sent[-1][0] == EMAIL                          # email mã mời vẫn gửi cùng lượt
    activate(c, mailer, VERSIONS)
    c.cookies.clear()
    google(c, "ma")
    assert len(hook.sent) == 1


@pytest.mark.parametrize("mode", ["open", "invite"])
def test_dang_ky_mat_khau_roi_vao_bang_google(tmp_path, db_url, mode):
    """Đăng nhập Google chứng minh email của tài khoản đăng ký dở, ở cả nhánh vào thẳng và nhánh chờ mã mời."""
    c, _, fake = make_google(tmp_path, db_url, signup_mode=mode)
    hook = hook_of(c)
    signup(c, EMAIL, "")
    g_person(fake, "ma", "g-1", EMAIL)
    google(c, "ma")
    assert len(hook.sent) == 1


def test_google_che_do_mo_bao_sau_khi_dong_y_dieu_khoan(tmp_path, db_url):
    c, _, fake = make_google(tmp_path, db_url, signup_mode="open")
    hook = hook_of(c)
    g_person(fake, "ma", "g-1", EMAIL)
    assert google(c, "ma").headers["location"] == "/dang-ky/google"
    assert hook.sent == []
    assert c.post("/api/auth/google/signup", json={"versions": VERSIONS, "confirm": True}).status_code == 200
    assert len(hook.sent) == 1


def test_facebook_chi_bao_khi_nhap_ma(tmp_path, db_url):
    c, mailer, fake = make_fb(tmp_path, db_url)
    hook = hook_of(c)
    fb_person(fake, "ma", "fb-1", EMAIL)
    facebook(c, "ma")
    assert hook.sent == []
    activate(c, mailer, VERSIONS)
    assert len(hook.sent) == 1 and "Cách đăng ký: Facebook\n" in hook.sent[0]


def test_tu_choi_thu_ghi_trong_tin(tmp_path, db_url):
    c, mailer = site(tmp_path, db_url)
    hook = hook_of(c)
    start(c)
    signup(c, EMAIL, "")
    activate(c, mailer)
    assert len(hook.sent) == 1 and "Cách đăng ký: email · từ chơi thử\n" in hook.sent[0]


def test_url_sai_va_loi_gui_khong_lo_token(monkeypatch, caplog):
    assert make_signup_notifier(" ") is None
    with pytest.raises(ValueError, match="WYCKOFF_SIGNUP_WEBHOOK_URL"):
        make_signup_notifier("http://example.com/hook")

    def fail(*a, **kw):
        raise urllib.error.URLError("mất mạng")

    monkeypatch.setattr("urllib.request.urlopen", fail)
    with caplog.at_level(logging.WARNING):
        make_signup_notifier("https://api.telegram.org/bot1:bi-mat/sendMessage?chat_id=5").send(f"Email: {EMAIL}")
    assert "đăng ký" in caplog.text and "bi-mat" not in caplog.text and EMAIL not in caplog.text
