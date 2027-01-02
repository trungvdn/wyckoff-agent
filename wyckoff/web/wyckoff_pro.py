"""Số liệu cho trang Phương pháp Wyckoff (`/co-phieu/<mã>`, #106, docs/handoff-dashboard.md#trang-phương-pháp-wyckoff).

Mọi phần dựng từ view model đã có (`build_view`), tất định, không gọi LLM:

- `build_pro`: khóa `pro` của `/api/analysis/{mã}`: vị trí giá so với vùng giao dịch, khối lượng, mốc giá, hai kịch bản kèm
  điểm hỗ trợ và đường minh họa, danh sách sự kiện của cấu trúc hiện tại.
- `build_frames`: nến ngày gộp thành tuần, tháng cho hộp Đa khung.
- `after_events`: giá thay đổi ra sao sau mỗi sự kiện của nhật ký engine (trung bình, trung vị, phân phối, mức giảm sâu nhất
  trong kỳ), cho hộp Kiểm chứng lịch sử.

Lớp chỉ ghi nhận: không đổi pha, tin cậy hay backtest. Đặt ngoài `viewmodel.py` vì sửa file đó là đổi `engine_id`. Chỉ mô tả
trạng thái và điều kiện, không phải khuyến nghị mua bán. Đường minh họa của kịch bản là hình vẽ theo mốc giá, không phải dự báo.
Điểm hỗ trợ (`score_factors`) là phép cộng bốn tín hiệu với trọng số đặt tay, không phải xác suất. Đo trên lịch sử thì hướng điểm cao
không đi đúng nhiều hơn mức nền (docs/score-evaluation.md).
"""
from __future__ import annotations

from collections.abc import Iterable
from datetime import date
from typing import TYPE_CHECKING, Any

import numpy as np

from wyckoff.fmt import vn_num
from wyckoff.paper.calendar import next_trading_day
from wyckoff.revision import DEVELOPING, POTENTIAL, REJECTED, _first_break

if TYPE_CHECKING:
    from wyckoff.pipeline import AnalysisResult

VOL_WINDOW = 20             # đáy, đỉnh gần nhất và khối lượng trung bình
SHARE_WINDOW = 10           # số nến tính phần khối lượng của nến giảm
EVENT_LIMIT = 8             # số sự kiện trong Bản đồ sự kiện
EVENT_LEAD = 20             # sự kiện đứng trước vùng giao dịch tới chừng này nến (SC, BC) vẫn thuộc cấu trúc
NO_RANGE_BARS = 120         # chưa có vùng giao dịch hiện tại thì lấy sự kiện trong chừng này nến cuối
FRAME_BARS = 30
TREND_BARS = 5
EVENT_HORIZONS = (1, 5, 10, 20)
DEFAULT_HORIZON = 10
SMALL_SAMPLE = 30           # dưới mức này thì nói rõ là mẫu nhỏ
OUTCOME_ROWS = 200          # số dòng tối đa của bảng Kiểm chứng lịch sử, mới nhất trước
MIN_SPREAD = 10             # dưới mức này thì không vẽ phân phối: mỗi cột chỉ còn một, hai mẫu
BIN_STEP = {1: 1.0, 5: 2.5, 10: 4.0, 20: 5.0}      # bề rộng nhóm lợi suất (điểm %) của biểu đồ phân phối theo số phiên
SCORE_BASE = 50             # hai kịch bản cùng bắt đầu từ mức này; tổng luôn là 100
# Trọng số của điểm hỗ trợ (mockup Wyckoff Pro V4), đặt tay; đo trên lịch sử chưa hơn mức nền (docs/score-evaluation.md)
PLACE_POINTS, TREND_POINTS, VOLUME_POINTS, SHARE_POINTS = 12, 8, 6, 4

UNIT = {"1D": "phiên", "1W": "tuần"}
AVG = {"1D": "TB20", "1W": "TB20 tuần"}

