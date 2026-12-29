"""Script chấm LTSR: cách đo và cách chấm của docs/ltsr-preregistration.md. Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from scripts import ltsr_eval as ev
from test_ltsr import CFG, market
from wyckoff.backtest.placebo import STANDARD_PLACEBOS
from wyckoff.config import Config
from wyckoff.ltsr import run_ltsr
from wyckoff.ltsr.engine import State
from wyckoff.pipeline import analyze


@pytest.fixture(scope="module")
def measured():
    df = market(2)
    e = run_ltsr(analyze(df, Config()), CFG)
    rows, ctrl = ev.measure(e, df, market(9), Config())
    return df, e, pd.DataFrame(rows), pd.DataFrame(ctrl)


def test_vao_lenh_tu_phien_biet_tin_hieu(measured):
    df, e, rows, _ = measured
    at = {p.pid: p for p in e.patterns}
    assert {"t0", "t1", "rejection"} <= set(rows["group"])
    for r in rows.dropna(subset=["ret_20"]).itertuples():
        t = df.index.get_loc(r.date)
        assert t in [x.detected_idx for x in at[r.pid].history]
        assert r.ret_20 == pytest.approx((df["close"].iloc[t + 20] / df["open"].iloc[t + 1] - 1) * 100 - Config().backtest.cost_pct)
        assert r.mfe >= r.mae


def test_doi_chung_khong_gom_phien_xac_nhan(measured):
    df, e, _, ctrl = measured
    confirmed = sum(p.confirmed is not None for p in e.patterns)
    total = ctrl.loc[ctrl["kind"] == "all", "n_y"].sum()
    assert confirmed > 0 and 0 < total <= len(df) - confirmed - (CFG.min_bars - 1) - 20
    assert ctrl.loc[ctrl["kind"] == "demand", "n_y"].sum() < total


def test_moi_nhom_mot_lan(measured):
    _, e, rows, _ = measured
    assert not rows.duplicated(["pid", "group"]).any()
    for p in e.patterns:
        g = [k for k, _ in ev.signals_of(p)]
        assert len(g) == len(set(g)) and not {"confirmed", "v"} <= set(g)
        assert ("failed" in g) <= (p.state == State.FAILED and p.confirmed is None)


def _m(d: float, lo: float = 0.1, n: int = 500) -> dict:
    return {"D": d, "lo": lo, "hi": d + 1, "n": n}


def test_cham_nam_tieu_chi():
    names = [n for n, _, _ in STANDARD_PLACEBOS]
    per = {p: _m(1.5) for p in ev.PERIODS}
    low = {n: _m(0.2) for n in names}
    assert ev.grade(_m(1.5), per, low, _m(0.8, n=120))["accepted"]
    assert not ev.grade(_m(1.5, lo=-0.1), per, low, _m(0.8, n=120))["ok2"]
    assert not ev.grade(_m(1.5), per, {**low, names[0]: _m(0.9)}, _m(0.8, n=120))["ok3"]
    assert not ev.grade(_m(1.5), {**per, ev.PERIODS[0]: _m(-0.1)}, low, _m(0.8, n=120))["ok4"]
    assert not ev.grade(_m(1.5), per, low, _m(0.8, n=90))["ok1"]
    assert not ev.grade(_m(1.5), per, {n: _m(np.nan) for n in names}, _m(0.8, n=120))["accepted"]


def test_bao_cao_chay_du_muc(measured):
    _, _, rows, ctrl = measured
    frames, cs = [], []
    for data in (ev.REAL, *[n for n, _, _ in STANDARD_PLACEBOS], ev.INDEX):
        for sym in ("AAA", "BBB"):
            frames.append(rows.assign(sym=sym, data=data))
            cs.append(ctrl.assign(sym=sym, data=data))
    text, summary = ev.report(pd.concat(frames), pd.concat(cs), {"AAA"}, CFG.version)
    assert "KHÔNG CHẤP NHẬN" in text and "Bảy nhóm" in text and "nan" not in text
    assert summary["version"] == CFG.version and not summary["accepted"]


def test_bo_lop_danh_gia_lai_khong_doi_ket_qua():
    from test_ltsr import signature
    for seed in (2, 5):
        df = market(seed)
        assert signature(run_ltsr(ev.read(df, Config()), CFG), 10**6) == signature(run_ltsr(analyze(df, Config()), CFG), 10**6)


def test_cau_lich_su_chi_hien_khi_cung_phien_ban():
    from wyckoff.ltsr.config import load_ltsr_config
    from wyckoff.ltsr.view import history_text

    text = history_text(load_ltsr_config().version)
    assert text and "2.704" in text and "chưa cho thấy" in text
    assert history_text("khac") is None
