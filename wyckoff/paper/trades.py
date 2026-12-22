"""Tab Lịch sử của Đầu tư giả lập (#85): thương vụ từ lúc mua tới lúc bán (docs/paper-trading.md#lịch-sử).

Một thương vụ là một lệnh mua đã khớp, phần bán khớp vào lệnh mua cũ nhất trước (FIFO, `reasons.closed_lots`). Tổng lãi lỗ
đã chốt của kỳ tính theo giá vốn bình quân (`Balance.sold`) để khớp tab Tài sản; chênh lệch giữa hai cách trả ở `fifo_gap`.
Đường đi của giá theo giá đóng cửa trong `cache/`; mã có điều chỉnh quyền trong lúc giữ, hoặc giá khớp nằm ngoài giá cao
thấp của phiên trong cache (giá cũ đã bị điều chỉnh), thì không có đường đi vì so với giá mua sẽ sai.

Mọi hàm ở đây là hàm thuần (không đọc database, không gọi mạng); route ở `wyckoff/web/paper_routes.py` nạp dữ liệu.
Dữ liệu riêng của người dùng: không gửi LLM. Chỉ mô tả giao dịch đã qua, không xếp hạng hay gợi ý mua bán.
"""
from __future__ import annotations

from collections.abc import Callable, Iterable
from datetime import date
from typing import Any

from wyckoff.paper.assets import period_start
from wyckoff.paper.calendar import is_trading_day
from wyckoff.paper.reasons import BUY_TAGS, MIN_CLOSED, NO_TAG, ClosedLot, closed_lots, tag_label
from wyckoff.paper.rules import ratio_pct
from wyckoff.paper.store import FillRow

Bars = Callable[[str], list[dict[str, Any]]]      # nến ngày của view model: t, h, l, c
PERIODS = ("1m", "3m", "quarter", "all")
HOLD_BUCKETS = ((7, "Tới 7 phiên"), (14, "8–14 phiên"), (21, "15–21 phiên"), (None, "Trên 21 phiên"))
BEFORE, AFTER = 15, 10      # số phiên vẽ thêm trước lúc mua, sau lúc bán ở ngăn chi tiết
ADJUSTED = "adjusted"       # path_note: giá cũ đã điều chỉnh
NO_PRICE = "no_price"       # path_note: chưa có giá của phiên mua


def _mean(xs: list[float]) -> float | None:
    return sum(xs) / len(xs) if xs else None


def _r2(x: float | None) -> float | None:
    return None if x is None else round(x, 2)


def _sessions_between(a: str, b: str, holidays: Iterable[date]) -> int:
    hs = frozenset(holidays)
    lo, hi = date.fromisoformat(a).toordinal(), date.fromisoformat(b).toordinal()
    return sum(is_trading_day(date.fromordinal(n), hs) for n in range(lo + 1, hi + 1))


def _series(bars: Bars, symbol: str) -> list[dict[str, Any]]:
    try:
        return [b for b in bars(symbol) if b.get("c") is not None]
    except Exception:  # noqa: BLE001 - mã mất dữ liệu giá: thương vụ vẫn hiện, chỉ không có đường đi
        return []


def _adjusted(fills: list[FillRow], by_day: dict[str, dict[str, Any]]) -> bool:
    """Có lần khớp nằm ngoài giá cao thấp của phiên trong cache (chừa 0,5% cho làm tròn bước giá)."""
    for f in fills:
        b = by_day.get(f.session_date)
        if b is not None and b.get("h") is not None and b.get("l") is not None \
                and not b["l"] * 0.995 <= f.price <= b["h"] * 1.005:
            return True
    return False


def build_trades(fills: list[FillRow], rights: list[dict[str, Any]], tags: dict[int, str | None], bars: Bars, *,
                 today: date, holidays: Iterable[date] = (), notes: dict[int, str] | None = None) -> list[dict[str, Any]]:
    """Mọi thương vụ của tài khoản, mua trước đứng trước. Tiền bằng đồng, giá bằng nghìn đồng, `path` là % so với giá vốn
    của lệnh mua sau từng phiên giữ (phiên mua là phần tử đầu, phần tử cuối là % đã chốt khi đã bán)."""
    _, closed = closed_lots(fills, rights)
    buys: dict[int, list[FillRow]] = {}
    for f in fills:
        if f.side == "buy":
            buys.setdefault(f.order_id, []).append(f)
    series = {s: _series(bars, s) for s in {f.symbol for f in fills}}
    by_day = {s: {str(b["t"])[:10]: b for b in rows} for s, rows in series.items()}
    out = []
    for oid, mine in sorted(buys.items(), key=lambda kv: kv[1][0].id):
        out.append(_trade(oid, mine, closed.get(oid), rights, tags, series[mine[0].symbol], by_day[mine[0].symbol],
                          today, holidays, (notes or {}).get(oid)))
    return out


