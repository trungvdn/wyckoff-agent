"""Điểm chất lượng 0–100 của mẫu hình LTSR (docs/ltsr.md#điểm-chất-lượng). Trọng số đặt tay, là tham số nghiên cứu, không phải xác suất.

`quality(engine, pattern, i)` chỉ đọc dữ liệu tới phiên `i`. Phần chưa tới thì 0 điểm, nên điểm tăng dần theo tiến trình; điểm cao không
tự chuyển trạng thái. V-Reversal không có kiểm tra lại: 10 điểm của phần đó chia cho Lực bán không tiếp diễn và Lực cầu xác nhận.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from wyckoff.fmt import vn_num

if TYPE_CHECKING:
    from wyckoff.ltsr.engine import Engine, Pattern

LABELS = {
    "context": "Bối cảnh", "contraction": "Khối lượng thu hẹp", "test": "Phiên kiểm tra cung", "sell_off": "Phiên bán mạnh",
    "follow_through": "Lực bán không tiếp diễn", "reclaim": "Lấy lại hỗ trợ", "retest": "Kiểm tra lại", "demand": "Lực cầu xác nhận",
}
WEIGHTS = {"context": 10, "contraction": 10, "test": 10, "sell_off": 10, "follow_through": 25, "reclaim": 10, "retest": 10, "demand": 15}
V_WEIGHTS = {**WEIGHTS, "follow_through": 30, "retest": 0, "demand": 20}

Reason = tuple[str, float]          # (lý do, phần của điểm tối đa: dương là cộng, âm là trừ)


def _clip(x: float) -> float:
    return min(max(x, 0.0), 1.0)


def _checks(checks: Any, share: float = 1.0) -> list[Reason]:
    return [(f"{c.label}{f' ({c.value})' if c.value else ''}", share / len(checks) if c.met else 0.0) for c in checks]


def _parts(e: Engine, p: Pattern, i: int) -> dict[str, list[Reason]]:
    from wyckoff.ltsr import engine as en

    b, cfg = e.b, e.cfg
    out: dict[str, list[Reason]] = {k: [] for k in WEIGHTS}
    name = {en.DOWNTREND: "Xu hướng giảm", en.PULLBACK: "Nhịp điều chỉnh trong xu hướng tăng", en.RANGE: "Gần biên dưới vùng giao dịch", en.SECONDARY: "Gần vùng Selling Climax"}
    # Có mốc cấu trúc rõ (range, SC, xu hướng lớn tăng) thì bối cảnh đọc được chắc hơn một xu hướng giảm chưa dừng
    out["context"] = [(name[p.context], 0.5 if p.context == en.DOWNTREND else 1.0)]
    out["contraction"] = _checks(p.contraction["checks"])
    if p.contraction["kind"] == "lack_of_demand":
        out["contraction"].append(("Biên độ nở ra khi khối lượng giảm: có khả năng thiếu cầu", -0.4))
    if p.t0 is None:
        return out
    out["test"] = _checks(p.t0_info["checks"])
    if p.t0_info["kind"] == "thin":
        out["test"].append(("Thanh khoản thấp bất thường, phiên Test ít ý nghĩa", -0.6))
    elif p.t0_info["kind"] == "lack_of_demand":
        out["test"].append(("Có dấu hiệu thiếu cầu hơn là cạn cung", -0.3))
    if p.t1 is None or p.t1 > i:
        return out
    out["sell_off"] = [("Đủ bốn điều kiện cốt lõi", 0.4), *_checks(p.t1_info["checks"][4:], 0.6)]
    m = e.metrics(p, i)
    if m["bars"]:
        ext, best, now = m["extension_atr"], m["recovery_best"], m["recovery"]
        follow = [
            (f"Giảm thêm {vn_num(ext)} ATR dưới đáy phiên bán mạnh" if ext > 0 else "Không thủng đáy phiên bán mạnh", 0.35 * _clip(1 - ext / cfg.max_extension_atr)),
            (f"Trong biên độ phiên bán mạnh, giá đóng cửa hiện {en.recovery_text(now)}, cao nhất {en.recovery_text(best)}", 0.35 * _clip((0.6 * best + 0.4 * now) / 1.0)),
            (f"Khối lượng sau đó {vn_num(m['volume_after'])} lần phiên bán mạnh", 0.15 if m["volume_after"] <= cfg.passive_vol_t1 or p.rejection_kind == en.ACTIVE else 0.0),
            ("Có dấu hiệu từ chối giá thấp" if p.rejection is not None else "Chưa có dấu hiệu từ chối giá thấp", 0.15 if p.rejection is not None else 0.0),
        ]
        below = sum(1 for j in range(p.t1 + 1, i + 1) if b.c[j] < b.l[p.t1])
        if below:
            follow.append((f"{below} phiên đóng cửa dưới đáy phiên bán mạnh", -min(0.15 * below, 0.45)))
        out["follow_through"] = follow
        lost = p.t1_info["lost_level"]
        if lost is None:
            out["reclaim"] = [("Không thủng hỗ trợ nên không có bước lấy lại", 0.6)]
        elif p.reclaim is None:
            out["reclaim"] = [(f"Chưa lấy lại hỗ trợ {vn_num(lost)}", 0.0)]
        else:
            days = p.reclaim - p.t1
            out["reclaim"] = [(f"Lấy lại hỗ trợ {vn_num(lost)} sau {days} phiên", 1.0 if days <= 3 else 0.7 if days <= 5 else 0.4)]
            if b.c[i] < lost:
                out["reclaim"].append(("Hiện lại đóng cửa dưới hỗ trợ", -0.5))
    if p.retest is not None:
        vol, r = b.v[p.retest] / b.v[p.t1], p.retest
        out["retest"] = [
            (f"Khối lượng {vn_num(vol)} lần phiên bán mạnh", 0.5 * _clip((1 - vol) / 0.6)),
            ("Đáy sau cao hơn" if p.retest_kind == en.HIGHER_LOW else "Xuyên nhẹ đáy cũ rồi lấy lại", 0.25 if p.retest_kind == en.HIGHER_LOW else 0.15),
            (f"Biên độ {vn_num(b.spread[r] / b.spread[p.t1])} lần phiên bán mạnh", 0.25 * _clip((1 - b.spread[r] / b.spread[p.t1]) / 0.6)),
        ]
    at = p.confirmed if p.confirmed is not None else p.early
    if at is not None:
        base = 0.6 if p.confirmed is not None else 0.35
        out["demand"] = [
            ("Đủ điều kiện xác nhận" if p.confirmed is not None else "Đảo chiều sớm, chưa đủ xác nhận", base),
            (f"Khối lượng {vn_num(float(b.vol_ratio[at]))} lần TB20", 0.2 * _clip(float(b.vol_ratio[at]) - 0.5)),
            ("Vượt đỉnh phiên bán mạnh" if b.c[at] > b.h[p.t1] else "Chưa vượt đỉnh phiên bán mạnh", 0.2 if b.c[at] > b.h[p.t1] else 0.0),
        ]
    if p.cause == en.SUPPLY_RETURNED:
        out["demand"].append(("Nguồn cung lớn quay lại", -1.0))
    return out


def quality(e: Engine, p: Pattern, i: int) -> dict[str, Any]:
    from wyckoff.ltsr.engine import V_REVERSAL

    weights = V_WEIGHTS if p.confirmation == V_REVERSAL else WEIGHTS
    rows = []
    for key, reasons in _parts(e, p, i).items():
        if not weights[key]:
            continue
        rows.append({"key": key, "label": LABELS[key], "max": weights[key], "points": round(weights[key] * _clip(sum(x for _, x in reasons)), 1),
                     "reasons": [{"text": t, "delta": round(weights[key] * x, 1)} for t, x in reasons]})
    return {"total": round(sum(r["points"] for r in rows)), "parts": rows, "profile": "v_reversal" if weights is V_WEIGHTS else "standard"}
