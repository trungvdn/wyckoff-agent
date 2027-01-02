"""Lớp đánh giá lại: tiềm năng / xác nhận / bác bỏ, sự kiện mới, không nhìn trước, không đổi kết quả cũ."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.detectors.models import EventStatus, EventType
from wyckoff.detectors.swings import find_swings
from wyckoff.pipeline import analyze
from wyckoff.revision import CONFIRMED, DEVELOPING, POTENTIAL, REJECTED
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution


def _frame(closes: list[float], volume: float = 1_000_000.0, overrides: dict[int, float] | None = None) -> pd.DataFrame:
    """Nến nhỏ quanh close; `overrides`: phiên -> bội số volume."""
    c = np.array(closes, dtype=float)
    o = np.r_[c[0], c[:-1]]
    idx = pd.bdate_range("2024-01-01", periods=len(c))
    v = np.full(len(c), volume)
    for i, m in (overrides or {}).items():
        v[i] = volume * m
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.05, "low": np.minimum(o, c) - 0.05, "close": c, "volume": v}, index=idx)


def _range_closes(bars: int = 80, low: float = 20.0, high: float = 22.0, period: int = 16) -> list[float]:
    """Đi ngang dao động đều giữa low và high: đủ swing để xác nhận range."""
    return [low + (high - low) * (0.5 + 0.5 * np.sin(2 * np.pi * i / period)) for i in range(bars)]


def _cfg() -> Config:
    return replace(Config(), ranges=RangeConfig(pivot_source="close", context_lookback=20))


def _exit_range(res) -> object:
    return next(r for r in res.ranges if r.exit_direction == "down")


def test_find_swings_source_close_uses_close_series() -> None:
    df = make_wyckoff_accumulation()
    sw = find_swings(df, source="close")
    closes = set(df["close"].round(6))
    assert sw and all(round(s.price, 6) in closes for s in sw)


def test_default_config_stays_high_low_v3_uses_close() -> None:
    assert Config().ranges.pivot_source == "high_low"
    assert load_config("config/v3.yaml").ranges.pivot_source == "close"
    assert Config().ranges.boundary == "pivot" and load_config("config/v3.yaml").ranges.boundary == "close_support"  # #52, biên lai
    v3 = load_config("config/v3.yaml")
    # Ngoài ranges, v3 chỉ đổi các khóa revision chỉ ghi nhận (16/11/2026)
    off = replace(v3.revision, lps_reclaim_bars=0, acc_markdown_context=False, early_penetration=False,
                  lps_rejection_exempt=False, mk_reclaim_resets=False, sow_sc_conflict=False, ar_extend=False,
                  spring_new_low_restart=False, spring_at_lowest_low=False, spring_test_below_support=False, spring_strict=False,
                  spring_deeper_low_restart=False, sc_multi_bars=0, sc_multi_last_vol_ratio=0.0, sc_multi_total_vol_ratio=0.0, sc_multi_raw_volume=False,
                  sc_undercut_reclaim=False, sc_low_vol_min_ratio=0.0, ar_extend_min_atr=0.0,
                  st_spring_conflict=False, sc_in_range_spring=False, acc_breakdown_rejects=False, redistribution=False,
                  phase_alignment=False, phase_c_max_bars=0, phase_d_fades=False, psy_events=False,
                  phase_b_first_reaction=False, phase_c_approach=False,
                  phase_c_last_test=False, phase_d_swing_break=False, phase_e_first_break=False, break_retest_max=0.0,
                  sow_hold_bars=0)
    # Từ 20/11/2026 (#46) v3 lấy giá thẳng từ DNSE: chỉ khóa data.provider khác, engine không đổi
    assert v3.data.provider == "dnse"
    assert replace(v3, ranges=Config().ranges, revision=off, data=replace(v3.data, provider=Config().data.provider)) == Config()
    assert v3.revision.early_penetration and not Config().revision.early_penetration


def test_unknown_pivot_source_rejected() -> None:
    with pytest.raises(ValueError, match="pivot_source"):
        analyze(make_wyckoff_accumulation(), replace(Config(), ranges=RangeConfig(pivot_source="median")))


def test_revision_does_not_change_log_results() -> None:
    """Pha, giai đoạn, sự kiện của nhật ký không phụ thuộc lớp đánh giá lại."""
    res = analyze(make_wyckoff_accumulation(), Config())
    own = {e.event_id for e in res.revision.events + res.revision.candidates}
    assert not own & {e.event_id for e in res.events + res.candidates}
    assert not any(e.details.get("spring_type") == "extended" or e.details.get("lps_definition") for e in res.events)


def test_markdown_rejected_when_close_returns_to_support() -> None:
    closes = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 20.5, 21.0, 21.2, 21.4, 21.0, 21.2, 21.0, 21.1]
    res = analyze(_frame(closes), _cfg())
    rng = _exit_range(res)
    h = res.revision.hypothesis_of_range(rng.range_id)
    assert h.stage == "Markdown" and h.history[0].status == POTENTIAL and h.status == REJECTED
    assert closes[h.history[-1].idx] >= rng.support
    assert not any(v.status == CONFIRMED for v in h.history)


def _rebreak_closes(bars_below: int) -> list[float]:
    """Thoát xuống, quay lại range, rồi thủng lần nữa `bars_below` phiên."""
    return _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 20.5, 20.6, 20.7, 20.6, 20.5, 20.6] + [18.8 - 0.1 * i for i in range(bars_below)]


def test_markdown_reopens_when_support_breaks_again() -> None:
    res = analyze(_frame(_rebreak_closes(4)), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert [v.status for v in h.history] == [POTENTIAL, REJECTED, POTENTIAL]
    assert h.status_at(h.history[1].idx) == REJECTED and h.status == POTENTIAL
    assert "thủng lại" in h.reason
    assert any(c["status"] == POTENTIAL and "thủng lại" in c["reason"] for c in res.revision.changes())


def test_markdown_stays_rejected_when_second_break_is_short() -> None:
    res = analyze(_frame(_rebreak_closes(2) + [20.5, 20.6, 20.5, 18.8, 18.7] + [20.5]), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert [v.status for v in h.history] == [POTENTIAL, REJECTED]


def test_reopened_markdown_is_rejected_again_on_return() -> None:
    res = analyze(_frame(_rebreak_closes(4) + [20.5, 20.6]), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert [v.status for v in h.history] == [POTENTIAL, REJECTED, POTENTIAL, REJECTED]


def _reaction_setup(after_climax: list[float], flip: bool = False):
    """Đi ngang rồi cao trào ở phiên 40, sau đó `after_climax`. `flip`: lật giá thành phía BC."""
    from wyckoff.detectors.events import _make_event
    from wyckoff.indicators.core import add_indicators

    closes = [20.0] * 40 + [20.0] + after_climax
    if flip:
        closes = [40.0 - x for x in closes]
    cfg = _cfg()
    df = add_indicators(_frame(closes), cfg.indicators)
    return df, _make_event(df, EventType.BC if flip else EventType.SC, 40, 40, None, {}), cfg


def test_ar_confirmed_on_completed_swing_after_strong_reaction() -> None:
    from wyckoff.revision import _ar_reactions

    df, sc, cfg = _reaction_setup([20.0, 20.1, 21.5, 22.0, 22.4, 22.2, 22.1, 22.0, 21.9, 21.8])
    r = _ar_reactions(df, [sc], "up", cfg)[0]
    assert r["t0"] == 43 and r["peak"] == 45 and r["conf"] == 48     # không nằm ngay phiên sau cao trào; pivot 3 phiên
    assert r["rej"] is None


def test_ar_stays_candidate_until_swing_completes() -> None:
    from wyckoff.revision import _ar_reactions

    df, sc, cfg = _reaction_setup([20.0, 20.1, 21.5, 22.0, 22.4])
    r = _ar_reactions(df, [sc], "up", cfg)[0]
    assert r["t0"] == 43 and r["conf"] is None and r["rej"] is None


def test_mild_recovery_is_not_ar() -> None:
    from wyckoff.revision import _ar_reactions

    df, sc, cfg = _reaction_setup([20.02 + 0.01 * i for i in range(15)] + [20.1] * 30)
    assert _ar_reactions(df, [sc], "up", cfg) == []


def test_ar_rejected_when_climax_zone_is_lost_before_swing() -> None:
    from wyckoff.revision import _ar_reactions

    df, sc, cfg = _reaction_setup([20.0, 20.1, 21.5, 22.0, 22.4, 17.0, 16.5, 16.0, 15.5])
    r = _ar_reactions(df, [sc], "up", cfg)[0]
    assert r["conf"] is None and r["rej"][1] == "lost"


def test_distribution_ar_mirrors_accumulation_ar() -> None:
    from wyckoff.revision import _ar_reactions

    after = [20.0, 20.1, 21.5, 22.0, 22.4, 22.2, 22.1, 22.0, 21.9, 21.8]
    up, down = _reaction_setup(after), _reaction_setup(after, flip=True)
    a, b = _ar_reactions(up[0], [up[1]], "up", up[2])[0], _ar_reactions(down[0], [down[1]], "down", down[2])[0]
    assert (a["t0"], a["peak"], a["conf"]) == (b["t0"], b["peak"], b["conf"])


def test_ar_events_store_range_bound_and_follow_parent() -> None:
    from dataclasses import replace as dc_replace

    from wyckoff.detectors.models import StatusChange
    from wyckoff.revision import _ar_events

    df, sc, cfg = _reaction_setup([20.0, 20.1, 21.5, 22.0, 22.4, 22.2, 22.1, 22.0, 21.9, 21.8])
    (ar,), others = _ar_events(df, [sc], [], cfg)
    assert not others and ar.kind == EventType.AR and ar.details["ar_high"] == df["high"].iloc[45]
    assert ar.details["sc_low"] == df["low"].iloc[40] and ar.history[0].status == EventStatus.CANDIDATE
    gone = dc_replace(sc, history=sc.history + (StatusChange(EventStatus.INVALIDATED, 47, df.index[47], "x"),))
    (ar2,), _ = _ar_events(df, [gone], [], cfg)
    assert ar2.history[-1].status == EventStatus.INVALIDATED and ar2.history[-1].idx == 48


_AR_FIRST = [20.0, 20.1, 21.5, 22.0, 22.4, 22.2, 22.1, 22.0, 21.9, 21.8]


def _extend(cfg: Config, on: bool = True) -> Config:
    return replace(cfg, revision=replace(cfg.revision, ar_extend=on))


@pytest.mark.parametrize("on", [True, False])
def test_ar_doi_len_dinh_nhip_hoi_cao_hon_truoc_st(on: bool) -> None:
    """Sau AR đầu (đỉnh phiên 45), giá điều chỉnh nông rồi lên đỉnh cao hơn ở phiên 53 mà chưa về vùng SC: bật `ar_extend` thì
    AR dời lên phiên 53 (biết ở phiên 56), AR cũ ghi đã dời; tắt thì giữ AR cũ."""
    from wyckoff.revision import _ar_events

    df, sc, cfg = _reaction_setup(_AR_FIRST + [22.5, 23.0, 23.2, 23.0, 22.8, 22.7, 22.6])
    ars, others = _ar_events(df, [sc], [], _extend(cfg, on))
    assert not others
    if not on:
        assert [a.idx for a in ars] == [45]
        return
    old, ar = ars          # AR cũ vẫn thuộc nhóm đã từng xác nhận, kết thúc bằng REVISED
    assert ar.idx == 53 and ar.confirmed_idx == 56 and ar.details["ar_high"] == df["high"].iloc[53]
    assert ar.details["extended_from"] == f"{df.index[45]:%Y-%m-%d}"
    assert old.idx == 45 and old.confirmed_idx == 48 and old.details["ar_high"] == df["high"].iloc[45]
    assert old.history[-1].status == EventStatus.REVISED and old.history[-1].idx == 56 and "dời lên đỉnh" in old.history[-1].reason


@pytest.mark.parametrize(("min_atr", "moved"), [(0.0, True), (5.0, False)])
def test_ar_chi_doi_khi_dinh_moi_vuot_du_xa(min_atr: float, moved: bool) -> None:
    """`ar_extend_min_atr`: đỉnh mới chỉ cao hơn AR hiện tại chút ít (dưới ngưỡng ATR) thì AR giữ nguyên (ví dụ VCI 28/08/2026 chỉ
    vượt 11/08 0,39 ATR)."""
    from wyckoff.revision import _ar_events

    df, sc, cfg = _reaction_setup(_AR_FIRST + [22.5, 23.0, 23.2, 23.0, 22.8, 22.7, 22.6])
    cfg = _extend(cfg, True)
    ars, _ = _ar_events(df, [sc], [], replace(cfg, revision=replace(cfg.revision, ar_extend_min_atr=min_atr)))
    assert [a.idx for a in ars] == ([45, 53] if moved else [45])


def test_ar_khong_doi_khi_gia_da_ve_vung_sc() -> None:
    """Giá về dải ST quanh đáy SC trước khi lên đỉnh cao hơn: đó là ST, AR giữ nguyên."""
    from wyckoff.revision import _ar_events

    df, sc, cfg = _reaction_setup(_AR_FIRST + [20.5, 20.0, 20.1, 21.5, 22.5, 23.0, 23.2, 23.0, 22.8, 22.7])
    (ar,), others = _ar_events(df, [sc], [], _extend(cfg))
    assert ar.idx == 45 and not others


def test_ar_moves_chi_dung_du_lieu_toi_phien_xet() -> None:
    """Cắt dữ liệu tại phiên trước khi đỉnh mới hoàn tất pivot thì chưa dời; đủ `k` phiên sau đỉnh mới dời."""
    from wyckoff.revision import _ar_events

    tail = _AR_FIRST + [22.5, 23.0, 23.2, 23.0, 22.8, 22.7, 22.6]
    df, sc, cfg = _reaction_setup(tail)
    (ar,), _ = _ar_events(df.iloc[:56], [sc], [], _extend(cfg))
    assert ar.idx == 45
    _, ar = _ar_events(df.iloc[:57], [sc], [], _extend(cfg))[0]
    assert ar.idx == 53


def _sow_sc_pair(sow_hist: list[tuple[EventStatus, int]], sc_conf: int):
    from wyckoff.detectors.events import _make_event
    from wyckoff.detectors.models import StatusChange
    from wyckoff.indicators.core import add_indicators

    df = add_indicators(_frame([20.0] * 60), Config().indicators)

    def mk(kind: EventType, h: list[tuple[EventStatus, int]]):
        conf = next((i for s, i in h if s == EventStatus.CONFIRMED), -1)
        return replace(_make_event(df, kind, 40, conf, None, {"scope": "breakdown"}),
                       history=tuple(StatusChange(s, i, df.index[i], "x") for s, i in h))
    return df, mk(EventType.SOW, sow_hist), mk(EventType.SC, [(EventStatus.CANDIDATE, 40), (EventStatus.CONFIRMED, sc_conf)])


def test_sow_cung_phien_sc_da_xac_nhan_bi_bac_bo_tai_phien_sc_xac_nhan() -> None:
    from wyckoff.revision import _sow_sc_conflicts

    df, sow, sc = _sow_sc_pair([(EventStatus.CANDIDATE, 40), (EventStatus.CONFIRMED, 42)], sc_conf=48)
    (out,), hit = _sow_sc_conflicts(df, [sow], [sc])
    assert hit == {40} and out.confirmed_idx == 42
    assert out.history[-1].status == EventStatus.INVALIDATED and out.history[-1].idx == 48 and "SC" in out.history[-1].reason
    # SOW bị bác bỏ muộn hơn vì lý do khác: thay bằng mốc SC xác nhận
    df, sow, sc = _sow_sc_pair([(EventStatus.CANDIDATE, 40), (EventStatus.CONFIRMED, 42), (EventStatus.INVALIDATED, 55)], sc_conf=48)
    (out,), _ = _sow_sc_conflicts(df, [sow], [sc])
    assert [h.idx for h in out.history] == [40, 42, 48]


def test_sow_con_cho_ma_sc_cung_phien_xac_nhan_truoc_thi_chua_tung_xac_nhan() -> None:
    """`sow_hold_bars` xác nhận SOW muộn hơn SC cùng phiên: SOW bị loại ngay tại phiên SC xác nhận."""
    from wyckoff.revision import _sow_sc_conflicts, _sows_after_sc

    df, sow, sc = _sow_sc_pair([(EventStatus.CANDIDATE, 40), (EventStatus.CONFIRMED, 55)], sc_conf=48)
    kept, late = _sows_after_sc([sow], [sc])
    (out,), hit = _sow_sc_conflicts(df, late, [sc])
    assert not kept and hit == {40} and out.confirmed_idx == -1
    assert [(h.status, h.idx) for h in out.history] == [(EventStatus.CANDIDATE, 40), (EventStatus.INVALIDATED, 48)]


def test_sow_da_bac_bo_truoc_sc_hoac_khac_phien_giu_nguyen() -> None:
    from wyckoff.revision import _sow_sc_conflicts

    df, sow, sc = _sow_sc_pair([(EventStatus.CANDIDATE, 40), (EventStatus.INVALIDATED, 44)], sc_conf=48)
    (out,), hit = _sow_sc_conflicts(df, [sow], [sc])
    assert out is sow and not hit
    (out,), hit = _sow_sc_conflicts(df, [replace(sow, idx=41)], [sc])
    assert not hit and out.history == sow.history


def test_st_cung_phien_spring_da_xac_nhan_bi_bac_bo() -> None:
    """ST và Spring cùng nến: khi Spring xác nhận, ST bị bác bỏ tại phiên đó; ST khác phiên giữ nguyên."""
    from wyckoff.revision import _st_spring_conflicts

    df, st, sp = _sow_sc_pair([(EventStatus.CANDIDATE, 39), (EventStatus.CONFIRMED, 40)], sc_conf=50)
    st, sp = replace(st, kind=EventType.ST), replace(sp, kind=EventType.SPRING)
    (out,), hit = _st_spring_conflicts(df, [st], [sp])
    assert hit == {40} and out.history[-1].status == EventStatus.INVALIDATED and out.history[-1].idx == 50
    assert "Spring" in out.history[-1].reason and out.history[:2] == st.history
    (out,), hit = _st_spring_conflicts(df, [replace(st, idx=41)], [sp])
    assert not hit and out.history == st.history


@pytest.mark.parametrize("on", [True, False])
def test_st_spring_conflict_cong_tac_trong_build_revision(monkeypatch, on: bool) -> None:
    import wyckoff.revision as rv

    called = []
    real = rv._st_spring_conflicts
    monkeypatch.setattr(rv, "_st_spring_conflicts", lambda *a: called.append(1) or real(*a))
    analyze(make_wyckoff_accumulation(), replace(Config(), revision=replace(Config().revision, st_spring_conflict=on)))
    assert bool(called) == on


@pytest.mark.parametrize("on", [True, False])
def test_sow_sc_conflict_cong_tac_trong_build_revision(monkeypatch, on: bool) -> None:
    """Bật `sow_sc_conflict`: SOW trùng phiên SC không làm nền LPSY; tắt thì giữ hành vi cũ."""
    import wyckoff.revision as rv

    called = []
    real = rv._sow_sc_conflicts
    monkeypatch.setattr(rv, "_sow_sc_conflicts", lambda *a: called.append(1) or real(*a))
    cfg = replace(Config(), revision=replace(Config().revision, sow_sc_conflict=on))
    analyze(make_wyckoff_distribution(), cfg)
    assert bool(called) == on


def _st_setup(tail: list[float], overrides: dict[int, float] | None = None, flip: bool = False, floor_at: int | None = None):
    """Cao trào phiên 40 (volume x4), AR đỉnh phiên 47, rồi `tail` từ phiên 51. `flip`: lật giá thành phía BC."""
    from wyckoff.detectors.events import _make_event
    from wyckoff.indicators.core import add_indicators

    closes = [20.0] * 40 + [19.0, 19.2, 19.3, 21.0, 21.6, 22.0, 22.3, 22.5, 22.3, 22.2, 22.1] + tail
    if flip:
        closes = [40.0 - x for x in closes]
    cfg = _cfg()
    df = add_indicators(_frame(closes, overrides={40: 4.0, **(overrides or {})}), cfg.indicators)
    kind, ar_kind = (EventType.BC, EventType.AR_D) if flip else (EventType.SC, EventType.AR)
    par = _make_event(df, kind, 40, 40, None, {})
    ar = _make_event(df, ar_kind, 47, 50, None, {("bc_date" if flip else "sc_date"): f"{df.index[40]:%Y-%m-%d}"})
    if floor_at is not None:
        df["floor_locked"] = False
        df.iloc[floor_at, df.columns.get_loc("floor_locked")] = True
    return df, par, ar, cfg


_ST_TAIL = [21.5, 20.8, 20.2, 19.6, 19.3, 19.2, 19.4, 19.9, 20.6, 21.0, 21.2]


def test_st_confirmed_when_zone_holds_and_price_reacts() -> None:
    from wyckoff.revision import _st_tests

    df, par, ar, cfg = _st_setup(_ST_TAIL)
    r = _st_tests(df, par, ar, "up", np.inf, cfg)[0]
    assert r["conf"] is not None and r["rej"] is None and r["idx"] <= r["conf"]
    assert r["volume_vs"] < 0.7 and r["stop"] - r["k"] >= 1      # kiểm tra có thể kéo dài nhiều phiên


def test_st_is_optional_and_needs_return_to_zone() -> None:
    from wyckoff.revision import _st_tests

    df, par, ar, cfg = _st_setup([21.9, 22.0, 21.8, 22.1] * 5)    # không quay lại vùng SC
    assert _st_tests(df, par, ar, "up", np.inf, cfg) == []


def test_st_rejected_on_climax_like_pressure_or_floor_lock() -> None:
    from wyckoff.revision import _st_tests

    i = 51 + 5
    df, par, ar, cfg = _st_setup(_ST_TAIL, overrides={i: 4.0})
    df.iloc[i, df.columns.get_loc("high")] = df["high"].iloc[i] + 3.0      # biên độ rộng hơn cao trào, volume như cao trào
    assert _st_tests(df, par, ar, "up", np.inf, cfg)[0]["rej"][1] == "pressure"
    df2, par2, ar2, cfg2 = _st_setup(_ST_TAIL, floor_at=i)
    assert _st_tests(df2, par2, ar2, "up", np.inf, cfg2)[0]["rej"][1] == "pressure"


def test_st_rejected_when_zone_is_pierced_deep_or_no_reaction() -> None:
    from wyckoff.revision import _st_tests

    df, par, ar, cfg = _st_setup([21.5, 20.8, 20.2, 19.6, 19.3, 16.0, 15.8])
    assert _st_tests(df, par, ar, "up", np.inf, cfg)[0]["rej"][1] == "deep"
    df, par, ar, cfg = _st_setup([21.5, 20.8, 20.2, 19.6, 19.3] + [19.3] * 14)
    assert _st_tests(df, par, ar, "up", np.inf, cfg)[0]["rej"][1] == "no_reaction"


def test_failed_st_does_not_invalidate_parent_and_later_st_possible() -> None:
    from wyckoff.revision import _st_tests

    tail = [21.5, 20.8, 20.2, 19.6, 19.3] + [19.3] * 14 + [21.0, 21.5, 21.8, 21.2, 20.5, 19.9, 19.4, 19.3, 19.9, 20.6, 21.0]
    df, par, ar, cfg = _st_setup(tail)
    res = _st_tests(df, par, ar, "up", np.inf, cfg)
    assert res[0]["rej"][1] == "no_reaction" and any(r["conf"] is not None for r in res[1:])


def test_distribution_st_mirrors_accumulation_st() -> None:
    from wyckoff.revision import _st_tests

    up = _st_setup(_ST_TAIL)
    down = _st_setup(_ST_TAIL, flip=True)
    a = _st_tests(*up[:3], "up", np.inf, up[3])[0]
    b = _st_tests(*down[:3], "down", np.inf, down[3])[0]
    assert (a["k"], a["conf"], a["rej"]) == (b["k"], b["conf"], b["rej"])


def test_st_events_follow_parent_rejection() -> None:
    from dataclasses import replace as dc_replace

    from wyckoff.detectors.models import StatusChange
    from wyckoff.revision import _st_events

    df, par, ar, cfg = _st_setup(_ST_TAIL)
    (st, *_), _ = _st_events(df, [], [par], [], [ar], cfg)
    assert st.kind == EventType.ST and st.details["st_definition"] and st.history[0].status == EventStatus.CANDIDATE
    known = st.confirmed_idx
    gone = dc_replace(par, history=par.history + (StatusChange(EventStatus.INVALIDATED, known + 1, df.index[known + 1], "x"),))
    (st2, *_), _ = _st_events(df, [], [gone], [], [ar], cfg)
    assert st2.history[-1].status == EventStatus.INVALIDATED


def test_multi_bar_spring_marked_at_session_with_lowest_high() -> None:
    res, found = _dip([19.8, 19.6, 19.3, 19.7, 20.4, 20.5], overrides={4: 3.0})
    e = found[0]
    assert e.details["recovery_bars"] == 5 and e.idx == len(_DIP_HEAD) + 2     # high thấp nhất, không phải phiên xuyên đầu tiên
    assert e.details["penetration_date"] == f"{res.df.index[len(_DIP_HEAD)]:%Y-%m-%d}"
    assert e.details["lowest_low"] == res.df["low"].iloc[len(_DIP_HEAD):len(_DIP_HEAD) + 5].min()


def test_spring_test_follows_spring_rejection() -> None:
    res, found = _dip([19.7, 19.7, 19.7, 20.1, 20.0, 20.0, 20.1, 18.0, 17.5, 17.0], overrides={0: 3.0})
    assert res.revision.status_of(found[0]) == REJECTED
    t = next(x for x in res.revision.events if x.kind == EventType.TEST and x.details.get("spring_date") == f"{found[0].date:%Y-%m-%d}")
    assert res.revision.status_of(t) == REJECTED


def _second_dip(recover_at: int, volume_mult: float = 3.0) -> pd.DataFrame:
    """Thoát xuống, quay lại range, low lại thủng support 20 và hồi ở phiên thứ `recover_at`, tính cả phiên thủng."""
    head = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 20.5, 20.6, 20.7, 20.6, 20.5, 20.6]
    dip = [19.7] * (recover_at - 1) + [20.8]
    closes = head + dip + [20.8, 20.7]
    return _frame(closes, overrides={len(head) + recover_at - 1: volume_mult})


def _quick(res) -> list:
    return [e for e in res.revision.events if e.details.get("spring_type") == "quick"]


def test_quick_spring_confirmed_on_recovery_with_demand() -> None:
    res = analyze(_second_dip(4), _cfg())
    found = _quick(res)
    assert len(found) == 1
    e = found[0]
    assert e.kind == EventType.SPRING and e.details["recovery_bars"] == 4 and e.details["bars_below_support"] == 3
    assert res.revision.status_of(e) == CONFIRMED
    assert res.revision.assessments[e.event_id][0].status == POTENTIAL


def test_spring_speed_label_follows_bars_to_reclaim() -> None:
    assert not _quick(analyze(_second_dip(5), _cfg()))              # quá 4 phiên: nhãn kéo dài
    late = [e for e in analyze(_second_dip(5), _cfg()).revision.events if e.kind == EventType.SPRING and e.details["spring_type"] == "extended"]
    assert late and late[-1].details["recovery_bars"] == 5


_DIP_HEAD = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 20.5, 20.6, 20.7, 20.6, 20.5, 20.6]


def _dip(after: list[float], overrides: dict[int, float] | None = None):
    """Cú xuyên support 20 sau khi range đã thoát rồi quay lại; `overrides`: vị trí trong `after` -> bội số volume."""
    frame = _frame(_DIP_HEAD + after, overrides={len(_DIP_HEAD) + i: m for i, m in (overrides or {}).items()})
    res = analyze(frame, _cfg())
    b = len(_DIP_HEAD)
    return res, [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SPRING and e.idx >= b]


def test_spring_fails_without_demand_reaction_after_reclaim() -> None:
    _, found = _dip([19.7, 19.7, 19.7] + [20.1] * 18)
    assert len(found) == 1 and "không có phản ứng cầu" in found[0].history[-1].reason


def test_spring_candidate_stays_open_until_reaction() -> None:
    res, found = _dip([19.7, 19.7, 19.7, 20.1])
    assert len(found) == 1 and res.revision.status_of(found[0]) == POTENTIAL


def test_spring_fails_when_support_not_reclaimed_or_new_low() -> None:
    _, found = _dip([19.7] * 16)
    assert found and found[0].history[-1].status == EventStatus.INVALIDATED
    _, found = _dip([19.7, 19.7, 19.7, 20.1, 19.0, 19.0])
    assert found and "đáy mới" in found[0].history[-1].reason


_NEW_LOW_DIP = [19.7, 19.7, 19.7, 20.1, 19.0, 19.0, 19.2, 20.8, 20.8, 20.7]   # xuyên, lấy lại, đáy mới, lấy lại có demand


def _dip_cfg(restart: bool) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, spring_new_low_restart=restart))


@pytest.mark.parametrize("on", [True, False])
def test_spring_that_bai_vi_day_moi_thi_phien_day_moi_la_cu_xuyen_moi(on: bool) -> None:
    """Spring đầu thất bại vì đáy mới 19,0 sau khi lấy lại hỗ trợ. Bật `spring_new_low_restart`: phiên đáy mới mở cú xuyên mới,
    lấy lại hỗ trợ với phiên demand thì Spring xác nhận; tắt: cú xuyên này bị bỏ qua như cũ (phiên trước đang dưới hỗ trợ)."""
    b = len(_DIP_HEAD)
    frame = _frame(_DIP_HEAD + _NEW_LOW_DIP, overrides={b + 7: 3.0})
    res = analyze(frame, _dip_cfg(on))
    found = sorted((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SPRING and e.idx >= b), key=lambda e: e.idx)
    assert "đáy mới" in found[0].history[-1].reason and found[0].history[-1].idx == b + 4
    if not on:
        assert len(found) == 1
        return
    first, second = found
    assert pd.Timestamp(second.details["penetration_date"]) == frame.index[b + 4]
    assert res.revision.status_of(second) == CONFIRMED and second.confirmed_idx == b + 7
    assert second.details["lowest_low"] < first.details["lowest_low"]


def test_spring_cu_xuyen_moi_sau_day_moi_khong_look_ahead() -> None:
    """Trạng thái Spring tại từng phiên quanh lần thất bại và cú xuyên mới khớp lần chạy cắt dữ liệu."""
    b = len(_DIP_HEAD)
    frame = _frame(_DIP_HEAD + _NEW_LOW_DIP, overrides={b + 7: 3.0})
    cfg = _dip_cfg(True)
    full = analyze(frame, cfg).revision
    for t in range(b, len(frame)):
        cut = analyze(frame.iloc[:t + 1], cfg).revision
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, t
        for eid, hist in cut.assessments.items():
            if eid in full.assessments:
                now = next((v.status for v in reversed(full.assessments[eid]) if v.idx <= t), None)
                assert now == hist[-1].status, (t, eid)


_RANGE_HEAD = _range_closes()                     # range 20–22 xác nhận ở phiên 41, chưa có Spring nào
_SPRING_FIRST = [19.7, 19.7, 19.7, 20.8, 20.8, 20.7, 20.6, 20.6, 20.5, 20.4, 20.3]   # Spring, demand ở phiên thứ 3


def _spring_cfg(on: bool) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, spring_at_lowest_low=on, spring_test_below_support=on))


def _two_dips(second: list[float], demand_at: int) -> tuple[pd.DataFrame, int]:
    """Range sạch, Spring (đáy 19,50 ở phiên b+1), rồi cú xuyên thứ hai `second` với phiên demand ở vị trí `demand_at`."""
    b = len(_RANGE_HEAD)
    df = _frame(_RANGE_HEAD + _SPRING_FIRST + second, overrides={b + 3: 3.0, b + len(_SPRING_FIRST) + demand_at: 3.0})
    df.loc[df.index[b + 1], "low"] = 19.5
    return df, b


def _spring_like(res, b: int) -> list:
    return sorted((e for e in res.revision.events + res.revision.candidates if e.kind in (EventType.SPRING, EventType.TEST) and e.idx >= b),
                  key=lambda e: e.idx)


@pytest.mark.parametrize("on", [True, False])
def test_spring_dat_tai_phien_ru_bo_low_thap_nhat(on: bool) -> None:
    """Xuyên nhiều phiên: bật `spring_at_lowest_low` thì Spring đặt tại phiên low thấp nhất (phiên rũ bỏ); tắt thì phiên high thấp nhất."""
    b = len(_RANGE_HEAD)
    df = _frame(_RANGE_HEAD + [19.8, 19.6, 19.5, 19.4, 20.4, 20.5], overrides={b + 4: 3.0})
    df.loc[df.index[b + 1], "low"] = 18.8
    (sp,) = [e for e in analyze(df, _spring_cfg(on)).revision.events if e.kind == EventType.SPRING and e.idx >= b]
    assert sp.idx == (b + 1 if on else b + 3) and sp.details["lowest_low"] == 18.8
    assert sp.details["penetration_date"] == f"{df.index[b]:%Y-%m-%d}" and sp.confirmed_idx == b + 4


def test_shakeout_bar_bang_nhau_lay_volume_lon_hon() -> None:
    from wyckoff.revision import _shakeout_bar

    low, vol = np.array([5.0, 4.0, 4.0, 4.5]), np.array([1.0, 2.0, 3.0, 9.0])
    assert _shakeout_bar([0, 1, 2, 3], low, vol) == 2
    assert _shakeout_bar([0, 1, 2, 3], low, np.ones(4)) == 1


@pytest.mark.parametrize("on", [True, False])
def test_cu_xuyen_sau_spring_day_cao_hon_la_spring_test(on: bool) -> None:
    """Sau Spring đã xác nhận, cú xuyên hỗ trợ thứ hai có đáy 19,75 trên đáy Spring 19,50 rồi lấy lại với phiên demand:
    bật `spring_test_below_support` thì là Spring Test xuyên hỗ trợ; tắt thì là Spring thứ hai như cũ."""
    df, b = _two_dips([19.8, 19.85, 20.8, 20.8, 20.7], demand_at=2)
    res = analyze(df, _spring_cfg(on))
    found = _spring_like(res, b)
    if not on:
        assert [e.kind for e in found] == [EventType.SPRING, EventType.SPRING]
        return
    sp, test = found
    assert sp.kind == EventType.SPRING and test.kind == EventType.TEST and test.details["test_form"] == "below_support"
    k = b + len(_SPRING_FIRST)
    assert test.idx == k and test.confirmed_idx == k + 2 and res.revision.status_of(test) == CONFIRMED
    assert test.details["spring_date"] == f"{sp.date:%Y-%m-%d}" and test.details["lowest_low"] > sp.details["lowest_low"]
    assert test.history[0].status == EventStatus.CANDIDATE and "giữ trên đáy Spring" in test.history[0].reason
    assert sum(e.kind == EventType.SPRING for e in found) == 1


def test_cu_xuyen_thung_day_spring_khong_con_la_test() -> None:
    """Cú xuyên thứ hai thủng đáy Spring: không phải Test; từ phiên thủng xét như cú xuyên mới (Spring mới)."""
    df, b = _two_dips([19.8, 19.3, 19.2, 20.8, 20.8, 20.7], demand_at=3)
    res = analyze(df, _spring_cfg(True))
    found = _spring_like(res, b)
    assert not [e for e in found if e.kind == EventType.TEST and e.details.get("test_form") == "below_support"
                and res.revision.status_of(e) == CONFIRMED]
    last = found[-1]
    assert last.kind == EventType.SPRING and res.revision.status_of(last) == CONFIRMED and last.details["lowest_low"] < 19.5


def test_spring_test_xuyen_ho_tro_khong_look_ahead() -> None:
    df, _ = _two_dips([19.8, 19.85, 20.8, 20.8, 20.7], demand_at=2)
    cfg = _spring_cfg(True)
    full = analyze(df, cfg).revision
    for t in range(len(_RANGE_HEAD), len(df)):
        cut = analyze(df.iloc[:t + 1], cfg).revision
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, t
        for eid, hist in cut.assessments.items():
            if eid in full.assessments:
                now = next((v.status for v in reversed(full.assessments[eid]) if v.idx <= t), None)
                assert now == hist[-1].status, (t, eid)


# --------------------------------------------------------- Spring theo quy tắc chặt (`spring_strict`, #107, docs/h10-preregistration.md)

def _strict_cfg(on: bool = True) -> Config:
    cfg = _spring_cfg(True)
    return replace(cfg, revision=replace(cfg.revision, spring_strict=on, spring_new_low_restart=True))


def _strict(after: list[float], on: bool = True, volumes: dict[int, float] | None = None, bars: dict[int, dict[str, float]] | None = None,
            prior_wick: float | None = None):
    """Range 20–22 rồi cú xuyên `after`. `volumes`, `bars`: vị trí trong `after` -> bội số volume, giá trị nến ghi đè.
    `prior_wick`: low của một phiên lúc range hình thành. Trả về (frame, kết quả, mốc phiên đầu của `after`, các Spring)."""
    b = len(_RANGE_HEAD)
    df = _frame(_RANGE_HEAD + after, overrides={b + i: m for i, m in (volumes or {}).items()})
    for i, cols in (bars or {}).items():
        for k, v in cols.items():
            df.loc[df.index[b + i], k] = v
    if prior_wick is not None:
        df.loc[df.index[28], "low"] = prior_wick
    res = analyze(df, _strict_cfg(on))
    found = sorted((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SPRING and e.idx >= b), key=lambda e: e.idx)
    return df, res, b, found


def test_spring_strict_mac_dinh_tat_chi_bat_o_v3_va_h10() -> None:
    assert not Config().revision.spring_strict and not load_config("config/default.yaml").revision.spring_strict
    assert load_config("config/h10.yaml").revision.spring_strict
    assert load_config("config/v3.yaml").revision.spring_strict        # bật cho dashboard từ 25/12/2026


def test_spring_strict_khong_xac_nhan_ngay_phien_lay_lai_ho_tro() -> None:
    """Phiên lấy lại hỗ trợ là phiên cầu mạnh: quy tắc cũ xác nhận ngay; quy tắc chặt chờ phiên sau close vượt high phiên đó."""
    after = [19.7, 19.7, 19.7, 20.4, 20.4, 20.7]
    _, _, b, (old,) = _strict(after, on=False, volumes={3: 3.0})
    assert old.confirmed_idx == b + 3
    _, res, b, (sp,) = _strict(after, volumes={3: 3.0})
    assert sp.confirmed_idx == b + 5 and "close vượt high 20,45" in sp.details["confirmation"]
    assert sp.history[0].status == EventStatus.CANDIDATE and res.revision.status_of(sp) == CONFIRMED
    assert sp.details["recovery_date"] == f"{res.df.index[b + 3]:%Y-%m-%d}"
    # Dừng ở phiên lấy lại hỗ trợ: còn là ứng viên
    _, res, _, (sp,) = _strict(after[:4], volumes={3: 3.0})
    assert res.revision.status_of(sp) == POTENTIAL


def test_spring_strict_xac_nhan_bang_phien_cau_sau_phien_lay_lai() -> None:
    _, _, b, (sp,) = _strict([19.7, 19.7, 20.3, 20.15, 20.32], volumes={4: 3.0})
    assert sp.confirmed_idx == b + 4 and sp.details["confirmation"] == "phiên demand trên hỗ trợ"


def test_spring_strict_can_thung_day_cu_cua_range() -> None:
    """Hỗ trợ theo close là 20 nhưng range từng có râu tới 19,3: cú xuyên tới 19,65 chưa thủng đáy cũ nên không phải Spring."""
    after = [19.7, 19.7, 19.7, 20.4, 20.7, 20.8]
    _, _, _, old = _strict(after, on=False, prior_wick=19.3)
    assert len(old) == 1
    _, _, _, found = _strict(after, prior_wick=19.3)
    assert not found
    # Cùng cú xuyên, một phiên xuống 19,0: đã thủng đáy cũ
    _, _, b, (sp,) = _strict(after, prior_wick=19.3, bars={1: {"low": 19.0}})
    assert sp.idx == b + 1 and sp.details["prior_low"] == 19.3 and sp.details["undercut_atr"] > 0


def test_spring_strict_phien_cung_manh_chi_xac_nhan_bang_test() -> None:
    """Phiên xuyên volume 3 lần, biên độ rộng, đóng cửa sát đáy: phiên cầu và close vượt high không đủ, cần Test."""
    supply = {0: {"open": 20.6, "high": 20.6}}
    no_test = [19.3, 19.4, 20.3, 20.5, 20.8, 21.0]
    _, res, _, (sp,) = _strict(no_test, volumes={0: 3.0, 4: 3.0}, bars=supply)
    assert sp.details["supply_bar"] and res.revision.status_of(sp) == POTENTIAL
    _, _, b, (calm,) = _strict(no_test, volumes={4: 3.0}, bars=supply)      # cùng giá, volume thường: không phải phiên cung mạnh
    assert not calm.details["supply_bar"] and calm.confirmed_idx == b + 3
    _, res, b, (sp,) = _strict(no_test + [20.6, 20.1, 20.05], volumes={0: 3.0, 4: 3.0}, bars=supply)
    assert sp.details["confirmation"].startswith("Test") and res.revision.status_of(sp) == CONFIRMED and sp.confirmed_idx > b + 5


def test_spring_strict_dong_cua_lai_duoi_ho_tro_thi_phai_lay_lai_lan_nua() -> None:
    """Lấy lại hỗ trợ ở phiên 3, phiên 4 đóng cửa lại dưới hỗ trợ (chưa đáy mới), phiên 5 lấy lại, phiên 6 vượt high phiên 5."""
    df, _, b, (sp,) = _strict([19.4, 19.6, 20.2, 19.8, 20.3, 20.6])
    assert sp.details["recovery_date"] == f"{df.index[b + 4]:%Y-%m-%d}" and sp.details["recovery_bars"] == 5
    assert sp.confirmed_idx == b + 5
    _, _, b, (sp,) = _strict([19.4, 19.6, 20.2] + [19.8] * 14)
    assert sp.history[-1].status == EventStatus.INVALIDATED and sp.history[-1].idx == b + 14
    assert "đóng cửa lại dưới hỗ trợ" in sp.history[-1].reason


@pytest.mark.parametrize("after, kw", [
    ([19.7, 19.7, 19.7, 20.4, 20.4, 20.7, 20.8], {"volumes": {3: 3.0}}),
    ([19.4, 19.6, 20.2, 19.8, 20.3, 20.6, 20.2, 20.1], {}),
    ([19.3, 19.4, 20.3, 20.5, 20.8, 21.0, 20.6, 20.1, 20.05], {"volumes": {0: 3.0, 4: 3.0}, "bars": {0: {"open": 20.6, "high": 20.6}}}),
    ([19.7, 19.7, 20.2, 20.2, 19.0, 19.2, 20.3, 20.6], {}),
])
def test_spring_strict_khong_look_ahead(after: list[float], kw: dict) -> None:
    """Sự kiện và trạng thái tại từng phiên khớp lần chạy cắt dữ liệu ở phiên đó. Chỉ so sự kiện theo định nghĩa mới: ứng viên của nhật ký
    (`detect_spring`) giữ nhãn riêng tới khi nhật ký xác nhận, như trước #107."""
    df, res, b, _ = _strict(after, **kw)
    full = res.revision
    own = {e.event_id for e in full.events + full.candidates}
    for t in range(b - 1, len(df)):
        cut = analyze(df.iloc[:t + 1], _strict_cfg()).revision
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, t
        for eid, hist in cut.assessments.items():
            if eid in own:
                now = next((v.status for v in reversed(full.assessments[eid]) if v.idx <= t), None)
                assert now == hist[-1].status, (t, eid)


