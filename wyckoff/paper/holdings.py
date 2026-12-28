"""Tab Danh mục của Đầu tư giả lập (#85): các mã đang giữ so với quy tắc bán người dùng tự đặt
(docs/paper-trading.md#danh-mục).

Hàm thuần, không đọc database, không gọi mạng; route ở `wyckoff/web/paper_routes.py` nạp dữ liệu. Tiền là số nguyên đồng,
giá là nghìn đồng. Chỉ mô tả trạng thái quy tắc: không khuyên bán, không xếp hạng mã. Dữ liệu riêng, không gửi LLM.
"""
from __future__ import annotations

import statistics
from collections.abc import Iterable
from datetime import date
from typing import Any, Callable

from wyckoff.dnse_trading import to_vnd
from wyckoff.paper.assets import Closes, Point, allocation, trade_marks
from wyckoff.paper.rules import ratio_pct, sell_proceeds_vnd
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Balance, FillRow

CHART_SESSIONS = 90      # số phiên của biểu đồ trong phần chi tiết một mã
BETA_SESSIONS = 120      # số phiên gần nhất để tính độ nhạy với VN-Index
BETA_MIN = 60            # ít phiên chung hơn thì không báo độ nhạy
NAV_SESSIONS = 30        # số phiên của đường tổng tài sản nhỏ ở đầu trang


Volumes = dict[date, tuple[int | None, bool | None]]      # ngày -> (khối lượng khớp, đóng cửa không thấp hơn mở cửa)


def session_volumes(bars: list[dict[str, Any]]) -> Volumes:
    """Nến của view model (`t` ISO, `o`, `c`, `v`) -> khối lượng từng phiên và chiều của nến (tô màu cột khối lượng)."""
    return {date.fromisoformat(str(b["t"])[:10]): (int(b["v"]) if b.get("v") is not None else None,
                                                   b["c"] >= b["o"] if b.get("o") is not None else None)
            for b in bars if b.get("c") is not None}


def beta(series: Closes, index: Closes) -> float | None:
    """Độ nhạy của mã với VN-Index: hiệp phương sai % từng phiên chia phương sai chỉ số, `BETA_SESSIONS` phiên chung gần
    nhất. Chỉ mô tả quá khứ; chưa đủ `BETA_MIN` phiên thì None."""
    own, idx = dict(series), dict(index)
    days = sorted(own.keys() & idx.keys())[-(BETA_SESSIONS + 1):]
    pairs = [(own[b] / own[a] - 1, idx[b] / idx[a] - 1) for a, b in zip(days, days[1:]) if own[a] > 0 and idx[a] > 0]
    if len(pairs) < BETA_MIN:
        return None
    x = [i for _, i in pairs]
    var = statistics.variance(x)
    return round(statistics.covariance([o for o, _ in pairs], x) / var, 2) if var > 0 else None


def level_of(rules: list[dict[str, Any]], side: str, price: float | None, cost_vnd: int, qty: int,
             cfg: PaperConfig) -> dict[str, Any] | None:
    """Mức giá của một bên để vẽ trên thước: quy tắc đang đạt, không có thì quy tắc có mức kích hoạt gần giá nhất.
    `pct`: mức so với giá vốn; `gap_pct`: mức so với giá hiện tại; `pnl_vnd`: lãi lỗ sau phí, thuế nếu bán hết ở mức đó.
    Quy tắc không có mức giá (theo số phiên...) thì không vẽ được: None."""
    mine = [r for r in rules if r["side"] == side and r.get("trigger")]
    if not mine or qty <= 0 or cost_vnd <= 0:
        return None
    r = min(mine, key=lambda x: (not x["met"], abs(x["trigger"] - price) if price else 0))
    value, fee, tax = sell_proceeds_vnd(r["trigger"], qty, cfg)
    at = to_vnd(r["trigger"])
    return {"trigger": r["trigger"], "label": r["label"], "met": bool(r["met"]), "near": bool(r["near"]),
            "pct": ratio_pct(at * qty - cost_vnd, cost_vnd),
            "gap_pct": ratio_pct(at - to_vnd(price), to_vnd(price)) if price else None,
            "pnl_vnd": value - fee - tax - cost_vnd, "pnl_pct": ratio_pct(value - fee - tax - cost_vnd, cost_vnd)}


