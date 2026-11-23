"""Route `/api/paper*` của Đầu tư giả lập (#85 bước 5, docs/paper-trading.md, bảng API ở docs/handoff-dashboard.md).

Mọi người dùng đã đăng nhập, không phân gói. Tài khoản ảo, lệnh, danh mục là dữ liệu riêng (`PaperStore.for_user`):
không gửi LLM, không vào tin cảnh báo. Đặt, hủy lệnh là thao tác trong app; đặt lại vốn cần `{confirm: true}`.
Mọi con số tính ở server; giao diện chỉ hiển thị.
"""
from __future__ import annotations

from dataclasses import asdict
from datetime import date, datetime
from typing import Any, Callable, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.paper.quotes import CloseSource, Quote, QuoteError, SecdefSource, quote
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Balance, Order, OrderNotFound, OrderRejected, PaperStore

CHART_BARS = 260          # khoảng 1 năm phiên
MAX_QTY = 10_000_000


class PaperOrderBody(BaseModel):
    symbol: str = Field(min_length=1, max_length=10)
    side: Literal["buy", "sell"]
    kind: Literal["LO", "ATO", "ATC"] = "LO"
    price: float | None = Field(default=None, gt=0, lt=10_000)      # nghìn đồng; ATO, ATC để trống
    quantity: int = Field(gt=0, le=MAX_QTY)


class PaperConfirm(BaseModel):
    confirm: Literal[True]


def _quote_dict(q: Quote) -> dict[str, Any]:
    return {"symbol": q.symbol, "exchange": q.exchange, "session_day": q.session_day.isoformat(),
            "not_before": q.not_before.isoformat(timespec="minutes"), "ref": q.ref_k, "floor": q.floor_k,
            "ceiling": q.ceiling_k, "ref_source": q.ref_source, "last_close": q.last_close_k,
            "last_date": q.last_date.isoformat() if q.last_date else None, "kinds": list(q.kinds)}


def _order_dict(o: Order) -> dict[str, Any]:
    return {**asdict(o), "remaining": o.remaining}


def summary(bal: Balance, capital: int, closes: Callable[[str], float | None]) -> dict[str, Any]:
    """Thẻ tài sản và danh mục. Giá trị cổ phiếu theo đóng cửa gần nhất trong cache; thiếu giá thì tính theo giá vốn."""
    rows, stock_value = [], 0
    for sym in sorted(bal.positions):
        p = bal.positions[sym]
        close = closes(sym) if p.quantity else None
        value = round(p.quantity * close * 1000) if close is not None else p.cost_vnd
        stock_value += value if p.quantity else 0
        rows.append({"symbol": sym, "quantity": p.quantity, "available": p.available, "pending": p.pending,
                     "locked": p.locked, "avg_cost": p.avg_cost_k, "cost_vnd": p.cost_vnd, "close": close,
                     "market_value": value if p.quantity else 0,
                     "unrealized_vnd": (value - p.cost_vnd) if p.quantity and close is not None else None,
                     "realized_vnd": p.realized_vnd})
    total = bal.cash + stock_value
    return {"capital": capital, "cash": bal.cash, "locked": bal.locked, "pending_cash": bal.pending_cash,
            "available_cash": bal.available_cash, "stock_value": stock_value, "total": total,
            "pnl_vnd": total - capital, "pnl_pct": round((total - capital) / capital * 100, 2) if capital else None,
            "positions": rows}


