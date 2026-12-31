"""Đồng bộ cấu trúc và pha (22/12/2026, docs/revision-rules.md#đồng-bộ-cấu-trúc-và-pha): nhãn theo cú thoát thực tế, Re-distribution,
pha khớp giai đoạn, pha C và D hết hạn, PSY. Chạy với `config/v3.yaml`; mỗi khóa tắt thì về hành vi cũ."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from wyckoff.agent.payload import build_payload
from wyckoff.config import Config, RangeConfig, load_config
from wyckoff.detectors.models import EventType
from wyckoff.detectors.trading_range import _cluster_top
from wyckoff.pipeline import analyze
from wyckoff.revision import CONFIRMED, POTENTIAL, REDISTRIBUTION, REJECTED, RangeVerdict, Verdict, _contested, _phase_c_expiry, _side_lost_idx
from wyckoff.scanner import classify_stage
from wyckoff.web.viewmodel import TR_UNDECIDED, build_view

V3 = load_config("config/v3.yaml")
NEW_KEYS = {"acc_breakdown_rejects": False, "redistribution": False, "phase_alignment": False, "phase_c_max_bars": 0,
            "phase_d_fades": False, "psy_events": False, "phase_b_first_reaction": False, "phase_c_approach": False,
            "phase_c_last_test": False, "phase_d_swing_break": False, "phase_e_first_break": False, "break_retest_max": 0.0}
OLD = replace(V3, revision=replace(V3.revision, **NEW_KEYS))


def _frame(closes: list[float], vols: dict[int, float] | None = None) -> pd.DataFrame:
    c = np.array(closes, dtype=float)
    o = np.r_[c[0], c[:-1]]
    v = np.full(len(c), 1_000_000.0)
    for i, m in (vols or {}).items():
        v[i] *= m
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.1, "low": np.minimum(o, c) - 0.1, "close": c, "volume": v},
                        index=pd.bdate_range("2024-01-01", periods=len(c)))


def _wave(bars: int, low: float = 20.0, high: float = 22.0, period: int = 16) -> list[float]:
    return [low + (high - low) * (0.5 + 0.5 * np.sin(2 * np.pi * i / period)) for i in range(bars)]


DECLINE = list(np.linspace(60.0, 21.0, 140))
RISE = list(np.linspace(10.0, 21.0, 140))


def _after_decline(tail: list[float], demand: float = 1.0, supply: float = 1.0, bars: int = 80) -> pd.DataFrame:
    """Giảm dài, đi ngang 20–22 rồi `tail`. `demand`, `supply`: bội số volume của phiên tăng, phiên giảm trong range."""
    base = DECLINE + _wave(bars)
    n0 = len(DECLINE)
    vols = {i: demand if base[i] > base[i - 1] else supply for i in range(n0, len(base))}
    return _frame(base + tail, vols)


def _view(df: pd.DataFrame, cfg: Config) -> dict:
    res = analyze(df, cfg)
    return build_view(res, build_payload(res, "AAA"), "AAA", "1D")


def _active(res):
    return next(r for r in reversed(res.ranges) if r.end_confirmed_idx is None)


def _supply_range(tail: list[float] | None = None, tail_vols: dict[int, float] | None = None) -> pd.DataFrame:
    """Sau Markdown, range có đỉnh thấp dần và volume dồn vào phiên giảm: phía cung chiếm ưu thế."""
    shrink = [20 + a * (0.5 + 0.5 * np.sin(2 * np.pi * i / 16)) for a, n in ((1.7, 16), (1.4, 16), (1.1, 12)) for i in range(n)]
    base = DECLINE + _wave(48) + shrink
    vols = {i: 1.0 if base[i] > base[i - 1] else 2.2 for i in range(len(DECLINE), len(base))}
    return _frame(base + (tail or []), {**vols, **{len(base) + k: m for k, m in (tail_vols or {}).items()}})


BREAKDOWN = dict(tail=[19.7, 18.8, 18.2, 18.0, 17.8], tail_vols={1: 3.0, 2: 2.5})


def _psy_frame() -> tuple[pd.DataFrame, int, int]:
    """Tăng 70 phiên từ 20 lên 30; phiên PSY (bóng trên dài, volume 1,8 lần, dưới ngưỡng BC), giảm nhẹ, tăng tiếp tới BC rồi giảm mạnh."""
    c = list(np.linspace(20, 30, 70))
    p = len(c)
    c += [30.3, 29.6, 29.2, 29.0, 29.3] + list(np.linspace(29.6, 32.0, 10))
    b = len(c)
    df = _frame(c + [33.2, 32.6, 31.8, 31.0, 30.2, 30.0, 30.2, 30.4], {p: 1.9, b: 5.0})
    df.iloc[p, df.columns.get_loc("high")] = 31.3
    df.iloc[b, df.columns.get_loc("high")] = 33.9
    return df, p, b


# ------------------------------------------------------------- Support bị phá

SHALLOW = [19.7, 19.45, 19.4, 19.4, 19.4]     # close dưới support 20 quá 0,5 ATR nhưng chưa đủ sâu để range kết thúc ngay


def test_support_bi_pha_thi_accumulation_bi_bac_bo_ngay() -> None:
    """Lỗi cũ: range chờ xác nhận thoát tới 10 phiên, trong lúc đó thẻ vẫn ghi Accumulation đang hình thành, pha B."""
    df = _after_decline(SHALLOW, demand=2.0)
    before, after = _view(df, OLD), _view(df, V3)
    assert before["stage"]["title"] == "Accumulation đang hình thành" and before["phase"]["title"] == "Pha B"
    assert after["stage"]["title"] == TR_UNDECIDED and after["phase"]["title"] == "Dưới hỗ trợ, chờ xác nhận"
    res = analyze(df, V3)
    v = res.revision.range_verdicts[_active(res).range_id]
    assert v.status == REJECTED and "close dưới support" in v.history[-1].reason


def test_lay_lai_support_thi_mo_lai_gia_thuyet() -> None:
    res = analyze(_after_decline(SHALLOW + [20.4, 20.8, 21.0], demand=2.0), V3)
    v = res.revision.range_verdicts[_active(res).range_id]
    assert [h.status for h in v.history[-2:]] == [REJECTED, POTENTIAL] and "lấy lại support" in v.history[-1].reason


def test_mot_phien_thung_ho_tro_chua_bac_bo_nhung_pha_cho_xac_nhan() -> None:
    v = _view(_after_decline([19.0], demand=2.0), V3)
    assert v["stage"]["title"] == "Accumulation đang hình thành"
    assert v["phase"]["phase"] == "potential" and v["phase"]["title"] == "Dưới hỗ trợ, chờ xác nhận"


def test_rau_nen_xuyen_nhe_khong_pha_cau_truc() -> None:
    """Râu dưới xuyên support mà close vẫn trong range: cấu trúc và pha giữ nguyên."""
    df = _after_decline([20.3, 20.4], demand=2.0)
    df.iloc[-2, df.columns.get_loc("low")] = 19.2
    res = analyze(df, V3)
    assert res.revision.range_verdicts[_active(res).range_id].status != REJECTED
    assert _view(df, V3)["phase"]["phase"] in ("B", "C")


# ------------------------------------------------------------- Re-distribution

def test_range_sau_markdown_nghieng_cung_la_redistribution() -> None:
    """Lỗi cũ: range sau Markdown chỉ có giả thuyết Accumulation, dù cung áp đảo và đỉnh thấp dần."""
    df = _supply_range()
    assert _view(df, OLD)["stage"]["title"] == "Accumulation đang hình thành"
    v = _view(df, V3)
    assert v["stage"]["title"] == "Re-distribution đang hình thành" and classify_stage(v["stage"]["title"]) == ("Re-distribution", "developing")
    assert v["stage"]["primary"] == v["diagnosis"]["side"] == "distribution"
    assert v["stage_segments"][-1]["kind"] == "redistribution_developing"
    assert v["diagnosis"]["phase"] == v["phase"]["phase"] == v["stage"]["distribution_phase"]["phase"]
    assert "đà tăng" not in v["diagnosis"]["composite_man"].lower()


def test_pha_ho_tro_xac_nhan_redistribution_va_bac_bo_accumulation() -> None:
    df = _supply_range(**BREAKDOWN)
    res = analyze(df, V3)
    (rid, dist), = res.revision.distribution_verdicts.items()
    assert dist.structure_type == REDISTRIBUTION and dist.status == CONFIRMED and dist.is_distribution and dist.is_redistribution
    acc = res.revision.range_verdicts[rid]
    assert acc.status == REJECTED and acc.history[-1].reason == "Re-distribution đã xác nhận"
    assert _view(df, OLD)["phase"]["title"] == "Cấu trúc vô hiệu"
    assert _view(df, V3)["phase"]["phase"] == "E"


def test_quy_tac_ban_distribution_khong_doi_nghia() -> None:
    """Quy tắc bán "Giai đoạn là Distribution" đọc `kind` của dải: Re-distribution có kind riêng, không làm quy tắc cũ tự đạt."""
    kinds = {s["kind"] for s in _view(_supply_range(**BREAKDOWN), V3)["stage_segments"]}
    assert "distribution" not in kinds


def test_range_tranh_chap_khong_goi_ten_ben_nao() -> None:
    v = _view(_after_decline([], supply=2.0), V3)
    assert v["stage"]["title"] == TR_UNDECIDED and classify_stage(TR_UNDECIDED) == ("unclear", None)
    assert v["stage_segments"][-1]["label"] == "TR ?" and v["phase"]["phase"] in ("A", "B", "C")
    assert "còn ngang nhau" in v["diagnosis"]["composite_man"]


def test_contested_can_hai_phia_con_hieu_luc() -> None:
    day = pd.Timestamp("2026-12-22")

    def verdict(kind: str, *status: str) -> RangeVerdict:
        return RangeVerdict(0, kind, 0, 9, tuple(Verdict(s, i, day) for i, s in enumerate(status)))

    acc, dist = verdict("Accumulation", POTENTIAL), verdict(REDISTRIBUTION, POTENTIAL)
    assert _contested(acc, dist)
    assert not _contested(acc, None) and not _contested(acc, verdict(REDISTRIBUTION, POTENTIAL, REJECTED))
    assert not _contested(acc, verdict(REDISTRIBUTION, POTENTIAL, "developing"))      # mức cao hơn thắng


# ------------------------------------------------------------- Pha khớp giai đoạn

def test_range_khong_ro_ben_van_co_pha() -> None:
    df = _frame(_wave(200))
    old, new = _view(df, OLD), _view(df, V3)
    assert old["stage"]["title"] == "Accumulation" and old["phase"]["phase"] is None      # tên trơn bị đọc là đã xác nhận
    assert new["stage"]["title"] == TR_UNDECIDED and new["phase"]["phase"] in ("B", "C")


@pytest.mark.parametrize("tail", [list(np.linspace(19.4, 14, 30)), [19.6, 18.6, 18.5, 18.4]])
def test_thoat_xuong_khong_con_pha_tich_luy_hay_vo_hieu(tail: list[float]) -> None:
    df = _after_decline(tail, demand=2.0)
    assert _view(df, OLD)["phase"]["title"] == "Cấu trúc vô hiệu"
    v = _view(df, V3)
    assert v["stage"]["stage"] == "Markdown"
    assert v["phase"]["phase"] == ("E" if v["stage"]["revision_status"] == CONFIRMED else "potential") == v["diagnosis"]["phase"]


def test_pha_c_het_han() -> None:
    assert V3.revision.phase_c_max_bars == V3.lifecycle.watch_bars
    assert _phase_c_expiry([10, 30], None, 200, V3)[0][:2] == ("B", 91)
    assert _phase_c_expiry([10, 30], 80, 200, V3) == []       # đã có pha D
    assert _phase_c_expiry([10, 30], None, 85, V3) == []      # chưa tới hạn
    assert _phase_c_expiry([10, 30], None, 200, OLD) == []


def test_pha_d_mat_khi_gia_ve_nua_doi_dien() -> None:
    close = np.array([11.0] * 5 + [9.0] * 5 + [11.0] * 3 + [9.0] * 4)
    assert _side_lost_idx(close, 0, len(close) - 1, 10.0, 5, below=True) == 9
    assert _side_lost_idx(close, 0, len(close) - 1, 10.0, 5, below=False) == 4
    assert _side_lost_idx(close, 0, len(close) - 1, 10.0, 6, below=True) == -1


# ------------------------------------------------------------- PSY

def test_psy_xac_nhan_khi_co_bc_cao_hon() -> None:
    df, p, b = _psy_frame()
    rv = analyze(df, V3).revision
    (psy,) = [e for e in rv.events if e.kind == EventType.PSY]
    bc = next(e for e in rv.events if e.kind == EventType.BC and e.idx == b)
    assert psy.idx == p and psy.confirmed_idx == bc.confirmed_idx and rv.status_of(psy) == CONFIRMED
    assert not [e for e in analyze(df.iloc[:bc.confirmed_idx], V3).revision.events if e.kind == EventType.PSY]
    assert not [e for e in analyze(df, OLD).revision.events if e.kind == EventType.PSY]


# ------------------------------------------------------------- Biên theo cụm

def test_bien_cum_bo_rau_don_le() -> None:
    high = np.array([10.0, 10.5, 12.0, 10.4, 10.2, 10.0, 10.1, 10.45, 10.2, 10.0])
    close = high - 0.3
    close[2] = 10.2
    assert _cluster_top(high, close, tol=0.2, gap=5) == 10.5            # 10,5 được chạm lại ở 10,45; râu 12,0 đứng một mình
    assert _cluster_top(high, close, tol=2.0, gap=5) == 12.0
    assert _cluster_top(high, high.copy(), tol=0.2, gap=5) == 12.0       # không thấp hơn close cao nhất
    assert RangeConfig().boundary == "pivot" and V3.ranges.boundary == "close_support"


# ------------------------------------------------------------- Bất biến

SCENES = {"shallow": lambda: _after_decline(SHALLOW + [20.4, 20.8, 21.0, 21.3, 21.0, 20.6], demand=2.0), "supply": lambda: _supply_range(**BREAKDOWN),
          "contested": lambda: _after_decline([], supply=2.0), "down": lambda: _after_decline(list(np.linspace(19.4, 14, 30)), supply=2.0),
          "psy": lambda: _psy_frame()[0]}


@pytest.mark.parametrize("name", list(SCENES))
def test_no_lookahead_voi_khoa_moi(name: str) -> None:
    """Trạng thái cấu trúc và PSY tại phiên t trên dữ liệu đầy đủ = trạng thái cuối khi chạy trên dữ liệu cắt tại t."""
    df = SCENES[name]()
    full = analyze(df, V3).revision
    for t in range(len(df) - 2, max(100, len(df) - 60) if name != "psy" else 74, -3):
        cut = analyze(df.iloc[:t + 1], V3).revision
        for side in ("range_verdicts", "distribution_verdicts"):
            a, b = getattr(cut, side), getattr(full, side)
            for rid in set(a) | set(b):
                assert (b[rid].status_at(t) if rid in b else None) == (a[rid].status if rid in a else None), (name, t, side, rid)
        assert {e.event_id for e in cut.events} == {e.event_id for e in full.events if e.confirmed_idx <= t}, (name, t)


@pytest.mark.parametrize("name", list(SCENES))
def test_chi_ghi_nhan(name: str) -> None:
    """Bật khóa mới không đổi nhật ký sự kiện, pha và điểm tin cậy."""
    df = SCENES[name]()
    old, new = analyze(df, OLD), analyze(df, V3)
    assert [(e.kind, e.idx, e.confirmed_idx) for e in old.events] == [(e.kind, e.idx, e.confirmed_idx) for e in new.events]
    pd.testing.assert_frame_equal(old.phases.series, new.phases.series)
    assert build_payload(old, "AAA")["confidence"] == build_payload(new, "AAA")["confidence"]


def test_mac_dinh_tat() -> None:
    rc = Config().revision
    assert {k: getattr(rc, k) for k in NEW_KEYS} == NEW_KEYS


def test_pha_bien_cung_phia_van_cho_xac_nhan() -> None:
    """Re-distribution pha B, một phiên đóng cửa dưới hỗ trợ (chưa có SOW): cú phá biên còn chờ xác nhận, không giữ pha B."""
    v = _view(_supply_range(tail=[19.7, 19.3]), V3)
    assert v["stage"]["title"] == "Re-distribution đang hình thành"
    assert v["phase"]["phase"] == v["diagnosis"]["phase"] == v["stage"]["distribution_phase"]["phase"] == "potential"
    assert v["phase"]["title"] == "Dưới hỗ trợ, chờ xác nhận"
