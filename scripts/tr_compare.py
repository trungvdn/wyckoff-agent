"""Số nền của bộ dò Trading Range hiện tại, để so với engine mới (#116, docs/trading-range.md). Chỉ đọc, số đo mô tả.

    python scripts/tr_compare.py --workers 10                                          # số nền trên toàn mẫu, thật và ba bản placebo
    python scripts/tr_compare.py --symbols VRE,ACB,GEX,HCM,VIB,GEE,DSE,HDG,GEL --as-of 2026-12-31   # range gần nhất của từng mã

Chạy trên `config/v3.yaml` (cấu hình của dashboard). Số nền lấy từ bản cache đóng băng `output/h8/cache`, range xác nhận từ
01/01/2018, ghi ra `--out`/report.md. Từng mã đọc `cache/` cắt tới `--as-of`.
"""
from __future__ import annotations

import argparse
import sys
import warnings
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore")

from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame  # noqa: E402
from wyckoff.config import Config, load_config  # noqa: E402
from wyckoff.data.cache import cache_path, load_cache  # noqa: E402
from wyckoff.detectors.models import Swing, TradingRange  # noqa: E402
from wyckoff.detectors.swings import find_swings  # noqa: E402
from wyckoff.detectors.trading_range import _try_form_range, detect_trading_ranges  # noqa: E402
from wyckoff.indicators.core import add_indicators  # noqa: E402
from wyckoff.indicators.limits import add_limit_flags  # noqa: E402

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS = 300
START = pd.Timestamp("2018-01-01")
RECENT = 20                # số close gần nhất để xét range còn liên quan
SPAN = 3                   # các lần chạm nằm gọn trong dưới 3 phiên là một lần thử
NARROW = 0.7               # range hẹp hơn: chiều cao không quá 70% range đang hoạt động
HIDDEN_STEP = 5            # tìm range bị che cách 5 phiên một lần
DATASETS = ("thật",) + tuple(name for name, _, _ in STANDARD_PLACEBOS)


def prepare(ohlcv: pd.DataFrame, cfg: Config) -> tuple[pd.DataFrame, list[Swing]]:
    """Chỉ báo và swing như `wyckoff.pipeline.analyze`, bỏ các bước sau range."""
    df = add_indicators(ohlcv, cfg.indicators)
    df = add_limit_flags(df, cfg.data.price_limit, cfg.data.limit_tolerance, cfg.data.exchange)
    return df, find_swings(df, cfg.swings, source=cfg.ranges.pivot_source)


def inside_counts(close: np.ndarray, r: TradingRange, window: int) -> tuple[np.ndarray, np.ndarray]:
    """Các phiên range đang hoạt động (từ xác nhận tới khi biết đã kết thúc) và số close trong biên của `window` phiên gần nhất."""
    end = r.end_confirmed_idx if r.end_confirmed_idx is not None else len(close) - 1
    total = np.r_[0, np.cumsum((close >= r.support) & (close <= r.resistance))]
    t = np.arange(max(r.confirmed_idx, window - 1), end + 1)
    return t, total[t + 1] - total[t + 1 - window]


def one_touch(high: np.ndarray, r: TradingRange, tol_atr: float = 0.5) -> bool:
    """Vùng kháng cự chỉ được chạm trong một cụm dưới `SPAN` phiên, tính tới lúc xác nhận."""
    seg = high[r.start_idx:r.confirmed_idx + 1]
    top = np.flatnonzero(seg >= r.resistance - tol_atr * r.atr_at_confirm)
    return bool(len(top) and top[-1] - top[0] < SPAN)


