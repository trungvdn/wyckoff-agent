"""Định giá ngược ở trang Phân tích cơ bản (docs/financials.md#định-giá-ngược): giá hôm nay đòi hỏi lợi nhuận tăng bao nhiêu?

Người dùng tự chọn mức lãi mong muốn mỗi năm `r`, P/E khi bán `m`, số năm `n`; code giải tốc độ tăng lợi nhuận `g`:

    giá × (1 + r)^n = EPS × (1 + g)^n × m      ->      g = (1 + r) × (P/E hiện tại / m)^(1/n) − 1

Không có giá mục tiêu, vùng mua hay nhãn đắt rẻ: chỉ là phép tính ngược từ giá, giống nhau cho mọi người. Chưa tính cổ tức,
phát hành thêm, thuế, phí. API trả cả lưới giả định trong một lần để kéo thanh trượt không phải gọi lại.
"""
from __future__ import annotations

import math
from typing import Any

RETURNS = tuple(range(6, 25))            # mức lãi mong muốn mỗi năm, %
YEARS = (3, 5, 10)
TABLE_RETURNS = (8, 10, 12, 15, 18, 20)
TABLE_PE_STEPS = (0.6, 0.8, 1.0, 1.25, 1.5)
DEFAULTS = {"ret": 12, "years": 5}
PE_MIN, PE_MAX = 4.0, 120.0


def implied_growth(price_vnd: float, eps: float, ret_pct: float, exit_pe: float, years: int) -> float:
    """% lợi nhuận phải tăng mỗi năm, 1 chữ số thập phân. (85200, 6538, 20, 10, 5) -> 26.5"""
    return round(((1 + ret_pct / 100) * (price_vnd / eps / exit_pe) ** (1 / years) - 1) * 100, 1) + 0.0


def pe_grid(pe: float) -> list[float]:
    """Các mức P/E khi bán quanh P/E hiện tại: từ khoảng một phần ba tới gấp đôi, bước 0,5 khi P/E thấp, bước 1 hoặc hơn khi cao."""
    pe = min(max(pe, PE_MIN), PE_MAX)
    step = 0.5 if pe <= 20 else 1.0 if pe <= 50 else 2.0
    lo, hi = max(PE_MIN, math.floor(pe / 3)), math.ceil(pe * 2)
    return [round(lo + i * step, 1) for i in range(int((hi - lo) / step) + 1)]


def _near(grid: list[float], x: float) -> float:
    return min(grid, key=lambda g: abs(g - x))


def growth_view(price_k: float | None, eps: float | None, eps_period: str | None, as_of: str | None, view: dict[str, Any]) -> dict[str, Any]:
    """JSON cho `/api/stocks/{mã}/implied-growth`. `view`: `financial_view` theo quý, lấy tốc độ lợi nhuận đã đạt."""
    if price_k is None or price_k <= 0 or eps is None:
        return {"available": False, "reason": "missing"}
    if eps <= 0:
        return {"available": False, "reason": "loss"}
    price = round(price_k * 1000)
    pe = price / eps
    pes = pe_grid(pe)
    grid = {str(n): [[implied_growth(price, eps, r, m, n) for m in pes] for r in RETURNS] for n in YEARS}
    past = (view.get("overview") or {}).get("profit_ttm_yoy")
    return {"available": True, "price": price_k, "as_of": as_of, "eps_ttm": round(eps), "eps_period": eps_period, "pe": round(pe, 2),
            "past_growth": round(past, 1) if past is not None else None, "returns": list(RETURNS), "pes": pes, "years": list(YEARS), "grid": grid,
            "defaults": {**DEFAULTS, "pe": _near(pes, pe)}, "table_returns": list(TABLE_RETURNS),
            "table_pes": sorted({_near(pes, pe * k) for k in TABLE_PE_STEPS})}