@pytest.mark.parametrize("strict", [False, True])
def test_spring_bi_thay_khong_phu_thuoc_viec_ve_sau_bi_bac_bo(strict: bool) -> None:
    """Spring thứ hai có đáy thấp hơn thay Spring trước ngay lúc xác nhận, kể cả khi về sau Spring trước cũng thủng đáy (VHM 31/10/2024)."""
    after = [19.6, 20.3, 20.7, 20.6, 19.5, 20.3, 20.7, 20.6, 20.5, 20.4, 19.9, 19.0, 18.0, 17.5]
    df, res, b, found = _strict(after, on=strict)
    first, second = (e for e in found if e.confirmed_idx >= 0)
    end = first.history[-1]
    assert second.details["lowest_low"] < first.details["lowest_low"] and second.idx - first.idx < Config().spring.merge_bars
    assert end.status == EventStatus.INVALIDATED and end.idx == second.confirmed_idx and "đáy thấp hơn" in end.reason
    cut = analyze(df.iloc[:second.confirmed_idx + 1], _strict_cfg(strict)).revision
    assert [(h.status, h.idx) for h in next(e for e in cut.events if e.event_id == first.event_id).history] == [(h.status, h.idx) for h in first.history]


# Spring xác nhận bằng Test ở phiên low 19,8 còn dưới hỗ trợ 20; phiên sau xuống 19,3 rồi đóng cửa 20,2 (ca ABB 12/11/2026)
_OPEN_RUN = ([19.7, 20.4, 20.1, 20.2, 20.3, 20.7, 20.8], {"volumes": {0: 3.0, 2: 0.5, 3: 3.0}, "bars": {2: {"low": 19.8}, 3: {"low": 19.3}}})
# Spring đáy 19,35; Spring Test xuyên hỗ trợ xác nhận bằng phiên cầu low 19,7; phiên sau xuống 19,0
_OPEN_TEST_RUN = ([19.4, 20.3, 20.7, 20.6, 19.8, 20.4, 20.2, 20.3, 20.7, 20.8],
                  {"volumes": {5: 3.0, 6: 3.0}, "bars": {5: {"low": 19.7, "open": 19.8}, 6: {"low": 19.0}}})


