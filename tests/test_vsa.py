"""Nhãn khối lượng VSA trên biểu đồ (wyckoff/web/vsa.py): Bán cao trào, Hấp thụ cung, Cạn cung..."""
from __future__ import annotations

import pandas as pd

from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.indicators.core import add_indicators
from wyckoff.web.viewmodel import build_view
from wyckoff.web.vsa import KINDS, classify, volume_notes

BUY_WORDS = ("nên mua", "nên bán", "khuyến nghị", "mua vào", "bán ra ngay", "cắt lỗ")
BASE = 30


def _frame(last: list[tuple[float, float, float, float, float]], drift: float = 0.0) -> pd.DataFrame:
    """BASE nến nền (giá 20 ± 0,2, khối lượng 1.000, mỗi nến đổi `drift` lần giá) rồi các nến (o, h, l, c, v) cho sẵn."""
    rows, price = [], 20.0
    for k in range(BASE):
        price *= 1 + drift
        o, c = price, price * (1.001 if k % 2 else 0.999)
        rows.append((o, max(o, c) + 0.2, min(o, c) - 0.2, c, 1000.0))
    rows += last
    idx = pd.bdate_range("2026-01-01", periods=len(rows))
    df = pd.DataFrame(rows, index=idx, columns=["open", "high", "low", "close", "volume"])
    return add_indicators(df)


def _last_kind(df: pd.DataFrame) -> str | None:
    hit = dict(classify(df))
    return hit.get(len(df) - 1)


def _ref(df: pd.DataFrame) -> float:
    return float(df["close"].iat[BASE - 1])


def test_ban_cao_trao_sau_nhip_giam() -> None:
    """Khối lượng gấp 3, biên độ rộng, nến giảm sau nhịp giảm 20 nến: Bán cao trào; kèm SC khi engine gắn SC."""
    base = _frame([], drift=-0.006)
    p = _ref(base)
    df = _frame([(p, p + 0.1, p - 2.0, p - 1.6, 3000.0)], drift=-0.006)
    assert _last_kind(df) == "selling_climax"
    note = volume_notes(df, {len(df) - 1: "SC"})[-1]
    assert note["label"] == "Bán cao trào (SC)" and note["tone"] == "neg" and note["strong"]
    assert "Khối lượng +" in note["text"] and "lần ATR" in note["text"]


def test_mua_cao_trao_sau_nhip_tang() -> None:
    base = _frame([], drift=0.006)
    p = _ref(base)
    df = _frame([(p, p + 2.0, p - 0.1, p + 1.6, 3000.0)], drift=0.006)
    assert _last_kind(df) == "buying_climax"


def test_hap_thu_cung_rut_chan_duoi() -> None:
    """Khối lượng 1,8 lần, bóng dưới dài, đóng cửa nửa trên: Hấp thụ cung."""
    p = _ref(_frame([]))
    df = _frame([(p, p + 0.1, p - 1.0, p + 0.05, 1800.0)])
    assert _last_kind(df) == "absorption"
    note = volume_notes(df)[-1]
    assert note["label"] == "Hấp thụ cung" and note["tone"] == "pos"


def test_ap_luc_ban_vuot_dinh_dong_cua_thap() -> None:
    p = _ref(_frame([]))
    df = _frame([(p, p + 1.0, p - 0.05, p, 1800.0)])
    assert _last_kind(df) == "selling_pressure"


def test_khoi_luong_dot_bien() -> None:
    """Khối lượng gấp 3 nhưng không khớp nhãn nào khác: Khối lượng đột biến."""
    p = _ref(_frame([]))
    df = _frame([(p, p + 0.6, p - 0.1, p + 0.5, 3000.0)])
    assert _last_kind(df) == "spike"


def test_can_cung_va_can_cau() -> None:
    """Khối lượng dưới 0,6 lần và thấp hơn hai nến trước, biên độ hẹp: nến giảm là Cạn cung, nến tăng là Cạn cầu."""
    p = _ref(_frame([]))
    down = _frame([(p, p + 0.05, p - 0.1, p - 0.08, 900.0), (p, p + 0.05, p - 0.1, p - 0.05, 800.0), (p, p + 0.02, p - 0.1, p - 0.09, 400.0)])
    assert _last_kind(down) == "no_supply"
    up = _frame([(p, p + 0.05, p - 0.1, p - 0.08, 900.0), (p, p + 0.05, p - 0.1, p - 0.05, 800.0), (p, p + 0.08, p - 0.02, p + 0.07, 400.0)])
    assert _last_kind(up) == "no_demand"
    # Khối lượng thấp nhưng không thấp hơn hai nến trước: không gắn nhãn
    flat = _frame([(p, p + 0.05, p - 0.1, p - 0.08, 300.0), (p, p + 0.05, p - 0.1, p - 0.05, 300.0), (p, p + 0.02, p - 0.1, p - 0.09, 400.0)])
    assert _last_kind(flat) is None


def test_nen_binh_thuong_khong_co_nhan() -> None:
    p = _ref(_frame([]))
    assert _last_kind(_frame([(p, p + 0.2, p - 0.2, p + 0.02, 1000.0)])) is None


def test_khong_look_ahead(ohlcv) -> None:
    """Nhãn tính trên đoạn dữ liệu đầu phải trùng nhãn của cùng các nến khi tính trên toàn bộ dữ liệu."""
    full = classify(add_indicators(ohlcv))
    for cut in (80, 150, len(ohlcv) - 30):
        part = classify(add_indicators(ohlcv.iloc[:cut]))
        assert part == [x for x in full if x[0] < cut]


def test_view_model_demo_co_nhan_khoi_luong(ohlcv) -> None:
    from wyckoff.pipeline import analyze

    res = analyze(ohlcv, load_config("config/v3.yaml"))
    view = build_view(res, build_payload(res, "DEMO", None), "DEMO", "1D")
    notes = view["volume_notes"]
    assert notes, "DEMO phải có ít nhất một nhãn khối lượng"
    assert all(n["kind"] in KINDS and 0 <= n["i"] < len(view["bars"]) and n["t"] == view["bars"][n["i"]]["t"] for n in notes)
    assert len({n["i"] for n in notes}) == len(notes)
    text = " ".join(n["text"] + n["label"] for n in notes).lower()
    assert not any(w in text for w in BUY_WORDS)
    # Tất định
    view2 = build_view(res, build_payload(res, "DEMO", None), "DEMO", "1D")
    assert view2["volume_notes"] == notes
