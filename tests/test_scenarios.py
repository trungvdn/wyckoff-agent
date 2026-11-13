"""Kịch bản cho thẻ "Kịch bản" (#51): chọn theo trạng thái engine, diễn giải bằng lời, không con số, không khuyến nghị."""
from __future__ import annotations

import re

import pytest

from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.revision import CONFIRMED, POTENTIAL, REJECTED
from wyckoff.web.scenarios import build_scenarios
from wyckoff.web.viewmodel import build_view

FORBIDDEN = re.compile(r"khuyến nghị (mua|bán)|nên (mua|bán)|điểm (mua|bán)|xác suất|tốt nhất", re.IGNORECASE)


def _texts(sc: dict) -> list[str]:
    out = []
    for s in sc["items"]:
        out += [s["title"], s["narrative"]] + [e["text"] for e in s["evidence"]]
    return out


def _check_common(sc: dict) -> None:
    items = sc["items"]
    assert len(items) >= 2
    assert [s["letter"] for s in items] == list("ABCDEFGH"[:len(items)])
    assert sum(s["current"] for s in items) <= 1
    for t in _texts(sc):
        assert not re.search(r"\d", t), f"có con số trong lời diễn giải: {t}"
        assert not FORBIDDEN.search(t), f"có lời khuyến nghị: {t}"
    for s in items:
        assert all(e["seen"] in (True, False, None) for e in s["evidence"])


def _cond(key: str, label: str, met: bool) -> dict:
    return {"key": key, "label": label, "met": met, "detail": "x"}


def test_markup_co_kich_ban_tiep_dien_va_re_accumulation() -> None:
    """Markup: A là Markup tiếp diễn (engine đang theo dõi), có Re-accumulation và Chuyển sang Distribution."""
    stage = {"view": "trend", "stage": "Markup", "since": "2024-01-02", "revision_status": CONFIRMED,
             "trend_state": "Markup Weakening",
             "trend_conditions": [_cond("hh_hl", "Hình thành HH–HL", True), _cond("dominance", "Cầu tiếp tục chiếm ưu thế", False),
                                  _cond("support", "Giữ hỗ trợ cấu trúc", True)],
             "strength": {"correction": {"active": True}}}
    events = [{"kind": "BC", "date": "2024-03-01", "status": "confirmed"}]
    sc = build_scenarios(stage, None, events)
    _check_common(sc)
    keys = [s["key"] for s in sc["items"]]
    assert keys == ["markup_continue", "reaccumulation", "to_distribution"]
    assert sc["items"][0]["current"] and sc["items"][0]["badge"]
    dist = {e["text"]: e["seen"] for e in sc["items"][2]["evidence"]}
    assert dist["Trạng thái Markup Weakening"] is True
    assert dist["Có BC hoặc UT ở vùng đỉnh"] is True
    assert dist["Cầu không còn chiếm ưu thế"] is True
    assert dist["Mất hỗ trợ cấu trúc"] is False


def test_markup_tiem_nang_them_breakout_that_bai() -> None:
    """Markup mới ở mức tiềm năng thì có thêm kịch bản Breakout thất bại."""
    stage = {"view": "trend", "stage": "Markup", "revision_status": POTENTIAL,
             "trend_conditions": [_cond("maintained", "Breakout được duy trì", False)]}
    sc = build_scenarios(stage, None, [])
    _check_common(sc)
    fail = next(s for s in sc["items"] if s["key"] == "breakout_fail")
    assert fail["evidence"][0]["seen"] is True


def test_markdown_co_kich_ban_dung_giam() -> None:
    """Markdown: tiếp diễn, Re-distribution, dừng giảm bắt đầu Accumulation; sự kiện bị bác bỏ không tính."""
    stage = {"view": "trend", "stage": "Markdown", "since": "2024-01-02", "revision_status": CONFIRMED,
             "trend_conditions": [_cond("lh_ll", "Cấu trúc LH–LL", True), _cond("no_demand", "Không có cầu đủ mạnh", True)]}
    events = [{"kind": "SC", "date": "2024-02-01", "status": REJECTED}]
    sc = build_scenarios(stage, None, events)
    _check_common(sc)
    assert [s["key"] for s in sc["items"]] == ["markdown_continue", "redistribution", "to_accumulation"]
    acc = {e["text"]: e["seen"] for e in sc["items"][2]["evidence"]}
    assert acc["Có PS hoặc SC"] is False
    assert acc["Xuất hiện cầu đủ mạnh"] is False


@pytest.mark.parametrize("primary", ["accumulation", "distribution"])
def test_range_dat_gia_thuyet_chinh_len_dau(primary: str) -> None:
    """Trong range: giả thuyết chính của engine đứng đầu và được đánh dấu; luôn có kịch bản range kéo dài."""
    acc = {"level": CONFIRMED, "structure_type": "Re-accumulation",
           "conditions": [_cond("range_kept", "Trading Range được duy trì", True), _cond("breakout", "SOS hoặc breakout đáng tin cậy", False)]}
    dist = {"level": POTENTIAL, "structure_type": "Distribution",
            "conditions": [_cond("breakdown", "Phá hỗ trợ", False)]}
    stage = {"view": "range", "accumulation": acc, "distribution": dist, "primary": primary, "distribution_phase": None}
    sc = build_scenarios(stage, "C", [])
    _check_common(sc)
    items = sc["items"]
    assert items[0]["key"] == primary and items[0]["current"]
    assert items[-1]["key"] == "range_extend"
    flat = {e["text"]: e["seen"] for e in items[-1]["evidence"]}
    assert flat == {"Trading Range được duy trì": True, "Chưa có phá vỡ đáng tin cậy ở cả hai phía": True}
    other = items[1]
    assert other["badge"] == ("Ứng viên" if primary == "accumulation" else "Đã xác nhận")
    assert items[0]["title"] == ("Re-accumulation rồi Markup" if primary == "accumulation" else "Distribution rồi Markdown")


def test_range_chua_co_gia_thuyet() -> None:
    """Range chưa có giả thuyết: vẫn đủ kịch bản, bằng chứng để ở trạng thái engine chưa theo dõi."""
    sc = build_scenarios({"view": "range", "accumulation": None, "distribution": None, "primary": "accumulation"}, None, [])
    _check_common(sc)
    assert all(e["seen"] is None for e in sc["items"][0]["evidence"])


def test_chua_co_xu_huong() -> None:
    sc = build_scenarios({"view": "transition"}, None, [])
    _check_common(sc)
    assert not any(s["current"] for s in sc["items"])


def test_view_model_demo_co_kich_ban(ohlcv) -> None:
    """View model có `scenarios` dựng từ engine trên dữ liệu DEMO."""
    from wyckoff.pipeline import analyze

    res = analyze(ohlcv, load_config("config/v3.yaml"))
    view = build_view(res, build_payload(res, "DEMO", None), "DEMO", "1D")
    _check_common(view["scenarios"])
    assert view["scenarios"]["note"]
