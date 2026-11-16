"""Thoát range nông chờ xác nhận (`ranges.shallow_exit_wait`, 16/11/2026): cú xuyên nông lấy lại range thì range tiếp tục."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.pipeline import analyze


def _range_closes(bars: int) -> list[float]:
    """Đi ngang dao động đều giữa 20 và 22, chu kỳ 16 phiên (như tests/test_revision.py)."""
    return [20.0 + 2.0 * (0.5 + 0.5 * np.sin(2 * np.pi * i / 16)) for i in range(bars)]


def _frame(closes: list[float]) -> pd.DataFrame:
    c = np.array(closes, dtype=float)
    o = np.r_[c[0], c[:-1]]
    idx = pd.bdate_range("2024-01-01", periods=len(c))
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.05, "low": np.minimum(o, c) - 0.05, "close": c,
                         "volume": np.full(len(c), 1_000_000.0)}, index=idx)

_SHALLOW = [19.7, 19.6, 19.6, 19.65, 19.7]                     # dưới support 20 khoảng 1 ATR (ATR ~0,39), chưa tới 1,5 ATR
_TAILS = {
    "reclaim": _SHALLOW + [20.3, 20.8, 21.2] + _range_closes(20),
    "deep": [19.6, 19.4, 19.0, 18.8, 18.6, 18.4, 18.3, 18.2, 18.1, 18.0],
    "stay": _SHALLOW + [19.6] * 11,
}


def _run(tail: str, wait: int, cut: int | None = None):
    df = _frame(_range_closes(80) + _TAILS[tail])
    cfg = replace(Config(), ranges=RangeConfig(pivot_source="close", context_lookback=20, shallow_exit_wait=wait))
    return analyze(df if cut is None else df.iloc[:cut + 1], cfg)


@pytest.mark.parametrize("wait", [0, 10])
def test_thoat_nong_lay_lai_range_thi_range_tiep_tuc(wait: int) -> None:
    """Ba phiên close dưới support quá 0,5 ATR nhưng chưa quá 1,5 ATR, rồi close quay lại trong range: mặc định range thoát xuống
    tại phiên thứ ba (82); bật `shallow_exit_wait` thì không thoát, range kéo dài (ví dụ VCI 08–12/10/2026, lấy lại 21/10)."""
    (r,) = _run("reclaim", wait).ranges
    if not wait:
        assert (r.end_confirmed_idx, r.exit_direction, r.end_idx) == (82, "down", 79)
        return
    assert r.end_confirmed_idx is None and r.exit_direction is None and r.end_idx > 85


def test_thoat_sau_xac_nhan_ngay() -> None:
    """Close vượt support quá 1,5 ATR: thoát sâu, xác nhận đúng phiên như khi tắt."""
    on, off = _run("deep", 10).ranges[0], _run("deep", 0).ranges[0]
    assert (on.end_confirmed_idx, on.end_idx, on.exit_direction) == (off.end_confirmed_idx, off.end_idx, off.exit_direction) == (82, 79, "down")


def test_thoat_nong_khong_lay_lai_thi_xac_nhan_tre() -> None:
    """Thoát nông, giá ở lại dưới support: xác nhận thoát muộn hơn khi tắt nhưng không quá `shallow_exit_wait` phiên;
    phiên cuối trong range vẫn là phiên trước chuỗi ngoài biên."""
    (r,) = _run("stay", 10).ranges
    assert r.exit_direction == "down" and 82 < r.end_confirmed_idx <= 92 and r.end_idx == 79


@pytest.mark.parametrize("tail", sorted(_TAILS))
def test_thoat_nong_khong_look_ahead(tail: str) -> None:
    """Mỗi phiên t: range đã thoát trên dữ liệu cắt tại t cũng thoát đúng phiên đó trên dữ liệu đầy đủ, range còn hoạt động trên
    dữ liệu cắt thì trên dữ liệu đầy đủ chưa thoát trước t."""
    full = {r.range_id: r for r in _run(tail, 10).ranges}
    n = 80 + len(_TAILS[tail])
    for t in range(78, n):
        for r in _run(tail, 10, cut=t).ranges:
            f = full[r.range_id]
            assert (r.start_idx, r.confirmed_idx, r.support, r.resistance) == (f.start_idx, f.confirmed_idx, f.support, f.resistance), t
            if r.end_confirmed_idx is not None:
                assert (f.end_confirmed_idx, f.end_idx, f.exit_direction) == (r.end_confirmed_idx, r.end_idx, r.exit_direction), t
            else:
                assert f.end_confirmed_idx is None or f.end_confirmed_idx > t, t


def test_mac_dinh_tat_v3_bat() -> None:
    assert Config().ranges.shallow_exit_wait == 0 and load_config("config/v3.yaml").ranges.shallow_exit_wait == 10
