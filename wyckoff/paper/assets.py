"""Tab Tài sản của Đầu tư giả lập (#85): NAV theo phiên, cơ cấu tài sản, nguồn gốc lãi lỗ (docs/paper-trading.md#tài-sản).

Không có bảng NAV theo ngày: NAV cuối phiên `d` được dựng lại từ sổ cái và lệnh khớp, giống cách giải đấu xếp hạng
(`PaperStore.snapshot`): tiền trong sổ cái tới hết ngày `d` + số cổ phiếu khớp tới phiên `d` × giá đóng cửa gần nhất
tới `d` − dư nợ Margin tới hết ngày `d`. Điểm cuối thay bằng tổng tài sản của Tổng quan (`summary`) để hai tab khớp.

Mọi hàm ở đây là hàm thuần (không đọc database, không gọi mạng); route ở `wyckoff/web/paper_routes.py` nạp dữ liệu.
Dữ liệu tài khoản là dữ liệu riêng: không gửi LLM.
"""
from __future__ import annotations

import math
import statistics
from bisect import bisect_right
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any

from wyckoff.paper.margin import DEBT_KINDS, INTEREST, REPAY
from wyckoff.paper.rules import ratio_pct
from wyckoff.paper.store import FillRow

PERIODS = ("7d", "1m", "3m", "quarter", "all")
RISK_MIN_SESSIONS = 20      # ít phiên hơn thì không báo biến động quy năm và beta (ước lượng chưa đủ tin cậy)
YEAR_SESSIONS = 252         # số phiên quy năm của biến động
TOP_SYMBOLS = 6             # số mã có lát riêng trên biểu đồ tròn, mã nhỏ hơn gộp vào "Mã khác"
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


def drawdowns(values: list[float]) -> list[float]:
    """Mức thấp hơn đỉnh trước đó tại từng điểm (%, số âm hoặc 0)."""
    out: list[float] = []
    peak = 0.0
    for v in values:
        peak = max(peak, v)
        out.append(round((v - peak) / peak * 100, 2) if peak > 0 else 0.0)
    return out


def risk(points: list[Point], index: Closes) -> dict[str, Any]:
    """Mức độ rủi ro trong kỳ từ % thay đổi từng phiên. Biến động là độ lệch chuẩn quy năm; beta là hiệp phương sai với
    VN-Index chia phương sai VN-Index, chỉ tính các phiên mà cả hai đầu đều có nến chỉ số (phiên đang diễn ra chưa có
    nến thì bỏ, không coi chỉ số đứng giá). Dưới `RISK_MIN_SESSIONS` phiên thì các số ước lượng là None."""
    closes = dict(index)
    rets: list[tuple[date, float]] = []
    pairs: list[tuple[float, float]] = []
    for a, b in zip(points, points[1:]):
        if a.nav <= 0:
            continue
        r = (b.nav / a.nav - 1) * 100
        rets.append((b.day, r))
        base = _price_at(index, a.day) if index else None
        if base and b.day in closes:
            pairs.append((r, (closes[b.day] / base - 1) * 100))
    own = [r for _, r in rets]
    vol = index_vol = beta = None
    if len(own) >= RISK_MIN_SESSIONS:
        vol = round(statistics.stdev(own) * math.sqrt(YEAR_SESSIONS), 2)
    if len(pairs) >= RISK_MIN_SESSIONS:
        mine, idx = [p for p, _ in pairs], [q for _, q in pairs]
        index_vol = round(statistics.stdev(idx) * math.sqrt(YEAR_SESSIONS), 2)
        if statistics.pvariance(idx) > 0:
            beta = round(statistics.covariance(mine, idx) / statistics.variance(idx), 2)
    up = sum(1 for r in own if r > 0)

    def pick(best: bool) -> dict[str, Any] | None:
        if not rets:
            return None
        d, r = max(rets, key=lambda x: x[1]) if best else min(rets, key=lambda x: x[1])
        return {"date": d.isoformat(), "pct": round(r, 2)}

    return {"sessions": len(rets), "min_sessions": RISK_MIN_SESSIONS, "volatility_pct": vol,
            "index_volatility_pct": index_vol, "beta": beta, "up": up, "up_pct": ratio_pct(up, len(rets)),
            "best": pick(True), "worst": pick(False)}


def trade_marks(fills: list[FillRow], start: date) -> list[dict[str, Any]]:
    """Lệnh khớp từ phiên `start` để đánh dấu trên biểu đồ: gộp theo phiên, mã, chiều; giá là bình quân theo khối lượng."""
    groups: dict[tuple[str, str, str], list[int]] = {}
    for f in fills:
        if f.session_date >= start.isoformat():
            g = groups.setdefault((f.session_date, f.symbol, f.side), [0, 0])
            g[0] += f.quantity
            g[1] += f.value
    return [{"date": d, "symbol": sym, "side": side, "quantity": q, "price": round(v / q / 1000, 2)}
            for (d, sym, side), (q, v) in sorted(groups.items()) if q]


