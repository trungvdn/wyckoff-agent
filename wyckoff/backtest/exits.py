"""Kiểm thử quy tắc bán (#14): bán ở phiên quy tắc đạt so với giữ tiếp tới cùng mốc thời gian.

Quy tắc chấm bằng đúng `portfolio.evaluate_rule` của trang Danh mục, với dữ liệu tới phiên đang xét (không nhìn trước).
Chỉ gồm quy tắc theo giá (giá vốn, đỉnh, đường trung bình, khối lượng, gap); quy tắc theo cấu trúc Wyckoff dựa vào lớp
đánh giá lại có dùng dữ liệu về sau nên chưa đưa vào.

Quy ước: mua ở giá mở cửa phiên `s` (phiên sau tín hiệu), giá vốn = giá đó. Quy tắc đạt ở đóng cửa phiên `j` thì bán ở
giá mở cửa phiên `j + 1`; không đạt thì giữ tới đóng cửa phiên `s + horizon`. Chi phí khứ hồi trừ cho cả hai nhánh.
Chỉ là mô tả thống kê, không phải khuyến nghị (docs/exit-backtest.md).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from wyckoff.portfolio import Holding, Rule, evaluate_rule, rule_catalog

LOOKBACK = 260   # số phiên trước ngày mua đưa vào view, đủ cho SMA200 và cửa sổ khối lượng
SMA_PERIODS = (50, 200)
HORIZONS = (60, 120)


@dataclass(frozen=True)
class ExitRule:
    name: str
    rule: Rule


def _rule(kind: str, value: float | None = None) -> Rule:
    return Rule(id=0, symbol="", kind=kind, value=value, side="profit" if kind == "profit_pct" else "loss")


# Bộ quy tắc kiểm thử, cố định trước khi chạy (docs/exit-backtest.md)
EXIT_RULES: tuple[ExitRule, ...] = (
    ExitRule("Lỗ quá 5%", _rule("loss_pct", 5)),
    ExitRule("Lỗ quá 8%", _rule("loss_pct", 8)),
    ExitRule("Lỗ quá 10%", _rule("loss_pct", 10)),
    ExitRule("Lãi đạt 10%", _rule("profit_pct", 10)),
    ExitRule("Lãi đạt 20%", _rule("profit_pct", 20)),
    ExitRule("Giảm 7% từ đỉnh", _rule("trailing_pct", 7)),
    ExitRule("Giảm 10% từ đỉnh", _rule("trailing_pct", 10)),
    ExitRule("Giảm 15% từ đỉnh", _rule("trailing_pct", 15)),
    ExitRule("Dưới SMA50", _rule("below_sma_fast", 0)),
    ExitRule("Dưới SMA200", _rule("below_sma_slow", 0)),
    ExitRule("Dưới EMA ngắn", _rule("below_ema_fast", 0)),
    ExitRule("Dưới EMA dài", _rule("below_ema_slow", 0)),
    ExitRule("Phiên giảm khối lượng ≥ 2 lần", _rule("volume_down", 2)),
    ExitRule("Khối lượng lớn nhất là phiên giảm", _rule("max_volume_down")),
    ExitRule("Dưới đáy phiên giảm lớn nhất", _rule("below_max_volume_down_low")),
    ExitRule("Khoảng trống kiệt sức (đã tăng ≥ 20%)", _rule("exhaustion_gap", 20)),
)


def bars_from_frame(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Nến theo dạng view model (`viewmodel.build_view`), đủ các trường mà quy tắc theo giá cần. `df`: đã có chỉ báo."""
    ema_f, ema_s, vr = df["ema_fast"].to_numpy(float), df["ema_slow"].to_numpy(float), df["vol_ratio"].to_numpy(float)
    o, h, lo, c, v = (df[k].to_numpy(float) for k in ("open", "high", "low", "close", "volume"))
    dates = [d.strftime("%Y-%m-%d") for d in df.index]
    nan = np.isnan
    return [{"t": dates[i], "o": o[i], "h": h[i], "l": lo[i], "c": c[i], "v": int(v[i]),
             "vr": None if nan(vr[i]) else float(vr[i]),
             "ema_fast": None if nan(ema_f[i]) else float(ema_f[i]), "ema_slow": None if nan(ema_s[i]) else float(ema_s[i]),
             "rs": None, "rs_sma": None} for i in range(len(df))]


def make_catalog(ema_periods: tuple[int, int]) -> list[dict[str, Any]]:
    return rule_catalog(SMA_PERIODS, ema_periods)


