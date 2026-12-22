"""Kịch bản cho thẻ "Kịch bản" trên trang cổ phiếu (#51).

Chọn bộ kịch bản theo trạng thái engine đã tính (giai đoạn, xu hướng, giả thuyết Accumulation/Distribution, pha) và diễn
giải bằng mẫu câu tất định, không gọi LLM, không đưa con số. Bằng chứng lấy từ điều kiện của engine: `seen` là True khi
điều kiện đã đạt, False khi chưa, None khi engine không theo dõi trực tiếp. Chỉ mô tả, không phải khuyến nghị mua bán;
không có xác suất, không xếp hạng.
"""
from __future__ import annotations

from typing import Any

from wyckoff.revision import CONFIRMED, DEVELOPING, POTENTIAL, REDISTRIBUTION, REJECTED

DISCLAIMER = "Các diễn biến engine đang theo dõi, mô tả bằng lời; không phải dự báo hay khuyến nghị mua bán."
CURRENT_BADGE = "Engine đang theo dõi"
LEVEL_BADGE = {CONFIRMED: "Đã xác nhận", DEVELOPING: "Đang hình thành", POTENTIAL: "Ứng viên", REJECTED: "Đã bác bỏ"}
LETTERS = "ABCDEFGH"


def _ev(text: str, seen: bool | None) -> dict[str, Any]:
    return {"text": text, "seen": None if seen is None else bool(seen)}


def _met(conditions: list[dict[str, Any]], key: str) -> bool | None:
    """Điều kiện `key` đã đạt chưa; không có trong danh sách -> None."""
    for c in conditions:
        if c["key"] == key:
            return bool(c["met"])
    return None


def _not(v: bool | None) -> bool | None:
    return None if v is None else not v


def _from_conditions(conditions: list[dict[str, Any]], keys: tuple[str, ...] | None = None) -> list[dict[str, Any]]:
    """Bằng chứng là nhãn điều kiện của engine (đã viết bằng lời), giữ thứ tự `keys` nếu có."""
    if keys is None:
        return [_ev(c["label"], c["met"]) for c in conditions]
    by_key = {c["key"]: c for c in conditions}
    return [_ev(by_key[k]["label"], by_key[k]["met"]) for k in keys if k in by_key]


def _has_event(events: list[dict[str, Any]], kinds: set[str], since: str | None) -> bool:
    return any(e["kind"] in kinds and e.get("status") != REJECTED and (since is None or e["date"] >= since) for e in events)


def _scenario(key: str, title: str, narrative: str, evidence: list[dict[str, Any]], *, current: bool = False,
              badge: str | None = None) -> dict[str, Any]:
    return {"key": key, "title": title, "narrative": narrative, "evidence": evidence, "current": current,
            "badge": CURRENT_BADGE if current else badge}