# Tên tiếng Việt và nhóm màu của từng loại sự kiện (cùng nhóm với chip trên biểu đồ)
EVENT_NAMES: dict[str, tuple[str, str]] = {
    "PS": ("Hỗ trợ sơ bộ", "climax"), "SC": ("Cao trào bán", "climax"), "AR": ("Hồi phục tự động", "neutral"),
    "ST": ("Kiểm định lại đáy", "neutral"), "Spring": ("Rũ bỏ dưới hỗ trợ", "demand"), "Test": ("Kiểm định nguồn cung", "neutral"),
    "SOS": ("Dấu hiệu sức mạnh", "demand"), "LPS": ("Điểm hỗ trợ cuối", "demand"),
    "PSY": ("Nguồn cung sơ bộ", "climax"), "BC": ("Cao trào mua", "climax"), "AR(d)": ("Phản ứng tự động", "neutral"),
    "ST(d)": ("Kiểm định lại đỉnh", "neutral"), "UT": ("Vượt đỉnh thất bại", "supply"), "UTAD": ("Vượt đỉnh cuối phân phối", "supply"),
    "SOW": ("Dấu hiệu suy yếu", "supply"), "LPSY": ("Điểm cung cuối", "supply"),
}
# Một câu cho ô chú thích khi rê hoặc chạm vào nhãn sự kiện trên biểu đồ
EVENT_TEXT: dict[str, str] = {
    "PS": "Lực mua xuất hiện sau nhịp giảm dài nhưng chưa đủ dừng đà giảm.",
    "SC": "Lực bán tăng mạnh sau nhịp giảm. Quan sát phản ứng hồi phục sau đó.",
    "AR": "Nhịp hồi tự động tạo mốc tham chiếu cho biên trên.",
    "ST": "Giá kiểm tra lại vùng đáy; so khối lượng với lần bán trước.",
    "Spring": "Giá thủng biên dưới rồi quay lại vùng, cho thấy nguồn cung bên dưới không còn nhiều.",
    "Test": "Giá lùi về kiểm tra nguồn cung; khối lượng cạn cho biết phía bán yếu đi.",
    "SOS": "Giá vượt biên trên với khối lượng lớn, cho thấy dấu hiệu sức mạnh.",
    "LPS": "Nhịp lùi sau dấu hiệu sức mạnh, giá vẫn giữ trên vùng hỗ trợ.",
    "PSY": "Lực bán xuất hiện sau nhịp tăng dài nhưng chưa đủ dừng đà tăng.",
    "BC": "Lực mua tăng mạnh sau nhịp tăng. Quan sát nhịp phản ứng sau đó.",
    "AR(d)": "Nhịp lùi tự động tạo mốc tham chiếu cho biên dưới.",
    "ST(d)": "Giá kiểm tra lại vùng đỉnh; so khối lượng với lần mua trước.",
    "UT": "Giá vượt biên trên rồi rơi trở lại vùng: phía mua không giữ được.",
    "UTAD": "Lần vượt biên trên thất bại ở cuối vùng phân phối.",
    "SOW": "Giá phá biên dưới với khối lượng lớn và không lấy lại được biên này trong các phiên sau.",
    "LPSY": "Nhịp hồi yếu sau dấu hiệu suy yếu, giá không lấy lại được vùng phía trên.",
}
INNER_TEXT = "Tín hiệu xảy ra bên trong vùng giao dịch, giá chưa phá biên."
STATUS_NOTE = {POTENTIAL: "Chờ xác nhận", DEVELOPING: "Đang hình thành"}

BELOW, INSIDE, ABOVE = "below", "inside", "above"
PLACE = {BELOW: "Dưới vùng giá", INSIDE: "Trong vùng giá", ABOVE: "Trên vùng giá", None: "Chưa có vùng giá"}


def base_kind(kind: str) -> str:
    """'SOW nội bộ' -> 'SOW'."""
    return kind.removesuffix(" nội bộ")


def event_name(kind: str) -> tuple[str, str]:
    """(tên tiếng Việt, nhóm màu); sự kiện nội bộ thêm chữ 'trong vùng'."""
    base = base_kind(kind)
    name, tone = EVENT_NAMES.get(base, (base, "neutral"))
    return (f"{name} trong vùng", tone) if base != kind else (name, tone)


def _day(t: str) -> str:
    y, m, d = t[:10].split("-")
    return f"{d}/{m}/{y}"


def _pct(a: float, b: float) -> float | None:
    return None if not b else round((a / b - 1) * 100, 2)


def _signed(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x)}%"


def _lower(s: str) -> str:
    return s[0].lower() + s[1:]


def event_kinds(view: dict[str, Any]) -> dict[str, dict[str, str]]:
    """Tên và một câu giải thích của từng loại sự kiện có trên biểu đồ."""
    kinds = {e["kind"] for e in view["chart_events"]}
    return {k: {"name": event_name(k)[0], "text": INNER_TEXT if base_kind(k) != k else EVENT_TEXT.get(k, "")} for k in sorted(kinds)}


