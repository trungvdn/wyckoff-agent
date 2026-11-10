"""H9 (docs/h9-preregistration.md): điều kiện hình thành range chặt hơn, mặc định tắt. Không gọi mạng."""
from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame, shuffle_days, symbol_seed
from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.detectors.models import Swing
from wyckoff.detectors.trading_range import _try_form_range
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation

ROOT = Path(__file__).resolve().parents[1]
H9A = RangeConfig(min_bars=30, min_boundary_touches=3)
H9B = replace(H9A, contraction_lookback=60)


def _swing(kind: str, idx: int, price: float) -> Swing:
    return Swing(kind=kind, idx=idx, date=pd.Timestamp("2024-01-01") + pd.Timedelta(days=idx), price=price, confirmed_idx=idx + 3)


def _box(highs: list[float], lows: list[float], start: int = 100, step: int = 6) -> list[Swing]:
    """Swing thấp và cao xen kẽ từ phiên `start`, cách nhau `step` phiên."""
    out, i = [], start
    for k in range(max(len(highs), len(lows))):
        if k < len(lows):
            out.append(_swing("low", i, lows[k]))
            i += step
        if k < len(highs):
            out.append(_swing("high", i, highs[k]))
            i += step
    return out


def _flat(n: int = 200, price: float = 21.0) -> np.ndarray:
    return np.full(n, price)


def test_default_config_keeps_h9_rules_off():
    cfg = Config().ranges
    assert (cfg.min_boundary_touches, cfg.contraction_lookback, cfg.min_bars) == (0, 0, 20)


def test_h9_configs_load_and_only_change_ranges():
    a, b = load_config(ROOT / "config" / "h9a.yaml"), load_config(ROOT / "config" / "h9b.yaml")
    assert (a.ranges.min_bars, a.ranges.min_boundary_touches, a.ranges.touch_tolerance_atr, a.ranges.contraction_lookback) == (30, 3, 0.5, 0)
    assert (b.ranges.min_bars, b.ranges.min_boundary_touches, b.ranges.contraction_lookback, b.ranges.contraction_max_atr_ratio) == (30, 3, 60, 0.8)
    assert replace(a, ranges=Config().ranges) == Config() and replace(b, ranges=Config().ranges) == Config()


def test_h9a_needs_three_touches_on_each_boundary():
    close = _flat()
    t = 150
    assert _try_form_range(t, _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.1]), close, 1.0, H9A) == (100, 20.0, 22.0)
    # Đỉnh thứ ba cách resistance 0,8 ATR: chỉ còn hai lần chạm biên trên
    far_high = _box([22.0, 21.8, 21.2], [20.0, 20.2, 20.1])
    assert _try_form_range(t, far_high, close, 1.0, H9A) is None
    far_low = _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.9])
    assert _try_form_range(t, far_low, close, 1.0, H9A) is None
    # Quy tắc mặc định vẫn nhận hai trường hợp trên
    assert _try_form_range(t, far_high, close, 1.0, RangeConfig()) is not None
    assert _try_form_range(t, far_low, close, 1.0, RangeConfig()) is not None


def test_touch_tolerance_scales_with_atr():
    close = _flat()
    swings = _box([22.0, 21.8, 21.2], [20.0, 20.2, 20.1])
    assert _try_form_range(150, swings, close, 1.0, H9A) is None
    assert _try_form_range(150, swings, close, 2.0, H9A) is not None      # 0,5 x 2 ATR = 1,0: đỉnh 21,2 đã tính là chạm


def test_h9a_needs_thirty_bars():
    close = _flat()
    swings = _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.1], step=4)        # swing cuối ở phiên 120
    assert _try_form_range(125, swings, close, 1.0, H9A) is None          # mới 25 phiên
    assert _try_form_range(125, swings, close, 1.0, replace(H9A, min_bars=20)) is not None
    assert _try_form_range(130, swings, close, 1.0, H9A) is not None


def _contracting() -> tuple[np.ndarray, np.ndarray]:
    """ATR và volume của 60 phiên trước phiên 100 cao hơn phần còn lại."""
    atr, vol = np.full(200, 1.0), np.full(200, 1_000.0)
    atr[40:100], vol[40:100] = 1.5, 2_000.0
    return atr, vol


