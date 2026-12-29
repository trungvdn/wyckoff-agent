"""Chấm mẫu hình LTSR (docs/ltsr-preregistration.md): sau khi xác nhận, giá có hơn một phiên bất kỳ cùng vị trí, cùng đà, cùng năm không.

    python scripts/ltsr_eval.py --snapshot                # chép cache/ sang output/ltsr/cache (một lần, để tái lập được)
    python scripts/ltsr_eval.py --workers 10              # chạy bản chụp: dữ liệu thật và ba bản placebo -> output/ltsr/report.md, signals.csv

Chỉ đọc giá, không gọi mạng. Tín hiệu tính từ phiên hệ thống biết (`detected_idx`), mua ở open phiên sau, trừ chi phí khứ hồi. Tiêu chí,
mẫu và cách đo đã chốt trong bản đăng ký; script không có tham số nào đổi được quy tắc.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import shutil
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for _k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):      # mỗi tiến trình một luồng, tránh tranh CPU
    os.environ.setdefault(_k, "1")

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=RuntimeWarning)

from scripts.h10_eval import MIN_BARS, PERIODS, START, _n, _vn, cell_of, matched, period_of, symbols  # noqa: E402
from wyckoff.backtest.metrics import baseline_returns, bootstrap_mean_ci, forward_metrics, rolling_beta  # noqa: E402
from wyckoff.backtest.placebo import STANDARD_PLACEBOS, placebo_frame  # noqa: E402
from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import load_cache  # noqa: E402
from wyckoff.ltsr import engine as en  # noqa: E402
from wyckoff.ltsr import load_ltsr_config, run_ltsr  # noqa: E402
from wyckoff.ltsr.engine import State  # noqa: E402
from wyckoff.market import align_index  # noqa: E402
from wyckoff.pipeline import analyze  # noqa: E402

INDEXES = ("VNINDEX", "HNXINDEX", "UPCOMINDEX")
REAL, INDEX = "thật", "chỉ số"
MAIN, HOLDOUT = "chính", "kiểm tra chéo"
HORIZONS = (3, 5, 10, 20, 60)
H = 20
POS_WINDOW = 60
GROUPS = {
    "t0": "Chỉ phiên Test", "t1": "Test + bán mạnh", "rejection": "+ từ chối giảm", "retest": "+ kiểm tra lại", "confirmed": "Xác nhận (không phải chữ V)",
    "v": "V-Reversal", "failed": "Thất bại vì giá tiếp tục giảm",
}
SIGNALS = ("confirmed", "v")
# Ngưỡng của bản đăng ký
MIN_MAIN, MIN_HOLDOUT, MIN_EDGE, MIN_PLACEBO_GAP, MIN_HOLDOUT_EDGE = 300, 100, 1.0, 1.0, 0.5


def signals_of(p: en.Pattern) -> list[tuple[str, int]]:
    """(nhóm, phiên hệ thống biết) của một mẫu hình, mỗi nhóm nhiều nhất một lần."""
    out: list[tuple[str, int]] = []
    for group, state in (("t0", State.LOW_VOLUME_TEST), ("t1", State.SELL_OFF), ("rejection", State.REJECTION), ("retest", State.RETEST)):
        if (t := p.reached(state)) is not None:
            out.append((group, t.detected_idx))
    if p.confirmed is not None:
        out.append(("v" if p.confirmation == en.V_REVERSAL else "confirmed", p.confirmed))
    elif p.state == State.FAILED and p.cause in (en.BREAKDOWN, en.FAILED_RETEST):
        out.append(("failed", p.last.detected_idx))
    return out


def measure(e: en.Engine, raw: pd.DataFrame, index: pd.DataFrame | None, cfg) -> tuple[list[dict], list[dict]]:  # noqa: ANN001
    """(tín hiệu, tổng theo ô của phiên đối chứng) của một mã."""
    b, n, bt = e.b, len(raw), cfg.backtest
    al = align_index(raw, index) if index is not None else None
    beta = rolling_beta(raw, al, bt.beta_window, bt.beta_min_periods) if al is not None else None
    low, high = raw["low"].rolling(POS_WINDOW).min().to_numpy(), raw["high"].rolling(POS_WINDOW).max().to_numpy()
    atr = np.where(b.atr > 0, b.atr, np.nan)
    pos = (b.c - low) / np.where(high > low, high - low, np.nan)
    drift = (b.c - np.r_[np.full(min(20, n), np.nan), b.c[:-20]][:n]) / atr
    cell = cell_of(pos, drift, raw.index.year.to_numpy())
    fresh = np.asarray(raw.index >= START)
    key = "bexcess" if al is not None else "ret"
    base = baseline_returns(raw, al, (H,), bt.cost_pct, beta=beta)[f"{key}_{H}"].to_numpy(dtype=float).copy()
    base[~np.isfinite(base) | ~b.usable | ~np.r_[b.usable[1:], False]] = np.nan       # phiên vào lệnh phải có khớp lệnh

    rows: list[dict] = []
    for p in e.patterns:
        low1 = b.l[p.t1] if p.t1 is not None else np.nan
        facts = {"pid": p.pid, "undercut": p.undercut, "vol_ma": p.t1_info.get("vol_ratio", np.nan), "vol_t0": p.t1_info.get("vol_t0", np.nan), "trend": p.trend,
                 "speed": p.rejection - p.t1 if p.rejection is not None else np.nan, "retested": p.retest is not None, "state": p.state.value, "cause": p.cause,
                 "to_confirm": p.confirmed - p.t1 if p.confirmed is not None else np.nan}
        if p.undercut:
            facts["reclaimed"] = float((b.c[p.t1 + 1:p.t1 + 1 + H] >= p.t1_info["lost_level"]).any()) if p.t1 + H < n else np.nan
        for group, t in signals_of(p):
            if not fresh[t] or t + 1 >= n or not b.usable[t + 1]:
                continue
            f = forward_metrics(raw, al, t, HORIZONS, bt.cost_pct, beta=float(beta.iloc[t]) if beta is not None else None)
            after = b.c[t + 1:t + 1 + H]
            score = next((x.score for x in p.history if x.detected_idx == t and x.state in (State.CONFIRMED, State.SELL_OFF)), np.nan)
            rows.append({**facts, "group": group, "date": raw.index[t], "cell": int(cell[t]), "y": f[f"{key}_{H}"], "value20": b.value20[t], "score": score,
                         "lost": float((after < low1).any()) if len(after) == H and p.t1 is not None else np.nan, "untradable": bool(f["untradable"]),
                         **{f"{k}_{h}": f[f"{k}_{h}"] for h in HORIZONS for k in ("ret", "excess")}, "mfe": f[f"mfe_{H}"], "mae": f[f"mae_{H}"]})
    taken = {p.confirmed for p in e.patterns if p.confirmed is not None}
    t = np.array([i for i in range(e.cfg.min_bars - 1, n) if fresh[i] and i not in taken and b.usable[i]], dtype=int)
    if not len(t):
        return rows, []
    demand = np.array([all(c.met for c in e._demand(i)) for i in t])
    parts = []
    for kind, sel in (("all", np.ones(len(t), dtype=bool)), ("demand", demand)):
        g = pd.DataFrame({"cell": cell[t][sel], "y": base[t][sel]})
        g = g[g["cell"] >= 0].groupby("cell")["y"].agg(n_y="count", s_y="sum").reset_index()
        parts.append(g.assign(kind=kind))
    return rows, pd.concat(parts, ignore_index=True).to_dict("records")


def read(df: pd.DataFrame, cfg):  # noqa: ANN001, ANN201
    """Pipeline bỏ lớp đánh giá lại: LTSR chỉ đọc nến, swing, range và SC nên kết quả không đổi, chạy nhanh hơn khoảng một phần ba."""
    from unittest.mock import patch

    with patch("wyckoff.pipeline.build_revision", lambda *_: None):
        return analyze(df, cfg)


def one(job: tuple[str, str, str, int | None, int]) -> tuple[list[dict], list[dict]]:
    sym, cache_dir, data, seed, block = job
    logging.disable(logging.WARNING)
    df = load_cache(Path(cache_dir) / f"{sym}_1D.csv")
    if df is None or len(df) < MIN_BARS:
        return [], []
    if seed is not None:
        df = placebo_frame(df, sym, seed, block)
    cfg = load_config(str(ROOT / "config" / "v3.yaml"))
    res = read(df, cfg)
    raw = res.df[["open", "high", "low", "close", "volume"]]
    rows, ctrl = measure(run_ltsr(res, load_ltsr_config()), raw, None if data == INDEX else load_cache(Path(cache_dir) / "VNINDEX_1D.csv"), cfg)
    tag = {"sym": sym, "data": data}
    return [{**tag, **x} for x in rows], [{**tag, **x} for x in ctrl]


def grade(main: dict, periods: dict[str, dict], placebos: dict[str, dict], holdout: dict) -> dict:
    """Năm tiêu chí của bản đăng ký; thiếu số đo thì trượt."""
    gaps = [main["D"] - p["D"] for p in placebos.values()]
    gap = float(min(gaps)) if gaps and not np.any(np.isnan(gaps)) else np.nan
    ok = {
        "ok1": bool(main["n"] >= MIN_MAIN and holdout["n"] >= MIN_HOLDOUT),
        "ok2": bool(main["D"] >= MIN_EDGE and main["lo"] > 0),
        "ok3": bool(len(placebos) == len(STANDARD_PLACEBOS) and gap >= MIN_PLACEBO_GAP),
        "ok4": bool(all(periods[p]["D"] > 0 for p in PERIODS)),
        "ok5": bool(holdout["D"] >= MIN_HOLDOUT_EDGE),
    }
    return {**ok, "gap": gap, "accepted": all(ok.values())}


def _pp(x: dict) -> str:
    return f"{_vn(x['D'], 2, True)} [{_vn(x['lo'], 2, True)}; {_vn(x['hi'], 2, True)}]"


def _pct(x: pd.Series) -> str:
    return _vn(100 * x.mean()) if x.notna().any() else "–"


def splits(s: pd.DataFrame) -> list[tuple[str, str, pd.Series]]:
    """(nhóm so sánh, nhãn, mặt nạ) trên các tín hiệu xác nhận."""
    v = s["value20"]
    return [
        ("Hỗ trợ", "xuyên", s["undercut"].astype(bool)), ("Hỗ trợ", "không xuyên", ~s["undercut"].astype(bool)),
        ("KL bán mạnh / TB20", "từ 1", s["vol_ma"] >= 1), ("KL bán mạnh / TB20", "dưới 1", s["vol_ma"] < 1),
        ("KL bán mạnh / Test", "1,3–2", s["vol_t0"] < 2), ("KL bán mạnh / Test", "2–3", (s["vol_t0"] >= 2) & (s["vol_t0"] < 3)), ("KL bán mạnh / Test", "từ 3", s["vol_t0"] >= 3),
        ("Từ chối giảm", "tối đa 2 phiên", s["speed"] <= 2), ("Từ chối giảm", "từ 3 phiên", s["speed"] > 2),
        ("Kiểm tra lại", "có", s["retested"].astype(bool)), ("Kiểm tra lại", "không", ~s["retested"].astype(bool)),
        ("Xu hướng lúc Test", "giảm", s["trend"] == "down"), ("Xu hướng lúc Test", "đi ngang", s["trend"] == "side"), ("Xu hướng lúc Test", "tăng", s["trend"] == "up"),
        ("GTGD trung bình 20 phiên", "dưới 5 tỷ", v < 5), ("GTGD trung bình 20 phiên", "5–50 tỷ", (v >= 5) & (v < 50)), ("GTGD trung bình 20 phiên", "từ 50 tỷ", v >= 50),
        ("Điểm chất lượng lúc xác nhận", "dưới 60", s["score"] < 60), ("Điểm chất lượng lúc xác nhận", "60–74", (s["score"] >= 60) & (s["score"] < 75)),
        ("Điểm chất lượng lúc xác nhận", "từ 75", s["score"] >= 75),
    ]


def report(ev: pd.DataFrame, ctrl: pd.DataFrame, main_syms: set[str], version: str) -> tuple[str, dict]:
    names = [n for n, _, _ in STANDARD_PLACEBOS]
    is_main_e, is_main_c = ev["sym"].isin(main_syms), ctrl["sym"].isin(main_syms)
    c_all, c_dem = ctrl["kind"] == "all", ctrl["kind"] == "demand"
    sig = ev["group"].isin(SIGNALS)
    real_e, real_c = ev["data"] == REAL, ctrl["data"] == REAL
    e, c = ev[real_e & is_main_e & sig], ctrl[real_c & is_main_c & c_all]
    main = matched(e, c)
    per = {p: matched(e[period_of(e["cell"]) == p], c) for p in PERIODS}
    plc = {n: matched(ev[(ev["data"] == n) & is_main_e & sig], ctrl[(ctrl["data"] == n) & is_main_c & c_all]) for n in names}
    hold = matched(ev[real_e & ~is_main_e & sig], ctrl[real_c & ~is_main_c & c_all])
    g = grade(main, per, plc, hold)

    def mark(ok: bool, text: str) -> str:
        return f"Đạt: {text}" if ok else f"**Trượt: {text}**"

    syms = {k: ctrl.loc[real_c & (is_main_c if k == MAIN else ~is_main_c), "sym"].nunique() for k in (MAIN, HOLDOUT)}
    L = [f"Mẫu chính {syms[MAIN]} mã, mẫu kiểm tra chéo {syms[HOLDOUT]} mã, tín hiệu xác nhận từ {START:%d/%m/%Y}, ngưỡng LTSR `{version}`. "
         f"`D` là chênh lệch lợi suất {H} phiên so với phiên cùng ô (điểm %), trong ngoặc là khoảng tin cậy 90%.", "",
         "| Tiêu chí | Kết quả |", "|---|---|",
         f"| 1. Từ {MIN_MAIN} và {MIN_HOLDOUT} tín hiệu | {mark(g['ok1'], _n(main['n']) + ' và ' + _n(hold['n']))} |",
         f"| 2. Mẫu chính `D` ≥ +{_vn(MIN_EDGE)}, cận dưới > 0 | {mark(g['ok2'], _pp(main))} |",
         f"| 3. Hơn từng bản placebo ≥ {_vn(MIN_PLACEBO_GAP)} điểm % | {mark(g['ok3'], 'cách bản gần nhất ' + _vn(g['gap'], 2, True))} |",
         f"| 4. `D` > 0 ở cả hai giai đoạn | {mark(g['ok4'], '; '.join(p + ': ' + _vn(per[p]['D'], 2, True) for p in PERIODS))} |",
         f"| 5. Mẫu kiểm tra chéo `D` ≥ +{_vn(MIN_HOLDOUT_EDGE)} | {mark(g['ok5'], _pp(hold))} |",
         f"| Kết luận | {'CHẤP NHẬN' if g['accepted'] else '**KHÔNG CHẤP NHẬN**'} |", "",
         "### Placebo", "", "| Dữ liệu | Tín hiệu ghép được | Lợi suất tín hiệu / đối chứng (%) | `D` 20 phiên |", "|---|---|---|---|"]
    for n, x in [("thật", main), *plc.items(), ("thật, kiểm tra chéo", hold)]:
        L.append(f"| {n} | {_n(x['n'])} | {_vn(x['mean'], 2, True)} / {_vn(x['ctrl'], 2, True)} | {_pp(x)} |")

    real, allc = ev[real_e], ctrl[real_c & c_all]
    L += ["", "### Bảy nhóm (dữ liệu thật, cả hai mẫu, để tham khảo)", "",
          "| Nhóm | Số mẫu | " + " | ".join(f"{h} phiên: TB / trung vị / % dương" for h in HORIZONS) + " |", "|---|---|" + "---|" * len(HORIZONS)]
    for k, label in GROUPS.items():
        s = real[real["group"] == k]
        cells = [f"{_vn(s[f'ret_{h}'].mean(), 2, True)} / {_vn(s[f'ret_{h}'].median(), 2, True)} / {_pct((s[f'ret_{h}'] > 0).where(s[f'ret_{h}'].notna()))}" for h in HORIZONS]
        L.append(f"| {label} | {_n(len(s))} | " + " | ".join(cells) + " |")
    L += ["", "| Nhóm | TB 20 phiên, khoảng tin cậy 90% | Vượt VN-Index 20 phiên | MFE / MAE 20 phiên | Đóng cửa dưới đáy bán mạnh trong 20 phiên (%) | Mở cửa giá trần (%) | `D` 20 phiên |",
          "|---|---|---|---|---|---|---|"]
    for k, label in GROUPS.items():
        s = real[real["group"] == k]
        lo, hi = bootstrap_mean_ci(s[f"ret_{H}"].to_numpy(dtype=float))
        L.append(f"| {label} | {_vn(s[f'ret_{H}'].mean(), 2, True)} [{_vn(lo, 2, True)}; {_vn(hi, 2, True)}] | {_vn(s[f'excess_{H}'].mean(), 2, True)} | "
                 f"{_vn(s['mfe'].mean(), 1, True)} / {_vn(s['mae'].mean(), 1, True)} | {_pct(s['lost'])} | {_pct(s['untradable'].astype(float))} | {_pp(matched(s, allc))} |")

    t1, conf = real[real["group"] == "t1"], real[real["group"].isin(SIGNALS)]
    under = t1[t1["undercut"].astype(bool)]
    after_fail = conf["state"] == State.FAILED.value
    L += ["", "### Diễn biến sau phiên bán mạnh", "",
          f"- {_n(len(t1))} phiên bán mạnh: {_pct(t1['to_confirm'].notna().astype(float))}% được xác nhận, trung bình {_vn(t1['to_confirm'].mean())} phiên (trung vị {_vn(t1['to_confirm'].median(), 0)}); "
          f"{_pct((t1['to_confirm'].isna() & (t1['state'] == State.FAILED.value)).astype(float))}% thất bại trước khi xác nhận.",
          f"- Xuyên hỗ trợ: {_n(len(under))} lần, {_pct(under['reclaimed'])}% đóng cửa lại trên hỗ trợ trong {H} phiên.",
          f"- Sau xác nhận, {_pct(after_fail.astype(float))}% rơi dưới mức vô hiệu trong 20 phiên."]
    dem = matched(conf, ctrl[real_c & c_dem])
    L += ["", "### So sánh trong nhóm xác nhận", "",
          f"So với phiên cầu cùng ô mà không có mẫu hình: `D` {_pp(dem)}, {_n(dem['n'])} tín hiệu.", "",
          "| So sánh | Nhóm | Số mẫu | % dương 20 phiên | `D` 20 phiên |", "|---|---|---|---|---|"]
    for name, label, sel in splits(conf):
        s = conf[sel]
        L.append(f"| {name} | {label} | {_n(len(s))} | {_pct((s[f'ret_{H}'] > 0).where(s[f'ret_{H}'].notna()))} | {_pp(matched(s, allc))} |")
    ix = ev[(ev["data"] == INDEX) & sig]
    L += ["", "### Chỉ số", "", "| Chỉ số | Xác nhận | Lợi suất 20 phiên TB (%) | % dương |", "|---|---|---|---|"]
    for s_, x in ix.groupby("sym"):
        L.append(f"| {s_} | {_n(len(x))} | {_vn(x[f'ret_{H}'].mean(), 2, True)} | {_pct((x[f'ret_{H}'] > 0).where(x[f'ret_{H}'].notna()))} |")
    whole = matched(conf, allc)
    ok20 = conf[f"ret_{H}"].dropna()
    summary = {"version": version, "sessions": H, "signals": int(len(ok20)), "up_pct": round(float((ok20 > 0).mean() * 100), 1), "mean_pct": round(float(ok20.mean()), 2),
               "edge": round(whole["D"], 2), "edge_low": round(whole["lo"], 2), "edge_high": round(whole["hi"], 2), "accepted": g["accepted"]}
    return "\n".join(L) + "\n", summary


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Chấm mẫu hình LTSR")
    ap.add_argument("--snapshot", action="store_true", help="chép cache/ sang --cache-dir rồi dừng")
    ap.add_argument("--cache-dir", default="output/ltsr/cache")
    ap.add_argument("--main-dir", default="output/h8/cache", help="mã trong thư mục này là mẫu chính")
    ap.add_argument("--out", default="output/ltsr")
    ap.add_argument("--workers", type=int, default=10)
    a = ap.parse_args()
    if a.snapshot:
        if Path(a.cache_dir).exists():
            sys.exit(f"{a.cache_dir} đã có, không ghi đè bản chụp.")
        Path(a.cache_dir).mkdir(parents=True)
        for f in Path("cache").glob("*_1D.csv"):
            shutil.copy2(f, a.cache_dir)
        return
    syms = symbols(a.cache_dir)
    datasets = [(REAL, None, 1), *STANDARD_PLACEBOS]
    jobs = [(s, a.cache_dir, data, seed, block) for data, seed, block in datasets for s in syms] + [(s, a.cache_dir, INDEX, None, 1) for s in INDEXES]
    events: list[dict] = []
    ctrl: list[dict] = []
    with ProcessPoolExecutor(a.workers) as ex:
        for e, c in ex.map(one, jobs, chunksize=8):
            events += e
            ctrl += c
    ev, ct = pd.DataFrame(events), pd.DataFrame(ctrl)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    ev.to_csv(out / "signals.csv", index=False)
    text, summary = report(ev, ct, set(symbols(a.main_dir)), load_ltsr_config().version)
    (out / "report.md").write_text(text, encoding="utf-8")
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
