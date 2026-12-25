"""Chấm giả thuyết H10 (docs/h10-preregistration.md): Spring theo quy tắc chặt có hơn một phiên bất kỳ cùng vị trí giá, cùng đà không.

    python scripts/h10_eval.py --cache-dir output/h8/cache --holdout-dir output/h10/holdout_cache --out output/h10

Chạy toàn bộ pipeline với `config/h10.yaml` cho từng mã trên dữ liệu thật, ba bản placebo chuẩn (`STANDARD_PLACEBOS`) và mẫu kiểm tra chéo.
Tiêu chí, mẫu và cách đo đã chốt trong bản đăng ký; script không có tham số nào đổi được quy tắc. Định nghĩa cũ (`spring_strict` tắt)
chạy cùng cách đo, chỉ tham khảo.
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=RuntimeWarning)

from wyckoff.backtest.metrics import baseline_returns, rolling_beta  # noqa: E402
from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame  # noqa: E402
from wyckoff.config import Config, load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.detectors.models import EventType  # noqa: E402
from wyckoff.market import align_index  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS = 300
START = pd.Timestamp("2018-01-01")
SPLIT_YEAR = 2023
PERIODS = ("2018–2022", "2023–nay")
REAL, HOLDOUT = "thật", "kiểm tra chéo"
STRICT, OLD = "chặt", "cũ"
AFTER_EXIT = 30                  # range thoát xuống: đối chứng lấy thêm 30 phiên sau phiên xác nhận thoát
H, H_REF = 20, 60
# Ô ghép: vị trí close trong range, đà 20 phiên theo ATR, năm
POS_EDGES = (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)
DRIFT_EDGES = (-3.0, -1.5, 0.0, 1.5)
N_POS, N_DRIFT = len(POS_EDGES) + 1, len(DRIFT_EDGES) + 1
MIN_CONTROL = 30
BOOT_N, BOOT_CI, BOOT_SEED = 2000, 0.90, 7
# Ngưỡng của bản đăng ký
MIN_SPRINGS, MIN_EDGE, MIN_PLACEBO_GAP, MIN_HOLDOUT_EDGE = 300, 1.0, 1.0, 0.5


def variant_config(variant: str) -> Config:
    cfg = load_config(str(ROOT / "config" / "h10.yaml"))
    return cfg if variant == STRICT else replace(cfg, revision=replace(cfg.revision, spring_strict=False))


def cell_of(pos: np.ndarray, drift: np.ndarray, year: np.ndarray) -> np.ndarray:
    """Số hiệu ô (năm, vị trí, đà); −1 khi thiếu dữ liệu. Vị trí đúng mốc 0 thuộc ô 0–0,2, đúng mốc 1 thuộc ô 0,8–1."""
    pos, drift, year = (np.asarray(x, dtype=float) for x in (pos, drift, year))
    p = np.searchsorted(POS_EDGES, pos, side="right")
    p = np.where(pos == 1.0, N_POS - 2, p)
    d = np.searchsorted(DRIFT_EDGES, drift, side="right")
    ok = np.isfinite(pos) & np.isfinite(drift) & np.isfinite(year) & (year >= START.year)
    return np.where(ok, (np.nan_to_num(year) - START.year) * N_POS * N_DRIFT + p * N_DRIFT + d, -1).astype(int)


def period_of(cell: np.ndarray) -> np.ndarray:
    return np.where(np.asarray(cell) // (N_POS * N_DRIFT) + START.year < SPLIT_YEAR, PERIODS[0], PERIODS[1])


def measure(res, index: pd.DataFrame, cfg: Config) -> tuple[list[dict], list[dict]]:  # noqa: ANN001
    """(Spring đã xác nhận, tổng theo ô của phiên đối chứng) của một mã. Đối chứng tại t chỉ cần biết tới t chưa có Spring xác nhận."""
    d = res.df
    raw = d[["open", "high", "low", "close", "volume"]]
    al = align_index(raw, index)
    bt = cfg.backtest
    base = baseline_returns(raw, al, (H, H_REF), bt.cost_pct, beta=rolling_beta(raw, al, bt.beta_window, bt.beta_min_periods))
    o, c, atr = (d[k].to_numpy(dtype=float) for k in ("open", "close", "atr"))
    n = len(d)
    bad_open = ~(np.r_[o[1:], np.nan] > 0)
    y: dict[int, np.ndarray] = {}
    for h in (H, H_REF):
        v = base[f"bexcess_{h}"].to_numpy(dtype=float).copy()
        v[bad_open | ~(np.r_[c[h:], np.full(min(h, n), np.nan)][:n] > 0) | ~np.isfinite(v)] = np.nan
        y[h] = v
    drift = (c - np.r_[np.full(min(20, n), np.nan), c[:-20]][:n]) / np.where(atr > 0, atr, np.nan)
    year = d.index.year.to_numpy()
    fresh = np.asarray(d.index >= START)
    springs = [e for e in res.revision.events if e.kind == EventType.SPRING and e.confirmed_idx >= 0]
    by_range = {r.range_id: r for r in res.ranges}
    conf_sorted = sorted(r.confirmed_idx for r in res.ranges)

    events: list[dict] = []
    for e in springs:
        t = e.confirmed_idx
        if not fresh[t]:
            continue
        r = by_range[e.range_id]
        after = c[t + 1:t + 1 + H_REF]
        inside = r.end_confirmed_idx is not None and t < r.end_confirmed_idx
        how = str(e.details.get("confirmation", ""))
        events.append({"cell": int(cell_of([(c[t] - r.support) / r.height], [drift[t]], [year[t]])[0]), "date": d.index[t],
                       "y": y[H][t], "y_ref": y[H_REF][t], "up": float(r.exit_direction == "up") if inside else np.nan,
                       "lost": float((after < e.details["lowest_low"]).any()) if len(after) == H_REF else np.nan,
                       "how": "Test" if how.startswith("Test") else "phiên cầu" if how.startswith("phiên demand") else
                              "vượt high phiên lấy lại" if how.startswith("close vượt high") else "phản ứng 2 ATR"})
    parts = []
    for r in res.ranges:
        x = r.end_confirmed_idx
        nxt = next((q for q in conf_sorted if q > r.confirmed_idx), n)
        stop = min(n - 1, nxt - 1, n - 1 if x is None else x + AFTER_EXIT if r.exit_direction == "down" else x)
        first = min((e.confirmed_idx for e in springs if e.range_id == r.range_id), default=n)
        t = np.arange(r.confirmed_idx, min(stop, first - 1) + 1)
        t = t[fresh[t]] if len(t) else t
        if not len(t) or r.height <= 0:
            continue
        up = np.where(t < x, float(r.exit_direction == "up"), np.nan) if x is not None else np.full(len(t), np.nan)
        parts.append(pd.DataFrame({"cell": cell_of((c[t] - r.support) / r.height, drift[t], year[t]), "y": y[H][t], "y_ref": y[H_REF][t], "up": up}))
    if not parts:
        return events, []
    panel = pd.concat(parts, ignore_index=True)
    g = panel[panel["cell"] >= 0].groupby("cell")
    ctrl = pd.DataFrame({f"{a}_{k}": getattr(g[k], f)() for k in ("y", "y_ref", "up") for a, f in (("n", "count"), ("s", "sum"))}).reset_index()
    return events, ctrl.to_dict("records")


def one(job: tuple[str, str, str, int | None, int, str]) -> tuple[list[dict], list[dict]]:
    sym, cache_dir, data, seed, block, variant = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return [], []
    if seed is not None:
        df = placebo_frame(df, sym, seed, block)
    cfg = variant_config(variant)
    events, ctrl = measure(analyze(df, cfg), load_cache(Path(cache_dir) / "VNINDEX_1D.csv"), cfg)
    tag = {"sym": sym, "data": data, "variant": variant}
    return [{**tag, **e} for e in events], [{**tag, **x} for x in ctrl]


def matched(ev: pd.DataFrame, ctrl: pd.DataFrame, key: str = "y", boot: bool = True) -> dict:
    """`D`: trung bình của (Spring − trung bình đối chứng cùng ô), chỉ ô có từ MIN_CONTROL đối chứng. Khoảng tin cậy bootstrap theo mã."""
    ev = ev[(ev["cell"] >= 0) & ev[key].notna()] if len(ev) else ev
    none = {"n": 0, "D": np.nan, "lo": np.nan, "hi": np.nan, "mean": np.nan, "ctrl": np.nan, "total": len(ev)}
    if not len(ev) or not len(ctrl):
        return none
    syms = sorted(set(ev["sym"]) | set(ctrl["sym"]))
    cells = sorted(set(ev["cell"]))
    si, ci = {s: i for i, s in enumerate(syms)}, {c: i for i, c in enumerate(cells)}
    en, es, cn, cs = (np.zeros((len(syms), len(cells))) for _ in range(4))
    a, b = ev["sym"].map(si).to_numpy(), ev["cell"].map(ci).to_numpy()
    np.add.at(en, (a, b), 1.0)
    np.add.at(es, (a, b), ev[key].to_numpy(dtype=float))
    k = ctrl[ctrl["cell"].isin(ci)]
    a, b = k["sym"].map(si).to_numpy(), k["cell"].map(ci).to_numpy()
    np.add.at(cn, (a, b), k[f"n_{key}"].to_numpy(dtype=float))
    np.add.at(cs, (a, b), k[f"s_{key}"].to_numpy(dtype=float))

    def stat(w: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        n_c, s_c, n_e, s_e = w @ cn, w @ cs, w @ en, w @ es
        ok = n_c >= MIN_CONTROL
        mean_c = np.divide(s_c, n_c, out=np.zeros_like(s_c), where=ok)
        total = (n_e * ok).sum(axis=1)
        safe = np.where(total > 0, total, np.nan)
        return (s_e * ok).sum(axis=1) / safe, (n_e * mean_c * ok).sum(axis=1) / safe, total

    m, mc, n = stat(np.ones((1, len(syms))))
    if not n[0] > 0:
        return none
    out = {"n": int(n[0]), "D": float(m[0] - mc[0]), "lo": np.nan, "hi": np.nan, "mean": float(m[0]), "ctrl": float(mc[0]), "total": len(ev)}
    if boot and len(syms) > 1:
        w = np.random.default_rng(BOOT_SEED).multinomial(len(syms), np.full(len(syms), 1 / len(syms)), size=BOOT_N).astype(float)
        bm, bc, _ = stat(w)
        q = (1 - BOOT_CI) / 2
        out["lo"], out["hi"] = (float(v) for v in np.nanquantile(bm - bc, [q, 1 - q]))
    return out


def grade(main: dict, periods: dict[str, dict], placebos: dict[str, dict], holdout: dict) -> dict:
    """Năm tiêu chí của bản đăng ký. Mỗi đối số là kết quả của `matched`; thiếu số đo thì trượt."""
    gaps = [main["D"] - p["D"] for p in placebos.values()]
    gap = float(min(gaps)) if gaps and not np.any(np.isnan(gaps)) else np.nan
    ok = {
        "ok1": bool(main["n"] >= MIN_SPRINGS and holdout["n"] >= MIN_SPRINGS),
        "ok2": bool(main["D"] >= MIN_EDGE and main["lo"] > 0),
        "ok3": bool(len(placebos) == len(STANDARD_PLACEBOS) and gap >= MIN_PLACEBO_GAP),
        "ok4": bool(all(periods[p]["D"] > 0 for p in PERIODS)),
        "ok5": bool(holdout["D"] >= MIN_HOLDOUT_EDGE),
    }
    return {**ok, "gap": gap, "accepted": all(ok.values())}


def _vn(x: float, digits: int = 1, sign: bool = False) -> str:
    if x is None or not np.isfinite(x):
        return "–"
    s = f"{abs(x):,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("−" if x < 0 else "+" if sign else "") + s


def _n(x: float) -> str:
    return f"{int(x):,}".replace(",", ".")


def report(ev: pd.DataFrame, ctrl: pd.DataFrame, n_syms: dict[str, int]) -> str:
    def cut(data: str, variant: str = STRICT) -> tuple[pd.DataFrame, pd.DataFrame]:
        return tuple(f[(f["data"] == data) & (f["variant"] == variant)] for f in (ev, ctrl))      # type: ignore[return-value]

    names = [n for n, _, _ in STANDARD_PLACEBOS]
    e, c = cut(REAL)
    main = matched(e, c)
    per = {p: matched(e[period_of(e["cell"]) == p], c) for p in PERIODS}
    plc = {n: matched(*cut(n)) for n in names}
    hold = matched(*cut(HOLDOUT))
    g = grade(main, per, plc, hold)

    def mark(ok: bool, text: str) -> str:
        return f"Đạt: {text}" if ok else f"**Trượt: {text}**"

    def pp(x: dict) -> str:
        return f"{_vn(x['D'], 2, True)} [{_vn(x['lo'], 2, True)}; {_vn(x['hi'], 2, True)}]"

    L = [f"Mẫu chính {n_syms[REAL]} mã, mẫu kiểm tra chéo {n_syms[HOLDOUT]} mã, Spring xác nhận từ {START:%d/%m/%Y}, `config/h10.yaml`. "
         f"`D` là chênh lệch lợi suất {H} phiên so với phiên chưa có Spring cùng ô (điểm %), trong ngoặc là khoảng tin cậy 90%.", "",
         "| Tiêu chí | Kết quả |", "|---|---|",
         f"| 1. ≥ {MIN_SPRINGS} Spring ở mỗi mẫu | {mark(g['ok1'], _n(main['n']) + ' và ' + _n(hold['n']))} |",
         f"| 2. Mẫu chính `D` ≥ +{_vn(MIN_EDGE)}, cận dưới > 0 | {mark(g['ok2'], pp(main))} |",
         f"| 3. Hơn từng bản placebo ≥ {_vn(MIN_PLACEBO_GAP)} điểm % | {mark(g['ok3'], 'cách bản gần nhất ' + _vn(g['gap'], 2, True))} |",
         f"| 4. `D` > 0 ở cả hai giai đoạn | {mark(g['ok4'], '; '.join(p + ': ' + _vn(per[p]['D'], 2, True) for p in PERIODS))} |",
         f"| 5. Mẫu kiểm tra chéo `D` ≥ +{_vn(MIN_HOLDOUT_EDGE)} | {mark(g['ok5'], pp(hold))} |",
         f"| Kết luận | {'CHẤP NHẬN' if g['accepted'] else '**KHÔNG CHẤP NHẬN**'} |", "",
         "### Tham khảo (không dùng để chấm)", "",
         f"| Quy tắc | Dữ liệu | Spring ghép được / có lợi suất | Lợi suất {H} phiên, Spring / đối chứng (%) | `D` {H} phiên | `D` {H_REF} phiên | "
         f"Range thoát lên, Spring / đối chứng (%) | Close dưới đáy Spring trong {H_REF} phiên (%) |", "|---|---|---|---|---|---|---|---|"]
    for variant in (STRICT, OLD):
        for data in [REAL, *names, HOLDOUT]:
            a, b = cut(data, variant)
            x, r, u = matched(a, b), matched(a, b, "y_ref"), matched(a, b, "up", boot=False)
            L.append(f"| {variant} | {data} | {_n(x['n'])} / {_n(x['total'])} | {_vn(x['mean'], 2, True)} / {_vn(x['ctrl'], 2, True)} | {pp(x)} | {pp(r)} | "
                     f"{_vn(100 * u['mean'])} / {_vn(100 * u['ctrl'])} | {_vn(100 * a['lost'].mean() if len(a) else np.nan)} |")
    L += ["", f"| Cách xác nhận (quy tắc chặt) | Spring, thật | `D` {H} phiên, thật | `D` {H} phiên, {names[0]} |", "|---|---|---|---|"]
    pe, pc = cut(names[0])
    for how in ("Test", "vượt high phiên lấy lại", "phiên cầu"):
        x, z = matched(e[e["how"] == how], c), matched(pe[pe["how"] == how], pc)
        L.append(f"| {how} | {_n(x['n'])} | {pp(x)} | {pp(z)} |")
    return "\n".join(L) + "\n"


def symbols(cache_dir: str, limit: int | None = None) -> list[str]:
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(cache_dir).glob("*_1D.csv"))]
    return [s for s in syms if s not in INDEX_SYMBOLS][:limit]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Chấm giả thuyết H10")
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--holdout-dir", required=True)
    ap.add_argument("--out", default="output/h10")
    ap.add_argument("--workers", type=int, default=9)
    a = ap.parse_args()
    datasets = [(REAL, a.cache_dir, None, 1)] + [(n, a.cache_dir, seed, block) for n, seed, block in STANDARD_PLACEBOS] + [(HOLDOUT, a.holdout_dir, None, 1)]
    jobs = [(s, folder, data, seed, block, variant) for data, folder, seed, block in datasets for variant in (STRICT, OLD) for s in symbols(folder)]
    events: list[dict] = []
    ctrl: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for e, c in ex.map(one, jobs, chunksize=8):
            events += e
            ctrl += c
    ev, ct = pd.DataFrame(events), pd.DataFrame(ctrl)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    ev.to_csv(out / "springs.csv", index=False)
    ct.to_csv(out / "controls.csv", index=False)
    counts = {d: ct.loc[(ct["data"] == d) & (ct["variant"] == STRICT), "sym"].nunique() for d in (REAL, HOLDOUT)}
    text = report(ev, ct, counts)
    (out / "report.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
