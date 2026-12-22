"""So biên range theo pivot với Structural Boundary (#52, docs/stage-definitions.md#biên-trading-range). Số đo mô tả,
không phải kiểm định đã đăng ký.

    python scripts/range_boundary_compare.py --cache-dir output/h8/cache --out output/range52 --workers 10
    python scripts/range_boundary_compare.py --variants structural,close --out output/range_close --workers 10   # 16/11/2026

Hai biến thể trên `config/v3.yaml` (cửa sổ tìm bằng pivot của close): biên theo pivot ("hiện tại", cách của dashboard
trước 16/11/2026) và `ranges.boundary: structural` (dashboard từ 16/11/2026). Trên dữ liệu thật
và ba bản placebo chuẩn (`wyckoff/backtest/placebo.py`, chỉ để tham khảo), range xác nhận từ 01/01/2018.

Ghi ra `--out`:
- `report.md`: bảng range, cú thoát, sự kiện, pha và giai đoạn của hai biến thể.
- `exits_inside_structure.csv`: "ca thoát sai" của biên hiện tại, tức cú thoát mà close ở phiên xác nhận thoát vẫn nằm
  trong [Low thấp nhất, High cao nhất] của range, kèm range theo biên cấu trúc ở cùng ngày.
"""
from __future__ import annotations

import argparse
import sys
import warnings
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore")

from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame  # noqa: E402
from wyckoff.config import Config, load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.pipeline import AnalysisResult, analyze  # noqa: E402

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS = 300
START = pd.Timestamp("2018-01-01")
BACK_WINDOW = 30
DATASETS = ("thật",) + tuple(name for name, _, _ in STANDARD_PLACEBOS)


LABELS = {"pivot": "hiện tại", "structural": "cấu trúc", "close": "theo close", "close_support": "lai (hỗ trợ theo close)",
          "cluster": "lai, kháng cự theo cụm"}
VARIANTS = ("pivot", "structural")   # `--variants`: biến thể đầu để tìm ca thoát sai, biến thể sau để so


def variants(names: tuple[str, ...] = VARIANTS) -> dict[str, Config]:
    v3 = load_config(ROOT / "config" / "v3.yaml")
    return {LABELS[b]: replace(v3, ranges=replace(v3.ranges, boundary=b)) for b in names}


def range_rows(res: AnalysisResult) -> list[dict]:
    d = res.df
    hi, lo, cl = (d[c].to_numpy(dtype=float) for c in ("high", "low", "close"))
    rows = []
    for r in res.ranges:
        if r.confirmed_date < START:
            continue
        s, c = r.start_idx, r.confirmed_idx
        hh, ll = float(hi[s:c + 1].max()), float(lo[s:c + 1].min())
        row = {"height_atr": r.height / r.atr_at_confirm, "ended": r.end_confirmed_idx is not None,
               "dir": r.exit_direction, "len": (r.end_confirmed_idx or len(d) - 1) - r.confirmed_idx,
               "hh": hh, "ll": ll}
        if r.end_confirmed_idx is not None:
            e = r.end_confirmed_idx
            w = cl[e + 1:e + 1 + BACK_WINDOW]
            row["inside_hl"] = bool(ll <= cl[e] <= hh)
            row["back"] = bool(((w >= r.support) & (w <= r.resistance)).any())
        rows.append(row)
    return rows


def _active_at(res: AnalysisResult, i: int):
    return next((r for r in res.ranges if r.confirmed_idx <= i <= (r.end_confirmed_idx or len(res.df) - 1)), None)


def case_rows(sym: str, cur: AnalysisResult, new: AnalysisResult) -> list[dict]:
    d = cur.df
    hi, lo, cl = (d[c].to_numpy(dtype=float) for c in ("high", "low", "close"))
    out = []
    for r in cur.ranges:
        if r.confirmed_date < START or r.end_confirmed_idx is None:
            continue
        s, c, e = r.start_idx, r.confirmed_idx, r.end_confirmed_idx
        hh, ll = float(hi[s:c + 1].max()), float(lo[s:c + 1].min())
        if not ll <= cl[e] <= hh:
            continue
        w = cl[e + 1:e + 1 + BACK_WINDOW]
        alt = _active_at(new, e)
        out.append({
            "mã": sym, "bắt đầu": d.index[s].date(), "xác nhận": d.index[c].date(), "xác nhận thoát": d.index[e].date(),
            "hướng": r.exit_direction, "support": round(r.support, 2), "resistance": round(r.resistance, 2),
            "low thấp nhất": round(ll, 2), "high cao nhất": round(hh, 2), "close lúc thoát": round(cl[e], 2),
            "quay lại trong 30 phiên": bool(((w >= r.support) & (w <= r.resistance)).any()),
            "biên cấu trúc cùng ngày": "không có range" if alt is None else
            f"{alt.support:.2f}–{alt.resistance:.2f}" + (" (thoát cùng phiên)" if alt.end_confirmed_idx == e else ""),
        })
    return out


def _labels(res: AnalysisResult) -> tuple[pd.Series, pd.Series]:
    return res.phases.series["phase"], res.stages.series["stage"]


