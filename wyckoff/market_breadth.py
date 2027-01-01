"""Số liệu toàn thị trường cho trang VN-Index (`/api/market/breadth`): độ rộng, bản đồ nhiệt, đóng góp điểm, dòng tiền
theo ngành, độ rộng lịch sử, sức khỏe thị trường và câu tóm tắt phiên.

Nguồn duy nhất là nến ngày trong `cache/` (giá đã điều chỉnh, nghìn đồng), cùng nguồn với tab Bảng giá, nên mọi số là của
**phiên đã đóng** mới nhất trong cache (`session_day`), không phải số trong phiên. Không gọi mạng, không có dữ liệu người dùng.

- Phạm vi: HOSE, VN30 (rổ `margin_symbols` của config/paper.yaml), UPCOM (UPCOM và mã HNX chuyển sang HOSE từ 28/12/2026
  chỉ có mã đủ thanh khoản được đồng bộ, `scripts/sync_liquid.py`). Mỗi mã thuộc đúng một sàn theo `config/symbols.csv` nên không đếm trùng; VN30 là tập
  con của HOSE.
- Trạng thái giá phiên: trần, tăng, tham chiếu, giảm, sàn so với đóng cửa phiên liền trước; trần, sàn theo biên độ và
  bước giá của sàn (`price_band`). Giá đã điều chỉnh nên ngày không hưởng quyền có thể lệch nhẹ với bảng điện.
- Giá trị giao dịch ước tính = đóng cửa × khối lượng (đồng, số nguyên), chỉ khớp lệnh, không có thỏa thuận.
- Vốn hóa = cổ phiếu lưu hành (`cache/fundamentals.csv`) × đóng cửa. Mã thiếu số cổ phiếu thì không có vốn hóa.
- Đóng góp điểm vào VN-Index (ước tính): `VNI_tham_chiếu × lưu_hành × (giá − tham_chiếu) / Σ_HOSE(lưu_hành × tham_chiếu)`.
  Chưa điều chỉnh tỷ lệ tự do chuyển nhượng; trả kèm tổng ước tính và thay đổi thật của chỉ số để người xem tự đối chiếu.
- Ngành: `config/sectors.yaml` (soạn tay, không phải chuẩn ICB); mã chưa phân ngành vào nhóm "Khác".
- Ngành theo 1 phiên, 1 tuần (5 phiên), 1 tháng (20 phiên): thay đổi theo vốn hóa
  `Σ lưu_hành × giá_t / Σ lưu_hành × giá_{t−k} − 1`; ngành không có mã nào có số cổ phiếu thì lấy trung bình cộng.
- Phiên phân phối (quy tắc O'Neil, cố định trước): VN-Index giảm từ 0,2% trở lên với khối lượng lớn hơn phiên liền
  trước, đếm trong 25 phiên gần nhất.
- Không có điểm số tổng hợp 0–100, không xếp hạng "mã tốt nhất": chỉ đếm và đo.
"""
from __future__ import annotations

import math
import os
import threading
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import yaml

from wyckoff.data.cache import cache_path
from wyckoff.fmt import vn_int, vn_num
from wyckoff.indicators.ticks import round_to_tick
from wyckoff.paper.rules import BANDS_PCT, price_band, to_vnd

SECTORS_PATH = Path(__file__).resolve().parents[1] / "config" / "sectors.yaml"
OTHER_SECTOR = ("other", "Khác")

