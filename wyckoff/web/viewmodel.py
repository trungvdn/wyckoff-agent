"""Dựng JSON cho dashboard từ kết quả phân tích + payload. Không tính thêm chỉ báo: mọi số lấy từ engine."""
from __future__ import annotations

import math
from dataclasses import replace
from typing import Any

import pandas as pd

from wyckoff.detectors.models import EventType
from wyckoff.phases import Structure
from wyckoff.phases_distribution import DistStructure
from wyckoff.pipeline import AnalysisResult
from wyckoff.pnf import cause_effect_target, cause_effect_target_down
from wyckoff.revision import CONFIRMED, DEVELOPING, DISTRIBUTION_TYPES, PHASE_C_WAITING, PHASE_LETTERS, PHASE_POTENTIAL, POTENTIAL, REJECTED, structure_title
from wyckoff.web.diagnosis import TR_UNDECIDED, build_diagnosis
from wyckoff.web.vsa import volume_notes
from wyckoff.web.scenarios import build_scenarios

# API trả toàn bộ lịch sử đã phân tích; đây chỉ là khung nhìn mặc định khi mở biểu đồ
VIEW_BARS = {"1D": 160, "1W": 156}
VIEW_MAX_BARS = 400
VIEW_LEAD_BARS = 10           # số nến hiển thị trước điểm bắt đầu cấu trúc

PHASE_STEPS = ("A", "B", "C", "D", "E")
TREND_STAGES = ("Markup", "Markdown")
STAGE_SHORT = {"Re-accumulation": "Re-acc", "Initial Accumulation": "Acc", "Initial Distribution": "Dist", "Re-distribution": "Re-dist",
               "Accumulation": "Acc", "Distribution": "Dist"}
# Sự kiện phía phân phối trên biểu đồ: chỉ của cấu trúc phân phối hiện tại
DIST_EVENTS_ABOVE = {EventType.BC.value, EventType.ST_D.value, EventType.LPSY.value}
H8_NOTE = ("Spring và UTAD chủ yếu cho biết giá đang ở sát biên nào của range, chưa cho biết thêm về hướng thoát. Trên 311 mã, range chỉ có "
           "Spring thoát lên 18%, chỉ có UTAD thoát lên 84%; dữ liệu đã xáo trộn thứ tự ngày cũng cho khoảng 23% và 84%. "
           "Xem pha C là mô tả sự kiện.")
EVENT_TEXT = {
    EventType.PS.value: "Hỗ trợ sơ bộ sau nhịp giảm",
    EventType.SC.value: "Bán tháo cao trào",
    EventType.SC_FAILED.value: "Thủng đáy SC: vùng climax kéo dài",
    EventType.AR.value: "Hồi phục tự động, xác lập kháng cự",
    EventType.ST.value: "Kiểm định lại vùng đáy SC",
    EventType.PSY.value: "Cung sơ bộ sau nhịp tăng",
    EventType.AR_D.value: "Phản ứng giảm sau BC, xác lập hỗ trợ",
    EventType.ST_D.value: "Kiểm định lại vùng đỉnh BC",
    EventType.SPRING.value: "Thủng hỗ trợ rồi đóng cửa quay lại",
    EventType.TEST.value: "Kiểm định Spring với volume thấp",
    EventType.SOS.value: "Phá kháng cự với volume cao",
    EventType.LPS.value: "Điều chỉnh nông, volume cạn",
    EventType.UTAD.value: "Phá đỉnh giả – cảnh báo phân phối",
    EventType.UT.value: "Phá đỉnh giả rồi yếu đi – cảnh báo nguồn cung",
}
RECLAIM_TEXT = "Lấy lại kháng cự với volume cao sau khi thoát xuống"
EXTENDED_SPRING_TEXT = "Xuyên hỗ trợ nhiều phiên rồi quay lại (Spring kéo dài)"
QUICK_SPRING_TEXT = "Xuyên hỗ trợ rồi hồi nhanh (Spring hồi phục nhanh)"
LPS_TEXT = "Điều chỉnh về hỗ trợ, cung yếu đi, cầu quay lại"
PHASE_POTENTIAL_TITLE = "Thoát xuống, chờ xác nhận"
PHASE_POTENTIAL_UP_TITLE = "Thoát lên, chờ xác nhận"
PHASE_BREAKING_TITLE = "Dưới hỗ trợ, chờ xác nhận"        # còn trong range, chưa đủ điều kiện thoát
PHASE_BREAKING_UP_TITLE = "Trên kháng cự, chờ xác nhận"
STATUS_VN_LABEL = {POTENTIAL: " (tiềm năng)", DEVELOPING: " (đang hình thành)", CONFIRMED: "", REJECTED: " (đã bác bỏ)"}
# Sự kiện gắn nhãn phía trên nến; còn lại phía dưới
EVENTS_ABOVE = {EventType.AR.value, EventType.SOS.value, EventType.UTAD.value, EventType.UT.value}
REVISED_ABOVE = EVENTS_ABOVE | {EventType.PSY.value, EventType.BC.value, EventType.ST_D.value, EventType.LPSY.value}   # sự kiện của lớp đánh giá lại


