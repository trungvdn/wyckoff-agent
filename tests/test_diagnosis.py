"""Cột Chẩn đoán của trang cổ phiếu (wyckoff/web/diagnosis.py): 3 quy luật Wyckoff và Composite Man."""
from __future__ import annotations

from typing import Any

from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.web.diagnosis import build_diagnosis, cause_effect, composite_man, effort_result, supply_demand
from wyckoff.web.viewmodel import build_view

BUY_WORDS = ("nên mua", "nên bán", "khuyến nghị", "mua vào", "bán ra ngay", "cắt lỗ")


def _bar(i: int, o: float, c: float, v: int, vr: float | None = 1.0, h: float | None = None, low: float | None = None) -> dict[str, Any]:
    return {"t": f"2026-11-{i + 1:02d}", "o": o, "c": c, "h": h if h is not None else max(o, c) + 0.1,
            "l": low if low is not None else min(o, c) - 0.1, "v": v, "vr": vr}


def _view(**kw: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "timeframe": "1D", "bars": [], "events": [], "ranges": [], "target": None, "target_down": None,
        "stage": {"view": "range", "primary": "accumulation", "stage": "Accumulation", "distribution_phase": None},
        "phase": {"phase": "B"},
    }
    base.update(kw)
    return base


def test_cung_cau_theo_khoi_luong_phien_tang_giam() -> None:
    up = [_bar(i, 10, 10.5, 2000) for i in range(10)] + [_bar(i + 10, 10.5, 10, 1000) for i in range(10)]
    law = supply_demand(up)
    assert law["tone"] == "ok" and law["verdict"] == "Cầu chiếm ưu thế"
    assert "2,00 lần" in law["detail"]
    down = [_bar(i, 10, 10.5, 1000) for i in range(10)] + [_bar(i + 10, 10.5, 10, 2000) for i in range(10)]
    assert supply_demand(down)["tone"] == "bad"
    flat = [_bar(i, 10, 10.5, 1000) for i in range(10)] + [_bar(i + 10, 10.5, 10, 1000) for i in range(10)]
    assert supply_demand(flat)["verdict"] == "Cân bằng"
    assert supply_demand([_bar(i, 10, 10.5, 1000) for i in range(5)])["verdict"] == "Chỉ có phiên tăng"
    assert supply_demand([_bar(i, 10.5, 10, 1000) for i in range(5)])["tone"] == "bad"
    assert supply_demand([_bar(0, 10, 10, 1000)])["verdict"] == "Chưa đủ dữ liệu"


def test_cung_cau_chi_dung_20_nen_cuoi() -> None:
    old = [_bar(i, 10.5, 10, 9_000_000) for i in range(30)]
    recent = [_bar(i, 10, 10.5, 2000) for i in range(10)] + [_bar(i, 10.5, 10, 1000) for i in range(10)]
    assert supply_demand(old + recent)["tone"] == "ok"


def test_nguyen_nhan_ket_qua() -> None:
    rng = {"current": True, "support": 20.0, "resistance": 25.0, "i0": 10, "i1": 59}
    target = {"conservative": 29.4, "aggressive": 33.1, "reached": False}
    law = cause_effect(_view(ranges=[rng], target=target), "accumulation")
    assert law["tone"] == "ok" and law["verdict"] == "Nền đã dài"
    assert "50 phiên" in law["detail"] and "20,00–25,00" in law["detail"] and "25,0%" in law["detail"]
    assert "29,40" in law["detail"]
    short = cause_effect(_view(ranges=[{**rng, "i0": 50}]), "accumulation")
    assert short["verdict"] == "Nền còn ngắn"
    dist = cause_effect(_view(ranges=[rng]), "distribution")
    assert dist["tone"] == "bad"
    assert cause_effect(_view(), "accumulation")["verdict"] == "Không có trading range"
    weekly = cause_effect(_view(timeframe="1W", ranges=[{**rng, "i0": 47}]), "accumulation")
    assert "13 tuần" in weekly["detail"] and weekly["tone"] == "ok"


def test_no_luc_ket_qua() -> None:
    calm = [_bar(i, 10, 10.1, 1000, h=10.3, low=9.9) for i in range(19)]
    harmony = calm + [_bar(19, 10, 10.8, 3000, vr=2.4, h=10.85, low=9.95)]
    assert effort_result(harmony)["verdict"] == "Đồng thuận phía cầu"
    sell = calm + [_bar(19, 10.8, 10.0, 3000, vr=2.4, h=10.85, low=9.95)]
    assert effort_result(sell)["tone"] == "bad"
    absorb = calm + [_bar(19, 10.1, 10.2, 3000, vr=2.0, h=10.25, low=10.0)]
    law = effort_result(absorb)
    assert law["verdict"] == "Phân kỳ: lực bán bị hấp thụ"
    assert "20/11/2026" in law["detail"]
    assert effort_result(calm)["verdict"] == "Chưa có nỗ lực lớn"


def test_composite_man_theo_pha_va_su_kien() -> None:
    rng = {"current": True, "support": 20.0, "resistance": 25.0, "i0": 10, "i1": 59}
    ev = [{"kind": "Spring", "date": "2026-11-20", "text": "Thủng hỗ trợ rồi đóng cửa quay lại", "status": "confirmed"},
          {"kind": "SOS", "date": "2026-11-25", "text": "Phá kháng cự với volume cao", "status": "rejected"}]
    text = composite_man(_view(ranges=[rng], events=ev), "accumulation", "C")
    assert "kiểm định vùng hỗ trợ" in text
    assert "Spring ngày 20/11/2026" in text and "SOS" not in text   # sự kiện bị bác bỏ không nêu
    assert "50 phiên" in text
    assert "chưa đọc được" in composite_man(_view(stage={"view": "transition"}), None, None)
    assert "chưa xác định pha" in composite_man(_view(), "accumulation", None)


def test_view_model_demo_co_chan_doan(ohlcv) -> None:
    from wyckoff.pipeline import analyze

    res = analyze(ohlcv, load_config("config/v3.yaml"))
    view = build_view(res, build_payload(res, "DEMO", None), "DEMO", "1D")
    diag = view["diagnosis"]
    assert [x["key"] for x in diag["laws"]] == ["supply_demand", "cause_effect", "effort_result"]
    assert all(x["tone"] in ("ok", "warn", "bad") for x in diag["laws"])
    assert diag["composite_man"]
    text = (diag["composite_man"] + " ".join(x["detail"] + x["verdict"] for x in diag["laws"])).lower()
    assert not any(w in text for w in BUY_WORDS)
    # Tất định: dựng lại cho cùng kết quả
    assert build_diagnosis({k: v for k, v in view.items() if k != "diagnosis"}) == diag
