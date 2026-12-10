"""Nhãn khối lượng kiểu VSA trên pane khối lượng của biểu đồ (Wyckoff Workspace, 10/12/2026).

Mỗi nến được đọc theo khối lượng so với trung bình 20 nến trước (`vol_ratio`), biên độ so với ATR của nến trước
(`spread_atr`), vị trí đóng cửa trong biên độ (`close_pos`) và nhịp giá 20 nến trước. Các cột này chỉ dùng dữ liệu tới
chính nến đó nên nhãn của nến i không đổi khi có thêm dữ liệu về sau (không look-ahead).

Lớp chỉ ghi nhận: không đổi pha, tin cậy hay backtest. Ngưỡng là hằng số hiển thị, không phải giả thuyết kiểm định.
Câu giải thích tất định, chỉ mô tả hành vi giá và khối lượng, không phải khuyến nghị mua bán.

`tone`: "pos" nghiêng về phía cầu, "neg" nghiêng về phía cung, "event" cảnh báo (cần chú ý, chưa rõ phía nào).
`strong`: nhãn khối lượng lớn; khi xem nhiều nến giao diện chỉ hiện nhãn mạnh.
"""
from __future__ import annotations

import math
from typing import Any

import pandas as pd

from wyckoff.fmt import vn_num

CLIMAX_VR = 2.0          # cao trào: khối lượng từ 2 lần MA20
CLIMAX_SPREAD = 1.5      # và biên độ từ 1,5 ATR
TREND_BARS = 20          # nhịp giá trước đó: so với đóng cửa 20 nến trước
TREND_PCT = 0.08         # giảm (tăng) từ 8% là đã có nhịp giảm (tăng)
EFFORT_VR = 1.5          # hấp thụ, áp lực bán: khối lượng từ 1,5 lần MA20
LOWER_WICK = 0.4         # rút chân dưới: bóng dưới từ 40% biên độ
NARROW = 0.8             # biên độ hẹp: dưới 0,8 ATR
WEAK_CLOSE = 0.3         # đóng cửa ở 30% thấp của biên độ
SPIKE_VR = 2.5           # khối lượng đột biến
DRY_VR = 0.5             # cạn cung, cạn cầu: khối lượng dưới 0,5 lần MA20 và thấp hơn hai nến trước (0,6 quá dày)

# kind -> (tên hiển thị, tone, mạnh)
KINDS: dict[str, tuple[str, str, bool]] = {
    "selling_climax": ("Bán cao trào", "neg", True),
    "buying_climax": ("Mua cao trào", "event", True),
    "absorption": ("Hấp thụ cung", "pos", True),
    "selling_pressure": ("Áp lực bán", "neg", True),
    "spike": ("Khối lượng đột biến", "event", True),
    "no_supply": ("Cạn cung", "pos", False),
    "no_demand": ("Cạn cầu", "neg", False),
}

# Sự kiện engine trùng nến thì ghi kèm tên sự kiện vào nhãn
EVENT_SUFFIX = {"selling_climax": "SC", "buying_climax": "BC"}


def _num(x: Any) -> float | None:
    if x is None:
        return None
    v = float(x)
    return None if math.isnan(v) else v


def classify(df: pd.DataFrame) -> list[tuple[int, str]]:
    """(chỉ số nến, loại nhãn) cho từng nến có nhãn, theo thứ tự ưu tiên; mỗi nến nhiều nhất một nhãn.

    `df` là khung có chỉ báo (`add_indicators`): cần `open`, `high`, `low`, `close`, `volume`, `vol_ratio`,
    `spread_atr`, `close_pos`. Nến chưa đủ dữ liệu (thiếu MA20 hoặc ATR) bỏ qua."""
    o, h, lo, c, v = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close", "volume"))
    vr = df["vol_ratio"].to_numpy(dtype=float)
    sp = df["spread_atr"].to_numpy(dtype=float)
    cp = df["close_pos"].to_numpy(dtype=float)
    out: list[tuple[int, str]] = []
    for i in range(1, len(df)):
        if math.isnan(vr[i]) or math.isnan(sp[i]):
            continue
        up, down = c[i] > c[i - 1], c[i] < c[i - 1]
        trend = c[i - 1] / c[i - TREND_BARS] - 1 if i >= TREND_BARS and c[i - TREND_BARS] > 0 else 0.0
        rng = h[i] - lo[i]
        wick = (min(o[i], c[i]) - lo[i]) / rng if rng > 0 else 0.0
        kind = None
        if vr[i] >= CLIMAX_VR and sp[i] >= CLIMAX_SPREAD and down and trend <= -TREND_PCT:
            kind = "selling_climax"
        elif vr[i] >= CLIMAX_VR and sp[i] >= CLIMAX_SPREAD and up and trend >= TREND_PCT:
            kind = "buying_climax"
        elif vr[i] >= EFFORT_VR and ((wick >= LOWER_WICK and cp[i] >= 0.5) or (down and sp[i] <= NARROW)):
            kind = "absorption"
        elif vr[i] >= EFFORT_VR and h[i] > h[i - 1] and cp[i] <= WEAK_CLOSE:
            kind = "selling_pressure"
        elif vr[i] >= SPIKE_VR:
            kind = "spike"
        elif i >= 2 and vr[i] <= DRY_VR and sp[i] <= NARROW and v[i] < v[i - 1] and v[i] < v[i - 2]:
            kind = "no_supply" if down else "no_demand" if up else None
        if kind:
            out.append((i, kind))
    return out


