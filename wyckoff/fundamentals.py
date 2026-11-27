"""Chỉ số cơ bản và chỉ số từ OHLCV cho tab Thông tin của Đầu tư giả lập (docs/paper-trading.md#tab-thông-tin).

Dữ liệu cơ bản nằm ở `cache/fundamentals.csv` (cùng thư mục, cùng cách đẩy lên server với CSV giá; server chỉ đọc):
`symbol, shares, industry, eps_ttm, eps_period, updated`. `scripts/sync_fundamentals.py` dựng file này từ:

- File Excel danh sách niêm yết của sàn (`KL lưu hành`, như `scripts/sync_symbols.py`): số cổ phiếu lưu hành để tính
  vốn hóa.
- `config/fundamentals.csv` (nhập tay, có commit): `symbol, industry, eps_ttm, eps_period`. Nguồn tự động chưa có:
  Open API DNSE không có route công ty hay tài chính, `vnstock` 6 bỏ các module này, endpoint công khai của TCBS chặn
  bot (dò 27/11/2026). Có nguồn thì thêm vào script, giữ nguyên định dạng file cache.

Tên công ty và sàn lấy từ `config/symbols.csv` (`wyckoff/symbols.py`). Mọi con số do code tính từ cache; không xếp
hạng, không gợi ý mua bán.
"""
from __future__ import annotations

import csv
import io
import math
import threading
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Iterable

import pandas as pd

FILE_NAME = "fundamentals.csv"
COLUMNS = ("symbol", "shares", "industry", "eps_ttm", "eps_period", "updated")
MANUAL_PATH = Path(__file__).resolve().parents[1] / "config" / "fundamentals.csv"
MANUAL_COLUMNS = ("symbol", "industry", "eps_ttm", "eps_period")

ATR_SESSIONS = 14      # biên độ phiên: trung bình true range 14 phiên, chia giá đóng cửa
VOL_SESSIONS = 20      # KLTB 20 phiên
PERF_1M = 21           # hiệu suất 1 tháng: so với đóng cửa 21 phiên trước
PERF_3M = 63           # 3 tháng: 63 phiên
RANGE_DAYS = 365       # biên độ 52 tuần theo lịch


@dataclass(frozen=True)
class Fundamental:
    symbol: str
    shares: int | None          # cổ phiếu lưu hành
    industry: str
    eps_ttm: float | None       # đồng / cổ phiếu, 4 quý gần nhất
    eps_period: str             # kỳ của EPS, ví dụ "Q3/2026"
    updated: str                # ngày dựng file cache, YYYY-MM-DD


def _num(raw: Any) -> float | None:
    s = str(raw if raw is not None else "").strip().replace(" ", "")
    if not s:
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return v if math.isfinite(v) else None


# ------------------------------------------------------------------ dựng cache (script)

def read_shares(path: str | Path) -> dict[str, int]:
    """Mã -> số cổ phiếu lưu hành từ file Excel niêm yết của sàn (cột `KL lưu hành`)."""
    from openpyxl import load_workbook

    ws = load_workbook(Path(path), read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(c or "").strip().lower() for c in next(rows)]
    try:
        i_sym = next(i for i, h in enumerate(header) if h in ("mã ck", "mã chứng khoán", "mã"))
        i_out = next(i for i, h in enumerate(header) if "lưu hành" in h)
    except StopIteration:
        raise ValueError(f"Không thấy cột Mã CK và KL lưu hành trong {Path(path).name}: {header}") from None
    out: dict[str, int] = {}
    for r in rows:
        sym = str(r[i_sym] or "").strip().upper()
        n = _num(r[i_out])
        if sym and n and n > 0:
            out[sym] = int(n)
    return out


def read_manual(path: str | Path = MANUAL_PATH) -> dict[str, dict[str, Any]]:
    """`config/fundamentals.csv`: ngành và EPS (TTM, đồng) nhập tay; thiếu file thì rỗng."""
    p = Path(path)
    if not p.exists():
        return {}
    with p.open(encoding="utf-8-sig", newline="") as f:
        out = {}
        for r in csv.DictReader(f):
            sym = (r.get("symbol") or "").strip().upper()
            if sym:
                out[sym] = {"industry": (r.get("industry") or "").strip(), "eps_ttm": _num(r.get("eps_ttm")),
                            "eps_period": (r.get("eps_period") or "").strip()}
        return out


def build_rows(shares: dict[str, int], manual: dict[str, dict[str, Any]], today: date) -> list[Fundamental]:
    """Mỗi mã có trong một trong hai nguồn một dòng."""
    out = []
    for sym in sorted(set(shares) | set(manual)):
        m = manual.get(sym, {})
        out.append(Fundamental(sym, shares.get(sym), m.get("industry", ""), m.get("eps_ttm"), m.get("eps_period", ""),
                               today.isoformat()))
    return out


