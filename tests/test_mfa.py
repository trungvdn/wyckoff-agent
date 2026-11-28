"""Xác thực hai lớp (#78): TOTP theo RFC 6238, mã khôi phục, đăng nhập hai bước, xác nhận lại, bắt buộc với admin và
DNSE. Không gọi mạng; đồng hồ TOTP thay bằng `app.state.mfa_clock`."""
from __future__ import annotations

import base64
import time

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import PW, make, new_user, token_from
from tests.test_auth import PASSWORD, USER, agree, login
from wyckoff import mfa
from wyckoff.sealed import new_key
from wyckoff.web.app import MFA_COOKIE
from wyckoff.web.auth import COOKIE_NAME

RFC_SECRET = base64.b32encode(b"12345678901234567890").decode().rstrip("=")


# ------------------------------------------------------------------ TOTP và mã khôi phục

@pytest.mark.parametrize("t, code", [(59, "287082"), (1111111109, "081804"), (1111111111, "050471"),
                                     (1234567890, "005924"), (2000000000, "279037")])
def test_totp_theo_bo_so_mau_rfc6238(t, code):
    """Bộ số mẫu SHA-1 của RFC 6238 (8 chữ số), lấy 6 chữ số cuối như app xác thực."""
    assert mfa.totp(RFC_SECRET, t) == code
    assert mfa.match_step(RFC_SECRET, code, t) == t // 30


def test_cua_so_lech_mot_buoc_va_ma_sai():
    now = 1_700_000_000
    step = now // 30
    assert mfa.match_step(RFC_SECRET, mfa.totp(RFC_SECRET, now - 30), now) == step - 1
    assert mfa.match_step(RFC_SECRET, mfa.totp(RFC_SECRET, now + 30), now) == step + 1
    assert mfa.match_step(RFC_SECRET, mfa.totp(RFC_SECRET, now + 90), now) is None
    code = mfa.totp(RFC_SECRET, now)
    assert mfa.match_step(RFC_SECRET, f"{code[:3]} {code[3:]}", now) == step   # gõ kèm khoảng trắng
    assert mfa.match_step(RFC_SECRET, "12345", now) is None and mfa.match_step(RFC_SECRET, "abcdef", now) is None


def test_khoa_moi_va_uri_cho_app():
    secret = mfa.new_secret()
    assert len(secret) == 32 and secret != mfa.new_secret()
    uri = mfa.otpauth_uri(secret, "lan@vidu.vn")
    assert uri.startswith("otpauth://totp/Wyckoff%20Agent:lan@vidu.vn?secret=") and "issuer=Wyckoff%20Agent" in uri
    assert mfa.qr_svg(uri).startswith("<svg")
    assert mfa.group_secret("ABCDEFGH12") == "ABCD EFGH 12"


def test_ma_khoi_phuc():
    codes = mfa.new_recovery_codes()
    assert len(codes) == 10 == len(set(codes))
    assert all(len(x) == 11 and x[5] == "-" for x in codes)
    assert mfa.hash_recovery(codes[0]) == mfa.hash_recovery(codes[0].lower().replace("-", " "))
    assert not mfa.is_totp_code(codes[0]) and mfa.is_totp_code("123 456")


# ------------------------------------------------------------------ API

class Clock:
    def __init__(self) -> None:
        self.t = time.time()

    def __call__(self) -> float:
        return self.t

    def code(self, secret: str) -> str:
        """Mã của bước kế tiếp: mỗi bước chỉ dùng một lần nên lần gọi sau phải sang bước mới."""
        self.t += 30
        return mfa.totp(secret, self.t)


def client(tmp_path, db_url, monkeypatch, **kw) -> tuple[TestClient, object, Clock]:
    monkeypatch.setenv("WYCKOFF_DATA_KEY", new_key())
    c, mailer = make(tmp_path, db_url, **kw)
    clock = Clock()
    c.app.state.mfa_clock = clock
    assert login(c).status_code == 200
    agree(c)
    return c, mailer, clock


def enable(c: TestClient, clock: Clock) -> tuple[str, list[str]]:
    r = c.post("/api/account/mfa/setup", json={"confirm": True})
    assert r.status_code == 200, r.text
    setup = r.json()
    assert setup["qr_svg"].startswith("<svg") and setup["uri"].startswith("otpauth://totp/")
    secret = setup["secret"].replace(" ", "")
    assert c.post("/api/account/mfa/enable", json={"code": "000000"}).json()["code"] == "mfa_code_invalid"
    r = c.post("/api/account/mfa/enable", json={"code": clock.code(secret)})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["enabled"] and out["recovery_left"] == 10 and len(out["recovery_codes"]) == 10
    return secret, out["recovery_codes"]


