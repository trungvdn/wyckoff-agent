"""Cài đặt cá nhân (#73): giao diện lưu theo tài khoản, chép vào cookie lúc lưu và lúc đăng nhập, tách người dùng."""
from __future__ import annotations

import base64

import pytest

from tests.test_accounts import PW, make, new_user
from tests.test_auth import login
from wyckoff.user_settings import AVATAR_MAX_BYTES, THEME_COOKIE, Profile, SettingsStore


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


def test_bo_cuc_the_vi_mo_theo_vung_va_nguoi_dung(db):
    s = SettingsStore(db, "a")
    assert s.macro_cards("vn") is None
    s.set_macro_cards("vn", ["vn_cpi_yoy", "vn_exports"])
    s.set_macro_cards("world", ["brent"])
    assert s.macro_cards("vn") == ["vn_cpi_yoy", "vn_exports"] and s.macro_cards("world") == ["brent"]
    assert s.get().theme == "dark"                            # lưu bố cục không đổi giao diện
    s.set_theme("light")
    s.set_macro_cards("vn", None)                             # về mặc định, vùng khác giữ nguyên
    assert s.macro_cards("vn") is None and s.macro_cards("world") == ["brent"] and s.get().theme == "light"
    assert s.for_user("b").macro_cards("world") is None


def test_them_cot_bo_cuc_tu_bang_cu(db):
    """Bảng user_settings kiểu cũ (chỉ bước 1) vẫn giữ giao diện đã lưu sau khi thêm cột macro_cards."""
    with db.connect(write=True) as c:
        c.execute("CREATE TABLE user_settings (user_key TEXT PRIMARY KEY, theme TEXT NOT NULL, updated TEXT NOT NULL)")
        c.execute("INSERT INTO user_settings VALUES ('a', 'light', '2026-11-01T00:00:00+00:00')")
    s = SettingsStore(db, "a")
    assert s.get().theme == "light" and s.macro_cards("vn") is None
    s.set_macro_cards("vn", ["vn_gdp_yoy"])
    assert s.macro_cards("vn") == ["vn_gdp_yoy"] and s.get().theme == "light"


