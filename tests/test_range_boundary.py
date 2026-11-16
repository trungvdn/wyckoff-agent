"""Biên trading range theo cấu trúc (Structural Boundary) và Acceptance Boundary, roadmap #52."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config, RangeConfig
from wyckoff.detectors.swings import find_swings
from wyckoff.detectors.trading_range import detect_trading_ranges
from wyckoff.pipeline import analyze
from wyckoff.synthetic import SPRING_IDX, make_wyckoff_accumulation

STRUCTURAL = RangeConfig(boundary="structural")


def _structural(ind: pd.DataFrame, cfg: RangeConfig = STRUCTURAL):
    return detect_trading_ranges(ind, find_swings(ind), cfg)


def test_bien_cau_truc_la_high_cao_nhat_va_low_thap_nhat(ind: pd.DataFrame) -> None:
    ranges = _structural(ind)
    assert ranges
    for r in ranges:
        seg = ind.iloc[r.start_idx:r.confirmed_idx + 1]
        assert r.resistance == seg["high"].max()
        assert r.support == seg["low"].min()


def test_bien_cau_truc_tinh_ca_phien_khong_phai_pivot(ind: pd.DataFrame) -> None:
    """Biên theo pivot của close (dashboard) bỏ qua râu; biên cấu trúc lấy đúng High của phiên có râu, dù phiên đó
    không phải pivot của close."""
    swings = find_swings(ind, source="close")
    r = detect_trading_ranges(ind, swings, STRUCTURAL)[0]
    k = r.start_idx + 10
    top = r.resistance + 0.2 * r.atr_at_confirm
    spiked = ind.copy()
    spiked.iloc[k, spiked.columns.get_loc("high")] = top  # chỉ râu trên, close giữ nguyên
    swings2 = find_swings(spiked, source="close")
    assert k not in {s.idx for s in swings2 if s.kind == "high"}
    pivot = detect_trading_ranges(spiked, swings2, RangeConfig())[0]
    structural = detect_trading_ranges(spiked, swings2, STRUCTURAL)[0]
    assert (structural.start_idx, structural.confirmed_idx) == (r.start_idx, r.confirmed_idx)
    assert structural.resistance == pytest.approx(top)
    assert pivot.resistance < top


def test_rau_sau_xac_nhan_khong_noi_bien(ind: pd.DataFrame) -> None:
    """Râu vượt biên sau khi range xác nhận mà close vẫn trong range: biên giữ nguyên, range không kết thúc ở đó."""
    r = _structural(ind)[0]
    k = r.confirmed_idx + 3
    assert k < SPRING_IDX
    spiked = ind.copy()
    spiked.iloc[k, spiked.columns.get_loc("high")] = r.resistance + 2 * r.atr_at_confirm
    r2 = _structural(spiked)[0]
    assert (r2.support, r2.resistance) == (r.support, r.resistance)
    assert r2.end_confirmed_idx == r.end_confirmed_idx


def test_mac_dinh_giu_bien_theo_pivot(ind: pd.DataFrame) -> None:
    assert Config().ranges.boundary == "pivot"
    old = detect_trading_ranges(ind, find_swings(ind), RangeConfig())
    pivot = detect_trading_ranges(ind, find_swings(ind), RangeConfig(boundary="pivot"))
    assert [(r.start_idx, r.support, r.resistance) for r in old] == [(r.start_idx, r.support, r.resistance) for r in pivot]


def test_acceptance_la_phan_vi_close(ind: pd.DataFrame) -> None:
    for cfg in (RangeConfig(), STRUCTURAL):
        for r in detect_trading_ranges(ind, find_swings(ind), cfg):
            closes = ind["close"].to_numpy(dtype=float)[r.start_idx:r.confirmed_idx + 1]
            assert r.upper_acceptance == pytest.approx(np.quantile(closes, 0.8))
            assert r.lower_acceptance == pytest.approx(np.quantile(closes, 0.2))
            assert r.lower_acceptance <= r.upper_acceptance


def test_acceptance_chi_ghi_nhan(ohlcv: pd.DataFrame) -> None:
    """Đổi phân vị acceptance không làm đổi range, sự kiện hay pha."""
    a = analyze(ohlcv, replace(Config(), ranges=RangeConfig(acceptance_quantile=0.2)))
    b = analyze(ohlcv, replace(Config(), ranges=RangeConfig(acceptance_quantile=0.3)))
    assert [(r.start_idx, r.support, r.resistance, r.end_confirmed_idx) for r in a.ranges] == \
        [(r.start_idx, r.support, r.resistance, r.end_confirmed_idx) for r in b.ranges]
    assert [(e.kind, e.idx) for e in a.events] == [(e.kind, e.idx) for e in b.events]
    pd.testing.assert_series_equal(a.phases.series["phase"], b.phases.series["phase"])
    assert a.ranges[0].upper_acceptance != b.ranges[0].upper_acceptance


@pytest.mark.parametrize("cutoff", list(range(110, 212, 7)))
@pytest.mark.parametrize("pivot_source", ["high_low", "close"])
@pytest.mark.parametrize("boundary", ["structural", "close", "close_support"])
def test_bien_cau_truc_khong_nhin_truoc(cutoff: int, pivot_source: str, boundary: str) -> None:
    cfg = replace(Config(), ranges=RangeConfig(boundary=boundary, pivot_source=pivot_source))
    full_df = make_wyckoff_accumulation()
    full, part = analyze(full_df, cfg), analyze(full_df.iloc[:cutoff], cfg)

    def key(rs):
        return [(r.start_idx, r.confirmed_idx, r.support, r.resistance, r.upper_acceptance, r.lower_acceptance) for r in rs]

    assert key(part.ranges) == key([r for r in full.ranges if r.confirmed_idx < cutoff])
    assert [(e.kind, e.idx, e.confirmed_idx) for e in part.events] == \
        [(e.kind, e.idx, e.confirmed_idx) for e in full.events if e.confirmed_idx < cutoff]
    pd.testing.assert_series_equal(part.phases.series["phase"], full.phases.series["phase"].iloc[:cutoff])


@pytest.mark.parametrize("bad", [RangeConfig(boundary="median"), RangeConfig(acceptance_quantile=0.6)])
def test_tu_choi_cau_hinh_sai(ind: pd.DataFrame, bad: RangeConfig) -> None:
    with pytest.raises(ValueError, match="ranges"):
        detect_trading_ranges(ind, find_swings(ind), bad)


def test_bien_theo_close_la_close_cao_nhat_va_thap_nhat(ind: pd.DataFrame) -> None:
    """`boundary: close`: biên là close cao nhất, thấp nhất của cửa sổ, nằm trong biên cấu trúc; râu ngoài biên không nới biên."""
    swings = find_swings(ind, source="close")
    ranges = detect_trading_ranges(ind, swings, RangeConfig(boundary="close"))
    assert ranges
    for r in ranges:
        seg = ind.iloc[r.start_idx:r.confirmed_idx + 1]
        assert r.resistance == seg["close"].max() and r.support == seg["close"].min()
        assert seg["low"].min() <= r.support and r.resistance <= seg["high"].max()


def test_bien_theo_close_giu_cua_so_cua_bien_cau_truc(ind: pd.DataFrame) -> None:
    """Cửa sổ range (bắt đầu, xác nhận) giống biên cấu trúc: chiều cao vẫn kiểm tra bằng High/Low, chỉ biên lấy theo close."""
    swings = find_swings(ind, source="close")
    by_close = detect_trading_ranges(ind, swings, RangeConfig(boundary="close"))
    structural = detect_trading_ranges(ind, swings, STRUCTURAL)
    assert by_close[0].start_idx == structural[0].start_idx
    assert by_close[0].confirmed_idx == structural[0].confirmed_idx


def test_bien_lai_ho_tro_theo_close_khang_cu_theo_high(ind: pd.DataFrame) -> None:
    """`boundary: close_support`: support là close thấp nhất, resistance là High cao nhất của cửa sổ biên cấu trúc."""
    swings = find_swings(ind, source="close")
    hybrid = detect_trading_ranges(ind, swings, RangeConfig(boundary="close_support"))
    structural = detect_trading_ranges(ind, swings, STRUCTURAL)
    assert hybrid
    assert [(r.start_idx, r.confirmed_idx) for r in hybrid[:1]] == [(r.start_idx, r.confirmed_idx) for r in structural[:1]]
    for r in hybrid:
        seg = ind.iloc[r.start_idx:r.confirmed_idx + 1]
        assert r.support == seg["close"].min() and r.resistance == seg["high"].max()


def test_bien_khong_hop_le_bi_tu_choi(ind: pd.DataFrame) -> None:
    with pytest.raises(ValueError):
        detect_trading_ranges(ind, find_swings(ind), RangeConfig(boundary="body"))
