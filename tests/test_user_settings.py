"""Cài đặt cá nhân (#73): giao diện lưu theo tài khoản, chép vào cookie lúc lưu và lúc đăng nhập, tách người dùng."""
from __future__ import annotations

import pytest

from tests.test_accounts import PW, make, new_user
from tests.test_auth import login
from wyckoff.user_settings import THEME_COOKIE, SettingsStore


def test_store_mac_dinh_luu_va_tach_nguoi_dung(db):
    s = SettingsStore(db, "a")
    assert s.get().theme == "dark"
    assert s.set_theme("light").theme == "light"
    assert s.set_theme("system").theme == "system"
    assert s.get().theme == "system"
    assert s.for_user("b").get().theme == "dark"
    with pytest.raises(ValueError):
        s.set_theme("blue")


def test_api_luu_giao_dien_va_cookie(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get("/api/account/settings").json() == {"theme": "dark", "themes": ["dark", "light", "system"]}
    assert c.put("/api/account/settings", json={"theme": "blue"}).status_code == 422

    r = c.put("/api/account/settings", json={"theme": "light"})
    assert r.status_code == 200 and r.json()["theme"] == "light"
    assert r.cookies.get(THEME_COOKIE) == "light"
    assert c.get("/api/account/settings").json()["theme"] == "light"

    # Máy khác đăng nhập: nhận giao diện đã lưu qua cookie, không nháy màu ở lần tải đầu
    c.cookies.clear()
    r = login(c, "lan@vidu.vn", PW)
    assert r.status_code == 200 and r.cookies.get(THEME_COOKIE) == "light"

    new_user(c, mailer, "minh@vidu.vn")                      # người khác giữ mặc định
    assert c.get("/api/account/settings").json()["theme"] == "dark"


def test_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/account/settings").status_code == 401
    assert c.put("/api/account/settings", json={"theme": "light"}).status_code == 401
