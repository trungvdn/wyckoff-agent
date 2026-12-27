"""Cân tỷ trọng ở tab Danh mục (#85, docs/paper-trading.md#cân-tỷ-trọng): đổi tỷ trọng người dùng muốn giữ thành lệnh lô 100.

Hàm thuần. Tỷ trọng do người dùng tự đặt; hệ thống không gợi ý tỷ trọng, không tự đặt lệnh: từng lệnh mở ở phiếu Đặt lệnh để
người dùng xem lại và xác nhận. Tiền là số nguyên đồng, giá là nghìn đồng, tỷ trọng tính trên tổng tài sản trước nợ
(cùng mẫu số với dải tỷ trọng). Dữ liệu riêng, không gửi LLM.
"""
from __future__ import annotations

from typing import Any, Callable

from wyckoff.dnse_trading import to_vnd
from wyckoff.indicators.ticks import round_to_tick
from wyckoff.paper.rules import buy_cost_vnd, ratio_pct, round_lot, sell_proceeds_vnd
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Order


def order_price(price: float, side: str, exchange: str | None) -> float:
    """Giá điền sẵn vào phiếu: giá hiện tại đưa về bước giá của sàn, mua làm tròn lên, bán làm tròn xuống."""
    try:
        return round_to_tick(price, exchange, "up" if side == "buy" else "down") if exchange else price
    except ValueError:      # sàn lạ
        return price


def waiting(orders: list[Order]) -> dict[str, int]:
    """Số cổ phiếu ròng (mua dương, bán âm) đang nằm trong lệnh chờ khớp, theo mã."""
    out: dict[str, int] = {}
    for o in orders:
        left = o.remaining
        out[o.symbol] = out.get(o.symbol, 0) + (left if o.side == "buy" else -left)
    return out


def waiting_sales(orders: list[Order], cfg: PaperConfig) -> tuple[int, int]:
    """(tiền về sau phí thuế, phí và thuế) dự kiến của các lệnh bán đang chờ, theo giá đặt (MTL đã chuyển
    thành LO thì theo giá LO); MTL chưa khớp, ATO, ATC theo giá tham chiếu."""
    net = cost = 0
    for o in orders:
        if o.side == "sell":
            value, fee, tax = sell_proceeds_vnd(o.limit if o.limit is not None else o.ref_price, o.remaining, cfg)
            net, cost = net + value - fee - tax, cost + fee + tax
    return net, cost


def _row(p: dict[str, Any], target: float | None, gross: int, wait: int, exchange: str | None,
         cfg: PaperConfig) -> dict[str, Any]:
    """Lệnh cần đặt cho một mã. `status`: `none` chưa đặt mục tiêu, `small` chênh chưa đủ một lô, `not_arrived` cần bán nhưng
    cổ phiếu chưa về hoặc đang nằm trong lệnh bán, `no_price` thiếu giá, `order` có lệnh. `limited`: chỉ bán được một phần."""
    price, qty = p["price"], p["quantity"] + wait
    row: dict[str, Any] = {"symbol": p["symbol"], "current_pct": ratio_pct(p["market_value"], gross), "target_pct": target,
                           "waiting": wait, "side": None, "quantity": 0, "price": None, "value": 0, "cost": 0, "status": "none",
                           "limited": False, "after_qty": qty}
    if target is None:
        return row
    if price is None:
        return {**row, "status": "no_price"}
    diff = round(gross * target / 100) - to_vnd(price) * qty
    side = "buy" if diff > 0 else "sell"
    at = order_price(price, side, exchange)
    want = round_lot(abs(diff) // to_vnd(at))
    if not want:
        return {**row, "status": "small"}
    n = want if side == "buy" else min(want, round_lot(p["available"]))
    if not n:
        return {**row, "status": "not_arrived"}
    if side == "buy":
        value, cost = buy_cost_vnd(at, n, cfg)
    else:
        value, fee, tax = sell_proceeds_vnd(at, n, cfg)
        cost = fee + tax
    return {**row, "side": side, "quantity": n, "price": at, "value": value, "cost": cost, "status": "order",
            "limited": n < want, "after_qty": qty + (n if side == "buy" else -n)}


def plan(summary: dict[str, Any], targets: dict[str, float], orders: list[Order], cfg: PaperConfig,
         exchange_of: Callable[[str], str | None] = lambda _: None) -> dict[str, Any]:
    """Phương án đưa danh mục về tỷ trọng `targets` (% theo mã, mã không có trong đó thì giữ nguyên). Lệnh đang chờ khớp tính như
    đã khớp để không đặt trùng. Tiền bán trả dư nợ Margin trước (`repay_vnd`, như `margin.repay_plan` lúc khớp), phần còn lại mới
    dùng để mua. `wait_sell`: lệnh mua cần tiền từ lệnh bán nên phải chờ lệnh bán khớp trước."""
    gross = summary["total"] + summary["debt"]
    wait = waiting(orders)
    held = sorted((p for p in summary["positions"] if p["quantity"]), key=lambda p: -p["market_value"])
    rows = [_row(p, targets.get(p["symbol"]), gross, wait.get(p["symbol"], 0), exchange_of(p["symbol"]), cfg) for p in held]
    buys, sells = ([r for r in rows if r["side"] == s] for s in ("buy", "sell"))
    buy, sell = sum(r["value"] for r in buys), sum(r["value"] for r in sells)
    cost = sum(r["cost"] for r in rows)
    need = buy + sum(r["cost"] for r in buys)
    came, came_cost = waiting_sales(orders, cfg)
    income = came + sell - sum(r["cost"] for r in sells)
    repay = min(summary["debt"], income)
    cash = summary["available_cash"] + income - repay - need
    after = gross - cost - came_cost - repay
    price = {p["symbol"]: p["price"] for p in held}
    for r in rows:
        px = price[r["symbol"]]
        r["after_pct"] = ratio_pct(to_vnd(px) * r.pop("after_qty"), after) if px is not None else r["current_pct"]
    # Tổng mục tiêu trên 100% (chừa sai số làm tròn của từng mã): không thực hiện được dù làm tròn lô vẫn đủ tiền
    target_sum = round(sum(r["target_pct"] if r["target_pct"] is not None else r["current_pct"] or 0 for r in rows), 2)
    return {"rows": rows, "buy_vnd": buy, "sell_vnd": sell, "cost_vnd": cost, "repay_vnd": repay, "cash_after": cash,
            "cash_now": summary["available_cash"], "waiting_sell_vnd": came, "over": target_sum > 100.05,
            "cash_after_pct": ratio_pct(cash, after), "orders": len(buys) + len(sells),
            "target_sum": target_sum,
            "ok": cash >= 0, "wait_sell": cash >= 0 and need > summary["available_cash"]}
