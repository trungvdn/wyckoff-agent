"""Ảnh hưởng của một lệnh lên tài khoản giả lập trước khi đặt (docs/paper-trading.md#ảnh-hưởng-của-lệnh).

Phiếu lệnh hiện "trước → sau": tỷ trọng, tiền khả dụng, giá vốn, giá hòa vốn, lãi lỗ dự kiến ở mức Chốt lỗ / Chốt lãi định
đặt kèm. Chỉ là ước tính như thể lệnh khớp hết ở giá tính tiền (LO: giá đặt; mua MTL, ATO, ATC: giá trần; bán MTL, ATO,
ATC: tham chiếu), không đổi cách kiểm tra hay khớp lệnh. Tiền là số nguyên đồng, giá là nghìn đồng.
"""
from __future__ import annotations

from typing import Any

from wyckoff.dnse_trading import to_vnd
from wyckoff.indicators.ticks import round_to_tick
from wyckoff.paper.exits import trigger_mode
from wyckoff.paper.rules import buy_cost_vnd, ratio_pct, sell_proceeds_vnd
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Balance

EMA_PERIODS = (20, 50)      # hai đường trung bình trên biểu đồ của trang Đặt lệnh


def breakeven_k(cost_vnd: int, qty: int, exchange: str, cfg: PaperConfig) -> float | None:
    """Giá hợp lệ thấp nhất mà bán hết `qty` cổ phiếu thu về (sau phí, thuế bán) không ít hơn giá vốn `cost_vnd`."""
    if qty <= 0 or cost_vnd <= 0:
        return None
    price = round_to_tick(cost_vnd / qty / 1000, exchange, "up")
    for _ in range(200):      # phí và thuế khoảng 0,25%: vài bước giá là tới
        value, fee, tax = sell_proceeds_vnd(price, qty, cfg)
        if value - fee - tax >= cost_vnd:
            return price
        price = round_to_tick(price + 0.001, exchange, "up")
    return None


def exit_at(kind: str, pct: float, cost_vnd: int, qty: int, exchange: str, nav_vnd: int, cfg: PaperConfig) -> dict[str, Any]:
    """Quy tắc `loss_pct` / `profit_pct` trên cả vị thế sau lệnh mua: mức kích hoạt theo bước giá (cùng `trigger_mode` với tab
    Quy tắc bán) và lãi lỗ sau phí, thuế nếu bán hết ở mức đó."""
    sign = -1 if kind == "loss_pct" else 1
    trigger = round_to_tick(cost_vnd / qty / 1000 * (1 + sign * pct / 100), exchange, trigger_mode(kind))
    value, fee, tax = sell_proceeds_vnd(trigger, qty, cfg)
    pnl = value - fee - tax - cost_vnd
    return {"pct": pct, "trigger": trigger, "pnl_vnd": pnl, "nav_pct": ratio_pct(pnl, nav_vnd)}


def order_impact(bal: Balance, *, nav_vnd: int, symbol: str, side: str, price_k: float, mark_k: float | None, quantity: int,
                 lock_vnd: int, exchange: str, cfg: PaperConfig, loss_pct: float | None = None,
                 profit_pct: float | None = None) -> dict[str, Any]:
    """`nav_vnd`: tổng tài sản đang hiện ở đầu trang; `mark_k`: giá thị trường của mã (tỷ trọng tính theo giá này, thiếu thì
    theo giá đặt). `lock_vnd`: tiền mặt lệnh mua sẽ phong tỏa (đã trừ phần vay Margin)."""
    pos = bal.positions.get(symbol)
    qty0, cost0 = (pos.quantity, pos.cost_vnd) if pos else (0, 0)
    mark = to_vnd(mark_k if mark_k else price_k)
    out: dict[str, Any] = {"price": price_k, "nav_vnd": nav_vnd, "cash_before": bal.available_cash,
                           "available_before": pos.available if pos else 0,
                           "weight_before": ratio_pct(qty0 * mark, nav_vnd), "avg_cost_before": pos.avg_cost_k if pos else None,
                           "breakeven": None, "realized_vnd": None, "realized_pct": None, "loss": None, "profit": None}
    if side == "buy":
        value, fee = buy_cost_vnd(price_k, quantity, cfg)
        qty, cost = qty0 + quantity, cost0 + value + fee
        out.update(cash_after=max(0, bal.available_cash - lock_vnd), available_after=out["available_before"],
                   breakeven=breakeven_k(cost, qty, exchange, cfg))
        if loss_pct:
            out["loss"] = exit_at("loss_pct", loss_pct, cost, qty, exchange, nav_vnd, cfg)
        if profit_pct:
            out["profit"] = exit_at("profit_pct", profit_pct, cost, qty, exchange, nav_vnd, cfg)
    else:
        sold = min(quantity, qty0)
        value, fee, tax = sell_proceeds_vnd(price_k, sold, cfg)
        gone = round(cost0 * sold / qty0) if qty0 else 0
        qty, cost = qty0 - sold, cost0 - gone
        net = value - fee - tax
        # Tiền bán trả nợ Margin trước khi thành tiền khả dụng: nợ của mã này rồi các khoản nợ khác (`margin.repay_plan`)
        repay = min(net, bal.debt)
        out.update(cash_after=max(0, bal.free_cash + net - repay), available_after=max(0, out["available_before"] - quantity))
        if sold:
            out.update(realized_vnd=net - gone, realized_pct=ratio_pct(net - gone, gone))
    out.update(weight_after=ratio_pct(qty * mark, nav_vnd), avg_cost_after=round(cost / qty / 1000, 4) if qty else None)
    return out


def ema_values(closes: list[float], period: int) -> list[float | None]:
    """EMA theo giá đóng cửa, cùng công thức `ewm(span, adjust=False, min_periods)` của `wyckoff/indicators/core.py`: `period - 1`
    phiên đầu để trống. Giá trị tại phiên `i` chỉ dùng đóng cửa tới `i`."""
    out: list[float | None] = []
    k, e = 2 / (period + 1), None
    for i, c in enumerate(closes):
        e = c if e is None else c * k + e * (1 - k)
        out.append(round(e, 4) if i >= period - 1 else None)
    return out
