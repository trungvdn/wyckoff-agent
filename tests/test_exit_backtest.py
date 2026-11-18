"""Kiểm thử quy tắc bán (#14): wyckoff/backtest/exits.py và scripts/exit_eval.py."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from wyckoff.backtest.exits import EXIT_RULES, bars_from_frame, first_exit, make_catalog, simulate, summarize, trade_rows
from wyckoff.config import Config
from wyckoff.data.cache import save_cache
from wyckoff.indicators.core import add_indicators
from wyckoff.portfolio import Rule
from wyckoff.synthetic import make_wyckoff_accumulation

ROOT = Path(__file__).resolve().parents[1]
CATALOG = make_catalog((9, 21))


def _frame(closes: list[float], opens: list[float] | None = None) -> pd.DataFrame:
    c = np.array(closes, dtype=float)
    o = c if opens is None else np.array(opens, dtype=float)
    idx = pd.bdate_range("2020-01-01", periods=len(c))
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) * 1.01, "low": np.minimum(o, c) * 0.99, "close": c,
                         "volume": np.full(len(c), 1000.0)}, index=idx)


def _bars(df: pd.DataFrame) -> list[dict]:
    return bars_from_frame(add_indicators(df, Config().indicators))


def test_simulate_tinh_loi_suat_hai_nhanh():
    o = np.array([10, 10, 9, 8.5, 9, 10], dtype=float)
    c = np.array([10, 9.4, 8.6, 9, 9.5, 11], dtype=float)
    out = simulate(o, c, s=1, horizon=4, exit_j=2, cost_pct=0.5)   # mua mở cửa phiên 1 (10), bán mở cửa phiên 3 (8,5)
    assert out["sold"] and out["rule_ret"] == pytest.approx(-15.5)
    assert out["hold_ret"] == pytest.approx((11 / 10 - 1) * 100 - 0.5)
    assert out["rule_mdd"] == pytest.approx(-15.0) and out["hold_mdd"] == pytest.approx(-14.0 - 1.0 + 1.0)
    held = simulate(o, c, s=1, horizon=4, exit_j=None, cost_pct=0.5)
    assert not held["sold"] and held["rule_ret"] == held["hold_ret"]


def test_loss_pct_dat_o_phien_dong_cua_thung_nguong_va_ban_o_mo_cua_ke_tiep():
    closes = [10] * 5 + [9.9, 9.7, 9.4, 9.6, 9.8] + [10] * 10
    df = _frame(closes)
    bars = _bars(df)
    s = 5   # mua mở cửa phiên 5 (giá 9,9: mở = đóng trong dữ liệu thử)
    j = first_exit(bars, s, 10, Rule(0, "", "loss_pct", 5), CATALOG)
    assert j == 7                      # 9,4 ≤ 9,9 × 0,95
    trades = trade_rows(df, bars, [s - 1], CATALOG, 0.3, horizons=(10,), rules=tuple(r for r in EXIT_RULES if r.name == "Lỗ quá 5%"))
    t = trades[0]
    assert t["sold"] and t["rule_ret"] == pytest.approx((df["open"].iloc[8] / df["open"].iloc[5] - 1) * 100 - 0.3)


def test_quy_tac_chi_dung_du_lieu_toi_phien_dang_xet():
    """Đổi toàn bộ nến sau phiên đạt không làm đổi phiên đạt (không nhìn trước)."""
    closes = [10] * 5 + [9.9, 9.7, 9.4, 9.6, 9.8] + [10] * 20
    bars = _bars(_frame(closes))
    rule = Rule(0, "", "loss_pct", 5)
    j = first_exit(bars, 5, 20, rule, CATALOG)
    future = [dict(b, c=b["c"] * 5, o=b["o"] * 5, h=b["h"] * 5, l=b["l"] * 5) if i > j else b for i, b in enumerate(bars)]
    assert first_exit(future, 5, 20, rule, CATALOG) == j
    assert first_exit(bars[:j + 2], 5, 20, rule, CATALOG) == j      # cắt ngay sau phiên bán


def test_khung_ngan_chi_ban_khi_phien_dat_nam_trong_khung():
    closes = [10] * 5 + [10.5] * 20 + [9] * 5 + [9] * 40
    df = _frame(closes)
    bars = _bars(df)
    rules = tuple(r for r in EXIT_RULES if r.name == "Giảm 10% từ đỉnh")
    rows = trade_rows(df, bars, [4], CATALOG, 0.0, horizons=(10, 40), rules=rules)
    by_h = {r["horizon"]: r for r in rows}
    assert not by_h[10]["sold"] and by_h[40]["sold"]


def test_summarize_chenh_va_ty_le_ban():
    rows = []
    for k in range(40):
        sold = k % 2 == 0
        rows.append({"data": "thật", "entry": "X", "rule": "R", "horizon": 60, "period": "2018–2022", "sold": sold,
                     "hold_ret": 5.0, "rule_ret": 2.0 if sold else 5.0, "hold_mdd": -10.0, "rule_mdd": -3.0 if sold else -10.0,
                     **({"exit_after": 4} if sold else {})})
    s = summarize(pd.DataFrame(rows), n_boot=200)
    all_ = s[s["period"] == "tất cả"].iloc[0]
    assert all_["n"] == 40 and all_["sold_pct"] == pytest.approx(50)
    assert all_["diff_mean"] == pytest.approx(-1.5) and all_["sold_better_pct"] == 0
    assert all_["diff_lo"] <= all_["diff_mean"] <= all_["diff_hi"]


@pytest.fixture(scope="module")
def script():
    spec = importlib.util.spec_from_file_location("exit_eval", ROOT / "scripts" / "exit_eval.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_script_chay_tren_file_cache_that_va_placebo(script, tmp_path):
    df = pd.concat([make_wyckoff_accumulation(start="2018-06-01"), make_wyckoff_accumulation(start="2019-06-01")])
    df = df[~df.index.duplicated()].sort_index()
    save_cache(df, tmp_path / "DEMO_1D.csv")
    real = script.one(("DEMO", str(tmp_path), script.REAL, None, 1, 0, 6))
    assert real and {script.ALL_EVENTS, script.RANDOM} <= {r["entry"] for r in real}
    fake = script.one(("DEMO", str(tmp_path), "xáo", 1, 1, 5, None))
    assert fake and {r["entry"] for r in fake} == {script.RANDOM}
    assert script.one(("KHONGCO", str(tmp_path), script.REAL, None, 1, 0, None)) == []
    s = summarize(pd.DataFrame(real + fake), n_boot=50)
    assert (s["sold_pct"].between(0, 100)).all()
