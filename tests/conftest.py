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
os.environ.pop("WYCKOFF_PAYMENT_GATEWAY", None)   # gói đăng ký: luôn chạy cổng giả lập trong test

from wyckoff.indicators.core import add_indicators  # noqa: E402
from wyckoff.synthetic import make_wyckoff_accumulation  # noqa: E402


@pytest.fixture
def ohlcv() -> pd.DataFrame:
    return make_wyckoff_accumulation()


@pytest.fixture
def ind(ohlcv: pd.DataFrame) -> pd.DataFrame:
    return add_indicators(ohlcv)