def paper_router(*, my_store: Callable[[], PaperStore], cfg: PaperConfig, clock: Callable[[], datetime],
                 holidays: frozenset[date], bars: Callable[[str], list[dict[str, Any]]],
                 closes: CloseSource, secdef: Callable[[], SecdefSource],
                 throttle: Callable[[str, int, int, str], None], current_user: Callable[[], str],
                 clean_symbol: Callable[[str], str]) -> APIRouter:
    r = APIRouter()

    def last_close(sym: str) -> float | None:
        try:
            rows = closes(sym)
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: tính theo giá vốn
            return None
        return rows[-1][1] if rows else None

    def get_quote(sym: str, kind: str) -> Quote:
        try:
            return quote(sym, kind, clock(), closes=closes, secdef=secdef(), holidays=holidays)
        except QuoteError as exc:
            raise HTTPException(422, str(exc)) from None

    @r.get("/api/paper")
    def paper_overview() -> dict[str, Any]:
        mine, now = my_store(), clock()
        acc = mine.account(now)
        bal = mine.balance(now)
        orders = mine.orders(limit=100)
        today = now.date().isoformat()
        recent = [_order_dict(o) for o in orders if o.status == "pending" or o.placed_at[:10] == today
                  or (o.closed_at or "")[:10] == today]
        return {**summary(bal, acc.capital, last_close), "account": asdict(acc), "resets": mine.resets(),
                "orders": recent, "as_of": now.isoformat(timespec="seconds"),
                "config": {"fee_pct": cfg.fee_pct, "sell_tax_pct": cfg.sell_tax_pct, "liquidity_pct": cfg.liquidity_pct,
                           "max_open_orders": cfg.max_open_orders, "settle_days": cfg.settle_days,
                           "settle_time": cfg.settle_time, "capital_vnd": cfg.capital_vnd}}

    @r.get("/api/paper/quote/{symbol}")
    def paper_quote(symbol: str, kind: Literal["LO", "ATO", "ATC"] = "LO") -> dict[str, Any]:
        return _quote_dict(get_quote(clean_symbol(symbol), kind))

    @r.post("/api/paper/orders/check")
    def paper_check(body: PaperOrderBody) -> dict[str, Any]:
        q = get_quote(clean_symbol(body.symbol), body.kind)
        check = my_store().check(q.symbol, q.exchange, body.side, body.kind, body.price, body.quantity,
                                 ref_k=q.ref_k, now=clock())
        return {"checks": check.checks, "ok": check.ok, "lock_vnd": check.lock_vnd, "lock_shares": check.lock_shares,
                "quote": _quote_dict(q)}

    @r.post("/api/paper/orders", status_code=201)
    def paper_place(body: PaperOrderBody) -> dict[str, Any]:
        throttle(f"paper:{current_user()}", 60, 60, "Đặt lệnh quá nhiều lần, thử lại sau một phút.")
        q = get_quote(clean_symbol(body.symbol), body.kind)
        try:
            o = my_store().place(q.symbol, q.exchange, body.side, body.kind, body.price, body.quantity,
                                 ref_k=q.ref_k, now=clock())
        except OrderRejected as exc:
            raise HTTPException(422, str(exc)) from None
        return _order_dict(o)

    @r.delete("/api/paper/orders/{order_id}")
    def paper_cancel(order_id: int) -> dict[str, Any]:
        try:
            return _order_dict(my_store().cancel(order_id, clock()))
        except OrderNotFound:
            raise HTTPException(404, "Không có lệnh này.") from None
        except ValueError as exc:      # lệnh đã đóng hoặc đã hủy
            raise HTTPException(409, str(exc)) from None

    @r.get("/api/paper/orders")
    def paper_orders(status: Literal["all", "open", "done"] = "all") -> dict[str, Any]:
        orders = my_store().orders(limit=500)
        if status == "open":
            orders = [o for o in orders if o.status == "pending"]
        elif status == "done":
            orders = [o for o in orders if o.status != "pending"]
        return {"orders": [_order_dict(o) for o in orders]}

    @r.get("/api/paper/history")
    def paper_history() -> dict[str, Any]:
        mine, now = my_store(), clock()
        acc = mine.account(now)
        bal = mine.balance(now)
        realized = [{"symbol": s, "realized_vnd": p.realized_vnd} for s, p in sorted(bal.positions.items())
                    if p.realized_vnd]
        return {"account": asdict(acc), "ledger": mine.ledger(), "fills": [asdict(f) for f in mine.fills()],
                "realized": realized, "realized_total": sum(x["realized_vnd"] for x in realized)}

    @r.post("/api/paper/reset")
    def paper_reset(body: PaperConfirm) -> dict[str, Any]:
        mine = my_store()
        acc = mine.reset(clock())
        return {"account": asdict(acc), "resets": mine.resets()}

    @r.get("/api/paper/chart/{symbol}")
    def paper_chart(symbol: str) -> dict[str, Any]:
        sym = clean_symbol(symbol)
        try:
            rows = bars(sym)[-CHART_BARS:]
        except Exception as exc:  # noqa: BLE001 - mã không có dữ liệu
            raise HTTPException(404, f"Chưa có dữ liệu giá của {sym}.") from exc
        mine, now = my_store(), clock()
        bal = mine.balance(now)
        pos = bal.positions.get(sym)
        fills = [{"session_date": f.session_date, "side": f.side, "price": f.price, "quantity": f.quantity,
                  "filled_at": f.filled_at} for f in mine.fills() if f.symbol == sym]
        pending = [{"id": o.id, "side": o.side, "kind": o.kind, "price": o.price}
                   for o in mine.orders(limit=200) if o.symbol == sym and o.status == "pending" and o.price]
        try:
            q: dict[str, Any] | None = _quote_dict(quote(sym, "LO", now, closes=closes, secdef=secdef(),
                                                          holidays=holidays))
        except QuoteError:
            q = None
        return {"symbol": sym, "bars": [{k: b[k] for k in ("t", "o", "h", "l", "c", "v")} for b in rows],
                "fills": fills, "pending": pending, "avg_cost": pos.avg_cost_k if pos else None, "quote": q}

    return r
