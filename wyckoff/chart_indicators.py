"""Chỉ báo người dùng tự chọn trên biểu đồ trang Phương pháp Wyckoff (#106, docs/handoff-dashboard.md#chỉ-báo-trên-biểu-đồ):
`/api/analysis/{mã}/indicators`. EMA, SMA, dải Bollinger, Volume Profile, RSI, MACD theo tham số người dùng đặt.

Lớp chỉ ghi nhận, để đối chiếu với giá: không đổi sự kiện, pha, tin cậy, điểm hỗ trợ hay backtest. Đặt ngoài `scanner._ENGINE_FILES` nên
không đổi `engine_id`. Mỗi giá trị chỉ dùng giá đóng cửa tới phiên đó; chưa đủ phiên thì None.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from wyckoff.market import volume_profile

MAX_ITEMS = 8
PERIOD_RANGE = (2, 250)
BB_WIDTH_RANGE = (0.5, 5.0)          # số độ lệch chuẩn
PARAM_COUNT = {"ema": 2, "sma": 1, "bb": 2, "rsi": 1, "macd": 3, "vp": 2}
VP_BINS_RANGE = (10, 60)
VP_SESSIONS_RANGE = (20, 500)
VALUE_AREA = 0.7                     # phần khối lượng của vùng giá trị quanh mức nhiều nhất (POC)


def parse_ids(text: str) -> list[tuple[str, str, list[float]]]:
    """`"ema-10-20,bb-20-2"` -> [(mã chỉ báo, loại, tham số)]. Sai loại, sai số tham số hay ngoài khoảng thì ValueError."""
    ids = [x for x in text.split(",") if x]
    if not ids or len(ids) > MAX_ITEMS:
        raise ValueError(f"Chọn từ 1 đến {MAX_ITEMS} chỉ báo.")
    out = []
    for key in dict.fromkeys(ids):
        kind, *raw = key.split("-")
        bad = ValueError(f"Chỉ báo không hợp lệ: {key[:40]}")
        if PARAM_COUNT.get(kind) != len(raw):
            raise bad
        try:
            params = [float(x) for x in raw]
        except ValueError as exc:
            raise bad from exc
        periods = params[:1] if kind == "bb" else [] if kind == "vp" else params
        if not all(p.is_integer() and PERIOD_RANGE[0] <= p <= PERIOD_RANGE[1] for p in periods):
            raise bad
        if kind == "vp" and not all(p.is_integer() and lo <= p <= hi for p, (lo, hi) in zip(params, (VP_SESSIONS_RANGE, VP_BINS_RANGE))):
            raise bad
        if kind == "bb" and not BB_WIDTH_RANGE[0] <= params[1] <= BB_WIDTH_RANGE[1]:
            raise bad
        if kind in ("ema", "macd") and params[0] >= params[1]:
            raise ValueError(f"{kind.upper()}: chu kỳ nhanh phải nhỏ hơn chu kỳ chậm.")
        out.append((key, kind, params))
    return out


def _values(s: pd.Series, digits: int) -> list[float | None]:
    return [round(float(x), digits) if math.isfinite(x) else None for x in s]


def _ema(close: pd.Series, n: int) -> pd.Series:
    return close.ewm(span=n, adjust=False, min_periods=n).mean()


def _rsi(close: pd.Series, n: int) -> pd.Series:
    """RSI làm mượt kiểu Wilder, cùng công thức với `market.chart_oscillators`."""
    diff = close.diff()
    up = diff.clip(lower=0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    down = (-diff.clip(upper=0)).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    total = up + down
    return (100 * up / total).where(total > 0, 50.0).where(total.notna())


def crosses(fast: pd.Series, slow: pd.Series) -> list[dict[str, Any]]:
    """Phiên đường nhanh đổi phía so với đường chậm: `i` vị trí nến, `up` cắt lên, `price` mức đường chậm để đặt dấu chấm.
    Bằng nhau thì chưa tính là cắt; chỉ dùng giá tới phiên đó."""
    gap = (fast - slow).round(9)
    side = np.sign(gap).where(gap != 0).ffill()
    before = side.shift(1)
    turned = np.flatnonzero((side.notna() & before.notna() & (side != before)).to_numpy())
    return [{"i": int(i), "up": bool(side.iloc[i] > 0), "price": round(float(slow.iloc[i]), 2)} for i in turned]


def value_area(volumes: list[int], share: float = VALUE_AREA) -> tuple[int, int, int]:
    """(mức dưới, mức nhiều nhất, mức trên): từ mức nhiều nhất nới dần sang bên có khối lượng lớn hơn tới khi đủ `share`."""
    poc = max(range(len(volumes)), key=volumes.__getitem__)
    low = high = poc
    held, need = volumes[poc], sum(volumes) * share
    while held < need:
        below = volumes[low - 1] if low > 0 else -1
        above = volumes[high + 1] if high < len(volumes) - 1 else -1
        if above >= below:
            high += 1
            held += above
        else:
            low -= 1
            held += below
    return low, poc, high


def profile(bars: list[dict[str, Any]], sessions: int, bins: int) -> dict[str, Any]:
    """Khối lượng theo mức giá của `sessions` nến cuối (`market.volume_profile`: ước tính, khối lượng mỗi nến rải đều trên
    biên độ cao thấp). `start` là vị trí nến đầu; các mức xếp từ thấp lên cao."""
    rows = bars[-sessions:]
    p = volume_profile(rows, rows[0]["t"], rows[-1]["t"], bins)
    low, step, volumes = float(p["low"]), float(p["step"]), p["volumes"]
    va_low, poc, va_high = value_area(volumes)
    edge = lambda k: round(low + step * k, 2)       # noqa: E731
    return {"start": len(bars) - len(rows), "sessions": len(rows), "rows": [{"low": edge(k), "high": edge(k + 1), "volume": v} for k, v in enumerate(volumes)],
            "poc": round(low + step * (poc + 0.5), 2), "value_low": edge(va_low), "value_high": edge(va_high + 1)}


def _one(close: pd.Series, kind: str, params: list[float]) -> dict[str, Any]:
    n = int(params[0])
    if kind == "ema":
        fast, slow_line = _ema(close, n), _ema(close, int(params[1]))
        return {"fast": _values(fast, 2), "slow": _values(slow_line, 2), "cross": crosses(fast, slow_line)}
    if kind == "sma":
        return {"values": _values(close.rolling(n, min_periods=n).mean(), 2)}
    if kind == "rsi":
        return {"values": _values(_rsi(close, n), 2)}
    if kind == "bb":
        mid, sd = close.rolling(n, min_periods=n).mean(), close.rolling(n, min_periods=n).std(ddof=0)
        width = params[1]
        return {"upper": _values(mid + width * sd, 2), "mid": _values(mid, 2), "lower": _values(mid - width * sd, 2)}
    slow, signal_n = int(params[1]), int(params[2])
    base = _ema(close, slow)
    # MACD theo % của EMA chậm như `momentum.macd_pct`, để so được giữa các mã
    macd = (close.ewm(span=n, adjust=False, min_periods=slow).mean() - base) / base.where(base > 0) * 100
    signal = macd.ewm(span=signal_n, adjust=False, min_periods=signal_n).mean()
    return {"macd": _values(macd, 3), "signal": _values(signal, 3), "hist": _values(macd - signal, 3)}


def build_indicators(close: list[float], ids: str, bars: list[dict[str, Any]] | None = None) -> dict[str, dict[str, Any]]:
    """Chuỗi của từng chỉ báo, cùng thứ tự với `bars` của view model. `bars` (t, h, l, v) cần cho Volume Profile."""
    series = pd.Series(np.asarray(close, dtype=float))
    return {key: profile(bars or [], int(params[0]), int(params[1])) if kind == "vp" else _one(series, kind, params)
            for key, kind, params in parse_ids(ids)}
