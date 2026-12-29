"""Cột Chẩn đoán của trang cổ phiếu (Wyckoff Workspace, 10/12/2026): 3 quy luật Wyckoff và "Composite Man đang làm gì?".

Lớp chỉ ghi nhận: dựng từ view model đã có (nến, sự kiện, giai đoạn, pha, trading range, mục tiêu P&F), không đổi pha,
tin cậy hay backtest. Tỷ lệ khối lượng, biên độ chỉ dùng các nến tới phiên cuối nên không look-ahead. Mẫu câu tất định,
không gọi LLM. Chỉ mô tả trạng thái, không phải khuyến nghị mua bán.

`tone` của mỗi quy luật: "ok" nghiêng về phía cầu, "bad" nghiêng về phía cung, "warn" trung tính hoặc chưa rõ.
"""
from __future__ import annotations

from typing import Any

from wyckoff.fmt import vn_num
from wyckoff.revision import REDISTRIBUTION

TR_UNDECIDED = "Trading Range chưa phân định"   # tiêu đề giai đoạn khi hai giả thuyết của range còn ngang nhau

WINDOW = 20                    # số nến gần nhất để so cung cầu, nỗ lực kết quả
DEMAND_RATIO = 1.15            # KL trung bình phiên tăng / phiên giảm từ mức này: cầu chiếm ưu thế
SUPPLY_RATIO = 1 / DEMAND_RATIO
EFFORT_VR = 1.5                # phiên "nỗ lực": khối lượng từ 1,5 lần trung bình
WIDE_SPREAD = 1.0              # biên độ so với trung bình WINDOW nến: từ mức này là rộng
NARROW_SPREAD = 0.8            # dưới mức này là hẹp
# Độ dài range (số nến) để nói nền dài / đang xây; khung tuần ngắn hơn
CAUSE_BARS = {"1D": (40, 20), "1W": (12, 6)}
UNIT = {"1D": "phiên", "1W": "tuần"}

LAW_NAMES = {"supply_demand": "Cung – Cầu", "cause_effect": "Nguyên nhân – Kết quả", "effort_result": "Nỗ lực – Kết quả"}

CM_TEXT = {
    "accumulation": {
        "A": "Đà giảm trước đó đã dừng lại. Theo cách đọc Wyckoff, Composite Man bắt đầu nhận hàng từ lượng bán tháo, "
             "nhưng cấu trúc tích lũy mới ở bước đầu.",
        "B": "Giá dao động trong trading range. Theo Wyckoff, đây là lúc Composite Man xây dựng nguyên nhân, gom dần hàng "
             "khi giá về gần hỗ trợ; chưa có cú rũ bỏ (Spring) hay phá kháng cự (SOS).",
        "C": "Giá vừa kiểm định vùng hỗ trợ của range. Theo Wyckoff, đây là phép thử xem nguồn cung còn lại bao nhiêu "
             "trước khi giá rời range.",
        "D": "Cầu đang chủ động, giá nghiêng về kháng cự của range. Theo Wyckoff, Composite Man đã gom đủ hàng; các nhịp "
             "lùi về hỗ trợ (LPS) là nơi kiểm tra lại cầu.",
        "E": "Giá đã rời trading range và đi trong xu hướng tăng. Theo Wyckoff, Composite Man để giá đi theo nguyên nhân "
             "đã xây trong range.",
    },
    "distribution": {
        "A": "Đà tăng trước đó đã chững lại. Theo cách đọc Wyckoff, Composite Man bắt đầu bán ra vào lực mua hưng phấn.",
        "B": "Giá dao động trong range sau nhịp tăng. Theo Wyckoff, Composite Man phân phối dần hàng khi giá lên gần "
             "kháng cự.",
        "C": "Giá vừa thử vùng kháng cự của range. Theo Wyckoff, đây là phép thử lực cầu cuối cùng trước khi giá rời range.",
        "D": "Cung đang chủ động, các nhịp hồi yếu dần và giá nghiêng về hỗ trợ của range.",
        "E": "Giá đã rời range và đi trong xu hướng giảm. Theo Wyckoff, nguồn cung đã kiểm soát.",
    },
}
# Range sau Markdown: hai pha đầu không có "đà tăng trước đó"
CM_REDISTRIBUTION = {
    "A": "Đà giảm tạm dừng. Theo cách đọc Wyckoff, đây có thể chỉ là quãng nghỉ trước khi nguồn cung quay lại.",
    "B": "Giá dao động trong range sau nhịp giảm. Theo Wyckoff, Composite Man bán tiếp vào các nhịp hồi khi giá lên gần kháng cự.",
}
CM_UNKNOWN = "Engine chưa xác định pha của cấu trúc hiện tại nên chưa đọc được Composite Man đang làm gì."
CM_WAITING = "Giá đang ở ngoài biên trading range nhưng chưa đủ điều kiện xác nhận; chưa đọc được Composite Man đứng về phía nào."
CM_UNDECIDED = "Giá dao động trong trading range, bằng chứng cung và cầu còn ngang nhau; chưa đọc được Composite Man đang gom hay phân phối."
CM_NONE = "Giá chưa nằm trong trading range engine theo dõi và chưa có xu hướng rõ, nên chưa đọc được hành vi của Composite Man."