def _f(x: Any, d: int = 2) -> float | None:
    if x is None:
        return None
    x = float(x)
    return None if math.isnan(x) else round(x, d)


def _date(ts: pd.Timestamp | None) -> str | None:
    return None if ts is None else f"{ts:%Y-%m-%d}"


def current_structure(result: AnalysisResult) -> Structure | None:
    sid = result.phases.series["structure_id"].iloc[-1]
    return None if pd.isna(sid) else result.phases.structures[int(sid)]


def default_view_start(result: AnalysisResult, tf: str, s: Structure | None) -> int:
    """Nến đầu tiên của khung nhìn mặc định: N nến cuối, mở rộng để thấy trọn cấu trúc hiện tại."""
    n = len(result.df)
    first = max(0, n - VIEW_BARS.get(tf, 160))
    if s is not None:
        anchors = [e.idx for e in s.events] + ([s.rng.start_idx] if s.rng is not None else [])
        if anchors:
            first = min(first, max(0, min(anchors) - VIEW_LEAD_BARS))
    return max(first, n - VIEW_MAX_BARS, 0)


def phase_view(phase: str | None) -> dict[str, Any]:
    if phase is None:
        title = "Chưa có cấu trúc"
    elif phase == "invalid":
        title = "Cấu trúc vô hiệu"
    elif phase == PHASE_POTENTIAL:
        title = PHASE_POTENTIAL_TITLE
    else:
        title = f"Pha {phase}"
    cur = PHASE_STEPS.index(phase) if phase in PHASE_STEPS else -1
    steps = [{"id": p, "status": "done" if i < cur else "current" if i == cur else "pending"}
             for i, p in enumerate(PHASE_STEPS)]
    return {"phase": phase, "title": title, "steps": steps}


