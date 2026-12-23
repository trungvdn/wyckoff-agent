"""Bản đọc nhanh ở đầu tab Tổng quan của trang Phân tích cơ bản (docs/financials.md#tổng-quan): câu chuyện 12 tháng, tách ROE,
chất lượng lợi nhuận. Mọi số và câu chữ do code soạn theo mẫu từ báo cáo quý, không dùng LLM, không khuyến nghị mua bán.

- `story`: tiêu đề so doanh thu với lợi nhuận 12 tháng, một câu giải thích và tối đa ba số đáng chú ý kèm bài học.
- `dupont`: ROE = biên ròng × vòng quay tài sản × đòn bẩy, kỳ gần nhất và cùng kỳ năm trước. Tích ba phần bằng đúng ROE của
  `_health` (cùng lợi nhuận cổ đông công ty mẹ, cùng vốn và tài sản bình quân).
- `quality`: lợi nhuận, tiền kinh doanh, tiền còn lại sau đầu tư (12 tháng); số ngày thu tiền, số ngày tồn kho.
"""
from __future__ import annotations

import math
from typing import Any

from wyckoff.financials import (BS, CF, CFI, CFO, IS, NET_PROFIT, PARENT_PROFIT, REVENUE, Report, _Book, _Ctx, _growth, _pct)
from wyckoff.fmt import vn_int, vn_num

FLAT_PCT = 1.0          # tăng, giảm dưới 1% so với năm trước: "gần như đi ngang"
PACE_GAP = 2.0          # lợi nhuận tăng (giảm) lệch doanh thu quá 2 điểm % mới nói nhanh hơn, chậm hơn
ROE_FLAT_PP = 0.2       # ROE đổi dưới 0,2 điểm %: "gần như giữ nguyên"
DRIVER_MIN = 0.01       # một phần đổi dưới 1% thì không coi là kéo ROE lên, xuống
MARGIN_FLAT_PP = 0.3
DAYS = 365

DRIVERS = {"net_margin": "biên ròng", "turnover": "vòng quay tài sản", "leverage": "đòn bẩy"}


def _p1(x: float) -> str:
    return f"{vn_num(abs(x), 1)}%"


def _ty(v: int) -> str:
    return f"{vn_num(v / 1e9, 1)} tỷ đồng"


def _move(x: float) -> str:
    """14.75 -> 'tăng 14,8%'; -3.2 -> 'giảm 3,2%'; 0.4 -> 'gần như đi ngang'."""
    return "gần như đi ngang" if abs(x) < FLAT_PCT else f"{'tăng' if x > 0 else 'giảm'} {_p1(x)}"


def headline(rev: float | None, profit: float | None, now: int | None, before: int | None) -> str | None:
    """Tiêu đề: `rev`, `profit` là % so với 12 tháng trước (None khi không tính được), `now`, `before` là lợi nhuận hai kỳ."""
    if rev is None or now is None:
        return None
    sales = f"Doanh thu {_move(rev)}"
    if now < 0:
        return f"{sales}, 12 tháng qua lỗ {_ty(-now)}"
    if before is not None and before <= 0:
        return f"{sales}, lợi nhuận chuyển từ lỗ sang lãi {_ty(now)}"
    if profit is None:
        return f"{sales}, lợi nhuận 12 tháng {_ty(now)}"
    if abs(rev) < FLAT_PCT or abs(profit) < FLAT_PCT:
        if abs(rev) < FLAT_PCT and abs(profit) < FLAT_PCT:
            return "Doanh thu và lợi nhuận gần như đi ngang"
        return f"{sales}, lợi nhuận {_move(profit)}"
    if rev > 0 > profit:
        return f"{sales}, nhưng lợi nhuận giảm {_p1(profit)}"
    if rev < 0 < profit:
        return f"{sales}, nhưng lợi nhuận vẫn tăng {_p1(profit)}"
    if abs(profit - rev) <= PACE_GAP:
        return f"Doanh thu và lợi nhuận cùng {'tăng' if rev > 0 else 'giảm'}: {_p1(rev)} và {_p1(profit)}"
    if rev > 0:
        return f"{sales}, nhưng lợi nhuận chỉ tăng {_p1(profit)}" if profit < rev else f"{sales}, lợi nhuận tăng nhanh hơn: {_p1(profit)}"
    return f"{sales}, lợi nhuận giảm mạnh hơn: {_p1(profit)}" if profit < rev else f"{sales}, lợi nhuận giảm ít hơn: {_p1(profit)}"