def current_range(view: dict[str, Any]) -> dict[str, Any] | None:
    r = next((x for x in view["ranges"] if x["current"]), None)
    return r if r is not None and r["support"] is not None and r["resistance"] is not None and r["resistance"] > r["support"] else None


def box_exit(result: AnalysisResult, view: dict[str, Any]) -> dict[str, Any] | None:
    """Phiên giá thoát khỏi khung đang vẽ (`ranges[].drawn`), cùng mốc mở pha E; None khi không có khung hoặc lần thoát chưa được
    xác nhận. Biểu đồ dừng khung ở phiên này thay vì kéo hai biên tới trục giá như vùng còn hiệu lực."""
    drawn = next((r["id"] for r in view["ranges"] if r["drawn"]), None)
    rng = next((r for r in result.ranges if r.range_id == drawn), None)
    if rng is None or rng.end_confirmed_idx is None or rng.exit_direction not in ("up", "down"):
        return None
    i = result.revision.breaks.get(rng.range_id)
    if i is None:
        i = _first_break(result.df["close"].to_numpy(dtype=float), rng, result.cfg)
    return {"i": int(i), "date": view["bars"][int(i)]["t"], "direction": rng.exit_direction}


def place_of(close: float, rng: dict[str, Any] | None) -> str | None:
    if rng is None:
        return None
    return BELOW if close < rng["support"] else ABOVE if close > rng["resistance"] else INSIDE