def _deeper(case: tuple[list[float], dict], on: bool, strict: bool = True, upto: int | None = None):
    after, kw = case
    df, _, b, _ = _strict(after, on=strict, **kw)
    cfg = _strict_cfg(strict)
    cfg = replace(cfg, revision=replace(cfg.revision, spring_deeper_low_restart=on))
    df = df.iloc[:upto] if upto else df
    return df, analyze(df, cfg).revision, b


def _springs_from(rv, b: int) -> list:
    return sorted((e for e in rv.events + rv.candidates if e.kind == EventType.SPRING and e.idx >= b), key=lambda e: e.idx)


@pytest.mark.parametrize("strict", [False, True])
def test_spring_thung_day_ngay_sau_xac_nhan_la_cu_xuyen_moi(strict: bool) -> None:
    """Cú xuyên còn dở ở phiên xác nhận: phiên sau thủng đáy Spring mở cú xuyên mới, Spring mới thay Spring trước khi được xác nhận."""
    _, off, b = _deeper(_OPEN_RUN, False, strict)
    assert [e.idx for e in _springs_from(off, b)] == [b] and off.status_of(_springs_from(off, b)[0]) == CONFIRMED
    _, on, b = _deeper(_OPEN_RUN, True, strict)
    first, second = _springs_from(on, b)
    assert first.confirmed_idx <= b + 2 and second.idx == b + 3 and second.details["lowest_low"] == 19.3
    assert on.status_of(second) == CONFIRMED and on.status_of(first) == REJECTED
    assert first.history[-1].idx == second.confirmed_idx and "đáy thấp hơn" in first.history[-1].reason


def test_spring_test_con_do_roi_thung_day_spring_la_cu_xuyen_moi() -> None:
    _, off, b = _deeper(_OPEN_TEST_RUN, False)
    assert [e.idx for e in _springs_from(off, b)] == [b]
    _, on, b = _deeper(_OPEN_TEST_RUN, True)
    tests = [e for e in on.events if e.kind == EventType.TEST and e.details.get("test_form") == "below_support"]
    assert [e.confirmed_idx for e in tests] == [b + 5]
    assert [e.idx for e in _springs_from(on, b)] == [b, b + 6]


def test_cu_xuyen_con_do_giu_tren_day_spring_khong_mo_cu_xuyen_moi() -> None:
    """Phiên sau xác nhận vẫn dưới hỗ trợ nhưng giữ trên đáy Spring: cùng một lần kiểm tra, không thêm nhãn."""
    after, kw = _OPEN_RUN
    case = (after, {**kw, "bars": {2: {"low": 19.8}, 3: {"low": 19.75}}})
    keys = [{(e.event_id, e.confirmed_idx) for e in _deeper(case, on)[1].events} for on in (False, True)]
    assert keys[0] == keys[1]


@pytest.mark.parametrize("case", [_OPEN_RUN, _OPEN_TEST_RUN])
def test_thung_day_ngay_sau_xac_nhan_khong_look_ahead(case: tuple[list[float], dict]) -> None:
    df, full, b = _deeper(case, True)
    own = {e.details["penetration_date"]: e for e in _springs_from(full, b)}
    for t in range(b, len(df)):
        _, cut, _ = _deeper(case, True, upto=t + 1)
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, t
        for e in _springs_from(cut, b):
            assert [(h.status, h.idx) for h in e.history] == [(h.status, h.idx) for h in own[e.details["penetration_date"]].history if h.idx <= t], t


def test_spring_strict_khong_doi_nhat_ky() -> None:
    """Lớp chỉ ghi nhận: sự kiện, pha và điểm tin cậy của nhật ký giống nhau khi bật và khi tắt."""
    for df in (make_wyckoff_accumulation(), _strict([19.7, 19.7, 20.3, 20.6])[0]):
        on, off = analyze(df, _strict_cfg()), analyze(df, _strict_cfg(False))
        assert [(e.kind, e.idx, e.confirmed_idx) for e in on.events] == [(e.kind, e.idx, e.confirmed_idx) for e in off.events]
        pd.testing.assert_frame_equal(on.phases.series, off.phases.series)


def test_plain_breakdown_is_not_spring() -> None:
    _, found = _dip([19.6, 19.2, 18.8, 18.4, 18.0, 17.6, 17.2])    # đóng cửa gần đáy liên tục, không từ chối giá thấp
    assert not found


def test_high_volume_spring_is_valid_and_confirmed_by_test() -> None:
    res, found = _dip([19.7, 19.7, 19.7, 20.1, 20.0, 20.0], overrides={0: 3.0})
    e = found[0]
    assert res.revision.status_of(e) == CONFIRMED and e.details["volume_profile"] == "cao" and e.details["confirmation"].startswith("Test")
    assert [t for t in res.revision.events if t.kind == EventType.TEST and t.details.get("spring_date") == f"{e.date:%Y-%m-%d}"]


def _early_cfg(on: bool = True) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, early_penetration=on))


def test_early_start_lui_ve_dau_cu_xuyen_dang_dien_ra() -> None:
    from wyckoff.revision import _early_start, _known_from

    below = {12, 13, 14}.__contains__
    assert _early_start(15, 10, below, False, 30) == (15, None)          # tắt: như cũ
    assert _early_start(15, 10, below, True, 30) == (12, 12)             # phiên 14 đang xuyên: lùi về 12
    assert _early_start(15, 10, {16}.__contains__, True, 30) == (15, None)
    assert _early_start(15, 10, lambda j: True, True, 30) == (11, 11)    # không lùi qua phiên xác nhận range
    assert _early_start(15, 10, below, True, 14) == (15, None)           # dữ liệu chưa tới mốc (range xác nhận sát phiên cuối)
    assert _known_from(15, 12, 13, (14, "x")) == (15, 15, (15, "x"))
    assert _known_from(15, 16, None, None) == (16, None, None)


def _early_dip_frame(dip: list[float], after: list[float], demand_at: int) -> tuple[pd.DataFrame, int]:
    """Range dao động 20–22; cú xuyên support bắt đầu 2 phiên sau phiên xác nhận range. Trả về (frame, mốc mở cửa sổ b0)."""
    base = _range_closes()
    conf = next(r for r in analyze(_frame(base), _cfg()).ranges).confirmed_idx
    head = base[:conf + 2]
    df = _frame(head + dip + after, overrides={len(head) + demand_at: 3.0})
    return df, conf + Config().spring.min_bars_after_confirm


def test_spring_xuyen_truoc_moc_5_phien_van_duoc_xet() -> None:
    """Cú xuyên bắt đầu trong 5 phiên đầu sau xác nhận range và còn kéo dài khi cửa sổ mở: trước đây bị bỏ qua không dấu vết."""
    df, b0 = _early_dip_frame([19.7] * 6, [20.8, 20.8, 20.7], demand_at=6)

    def springs(res) -> list:
        return [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SPRING]

    assert not springs(analyze(df, _early_cfg(False)))
    assert not springs(analyze(df.iloc[:b0 - 1], _early_cfg()))      # dữ liệu dừng trước mốc: chưa xét, không lỗi
    (e,) = springs(analyze(df, _early_cfg()))
    assert pd.Timestamp(e.details["penetration_date"]) < df.index[b0]
    assert all(h.idx >= b0 for h in e.history)                   # trạng thái chỉ biết từ khi cửa sổ mở
    assert e.history[1].status == EventStatus.CONFIRMED


def test_ut_vuot_truoc_moc_5_phien_van_duoc_xet() -> None:
    base = _range_closes()
    conf = next(r for r in analyze(_frame(base), _cfg()).ranges).confirmed_idx
    head = base[:conf + 2]
    df = _frame(head + [22.3] * 5 + [21.6, 21.2, 20.9, 20.7, 20.6, 20.6])
    b0 = conf + Config().revision.ut_min_bars_after_confirm
    assert not _ups(analyze(df, _early_cfg(False)))
    (e,) = _ups(analyze(df, _early_cfg()))
    assert pd.Timestamp(e.details["penetration_date"]) < df.index[b0] and all(h.idx >= b0 for h in e.history)


def test_quick_spring_rejected_when_close_breaks_low() -> None:
    df = _second_dip(4)
    tail = df.iloc[[-1]].copy()
    tail.index = pd.bdate_range(df.index[-1] + pd.offsets.BDay(1), periods=1)
    tail[["open", "high", "low", "close"]] = [20.7, 20.7, 17.5, 17.6]
    res = analyze(pd.concat([df, tail]), _cfg())
    e = _quick(res)[0] if _quick(res) else None
    assert e is not None and res.revision.status_of(e) == REJECTED


def test_range_box_extends_to_last_bar_while_structure_is_current() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    res = analyze(_second_dip(4), _cfg())
    rid = res.reopened_range_id()
    assert rid == _exit_range(res).range_id
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    box = next(r for r in view["ranges"] if r["id"] == rid)
    assert box["i1"] == len(res.df) - 1 and box["active"] is False
    assert any(c["kind"] == "Spring" and c["status"] == CONFIRMED and c["i"] == _quick(res)[0].idx for c in view["chart_events"])
    assert any("hồi phục nhanh" in x["text"] for x in view["events"])


def test_view_has_ema_cross_data() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    res = analyze(_second_dip(4), _cfg())
    v = build_view(res, build_payload(res, "X"), "X", "1D")
    assert v["ema_periods"] == [9, 21]
    assert v["bars"][0]["ema_fast"] is None and v["bars"][-1]["ema_fast"] is not None and v["bars"][19]["ema_slow"] is None
    close = res.df["close"]
    assert v["bars"][-1]["ema_slow"] == pytest.approx(close.ewm(span=21, adjust=False).mean().iloc[-1], abs=1e-3)
    for x in v["ema_crosses"]:
        now, before = v["bars"][x["i"]], v["bars"][x["i"] - 1]
        assert (now["ema_fast"] > now["ema_slow"]) == x["up"] and (before["ema_fast"] > before["ema_slow"]) != x["up"]


def test_stage_strip_follows_range_box() -> None:
    from wyckoff.web.viewmodel import stage_segments

    res = analyze(_second_dip(4), _cfg())
    segs = stage_segments(res)
    r = _exit_range(res)
    at = lambda i: next(s for s in segs if s["i0"] <= i <= s["i1"])    # noqa: E731
    assert at(r.start_idx)["kind"] == "range"                          # từ đầu range, không phải từ phiên xác nhận range
    assert at(len(res.df) - 1) == at(r.start_idx + 1) or at(len(res.df) - 1)["kind"] == "range"   # còn là cấu trúc hiện tại: kéo đến phiên cuối
    assert sorted((s["i0"], s["i1"]) for s in segs) == [(s["i0"], s["i1"]) for s in segs]
    assert all(a["i1"] < b["i0"] for a, b in zip(segs, segs[1:]))      # không chồng lấn
    assert not any(a["kind"] == b["kind"] and a["label"] == b["label"] for a, b in zip(segs, segs[1:]))   # cùng nhãn thì gộp


def test_candidate_structure_overlays_strip() -> None:
    from wyckoff.web.viewmodel import stage_segments

    closes = DECLINE + _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 20.5, 20.6, 20.7, 20.6, 20.5, 20.6]
    res = analyze(_frame(closes), _cfg())
    rid = _exit_range(res).range_id
    v = res.revision.primary_of(rid)[0]
    assert v is not None
    seg = next(s for s in stage_segments(res) if s["i0"] <= v.start_idx <= s["i1"])
    if v.status == POTENTIAL:
        assert seg["kind"] == "accumulation_potential" and seg["label"] == "Accumulation?"
    assert seg["kind"] != "none"


def test_explanation_follows_stage_card_when_structure_is_live() -> None:
    from wyckoff.agent.payload import build_payload, stage_conclusion
    from wyckoff.agent.report import template_explanation
    from wyckoff.agent.validate import validate_explanation
    from wyckoff.web.viewmodel import build_view

    n = len(DECLINE) + len(_range_closes())
    closes = DECLINE + _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0]
    res = analyze(_frame(closes, overrides={n + 8: 3.0}), _cfg())
    payload = build_payload(res, "X")
    assert payload["current_stage"]["stage"] == "Markdown" and payload["current_phase"]["phase"] != payload["revision"]["phase"]["phase"]
    c = stage_conclusion(payload)
    assert c is not None and payload["revision"]["trend"]["status"] == REJECTED
    view = build_view(res, payload, "X", "1D")
    t = template_explanation(payload)
    assert c["title"] == view["stage"]["title"] and t["summary"].startswith(f"Giai đoạn: {c['title']}")
    assert "Trending Down" not in t["summary"] and "vô hiệu" not in t["summary"] and "đã bị bác bỏ" in t["summary"]
    assert validate_explanation(t, payload) == []
    # Nêu nhãn của nhật ký thay vì kết luận của thẻ thì không qua kiểm tra
    bad = {**t, "summary": t["summary"].replace(c["title"], "Trending Down")}
    assert any("loại cấu trúc" in e for e in validate_explanation(bad, payload))
    assert view["target_down"] is None                                  # mục tiêu theo cấu trúc còn hiệu lực, không theo xu hướng đã bác bỏ
    assert c["phase"] != "C" or view["target"] is not None


def test_explanation_keeps_log_view_without_live_structure() -> None:
    from wyckoff.agent.payload import build_payload, stage_conclusion
    from wyckoff.agent.report import template_explanation
    from wyckoff.agent.validate import validate_explanation

    res = analyze(_frame(_rebreak_closes(4)), _cfg())   # Markdown được mở lại, còn đứng
    payload = build_payload(res, "X")
    assert stage_conclusion(payload) is None
    t = template_explanation(payload)
    assert "Trending Down (Markdown tiềm năng)" in t["summary"] and validate_explanation(t, payload) == []


def test_range_box_stops_when_markdown_stands() -> None:
    res = analyze(_frame(_rebreak_closes(4)), _cfg())    # Markdown được mở lại, còn đứng
    assert res.reopened_range_id() is None


def test_watch_window_counts_from_last_close_in_range() -> None:
    from wyckoff.revision import _watch_stop

    c = np.array([19.0] * 5 + [20.5] * 3 + [19.0] * 20)      # support 20, resistance 22; trong range ở phiên 5, 6, 7
    assert _watch_stop(c, 2, 20.0, 22.0, 4, len(c) - 1) == 11      # 7 + 4
    assert _watch_stop(c[:5], 2, 20.0, 22.0, 2, 4) == 4            # không quay lại: x + 2
    assert _watch_stop(np.array([19.0] * 40), 2, 20.0, 22.0, 30, 39) == 32
    assert _watch_stop(c, 2, 20.0, 22.0, 4, 9) == 9                # không vượt giới hạn
    above = np.array([19.0, 20.5] + [23.0] * 20)                   # trên resistance không được tính là trong range
    assert _watch_stop(above, 0, 20.0, 22.0, 4, 21) == 5


def _downtrend(start: float = 19.6, legs: int = 5) -> tuple[list[float], list[float]]:
    """Giảm từng nhịp: phiên giảm volume cao, nhịp hồi ngắn volume thấp. Trả về (close, bội số volume)."""
    closes: list[float] = []
    mult: list[float] = []
    p = start
    for _ in range(legs):
        for _ in range(8):
            p -= 0.3
            closes.append(p)
            mult.append(1.6)
        for _ in range(7):
            p += 0.1
            closes.append(p)
            mult.append(0.6)
    return closes, mult


def _downtrend_frame(tail: list[float] | None = None, legs: int = 5) -> pd.DataFrame:
    base = _range_closes()
    drop, mult = _downtrend(legs=legs)
    closes = base + drop + (tail or [])
    return _frame(closes, overrides={len(base) + i: m for i, m in enumerate(mult)})


def _conditions(h) -> dict[str, bool]:
    return {c.key: c.met for c in h.conditions}


