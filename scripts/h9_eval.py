"""Chấm giả thuyết H9 (docs/h9-preregistration.md): bộ phát hiện range có phân biệt được dữ liệu thật với dữ liệu xáo trộn không.

    python scripts/h9_eval.py --cache-dir output/h8/cache --out output/h9

Chạy toàn bộ pipeline cho từng mã trên dữ liệu thật và ba bản placebo chuẩn (`wyckoff.backtest.placebo.STANDARD_PLACEBOS`),
với bộ phát hiện hiện tại (đối chứng), H9a và H9b. Tiêu chí, mẫu và cách đo đã chốt trong bản đăng ký; script không có tham số nào
đổi được quy tắc. `--reference-v3` chạy thêm cùng các biến thể trên `config/v3.yaml` (chỉ tham khảo, không chấm).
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

from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame  # noqa: E402
from wyckoff.config import Config, load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402

INDEX_SYMBOLS = {"VNINDEX", "VNSMALLCAP", "VNMIDCAP", "VN30", "HNXINDEX", "UPCOMINDEX", "VNSML", "VNMID"}
MIN_BARS = 300
START = pd.Timestamp("2018-01-01")
SPLIT = pd.Timestamp("2023-01-01")
BACK_BARS = 30
REAL = "thật"
VARIANTS = ("hiện tại", "H9a", "H9b")
BLOCK_PLACEBO = STANDARD_PLACEBOS[2][0]
# Ngưỡng của bản đăng ký
MIN_RANGES, MIN_RATIO, MAX_BACK, MIN_GAP = 1500, 1.5, 50.0, 5.0


def variant_config(variant: str, base: str) -> Config:
    """Cấu hình của một biến thể. `base` "default": Config(); "v3": config/v3.yaml cộng các khóa `ranges` của biến thể."""
    cfg = Config() if variant == "hiện tại" else load_config(str(ROOT / "config" / f"{variant.lower()}.yaml"))
    if base == "default":
        return cfg
    v3 = load_config(str(ROOT / "config" / "v3.yaml"))
    r = cfg.ranges
    # boundary="pivot": v3 lúc chạy H9 (10/11/2026), trước khi #52 đổi sang biên cấu trúc, để kết quả tái lập được
    return replace(v3, ranges=replace(v3.ranges, boundary="pivot", min_bars=r.min_bars, min_boundary_touches=r.min_boundary_touches,
                                      touch_tolerance_atr=r.touch_tolerance_atr, contraction_lookback=r.contraction_lookback,
                                      contraction_max_atr_ratio=r.contraction_max_atr_ratio))


def range_rows(res, horizon: tuple[int, ...] = (20, 60)) -> list[dict]:  # noqa: ANN001
    close = res.df["close"].to_numpy(dtype=float)
    rows = []
    for r in res.ranges:
        if r.confirmed_date < START:
            continue
        x = r.end_confirmed_idx
        row = {"ended": x is not None, "period": "2018–2022" if r.confirmed_date < SPLIT else "2023–nay",
               "bars": (x if x is not None else r.end_idx) - r.start_idx, "height_atr": r.height / r.atr_at_confirm,
               "exit": r.exit_direction, "year": r.confirmed_date.year}
        if x is not None:
            after = close[x + 1:x + 1 + BACK_BARS]
            row["back"] = bool(len(after) and ((after <= r.resistance) & (after >= r.support)).any())
            for h in horizon:
                row[f"ret{h}"] = float(close[x + h] / close[x] - 1) if x + h < len(close) else np.nan
        rows.append(row)
    return rows


def one(job: tuple[str, str, str, str, int | None, int, str]) -> list[dict]:
    sym, cache_dir, base, data, seed, block, variant = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return []
    if seed is not None:
        df = placebo_frame(df, sym, seed, block)
    rows = range_rows(analyze(df, variant_config(variant, base)))
    tag = {"sym": sym, "base": base, "data": data, "variant": variant}
    return [{**tag, "marker": True}] + [{**tag, "marker": False, **r} for r in rows]


def _vn(x: float, digits: int = 1) -> str:
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return "–"
    if isinstance(x, float) and np.isinf(x):
        return "vô hạn"
    return f"{x:,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _n(x: int) -> str:
    return f"{int(x):,}".replace(",", ".")


def summarize(df: pd.DataFrame) -> pd.DataFrame:
    """Một dòng cho mỗi (base, variant, data, period); period "tất cả" gộp hai giai đoạn."""
    rng = df[~df["marker"]]
    out = []
    for (base, variant, data), g in rng.groupby(["base", "variant", "data"]):
        for period, p in [("tất cả", g)] + list(g.groupby("period")):
            e = p[p["ended"]]
            out.append({"base": base, "variant": variant, "data": data, "period": period, "ranges": len(p), "ended": len(e),
                        "back_pct": 100 * e["back"].mean() if len(e) else np.nan, "bars_median": e["bars"].median() if len(e) else np.nan,
                        "height_median": e["height_atr"].median() if len(e) else np.nan,
                        "up_pct": 100 * (e["exit"] == "up").mean() if len(e) else np.nan,
                        "back_up_pct": 100 * e.loc[e["exit"] == "up", "back"].mean() if (e["exit"] == "up").any() else np.nan,
                        "back_down_pct": 100 * e.loc[e["exit"] == "down", "back"].mean() if (e["exit"] == "down").any() else np.nan,
                        "ret20_up": 100 * e.loc[e["exit"] == "up", "ret20"].mean(), "ret20_down": 100 * e.loc[e["exit"] == "down", "ret20"].mean(),
                        "ret60_up": 100 * e.loc[e["exit"] == "up", "ret60"].mean(), "ret60_down": 100 * e.loc[e["exit"] == "down", "ret60"].mean(),
                        "symbols_with_range": p["sym"].nunique()})
    return pd.DataFrame(out)


def grade(s: pd.DataFrame, variant: str, base: str = "default") -> dict:
    """Năm tiêu chí của bản đăng ký cho một biến thể. Trả về giá trị đo và đạt / trượt."""
    v = s[(s["base"] == base) & (s["variant"] == variant)]
    placebos = [name for name, _, _ in STANDARD_PLACEBOS]

    def cell(data: str, period: str, col: str) -> float:
        x = v[(v["data"] == data) & (v["period"] == period)]
        return float(x[col].iloc[0]) if len(x) else (0.0 if col in ("ended", "ranges") else np.nan)

    def crit2(period: str, names: list[str]) -> tuple[float, bool]:
        mean = float(np.mean([cell(p, period, "ended") for p in names]))
        real = cell(REAL, period, "ended")
        if mean > 0:
            ratio = real / mean
        else:                       # placebo không có range nào: vô hạn nếu dữ liệu thật có range, không xác định nếu cũng không có
            ratio = float("inf") if real > 0 else float("nan")
        return ratio, bool(ratio >= MIN_RATIO)

    def crit3(period: str, names: list[str]) -> tuple[float, float, bool]:
        real = cell(REAL, period, "back_pct")
        gaps = [cell(p, period, "back_pct") - real for p in names]
        gap = float(np.nanmin(gaps)) if not np.all(np.isnan(gaps)) else np.nan
        return real, gap, bool(not np.isnan(real) and real <= MAX_BACK and not np.isnan(gap) and gap >= MIN_GAP and not np.any(np.isnan(gaps)))

    n = int(cell(REAL, "tất cả", "ended"))
    r2, ok2 = crit2("tất cả", placebos)
    b3, g3, ok3 = crit3("tất cả", placebos)
    periods = {p: (crit2(p, placebos), crit3(p, placebos)) for p in ("2018–2022", "2023–nay")}
    ok4 = all(c2[1] and c3[2] for c2, c3 in periods.values())
    r5, ok5a = crit2("tất cả", [BLOCK_PLACEBO])
    b5, g5, ok5b = crit3("tất cả", [BLOCK_PLACEBO])
    return {"variant": variant, "n": n, "ok1": n >= MIN_RANGES, "ratio": r2, "ok2": ok2, "back": b3, "gap": g3, "ok3": ok3,
            "periods": periods, "ok4": ok4, "ratio_block": r5, "gap_block": g5, "ok5": ok5a and ok5b,
            "accepted": bool(n >= MIN_RANGES and ok2 and ok3 and ok4 and ok5a and ok5b)}


def report(df: pd.DataFrame, s: pd.DataFrame, n_syms: int, bases: list[str]) -> str:
    def mark(ok: bool, text: str) -> str:
        return f"Đạt: {text}" if ok else f"**Trượt: {text}**"

    g = {v: grade(s, v) for v in ("H9a", "H9b")}
    L = [f"Mẫu {n_syms} mã, range xác nhận từ {START:%d/%m/%Y}, `Config()` mặc định, placebo: " + "; ".join(n for n, _, _ in STANDARD_PLACEBOS) + ".", "",
         "| Tiêu chí | H9a | H9b |", "|---|---|---|"]
    rows = [
        (f"1. ≥ {_n(MIN_RANGES)} range đã kết thúc", lambda x: mark(x["ok1"], _n(x["n"]))),
        (f"2. Số range thật ≥ {_vn(MIN_RATIO)} lần trung bình placebo", lambda x: mark(x["ok2"], f"{_vn(x['ratio'], 2)} lần")),
        (f"3. Quay lại biên cũ ≤ {_vn(MAX_BACK, 0)}% và thấp hơn từng placebo ≥ {_vn(MIN_GAP, 0)} điểm %",
         lambda x: mark(x["ok3"], f"{_vn(x['back'])}%, cách placebo gần nhất {_vn(x['gap'])} điểm")),
        ("4. Tiêu chí 2 và 3 ở cả hai giai đoạn", lambda x: mark(x["ok4"], "; ".join(
            f"{p}: {_vn(c2[0], 2)} lần, {_vn(c3[0])}%, cách {_vn(c3[1])}" for p, (c2, c3) in x["periods"].items()))),
        ("5. Tiêu chí 2 và 3 so với placebo xáo khối 20 phiên", lambda x: mark(x["ok5"], f"{_vn(x['ratio_block'], 2)} lần, cách {_vn(x['gap_block'])} điểm")),
        ("Kết luận", lambda x: "CHẤP NHẬN" if x["accepted"] else "**KHÔNG CHẤP NHẬN**"),
    ]
    L += [f"| {name} | {fn(g['H9a'])} | {fn(g['H9b'])} |" for name, fn in rows]
    for base in bases:
        L += ["", f"### Tham khảo, {'`Config()` mặc định' if base == 'default' else '`config/v3.yaml` cộng quy tắc của biến thể'} (không dùng để chấm)", "",
              "| Biến thể | Dữ liệu | Range đã kết thúc | Số mã có range | Quay lại biên cũ (%) | Sau thoát lên / xuống (%) | Thoát lên (%) | Độ dài trung vị | Chiều cao trung vị (ATR) | Lợi suất 20 phiên sau thoát lên / xuống (%) | Lợi suất 60 phiên sau thoát lên / xuống (%) |",
              "|---|---|---|---|---|---|---|---|---|---|---|"]
        t = s[(s["base"] == base) & (s["period"] == "tất cả")]
        for variant in VARIANTS:
            for data in [REAL] + [n for n, _, _ in STANDARD_PLACEBOS]:
                x = t[(t["variant"] == variant) & (t["data"] == data)]
                if x.empty:
                    L.append(f"| {variant} | {data} | 0 | 0 | – | – | – | – | – | – | – |")
                    continue
                x = x.iloc[0]
                L.append(f"| {variant} | {data} | {_n(x['ended'])} | {_n(x['symbols_with_range'])} | {_vn(x['back_pct'])} | {_vn(x['back_up_pct'])} / {_vn(x['back_down_pct'])} | "
                         f"{_vn(x['up_pct'])} | {_vn(x['bars_median'], 0)} | {_vn(x['height_median'], 2)} | "
                         f"{_vn(x['ret20_up'])} / {_vn(x['ret20_down'])} | {_vn(x['ret60_up'])} / {_vn(x['ret60_down'])} |")
    return "\n".join(L) + "\n"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Chấm giả thuyết H9")
    ap.add_argument("--cache-dir", required=True)
    ap.add_argument("--out", default="output/h9")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--reference-v3", action="store_true", help="chạy thêm trên config/v3.yaml (tham khảo)")
    ap.add_argument("--limit", type=int, default=None, help="chỉ chạy N mã đầu để thử script; kết quả không dùng để chấm")
    a = ap.parse_args()
    syms = [f.stem.replace("_1D", "") for f in sorted(Path(a.cache_dir).glob("*_1D.csv"))]
    syms = [x for x in syms if x not in INDEX_SYMBOLS][:a.limit]
    bases = ["default"] + (["v3"] if a.reference_v3 else [])
    datasets: list[tuple[str, int | None, int]] = [(REAL, None, 1)] + [(name, seed, block) for name, seed, block in STANDARD_PLACEBOS]
    jobs = [(x, a.cache_dir, base, data, seed, block, variant)
            for base in bases for data, seed, block in datasets for variant in VARIANTS for x in syms]
    rows: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(one, jobs, chunksize=4):
            rows += r
    df = pd.DataFrame(rows)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    df[~df["marker"]].drop(columns=["marker"]).to_csv(out / "ranges.csv", index=False)
    s = summarize(df)
    s.to_csv(out / "summary.csv", index=False)
    n_syms = df.loc[(df["data"] == REAL) & (df["base"] == "default") & (df["variant"] == "hiện tại"), "sym"].nunique()
    text = report(df, s, n_syms, bases)
    (out / "report.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
