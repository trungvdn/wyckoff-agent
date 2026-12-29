"""Kiểm chứng điểm hỗ trợ của trang Phương pháp Wyckoff trên lịch sử (docs/score-evaluation.md): điểm cao có đi kèm biến động đúng hướng
nhiều hơn mức nền (mọi phiên của cùng mã, cùng năm) hay không.

    python scripts/score_eval.py --cache-dir output/h8/cache --holdout-dir output/h10/holdout_cache --out output/score

Chỉ đọc cache và ghi báo cáo vào `--out`; không đổi trọng số, công thức hay dữ liệu của trang. Cách đo và tiêu chí chốt trong tài liệu.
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

from wyckoff.agent.payload import build_payload  # noqa: E402
from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame, symbol_seed  # noqa: E402
from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.pipeline import AnalysisResult, analyze  # noqa: E402
from wyckoff.web.viewmodel import build_view  # noqa: E402
from wyckoff.web.wyckoff_pro import (  # noqa: E402
    PLACE_POINTS, SCORE_BASE, SHARE_POINTS, SHARE_WINDOW, TREND_BARS, TREND_POINTS, VOLUME_POINTS, build_pro,
)

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "VN100", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS, WARMUP = 300, 20
START, SPLIT_YEAR = pd.Timestamp("2018-01-01"), 2023
PERIODS = ("2018–2022", "2023–nay")
REAL, HOLDOUT = "thật", "kiểm tra chéo"
HORIZONS = (1, 5, 10, 20)
GROUPS = ((52, 60, "52–59"), (60, 70, "60–69"), (70, 81, "70–80"))
FACTORS = ("place", "trend", "volume", "share")
FACTOR_NAMES = {"place": "Vị trí giá", "trend": "Xu hướng 5 phiên", "volume": "Khối lượng phiên", "share": "Tỷ trọng KL 10 phiên"}
MAIN_GROUP, MAIN_H = "70–80", 10
MIN_EDGE, MIN_PLACEBO_GAP = 2.0, 1.0
BOOT_N, BOOT_CI, BOOT_SEED = 2000, 0.90, 7


def points_frame(res: AnalysisResult) -> pd.DataFrame:
    """Điểm của kịch bản giảm và bốn tín hiệu tại mọi phiên, cùng cách làm tròn với `build_view`, `score_factors`. Vùng giá tại `t` là
    range của cấu trúc mà nhật ký pha ghi ở `t`, khi range đó đã được xác nhận tới `t`."""
    d = res.df
    o, c = (np.round(d[k].to_numpy(dtype=float), 2) for k in ("open", "close"))
    v = d["volume"].to_numpy(dtype=float)
    ratio = np.round(d["vol_ratio"].to_numpy(dtype=float), 2)
    n = len(d)
    low, high = np.full(n, np.nan), np.full(n, np.nan)
    sid = res.phases.series["structure_id"].to_numpy(dtype=float)
    for s in np.unique(sid[np.isfinite(sid)]):
        r = res.phases.structures[int(s)].rng
        if r is None or not round(r.resistance, 2) > round(r.support, 2):
            continue
        t = np.flatnonzero(sid == s)
        t = t[t >= r.confirmed_idx]
        low[t], high[t] = round(r.support, 2), round(r.resistance, 2)
    place = np.where(c < low, PLACE_POINTS, np.where(c > high, -PLACE_POINTS, 0))
    prev = np.r_[np.full(min(TREND_BARS, n), np.nan), c[:-TREND_BARS]][:n]
    change = np.round((c / np.where(prev > 0, prev, np.nan) - 1) * 100, 2)
    trend = np.where(change < 0, TREND_POINTS, np.where(change > 0, -TREND_POINTS, 0))
    volume = np.where((ratio > 1) & (c < o), VOLUME_POINTS, np.where((ratio > 1) & (c > o), -VOLUME_POINTS, 0))
    total, down, up = (pd.Series(x).rolling(SHARE_WINDOW, min_periods=1).sum().to_numpy() for x in (v, v * (c < o), v * (c > o)))
    safe = np.where(total > 0, total, np.nan)
    share = np.where(np.round(down / safe * 100) > 50, SHARE_POINTS, np.where(np.round(up / safe * 100) > 50, -SHARE_POINTS, 0))
    f = pd.DataFrame({"place": place, "trend": trend, "volume": volume, "share": share}, index=d.index).astype(int)
    f["score"] = SCORE_BASE + f.sum(axis=1)
    return f


def measure(f: pd.DataFrame, close: np.ndarray) -> pd.DataFrame:
    """Tổng theo (tháng, nhóm, hướng, kỳ): số phiên, số đúng hướng, mức nền đúng hướng, biến động theo hướng, mức nền của nó."""
    close = np.where(close > 0, close, np.nan)
    n = len(f)
    ok = np.asarray(f.index >= START) & (np.arange(n) >= WARMUP)
    year, month = f.index.year.to_numpy(), f.index.year.to_numpy() * 100 + f.index.month.to_numpy()
    lead = np.sign(f["score"].to_numpy() - SCORE_BASE)               # +1: hướng giảm được ưu tiên
    best = np.maximum(f["score"], 2 * SCORE_BASE - f["score"]).to_numpy()
    group = np.select([(best >= a) & (best < b) for a, b, _ in GROUPS], [g for _, _, g in GROUPS], "")
    parts = []
    for h in HORIZONS:
        ret = (np.r_[close[h:], np.full(min(h, n), np.nan)][:n] / close - 1) * 100
        use = ok & np.isfinite(ret)
        if not use.any():
            continue
        x = pd.DataFrame({"year": year[use], "ret": ret[use], "up": ret[use] > 0, "down": ret[use] < 0})
        base = x.groupby("year")[["ret", "up", "down"]].transform("mean")
        long = x.groupby(x["year"] < SPLIT_YEAR)[["ret", "up", "down"]].transform("mean")
        for name, sign in [("", lead[use])] + [(k, np.sign(f[k].to_numpy()[use])) for k in FACTORS]:
            on = sign != 0
            is_down = sign[on] > 0
            part = pd.DataFrame({
                "month": month[use][on], "group": group[use][on] if not name else name, "side": np.where(is_down, "giảm", "tăng"), "h": h, "n": 1,
                "hit": np.where(is_down, x["down"][on], x["up"][on]).astype(float), "hit0": np.where(is_down, base["down"][on], base["up"][on]),
                "hit1": np.where(is_down, long["down"][on], long["up"][on]),
                "move": np.where(is_down, -x["ret"][on], x["ret"][on]), "move0": np.where(is_down, -base["ret"][on], base["ret"][on])})
            parts.append(part.groupby(["month", "group", "side", "h"], as_index=False).sum())
    return pd.concat(parts, ignore_index=True) if parts else pd.DataFrame()


def product_score(df: pd.DataFrame, symbol: str, cfg) -> int:  # noqa: ANN001
    """Điểm kịch bản giảm do đúng code của trang tính trên dữ liệu đã cắt."""
    res = analyze(df, cfg)
    return build_pro(build_view(res, build_payload(res, symbol), symbol, "1D"))["scenarios"][0]["score"]


def one(job: tuple[str, str, str, int | None, int, int]) -> tuple[str, str, pd.DataFrame, list[str], int]:
    sym, cache_dir, data, seed, block, checks = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return data, sym, pd.DataFrame(), [], 0
    if seed is not None:
        df = placebo_frame(df, sym, seed, block)
    cfg = load_config(str(ROOT / "config" / "v3.yaml"))
    f = points_frame(analyze(df, cfg))
    wrong = []
    picks = np.random.default_rng(symbol_seed(BOOT_SEED, sym)).integers(MIN_BARS - 1, len(df), checks)
    for t in picks:
        got = product_score(df.iloc[:t + 1], sym, cfg)
        if got != f["score"].iat[t]:
            wrong.append(f"{sym} {df.index[t]:%d/%m/%Y}: trang {got}, script {f['score'].iat[t]}")
    return data, sym, measure(f, df["close"].to_numpy(dtype=float)), wrong, len(picks)


def edge(x: pd.DataFrame, key: str = "hit", boot: bool = True, base: str = "0") -> dict:
    """Chênh so với mức nền (điểm %), khoảng tin cậy bootstrap theo tháng. `base` "1": mức nền là cả giai đoạn thay vì cùng năm."""
    if not len(x):
        return {"n": 0, "value": np.nan, "base": np.nan, "D": np.nan, "lo": np.nan, "hi": np.nan}
    scale = 100.0 if key == "hit" else 1.0
    m = x.groupby("month")[["n", key, f"{key}{base}"]].sum()
    n, s, b = (m[k].to_numpy(dtype=float) for k in ("n", key, f"{key}{base}"))
    out = {"n": int(n.sum()), "value": scale * s.sum() / n.sum(), "base": scale * b.sum() / n.sum(), "lo": np.nan, "hi": np.nan}
    out["D"] = out["value"] - out["base"]
    if boot and len(m) > 1:
        w = np.random.default_rng(BOOT_SEED).multinomial(len(m), np.full(len(m), 1 / len(m)), size=BOOT_N).astype(float)
        q = (1 - BOOT_CI) / 2
        out["lo"], out["hi"] = (float(v) for v in np.nanquantile(scale * (w @ (s - b)) / (w @ n), [q, 1 - q]))
    return out


def grade(main: dict, periods: list[dict], placebos: list[dict], holdout: dict) -> dict:
    """Bốn tiêu chí của docs/score-evaluation.md; thiếu số đo thì trượt."""
    gaps = [main["D"] - p["D"] for p in placebos]
    gap = float(min(gaps)) if len(gaps) == len(STANDARD_PLACEBOS) and np.all(np.isfinite(gaps)) else np.nan
    ok = {"ok1": bool(main["D"] >= MIN_EDGE and main["lo"] > 0), "ok2": all(p["D"] > 0 for p in periods),
          "ok3": bool(gap >= MIN_PLACEBO_GAP), "ok4": bool(holdout["D"] > 0)}
    return {**ok, "gap": gap, "accepted": all(ok.values())}


def _vn(x: float, digits: int = 1, sign: bool = False) -> str:
    if x is None or not np.isfinite(x):
        return "–"
    s = f"{abs(x):,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("−" if x < 0 and float(f"{abs(x):.{digits}f}") else "+" if sign and x > 0 else "") + s


def _n(x: float) -> str:
    return f"{int(x):,}".replace(",", ".")


def _ci(e: dict) -> str:
    return f"{_vn(e['D'], 1, True)} [{_vn(e['lo'], 1, True)}; {_vn(e['hi'], 1, True)}]"


def report(x: pd.DataFrame, n_syms: dict[str, int], checked: int) -> str:
    x = x.assign(period=np.where(x["month"] // 100 < SPLIT_YEAR, PERIODS[0], PERIODS[1]))
    real, hold = x[x["data"] == REAL], x[x["data"] == HOLDOUT]
    names = [n for n, _, _ in STANDARD_PLACEBOS]

    def cut(f: pd.DataFrame, group: str, h: int, **kw: str) -> pd.DataFrame:
        f = f[(f["group"] == group) & (f["h"] == h)]
        for k, v in kw.items():
            f = f[f[k] == v]
        return f

    main = edge(cut(real, MAIN_GROUP, MAIN_H))
    per = [edge(cut(real, MAIN_GROUP, MAIN_H, period=p)) for p in PERIODS]
    plc = [edge(cut(x[x["data"] == n], MAIN_GROUP, MAIN_H)) for n in names]
    hld = edge(cut(hold, MAIN_GROUP, MAIN_H))
    g = grade(main, per, plc, hld)

    def mark(ok: bool, text: str) -> str:
        return f"Đạt: {text}" if ok else f"**Không đạt: {text}**"

    last = real["month"].max()
    L = [f"Mẫu chính {n_syms[REAL]} mã, mẫu kiểm tra chéo {n_syms[HOLDOUT]} mã, phiên từ {START:%d/%m/%Y} tới {last % 100:02d}/{last // 100}. "
         f"Đối chiếu {_n(checked)} phiên ngẫu nhiên với code của trang: khớp hết. Trong ngoặc vuông là khoảng tin cậy 90%.", "",
         f"| Tiêu chí (nhóm {MAIN_GROUP}, {MAIN_H} phiên) | Kết quả |", "|---|---|",
         f"| 1. Đúng hướng hơn mức nền từ {_vn(MIN_EDGE, 0)} điểm %, cận dưới trên 0 | {mark(g['ok1'], _ci(main))} |",
         f"| 2. Hơn mức nền ở cả hai giai đoạn | {mark(g['ok2'], '; '.join(f'{p}: {_ci(e)}' for p, e in zip(PERIODS, per)))} |",
         f"| 3. Hơn từng bản placebo từ {_vn(MIN_PLACEBO_GAP, 0)} điểm % | {mark(g['ok3'], 'cách bản gần nhất ' + _vn(g['gap'], 1, True))} |",
         f"| 4. Hơn mức nền ở mẫu kiểm tra chéo | {mark(g['ok4'], _ci(hld))} |",
         f"| Kết luận | {'Có thông tin, đáng đăng ký giả thuyết riêng' if g['accepted'] else '**Chưa có thông tin đủ rõ**'} |", "",
         "### Theo nhóm điểm và kỳ, mẫu chính", "",
         "| Nhóm điểm | Kỳ | Số phiên | Đúng hướng / mức nền (%) | Chênh (điểm %) | Biến động theo hướng / mức nền (%) | Chênh |", "|---|---|---|---|---|---|---|"]
    for _, _, grp in GROUPS:
        for h in HORIZONS:
            a, b = edge(cut(real, grp, h)), edge(cut(real, grp, h), "move")
            L.append(f"| {grp} | {h} phiên | {_n(a['n'])} | {_vn(a['value'])} / {_vn(a['base'])} | {_ci(a)} | {_vn(b['value'], 2, True)} / {_vn(b['base'], 2, True)} | "
                     f"{_vn(b['D'], 2, True)} [{_vn(b['lo'], 2, True)}; {_vn(b['hi'], 2, True)}] |")
    L += ["", f"### Nhóm {MAIN_GROUP}: theo hướng, giai đoạn và dữ liệu đối chứng (chênh đúng hướng so với mức nền, điểm %)", "",
          "| Dữ liệu | Số phiên (10 phiên) | " + " | ".join(f"{h} phiên" for h in HORIZONS) + " |", "|---|---|" + "---|" * len(HORIZONS)]
    rows = [("Hướng giảm được ưu tiên", real, {"side": "giảm"}), ("Hướng tăng được ưu tiên", real, {"side": "tăng"}), *((p, real, {"period": p}) for p in PERIODS),
            ("Mẫu kiểm tra chéo", hold, {}), *((f"Placebo, {n}", x[x["data"] == n], {}) for n in names)]
    for label, f, kw in rows:
        es = [edge(cut(f, MAIN_GROUP, h, **kw)) for h in HORIZONS]
        L.append(f"| {label} | {_n(es[HORIZONS.index(MAIN_H)]['n'])} | " + " | ".join(_ci(e) for e in es) + " |")
    L += ["", "### Từng tín hiệu đứng riêng, mẫu chính (chênh đúng hướng so với mức nền, điểm %)", "",
          "| Tín hiệu | Số phiên (10 phiên) | " + " | ".join(f"{h} phiên" for h in HORIZONS) + " |", "|---|---|" + "---|" * len(HORIZONS)]
    for k in FACTORS:
        es = [edge(cut(real, k, h)) for h in HORIZONS]
        L.append(f"| {FACTOR_NAMES[k]} | {_n(es[HORIZONS.index(MAIN_H)]['n'])} | " + " | ".join(_ci(e) for e in es) + " |")
    L += ["", f"### Bổ sung: nhóm {MAIN_GROUP} so với mức nền của cả giai đoạn (chênh đúng hướng, điểm %)", "",
          "| Dữ liệu | " + " | ".join(f"{h} phiên" for h in HORIZONS) + " |", "|---|" + "---|" * len(HORIZONS)]
    for label, f, kw in rows:
        L.append(f"| {label} | " + " | ".join(_ci(edge(cut(f, MAIN_GROUP, h, **kw), base="1")) for h in HORIZONS) + " |")
    return "\n".join(L) + "\n"


def symbols(cache_dir: str) -> list[str]:
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(cache_dir).glob("*_1D.csv"))]
    return [s for s in syms if s not in INDEX_SYMBOLS]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Kiểm chứng điểm hỗ trợ trên lịch sử")
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--holdout-dir", required=True)
    ap.add_argument("--out", default="output/score")
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--checks", type=int, default=1, help="số phiên mỗi mã đối chiếu với code của trang")
    ap.add_argument("--limit", type=int, default=None, help="chỉ chạy N mã đầu của mỗi mẫu (thử script)")
    a = ap.parse_args()
    datasets = [(REAL, a.cache_dir, None, 1, a.checks), (HOLDOUT, a.holdout_dir, None, 1, a.checks)]
    datasets += [(n, a.cache_dir, seed, block, 0) for n, seed, block in STANDARD_PLACEBOS]
    jobs = [(s, folder, data, seed, block, checks) for data, folder, seed, block, checks in datasets for s in symbols(folder)[:a.limit]]
    parts, wrong, checked, seen = [], [], 0, {}
    with ProcessPoolExecutor(a.workers) as ex:
        for data, sym, part, bad, k in ex.map(one, jobs, chunksize=6):
            wrong += bad
            checked += k
            if len(part):
                seen.setdefault(data, set()).add(sym)
                parts.append(part.assign(data=data))
    if wrong:
        print(f"Điểm dựng lại KHÔNG khớp code của trang ở {len(wrong)}/{checked} phiên, dừng:\n" + "\n".join(wrong[:20]))
        return 1
    x = pd.concat(parts, ignore_index=True).groupby(["data", "month", "group", "side", "h"], as_index=False).sum()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    x.to_csv(out / "months.csv", index=False)
    text = report(x, {d: len(seen.get(d, ())) for d in (REAL, HOLDOUT)}, checked)
    (out / "report.md").write_text(text, encoding="utf-8")
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
