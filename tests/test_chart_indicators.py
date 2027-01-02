"""Chỉ báo người dùng tự chọn trên biểu đồ (wyckoff/chart_indicators.py, #106). Không gọi mạng."""
import pytest

from wyckoff.chart_indicators import MAX_ITEMS, build_indicators
from wyckoff.momentum import build_momentum
from wyckoff.scanner import _ENGINE_FILES
from wyckoff.synthetic import make_wyckoff_accumulation

CLOSE = [float(x) for x in make_wyckoff_accumulation()["close"]]
ALL = "ema-10-20,sma-20,bb-20-2,rsi-14,macd-12-26-9"


def test_khong_look_ahead_va_du_phien_moi_co():
    full, cut = build_indicators(CLOSE, ALL), build_indicators(CLOSE[:80], ALL)
    for key, lines in full.items():
        for name, values in lines.items():
            if name == "cross":
                assert cut[key][name] == [x for x in values if x["i"] < 80]
            else:
                assert len(values) == len(CLOSE) and cut[key][name] == values[:80]
    fast = full["ema-10-20"]["fast"]
    assert fast[:9] == [None] * 9 and fast[9] is not None
    assert full["sma-20"]["values"][19] == round(sum(CLOSE[:20]) / 20, 2)


def test_chu_ky_mac_dinh_khop_muc_dong_luong():
    out, m = build_indicators(CLOSE, ALL), build_momentum(__import__("pandas").Series(CLOSE))
    assert out["rsi-14"]["values"] == m["rsi"]
    assert (out["macd-12-26-9"]["macd"], out["macd-12-26-9"]["signal"], out["macd-12-26-9"]["hist"]) == (m["macd"], m["signal"], m["hist"])
    bb = out["bb-20-2"]
    assert bb["lower"][-1] < bb["mid"][-1] == out["sma-20"]["values"][-1] < bb["upper"][-1]


@pytest.mark.parametrize("ids", ["", "abc-1", "ema", "ema-20", "ema-1-20", "ema-10-251", "ema-2.5-20", "ema-nan-20", "ema-20-10", "bb-20-9", "macd-26-12-9",
                                 ",".join(f"sma-{n}" for n in range(2, 3 + MAX_ITEMS))])
def test_tu_choi_ma_chi_bao_sai(ids):
    with pytest.raises(ValueError):
        build_indicators(CLOSE, ids)


def test_diem_cat_dung_phien_doi_phia():
    out = build_indicators(CLOSE, "ema-10-20")["ema-10-20"]
    marks = out["cross"]
    assert marks and all(a["up"] != b["up"] for a, b in zip(marks, marks[1:]))
    for m in marks:
        i = m["i"]
        assert (out["fast"][i] >= out["slow"][i]) == m["up"] or out["fast"][i] == out["slow"][i]
        assert m["price"] == out["slow"][i]
    assert build_indicators([10.0] * 60, "ema-10-20")["ema-10-20"]["cross"] == []


def test_volume_profile_giu_du_khoi_luong_va_vung_gia_tri():
    bars = [{"t": f"{i:04d}", "h": c + 1, "l": c - 1, "v": 1000} for i, c in enumerate(CLOSE)]
    p = build_indicators(CLOSE, "vp-100-20", bars)["vp-100-20"]
    assert (p["start"], p["sessions"], len(p["rows"])) == (len(bars) - 100, 100, 20)
    total = sum(r["volume"] for r in p["rows"])
    assert abs(total - 100_000) <= 20
    inside = sum(r["volume"] for r in p["rows"] if p["value_low"] <= r["low"] and r["high"] <= p["value_high"])
    assert inside >= 0.7 * total and p["value_low"] < p["poc"] < p["value_high"]
    # Chỉ dùng nến đã có: cắt dữ liệu thì ra đúng profile của đoạn đó
    assert build_indicators(CLOSE[:150], "vp-100-20", bars[:150])["vp-100-20"]["start"] == 50
    for bad in ("vp-10-20", "vp-100-5", "vp-100-61", "vp-100"):
        with pytest.raises(ValueError):
            build_indicators(CLOSE, bad, bars)


def test_khong_doi_engine():
    assert not any("chart_indicators" in p for p in _ENGINE_FILES)
