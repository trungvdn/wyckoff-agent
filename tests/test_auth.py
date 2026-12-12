"""Đăng nhập: băm mật khẩu, phiên, khóa tạm, và khóa /api/* khi chưa đăng nhập. Không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff.web import auth as auth_mod
from wyckoff.web.app import Settings, create_app, is_public_path
from wyckoff.web.auth import COOKIE_NAME, LOCK_SECONDS, MAX_FAILURES, Auth, AuthConfigError, hash_password, verify_password
from wyckoff.web.ratelimit import RateLimiter

USER, PASSWORD = "trung", "mat-khau-thu-nghiem"
# N nhỏ để test nhanh; định dạng chuỗi băm vẫn như thật
HASH = hash_password(PASSWORD, n=2 ** 4)


class Clock:
    def __init__(self) -> None:
        self.t = 1_000_000.0

    def __call__(self) -> float:
        return self.t


def make_auth(db, **kw) -> Auth:
    return Auth(USER, HASH, db, **kw)


def settings(tmp_path, db_url: str, **kw) -> Settings:
    """Settings cho test: Postgres trên schema riêng của test (fixture `db_url`)."""
    base = dict(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=db_url, mfa_enforce=False)
    return Settings(**{**base, **kw})


@pytest.fixture
def client(tmp_path, db_url) -> TestClient:
    return TestClient(create_app(settings(tmp_path, db_url, auth_user=USER, auth_password_hash=HASH)))


def login(c: TestClient, username: str = USER, password: str = PASSWORD):
    return c.post("/api/auth/login", json={"username": username, "password": password})


def agree(c: TestClient) -> None:
    """Đồng ý điều khoản bản hiện hành (#40) để mở các route dữ liệu."""
    docs = c.get("/api/legal").json()
    r = c.post("/api/legal/consent", json={"confirm": True, "versions": {d["slug"]: d["version"] for d in docs}})
    assert r.status_code == 200


# ------------------------------------------------------------------ băm mật khẩu

def test_hash_roundtrip_and_format():
    assert verify_password(PASSWORD, HASH)
    assert not verify_password(PASSWORD + "x", HASH)
    assert HASH.startswith("scrypt:16:8:1:") and "$" not in HASH   # `$` bị Docker Compose thay thế trong .env
    assert hash_password(PASSWORD, n=2 ** 4) != HASH                # salt ngẫu nhiên


def test_default_hash_cost():
    assert hash_password(PASSWORD).startswith("scrypt:32768:8:1:")


@pytest.mark.parametrize("bad", ["", "plain", "scrypt:16:8:1:abc", "bcrypt:16:8:1:AAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAA",
                                 "scrypt:15:8:1:AAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAA",        # N không phải lũy thừa của 2
                                 "scrypt:1048576:8:1:AAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAA"])  # N quá lớn
def test_bad_hash_never_verifies(bad):
    assert not verify_password(PASSWORD, bad)


# ------------------------------------------------------------------ cấu hình

def test_disabled_when_not_configured(db):
    a = Auth("", "", db)
    assert not a.enabled and a.valid(None)
    with db.connect() as c:
        assert "accounts" not in c.tables()      # chưa bật đăng nhập thì không tạo bảng


def test_required_without_account_refuses_to_start(tmp_path, db, db_url):
    with pytest.raises(AuthConfigError):
        Auth("", "", db, required=True)
    with pytest.raises(AuthConfigError):
        create_app(settings(tmp_path, db_url, auth_required=True))


@pytest.mark.parametrize("user, pw_hash", [(USER, ""), ("", HASH), (USER, "khong-phai-chuoi-bam")])
def test_incomplete_or_invalid_config_refuses_to_start(db, user, pw_hash):
    with pytest.raises(AuthConfigError):
        Auth(user, pw_hash, db)


# ------------------------------------------------------------------ phiên

def test_session_lifecycle(db):
    clock = Clock()
    a = make_auth(db, session_days=1, now=clock)
    assert a.login(USER, "sai") is None and a.login("khac", PASSWORD) is None
    token = a.login(USER, PASSWORD)
    assert token and a.valid(token) and not a.valid(token + "x") and not a.valid(None)
    clock.t += 86400 + 1
    assert not a.valid(token)                    # hết hạn
    token = a.login(USER, PASSWORD)
    a.logout(token)
    assert not a.valid(token)


def test_token_stored_hashed_and_survives_restart(db):
    token = make_auth(db).login(USER, PASSWORD)
    with db.connect() as c:
        stored = [r[0] for r in c.execute("SELECT token_hash FROM sessions").fetchall()]
    assert stored and token not in stored
    assert make_auth(db).valid(token)      # khởi động lại vẫn còn phiên


def test_changing_password_invalidates_sessions(db):
    token = make_auth(db).login(USER, PASSWORD)
    changed = Auth(USER, hash_password("mat-khau-moi-khac", n=2 ** 4), db)
    assert not changed.valid(token)


def test_rate_limiter_window():
    """Bộ đếm thử lại theo cửa sổ trượt: hết lượt thì phải chờ, hết cửa sổ thì thử được tiếp."""
    clock = Clock()
    rl = RateLimiter(now=clock)
    for _ in range(MAX_FAILURES):
        assert rl.hit("k", MAX_FAILURES, LOCK_SECONDS) == 0
    assert rl.hit("k", MAX_FAILURES, LOCK_SECONDS) == LOCK_SECONDS
    assert rl.blocked("k", MAX_FAILURES, LOCK_SECONDS) == LOCK_SECONDS and rl.blocked("khac", 1, 10) == 0
    clock.t += LOCK_SECONDS
    assert rl.hit("k", MAX_FAILURES, LOCK_SECONDS) == 0
    rl.reset("k")
    assert rl.blocked("k", 1, 10) == 0


# ------------------------------------------------------------------ API

def test_api_open_when_auth_disabled(tmp_path, db_url):
    c = TestClient(create_app(settings(tmp_path, db_url)))
    assert c.get("/api/portfolio").status_code == 200
    assert c.get("/api/auth/session").json() == {"enabled": False, "authenticated": True, "username": None, "email": None,
                                                 "role": None, "signup": "off", "consent_pending": False,
                                                     "mfa": False, "mfa_setup_required": False, "trial": None, "trial_enabled": False, "soon_pages": False, "analysis_demo_only": False,
                                                     "google": False, "facebook": False, "has_password": False,
                                                     "trial_capital": None, "profile": {"display_name": None, "avatar": {"kind": "initials", "preset": None, "url": None}}}
    assert login(c).status_code == 409


def test_every_route_locked_except_public(client):
    """Duyệt mọi route đã đăng ký, để route thêm sau này cũng mặc định bị khóa."""
    checked = 0
    for route in client.app.routes:
        path = getattr(route, "path", "")
        if is_public_path(path):
            continue
        url = path.replace("{symbol}", "DEMO").replace("{filter_id}", "1").replace("{rule_id}", "1")
        url = url.replace("{order_id}", "1").replace("{invoice_id}", "1")
        for method in getattr(route, "methods", None) or {"GET"}:
            r = client.request(method, url, follow_redirects=False)
            assert r.status_code == 401, (method, path, r.status_code)
            checked += 1
    assert checked > 35
    r = client.get("/api/portfolio")
    assert r.json()["detail"].startswith("Chưa đăng nhập")
    assert r.headers["X-Content-Type-Options"] == "nosniff"   # 401 vẫn có header bảo mật
    assert client.get("/api/khong-co").status_code == 401     # đường dẫn lạ cũng không lộ 404


def test_public_paths(client):
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/auth/session").json() == {"enabled": True, "authenticated": False, "username": None,
                                                      "email": None, "role": None, "signup": "invite",
                                                      "consent_pending": False, "mfa": False, "mfa_setup_required": False, "trial": None,
                                                      "google": False, "facebook": False, "has_password": False,
                                                      "trial_enabled": False, "soon_pages": False, "analysis_demo_only": False, "trial_capital": None,
                                                      "profile": None}
    assert client.get("/api/legal").status_code == 200 and client.get("/api/legal/mien-tru").status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    # Thẻ chia sẻ (#86): công khai theo tiền tố, token lạ trả 404 thay vì 401
    assert client.get("/api/share/khongcothenaykhongco").status_code == 404
    assert client.post("/api/share/khongcothenaykhongco/open").status_code == 204
    assert client.get("/api/share/../contests").status_code in (401, 404)