def structure_events(view: dict[str, Any], rng: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Sự kiện chưa bị bác bỏ của cấu trúc hiện tại, mới nhất trước, giá là mức biểu đồ gắn nhãn."""
    n = len(view["bars"])
    first = max(0, rng["i0"] - EVENT_LEAD) if rng is not None else n - NO_RANGE_BARS
    out = []
    for e in sorted(view["chart_events"], key=lambda x: (x["i"], x["kind"]), reverse=True):
        if e["i"] < first or e["status"] == REJECTED or e["price"] is None:
            continue
        name, tone = event_name(e["kind"])
        waiting = e["status"] in STATUS_NOTE
        out.append({"kind": e["kind"], "label": base_kind(e["kind"]) + ("?" if waiting else ""), "name": name, "tone": tone,
                    "date": e["t"], "price": e["price"], "note": STATUS_NOTE.get(e["status"])})
    return out[:EVENT_LIMIT]


def _paths(prev: float, up: float, down: float, unit: float) -> tuple[list[float], list[float]]:
    """Tám điểm của đường minh họa tăng, giảm: tới mốc, kiểm định lại rồi đi tiếp. `unit` là độ lớn một nhịp của mã."""
    gap = up - prev
    rise = [prev, prev + gap * .22, prev + gap * .11, prev + gap * .74, prev + gap * .61, up + .21 * unit, up + .03 * unit, up + .54 * unit]
    fall = [prev, prev + .24 * unit, down - .27 * unit, down + .07 * unit, down - .64 * unit, down - .43 * unit, down - 1.02 * unit, down - 1.35 * unit]
    floor = prev * 0.01     # giá không xuống dưới 0 khi vùng quá rộng so với giá
    return [round(x, 2) for x in rise], [round(max(x, floor), 2) for x in fall]


def build_scenarios(close: float, place: str | None, rng: dict[str, Any] | None, low20: float, high20: float, unit: str) -> list[dict[str, Any]]:
    """Hai kịch bản đối xứng, điều kiện đọc được trên giá đóng cửa và khối lượng. Mốc theo vị trí của giá so với vùng giao
    dịch. Điều kiện xác nhận của hướng này là điều kiện bác bỏ của hướng kia."""
    beyond = f"với khối lượng vượt trung bình 20 {unit}"
    down = rng["support"] if place == INSIDE else rng["resistance"] if place == ABOVE else low20
    up = rng["support"] if place == BELOW else rng["resistance"] if place == INSIDE else high20
    titles = {BELOW: ("Tiếp diễn giảm", "Phục hồi"), ABOVE: ("Quay lại vùng", "Tiếp diễn tăng")}.get(place, ("Kịch bản giảm", "Kịch bản tăng"))
    retest = place in (BELOW, INSIDE)      # vượt lên một biên: chờ kiểm định lại; vượt đỉnh gần nhất: chờ khối lượng
    confirm = (f"Đóng cửa {'trở lại ' if place == ABOVE else ''}dưới {vn_num(down)} {beyond}.",
               f"Đóng cửa trên {vn_num(up)} {'và giữ mốc này khi kiểm định lại' if retest else beyond}.")
    volume = (f"Vượt trung bình 20 {unit}", "Thu hẹp khi kiểm định lại" if retest else f"Vượt trung bình 20 {unit}")
    height = rng["resistance"] - rng["support"] if rng is not None else high20 - low20
    step = height / 2.1 if height > 0 else close * 0.03
    rise, fall = _paths(close, up, down, step)
    labels = ("Giảm", "Phục hồi" if place == BELOW else "Tăng")
    return [{"id": sid, "title": titles[k], "label": labels[k], "level": (down, up)[k], "volume": volume[k], "confirm": confirm[k],
             "reject": f"Giá {_lower(confirm[1 - k])}", "path": (fall, rise)[k]} for k, sid in enumerate(("down", "up"))]


def add_checks(scenarios: list[dict[str, Any]], close: float, ratio: float | None, *, unit: str, avg_label: str, unfinished: bool) -> None:
    """Ghi `status`, `checks` vào hai kịch bản: điều kiện cần có và số hiện tại. Khối lượng chỉ xét ở phiên qua mốc (hoặc lúc kiểm
    định lại) nên `met` luôn là None, số của phiên gần nhất chỉ để tham khảo."""
    for s in scenarios:
        level = s["level"]
        crossed = close < level if s["id"] == "down" else close > level
        gap = _pct(level, close)
        where = "đang ở đúng mốc" if close == level else "chưa so được với mốc" if gap is None else f"mốc cách {_signed(gap)}"
        volume_now = f"Chờ hết {unit}" if unfinished else "Chưa đủ dữ liệu" if ratio is None else f"{unit.capitalize()} gần nhất {vn_num(ratio)}× {avg_label}"
        s["status"] = "Đã qua mốc giá" if crossed else "Chờ xác nhận"
        s["checks"] = [
            {"key": "price", "label": "Giá", "need": f"Đóng cửa {'dưới' if s['id'] == 'down' else 'trên'} {vn_num(level)}",
             "now": f"Đóng cửa {vn_num(close)}, {where}", "met": crossed, "gap_pct": gap},
            {"key": "volume", "label": "Khối lượng", "need": s["volume"], "now": volume_now, "met": None,
             "gap_pct": None, "note": "Xét khi giá kiểm định lại mốc" if "kiểm định lại" in s["volume"] else f"Xét ở {unit} giá qua mốc"},
        ]


def score_factors(bars: list[dict[str, Any]], place: str | None, rng: dict[str, Any] | None, ratio: float | None, shares: tuple[int, int] | None,
                  *, unit: str, avg_label: str, unfinished: bool) -> list[dict[str, Any]]:
    """Bốn tín hiệu của điểm hỗ trợ. `down`: điểm cộng cho kịch bản giảm (âm là trừ), kịch bản tăng nhận đúng số đối. Tín hiệu
    trung tính hoặc chưa đủ dữ liệu nhận 0. `unfinished`: nến cuối là tuần chưa hết, khối lượng chưa so được."""
    last = bars[-1]
    close = last["c"]
    value = {BELOW: "dưới biên", ABOVE: "trên biên"}
    if rng is None:
        where, brief = "Chưa có vùng giao dịch", "Chưa có vùng"
    elif place == INSIDE:
        where = f"{vn_num(close)} trong vùng giao dịch"
        brief = f"{vn_num(rng['support'])} ≤ {vn_num(close)} ≤ {vn_num(rng['resistance'])}"
    else:
        edge = vn_num(rng["support"] if place == BELOW else rng["resistance"])
        where, brief = f"{vn_num(close)} {value[place]} {edge}", f"{vn_num(close)} {'<' if place == BELOW else '>'} {edge}"

    change = _pct(close, bars[-1 - TREND_BARS]["c"]) if len(bars) > TREND_BARS else None
    lacking = "Chưa đủ dữ liệu"
    body = "nến giảm" if close < last["o"] else "nến tăng" if close > last["o"] else "nến đứng giá"
    if unfinished:
        vol_text, vol_brief, vol_points = f"Chờ hết {unit}", f"Chờ hết {unit}", 0
    elif ratio is None:
        vol_text, vol_brief, vol_points = lacking, lacking, 0
    else:
        vol_brief = f"{vn_num(ratio)}× {avg_label}"
        vol_text = f"{vol_brief} · {body}"
        vol_points = 0 if ratio <= 1 or close == last["o"] else VOLUME_POINTS if close < last["o"] else -VOLUME_POINTS
    count = min(SHARE_WINDOW, len(bars))
    return [
        {"key": "place", "label": "Vị trí giá", "value": where, "brief": brief, "down": {BELOW: PLACE_POINTS, ABOVE: -PLACE_POINTS}.get(place, 0)},
        {"key": "trend", "label": f"Xu hướng {TREND_BARS} {unit}", "value": lacking if change is None else _signed(change),
         "brief": lacking if change is None else _signed(change), "down": 0 if not change else TREND_POINTS if change < 0 else -TREND_POINTS},
        {"key": "volume", "label": f"Khối lượng {unit}", "value": vol_text, "brief": vol_brief, "down": vol_points},
        {"key": "share", "label": "Tỷ trọng KL nến giảm", "value": lacking if shares is None else f"{shares[0]}% trong {count} {unit}",
         "brief": lacking if shares is None else f"{shares[0]}%",
         "down": 0 if shares is None else SHARE_POINTS if shares[0] > 50 else -SHARE_POINTS if shares[1] > 50 else 0},
    ]


def add_scores(scenarios: list[dict[str, Any]], factors: list[dict[str, Any]], opening: str, place: str | None) -> dict[str, Any]:
    """Ghi `score`, `rank` vào hai kịch bản và trả phần tóm tắt cho thẻ Tổng quan. `opening`: câu về vị trí của giá."""
    down, up = scenarios
    down["score"] = SCORE_BASE + sum(f["down"] for f in factors)
    up["score"] = 2 * SCORE_BASE - down["score"]
    for s in scenarios:
        s["rank"] = "Ưu tiên" if s["score"] > SCORE_BASE else "Thay thế" if s["score"] < SCORE_BASE else "Cân bằng"
    if down["score"] == up["score"]:
        wait = "Chờ giá phá biên." if place == INSIDE else "Chờ giá qua một trong hai mốc."
        return {"id": None, "score": SCORE_BASE, "title": "Hai hướng cân bằng", "trend": "Trung tính", "opening": opening, "text": f"{opening} {wait}"}
    best = max(scenarios, key=lambda s: s["score"])
    return {"id": best["id"], "score": best["score"], "title": best["title"], "trend": f"Nghiêng về {'giảm' if best is down else 'tăng'}",
            "opening": opening, "text": f"{opening} Chờ {_lower(best['confirm'])}"}


def _opening(place: str | None, rng: dict[str, Any] | None) -> str:
    if place == BELOW:
        return f"Giá đóng cửa dưới biên {vn_num(rng['support'])}."
    if place == ABOVE:
        return f"Giá đóng cửa trên biên {vn_num(rng['resistance'])}."
    if place == INSIDE:
        return f"Giá đang trong vùng {vn_num(rng['support'])} – {vn_num(rng['resistance'])}, chưa có xác nhận phá biên."
    return "Chưa có vùng giao dịch hiện tại để so giá."


def _summary(opening: str, ratio: float | None, events: list[dict[str, Any]], unit: str) -> str:
    parts = [opening]
    if ratio is not None:
        parts.append(f"Khối lượng {'vượt' if ratio > 1 else 'chưa vượt'} trung bình 20 {unit}.")
    waiting = next((e for e in events if e["note"]), None)
    if waiting is not None:
        parts.append(f"{waiting['name']} ngày {_day(waiting['date'])[:5]} vẫn cần xác nhận.")
    return " ".join(parts)


def build_pro(view: dict[str, Any]) -> dict[str, Any]:
    """Khóa `pro` của `/api/analysis/{mã}`; chỉ đọc `view`, không sửa."""
    bars, tf = view["bars"], view["timeframe"]
    unit = UNIT.get(tf, "phiên")
    last = bars[-1]
    close = last["c"]
    prev_close = bars[-2]["c"] if len(bars) > 1 else close
    recent = bars[-VOL_WINDOW:]
    low20, high20 = min(b["l"] for b in recent), max(b["h"] for b in recent)
    rng = current_range(view)
    place = place_of(close, rng)
    ratio = last["vr"]
    tail = bars[-SHARE_WINDOW:]
    total = sum(b["v"] for b in tail)
    # (nến giảm, nến tăng), % khối lượng; phần còn lại là nến đứng giá
    shares = (round(sum(b["v"] for b in tail if b["c"] < b["o"]) / total * 100),
              round(sum(b["v"] for b in tail if b["c"] > b["o"]) / total * 100)) if total else None
    share = shares[0] if shares else None
    events = structure_events(view, rng)
    phase = view["diagnosis"]["phase"]
    letter = phase if phase in ("A", "B", "C", "D", "E") else None
    opening = _opening(place, rng)
    summary = _summary(opening, ratio, events, unit)
    scenarios = build_scenarios(close, place, rng, low20, high20, unit)
    # Tuần chưa hết (phiên cuối trước thứ Sáu): cùng cách tính với `weekOpen` ở web/lib/wyckoffPro.ts
    unfinished = tf == "1W" and date.fromisoformat(view["as_of"][:10]).weekday() < 4
    factors = score_factors(bars, place, rng, ratio, shares, unit=unit, avg_label=AVG.get(tf, "TB20"), unfinished=unfinished)
    lead = add_scores(scenarios, factors, opening, place)
    add_checks(scenarios, close, ratio, unit=unit, avg_label=AVG.get(tf, "TB20"), unfinished=unfinished)
    down, up = scenarios

    levels = [("Kháng cự", rng["resistance"]), ("Hỗ trợ", rng["support"])] if rng is not None else []
    levels += [(f"Đỉnh 20 {unit}", high20), (f"Đáy 20 {unit}", low20)]
    effort = next(x for x in view["diagnosis"]["laws"] if x["key"] == "effort_result")
    volume = [f"Khối lượng {unit} này đạt {vn_num(last['v'] / 1e6)} triệu cổ phiếu" + ("." if ratio is None else f", bằng {vn_num(ratio)} lần trung bình 20 {unit}.")]
    if share is not None:
        volume.append(f"Trong {len(tail)} {unit} gần nhất, nến giảm chiếm {share}% tổng khối lượng. Tỷ lệ này không đo trực tiếp lượng bán chủ động.")
    volume.append(effort["detail"])
    topics = [
        {"key": "phase", "label": "Nhận định",
         "title": {BELOW: "Giá đã rời vùng giao dịch xuống dưới", ABOVE: "Giá đã rời vùng giao dịch lên trên",
                   INSIDE: "Giá đang dao động trong vùng giao dịch"}.get(place, "Chưa có vùng giao dịch hiện tại"),
         "text": f"{summary} {view['diagnosis']['composite_man']}"},
        {"key": "volume", "label": "Bằng chứng",
         "title": f"Chưa đủ dữ liệu trung bình 20 {unit}" if ratio is None else f"Khối lượng {'trên' if ratio > 1 else 'dưới'} trung bình 20 {unit}" if ratio != 1
         else f"Khối lượng bằng trung bình 20 {unit}",
         "text": " ".join(volume)},
        {"key": "scenario", "label": "Tín hiệu cần theo dõi", "title": "Hai mốc cần theo dõi",
         "text": f"{down['title']}: {_lower(down['confirm'])} {up['title']}: {_lower(up['confirm'])} "
                 "Hai kịch bản mô tả điều kiện, không kèm xác suất."},
    ]
    return {
        "quote": {"price": close, "change": round(close - prev_close, 2), "pct": _pct(close, prev_close), "high": last["h"], "low": last["l"],
                  "volume": last["v"], "vol_ratio": ratio, "vol_vs_avg_pct": None if ratio is None else round((ratio - 1) * 100, 1), "date": last["t"]},
        "unit": unit, "avg_label": AVG.get(tf, "TB20"),
        "phase": letter, "phase_title": f"Pha {letter}" if letter else view["phase"]["title"], "stage": view["stage"]["title"],
        "range": None if rng is None else {"support": rng["support"], "resistance": rng["resistance"], "from": bars[rng["i0"]]["t"]},
        "place": place, "place_label": {BELOW: "Dưới vùng", ABOVE: "Trên vùng", INSIDE: "Trong vùng"}.get(place, "Chưa có vùng"),
        "down_share": share, "up_share": shares[1] if shares else None, "down_window": len(tail),
        "summary": summary, "topics": topics, "events": events, "kinds": event_kinds(view),
        "scenarios": scenarios, "factors": factors, "lead": lead,
        "levels": [{"label": k, "price": v, "pct": _pct(v, close)} for k, v in levels],
    }


def _bucket(t: str, tf: str) -> str:
    if tf == "1W":
        y, w, _ = date.fromisoformat(t[:10]).isocalendar()
        return f"{y}-{w:02d}"
    return t[:7] if tf == "1M" else t


def resample(bars: Iterable[dict[str, Any]], tf: str) -> list[dict[str, Any]]:
    """Gộp nến ngày theo tuần ISO hoặc tháng; `t` là phiên đầu, `end` là phiên cuối của kỳ."""
    out: list[dict[str, Any]] = []
    key = None
    for b in bars:
        k = _bucket(b["t"], tf)
        if k != key:
            key = k
            out.append({"t": b["t"], "end": b["t"], "o": b["o"], "h": b["h"], "l": b["l"], "c": b["c"], "v": b["v"]})
        else:
            z = out[-1]
            z.update(end=b["t"], h=max(z["h"], b["h"]), l=min(z["l"], b["l"]), c=b["c"], v=z["v"] + b["v"])
    return out


def period_open(day: str, tf: str, holidays: Iterable[date] = ()) -> bool:
    """Kỳ chứa phiên `day` còn phiên nào nữa không: phiên giao dịch kế tiếp vẫn thuộc cùng tuần, cùng tháng. Nến ngày luôn đã đóng."""
    return tf != "1D" and _bucket(next_trading_day(date.fromisoformat(day[:10]), holidays).isoformat(), tf) == _bucket(day, tf)


def build_frames(view: dict[str, Any], holidays: Iterable[date] = ()) -> dict[str, Any]:
    """Ba khung ngày, tuần, tháng từ nến ngày của `view` (khung 1D), so với vùng giao dịch khung ngày. `open`: kỳ cuối chưa kết thúc,
    giá đóng cửa và khối lượng của kỳ còn thay đổi."""
    rng = current_range(view)
    frames = []
    for tf, label in (("1D", "Ngày · 1D"), ("1W", "Tuần · 1W"), ("1M", "Tháng · 1M")):
        full = resample(view["bars"], tf)
        arr = full[-FRAME_BARS:]
        last = arr[-1]
        window = arr[-TREND_BARS:]
        ref = full[-2]["c"] if len(full) > 1 else last["o"]
        diff = last["c"] - window[0]["o"]
        frames.append({
            "tf": tf, "label": label, "bars": arr, "change": _pct(last["c"], ref), "low": min(b["l"] for b in arr), "high": max(b["h"] for b in arr),
            "volume": last["v"], "from": arr[0]["t"], "to": last["end"], "trend_bars": len(window),
            "trend": "Tăng" if diff > 0 else "Giảm" if diff < 0 else "Đi ngang", "open": period_open(last["end"], tf, holidays),
        })
    return {"symbol": view["symbol"], "as_of": view["as_of"], "place": PLACE[place_of(view["bars"][-1]["c"], rng)],
            "range": None if rng is None else {"support": rng["support"], "resistance": rng["resistance"]}, "frames": frames}


# ---------------------------------------------------------------------------------------------- Kiểm chứng lịch sử

LoggedEvent = tuple[str, int, int]      # (loại, vị trí nến sự kiện, vị trí nến hệ thống ghi nhận)


def event_log(result: AnalysisResult) -> list[LoggedEvent]:
    """Nhật ký sự kiện tại từng thời điểm (`result.events`), nguồn duy nhất cho thống kê quá khứ: không dùng nhãn đã đánh giá
    lại bằng dữ liệu về sau."""
    return [(e.kind.value, e.idx, e.confirmed_idx) for e in result.events if e.kind.value in EVENT_NAMES]


def _mean(xs: list[float]) -> float | None:
    return round(sum(xs) / len(xs), 2) if xs else None


def _share_up(xs: list[float]) -> int | None:
    return round(sum(x > 0 for x in xs) / len(xs) * 100) if xs else None


def _worst(bars: list[dict[str, Any]], sessions: int) -> list[float | None]:
    """Mức giảm sâu nhất trong `sessions` phiên sau từng phiên: giá thấp nhất trong các phiên đó so với giá đóng cửa ban đầu, %;
    giá không xuống dưới giá ban đầu thì là 0. Phiên chưa đủ kỳ không có trong danh sách."""
    if len(bars) <= sessions:
        return []
    low = np.lib.stride_tricks.sliding_window_view(np.array([b["l"] for b in bars[1:]], dtype=float), sessions).min(axis=1)
    return [None if (p := _pct(float(x), b["c"])) is None else min(p, 0.0) for x, b in zip(low, bars)]


def _summary_of(pcts: list[float], worst: list[float]) -> dict[str, float]:
    q1, median, q3 = (round(float(x), 2) for x in np.percentile(pcts, [25, 50, 75]))
    return {"median": median, "q1": q1, "q3": q3, "min": min(pcts), "max": max(pcts), "mae": round(float(np.median(worst)), 2), "mae_worst": min(worst)}


def spread(pcts: list[float], worst: list[float], base: list[float], base_worst: list[float], sessions: int) -> dict[str, Any] | None:
    """Phân phối của biến động và mức giảm sâu nhất trong kỳ, trên đúng các mẫu của `stats`, `baseline`. Mỗi nhóm lợi suất gồm mút
    phải, không gồm mút trái, nên đứng giá nằm ở nhóm không tăng (cùng cách đếm với `up_pct`). Ít hơn `MIN_SPREAD` mẫu thì `bins` là None."""
    if not pcts:
        return None
    step = BIN_STEP.get(sessions, 5.0)
    edges = [-2 * step, -step, 0.0, step, 2 * step]
    out: dict[str, Any] = {"events": _summary_of(pcts, worst), "baseline": _summary_of(base, base_worst) if base else None, "bins": None, "min_n": MIN_SPREAD}
    if len(pcts) >= MIN_SPREAD and base:
        a, b = (np.bincount(np.searchsorted(edges, xs, side="left"), minlength=len(edges) + 1) for xs in (pcts, base))
        out["bins"] = [{"from": lo, "to": hi, "n": int(a[i]), "pct": round(float(a[i]) / len(pcts) * 100, 1), "base_pct": round(float(b[i]) / len(base) * 100, 1)}
                       for i, (lo, hi) in enumerate(zip([None, *edges], [*edges, None]))]
    return out


def after_events(sources: Iterable[tuple[str, list[dict[str, Any]], list[LoggedEvent]]], *, kind: str | None = None,
                 sessions: int = DEFAULT_HORIZON) -> dict[str, Any]:
    """Giá thay đổi bao nhiêu sau `sessions` phiên kể từ giá đóng cửa của phiên hệ thống ghi nhận sự kiện (không phải phiên sự
    kiện, vì lúc đó chưa biết). `baseline` là cùng phép đo ở mọi phiên của chính các mã đó, từ sự kiện đầu tiên trong nhật ký, để
    biết sự kiện có nói thêm gì không. Kỳ chưa đủ phiên thì không tính; chưa trừ phí, thuế. Mọi thống kê (`stats`, `baseline`,
    `spread`) tính trên toàn bộ mẫu, trước khi `rows` bị cắt còn `OUTCOME_ROWS` dòng; `mae` là mức giảm sâu nhất trong kỳ (`_worst`)."""
    sources = list(sources)
    counts: dict[str, int] = {}
    for _, _, log in sources:
        for k, _, _ in log:
            counts[k] = counts.get(k, 0) + 1
    kinds = [{"kind": k, "name": EVENT_NAMES[k][0], "count": counts[k]} for k in EVENT_NAMES if k in counts]
    if kind not in counts:
        kind = max(counts, key=lambda k: counts[k]) if counts else None
    rows, base, base_worst, pending = [], [], [], 0
    for symbol, bars, log in sources:
        n = len(bars)
        worst = _worst(bars, sessions) if log else []
        for k, i, noted in log:
            if k != kind:
                continue
            if noted + sessions >= n:
                pending += 1
                continue
            a, b = bars[noted]["c"], bars[noted + sessions]["c"]
            rows.append({"symbol": symbol, "date": bars[i]["t"], "noted": bars[noted]["t"], "from": a, "to": b, "end": bars[noted + sessions]["t"],
                         "pct": _pct(b, a), "mae": worst[noted]})
        for j in range(min(x[2] for x in log), n - sessions) if log else ():
            if (p := _pct(bars[j + sessions]["c"], bars[j]["c"])) is not None:
                base.append(p)
                base_worst.append(worst[j])
    rows.sort(key=lambda r: (r["noted"], r["symbol"]), reverse=True)
    pcts = [r["pct"] for r in rows if r["pct"] is not None]
    return {
        "kinds": kinds, "kind": kind, "sessions": sessions, "horizons": list(EVENT_HORIZONS), "pending": pending,
        "stats": {"n": len(pcts), "avg": _mean(pcts), "up_pct": _share_up(pcts), "small": 0 < len(pcts) < SMALL_SAMPLE},
        "baseline": {"n": len(base), "avg": _mean(base), "up_pct": _share_up(base)},
        "spread": spread(pcts, [r["mae"] for r in rows if r["pct"] is not None], base, base_worst, sessions),
        "rows": rows[:OUTCOME_ROWS], "symbols": len(sources),
    }
