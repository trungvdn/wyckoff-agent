"""Mốc pha B, C của lớp đánh giá lại (docs/stage-definitions.md#dải-pha-trên-biểu-đồ): `phase_b_first_reaction`, `phase_c_approach`."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd

from wyckoff.agent.payload import build_payload
from wyckoff.agent.report import template_explanation
from wyckoff.config import load_config
from wyckoff.detectors.models import Swing, TradingRange
from wyckoff.pipeline import AnalysisResult, analyze
from wyckoff.revision import PHASE_C_WAITING, _phase_b_start, _phase_c_start, _shakeout, _swing_break
from wyckoff.web.viewmodel import build_view

V3 = load_config("config/v3.yaml")
OFF = replace(V3, revision=replace(V3.revision, phase_b_first_reaction=False, phase_c_approach=False))
DAY = pd.Timestamp("2026-01-01")


def _swing(idx: int, kind: str) -> Swing:
    return Swing(idx, DAY, 20.0, kind, idx + 5)


def _range(start: int, confirmed: int) -> TradingRange:
    return TradingRange(range_id=0, start_idx=start, start_date=DAY, end_idx=confirmed, end_date=DAY, confirmed_idx=confirmed,
                        confirmed_date=DAY, support=20.0, resistance=22.0, atr_at_confirm=0.5, context="trung tính", prior_return=None)


SWINGS = [_swing(10, "high"), _swing(18, "low"), _swing(26, "high"), _swing(34, "low"), _swing(42, "high")]


def test_moc_b_la_nhip_thu_lai_dau_tien() -> None:
    assert _phase_b_start(SWINGS, 5, _range(5, 60), True, V3) == 23       # đỉnh 10, đáy 18 xác nhận ở 23
    assert _phase_b_start(SWINGS, 5, _range(5, 60), False, V3) == 31      # đáy 18, đỉnh 26 xác nhận ở 31
    assert _phase_b_start(SWINGS, 10, _range(10, 60), True, V3) == 23     # đầu range là chính đỉnh phản ứng
    assert _phase_b_start(SWINGS, 5, _range(5, 20), True, V3) == 20       # không muộn hơn phiên xác nhận range
    assert _phase_b_start([], 5, _range(5, 60), True, V3) == 60
    assert _phase_b_start(SWINGS, 5, _range(5, 60), True, OFF) == 60


def test_moc_c_la_dau_nhip_di_vao_phep_thu() -> None:
    assert _phase_c_start(SWINGS, 50, 23, True, V3) == 42
    assert _phase_c_start(SWINGS, 50, 23, False, V3) == 34
    assert _phase_c_start(SWINGS, 50, 45, True, V3) == 50                 # không có swing sau pha B
    assert _phase_c_start(SWINGS, 50, 23, True, OFF) == 50


def _spring_frame(tail: list[float]) -> pd.DataFrame:
    """Giảm 60 -> 21, đi ngang 20–22 rồi rũ xuống dưới hỗ trợ; `tail`: các close sau đó."""
    base = list(np.linspace(60.0, 21.0, 140)) + [21 + np.sin(2 * np.pi * i / 16) for i in range(80)]
    c = np.array(base + tail)
    o = np.r_[c[0], c[:-1]]
    v = np.array([1.6e6 if i >= 140 and c[i] > o[i] else 1e6 for i in range(len(c))])
    low = np.minimum(o, c) - 0.1
    low[len(base) + 1] = 18.6                                             # râu dưới dài: từ chối giá thấp
    v[len(base) + 1] = 2.2e6
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) + 0.1, "low": low, "close": c, "volume": v},
                        index=pd.bdate_range("2024-01-01", periods=len(c)))


def _view(res: AnalysisResult) -> dict:
    return build_view(res, build_payload(res, "AAA"), "AAA", "1D")


def test_spring_tiem_nang_mo_pha_c_cho_xac_nhan() -> None:
    df = _spring_frame([19.7, 19.75, 19.7])
    res, old = analyze(df, V3), analyze(df, OFF)
    pend = [e for e in res.revision.candidates if e.kind.value == "Spring" and res.revision.status_of(e) == "potential"]
    assert pend
    view = _view(res)
    assert view["phase"]["phase"] == "C"
    assert view["phase"]["title"].endswith(PHASE_C_WAITING) and view["phase"]["reason"].endswith(PHASE_C_WAITING)
    assert view["phase_segments"][-1]["i0"] < pend[-1].idx                # từ đầu nhịp giảm, không phải từ phiên Spring
    assert "Spring đã xác nhận" not in str(template_explanation(build_payload(res, "AAA")))
    assert _view(old)["phase"]["phase"] != "C"
    # Chỉ ghi nhận: nhật ký, sự kiện và nhãn cấu trúc không đổi
    pd.testing.assert_frame_equal(res.phases.series, old.phases.series)
    assert res.events == old.events and res.revision.range_verdicts == old.revision.range_verdicts


def test_spring_that_bai_thi_bo_pha_c() -> None:
    res = analyze(_spring_frame([19.7, 19.75, 19.0, 18.0, 17.0, 16.0, 15.0]), V3)
    assert _view(res)["phase"]["phase"] != "C"


def _shake(lows: list[tuple[float, float, float]]) -> int | None:
    """`lows`: (high, low, close) sau 30 phiên ở giữa range 20–22; trả về phiên rũ biên tính từ phiên đầu của `lows`."""
    rows = [(21.2, 20.8, 21.0)] * 30 + lows
    df = pd.DataFrame(rows, columns=["high", "low", "close"]).assign(atr=0.5)
    got = _shakeout(df, replace(_range(0, 20), end_confirmed_idx=None), True, V3)
    return None if got is None else got - 30


def test_ru_bien_chua_dat_spring() -> None:
    dip = [(20.6, 19.7, 19.8), (20.4, 19.6, 20.3)]
    assert _shake(dip + [(21.0, 20.4, 20.9)]) == 1                        # đáy ở phiên thứ hai, close vượt high phiên close thấp nhất
    assert _shake(dip) is None                                            # chưa có phản ứng
    assert _shake(dip + [(21.0, 20.4, 20.9), (20.5, 19.5, 19.7)]) is None  # lại đóng cửa dưới hỗ trợ
    assert _shake([(20.6, 19.97, 20.2), (21.0, 20.4, 20.9)]) is None      # râu chưa quá 0,1 ATR
    assert _shake([(21.0, 20.4, 20.9)]) is None


def test_ru_bien_khong_xet_range_da_thoat() -> None:
    df = pd.DataFrame([(21.2, 20.8, 21.0)] * 30 + [(20.6, 19.7, 19.8), (21.0, 20.4, 20.9)], columns=["high", "low", "close"]).assign(atr=0.5)
    assert _shakeout(df, replace(_range(0, 20), end_confirmed_idx=31), True, V3) is None


def test_pha_d_tu_close_pha_day_gan_nhat() -> None:
    """Range thoát xuống mà chưa có SOW trước cú phá biên: D từ close đầu tiên dưới đáy cuối cùng của pha B, C (GEX 2026)."""
    close = np.array([22.0, 21.8, 22.4, 24.1, 21.5, 22.7, 21.5, 21.2, 20.5, 19.9, 19.8])
    swings = [Swing(1, DAY, 21.8, "low", 1), Swing(3, DAY, 24.1, "high", 3), Swing(4, DAY, 21.5, "low", 4)]
    assert _swing_break(close, swings, 0, None, 9, True, V3) == 7
    assert _swing_break(close, swings, 0, 10, 9, True, V3) == 7            # SOW chỉ có sau pha E
    assert _swing_break(close, swings, 0, 5, 9, True, V3) == 5             # đã có pha D thì giữ
    assert _swing_break(close, swings, 0, None, None, True, V3) is None    # range chưa thoát: không đoán trước
    assert _swing_break(close, swings, 0, None, 7, True, V3) is None       # phá đáy cùng phiên với biên: không có đoạn D
    assert _swing_break(close, swings, 0, None, 9, True, replace(V3, revision=replace(V3.revision, phase_d_swing_break=False))) is None
    up = [replace(s, price=-s.price, kind="high" if s.kind == "low" else "low") for s in swings]
    assert _swing_break(-close, up, 0, None, 9, False, V3) == 7
