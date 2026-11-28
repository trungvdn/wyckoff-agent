"""Tab Tài sản của Đầu tư giả lập (#85): NAV theo phiên, cơ cấu tài sản, nguồn gốc lãi lỗ (docs/paper-trading.md#tài-sản).

Không có bảng NAV theo ngày: NAV cuối phiên `d` được dựng lại từ sổ cái và lệnh khớp, giống cách giải đấu xếp hạng
(`PaperStore.snapshot`): tiền trong sổ cái tới hết ngày `d` + số cổ phiếu khớp tới phiên `d` × giá đóng cửa gần nhất
tới `d` − dư nợ Margin tới hết ngày `d`. Điểm cuối thay bằng tổng tài sản của Tổng quan (`summary`) để hai tab khớp.

Mọi hàm ở đây là hàm thuần (không đọc database, không gọi mạng); route ở `wyckoff/web/paper_routes.py` nạp dữ liệu.
Dữ liệu tài khoản là dữ liệu riêng: không gửi LLM.
"""
from __future__ import annotations

from bisect import bisect_right
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from wyckoff.paper.margin import DEBT_KINDS, INTEREST
from wyckoff.paper.rules import ratio_pct
from wyckoff.paper.store import FillRow

PERIODS = ("7d", "1m", "3m", "quarter", "all")
Closes = list[tuple[date, float]]


@dataclass(frozen=True)
class Point:
    day: date
    nav: int


