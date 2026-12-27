"""Test giao diện (roadmap #67, docs/ui-tests.md): Playwright trên bản build của `web/` và API chạy thật.

Mỗi phiên test:
1. Postgres: `WYCKOFF_TEST_DATABASE_URL` hoặc container Docker tạm (như `tests/conftest.py`), một schema riêng.
2. Tài khoản thử bằng `scripts/seed_demo.py` (chỉ chạy với database trên máy này).
3. `serve.py --no-llm --no-market` và `next start` (cần `npm run build` trước) ở cổng trống trên 127.0.0.1.
   Biến môi trường của hai tiến trình đặt tường minh nên không đọc `.env`, `/run/secrets` hay cache giá của máy.
4. Chromium không giao diện, đăng nhập một lần cho mỗi tài khoản.

`next.config.ts` ghi địa chỉ API vào bản build (rewrite `/api/*` sang `http://127.0.0.1:8000`), nên trình duyệt được
chuyển `/api/*` sang API của test bằng `context.route`; trang server gọi API qua `WYCKOFF_API_URL` lúc chạy.
"""
from __future__ import annotations

import importlib.util
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Iterator

import pytest

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
sys.path.insert(0, str(ROOT))

from playwright.sync_api import Browser, BrowserContext, Page, Playwright, sync_playwright  # noqa: E402
from playwright.sync_api import Error as PlaywrightError  # noqa: E402

HOST = "127.0.0.1"
START_TIMEOUT_S = 90
# Mật khẩu admin của phiên test (ngẫu nhiên mỗi lần chạy): Kết nối DNSE tạm chỉ admin (#87), test kết nối đăng nhập bằng admin
ADMIN_USER = "admin"
ADMIN_PASSWORD = secrets.token_urlsafe(24)


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


seed = _load("_seed_demo", ROOT / "scripts" / "seed_demo.py")


def _free_port() -> int:
    with socket.socket() as s:
        s.bind((HOST, 0))
        return s.getsockname()[1]