def test_h9b_needs_atr_and_volume_contraction():
    close = _flat()
    swings = _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.1])
    t = 150
    atr, vol = _contracting()
    assert _try_form_range(t, swings, close, 1.0, H9B, atr, vol) == (100, 20.0, 22.0)
    assert _try_form_range(t, swings, close, 1.0, H9B, np.full(200, 1.0), vol) is None      # ATR không co lại: 1,0 > 0,8 x 1,0
    busy = vol.copy()
    busy[100:151] = 2_500.0                                                                  # volume trong range cao hơn đoạn trước
    assert _try_form_range(t, swings, close, 1.0, H9B, atr, busy) is None
    gap = atr.copy()
    gap[50] = np.nan                                                                         # thiếu ATR ở đoạn trước range
    assert _try_form_range(t, swings, close, 1.0, H9B, gap, vol) is None


def test_h9b_needs_sixty_bars_before_range():
    close = _flat()
    swings = _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.1], start=40)
    atr, vol = np.full(200, 1.0), np.full(200, 1_000.0)
    atr[:40], vol[:40] = 1.5, 2_000.0
    assert _try_form_range(90, swings, close, 1.0, H9B, atr, vol) is None          # range bắt đầu ở phiên 40, chưa đủ 60 phiên trước đó
    assert _try_form_range(90, swings, close, 1.0, H9A) is not None


def test_h9b_ignores_data_after_t():
    """Điều kiện co lại chỉ đọc các phiên <= t: đổi dữ liệu sau t không đổi kết quả."""
    close = _flat()
    swings = _box([22.0, 21.8, 21.9], [20.0, 20.2, 20.1])
    atr, vol = _contracting()
    later_atr, later_vol = atr.copy(), vol.copy()
    later_atr[151:], later_vol[151:] = 9.0, 9_000_000.0
    assert _try_form_range(150, swings, close, 1.0, H9B, atr, vol) == _try_form_range(150, swings, close, 1.0, H9B, later_atr, later_vol) == (100, 20.0, 22.0)


@pytest.mark.parametrize("name", ["h9a", "h9b"])
@pytest.mark.parametrize("cutoff", [120, 150, 180, 210, 240])
def test_h9_ranges_no_lookahead(name: str, cutoff: int):
    """Range đã xác nhận trước `cutoff` giống nhau khi chạy trên dữ liệu đầy đủ và dữ liệu cắt."""
    cfg = load_config(ROOT / "config" / f"{name}.yaml")
    df = make_wyckoff_accumulation()
    full, part = analyze(df, cfg), analyze(df.iloc[:cutoff], cfg)
    key = [(r.start_idx, r.confirmed_idx, r.support, r.resistance) for r in full.ranges if r.confirmed_idx < cutoff]
    assert [(r.start_idx, r.confirmed_idx, r.support, r.resistance) for r in part.ranges] == key


def test_h9a_ranges_are_at_least_thirty_bars_on_demo():
    strict = analyze(make_wyckoff_accumulation(), load_config(ROOT / "config" / "h9a.yaml"))
    assert all(r.confirmed_idx - r.start_idx >= 30 for r in strict.ranges)


def test_shuffle_days_keeps_each_day_but_not_the_order():
    df = make_wyckoff_accumulation()
    out = shuffle_days(df, seed=7)
    assert len(out) == len(df) and (out.index == df.index).all()
    assert sorted(out["volume"]) == sorted(df["volume"].astype(float))
    real = (df["close"] / df["close"].shift(1)).dropna().to_numpy()
    fake = (out["close"] / out["close"].shift(1)).dropna().to_numpy()
    assert not np.allclose(real, fake)                                            # thứ tự đã đổi
    assert out["close"].iloc[-1] == pytest.approx(df["close"].iloc[-1], rel=1e-9)  # tích lợi suất được giữ
    # Hình dạng nến của từng ngày được giữ: tỷ lệ high / close và low / close chỉ đổi thứ tự
    for col in ("high", "low", "open"):
        np.testing.assert_allclose(np.sort((out[col] / out["close"]).to_numpy()), np.sort((df[col] / df["close"]).to_numpy()), rtol=1e-9)


def test_placebo_is_deterministic_per_symbol():
    df = make_wyckoff_accumulation()
    a = placebo_frame(df, "HPG", 1)
    pd.testing.assert_frame_equal(a, placebo_frame(df, "HPG", 1))
    assert not placebo_frame(df, "FPT", 1)["close"].equals(a["close"])
    assert symbol_seed(1, "HPG") != symbol_seed(2, "HPG")
    assert [(seed, block) for _, seed, block in STANDARD_PLACEBOS] == [(1, 1), (2, 1), (3, 20)]