def _trade(oid: int, mine: list[FillRow], lot: ClosedLot | None, rights: list[dict[str, Any]], tags: dict[int, str | None],
           series: list[dict[str, Any]], by_day: dict[str, dict[str, Any]], today: date, holidays: Iterable[date],
           note: str | None) -> dict[str, Any]:
    first = mine[0]
    qty, value, fee = sum(f.quantity for f in mine), sum(f.value for f in mine), sum(f.fee for f in mine)
    sold = sum(p.quantity for p in lot.parts) if lot else 0
    sells = [{"date": p.fill.session_date, "at": p.fill.filled_at, "price": p.fill.price, "quantity": p.quantity,
              "value": round(p.fill.value * p.quantity / p.fill.quantity),
              "fee": round(p.fill.fee * p.quantity / p.fill.quantity),
              "tax": round(p.fill.tax * p.quantity / p.fill.quantity),
              "realized": round(p.realized_vnd), "reason": tag_label("sell", tags.get(p.fill.order_id))} for p in (lot.parts if lot else [])]
    status = "open" if not sold else "closed" if sold == qty else "partial"
    end = lot.sold if lot else today.isoformat()
    has_rights = any(r["symbol"] == first.symbol and first.session_date < r["ex_day"] <= end for r in rights)
    path, path_note = _path(mine, lot, series, by_day, has_rights)
    pct = lot.pct if lot else None
    row: dict[str, Any] = {
        "id": oid, "symbol": first.symbol, "status": status, "quantity": qty, "sold_quantity": sold,
        "buy_date": first.session_date, "buy_at": first.filled_at, "buy_price": round(value / qty / 1000, 2),
        "buy_value": value, "buy_fee": fee,
        "sell_date": lot.sold if lot else None,
        "sell_price": round(sum(s["value"] for s in sells) / sold / 1000, 2) if sold else None,
        "held": _held(first.session_date, end, by_day, holidays),
        "realized_vnd": round(lot.realized_vnd) if lot else None, "realized_pct": pct,
        "cost_vnd": round(lot.cost_vnd) if lot else value + fee,
        "open_pct": path[-1] if path and not lot else None,
        "path": path, "path_note": path_note,
        "high_pct": max(path) if path else None, "low_pct": min(path) if path else None,
        "reason": tag_label("buy", tags.get(oid)), "sells": sells, "money": None, "note": note,
    }
    if lot:
        row["money"] = _money(row, qty, sold, has_rights)
    return row


def _held(start: str, end: str, by_day: dict[str, dict[str, Any]], holidays: Iterable[date]) -> int:
    """Số phiên giữ: đếm nến trong cache khi có đủ hai đầu, không thì theo lịch giao dịch."""
    if start in by_day and end in by_day:
        return sum(start < d <= end for d in by_day)
    return _sessions_between(start, end, holidays)


def _path(mine: list[FillRow], lot: ClosedLot | None, series: list[dict[str, Any]], by_day: dict[str, dict[str, Any]],
          has_rights: bool) -> tuple[list[float] | None, str | None]:
    start = mine[0].session_date
    if has_rights or _adjusted([*mine, *(p.fill for p in (lot.parts if lot else []))], by_day):
        return None, ADJUSTED
    if start not in by_day:
        return None, NO_PRICE
    unit = sum(f.value + f.fee for f in mine) / sum(f.quantity for f in mine) / 1000
    days = [(str(b["t"])[:10], float(b["c"])) for b in series]
    path = [round((c / unit - 1) * 100, 2) for d, c in days if d >= start and (lot is None or d <= lot.sold)]
    if lot is not None and lot.pct is not None:
        # Điểm cuối là % đã chốt; phiên bán chưa có nến (vừa bán trong phiên) hoặc bán ngay phiên mua thì thêm một điểm
        if lot.sold in by_day and len(path) > 1:
            path[-1] = lot.pct
        else:
            path.append(lot.pct)
    return path, None


def _money(t: dict[str, Any], qty: int, sold: int, has_rights: bool) -> dict[str, int]:
    """Các khoản của phần đã bán, cộng lại đúng bằng lãi lỗ đã chốt: bán − mua − phí − thuế + bù điều chỉnh quyền."""
    buy = round(t["buy_value"] * sold / qty)
    buy_fee = round(t["buy_fee"] * sold / qty)
    sell, sell_fee, tax = (sum(s[k] for s in t["sells"]) for k in ("value", "fee", "tax"))
    rest = t["realized_vnd"] - (sell - buy - buy_fee - sell_fee - tax)
    if not has_rights:       # chỉ là lệch làm tròn vài đồng khi bán nhiều lần: gộp vào phí mua
        buy_fee, rest = buy_fee - rest, 0
    return {"buy": buy, "buy_fee": buy_fee, "sell": sell, "sell_fee": sell_fee, "tax": tax, "rights": rest}