def period_start(period: str, end: date, opened: date) -> date:
    """Ngày đầu của kỳ (tính cả ngày đó). `quarter`: từ đầu quý của `end`; `all`: từ ngày mở tài khoản."""
    if period == "7d":
        return end - timedelta(days=7)
    if period in ("1m", "3m"):
        months = 1 if period == "1m" else 3
        y, m = end.year, end.month - months
        while m <= 0:
            y, m = y - 1, m + 12
        last = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)).day
        return date(y, m, min(end.day, last))
    if period == "quarter":
        return date(end.year, (end.month - 1) // 3 * 3 + 1, 1)
    return opened


def _price_at(series: Closes, day: date) -> float | None:
    """Giá đóng cửa của phiên gần nhất tới `day` (tính cả `day`)."""
    i = bisect_right(series, (day, float("inf")))
    return series[i - 1][1] if i else None


def nav_series(ledger: list[dict[str, Any]], fills: list[FillRow], sessions: Iterable[date],
               closes: Callable[[str], Closes]) -> list[Point]:
    """NAV cuối từng phiên trong `sessions`. Mã chưa có giá tới ngày đó thì tính theo giá khớp gần nhất."""
    days = sorted(set(sessions))
    if not days:
        return []
    symbols = sorted({f.symbol for f in fills})
    prices: dict[str, Closes] = {}
    for sym in symbols:
        try:
            prices[sym] = sorted(closes(sym))
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: dùng giá khớp
            prices[sym] = []
    cash_rows = sorted((r["at"][:10], int(r["amount"]), r["kind"]) for r in ledger)
    fill_rows = sorted(fills, key=lambda f: (f.session_date, f.id))
    cash = debt = 0
    shares: dict[str, int] = {}
    last_fill: dict[str, float] = {}
    ci = fi = 0
    out = []
    for d in days:
        iso = d.isoformat()
        while ci < len(cash_rows) and cash_rows[ci][0] <= iso:
            _, amount, kind = cash_rows[ci]
            cash += amount
            if kind in DEBT_KINDS:
                debt += amount
            ci += 1
        while fi < len(fill_rows) and fill_rows[fi].session_date <= iso:
            f = fill_rows[fi]
            shares[f.symbol] = shares.get(f.symbol, 0) + (f.quantity if f.side == "buy" else -f.quantity)
            last_fill[f.symbol] = f.price
            fi += 1
        stock = 0
        for sym, qty in shares.items():
            if qty:
                px = _price_at(prices.get(sym, []), d) or last_fill.get(sym, 0.0)
                stock += round(qty * px * 1000)
        out.append(Point(d, cash + stock - max(0, debt)))
    return out


def max_drawdown_pct(navs: list[int]) -> float | None:
    """Mức sụt giảm lớn nhất từ đỉnh trước đó (%, số âm hoặc 0); chưa đủ hai điểm thì None."""
    if len(navs) < 2:
        return None
    peak, worst = navs[0], 0.0
    for v in navs:
        peak = max(peak, v)
        if peak > 0:
            worst = min(worst, (v - peak) / peak * 100)
    return round(worst, 2)


def window(points: list[Point], start: date, capital: int, opened: date) -> list[Point]:
    """Các điểm từ `start`, kèm điểm mốc trước kỳ để biến động kỳ và % phiên đầu có gốc so sánh: phiên ngay trước
    `start`, hoặc vốn ban đầu khi kỳ bắt đầu từ lúc mở tài khoản. Mốc vốn đặt ở ngày mở tài khoản, lùi một ngày nếu
    phiên đầu trùng ngày đó (trục thời gian của biểu đồ cần ngày tăng dần)."""
    inside = [p for p in points if p.day >= start]
    before = [p for p in points if p.day < start]
    if before:
        return [before[-1], *inside]
    anchor = min(opened, inside[0].day - timedelta(days=1)) if inside else opened
    return [Point(anchor, capital), *inside]


def gross_split(fills: list[FillRow], realized_net: int) -> tuple[int, int]:
    """(lãi lỗ đã chốt trước phí thuế, tổng phí thuế). Phí mua của phần đã bán tách theo tỷ lệ khối lượng, cùng cách
    giá vốn bình quân trong `PaperStore._balance`."""
    qty: dict[str, int] = {}
    fee_pool: dict[str, int] = {}
    sold_costs = total = 0
    for f in sorted(fills, key=lambda x: (x.session_date, x.id)):
        total += f.fee + f.tax
        if f.side == "buy":
            qty[f.symbol] = qty.get(f.symbol, 0) + f.quantity
            fee_pool[f.symbol] = fee_pool.get(f.symbol, 0) + f.fee
        else:
            held = qty.get(f.symbol, 0)
            part = round(fee_pool.get(f.symbol, 0) * f.quantity / held) if held else 0
            fee_pool[f.symbol] = fee_pool.get(f.symbol, 0) - part
            qty[f.symbol] = held - f.quantity
            sold_costs += part + f.fee + f.tax
    return realized_net + sold_costs, total


def allocation(s: dict[str, Any]) -> dict[str, Any]:
    """Cơ cấu tài sản từ kết quả `summary`: các lát donut (cộng lại là tổng tài sản trước nợ) và tỷ trọng từng mã."""
    cash, pending = int(s["cash"]), int(s["pending_cash"])
    spendable = max(0, cash - pending)
    locked = min(int(s["locked"]), spendable)
    slices = [("stock", "Cổ phiếu", int(s["stock_value"])), ("cash", "Tiền khả dụng", spendable - locked),
              ("pending", "Tiền chờ về", min(pending, max(0, cash))), ("locked", "Tiền phong tỏa lệnh chờ", locked)]
    gross = sum(v for _, _, v in slices)
    holdings = sorted(({"symbol": p["symbol"], "quantity": p["quantity"], "value": p["market_value"],
                        "pct": ratio_pct(p["market_value"], gross)} for p in s["positions"] if p["quantity"]),
                      key=lambda x: -x["value"])
    return {"gross": gross, "debt": int(s["debt"]), "nav": int(s["total"]),
            "slices": [{"key": k, "label": label, "value": v, "pct": ratio_pct(v, gross)} for k, label, v in slices],
            "holdings": holdings}


def attribution(s: dict[str, Any], fills: list[FillRow], ledger: list[dict[str, Any]]) -> dict[str, Any]:
    """Nguồn gốc lãi lỗ từ lúc mở tài khoản. Bốn dòng cộng lại đúng bằng NAV − vốn ban đầu: lãi lỗ đã chốt và tạm tính
    tính trước phí thuế (lãi lỗ trong `summary` đã trừ phí bên trong, cộng thêm dòng phí sẽ trừ hai lần), phí thuế và
    lãi vay Margin là số âm. Tạm tính lấy phần còn lại để tổng luôn khớp (gồm cả tiền bù điều chỉnh quyền)."""
    total = int(s["pnl_vnd"])
    realized_net = sum(int(p["realized_vnd"] or 0) for p in s["positions"])
    realized, fees = gross_split(fills, realized_net)
    interest = -sum(int(r["amount"]) for r in ledger if r["kind"] == INTEREST)   # số dương: tiền lãi đã trả
    unrealized = total - realized + fees + interest
    by_symbol = [{"symbol": p["symbol"], "realized": int(p["realized_vnd"] or 0),
                  "unrealized": int(p["unrealized_vnd"] or 0) if p["quantity"] else 0, "held": bool(p["quantity"])}
                 for p in s["positions"]]
    for row in by_symbol:
        row["total"] = row["realized"] + row["unrealized"]
    by_symbol.sort(key=lambda r: -r["total"])
    return {"total": total, "total_pct": s["pnl_pct"],
            "rows": [{"key": "realized", "label": "Lãi/lỗ đã chốt", "value": realized},
                     {"key": "unrealized", "label": "Lãi/lỗ tạm tính", "value": unrealized},
                     {"key": "fees", "label": "Phí & thuế giao dịch", "value": -fees},
                     {"key": "interest", "label": "Lãi vay Margin", "value": -interest}],
            "by_symbol": [r for r in by_symbol if r["total"] or r["held"]]}


def analytics(*, period: str, capital: int, opened: date, today: date, summary: dict[str, Any],
              ledger: list[dict[str, Any]], fills: list[FillRow], closes: Callable[[str], Closes],
              index: Closes, index_symbol: str | None) -> dict[str, Any]:
    """Toàn bộ số liệu tab Tài sản. `index`: đóng cửa VN-Index (rỗng thì không có đường so sánh)."""
    index = sorted(index)
    cal: set[date] = {d for d, _ in index}
    if not cal:    # không có lịch chỉ số: dùng ngày có giá của các mã đã giao dịch
        for sym in {f.symbol for f in fills}:
            try:
                cal |= {d for d, _ in closes(sym)}
            except Exception:  # noqa: BLE001
                pass
    cal |= {date.fromisoformat(f.session_date) for f in fills}
    sessions = sorted(d for d in cal if opened <= d <= today)
    points = nav_series(ledger, fills, sessions, closes)
    # Điểm cuối = tổng tài sản của Tổng quan (giá trực tiếp hoặc giá phiên mới nhất)
    nav_now = int(summary["total"])
    last = date.fromisoformat(summary["day_session"]) if summary.get("day_session") else None
    if points and (last is None or last <= points[-1].day):
        if last is None or last == points[-1].day:
            points[-1] = Point(points[-1].day, nav_now)
    elif last is not None and last >= opened:
        points.append(Point(last, nav_now))
    end = points[-1].day if points else today
    series = window(points, period_start(period, end, opened), capital, opened)
    base = series[0]
    base_vni = _price_at(index, base.day) if index else None
    navs = [p.nav for p in series]
    peak_i = navs.index(max(navs))
    # Đỉnh là mốc vốn ban đầu (không phải phiên): ghi ngày mở tài khoản
    anchor = series[0].day not in {p.day for p in points}
    peak_day = opened if peak_i == 0 and anchor else series[peak_i].day
    rows = []
    for p in series:
        vni = _price_at(index, p.day) if base_vni else None
        rows.append({"date": p.day.isoformat(), "nav": p.nav,
                     "vnindex": round(base.nav * vni / base_vni) if base_vni and vni else None})
    daily = [{"date": p.day.isoformat(), "nav": p.nav, "change": p.nav - series[i - 1].nav,
              "change_pct": ratio_pct(p.nav - series[i - 1].nav, series[i - 1].nav)}
             for i, p in enumerate(series) if i > 0]
    vni_end = _price_at(index, series[-1].day) if base_vni else None
    change = nav_now - base.nav
    return {
        "period": period, "from": base.day.isoformat(), "to": series[-1].day.isoformat(),
        "index_symbol": index_symbol if base_vni else None,
        "series": rows,
        "kpi": {"nav": nav_now, "capital": capital, "change": change, "change_pct": ratio_pct(change, base.nav),
                "peak": max(navs), "peak_date": peak_day.isoformat(),
                "max_drawdown_pct": max_drawdown_pct(navs),
                "index_change_pct": round((vni_end / base_vni - 1) * 100, 2) if base_vni and vni_end else None},
        "allocation": allocation(summary),
        "attribution": attribution(summary, fills, ledger),
        "daily": daily[::-1],
    }