def _wait_http(url: str, proc: subprocess.Popen, log: Path) -> None:
    deadline = time.time() + START_TIMEOUT_S
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Tiến trình dừng khi khởi động ({url}):\n{log.read_text(encoding='utf-8', errors='replace')[-3000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status < 500:
                    return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError(f"Không lên sau {START_TIMEOUT_S} giây: {url}\n{log.read_text(encoding='utf-8', errors='replace')[-3000:]}")


def _stop(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":   # npm trên Windows chạy qua cmd: dừng cả cây tiến trình
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
    else:
        proc.terminate()
    try:
        proc.wait(10)
    except subprocess.TimeoutExpired:
        proc.kill()


# Biến đọc từ `.env` hoặc /run/secrets khi môi trường không có: đặt rỗng để máy chủ test không dùng khóa thật
_EMPTY = ["WYCKOFF_SMTP_HOST", "WYCKOFF_SMTP_PORT", "WYCKOFF_SMTP_USER", "WYCKOFF_SMTP_PASSWORD", "WYCKOFF_SMTP_FROM",
          "WYCKOFF_SMTP_SECURITY", "WYCKOFF_LEGAL_OPERATOR", "WYCKOFF_LEGAL_CONTACT", "WYCKOFF_PAYOS_CLIENT_ID",
          "WYCKOFF_PAYOS_API_KEY", "WYCKOFF_PAYOS_CHECKSUM_KEY", "WYCKOFF_LLM_DAILY_BUDGET_USD", "WYCKOFF_DATA_KEY",
          "WYCKOFF_PAYMENTS_LIVE", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "ANTHROPIC_API_KEY"]
_DROP = ["WYCKOFF_CONFIG", "WYCKOFF_AUTH_REQUIRED", "WYCKOFF_PLANS", "WYCKOFF_LLM_PRICES", "WYCKOFF_OFFLINE",
         "WYCKOFF_AUTH_COOKIE_SECURE", "NEXT_OUTPUT_STANDALONE"]


@pytest.fixture(scope="session")
def pg_server_url() -> Iterator[str]:
    url = os.environ.get("WYCKOFF_TEST_DATABASE_URL", "").strip()
    if url:
        yield url
        return
    if os.environ.get("CI"):
        pytest.fail("CI phải đặt WYCKOFF_TEST_DATABASE_URL để chạy test giao diện.")
    unit = _load("_unit_conftest", ROOT / "tests" / "conftest.py")   # dùng lại cách chạy container Postgres tạm
    try:
        url, name = unit._docker_postgres()
    except RuntimeError as exc:
        pytest.fail(str(exc))
    yield url
    subprocess.run(["docker", "rm", "-f", name], capture_output=True)


@pytest.fixture(scope="session")
def db_url(pg_server_url: str) -> Iterator[str]:
    import psycopg

    schema = f"ui_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(pg_server_url, autocommit=True) as conn:
        conn.execute(f"CREATE SCHEMA {schema}")
    sep = "&" if "?" in pg_server_url else "?"
    yield f"{pg_server_url}{sep}options=-csearch_path%3D{schema}"
    from wyckoff import db as db_mod
    for shared in list(db_mod._shared.values()):
        shared.close()
    db_mod._shared.clear()
    with psycopg.connect(pg_server_url, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA {schema} CASCADE")


# DNSE giả cho test kết nối (#19): chỉ nhận GET, chỉ đúng API key này; một vị thế DEMO, giá theo đồng như DNSE thật
DNSE_KEY = "ui-khoa-dnse-0001"
DNSE_SECRET = "ui-bi-mat-dnse-0001"
DNSE_POSITIONS = [{"symbol": "DEMO", "marketType": "STOCK", "status": "OPEN", "openQuantity": 1500, "costPrice": 72500,
                   "createdDate": "2026-01-05T02:00:00Z"}]
# Lịch sử lệnh (#69): seed có DEMO 1.000 cp giá vốn 70 mua 01/06/2023; lệnh mua thêm 500 cp giá 77,5 giải thích phần chênh
DNSE_HISTORY = [{"id": "20230801_1", "symbol": "DEMO", "side": "NB", "orderType": "LO", "price": 77500, "quantity": 500,
                 "fillQuantity": 500, "averagePrice": 77500, "orderStatus": "Filled", "marketType": "STOCK",
                 "transDate": "2023-08-01", "createdDate": "2023-08-01T02:15:00Z"}]


class _FakeDnse(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?")[0]
        if self.headers.get("X-API-Key") != DNSE_KEY or "X-Signature" not in self.headers:
            body, code = {"code": "OA-001"}, 401
        elif path == "/accounts":
            body, code = {"accounts": [{"id": "0001", "dealAccount": False}]}, 200
        elif path.endswith("/orders/history"):
            body, code = {"data": DNSE_HISTORY, "total": len(DNSE_HISTORY)}, 200
        elif path.endswith("/positions"):
            body, code = {"positions": DNSE_POSITIONS}, 200
        elif path.endswith("/balances"):
            body, code = {"stock": {"totalCash": 25_000_000, "withdrawableCash": 20_000_000, "totalDebt": 0}}, 200
        else:
            body, code = {}, 404
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a) -> None:
        pass


@pytest.fixture(scope="session")
def dnse_url() -> Iterator[str]:
    srv = ThreadingHTTPServer((HOST, 0), _FakeDnse)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://{HOST}:{srv.server_address[1]}"
    srv.shutdown()


@pytest.fixture(scope="session")
def server_env(db_url: str, dnse_url: str, tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    from wyckoff.sealed import new_key
    from wyckoff.web.auth import hash_password

    tmp = tmp_path_factory.mktemp("ui")
    for sub in ("cache", "output", "course", "course-data", "no-secrets"):
        (tmp / sub).mkdir()
    env = {k: v for k, v in os.environ.items() if k not in _DROP}
    env.update({k: "" for k in _EMPTY})
    env.update({
        "WYCKOFF_DATABASE_URL": db_url,
        "WYCKOFF_AUTH_USER": ADMIN_USER,
        "WYCKOFF_AUTH_PASSWORD_HASH": hash_password(ADMIN_PASSWORD),   # chỉ fixture `admin_page` dùng
        "WYCKOFF_CACHE_DIR": str(tmp / "cache"),          # trống: chỉ có mã DEMO (dữ liệu tổng hợp)
        "WYCKOFF_OUT_DIR": str(tmp / "output"),
        "WYCKOFF_COURSE_DIR": str(tmp / "course"),
        "WYCKOFF_COURSE_SLIDES_DIR": str(tmp / "course-data"),
        "WYCKOFF_SECRETS_DIR": str(tmp / "no-secrets"),
        "WYCKOFF_DEFAULT_SYMBOL": "DEMO",
        "WYCKOFF_SOON_PAGES": "0",                         # tài khoản thử dùng Danh mục, Cổ phiếu, Lọc cổ phiếu
        "WYCKOFF_ANALYSIS_DEMO_ONLY": "0",                 # tài khoản thử xem mọi mã ở Phân tích cổ phiếu
        "WYCKOFF_PAYMENT_GATEWAY": "sandbox",
        "WYCKOFF_SIGNUP": "invite",
        "WYCKOFF_SALES_OPEN": "1",                        # bán gói mở: các test thẻ Cần gói dịch vụ, Xem các gói (#96)
        "WYCKOFF_TRIAL": "1",                             # chơi thử không cần đăng ký (#88)
        "WYCKOFF_NO_LLM": "1",
        "WYCKOFF_NO_MARKET": "1",
        "WYCKOFF_DATA_KEY": new_key(),                    # khóa dữ liệu ngẫu nhiên của phiên test (kết nối DNSE, #19)
        "WYCKOFF_DNSE_BASE_URL": dnse_url,
        "WYCKOFF_MFA_ENFORCE": "0",                       # admin trong test không bật hai lớp (#78)
        "PYTHONIOENCODING": "utf-8",
    })
    return env


@pytest.fixture(scope="session")
def accounts(server_env: dict[str, str], tmp_path_factory: pytest.TempPathFactory) -> dict[str, dict[str, str]]:
    out = tmp_path_factory.mktemp("seed") / "ui-demo.json"
    run = subprocess.run([sys.executable, str(ROOT / "scripts" / "seed_demo.py"), "--out", str(out)], cwd=ROOT,
                         env=server_env, capture_output=True, text=True, encoding="utf-8")
    assert run.returncode == 0, run.stdout + run.stderr
    return json.loads(out.read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def api_url(server_env: dict[str, str], accounts, tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    port = _free_port()
    log = tmp_path_factory.mktemp("logs") / "api.log"
    with log.open("w", encoding="utf-8") as fh:
        proc = subprocess.Popen([sys.executable, "serve.py", "--host", HOST, "--port", str(port), "--no-llm", "--no-market"],
                                cwd=ROOT, env=server_env, stdout=fh, stderr=subprocess.STDOUT)
    url = f"http://{HOST}:{port}"
    try:
        _wait_http(f"{url}/api/health", proc, log)
        yield url
    finally:
        _stop(proc)


@pytest.fixture(scope="session")
def web_url(api_url: str, server_env: dict[str, str], tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    if not (WEB / ".next" / "BUILD_ID").exists():
        pytest.fail("Chưa có bản build của web/: chạy `cd web && npm run build` (python scripts/check.py tự build trước).")
    npm = shutil.which("npm") or "npm"
    port = _free_port()
    log = tmp_path_factory.mktemp("logs") / "web.log"
    env = {**server_env, "WYCKOFF_API_URL": api_url, "PORT": str(port)}
    with log.open("w", encoding="utf-8") as fh:
        proc = subprocess.Popen([npm, "run", "start", "--", "-H", HOST, "-p", str(port)], cwd=WEB, env=env,
                                stdout=fh, stderr=subprocess.STDOUT)
    url = f"http://{HOST}:{port}"
    try:
        _wait_http(f"{url}/dang-nhap", proc, log)
        yield url
    finally:
        _stop(proc)


@pytest.fixture(scope="session")
def playwright() -> Iterator[Playwright]:
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(playwright: Playwright) -> Iterator[Browser]:
    b = playwright.chromium.launch(headless=os.environ.get("WYCKOFF_UI_HEADED") != "1")
    yield b
    b.close()


def _new_context(browser: Browser, web_url: str, api_url: str, **kw) -> BrowserContext:
    ctx = browser.new_context(base_url=web_url, locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh",
                              viewport={"width": 1366, "height": 900}, **kw)
    # Bản build ghi sẵn rewrite /api/* sang cổng 8000: chuyển sang API của test. Cookie theo host (127.0.0.1),
    # không theo cổng, nên phiên đăng nhập dùng chung giữa hai cổng.
    ctx.route(f"{web_url}/api/**", lambda route: route.continue_(url=api_url + route.request.url[len(web_url):]))
    ctx.set_default_timeout(15_000)
    # Menu mặc định thu gọn (web/lib/dock.ts): các test cũ kiểm menu mở rộng nên chọn sẵn mở rộng, chỉ khi chưa có lựa chọn
    ctx.add_init_script("try{if(!localStorage.getItem('wyckoff_dock'))localStorage.setItem('wyckoff_dock','expanded')}catch(e){}")
    # Hướng dẫn sử dụng Đầu tư giả lập tự mở một lần cho người mới (#85) và che form: coi như đã xem
    ctx.add_init_script("try{localStorage.setItem('has_seen_onboarding_guide','1')}catch(e){}")
    return ctx


def _close(ctx: BrowserContext) -> None:
    """Gỡ mọi route rồi mới đóng. Trang tự tải lại số liệu nên test có thể kết thúc giữa lúc handler đang `route.fetch()`; đóng
    ngay thì phản hồi bị hủy và lỗi "Response has been disposed" rơi vào test kế tiếp. Gỡ ở context trước, không thì request
    đang dở ở `page.route` rơi tiếp xuống route chuyển cổng. Không dùng `behavior="wait"`: có test cố ý để route treo."""
    ctx.unroute_all(behavior="ignoreErrors")
    for pg in ctx.pages:
        pg.unroute_all(behavior="ignoreErrors")
    ctx.close()


def _login(browser: Browser, web_url: str, api_url: str, account: dict[str, str]) -> dict:
    ctx = _new_context(browser, web_url, api_url)
    page = ctx.new_page()
    page.goto("/dang-nhap")
    page.get_by_label("Email", exact=True).fill(account["email"])
    page.get_by_label("Mật khẩu", exact=True).fill(account["password"])
    page.get_by_role("button", name="Đăng nhập").click()
    page.wait_for_url(lambda u: "/dang-nhap" not in u)
    state = ctx.storage_state()
    ctx.close()
    return state


@pytest.fixture(scope="session")
def paid_state(browser: Browser, web_url: str, api_url: str, accounts) -> dict:
    return _login(browser, web_url, api_url, accounts["paid"])


@pytest.fixture(scope="session")
def free_state(browser: Browser, web_url: str, api_url: str, accounts) -> dict:
    return _login(browser, web_url, api_url, accounts["free"])


@pytest.fixture(scope="session")
def admin_state(browser: Browser, web_url: str, api_url: str) -> dict:
    """Phiên admin: đăng nhập qua API (admin đăng nhập bằng tên, không bằng email) rồi đồng ý điều khoản bản hiện hành."""
    ctx = _new_context(browser, web_url, api_url)
    r = ctx.request.post(f"{api_url}/api/auth/login", data={"username": ADMIN_USER, "password": ADMIN_PASSWORD})
    assert r.ok, r.text()
    docs = ctx.request.get(f"{api_url}/api/legal").json()
    r = ctx.request.post(f"{api_url}/api/legal/consent",
                         data={"confirm": True, "versions": {d["slug"]: d["version"] for d in docs}})
    assert r.ok, r.text()
    state = ctx.storage_state()
    ctx.close()
    return state


@pytest.fixture
def admin_page(browser: Browser, web_url: str, api_url: str, admin_state: dict, server_env: dict[str, str]) -> Iterator[Page]:
    """Trang đã đăng nhập bằng admin, Nắm giữ của admin đưa về dữ liệu seed như tài khoản có gói."""
    from wyckoff.db import open_database

    seed.seed_paid_data(open_database(server_env["WYCKOFF_DATABASE_URL"]), ADMIN_USER, ADMIN_USER)
    ctx = _new_context(browser, web_url, api_url, storage_state=admin_state)
    pg = ctx.new_page()
    yield pg
    _close(ctx)


@pytest.fixture
def reset_demo(server_env: dict[str, str], accounts) -> None:
    """Đưa dữ liệu của tài khoản có gói về trạng thái seed (không đổi mật khẩu, phiên vẫn còn)."""
    from wyckoff.db import open_database

    seed.seed_paid_data(open_database(server_env["WYCKOFF_DATABASE_URL"]), "admin", seed.PAID_EMAIL)


@pytest.fixture
def page(browser: Browser, web_url: str, api_url: str, paid_state: dict, reset_demo) -> Iterator[Page]:
    """Trang đã đăng nhập bằng tài khoản có gói, dữ liệu vừa đưa về trạng thái seed."""
    ctx = _new_context(browser, web_url, api_url, storage_state=paid_state)
    pg = ctx.new_page()
    yield pg
    _close(ctx)


@pytest.fixture
def free_page(browser: Browser, web_url: str, api_url: str, free_state: dict) -> Iterator[Page]:
    """Trang đã đăng nhập bằng tài khoản không có gói."""
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    pg = ctx.new_page()
    yield pg
    _close(ctx)


@pytest.fixture
def anon_page(browser: Browser, web_url: str, api_url: str) -> Iterator[Page]:
    """Trang chưa đăng nhập."""
    ctx = _new_context(browser, web_url, api_url)
    pg = ctx.new_page()
    yield pg
    _close(ctx)


@pytest.fixture
def as_admin(web_url: str, api_url: str):
    """Giả `role` admin trong `/api/auth/session` của một trang: đặt lệnh DNSE chỉ mở cho admin, giao diện chỉ hỏi trạng
    thái đặt lệnh khi phiên không phải `role` user (web/lib/dnseTrading.ts), mà test không có mật khẩu admin.

    `page.route` chạy trước `context.route` nên `route.fetch()` không qua bước chuyển cổng của `_new_context`: lấy phiên
    thật thẳng từ API của test (bản build rewrite sang cổng 8000, ở CI không có gì nghe).

    Trang đóng (test xong) lúc request phiên còn dở thì response bị hủy: bỏ qua, không để lỗi của handler nổi lên ở
    bước setup của test sau."""
    def apply(page: Page) -> None:
        def session(route) -> None:
            try:
                body = route.fetch(url=api_url + route.request.url[len(web_url):]).json()
            except PlaywrightError:
                if not page.is_closed():
                    raise
                return
            route.fulfill(status=200, content_type="application/json", body=json.dumps({**body, "role": "admin"}))
        page.route("**/api/auth/session", session)
    return apply
