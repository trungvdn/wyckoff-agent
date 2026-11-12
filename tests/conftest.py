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
# Store mới (gói đăng ký, đồng ý điều khoản) không ghi vào data/ thật khi test dùng Settings mặc định
_TEST_DATA = __import__("tempfile").mkdtemp(prefix="wyckoff-test-")
os.environ.setdefault("WYCKOFF_BILLING_DB", os.path.join(_TEST_DATA, "billing.db"))
os.environ.setdefault("WYCKOFF_LEGAL_DB", os.path.join(_TEST_DATA, "legal.db"))   # gói đăng ký: luôn chạy cổng giả lập trong test

from wyckoff.indicators.core import add_indicators  # noqa: E402
from wyckoff.synthetic import make_wyckoff_accumulation  # noqa: E402


@pytest.fixture
def ohlcv() -> pd.DataFrame:
    return make_wyckoff_accumulation()


@pytest.fixture
def ind(ohlcv: pd.DataFrame) -> pd.DataFrame:
    return add_indicators(ohlcv)


# ------------------------------------------------------------------ Postgres (roadmap #39)
# Test Postgres chạy khi có WYCKOFF_TEST_DATABASE_URL (CI luôn đặt). Database này bị xóa sạch trước mỗi test:
# chỉ trỏ vào một database dành riêng cho test.
PG_TEST_URL = os.environ.get("WYCKOFF_TEST_DATABASE_URL", "").strip()


@pytest.fixture
def pg_db():
    if not PG_TEST_URL:
        if os.environ.get("CI"):
            pytest.fail("CI phải đặt WYCKOFF_TEST_DATABASE_URL để chạy test Postgres.")
        pytest.skip("Chưa đặt WYCKOFF_TEST_DATABASE_URL")
    import psycopg

    from wyckoff import db as db_mod

    def drop_shared() -> None:   # Database dùng chung theo url nhớ đã migrate: bỏ đi vì schema bị xóa
        for shared in db_mod._shared.values():
            shared.close()
        db_mod._shared.clear()

    drop_shared()
    with psycopg.connect(PG_TEST_URL, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE")
        conn.execute("CREATE SCHEMA public")
    db = db_mod.Database.from_url(PG_TEST_URL)
    yield db
    db.close()
    drop_shared()


@pytest.fixture(params=["sqlite", "postgres"])
def any_db(request, tmp_path):
    """Chạy cùng một test trên SQLite và Postgres."""
    if request.param == "postgres":
        return request.getfixturevalue("pg_db")
    from wyckoff.db import Database
    return Database.sqlite(tmp_path / "data.db")