def incoming(fills: list[FillRow], ledger: list[dict[str, Any]], now: datetime) -> list[dict[str, Any]]:
    """Tiền bán và cổ phiếu mua chưa về tài khoản (T+2), sớm trước. Tiền đã trừ phí, thuế và phần trả nợ Margin lúc khớp,
    nên tổng bằng lát Tiền chờ về."""
    repaid: dict[int, int] = {}
    for r in ledger:
        if r["kind"] == REPAY and r.get("fill_id") is not None:
            repaid[int(r["fill_id"])] = repaid.get(int(r["fill_id"]), 0) + int(r["amount"])
    groups: dict[tuple[str, str, str], list[int]] = {}
    for f in fills:
        if datetime.fromisoformat(f.available_at) <= now:
            continue
        g = groups.setdefault((f.available_at, f.symbol, f.side), [0, 0])
        g[0] += f.quantity
        if f.side == "sell":
            g[1] += f.value - f.fee - f.tax + repaid.get(f.id, 0)
    return [{"at": at, "symbol": sym, "side": side, "quantity": q, "cash": cash if side == "sell" else None}
            for (at, sym, side), (q, cash) in sorted(groups.items())]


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


def allocation(s: dict[str, Any], name_of: Callable[[str], str | None] = lambda _: None) -> dict[str, Any]:
    """Cơ cấu tài sản từ kết quả `summary`: các lát donut (cộng lại là tổng tài sản trước nợ) và tỷ trọng từng mã."""
    cash, pending = int(s["cash"]), int(s["pending_cash"])
    spendable = max(0, cash - pending)
    locked = min(int(s["locked"]), spendable)
    slices = [("stock", "Cổ phiếu", int(s["stock_value"])), ("cash", "Tiền khả dụng", spendable - locked),
              ("pending", "Tiền chờ về", min(pending, max(0, cash))), ("locked", "Tiền phong tỏa lệnh chờ", locked)]
    gross = sum(v for _, _, v in slices)
    holdings = sorted(({"symbol": p["symbol"], "name": name_of(p["symbol"]), "quantity": p["quantity"], "value": p["market_value"],
                        "pct": ratio_pct(p["market_value"], gross)} for p in s["positions"] if p["quantity"]),
                      key=lambda x: -x["value"])
    # Biểu đồ tròn theo từng mã: các mã lớn nhất, phần còn lại gộp, rồi toàn bộ tiền (cùng tổng `gross`)
    parts = [(h["symbol"], h["symbol"], h["value"]) for h in holdings[:TOP_SYMBOLS]]
    rest = sum(h["value"] for h in holdings[TOP_SYMBOLS:])
    parts += [("other", f"{len(holdings) - TOP_SYMBOLS} mã khác", rest)] if rest else []
    parts.append(("cash", "Tiền mặt", gross - int(s["stock_value"])))
    top3 = sum(h["value"] for h in holdings[:3])
    return {"top3_pct": ratio_pct(top3, gross) if holdings else None,
            "by_symbol": [{"key": k, "label": label, "value": v, "pct": ratio_pct(v, gross)} for k, label, v in parts],
            "gross": gross, "debt": int(s["debt"]), "nav": int(s["total"]),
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


def nav_points(*, opened: date, today: date, summary: dict[str, Any], ledger: list[dict[str, Any]], fills: list[FillRow],
               closes: Callable[[str], Closes], index: Closes) -> list[Point]:
    """NAV cuối từng phiên từ lúc mở tài khoản tới `today`. Điểm cuối thay bằng tổng tài sản của Tổng quan (giá trực tiếp
    hoặc giá phiên mới nhất) để các tab cùng số."""
    cal: set[date] = {d for d, _ in index}
    if not cal:    # không có lịch chỉ số: dùng ngày có giá của các mã đã giao dịch
        for sym in {f.symbol for f in fills}:
            try:
                cal |= {d for d, _ in closes(sym)}
            except Exception:  # noqa: BLE001
                pass
    cal |= {date.fromisoformat(f.session_date) for f in fills}
    points = nav_series(ledger, fills, sorted(d for d in cal if opened <= d <= today), closes)
    nav_now = int(summary["total"])
    last = date.fromisoformat(summary["day_session"]) if summary.get("day_session") else None
    if points and (last is None or last <= points[-1].day):
        if last is None or last == points[-1].day:
            points[-1] = Point(points[-1].day, nav_now)
    elif last is not None and last >= opened:
        points.append(Point(last, nav_now))
    return points


def analytics(*, period: str, capital: int, opened: date, today: date, summary: dict[str, Any],
              ledger: list[dict[str, Any]], fills: list[FillRow], closes: Callable[[str], Closes],
              index: Closes, index_symbol: str | None, now: datetime | None = None,
              name_of: Callable[[str], str | None] = lambda _: None) -> dict[str, Any]:
    """Toàn bộ số liệu tab Tài sản. `index`: đóng cửa VN-Index (rỗng thì không có đường so sánh). `now`: mốc để biết
    khoản nào chưa về tài khoản."""
    index = sorted(index)
    index_days = {d for d, _ in index}
    points = nav_points(opened=opened, today=today, summary=summary, ledger=ledger, fills=fills, closes=closes, index=index)
    nav_now = int(summary["total"])
    end = points[-1].day if points else today
    series = window(points, period_start(period, end, opened), capital, opened)
    base = series[0]
    base_vni = _price_at(index, base.day) if index else None
    navs = [p.nav for p in series]
    peak_i = navs.index(max(navs))
    # Đỉnh là mốc vốn ban đầu (không phải phiên): ghi ngày mở tài khoản
    anchor = series[0].day not in {p.day for p in points}
    peak_day = opened if peak_i == 0 and anchor else series[peak_i].day
    dds = drawdowns([float(p.nav) for p in series])
    worst_i = dds.index(min(dds))
    index_dds = drawdowns([_price_at(index, p.day) or 0.0 for p in series]) if base_vni else None
    rows = []
    for i, p in enumerate(series):
        vni = _price_at(index, p.day) if base_vni else None
        rows.append({"date": p.day.isoformat(), "nav": p.nav,
                     "vnindex": round(base.nav * vni / base_vni) if base_vni and vni else None,
                     "pct": ratio_pct(p.nav - base.nav, base.nav),
                     "index_pct": round((vni / base_vni - 1) * 100, 2) if base_vni and vni else None,
                     "drawdown_pct": dds[i], "index_drawdown_pct": index_dds[i] if index_dds else None})

    def index_change(a: date, b: date) -> float | None:
        """% VN-Index của phiên `b`; None khi chỉ số chưa có nến phiên đó."""
        x, y = _price_at(index, a), _price_at(index, b)
        return round((y / x - 1) * 100, 2) if x and y and b in index_days else None

    daily = [{"date": p.day.isoformat(), "nav": p.nav, "change": p.nav - series[i - 1].nav,
              "change_pct": ratio_pct(p.nav - series[i - 1].nav, series[i - 1].nav),
              "index_change_pct": index_change(series[i - 1].day, p.day)}
             for i, p in enumerate(series) if i > 0]
    vni_end = _price_at(index, series[-1].day) if base_vni else None
    change = nav_now - base.nav
    change_pct = ratio_pct(change, base.nav)
    index_pct = round((vni_end / base_vni - 1) * 100, 2) if base_vni and vni_end else None
    # Chênh lệch so ở phiên gần nhất mà chỉ số đã có nến: trong phiên, giá cổ phiếu là của hôm nay còn chỉ số là hôm qua
    same = next((r for p, r in zip(reversed(series[1:]), reversed(rows[1:])) if p.day in index_days), None) if base_vni else None
    gap = round(same["pct"] - same["index_pct"], 2) if same and same["pct"] is not None and same["index_pct"] is not None else None
    return {
        "period": period, "from": base.day.isoformat(), "to": series[-1].day.isoformat(),
        "index_symbol": index_symbol if base_vni else None,
        "series": rows,
        "kpi": {"nav": nav_now, "capital": capital, "change": change, "change_pct": change_pct,
                "peak": max(navs), "peak_date": peak_day.isoformat(),
                "max_drawdown_pct": max_drawdown_pct(navs),
                "max_drawdown_date": series[worst_i].day.isoformat() if dds[worst_i] < 0 else None,
                "index_change_pct": index_pct,
                "gap_pct": gap, "index_date": same["date"] if same else None,
                # Phiên mới nhất luôn là dòng đầu của `daily`, không phụ thuộc kỳ đang chọn
                "day": daily[-1] if daily else None},
        "opened": opened.isoformat(), "traded": bool(fills),
        "trades": trade_marks(fills, series[1].day if len(series) > 1 else base.day),
        "risk": risk(series, index),
        "incoming": incoming(fills, ledger, now) if now is not None else [],
        "allocation": allocation(summary, name_of),
        "attribution": attribution(summary, fills, ledger),
        "daily": daily[::-1],
    }