def test_api_bo_cuc_the_vi_mo(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/macro?region=world").json()
    assert body["layout"]["custom"] is False and len(body["indicators"]) == 7
    assert "vix" not in [x["key"] for x in body["catalog"]]       # có bản quyền, bỏ khỏi danh mục (#84)
    cards = body["layout"]["cards"] + ["wti", "usd_jpy"]
    r = c.put("/api/macro/layout", json={"region": "world", "cards": cards})
    assert r.status_code == 200 and [x["key"] for x in r.json()["indicators"]] == cards
    assert c.get("/api/macro?region=world").json()["layout"] == {
        "cards": cards, "custom": True, "defaults": body["layout"]["defaults"]}
    assert c.get("/api/macro?region=vn").json()["layout"]["custom"] is False

    for bad in ([], ["brent", "brent"], ["vn_cpi_yoy"], ["khong_co"]):
        assert c.put("/api/macro/layout", json={"region": "world", "cards": bad}).status_code == 422
    assert c.put("/api/macro/layout", json={"region": "eu", "cards": ["brent"]}).status_code == 422

    new_user(c, mailer, "minh@vidu.vn")                        # người khác giữ mặc định
    assert c.get("/api/macro?region=world").json()["layout"]["custom"] is False

    c.cookies.clear()
    login(c, "lan@vidu.vn", PW)
    assert c.put("/api/macro/layout", json={"region": "world", "cards": None}).json()["layout"]["custom"] is False


def test_dang_ky_nhan_thong_bao_khoa_sap_ra_mat(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    url = "/api/account/course-waitlist"
    assert c.get(url).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get(url).json() == {"courses": []}
    assert c.put(url, json={"course": "rui-ro", "on": True}).json() == {"courses": ["rui-ro"]}
    assert c.put(url, json={"course": "ky-thuat", "on": True}).json() == {"courses": ["ky-thuat", "rui-ro"]}
    assert c.put(url, json={"course": "rui-ro", "on": False}).json() == {"courses": ["ky-thuat"]}
    assert c.put(url, json={"course": "khong-co", "on": True}).status_code == 404
    assert c.get("/api/account/settings").json()["theme"] == "dark"      # không đổi cài đặt khác
    new_user(c, mailer, "minh@vidu.vn")                                  # người khác không thấy
    assert c.get(url).json() == {"courses": []}


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


def test_ho_so_ten_va_anh_dai_dien(db):
    s = SettingsStore(db, "a")
    assert s.profile() == Profile()
    assert s.set_display_name("  Trung \t Võ\n ").display_name == "Trung Võ"
    assert s.set_display_name("").display_name is None             # rỗng: về tên đăng nhập
    with pytest.raises(ValueError):
        s.set_display_name("x" * 41)
    s.set_display_name("Lan")
    s.set_theme("light")                                            # đổi giao diện không xóa hồ sơ
    assert s.profile().display_name == "Lan" and s.get().theme == "light"

    p = s.set_avatar_preset("dai-bang")
    assert p.avatar == "preset:dai-bang" and p.display_name == "Lan"
    with pytest.raises(ValueError):
        s.set_avatar_preset("khong-co")
    with pytest.raises(ValueError):
        s.set_avatar_preset("ten-lua")                              # bộ cũ không còn cho chọn
    with s._connect(write=True) as c:
        s._upsert(c, {"avatar": "preset:ten-lua"})
    assert s.profile().avatar == "preset:ten-lua"                   # ai đã chọn từ trước vẫn giữ
    assert s.avatar_image() is None

    p = s.set_avatar_image(JPEG)
    assert p.avatar == "image" and s.avatar_image() == ("image/jpeg", JPEG)
    with pytest.raises(ValueError):
        s.set_avatar_image(b"<svg/>")                               # chỉ PNG, JPEG, WebP theo chữ ký file
    with pytest.raises(ValueError):
        s.set_avatar_image(PNG + b"\x00" * AVATAR_MAX_BYTES)
    assert s.set_avatar_preset(None).avatar is None and s.avatar_image() is None
    assert s.for_user("b").profile() == Profile()


def test_api_ho_so_va_phien(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/account/profile").json()
    assert body["display_name"] is None and body["avatar"] == {"kind": "initials", "preset": None, "url": None}
    assert "dai-bang" in body["presets"] and "hat-mam" not in body["presets"] and body["name_max"] == 40

    assert c.put("/api/account/profile", json={"display_name": "x" * 41}).status_code == 422
    r = c.put("/api/account/profile", json={"display_name": " Lan  Anh "})
    assert r.status_code == 200 and r.json()["display_name"] == "Lan Anh"
    assert c.get("/api/auth/session").json()["profile"]["display_name"] == "Lan Anh"

    assert c.put("/api/account/avatar", json={"preset": "khong-co"}).status_code == 422
    assert c.put("/api/account/avatar", json={"preset": "cu"}).json()["avatar"]["preset"] == "cu"
    assert c.get("/api/account/avatar").status_code == 404

    assert c.put("/api/account/avatar", json={"image": "khong-phai-base64!"}).status_code == 422
    assert c.put("/api/account/avatar", json={"image": base64.b64encode(b"GIF89a....").decode()}).status_code == 422
    r = c.put("/api/account/avatar", json={"image": base64.b64encode(PNG).decode()})
    url = r.json()["avatar"]["url"]
    assert r.json()["avatar"]["kind"] == "image" and url.startswith("/api/account/avatar?v=")
    img = c.get(url)
    assert img.status_code == 200 and img.content == PNG and img.headers["content-type"] == "image/png"
    assert c.get("/api/auth/session").json()["profile"]["avatar"]["url"] == url

    new_user(c, mailer, "minh@vidu.vn")                      # người khác không thấy ảnh, tên của Lan
    assert c.get("/api/account/avatar").status_code == 404
    assert c.get("/api/account/profile").json()["display_name"] is None
