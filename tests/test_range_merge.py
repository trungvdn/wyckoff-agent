"""Gộp range sau cú thoát thất bại (`ranges.merge_failed_exit`, docs/stage-definitions.md#gộp-range-sau-cú-thoát-thất-bại)."""
from __future__ import annotations

from dataclasses import replace
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.detectors.models import TradingRange
from wyckoff.detectors.trading_range import _merge_with_previous
from wyckoff.pipeline import analyze
from wyckoff.web.viewmodel import _phase_bands

OFF = replace(load_config("config/v3.yaml"), ranges=replace(load_config("config/v3.yaml").ranges, merge_failed_exit=False))
ON = replace(OFF, ranges=replace(OFF.ranges, merge_failed_exit=True))


def _frame(back: float = 25.0) -> pd.DataFrame:
    """Giảm 34 -> 24, đi ngang quanh 25,5, thủng xuống dưới 23 rồi đi ngang quanh `back`."""
    def wave(n: int, mid: float, amp: float) -> np.ndarray:
        return mid + amp * np.sin(np.arange(n) * 2 * np.pi / 14)

    close = np.concatenate([
        np.linspace(40, 38, 140), np.linspace(38, 24.2, 40), wave(56, 25.5, 1.3),
        np.linspace(25, back - 2.6, 8), wave(50, back, 1.0)])
    opn = np.r_[close[0], close[:-1]]
    idx = pd.bdate_range("2025-01-02", periods=len(close))
    return pd.DataFrame({"open": opn, "high": np.maximum(opn, close) + 0.25, "low": np.minimum(opn, close) - 0.25,
                         "close": close, "volume": 1e6}, index=idx)


def _ranges(df: pd.DataFrame, cfg: Config) -> list[TradingRange]:
    return analyze(df, cfg).ranges


def test_gia_tro_lai_range_cu_thi_gop() -> None:
    df = _frame()
    old, cut = _ranges(df, OFF)[-2:]
    prev, merged = _ranges(df, ON)[-2:]
    assert old.exit_direction == "down" and cut.start_idx > old.end_idx      # khi tắt: cấu trúc bị cắt làm hai
    assert prev == old                                                       # nhật ký của range cũ không đổi
    assert merged.confirmed_idx == cut.confirmed_idx
    assert merged.start_idx <= old.start_idx
    seg = df["close"].iloc[merged.start_idx:merged.confirmed_idx + 1]
    assert merged.support == seg.min() and merged.resistance >= seg.max()


def test_gia_khong_tro_lai_thi_khong_gop() -> None:
    df = _frame(back=20.0)
    assert len(_ranges(df, OFF)) >= 2
    assert _ranges(df, ON) == _ranges(df, OFF)


def test_mac_dinh_tat() -> None:
    assert not RangeConfig().merge_failed_exit
    assert load_config("config/v3.yaml").ranges.merge_failed_exit


@pytest.mark.parametrize("back_off", [1, 10, 25, 40, 60])
def test_gop_khong_look_ahead(back_off: int) -> None:
    df = _frame()
    cutoff = len(df) - back_off

    def key(ranges: list[TradingRange]) -> list[tuple]:
        return [(r.start_idx, r.confirmed_idx, r.support, r.resistance) for r in ranges if r.confirmed_idx < cutoff]

    full, part = analyze(df, ON), analyze(df.iloc[:cutoff], ON)
    assert key(part.ranges) == key(full.ranges)
    pd.testing.assert_series_equal(part.phases.series["phase"], full.phases.series["phase"].iloc[:cutoff])


def test_dai_pha_lien_nhau_cung_range_la_mot() -> None:
    def seg(phase: str, rid: int | None, a: int, b: int) -> SimpleNamespace:
        return SimpleNamespace(phase=phase, range_id=rid, start_idx=a, end_idx=b)

    got = _phase_bands([seg("A", 3, 0, 4), seg("A", 3, 5, 9), seg("B", 3, 10, 12), seg("B", 4, 13, 15)])
    assert got == [{"phase": "A", "i0": 0, "i1": 9}, {"phase": "B", "i0": 10, "i1": 12}, {"phase": "B", "i0": 13, "i1": 15}]


def test_gop_xet_cac_phien_gan_nhat() -> None:
    """Giá ở ngoài range cũ lâu rồi mới trở lại: vẫn là một cấu trúc (HDG 2026)."""
    prev = replace(_ranges(_frame(), ON)[-2], start_idx=0, end_idx=20, support=15.5, resistance=17.0, atr_at_confirm=0.5)
    close = np.array([16.0, 16.5] * 10 + [16.0] + [14.8] * 25 + [16.2] * 15)
    t = len(close) - 1
    got = _merge_with_previous(prev, 0, t, 21, close + 0.1, close, 0.5, ON.ranges)
    assert got is not None and got[1] == 14.8
    assert _merge_with_previous(prev, 0, t - 13, 21, close + 0.1, close, 0.5, ON.ranges) is None
