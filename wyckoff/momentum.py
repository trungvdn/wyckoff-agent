"""Động lượng RSI, MACD ở trang Phương pháp Wyckoff (#112, docs/handoff-dashboard.md#động-lượng-rsi-macd): khóa `momentum` của
`/api/analysis/{mã}`.

Lớp chỉ ghi nhận, để đối chiếu với giá: không đổi sự kiện, pha, tin cậy, điểm hỗ trợ hay backtest. Đặt ngoài `scanner._ENGINE_FILES` nên
không đổi `engine_id`. Mỗi giá trị chỉ dùng giá đóng cửa tới phiên đó. MACD chia cho EMA chậm (% giá) để so được giữa các mã có mức giá khác
nhau. Câu chữ chỉ mô tả trạng thái, không phải tín hiệu mua bán.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from wyckoff.market import MACD_PERIODS, RSI_PERIOD, chart_oscillators

RSI_LOW, RSI_MID, RSI_HIGH = 30, 50, 70
EMA_PERIODS = (10, 20, 50)          # đường vẽ trên nến: cặp 10/20 và 20/50
UNIT = {"1D": "phiên", "1W": "tuần"}


def macd_pct(close: pd.Series) -> tuple[pd.Series, pd.Series]:
    """(MACD theo % của EMA chậm, đường tín hiệu); chưa đủ nến thì NaN."""
    _, slow, sig = MACD_PERIODS
    base = close.ewm(span=slow, adjust=False, min_periods=slow).mean()
    macd = chart_oscillators(close)["macd"] / base.where(base > 0) * 100
    return macd, macd.ewm(span=sig, adjust=False, min_periods=sig).mean()


def _run(state: pd.Series) -> int:
    """Số nến liên tiếp tính từ nến cuối có cùng trạng thái."""
    v = state.to_numpy()
    other = np.flatnonzero(v != v[-1])
    return int(len(v) - 1 - other[-1]) if len(other) else len(v)


def rsi_text(rsi: pd.Series, unit: str) -> str:
    known = rsi.dropna().round(1)         # so theo số đang hiện, để câu không lệch với số
    if known.empty:
        return f"Chưa đủ {RSI_PERIOD + 1} {unit} để tính."
    last = known.iloc[-1]
    if last < RSI_LOW:
        return f"Dưới {RSI_LOW} trong {_run(known < RSI_LOW)} {unit} liên tiếp. Khi giá giảm mạnh, RSI có thể ở vùng này lâu."
    if last > RSI_HIGH:
        return f"Trên {RSI_HIGH} trong {_run(known > RSI_HIGH)} {unit} liên tiếp. Khi giá tăng mạnh, RSI có thể ở vùng này lâu."
    if last == RSI_MID:
        return f"Ở mốc {RSI_MID}: mức tăng và mức giảm bình quân ngang nhau."
    if last < RSI_MID:
        return f"Dưới mốc {RSI_MID} nhưng chưa xuống dưới {RSI_LOW}: mức giảm bình quân đang lớn hơn mức tăng."
    return f"Trên mốc {RSI_MID} nhưng chưa vượt {RSI_HIGH}: mức tăng bình quân đang lớn hơn mức giảm."


def macd_text(macd: pd.Series, signal: pd.Series, unit: str) -> str:
    gap = (macd - signal).dropna()
    if gap.empty:
        return f"Chưa đủ {MACD_PERIODS[1] + MACD_PERIODS[2] - 1} {unit} để tính."
    level = round(float(macd.iloc[-1]), 2)
    zero = "Ở mốc 0" if level == 0 else f"{'Trên' if level > 0 else 'Dưới'} mốc 0"
    side = np.sign(gap.round(6))
    if side.iloc[-1] == 0:
        return f"{zero}, trùng đường tín hiệu."
    out = f"{zero}, {'trên' if side.iloc[-1] > 0 else 'dưới'} đường tín hiệu {_run(side)} {unit}."
    if len(gap) > 1 and side.iloc[-1] == side.iloc[-2]:
        now, before = abs(gap.iloc[-1]), abs(gap.iloc[-2])
        if round(now - before, 6) != 0:
            out += f" Khoảng cách tới đường tín hiệu đang {'rộng ra' if now > before else 'hẹp lại'}."
    return out


def _values(s: pd.Series, digits: int) -> list[float | None]:
    return [round(float(x), digits) if np.isfinite(x) else None for x in s]


def ema(close: pd.Series, period: int) -> pd.Series:
    """EMA của giá đóng cửa; chưa đủ `period` nến thì NaN."""
    return close.ewm(span=period, adjust=False, min_periods=period).mean()


def build_momentum(close: pd.Series, timeframe: str = "1D") -> dict[str, Any]:
    """Các chuỗi RSI, MACD, EMA cùng thứ tự với `bars` của view model (thiếu là None) và một câu mô tả cho mỗi chỉ số ở nến cuối."""
    unit = UNIT.get(timeframe, "phiên")
    close = close.astype(float)
    rsi = chart_oscillators(close)["rsi"]
    macd, signal = macd_pct(close)
    return {
        "unit": unit, "rsi_period": RSI_PERIOD, "macd_periods": list(MACD_PERIODS), "rsi_levels": [RSI_LOW, RSI_HIGH],
        "rsi": _values(rsi, 2), "macd": _values(macd, 3), "signal": _values(signal, 3), "hist": _values(macd - signal, 3),
        "ema": {str(p): _values(ema(close, p), 2) for p in EMA_PERIODS},
        "rsi_text": rsi_text(rsi, unit), "macd_text": macd_text(macd, signal, unit),
    }
