"""Script chấm H9: cách đo và cách chấm năm tiêu chí của docs/h9-preregistration.md. Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pandas as pd
import pytest

from wyckoff.backtest.placebo import STANDARD_PLACEBOS
from wyckoff.config import Config
from wyckoff.data.cache import save_cache
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation

ROOT = Path(__file__).resolve().parents[1]
PLACEBOS = [name for name, _, _ in STANDARD_PLACEBOS]
BLOCK = PLACEBOS[2]


@pytest.fixture(scope="module")
def h9():
    spec = importlib.util.spec_from_file_location("h9_eval", ROOT / "scripts" / "h9_eval.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _summary(h9, real: dict, placebo: dict, per_placebo: dict | None = None, variant: str = "H9a") -> pd.DataFrame:
    """`real`, `placebo`: {giai đoạn: (số range đã kết thúc, % quay lại biên cũ)}. `per_placebo` ghi đè cho từng bản placebo."""
    rows = []
    for data in [h9.REAL] + PLACEBOS:
        src = real if data == h9.REAL else (per_placebo or {}).get(data, placebo)
        for period, (ended, back) in src.items():
            rows.append({"base": "default", "variant": variant, "data": data, "period": period, "ended": ended, "ranges": ended, "back_pct": back})
    return pd.DataFrame(rows)


GOOD_REAL = {"tất cả": (2000, 40.0), "2018–2022": (1000, 41.0), "2023–nay": (1000, 39.0)}
GOOD_PLACEBO = {"tất cả": (1000, 50.0), "2018–2022": (500, 50.0), "2023–nay": (500, 50.0)}


def test_thresholds_match_preregistration(h9):
    assert (h9.MIN_RANGES, h9.MIN_RATIO, h9.MAX_BACK, h9.MIN_GAP, h9.BACK_BARS, h9.MIN_BARS) == (1500, 1.5, 50.0, 5.0, 30, 300)
    assert h9.START == pd.Timestamp("2018-01-01") and h9.SPLIT == pd.Timestamp("2023-01-01")
    assert h9.BLOCK_PLACEBO == BLOCK


def test_grade_accepts_only_when_all_five_pass(h9):
    g = h9.grade(_summary(h9, GOOD_REAL, GOOD_PLACEBO), "H9a")
    assert g["accepted"] and all(g[k] for k in ("ok1", "ok2", "ok3", "ok4", "ok5"))
    assert g["ratio"] == pytest.approx(2.0) and g["gap"] == pytest.approx(10.0)


def test_grade_fails_on_sample_size(h9):
    small = {"tất cả": (1499, 40.0), "2018–2022": (750, 40.0), "2023–nay": (749, 40.0)}
    weak = {"tất cả": (500, 50.0), "2018–2022": (250, 50.0), "2023–nay": (250, 50.0)}
    g = h9.grade(_summary(h9, small, weak), "H9a")
    assert not g["ok1"] and g["ok2"] and not g["accepted"]


def test_grade_fails_when_ratio_below_one_and_a_half(h9):
    placebo = {"tất cả": (1400, 50.0), "2018–2022": (700, 50.0), "2023–nay": (700, 50.0)}
    g = h9.grade(_summary(h9, GOOD_REAL, placebo), "H9a")
    assert g["ratio"] == pytest.approx(2000 / 1400) and not g["ok2"] and not g["accepted"]


def test_criterion_three_needs_level_and_gap_against_every_placebo(h9):
    # Tỷ lệ quay lại 51%: trên ngưỡng 50% dù cách placebo đủ xa
    high = {k: (n, 51.0) for k, (n, _) in GOOD_REAL.items()}
    far = {k: (n, 70.0) for k, (n, _) in GOOD_PLACEBO.items()}
    assert not h9.grade(_summary(h9, high, far), "H9a")["ok3"]
    # Một bản placebo chỉ cách 4 điểm: trượt, dù trung bình ba bản cách hơn 5 điểm
    near = {PLACEBOS[0]: {k: (n, 44.0) for k, (n, _) in GOOD_PLACEBO.items()}}
    g = h9.grade(_summary(h9, GOOD_REAL, {k: (n, 60.0) for k, (n, _) in GOOD_PLACEBO.items()}, near), "H9a")
    assert g["gap"] == pytest.approx(4.0) and not g["ok3"] and not g["accepted"]


def test_criterion_four_needs_both_periods(h9):
    real = {"tất cả": (2000, 40.0), "2018–2022": (1500, 38.0), "2023–nay": (500, 48.0)}      # giai đoạn sau: 1,0 lần, cách 2 điểm
    g = h9.grade(_summary(h9, real, GOOD_PLACEBO), "H9a")
    assert g["ok2"] and g["ok3"] and not g["ok4"] and not g["accepted"]


def test_criterion_five_uses_block_placebo_alone(h9):
    # Hai bản xáo từng ngày gần như không có range; bản xáo khối còn nhiều range như dữ liệu thật
    daily = {"tất cả": (100, 60.0), "2018–2022": (50, 60.0), "2023–nay": (50, 60.0)}
    block = {BLOCK: {"tất cả": (1900, 46.0), "2018–2022": (950, 47.0), "2023–nay": (950, 45.0)}}
    g = h9.grade(_summary(h9, GOOD_REAL, daily, block), "H9a")
    assert g["ok2"]                                   # trung bình ba bản: 2000 / 700
    assert g["ratio_block"] == pytest.approx(2000 / 1900) and not g["ok5"] and not g["accepted"]


def test_grade_with_no_placebo_ranges_does_not_pass_criterion_three(h9):
    """Placebo không có range nào thì không có tỷ lệ quay lại để so: tiêu chí 3 không được coi là đạt."""
    rows = [{"base": "default", "variant": "H9b", "data": h9.REAL, "period": p, "ended": n, "ranges": n, "back_pct": b} for p, (n, b) in GOOD_REAL.items()]
    g = h9.grade(pd.DataFrame(rows), "H9b")
    assert g["ok2"] and not g["ok3"] and not g["accepted"]


def test_range_rows_measure_return_to_old_boundary(h9):
    res = analyze(make_wyckoff_accumulation(), Config())
    rows = h9.range_rows(res)
    ended = [r for r in res.ranges if r.end_confirmed_idx is not None and r.confirmed_date >= h9.START]
    assert len([x for x in rows if x["ended"]]) == len(ended) > 0
    close = res.df["close"].to_numpy()
    for r, row in zip(ended, [x for x in rows if x["ended"]]):
        after = close[r.end_confirmed_idx + 1:r.end_confirmed_idx + 31]
        assert row["back"] == bool(((after <= r.resistance) & (after >= r.support)).any())
        assert row["period"] == ("2018–2022" if r.confirmed_date < h9.SPLIT else "2023–nay")


def test_variant_config_only_changes_range_formation(h9):
    a, b = h9.variant_config("H9a", "default"), h9.variant_config("H9b", "default")
    assert h9.variant_config("hiện tại", "default") == Config()
    assert a.ranges.min_boundary_touches == 3 and a.ranges.contraction_lookback == 0 and b.ranges.contraction_lookback == 60
    assert (a.ranges.exit_atr, a.ranges.exit_bars, a.ranges.max_height_atr) == (Config().ranges.exit_atr, Config().ranges.exit_bars, Config().ranges.max_height_atr)
    v3 = h9.variant_config("H9b", "v3")
    assert v3.ranges.pivot_source == "close" and v3.ranges.contraction_lookback == 60 and v3.ranges.min_bars == 30
    assert v3.ranges.boundary == "pivot"  # tái lập H9: v3 trước #52


def test_one_runs_real_and_placebo_on_a_cache_file(h9, tmp_path):
    df = pd.concat([make_wyckoff_accumulation(start="2019-01-01"), make_wyckoff_accumulation(start="2020-01-01")])
    df = df[~df.index.duplicated()].sort_index()
    save_cache(df, tmp_path / "DEMO_1D.csv")
    real = h9.one(("DEMO", str(tmp_path), "default", h9.REAL, None, 1, "hiện tại"))
    fake = h9.one(("DEMO", str(tmp_path), "default", PLACEBOS[0], 1, 1, "H9a"))
    assert real[0]["marker"] and fake[0]["marker"] and len(real) > 1
    summary = h9.summarize(pd.DataFrame(real + fake))
    assert set(summary["period"]) >= {"tất cả"} and (summary["ended"] <= summary["ranges"]).all()
    assert h9.one(("KHONGCO", str(tmp_path), "default", h9.REAL, None, 1, "hiện tại")) == []