def sell_rows(fills: list[FillRow], sold: dict[int, tuple[int, int]]) -> list[dict[str, Any]]:
    """Mỗi lần bán: lãi lỗ đã chốt và giá vốn bình quân (`Balance.sold`), phí gồm phần phí mua của số đã bán, thuế."""
    held: dict[str, int] = {}
    pool: dict[str, int] = {}
    out = []
    for f in sorted(fills, key=lambda x: (x.session_date, x.id)):
        if f.side == "buy":
            held[f.symbol] = held.get(f.symbol, 0) + f.quantity
            pool[f.symbol] = pool.get(f.symbol, 0) + f.fee
            continue
        n = held.get(f.symbol, 0)
        part = round(pool.get(f.symbol, 0) * f.quantity / n) if n else 0
        pool[f.symbol] = pool.get(f.symbol, 0) - part
        held[f.symbol] = n - f.quantity
        realized, cost = sold.get(f.id, (0, 0))
        out.append({"date": f.session_date, "symbol": f.symbol, "realized": realized, "cost": cost, "fee": part + f.fee,
                    "tax": f.tax})
    return out


def _side(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Bình quân của một nhóm (có lãi hoặc lỗ); nhóm trống thì các số là None."""
    vnd = [t["realized_vnd"] for t in rows]
    with_path = [t for t in rows if t["path"]]
    return {"count": len(rows), "avg_vnd": round(_mean(vnd)) if vnd else None,
            "avg_pct": _r2(_mean([t["realized_pct"] for t in rows if t["realized_pct"] is not None])),
            "max_vnd": max(vnd, key=abs) if vnd else None,
            "avg_held": _r2(_mean([t["held"] for t in rows])),
            "avg_high_pct": _r2(_mean([t["high_pct"] for t in with_path])),
            "avg_low_pct": _r2(_mean([t["low_pct"] for t in with_path]))}


def _groups(rows: list[dict[str, Any]], key: Callable[[dict[str, Any]], str], order: list[str]) -> list[dict[str, Any]]:
    out = []
    for label in order:
        g = [t for t in rows if key(t) == label]
        if g:
            total = sum(t["realized_vnd"] for t in g)
            out.append({"label": label, "count": len(g), "wins": sum(t["realized_vnd"] > 0 for t in g),
                        "realized_vnd": total, "realized_pct": ratio_pct(total, sum(t["cost_vnd"] for t in g))})
    return out


def _bucket(held: int) -> str:
    return next(label for top, label in HOLD_BUCKETS if top is None or held <= top)


def review(*, trades: list[dict[str, Any]], fills: list[FillRow], sold: dict[int, tuple[int, int]], period: str,
           symbol: str | None, opened: date, today: date) -> dict[str, Any]:
    """Số liệu của trang theo kỳ và mã. Thương vụ thuộc kỳ theo phiên bán gần nhất; thương vụ đang giữ luôn có mặt."""
    start = max(period_start(period, today, opened), opened)
    first = start.isoformat()

    def match(s: str) -> bool:
        return symbol is None or s == symbol

    sells = [s for s in sell_rows(fills, sold) if match(s["symbol"]) and s["date"] >= first]
    total, cost = sum(s["realized"] for s in sells), sum(s["cost"] for s in sells)
    fee, tax = sum(s["fee"] for s in sells), sum(s["tax"] for s in sells)
    done = sorted((t for t in trades if t["sell_date"] and match(t["symbol"]) and t["sell_date"] >= first),
                  key=lambda t: (t["sell_date"], t["id"]))
    in_period = {t["id"] for t in done}
    still = [t for t in trades if t["status"] != "closed" and t["id"] not in in_period and match(t["symbol"])]
    # Thương vụ bán nhiều lần: phần bán trước kỳ vẫn nằm trong lãi lỗ của thương vụ nhưng không nằm trong tổng của kỳ
    earlier = sum(s["realized"] for t in done for s in t["sells"] if s["date"] < first)
    gap = sum(s["realized"] for t in trades if match(t["symbol"]) for s in t["sells"] if s["date"] >= first) - total
    wins, losses = [t for t in done if t["realized_vnd"] > 0], [t for t in done if t["realized_vnd"] <= 0]
    win, loss = _side(wins), _side(losses)
    payoff = breakeven = None
    if wins and losses and loss["avg_vnd"]:
        payoff = round(win["avg_vnd"] / -loss["avg_vnd"], 2)
        breakeven = round(-loss["avg_vnd"] / (win["avg_vnd"] - loss["avg_vnd"]) * 100, 1)
    cumulative, run = [], 0
    for day in sorted({s["date"] for s in sells}):
        change = sum(s["realized"] for s in sells if s["date"] == day)
        run += change
        cumulative.append({"date": day, "change": change, "total": run,
                           "symbols": sorted({s["symbol"] for s in sells if s["date"] == day})})
    labels = [*BUY_TAGS.values(), tag_label("buy", NO_TAG)]
    return {"period": period, "symbol": symbol, "from": first, "to": today.isoformat(),
            "symbols": sorted({f.symbol for f in fills}), "traded": bool(fills),
            "total": {"realized_vnd": total, "realized_pct": ratio_pct(total, cost), "gross_vnd": total + fee + tax,
                      "fee_vnd": fee, "tax_vnd": tax, "sells": len(sells)},
            # Cùng các lần bán của kỳ: tính theo FIFO trừ theo giá vốn bình quân; bỏ qua lệch làm tròn
            "fifo_gap": gap if abs(gap) > max(10, 2 * len(sells)) else 0, "earlier_vnd": earlier,
            "stats": {"count": len(done), "min_closed": MIN_CLOSED, "win": win, "loss": loss, "payoff": payoff,
                      "breakeven_win_pct": breakeven, "win_pct": ratio_pct(len(wins), len(done)) if done else None},
            "cumulative": cumulative, "trades": [*reversed(still), *reversed(done)],
            "by_reason": _groups(done, lambda t: t["reason"], labels),
            "by_hold": _groups(done, lambda t: _bucket(t["held"]), [b[1] for b in HOLD_BUCKETS])}


def trade_detail(t: dict[str, Any], bars: Bars) -> dict[str, Any]:
    """Một thương vụ kèm giá đóng cửa từ 15 phiên trước lúc mua tới 10 phiên sau lúc bán. `after`: giá cuối cửa sổ đó so
    với giá bán lần cuối. Thương vụ không có đường đi (giá đã điều chỉnh) thì không có giá để vẽ."""
    out = {**t, "prices": [], "unit_cost": round((t["buy_value"] + t["buy_fee"]) / t["quantity"] / 1000, 4), "after": None}
    if not t["path"]:
        return out
    days = [(str(b["t"])[:10], float(b["c"])) for b in _series(bars, t["symbol"])]
    i = next(k for k, (d, _) in enumerate(days) if d == t["buy_date"])
    end = t["sell_date"]
    j = len(days) - 1 if end is None else max(k for k, (d, _) in enumerate(days) if d <= end)
    out["prices"] = [{"date": d, "close": c} for d, c in days[max(0, i - BEFORE):j + 1 + (AFTER if end else 0)]]
    later = days[j + 1:j + 1 + AFTER] if end else []
    if later:
        out["after"] = {"sessions": len(later), "pct": round((later[-1][1] / t["sells"][-1]["price"] - 1) * 100, 2)}
    return out


def statement(ledger: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Sổ cái tiền dạng sao kê, mới nhất trước: tiền mua hoặc bán gộp phí, thuế của cùng lần khớp thành một dòng, kèm số dư
    sau dòng đó. Lãi vay Margin ghi mỗi ngày một khoản: các ngày liền nhau trong cùng tháng gộp thành một dòng (`since` là ngày
    đầu, `days` là số ngày). Khoản khác (vốn, quyền, giải ngân, trả nợ) giữ từng dòng."""
    out: list[dict[str, Any]] = []
    by_fill: dict[int, dict[str, Any]] = {}
    for r in ledger:
        kind, fid = r["kind"], r["fill_id"]
        if kind in ("fee", "tax") and fid in by_fill:
            by_fill[fid]["amount"] += r["amount"]
            by_fill[fid]["costs"] -= r["amount"]
            continue
        last = out[-1] if out else None
        if kind == "margin_interest" and last is not None and last["kind"] == kind and last["at"][:7] == r["at"][:7]:
            last.update(at=r["at"], amount=last["amount"] + r["amount"], days=last["days"] + 1)
            continue
        row = {**{k: r[k] for k in ("at", "kind", "amount", "symbol", "quantity", "price", "margin_symbol")}, "costs": 0,
               "since": r["at"], "days": 1}
        out.append(row)
        if kind in ("buy", "sell") and fid is not None:
            by_fill[fid] = row
    balance = 0
    for row in out:
        balance += row["amount"]
        row["balance"] = balance
    return out[::-1]
