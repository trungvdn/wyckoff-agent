"""Giá giả cho trang Cổ tức hay gửi tiết kiệm (#110): đi qua đúng các mốc `close_before` trong config/dividends.csv rồi điều chỉnh lùi như
nguồn giá, nên phần dựng lại giá thật chạy được mà không cần mạng hay `cache/`."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from wyckoff.dividend_compare import Dividend, _snap, default_data

END = "2026-12-25"


def real_path(events: list[Dividend], start: str, end: str = END) -> pd.Series:
    """Giá thật giả định (đồng), đúng bước giá: nối thẳng từ giá tham chiếu sau mỗi đợt tới mốc trước đợt sau."""
    days = pd.bdate_range(start, end)
    out, i, price = np.empty(len(days)), 0, None
    for e in [e for e in events if e.close_before and days[0] < e.ex_day <= days[-1]]:
        j = int(days.searchsorted(e.ex_day))
        out[i:j] = np.linspace(price or e.close_before, e.close_before, j - i)
        i, price = j, e.reference(e.close_before)
    out[i:] = price
    return pd.Series(_snap(out, "HOSE"), index=days)


def adjust(real: pd.Series, events: list[Dividend]) -> pd.Series:
    """Giá đã điều chỉnh như trong `cache/`: nghìn đồng, hai số lẻ."""
    out = real.astype(float).copy()
    for e in events:
        i = int(real.index.searchsorted(e.ex_day))
        if 0 < i < len(real):
            before = real.iloc[i - 1]
            out.iloc[:i] *= e.reference(before) / before
    return (out / 1000).round(2)


LISTED = {"FTS": "2017-01-13", "VIB": "2017-01-09", "TPB": "2018-04-19"}      # ngày giao dịch đầu tiên, sau mốc 10 năm


def write_cache(folder: Path, symbols: list[str] | None = None, end: str = END) -> list[Path]:
    """Ghi `<mã>_1D.csv` như scripts/sync_cache.py; mã có giá nhập tay (VNM, FPT, NTP) bắt đầu từ 24/06/2019 như cache thật."""
    data, files = default_data(), []
    for s in symbols or data.symbols():
        events = data.events(s)
        close = adjust(real_path(events, "2019-06-24" if data.early_closes(s) is not None else LISTED.get(s, "2016-11-28"), end), events)
        files.append(folder / f"{s}_1D.csv")
        pd.DataFrame({k: close for k in ("open", "high", "low", "close")} | {"volume": 1e6}).rename_axis("date").to_csv(files[-1])
    return files