def _day(t: str) -> str:
    """'2026-12-09' -> '09/12/2026'."""
    y, m, d = t[:10].split("-")
    return f"{d}/{m}/{y}"


def _law(key: str, tone: str, verdict: str, detail: str) -> dict[str, str]:
    return {"key": key, "name": LAW_NAMES[key], "tone": tone, "verdict": verdict, "detail": detail}


def side_of(view: dict[str, Any]) -> str | None:
    """"accumulation", "distribution" hoặc None (chưa có range hay xu hướng rõ)."""
    stage = view["stage"]
    if stage["view"] == "range":
        return stage.get("primary") or "accumulation"
    if stage["view"] == "trend":
        return "distribution" if stage["stage"] == "Markdown" else "accumulation"
    return None


def phase_of(view: dict[str, Any], side: str | None) -> str | None:
    """Pha A–E cùng nguồn với thẻ Giai đoạn; "potential": giá đã ra ngoài biên range nhưng chưa xác nhận."""
    stage = view["stage"]
    if stage["view"] == "trend":
        return "potential" if view["phase"]["phase"] == "potential" else "E"
    if side == "distribution":
        return (stage.get("distribution_phase") or {}).get("phase")
    return view["phase"]["phase"]


def supply_demand(bars: list[dict[str, Any]]) -> dict[str, str]:
    w = bars[-WINDOW:]
    up = [b["v"] for b in w if b["c"] > b["o"]]
    down = [b["v"] for b in w if b["c"] < b["o"]]
    if up and not down:
        return _law("supply_demand", "ok", "Chỉ có phiên tăng", f"{len(w)} nến gần nhất không có phiên giảm nào: cầu kiểm soát hoàn toàn.")
    if down and not up:
        return _law("supply_demand", "bad", "Chỉ có phiên giảm", f"{len(w)} nến gần nhất không có phiên tăng nào: cung kiểm soát hoàn toàn.")
    if not up or not down:
        return _law("supply_demand", "warn", "Chưa đủ dữ liệu", f"{len(w)} nến gần nhất chưa có đủ cả phiên tăng và phiên giảm để so.")
    ratio = (sum(up) / len(up)) / (sum(down) / len(down))
    detail = (f"{len(w)} nến gần nhất: khối lượng trung bình phiên tăng bằng {vn_num(ratio, 2)} lần phiên giảm "
              f"({len(up)} phiên tăng, {len(down)} phiên giảm).")
    if ratio >= DEMAND_RATIO:
        return _law("supply_demand", "ok", "Cầu chiếm ưu thế", detail)
    if ratio <= SUPPLY_RATIO:
        return _law("supply_demand", "bad", "Cung chiếm ưu thế", detail)
    return _law("supply_demand", "warn", "Cân bằng", detail)


def cause_effect(view: dict[str, Any], side: str | None) -> dict[str, str]:
    tf = view["timeframe"]
    unit = UNIT.get(tf, "phiên")
    rng = next((r for r in view["ranges"] if r["current"]), None)
    if rng is None or rng["support"] is None or rng["resistance"] is None or rng["support"] <= 0:
        return _law("cause_effect", "warn", "Không có trading range", "Chưa có vùng đi ngang hiện tại để đo nguyên nhân.")
    n = rng["i1"] - rng["i0"] + 1
    width = (rng["resistance"] - rng["support"]) / rng["support"] * 100
    detail = f"{n} {unit} trong range {vn_num(rng['support'])}–{vn_num(rng['resistance'])}, biên độ {vn_num(width, 1)}%."
    target = view.get("target_down") if side == "distribution" else view.get("target")
    if target is not None and not target.get("reached"):
        word = "giảm" if side == "distribution" else "tăng"
        detail += f" Mục tiêu P&F phía {word}: thận trọng {vn_num(target['conservative'])}, tham vọng {vn_num(target['aggressive'])}."
    long_n, mid_n = CAUSE_BARS.get(tf, CAUSE_BARS["1D"])
    if side == "distribution":
        return _law("cause_effect", "bad" if n >= long_n else "warn",
                    "Nguyên nhân cho nhịp giảm đã lớn" if n >= long_n else "Đang xây nguyên nhân cho nhịp giảm", detail)
    if n >= long_n:
        return _law("cause_effect", "ok", "Nền đã dài", detail)
    return _law("cause_effect", "warn", "Đang xây nguyên nhân" if n >= mid_n else "Nền còn ngắn", detail)