def test_markdown_confirmed_needs_all_five_conditions() -> None:
    res = analyze(_downtrend_frame(), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    conf = next(v for v in h.history if v.status == CONFIRMED)
    assert conf.idx > h.start_idx
    assert _conditions(h) == {"breakdown": True, "lh_ll": True, "weak_rally": True, "supply": True, "no_demand": True}
    assert res.phases.series["phase"].iloc[conf.idx] == res.revision.phase_series["phase"].iloc[conf.idx] == "invalid"


def test_sharp_fall_alone_is_not_markdown() -> None:
    """Giảm mạnh liền một mạch: thủng hỗ trợ nhưng không có LH–LL và nhịp hồi, vẫn chỉ là tiềm năng."""
    closes = _range_closes() + [19.0 - 0.25 * i for i in range(40)]
    res = analyze(_frame(closes), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert h.status == POTENTIAL
    met = _conditions(h)
    assert met["breakdown"] and not met["lh_ll"]


def test_markdown_not_confirmed_when_supply_does_not_dominate() -> None:
    base = _range_closes()
    drop, _ = _downtrend()     # cùng cấu trúc giá, volume đều
    res = analyze(_frame(base + drop), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert h.status == POTENTIAL and not _conditions(h)["supply"]


def test_utad_and_supporting_events_are_not_conditions() -> None:
    res = analyze(_downtrend_frame(), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert set(_conditions(h)) == {"breakdown", "lh_ll", "weak_rally", "supply", "no_demand"}
    assert all(s.split()[0] in ("SOW", "LPSY") for s in h.supporting)


def test_confirmed_markdown_only_rejected_by_resistance() -> None:
    drop, _ = _downtrend(legs=3)
    bounce = list(np.linspace(drop[-1], 23.0, 20))
    res = analyze(_downtrend_frame(bounce, legs=3), _cfg())
    rng = _exit_range(res)
    h = res.revision.hypothesis_of_range(rng.range_id)
    assert [v.status for v in h.history] == [POTENTIAL, CONFIRMED, REJECTED]
    assert res.df["close"].iloc[h.history[-1].idx] >= rng.resistance


def test_confirmed_markdown_keeps_status_after_watch_window() -> None:
    """Vượt resistance sau cửa sổ theo dõi 60 phiên kể từ xác nhận không bác bỏ Markdown đã xảy ra."""
    drop, _ = _downtrend(legs=5)
    bounce = list(np.linspace(drop[-1], 23.0, 20))
    res = analyze(_downtrend_frame(bounce, legs=5), _cfg())
    h = res.revision.hypothesis_of_range(_exit_range(res).range_id)
    assert h.status == CONFIRMED


def test_extended_spring_needs_demand_and_confirms_at_recovery() -> None:
    n = len(DECLINE) + len(_range_closes())
    closes = DECLINE + _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0, 21.1, 21.0, 21.1, 21.0, 21.1]
    recovery = n + 8
    res = analyze(_frame(closes, overrides={recovery: 3.0}), _cfg())
    springs = [e for e in res.revision.events if e.details.get("spring_type") == "extended"]
    assert len(springs) == 1
    sp = springs[0]
    assert sp.kind == EventType.SPRING and sp.confirmed_idx == recovery and sp.idx == n + 3    # phiên có high thấp nhất
    assert res.revision.status_of(sp) == CONFIRMED
    assert sp.event_id.endswith("-V2")
    # Biểu đồ hồi cứu: không còn vô hiệu do thoát xuống, về pha C từ phiên hồi
    ph = res.revision.phase_series["phase"]
    assert ph.iloc[recovery] == "C" and ph.iloc[recovery - 1] == "C" and ph.iloc[sp.idx] == "C"
    assert not (ph == "potential").any()
    assert res.phases.series["phase"].iloc[recovery] == "invalid"   # nhật ký giữ nguyên


def test_spring_confirmed_by_strong_reaction_without_demand_bar() -> None:
    closes = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0, 21.1, 21.0, 21.1, 21.0, 21.1]
    res = analyze(_frame(closes), _cfg())   # volume đều: không có phiên demand, nhưng giá phản ứng mạnh
    sp = [e for e in res.revision.events if e.details.get("spring_type") == "extended"]
    assert sp and "phản ứng tăng" in sp[0].details["confirmation"]


def _phases(res) -> list[str]:
    return [g.phase for g in res.revision.phase_segments]


def test_range_without_accumulation_has_no_phases() -> None:
    """Phase A đến E là của Accumulation: range không sau Markdown chỉ là TR chưa xác định."""
    df, _ = _sos_then_pullback()
    res = analyze(df, _cfg())
    assert not res.revision.range_verdicts
    assert not set(_phases(res)) & {"A", "B", "C", "D", "E"}
    assert set(res.phases.series["phase"].dropna()) & {"B", "D", "E"}       # nhật ký vẫn giữ pha cũ


def test_phases_follow_accumulation_order_without_spring() -> None:
    """Không có Spring thì không có pha C; pha vẫn đi theo thứ tự thời gian."""
    df, _ = _sos_then_pullback(prefix=DECLINE)
    res = analyze(df, _cfg())
    assert res.revision.range_verdicts
    assert not [e for e in res.revision.events if e.kind == EventType.SPRING]
    names = [p for p in _phases(res) if p in "ABCDE"]
    assert "C" not in names and names == sorted(names) and names[:2] == ["A", "B"] and names[-1] == "E"


def test_phase_d_does_not_need_sos() -> None:
    """Cầu chiếm ưu thế, giá ở nửa trên range, đáy cao hơn trong đủ số phiên: có pha D dù chưa có SOS."""
    base = DECLINE + _range_closes()
    n = len(base)
    wave = [20.3, 20.6, 20.9, 21.2, 21.5, 21.7, 21.8] + [21.6, 21.3, 21.0, 20.8, 20.6, 20.6] \
        + [20.9, 21.1, 21.3, 21.4, 21.5, 21.6, 21.65, 21.7, 21.75, 21.8, 21.85, 21.9]    # đáy 20,6 cao hơn đáy 20 của range, chưa tới resistance
    closes = base + wave
    overrides = {n + i: (1.6 if wave[i] > wave[i - 1] else 0.6) for i in range(1, len(wave))}
    res = analyze(_frame(closes, overrides=overrides), _cfg())
    assert not [e for e in res.events if e.kind == EventType.SOS]
    rid = res.ranges[-1].range_id
    v = res.revision.range_verdicts[rid]
    assert v.demand_idx is not None
    assert res.revision.phase_series["phase"].iloc[v.demand_idx] == "D"


def test_support_break_cancels_demand_mark() -> None:
    """Close thủng support sau khi có mốc cầu kiểm soát: mốc bị bỏ, Spring sau đó vẫn là pha C."""
    base = DECLINE + _range_closes()
    n = len(base)
    rise = [20.3, 20.8, 21.0, 20.6, 20.8, 21.1, 21.3, 21.0, 20.9, 21.2, 21.4, 21.5, 21.3, 21.2, 21.5, 21.6, 21.7, 21.5, 21.4, 21.7]
    closes = base + rise + [20.5, 19.6, 19.4, 19.3, 19.4, 19.5, 20.9, 21.2, 21.3, 21.2]
    recovery = n + len(rise) + 6
    overrides = {n + i: (2.0 if rise[i] > rise[i - 1] else 0.6) for i in range(1, len(rise))}
    overrides[recovery] = 3.0
    res = analyze(_frame(closes, overrides=overrides), _cfg())
    sp = [e for e in res.revision.events if e.details.get("spring_type") == "extended"]
    rid = res.ranges[0].range_id if len(res.ranges) == 1 else sp[0].range_id if sp else res.ranges[-1].range_id
    v = res.revision.range_verdicts[rid]
    assert v.demand_idx is None or v.demand_idx > n + len(rise)


def _uptrend(start: float = 22.6, legs: int = 5) -> tuple[list[float], list[float]]:
    """Tăng từng nhịp: phiên tăng volume cao, nhịp điều chỉnh ngắn volume thấp, đỉnh và đáy cao dần."""
    closes: list[float] = []
    mult: list[float] = []
    p = start
    for _ in range(legs):
        for _ in range(8):
            p += 0.35
            closes.append(p)
            mult.append(1.8)
        for _ in range(7):
            p -= 0.12
            closes.append(p)
            mult.append(0.6)
    return closes, mult


def _markup_frame(legs: int = 5, tail: list[float] | None = None) -> pd.DataFrame:
    base = DECLINE + _range_closes()
    up, mult = _uptrend(legs=legs)
    return _frame(base + up + (tail or []), overrides={len(base) + i: m for i, m in enumerate(mult)})


def _markup(res):
    return next(h for h in res.revision.hypotheses if h.stage == "Markup" and h.source == "range_exit")


def test_markup_confirmed_through_several_swings() -> None:
    res = analyze(_markup_frame(), _cfg())
    h = _markup(res)
    assert [v.status for v in h.history] == [POTENTIAL, DEVELOPING, CONFIRMED]
    met = {c.key: c.met for c in h.conditions}
    assert met["hh_hl_multi"] and met["support"] and met["dominance"] and met["maintained"]
    assert h.state in ("Established Markup", "Extended Markup")


def _staircase_frame() -> pd.DataFrame:
    """Như MSB: tăng theo bậc thang, mỗi nhịp điều chỉnh chỉ 3 phiên."""
    base = DECLINE + _range_closes()
    closes: list[float] = []
    mult: list[float] = []
    p = 22.6
    for _ in range(8):
        for _ in range(5):
            p += 0.3
            closes.append(p)
            mult.append(1.8)
        for _ in range(3):
            p -= 0.12
            closes.append(p)
            mult.append(0.6)
    return _frame(base + closes, overrides={len(base) + i: m for i, m in enumerate(mult)})


def test_staircase_markup_confirmed_with_short_pivots() -> None:
    """Nhịp điều chỉnh ngắn: pivot 3 phiên thấy được HH-HL, pivot 5 phiên thì bỏ sót."""
    df = _staircase_frame()
    cfg = _cfg()
    assert CONFIRMED in [v.status for v in _markup(analyze(df, cfg)).history]
    long_pivot = replace(cfg, revision=replace(cfg.revision, mk_pivot_bars=5))
    assert CONFIRMED not in [v.status for v in _markup(analyze(df, long_pivot)).history]


def test_markup_pivot_setting_does_not_change_ranges() -> None:
    """Pivot của Markup không ảnh hưởng biên range và nhật ký."""
    df = _staircase_frame()
    cfg = _cfg()
    a = analyze(df, cfg)
    b = analyze(df, replace(cfg, revision=replace(cfg.revision, mk_pivot_bars=5)))
    assert [(r.start_idx, r.support, r.resistance) for r in a.ranges] == [(r.start_idx, r.support, r.resistance) for r in b.ranges]
    pd.testing.assert_series_equal(a.phases.series["phase"], b.phases.series["phase"])


def test_few_strong_sessions_are_not_markup() -> None:
    """Một vài phiên tăng mạnh, chưa có nhịp điều chỉnh: chỉ là tiềm năng."""
    up, mult = _uptrend(legs=1)
    base = DECLINE + _range_closes()
    res = analyze(_frame(base + up[:8], overrides={len(base) + i: m for i, m in enumerate(mult[:8])}), _cfg())
    assert _markup(res).status == POTENTIAL and _markup(res).state == "Early Markup"


def test_markup_without_base_stays_potential() -> None:
    """Tăng theo SMA50 mà không có nền giá trước đó thì không xác nhận được."""
    up, mult = _uptrend(start=10.0, legs=8)
    res = analyze(_frame(list(np.linspace(14.0, 10.0, 60)) + up, overrides={60 + i: m for i, m in enumerate(mult)}), _cfg())
    sma = [h for h in res.revision.hypotheses if h.stage == "Markup" and h.source == "sma"]
    assert sma and all(h.status != CONFIRMED for h in sma)
    assert all(not {c.key: c.met for c in h.conditions}.get("prior_structure", False) for h in sma if h.conditions)


def test_markup_weakening_on_lower_high() -> None:
    """Đã xác nhận rồi tạo đỉnh thấp hơn: suy yếu, chưa phải bác bỏ."""
    up, _ = _uptrend(legs=5)
    tail = [up[-1] - 0.2 * i for i in range(1, 8)] + [up[-1] - 1.4 + 0.15 * i for i in range(1, 7)] + [up[-1] - 0.5 - 0.2 * i for i in range(1, 8)]
    res = analyze(_markup_frame(tail=tail), _cfg())
    h = _markup(res)
    assert CONFIRMED in [v.status for v in h.history]
    assert h.status == CONFIRMED and h.state == "Markup Weakening"


@pytest.mark.parametrize("resets", [False, True])
def test_markup_thung_qua_3_phan_tram_roi_lay_lai_khang_cu(resets: bool) -> None:
    """Close thủng quá 3% dưới kháng cự 22 ngay sau breakout rồi lấy lại: mặc định chặn Developing và Confirmed mãi mãi;
    mk_reclaim_resets bật thì breakout được thiết lập lại từ phiên lấy lại kháng cự."""
    base = DECLINE + _range_closes()
    shake = [22.6, 23.0, 22.3, 21.2, 22.0, 22.5]          # 21,2 < 22 x 0,97 = 21,34
    up, mult = _uptrend(start=22.6)
    df = _frame(base + shake + up, overrides={len(base) + len(shake) + i: m for i, m in enumerate(mult)})
    cfg = _cfg()
    h = _markup(analyze(df, replace(cfg, revision=replace(cfg.revision, mk_reclaim_resets=resets))))
    kept = next(c for c in h.conditions if c.key == "maintained")
    if resets:
        assert h.status == CONFIRMED and kept.met and "lấy lại kháng cự" in kept.detail
    else:
        assert CONFIRMED not in [v.status for v in h.history] and not kept.met


def test_markup_rejected_below_support() -> None:
    drop = [24.0, 22.0, 20.0, 19.0, 18.0, 17.0, 16.0]
    res = analyze(_markup_frame(legs=2, tail=drop), _cfg())
    h = _markup(res)
    assert h.status == REJECTED and "thủng support" in h.reason


def _reacc_frame(legs: int = 5, after: list[float] | None = None, after_vol: float = 1.0) -> tuple[pd.DataFrame, float, float]:
    """Markup theo từng nhịp, rồi đi ngang ở vùng cao, rồi `after`. Trả về (frame, support, resistance) dự kiến."""
    base = DECLINE + _range_closes()
    up, mult = _uptrend(legs=legs)
    top = up[-1]
    low, high = top - 2.0, top
    side = _range_closes(low=low, high=high)
    overrides = {len(base) + i: m for i, m in enumerate(mult)}
    closes = base + up + side + (after or [])
    for i in range(len(after or [])):
        overrides[len(closes) - len(after) + i] = after_vol
    return _frame(closes, overrides=overrides), low, high


def _reacc_verdict(res):
    return next((v for v in res.revision.range_verdicts.values() if v.is_reaccumulation), None)


def test_range_after_clear_markup_is_reaccumulation_structure_not_trend() -> None:
    df, _, _ = _reacc_frame()
    res = analyze(df, _cfg())
    v = _reacc_verdict(res)
    assert v is not None and v.status in (POTENTIAL, DEVELOPING) and v.leaning is not None
    assert {c.key: c.met for c in v.conditions}["structure"]
    market = res.revision.market_view(res.current_stage().range_id, res.current_stage().range_id is not None, res.df.index[-1])
    if v.status == DEVELOPING or v.leaning == "Re-accumulation":
        assert market["state"] == "Markup" and "Re-accumulation" in market["structure"]    # trạng thái vẫn là Markup
    else:
        assert market["state"] is None and "chưa phân định" in market["structure"]         # chưa có bằng chứng cung cầu


def test_markup_then_range_is_not_automatically_reaccumulation() -> None:
    """Markup chưa rõ (chưa có HH-HL) thì range sau đó chưa phải Re-accumulation."""
    base = DECLINE + _range_closes()
    up, mult = _uptrend(legs=1)
    top = up[7]
    res = analyze(_frame(base + up[:8] + _range_closes(low=top - 2.0, high=top), overrides={len(base) + i: m for i, m in enumerate(mult[:8])}), _cfg())
    assert _reacc_verdict(res) is None


def test_reaccumulation_rejected_when_uptrend_structure_breaks() -> None:
    df, low, _ = _reacc_frame(after=[low_step for low_step in np.linspace(29.0, 22.0, 12)])
    res = analyze(df, _cfg())
    v = _reacc_verdict(res)
    assert v is not None and v.status == REJECTED


def test_reaccumulation_confirmed_after_breakout_held() -> None:
    _, _, high = _reacc_frame()
    tail = [high + 0.5, high + 1.2, high + 1.6, high + 1.8, high + 1.5, high + 1.3, high + 1.2, high + 1.3, high + 1.6, high + 2.0, high + 2.3, high + 2.5,
            high + 2.3, high + 2.1, high + 2.0, high + 2.2, high + 2.6, high + 3.0, high + 3.3, high + 3.5]
    df, _, _ = _reacc_frame(after=tail, after_vol=1.8)
    res = analyze(df, _cfg())
    v = _reacc_verdict(res)
    assert v is not None and CONFIRMED in [x.status for x in v.history] and v.leaning == "Re-accumulation"
    names = [g.phase for g in res.revision.phase_segments if g.range_id == v.range_id]
    assert names and names[-1] == "E"
    assert any(g.reason.startswith("Markup Resumption") for g in res.revision.phase_segments)


def test_view_marks_reaccumulation_segment_and_market() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, _, _ = _reacc_frame()
    res = analyze(df, _cfg())
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    assert view["stage"]["market"]["state"] in (None, "Markup")
    assert view["stage"]["accumulation"]["structure_type"] == "Re-accumulation"
    assert any("Re-acc" in s["label"] for s in view["stage_segments"])


def _dist_frame(after: list[float] | None = None, after_vols: dict[int, float] | None = None) -> tuple[pd.DataFrame, float, float]:
    """Markup, rồi range ở đỉnh với nhịp tăng yếu, nhịp giảm mạnh và đỉnh thấp dần, rồi `after`."""
    base = DECLINE + _range_closes()
    up, mult = _uptrend(legs=5)
    top = up[-1]
    side: list[float] = []
    vols: list[float] = []
    # Ba sóng trong range, đỉnh thấp dần: phiên giảm volume cao, phiên tăng volume thấp
    for peak in (top, top - 0.1, top - 0.2, top - 0.3):
        for k in range(8):
            side.append(peak - 0.15 * (k + 1))
            vols.append(2.2)
        for k in range(8):
            side.append(peak - 1.2 + (1.1 * (k + 1) / 8))
            vols.append(0.6)
    low = top - 1.5
    overrides = {len(base) + i: m for i, m in enumerate(mult)}
    overrides.update({len(base) + len(up) + i: m for i, m in enumerate(vols)})
    closes = base + up + side + (after or [])
    start_side = len(base) + len(up)
    start_after = start_side + len(side)
    for i, m in (after_vols or {}).items():
        overrides[start_after + i] = m
    df = _frame(closes, overrides=overrides)
    # Phiên giảm trong range có biên độ rộng hơn phiên tăng
    pos_high, pos_low = df.columns.get_loc("high"), df.columns.get_loc("low")
    for i in range(start_side, start_after):
        if closes[i] < closes[i - 1]:
            df.iloc[i, pos_high] += 0.12
            df.iloc[i, pos_low] -= 0.12
    return df, low, top


def _dist_verdict(res):
    return next((v for v in res.revision.distribution_verdicts.values()), None)


def test_distribution_candidate_and_developing_inside_range() -> None:
    df, _, _ = _dist_frame()
    res = analyze(df, _cfg())
    v = _dist_verdict(res)
    assert v is not None and v.status in (POTENTIAL, DEVELOPING) and v.is_distribution
    met = {c.key: c.met for c in v.conditions}
    assert met["supply_emerging"] and not met["breakdown"]


def test_distribution_confirmed_on_backed_breakdown_without_utad() -> None:
    """Không cần UTAD, BC: phá hỗ trợ có volume và spread xác nhận, cấu trúc LH-LL."""
    _, low0, _ = _dist_frame()
    drop = [low0 - 0.3, low0 - 0.8, low0 - 1.3, low0 - 1.8, low0 - 2.2, low0 - 2.5, low0 - 2.8]
    df, _, _ = _dist_frame(after=drop, after_vols={0: 2.5, 1: 2.5, 2: 2.5})
    res = analyze(df, _cfg())
    v = _dist_verdict(res)
    assert v is not None and CONFIRMED in [x.status for x in v.history] and v.leaning == "Distribution"
    assert not [s for s in v.supporting if s.startswith("UTAD")]
    reacc = _reacc_verdict(res)
    assert reacc is None or reacc.status == REJECTED
    assert any(s["kind"] in ("distribution", "distribution_developing") for s in _view_segments(res))


def _view_segments(res) -> list[dict]:
    from wyckoff.web.viewmodel import stage_segments

    return stage_segments(res)


def test_distribution_rejected_when_breakout_holds() -> None:
    """Thoát lên và giữ được: không phải đỉnh giả, Distribution bị bác bỏ."""
    _, _, top = _dist_frame()
    tail = [top + 0.5 + 0.2 * i for i in range(20)]
    df, _, _ = _dist_frame(after=tail, after_vols={i: 1.8 for i in range(20)})
    res = analyze(df, _cfg())
    v = _dist_verdict(res)
    assert v is not None and v.status == REJECTED


def test_reaccumulation_and_distribution_share_prior_markup_condition() -> None:
    """Cùng một range: hoặc được xét cả hai giả thuyết, hoặc không giả thuyết nào, tùy một điều kiện chung."""
    from wyckoff.revision import _prior_markup

    df, _, _ = _reacc_frame()
    res = analyze(df, _cfg())
    close = res.df["close"].to_numpy(dtype=float)
    prior = {x.range_id: x.prior_stage for x in res.stages.ranges}
    for g in res.ranges:
        ok = _prior_markup(g, close, res.revision.hypotheses, prior.get(g.range_id), res.cfg)[0]
        main = res.revision.range_verdicts.get(g.range_id)
        assert not (main is not None and main.is_reaccumulation) or ok
        assert g.range_id not in res.revision.distribution_verdicts or ok


def test_prior_rise_counts_but_not_after_markdown() -> None:
    from wyckoff.revision import _prior_markup

    df, _, _ = _reacc_frame()
    cfg = _cfg()
    res = analyze(df, replace(cfg, ranges=replace(cfg.ranges, context_lookback=120)))
    close = res.df["close"].to_numpy(dtype=float)
    rng = res.ranges[-1]
    no_hyps: list = []
    assert _prior_markup(rng, close, no_hyps, None, res.cfg)[0] is True           # tăng kéo dài từ đáy
    assert _prior_markup(rng, close, no_hyps, "Markdown", res.cfg)[0] is False    # trước range là Markdown thì không tính


def test_candidate_without_supply_demand_evidence_is_undecided() -> None:
    from wyckoff.revision import RangeVerdict, Verdict, _primary_verdict

    ts = pd.Timestamp("2024-01-01")
    only = RangeVerdict(1, "Re-accumulation", 0, 1, (Verdict(POTENTIAL, 0, ts),), leaning="chưa rõ")
    assert _primary_verdict(only, None)[1] is False
    assert _primary_verdict(replace(only, leaning="Re-accumulation"), None)[1] is True


def test_primary_verdict_resolves_reaccumulation_vs_distribution() -> None:
    from wyckoff.revision import RangeVerdict, Verdict, _primary_verdict

    ts = pd.Timestamp("2024-01-01")
    def mk(typ: str, status: str, lean: str) -> RangeVerdict:
        return RangeVerdict(1, typ, 0, 1, (Verdict(status, 0, ts),), leaning=lean)

    # Mức cao hơn thắng
    assert _primary_verdict(mk("Re-accumulation", DEVELOPING, "chưa rõ"), mk("Distribution", POTENTIAL, "chưa rõ"))[0].is_reaccumulation
    # Cùng mức: theo hướng nghiêng
    assert _primary_verdict(mk("Re-accumulation", POTENTIAL, "chưa rõ"), mk("Distribution", POTENTIAL, "Distribution"))[0].is_distribution
    # Cùng mức, chưa rõ: chưa phân định
    assert _primary_verdict(mk("Re-accumulation", POTENTIAL, "chưa rõ"), mk("Distribution", POTENTIAL, "chưa rõ"))[1] is False
    # Một bên bị bác bỏ thì bên còn lại là đại diện
    assert _primary_verdict(mk("Re-accumulation", REJECTED, "chưa rõ"), mk("Distribution", POTENTIAL, "chưa rõ"))[0].is_distribution


def test_rejected_extended_spring_falls_back_to_potential() -> None:
    n = len(_range_closes())
    closes = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0, 20.0, 18.0, 16.5, 16.0, 15.5]
    res = analyze(_frame(closes, overrides={n + 8: 3.0}), _cfg())
    sp = next(e for e in res.revision.events if e.details.get("spring_type") == "extended")
    assert sp.invalidated is not None and res.revision.status_of(sp) == REJECTED
    ph = res.revision.phase_series["phase"]
    assert ph.iloc[sp.confirmed_idx] != "C" and ph.iloc[sp.idx] != "C"


def _acc_conditions(v) -> dict[str, bool]:
    return {c.key: c.met for c in v.conditions}


def test_accumulation_confirmed_after_breakout_demand_and_structure() -> None:
    df, back = _sos_then_pullback(prefix=DECLINE)
    res = analyze(df, _cfg())
    rid = _lps_reclaim(res)[0].range_id
    v = res.revision.accumulation_of(rid)
    assert v is not None and v.structure_type in ("Initial Accumulation", "Accumulation")
    conf = next(x for x in v.history if x.status == CONFIRMED)
    assert conf.idx >= back
    met = _acc_conditions(v)
    assert met["breakout"] and met["dominance"] and met["hold"] and met["hh_hl"]
    assert any(c["subject"].endswith(v.structure_type) for c in res.revision.changes(20))


def test_range_without_prior_markdown_is_not_accumulation() -> None:
    """Có SOS và LPS nhưng trước đó không có Markdown: chỉ là Trading Range chưa xác định."""
    df, _ = _sos_then_pullback()
    res = analyze(df, _cfg())
    assert _lps_reclaim(res) and not res.revision.range_verdicts


def test_accumulation_does_not_need_lps_or_spring() -> None:
    """Không có LPS: breakout giữ được hỗ trợ đủ lâu và có đáy cao hơn vẫn xác nhận được."""
    base = DECLINE + _range_closes()
    n = len(base)
    closes = base + [22.6, 23.4, 23.8, 24.2, 24.4, 24.5, 24.3, 24.1, 23.9, 23.8, 23.7, 23.8, 24.0, 24.3, 24.6, 24.8, 25.0, 25.1, 25.2, 25.3]
    overrides = {n: 2.0, n + 1: 3.0, n + 2: 2.0, n + 3: 2.0}
    res = analyze(_frame(closes, overrides=overrides), _cfg())
    rng = next(r for r in res.ranges if r.exit_direction == "up")
    assert not [e for e in res.revision.events if e.details.get("lps_definition") and res.revision.status_of(e) == CONFIRMED and e.range_id == rng.range_id]
    assert res.revision.accumulation_of(rng.range_id) is not None


def test_accumulation_levels_candidate_then_developing_in_range() -> None:
    """Đang trong range sau Markdown, chưa breakout: chưa thể là Confirmed."""
    res = analyze(_frame(DECLINE + _range_closes()), _cfg())
    assert res.ranges
    v = res.revision.range_verdicts[res.ranges[-1].range_id]
    assert v.history[0].status in (POTENTIAL, DEVELOPING)
    assert v.status in (POTENTIAL, DEVELOPING)
    assert not _acc_conditions(v)["breakout"]


def test_accumulation_rejected_when_markdown_confirmed() -> None:
    base = DECLINE + _range_closes()
    drop, mult = _downtrend()
    res = analyze(_frame(base + drop, overrides={len(base) + i: m for i, m in enumerate(mult)}), _cfg())
    v = res.revision.range_verdicts[_exit_range(res).range_id]
    assert v.status == REJECTED and "Markdown" in v.history[-1].reason


def _append(df: pd.DataFrame, tail: list[float]) -> pd.DataFrame:
    extra = pd.bdate_range(df.index[-1] + pd.Timedelta(days=1), periods=len(tail))
    c = np.array(tail)
    o = np.r_[df["close"].iloc[-1], c[:-1]]
    more = pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.05, "low": np.minimum(o, c) - 0.05, "close": c, "volume": 1_000_000.0}, index=extra)
    return pd.concat([df, more])