def hidden_range(df: pd.DataFrame, swings: list[Swing], r: TradingRange, cfg: Config) -> bool:
    """Trong lúc `r` hoạt động, chính `_try_form_range` tìm được range hẹp hơn dựng từ swing sau phiên xác nhận."""
    close, high, low, atr = (df[c].to_numpy(dtype=float) for c in ("close", "high", "low", "atr"))
    end = r.end_confirmed_idx if r.end_confirmed_idx is not None else len(close) - 1
    later = [s for s in swings if s.idx > r.confirmed_idx]
    for t in range(r.confirmed_idx + cfg.ranges.min_bars, end + 1, HIDDEN_STEP):
        known = [s for s in later if s.confirmed_idx <= t and s.idx >= t - cfg.ranges.max_lookback]
        found = _try_form_range(t, known, close, atr[t], cfg.ranges, atr, None, high, low)
        if found and found[2] - found[1] <= NARROW * r.height:
            return True
    return False


def measure(ohlcv: pd.DataFrame, cfg: Config, start: pd.Timestamp = START) -> tuple[Counter, list[float]]:
    """Số đếm của một mã và chiều cao (ATR) các range xác nhận từ `start`."""
    df, swings = prepare(ohlcv, cfg)
    close, high = df["close"].to_numpy(dtype=float), df["high"].to_numpy(dtype=float)
    ranges = detect_trading_ranges(df, swings, cfg.ranges)
    out: Counter = Counter(bars=int((df.index >= start).sum()))
    heights = []
    for k, r in enumerate(ranges):
        if r.confirmed_date < start:
            continue
        t, recent = inside_counts(close, r, RECENT)
        _, last5 = inside_counts(close, r, 5)
        height = r.height / r.atr_at_confirm
        # Range tìm từ swing luôn bắt đầu sau range trước; chỉ gộp mới lùi đầu range vào trong range trước
        merged = k > 0 and r.start_idx <= ranges[k - 1].end_idx
        out.update(ranges=1, active=len(t), stale=int((recent < RECENT / 2).sum()), out5=int((last5 == 0).sum()),
                   one_touch=int(one_touch(high, r)), hidden=int(hidden_range(df, swings, r, cfg)),
                   spike=int(r.resistance - close[r.start_idx:r.confirmed_idx + 1].max() > r.atr_at_confirm),
                   merged=int(merged), merged_tall=int(merged and height > cfg.ranges.max_height_atr))
        heights.append(height)
    return out, heights


def run_one(job: tuple[str, str]) -> dict[str, tuple[Counter, list[float]]] | None:
    symbol, path = job
    df = load_cache(Path(path))
    if df is None or len(df) < MIN_BARS:
        return None
    cfg = load_config(ROOT / "config" / "v3.yaml")
    out = {DATASETS[0]: measure(df, cfg)}
    for name, seed, block in STANDARD_PLACEBOS:
        out[name] = measure(placebo_frame(df, symbol, seed, block), cfg)
    return out


def num(x: float, nd: int = 2) -> str:
    return f"{x:,.{nd}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def baseline_report(results: list[dict]) -> str:
    totals = {d: sum((r[d][0] for r in results), Counter()) for d in DATASETS}
    heights = {d: [h for r in results for h in r[d][1]] for d in DATASETS}

    def share(key: str, base: str):
        return lambda d: num(100 * totals[d][key] / totals[d][base], 1)

    rows = [
        ("Số range", lambda d: num(totals[d]["ranges"], 0)),
        ("Range / 1.000 phiên", lambda d: num(1000 * totals[d]["ranges"] / totals[d]["bars"])),
        ("Chiều cao trung vị (ATR)", lambda d: num(float(np.median(heights[d])))),
        ("Phiên có range hoạt động (%)", share("active", "bars")),
        ("Phiên hoạt động mà dưới 50% của 20 close gần nhất trong biên (%)", share("stale", "active")),
        ("Phiên hoạt động mà cả 5 close gần nhất ngoài biên (%)", share("out5", "active")),
        ("Range có range hẹp hơn bị che (%)", share("hidden", "ranges")),
        ("Range có kháng cự chỉ chạm trong một cụm dưới 3 phiên (%)", share("one_touch", "ranges")),
        ("Range có kháng cự cao hơn close cao nhất trên 1 ATR (%)", share("spike", "ranges")),
        ("Range gộp (%)", share("merged", "ranges")),
        ("Range gộp cao hơn giới hạn của range thường (%)", share("merged_tall", "merged")),
    ]
    lines = [f"# Số nền Trading Range (#116)\n\n{len(results)} mã có >= {MIN_BARS} phiên, range xác nhận từ "
             f"{START:%d/%m/%Y}, `config/v3.yaml`.\n",
             "| Số đo | " + " | ".join(DATASETS) + " |", "|---|" + "---|" * len(DATASETS)]
    lines += [f"| {label} | " + " | ".join(fn(d) for d in DATASETS) + " |" for label, fn in rows]
    return "\n".join(lines) + "\n"


