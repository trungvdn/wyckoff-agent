"""SC rũ bỏ trong range (`revision.sc_in_range_spring`, 19/11/2026): SC dưới hỗ trợ của range đang hoạt động, range lấy lại hỗ trợ
trước khi xác nhận thoát thì là Spring, không phải SC mới.

Ví dụ GEE: TR 27/07/2026 (support 63,00); SC 14/09 (đáy 56,55) xác nhận 16/09, 17/09 close 65,00 lấy lại support khi range chưa
thoát (bật `ranges.deep_exit_negation`): SC bị bác bỏ 17/09, Spring 15/09 của TR 27/07 được xác nhận.
"""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd

from wyckoff.config import Config, load_config
from wyckoff.detectors.events import _make_event
from wyckoff.detectors.models import EventStatus, EventType, StatusChange, TradingRange
from wyckoff.indicators.core import add_indicators
from wyckoff.revision import _sc_in_range_springs

_SC, _CONF = 81, 82


def _df(tail: list[float]) -> pd.DataFrame:
    c = np.array([20.0 + 2.0 * (0.5 + 0.5 * np.sin(2 * np.pi * i / 16)) for i in range(80)] + tail, dtype=float)
    o = np.r_[c[0], c[:-1]]
    idx = pd.bdate_range("2024-01-01", periods=len(c))
    raw = pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.05, "low": np.minimum(o, c) - 0.05, "close": c,
                        "volume": np.full(len(c), 1_000_000.0)}, index=idx)
    return add_indicators(raw, Config().indicators)


def _sc(df: pd.DataFrame, low: float | None = None, conf: int = _CONF) -> object:
    e = _make_event(df, EventType.SC, _SC, conf, None, {"sc_definition": "candidate_confirmed"})
    return replace(e, low=float(df["low"].iloc[_SC]) if low is None else low, history=(
        StatusChange(EventStatus.CANDIDATE, _SC, df.index[_SC], ""), StatusChange(EventStatus.CONFIRMED, conf, df.index[conf], "")))


def _range(df: pd.DataFrame, end_confirmed: int | None = None) -> TradingRange:
    d = df.index
    return TradingRange(range_id=3, start_idx=10, start_date=d[10], end_idx=79, end_date=d[79], confirmed_idx=40, confirmed_date=d[40],
                        support=20.0, resistance=22.0, atr_at_confirm=0.4, end_confirmed_idx=end_confirmed,
                        end_confirmed_date=None if end_confirmed is None else d[end_confirmed], exit_direction=None if end_confirmed is None else "down")


_RECLAIM = [19.6, 18.6, 19.4, 19.7, 20.3, 20.8, 21.2] + [21.0] * 10      # phiên 81 đáy 18,55, phiên 84 close 20,30 lấy lại support 20


def test_sc_duoi_ho_tro_range_lay_lai_thi_bi_bac_bo() -> None:
    """Range đang hoạt động, phiên 84 close lấy lại support: SC bị bác bỏ tại 84, ghi range để Spring của range không bị chặn."""
    df = _df(_RECLAIM)
    (out,) = _sc_in_range_springs(df, [_range(df)], [_sc(df)], Config())
    assert out.invalidated is not None and out.invalidated.idx == 84 and "Spring" in out.invalidated.reason
    assert out.details["in_range_id"] == 3


def test_lay_lai_truoc_khi_sc_xac_nhan_thi_bac_bo_tai_phien_xac_nhan() -> None:
    df = _df(_RECLAIM)
    (out,) = _sc_in_range_springs(df, [_range(df)], [_sc(df, conf=86)], Config())
    assert out.invalidated.idx == 86


def test_range_da_thoat_truoc_khi_lay_lai_thi_sc_giu_nguyen() -> None:
    """Range xác nhận thoát xuống ở phiên 83, trước phiên lấy lại 84: cấu trúc mới, SC giữ nguyên."""
    df = _df(_RECLAIM)
    sc = _sc(df)
    assert _sc_in_range_springs(df, [_range(df, end_confirmed=83)], [sc], Config()) == [sc]


def test_khong_lay_lai_trong_spring_max_bars_thi_sc_giu_nguyen() -> None:
    df = _df([19.6, 18.6] + [19.0] * 14 + [20.5] * 5)    # close lấy lại support ở phiên 96, quá 15 phiên tính từ phiên SC
    sc = _sc(df)
    assert _sc_in_range_springs(df, [_range(df)], [sc], Config()) == [sc]


def test_sc_khong_duoi_ho_tro_thi_giu_nguyen() -> None:
    df = _df(_RECLAIM)
    sc = _sc(df, low=20.1)
    assert _sc_in_range_springs(df, [_range(df)], [sc], Config()) == [sc]


def test_mac_dinh_tat_v3_bat() -> None:
    assert not Config().revision.sc_in_range_spring and load_config("config/v3.yaml").revision.sc_in_range_spring