def _days(balance: int | None, flow: int | None) -> int | None:
    """Số ngày = số dư cuối kỳ ÷ dòng 12 tháng × 365."""
    return round(balance / flow * DAYS) if balance is not None and balance >= 0 and flow and flow > 0 else None


def _quality(ctx: _Ctx, p: str, prev: str) -> dict[str, Any]:
    def cogs(x: str) -> int | None:
        rev, gp = ctx.flow(IS, x, *REVENUE), ctx.flow(IS, x, "IS_GROSS_PROFIT")
        return rev - gp if rev is not None and gp is not None else None

    cfo, cfi, profit = ctx.flow(CF, p, CFO), ctx.flow(CF, p, CFI), ctx.flow(IS, p, *NET_PROFIT)
    dso = [_days(ctx.b.get(BS, x, "BS_SHORT_TERM_RECEIVABLES"), ctx.flow(IS, x, *REVENUE)) for x in (p, prev)]
    dio = [_days(ctx.b.get(BS, x, "BS_INVENTORIES"), cogs(x)) for x in (p, prev)]
    per100 = round(cfo / profit * 100) if cfo is not None and profit is not None and profit > 0 else None
    if per100 is None:
        title = "Lợi nhuận và tiền thật"
    elif cfo is not None and cfo < 0:
        title = "Có lãi trên sổ sách nhưng kinh doanh chưa mang tiền về"
    else:
        title = f"Lãi 100 đồng thì thu về {vn_int(per100)} đồng tiền thật"
    return {"title": title, "net_profit": profit, "cfo": cfo, "after_investing": cfo + cfi if cfo is not None and cfi is not None else None,
            "receivable_days": dso[0], "receivable_days_year_ago": dso[1], "inventory_days": dio[0], "inventory_days_year_ago": dio[1]}


def _factors(ctx: _Ctx, p: str, *, both: bool) -> dict[str, float] | None:
    """Ba phần của ROE ở kỳ `p`. `both`: chỉ tính khi có cả hai đầu của 12 tháng, để hai kỳ so sánh cùng cách bình quân."""
    prev = ctx.year_ago(p)
    rev, profit = ctx.flow(IS, p, *REVENUE), ctx.flow(IS, p, *PARENT_PROFIT)
    eq = [x for x in (ctx.parent_equity(p), ctx.parent_equity(prev)) if x is not None]
    ta = [x for x in (ctx.b.get(BS, p, "BS_TOTAL_ASSETS"), ctx.b.get(BS, prev, "BS_TOTAL_ASSETS")) if x is not None]
    if rev is None or rev <= 0 or profit is None or ctx.parent_equity(p) is None or not ta or len(eq) != len(ta) or (both and len(eq) < 2):
        return None
    avg_eq, avg_ta = sum(eq) / len(eq), sum(ta) / len(ta)
    if avg_eq <= 0 or avg_ta <= 0:
        return None
    return {"roe": profit / avg_eq * 100, "net_margin": profit / rev * 100, "turnover": rev / avg_ta, "leverage": avg_ta / avg_eq}


def roe_title(now: dict[str, float], before: dict[str, float] | None) -> str:
    """Câu nói phần nào kéo ROE. Mức đóng góp so bằng logarit tỷ số hai kỳ nên ba phần cộng đúng bằng thay đổi của ROE."""
    if before is None:
        return f"ROE 12 tháng {vn_num(now['roe'], 2)}%"
    move = now["roe"] - before["roe"]
    span = f"từ {vn_num(before['roe'], 2)}% {'lên' if move > 0 else 'xuống'} {vn_num(now['roe'], 2)}%"
    if abs(move) < ROE_FLAT_PP:
        return f"ROE gần như giữ nguyên ở {vn_num(now['roe'], 2)}%"
    head = f"ROE {'tăng' if move > 0 else 'giảm'} {span}"
    if now["roe"] <= 0 or before["roe"] <= 0:
        return head
    sign = 1 if move > 0 else -1
    pull = {k: math.log(now[k] / before[k]) * sign for k in DRIVERS}
    main = max(pull, key=lambda k: pull[k])
    against = min(pull, key=lambda k: pull[k])
    tail = f", {DRIVERS[against]} bù lại một phần" if pull[against] < -DRIVER_MIN else ""
    return f"{head}, chủ yếu do {DRIVERS[main]}{tail if sign < 0 else ''}"


def _dupont(ctx: _Ctx, p: str, prev: str) -> dict[str, Any] | None:
    now = _factors(ctx, p, both=False)
    if now is None:
        return None
    before = _factors(ctx, prev, both=True) if _factors(ctx, p, both=True) else None

    def r(x: dict[str, float]) -> dict[str, float]:
        return {k: round(v, 2) for k, v in x.items()}

    return {"title": roe_title(now, before), "now": r(now), "year_ago": r(before) if before else None}


