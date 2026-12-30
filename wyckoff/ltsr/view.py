"""Phần hiển thị của mẫu hình LTSR (docs/ltsr.md#hiển-thị): đổi `Engine` thành JSON cho API, trang Phương pháp Wyckoff và dòng quét.

Mọi câu chữ sinh từ số đo tại phiên cuối. Chỉ mô tả điều kiện đạt hay chưa: không khuyến nghị, không suy diễn ý định của bên mua bán lớn,
không gọi điểm chất lượng là xác suất.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from wyckoff.fmt import vn_g, vn_int, vn_num
from wyckoff.ltsr import engine as en
from wyckoff.ltsr.engine import Check, Engine, Pattern, State, Transition
from wyckoff.ltsr.score import quality

ID, SHORT, NAME = "LOW_VOLUME_TEST_SHAKEOUT_REVERSAL", "LTSR", "Kiểm tra cung – Rũ bỏ – Đảo chiều"
NOTE = ("Mẫu hình nghiên cứu của Paper2Pro theo cung cầu, không phải mẫu hình Wyckoff kinh điển. Điểm chất lượng đo mức khớp với mô tả, "
        "không phải xác suất giá tăng.")
HISTORY = 8                     # số mẫu hình đã qua gửi cho biểu đồ

STATES = {
    State.NONE: "Chưa có mẫu hình", State.CONTRACTION: "Khối lượng đang thu hẹp", State.LOW_VOLUME_TEST: "Có phiên kiểm tra cung",
    State.SELL_OFF: "Vừa có phiên bán mạnh", State.REJECTION: "Lực bán chưa tiếp diễn", State.RETEST: "Đang kiểm tra lại",
    State.CONFIRMED: "Đã xác nhận", State.FAILED: "Thất bại", State.EXPIRED: "Hết hạn", State.INVALID_DATA: "Dữ liệu không dùng được",
}
CONFIRMATIONS = {
    en.UNCONFIRMED: "Chưa xác nhận", en.EARLY: "Đảo chiều sớm, chưa đủ xác nhận", en.CONFIRMED_REVERSAL: "Xác nhận đảo chiều",
    en.WITH_RETEST: "Xác nhận sau kiểm tra lại", en.V_REVERSAL: "Xác nhận dạng chữ V",
}
CONTEXTS = {en.DOWNTREND: "Xu hướng giảm", en.PULLBACK: "Nhịp điều chỉnh trong xu hướng tăng", en.RANGE: "Gần biên dưới vùng giao dịch",
            en.SECONDARY: "Gần vùng Selling Climax"}
T1_KINDS = {en.INTERNAL: "Bán mạnh, chưa thủng hỗ trợ", en.UNDERCUT: "Xuyên hỗ trợ", en.HIGH_VOLUME: "Xuyên hỗ trợ, khối lượng lớn", en.GAP_DOWN: "Bán mạnh có gap giảm"}
T0_KINDS = {"no_supply": "Có khả năng cung đang cạn", "lack_of_demand": "Có thể chỉ là thiếu cầu", "thin": "Thanh khoản thấp bất thường"}
CAUSES = {
    en.BREAKDOWN: "Giá tiếp tục giảm", en.NO_DEMAND: "Không có lực cầu", en.FAILED_RECLAIM: "Không lấy lại được hỗ trợ",
    en.SUPPLY_RETURNED: "Nguồn cung quay lại", en.FAILED_RETEST: "Kiểm tra lại thất bại", en.TIMEOUT: "Hết thời hạn theo dõi",
    en.RALLIED: "Có phiên tăng mạnh trước phiên bán mạnh",
}
SUPPORTS = {"range": "hỗ trợ vùng giao dịch", "swing": "đáy trước", "low20": "đáy 20 phiên", "new_low": "đáy mới"}
MARKS = {State.LOW_VOLUME_TEST: "T", State.SELL_OFF: "SO", State.REJECTION: "R", State.RETEST: "ST", State.CONFIRMED: "C", State.FAILED: "F"}
STEPS = (State.CONTRACTION, State.LOW_VOLUME_TEST, State.SELL_OFF, State.REJECTION, State.RETEST, State.CONFIRMED)


def _iso(e: Engine, i: int) -> str:
    return f"{e.b.index[i]:%Y-%m-%d}"


def _r(x: float | None, d: int = 2) -> float | None:
    return None if x is None or not math.isfinite(x) else round(float(x), d)


def _checks(checks: tuple[Check, ...]) -> list[dict[str, Any]]:
    return [{"label": c.label, "met": bool(c.met), "value": c.value} for c in checks]


# ------------------------------------------------------------------ nỗ lực và kết quả

EFFORT = {
    "supply": "Nỗ lực lớn, giá giảm được giữ: bên bán chiếm ưu thế",
    "absorption": "Nỗ lực lớn nhưng mức giảm không giữ được: có thể có lực hấp thụ",
    "no_demand": "Nỗ lực nhỏ mà giá vẫn giảm: thiếu lực cầu",
    "exhaustion": "Nỗ lực nhỏ, giá giảm ít: cung có thể đang cạn",
    "demand": "Nỗ lực lớn, giá tăng được: lực cầu tham gia",
    "mixed": "Nỗ lực ở mức trung bình, chưa kết luận",
    "pending": "Chưa có phiên sau để đánh giá",
}


def _effort_class(e: Engine, effort: float, drop: float | None) -> str:
    cfg = e.cfg
    if drop is None or not math.isfinite(effort) or not math.isfinite(drop):
        return "pending"
    if cfg.effort_low < effort < cfg.effort_high:
        return "mixed"
    high = drop >= cfg.result_high_atr
    if effort >= cfg.effort_high:
        return "supply" if high else "absorption"
    return "no_demand" if high else "exhaustion"


def effort_vs_result(e: Engine, p: Pattern, i: int) -> list[dict[str, Any]]:
    """So từng bước của chuỗi phiên với bước trước nó. Kết quả là mức giảm còn giữ được tới phiên cuối đã có (tối đa `result_window` phiên)."""
    b, cfg = e.b, e.cfg
    rows: list[dict[str, Any]] = []

    def add(label: str, k: int, versus: str, ratio: float | None, end: int, *, needs_after: bool) -> None:
        effort = float(b.vol_ratio[k])
        drop = None if needs_after and end <= k else float((b.c[k - 1] - b.c[end]) / b.atr[k])
        kind = _effort_class(e, effort, drop)
        rows.append({"step": label, "date": _iso(e, k), "versus": versus, "volume_versus": _r(ratio), "effort": _r(effort), "result_atr": _r(-drop if drop is not None else None),
                     "kind": kind, "text": EFFORT[kind]})

    def until(k: int, stop: int | None) -> int:
        return min(i, k + cfg.result_window, stop if stop is not None else i)

    if p.t0 is not None:
        add("Phiên kiểm tra cung", p.t0, "TB 5 phiên trước", b.v[p.t0] / b.vol_prev5[p.t0], until(p.t0, p.t1 - 1 if p.t1 else None), needs_after=False)
    if p.t1 is not None:
        add("Phiên bán mạnh", p.t1, "phiên Test", b.v[p.t1] / b.v[p.t0], until(p.t1, None), needs_after=True)
        if i > p.t1:
            add("Phiên sau bán mạnh", p.t1 + 1, "phiên bán mạnh", b.v[p.t1 + 1] / b.v[p.t1], until(p.t1 + 1, None), needs_after=False)
    if p.retest is not None:
        add("Phiên kiểm tra lại", p.retest, "phiên bán mạnh", b.v[p.retest] / b.v[p.t1], until(p.retest, None), needs_after=True)
    if p.confirmed is not None:
        k = p.confirmed
        before = float(b.v[p.t0:k].mean())
        rows.append({"step": "Phiên xác nhận", "date": _iso(e, k), "versus": "TB nhịp giảm", "volume_versus": _r(b.v[k] / before if before > 0 else None), "effort": _r(b.vol_ratio[k]),
                     "result_atr": _r((b.c[k] - b.c[k - 1]) / b.atr[k]), "kind": "demand" if b.vol_ratio[k] >= cfg.effort_high else "mixed",
                     "text": EFFORT["demand" if b.vol_ratio[k] >= cfg.effort_high else "mixed"]})
    return rows


def absorption(e: Engine, p: Pattern, i: int) -> list[Check]:
    """Bốn dấu hiệu có thể đi cùng lực hấp thụ. Chỉ là dấu hiệu, không chứng minh ai đang mua."""
    if p.t1 is None or i <= p.t1:
        return []
    m, cfg = e.metrics(p, i), e.cfg
    if not m["bars"]:                       # sau phiên bán mạnh chưa có phiên nào đủ dữ liệu
        return []
    return [
        Check("volume", "Phiên bán mạnh có KL từ TB20", p.t1_info["vol_ratio"] >= cfg.effort_high, f"{vn_num(p.t1_info['vol_ratio'])} lần"),
        Check("extension", f"Không giảm thêm quá {vn_g(cfg.max_extension_atr)} ATR", m["extension_atr"] <= cfg.max_extension_atr, f"{vn_num(m['extension_atr'])} ATR"),
        Check("recovery", "Đang hồi hơn nửa biên độ phiên bán mạnh", m["recovery"] >= cfg.recovery_min, f"{vn_num(m['recovery'] * 100, 0)}%"),
        Check("after", "Khối lượng sau đó thu lại", m["volume_after"] <= cfg.passive_vol_t1, f"{vn_num(m['volume_after'])} lần"),
    ]


def metric_rows(e: Engine, p: Pattern, i: int, q: dict[str, Any]) -> list[dict[str, str]]:
    """Các số đo theo dạng (tên, giá trị, cách tính)."""
    b, parts = e.b, {x["key"]: x for x in q["parts"]}
    out: list[dict[str, str]] = []

    def add(label: str, value: str | None, how: str) -> None:
        out.append({"label": label, "value": value if value is not None else "—", "how": how})

    def times(x: float) -> str:
        return f"{vn_num(x)} lần"

    add("Khối lượng thu hẹp", times(p.contraction["ratio"]), "KL TB 5 phiên / TB 20 phiên trước phiên Test")
    if p.t0 is not None:
        add("KL phiên Test", times(p.t0_info["vol_ratio"]), "KL / TB 20 phiên trước")
    if p.t1 is None or p.t1 > i:
        return out
    t1, m = p.t1_info, e.metrics(p, i)
    add("KL phiên bán mạnh", times(t1["vol_ratio"]), "KL / TB 20 phiên trước")
    add("KL bán mạnh so với Test", times(t1["vol_t0"]), "KL phiên bán mạnh / KL phiên Test")
    add("Biên độ phiên bán mạnh", f"{vn_num(t1['spread_atr'])} ATR", "Biên độ (tính cả gap giảm từ 0,5 ATR) / ATR 14 phiên trước")
    add("Biên độ trên một đơn vị KL", vn_num(t1["spread_atr"] / t1["vol_ratio"]) if t1["vol_ratio"] > 0 else None, "Biên độ theo ATR / KL so TB20")
    if m["bars"]:
        add("Giảm thêm sau đó", f"{vn_num(m['extension_atr'])} ATR", "Đáy phiên bán mạnh trừ đáy thấp nhất sau đó")
        add("Mức hồi", en.recovery_text(m["recovery"]), "(Đóng cửa − đáy phiên bán mạnh) / biên độ phiên bán mạnh")
        half = next((j - p.t1 for j in range(p.t1 + 1, i + 1) if (b.c[j] - b.l[p.t1]) >= e.cfg.recovery_min * b.spread[p.t1]), None)
        add("Tốc độ hồi", f"{half} phiên" if half else None, "Số phiên tới khi đóng cửa hồi 50% biên độ phiên bán mạnh")
        if t1["lost_level"] is not None:
            add("Tốc độ lấy lại hỗ trợ", f"{p.reclaim - p.t1} phiên" if p.reclaim is not None else None, "Số phiên tới khi đóng cửa lại trên hỗ trợ đã thủng")
        add("Dấu hiệu hấp thụ", f"{sum(c.met for c in absorption(e, p, i))}/4", "KL lớn, không giảm thêm, hồi hơn nửa, KL thu lại")
    if p.retest is not None and "retest" in parts:
        add("Chất lượng kiểm tra lại", f"{vn_g(parts['retest']['points'])}/{parts['retest']['max']}", "KL, biên độ, vị trí đáy so với phiên bán mạnh")
    if p.confirmed is not None or p.early is not None:
        add("Lực cầu", f"{vn_g(parts['demand']['points'])}/{parts['demand']['max']}", "KL phiên xác nhận và mức vượt")
    return out


# ------------------------------------------------------------------ một mẫu hình

def levels(e: Engine, p: Pattern) -> list[dict[str, Any]]:
    """Các mức vẽ trên biểu đồ. `zone` là vùng có hai giá."""
    b = e.b
    lost = p.t1_info.get("lost_level") if p.t1_info else None
    out = [{"key": "support", "label": "Hỗ trợ", "price": _r(lost if lost is not None else p.support), "from": _iso(e, p.t0 if p.t0 is not None else p.start_idx)}]
    if p.t1 is None:
        return out if p.t0 is not None else []
    day, t1 = _iso(e, p.t1), p.t1
    low, atr = b.l[t1], p.t1_info["atr"]
    top = b.h[p.retest] if p.retest is not None and p.confirmed is None else b.h[t1]
    return [*out,
            {"key": "low_zone", "label": "Vùng đáy bán mạnh", "price": _r(low), "price2": _r(low + e.cfg.retest_zone_atr * atr), "from": day},
            {"key": "midpoint", "label": "Giữa phiên bán mạnh", "price": _r((b.h[t1] + low) / 2), "from": day},
            {"key": "confirm", "label": "Mức xác nhận", "price": _r(top), "from": _iso(e, p.retest) if p.retest is not None and p.confirmed is None else day},
            {"key": "invalid", "label": "Mức vô hiệu", "price": _r(e.invalid_level(p)), "from": day}]


def _event(e: Engine, p: Pattern, t: Transition, k: int) -> dict[str, Any]:
    return {"id": f"{p.pid}-{k}", "state": t.state.value, "label": STATES[t.state], "mark": MARKS.get(t.state), "date": _iso(e, t.event_idx), "detected": _iso(e, t.detected_idx),
            "close": _r(t.close), "volume": int(t.volume) if math.isfinite(t.volume) else None, "reason": t.reason, "score": int(t.score),
            "invalid_level": _r(t.invalid_level), "from_state": t.prev.value, "checks": _checks(t.checks)}


def _events(e: Engine, p: Pattern) -> list[dict[str, Any]]:
    """Diễn biến để hiển thị. Phiên Test được thay bằng phiên khối lượng thấp hơn thì chỉ giữ phiên cuối, là phiên dùng để so với phiên bán
    mạnh; `p.history` vẫn còn đủ."""
    tests = [n for n, t in enumerate(p.history) if t.state == State.LOW_VOLUME_TEST]
    return [_event(e, p, t, n) for n, t in enumerate(p.history) if n not in tests[:-1]]


def checklist(p: Pattern) -> list[dict[str, Any]]:
    """Năm mốc của mẫu hình: met, pending, skipped (chữ V không cần kiểm tra lại) hoặc failed."""
    ended = p.state in en.TERMINAL
    done = {State.CONTRACTION: True, State.LOW_VOLUME_TEST: p.t0 is not None, State.SELL_OFF: p.t1 is not None, State.REJECTION: p.rejection is not None,
            State.RETEST: p.retest is not None, State.CONFIRMED: p.confirmed is not None}
    label = {State.CONTRACTION: "Khối lượng thu hẹp", State.LOW_VOLUME_TEST: "Phiên kiểm tra cung khối lượng thấp", State.SELL_OFF: "Phiên bán mạnh",
             State.REJECTION: "Lực bán không tiếp diễn", State.RETEST: "Kiểm tra lại vùng đáy", State.CONFIRMED: "Lực cầu xác nhận"}
    out = []
    for s in STEPS:
        status = "met" if done[s] else "skipped" if s == State.RETEST and p.confirmed is not None else "failed" if ended else "pending"
        out.append({"key": s.value, "label": label[s], "status": status})
    return out


def _comment(e: Engine, p: Pattern, i: int) -> str:
    if p.t0 is None:
        return f"Khối lượng trung bình 5 phiên bằng {vn_num(p.contraction['ratio'])} lần trung bình 20 phiên. Chưa có phiên kiểm tra cung đủ điều kiện."
    first = f"Phiên {en._day(e.b, p.t0)} có khối lượng {vn_num(p.t0_info['vol_ratio'])} lần TB20 và biên độ {vn_num(p.t0_info['spread_atr'])} ATR gần {SUPPORTS[p.support_kind]} {vn_num(p.support)}."
    if p.t1 is None:
        return f"{first} {T0_KINDS[p.t0_info['kind']]}, cần phiên sau kiểm chứng."
    second = f"Phiên {en._day(e.b, p.t1)} giảm mạnh với khối lượng gấp {vn_num(p.t1_info['vol_t0'])} lần phiên đó."
    m = e.metrics(p, i)
    if not m["bars"]:
        return f"{first} {second} Chưa có phiên sau nên chưa biết lực bán có tiếp diễn hay không."
    low = f"thấp hơn đáy phiên này {vn_num(m['extension_atr'])} ATR" if m["extension_atr"] > 0 else "không thủng đáy phiên này"
    now = "đóng cửa vượt đỉnh phiên này" if m["recovery"] > 1 else "đóng cửa dưới đáy phiên này" if m["recovery"] < 0 else f"đóng cửa ở {en.recovery_text(m['recovery'])} biên độ phiên này"
    return f"{first} {second} {m['bars']} phiên sau đó giá {low}, hiện {now}."


def _next(e: Engine, p: Pattern) -> str | None:
    b, cfg = e.b, e.cfg
    if p.state == State.CONTRACTION:
        return f"Một phiên có khối lượng tối đa {vn_g(cfg.t0_vol_ma)} lần TB20 và biên độ tối đa {vn_g(cfg.t0_spread_atr)} ATR gần hỗ trợ."
    if p.state == State.LOW_VOLUME_TEST:
        return (f"Trong {cfg.t1_window} phiên sau phiên Test: một phiên giảm có khối lượng từ {vn_g(cfg.t1_vol_t0)} lần và biên độ từ {vn_g(cfg.t1_spread_t0)} lần phiên Test. "
                "Không có, hoặc có phiên tăng mạnh trước, thì mẫu hình hết hiệu lực.")
    if p.state == State.SELL_OFF:
        return f"Trong {cfg.rejection_window} phiên: giá hồi từ {vn_num(cfg.recovery_min * 100, 0)}% biên độ phiên bán mạnh hoặc khối lượng, biên độ thu lại mà không giảm thêm quá {vn_g(cfg.max_extension_atr)} ATR."
    if p.state in (State.REJECTION, State.RETEST):
        assert p.t1 is not None
        k, name = (p.retest, "phiên kiểm tra lại") if p.retest is not None else (p.t1, "phiên bán mạnh")
        lost = p.t1_info["lost_level"]
        hold = f" và giữ trên hỗ trợ {vn_num(lost)}" if lost is not None else ""
        return f"Nến tăng đóng cửa trên đỉnh {name} {vn_num(b.h[k])}{hold}, khối lượng và biên độ cao hơn trung bình 5 phiên trước."
    return None


def _invalidation(e: Engine, p: Pattern) -> str | None:
    level = e.invalid_level(p)
    if level is None or p.state in (State.FAILED, State.EXPIRED, State.INVALID_DATA):
        return None
    if p.state == State.CONFIRMED:
        return f"Trong {e.cfg.watch_sessions} phiên sau xác nhận, giá đóng cửa dưới {vn_num(level)}."
    return f"Giá đóng cửa dưới {vn_num(level)}, hoặc {e.cfg.fail_closes_below} phiên liên tiếp đóng cửa dưới đáy phiên bán mạnh {vn_num(e.b.l[p.t1])}."


def _both_sides(e: Engine, p: Pattern, q: dict[str, Any], i: int) -> tuple[list[str], list[str]]:
    """Điểm ủng hộ lấy từ phần chấm có điểm; rủi ro lấy từ điều kiện chưa đạt và dấu hiệu trừ điểm."""
    pos, risk = [], []
    for part in q["parts"]:
        for r in part["reasons"]:
            if part["key"] in ("follow_through", "reclaim", "retest", "demand") and r["delta"] >= 0.15 * part["max"]:
                pos.append(r["text"])
            elif r["delta"] < 0:
                risk.append(r["text"])
    if p.context in (en.RANGE, en.SECONDARY, en.PULLBACK):
        pos.append(CONTEXTS[p.context])
    elif p.context == en.DOWNTREND:
        risk.append("Giá vẫn trong xu hướng giảm")
    if p.t1 is not None and i > p.t1:
        lost = p.t1_info["lost_level"]
        if lost is not None and p.reclaim is None:
            risk.append(f"Chưa lấy lại hỗ trợ {vn_num(lost)}")
        if p.t1_info["vol_ratio"] < e.cfg.t1_vol_ma:
            risk.append("Phiên bán mạnh có khối lượng dưới TB20: có thể cung lớn chưa ra")
        if p.retest is None and p.confirmed is not None:
            risk.append("Chưa qua kiểm tra lại vùng đáy")
    if e.b.value20[i] < e.cfg.thin_value:
        risk.append(f"Thanh khoản thấp, trung bình {vn_num(e.b.value20[i], 1)} tỷ đồng mỗi phiên")
    return list(dict.fromkeys(pos))[:5], list(dict.fromkeys(risk))[:5]


def pattern_view(e: Engine, p: Pattern, i: int | None = None) -> dict[str, Any]:
    """Một mẫu hình tới phiên `i` (mặc định phiên cuối); đã thất bại, hết hạn thì dừng ở phiên kết thúc, đã xác nhận thì ở cuối thời gian theo dõi."""
    k = e.b.n - 1 if i is None else i
    if p.end_idx is not None:
        k = min(k, p.end_idx + (e.cfg.watch_sessions if p.state == State.CONFIRMED else 0))
    q = quality(e, p, k)
    pos, risk = _both_sides(e, p, q, k)
    return {
        "id": p.pid or "contraction", "state": p.state.value, "state_label": STATES[p.state],
        "confirmation": p.confirmation, "confirmation_label": CONFIRMATIONS[p.confirmation],
        "progress": sum(c["status"] == "met" for c in checklist(p)), "steps": len(STEPS),
        "cause": p.cause, "cause_label": CAUSES.get(p.cause or ""), "ended": _iso(e, p.end_idx) if p.end_idx is not None else None,
        "context_label": CONTEXTS[p.context], "score": q["total"], "score_profile": q["profile"], "score_parts": q["parts"],
        "sell_off_label": T1_KINDS.get(p.t1_info.get("kind", "")), "checklist": checklist(p), "comment": _comment(e, p, k), "positives": pos, "risks": risk,
        "next": _next(e, p), "invalidation": _invalidation(e, p), "metrics": metric_rows(e, p, k, q), "effort": effort_vs_result(e, p, k),
        "absorption": _checks(tuple(absorption(e, p, k))), "events": _events(e, p), "levels": levels(e, p),
    }


def past_view(e: Engine, p: Pattern) -> dict[str, Any]:
    """Mẫu hình đã qua, chỉ phần vẽ lên biểu đồ. Điểm lấy ở lần chuyển trạng thái cuối, không tính lại bằng giá về sau."""
    return {"id": p.pid, "state": p.state.value, "state_label": STATES[p.state], "confirmation_label": CONFIRMATIONS[p.confirmation], "cause_label": CAUSES.get(p.cause or ""),
            "ended": _iso(e, p.end_idx) if p.end_idx is not None else None, "score": int(p.last.score),
            "events": [{**x, "checks": []} for x in _events(e, p) if x["state"] != State.CONTRACTION.value], "levels": levels(e, p)}


def data_notes(e: Engine) -> list[str]:
    b, i = e.b, e.b.n - 1
    out = []
    if b.zeros[i] > 0:
        out.append(f"{int(b.zeros[i])} trong {e.cfg.zero_volume_window} phiên gần nhất không có khớp lệnh.")
    if math.isfinite(b.value20[i]) and b.value20[i] < e.cfg.thin_value:
        out.append("Thanh khoản thấp: phiên khối lượng nhỏ ít ý nghĩa.")
    locked = int((b.spread[max(0, i - 19):i + 1] <= 0).sum())
    if locked:
        out.append(f"{locked} trong 20 phiên gần nhất có giá cao bằng giá thấp (khóa trần, sàn hoặc gần như không khớp).")
    return out


HISTORY_FILE = Path(__file__).resolve().parents[2] / "config" / "ltsr_history.json"


def history_text(version: str, path: Path = HISTORY_FILE) -> str | None:
    """Kết quả `scripts/ltsr_eval.py` của đúng bộ ngưỡng đang chạy; khác bộ ngưỡng hoặc chưa có thì None, không dùng số cũ."""
    try:
        h = json.loads(path.read_text(encoding="utf-8"))
        if h["version"] != version:
            return None
        gap = "cao hơn" if h["edge"] > 0 else "thấp hơn"
        end = "" if h["accepted"] else " Kiểm thử chưa cho thấy mẫu hình này có lợi thế."
        return (f"Từ {h['since']}, {vn_int(h['signals'])} lần xác nhận: {vn_num(h['up_pct'], 1)}% có giá cao hơn sau {h['sessions']} phiên, lợi suất trung bình {gap} "
                f"{vn_num(abs(h['edge']), 2)} điểm % so với các phiên khác có cùng vị trí giá.{end}")
    except (OSError, ValueError, KeyError, TypeError):
        return None


def lock_ltsr(view: dict[str, Any], message: str) -> dict[str, Any]:
    """Bản cho hạng không có tính năng `wyckoff_reading`: chỉ tên và lời giải thích, không có trạng thái hay mức giá."""
    return {**{k: view[k] for k in ("id", "short", "name", "note", "version", "as_of", "demo")}, "locked": True, "message": message, "history": None,
            "data": {"ok": True, "problem": None, "notes": []}, "current": None, "past": [], "hidden": None, "just_failed": []}


def _hidden_text(patterns: list[Pattern]) -> str | None:
    """Số mẫu hình có phiên bán mạnh nhưng không thành, để danh sách chỉ có lần xác nhận không bị đọc là lần nào cũng thành công."""
    failed, expired = [p for p in patterns if p.state == State.FAILED], sum(p.state == State.EXPIRED for p in patterns)
    late = sum(p.confirmed is not None for p in failed)
    parts = ([f"{vn_int(len(failed))} lần thất bại" + (f" (có {vn_int(late)} lần sau khi đã xác nhận)" if late else "")] if failed else []) + ([f"{vn_int(expired)} lần hết hạn"] if expired else [])
    if broken := sum(p.state == State.INVALID_DATA for p in patterns):
        parts.append(f"{vn_int(broken)} lần thiếu dữ liệu")
    return f"Không hiện {', '.join(parts)} của mã này." if parts else None


def build_ltsr(e: Engine, *, demo: bool = False) -> dict[str, Any]:
    """Khóa `ltsr` của `/api/analysis/{mã}` (khung ngày)."""
    problem = e.data_problem()
    ended = (State.FAILED, State.EXPIRED, State.INVALID_DATA)
    p = None if problem else e.current()
    if p is not None and p.state in ended:             # mẫu hình không thành không hiện; Lọc cổ phiếu và chuông vẫn báo
        p = e.active
    sold = [x for x in e.patterns if x.t1 is not None]
    past = [x for x in sold if x is not p and x.state == State.CONFIRMED][-HISTORY:]
    just_failed = [x for x in sold if x.state == State.FAILED and x.last.detected_idx == e.b.n - 1]
    return {"id": ID, "short": SHORT, "name": NAME, "note": NOTE, "version": e.cfg.version, "as_of": _iso(e, e.b.n - 1), "demo": demo, "locked": False, "history": history_text(e.cfg.version),
            "data": {"ok": problem is None, "problem": problem, "notes": [] if problem else data_notes(e)},
            "current": pattern_view(e, p) if p is not None else None, "past": [past_view(e, x) for x in reversed(past)],
            "hidden": _hidden_text(sold), "just_failed": [past_view(e, x) for x in just_failed]}


# ------------------------------------------------------------------ dòng quét

def scan_fields(e: Engine) -> dict[str, Any]:
    """Phần LTSR của dòng quét (docs/ltsr.md#lọc-cổ-phiếu): ba cột để lọc và `ltsr` để hiển thị. `ltsr.v` luôn có, để biết mã đã
    được xét bằng bộ ngưỡng nào; hai lượt quét khác `v` thì không so được."""
    base = {"v": e.cfg.version}
    p, last = None if e.data_problem() else e.current(), e.b.n - 1
    if p is None:
        return {"ltsr_state": None, "ltsr_score": None, "ltsr_ago": None, "ltsr": base}
    end = p.end_idx if p.end_idx is not None and p.state != State.CONFIRMED else last
    m = e.metrics(p, end) if p.t1 is not None else None
    return {"ltsr_state": p.state.value, "ltsr_score": quality(e, p, end)["total"], "ltsr_ago": last - p.last.detected_idx,
            "ltsr": {**base, "confirmation": CONFIRMATIONS[p.confirmation], "cause": CAUSES.get(p.cause or ""),
                     "t0": _iso(e, p.t0) if p.t0 is not None else None, "t1": _iso(e, p.t1) if p.t1 is not None else None,
                     "vol": _r(p.t1_info["vol_t0"]) if p.t1 is not None else None,
                     "recovery": _r(m["recovery"] * 100, 0) if m and m["recovery"] is not None else None,
                     "confirmed": _iso(e, p.confirmed) if p.confirmed is not None else None}}