def case_report(symbols: list[str], cache_dir: Path, as_of: pd.Timestamp, last: int) -> str:
    cfg = load_config(ROOT / "config" / "v3.yaml")
    lines = [f"Range gần nhất tới {as_of:%d/%m/%Y}, `config/v3.yaml`\n",
             "| Mã | Close | Bắt đầu | Xác nhận | Phiên cuối | Xác nhận thoát | Hướng | Hỗ trợ | Kháng cự | Cao (ATR) | 20 close gần nhất trong biên |",
             "|---|---|---|---|---|---|---|---|---|---|---|"]
    for symbol in symbols:
        df = load_cache(cache_path(cache_dir, symbol))
        df = None if df is None else df.loc[:as_of]
        if df is None or df.empty:
            lines.append(f"| {symbol} | không có dữ liệu |" + " – |" * 9)
            continue
        data, swings = prepare(df, cfg)
        close = data["close"]
        ranges = detect_trading_ranges(data, swings, cfg.ranges)[-last:]
        for r in ranges:
            ended = "đang hoạt động" if r.end_confirmed_date is None else f"{r.end_confirmed_date:%d/%m/%Y}"
            direction = {"up": "lên", "down": "xuống"}.get(r.exit_direction or "", "–")
            inside = int(close.iloc[-RECENT:].between(r.support, r.resistance).sum())
            lines.append(f"| {symbol} | {num(close.iloc[-1])} | {r.start_date:%d/%m/%Y} | {r.confirmed_date:%d/%m/%Y} | "
                         f"{r.end_date:%d/%m/%Y} | {ended} | {direction} | {num(r.support)} | {num(r.resistance)} | "
                         f"{num(r.height / r.atr_at_confirm, 1)} | {inside}/{min(RECENT, len(close))} |")
        if not ranges:
            lines.append(f"| {symbol} | {num(close.iloc[-1])} | chưa có range |" + " – |" * 8)
    return "\n".join(lines) + "\n"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--symbols", help="xem range gần nhất của các mã này thay vì đo toàn mẫu, ví dụ VRE,ACB")
    ap.add_argument("--as-of", type=pd.Timestamp, default=pd.Timestamp.max, help="cắt dữ liệu tới ngày này (chỉ với --symbols)")
    ap.add_argument("--last", type=int, default=1, help="số range gần nhất của mỗi mã (chỉ với --symbols)")
    ap.add_argument("--cache-dir", help="mặc định output/h8/cache khi đo toàn mẫu, cache khi có --symbols")
    ap.add_argument("--out", default="output/tr116")
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    if a.symbols:
        print(case_report([s.strip().upper() for s in a.symbols.split(",")], Path(a.cache_dir or "cache"), a.as_of, a.last))
        return
    cache_dir = Path(a.cache_dir or "output/h8/cache")
    jobs = [(s, str(p)) for p in sorted(cache_dir.glob("*_1D.csv")) if (s := p.name.split("_")[0]) not in INDEX_SYMBOLS]
    with ProcessPoolExecutor(a.workers) as ex:
        results = [r for r in ex.map(run_one, jobs, chunksize=2) if r is not None]
    if not results:
        sys.exit(f"Không có mã nào đủ {MIN_BARS} phiên trong {cache_dir}")
    report = baseline_report(results)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.md").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