def run_one(job: tuple[str, str, tuple[str, ...]]) -> dict | None:
    sym, path, names = job
    df = load_cache(Path(path))
    if df is None or len(df) < MIN_BARS:
        return None
    cfgs = variants(names)
    first, second = (LABELS[b] for b in names)
    out: dict = {"sym": sym, "ranges": {}, "events": {}, "cases": [], "agree": {}}
    for dname in DATASETS:
        if dname == "thật":
            data = df
        else:
            _, seed, block = next(p for p in STANDARD_PLACEBOS if p[0] == dname)
            data = placebo_frame(df, sym, seed, block)
        results = {}
        for vname, cfg in cfgs.items():
            try:
                results[vname] = res = analyze(data, cfg)
            except Exception:  # noqa: BLE001
                return None
            out["ranges"][(vname, dname)] = range_rows(res)
        if dname == "thật":
            cur, new = results[first], results[second]
            for vname, res in results.items():
                out["events"][vname] = Counter(e.kind.value for e in res.events if e.confirmed_date >= START) + Counter(
                    f"{e.kind.value} (phân phối)" for e in res.distribution if e.confirmed_date >= START)
            mask = cur.df.index >= START
            (pa, sa), (pb, sb) = _labels(cur), _labels(new)
            out["agree"] = {"days": int(mask.sum()), "phase": int((pa[mask].fillna("-") == pb[mask].fillna("-")).sum()),
                            "stage": int((sa[mask].fillna("-") == sb[mask].fillna("-")).sum())}
            out["cases"] = case_rows(sym, cur, new)
    return out


def pct(x: float) -> str:
    return f"{x * 100:.1f}".replace(".", ",")


def num(x: float, nd: int = 2) -> str:
    return f"{x:,.{nd}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache-dir", default="output/h8/cache")
    ap.add_argument("--out", default="output/range52")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--variants", default=",".join(VARIANTS), help="hai biên cần so, ví dụ structural,close")
    a = ap.parse_args()
    names = tuple(a.variants.split(","))
    first, second = (LABELS[b] for b in names)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    jobs = [(p.name.split("_")[0], str(p), names) for p in sorted(Path(a.cache_dir).glob("*_1D.csv"))
            if p.name.split("_")[0] not in INDEX_SYMBOLS]
    with ProcessPoolExecutor(a.workers) as ex:
        results = [r for r in ex.map(run_one, jobs, chunksize=4) if r is not None]

    lines = [f"# So biên range {first} và {second} (#52)\n",
             f"Lệnh: `python scripts/range_boundary_compare.py --cache-dir {a.cache_dir} --variants {a.variants}`. {len(results)} mã có >= "
             f"{MIN_BARS} phiên, range xác nhận từ 01/01/2018, `config/v3.yaml`. Placebo chỉ để tham khảo.\n",
             "| Biên | Dữ liệu | Range | Đã kết thúc | Số mã có range | Chiều cao trung vị (ATR) | Thời gian trong range sau xác nhận, trung vị (phiên) | Thoát mà close vẫn trong [LL, HH] (%) | Quay lại biên cũ trong 30 phiên (%) | Thoát lên (%) |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    for vname in variants(names):
        for dname in DATASETS:
            rows = [dict(x, sym=r["sym"]) for r in results for x in r["ranges"][(vname, dname)]]
            t = pd.DataFrame(rows)
            e = t[t.ended]
            lines.append(f"| {vname} | {dname} | {num(len(t), 0)} | {num(len(e), 0)} | {t.sym.nunique()} | "
                         f"{num(t.height_atr.median())} | {num(t.len.median(), 0)} | {pct(e.inside_hl.mean())} | "
                         f"{pct(e.back.mean())} | {pct((e.dir == 'up').mean())} |")

    ev = {v: sum((r["events"][v] for r in results), Counter()) for v in variants(names)}
    kinds = sorted(set(ev[first]) | set(ev[second]))
    lines += ["\n## Sự kiện đã xác nhận từ 2018, dữ liệu thật\n", f"| Sự kiện | Biên {first} | Biên {second} | Thay đổi (%) |",
              "|---|---|---|---|"]
    for k in kinds:
        x, y = ev[first][k], ev[second][k]
        lines.append(f"| {k} | {num(x, 0)} | {num(y, 0)} | {pct((y - x) / x) if x else '–'} |")
    days = sum(r["agree"]["days"] for r in results)
    lines += ["\n## Nhãn theo từng phiên từ 2018, dữ liệu thật\n",
              f"- Số phiên: {num(days, 0)}.",
              f"- Pha giống nhau giữa hai biến thể: {pct(sum(r['agree']['phase'] for r in results) / days)}%.",
              f"- Giai đoạn giống nhau: {pct(sum(r['agree']['stage'] for r in results) / days)}%."]
    cases = pd.DataFrame([c for r in results for c in r["cases"]])
    cases.to_csv(out / "exits_inside_structure.csv", index=False, encoding="utf-8-sig")
    if len(cases):
        same = cases["biên cấu trúc cùng ngày"].str.contains("thoát cùng phiên").mean()
        lines += ["\n## Ca thoát sai của biên hiện tại\n",
                  f"- {num(len(cases), 0)} cú thoát có close lúc xác nhận vẫn trong [LL, HH] (`exits_inside_structure.csv`).",
                  f"- Quay lại biên cũ trong 30 phiên: {pct(cases['quay lại trong 30 phiên'].mean())}%.",
                  f"- Biên cấu trúc cũng thoát đúng phiên đó: {pct(same)}%."]
    (out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
