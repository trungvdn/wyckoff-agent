"""Số đo khám phá cho sự kiện định nghĩa lại (docs/event-definitions.md), so dữ liệu thật với placebo. Không phải kiểm định đã đăng ký.

    python scripts/event_explore.py --event bc --cache-dir output/h8/cache --out output/explore

Placebo: xáo trộn thứ tự các ngày giao dịch của từng mã (`shuffle_days` của scripts/h8_investigate.py) rồi chạy lại toàn bộ pipeline.
Dùng `config/v3.yaml`, sự kiện từ 2018. Mọi số đo sau sự kiện tính từ phiên xác nhận, trong `--horizon` phiên.
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))
warnings.filterwarnings("ignore", category=FutureWarning)

from h8_investigate import INDEX_SYMBOLS, MIN_BARS, START, shuffle_days  # noqa: E402

from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.detectors.models import EventStatus, EventType  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402
from wyckoff.revision import CONFIRMED, REJECTED  # noqa: E402

CONFIG = ROOT / "config" / "v3.yaml"
PATHS = {"phản ứng giảm mạnh": "phản ứng giảm mạnh", "có Automatic Reaction": "AR(d)", "giá ngừng tăng": "ngừng tăng"}


def _after(close: np.ndarray, conf: int, level: float, horizon: int) -> dict:
    """Từ phiên xác nhận: có close vượt `level` trong `horizon` phiên không, và lợi suất sau `horizon` phiên (None nếu thiếu dữ liệu)."""
    end = conf + horizon
    if end >= len(close):
        return {"full": False, "lost": None, "ret": None}
    return {"full": True, "lost": bool((close[conf + 1:end + 1] > level).any()), "ret": float(close[end] / close[conf] - 1)}


def bc_rows(res, horizon: int) -> list[dict]:  # noqa: ANN001
    rv, d = res.revision, res.df
    close = d["close"].to_numpy(dtype=float)
    dates = d.index
    rows: list[dict] = []
    log = [e for e in res.distribution if e.kind == EventType.BC and dates[e.idx] >= START]
    new = [e for e in rv.events if e.kind == EventType.BC and dates[e.idx] >= START]
    cands = [e for e in rv.candidates if e.kind == EventType.BC and dates[e.idx] >= START]
    new_idx = {e.idx for e in new}
    for e in log:
        rows.append({"group": "old", "same_bar_as_new": e.idx in new_idx, **_after(close, e.confirmed_idx, e.high, horizon)})
    for e in cands:
        merged = any(h.status == EventStatus.REVISED for h in e.history)
        rows.append({"group": "merged" if merged else "candidate_only", "reason": e.history[-1].reason if len(e.history) > 1 else "đang chờ"})
    for e in new:
        how = next((v for k, v in PATHS.items() if e.details["confirmation"].startswith(k)), "khác")
        rows.append({"group": "new", "path": how, "supply": e.details["supply"], "form": e.details["form"],
                     "later_rejected": rv.status_of(e) == REJECTED, "delay": e.confirmed_idx - e.idx,
                     **_after(close, e.confirmed_idx, e.high, horizon)})
    for kind, name in ((EventType.AR_D, "ar_d"), (EventType.ST_D, "st_d")):
        ok = [e for e in rv.events if e.kind == kind and dates[e.idx] >= START]
        pend = [e for e in rv.candidates if e.kind == kind and dates[e.idx] >= START]
        rows += [{"group": name, "confirmed": True, "alive": rv.status_of(e) == CONFIRMED} for e in ok]
        rows += [{"group": name, "confirmed": False, "alive": False} for e in pend]
    return rows


EVENTS = {"bc": bc_rows}


def one(job: tuple[str, str, str, int, int | None]) -> list[dict]:
    sym, cache_dir, event, horizon, seed = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return []
    if seed is not None:
        df = shuffle_days(df, seed + zlib.crc32(sym.encode()) % 100_000)
    rows = EVENTS[event](analyze(df, load_config(str(CONFIG))), horizon)
    # Dòng "_analyzed" để đếm số mã đã phân tích, kể cả mã không có sự kiện nào
    return [{"sym": sym, "data": "thật" if seed is None else "placebo", **r} for r in [{"group": "_analyzed"}] + rows]


def _pct(s: pd.Series) -> str:
    s = s.dropna()
    return "–" if s.empty else f"{100 * s.astype(float).mean():.1f}".replace(".", ",")


def _n(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _pair(real: str, plc: str) -> str:
    return f"{real} / {plc}"


def bc_report(df: pd.DataFrame, horizon: int, n_syms: int) -> list[str]:
    real, plc = df[df["data"] == "thật"], df[df["data"] == "placebo"]

    def line(name: str, a: pd.DataFrame, b: pd.DataFrame, rejected: bool = True) -> str:
        fa, fb = a[a["full"] == True], b[b["full"] == True]  # noqa: E712
        rej = _pair(_pct(a["later_rejected"]), _pct(b["later_rejected"])) if rejected else "Không áp dụng"
        ret = _pair(("+" if fa["ret"].mean() >= 0 else "−") + f"{abs(100 * fa['ret'].mean()):.1f}".replace(".", ","),
                    ("+" if fb["ret"].mean() >= 0 else "−") + f"{abs(100 * fb['ret'].mean()):.1f}".replace(".", ",")) if len(fa) and len(fb) else "–"
        return f"| {name} | {_pair(_n(len(a)), _n(len(b)))} | {rej} | {_pair(_pct(fa['lost']), _pct(fb['lost']))} | {ret} |"

    def grp(d: pd.DataFrame, g: str) -> pd.DataFrame:
        return d[d["group"] == g]

    L = [f"Cache {n_syms} mã, sự kiện từ {START:%Y}, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Số đo trong {horizon} phiên sau xác nhận.", "",
         f"| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close vượt đỉnh BC, thật / placebo (%) | Lợi suất {horizon} phiên, thật / placebo (%) |",
         "|---|---|---|---|---|",
         line("BC theo quy tắc cũ", grp(real, "old"), grp(plc, "old"), rejected=False),
         line("BC xác nhận theo định nghĩa mới", grp(real, "new"), grp(plc, "new"))]
    for p in ("phản ứng giảm mạnh", "AR(d)", "ngừng tăng"):
        L.append(line(f"Xác nhận bằng {p}", grp(real, "new")[grp(real, "new")["path"] == p], grp(plc, "new")[grp(plc, "new")["path"] == p]))
    for s, label in (("cùng phiên", "Có dấu hiệu cung cùng phiên"), ("chờ phản ứng", "Không có dấu hiệu cung cùng phiên")):
        L.append(line(label, grp(real, "new")[grp(real, "new")["supply"] == s], grp(plc, "new")[grp(plc, "new")["supply"] == s]))
    L.append("")
    for name, d in (("thật", real), ("placebo", plc)):
        new, only, merged, old = grp(d, "new"), grp(d, "candidate_only"), grp(d, "merged"), grp(d, "old")
        total = len(new) + len(only)
        L.append(f"- Dữ liệu {name}: {_n(total)} ứng viên (không tính {_n(len(merged))} ca gộp), {_pct(pd.Series([True] * len(new) + [False] * len(only)))}% được xác nhận; "
                 f"trễ xác nhận trung vị {new['delay'].median():.0f} phiên. {_pct(old['same_bar_as_new'])}% BC cũ trùng phiên với BC mới đã xác nhận. "
                 f"Dạng chuỗi tăng trần: {_n(int((new['form'] == 'ceiling_chain').sum()))} ca.")
        why = only["reason"].str.replace(r"\d[\d.,]*", "N", regex=True).value_counts().head(3)
        L.append(f"  Lý do chưa xác nhận phổ biến: " + "; ".join(f"{k} ({_n(v)})" for k, v in why.items()) + ".")
        for g, label in (("ar_d", "AR(d)"), ("st_d", "ST(d)")):
            x = grp(d, g)
            L.append(f"  {label} theo BC mới: {_n(len(x))} ứng viên, {_pct(x['confirmed'])}% từng xác nhận, {_pct(x['alive'])}% còn xác nhận ở cuối dữ liệu.")
    return L


REPORTS = {"bc": bc_report}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Số đo khám phá cho sự kiện định nghĩa lại")
    ap.add_argument("--event", choices=sorted(EVENTS), required=True)
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--out", default="output/explore")
    ap.add_argument("--horizon", type=int, default=60)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=None, help="chỉ chạy N mã đầu (thử nhanh)")
    a = ap.parse_args()
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(a.cache_dir).glob("*_1D.csv"))]
    syms = [s for s in syms if s not in INDEX_SYMBOLS][:a.limit]
    jobs = [(s, a.cache_dir, a.event, a.horizon, seed) for seed in (None, a.seed) for s in syms]
    rows: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(one, jobs, chunksize=2):
            rows += r
    df = pd.DataFrame(rows)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    df.to_csv(out / f"{a.event}_rows.csv", index=False)
    text = "\n".join(REPORTS[a.event](df, a.horizon, df.loc[df["data"] == "thật", "sym"].nunique()))
    (out / f"{a.event}_report.md").write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