def first_exit(bars: list[dict[str, Any]], s: int, horizon: int, rule: Rule, catalog: list[dict[str, Any]]) -> int | None:
    """Phiên `j` đầu tiên quy tắc đạt khi mua ở mở cửa phiên `s` (s <= j < s + horizon), hoặc None.
    Mỗi phiên chỉ dùng nến tới `j`."""
    holding = Holding("X", 1, bars[s]["o"], bars[s]["t"])
    lo = max(0, s - LOOKBACK)
    for j in range(s, min(s + horizon, len(bars) - 1)):
        if evaluate_rule(rule, holding, {"bars": bars[lo:j + 1]}, None, catalog, SMA_PERIODS)["met"]:
            return j
    return None


def simulate(open_: np.ndarray, close: np.ndarray, s: int, horizon: int, exit_j: int | None, cost_pct: float) -> dict[str, float | bool]:
    """Lợi suất (%) và mức sụt tối đa (%, ≤ 0) của hai nhánh. Cần `s + horizon < len(close)`."""
    entry = open_[s]
    end = s + horizon
    hold_path = close[s:end + 1]
    hold_ret = (close[end] / entry - 1) * 100 - cost_pct
    hold_mdd = min(0.0, (hold_path.min() / entry - 1) * 100)
    if exit_j is None:
        return {"sold": False, "hold_ret": hold_ret, "rule_ret": hold_ret, "hold_mdd": hold_mdd, "rule_mdd": hold_mdd}
    sell = open_[exit_j + 1]
    rule_path_min = min(close[s:exit_j + 1].min(), sell)
    return {"sold": True, "hold_ret": hold_ret, "rule_ret": (sell / entry - 1) * 100 - cost_pct, "hold_mdd": hold_mdd,
            "rule_mdd": min(0.0, (rule_path_min / entry - 1) * 100), "exit_after": exit_j + 1 - s}


def trade_rows(df: pd.DataFrame, bars: list[dict[str, Any]], entries: list[int], catalog: list[dict[str, Any]],
               cost_pct: float, horizons: tuple[int, ...] = HORIZONS, rules: tuple[ExitRule, ...] = EXIT_RULES) -> list[dict[str, Any]]:
    """Một dòng cho mỗi (điểm vào, quy tắc, khung). `entries`: phiên tín hiệu; mua ở mở cửa phiên kế tiếp."""
    o, c = df["open"].to_numpy(float), df["close"].to_numpy(float)
    rows = []
    for e in entries:
        s = e + 1
        valid = [h for h in horizons if s + h < len(c)]
        if not valid:
            continue
        for er in rules:
            # Quét một lần tới khung dài nhất; phiên đạt đầu tiên của khung ngắn là cùng phiên đó nếu nó nằm trong khung
            first = first_exit(bars, s, max(valid), er.rule, catalog)
            for h in valid:
                x = first if first is not None and first < s + h else None
                rows.append({"signal_idx": e, "signal_date": df.index[e], "rule": er.name, "horizon": h,
                             **simulate(o, c, s, h, x, cost_pct)})
    return rows


def bootstrap_mean_ci(x: np.ndarray, n: int, ci: float, seed: int) -> tuple[float, float]:
    """Khoảng tin cậy của trung bình, lấy mẫu lại từng quan sát. Các điểm vào gần nhau chồng lấn nên khoảng này hẹp hơn thực tế."""
    if len(x) < 2:
        return float("nan"), float("nan")
    rng = np.random.default_rng(seed)
    means = x[rng.integers(0, len(x), size=(n, len(x)))].mean(axis=1)
    a = (1 - ci) / 2
    return float(np.quantile(means, a)), float(np.quantile(means, 1 - a))


def summarize(trades: pd.DataFrame, n_boot: int = 2000, ci: float = 0.90, seed: int = 7) -> pd.DataFrame:
    """Một dòng cho mỗi (data, entry, rule, horizon, period); period "tất cả" gộp hai giai đoạn."""
    out = []
    keys = ["data", "entry", "rule", "horizon"]
    for k, g in trades.groupby(keys, sort=False):
        for period, p in [("tất cả", g)] + list(g.groupby("period")):
            sold = p[p["sold"]]
            diff = (p["rule_ret"] - p["hold_ret"]).to_numpy(float)
            lo, hi = bootstrap_mean_ci(diff, n_boot, ci, seed)
            out.append({**dict(zip(keys, k)), "period": period, "n": len(p), "sold_pct": 100 * len(sold) / len(p),
                        "hold_mean": p["hold_ret"].mean(), "hold_median": p["hold_ret"].median(),
                        "rule_mean": p["rule_ret"].mean(), "rule_median": p["rule_ret"].median(),
                        "diff_mean": diff.mean(), "diff_lo": lo, "diff_hi": hi,
                        "hold_mdd": p["hold_mdd"].mean(), "rule_mdd": p["rule_mdd"].mean(),
                        "sold_better_pct": 100 * (sold["rule_ret"] > sold["hold_ret"]).mean() if len(sold) else np.nan,
                        "sold_exit_after_median": sold["exit_after"].median() if len(sold) else np.nan})
    return pd.DataFrame(out)