TAIL_ROWS = 280                 # đủ cho SMA200 của 60 phiên lịch sử và đỉnh/đáy 250 phiên
HISTORY_SESSIONS = 60           # độ rộng lịch sử
MA_WINDOWS = (20, 50, 200)      # tỷ lệ mã đóng cửa trên đường trung bình
HIGH_LOW_SESSIONS = 250         # đỉnh, đáy 52 tuần theo phiên
SECTOR_WINDOWS = {"1d": 1, "1w": 5, "1m": 20}
# Bảng hiệu suất cùng kỳ của Quick View: mã, ngành, VN-Index cùng ngày đầu (`filled.index[-1 - n]`) và ngày cuối (phiên
# mới nhất), cùng công thức (đóng cửa cuối ÷ đóng cửa đầu − 1), giá đã điều chỉnh của cache/
PERF_WINDOWS = {"1": 1, "20": 20, "60": 60}
SPARK_SESSIONS = 20
VALUE_AVG_SESSIONS = 20         # thanh khoản tương đối: so với trung bình 20 phiên trước
MIN_COVERAGE = 0.8      # phiên mới nhất cần ít nhất 80% số mã của phiên trước mới được dùng
DIST_LOOKBACK = 25              # phiên phân phối: cửa sổ đếm
DIST_DROP_PCT = 0.2             # phiên phân phối: mức giảm tối thiểu, %
TOP_CONTRIB = 10
SCOPES = ("HOSE", "VN30", "UPCOM")
STATES = ("ceiling", "up", "unchanged", "down", "floor")
EPS = 1e-9


@dataclass(frozen=True)
class Sector:
    id: str
    label: str
    symbols: tuple[str, ...]


_sector_cache: dict[Path, tuple[float, tuple[Sector, ...]]] = {}
_lock = threading.Lock()


def load_sectors(path: str | Path = SECTORS_PATH) -> tuple[Sector, ...]:
    """Đọc `config/sectors.yaml` (đọc lại khi file đổi); thiếu file thì rỗng. Mã trùng giữa hai ngành thì báo lỗi."""
    p = Path(path)
    try:
        mtime = p.stat().st_mtime
    except OSError:
        return ()
    with _lock:
        hit = _sector_cache.get(p)
        if hit and hit[0] == mtime:
            return hit[1]
    raw = yaml.safe_load(p.read_text(encoding="utf-8")) or {}
    out, seen = [], set()
    for s in raw.get("sectors") or []:
        syms = tuple(str(x).upper() for x in s.get("symbols") or [])
        dup = seen.intersection(syms)
        if dup:
            raise ValueError(f"Mã thuộc hai ngành trong {p.name}: {', '.join(sorted(dup))}")
        seen.update(syms)
        out.append(Sector(str(s["id"]), str(s["label"]), syms))
    sectors = tuple(out)
    with _lock:
        _sector_cache[p] = (mtime, sectors)
    return sectors


def read_rows(path: Path, rows: int = TAIL_ROWS) -> list[tuple[date, float, float]]:
    """`rows` dòng cuối của file nến ngày: (ngày, đóng cửa, khối lượng). Chỉ đọc phần đuôi file."""
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            size = f.tell()
            f.seek(max(0, size - (rows + 2) * 72))
            lines = f.read().decode("utf-8", "replace").splitlines()
    except OSError:
        return []
    out = []
    for line in lines[-rows:]:
        parts = line.strip().split(",")
        if len(parts) < 6:
            continue
        try:
            out.append((date.fromisoformat(parts[0][:10]), float(parts[4]), float(parts[5] or 0)))
        except ValueError:
            continue
    return out


_panel_cache: dict[str, tuple[tuple[Any, ...], tuple[pd.DataFrame, pd.DataFrame]]] = {}


