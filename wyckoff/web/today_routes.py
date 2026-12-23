"""Route `GET /api/today` của trang Hôm nay (docs/handoff-dashboard.md#trang-hôm-nay).

Gom các phần đã có thành một phản hồi: mỗi phần là `{ok: true, data}` hoặc `{ok: false, detail, code}`, phần nào lỗi thì
các phần khác vẫn trả. Chỉ đọc dữ liệu của chính người gọi (các hàm truyền vào đã lọc theo phiên), không phân tích mã nên
không tính vào lượt xem phân tích; phiên chơi thử (#88) không gọi được. Dữ liệu riêng: không ghi log nội dung.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime
from typing import Any, Awaitable, Callable, Iterable

from fastapi import APIRouter, HTTPException

from wyckoff import today as td
from wyckoff.paper.calendar import TZ

logger = logging.getLogger("wyckoff.web")
FAILED = "Tạm thời chưa tải được phần này."
NAV_PERIOD = "3m"      # kỳ mặc định của biểu đồ Bạn so với VN-Index; kỳ khác gọi /api/paper/assets
Json = dict[str, Any]


def _error(exc: BaseException) -> Json:
    """Lỗi có thông báo cho người dùng thì giữ nguyên; lỗi lạ chỉ ghi loại lỗi vào log, không trả chi tiết."""
    detail, code = getattr(exc, "detail", None), getattr(exc, "code", None)
    known = isinstance(detail, str) and (isinstance(exc, HTTPException) or isinstance(code, str))
    if not known:
        logger.error("Trang Hôm nay: một phần lỗi (%s)", type(exc).__name__)
    return {"ok": False, "detail": detail if known else FAILED, "code": code if isinstance(code, str) else None}


def _safe(fn: Callable[[], Any]) -> Json:
    """Phần ghép số cũng có thể lỗi (file cache hỏng, nguồn thiếu trường): báo như phần tải lỗi, không làm hỏng cả trang."""
    try:
        return {"ok": True, "data": fn()}
    except Exception as exc:  # noqa: BLE001 - xem docstring
        return _error(exc)


def today_router(*, clock: Callable[[], datetime], holidays: Iterable[date], indices: Callable[[], Awaitable[Json]],
                 session: Callable[[], Awaitable[Json]], trend: Callable[[], Json], paper: Callable[[], Json],
                 paper_portfolio: Callable[[], Json], paper_assets: Callable[[str], Json], portfolio: Callable[[], Json],
                 watch: Callable[[], list[str]], board: Callable[[], Json], sparks: Callable[[list[str]], dict[str, list[float]]],
                 stages: Callable[[], Callable[[str], tuple[str | None, bool]]], cycle: Callable[[], Json], macro: Callable[[], Json],
                 contests: Callable[[], Json], journey: Callable[[], Json], pulse: Callable[[], Json],
                 index_closes: Callable[[], tuple[str | None, list[tuple[date, float]]]],
                 price_state: Callable[..., str | None]) -> APIRouter:
    r = APIRouter()
    off_days = frozenset(holidays)

    async def part(work: Awaitable[Any]) -> Json:
        try:
            return {"ok": True, "data": await work}
        except Exception as exc:  # noqa: BLE001 - một phần lỗi không làm hỏng cả trang
            return _error(exc)

    def run(fn: Callable[..., Any], *args: Any) -> Awaitable[Json]:
        return part(asyncio.to_thread(fn, *args))

    @r.get("/api/today")
    async def today() -> Json:
        now = clock().astimezone(TZ)
        state = td.session_state(now, off_days)
        names = ("indices", "session", "trend", "paper", "folio", "assets", "real", "watch", "cycle", "macro", "contests", "journey",
                 "pulse")
        # Tài khoản giả lập mở ở lần gọi đầu: chạy trước, hai phần sau đọc lại cùng tài khoản
        first = await run(paper)
        rest = await asyncio.gather(part(indices()), part(session()), run(trend), run(paper_portfolio), run(paper_assets, NAV_PERIOD),
                                    run(portfolio), run(watch), run(cycle), run(macro), run(contests), run(journey), run(pulse))
        got = dict(zip(names, [*rest[:3], first, *rest[3:]]))
        data = {k: v["data"] if v["ok"] else None for k, v in got.items()}
        return await asyncio.to_thread(compose, now, state, got, data)

    def compose(now: datetime, state: Json, got: dict[str, Json], data: Json) -> Json:
        folio, assets, cts = data["folio"], data["assets"], (data["contests"] or {}).get("contests", [])
        card = next((c for c in (data["indices"] or {}).get("indices", []) if c["id"] == "VNINDEX"), None)
        index = None if card is None else {
            "day": card.get("points_day") or data["indices"]["session_day"],
            **{k: card.get(k) for k in ("current_index", "ref_index", "change", "change_pct", "points", "breadth", "breadth_session",
                                        "breadth_basket", "total_value", "value_estimated", "stale")}}
        liquidity = (data["session"] or {}).get("liquidity")
        held = bool(folio and folio["positions"])
        mine = {"day_pct": folio["day_pnl_pct"], "day": folio["day_session"]} if held else None

        checks: list[tuple[Any, Callable[[], list[Json]]]] = [
            (folio, lambda: td.paper_todos(folio["review"], folio["total"])),
            ((data["real"] or {}).get("rows"), lambda: td.holding_todos(data["real"]["rows"])),
            ((data["paper"] or {}).get("orders"), lambda: td.order_todo(data["paper"]["orders"])),
            (cts, lambda: td.contest_todos(cts)), (data["journey"], lambda: td.journey_todos(data["journey"])),
            (data["pulse"], lambda: td.pulse_todos(data["pulse"], now.date()))]
        found = [_safe(fn) for source, fn in checks if source]
        todos = [t for x in found if x["ok"] for t in x["data"]]
        # Thiếu nguồn nào thì báo, để khung không nói "không có việc nào" khi thật ra chưa kiểm được
        partial = any(not got[k]["ok"] and got[k]["code"] != "plan_required"
                      for k in ("folio", "paper", "real", "contests", "journey", "pulse")) or not all(x["ok"] for x in found)

        rows = _safe(lambda: symbol_section(folio, data["real"], data["watch"] or []))
        if rows["ok"]:
            rows["data"]["errors"] = [{"source": s, "detail": got[k]["detail"], "code": got[k]["code"]}
                                      for s, k in (("paper", "folio"), ("holding", "real"), ("watch", "watch")) if not got[k]["ok"]]
        known = {x["symbol"] for x in rows["data"]["rows"]} if rows["ok"] else set()
        coming = _safe(lambda: td.upcoming(now=now, holidays=off_days, incoming=(assets or {}).get("incoming", []),
                                           macro=(data["macro"] or {}).get("events", []), contests=cts))
        title = _safe(lambda: td.headline(today=now.date(), live=state["live"], index=index, paper=mine, liquidity=liquidity))
        running = next((c for c in cts if c["status"] == "running"), None) or next((c for c in cts if c.get("registration_open")), None)
        return {
            "as_of": now.isoformat(timespec="seconds"), "session": state,
            "headline": title["data"] if title["ok"] else td.headline(today=now.date(), live=state["live"], index=None, paper=None,
                                                                      liquidity=None),
            "market": {"ok": True, "data": {**index, "liquidity": (liquidity or {}).get("compare"), "trend": data["trend"]}} if index
            else got["indices"] if not got["indices"]["ok"] else {"ok": False, "detail": "Chưa có số liệu VN-Index.", "code": None},
            "account": _safe(lambda: account_section(folio, assets)) if folio else got["folio"],
            "todos": {**td.rank_todos(todos), "partial": partial},
            "symbols": rows,
            "cycle": _safe(lambda: td.cycle_brief(data["cycle"], known)) if got["cycle"]["ok"] else got["cycle"],
            "upcoming": {"rows": coming["data"] if coming["ok"] else [], "partial": not coming["ok"] or not got["macro"]["ok"] or not got["contests"]["ok"]},
            "learn": _safe(lambda: td.learn_brief(data["journey"])) if got["journey"]["ok"] else got["journey"],
            "pulse": got["pulse"],
            "contest": got["contests"] if not got["contests"]["ok"] else {"ok": True, "data": None if running is None else {
                k: running.get(k) for k in ("code", "name", "status", "status_label", "start_day", "end_day", "sessions", "sessions_done",
                                            "entrants", "joined", "registration_open")} | {
                "rank": (running.get("me") or {}).get("rank"), "roi_pct": (running.get("me") or {}).get("roi_pct")}},
        }

    def account_section(folio: Json, assets: Json | None) -> Json:
        """Số của tài khoản tập luyện và đường so với VN-Index; chưa có lệnh khớp nào thì trả đường VN-Index để vẽ thay."""
        traded = bool(assets and assets["traded"])
        out = {**{k: folio[k] for k in ("total", "available_cash", "cash_pct", "day_pnl_vnd", "day_pnl_pct", "day_session",
                                        "unrealized_vnd", "unrealized_pct", "live_prices")},
               "positions": len(folio["positions"]), "traded": traded, "period": NAV_PERIOD, "nav": None, "index": []}
        if traded and assets:
            out["nav"] = {"series": [{k: p[k] for k in ("date", "nav", "pct", "index_pct")} for p in assets["series"]],
                          "kpi": {k: assets["kpi"][k] for k in ("capital", "change", "change_pct", "index_change_pct", "gap_pct")}}
        else:
            closes = index_closes()[1][-td.INDEX_SESSIONS:]
            base = closes[0][1] if closes else None
            out["index"] = [{"date": d.isoformat(), "close": c, "pct": round((c / base - 1) * 100, 2)} for d, c in closes] if base else []
        return out

    def symbol_section(folio: Json | None, real: Json | None, watched: list[str]) -> Json:
        own = folio["positions"] if folio else []
        rows = (real or {}).get("rows", [])
        syms = list(dict.fromkeys([*(p["symbol"] for p in own), *(h["symbol"] for h in rows), *watched]))
        prices = {x["symbol"]: x for x in board()["rows"] if x["symbol"] in set(syms)} if syms else {}
        return {"rows": td.symbol_rows(paper=own, holdings=rows, watch=watched, board=prices, sparks=sparks(syms) if syms else {},
                                       stage_of=stages(), price_state=price_state)}

    return r