def _text(kind: str, vr: float, sp: float | None, cp: float | None, trend: float | None) -> str:
    pct = (vr - 1) * 100
    vol = f"Khối lượng {'+' if pct >= 0 else ''}{vn_num(pct, 0)}% so với MA20"
    spread = f"biên độ {vn_num(sp, 1)} lần ATR" if sp is not None else "biên độ chưa đo được"
    close = f"đóng cửa ở {vn_num((cp or 0) * 100, 0)}% biên độ phiên"
    move = f"sau nhịp {'giảm' if (trend or 0) < 0 else 'tăng'} {vn_num(abs((trend or 0) * 100), 1)}% trong {TREND_BARS} nến" if trend is not None else ""
    if kind == "selling_climax":
        return f"{vol}, {spread}, {move}. Lượng bán tháo dồn dập; theo Wyckoff tay to thường nhận hàng ở những phiên như vậy."
    if kind == "buying_climax":
        return f"{vol}, {spread}, {move}. Lượng mua hưng phấn dồn dập; theo Wyckoff tay to thường phân phối vào những phiên như vậy."
    if kind == "absorption":
        return f"{vol} nhưng {spread}, {close}. Lực bán lớn không đẩy được giá xuống sâu: có bên đang hấp thụ lượng bán."
    if kind == "selling_pressure":
        return f"{vol}, giá vượt đỉnh phiên trước rồi {close}. Lực bán lớn chặn đà tăng ở vùng cao."
    if kind == "spike":
        return f"{vol}, {spread}, {close}. Khối lượng bất thường: theo dõi phiên sau để biết phía nào thắng."
    if kind == "no_supply":
        return f"{vol}, thấp hơn hai phiên trước; nến giảm {spread}. Ít người bán ở mức giá này: nguồn cung đang cạn."
    return f"{vol}, thấp hơn hai phiên trước; nến tăng {spread}. Nhịp tăng thiếu người mua theo: lực cầu yếu."


def volume_notes(df: pd.DataFrame, event_bars: dict[int, str] | None = None) -> list[dict[str, Any]]:
    """Nhãn khối lượng cho view model: `i`, `t`, `kind`, `label`, `tone`, `strong`, `text`.

    `event_bars`: chỉ số nến -> loại sự kiện engine (SC, BC); nến Bán cao trào trùng SC ghi "Bán cao trào (SC)"."""
    event_bars = event_bars or {}
    closes = df["close"].to_numpy(dtype=float)
    notes = []
    for i, kind in classify(df):
        r = df.iloc[i]
        label, tone, strong = KINDS[kind]
        if EVENT_SUFFIX.get(kind) and event_bars.get(i) == EVENT_SUFFIX[kind]:
            label = f"{label} ({EVENT_SUFFIX[kind]})"
        trend = closes[i - 1] / closes[i - TREND_BARS] - 1 if i >= TREND_BARS and closes[i - TREND_BARS] > 0 else None
        notes.append({
            "i": i, "t": pd.Timestamp(df.index[i]).strftime("%Y-%m-%d"), "kind": kind, "label": label, "tone": tone,
            "strong": strong,
            "text": _text(kind, float(r["vol_ratio"]), _num(r["spread_atr"]), _num(r["close_pos"]), trend),
        })
    return notes