def _story(ctx: _Ctx, p: str, prev: str, label: str, quality: dict[str, Any]) -> dict[str, Any]:
    b = ctx.b
    rev, rev_prev = ctx.flow(IS, p, *REVENUE), ctx.flow(IS, prev, *REVENUE)
    np_, np_prev = ctx.flow(IS, p, *NET_PROFIT), ctx.flow(IS, prev, *NET_PROFIT)
    gm, gm_prev = _pct(ctx.flow(IS, p, "IS_GROSS_PROFIT"), rev), _pct(ctx.flow(IS, prev, "IS_GROSS_PROFIT"), rev_prev)
    lead = []
    if gm is not None and gm_prev is not None:
        diff = gm - gm_prev
        if abs(diff) < MARGIN_FLAT_PP:
            lead.append(f"Biên lợi nhuận gộp 12 tháng gần như giữ nguyên ở {vn_num(gm)}%.")
        else:
            lead.append(f"Giá vốn chiếm phần {'nhỏ' if diff > 0 else 'lớn'} hơn trong doanh thu: biên lợi nhuận gộp 12 tháng "
                        f"{'lên' if diff > 0 else 'còn'} {vn_num(gm)}%, năm trước {vn_num(gm_prev)}%.")
    q_np, q_prev = b.get(IS, p, *NET_PROFIT), b.get(IS, prev, *NET_PROFIT)
    q_yoy = _growth(q_np, q_prev)
    if q_yoy is not None and q_np is not None and q_np >= 0:
        lead.append(f"Riêng {label}, lợi nhuận " + ("gần bằng cùng kỳ." if abs(q_yoy) < FLAT_PCT else f"{'cao' if q_yoy > 0 else 'thấp'} hơn cùng kỳ {_p1(q_yoy)}."))
    elif q_np is not None and q_np < 0:
        lead.append(f"Riêng {label} lỗ {_ty(-q_np)}.")

    facts = []
    q_gm, q_gm_prev = _pct(b.get(IS, p, "IS_GROSS_PROFIT"), b.get(IS, p, *REVENUE)), _pct(b.get(IS, prev, "IS_GROSS_PROFIT"), b.get(IS, prev, *REVENUE))
    if q_gm is not None:
        facts.append({"key": "margin", "value": f"{vn_num(q_gm)}%", "lesson": "2-2",
                      "text": f"Biên lợi nhuận gộp {label}" + (f", cùng kỳ là {vn_num(q_gm_prev)}%." if q_gm_prev is not None else ".")})
    cfo, cfo_prev = quality["cfo"], ctx.flow(CF, prev, CFO)
    cfo_yoy = _growth(cfo, cfo_prev)
    if cfo is not None and cfo_yoy is not None:
        facts.append({"key": "cash", "value": f"{'+' if cfo_yoy > 0 else ''}{vn_num(cfo_yoy, 1)}%", "lesson": "4-2",
                      "text": "Tiền thu từ kinh doanh 12 tháng so với năm trước."})
    elif cfo is not None:
        facts.append({"key": "cash", "value": f"{vn_num(cfo / 1e9, 1)} tỷ", "lesson": "4-2", "text": "Tiền từ kinh doanh 12 tháng."})
    days, days_prev = quality["receivable_days"], quality["receivable_days_year_ago"]
    if days is not None:
        facts.append({"key": "receivables", "value": f"{vn_int(days)} ngày", "lesson": "3-2",
                      "text": "Để thu được tiền bán hàng" + (f", năm trước là {vn_int(days_prev)} ngày." if days_prev is not None else ".")})
    return {"title": headline(_growth(rev, rev_prev), _growth(np_, np_prev), np_, np_prev) or f"Số liệu 12 tháng đến {label}",
            "lead": " ".join(lead), "facts": facts}


def build_brief(report: Report | None, view: dict[str, Any]) -> dict[str, Any] | None:
    """Bản đọc nhanh của báo cáo quý; None khi chưa có báo cáo, mẫu chưa hỗ trợ hoặc chế độ năm."""
    if report is None or not view.get("supported") or view.get("mode") != "quarter" or not view.get("periods"):
        return None
    ctx = _Ctx(_Book(report.items), False)
    last = view["periods"][-1]
    p, label = last["period"], last["label"]
    prev = ctx.year_ago(p)
    quality = _quality(ctx, p, prev)
    return {"period": p, "label": label, "story": _story(ctx, p, prev, label, quality), "dupont": _dupont(ctx, p, prev), "quality": quality}
