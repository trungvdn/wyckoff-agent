"""Neo range vào nhịp phản ứng tự động, SOW chờ qua nhịp hồi, pha C không có UT, pha E từ cú phá biên (31/12/2026,
docs/stage-definitions.md#neo-range-vào-nhịp-phản-ứng-tự-động). Dữ liệu tổng hợp theo hình của GEL tháng 7 tới 12/2026."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.agent.payload import build_payload
from wyckoff.config import Config, load_config
from wyckoff.detectors.models import EventType
from wyckoff.detectors.swings import find_swings
from wyckoff.pipeline import AnalysisResult, analyze
from wyckoff.web.viewmodel import build_view

V3 = load_config("config/v3.yaml")
NO_ANCHOR = replace(V3, ranges=replace(V3.ranges, anchor_reaction=False))
NO_WAIT = replace(V3, revision=replace(V3.revision, break_retest_max=0.0, phase_e_first_break=False, phase_c_last_test=False))

# (số phiên, close cuối đoạn): giảm, đáy 22,8, phản ứng lên 31,5, dao động 26–30, đỉnh thấp dần, phá 22,3, hồi 24,2, rơi 18
LEGS = [(130, 60.0), (60, 30.0), (12, 22.8), (11, 31.5), (6, 28.5), (6, 30.4), (12, 26.0), (8, 29.6), (10, 27.0), (8, 28.9), (14, 24.4)]
BREAK = sum(n for n, _ in LEGS)


def _frame(tail: list[float]) -> pd.DataFrame:
    close = [62.0]
    for n, to in LEGS:
        close += list(np.linspace(close[-1], to, n + 1)[1:])
    c = np.array(close[1:] + tail)
    o = np.r_[c[0], c[:-1]]
    wick = np.where(np.arange(len(c)) % 2 == 0, 0.55, 0.35)
    v = np.full(len(c), 1e6)
    v[BREAK] = 2.2e6
    low, high = np.minimum(o, c) - wick, np.maximum(o, c) + wick
    low[BREAK] = c[BREAK] - 0.1
    return pd.DataFrame({"open": o, "high": high, "low": low, "close": c, "volume": v}, index=pd.bdate_range("2025-01-02", periods=len(c)))


RETEST = [22.2, 22.5, 23.4, 23.9, 24.2, 23.8, 24.1, 23.6, 23.2, 22.9]
FAIL = [21.6, 20.8, 20.0, 19.4, 18.9, 18.4]


@pytest.fixture(scope="module")
def res() -> AnalysisResult:
    return analyze(_frame(RETEST + FAIL), V3)


def _main(r: AnalysisResult):
    return next(x for x in r.ranges if x.resistance > 31 and x.confirmed_idx < BREAK and x.start_idx > 150)


def test_ho_tro_gom_day_mo_ra_phan_ung(res: AnalysisResult) -> None:
    df = _frame(RETEST + FAIL)
    rng, cut = _main(res), _main(analyze(df, NO_ANCHOR))
    assert cut.support > 25 and rng.support == pytest.approx(22.8)
    assert rng.confirmed_idx == cut.confirmed_idx and rng.start_idx < cut.start_idx
    assert rng.height <= V3.ranges.anchor_max_height_atr * rng.atr_at_confirm
    assert not [r for r in res.ranges if r.start_idx > BREAK]              # nhịp hồi sau cú phá không thành range riêng


def test_qua_cao_thi_khong_neo() -> None:
    cfg = replace(V3, ranges=replace(V3.ranges, anchor_max_height_atr=5.0))
    df = _frame(RETEST + FAIL)
    assert analyze(df, cfg).ranges == analyze(df, NO_ANCHOR).ranges


def test_sow_o_cu_pha_dau_tien(res: AnalysisResult) -> None:
    # Từ 02/01/2027 dashboard đòi đủ 15 phiên dưới hỗ trợ: cú phá có nhịp hồi đóng cửa lại trong range không phải SOW
    assert BREAK not in [e.idx for e in res.revision.events if e.kind == EventType.SOW]
    res = analyze(_frame(RETEST + FAIL), replace(V3, revision=replace(V3.revision, sow_hold_bars=0)))
    sow = [e for e in res.revision.events if e.kind == EventType.SOW and e.details["scope"] == "breakdown" and res.revision.status_of(e) == "confirmed"]
    assert [e.idx for e in sow] == [BREAK]
    assert sow[0].confirmed_idx > BREAK + 3                                # chỉ xác nhận sau khi nhịp hồi thất bại, không lùi ngày
    old = analyze(_frame(RETEST + FAIL), NO_WAIT)
    assert BREAK not in [e.idx for e in old.revision.events if e.kind == EventType.SOW]


def test_hoi_sau_vao_range_thi_bac_bo_sow() -> None:
    r = analyze(_frame([22.2, 22.5, 23.6, 25.0, 26.5, 27.5, 28.0]), V3)
    assert BREAK not in [e.idx for e in r.revision.events if e.kind == EventType.SOW and r.revision.status_of(e) == "confirmed"]
    assert r.revision.breaks.get(_main(r).range_id) is None


def test_pha_va_khung_theo_cu_pha(res: AnalysisResult) -> None:
    view = build_view(res, build_payload(res, "AAA"), "AAA", "1D")
    rng = _main(res)
    phases = [(p["phase"], p["i0"]) for p in view["phase_segments"] if p["i0"] >= rng.start_idx]
    # Không có SOW trước cú phá biên: D từ close đầu tiên phá đáy cuối cùng trong range
    assert [p for p, _ in phases] == ["A", "B", "C", "D", "E"]
    d0 = dict(phases)["D"]
    low = [s for s in find_swings(res.df, V3.swings, source="close") if s.kind == "low" and s.idx < BREAK][-1].price
    assert res.df["close"].iloc[d0] < low <= res.df["close"].iloc[d0 - 1]
    assert dict(phases)["E"] == BREAK
    box = next(x for x in view["ranges"] if x["id"] == rng.range_id)
    assert box["i1"] == BREAK < rng.end_confirmed_idx
    assert view["stage_segments"][-1]["i0"] == BREAK


@pytest.mark.parametrize("cutoff", [BREAK - 30, BREAK + 1, BREAK + 8, BREAK + 13])
def test_neo_khong_look_ahead(res: AnalysisResult, cutoff: int) -> None:
    part = analyze(_frame(RETEST + FAIL).iloc[:cutoff], V3)

    def key(r: AnalysisResult) -> list[tuple]:
        return [(x.start_idx, x.confirmed_idx, x.support, x.resistance) for x in r.ranges if x.confirmed_idx < cutoff]

    assert key(part) == key(res)
    pd.testing.assert_series_equal(part.phases.series["phase"], res.phases.series["phase"].iloc[:cutoff])


def test_mac_dinh_tat() -> None:
    c = Config()
    assert not c.ranges.anchor_reaction and not c.revision.phase_e_first_break and not c.revision.phase_c_last_test
    assert c.revision.break_retest_max == 0.0