def test_lps_survives_shallow_short_dip_below_resistance() -> None:
    """Như MSN: sau khi xác nhận, close xuống dưới resistance không quá 3% và không quá 4 phiên: LPS vẫn còn."""
    df, _ = _sos_then_pullback(prefix=DECLINE)
    res = analyze(_append(df, [24.0, 23.0, 21.8, 21.6, 21.7, 23.0, 23.5, 23.8]), _cfg())
    lps = _lps_reclaim(res)[0]
    assert res.revision.status_of(lps) == CONFIRMED
    assert res.revision.accumulation_of(lps.range_id) is not None


@pytest.mark.parametrize("tail, why", [
    ([24.0, 23.0, 21.0, 22.5, 23.0], "sâu hơn"),
    ([24.0, 23.0, 21.8, 21.8, 21.8, 21.8, 21.8, 23.0, 23.5], "liên tiếp"),
])
def test_lps_rejected_but_accumulation_keeps_label(tail: list[float], why: str) -> None:
    """LPS thất bại không gỡ nhãn khi SOS còn hiệu lực và giá chưa thủng support."""
    df, _ = _sos_then_pullback(prefix=DECLINE)
    res = analyze(_append(df, tail), _cfg())
    lps = _lps_reclaim(res)[0]
    assert res.revision.status_of(lps) == REJECTED and why in lps.history[-1].reason
    assert res.revision.accumulation_of(lps.range_id) is not None


def test_new_sc_after_breakdown_cancels_extended_spring() -> None:
    """Như MSN: thoát xuống, tạo SC mới rồi mới hồi với demand: không còn là Spring của range cũ."""
    base = _range_closes()
    n = len(base)
    fall = [19.3, 18.9, 18.5, 18.0, 17.6, 17.2, 16.8, 16.4, 15.0]          # n + 8: phiên climax
    rally = [15.6, 16.4, 17.2, 17.9, 18.6, 19.2, 19.7, 21.0, 21.2, 21.3]    # n + 16: hồi lại trên support với demand
    frame = _frame(base + fall + rally, overrides={n + 8: 4.0, n + 16: 3.0})
    res = analyze(frame, replace(_cfg(), sc=replace(Config().sc, min_decline=0.1, lowest_low_lookback=20, trend_lookback=20)))
    new_sc = [e for e in res.revision.events if e.kind == EventType.SC and e.idx == n + 8]
    assert new_sc and new_sc[0].confirmed_idx <= n + 16
    assert not [e for e in res.revision.events if e.details.get("spring_type") == "extended"]
    cand = [e for e in res.revision.candidates if e.details.get("spring_type") == "extended"]
    assert cand and "SC mới" in cand[0].history[-1].reason


def test_view_events_include_sos_of_current_range() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, _ = _sos_then_pullback()
    res = analyze(df, _cfg())
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    kinds = [e["kind"] for e in view["events"]]
    assert "SOS" in kinds and "LPS" in kinds
    assert len({(e["kind"], e["date"]) for e in view["events"]}) == len(view["events"])


def test_accumulation_rejected_when_price_breaks_support() -> None:
    df, back = _sos_then_pullback(prefix=DECLINE)
    res = analyze(_append(df, [24.0, 22.0, 20.0, 18.0, 17.0, 16.0]), _cfg())
    rid = _lps_reclaim(res)[0].range_id
    v = res.revision.range_verdicts[rid]
    assert v.status == REJECTED and res.revision.accumulation_of(rid) is None
    assert any(x.status == CONFIRMED for x in v.history)


PULLBACK = [22.8, 22.3, 22.05, 21.9]      # thân nến hẹp dần, về sát resistance 22
PULL_VOLS = [1.0, 0.8, 0.6, 0.4]          # volume giảm dần


DECLINE = list(np.linspace(45.0, 21.0, 70))    # Markdown trước range: giảm đủ 15% trong context_lookback = 20 phiên của _cfg()


def _sos_then_pullback(
    pullback: list[float] | None = None, vols: list[float] | None = None, demand_vol: float | None = 3.0,
    after: list[float] | None = None, prefix: list[float] | None = None,
) -> tuple[pd.DataFrame, int]:
    pullback = PULLBACK if pullback is None else pullback
    vols = PULL_VOLS if vols is None else vols
    base = (prefix or []) + _range_closes()
    after = [23.8, 24.0, 24.1, 24.2] if after is None else after
    closes = base + [22.6, 23.4, 23.6] + pullback + after
    sos = len(base) + 1
    back = sos + 2 + len(pullback)
    overrides = {len(base): 2.0, sos: 3.0}
    start = sos + 2
    for i, v in enumerate(vols):
        overrides[start + i] = v
    if demand_vol:
        overrides[back] = demand_vol
    return _frame(closes, overrides=overrides), back


def _lps_reclaim(res) -> list:
    return [e for e in res.revision.events if e.details.get("lps_definition")]


def _lps_candidates(res) -> list:
    return [e for e in res.revision.candidates if e.details.get("lps_definition")]


def test_lps_candidate_then_confirmed_by_demand_response() -> None:
    df, back = _sos_then_pullback()
    res = analyze(df, _cfg())
    assert [e for e in res.events if e.kind == EventType.SOS], "cần có SOS để kiểm tra"
    lps = _lps_reclaim(res)
    assert len(lps) == 1 and lps[0].confirmed_idx == back and lps[0].idx < back
    assert [h.status for h in lps[0].history][:2] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED]
    assert lps[0].details["strength"] == "SOS" and lps[0].event_id.endswith("-V2")


def test_lps_candidate_stays_open_without_reaction_yet() -> None:
    df, _ = _sos_then_pullback(demand_vol=None, after=[])
    res = analyze(df, _cfg())
    assert not _lps_reclaim(res)
    cand = _lps_candidates(res)
    assert cand and res.revision.status_of(cand[0]) == POTENTIAL


def test_lps_needs_declining_volume_and_narrowing_spread() -> None:
    """Điều chỉnh với volume tăng dần thì chỉ là nhịp điều chỉnh thông thường."""
    df, _ = _sos_then_pullback(vols=[0.4, 0.6, 0.8, 1.2])
    res = analyze(df, _cfg())
    assert not _lps_reclaim(res) and not _lps_candidates(res)


def test_lps_rejected_by_heavy_supply_bar() -> None:
    """Phiên giảm volume lớn, biên độ rộng: cung còn mạnh, ứng viên bị bác bỏ."""
    df, _ = _sos_then_pullback(pullback=[22.8, 22.3, 22.05, 21.9, 21.5], vols=[1.0, 0.8, 0.6, 0.4, 3.0], after=[21.6, 21.7])
    i = len(_range_closes()) + 7
    df.loc[df.index[i], "high"] = 22.6
    df.loc[df.index[i], "low"] = 21.3
    res = analyze(df, _cfg())
    assert not _lps_reclaim(res)
    cand = _lps_candidates(res)
    assert cand and "cung còn mạnh" in cand[0].history[-1].reason


@pytest.mark.parametrize("pullback, why", [
    (PULLBACK + [21.85, 21.85, 21.85, 21.85, 21.85], "liên tiếp"),   # quá 4 phiên dưới hỗ trợ
    (PULLBACK + [20.8], "sâu hơn"),                                  # sâu quá 3%
])
def test_lps_candidate_rejected_when_support_breaks(pullback: list[float], why: str) -> None:
    vols = PULL_VOLS + [0.4] * (len(pullback) - len(PULL_VOLS))
    df, _ = _sos_then_pullback(pullback=pullback, vols=vols, demand_vol=None, after=[21.8, 21.8])
    res = analyze(df, _cfg())
    assert not _lps_reclaim(res)
    cand = _lps_candidates(res)
    assert cand and why in cand[0].history[-1].reason


def _reclaim_cfg(bars: int = 10) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, lps_reclaim_bars=bars))


def test_lps_xuyen_nhe_roi_lay_lai_ho_tro_van_la_lps() -> None:
    """lps_reclaim_bars > 0: 5 close liên tiếp hơi dưới hỗ trợ, rồi lấy lại hỗ trợ và cầu quay lại: vẫn là LPS.
    Mặc định (hành vi cũ) cùng dữ liệu bị bác bỏ vì quá 4 close liên tiếp dưới hỗ trợ."""
    pullback = PULLBACK + [21.85] * 5
    vols = PULL_VOLS + [0.4] * 5
    df, back = _sos_then_pullback(pullback=pullback, vols=vols, after=[22.1, 22.9, 23.5])   # phiên `back` lấy lại hỗ trợ, cầu quay lại
    old = analyze(df, _cfg())
    assert not _lps_reclaim(old) and "liên tiếp" in _lps_candidates(old)[0].history[-1].reason
    res = analyze(df, _reclaim_cfg())
    lps = _lps_reclaim(res)
    assert len(lps) == 1 and lps[0].confirmed_idx == back
    assert lps[0].details["reclaim_date"] == f"{df.index[back]:%Y-%m-%d}" and lps[0].details["depth_close_pct"] > 0


def test_lps_xac_nhan_can_close_tren_ho_tro() -> None:
    """Phiên tăng vượt high ứng viên nhưng close còn dưới hỗ trợ chưa xác nhận LPS; cửa sổ chờ cầu chưa chạy khi còn dưới hỗ trợ."""
    pullback = PULLBACK + [21.6, 21.97]    # 21,97 vượt high ứng viên (21,95), volume lớn, nhưng vẫn dưới hỗ trợ 22
    vols = PULL_VOLS + [0.3, 3.0]
    df, back = _sos_then_pullback(pullback=pullback, vols=vols, demand_vol=None, after=[21.8, 21.7, 21.8, 21.75, 21.8, 21.7, 22.4, 23.0])
    df.loc[df.index[back + 6], "volume"] = 3_000_000.0
    lps = _lps_reclaim(analyze(df, _reclaim_cfg()))
    assert len(lps) == 1 and lps[0].confirmed_idx == back + 6 and back + 6 - lps[0].idx > 5


def test_lps_khong_lay_lai_ho_tro_trong_n_phien_bi_bac_bo() -> None:
    pullback = PULLBACK + [21.85] * 4
    vols = PULL_VOLS + [0.4] * 4
    df, _ = _sos_then_pullback(pullback=pullback, vols=vols, demand_vol=None, after=[21.85, 21.8, 21.85])
    res = analyze(df, _reclaim_cfg(5))
    assert not _lps_reclaim(res)
    assert "không lấy lại hỗ trợ" in _lps_candidates(res)[0].history[-1].reason


def test_lps_xuyen_sau_van_bi_bac_bo_khi_bat_lay_lai_ho_tro() -> None:
    df, _ = _sos_then_pullback(pullback=PULLBACK + [20.8], vols=PULL_VOLS + [0.4], demand_vol=None, after=[21.8, 22.5])
    res = analyze(df, _reclaim_cfg())
    assert not _lps_reclaim(res) and "sâu hơn" in _lps_candidates(res)[0].history[-1].reason


@pytest.mark.parametrize("markdown_ctx", [False, True])
def test_boi_canh_markdown_khong_doi_muc_giam(markdown_ctx: bool) -> None:
    """Range sau Markdown nhưng mức giảm chưa tới sc.min_decline: mặc định không xét Accumulation;
    acc_markdown_context bật thì Markdown đủ làm bối cảnh."""
    df, _ = _sos_then_pullback(prefix=DECLINE)
    base = analyze(df, _cfg())
    rid = _lps_reclaim(base)[0].range_id
    assert rid in base.revision.range_verdicts
    cfg = _cfg()
    cfg = replace(cfg, sc=replace(cfg.sc, min_decline=0.95), revision=replace(cfg.revision, acc_markdown_context=markdown_ctx))
    got = analyze(df, cfg).revision.range_verdicts.get(rid)
    if markdown_ctx:
        assert got is not None and got.structure_type == "Initial Accumulation" and "Markdown trước range" in got.history[0].reason
    else:
        assert got is None


@pytest.mark.parametrize("exempt", [False, True])
def test_lps_phien_tu_choi_gia_thap_sau_qua_3_phan_tram(exempt: bool) -> None:
    """Phiên nến tăng, close ở nửa trên nhưng close sâu quá 3% dưới hỗ trợ 22: cầu hấp thụ, không phải cung.
    lps_rejection_exempt bật thì không bác bỏ LPS; tắt thì bác bỏ như cũ."""
    df, back = _sos_then_pullback(pullback=PULLBACK + [21.3], vols=PULL_VOLS + [0.3], after=[22.1, 22.9, 23.5])
    i = back - 1                                         # 21,3 < 22 x 0,97 = 21,34
    df.loc[df.index[i], ["open", "high", "low"]] = [21.25, 21.4, 20.9]
    cfg = _reclaim_cfg()
    res = analyze(df, replace(cfg, revision=replace(cfg.revision, lps_rejection_exempt=exempt)))
    if exempt:
        assert _lps_reclaim(res) and not any("sâu hơn" in h.reason for e in _lps_candidates(res) for h in e.history)
    else:
        assert not _lps_reclaim(res) and "sâu hơn" in _lps_candidates(res)[0].history[-1].reason


def test_lps_xuyen_sau_bang_nen_giam_van_bi_bac_bo_khi_mien_tu_choi() -> None:
    cfg = _reclaim_cfg()
    cfg = replace(cfg, revision=replace(cfg.revision, lps_rejection_exempt=True))
    df, _ = _sos_then_pullback(pullback=PULLBACK + [20.8], vols=PULL_VOLS + [0.4], demand_vol=None, after=[21.8, 22.5])
    res = analyze(df, cfg)
    assert not _lps_reclaim(res) and "sâu hơn" in _lps_candidates(res)[0].history[-1].reason


def test_lps_break_bo_qua_phien_tu_choi_gia_thap() -> None:
    from wyckoff.revision import _lps_break

    close = np.array([22.5, 22.3, 21.0, 22.4, 22.6])
    rejection = np.array([False, False, True, False, False])
    assert _lps_break(close, 22.0, 0, 10, Config()) == (2, "close 21,00 sâu hơn 3% dưới resistance 22,00")
    assert _lps_break(close, 22.0, 0, 10, Config(), rejection) is None


def test_v3_bat_lps_lay_lai_ho_tro_va_boi_canh_markdown() -> None:
    v3 = load_config("config/v3.yaml")
    assert Config().revision.lps_reclaim_bars == 0 and not Config().revision.acc_markdown_context
    assert v3.revision.lps_reclaim_bars == 10 and v3.revision.acc_markdown_context


def test_lps_not_confirmed_without_reaction() -> None:
    df, _ = _sos_then_pullback(demand_vol=None, after=[21.95, 21.9, 21.95, 22.0, 21.95, 22.0, 21.95, 22.0])
    res = analyze(df, _cfg())
    assert not _lps_reclaim(res)
    cand = _lps_candidates(res)
    assert cand and "không có phản ứng" in cand[0].history[-1].reason


def test_lps_floor_locked_bar_is_not_weak_selling() -> None:
    """Phiên khóa sàn volume thấp không phải cung yếu, kể cả khi vẫn trong giới hạn hỗ trợ."""
    cfg = _cfg()
    cfg = replace(cfg, revision=replace(cfg.revision, lps_max_depth=0.10))
    df, _ = _sos_then_pullback(demand_vol=None, after=[20.42, 20.5, 20.6])
    i = len(_range_closes()) + 7
    df.loc[df.index[i], "low"] = 20.40
    res = analyze(df, cfg)
    assert res.df["floor_locked"].iloc[i]
    cand = _lps_candidates(res)
    assert not _lps_reclaim(res) and cand and "khóa sàn" in cand[0].history[-1].reason


def test_lps_ceiling_locked_response_counts_without_volume() -> None:
    """Phiên khóa trần volume thấp: không có người bán, vẫn tính là cầu quay lại."""
    close = PULLBACK[-1] * 1.07
    df, back = _sos_then_pullback(demand_vol=None, after=[close, close + 0.2, close + 0.3])
    df.loc[df.index[back], "high"] = close
    df.loc[df.index[back], "volume"] = 200_000.0
    res = analyze(df, _cfg())
    assert res.df["ceiling_locked"].iloc[back]
    lps = _lps_reclaim(res)
    assert lps and lps[0].confirmed_idx == back and lps[0].details["demand_ceiling_locked"]


def test_lps_low_liquidity_is_skipped() -> None:
    df, _ = _sos_then_pullback()
    res = analyze(df.assign(volume=df["volume"] / 1000), _cfg())
    assert not _lps_reclaim(res) and not _lps_candidates(res)


def test_lps_after_internal_sos_inside_range() -> None:
    """SOS nội bộ: nến mạnh vượt đỉnh swing gần nhất nhưng chưa tới resistance."""
    base = _range_closes() + [20.4] * 6 + [20.6, 20.8, 21.0, 20.9, 20.7, 20.6, 20.5, 20.45, 20.4, 20.4]
    strong = len(base)
    closes = base + [21.6, 21.4, 21.25, 21.15, 21.1, 21.7, 21.8, 21.8]
    vols = {strong: 3.0, strong + 1: 1.0, strong + 2: 0.8, strong + 3: 0.6, strong + 4: 0.4, strong + 5: 3.0}
    res = analyze(_frame(closes, overrides=vols), _cfg())
    assert not [e for e in res.events if e.kind == EventType.SOS]    # chưa có SOS của range
    lps = _lps_reclaim(res)
    assert len(lps) == 1 and lps[0].details["strength"] == "SOS nội bộ" and lps[0].confirmed_idx == strong + 5
    assert lps[0].details["support_level"] == pytest.approx(21.0)
    # Accumulation vẫn cần SOS của range
    assert res.revision.accumulation_of(lps[0].range_id) is None


def test_log_lps_without_match_is_rejected_for_chart_only() -> None:
    res = analyze(make_wyckoff_accumulation(), Config())
    own = {(e.range_id, e.idx) for e in res.revision.events + res.revision.candidates if e.details.get("lps_definition")}
    for e in res.events:
        if e.kind == EventType.LPS and (e.range_id, e.idx) not in own:
            assert res.revision.status_of(e) == REJECTED
            assert e.is_confirmed       # nhật ký không đổi


def test_view_shows_only_new_definition_lps() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, back = _sos_then_pullback()
    res = analyze(df, _cfg())
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    new = {e.idx for e in _lps_reclaim(res) + _lps_candidates(res)}
    assert new and {e["i"] for e in view["chart_events"] if e["kind"] == "LPS"} <= new
    assert all(e["status"] != "rejected" for e in view["events"] if e["kind"] == "LPS")


def test_new_events_have_no_confidence_points() -> None:
    df, _ = _sos_then_pullback()
    res = analyze(df, _cfg())
    assert _lps_reclaim(res)
    for s in res.phases.structures.values():
        assert not any(e.details.get("lps_definition") for e in s.events)


def test_sos_potential_until_follow_through() -> None:
    res = analyze(make_wyckoff_accumulation(), Config())
    sos = next(e for e in res.events if e.kind == EventType.SOS)
    hist = res.revision.assessments[sos.event_id]
    assert hist[0].status == POTENTIAL and hist[0].idx == sos.idx


CUTS = [60, 80, 95, 100, 110, 120, 140, 150, 155, 160, 165, 170, 180, 190, 200, 210, 220, 230, 250, 270, 290, 310]


