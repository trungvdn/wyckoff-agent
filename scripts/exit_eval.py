"""Kiểm thử quy tắc bán (#14): bán theo quy tắc so với giữ tiếp, từ các điểm vào là tín hiệu của engine.

Điểm vào: mọi sự kiện đã xác nhận (theo `confirmed_idx`, mua ở mở cửa phiên sau) trên mã trong cache, và một nhóm điểm
vào ngẫu nhiên cùng số lượng trên dữ liệu thật và trên ba bản placebo chuẩn (`wyckoff/backtest/placebo.py`).
Quy tắc và cách tính: `wyckoff/backtest/exits.py`, tài liệu `docs/exit-backtest.md`.

    python scripts/exit_eval.py --cache-dir output/h8/cache --workers 10
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=RuntimeWarning)

from wyckoff.backtest.exits import EXIT_RULES, HORIZONS, bars_from_frame, make_catalog, summarize, trade_rows  # noqa: E402
from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame, symbol_seed  # noqa: E402
from wyckoff.backtest.study import period_label, signal_kind  # noqa: E402
from wyckoff.config import Config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.indicators.core import add_indicators  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS = 300
REAL = "thật"
ALL_EVENTS = "Mọi sự kiện"
RANDOM = "Ngẫu nhiên"
RANDOM_SEED = 11


def event_entries(res, start: pd.Timestamp, first: int) -> dict[str, list[int]]:  # noqa: ANN001
    """Phiên xác nhận của từng loại sự kiện, từ `start` và đủ lịch sử; bỏ trùng phiên trong cùng một nhóm."""
    by_kind: dict[str, set[int]] = {}
    for e in res.events:
        if e.confirmed_idx >= first and res.df.index[e.confirmed_idx] >= start:
            by_kind.setdefault(signal_kind(e), set()).add(e.confirmed_idx)
    out = {k: sorted(v) for k, v in by_kind.items()}
    out[ALL_EVENTS] = sorted(set().union(*by_kind.values())) if by_kind else []
    return out


def random_entries(n: int, first: int, last: int, seed: int) -> list[int]:
    """`n` phiên ngẫu nhiên trong [first, last], không lặp."""
    if last < first or n <= 0:
        return []
    rng = np.random.default_rng(seed)
    return sorted(int(i) for i in rng.choice(np.arange(first, last + 1), size=min(n, last - first + 1), replace=False))


def thin(idxs: list[int], cap: int | None) -> list[int]:
    """Giữ tối đa `cap` điểm vào, cách đều theo thời gian."""
    if not cap or len(idxs) <= cap:
        return idxs
    return [idxs[int(k)] for k in np.linspace(0, len(idxs) - 1, cap)]


def one(job: tuple[str, str, str, int | None, int, int, int | None]) -> list[dict]:
    sym, cache_dir, data, seed, block, n_placebo, cap = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return []
    cfg = Config()
    bt = cfg.backtest
    start, split = pd.Timestamp(bt.start), pd.Timestamp(bt.split_date)
    first = max(int(np.searchsorted(df.index.values, start.to_datetime64())), bt.min_history_bars)
    groups: dict[str, list[int]] = {}
    if data == REAL:
        res = analyze(df, cfg)
        frame = res.df
        groups = event_entries(res, start, first)
        n_random = len(thin(groups[ALL_EVENTS], cap))
    else:
        frame = add_indicators(placebo_frame(df, sym, seed, block), cfg.indicators)
        n_random = n_placebo
    last = len(frame) - 2 - min(HORIZONS)
    groups[RANDOM] = random_entries(n_random, first, last, symbol_seed(RANDOM_SEED, sym))
    bars = bars_from_frame(frame)
    catalog = make_catalog((cfg.indicators.ema_fast, cfg.indicators.ema_slow))
    rows = []
    for entry, idxs in groups.items():
        for r in trade_rows(frame, bars, thin(idxs, cap), catalog, bt.cost_pct):
            rows.append({"sym": sym, "data": data, "entry": entry, "period": period_label(r["signal_date"], start, split), **r})
    return rows


def _vn(x: float, digits: int = 1) -> str:
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return "–"
    return f"{x:,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _n(x: float) -> str:
    return f"{int(x):,}".replace(",", ".")


def table(s: pd.DataFrame) -> list[str]:
    lines = ["| Quy tắc | Điểm vào | Đã bán | Giữ: TB / trung vị | Bán: TB / trung vị | Chênh TB (bán − giữ) | Sụt TB giữ → bán | Bán có lợi hơn giữ |",
             "|---|---|---|---|---|---|---|---|"]
    for _, r in s.iterrows():
        lines.append(f"| {r['rule']} | {_n(r['n'])} | {_vn(r['sold_pct'])}% | {_vn(r['hold_mean'])} / {_vn(r['hold_median'])}% | "
                     f"{_vn(r['rule_mean'])} / {_vn(r['rule_median'])}% | {_vn(r['diff_mean'])} ({_vn(r['diff_lo'])} đến {_vn(r['diff_hi'])})% | "
                     f"{_vn(r['hold_mdd'])} → {_vn(r['rule_mdd'])}% | {_vn(r['sold_better_pct'], 0)}% |")
    return lines


def report(s: pd.DataFrame, n_syms: int) -> str:
    order = {r.name: i for i, r in enumerate(EXIT_RULES)}
    lines = ["# Kết quả kiểm thử quy tắc bán (#14)", "",
             f"{n_syms} mã trong cache, tín hiệu từ 2018. Lợi suất theo %, đã trừ chi phí khứ hồi. Chênh TB: khoảng tin cậy 90% bootstrap "
             "trên từng điểm vào; các điểm vào gần nhau chồng lấn nên khoảng này hẹp hơn thực tế.", ""]
    for h in HORIZONS:
        base = s[(s["horizon"] == h) & (s["period"] == "tất cả")]
        lines += [f"## Khung {h} phiên", ""]
        for title, data, entry in [("Mọi sự kiện, dữ liệu thật", REAL, ALL_EVENTS), ("Điểm vào ngẫu nhiên, dữ liệu thật", REAL, RANDOM)] + \
                [(f"Điểm vào ngẫu nhiên, placebo {name}", name, RANDOM) for name, _, _ in STANDARD_PLACEBOS]:
            g = base[(base["data"] == data) & (base["entry"] == entry)].copy()
            if g.empty:
                continue
            g["o"] = g["rule"].map(order)
            lines += [f"### {title}", ""] + table(g.sort_values("o")) + [""]
    lines += ["## Chênh trung bình (bán − giữ) theo loại sự kiện", "",
              "Cột là khung 60 và 120 phiên; chỉ dữ liệu thật, giai đoạn gộp. Số nhỏ hơn 30 điểm vào bị bỏ.", ""]
    real = s[(s["data"] == REAL) & (s["period"] == "tất cả") & (s["n"] >= 30) & (~s["entry"].isin([ALL_EVENTS, RANDOM]))]
    for h in HORIZONS:
        p = real[real["horizon"] == h].pivot_table(index="entry", columns="rule", values="diff_mean")
        p = p[[r.name for r in EXIT_RULES if r.name in p.columns]]
        lines += [f"### Khung {h} phiên", "", "| Sự kiện | " + " | ".join(p.columns) + " |", "|---|" + "---|" * len(p.columns)]
        for k, row in p.iterrows():
            lines.append(f"| {k} | " + " | ".join(_vn(v) for v in row) + " |")
        lines.append("")
    return "\n".join(lines)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Kiểm thử quy tắc bán (#14)")
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--out", default="output/exit14")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=None, help="chỉ chạy N mã đầu để thử script; kết quả không dùng để chấm")
    ap.add_argument("--cap", type=int, default=None, help="tối đa N điểm vào mỗi nhóm mỗi mã (mặc định: không giới hạn)")
    a = ap.parse_args()
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(a.cache_dir).glob("*_1D.csv"))]
    syms = [x for x in syms if x not in INDEX_SYMBOLS][:a.limit]
    # Placebo cần biết số điểm vào ngẫu nhiên: lấy bằng số sự kiện thật của mã đó, nên chạy dữ liệu thật trước
    real: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(one, [(x, a.cache_dir, REAL, None, 1, 0, a.cap) for x in syms], chunksize=2):
            real += r
    rows = list(real)
    counts = pd.DataFrame(real).query("entry == @ALL_EVENTS").groupby("sym")["signal_idx"].nunique().to_dict() if real else {}
    jobs = [(x, a.cache_dir, name, seed, block, max(1, counts.get(x, 0)), a.cap) for name, seed, block in STANDARD_PLACEBOS for x in syms if x in counts]
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(one, jobs, chunksize=2):
            rows += r
    trades = pd.DataFrame(rows)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    trades.to_csv(out / "trades.csv", index=False)
    s = summarize(trades)
    s.to_csv(out / "summary.csv", index=False)
    text = report(s, trades.loc[trades["data"] == REAL, "sym"].nunique())
    (out / "report.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