def test_login_sets_cookie_and_unlocks(client):
    r = login(client)
    assert r.status_code == 200 and r.json() == {"enabled": True, "authenticated": True, "username": USER, "email": None,
                                                 "role": "admin", "signup": "invite", "consent_pending": True, "mfa": False,
                                                 "mfa_setup_required": False, "trial": None, "trial_enabled": False, "soon_pages": False, "analysis_demo_only": False, "trial_capital": None,
                                                 "google": False, "facebook": False, "has_password": True, "profile": {"display_name": None, "avatar": {"kind": "initials", "preset": None, "url": None}}}
    cookie = r.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE_NAME}=") and "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert "Max-Age=2592000" in cookie and "Secure" not in cookie
    assert PASSWORD not in r.text and HASH not in r.text
    agree(client)
    assert client.get("/api/portfolio").status_code == 200
    assert client.get("/api/auth/session").json()["authenticated"] is True


def test_login_failures(client):
    assert login(client, password="sai-mat-khau").status_code == 401
    r = login(client, username="nguoi-khac")
    assert r.status_code == 401 and r.json()["detail"] == "Email hoặc mật khẩu không đúng."
    assert "set-cookie" not in r.headers
    assert client.post("/api/auth/login", data={"username": USER, "password": PASSWORD}).status_code == 422  # phải là JSON
    assert client.post("/api/auth/login", json={"username": USER, "password": "x" * 300}).status_code == 422
    assert client.get("/api/portfolio").status_code == 401