def drop_partial(close: pd.DataFrame, volume: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Bỏ phiên mới nhất khi mới có ít mã (script đồng bộ đang chạy dở): dưới `MIN_COVERAGE` số mã của phiên liền trước thì
    trang vẫn đọc phiên trước, tránh tính độ rộng, GTGD trên vài mã."""
    while len(close) > 1:
        n = close.iloc[-2:].notna().sum(axis=1)
        if n.iloc[1] >= n.iloc[0] * MIN_COVERAGE:
            break
        close, volume = close.iloc[:-1], volume.iloc[:-1]
    return close, volume


def load_panel(cache_dir: str | Path, symbols: Iterable[str]) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(đóng cửa, khối lượng): hàng là ngày, cột là mã; bỏ phiên cuối còn đồng bộ dở (`drop_partial`). Đệm theo thời điểm sửa file của mọi mã."""
    syms = sorted(set(symbols))
    paths = {s: cache_path(cache_dir, s) for s in syms}
    sig = tuple((s, os.path.getmtime(p)) for s, p in paths.items() if p.exists())
    key = str(Path(cache_dir).resolve())
    with _lock:
        hit = _panel_cache.get(key)
        if hit and hit[0] == sig:
            return hit[1]
    closes, vols = {}, {}
    for s, _ in sig:
        rows = read_rows(paths[s])
        if not rows:
            continue
        idx = pd.DatetimeIndex([pd.Timestamp(r[0]) for r in rows])
        closes[s] = pd.Series([r[1] for r in rows], index=idx)
        vols[s] = pd.Series([r[2] for r in rows], index=idx)
    close = pd.DataFrame(closes).sort_index()
    volume = pd.DataFrame(vols).sort_index()
    close, volume = drop_partial(close, volume)
    with _lock:
        _panel_cache[key] = (sig, (close, volume))
    return close, volume


def _r(x: Any, d: int = 2) -> float | None:
    if x is None:
        return None
    x = float(x)
    return None if not math.isfinite(x) else round(x, d)


def price_state(close: float, ref: float, exchange: str | None) -> str:
    """Trạng thái so với tham chiếu: ceiling, up, unchanged, down, floor."""
    if abs(close - ref) < EPS:
        return "unchanged"
    if exchange in BANDS_PCT:
        floor, ceiling = price_band(ref, exchange)
        if close >= ceiling - EPS:
            return "ceiling"
        if close <= floor + EPS:
            return "floor"
    return "up" if close > ref else "down"


def day_state(close: float | None, day_pct: float | None, exchange: str | None) -> str | None:
    """`price_state` cho dòng chỉ có giá và % trong phiên (Theo dõi, lượt quét): tính ngược giá tham chiếu từ % rồi đưa về bước giá
    gần nhất, nên % làm tròn hai chữ số vẫn ra đúng giá trần, sàn. Thiếu số thì None.

    >>> day_state(8.0, -6.98, "HOSE"), day_state(54.9, -6.95, "HOSE"), day_state(17.05, 6.9, "HOSE"), day_state(21.5, -1.83, "HOSE")
    ('floor', 'floor', 'ceiling', 'down')
    """
    if close is None or day_pct is None or day_pct <= -100:
        return None
    if day_pct == 0 or exchange not in BANDS_PCT:
        return "unchanged" if day_pct == 0 else "up" if day_pct > 0 else "down"
    raw = close / (1 + day_pct / 100)
    ref = min((round_to_tick(raw, exchange, m) for m in ("down", "up")), key=lambda x: abs(x - raw))
    state = price_state(close, ref, exchange)
    return state if state in ("ceiling", "floor") else "up" if day_pct > 0 else "down"


def _weighted_change(cur: pd.Series, base: pd.Series, shares: pd.Series) -> float | None:
    """% thay đổi theo vốn hóa của nhóm; không có số cổ phiếu thì trung bình cộng."""
    ok = cur.notna() & base.notna() & (base > 0)
    if not ok.any():
        return None
    w = shares[ok].fillna(0)
    if (w > 0).any():
        w = w[w > 0]
        return float((w * cur[w.index]).sum() / (w * base[w.index]).sum() - 1) * 100
    return float((cur[ok] / base[ok] - 1).mean() * 100)


def distribution_days(index: pd.DataFrame, lookback: int = DIST_LOOKBACK, drop_pct: float = DIST_DROP_PCT) -> list[str]:
    """Ngày phân phối trong `lookback` phiên cuối của chỉ số (cột close, volume): giảm ≥ `drop_pct`% và khối lượng lớn hơn
    phiên liền trước."""
    c, v = index["close"], index["volume"]
    chg = (c / c.shift(1) - 1) * 100
    hit = (chg <= -drop_pct) & (v > v.shift(1))
    tail = hit.iloc[-lookback:]
    return [f"{ts:%Y-%m-%d}" for ts, x in tail.items() if bool(x)]


def breadth_view(close: pd.DataFrame, volume: pd.DataFrame, exchange_of: Mapping[str, str],
                 names: Mapping[str, str], shares: Mapping[str, int | None], vn30: Iterable[str],
                 index: pd.DataFrame | None, sectors: tuple[Sector, ...] = ()) -> dict[str, Any]:
    """JSON cho `/api/market/breadth`. `close`, `volume`: kết quả `load_panel` (chỉ cổ phiếu); `index`: nến ngày VN-Index
    (cột close, volume) từ cache, để đối chiếu đóng góp, đếm phiên phân phối và viết câu tóm tắt."""
    if close.empty:
        return {"session_day": None, "stocks": [], "scopes": {}, "sectors": [], "history": [], "health": None,
                "contribution": None, "brief": None}
    vn30_set = {s.upper() for s in vn30}
    sector_of = {s: (sec.id, sec.label) for sec in sectors for s in sec.symbols}
    session_ts = close.index.max()
    filled = close.ffill(limit=5)
    raw_last = close.iloc[-1]
    traded = raw_last.notna()        # có nến ở phiên mới nhất
    prev = filled.iloc[-2] if len(filled) > 1 else pd.Series(dtype=float)
    vol_last = volume.iloc[-1]
    # khối lượng trung bình 20 phiên trước phiên mới nhất: khối lượng tương đối của từng mã (tooltip bản đồ nhiệt)
    vol_avg = volume.iloc[-1 - VALUE_AVG_SESSIONS:-1].mean() if len(volume) > VALUE_AVG_SESSIONS else pd.Series(dtype=float)
    spark_close = filled.iloc[-SPARK_SESSIONS:]
    perf_start = {k: filled.index[-1 - n] for k, n in PERF_WINDOWS.items() if len(filled) > n}
    sh = pd.Series({s: float(shares.get(s) or 0) or np.nan for s in close.columns})

    # ---- từng mã của phiên mới nhất
    stocks = []
    for s in close.columns:
        if not traded[s] or s not in prev or pd.isna(prev[s]) or prev[s] <= 0:
            continue
        c, ref = float(raw_last[s]), float(prev[s])
        ex = (exchange_of.get(s) or "").upper() or None
        v = int(vol_last[s]) if not pd.isna(vol_last[s]) else 0
        cap = int(round(sh[s] * to_vnd(c))) if not pd.isna(sh[s]) else None
        sid, slabel = sector_of.get(s, OTHER_SECTOR)
        stocks.append({"s": s, "n": names.get(s), "ex": ex, "vn30": s in vn30_set, "sec": sid, "c": _r(c), "r": _r(ref),
                       "p": _r((c / ref - 1) * 100), "v": v, "val": to_vnd(c) * v, "cap": cap,
                       "st": price_state(c, ref, ex), "ctb": None,
                       "vr": _r(v / float(vol_avg[s])) if s in vol_avg and not pd.isna(vol_avg[s]) and vol_avg[s] > 0 else None,
                       "k": [_r(x) for x in spark_close[s].dropna()],
                       "pf": {k: _r((c / float(filled.at[ts, s]) - 1) * 100) if filled.at[ts, s] == filled.at[ts, s] and filled.at[ts, s] > 0 else None
                              for k, ts in perf_start.items()}})
    by_sym = {x["s"]: x for x in stocks}

    # ---- đóng góp điểm (HOSE)
    contribution = None
    session_day = f"{session_ts:%Y-%m-%d}"
    if index is not None and len(index) > 1 and session_ts in index.index:
        pos = index.index.get_loc(session_ts)
        if pos > 0:
            idx_ref = float(index["close"].iloc[pos - 1])
            idx_close = float(index["close"].iloc[pos])
            hose = [x for x in stocks if x["ex"] == "HOSE" and x["cap"] is not None]
            base = sum(sh[x["s"]] * x["r"] for x in hose)
            if base > 0:
                for x in hose:
                    x["ctb"] = _r(idx_ref * sh[x["s"]] * (x["c"] - x["r"]) / base, 3)
                ranked = sorted(hose, key=lambda x: x["ctb"] or 0)
                contribution = {
                    "index_ref": _r(idx_ref), "index_close": _r(idx_close), "actual": _r(idx_close - idx_ref),
                    "estimated": _r(sum(x["ctb"] or 0 for x in hose)), "covered": len(hose),
                    "gainers": [x["s"] for x in reversed(ranked) if (x["ctb"] or 0) > 0][:TOP_CONTRIB],
                    "losers": [x["s"] for x in ranked if (x["ctb"] or 0) < 0][:TOP_CONTRIB],
                }

    # ---- độ rộng theo phạm vi
    def in_scope(x: dict[str, Any], scope: str) -> bool:
        return x["vn30"] if scope == "VN30" else x["ex"] == scope

    scopes: dict[str, Any] = {}
    for scope in SCOPES:
        rows = [x for x in stocks if in_scope(x, scope)]
        counts = {k: 0 for k in STATES}
        for x in rows:
            counts[x["st"]] += 1
        listed = [s for s in close.columns if (s in vn30_set if scope == "VN30" else (exchange_of.get(s) or "").upper() == scope)]
        scopes[scope] = {**counts, "total": len(rows), "value": sum(x["val"] for x in rows),
                         "missing": len(listed) - len(rows)}

    # ---- VN-Index cùng các cửa sổ của ngành: sức mạnh tương đối = thay đổi ngành − thay đổi chỉ số (điểm %)
    index_change: dict[str, float | None] = {k: None for k in SECTOR_WINDOWS}
    if index is not None and session_ts in index.index:
        ic = index["close"].loc[:session_ts]
        for k, n in SECTOR_WINDOWS.items():
            if len(ic) > n and ic.iloc[-1 - n] > 0:
                index_change[k] = _r((ic.iloc[-1] / ic.iloc[-1 - n] - 1) * 100)

    index_perf: dict[str, float | None] = {k: None for k in PERF_WINDOWS}
    if index is not None and session_ts in index.index:
        for k, ts in perf_start.items():
            if ts in index.index and index.at[ts, "close"] > 0:
                index_perf[k] = _r((index.at[session_ts, "close"] / index.at[ts, "close"] - 1) * 100)

    # ---- ngành
    hose_value_hist = None
    values = (filled * volume.reindex_like(filled).fillna(0) * 1000)
    sector_rows = []
    groups: dict[str, list[str]] = {}
    for x in stocks:
        groups.setdefault(x["sec"], []).append(x["s"])
    labels = {sec.id: sec.label for sec in sectors} | {OTHER_SECTOR[0]: OTHER_SECTOR[1]}
    for sid, syms in groups.items():
        cur = filled[syms].iloc[-1]
        changes = {}
        for k, n in SECTOR_WINDOWS.items():
            changes[k] = _r(_weighted_change(cur, filled[syms].iloc[-1 - n], sh[syms])) if len(filled) > n else None
        val_today = int(sum(by_sym[s]["val"] for s in syms))
        past = values[syms].iloc[-1 - VALUE_AVG_SESSIONS:-1].sum(axis=1)
        avg = float(past.mean()) if len(past) else 0.0
        spark_frame = filled[syms].iloc[-SPARK_SESSIONS - 1:]
        full = spark_frame.columns[spark_frame.notna().all()]
        spark: list[float] = []
        if len(full):
            w = sh[full].fillna(0)
            series = (spark_frame[full] * w).sum(axis=1) if (w > 0).any() else spark_frame[full].mean(axis=1)
            if series.iloc[0] > 0:
                spark = [_r(v / series.iloc[0] * 100, 3) for v in series]   # type: ignore[misc]
        st = {k: 0 for k in STATES}
        for s in syms:
            st[by_sym[s]["st"]] += 1
        rs = {k: _r(changes[k] - index_change[k]) if changes[k] is not None and index_change[k] is not None else None
              for k in SECTOR_WINDOWS}
        perf = {k: _r(v) if (v := _weighted_change(cur, filled[syms].loc[ts], sh[syms])) is not None else None
                for k, ts in perf_start.items()}
        sector_rows.append({"id": sid, "label": labels.get(sid, sid), "count": len(syms), "change": changes, "rs": rs,
                            "value": val_today, "value_ratio": _r(val_today / avg) if avg > 0 else None,
                            "up": st["up"] + st["ceiling"], "down": st["down"] + st["floor"], "unchanged": st["unchanged"],
                            "cap": sum(by_sym[s]["cap"] or 0 for s in syms) or None, "spark": spark, "perf": perf})
    sector_rows.sort(key=lambda r: -r["value"])

    # ---- độ rộng lịch sử và trên đường trung bình (HOSE)
    hose_cols = [s for s in close.columns if (exchange_of.get(s) or "").upper() == "HOSE"]
    hc, hraw = filled[hose_cols], close[hose_cols]
    diff = hc - hc.shift(1)
    ma = {w: hc.rolling(w, min_periods=w).mean() for w in MA_WINDOWS}
    hose_value_hist = values[hose_cols].sum(axis=1)
    # GTGD mỗi phiên so với trung bình 20 phiên trước phiên đó (cùng công thức với health.value_ratio)
    value_avg_hist = hose_value_hist.shift(1).rolling(VALUE_AVG_SESSIONS, min_periods=VALUE_AVG_SESSIONS).mean()
    history = []
    for ts in hc.index[-HISTORY_SESSIONS:]:
        live = hraw.loc[ts].notna()
        d = diff.loc[ts][live]
        row = {"t": f"{ts:%Y-%m-%d}", "up": int((d > EPS).sum()), "down": int((d < -EPS).sum()),
               "unchanged": int((d.abs() <= EPS).sum())}
        n_live = row["up"] + row["down"] + row["unchanged"]
        row["up_pct"] = _r(row["up"] / n_live * 100, 1) if n_live else None   # tỷ lệ mã tăng, %
        for w in MA_WINDOWS:
            m = ma[w].loc[ts][live]
            ok = m.notna()
            row[f"above{w}"] = _r((hc.loc[ts][live][ok] > m[ok]).mean() * 100, 1) if ok.any() else None
        if index is not None and ts in index.index:
            row["index"] = _r(index.loc[ts, "close"])
        row["value"] = int(hose_value_hist.loc[ts])       # GTGD khớp lệnh HOSE ước tính, đồng
        avg = value_avg_hist.loc[ts]
        row["value_ratio"] = _r(row["value"] / avg) if avg == avg and avg > 0 else None   # so TB20, lần
        history.append(row)

    # ---- sức khỏe
    last = hc.iloc[-1][hraw.iloc[-1].notna()]
    above = {}
    for w in MA_WINDOWS:
        m = ma[w].iloc[-1][last.index]
        ok = m.notna()
        above[str(w)] = {"pct": _r((last[ok] > m[ok]).mean() * 100, 1) if ok.any() else None, "n": int(ok.sum())}
    window = hc.iloc[-HIGH_LOW_SESSIONS:]
    enough = window.notna().sum() >= HIGH_LOW_SESSIONS
    prior = window.iloc[:-1]
    highs = sorted(s for s in last.index if enough.get(s, False) and last[s] >= prior[s].max() - EPS)
    lows = sorted(s for s in last.index if enough.get(s, False) and last[s] <= prior[s].min() + EPS)
    hose_val = [x for x in stocks if x["ex"] == "HOSE"]
    total_val = sum(x["val"] for x in hose_val)
    top10 = sum(sorted((x["val"] for x in hose_val), reverse=True)[:10])
    avg_val = float(hose_value_hist.iloc[-1 - VALUE_AVG_SESSIONS:-1].mean()) if len(hose_value_hist) > VALUE_AVG_SESSIONS else None
    secs_up = sum(1 for r in sector_rows if r["id"] != OTHER_SECTOR[0] and (r["change"]["1d"] or 0) > 0)
    secs_n = sum(1 for r in sector_rows if r["id"] != OTHER_SECTOR[0] and r["change"]["1d"] is not None)
    dist = distribution_days(index) if index is not None and len(index) > DIST_LOOKBACK else []
    health = {
        "above_ma": above, "new_highs": highs, "new_lows": lows, "high_low_sessions": HIGH_LOW_SESSIONS,
        "value": total_val, "value_avg20": int(avg_val) if avg_val else None,
        "value_ratio": _r(total_val / avg_val) if avg_val else None,
        "top10_share_pct": _r(top10 / total_val * 100, 1) if total_val else None,
        "sectors_up": secs_up, "sectors_total": secs_n,
        "distribution_days": dist, "distribution_lookback": DIST_LOOKBACK, "distribution_drop_pct": DIST_DROP_PCT,
    }

    out = {"session_day": session_day, "stocks": stocks, "scopes": scopes, "sectors": sector_rows, "history": history,
           "health": health, "contribution": contribution, "ma_windows": list(MA_WINDOWS),
           "sector_windows": SECTOR_WINDOWS, "index_change": index_change,
           "perf": {"index": index_perf, "to": session_day,
                    "windows": {k: {"sessions": PERF_WINDOWS[k], "from": f"{ts:%Y-%m-%d}"} for k, ts in perf_start.items()}}}
    out["brief"] = market_brief(out, index)
    return out


def _signed(x: float, d: int = 2) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, d)}"


