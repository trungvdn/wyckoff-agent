"""Cấu trúc phía sau VN-Index cho trang Thị trường (`/api/market/structure`): chỉ số so với cổ phiếu trung vị, phân bố từng
mã, sức mạnh tương đối của ngành, các đợt giảm từ đỉnh.

Cùng nguồn với `wyckoff/market_breadth.py` (nến ngày đã điều chỉnh trong `cache/`, phiên đã đóng), không gọi mạng, không có
dữ liệu người dùng. Chỉ mô tả, không dự báo và không khuyến nghị.

- **Cổ phiếu trung vị**: mỗi phiên lấy trung vị của % thay đổi (so với phiên gốc) trên các mã HOSE có giá ở cả phiên gốc và
  phiên cuối. Mỗi mã một phiếu, không theo vốn hóa.
- **Phần còn lại khi bỏ mã lớn nhất**: rổ các mã đó theo vốn hóa phiên gốc (số cổ phiếu lưu hành hiện nay), bỏ mã có vốn hóa
  lớn nhất HOSE. Là ước tính: không phải chỉ số chính thức, chưa tính thay đổi số cổ phiếu trong kỳ.
- **Đóng góp điểm** của từng mã trong một mốc: `VNI_gốc × vốn_hóa_gốc / Σ vốn_hóa_gốc × % thay đổi`. Trả kèm tổng ước tính và
  thay đổi thật của chỉ số để người xem tự đối chiếu.
- Mã đã hủy niêm yết không có trong `cache/` nên trung vị có thiên lệch sống sót nhẹ; giá đã điều chỉnh cổ tức còn chỉ số thì
  không, nên trung vị nghiêng về phía cao hơn thực tế.
- **Ngành**: thay đổi theo vốn hóa trừ thay đổi VN-Index cùng kỳ (điểm %), 60 và 20 phiên, kèm ba điểm cách nhau 5 phiên trước đó.
- **Đợt giảm**: từ một đỉnh đóng cửa tới khi vượt lại đỉnh đó, chỉ giữ đợt sâu từ 10%.
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

import numpy as np
import pandas as pd

from wyckoff.market_breadth import OTHER_SECTOR, PERF_WINDOWS, Sector, _r, _weighted_change

LOOKBACK = 250              # đỉnh, đáy đóng cửa gần nhất và mốc "250 phiên"
MIN_WINDOW = 5              # mốc ngắn hơn chừng này phiên thì bỏ (đường quá ngắn, chưa nói được gì)
TOP_IMPACT = 4
PATH_POINTS = 60            # số điểm tối đa của đường giá nhỏ mỗi mã tác động (chỉ để nhìn hình dạng)
ROTATION = (60, 20)         # trục ngang, trục dọc của bản đồ ngành, phiên
TRAIL = (15, 10, 5, 0)      # các điểm của đường đi, số phiên trước phiên cuối
DRAWDOWN_MIN_PCT = 10.0
DRAWDOWN_POINTS = 260       # số phiên của mỗi đường đợt giảm trả về (đợt dài hơn thì cắt đường, số liệu vẫn đủ)
RANK_SESSIONS = 200         # so tỷ lệ mã trên SMA50 với các phiên gần đây


def _d(ts: Any) -> str:
    return f"{ts:%Y-%m-%d}"


def _starts(ic: pd.Series) -> list[tuple[str, str, pd.Timestamp]]:
    """Phiên gốc của từng mốc: cuối năm trước, đỉnh và đáy đóng cửa trong `LOOKBACK` phiên, đúng `LOOKBACK` phiên trước."""
    out: list[tuple[str, str, pd.Timestamp]] = []
    before = ic.index[ic.index.year < ic.index[-1].year]
    if len(before):
        out.append(("ytd", "Từ đầu năm", before[-1]))
    tail = ic.iloc[-LOOKBACK:]
    for key, ts in (("peak", tail.idxmax()), ("trough", tail.idxmin())):
        out.append((key, f"Từ {'đỉnh' if key == 'peak' else 'đáy'} {ts:%d/%m}", ts))
    if len(ic) > LOOKBACK:
        out.append(("year", f"{LOOKBACK} phiên", ic.index[-1 - LOOKBACK]))
    return [x for x in out if len(ic) - 1 - ic.index.get_loc(x[2]) >= MIN_WINDOW]


def _window(key: str, label: str, start: pd.Timestamp, prices: pd.DataFrame, ic: pd.Series, shares: pd.Series,
            largest: str) -> dict[str, Any] | None:
    seg = prices.loc[start:]
    ok = seg.columns[seg.iloc[0].notna() & (seg.iloc[0] > 0) & seg.iloc[-1].notna()]
    if len(ok) < 2:
        return None
    seg = seg[ok]
    chg = (seg / seg.iloc[0] - 1) * 100
    base_cap = shares[ok] * seg.iloc[0]
    idx = (ic.loc[start:] / ic.loc[start] - 1) * 100
    last = chg.iloc[-1]
    points = float(ic.loc[start]) * base_cap / base_cap.sum() * last / 100
    rest = base_cap.drop(labels=[largest], errors="ignore")
    # Mã thiếu giá giữa chừng: chia cho vốn hóa gốc của đúng các mã có giá phiên đó
    part = chg[rest.index]
    without = (part * rest).sum(axis=1) / (part.notna() * rest).sum(axis=1)
    order = points.sort_values()

    def row(s: str) -> dict[str, Any]:
        path = chg[s].dropna()
        at = np.unique(np.linspace(0, len(path) - 1, min(len(path), PATH_POINTS)).round().astype(int))
        return {"s": s, "points": _r(points[s], 1), "pct": _r(last[s]), "path": [_r(x) for x in path.iloc[at]]}

    up = [row(s) for s in order.index[::-1] if points[s] > 0][:TOP_IMPACT]
    down = [row(s) for s in order.index if points[s] < 0][:TOP_IMPACT]
    return {
        "id": key, "label": label, "from": _d(start), "n": len(ok),
        "t": [_d(x) for x in seg.index],
        "index": [_r(x) for x in idx], "median": [_r(x) for x in chg.median(axis=1)],
        "without_largest": [_r(x) for x in without] if largest in ok else None,
        "down_pct": _r((last < 0).mean() * 100, 1), "below_index": int((last < idx.iloc[-1]).sum()),
        "up": up, "down": down,
        "estimated": _r(points.sum(), 1), "actual": _r(ic.iloc[-1] - ic.loc[start], 1),
    }


def _distribution(prices: pd.DataFrame, ic: pd.Series) -> dict[str, Any]:
    """Số mã tăng, giảm, đứng giá, trung vị và số mã kém VN-Index theo 1, 20, 60 phiên."""
    out: dict[str, Any] = {}
    for key, n in PERF_WINDOWS.items():
        if len(prices) <= n:
            continue
        a, z = prices.iloc[-1 - n], prices.iloc[-1]
        ok = a.notna() & z.notna() & (a > 0)
        p = ((z[ok] / a[ok] - 1) * 100).round(2)
        idx = float(ic.iloc[-1] / ic.iloc[-1 - n] - 1) * 100
        out[key] = {"n": len(p), "up": int((p > 0).sum()), "down": int((p < 0).sum()), "unchanged": int((p == 0).sum()),
                    "median": _r(p.median()), "index": _r(idx), "below_index": int((p < round(idx, 2)).sum())}
    return out


def _rotation(filled: pd.DataFrame, ic: pd.Series, shares: pd.Series, sectors: Iterable[Sector]) -> list[dict[str, Any]]:
    out = []
    if len(filled) <= max(ROTATION) + max(TRAIL):
        return out
    for sec in sectors:
        syms = [s for s in sec.symbols if s in filled.columns]
        if sec.id == OTHER_SECTOR[0] or not syms:
            continue
        trail = []
        for back in TRAIL:
            e = len(filled) - 1 - back
            pt = []
            for n in ROTATION:
                c = _weighted_change(filled[syms].iloc[e], filled[syms].iloc[e - n], shares[syms])
                pt.append(None if c is None else _r(c - (float(ic.iloc[e] / ic.iloc[e - n]) - 1) * 100))
            if None not in pt:
                trail.append(pt)
        if trail and len(trail) == len(TRAIL):
            out.append({"id": sec.id, "label": sec.label, "long": trail[-1][0], "short": trail[-1][1], "trail": trail})
    return out


def drawdowns(ic: pd.Series, min_pct: float = DRAWDOWN_MIN_PCT) -> list[dict[str, Any]]:
    """Các đợt giảm từ `min_pct`% của đóng cửa, cũ trước; đợt cuối có `recovered` null khi chưa vượt lại đỉnh."""
    c = ic.to_numpy(float)
    spans: list[tuple[int, int | None]] = []
    peak = 0
    for i in range(1, len(c)):
        if c[i] >= c[peak]:
            if i - peak > 1:
                spans.append((peak, i))
            peak = i
    if len(c) and peak < len(c) - 1:
        spans.append((peak, None))
    out = []
    for a, z in spans:
        path = (c[a:(z + 1) if z is not None else None] / c[a] - 1) * 100
        low = int(np.argmin(path))
        if path[low] > -min_pct:
            continue
        out.append({"peak": _d(ic.index[a]), "value": _r(c[a]), "depth_pct": _r(path[low]), "to_low": low,
                    "low": _d(ic.index[a + low]), "recovered": _d(ic.index[z]) if z is not None else None,
                    "to_recover": z - a - low if z is not None else None, "sessions": len(path) - 1,
                    "current_pct": _r(path[-1]) if z is None else None,
                    "path": [_r(x, 1) for x in path[:DRAWDOWN_POINTS + 1]]})
    return out


def _join(close: pd.DataFrame, index: pd.DataFrame | None) -> tuple[pd.DataFrame, pd.Series, pd.Series] | None:
    """(giá cổ phiếu, VN-Index cùng phiên, VN-Index đủ lịch sử), tới phiên mới nhất có ở cả hai nguồn; dưới hai phiên -> None."""
    if close.empty or index is None or index.empty:
        return None
    ic_full = index["close"].dropna()
    days = close.index.intersection(ic_full.index)
    if len(days) < 2:
        return None
    ic_full = ic_full.loc[: days[-1]]
    return close.loc[: days[-1]].ffill(limit=5).reindex(days), ic_full.reindex(days), ic_full


def sector_rs(close: pd.DataFrame, shares: Mapping[str, int | None], index: pd.DataFrame | None, sectors: Iterable[Sector],
              as_of: str) -> dict[str, tuple[float, float]]:
    """Mã ngành -> thay đổi của ngành trừ VN-Index (điểm %) 60 và 20 phiên, chỉ dùng giá tới hết phiên `as_of`. Cùng số với bản đồ
    sức mạnh ngành ở trang Thị trường khi cùng phiên."""
    joined = _join(close.loc[:as_of], None if index is None else index.loc[:as_of])
    if joined is None:
        return {}
    filled, ic, _ = joined
    rows = _rotation(filled, ic, pd.Series({s: float(shares.get(s) or 0) for s in close.columns}), sectors)
    return {r["id"]: (r["long"], r["short"]) for r in rows}


def structure_view(close: pd.DataFrame, shares: Mapping[str, int | None], exchange_of: Mapping[str, str],
                   index: pd.DataFrame | None, sectors: Iterable[Sector] = ()) -> dict[str, Any]:
    """JSON cho `/api/market/structure`. `close`: kết quả `load_panel` (chỉ cổ phiếu); `index`: nến ngày VN-Index đủ lịch sử.
    Phiên cuối là phiên mới nhất có ở cả hai nguồn."""
    empty: dict[str, Any] = {"session_day": None, "largest": None, "windows": [], "distribution": {}, "breadth_rank": None,
                             "rotation": [], "drawdowns": [], "history_from": None}
    joined = _join(close, index)
    if joined is None:
        return empty
    filled, ic, ic_full = joined
    days = filled.index
    sh = pd.Series({s: float(shares.get(s) or 0) for s in close.columns})
    # Chỉ mã có giao dịch ở phiên cuối, có số cổ phiếu (cùng tập với đóng góp điểm của /api/market/breadth)
    hose = [s for s in close.columns if (exchange_of.get(s) or "").upper() == "HOSE" and sh[s] > 0
            and pd.notna(close.at[days[-1], s])]
    out = {**empty, "session_day": _d(days[-1]), "rotation": _rotation(filled, ic, sh, sectors),
           "drawdowns": drawdowns(ic_full), "history_from": _d(ic_full.index[0])}
    if not hose:
        return out
    prices = filled[hose]
    caps = prices.iloc[-1] * sh[hose]
    largest = str(caps.idxmax())
    out["largest"] = {"s": largest, "weight_pct": _r(caps[largest] / caps.sum() * 100, 1)}
    out["windows"] = [w for k, label, ts in _starts(ic) if (w := _window(k, label, ts, prices, ic, sh[hose], largest))]
    out["distribution"] = _distribution(prices, ic)
    ma = prices.rolling(50, min_periods=50).mean()
    ok = ma.notna() & prices.notna()
    above = (((prices > ma) & ok).sum(axis=1) / ok.sum(axis=1).replace(0, np.nan) * 100).dropna().iloc[-RANK_SESSIONS:]
    if len(above) > 20:
        out["breadth_rank"] = {"above50": _r(above.iloc[-1], 1), "sessions": len(above) - 1,
                               "lower_than_pct": _r((above.iloc[:-1] > above.iloc[-1]).mean() * 100, 1)}
    return out