def _scenarios() -> dict[str, tuple[pd.DataFrame, Config]]:
    closes = _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0, 21.1, 21.0, 21.1, 21.0, 21.1] \
        + [21.0 + 0.1 * (i % 5) for i in range(30)]
    df_sos, _ = _sos_then_pullback()
    df_acc, _ = _sos_then_pullback(prefix=DECLINE)
    return {
        "dist": (_dist_frame(after=[28.0, 27.0, 26.0, 25.0, 24.5, 24.0, 23.5], after_vols={0: 2.5, 1: 2.5, 2: 2.5})[0], _cfg()),
        "reacc": (_reacc_frame(after=list(np.linspace(29.0, 22.0, 12)))[0], _cfg()),
        "markup": (_markup_frame(), _cfg()),
        "accumulation": (_append(df_acc, [24.0, 22.0, 20.0, 18.0, 17.0, 16.0]), _cfg()),
        "climax": (_climax_frame([12.0, 11.95, 12.2, 12.8, 13.2, 13.6, 14.0, 14.2, 14.3] + [14.2] * 30 + [11.0, 10.5] * 4)[0], _cfg()),
        "downtrend": (_downtrend_frame(), _cfg()),
        "buying_climax": (_buying_climax_frame(_BC_REACTION + [29.0] * 30 + [32.5, 33.0] * 4)[0], _cfg()),
        "demo_dist": (make_wyckoff_distribution(), Config()),
        "demo": (make_wyckoff_accumulation(), Config()),
        "demo_close": (make_wyckoff_accumulation(), _cfg()),
        "return": (_frame(closes, overrides={len(_range_closes()) + 8: 3.0}), _cfg()),
        "sos": (df_sos, _cfg()),
        "ps": (_ps_frame()[0], _cfg()),
        "utad": (_reacc_frame(after=[32.4 + x for x in [-0.5, 0.6, -0.4, -0.8, -1.2, -1.4, -1.5, -1.5, -0.5, 0.2, 0.9, 1.2, 1.3]])[0], _cfg()),
        "ut_restart": (_reacc_frame(after=[32.4 + x for x in [-0.5, 0.3, -0.1, 0.8, -0.4, -1.2, -1.5, -1.6, -1.6]])[0], _cfg()),
        "ut_again": (_reacc_frame(after=[32.4 + x for x in [-0.5, 0.6, -0.4, 1.0, -0.4, -1.2, -1.5, -1.6, -1.6]])[0], _cfg()),
        "sow": (_sow_frame()[0], _cfg()),
        "sow_internal": (_internal_sow_frame()[0], _cfg()),
        "sow_fail": (_sow_frame(after=[20.6, 20.3, 19.2, 18.9, 18.7, 19.5, 20.3, 20.8, 21.3, 21.5], vols={2: 3.0, 3: 2.0})[0], _cfg()),
        "sow_hold": (_sow_frame()[0], _hold_cfg()),
        "sow_hold_fail": (_sow_frame(after=[20.6, 20.3, 19.2, 18.9, 18.7, 19.5, 20.3, 20.8, 21.3, 21.5], vols={2: 3.0, 3: 2.0})[0], _hold_cfg()),
        "ps_two": (_ps_frame(down=[14.0, 13.8, 13.5, 13.3, 13.2] + [13.25, 13.6, 13.7, 13.5, 13.2, 13.0, 12.8, 12.6])[0], _cfg()),
        "ar_extend": (_climax_frame(_AR_EXTEND_TAIL)[0], _ar_sow_cfg()),
        "spring_restart": (_frame(_DIP_HEAD + _NEW_LOW_DIP, overrides={len(_DIP_HEAD) + 7: 3.0}), _dip_cfg(True)),
        "spring_test_below": (_two_dips([19.8, 19.85, 20.8, 20.8, 20.7], demand_at=2)[0], _spring_cfg(True)),
        "sc_multi": (_multi_climax_frame(), _multi_cfg(3)),
        "sc_multi_vol": (_multi_climax_frame(vols={70: 1.4, 71: 1.6, 72: 1.9}), _multi_cfg(3, 1.5, 3.0)),
        "sc_raw_volume": (_multi_climax_frame(vols={70: 1.0, 71: 2.0, 72: 2.05}), _raw_cfg(True)),
        "sc_reclaim": (_undercut_frame(12.6, 2.2), _undercut_cfg(True)),
        "sc_reclaim_fail": (_undercut_frame(12.1, 0.8), _undercut_cfg(True)),
        "sc_low_vol": (_climax_frame(_STRONG_REACTION, volume_mult=1.8)[0], _low_vol_cfg(1.5)),
        "range_shallow_exit": (_frame(_range_closes(80) + [19.7, 19.6, 19.6, 19.65, 19.7, 20.3, 20.8, 21.2] + _range_closes(20)),
                               replace(_cfg(), ranges=replace(_cfg().ranges, shallow_exit_wait=10))),
        "range_deep_negation": (_deep_negation_frame(), replace(_cfg(), ranges=replace(_cfg().ranges, shallow_exit_wait=10, deep_exit_negation=True))),
    }


def _deep_negation_frame() -> pd.DataFrame:
    """Range 20–22, phiên 81 thoát sâu (mở 19,40, close 18,80), phiên 82 là phiên cầu lấy lại thân nến (như tests/test_deep_exit_negation.py)."""
    df = _frame(_range_closes(80) + [19.6, 18.8, 19.5, 19.6, 20.3, 20.8, 21.2] + _range_closes(20))
    for i, o in {81: 19.4, 82: 18.7}.items():
        df.iloc[i, df.columns.get_loc("open")] = o
        df.iloc[i, df.columns.get_loc("high")] = max(o, df["close"].iloc[i]) + 0.05
        df.iloc[i, df.columns.get_loc("low")] = min(o, df["close"].iloc[i]) - 0.05
    df.iloc[82, df.columns.get_loc("volume")] = 2.5 * df["volume"].iloc[0]
    return df


# SC phiên 70, AR đầu phiên 79 (biết 82), dời lên đỉnh phiên 86 (biết 89), ST phiên 117
_AR_EXTEND_TAIL = [12.0, 11.95, 12.2, 12.8, 13.2, 13.6, 14.0, 14.2, 14.3, 14.2, 14.1, 14.0, 14.0, 14.4, 14.8, 15.0, 14.9, 14.7, 14.6, 14.5] \
    + [14.4] * 25 + [12.3, 12.2, 12.5, 13.0, 13.5]


def _ar_sow_cfg() -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, ar_extend=True, sow_sc_conflict=True))


def test_ar_extend_trong_pipeline_va_khong_look_ahead() -> None:
    """Qua pipeline: AR cũ đã dời không làm mốc ST, ST tìm sau AR mới; mỗi phiên quanh lần dời, sự kiện đã xác nhận khớp lần chạy cắt."""
    df, cfg = _scenarios()["ar_extend"]
    full = analyze(df, cfg).revision
    ars = sorted((e for e in full.events if e.kind == EventType.AR), key=lambda e: e.idx)
    assert [(a.idx, a.confirmed_idx) for a in ars] == [(79, 82), (86, 89)]
    assert full.status_of(ars[0]) == REJECTED and full.status_of(ars[1]) == CONFIRMED
    (st,) = [e for e in full.events if e.kind == EventType.ST]
    assert st.idx > 89
    for t in range(80, 92):
        cut = analyze(df.iloc[:t + 1], cfg).revision
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, t
        for eid, hist in cut.assessments.items():
            if eid in full.assessments:
                now = next((v.status for v in reversed(full.assessments[eid]) if v.idx <= t), None)
                assert now == hist[-1].status, (t, eid)


@pytest.mark.parametrize("name", ["demo", "demo_close", "return", "sos", "downtrend", "climax", "buying_climax", "demo_dist", "accumulation", "markup", "reacc", "dist", "ps", "ps_two", "utad", "ut_restart", "ut_again", "sow", "sow_fail", "sow_internal", "sow_hold", "sow_hold_fail", "ar_extend", "spring_restart", "spring_test_below", "sc_multi", "sc_multi_vol", "sc_raw_volume", "sc_reclaim", "sc_reclaim_fail", "sc_low_vol", "range_shallow_exit", "range_deep_negation"])
def test_no_lookahead(name: str) -> None:
    """Trạng thái tại phiên t trên dữ liệu đầy đủ = trạng thái cuối khi chạy trên dữ liệu cắt tại t."""
    df, cfg = _scenarios()[name]
    full = analyze(df, cfg).revision
    for t in [c for c in CUTS if c < len(df)]:
        cut = analyze(df.iloc[:t + 1], cfg).revision
        for h in cut.hypotheses:
            other = next(x for x in full.hypotheses if x.start_idx == h.start_idx and x.stage == h.stage)
            assert other.status_at(t) == h.status, (name, t, h.start_date)
        cut_ids = {eid: hist for eid, hist in cut.assessments.items()}
        for eid, hist in cut_ids.items():
            if eid in full.assessments:
                full_hist = full.assessments[eid]
                now = next((v.status for v in reversed(full_hist) if v.idx <= t), None)
                assert now == hist[-1].status, (name, t, eid)
        # Sự kiện mới đã xác nhận tại t trong lần chạy cắt phải trùng với lần chạy đầy đủ
        full_new = {e.event_id for e in full.events if e.confirmed_idx <= t}
        assert {e.event_id for e in cut.events} == full_new, (name, t)
        # Nhãn Accumulation tại t trùng với lần chạy cắt
        for rid, v in full.range_verdicts.items():
            got = cut.range_verdicts.get(rid)
            assert v.status_at(t) == (got.status if got is not None else None), (name, t, rid)
        for rid, v in full.distribution_verdicts.items():
            got = cut.distribution_verdicts.get(rid)
            assert v.status_at(t) == (got.status if got is not None else None), (name, t, rid, "dist")


def test_view_carries_status_and_revised_segments() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view, stage_view

    n = len(DECLINE) + len(_range_closes())
    closes = DECLINE + _range_closes() + [19.2, 19.0, 18.9, 18.9, 19.0, 19.1, 19.2, 19.3, 20.8, 21.0, 21.1, 21.0, 21.1, 21.0, 21.1]
    res = analyze(_frame(closes, overrides={n + 8: 3.0}), _cfg())
    payload = build_payload(res, "X")
    view = build_view(res, payload, "X", "1D")
    assert payload["payload_version"] == "16"
    assert {e["status"] for e in view["chart_events"]} <= {POTENTIAL, CONFIRMED, REJECTED}
    assert not any(g["phase"] == "potential" for g in view["phase_segments"])   # đã có Spring: không còn vùng chờ
    assert any(g["phase"] == "C" for g in view["phase_segments"])
    assert any(e["kind"] == "Spring" and e["status"] == CONFIRMED for e in view["chart_events"])
    assert not any(g["kind"] == "down" for g in view["stage_segments"])   # Markdown bị bác bỏ không còn tô
    # Xu hướng bị bác bỏ hiển thị như chưa có xu hướng, tiềm năng thì ghi rõ
    cur = {"range_id": None, "stage": "Markdown", "candidates": [], "structure_type": "Trending Down", "reason": "x", "strength": {"a": 1}}
    gone = stage_view(cur, [], {"status": REJECTED, "reason": "close quay lại"})
    assert gone["view"] == "transition" and gone["strength"] is None and gone["reason"] == "close quay lại"
    maybe = stage_view(cur, [], {"status": POTENTIAL, "reason": "chờ"})
    assert maybe["view"] == "trend" and maybe["title"] == "Markdown tiềm năng"


def test_view_shows_live_structure_with_evidence_level() -> None:
    from wyckoff.web.viewmodel import stage_view

    cur = {"range_id": None, "stage": "Markdown", "candidates": [], "structure_type": "Trending Down", "reason": "x", "strength": None}
    rejected = {"status": REJECTED, "reason": "close quay lại support"}
    live = {"range_id": 1, "level": DEVELOPING, "structure_type": "Initial Accumulation", "watch_end": "2026-11-19",
            "evidence": {"met": 4, "total": 8, "level": "trung bình"}}
    v = stage_view(cur, [], rejected, live)
    assert v["view"] == "range" and v["title"] == "Accumulation đang hình thành"
    assert v["evidence"]["level"] == "trung bình" and v["reason"] == "close quay lại support"
    assert stage_view(cur, [], rejected, {**live, "level": CONFIRMED})["title"] == "Initial Accumulation"
    candidate = stage_view(cur, [], rejected, {**live, "level": POTENTIAL})
    assert candidate["view"] == "range" and candidate["title"] == "Accumulation đang hình thành" and candidate["evidence"] is not None
    # Trong range: tên cấu trúc thay cho danh sách giả thuyết
    in_range = {**cur, "range_id": 1, "stage": None, "candidates": ["Accumulation", "Distribution"]}
    assert stage_view(in_range, [], None, live)["title"] == "Accumulation đang hình thành"
    assert stage_view(in_range, [], None, None)["title"] == "Accumulation hoặc Distribution"
    # Xu hướng còn đứng thì giai đoạn là xu hướng đó, không phải cấu trúc
    up = stage_view({**cur, "stage": "Markup"}, [], {"status": CONFIRMED, "reason": "y"}, live)
    assert up["view"] == "trend" and up["title"] == "Markup" and up["evidence"] is None


def test_evidence_level_is_share_of_conditions_met() -> None:
    from wyckoff.revision import Condition, RangeVerdict

    def level(met: int, total: int = 8) -> str:
        conds = tuple(Condition(str(i), "x", i < met, "") for i in range(total))
        return RangeVerdict(1, "Accumulation", 0, 1, (), conds).evidence(_cfg().revision)["level"]

    assert [level(n) for n in (3, 4, 5, 6)] == ["thấp", "trung bình", "trung bình", "cao"]


def test_live_structure_expires_after_watch_window() -> None:
    from wyckoff.revision import RangeVerdict, RevisionResult, Verdict

    day = pd.Timestamp("2026-10-01")
    end = pd.Timestamp("2026-11-19")
    v = RangeVerdict(1, "Accumulation", 0, 1, (Verdict(DEVELOPING, 0, day, "r"),), watch_end=end)
    rv = RevisionResult([], [], [], {}, pd.DataFrame(), [], range_verdicts={1: v})
    assert rv.live_structure(1, end) is v
    assert rv.live_structure(1, end + pd.Timedelta(days=1)) is None   # bằng chứng đã ngừng cập nhật: không còn là hiện tại
    assert rv.live_structure(None, end) is None


def test_view_overlays_accumulation_segment() -> None:
    from wyckoff.web.viewmodel import _overlay_segment

    segs = [{"kind": "down", "label": "Markdown", "i0": 0, "i1": 50}, {"kind": "none", "label": "", "i0": 51, "i1": 60},
            {"kind": "up_potential", "label": "Markup?", "i0": 61, "i1": 70}]
    out = _overlay_segment(segs, {"kind": "accumulation", "label": "Initial Accumulation", "i0": 30, "i1": 60})
    assert [(s["kind"], s["i0"], s["i1"]) for s in out] == [("down", 0, 29), ("accumulation", 30, 60), ("up_potential", 61, 70)]


def _climax_frame(after: list[float], volume_mult: float = 4.0, sc_close: float = 12.1) -> tuple[pd.DataFrame, int]:
    """Giảm đều 70 phiên từ 20 xuống khoảng 13, rồi một phiên giảm mạnh volume đột biến, đóng cửa sát đáy."""
    closes = list(np.linspace(20.0, 13.0, 70))
    i = len(closes)
    closes += [sc_close] + after
    df = _frame(closes, overrides={i: volume_mult})
    df.loc[df.index[i], "low"] = sc_close - 0.05
    return df, i


def _new_sc(res, i: int):
    return next((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC and e.idx == i), None)


def _low_vol_cfg(ratio: float) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, sc_low_vol_min_ratio=ratio))


_STRONG_REACTION = [12.0, 11.95, 12.2, 12.8, 13.2, 13.6, 14.0, 14.2, 14.3, 14.2, 14.1, 14.0, 14.0]


@pytest.mark.parametrize("ratio", [0.0, 1.5])
def test_sc_mot_phien_volume_thap_xac_nhan_bang_phan_ung_manh(ratio: float) -> None:
    """Phiên giảm đủ biên độ, volume 1,8 lần (dưới 2 lần): mặc định không có SC; bật `sc_low_vol_min_ratio` 1,5 thì là SC dạng
    `wide_low_vol`, xác nhận khi giá hồi mạnh từ 2 ATR (ví dụ VCI 20/07/2026)."""
    df, i = _climax_frame(_STRONG_REACTION, volume_mult=1.8)
    res = analyze(df, _low_vol_cfg(ratio))
    sc = _new_sc(res, i)
    if not ratio:
        assert sc is None
        return
    assert sc is not None and sc.details["form"] == "wide_low_vol" and res.revision.status_of(sc) == CONFIRMED
    assert "phản ứng tăng mạnh" in sc.details["confirmation"]


def test_sc_volume_thap_khong_xac_nhan_khi_chi_hoi_nhe() -> None:
    """SC volume thấp không được xác nhận bằng giá ổn định hay AR: giá chỉ nhích nhẹ, chưa đủ 2 ATR, thì hết hạn bị bác bỏ."""
    df, i = _climax_frame([12.15 + 0.02 * k for k in range(40)], volume_mult=1.8)
    res = analyze(df, _low_vol_cfg(1.5))
    sc = _new_sc(res, i)
    assert sc is not None and sc.details["form"] == "wide_low_vol" and sc.confirmed_idx < 0 and sc.invalidated is not None


def test_sc_close_near_low_waits_for_reaction_then_confirms() -> None:
    """Đóng cửa gần Low vẫn là ứng viên; giảm thêm một ít rồi hồi mạnh thì xác nhận."""
    df, i = _climax_frame([12.0, 11.95, 12.2, 12.8, 13.2, 13.6, 14.0, 14.2, 14.3, 14.2, 14.1, 14.0, 14.0])
    res = analyze(df, _cfg())
    sc = _new_sc(res, i)
    assert sc is not None and sc.details["absorption"] == "chờ phản ứng"
    assert [h.status for h in sc.history][:2] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED]
    assert sc.confirmed_idx > i and res.revision.status_of(sc) == CONFIRMED
    assert sc.low <= df["low"].iloc[i]
    assert res.revision.phase_series["phase"].iloc[i] == "A"


def test_sc_keeps_falling_is_rejected() -> None:
    df, i = _climax_frame([11.5, 11.0, 10.5, 10.0, 9.5, 9.0, 8.5, 8.0])
    res = analyze(df, _cfg())
    sc = _new_sc(res, i)
    assert sc is not None and res.revision.status_of(sc) == REJECTED and "thủng đáy" in sc.history[-1].reason
    assert sc.confirmed_idx == -1


def test_sc_needs_climactic_volume() -> None:
    df, i = _climax_frame([12.0, 12.5, 13.5, 14.5, 15.0, 15.0], volume_mult=1.0)
    assert _new_sc(analyze(df, _cfg()), i) is None


def test_sc_needs_prior_decline() -> None:
    """Một phiên giảm mạnh, volume lớn nhưng không có xu hướng giảm trước đó thì không phải SC."""
    base = [20.0 + 0.01 * (k % 3) for k in range(70)]
    df = _frame(base + [19.0, 19.5, 20.0, 20.5, 21.0, 21.0], overrides={70: 4.0})
    assert _new_sc(analyze(df, _cfg()), 70) is None


def test_sc_candidate_stays_open_without_enough_bars() -> None:
    df, i = _climax_frame([12.1])
    sc = _new_sc(analyze(df, _cfg()), i)
    assert sc is not None and sc.status == EventStatus.CANDIDATE


def _multi_climax_frame(step: float = 0.15, vols: dict[int, float] | None = None) -> pd.DataFrame:
    """Giảm đều 70 phiên từ 20 xuống 13, rồi 3 phiên giảm mỗi phiên `step` (từng phiên chưa đủ biên độ SC), volume tăng dần tới
    phiên cuối, sau đó hồi mạnh."""
    chain = [13.0 - step * (k + 1) for k in range(3)]
    react = [chain[-1] + x for x in (0.1, 0.5, 1.0, 1.5, 1.8, 2.0, 2.1, 2.0, 1.9, 1.9, 1.9, 1.9)]
    return _frame(list(np.linspace(20.0, 13.0, 70)) + chain + react, overrides=vols or {70: 1.5, 71: 1.6, 72: 2.6})


def _multi_cfg(n: int, last: float = 0.0, total: float = 0.0) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, sc_multi_bars=n, sc_multi_last_vol_ratio=last, sc_multi_total_vol_ratio=total))


@pytest.mark.parametrize("n", [3, 0])
def test_sc_nhieu_phien_khi_tung_phien_chua_du_bien_do(n: int) -> None:
    """Ba phiên giảm liên tiếp, mỗi phiên chưa đủ 1,5 ATR, gộp lại từ 2,5 ATR, phiên cuối volume 2,6 lần: bật `sc_multi_bars`
    thì là SC dạng nhiều phiên tại phiên cuối, xác nhận khi giá hồi; tắt thì không có SC."""
    df = _multi_climax_frame()
    res = analyze(df, _multi_cfg(n))
    scs = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC]
    if n == 0:
        assert not scs
        return
    (sc,) = scs
    assert sc.idx == 72 and sc.details["form"] == "multi_bar" and sc.details["multi_bar_start"] == f"{df.index[70]:%Y-%m-%d}"
    assert sc.details["multi_bar_atr"] >= 2.5 and res.revision.status_of(sc) == CONFIRMED and sc.confirmed_idx > 72


def test_sc_nhieu_phien_can_volume_lon_nhat_o_phien_cuoi_va_du_bien_do() -> None:
    no_peak = _multi_climax_frame(vols={70: 2.8, 71: 1.6, 72: 2.6})       # volume lớn nhất ở đầu chuỗi
    narrow = _multi_climax_frame(step=0.05)                               # gộp lại vẫn chưa đủ 2,5 ATR
    for df in (no_peak, narrow):
        assert not [e for e in analyze(df, _multi_cfg(3)).revision.candidates + analyze(df, _multi_cfg(3)).revision.events
                    if e.kind == EventType.SC and e.details.get("form") == "multi_bar"]


@pytest.mark.parametrize(("last", "total", "found"), [(0.0, 0.0, False), (1.5, 3.0, True), (1.5, 6.0, False), (2.0, 3.0, False)])
def test_sc_nhieu_phien_nguong_volume_rieng(last: float, total: float, found: bool) -> None:
    """Phiên cuối chuỗi volume 1,9 lần (dưới 2 lần của SC một phiên), tổng chuỗi 4,9 lần: chỉ thành SC nhiều phiên khi
    `sc_multi_last_vol_ratio` <= 1,9 và `sc_multi_total_vol_ratio` <= 4,9 (ví dụ GEX 20–22/07/2026)."""
    df = _multi_climax_frame(vols={70: 1.4, 71: 1.6, 72: 1.9})
    res = analyze(df, _multi_cfg(3, last, total))
    scs = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC and e.details.get("form") == "multi_bar"]
    assert bool(scs) == found
    if found:
        assert scs[0].idx == 72 and scs[0].details["multi_bar_vol"] >= 3.0


@pytest.mark.parametrize(("last", "wide", "found"), [(0.0, True, False), (1.5, False, False), (1.5, True, True)])
def test_sc_nhieu_phien_xet_ca_phien_du_bien_do_thieu_volume(last: float, wide: bool, found: bool) -> None:
    """Phiên cuối chuỗi đủ biên độ SC một phiên nhưng volume 1,9 lần (dưới 2 lần): mặc định bị bỏ qua cả hai dạng; bật
    `sc_multi_wide_low_vol` cùng ngưỡng volume riêng thì xét dạng nhiều phiên, `form` là `multi_bar` (ví dụ VCI 16/07/2026)."""
    chain = [12.85, 12.7, 12.1]
    react = [chain[-1] + x for x in (0.1, 0.5, 1.0, 1.5, 1.8, 2.0, 2.1, 2.0, 1.9, 1.9, 1.9, 1.9)]
    df = _frame(list(np.linspace(20.0, 13.0, 70)) + chain + react, overrides={70: 1.4, 71: 1.6, 72: 1.9})
    cfg = _multi_cfg(3, last, 3.0 if last else 0.0)
    res = analyze(df, replace(cfg, revision=replace(cfg.revision, sc_multi_wide_low_vol=wide)))
    scs = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC]
    assert bool(scs) == found
    if found:
        assert scs[0].idx == 72 and scs[0].details["form"] == "multi_bar" and scs[0].details["width_atr"] > 1.5


def _raw_cfg(raw: bool) -> Config:
    cfg = _multi_cfg(3, 1.5, 3.0)
    return replace(cfg, revision=replace(cfg.revision, sc_multi_raw_volume=raw))


