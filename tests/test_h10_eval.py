"""Script chấm H10: cách đo và cách chấm năm tiêu chí của docs/h10-preregistration.md. Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

import importlib.util
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from wyckoff.backtest.placebo import STANDARD_PLACEBOS
from wyckoff.config import load_config
from wyckoff.data.cache import save_cache
from wyckoff.detectors.models import EventType
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation

ROOT = Path(__file__).resolve().parents[1]
PLACEBOS = [name for name, _, _ in STANDARD_PLACEBOS]


@pytest.fixture(scope="module")
def h10():
    spec = importlib.util.spec_from_file_location("h10_eval", ROOT / "scripts" / "h10_eval.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _stat(d: float, lo: float = 0.2, n: int = 1000) -> dict:
    return {"n": n, "D": d, "lo": lo, "hi": d + 1, "mean": d, "ctrl": 0.0, "total": n}


def _grade(h10, main=None, periods=(1.0, 1.0), placebo=(0.0, 0.0, 0.0), holdout=None) -> dict:
    return h10.grade(main or _stat(1.5), {p: _stat(v) for p, v in zip(h10.PERIODS, periods)},
                     {n: _stat(v) for n, v in zip(PLACEBOS, placebo)}, holdout or _stat(0.8, n=400))


def test_nguong_khop_ban_dang_ky(h10):
    assert (h10.MIN_SPRINGS, h10.MIN_EDGE, h10.MIN_PLACEBO_GAP, h10.MIN_HOLDOUT_EDGE) == (300, 1.0, 1.0, 0.5)
    assert (h10.MIN_BARS, h10.MIN_CONTROL, h10.H, h10.AFTER_EXIT, h10.BOOT_N, h10.BOOT_SEED, h10.BOOT_CI) == (300, 30, 20, 30, 2000, 7, 0.90)
    assert h10.START == pd.Timestamp("2018-01-01") and h10.SPLIT_YEAR == 2023
    assert h10.POS_EDGES == (0.0, 0.2, 0.4, 0.6, 0.8, 1.0) and h10.DRIFT_EDGES == (-3.0, -1.5, 0.0, 1.5)


def test_bien_the_chi_khac_khoa_spring_strict(h10):
    strict, old = h10.variant_config(h10.STRICT), h10.variant_config(h10.OLD)
    assert strict == load_config(str(ROOT / "config" / "h10.yaml")) and strict.revision.spring_strict
    assert old == replace(strict, revision=replace(strict.revision, spring_strict=False))


def test_cham_dat_khi_ca_nam_tieu_chi_dat(h10):
    g = _grade(h10)
    assert g["accepted"] and all(g[f"ok{i}"] for i in range(1, 6)) and g["gap"] == pytest.approx(1.5)


@pytest.mark.parametrize("kw, failed", [
    ({"main": _stat(1.5, n=299)}, "ok1"),
    ({"holdout": _stat(0.8, n=299)}, "ok1"),
    ({"main": _stat(0.99), "placebo": (-1.0, -1.0, -1.0)}, "ok2"),
    ({"main": _stat(1.5, lo=-0.01)}, "ok2"),
    ({"placebo": (0.0, 0.0, 0.6)}, "ok3"),               # một bản placebo chỉ cách 0,9 điểm
    ({"placebo": (0.0, float("nan"), 0.0)}, "ok3"),
    ({"periods": (3.0, -0.1)}, "ok4"),
    ({"holdout": _stat(0.49, n=400)}, "ok5"),
    ({"holdout": _stat(float("nan"), n=400)}, "ok5"),
])
def test_cham_truot_dung_tieu_chi(h10, kw, failed):
    g = _grade(h10, **kw)
    assert not g["accepted"] and [k for k in ("ok1", "ok2", "ok3", "ok4", "ok5") if not g[k]] == [failed]


def test_o_ghep_theo_vi_tri_da_va_nam(h10):
    c = h10.cell_of([-0.1, 0.0, 0.19, 1.0, 1.01], [0.5] * 5, [2018] * 5)
    assert c[1] == c[2] and len({c[0], c[1], c[3], c[4]}) == 4
    a = h10.cell_of([0.1] * 5, [-3.1, -2.0, -1.0, 1.0, 2.0], [2018] * 5)
    assert len(set(a)) == 5
    assert h10.cell_of([0.1], [0.0], [2022])[0] != h10.cell_of([0.1], [0.0], [2023])[0]
    assert list(h10.cell_of([np.nan, 0.1, 0.1], [0.0, np.nan, 0.0], [2020, 2020, 2017])) == [-1, -1, -1]
    assert list(h10.period_of(h10.cell_of([0.1, 0.1], [0.0, 0.0], [2022, 2023]))) == list(h10.PERIODS)


def test_chenh_lech_ghep_theo_o_loai_duoc_tac_dong_vi_tri(h10):
    """Spring tập trung ở ô có lợi suất thấp: so thô thì kém, so cùng ô thì hơn đúng 2 điểm. Ô thiếu đối chứng bị bỏ."""
    ev = pd.DataFrame([{"sym": f"S{i % 5}", "cell": 0 if i < 40 else 1, "y": (-3.0 if i < 40 else 7.0)} for i in range(50)]
                      + [{"sym": "S0", "cell": 9, "y": 100.0}])
    ctrl = pd.DataFrame([{"sym": f"S{s}", "cell": c, "n_y": n, "s_y": n * m} for s in range(5) for c, n, m in ((0, 20, -5.0), (1, 200, 5.0), (9, 5, 0.0))])
    r = h10.matched(ev, ctrl)
    assert r["n"] == 50 and r["total"] == 51 and r["D"] == pytest.approx(2.0)
    assert r["lo"] == pytest.approx(2.0) and r["hi"] == pytest.approx(2.0)      # mọi mã như nhau: khoảng tin cậy thu về một điểm
    assert r["mean"] < 0


def test_khoang_tin_cay_theo_ma_rong_khi_loi_the_tap_trung_o_mot_ma(h10):
    ctrl = pd.DataFrame([{"sym": f"S{s}", "cell": 0, "n_y": 100, "s_y": 0.0} for s in range(10)])
    one = pd.DataFrame([{"sym": f"S{s}", "cell": 0, "y": 15.0 if s == 0 else 0.0} for s in range(10) for _ in range(30)])
    r = h10.matched(one, ctrl)
    assert r["D"] == pytest.approx(1.5) and r["lo"] == pytest.approx(0.0)


def test_khong_co_spring_hay_doi_chung_thi_khong_loi(h10):
    empty = pd.DataFrame(columns=["sym", "cell", "y"])
    assert h10.matched(empty, empty)["n"] == 0


def _data() -> tuple[pd.DataFrame, pd.DataFrame]:
    df = pd.concat([make_wyckoff_accumulation()] * 2)
    df.index = pd.bdate_range("2019-01-01", periods=len(df))
    index = pd.DataFrame({k: 1000.0 + np.arange(len(df)) * 0.1 + np.sin(np.arange(len(df))) for k in ("open", "high", "low", "close")}, index=df.index)
    return df, index.assign(volume=1.0)


def test_do_mot_ma_dung_phien_vao_lenh_va_doi_chung_truoc_spring(h10):
    df, index = _data()
    cfg = h10.variant_config(h10.OLD)
    res = analyze(df, cfg)
    events, ctrl = h10.measure(res, index, cfg)
    springs = [e for e in res.revision.events if e.kind == EventType.SPRING]
    assert springs and len(events) == len(springs)
    # Lợi suất: open phiên sau tới close phiên thứ 20, trừ 0,3% và beta nhân chỉ số
    from wyckoff.backtest.metrics import forward_metrics, rolling_beta
    for e, row in zip(springs, events):
        t = e.confirmed_idx
        beta = rolling_beta(res.df, index, cfg.backtest.beta_window, cfg.backtest.beta_min_periods).iloc[t]
        want = forward_metrics(res.df, index, t, (20,), cfg.backtest.cost_pct, beta=beta)["bexcess_20"]
        assert (np.isnan(want) and np.isnan(row["y"])) or row["y"] == pytest.approx(want)
    # Đối chứng: đúng số phiên trước Spring đầu tiên của range, có đủ lợi suất
    total = 0
    y = [forward_metrics(res.df, index, t, (20,), cfg.backtest.cost_pct,
                         beta=rolling_beta(res.df, index, cfg.backtest.beta_window, cfg.backtest.beta_min_periods).iloc[t])["bexcess_20"] for t in range(len(res.df))]
    nxt = sorted(r.confirmed_idx for r in res.ranges)
    for r in res.ranges:
        x = r.end_confirmed_idx
        stop = min([len(df) - 1] + [q - 1 for q in nxt if q > r.confirmed_idx] + ([] if x is None else [x + 30 if r.exit_direction == "down" else x])
                   + [e.confirmed_idx - 1 for e in springs if e.range_id == r.range_id])
        total += sum(not np.isnan(y[t]) for t in range(r.confirmed_idx, stop + 1))
    assert sum(c["n_y"] for c in ctrl) == total > 0


def test_mot_ma_tu_file_va_bao_cao(h10, tmp_path):
    df, index = _data()
    save_cache(df, tmp_path / "AAA_1D.csv")
    save_cache(index, tmp_path / "VNINDEX_1D.csv")
    assert h10.symbols(str(tmp_path)) == ["AAA"]
    rows = [h10.one(("AAA", str(tmp_path), data, seed, block, v)) for v in (h10.STRICT, h10.OLD)
            for data, seed, block in [(h10.REAL, None, 1), (h10.HOLDOUT, None, 1)] + [(n, s, b) for n, s, b in STANDARD_PLACEBOS]]
    ev, ctrl = pd.DataFrame([e for r in rows for e in r[0]]), pd.DataFrame([c for r in rows for c in r[1]])
    text = h10.report(ev, ctrl, {h10.REAL: 1, h10.HOLDOUT: 1})
    assert "KHÔNG CHẤP NHẬN" in text and "**Trượt" in text       # một mã: thiếu mẫu