def market_brief(view: Mapping[str, Any], index: pd.DataFrame | None) -> dict[str, Any] | None:
    """Nhận định phiên, sinh tất định từ số đã tính, đọc được trong vài giây: `title` (một dòng), `summary` (một câu
    diễn biến quan trọng nhất) và `items` (tác động chính, độ rộng, thanh khoản, mốc cần theo dõi). Mỗi ý kèm `facts`
    (số dùng để viết) để đối chiếu; ý tác động có `lead`, `drag` (mã, điểm đóng góp ước tính) để giao diện tô và mở
    nhanh mã. Thiếu số của ý nào thì bỏ ý đó. Chỉ mô tả, không khuyến nghị.

    Quy tắc chữ (cố định): độ rộng "nghiêng về bên mua" khi số mã tăng (gồm trần) lớn hơn 1,2 lần số mã giảm (gồm sàn),
    "nghiêng về bên bán" khi ngược lại, còn lại "cân bằng"; thanh khoản "cao hơn" / "thấp hơn" trung bình 20 phiên khi
    lệch quá 10%, còn lại "tương đương"."""
    day = view.get("session_day")
    hose = (view.get("scopes") or {}).get("HOSE") or {}
    ctb = view.get("contribution")
    h = view.get("health") or {}
    stocks = {x["s"]: x for x in view.get("stocks") or []}
    if not day or not ctb:
        return None
    act = ctb["actual"] or 0
    verb = "tăng" if act > 0 else "giảm" if act < 0 else "đứng giá"
    pct = act / ctb["index_ref"] * 100 if ctb["index_ref"] else 0
    up = hose.get("up", 0) + hose.get("ceiling", 0)
    down = hose.get("down", 0) + hose.get("floor", 0)
    tilt = "buy" if up > down * 1.2 else "sell" if down > up * 1.2 else "even"
    tilt_text = {"buy": "độ rộng nghiêng về bên mua", "sell": "độ rộng nghiêng về bên bán", "even": "độ rộng cân bằng"}[tilt]
    move = f"{verb} {vn_num(abs(act))} điểm ({_signed(pct)}%)" if act else "đứng giá"
    title = f"VN-Index {move}, {tilt_text}"

    lead_ids = ctb["gainers"][:3] if act >= 0 else ctb["losers"][:3]
    drag_ids = ctb["losers"][:2] if act >= 0 else ctb["gainers"][:2]
    pick = lambda ids: [{"s": x, "ctb": stocks[x]["ctb"]} for x in ids if x in stocks]   # noqa: E731
    lead, drag = pick(lead_ids), pick(drag_ids)
    secs = [r for r in view.get("sectors") or [] if r["id"] != OTHER_SECTOR[0] and r["change"]["1d"] is not None]
    summary = f"Đóng cửa {vn_num(ctb['index_close'])} điểm"
    if lead:
        summary += f"; {'nâng đỡ' if act >= 0 else 'kéo giảm'} nhiều nhất là {', '.join(x['s'] for x in lead)}"
    if secs:
        summary += f"; {vn_int(h.get('sectors_up', 0))}/{vn_int(h.get('sectors_total', 0))} ngành tăng"
    items: list[dict[str, Any]] = []
    if lead:
        items.append({"id": "movers", "label": "Tác động chính", "lead_label": "Nâng đỡ" if act >= 0 else "Kéo giảm",
                      "drag_label": "Ngược chiều", "lead": lead, "drag": drag,
                      "text": f"{'Nâng đỡ' if act >= 0 else 'Kéo giảm'}: "
                              + ", ".join(f"{x['s']} {_signed(x['ctb'])}" for x in lead) + " điểm (ước tính)",
                      "facts": {"lead": lead_ids, "drag": drag_ids}})
    text = f"{vn_int(up)} mã tăng, {vn_int(down)} mã giảm, {vn_int(hose.get('unchanged', 0))} mã đứng giá trên HOSE"
    big = sorted(secs, key=lambda r: -r["value"])[:8]   # chỉ xét ngành có thanh khoản lớn
    facts: dict[str, Any] = {"up": up, "down": down, "tilt": tilt}
    if len(big) >= 2:
        best = max(big, key=lambda r: r["change"]["1d"])
        worst = min(big, key=lambda r: r["change"]["1d"])
        text += f"; mạnh nhất {best['label']} {_signed(best['change']['1d'])}%, yếu nhất {worst['label']} {_signed(worst['change']['1d'])}%"
        facts |= {"best": best["id"], "worst": worst["id"]}
    items.append({"id": "breadth", "label": "Độ rộng", "text": text, "tone": tilt, "facts": facts})
    if h.get("value"):
        ratio = h.get("value_ratio")
        text = f"{vn_num(h['value'] / 1e9, 0)} tỷ đồng khớp lệnh HOSE (ước tính)"
        level = None
        if ratio is not None:
            level = "high" if ratio > 1.1 else "low" if ratio < 0.9 else "normal"
            avg = h.get("value_avg20")
            pct = h["value"] / avg * 100 if avg else ratio * 100     # tỷ lệ từ số gốc, không từ hệ số đã làm tròn
            from wyckoff.market_session import vs_base
            text += f", {vs_base(round(pct, 1), round(pct - 100, 1), 'trung bình 20 phiên')}"
        items.append({"id": "liquidity", "label": "Thanh khoản", "text": text, "tone": level,
                      "facts": {"value": h["value"], "ratio": ratio}})
    if index is not None and len(index) >= 50:
        closes = index["close"].loc[:pd.Timestamp(day)]
        if len(closes) >= 50:
            sma50 = float(closes.iloc[-50:].mean())
            last = float(closes.iloc[-1])
            side = "trên" if last > sma50 else "dưới"
            items.append({"id": "level", "label": "Mốc cần theo dõi",
                          "text": f"SMA50 ở {vn_num(sma50)} điểm, VN-Index đang {side} {vn_num(abs(last / sma50 - 1) * 100)}%",
                          "facts": {"sma50": _r(sma50), "close": _r(last)}})
    return {"day": day, "title": title, "summary": summary + ".", "tone": "pos" if act > 0 else "neg" if act < 0 else "ref",
            "items": items}