def stage_segments(result: AnalysisResult) -> list[dict[str, Any]]:
    """Các đoạn giai đoạn cho dải trên biểu đồ, đánh giá lại bằng dữ liệu đến phiên cuối (biểu đồ hồi cứu):
    range đã thoát ghi nhãn theo hướng thoát, thêm "?" khi còn tiềm năng, về "TR ?" khi hướng thoát bị bác bỏ.
    Markup / Markdown còn tiềm năng vẽ nhạt, bị bác bỏ thì không tô."""
    labels = {r.range_id: r for r in result.stages.ranges}
    hyp_by_start = {h.start_idx: h for h in result.revision.hypotheses}
    out = []
    range_label: dict[int, str] = {}
    aligned = result.cfg.revision.phase_alignment
    contested = {r.range_id for r in result.ranges if aligned and result.revision.contested(r.range_id)}
    range_seg_end: dict[int, int] = {}   # đoạn của range trong nhật ký kéo đến trước phiên xác nhận thoát
    for g in result.stages.segments:
        if g.range_id is not None:
            r = labels.get(g.range_id)
            name = None if r is None or r.resolved_idx is None else (r.structure_type or r.stage)
            h = result.revision.hypothesis_of_range(g.range_id)
            status = h.status if h is not None else None
            short = STAGE_SHORT.get(name, "TR ?") if status != REJECTED else "TR ?"
            # Nhãn tích lũy chỉ lấy từ mức Accumulation của range, không suy từ hướng thoát
            verdict = result.revision.primary_of(g.range_id)[0]
            if short in ("Acc", "Re-acc", "Dist") or (short == "Re-dist" and result.cfg.revision.redistribution):
                short = "TR ?"
            kind, label = "range", f"{short}?" if status == POTENTIAL and short != "TR ?" else short
            if verdict is not None and verdict.status == POTENTIAL and g.range_id not in contested:
                label = "Re-dist?" if verdict.is_redistribution else "Dist?" if verdict.is_distribution else "Re-acc?" if verdict.is_reaccumulation else "Acc?"
            range_label[g.range_id] = label
            range_seg_end[g.range_id] = g.end_idx
        elif g.stage in TREND_STAGES:
            h = hyp_by_start.get(g.start_idx)
            status = h.status if h is not None else CONFIRMED
            side = "up" if g.stage == "Markup" else "down"
            if status == REJECTED:
                kind, label = "none", ""
            elif status in (POTENTIAL, DEVELOPING):
                kind, label = f"{side}_potential", f"{g.stage}?"
            else:
                kind, label = side, g.stage
        else:
            kind, label = "none", ""
        out.append({"kind": kind, "label": label, "i0": g.start_idx, "i1": g.end_idx})
    # Biểu đồ hồi cứu: đoạn của range khớp với khung range, từ đầu range, không chỉ từ phiên xác nhận range.
    # Giá đã rời range nhưng range vẫn là cấu trúc hiện tại: đoạn kéo đến phiên cuối, như khung range.
    reopened = result.reopened_range_id()
    last = len(result.df) - 1
    for r in result.ranges:
        end = last if r.range_id == reopened else max(r.end_idx, range_seg_end.get(r.range_id, r.end_idx))
        out = _overlay_segment(out, {"kind": "range", "label": range_label.get(r.range_id, "TR ?"), "i0": r.start_idx, "i1": end})
    # Cấu trúc đại diện đã phân định: một đoạn liền, đè lên các đoạn cũ. Accumulation từ SC (nếu có) tới LPS đầu tiên (nếu có),
    # Distribution từ BC tới LPSY đầu tiên; không có thì từ đầu range đến trước Markup / Markdown (`RangeVerdict.band`)
    for rid in sorted(set(result.revision.range_verdicts) | set(result.revision.distribution_verdicts)):
        v, decided = result.revision.primary_of(rid)
        if v is None or rid in contested:
            continue
        name = "redistribution" if v.is_redistribution else "distribution" if v.is_distribution else "reaccumulation" if v.is_reaccumulation else "accumulation"
        short = v.structure_type.replace("Initial ", "")
        i0, i1 = v.band
        # LPS / LPSY giữa range: cấu trúc chưa kết thúc, dải vẫn kéo tới điểm cuối cũ (trước Markup / Markdown)
        i1 = max(i1, last if rid == reopened else v.end_idx if v.status == CONFIRMED else max(v.end_idx, range_seg_end.get(rid, v.end_idx)))
        if v.status == CONFIRMED:
            out = _overlay_segment(out, {"kind": name, "label": v.structure_type, "i0": i0, "i1": i1})
        elif v.status == DEVELOPING:
            out = _overlay_segment(out, {"kind": f"{name}_developing", "label": f"{short}?", "i0": i0, "i1": i1})
        elif v.status == POTENTIAL and decided:
            out = _overlay_segment(out, {"kind": f"{name}_potential", "label": f"{short}?", "i0": i0, "i1": i1})
    # Cú phá biên đến trước phiên xác nhận thoát: từ đó tới phiên xác nhận là xu hướng theo sau, không còn là range
    by_id = {r.range_id: r for r in result.ranges}
    for rid, b in result.revision.breaks.items():
        x = by_id[rid].end_confirmed_idx
        trend = next((s for s in out if s["i0"] <= x <= s["i1"] and s["kind"].startswith(("up", "down"))), None) if x is not None else None
        if trend is not None and rid != reopened:
            out = _overlay_segment(out, {"kind": trend["kind"], "label": trend["label"], "i0": b, "i1": x - 1})
    # Các đoạn liền nhau cùng nhãn gộp làm một
    merged: list[dict[str, Any]] = []
    for s in out:
        if merged and merged[-1]["kind"] == s["kind"] and merged[-1]["label"] == s["label"]:
            merged[-1] = {**merged[-1], "i1": s["i1"]}
        else:
            merged.append(s)
    return merged


def _phase_bands(segments: list[Any]) -> list[dict[str, Any]]:
    """Dải pha trên biểu đồ. Hai đoạn liền nhau cùng pha, cùng range là một dải: range gộp sau cú thoát thất bại
    (`ranges.merge_failed_exit`) đi qua hai cấu trúc của nhật ký nên pha A bị cắt làm hai."""
    out: list[dict[str, Any]] = []
    prev = None
    for g in segments:
        if prev is not None and (g.phase, g.range_id) == (prev.phase, prev.range_id) and g.range_id is not None and g.start_idx == prev.end_idx + 1:
            out[-1]["i1"] = g.end_idx
        else:
            out.append({"phase": g.phase, "i0": g.start_idx, "i1": g.end_idx})
        prev = g
    return out