def test_login_lockout_returns_429(client):
    for _ in range(MAX_FAILURES):
        assert login(client, password="sai-mat-khau").status_code == 401
    r = login(client)
    assert r.status_code == 429 and r.headers["Retry-After"] == str(LOCK_SECONDS)
    assert "Thử lại sau" in r.json()["detail"]
    client.app.state.limiter.reset(f"login-fail:{USER}")
    assert login(client).status_code == 200


def test_success_resets_failure_count(client):
    for _ in range(MAX_FAILURES - 1):
        login(client, password="sai-mat-khau")
    assert login(client).status_code == 200
    for _ in range(MAX_FAILURES - 1):
        login(client, password="sai-mat-khau")
    assert login(client).status_code == 200


def test_logout_ends_session(client):
    token = login(client).cookies[COOKIE_NAME]
    r = client.post("/api/auth/logout")
    assert r.status_code == 204 and f'{COOKIE_NAME}=""' in r.headers["set-cookie"]
    client.cookies.set(COOKIE_NAME, token)       # cookie cũ bị lấy lại cũng không dùng được
    assert client.get("/api/portfolio").status_code == 401


def test_forged_cookie_rejected(client):
    client.cookies.set(COOKIE_NAME, "khong-phai-token")
    assert client.get("/api/portfolio").status_code == 401


def test_secure_cookie_flag(tmp_path, db_url):
    c = TestClient(create_app(settings(tmp_path, db_url, auth_user=USER, auth_password_hash=HASH, auth_cookie_secure=True)),
                   base_url="https://testserver")
    assert "Secure" in login(c).headers["set-cookie"]


# ------------------------------------------------------------------ cấu hình từ .env và script

def test_settings_read_auth_from_env(monkeypatch):
    monkeypatch.setenv("WYCKOFF_AUTH_USER", USER)
    monkeypatch.setenv("WYCKOFF_AUTH_PASSWORD_HASH", HASH)
    s = Settings()
    assert (s.auth_user, s.auth_password_hash) == (USER, HASH)


def _script():
    spec = importlib.util.spec_from_file_location("set_password", Path(__file__).resolve().parents[1] / "scripts" / "set_password.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_set_password_script_writes_env(tmp_path, monkeypatch, capsys):
    mod = _script()
    env = tmp_path / ".env"
    env.write_bytes("TELEGRAM_CHAT_ID=1\r\nWYCKOFF_AUTH_USER=cu\r\n".encode())
    monkeypatch.setattr(mod, "hash_password", lambda pw: hash_password(pw, n=2 ** 4))
    monkeypatch.setattr(mod.getpass, "getpass", lambda prompt="": PASSWORD)
    monkeypatch.setattr("sys.argv", ["set_password.py", "--user", USER, "--write", "--env-file", str(env)])
    assert mod.main() == 0
    assert PASSWORD not in capsys.readouterr().out
    lines = env.read_bytes().decode().split("\r\n")      # giữ CRLF và các dòng khác
    assert lines[0] == "TELEGRAM_CHAT_ID=1" and lines[1] == f"WYCKOFF_AUTH_USER={USER}"
    stored = lines[2].split("=", 1)
    assert stored[0] == "WYCKOFF_AUTH_PASSWORD_HASH" and verify_password(PASSWORD, stored[1])
    assert PASSWORD not in env.read_text(encoding="utf-8")


def test_set_password_script_rejects_short_password(monkeypatch, capsys):
    mod = _script()
    monkeypatch.setattr(mod.getpass, "getpass", lambda prompt="": "ngan")
    monkeypatch.setattr("sys.argv", ["set_password.py", "--user", USER])
    assert mod.main() == 2
    assert f"{auth_mod.MIN_PASSWORD_CHARS}" in capsys.readouterr().err


def test_cau_hinh_giam_sat_trinh_duyet_khong_can_dang_nhap(client, monkeypatch):
    """GET /api/telemetry (docs/monitoring.md#trình-duyệt): trang đăng nhập cũng bắt lỗi; ID ẩn danh chỉ khi đã đăng nhập."""
    from wyckoff import telemetry
    assert client.get("/api/telemetry").json() == {}             # máy chủ chưa bật Application Insights
    monkeypatch.setitem(telemetry._state, "enabled", True)
    monkeypatch.setitem(telemetry._state, "conn", "InstrumentationKey=k")
    monkeypatch.setitem(telemetry._state, "key", telemetry.derive_key("k" * 32))
    assert client.get("/api/telemetry").json() == {"connection_string": "InstrumentationKey=k", "user": None}
    assert login(client).status_code == 200
    body = client.get("/api/telemetry").json()
    assert body["user"] == telemetry.anon_id(USER) and USER not in body["user"]
