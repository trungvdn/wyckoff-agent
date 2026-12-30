"""Ký hiệu trên cột khối lượng ở trang Phương pháp Wyckoff (docs/handoff-dashboard.md#ký-hiệu-khối-lượng): khóa `volume_marks` của
`/api/analysis/{mã}`.

Mỗi nến nhiều nhất một ký hiệu, mô tả riêng nến đó. Lớp chỉ ghi nhận: không đổi sự kiện SC, BC, pha, tin cậy, điểm hỗ trợ, LTSR hay backtest;
không phải tín hiệu mua bán. Đặt ngoài `scanner._ENGINE_FILES` nên không đổi `engine_id`. Khối lượng trung bình và ATR tham chiếu tính tới
nến trước, đỉnh đáy 20 nến không gồm nến đang xét, nên ký hiệu của một nến không đổi khi có thêm dữ liệu về sau. Ngưỡng là hằng số hiển thị,
không phải giả thuyết kiểm định.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from wyckoff.fmt import vn_num

BIG_VR = 1.5            # khối lượng từ 1,5 lần trung bình 20 nến trước, chung cho mọi ký hiệu
MOVE_ATR = 1.0          # giá đóng cửa đổi từ 1 ATR so với nến trước
STRONG_CLOSE = 0.6      # đóng cửa ở 40% trên của biên độ
WEAK_CLOSE = 0.4        # đóng cửa ở 40% dưới
BOUNCE_CLOSE = 0.5      # rời đáy nến: đóng cửa từ nửa trên
SWING_BARS = 20         # đợt tăng, giảm trước đó: so với đáy, đỉnh 20 nến
SWING_ATR = 3.0         # đợt tăng, giảm từ 3 ATR
NEAR_ATR = 0.5          # chạm vùng đỉnh, đáy 20 nến: cách tối đa 0,5 ATR
WIDE_ATR = 1.0          # nến cao trào có biên độ từ 1 ATR
NARROW_ATR = 0.7        # giá ít đi: biên độ (tính cả khoảng trống giá) tối đa 0,7 ATR

UNIT = {"1D": "phiên", "1W": "tuần"}
# loại -> (tên, ý nghĩa); {u} là phiên hoặc tuần
KINDS: dict[str, tuple[str, str]] = {
    "surge": ("Khối lượng đột biến, giá tăng mạnh", "Khối lượng lớn hơn hẳn bình thường, giá tăng mạnh và đóng cửa gần đỉnh {u}: lực mua áp đảo."),
    "selloff": ("Bán tháo", "Giá giảm mạnh với khối lượng lớn, đóng cửa gần đáy {u}: bên bán chấp nhận giá thấp để thoát hàng."),
    "buying_climax": ("Cao trào mua, giá quay đầu", "Sau một đợt tăng, khối lượng tăng vọt nhưng giá đóng cửa gần đáy {u}: lượng bán ra lớn ở vùng cao."),
    "selling_climax": ("Cao trào bán, giá bật lại", "Sau một đợt giảm, khối lượng tăng vọt nhưng giá rời khỏi đáy {u}: có lực mua đỡ ở vùng thấp."),
    "effort": ("Nhiều khối lượng, giá ít đi", "Khối lượng lớn nhưng biên độ hẹp: hai bên mua bán giằng co."),
}


def classify(df: pd.DataFrame) -> pd.Series:
    """Loại ký hiệu của từng nến, rỗng là không có. `df` có chỉ báo (`add_indicators`): cần `atr_ref`, `vol_ratio`, `spread_atr`, `tr_atr`."""
    o, h, lo, c, atr = (df[k].astype(float) for k in ("open", "high", "low", "close", "atr_ref"))
    atr = atr.where(atr > 0)
    prev, spread = c.shift(1), h - lo
    move = (c - prev) / atr
    # Nến khóa trần, sàn (cao bằng thấp) không có chỗ đóng cửa trong biên độ: lấy theo chiều giá
    pos = ((c - lo) / spread.where(spread > 0)).fillna(0.5 + np.sign(c - prev) / 2)
    top, bottom = h.rolling(SWING_BARS).max().shift(1), lo.rolling(SWING_BARS).min().shift(1)
    big = df["vol_ratio"] >= BIG_VR
    wide = big & (df["spread_atr"] >= WIDE_ATR)
    out = pd.Series("", index=df.index, dtype=object)
    out[big & (df["tr_atr"] <= NARROW_ATR)] = "effort"
    out[big & (move >= MOVE_ATR) & (pos >= STRONG_CLOSE)] = "surge"
    out[big & (move <= -MOVE_ATR) & (pos <= WEAK_CLOSE)] = "selloff"
    # Có đợt giá trước đó thì ghi cao trào thay cho hai loại trên
    out[wide & ((top - prev) / atr >= SWING_ATR) & (lo <= bottom + NEAR_ATR * atr) & (pos >= BOUNCE_CLOSE)] = "selling_climax"
    out[wide & ((prev - bottom) / atr >= SWING_ATR) & (h >= top - NEAR_ATR * atr) & (c < o) & (pos <= WEAK_CLOSE)] = "buying_climax"
    return out


def build_volume_marks(df: pd.DataFrame, timeframe: str = "1D") -> dict[str, Any]:
    """`kinds` (tên, ý nghĩa của từng loại) và `marks` (vị trí nến trong `bars`, loại, câu số liệu)."""
    unit = UNIT.get(timeframe, "phiên")
    kinds = classify(df).to_numpy()
    change = (df["close"].astype(float).pct_change(fill_method=None) * 100).to_numpy()
    ratio = df["vol_ratio"].to_numpy(dtype=float)
    marks = []
    for i in np.flatnonzero(kinds != ""):
        pct = round(float(change[i]), 2) + 0.0
        marks.append({"i": int(i), "kind": kinds[i],
                      "facts": f"{vn_num(ratio[i], 2)} lần trung bình 20 {unit} trước · giá {'+' if pct > 0 else ''}{vn_num(pct, 2)}%"})
    return {"kinds": {k: {"name": name, "text": text.format(u=unit)} for k, (name, text) in KINDS.items()}, "marks": marks,
            "note": f"Chỉ mô tả {unit} này, không phải tín hiệu mua bán."}