def range_outcome(rv: Any, r: Any) -> dict[str, Any]:
    """Kết cục của một nền theo lớp đánh giá lại: hướng thoát, cấu trúc đại diện còn hiệu lực, và mức cao nhất từng đạt
    của giả thuyết đã bị bác bỏ ở mỗi phía (để gọi đúng tên một lần tích lũy hay phân phối thất bại)."""
    rank = (REJECTED, POTENTIAL, DEVELOPING, CONFIRMED)
    main, decided = rv.primary_of(r.range_id)
    named = main if main is not None and decided and main.status in (DEVELOPING, CONFIRMED) else None

    def lost(v: Any) -> dict[str, str] | None:
        if v is None or v.status != REJECTED:
            return None
        return {"type": v.structure_type.replace("Initial ", ""), "reached": max((h.status for h in v.history), key=rank.index)}

    return {"exit": r.exit_direction, "structure": None if named is None else {"type": named.structure_type.replace("Initial ", ""), "status": named.status},
            "lost_demand": lost(rv.range_verdicts.get(r.range_id)), "lost_supply": lost(rv.distribution_verdicts.get(r.range_id))}


def _overlay_segment(segments: list[dict[str, Any]], new: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for s in segments:
        if s["i1"] < new["i0"] or s["i0"] > new["i1"]:
            out.append(s)
            continue
        if s["i0"] < new["i0"]:
            out.append({**s, "i1": new["i0"] - 1})
        if s["i1"] > new["i1"]:
            out.append({**s, "i0": new["i1"] + 1})
    return sorted(out + [new], key=lambda s: s["i0"])


def current_distribution_structure(result: AnalysisResult) -> DistStructure | None:
    sid = result.distribution_phases.series["structure_id"].iloc[-1]
    return None if pd.isna(sid) else result.distribution_phases.structures[int(sid)]


MARKUP_STATES = ("Early Markup", "Established Markup", "Extended Markup", "Markup Weakening")
_LEVEL_RANK = {CONFIRMED: 3, DEVELOPING: 2, POTENTIAL: 1}


def markup_steps(state: str | None) -> list[dict[str, str]]:
    """Dải trạng thái vận động của Markup. Không có "đã qua": Weakening có thể đến ngay sau Early, không phải bước thứ tư."""
    if state not in MARKUP_STATES:
        return []
    return [{"id": s.replace("Markup", "").strip(), "status": "current" if s == state else "pending"} for s in MARKUP_STATES]


def primary_hypothesis(acc: dict[str, Any] | None, dist: dict[str, Any] | None, structure: dict[str, Any] | None) -> str:
    """Giả thuyết hiện trên thẻ Giai đoạn khi đang trong range: "accumulation" (gồm Re-accumulation) hoặc "distribution".
    Cấu trúc còn hiệu lực thì theo cấu trúc đó. Không thì: mức cao hơn (xác nhận > đang hình thành > ứng viên), rồi tỷ lệ
    điều kiện đạt cao hơn, rồi hướng range đang nghiêng về; vẫn bằng thì phía tích lũy. Giả thuyết đã bác bỏ không được chọn."""
    if structure is not None:
        return "distribution" if structure["structure_type"] in DISTRIBUTION_TYPES else "accumulation"

    def score(v: dict[str, Any] | None) -> tuple[int, float]:
        if v is None or v["level"] not in _LEVEL_RANK:
            return (0, 0.0)
        met = sum(1 for c in v["conditions"] if c["met"])
        return (_LEVEL_RANK[v["level"]], met / len(v["conditions"]) if v["conditions"] else 0.0)

    a, d = score(acc), score(dist)
    if a != d:
        return "distribution" if d > a else "accumulation"
    leaning = (acc or {}).get("leaning") or (dist or {}).get("leaning")
    return "distribution" if leaning in DISTRIBUTION_TYPES and d[0] > 0 else "accumulation"


def potential_title(stage: dict[str, Any], close: float, resistance: float | None) -> str:
    """Tên của pha "potential" theo phía giá đang đi: đã thoát (thẻ giai đoạn là xu hướng) hay còn trong range."""
    if stage["view"] == "range":
        return PHASE_BREAKING_UP_TITLE if resistance is not None and close > resistance else PHASE_BREAKING_TITLE
    return PHASE_POTENTIAL_UP_TITLE if stage["stage"] == "Markup" else PHASE_POTENTIAL_TITLE


def stage_view(current: dict[str, Any], history: list[dict[str, Any]], trend: dict[str, Any] | None = None,
               structure: dict[str, Any] | None = None) -> dict[str, Any]:
    """Giai đoạn hiện tại cho dashboard. `current`, `history`: payload.current_stage, payload.stage_history.
    `trend`: payload.revision.trend. Xu hướng bị bác bỏ hiển thị như chưa có xu hướng, nêu rõ lý do.
    `structure`: payload.revision.structure. Còn hiệu lực thì hiển thị là cấu trúc đó, kèm mức bằng chứng."""
    last = history[-1] if history else None
    in_range = current["range_id"] is not None
    status = trend["status"] if trend is not None and not in_range else None
    view = "range" if in_range else "trend" if current["stage"] in TREND_STAGES and status != REJECTED else "transition"
    trend_title = {POTENTIAL: f"{current['stage']} tiềm năng", DEVELOPING: f"{current['stage']} đang hình thành"}.get(status, current["stage"])
    title = {"range": " hoặc ".join(current["candidates"]), "trend": trend_title, "transition": "Chưa có xu hướng rõ"}[view]
    if structure is not None and view != "trend":
        view = "range"
        title = structure_title(structure["structure_type"], structure["level"])
    dist = current.get("distribution_phase")
    dist_view = None if not dist else {**phase_view(dist["phase"]), "since": dist["since"], "reason": dist["reason"],
                                       "events": [e["kind"] for e in dist["events"]]}
    out = {**current, "view": view, "title": title, "distribution_phase": dist_view, "revision_status": status,
           "last_resolved": None if last is None else {
               "range_id": last["range_id"], "date": last["resolved_date"],
               "label": last.get("revised_type") or (last["structure_type"] or last["stage"] or "") + STATUS_VN_LABEL.get(last.get("revision_status"), "")}}
    out["evidence"] = structure["evidence"] if structure is not None and view == "range" else None
    out["trend_conditions"] = trend.get("conditions", []) if status is not None else []
    out["trend_supporting"] = trend.get("supporting", []) if status is not None else []
    out["trend_state"] = trend.get("state") if status is not None else None
    out["trend_steps"] = markup_steps(out["trend_state"]) if view == "trend" and current["stage"] == "Markup" else []
    if status is not None:
        out["reason"] = trend["reason"]
    if status == REJECTED:
        out["strength"] = None
        out["structure_type"] = f"{current['stage']} đã bác bỏ"
    return out


def _ema_crosses(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Các phiên EMA ngắn cắt EMA dài. Chỉ để vẽ, không phải tín hiệu."""
    above = (df["ema_fast"] > df["ema_slow"]).where(df["ema_slow"].notna()).to_numpy(dtype=object)
    return [{"i": i, "up": bool(above[i])} for i in range(1, len(above))
            if not pd.isna(above[i]) and not pd.isna(above[i - 1]) and above[i] != above[i - 1]]


INTERNAL_SOS_KIND = "SOS nội bộ"   # nhãn hiển thị; trong engine vẫn là EventType.SOS với details.scope = "internal"
INTERNAL_SOS_TEXT = "Vượt đỉnh swing trong range với volume cao, chưa tới kháng cự"
INTERNAL_SOW_KIND = "SOW nội bộ"   # đối xứng: EventType.SOW với details.scope = "internal"
INTERNAL_SOW_TEXT = "Thủng đáy swing trong range với volume cao, chưa thủng hỗ trợ"
_INTERNAL = {EventType.SOS.value: (INTERNAL_SOS_KIND, INTERNAL_SOS_TEXT), EventType.SOW.value: (INTERNAL_SOW_KIND, INTERNAL_SOW_TEXT)}


def _internal(kind: str, details: dict[str, Any]) -> tuple[str, str] | None:
    """Nhãn và câu mô tả của SOS, SOW nội bộ (trong range, chưa vượt kháng cự / chưa thủng hỗ trợ)."""
    return _INTERNAL.get(kind) if details.get("scope") == "internal" else None


def _unlabeled_sow(e: Any, status: str) -> bool:
    """SOW không gắn nhãn trên biểu đồ: SOW nội bộ (giá chưa thoát range) và cú thoát xuống còn chờ xác nhận, vì nó còn có thể
    là Spring hay shakeout. SOW nội bộ vẫn là nền của LPSY và vẫn có trong danh sách sự kiện."""
    return e.kind == EventType.SOW and (e.details.get("scope") == "internal" or status == POTENTIAL)


def _display_kind(kind: str, details: dict[str, Any]) -> str:
    internal = _internal(kind, details)
    return internal[0] if internal else kind


def _chart_event(e: Any, above_set: set[str], current: bool, status: str) -> dict[str, Any]:
    above = e.kind.value in above_set
    return {"kind": _display_kind(e.kind.value, e.details), "t": _date(e.date), "i": e.idx, "price": _f(e.high if above else e.low),
            "above": above, "current": current, "status": status}


def _event_text(e: dict[str, Any]) -> str:
    details = e["details"]
    if details.get("spring_type") == "extended":
        return EXTENDED_SPRING_TEXT
    if details.get("spring_type") == "quick":
        return QUICK_SPRING_TEXT
    if details.get("lps_definition"):
        return LPS_TEXT
    if details.get("test_form") == "below_support":
        return "Kiểm định Spring: xuyên hỗ trợ, đáy cao hơn đáy Spring rồi lấy lại"
    internal = _internal(e["kind"], details)
    if internal:
        return internal[1]
    return RECLAIM_TEXT if details.get("reclaim") else EVENT_TEXT.get(e["kind"], e["kind"])


def build_view(result: AnalysisResult, payload: dict[str, Any], symbol: str, tf: str,
               notices: list[str] | None = None, rs: pd.DataFrame | None = None) -> dict[str, Any]:
    """`rs`: `market.relative_strength` của mã (cột `rs`, `rs_sma`), cho quy tắc RS yếu (#38). Chỉ nằm trong view,
    không vào payload gửi LLM."""
    df = result.df
    s = current_structure(result)
    rs_cols = rs.reindex(df.index) if rs is not None else None
    bars = [
        {"t": _date(ts), "o": _f(r.open), "h": _f(r.high), "l": _f(r.low), "c": _f(r.close),
         "v": int(r.volume), "vr": _f(r.vol_ratio), "vma": None if pd.isna(r.vol_ma) else int(r.vol_ma),
         "ema_fast": None if pd.isna(r.ema_fast) else round(float(r.ema_fast), 4), "ema_slow": None if pd.isna(r.ema_slow) else round(float(r.ema_slow), 4),
         "rs": None if rs_cols is None else _f(rs_cols["rs"].iat[k], 6),
         "rs_sma": None if rs_cols is None else _f(rs_cols["rs_sma"].iat[k], 6)}
        for k, (ts, r) in enumerate(df.iterrows())
    ]
    rv = result.revision
    struct_ids = {(e.kind, e.idx) for e in s.events} if s is not None else set()
    cur_rid = s.rng.range_id if s is not None and s.rng is not None else None
    # LPS, SOS, PS, UT, UTAD của nhật ký không đạt định nghĩa mới thì không vẽ (sự kiện mới trùng phiên được vẽ ở dưới)
    chart_events = [_chart_event(e, EVENTS_ABOVE, (e.kind, e.idx) in struct_ids, rv.status_of(e))
                    for e in result.events if e.kind not in (EventType.SC_FAILED, EventType.LPS, EventType.SOS, EventType.PS, EventType.AR, EventType.ST, EventType.SPRING, EventType.TEST, EventType.UT, EventType.UTAD)]
    # Sự kiện mới của lớp đánh giá lại, và ứng viên đang chờ xác nhận (ứng viên đã hết hạn không vẽ).
    # SC, PS, AR, ST trùng phiên với nhật ký chỉ vẽ một lần.
    shown = {(c["kind"], c["i"]) for c in chart_events}
    for e in rv.events:
        if (e.kind.value, e.idx) not in shown and not _unlabeled_sow(e, rv.status_of(e)):
            shown.add((e.kind.value, e.idx))
            chart_events.append(_chart_event(e, REVISED_ABOVE, e.range_id == cur_rid, rv.status_of(e)))
    # Ứng viên PS xuất hiện ở mọi nhịp giảm: chỉ vẽ PS đã xác nhận
    for e in [x for x in result.candidates if x.kind != EventType.SPRING] + [x for x in rv.candidates if x.kind != EventType.PS]:
        if rv.status_of(e) == POTENTIAL and (e.kind.value, e.idx) not in shown and not _unlabeled_sow(e, POTENTIAL):
            shown.add((e.kind.value, e.idx))
            chart_events.append(_chart_event(e, REVISED_ABOVE, e.range_id == cur_rid, POTENTIAL))
    d = current_distribution_structure(result)
    stage_name = payload["current_stage"]["stage"]
    if d is not None and stage_name != "Markup":
        seen = {(c["kind"], c["i"]) for c in chart_events}
        chart_events += [_chart_event(e, DIST_EVENTS_ABOVE, True, rv.status_of(e))
                         for e in d.events if e.kind not in (EventType.BC_FAILED, EventType.AR_D, EventType.ST_D, EventType.UT, EventType.UTAD, EventType.SOW, EventType.LPSY) and (e.kind.value, e.idx) not in seen]
    # Range đã thoát nhưng vẫn là cấu trúc hiện tại: khung kéo đến phiên cuối
    reopened = result.reopened_range_id()
    # Khung vẽ trên biểu đồ: range của cấu trúc hiện tại; chưa có (ví dụ vừa có SC mới sau khi thoát) thì range mà pha cuối thuộc về
    last_band = rv.phase_segments[-1] if rv.phase_segments else None
    drawn_rid = cur_rid if cur_rid is not None else last_band.range_id if last_band is not None and last_band.phase in PHASE_LETTERS else None
    ranges = [
        {"id": r.range_id, "support": _f(r.support), "resistance": _f(r.resistance),
         "i0": r.start_idx, "i1": len(df) - 1 if r.range_id == reopened else rv.breaks.get(r.range_id, r.end_idx), "active": r.end_confirmed_idx is None,
         "current": r.range_id == cur_rid, "drawn": r.range_id == drawn_rid, "context": r.context, **range_outcome(rv, r)}
        for r in result.ranges
    ]
    cp = payload["current_phase"]
    revision = payload["revision"]
    events = [
        {"id": e["uid"], "kind": _display_kind(e["kind"], e["details"]), "text": _event_text(e), "date": e["date"],
         "confirmed_date": e["confirmed_date"], "close": e["close"], "vol_ratio": e["vol_ratio"],
         "spread_atr": e["spread_atr"], "close_pos": e["close_pos"], "status": e["assessment"]}
        for e in {(x["kind"], x["date"]): x for x in revision["events"] + payload["evidence_events"]
                  if (x["kind"] != EventType.LPS.value or x["details"].get("lps_definition"))
                  and (x["kind"] != EventType.SOS.value or x["details"].get("sos_definition"))
                  and (x["kind"] != EventType.PS.value or x["details"].get("ps_definition"))
                  and (x["kind"] not in (EventType.UT.value, EventType.UTAD.value) or x["details"].get("upthrust_definition"))
                  and (x["kind"] != EventType.SOW.value or x["details"].get("sow_definition"))
                  and (x["kind"] != EventType.LPSY.value or x["details"].get("lpsy_definition"))
                  and (x["kind"] not in (EventType.AR.value, EventType.AR_D.value) or x["details"].get("ar_definition"))
                  and (x["kind"] not in (EventType.ST.value, EventType.ST_D.value) or x["details"].get("st_definition"))
                  and (x["kind"] != EventType.SPRING.value or x["details"].get("spring_definition"))
                  and (x["kind"] != EventType.TEST.value or x["details"].get("test_definition"))}.values()
    ]
    events.sort(key=lambda e: e["date"])
    exchange = result.cfg.data.exchange
    aligned = result.cfg.revision.phase_alignment
    # Có cấu trúc còn hiệu lực: mục tiêu theo cấu trúc đó và pha của lớp đánh giá lại, không theo xu hướng trong nhật ký
    live = revision["structure"]
    up_side = live["structure_type"] not in DISTRIBUTION_TYPES if live else stage_name != "Markdown"
    down_side = live["structure_type"] in DISTRIBUTION_TYPES if live else stage_name != "Markup"
    s_target = replace(s, phase=revision["phase"]["phase"]) if live and s is not None else s
    target = cause_effect_target(df, s_target, result.cfg.pnf, exchange) if s_target is not None and up_side else None
    target_down = cause_effect_target_down(df, d, result.cfg.pnf, exchange) if d is not None and down_side else None
    close = float(df["close"].iloc[-1])
    if target is not None:
        target = {**target, "reached": close >= target["conservative"]}
    if target_down is not None:
        target_down = {**target_down, "reached": close <= target_down["conservative"]}
    stage = stage_view(payload["current_stage"], payload["stage_history"], revision["trend"], revision["structure"])
    stage["accumulation"] = revision["accumulation"]
    stage["distribution"] = revision["distribution"]
    stage["market"] = revision["market"]
    # Thẻ Giai đoạn chỉ hiện một giả thuyết; giả thuyết còn lại nằm trong phần gập
    stage["primary"] = primary_hypothesis(stage["accumulation"], stage["distribution"], revision["structure"])
    cur_range = payload["current_stage"]["range_id"]
    if aligned and revision["structure"] is None and cur_range is not None:
        drawn = rv.primary_of(cur_range)[0]       # cùng phía với pha và dải giai đoạn trên biểu đồ
        if drawn is not None:
            stage["primary"] = "distribution" if drawn.is_distribution else "accumulation"
    if stage["view"] == "range" and revision["structure"] is None:
        contested = aligned and cur_range is not None and rv.contested(cur_range)
        chosen = None if contested else stage[stage["primary"]]
        # Chưa phân định bên nào: không lấy ứng viên đầu của nhật ký làm tên, vì tên trơn được đọc là đã xác nhận
        undecided = TR_UNDECIDED if aligned else stage["candidates"][0] if stage["candidates"] else stage["title"]
        stage["title"] = (chosen or {}).get("label") or undecided
    phase_info = phase_view(revision["phase"]["phase"])
    if aligned and revision["phase"]["phase"] == PHASE_POTENTIAL:
        phase_info["title"] = potential_title(stage, close, cp["resistance"])
    if revision["phase"]["phase"] == "C" and revision["phase"]["reason"].endswith(PHASE_C_WAITING):
        phase_info["title"] = f"{phase_info['title']}, {PHASE_C_WAITING}"
    if aligned and stage["view"] == "range" and stage["primary"] == "distribution":
        # Pha phía cung trên mọi khối theo lớp đánh giá lại, cùng nguồn với dải pha trên biểu đồ
        stage["distribution_phase"] = {**phase_info, "since": revision["phase"]["since"], "reason": revision["phase"]["reason"],
                                       "events": (stage["distribution_phase"] or {}).get("events", [])}
    if revision["phase"]["phase"] is None and stage["view"] == "range":
        phase_info["title"] = "Trading Range chưa xác định"
    dist_phase = (stage["distribution_phase"] or {}).get("phase")
    stage["note"] = H8_NOTE if stage["view"] == "range" and "C" in (cp["phase"], dist_phase) else None
    market = payload.get("market")
    view = {
        "symbol": symbol,
        "timeframe": tf,
        "as_of": payload["as_of"],
        "price_unit": payload["price_unit"],
        "notices": list(notices or []),
        "warnings": payload["warnings"],
        "bars": bars,
        "ema_periods": [result.cfg.indicators.ema_fast, result.cfg.indicators.ema_slow],
        "ema_crosses": _ema_crosses(df),
        "view_from": default_view_start(result, tf, s),
        "chart_events": chart_events,
        "ranges": ranges,
        "phase_segments": _phase_bands(rv.phase_segments),
        "stage_segments": stage_segments(result),
        "revision_changes": revision["changes"],
        "stage": stage,
        "phase": {**phase_info, "since": revision["phase"]["since"],
                  "reason": revision["phase"]["reason"] or "Chưa có bằng chứng về quá trình hấp thụ cung",
                  "support": cp["support"], "resistance": cp["resistance"], "atr": cp["atr"],
                  "range_context": cp["range_context"]},
        "confidence": payload["confidence"],
        "events": events,
        "scenarios": build_scenarios(stage, revision["phase"]["phase"], events),
        "levels": payload["levels"],
        "target": target,
        "target_down": target_down,
        "market": None if not market else {
            "benchmark": market.get("benchmark"), "trend": market.get("trend"),
            "rs_change_60d_pct": (market.get("rs") or {}).get("rs_change_60d_pct"),
        },
        "last": payload["recent_bars"],
    }
    # Cột Chẩn đoán (3 quy luật, Composite Man): lớp chỉ ghi nhận, dựng từ chính view này
    view["diagnosis"] = build_diagnosis(view)
    # Nhãn khối lượng VSA trên pane khối lượng (Hấp thụ cung, Cạn cung...): lớp chỉ ghi nhận, không look-ahead
    event_bars = {c["i"]: c["kind"] for c in chart_events if c["kind"] in ("SC", "BC") and c["status"] != "rejected"}
    view["volume_notes"] = volume_notes(df, event_bars)
    return view