@pytest.mark.parametrize("raw", [False, True])
def test_sc_nhieu_phien_so_volume_that_khi_tb20_tang_trong_chuoi(raw: bool) -> None:
    """Phiên cuối chuỗi có volume thật lớn hơn phiên trước (2,05 so với 2,0 triệu) nhưng tỷ lệ TB20 nhỏ hơn vì TB20 đã tăng theo
    phiên trước: so tỷ lệ thì không phải phiên volume lớn nhất, không có SC; bật `sc_multi_raw_volume` thì có (ví dụ VCI 20/07/2026)."""
    df = _multi_climax_frame(vols={70: 1.0, 71: 2.0, 72: 2.05})
    res = analyze(df, _raw_cfg(raw))
    assert res.df["vol_ratio"].iloc[72] < res.df["vol_ratio"].iloc[71]
    scs = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC]
    assert bool(scs) == raw
    if raw:
        assert scs[0].idx == 72 and scs[0].details["form"] == "multi_bar" and res.revision.status_of(scs[0]) == CONFIRMED


def _undercut_frame(reclaim_close: float, reclaim_vol: float) -> pd.DataFrame:
    """SC nhiều phiên tại phiên 72 (low 12,5), phiên 73 close 12,0 thủng đáy quá 1 ATR, phiên 74 close `reclaim_close` volume
    `reclaim_vol` lần, rồi hồi lên."""
    chain = [13.0 - 0.15 * (k + 1) for k in range(3)]
    tail = [12.0, reclaim_close] + [reclaim_close + x for x in (0.3, 0.6, 0.9, 1.2, 1.4, 1.5, 1.5, 1.4, 1.4, 1.4, 1.4, 1.4)]
    return _frame(list(np.linspace(20.0, 13.0, 70)) + chain + tail, overrides={70: 1.5, 71: 1.6, 72: 2.6, 73: 1.2, 74: reclaim_vol})


def _undercut_cfg(on: bool) -> Config:
    cfg = _multi_cfg(3)
    return replace(cfg, revision=replace(cfg.revision, sc_undercut_reclaim=on))


@pytest.mark.parametrize("on", [False, True])
def test_phien_cau_phu_dinh_cu_thung_day_sc(on: bool) -> None:
    """Phiên 73 close thủng đáy SC quá 1 ATR, phiên 74 là phiên cầu (volume 2,2 lần, đóng ở đỉnh) lấy lại ngưỡng: mặc định SC bị
    bác bỏ tại 73; bật `sc_undercut_reclaim` thì SC không bị bác bỏ, đáy vùng dời xuống low phiên 73, xác nhận và có AR (ví dụ VCI 27–28/07/2026)."""
    df = _undercut_frame(12.6, 2.2)
    res = analyze(df, _undercut_cfg(on))
    (sc,) = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC]
    ars = [e for e in res.revision.events if e.kind == EventType.AR]
    if not on:
        assert sc.invalidated is not None and sc.invalidated.idx == 73 and not ars
        return
    assert res.revision.status_of(sc) == CONFIRMED and sc.details["lowest_low"] == pytest.approx(df["low"].iloc[73])
    assert ars and all(a.idx > 74 for a in ars)


def test_phien_sau_khong_lay_lai_thi_sc_bi_bac_bo_tai_phien_sau() -> None:
    """Bật `sc_undercut_reclaim` mà phiên sau cú thủng không phải phiên cầu: SC bị bác bỏ, kết luận tại phiên sau (74), không phải 73."""
    res = analyze(_undercut_frame(12.1, 0.8), _undercut_cfg(True))
    (sc,) = [e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC]
    assert sc.invalidated is not None and sc.invalidated.idx == 74 and "phiên sau không lấy lại" in sc.invalidated.reason


def test_multi_bar_climax_chon_chuoi_ngan_nhat_dat_nguong() -> None:
    from types import SimpleNamespace

    from wyckoff.revision import _multi_bar_climax

    c = np.array([20.0, 19.5, 18.8, 18.0])
    h, lo, atr = c + 0.1, c - 0.1, np.full(4, 0.5)
    vr = np.array([1.0, 1.5, 1.6, 2.5])
    rc = SimpleNamespace(sc_multi_bars=3, sc_multi_spread_atr=2.5, sc_multi_total_vol_ratio=0.0)
    assert _multi_bar_climax(3, h, lo, c, vr, atr, rc) == (2, 3.2)                    # 2 phiên đã đủ: (19,5 − 17,9) / 0,5
    assert _multi_bar_climax(3, h, lo, c, vr, atr, SimpleNamespace(sc_multi_bars=3, sc_multi_spread_atr=4.0, sc_multi_total_vol_ratio=0.0)) == (1, 4.2)
    assert _multi_bar_climax(3, h, lo, c, vr, atr, SimpleNamespace(sc_multi_bars=0, sc_multi_spread_atr=2.5, sc_multi_total_vol_ratio=0.0)) is None
    assert _multi_bar_climax(3, h, lo, c, np.array([1.0, 1.5, 3.0, 2.5]), atr, rc) is None   # phiên cuối không có volume lớn nhất
    total = SimpleNamespace(sc_multi_bars=3, sc_multi_spread_atr=2.5, sc_multi_total_vol_ratio=5.0)
    assert _multi_bar_climax(3, h, lo, c, vr, atr, total) == (1, 4.2)                  # 2 phiên chỉ 4,1 lần TB20, cần cả 3 phiên (5,6)
    up = np.array([20.0, 19.5, 19.6, 18.0])
    assert _multi_bar_climax(3, up + 0.1, up - 0.1, up, vr, atr, SimpleNamespace(sc_multi_bars=3, sc_multi_spread_atr=4.0, sc_multi_total_vol_ratio=0.0)) is None


def test_rejected_sc_propagates_to_ar_and_st_status_only() -> None:
    res = analyze(make_wyckoff_accumulation(), Config())
    ids = {e.event_id for e in res.events}
    assert len(ids) == len(res.events)
    for e in res.events:
        if e.kind in (EventType.AR, EventType.ST) and e.invalidated is not None:
            assert "SC" in e.invalidated.reason


def test_since_keeps_revision() -> None:
    res = analyze(make_wyckoff_accumulation(), _cfg())
    start = res.df.index[100]
    trimmed = res.since(start)
    assert trimmed.revision.phase_series.index[0] == start
    assert all(h.end_date >= start for h in trimmed.revision.hypotheses)


# ------------------------------------------------------------------ BC theo định nghĩa mới (đối xứng với SC)

_BC_REACTION = [31.2, 31.25, 31.0, 30.4, 30.0, 29.6, 29.2, 29.0, 28.9, 29.0, 29.1, 29.2, 29.2]


def _buying_climax_frame(after: list[float], volume_mult: float = 4.0, bc_close: float = 31.2, wick: float = 0.05) -> tuple[pd.DataFrame, int]:
    """Tăng đều 70 phiên từ 20 lên 30, rồi một phiên tăng mạnh volume đột biến; `wick` là bóng trên của phiên đó."""
    closes = list(np.linspace(20.0, 30.0, 70))
    i = len(closes)
    closes += [bc_close] + after
    df = _frame(closes, overrides={i: volume_mult})
    df.loc[df.index[i], "high"] = bc_close + wick
    return df, i


def _new_bc(res, i: int):
    return next((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.BC and e.idx == i), None)


def test_bc_close_near_high_waits_for_reaction_then_confirms() -> None:
    """Đóng cửa gần High vẫn là ứng viên; tăng thêm một ít rồi giảm mạnh thì xác nhận."""
    df, i = _buying_climax_frame(_BC_REACTION)
    res = analyze(df, _cfg())
    bc = _new_bc(res, i)
    assert bc is not None and bc.details["bc_definition"] and bc.details["supply"] == "chờ phản ứng"
    assert [h.status for h in bc.history][:2] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED]
    assert bc.confirmed_idx > i and res.revision.status_of(bc) == CONFIRMED
    assert "phản ứng giảm mạnh" in bc.details["confirmation"]
    assert bc.high >= df["high"].iloc[i] and bc.details["highest_high"] == bc.high


def test_bc_keeps_rising_is_rejected() -> None:
    df, i = _buying_climax_frame([31.8, 32.4, 33.0, 33.6, 34.2, 34.8, 35.4, 36.0])
    res = analyze(df, _cfg())
    bc = _new_bc(res, i)
    assert bc is not None and res.revision.status_of(bc) == REJECTED and "vượt đỉnh" in bc.history[-1].reason
    assert bc.confirmed_idx == -1


def test_bc_needs_climactic_volume() -> None:
    df, i = _buying_climax_frame(_BC_REACTION, volume_mult=1.0)
    assert _new_bc(analyze(df, _cfg()), i) is None


def test_bc_needs_prior_rise() -> None:
    """Một phiên tăng mạnh, volume lớn nhưng không có xu hướng tăng trước đó thì không phải BC."""
    base = [20.0 + 0.01 * (k % 3) for k in range(70)]
    df = _frame(base + [21.0, 20.5, 20.0, 19.5, 19.0, 19.0], overrides={70: 4.0})
    assert _new_bc(analyze(df, _cfg()), 70) is None


def test_bc_candidate_stays_open_without_enough_bars() -> None:
    df, i = _buying_climax_frame([31.2])
    bc = _new_bc(analyze(df, _cfg()), i)
    assert bc is not None and bc.status == EventStatus.CANDIDATE


def test_bc_ceiling_locked_session_is_not_a_wide_spread_candidate() -> None:
    """Phiên khóa trần chưa cho thấy cung nên không tính là ứng viên dạng biên độ lớn."""
    from wyckoff.revision import _buying_climaxes

    df, i = _buying_climax_frame(_BC_REACTION)
    cfg = _cfg()
    res = analyze(df, cfg)
    locked = res.df.copy()
    locked["ceiling_locked"] = False
    locked.iloc[i, locked.columns.get_loc("ceiling_locked")] = True
    confirmed, others = _buying_climaxes(locked, res.stages, cfg)
    assert not any(e.idx == i for e in confirmed + others)
    confirmed, _ = _buying_climaxes(res.df, res.stages, cfg)
    assert any(e.idx == i for e in confirmed)


def test_bc_stabilization_needs_supply_in_the_climax_session() -> None:
    """Đường "ngừng tăng, volume giảm" chỉ áp dụng khi phiên cao trào đã có dấu hiệu cung."""
    quiet = [31.2, 31.15, 31.2, 31.15, 31.2, 31.15, 31.2, 31.15]
    cfg = _cfg()
    cfg = replace(cfg, revision=replace(cfg.revision, bc_reaction_atr=50.0))     # tắt đường phản ứng giảm mạnh
    with_supply = _new_bc(analyze(_buying_climax_frame(quiet, wick=1.0)[0], cfg), 70)
    assert with_supply.details["supply"] == "cùng phiên" and with_supply.details["confirmation"] == "giá ngừng tăng, volume giảm"
    assert with_supply.confirmed_idx == 70 + cfg.revision.bc_stabilize_bars
    without = _new_bc(analyze(_buying_climax_frame(quiet)[0], cfg), 70)
    assert without.details["supply"] == "chờ phản ứng" and without.confirmed_idx == -1


def test_second_climax_inside_zone_is_merged_into_first_bc() -> None:
    df, i = _buying_climax_frame([31.1, 31.0, 31.25] + _BC_REACTION[2:])
    df.loc[df.index[i + 3], "volume"] *= 4.0
    df.loc[df.index[i + 3], "low"] = 30.0          # biên độ rộng, vẫn dưới ngưỡng vượt đỉnh
    res = analyze(df, _cfg())
    second = _new_bc(res, i + 3)
    assert second.history[-1].status == EventStatus.REVISED and "gộp" in second.history[-1].reason
    assert [e.idx for e in res.revision.events if e.kind == EventType.BC] == [i]


def test_distribution_ar_and_st_follow_new_bc() -> None:
    """AR(d), ST(d) của lớp đánh giá lại chỉ gắn với BC theo định nghĩa mới."""
    df, i = _buying_climax_frame(_BC_REACTION + [29.0, 28.6, 28.2, 28.4, 28.6, 28.8, 29.0])
    rv = analyze(df, _cfg()).revision
    new_bc_days = {f"{e.date:%Y-%m-%d}" for e in rv.events + rv.candidates if e.kind == EventType.BC}
    children = [e for e in rv.events + rv.candidates if e.kind in (EventType.AR_D, EventType.ST_D)]
    assert children and all(e.details["bc_date"] in new_bc_days for e in children)


def test_log_bc_is_reassessed_by_new_definition() -> None:
    """BC của nhật ký phân phối luôn có đánh giá lại; nhật ký phân phối giữ nguyên."""
    from wyckoff.synthetic import make_wyckoff_distribution

    res = analyze(make_wyckoff_distribution(), Config())
    log_bcs = [e for e in res.distribution if e.kind == EventType.BC]
    assert log_bcs
    new_idx = {e.idx for e in res.revision.events + res.revision.candidates if e.kind == EventType.BC}
    for e in log_bcs:
        hist = res.revision.assessments[e.event_id]
        assert e.confirmed_idx >= 0
        if e.idx not in new_idx:
            assert hist[-1].status == REJECTED and "không đạt định nghĩa BC" in hist[-1].reason


# ------------------------------------------------------------------ SOS theo định nghĩa mới

def _new_sos(res, i: int):
    return next((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.SOS and e.idx == i), None)


def _breakout_frame(after: list[float]) -> tuple[pd.DataFrame, int]:
    """Range rồi một phiên breakout mạnh (volume x3) ở phiên `i`, sau đó `after`."""
    base = _range_closes()
    i = len(base)
    return _frame(base + [23.4] + after, overrides={i: 3.0}), i


def test_sos_candidate_confirmed_by_follow_through() -> None:
    df, i = _breakout_frame([23.5, 23.6, 23.7, 23.8])
    res = analyze(df, _cfg())
    sos = _new_sos(res, i)
    assert sos.details["sos_definition"] and sos.details["scope"] == "breakout" and sos.details["level"] == pytest.approx(22.0)
    assert [h.status for h in sos.history] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED]
    assert sos.confirmed_idx == i + 1 and res.revision.status_of(sos) == CONFIRMED
    assert sos in res.revision.events


def test_sos_stays_candidate_until_follow_through() -> None:
    df, i = _breakout_frame([])
    res = analyze(df, _cfg())
    sos = _new_sos(res, i)
    assert sos.status == EventStatus.CANDIDATE and res.revision.status_of(sos) == POTENTIAL
    assert sos not in res.revision.events


def test_sos_fails_when_close_returns_below_resistance() -> None:
    df, i = _breakout_frame([22.4, 21.8, 21.7, 21.8])
    res = analyze(df, _cfg())
    sos = _new_sos(res, i)
    assert sos.confirmed_idx == -1 and sos.history[-1].status == EventStatus.INVALIDATED and sos.history[-1].idx == i + 2
    assert not [e for e in res.revision.events if e.kind == EventType.SOS]
    # SOS của nhật ký (xác nhận ngay trong phiên) được đánh giá lại là bác bỏ; nhật ký không đổi
    log = next(e for e in res.events if e.kind == EventType.SOS and e.idx == i)
    assert log.confirmed_idx == i and res.revision.status_of(log) == REJECTED


def test_strong_bars_in_same_breakout_are_merged() -> None:
    df, back = _sos_then_pullback()
    res = analyze(df, _cfg())
    base = len(_range_closes())
    first, second = _new_sos(res, base), _new_sos(res, base + 1)
    assert res.revision.status_of(first) == CONFIRMED
    assert second.history[-1].status == EventStatus.REVISED and "gộp" in second.history[-1].reason
    assert [e.idx for e in res.revision.events if e.kind == EventType.SOS] == [base]


def test_sos_backup_near_resistance_keeps_status_but_deep_return_rejects() -> None:
    """Lùi nhẹ dưới resistance là backup bình thường; quay về dưới giữa range mới là breakout thất bại."""
    df, i = _breakout_frame([23.5, 23.6, 23.0, 22.2, 21.8, 21.7, 21.9, 22.4])
    res = analyze(df, _cfg())
    assert res.revision.status_of(_new_sos(res, i)) == CONFIRMED
    res = analyze(_append(df, [21.6, 21.2, 20.8, 20.7]), _cfg())
    sos = _new_sos(res, i)
    assert res.revision.status_of(sos) == REJECTED and "giữa range" in sos.history[-1].reason


def test_internal_sos_is_recorded_but_is_not_a_breakout() -> None:
    base = _range_closes() + [20.4] * 6 + [20.6, 20.8, 21.0, 20.9, 20.7, 20.6, 20.5, 20.45, 20.4, 20.4]
    strong = len(base)
    closes = base + [21.6, 21.4, 21.25, 21.15, 21.1, 21.7, 21.8, 21.8]
    vols = {strong: 3.0, strong + 1: 1.0, strong + 2: 0.8, strong + 3: 0.6, strong + 4: 0.4, strong + 5: 3.0}
    res = analyze(_frame(closes, overrides=vols), _cfg())
    sos = _new_sos(res, strong)
    assert sos.details["scope"] == "internal" and sos.details["level"] == pytest.approx(21.0)
    assert sos.confirmed_idx == strong + 3 and res.revision.status_of(sos) == CONFIRMED
    assert res.revision.accumulation_of(sos.range_id) is None                # Accumulation vẫn cần SOS vượt resistance
    # LPS dùng SOS nội bộ làm nền nhưng không được biết sớm hơn phiên SOS xác nhận
    lps = _lps_reclaim(res)[0]
    assert all(h.idx >= sos.confirmed_idx for h in lps.history)
    # Trên biểu đồ ghi nhãn riêng, không lẫn với SOS vượt resistance
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    view = build_view(res, build_payload(res, "X"), "X", "1D")
    assert [e["kind"] for e in view["chart_events"] if e["i"] == strong] == ["SOS nội bộ"]


def test_chart_draws_only_redefined_sos() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, _ = _sos_then_pullback()
    res = analyze(df, _cfg())
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    base = len(_range_closes())
    assert [e["i"] for e in view["chart_events"] if e["kind"] == "SOS"] == [base]        # phiên gộp không vẽ thành SOS thứ hai
    assert len([e for e in res.events if e.kind == EventType.SOS]) == 2                   # nhật ký vẫn ghi cả hai


# ------------------------------------------------------------------ PS theo định nghĩa mới

_PS_SC_AFTER = [12.0, 11.95, 12.2, 12.8, 13.2, 13.6, 14.0, 14.2, 14.3, 14.2, 14.1, 14.0, 14.0]


def _ps_frame(bounce: tuple[float, ...] = (14.3, 14.5, 14.4, 14.2), down: list[float] | None = None, sc: bool = True,
              ps_vol: float = 3.0, after: list[float] | None = None) -> tuple[pd.DataFrame, int, int]:
    """Giảm đều 80 phiên từ 22 xuống 14; phiên PS rút chân (low 13,4, close 14,1, volume lớn), hồi lên, giảm tiếp
    rồi (nếu `sc`) một phiên SC volume đột biến ở 12,1 và phản ứng tăng. Trả về (df, phiên PS, phiên SC)."""
    closes = list(np.linspace(22.0, 14.0, 80))
    p = len(closes)
    closes += [14.1] + list(bounce)
    closes += list(np.linspace(14.0, 12.6, 8)) if down is None else down
    s = len(closes)
    ov = {p: ps_vol}
    if sc:
        closes += [12.1] + (_PS_SC_AFTER if after is None else after)
        ov[s] = 4.0
    df = _frame(closes, overrides=ov)
    df.loc[df.index[p], ["open", "low", "high"]] = [14.0, 13.4, 14.2]
    if sc:
        df.loc[df.index[s], "low"] = 12.05
    return df, p, s


def _new_ps(res, i: int):
    return next((e for e in res.revision.events + res.revision.candidates if e.kind == EventType.PS and e.idx == i), None)


def test_ps_confirmed_when_lower_sc_follows() -> None:
    """Rút chân volume lớn ở vùng đáy mới, hồi lên, rồi SC thấp hơn: PS xác nhận tại phiên SC xác nhận, trước đó là tiềm năng."""
    df, p, s = _ps_frame()
    res = analyze(df, _cfg())
    ps = _new_ps(res, p)
    sc = _new_sc(res, s)
    assert ps is not None and ps in res.revision.events and res.revision.status_of(ps) == CONFIRMED
    assert ps.confirmed_idx == sc.confirmed_idx and ps.details["sc_date"] == f"{df.index[s]:%Y-%m-%d}"
    hist = res.revision.assessments[ps.event_id]
    assert hist[0].status == POTENTIAL and hist[0].idx == p
    assert ps.details["reaction_date"] == f"{df.index[p + 1]:%Y-%m-%d}"


def test_ps_without_sc_is_rejected_after_window() -> None:
    """Không có SC nào thấp hơn trong 40 phiên: chỉ là một nhịp hỗ trợ trong xu hướng giảm."""
    df, p, _ = _ps_frame(down=[14.0 - 0.02 * k for k in range(50)], sc=False)
    res = analyze(df, _cfg())
    ps = _new_ps(res, p)
    assert ps is not None and ps not in res.revision.events and res.revision.status_of(ps) == REJECTED
    assert "không có SC" in ps.history[-1].reason and ps.history[-1].idx == p + _cfg().revision.ps_sc_window


def test_ps_candidate_stays_open_while_waiting_for_sc() -> None:
    df, p, _ = _ps_frame(down=[14.0, 13.9, 13.8], sc=False)
    res = analyze(df, _cfg())
    ps = _new_ps(res, p)
    assert ps is not None and res.revision.status_of(ps) == POTENTIAL


def test_ps_needs_reaction() -> None:
    df, p, _ = _ps_frame(bounce=(14.0, 13.95, 14.0, 13.9, 13.95, 13.9))
    ps = _new_ps(analyze(df, _cfg()), p)
    assert ps is not None and ps.confirmed_idx == -1 and "không có phản ứng tăng" in ps.history[-1].reason


def test_ps_rejected_when_price_collapses_before_reaction() -> None:
    df, p, _ = _ps_frame(bounce=(13.6, 13.0))
    ps = _new_ps(analyze(df, _cfg()), p)
    assert ps is not None and ps.confirmed_idx == -1 and "trước khi có phản ứng tăng" in ps.history[-1].reason


def test_ps_needs_volume() -> None:
    df, p, _ = _ps_frame(ps_vol=1.0)
    assert _new_ps(analyze(df, _cfg()), p) is None


