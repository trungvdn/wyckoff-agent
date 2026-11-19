"""Phủ định cú thoát sâu (`ranges.deep_exit_negation`, 19/11/2026): phiên thoát sâu bị phiên sau phủ định thì tính như thoát nông.

Ví dụ GEE: TR 27/07/2026 (support 63,00); 14/09 giảm sàn close 57,24 (thoát sâu), 15/09 tăng trần close 61,21 >= open 14/09
61,01, volume 1,6 lần TB20; 17/09 close 65,00 lấy lại support nên range tiếp tục.
"""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.pipeline import analyze


def _range_closes(bars: int) -> list[float]:
    """Đi ngang dao động đều giữa 20 và 22, chu kỳ 16 phiên (như tests/test_shallow_exit.py)."""
    return [20.0 + 2.0 * (0.5 + 0.5 * np.sin(2 * np.pi * i / 16)) for i in range(bars)]


_HEAD = 80
# Phiên 80 close dưới support quá 0,5 ATR, phiên 81 thoát sâu (mở 19,40, close 18,80, quá 1,5 ATR), phiên 82 là phiên thứ ba
_TAILS = {
    "reclaim": [19.6, 18.8, 19.5, 19.6, 20.3, 20.8, 21.2] + _range_closes(20),
    "stay": [19.6, 18.8, 19.5] + [19.5] * 12,
}
_OPENS = {81: 19.4, 82: 18.7}           # phiên 82 mở thấp, close 19,50 >= open phiên thoát 19,40: lấy lại toàn bộ thân nến


def _frame(tail: str, demand_vol: float, mirror: bool) -> pd.DataFrame:
    c = np.array(_range_closes(_HEAD) + _TAILS[tail], dtype=float)
    o = np.r_[c[0], c[:-1]]
    for i, v in _OPENS.items():
        o[i] = v
    if mirror:                           # đối xứng quanh 21: thoát lên, phiên phủ định là phiên cung
        c, o = 42.0 - c, 42.0 - o
    vol = np.full(len(c), 1_000_000.0)
    vol[82] = demand_vol
    idx = pd.bdate_range("2024-01-01", periods=len(c))
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.05, "low": np.minimum(o, c) - 0.05, "close": c, "volume": vol},
                        index=idx)


def _run(tail: str, *, on: bool, demand_vol: float = 2_500_000.0, mirror: bool = False, cut: int | None = None):
    df = _frame(tail, demand_vol, mirror)
    cfg = replace(Config(), ranges=RangeConfig(pivot_source="close", context_lookback=20, shallow_exit_wait=10, deep_exit_negation=on))
    return analyze(df if cut is None else df.iloc[:cut + 1], cfg)


@pytest.mark.parametrize("mirror", [False, True])
def test_phu_dinh_thoat_sau_roi_lay_lai_thi_range_tiep_tuc(mirror: bool) -> None:
    """Tắt: thoát sâu xác nhận ngay tại phiên thứ ba (82). Bật: phiên 82 phủ định cú thoát sâu 81, chờ như thoát nông, phiên 84
    close lấy lại range nên range tiếp tục. Thoát lên đối xứng."""
    direction = "up" if mirror else "down"
    (off,) = _run("reclaim", on=False, mirror=mirror).ranges[:1]
    assert (off.end_confirmed_idx, off.end_idx, off.exit_direction) == (82, 79, direction)
    (r,) = _run("reclaim", on=True, mirror=mirror).ranges
    assert r.end_confirmed_idx is None and r.exit_direction is None and r.end_idx > 90


@pytest.mark.parametrize("mirror", [False, True])
def test_khong_phu_dinh_khi_volume_thap(mirror: bool) -> None:
    """Phiên sau lấy lại thân nến nhưng volume chỉ bằng TB20: không phải phiên cầu, thoát sâu xác nhận cùng phiên như khi tắt."""
    on, off = _run("reclaim", on=True, demand_vol=1_000_000.0, mirror=mirror), _run("reclaim", on=False, demand_vol=1_000_000.0, mirror=mirror)
    a, b = on.ranges[0], off.ranges[0]
    assert (a.end_confirmed_idx, a.end_idx, a.exit_direction) == (b.end_confirmed_idx, b.end_idx, b.exit_direction) == \
        (82, 79, "up" if mirror else "down")


def test_phu_dinh_nhung_khong_lay_lai_thi_thoat_tre() -> None:
    """Bị phủ định nhưng close ở lại dưới support: xác nhận thoát khi hết `shallow_exit_wait` phiên, phiên cuối trong range vẫn là
    phiên trước chuỗi ngoài biên."""
    (r,) = _run("stay", on=True).ranges
    assert r.exit_direction == "down" and 82 < r.end_confirmed_idx <= 92 and r.end_idx == 79


@pytest.mark.parametrize("tail", sorted(_TAILS))
@pytest.mark.parametrize("demand_vol", [1_000_000.0, 2_500_000.0])
def test_phu_dinh_khong_look_ahead(tail: str, demand_vol: float) -> None:
    """Mỗi phiên t: range đã thoát trên dữ liệu cắt tại t cũng thoát đúng phiên đó trên dữ liệu đầy đủ; range còn hoạt động trên
    dữ liệu cắt thì trên dữ liệu đầy đủ chưa thoát trước t. Cắt tại phiên thoát sâu (81): range chưa thoát, chờ phiên sau."""
    full = {r.range_id: r for r in _run(tail, on=True, demand_vol=demand_vol).ranges}
    n = _HEAD + len(_TAILS[tail])
    for t in range(78, n):
        cut = _run(tail, on=True, demand_vol=demand_vol, cut=t).ranges
        if t == 81:
            assert cut[0].end_confirmed_idx is None
        for r in cut:
            f = full[r.range_id]
            assert (r.start_idx, r.confirmed_idx, r.support, r.resistance) == (f.start_idx, f.confirmed_idx, f.support, f.resistance), t
            if r.end_confirmed_idx is not None:
                assert (f.end_confirmed_idx, f.end_idx, f.exit_direction) == (r.end_confirmed_idx, r.end_idx, r.exit_direction), t
            else:
                assert f.end_confirmed_idx is None or f.end_confirmed_idx > t, t


def test_mac_dinh_tat_v3_bat() -> None:
    assert not Config().ranges.deep_exit_negation and load_config("config/v3.yaml").ranges.deep_exit_negation