def write_cache(rows: Iterable[Fundamental], cache_dir: str | Path) -> Path:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(COLUMNS)
    for r in rows:
        w.writerow([r.symbol, "" if r.shares is None else r.shares, r.industry,
                    "" if r.eps_ttm is None else repr(r.eps_ttm), r.eps_period, r.updated])
    path = Path(cache_dir) / FILE_NAME
    path.write_text(buf.getvalue(), encoding="utf-8", newline="")
    return path


# ------------------------------------------------------------------ đọc cache (server)

_lock = threading.Lock()
_loaded: dict[Path, tuple[float, dict[str, Fundamental]]] = {}


def load_cache(cache_dir: str | Path) -> dict[str, Fundamental]:
    """Đọc `cache/fundamentals.csv`, đọc lại khi file đổi; thiếu file thì rỗng."""
    path = Path(cache_dir) / FILE_NAME
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return {}
    with _lock:
        hit = _loaded.get(path)
        if hit and hit[0] == mtime:
            return hit[1]
    with path.open(encoding="utf-8-sig", newline="") as f:
        data = {}
        for r in csv.DictReader(f):
            sym = (r.get("symbol") or "").strip().upper()
            if not sym:
                continue
            n = _num(r.get("shares"))
            data[sym] = Fundamental(sym, int(n) if n and n > 0 else None, (r.get("industry") or "").strip(),
                                    _num(r.get("eps_ttm")), (r.get("eps_period") or "").strip(),
                                    (r.get("updated") or "").strip())
    with _lock:
        _loaded[path] = (mtime, data)
    return data


# ------------------------------------------------------------------ chỉ số

def _r2(x: float | None) -> float | None:
    return None if x is None or not math.isfinite(x) else round(float(x), 2)


def _perf(close: pd.Series, n: int) -> float | None:
    if len(close) <= n or close.iloc[-1 - n] <= 0:
        return None
    return _r2((close.iloc[-1] / close.iloc[-1 - n] - 1) * 100)


def ohlcv_stats(df: pd.DataFrame) -> dict[str, Any]:
    """Chỉ số từ nến ngày (giá nghìn đồng đã điều chỉnh, khối lượng cổ phiếu), tại phiên cuối của `df`.

    - `low_52w`, `high_52w`: đáy, đỉnh trong phiên của 365 ngày tới phiên cuối.
    - `avg_vol_20d`: khối lượng trung bình 20 phiên (cổ phiếu, làm tròn).
    - `atr`: trung bình true range 14 phiên (nghìn đồng); `atr_pct`: `atr` / giá đóng cửa, %.
    - `perf_1m`, `perf_3m`: thay đổi giá đóng cửa so với 21 và 63 phiên trước, %.
    """
    if df.empty:
        raise ValueError("Không có nến nào")
    d = df.sort_index()                    # DatetimeIndex `date`, như cache CSV và load_ohlcv
    close, high, low = d["close"].astype(float), d["high"].astype(float), d["low"].astype(float)
    last_day = pd.Timestamp(d.index[-1])
    year = d[d.index > last_day - timedelta(days=RANGE_DAYS)]
    prev = close.shift(1)
    tr = pd.concat([high - low, (high - prev).abs(), (low - prev).abs()], axis=1).max(axis=1)
    atr = tr.iloc[-ATR_SESSIONS:].mean() if len(d) > ATR_SESSIONS else None
    price = float(close.iloc[-1])
    vol = d["volume"].astype(float).iloc[-VOL_SESSIONS:]
    return {
        "price": _r2(price),
        "as_of": last_day.date().isoformat(),
        "low_52w": _r2(float(year["low"].min())),
        "high_52w": _r2(float(year["high"].max())),
        "avg_vol_20d": int(round(vol.mean())) if len(vol) == VOL_SESSIONS else None,
        "atr": _r2(atr),
        "atr_pct": _r2(atr / price * 100) if atr is not None and price > 0 else None,
        "perf_1m": _perf(close, PERF_1M),
        "perf_3m": _perf(close, PERF_3M),
    }


def stock_summary(symbol: str, df: pd.DataFrame, fund: Fundamental | None, name: str = "", exchange: str = "") -> dict[str, Any]:
    """Gộp chỉ số cơ bản và chỉ số OHLCV. Vốn hóa = cổ phiếu lưu hành × giá đóng cửa (đồng); P/E = giá / EPS (TTM) khi
    EPS > 0, EPS âm hoặc chưa có thì không có P/E."""
    stats = ohlcv_stats(df)
    price_vnd = round(stats["price"] * 1000)
    shares = fund.shares if fund else None
    eps = fund.eps_ttm if fund else None
    return {
        "symbol": symbol, "name": name or None, "exchange": exchange or None,
        "industry": (fund.industry or None) if fund else None,
        "shares": shares,
        "market_cap": shares * price_vnd if shares else None,
        "eps_ttm": round(eps) if eps is not None else None,
        "eps_period": (fund.eps_period or None) if fund else None,
        "pe": _r2(price_vnd / eps) if eps is not None and eps > 0 else None,
        "fundamentals_updated": (fund.updated or None) if fund else None,
        **stats,
    }
