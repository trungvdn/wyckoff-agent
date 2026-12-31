from __future__ import annotations

import os
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["WYCKOFF_CONFIG"] = ""   # test web chạy trên Config(), dữ liệu giả lập được dựng theo high/low
# Test không phụ thuộc tài khoản đăng nhập trong .env của máy; test_auth.py tự truyền Settings
os.environ["WYCKOFF_AUTH_USER"] = os.environ["WYCKOFF_AUTH_PASSWORD_HASH"] = ""
os.environ.pop("WYCKOFF_AUTH_REQUIRED", None)
os.environ.pop("WYCKOFF_PAYMENT_GATEWAY", None)
# Test không bao giờ dùng database trong .env của máy: test cần database lấy từ fixture `db_url` / `db` bên dưới
os.environ["WYCKOFF_DATABASE_URL"] = ""
# Chơi thử (#88) tắt trong test dù .env của máy bật: test nào cần thì tự bật bằng make(..., trial_enabled=True)
os.environ["WYCKOFF_TRIAL"] = os.environ["WYCKOFF_TRIAL_PER_IP"] = os.environ["WYCKOFF_TRIAL_PER_DAY"] = ""
# Đăng nhập bằng Google (#34) tắt trong test dù .env có khóa: test_google_login.py thay bằng client giả
os.environ["WYCKOFF_GOOGLE_CLIENT_ID"] = os.environ["WYCKOFF_GOOGLE_CLIENT_SECRET"] = ""
# Không gửi tin thật tới webhook của admin đặt trong .env
os.environ["WYCKOFF_SIGNUP_WEBHOOK_URL"] = os.environ["WYCKOFF_FEEDBACK_WEBHOOK_URL"] = ""
os.environ["WYCKOFF_FACEBOOK_APP_ID"] = os.environ["WYCKOFF_FACEBOOK_APP_SECRET"] = ""
# Không đọc khóa từ /run/secrets của máy (#21): test cần file khóa tự trỏ WYCKOFF_SECRETS_DIR vào tmp_path
os.environ["WYCKOFF_SECRETS_DIR"] = str(Path(__file__).resolve().parent / "_khong_co_thu_muc_khoa")
# Nến realtime, khớp trong phiên và Bước giá tắt trong test dù .env của máy bật; biến rỗng chặn đọc từ .env (_auth_env)
os.environ["WYCKOFF_REALTIME"] = os.environ["WYCKOFF_REALTIME_TRIAL"] = os.environ["WYCKOFF_PAPER_LIVE"] = ""
os.environ["WYCKOFF_DNSE_TRADING"] = os.environ["WYCKOFF_SOON_PAGES"] = ""   # SOON_PAGES rỗng = mặc định bật
# Khóa market data DNSE rỗng: /api/market không nối nến DNSE (gọi mạng) dù .env của máy có khóa
os.environ["WYCKOFF_DNSE_MD_API_KEY"] = ""

from wyckoff.indicators.core import add_indicators  # noqa: E402
from wyckoff.synthetic import make_wyckoff_accumulation  # noqa: E402


@pytest.fixture
def ohlcv() -> pd.DataFrame:
    return make_wyckoff_accumulation()


@pytest.fixture
def ind(ohlcv: pd.DataFrame) -> pd.DataFrame:
    return add_indicators(ohlcv)


# ------------------------------------------------------------------ Postgres (roadmap #39, #49)
# Test có database chạy trên Postgres:
# - Có WYCKOFF_TEST_DATABASE_URL (CI luôn đặt): dùng server đó.
# - Không có: tự chạy một container Postgres tạm bằng Docker (cần Docker Desktop đang chạy), xóa khi xong.
# Mỗi test có một schema riêng (search_path), xóa sau test, nên không đụng dữ liệu khác trên server.
# Test engine, backtest, detector không dùng fixture này nên vẫn chạy khi không có Postgres.
PG_TEST_URL = os.environ.get("WYCKOFF_TEST_DATABASE_URL", "").strip()
PG_IMAGE = "postgres:17.6"


def _docker_postgres():
    """Chạy container Postgres tạm, trả (url, tên container). Lỗi thì ném RuntimeError có hướng dẫn."""
    import secrets
    import shutil
    import subprocess
    import time

    import psycopg

    if not shutil.which("docker"):
        raise RuntimeError("Test cần Postgres: cài Docker Desktop (và mở nó) hoặc đặt WYCKOFF_TEST_DATABASE_URL (docs/database.md).")
    name = f"wyckoff-test-{secrets.token_hex(4)}"
    run = subprocess.run(["docker", "run", "-d", "--rm", "--name", name, "-e", "POSTGRES_PASSWORD=test",
                          "-e", "POSTGRES_USER=wyckoff", "-e", "POSTGRES_DB=wyckoff_test",
                          # Dữ liệu test nằm trong RAM: không sinh volume vô danh nào trên ổ đĩa sau mỗi lần chạy.
                          "--tmpfs", "/var/lib/postgresql/data",
                          "-p", "127.0.0.1::5432", PG_IMAGE], capture_output=True, text=True)
    if run.returncode != 0:
        raise RuntimeError(f"Không chạy được container Postgres (Docker Desktop đã mở chưa?): {run.stderr.strip()[:300]}")
    port = subprocess.run(["docker", "port", name, "5432/tcp"], capture_output=True, text=True).stdout.strip().splitlines()[0].rsplit(":", 1)[1]
    url = f"postgresql://wyckoff:test@127.0.0.1:{port}/wyckoff_test"
    deadline = time.time() + 60
    while True:
        try:
            psycopg.connect(url, connect_timeout=2).close()
            return url, name
        except psycopg.Error:
            if time.time() > deadline:
                subprocess.run(["docker", "rm", "-f", "-v", name], capture_output=True)
                raise RuntimeError("Container Postgres không sẵn sàng sau 60 giây.") from None
            time.sleep(0.5)


@pytest.fixture(scope="session")
def pg_server_url():
    if PG_TEST_URL:
        yield PG_TEST_URL
        return
    if os.environ.get("CI"):
        pytest.fail("CI phải đặt WYCKOFF_TEST_DATABASE_URL để chạy test Postgres.")
    try:
        url, name = _docker_postgres()
    except RuntimeError as exc:
        pytest.fail(str(exc))
    yield url
    import subprocess
    subprocess.run(["docker", "rm", "-f", "-v", name], capture_output=True)


@pytest.fixture
def db_url(pg_server_url):
    """URL Postgres trỏ vào một schema mới, trống, chỉ của test này."""
    import uuid

    import psycopg

    from wyckoff import db as db_mod

    schema = f"t_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(pg_server_url, autocommit=True) as conn:
        conn.execute(f"CREATE SCHEMA {schema}")
    sep = "&" if "?" in pg_server_url else "?"
    url = f"{pg_server_url}{sep}options=-csearch_path%3D{schema}"
    yield url
    shared = db_mod._shared.pop(url, None)   # pool do create_app / script mở theo url này
    if shared is not None:
        shared.close()
    with psycopg.connect(pg_server_url, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA {schema} CASCADE")


@pytest.fixture
def db(db_url):
    """Database Postgres trên schema riêng của test."""
    from wyckoff.db import open_database
    return open_database(db_url)


@pytest.fixture
def pg_env(db_url, monkeypatch):
    """Đặt WYCKOFF_DATABASE_URL cho test dựng app bằng Settings() mặc định."""
    monkeypatch.setenv("WYCKOFF_DATABASE_URL", db_url)
    return db_url