def test_ps_too_close_to_sc_is_part_of_the_climax() -> None:
    """SC chỉ cách PS 2 phiên: cùng nhịp cao trào, không phải PS."""
    df, p, s = _ps_frame(bounce=(14.3,), down=[])
    res = analyze(df, _cfg())
    assert s - p == 2 and res.revision.status_of(_new_sc(res, s)) == CONFIRMED
    assert not any(e.kind == EventType.PS for e in res.revision.events)


def test_ps_takes_candidate_nearest_to_sc() -> None:
    """Hai ứng viên trước cùng một SC: ứng viên gần SC hơn là PS, ứng viên trước bị bác bỏ khi SC xác nhận."""
    df, p, s = _ps_frame(down=[14.0, 13.8, 13.5, 13.3, 13.2] + [13.25, 13.6, 13.7, 13.5, 13.2, 13.0, 12.8, 12.6])
    q = p + 1 + 4 + 5
    df.loc[df.index[q], ["open", "low", "high", "volume"]] = [13.3, 12.9, 13.35, 3_000_000.0]
    res = analyze(df, _cfg())
    near, far = _new_ps(res, q), _new_ps(res, p)
    assert near is not None and res.revision.status_of(near) == CONFIRMED
    assert far is not None and res.revision.status_of(far) == REJECTED and "gần SC hơn" in far.history[-1].reason
    assert far.history[-1].idx == _new_sc(res, s).confirmed_idx


def test_log_ps_is_reassessed_and_view_shows_only_confirmed_ps() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    res = analyze(make_wyckoff_accumulation(), Config())
    new_idx = {e.idx for e in res.revision.events if e.kind == EventType.PS}
    for e in res.events:
        if e.kind == EventType.PS and e.idx not in new_idx:
            assert res.revision.status_of(e) == REJECTED
    df, p, _ = _ps_frame(down=[14.0, 13.9, 13.8], sc=False)
    res = analyze(df, _cfg())
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    assert not any(e["kind"] == "PS" for e in view["chart_events"])        # ứng viên PS không vẽ


def test_sc_session_is_not_a_ps_candidate() -> None:
    """Phiên SC cũng rút chân với volume lớn ở đáy mới, nhưng thuộc nhịp cao trào nên không phải ứng viên PS."""
    res = analyze(make_wyckoff_accumulation(), load_config("config/v3.yaml"))
    sc_bars = {e.idx for e in res.revision.events + res.revision.candidates if e.kind == EventType.SC}
    assert sc_bars
    assert not any(e.kind == EventType.PS and e.idx in sc_bars for e in res.revision.events + res.revision.candidates)


# ------------------------------------------------------------------ UT, UTAD theo định nghĩa mới (đối xứng với Spring)

def _ut_frame(after: list[float], markup: bool = True) -> tuple[pd.DataFrame, float]:
    """`markup`: Markup rồi range ở vùng cao (bối cảnh Distribution); không thì range sau Markdown. Trả về (frame, resistance dự kiến)."""
    if markup:
        df, _, high = _reacc_frame(after=after)
        return df, high
    return _frame(DECLINE + _range_closes() + after), 22.0


def _ups(res, kind: EventType | None = None) -> list:
    kinds = (EventType.UT, EventType.UTAD) if kind is None else (kind,)
    return sorted((e for e in res.revision.events + res.revision.candidates if e.kind in kinds), key=lambda e: e.idx)


_UT_AFTER = [-0.5, 0.6, -0.4, -0.8, -1.2, -1.4, -1.5, -1.5]


def test_utad_needs_markup_before_range_and_phase_b_done() -> None:
    """Markup trước range, range đã xác nhận lâu: vượt resistance rồi quay lại và yếu đi là UTAD, ứng viên rồi xác nhận."""
    df, high = _ut_frame([high_ + x for high_, x in zip([32.4] * 8, _UT_AFTER)])
    res = analyze(df, _cfg())
    (e,) = _ups(res)
    assert e.kind == EventType.UTAD and e in res.revision.events and res.revision.status_of(e) == CONFIRMED
    assert [h.status for h in e.history][:2] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED]
    assert e.details["upthrust_definition"] == "candidate_confirmed" and "Markup" in e.details["kind_reason"]
    assert e.high > high


def test_ut_when_range_is_young_or_after_markdown() -> None:
    df, _ = _ut_frame([32.4 + x for x in _UT_AFTER])
    young = replace(_cfg(), revision=replace(_cfg().revision, utad_min_range_bars=200))
    (e,) = _ups(analyze(df, young))
    assert e.kind == EventType.UT and e.details["kind_reason"] == "range chưa qua pha B"
    df, _ = _ut_frame([21.5, 22.6, 21.6, 21.2, 20.9, 20.7, 20.6, 20.6], markup=False)
    (e,) = _ups(analyze(df, _cfg()))
    assert e.kind == EventType.UT and e.details["kind_reason"] == "chưa có Markup trước range"


def test_plain_breakout_is_not_an_upthrust() -> None:
    """Vượt resistance, đóng cửa gần high và giữ trên resistance: breakout, không ghi UT/UTAD."""
    df, _ = _ut_frame([32.4 + 0.3 * k for k in range(1, 9)])
    assert not _ups(analyze(df, _cfg()))


def test_new_high_after_return_starts_new_upthrust() -> None:
    """Quay lại rồi tạo đỉnh mới: ứng viên đầu thất bại, cú vượt mới được xét từ chính phiên tạo đỉnh mới."""
    df, _ = _ut_frame([32.4 + x for x in [-0.5, 0.3, -0.1, 0.8, -0.4, -1.2, -1.5, -1.6, -1.6]])
    res = analyze(df, _cfg())
    first, second = _ups(res)
    assert res.revision.status_of(first) == REJECTED and "đỉnh mới" in first.history[-1].reason
    assert res.revision.status_of(second) == CONFIRMED and second.high > first.high


def test_upthrust_without_weakness_fails() -> None:
    df, _ = _ut_frame([32.4 + x for x in [-0.5, 0.3] + [-0.1] * 18])
    (e,) = _ups(analyze(df, _cfg()))
    assert e.confirmed_idx == -1 and "không có yếu kém" in e.history[-1].reason


def test_confirmed_upthrust_rejected_when_close_above_its_high() -> None:
    df, _ = _ut_frame([32.4 + x for x in _UT_AFTER + [-0.5, 0.2, 0.9, 1.2, 1.3]])
    res = analyze(df, _cfg())
    e = next(x for x in _ups(res) if x in res.revision.events)
    assert res.revision.status_of(e) == REJECTED and "vượt đỉnh upthrust" in e.history[-1].reason


def test_log_upthrust_is_reassessed_and_view_shows_only_new_ones() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    # Biên theo pivot của close: DEMO có upthrust trong nhật ký. Với biên cấu trúc của v3 (#52) resistance là High cao
    # nhất nên DEMO không còn cú vượt nào để kiểm tra việc đánh giá lại.
    v3 = load_config("config/v3.yaml")
    res = analyze(make_wyckoff_accumulation(), replace(v3, ranges=replace(v3.ranges, boundary="pivot")))
    log = [e for e in res.events if e.kind in (EventType.UT, EventType.UTAD)]
    new = {(e.range_id, e.idx) for e in res.revision.events if e.kind in (EventType.UT, EventType.UTAD)}
    assert log and all(res.revision.status_of(e) == REJECTED for e in log if (e.range_id, e.idx) not in new)
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    shown = {e["i"] for e in view["chart_events"] if e["kind"] in ("UT", "UTAD")}
    assert shown <= {i for _, i in new} | {e.idx for e in res.revision.candidates if res.revision.status_of(e) == POTENTIAL}


def test_demo_distribution_utad_marks_phase_c() -> None:
    res = analyze(make_wyckoff_distribution(), load_config("config/v3.yaml"))
    utad = [e for e in res.revision.events if e.kind == EventType.UTAD and res.revision.status_of(e) == CONFIRMED]
    assert utad and res.revision.phase_series["phase"].iloc[utad[0].idx] == "C"


def test_new_penetration_after_confirmed_upthrust_is_considered() -> None:
    """Upthrust đã xác nhận rồi giá vượt lên ngay: upthrust trước bị bác bỏ, cú vượt mới được xét."""
    df, _ = _ut_frame([32.4 + x for x in [-0.5, 0.6, -0.4, 1.0, -0.4, -1.2, -1.5, -1.6, -1.6]])
    res = analyze(df, _cfg())
    first, second = _ups(res)
    assert res.revision.status_of(first) == REJECTED and "vượt đỉnh upthrust" in first.history[-1].reason
    assert res.revision.status_of(second) == CONFIRMED and second.idx > first.idx


# ------------------------------------------------------------------ SOW, LPSY theo định nghĩa mới (đối xứng với SOS, LPS)

_SOW_AFTER = [20.6, 20.3, 19.2, 18.9, 18.7, 18.6, 18.9, 19.2, 19.5, 19.7, 19.75, 19.4, 18.8, 18.3, 18.0, 17.8]
_SOW_VOLS = {2: 3.0, 3: 2.0, 4: 1.5, 5: 1.2, 6: 0.6, 7: 0.5, 8: 0.45, 9: 0.4, 10: 0.35, 11: 1.0, 12: 2.0, 13: 1.5}


def _sow_frame(after: list[float] | None = None, vols: dict[int, float] | None = None) -> tuple[pd.DataFrame, int]:
    """Range 20-22 sau Markdown, rồi `after` (mặc định: SOW thủng support, hồi yếu về support cũ, rồi giảm tiếp). Trả về (frame, phiên đầu của `after`)."""
    base = DECLINE + _range_closes()
    n = len(base)
    after = _SOW_AFTER if after is None else after
    vols = _SOW_VOLS if vols is None else vols
    return _frame(base + after, overrides={n + k: v for k, v in vols.items()}), n


def _weak(res, kind: EventType) -> list:
    return sorted((e for e in res.revision.events + res.revision.candidates if e.kind == kind), key=lambda e: e.idx)


def test_sow_breakdown_confirmed_by_follow_through_then_lpsy() -> None:
    """Nến giảm mạnh thủng support là ứng viên; phiên sau đóng cửa dưới low của nó thì xác nhận. Hồi yếu về support cũ rồi cung quay lại: LPSY."""
    df, n = _sow_frame()
    res = analyze(df, _cfg())
    (sow,) = _weak(res, EventType.SOW)
    assert sow.idx == n + 2 and sow.details["scope"] == "breakdown" and sow.details["sow_definition"] == "candidate_confirmed"
    assert [h.status for h in sow.history] == [EventStatus.CANDIDATE, EventStatus.CONFIRMED] and sow.confirmed_idx == n + 3
    (lpsy,) = _weak(res, EventType.LPSY)
    assert lpsy in res.revision.events and res.revision.status_of(lpsy) == CONFIRMED
    assert lpsy.details["sow_date"] == f"{df.index[n + 2]:%Y-%m-%d}" and lpsy.details["resistance_level"] == 20.0
    assert lpsy.confirmed_idx >= sow.confirmed_idx and lpsy.close <= 20.0


def test_sow_candidate_rejected_when_level_reclaimed() -> None:
    df, n = _sow_frame(after=[20.6, 20.3, 19.2, 20.3, 20.6, 20.8, 21.0], vols={2: 3.0})
    (sow,) = _weak(analyze(df, _cfg()), EventType.SOW)
    assert sow.confirmed_idx == -1 and "lấy lại mức đã thủng" in sow.history[-1].reason


def test_confirmed_sow_rejected_when_close_back_above_range_mid() -> None:
    df, n = _sow_frame(after=[20.6, 20.3, 19.2, 18.9, 18.7, 19.5, 20.3, 20.8, 21.3, 21.5], vols={2: 3.0, 3: 2.0})
    res = analyze(df, _cfg())
    sow = next(e for e in _weak(res, EventType.SOW) if e in res.revision.events)
    assert res.revision.status_of(sow) == REJECTED and "giữa range" in sow.history[-1].reason


def test_strong_bars_in_same_breakdown_are_merged() -> None:
    df, n = _sow_frame(after=[20.6, 20.3, 19.2, 18.9, 17.8, 17.6, 17.5, 17.4], vols={2: 3.0, 4: 3.0})
    res = analyze(df, _cfg())
    sows = _weak(res, EventType.SOW)
    assert [e.idx for e in sows if e in res.revision.events] == [n + 2]
    merged = next(e for e in sows if e.idx == n + 4)
    assert merged.history[-1].status == EventStatus.REVISED and "gộp vào SOW" in merged.history[-1].reason


def _hold_cfg(bars: int = 6) -> Config:
    cfg = _cfg()
    return replace(cfg, revision=replace(cfg.revision, sow_hold_bars=bars))


def test_sow_hold_chi_xac_nhan_khi_het_cua_so_spring() -> None:
    """`sow_hold_bars`: cú thoát xuống còn có thể là Spring, chỉ xác nhận khi đủ số phiên không close nào lấy lại support."""
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, n = _sow_frame()
    for cut, status in ((n + 8, EventStatus.CANDIDATE), (n + 9, EventStatus.CONFIRMED)):      # phiên thủng n + 2, đủ 6 phiên ở n + 8
        res = analyze(df.iloc[:cut], _hold_cfg())
        (sow,) = _weak(res, EventType.SOW)
        assert sow.idx == n + 2 and sow.history[-1].status == status
        drawn = [e["i"] for e in build_view(res, build_payload(res, "X"), "X", "1D")["chart_events"] if e["kind"].startswith("SOW")]
        assert drawn == ([n + 2] if status == EventStatus.CONFIRMED else [])
    assert sow.confirmed_idx == n + 8 and "không close nào lấy lại" in sow.history[-1].reason


def test_sow_hold_gia_lay_lai_support_thi_khong_phai_sow() -> None:
    """Rũ bỏ: đóng cửa dưới low phiên thủng (quy tắc cũ đã xác nhận) rồi lấy lại support trước khi hết cửa sổ."""
    after = [20.6, 20.3, 19.2, 18.9, 18.7, 19.5, 20.3, 20.8, 21.3, 21.5]
    df, n = _sow_frame(after=after, vols={2: 3.0, 3: 2.0})
    assert [e.confirmed_idx for e in _weak(analyze(df, _cfg()), EventType.SOW)] == [n + 3]
    (sow,) = _weak(analyze(df, _hold_cfg()), EventType.SOW)
    assert sow.confirmed_idx == -1 and sow.history[-1].idx == n + 6 and "Spring hoặc shakeout" in sow.history[-1].reason


def test_sow_hold_moi_lan_thoat_chi_mot_sow() -> None:
    """Phiên giảm mạnh về sau của cùng lần thoát gộp vào SOW đầu tiên, kể cả khi đã quá `sow_merge_bars`."""
    df, n = _sow_frame(after=[20.6, 20.3, 19.2, 18.9, 17.8, 17.6, 17.5, 17.4, 17.3, 17.2], vols={2: 3.0, 4: 3.0})
    cfg = _hold_cfg()
    res = analyze(df, replace(cfg, revision=replace(cfg.revision, sow_merge_bars=1)))
    assert [e.idx for e in res.revision.events if e.kind == EventType.SOW] == [n + 2]


def test_lpsy_rejected_when_rally_goes_well_above_old_support() -> None:
    """Hồi lên vượt support cũ hơn 3%: cầu còn đủ mạnh, không phải LPSY."""
    after = _SOW_AFTER[:10] + [19.75, 20.2, 20.7, 20.9, 20.9]
    df, n = _sow_frame(after=after, vols={k: v for k, v in _SOW_VOLS.items() if k <= 10})
    res = analyze(df, _cfg())
    assert not any(e.kind == EventType.LPSY for e in res.revision.events)
    lpsy = _weak(res, EventType.LPSY)
    assert lpsy and "3%" in lpsy[0].history[-1].reason


def test_log_sow_is_reassessed_and_view_lists_only_new_definition() -> None:
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    res = analyze(make_wyckoff_distribution(), load_config("config/v3.yaml"))
    log = [e for e in res.distribution if e.kind == EventType.SOW]
    new = {e.idx for e in res.revision.events if e.kind == EventType.SOW}
    assert log and all(res.revision.status_of(e) == (CONFIRMED if e.idx in new else REJECTED) for e in log)
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    drawn = [e["i"] for e in view["chart_events"] if e["kind"] == "SOW"]
    assert len(drawn) == len(set(drawn)) and set(drawn) <= new


def _internal_sow_frame() -> tuple[pd.DataFrame, int]:
    """Range 20-22 có đáy swing nâng lên 21, rồi nến giảm mạnh thủng đáy 21 nhưng vẫn trên support 20."""
    base = DECLINE + _range_closes(48) + _range_closes(48, low=21.0, high=22.0)
    n = len(base)
    return _frame(base + [21.6, 20.4, 20.3, 20.25, 20.3, 20.4], overrides={n + 1: 3.0}), n


def test_internal_sow_breaks_swing_low_inside_range() -> None:
    df, n = _internal_sow_frame()
    res = analyze(df, _cfg())
    (sow,) = _weak(res, EventType.SOW)
    assert sow.idx == n + 1 and sow.details["scope"] == "internal" and res.revision.status_of(sow) == CONFIRMED
    assert sow.details["support"] < sow.close < sow.details["level"]


def test_internal_sow_is_shown_separately_and_is_not_distribution_evidence() -> None:
    """SOW nội bộ đối xứng với SOS nội bộ: nhãn riêng, không làm bằng chứng Distribution hay xu hướng Markdown."""
    from wyckoff.agent.payload import build_payload
    from wyckoff.web.viewmodel import build_view

    df, n = _internal_sow_frame()
    res = analyze(df, _cfg())
    (sow,) = _weak(res, EventType.SOW)
    assert sow.details["scope"] == "internal" and res.revision.status_of(sow) == CONFIRMED
    assert res.revision.labels[sow.event_id] == f"SOW nội bộ {sow.date:%d/%m/%Y}"
    for v in list(res.revision.range_verdicts.values()) + list(res.revision.distribution_verdicts.values()):
        assert not any(s.startswith("SOW") for s in v.supporting)
    assert not any(s.startswith("SOW") for h in res.revision.hypotheses for s in h.supporting)
    view = build_view(res, build_payload(res, "X"), "X", "1D")
    assert not [e for e in view["chart_events"] if e["i"] == sow.idx]      # giá chưa thoát range: không gắn nhãn SOW trên biểu đồ
    (item,) = [e for e in view["events"] if e["kind"] == "SOW nội bộ"]
    assert "chưa thủng hỗ trợ" in item["text"]


@pytest.mark.parametrize("on", [True, False])
def test_lpsy_internal_weakness_switch(monkeypatch, on: bool) -> None:
    """`lpsy_internal_weakness` quyết định SOW nội bộ có làm nền cho LPSY hay không; SOW thủng support luôn là nền."""
    import wyckoff.revision as revision

    seen: list[str] = []
    real = revision._lpsy_events

    def spy(df, sows, cfg):  # noqa: ANN001
        seen.extend(e.details["scope"] for e in sows)
        return real(df, sows, cfg)

    monkeypatch.setattr(revision, "_lpsy_events", spy)
    cfg = _cfg()
    cfg = replace(cfg, revision=replace(cfg.revision, lpsy_internal_weakness=on))
    analyze(_internal_sow_frame()[0], cfg)
    assert ("internal" in seen) is on
    seen.clear()
    analyze(_sow_frame()[0], cfg)
    assert seen == ["breakdown"]


def test_accumulation_band_runs_from_sc_to_first_lps() -> None:
    """Dải Accumulation: từ SC (nếu có) tới LPS đầu tiên (nếu có), kể cả khi LPS nằm sau phiên Markup bắt đầu."""
    from wyckoff.web.viewmodel import stage_segments

    df, _ = _sos_then_pullback(prefix=DECLINE)
    res = analyze(df, _cfg())
    v = res.revision.range_verdicts[0]
    (lps,) = [e for e in res.revision.events if e.kind == EventType.LPS and res.revision.status_of(e) == CONFIRMED]
    markup = next(h for h in res.revision.hypotheses if h.stage == "Markup")
    assert v.status == CONFIRMED and lps.idx > markup.start_idx
    assert v.band == (v.start_idx, lps.idx)
    seg = next(s for s in stage_segments(res) if s["kind"] == "accumulation")
    assert (seg["i0"], seg["i1"]) == (v.start_idx, lps.idx)
    # DEMO: SC ở phiên đầu range, chưa có LPS: dải giữ điểm cuối cũ
    demo = analyze(make_wyckoff_accumulation(), Config())
    dv = demo.revision.range_verdicts[0]
    (sc,) = [e for e in demo.revision.events if e.kind == EventType.SC]
    assert dv.band_start_idx == sc.idx and dv.band_end_idx is None and dv.band == (sc.idx, dv.end_idx)


def test_band_starts_at_sc_before_range_on_chart() -> None:
    """SC trước khung range: dải bắt đầu từ SC, không từ đầu range."""
    from wyckoff.web.viewmodel import stage_segments

    res = analyze(make_wyckoff_accumulation(), Config())
    v = res.revision.range_verdicts[0]
    res.revision.range_verdicts[0] = replace(v, band_start_idx=v.start_idx - 5)
    seg = next(s for s in stage_segments(res) if s["kind"] == "accumulation")
    assert seg["i0"] == v.start_idx - 5
    # LPS giữa range: dải không bị cắt ngắn trước điểm cuối cũ (trước Markup)
    res.revision.range_verdicts[0] = replace(v, band_end_idx=v.end_idx - 20)
    assert res.revision.range_verdicts[0].band == (v.start_idx, v.end_idx)
    seg = next(s for s in stage_segments(res) if s["kind"] == "accumulation")
    assert seg["i1"] == v.end_idx


def test_distribution_band_runs_to_first_lpsy() -> None:
    sup = analyze(_dist_frame(after=[28.0])[0], _cfg()).ranges[-1].support
    df, *_ = _dist_frame(after=[x + sup - 20.0 for x in _SOW_AFTER], after_vols=dict(_SOW_VOLS))
    res = analyze(df, _cfg())
    rng = res.ranges[-1]
    v = res.revision.distribution_verdicts[rng.range_id]
    (lpsy,) = [e for e in res.revision.events if e.kind == EventType.LPSY and e.range_id == rng.range_id]
    assert res.revision.primary_of(rng.range_id)[0] is v and lpsy.idx > rng.end_idx
    assert v.band == (rng.start_idx, lpsy.idx)