def review(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Khối Cần xem lại: mã có quy tắc đạt, rồi gần đạt, rồi mã chưa chấm được quy tắc vì
    thiếu dữ liệu giá, cuối cùng là các mã chưa có quy tắc chốt lỗ (mỗi loại gộp một dòng)."""
    out: list[dict[str, Any]] = []
    for state, key in (("met", "ready"), ("near", "near")):
        for side in ("loss", "profit"):
            for r in rows:
                if r["exit"][side][key]:
                    hit = next((x for x in r["rules"] if x["side"] == side and x[state]), None)
                    out.append({"kind": f"{side}_{state}", "symbols": [r["symbol"]], "label": hit["label"] if hit else None,
                                "trigger": hit["trigger"] if hit else None, "value": r["market_value"]})
    missing = [r for r in rows if r["unchecked"]]
    if missing:
        out.append({"kind": "unchecked", "symbols": [r["symbol"] for r in missing], "label": None, "trigger": None,
                    "value": sum(r["market_value"] for r in missing)})
    bare = [r for r in rows if not any(x["side"] == "loss" for x in r["rules"])]
    if bare:
        out.append({"kind": "no_loss", "symbols": [r["symbol"] for r in bare], "label": None, "trigger": None,
                    "value": sum(r["market_value"] for r in bare)})
    return out


def portfolio(*, summary: dict[str, Any], balance: Balance, fills: list[FillRow], states: dict[str, dict[str, Any]],
              closes: Callable[[str], Closes], index: Closes, cfg: PaperConfig,
              name_of: Callable[[str], str | None] = lambda _: None, until: date | None = None,
              exchange_of: Callable[[str], str | None] = lambda _: None, navs: Iterable[Point] = (),
              volumes: Callable[[str], Volumes] = lambda _: {}) -> dict[str, Any]:
    """Toàn bộ số liệu tab Danh mục từ `summary` (cùng giá với Đặt lệnh, Tài sản) và `states` (`rule_rows` theo mã). Mã
    giá trị lớn trước, cùng thứ tự với biểu đồ tròn của tab Tài sản. `until`: ngày đóng tài khoản giải, biểu đồ và số phiên giữ dừng ở đó.
    `navs`: tổng tài sản cuối từng phiên (`assets.nav_points`), chỉ lấy `NAV_SESSIONS` phiên cuối. `volumes`: khối lượng
    từng phiên của mã (`session_volumes`) cho cột dưới biểu đồ; phiên không có nến ngày thì None."""
    alloc = allocation(summary, name_of)
    weight = {h["symbol"]: h["pct"] for h in alloc["holdings"]}
    order = {h["symbol"]: i for i, h in enumerate(alloc["holdings"])}
    rows = []
    for p in sorted((x for x in summary["positions"] if x["quantity"]), key=lambda x: order[x["symbol"]]):
        sym = p["symbol"]
        try:
            series = sorted(x for x in closes(sym) if until is None or x[0] <= until)
            volume = volumes(sym) if series else {}
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: thiếu biểu đồ và độ nhạy, các số khác vẫn đủ
            series, volume = [], {}
        state = states.get(sym) or {"rules": [], "exit": {s: {"ready": False, "near": False} for s in ("profit", "loss")}}
        rules = state["rules"]
        if p["price"] is not None and p["day_session"] and series and until is None:
            day = date.fromisoformat(p["day_session"])
            if day > series[-1][0]:      # phiên chưa có nến ngày trong cache: điểm cuối là giá đang dùng
                series.append((day, p["price"]))
        opened = balance.positions[sym].opened
        since = date.fromisoformat(opened) if opened else None
        chart = series[-CHART_SESSIONS:]
        first = max(chart[0][0], since) if chart and since else since
        coming = [f.available_at for f in fills if f.symbol == sym and f.side == "buy"] if p["pending"] else []
        rows.append({**p, "name": name_of(sym), "exchange": exchange_of(sym), "weight_pct": weight.get(sym), "rules": rules, "rule_count": len(rules),
                     "rules_as_of": state.get("as_of"), "unchecked": bool(rules) and state.get("as_of") is None,
                     "exit": state["exit"], "exit_rules": [r for r in rules if r["met"] or r["near"]],
                     "loss": level_of(rules, "loss", p["price"], p["cost_vnd"], p["quantity"], cfg),
                     "profit": level_of(rules, "profit", p["price"], p["cost_vnd"], p["quantity"], cfg),
                     "opened": opened,
                     "sessions": max(1, sum(1 for d, _ in series if d >= since)) if since and series else None,
                     "arrives_at": max(coming) if coming else None,
                     "beta": beta(series, index),
                     "chart": [{"date": d.isoformat(), "close": c, "volume": v, "up": up}
                               for d, c in chart for v, up in (volume.get(d, (None, None)),)],
                     "marks": trade_marks([f for f in fills if f.symbol == sym], first) if first else []})
    # Lãi lỗ trong phiên và tạm tính lấy thẳng từ `summary` để khớp với các tab khác
    keys = ("total", "capital", "pnl_vnd", "pnl_pct", "stock_value", "available_cash", "pending_cash", "locked", "debt",
            "unrealized_vnd", "unrealized_pct", "day_pnl_vnd", "day_pnl_pct", "day_session")
    return {**{k: summary[k] for k in keys}, "cash_pct": ratio_pct(summary["available_cash"], alloc["gross"]),
            "stock_pct": ratio_pct(summary["stock_value"], alloc["gross"]),
            "nav": [{"date": x.day.isoformat(), "nav": x.nav} for x in list(navs)[-NAV_SESSIONS:]],
            "by_symbol": alloc["by_symbol"], "review": review(rows), "positions": rows}