def login_two_steps(c: TestClient, code: str, username: str = USER, password: str = PASSWORD):
    c.cookies.clear()
    r = login(c, username, password)
    assert r.status_code == 200 and r.json()["mfa_required"] and not r.json()["authenticated"]
    assert COOKIE_NAME not in c.cookies and MFA_COOKIE in r.headers["set-cookie"]
    return c.post("/api/auth/login/mfa", json={"code": code})


def test_bat_hai_lop_roi_dang_nhap_hai_buoc(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    assert c.get("/api/account/mfa").json() == {"available": True, "enabled": False, "enabled_at": None,
                                                "recovery_left": 0, "required": False, "enforced": False}
    secret, _ = enable(c, clock)
    assert c.get("/api/portfolio").status_code == 200          # phiên đang dùng vẫn còn
    c.cookies.clear()
    r = login(c)
    assert r.json()["mfa_required"]
    assert c.get("/api/portfolio").status_code == 401           # chưa qua bước hai thì chưa có phiên
    assert c.post("/api/auth/login/mfa", json={"code": "123456"}).json()["code"] == "mfa_code_invalid"
    r = c.post("/api/auth/login/mfa", json={"code": clock.code(secret)})
    assert r.status_code == 200 and r.json()["authenticated"] and r.json()["mfa"]
    assert c.get("/api/portfolio").status_code == 200
    assert c.post("/api/auth/login/mfa", json={"code": clock.code(secret)}).status_code == 401   # cookie chờ dùng một lần


def test_ma_totp_khong_dung_lai_duoc(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    secret, _ = enable(c, clock)
    code = clock.code(secret)
    assert login_two_steps(c, code).status_code == 200
    r = login_two_steps(c, code)
    assert r.status_code == 400 and r.json()["code"] == "mfa_code_invalid"


def test_ma_khoi_phuc_dung_mot_lan(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    _, codes = enable(c, clock)
    assert login_two_steps(c, codes[0].lower()).status_code == 200
    assert c.get("/api/account/mfa").json()["recovery_left"] == 9
    assert login_two_steps(c, codes[0]).status_code == 400


def test_buoc_hai_het_han_va_sai_nhieu_lan(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    secret, _ = enable(c, clock)
    c.cookies.clear()
    assert c.post("/api/auth/login/mfa", json={"code": clock.code(secret)}).json()["code"] == "mfa_challenge_expired"
    login(c)
    auth = c.app.state.auth
    real = auth._now
    auth._now = lambda: real() + 301
    assert c.post("/api/auth/login/mfa", json={"code": clock.code(secret)}).json()["code"] == "mfa_challenge_expired"
    auth._now = real
    login(c)
    for _ in range(5):
        assert c.post("/api/auth/login/mfa", json={"code": "000000"}).status_code == 400
    assert c.post("/api/auth/login/mfa", json={"code": clock.code(secret)}).status_code == 429


def test_bat_hai_lop_dang_xuat_thiet_bi_khac(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    other = TestClient(c.app)
    assert login(other).status_code == 200
    assert other.get("/api/portfolio").status_code == 200
    enable(c, clock)
    assert other.get("/api/portfolio").status_code == 401
    assert c.get("/api/portfolio").status_code == 200


def test_xac_nhan_lai_truoc_thao_tac_nhay_cam(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    auth = c.app.state.auth
    real = auth._now
    auth._now = lambda: real() + 601                            # đăng nhập đã quá 10 phút
    r = c.post("/api/account/mfa/setup", json={"confirm": True})
    assert r.status_code == 403 and r.json()["code"] == "reauth_required"
    assert c.post("/api/auth/reauth", json={"password": "sai-mat-khau"}).json()["code"] == "wrong_password"
    assert c.post("/api/auth/reauth", json={"password": PASSWORD}).status_code == 200
    secret, _ = enable(c, clock)
    auth._now = lambda: real() + 1300
    assert c.post("/api/account/mfa/recovery", json={"confirm": True}).json()["code"] == "reauth_required"
    assert c.post("/api/auth/reauth", json={"password": PASSWORD}).json()["code"] == "mfa_code_required"
    assert c.post("/api/auth/reauth", json={"code": clock.code(secret)}).status_code == 200
    r = c.post("/api/account/mfa/recovery", json={"confirm": True})
    assert r.status_code == 200 and len(r.json()["recovery_codes"]) == 10
    r = c.post("/api/account/mfa/disable", json={"confirm": True})
    assert r.status_code == 200 and not r.json()["enabled"]
    c.cookies.clear()
    assert login(c).json()["authenticated"]                    # tắt rồi thì đăng nhập một bước


def test_bat_buoc_voi_admin(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch, mfa_enforce=True)
    r = c.get("/api/portfolio")
    assert r.status_code == 403 and r.json()["code"] == "mfa_setup_required"
    assert c.get("/api/realtime").json()["code"] == "mfa_setup_required"
    assert c.get("/api/account").status_code == 200 and c.get("/api/account/mfa").json()["required"]
    enable(c, clock)
    assert c.get("/api/portfolio").status_code == 200
    assert c.get("/api/realtime").status_code == 200
    r = c.post("/api/account/mfa/disable", json={"confirm": True})
    assert r.status_code == 409 and r.json()["code"] == "mfa_required"


def test_bat_buoc_voi_route_dnse_cua_nguoi_dung(tmp_path, db_url, monkeypatch):
    from tests.test_dnse import plans_with_broker   # Kết nối DNSE tạm chỉ admin: cần gói có `broker`
    c, mailer, clock = client(tmp_path, db_url, monkeypatch, mfa_enforce=True, plans_path=plans_with_broker(tmp_path))
    new_user(c, mailer, "lan@vidu.vn", plan="month")
    agree(c)
    assert c.get("/api/portfolio").status_code == 200           # người dùng thường: tùy chọn
    r = c.get("/api/broker/dnse")
    assert r.status_code == 403 and r.json()["code"] == "mfa_setup_required"
    assert not c.get("/api/account/mfa").json()["required"]
    enable(c, clock)
    assert c.get("/api/broker/dnse").status_code == 200


def test_dat_lai_mat_khau_khong_bo_qua_hai_lop(tmp_path, db_url, monkeypatch):
    c, mailer, clock = client(tmp_path, db_url, monkeypatch)
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    secret, _ = enable(c, clock)
    assert c.post("/api/auth/forgot", json={"email": "lan@vidu.vn"}).json() == {"sent": True}
    c.cookies.clear()
    r = c.post("/api/auth/reset", json={"token": token_from(mailer.sent[-1]), "password": "mat-khau-moi-cua-lan"})
    assert r.status_code == 200 and r.json()["mfa_login"] and not r.json()["authenticated"]
    assert COOKIE_NAME not in c.cookies and c.get("/api/portfolio").status_code == 401
    assert login(c, "lan@vidu.vn", PW).status_code == 401
    assert login_two_steps(c, clock.code(secret), "lan@vidu.vn", "mat-khau-moi-cua-lan").status_code == 200


def test_khoa_va_ma_khong_luu_ban_ro(tmp_path, db_url, monkeypatch):
    c, _, clock = client(tmp_path, db_url, monkeypatch)
    secret, codes = enable(c, clock)
    db = c.app.state.auth._db
    with db.connect() as conn:
        dump = repr(conn.execute("SELECT * FROM user_secrets").fetchall())
        dump += repr(conn.execute("SELECT * FROM auth_recovery_codes").fetchall())
    assert secret not in dump and all(code not in dump and code.replace("-", "") not in dump for code in codes)
    assert secret not in repr(c.get("/api/account/mfa").json())


def test_chua_co_khoa_du_lieu_thi_bao_503(tmp_path, db_url, monkeypatch):
    from wyckoff import alerts, secret_files
    monkeypatch.delenv("WYCKOFF_DATA_KEY", raising=False)
    monkeypatch.setattr(alerts, "read_env_file", lambda path: {})
    monkeypatch.setattr(secret_files, "read_secret", lambda name, *a, **kw: None)
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    r = c.post("/api/account/mfa/setup", json={"confirm": True})
    assert r.status_code == 503 and r.json()["code"] == "data_key_missing"


def test_script_dat_lai_hai_lop(tmp_path, db_url, monkeypatch, capsys):
    import importlib.util
    import sys
    from pathlib import Path

    c, _, clock = client(tmp_path, db_url, monkeypatch)
    enable(c, clock)
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", db_url)
    spec = importlib.util.spec_from_file_location("reset_mfa", Path(__file__).resolve().parents[1] / "scripts" / "reset_mfa.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    monkeypatch.setattr(sys, "argv", ["reset_mfa.py", USER, "--dry-run"])
    assert script.main() == 0
    assert c.get("/api/account/mfa").json()["enabled"]          # dry-run không ghi gì
    monkeypatch.setattr(sys, "argv", ["reset_mfa.py", USER])
    assert script.main() == 0
    out = capsys.readouterr().out
    assert "Đã tắt hai lớp" in out
    assert c.get("/api/portfolio").status_code == 401           # mọi phiên bị đăng xuất
    r = login(c)
    assert r.json()["authenticated"] and not r.json()["mfa"]
    assert c.app.state.auth.mfa_status(c.app.state.auth.account_by_login(USER))["recovery_left"] == 0
