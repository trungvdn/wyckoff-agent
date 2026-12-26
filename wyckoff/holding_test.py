"""Thử nắm giữ (#108, docs/holding-test.md): nếu mua một mã rồi giữ một thời gian thì trước đây phải chịu những gì.

Lấy mỗi phiên trong lịch sử làm một ngày mua ở giá đóng cửa, bán ở giá đóng cửa sau đúng `sessions` phiên, đã trừ phí hai
chiều và thuế bán. Chỉ mô tả quá khứ của giá đã điều chỉnh, không dự báo, không khuyến nghị, không đụng tới engine Wyckoff.

Hàm thuần. Mọi tỷ lệ là % (số âm là lỗ). Số tiền của người dùng không gửi lên server: giao diện nhân tỷ lệ với số tiền
đang nhập (`web/lib/holding.ts`).
"""
from __future__ import annotations

from collections.abc import Callable
from typing import Any

import numpy as np
import pandas as pd

from wyckoff.paper.rules import BANDS_PCT

HORIZONS = {20: "1 tháng", 60: "3 tháng", 120: "6 tháng", 250: "1 năm", 500: "2 năm"}   # số phiên giữ -> tên hiện trên trang
MIN_ENTRIES = 250          # ít hơn chừng này ngày mua (khoảng 1 năm) thì không tính tỷ lệ
LOSSES = range(5, 51)      # các nấc của thanh Mức lỗ tôi chịu được, %
BAND_POINTS = 60           # số điểm vẽ vùng 8 trong 10 lần mua
LIQUID_SESSIONS = 20
SETTLE_SESSIONS = 2        # T+2: hai phiên đầu chưa bán được
LIMIT_SHARE = 0.93         # giá điều chỉnh không khớp đúng bước giá: giảm từ 93% biên độ của sàn coi là hết biên độ (HOSE 6,5%)


def _net(ratio: np.ndarray, fee_pct: float, sell_tax_pct: float) -> np.ndarray:
    """% lãi lỗ sau phí mua, phí bán, thuế bán từ tỷ số giá bán / giá mua."""
    return (ratio * (100 - fee_pct - sell_tax_pct) / (100 + fee_pct) - 1) * 100


def _r(x: Any, digits: int = 2) -> float:
    return round(float(x), digits) + 0.0      # + 0.0: không trả -0.0


def _entries(close: np.ndarray, index: np.ndarray | None, n: int, fee: float, tax: float) -> dict[str, np.ndarray | None]:
    """Mỗi ngày mua một phần tử: kết quả lúc bán, mức lỗ sâu nhất khi đang giữ, phiên thứ mấy, cùng tiền vào VN-Index."""
    held = np.lib.stride_tricks.sliding_window_view(close, n + 1)
    low_at = held.argmin(axis=1)
    return {"ret": _net(close[n:] / close[:-n], fee, tax), "low": _net(held.min(axis=1) / held[:, 0], fee, tax), "low_at": low_at,
            "vs": None if index is None else _net(index[n:] / index[:-n], fee, tax)}


def _stats(e: dict[str, np.ndarray | None]) -> dict[str, Any]:
    ret, low, vs = e["ret"], e["low"], e["vs"]
    p10, mid, p90 = np.percentile(ret, [10, 50, 90])
    return {"entries": len(ret), "win_pct": _r((ret > 0).mean() * 100), "p10": _r(p10), "median": _r(mid), "p90": _r(p90),
            "low_median": _r(np.median(low)), "beat_pct": None if vs is None else _r((ret > vs).mean() * 100)}


def _tolerance(ret: np.ndarray, low: np.ndarray) -> list[dict[str, Any]]:
    """Mỗi nấc lỗ: bao nhiêu lần từng lỗ tới mức đó, và trong các lần đó tới ngày bán về có lãi hay vẫn lỗ từ mức đó."""
    out = []
    for loss in LOSSES:
        hit = low <= -loss
        k = int(hit.sum())
        out.append({"loss": loss, "hit_pct": _r(k / len(low) * 100), "hits": k,
                    "recovered_pct": _r((ret[hit] > 0).mean() * 100) if k else None,
                    "deeper_pct": _r((ret[hit] <= -loss).mean() * 100) if k else None})
    return out


def _band(close: np.ndarray, n: int, fee: float, tax: float) -> list[list[float]]:
    """[phiên thứ t, mốc 10%, mốc 90%] của mọi lần mua tại từng phiên, luôn có điểm cuối `n`."""
    m = len(close) - n
    steps = sorted({*range(0, n + 1, max(1, round(n / BAND_POINTS))), n})
    return [[t, *(_r(v) for v in np.percentile(_net(close[t:t + m] / close[:m], fee, tax), [10, 90]))] for t in steps]


