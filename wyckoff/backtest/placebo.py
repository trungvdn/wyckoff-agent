"""Dữ liệu placebo cho kiểm định: phá cấu trúc thời gian nhưng giữ phân phối của từng phiên.

Dùng làm đối chứng cho mọi giả thuyết và số đo khám phá (docs/h8-investigation.md): kết quả chỉ có ý nghĩa khi khác
rõ so với cùng phép đo trên dữ liệu đã xáo trộn.
"""
from __future__ import annotations

import zlib

import numpy as np
import pandas as pd

# Ba bản placebo chuẩn của điều tra H8 và H9: (tên, hạt giống, độ dài khối)
STANDARD_PLACEBOS: tuple[tuple[str, int, int], ...] = (
    ("xáo từng ngày, seed 1", 1, 1),
    ("xáo từng ngày, seed 2", 2, 1),
    ("xáo khối 20 phiên", 3, 20),
)


def shuffle_days(df: pd.DataFrame, seed: int, block: int = 1) -> pd.DataFrame:
    """Hoán vị các ngày (hoặc khối `block` ngày): giữ phân phối lợi suất, hình dạng nến, volume từng ngày; phá thứ tự thời gian."""
    rng = np.random.default_rng(seed)
    df = df[df["close"] > 0]      # vài mã có phiên close = 0 trong cache; tỷ lệ giá không xác định ở các phiên đó
    n = len(df)
    c = df["close"].to_numpy(dtype=float)
    prev = np.r_[c[0], c[:-1]]
    ret = c / prev
    o, h, lo = df["open"].to_numpy(float) / c, df["high"].to_numpy(float) / c, df["low"].to_numpy(float) / c
    v = df["volume"].to_numpy(dtype=float)
    starts = np.arange(0, n, block)
    order = np.concatenate([np.arange(s, min(s + block, n)) for s in rng.permutation(starts)])
    new_c = c[0] * np.cumprod(ret[order])
    return pd.DataFrame({"open": o[order] * new_c, "high": h[order] * new_c, "low": lo[order] * new_c,
                         "close": new_c, "volume": v[order]}, index=df.index)


def symbol_seed(seed: int, symbol: str) -> int:
    """Hạt giống riêng cho từng mã, ổn định giữa các lần chạy và các tiến trình."""
    return seed + zlib.crc32(symbol.encode()) % 100_000


def placebo_frame(df: pd.DataFrame, symbol: str, seed: int, block: int = 1) -> pd.DataFrame:
    return shuffle_days(df, symbol_seed(seed, symbol), block)
