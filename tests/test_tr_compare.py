"""Số nền Trading Range (#116): các phép đếm của `scripts/tr_compare.py`."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import tr_compare as tc  # noqa: E402

from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import cache_path, save_cache  # noqa: E402
from wyckoff.detectors.models import TradingRange  # noqa: E402
from wyckoff.detectors.trading_range import detect_trading_ranges  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402

DAY = pd.Timestamp("2026-01-01")


@pytest.fixture(scope="module")
def v3():
    return load_config(ROOT / "config" / "v3.yaml")


def _range(confirmed: int, end_confirmed: int | None = None) -> TradingRange:
    return TradingRange(range_id=0, start_idx=0, start_date=DAY, end_idx=confirmed, end_date=DAY, confirmed_idx=confirmed,
                        confirmed_date=DAY, support=10.0, resistance=12.0, atr_at_confirm=1.0, end_confirmed_idx=end_confirmed)


def test_range_cua_script_giong_pipeline(ohlcv, v3):
    df, swings = tc.prepare(ohlcv, v3)
    assert detect_trading_ranges(df, swings, v3.ranges) == analyze(ohlcv, v3).ranges


def test_dem_close_trong_bien_theo_cua_so_truot():
    close = np.array([11.0] * 5 + [9.0] * 3 + [11.0])
    t, inside = tc.inside_counts(close, _range(4), 4)
    assert t.tolist() == [4, 5, 6, 7, 8]
    assert inside.tolist() == [4, 3, 2, 1, 1]


def test_dem_dung_o_phien_biet_range_ket_thuc():
    t, _ = tc.inside_counts(np.full(10, 11.0), _range(4, end_confirmed=6), 4)
    assert t.tolist() == [4, 5, 6]


@pytest.mark.parametrize("bars,expected", [((3, 4), True), ((3, 8), False)])
def test_khang_cu_mot_lan_cham(bars, expected):
    high = np.full(12, 11.0)
    high[list(bars)] = 12.0
    assert tc.one_touch(high, _range(9)) is expected


def test_bao_cao_ma_cat_dung_ngay(ohlcv, v3, tmp_path):
    save_cache(ohlcv, cache_path(tmp_path, "DEMO"))
    as_of = ohlcv.index[-40]
    report = tc.case_report(["DEMO", "XYZ"], tmp_path, as_of, last=1)
    expected = analyze(ohlcv.loc[:as_of], v3).ranges[-1]
    assert f"{expected.confirmed_date:%d/%m/%Y}" in report
    assert "| XYZ | không có dữ liệu |" in report