def _markup(stage: dict[str, Any], events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cond = stage.get("trend_conditions") or []
    state = stage.get("trend_state")
    since = stage.get("since")
    correction = (stage.get("strength") or {}).get("correction") or {}
    out = [_scenario(
        "markup_continue", "Markup tiếp diễn",
        "Giá tiếp tục tạo đỉnh cao hơn và đáy cao hơn (HH, HL). Demand hiệu quả ở các nhịp tăng, "
        "Supply yếu ở các nhịp điều chỉnh.",
        _from_conditions(cond, ("hh_hl", "hh_hl_multi", "supply_weak", "dominance", "support")), current=True)]
    out.append(_scenario(
        "reaccumulation", "Re-accumulation",
        "Giá chững lại và đi ngang thành một trading range mới để hấp thụ lượng cung còn lại, "
        "giữ được trên nền giá cũ, rồi tiếp tục Markup.",
        [_ev("Đang có nhịp điều chỉnh sau đỉnh gần nhất", correction.get("active")),
         _ev("Nhịp điều chỉnh nông, volume giảm dần", _met(cond, "supply_weak")),
         _ev("Giữ hỗ trợ cấu trúc", _met(cond, "support")),
         _ev("Xuất hiện vùng đi ngang mới có hỗ trợ và kháng cự rõ", None)]))
    if stage.get("revision_status") == POTENTIAL:
        out.append(_scenario(
            "breakout_fail", "Breakout thất bại",
            "Giá không giữ được trên kháng cự cũ và quay lại trong nền giá trước đó; Markup chưa được xác nhận "
            "và trading range cũ tiếp tục.",
            [_ev("Giá đóng cửa trở lại dưới kháng cự cũ", _not(_met(cond, "maintained"))),
             _ev("Phiên giảm có volume lớn, spread rộng", _not(_met(cond, "supply_weak")))]))
    out.append(_scenario(
        "to_distribution", "Chuyển sang Distribution",
        "Đà tăng yếu dần, giá khó tạo đỉnh mới. Supply xuất hiện ở vùng giá cao (BC, UT) và giá bắt đầu đi ngang "
        "thay vì tiếp tục tăng.",
        [_ev("Trạng thái Markup Weakening", state == "Markup Weakening"),
         _ev("Có BC hoặc UT ở vùng đỉnh", _has_event(events, {"BC", "UT", "UTAD"}, since)),
         _ev("Cầu không còn chiếm ưu thế", _not(_met(cond, "dominance"))),
         _ev("Mất hỗ trợ cấu trúc", _not(_met(cond, "support")))]))
    return out


def _markdown(stage: dict[str, Any], events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cond = stage.get("trend_conditions") or []
    since = stage.get("since")
    out = [_scenario(
        "markdown_continue", "Markdown tiếp diễn",
        "Giá tiếp tục tạo đỉnh thấp hơn và đáy thấp hơn (LH, LL). Các nhịp hồi yếu, Supply áp đảo Demand.",
        _from_conditions(cond, ("lh_ll", "weak_rally", "supply", "no_demand")), current=True)]
    out.append(_scenario(
        "redistribution", "Re-distribution",
        "Giá tạm đi ngang thành một trading range; nguồn cung tiếp tục được phân phối ở các nhịp hồi rồi giá giảm tiếp.",
        [_ev("Nhịp hồi yếu", _met(cond, "weak_rally")),
         _ev("Không có cầu đủ mạnh", _met(cond, "no_demand")),
         _ev("Xuất hiện vùng đi ngang mới có hỗ trợ và kháng cự rõ", None)]))
    if stage.get("revision_status") == POTENTIAL:
        out.append(_scenario(
            "breakdown_fail", "Breakdown thất bại",
            "Giá lấy lại hỗ trợ cũ và quay về trong nền giá trước đó; Markdown chưa được xác nhận.",
            [_ev("Giá đóng cửa trở lại trên hỗ trợ cũ", _not(_met(cond, "breakdown"))),
             _ev("Xuất hiện cầu đủ mạnh", _not(_met(cond, "no_demand")))]))
    out.append(_scenario(
        "to_accumulation", "Dừng giảm, bắt đầu Accumulation",
        "Lực bán cạn dần: xuất hiện hỗ trợ sơ bộ (PS) hoặc bán tháo cao trào (SC) rồi hồi phục. "
        "Giá bắt đầu đi ngang và Demand quay lại.",
        [_ev("Có PS hoặc SC", _has_event(events, {"PS", "SC"}, since)),
         _ev("Xuất hiện cầu đủ mạnh", _not(_met(cond, "no_demand"))),
         _ev("Nhịp hồi không còn yếu", _not(_met(cond, "weak_rally")))]))
    return out


ACC_PATH = {
    None: "Giá tiếp tục đi ngang để hấp thụ cung. Sau đó có thể kiểm tra lại đáy (Spring hoặc Test) rồi vượt kháng cự "
          "với volume tăng (SOS) và bước vào Markup.",
    "A": "Xu hướng giảm trước đó đã dừng. Giá đi ngang để hấp thụ cung, có thể kiểm tra lại đáy (Spring hoặc Test) "
         "rồi vượt kháng cự với volume tăng (SOS) và bước vào Markup.",
    "B": "Giá tiếp tục đi ngang để hấp thụ cung. Sau đó có thể kiểm tra lại đáy (Spring hoặc Test) rồi vượt kháng cự "
         "với volume tăng (SOS) và bước vào Markup.",
    "C": "Sau nhịp kiểm tra cung, giá vượt kháng cự với volume tăng (SOS), điều chỉnh nông với volume cạn (LPS) "
         "rồi bước vào Markup.",
    "D": "Demand đã chiếm ưu thế. Giá giữ được trên vùng kháng cự cũ, các nhịp điều chỉnh nông (LPS) rồi thoát khỏi "
         "trading range.",
}
DIST_PATH = {
    None: "Giá đi ngang ở vùng cao trong khi nguồn cung được phân phối. Có thể có nhịp phá đỉnh giả (UT, UTAD) "
          "rồi thủng hỗ trợ với lực bán mạnh (SOW) và bước vào Markdown.",
    "A": "Đà tăng trước đó đã dừng. Giá đi ngang ở vùng cao, có thể phá đỉnh giả (UT, UTAD) rồi thủng hỗ trợ "
         "với lực bán mạnh (SOW) và bước vào Markdown.",
    "B": "Giá đi ngang ở vùng cao trong khi nguồn cung được phân phối. Có thể có nhịp phá đỉnh giả (UT, UTAD) "
         "rồi thủng hỗ trợ với lực bán mạnh (SOW) và bước vào Markdown.",
    "C": "Sau nhịp phá đỉnh giả, giá thủng hỗ trợ với lực bán mạnh (SOW), các nhịp hồi yếu (LPSY) "
         "rồi bước vào Markdown.",
    "D": "Supply đã chiếm ưu thế. Giá nằm dưới vùng hỗ trợ cũ, các nhịp hồi yếu (LPSY) rồi rời khỏi trading range.",
}


# Re-distribution: range sau Markdown, không có đà tăng trước đó
REDIST_PATH = {
    **{p: "Giá tạm đi ngang sau nhịp giảm trong khi nguồn cung tiếp tục được bán ra ở các nhịp hồi. Có thể có nhịp vượt kháng cự "
          "giả (UT) rồi thủng hỗ trợ với lực bán mạnh (SOW) và Markdown tiếp diễn." for p in (None, "A", "B")},
    "C": DIST_PATH["C"], "D": DIST_PATH["D"],
}


def _range(stage: dict[str, Any], phase: str | None) -> list[dict[str, Any]]:
    acc, dist = stage.get("accumulation"), stage.get("distribution")
    primary = stage.get("primary") or "accumulation"
    dist_phase = (stage.get("distribution_phase") or {}).get("phase")
    acc_cond = (acc or {}).get("conditions") or []
    dist_cond = (dist or {}).get("conditions") or []
    acc_type = (acc or {}).get("structure_type") or "Accumulation"
    dist_type = (dist or {}).get("structure_type") or "Distribution"
    acc_s = _scenario(
        "accumulation", f"{acc_type} rồi Markup", ACC_PATH.get(phase, ACC_PATH[None]),
        _from_conditions(acc_cond) or [_ev("Áp lực bán suy yếu", None), _ev("Cầu chiếm ưu thế", None),
                                       _ev("SOS hoặc breakout đáng tin cậy", None)],
        current=primary == "accumulation", badge=LEVEL_BADGE.get((acc or {}).get("level")))
    dist_s = _scenario(
        "distribution", f"{dist_type} rồi Markdown", (REDIST_PATH if dist_type == REDISTRIBUTION else DIST_PATH).get(dist_phase, DIST_PATH[None]),
        _from_conditions(dist_cond) or [_ev("Đà tăng suy yếu", None), _ev("Cung chiếm ưu thế", None),
                                        _ev("Phá hỗ trợ", None)],
        current=primary == "distribution", badge=LEVEL_BADGE.get((dist or {}).get("level")))
    breakout, breakdown = _met(acc_cond, "breakout"), _met(dist_cond, "breakdown")
    no_break = None if breakout is None and breakdown is None else not (breakout or breakdown)
    kept = _met(acc_cond, "range_kept")
    kept = _met(dist_cond, "range_kept") if kept is None else kept
    flat = _scenario(
        "range_extend", "Trading range kéo dài",
        "Chưa bên nào chiếm ưu thế rõ. Giá tiếp tục dao động giữa hỗ trợ và kháng cự, cung và cầu tiếp tục được hấp thụ "
        "trước khi có hướng thoát.",
        [_ev("Trading Range được duy trì", kept), _ev("Chưa có phá vỡ đáng tin cậy ở cả hai phía", no_break)])
    first, second = (dist_s, acc_s) if primary == "distribution" else (acc_s, dist_s)
    return [first, second, flat]


def _transition() -> list[dict[str, Any]]:
    return [
        _scenario("markup_forming", "Hình thành Markup",
                  "Giá vượt đỉnh gần nhất với volume tăng, sau đó điều chỉnh nông và tạo đáy cao hơn.",
                  [_ev("Vượt đỉnh gần nhất với volume tăng", None), _ev("Tạo đáy cao hơn", None)]),
        _scenario("markdown_forming", "Hình thành Markdown",
                  "Giá thủng đáy gần nhất với lực bán mạnh, các nhịp hồi yếu và tạo đỉnh thấp hơn.",
                  [_ev("Thủng đáy gần nhất với lực bán mạnh", None), _ev("Tạo đỉnh thấp hơn", None)]),
        _scenario("range_forming", "Đi ngang thành trading range",
                  "Giá dao động trong một vùng, chưa bên nào chiếm ưu thế; có thể hình thành nền Accumulation "
                  "hoặc Distribution.",
                  [_ev("Xuất hiện vùng đi ngang có hỗ trợ và kháng cự rõ", None)]),
    ]


def build_scenarios(stage: dict[str, Any], phase: str | None, events: list[dict[str, Any]]) -> dict[str, Any]:
    """Kịch bản cho dashboard. `stage`: view model `stage` (đã có `accumulation`, `distribution`, `primary`).
    `phase`: pha của lớp đánh giá lại. `events`: danh sách sự kiện của view model."""
    view = stage.get("view")
    if view == "trend" and stage.get("stage") == "Markup":
        items = _markup(stage, events)
    elif view == "trend" and stage.get("stage") == "Markdown":
        items = _markdown(stage, events)
    elif view == "range":
        items = _range(stage, phase if phase in ACC_PATH else None)
    else:
        items = _transition()
    for letter, s in zip(LETTERS, items):
        s["letter"] = letter
    return {"items": items, "note": DISCLAIMER}
