"""Chỉ số cơ bản và chỉ số từ OHLCV cho tab Thông tin của Đầu tư giả lập (docs/paper-trading.md#tab-thông-tin).

Dữ liệu cơ bản nằm ở `cache/fundamentals.csv` (cùng thư mục, cùng cách đẩy lên server với CSV giá; server chỉ đọc):
`symbol, shares, industry, eps_ttm, eps_period, updated`. `scripts/sync_fundamentals.py` dựng file này từ:

- File Excel danh sách niêm yết của sàn (`KL lưu hành`, như `scripts/sync_symbols.py`): số cổ phiếu lưu hành để tính
  vốn hóa.
- File trạng thái của `scripts/sync_fundamentals.py --fetch` (`data/fundamentals/fhsc.json`,
  `wyckoff/data/fhsc_fundamentals.py`): ngành, cổ phiếu lưu hành và EPS 4 quý từ FHSC Open API qua `vnstock` 6.
- `config/fundamentals.csv` (nhập tay, có commit): `symbol, industry, eps_ttm, eps_period`, thắng FHSC khi có giá trị.

Thứ tự ưu tiên: cổ phiếu lưu hành lấy file Excel trước, FHSC sau; ngành và EPS lấy nhập tay trước, FHSC sau.

P/E đổi theo giá nên không nằm trong file trên: route tính lúc gọi (`stock_summary`), và mỗi lần dựng lại file cache (hằng
ngày qua `scripts/sync_cache.py`) script ghi thêm `cache/pe.csv` (`symbol, date, close, eps_ttm, pe`) theo giá đóng cửa
gần nhất trong `cache/`.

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
PE_FILE_NAME = "pe.csv"
PE_COLUMNS = ("symbol", "date", "close", "eps_ttm", "pe")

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


def build_rows(shares: dict[str, int], manual: dict[str, dict[str, Any]], today: date,
               fetched: dict[str, dict[str, Any]] | None = None) -> list[Fundamental]:
    """Mỗi mã có trong một trong ba nguồn một dòng. `fetched` là `fhsc_fundamentals.read_state()`."""
    fetched = fetched or {}
    out = []
    for sym in sorted(set(shares) | set(manual) | set(fetched)):
        m, f = manual.get(sym, {}), fetched.get(sym, {})
        n = shares.get(sym) or f.get("shares")
        if m.get("eps_ttm") is not None:
            eps, period = m["eps_ttm"], m.get("eps_period", "")
        else:
            eps, period = f.get("eps_ttm"), f.get("eps_period", "") if f.get("eps_ttm") is not None else ""
        out.append(Fundamental(sym, int(n) if n else None, m.get("industry") or f.get("industry") or "",
                               _num(eps), period or "", today.isoformat()))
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


def last_close(cache_dir: str | Path, symbol: str) -> tuple[str, float] | None:
    """(ngày, giá đóng cửa nghìn đồng) của dòng cuối `cache/<MÃ>_1D.csv`; chỉ đọc đuôi file."""
    path = Path(cache_dir) / f"{symbol.upper()}_1D.csv"
    try:
        with path.open("rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 512))
            lines = f.read().decode("utf-8", "replace").strip().splitlines()
    except OSError:
        return None
    if len(lines) < 2:
        return None
    parts = lines[-1].split(",")
    if len(parts) < 5 or (close := _num(parts[4])) is None or close <= 0:   # date,open,high,low,close,volume
        return None
    return parts[0], close


def pe_rows(rows: Iterable[Fundamental], cache_dir: str | Path) -> list[dict[str, Any]]:
    """P/E theo giá đóng cửa gần nhất: giá (đồng) / EPS 4 quý khi EPS > 0, như `stock_summary`. Mã thiếu giá bỏ qua."""
    out = []
    for r in rows:
        last = last_close(cache_dir, r.symbol)
        if last is None:
            continue
        day, close = last
        eps = r.eps_ttm
        pe = _r2(round(close * 1000) / eps) if eps is not None and eps > 0 else None
        out.append({"symbol": r.symbol, "date": day, "close": close, "eps_ttm": eps, "pe": pe})
    return out


def write_pe(rows: list[dict[str, Any]], cache_dir: str | Path) -> Path:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(PE_COLUMNS)
    for r in rows:
        w.writerow([r["symbol"], r["date"], repr(r["close"]), "" if r["eps_ttm"] is None else repr(r["eps_ttm"]),
                    "" if r["pe"] is None else repr(r["pe"])])
    path = Path(cache_dir) / PE_FILE_NAME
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
    - `prev_close`: giá đóng cửa phiên trước (nghìn đồng), để tô màu giá theo tăng giảm; `last_volume`: khối lượng phiên cuối
      (cổ phiếu); `last_value`: giá trị phiên cuối ước tính = khối lượng × giá đóng cửa (đồng, số nguyên), không phải tổng
      giá trị khớp thật.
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
        "prev_close": _r2(float(close.iloc[-2])) if len(close) > 1 else None,
        "last_volume": int(round(float(d["volume"].iloc[-1]))),
        "last_value": int(round(price * 1000 * float(d["volume"].iloc[-1]))),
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