def effort_result(bars: list[dict[str, Any]]) -> dict[str, str]:
    w = bars[-WINDOW:]
    spreads = [b["h"] - b["l"] for b in w]
    avg = sum(spreads) / len(spreads) if spreads else 0
    effort = next((b for b in reversed(w) if b.get("vr") is not None and b["vr"] >= EFFORT_VR), None)
    if effort is None or avg <= 0:
        return _law("effort_result", "warn", "Chưa có nỗ lực lớn",
                    f"{len(w)} nến gần nhất không có phiên nào khối lượng từ {vn_num(EFFORT_VR, 1)} lần trung bình.")
    spread = effort["h"] - effort["l"]
    rel = spread / avg
    pos = (effort["c"] - effort["l"]) / spread if spread > 0 else 0.5
    detail = (f"Phiên {_day(effort['t'])}: khối lượng {vn_num(effort['vr'], 1)} lần trung bình, biên độ {vn_num(rel, 1)} lần "
              f"trung bình {len(w)} nến, đóng cửa ở {round(pos * 100)}% biên độ phiên.")
    if rel >= WIDE_SPREAD and pos >= 0.6 and effort["c"] >= effort["o"]:
        return _law("effort_result", "ok", "Đồng thuận phía cầu", detail + " Nỗ lực mua tạo ra kết quả.")
    if rel >= WIDE_SPREAD and pos <= 0.4 and effort["c"] <= effort["o"]:
        return _law("effort_result", "bad", "Đồng thuận phía cung", detail + " Nỗ lực bán tạo ra kết quả.")
    if rel < NARROW_SPREAD:
        if pos >= 0.5:
            return _law("effort_result", "warn", "Phân kỳ: lực bán bị hấp thụ", detail + " Nỗ lực lớn nhưng giá đi ít.")
        return _law("effort_result", "warn", "Phân kỳ: lực mua bị hấp thụ", detail + " Nỗ lực lớn nhưng giá đi ít.")
    return _law("effort_result", "warn", "Chưa rõ ràng", detail)


def composite_man(view: dict[str, Any], side: str | None, phase: str | None) -> str:
    if side is None:
        text = CM_NONE
    else:
        texts = CM_TEXT[side]
        if side == "distribution" and ((view["stage"].get("distribution") or {}).get("structure_type") == REDISTRIBUTION):
            texts = {**texts, **CM_REDISTRIBUTION}
        undecided = view["stage"]["view"] == "range" and view["stage"].get("title") == TR_UNDECIDED
        text = CM_WAITING if phase == "potential" else CM_UNDECIDED if undecided else texts.get(phase or "", CM_UNKNOWN)
    unit = UNIT.get(view["timeframe"], "phiên")
    rng = next((r for r in view["ranges"] if r["current"]), None)
    if rng is not None and rng["support"] is not None and rng["resistance"] is not None and view["stage"]["view"] == "range":
        text += f" Trading range {vn_num(rng['support'])}–{vn_num(rng['resistance'])}, {rng['i1'] - rng['i0'] + 1} {unit}."
    last = next((e for e in reversed(view["events"]) if e["status"] != "rejected"), None)
    if last is not None:
        text += f" Sự kiện gần nhất: {last['kind']} ngày {_day(last['date'])} ({last['text'][:1].lower()}{last['text'][1:]})."
    return text


def build_diagnosis(view: dict[str, Any]) -> dict[str, Any]:
    """`view`: kết quả `build_view` (chưa có khóa `diagnosis`)."""
    side = side_of(view)
    phase = phase_of(view, side)
    bars = view["bars"]
    return {
        "side": side,
        "phase": phase,
        "composite_man": composite_man(view, side, phase),
        "laws": [supply_demand(bars), cause_effect(view, side), effort_result(bars)],
    }