def _exit(close: np.ndarray, days: list[str], value_vnd: np.ndarray, exchange_on: Callable[[str], str], liquidity_pct: float) -> dict[str, Any]:
    """Lúc muốn bán: tiền khớp mỗi phiên, chuỗi phiên giảm hết biên độ dài nhất, mức mất lớn nhất khi cổ phiếu chưa về.
    Biên độ mỗi phiên theo sàn của mã ở phiên đó (`exchange_on`): mã từng chuyển sàn có hai mức trong lịch sử. `limit.pct`
    là mức của phiên cuối chuỗi dài nhất; chưa có phiên nào thì là mức rộng nhất từng áp dụng."""
    limits = [round(BANDS_PCT.get(exchange_on(d), BANDS_PCT["HOSE"]) * LIMIT_SHARE, 1) for d in days]
    run = best = end = 0
    for i, x in enumerate((close[1:] / close[:-1] - 1) * 100, start=1):
        run = run + 1 if x <= -limits[i] else 0
        if run > best:
            best, end = run, i
    two = (close[SETTLE_SESSIONS:] / close[:-SETTLE_SESSIONS] - 1) * 100
    k = int(two.round(2).argmin())      # nhiều ngày cùng mức: lấy ngày sớm nhất
    traded = int(np.median(value_vnd[-LIQUID_SESSIONS:]))
    return {"traded_vnd": traded, "liquidity_pct": liquidity_pct, "per_session_vnd": int(traded * liquidity_pct / 100),
            "limit": {"pct": limits[end] if best else max(limits), "sessions": best, "day": days[end] if best else None,
                      "change_pct": _r((close[end] / close[end - best] - 1) * 100) if best else None},
            "settle": {"sessions": SETTLE_SESSIONS, "day": days[k], "change_pct": _r(two[k])}}


def holding_view(symbol: str, bars: pd.DataFrame, index: pd.DataFrame | None, sessions: int, *, name: str = "", exchange: str = "",
                 fee_pct: float, sell_tax_pct: float, liquidity_pct: float, exchange_on: Callable[[str], str] | None = None) -> dict[str, Any]:
    """Số liệu cho trang `/thu-nam-giu`. `bars`, `index`: nến ngày đã đóng (giá nghìn đồng). Phiên cổ phiếu có giá mà VN-Index
    thiếu nến thì dùng mức VN-Index gần nhất trước đó. `exchange_on(phiên)`: sàn của mã ở phiên đó, không truyền thì là `exchange`. Chưa đủ `MIN_ENTRIES` ngày mua: `available` là False, không có dãy số."""
    if sessions not in HORIZONS:
        raise ValueError(f"sessions phải là một trong {sorted(HORIZONS)}")
    df = bars[bars["close"] > 0]
    ix = None
    if index is not None and not index.empty:
        df = df[df.index >= index.index[0]]            # trước ngày này không có gì để so
        ix = index["close"].reindex(df.index, method="ffill").to_numpy(dtype=float)
    close, days = df["close"].to_numpy(dtype=float), [d.strftime("%Y-%m-%d") for d in df.index]
    cost = {"fee_pct": fee_pct, "sell_tax_pct": sell_tax_pct}
    table, chosen = [], None
    for n, label in HORIZONS.items():
        enough = len(close) - n >= MIN_ENTRIES
        e = _entries(close, ix, n, fee_pct, sell_tax_pct) if enough else None
        table.append({"sessions": n, "label": label, "stats": _stats(e) if e else None})
        if n == sessions:
            chosen = e
    base = {"symbol": symbol, "name": name or None, "exchange": exchange or None, "sessions": sessions, "label": HORIZONS[sessions],
            "as_of": days[-1] if days else None, "history": len(days), "cost": cost, "horizons": table, "available": chosen is not None}
    if chosen is None:
        return {**base, "data": None}
    ret, low = chosen["ret"], chosen["low"]
    order = np.argsort(ret, kind="stable")
    value = close * df["volume"].to_numpy(dtype=float) * 1000
    # Bốn chữ số lẻ: giao diện nhân với số tiền rồi mới làm tròn tới đồng
    return {**base, "data": {
        "days": days, "close": [_r(x, 3) for x in close], "index": None if ix is None else [_r(x) for x in ix],
        "ret": [_r(x, 4) for x in ret], "low": [_r(x, 4) for x in low], "low_at": [int(x) for x in chosen["low_at"]],
        "vs": None if chosen["vs"] is None else [_r(x, 4) for x in chosen["vs"]],
        # vị trí trong `ret` của ba lần mua có nút chọn sẵn
        "picks": {"worst": int(order[0]), "middle": int(order[round((len(order) - 1) / 2)]), "best": int(order[-1])},
        "windows": len(close) // sessions, "band": _band(close, sessions, fee_pct, sell_tax_pct),
        "tolerance": _tolerance(ret, low), "exit": _exit(close, days, value, exchange_on or (lambda _: exchange), liquidity_pct)}}
