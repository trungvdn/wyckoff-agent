"""Route `/api/paper*` của Đầu tư giả lập (#85 bước 5, docs/paper-trading.md, bảng API ở docs/handoff-dashboard.md).

Mọi người dùng đã đăng nhập, không phân gói. Tài khoản ảo, lệnh, danh mục là dữ liệu riêng (`PaperStore.for_user`):
không gửi LLM, không vào tin cảnh báo. Đặt, hủy lệnh là thao tác trong app; sửa lệnh và đặt lại vốn cần `{confirm: true}`.
Mọi con số tính ở server; giao diện chỉ hiển thị.
"""
from __future__ import annotations

from dataclasses import asdict, replace
from datetime import date, datetime, timedelta
from typing import Any, Callable, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator, model_validator

from wyckoff import telemetry
from wyckoff.dnse_trading import to_vnd
from wyckoff.export_csv import paper_assets_csv, paper_fills_csv, paper_orders_csv, paper_trades_csv
from wyckoff.forward_test import PRICE_KINDS
from wyckoff.indicators.ticks import tick_bands
from wyckoff.market_breadth import day_state
from wyckoff.paper.assets import Closes, analytics, nav_points
from wyckoff.paper.board import LIQUID_GROUPS, LIQUID_MIN_VALUE_BN, LIQUID_SESSIONS, finish_row, merge_depth
from wyckoff.paper.calendar import TZ
from wyckoff.paper.exits import NO_EXIT, preview_row, price_catalog, rule_rows
from wyckoff.paper.holdings import portfolio, session_volumes
from wyckoff.paper import rebalance, scenario as sc
from wyckoff.paper.impact import EMA_PERIODS, ema_values, order_impact
from wyckoff.paper.lists import HELD_ID, MAX_LISTS, MAX_SYMBOLS, NAME_MAX, ListError, ListStore, PaperList
from wyckoff.paper.live import LiveMark, PaperLive
from wyckoff.paper.margin import MarginState, daily_interest, marginable
from wyckoff.paper.quotes import CloseSource, Quote, QuoteError, SecdefSource, quote
from wyckoff.paper.reasons import tag_catalog, tag_label, valid_tag
from wyckoff.paper.rules import OrderCheck, market_order_issue, price_band, ratio_pct
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import (MAX_RULES, _lock_of, AccountClosed, Balance, FillRow, ModifyError, NeedBars, Order,
                                 OrderNotFound, OrderRejected, PaperStore, QuoteUnavailable, State)
from wyckoff.paper.trades import build_trades, review, statement, trade_detail
from wyckoff.portfolio import NEAR_RULE_PCT, Rule

RuleBars = Callable[[str, str], list[dict[str, Any]]]     # (mã, ngày mua) -> nến 1D có chỉ báo
CheckRule = Callable[[str, "float | None", float, int, int], "float | None"]   # kiểm tra, chuẩn hóa giá trị quy tắc

HistoryPeriod = Literal["1m", "3m", "quarter", "all"]

MAX_QTY = 10_000_000
TRADE_NOTE_MAX = 500     # ký tự của ghi chú thương vụ ở tab Lịch sử
SPARK_MAX = 100      # số mã một lần hỏi đường giá nhỏ


class PaperTradeNoteBody(BaseModel):
    note: str = Field(max_length=TRADE_NOTE_MAX)     # chuỗi trống là xóa ghi chú


class PaperOrderBody(BaseModel):
    symbol: str = Field(min_length=1, max_length=10)
    side: Literal["buy", "sell"]
    kind: Literal["LO", "MTL", "ATO", "ATC"] = "LO"
    price: float | None = Field(default=None, gt=0, lt=10_000)      # nghìn đồng; MTL, ATO, ATC để trống
    quantity: int = Field(gt=0, le=MAX_QTY)
    tag: str | None = Field(default=None, max_length=32)     # lý do vào lệnh (wyckoff/paper/reasons.py), không bắt buộc
    margin: bool = False     # lệnh mua dùng Margin (tài khoản Tập luyện, mã được cấp margin)

    @model_validator(mode="after")
    def _tag_of_side(self) -> "PaperOrderBody":
        if not valid_tag(self.side, self.tag):
            raise ValueError("Lý do vào lệnh không hợp lệ.")
        return self


class PaperCheckBody(PaperOrderBody):
    """Kiểm tra lệnh; hai mức quy tắc bán định đặt kèm (% so với giá vốn) chỉ để ước tính lãi lỗ, không lưu."""
    loss_pct: float | None = Field(default=None, gt=0, lt=100)
    profit_pct: float | None = Field(default=None, gt=0, le=1000)


class PaperListBody(BaseModel):
    name: str = Field(min_length=1, max_length=200)      # độ dài thật kiểm ở `clean_name` (NAME_MAX sau khi gọn khoảng trắng)


class PaperListSymbolBody(BaseModel):
    symbol: str = Field(min_length=1, max_length=10)


class PaperTargetsBody(BaseModel):
    """Tỷ trọng muốn giữ, % tổng tài sản theo mã; mã không có thì giữ nguyên."""
    targets: dict[str, float] = Field(max_length=200)     # khoảng 0 tới 100 kiểm ở `rebalance_of` (NaN không trả được qua 422 của FastAPI)


class PaperConfirm(BaseModel):
    confirm: Literal[True]


class PaperModifyCheck(BaseModel):
    """Giá và khối lượng mới của lệnh LO đang chờ. Khối lượng là tổng muốn có, gồm phần đã khớp trước lúc sửa."""
    price: float = Field(gt=0, lt=10_000)        # nghìn đồng
    quantity: int = Field(gt=0, le=MAX_QTY)


class PaperModifyBody(PaperModifyCheck):
    confirm: Literal[True]


class PaperRuleBody(BaseModel):
    """Quy tắc bán của một mã trong tài khoản ảo: cùng trường với quy tắc ở Nắm giữ, chỉ loại tính từ chuỗi giá."""
    symbol: str = Field(min_length=1, max_length=10)
    kind: str = Field(max_length=32)
    value: float | None = None
    side: Literal["profit", "loss"] | None = None
    vol_min: float = Field(default=0.0, ge=0)
    min_sessions: int = Field(default=1, ge=1)
    period: int = Field(default=0, ge=0)

    @field_validator("period", mode="before")
    @classmethod
    def _no_period(cls, v: Any) -> Any:
        return 0 if v is None else v


def _quote_dict(q: Quote) -> dict[str, Any]:
    return {"symbol": q.symbol, "exchange": q.exchange, "session_day": q.session_day.isoformat(),
            "not_before": q.not_before.isoformat(timespec="minutes"), "ref": q.ref_k, "floor": q.floor_k,
            "ceiling": q.ceiling_k, "ref_source": q.ref_source, "last_close": q.last_close_k,
            "last_date": q.last_date.isoformat() if q.last_date else None, "kinds": list(q.kinds),
            "tick_bands": tick_bands(q.exchange)}


def margin_dict(m: MarginState, cfg: PaperConfig, *, allowed: bool) -> dict[str, Any]:
    """Margin của tài khoản cho thẻ KPI và công tắc Dùng Margin ở khung Đặt lệnh. `allowed`: tài khoản Tập luyện
    (tài khoản giải không dùng Margin). `power_marginable`: sức mua khi lệnh dùng Margin (2 lần tiền khả dụng). `daily_interest`: lãi tạm tính một ngày lịch trên dư nợ hiện tại."""
    return {"allowed": allowed, "debt": m.debt, "margin_value": m.margin_value, "nav": m.nav,
            "daily_interest": daily_interest(m.debt, cfg),
            "rtt_pct": m.rtt_pct, "status": m.status, "power_marginable": m.power_marginable, "power_cash": m.power_cash,
            "ratio_pct": cfg.margin_ratio_pct, "rate_pct": cfg.margin_rate_pct, "call_pct": cfg.margin_call_pct,
            "force_pct": cfg.margin_force_pct}


def _order_dict(o: Order, cfg: PaperConfig, replaced_by: int | None = None) -> dict[str, Any]:
    """`lock_vnd`: tiền còn phong tỏa của lệnh mua (đồng), `lock_shares`: cổ phiếu còn phong tỏa của lệnh bán; chỉ
    khác 0 khi lệnh còn chờ, để hộp xác nhận hủy hiện số hoàn lại mà giao diện không tự tính. `done`: đã khớp của cả
    chuỗi sửa (`prior_filled` + `filled`), nên `quantity` = `done` + `remaining`, trừ khi lệnh cũ khớp vượt tổng mới ngay
    trong lúc sửa: `done` > `quantity`, `remaining` = 0."""
    live = o.status == "pending"
    return {**asdict(o), "done": o.done, "remaining": o.remaining, "tag_label": tag_label(o.side, o.tag) if o.tag else None,
            "replaced_by": replaced_by, "lock_vnd": _lock_of(o, cfg) if live else 0,
            "lock_shares": o.remaining if live and o.side == "sell" else 0}


def _order_dicts(orders: list[Order], cfg: PaperConfig, fills: list[FillRow] | None = None) -> list[dict[str, Any]]:
    """Kèm `replaced_by`: lệnh mới thay lệnh đã sửa (cùng danh sách). `fills`: lệnh khớp của tài khoản, để mỗi lệnh có
    tổng giá trị khớp, phí, thuế và giá khớp bình quân (chi tiết phí khi bấm vào lệnh đã khớp)."""
    succ = {o.replaces: o.id for o in orders if o.replaces is not None}
    agg: dict[int, list[int]] = {}       # id lệnh -> [KL, giá trị, phí, thuế]
    for f in fills or []:
        x = agg.setdefault(f.order_id, [0, 0, 0, 0])
        x[0] += f.quantity
        x[1] += f.value
        x[2] += f.fee
        x[3] += f.tax
    out = []
    for o in orders:
        d = _order_dict(o, cfg, succ.get(o.id))
        q, value, fee, tax = agg.get(o.id, [0, 0, 0, 0])
        d.update(fill_value=value, fill_fee=fee, fill_tax=tax,
                 avg_fill_price=round(value / q / 1000, 4) if q else None)
        out.append(d)
    return out


def price_state(price: float | None, ref: float | None, floor: float | None, ceiling: float | None) -> str | None:
    """Trạng thái giá so với tham chiếu cho màu bảng điện: `ceiling`, `floor`, `ref` (đứng giá), `up`, `down`."""
    if price is None or ref is None:
        return None
    eps = 1e-9
    if ceiling is not None and price >= ceiling - eps:
        return "ceiling"
    if floor is not None and price <= floor + eps:
        return "floor"
    if abs(price - ref) < eps:
        return "ref"
    return "up" if price > ref else "down"


def summary(bal: Balance, capital: int, closes: Callable[[str], float | None], *,
            marks: Callable[[str, float | None], LiveMark | None] | None = None,
            today_fills: list[FillRow] | None = None,
            exchange_of: Callable[..., str | None] = lambda s, day=None: None) -> dict[str, Any]:
    """Thẻ tài sản và danh mục. Giá cổ phiếu theo đóng cửa gần nhất trong cache; thiếu giá thì tính theo giá vốn.

    `marks`: giá của phiên mới nhất của mã (`LiveMark`: trực tiếp, đã lưu, hoặc đóng cửa so với đóng cửa phiên trước),
    thay cho giá đóng cửa, kèm lãi lỗ trong phiên của từng mã = giá trị cuối phiên − số cổ phiếu đầu phiên × giá tham
    chiếu − tiền mua trong phiên (gồm phí) + tiền bán trong phiên (sau phí, thuế). `today_fills`: lệnh khớp các phiên
    gần đây; mỗi mã lấy lệnh cùng phiên với giá (`mark.session`, None là mọi lệnh truyền vào), lệnh của phiên sau đó
    được trừ khỏi số cổ phiếu cuối phiên. Tổng lãi lỗ trong phiên là `None` khi một mã cần tính không có giá, để không
    hiện con số thiếu. `exchange_of(mã, phiên)`: sàn của mã ở phiên của giá để tính trần, sàn và trạng thái giá (`price_state`)."""
    fills = today_fills or []
    recent = {f.symbol for f in fills}
    rows, stock_value, day_total, day_known = [], 0, 0, marks is not None
    sessions: set[str] = set()
    for sym in sorted(bal.positions):
        p = bal.positions[sym]
        maybe = bool(p.quantity) or sym in recent
        close = closes(sym) if maybe else None
        mark = marks(sym, close) if marks is not None and maybe else None
        mine = [f for f in fills if f.symbol == sym]
        later: list[FillRow] = []
        if mark is not None and mark.session is not None:
            later = [f for f in mine if f.session_date > mark.session]
            mine = [f for f in mine if f.session_date == mark.session]
        need = bool(p.quantity) or bool(mine)
        price = mark.price if mark else (close if p.quantity else None)
        value = round(p.quantity * price * 1000) if price is not None else p.cost_vnd
        stock_value += value if p.quantity else 0
        day = day_base = None
        if need and mark is not None and mark.ref:
            bq = sum(f.quantity for f in mine if f.side == "buy")
            sq = sum(f.quantity for f in mine if f.side == "sell")
            bc = sum(f.value + f.fee for f in mine if f.side == "buy")
            sp = sum(f.value - f.fee - f.tax for f in mine if f.side == "sell")
            end = p.quantity - sum(f.quantity if f.side == "buy" else -f.quantity for f in later)
            start = end - bq + sq
            day_base = start * mark.ref * 1000 + bc   # giá trị đầu phiên theo giá tham chiếu + tiền mua trong phiên
            day = round(end * mark.price * 1000 - day_base + sp)
            if mark.session:
                sessions.add(mark.session)
        if need:
            if day is None:
                day_known = False
            else:
                day_total += day
        ref = mark.ref if mark else None
        ex = exchange_of(sym, mark.session) if mark and ref else None
        floor, ceiling = price_band(ref, ex) if ref and ex else (None, None)
        unrealized = (value - p.cost_vnd) if p.quantity and price is not None else None
        rows.append({"symbol": sym, "quantity": p.quantity, "available": p.available, "pending": p.pending,
                     "margin_debt": bal.debts.get(sym, 0),   # dư nợ Margin gắn với mã (badge Vay Margin)
                     "locked": p.locked, "avg_cost": p.avg_cost_k, "cost_vnd": p.cost_vnd,
                     "close": close if p.quantity else None, "price": price,
                     "price_source": mark.source if mark else "close", "price_at": mark.updated if mark else None,
                     "ref": ref, "floor": floor, "ceiling": ceiling,
                     "price_state": price_state(price, ref, floor, ceiling) if p.quantity else None,
                     "market_value": value if p.quantity else 0,
                     "weight_pct": None,     # điền sau khi có tổng tài sản
                     "unrealized_vnd": unrealized, "unrealized_pct": ratio_pct(unrealized, p.cost_vnd),
                     "realized_vnd": p.realized_vnd, "realized_pct": ratio_pct(p.realized_vnd, p.sold_cost_vnd),
                     "day_pnl_vnd": day, "day_pnl_pct": ratio_pct(day, day_base),
                     "day_session": mark.session if mark and day is not None else None})
    total = bal.cash + stock_value - bal.debt      # NAV: tiền vay Margin nằm trong tiền mặt nên trừ dư nợ
    for row in rows:
        row["weight_pct"] = ratio_pct(row["market_value"], total) if row["quantity"] else None   # tỷ trọng trong tổng tài sản
    held = [r for r in rows if r["quantity"]]
    unrealized_total = sum(int(r["unrealized_vnd"] or 0) for r in held)
    return {"capital": capital, "cash": bal.cash, "locked": bal.locked, "pending_cash": bal.pending_cash,
            "available_cash": bal.available_cash,   # sức mua tiền mặt, gồm tiền bán chờ về T+2
            "withdrawable_cash": bal.withdrawable_cash,   # chỉ tiền đã về, không gồm tiền chờ về
            "stock_value": stock_value, "total": total, "debt": bal.debt,
            "pnl_vnd": total - capital, "pnl_pct": ratio_pct(total - capital, capital),
            # Lãi lỗ tạm tính của mọi mã đang giữ, % so với tổng giá vốn (dòng Tổng của bảng nắm giữ ở tab Tài sản)
            "unrealized_vnd": unrealized_total, "unrealized_pct": ratio_pct(unrealized_total, sum(r["cost_vnd"] for r in held)),
            "day_pnl_vnd": day_total if day_known else None,
            # % trong phiên so với tổng tài sản đầu phiên (mua bán trong phiên chỉ đổi tiền thành cổ phiếu)
            "day_pnl_pct": ratio_pct(day_total, total - day_total) if day_known else None,
            "day_session": max(sessions) if day_known and sessions else None, "positions": rows}


def paper_router(*, my_store: Callable[[str | None], PaperStore], cfg: PaperConfig, clock: Callable[[], datetime],
                 holidays: frozenset[date], bars: Callable[[str], list[dict[str, Any]]],
                 closes: CloseSource, secdef: Callable[[], SecdefSource],
                 throttle: Callable[[str, int, int, str], None], current_user: Callable[[], str],
                 clean_symbol: Callable[[str], str], rule_bars: RuleBars, catalog: Callable[[], list[dict[str, Any]]],
                 sma_periods: tuple[int, int], check_rule: CheckRule, rule_side: Callable[[str, str | None], str],
                 csv_file: Callable[[bytes, str], Response],
                 accounts: Callable[[], list[dict[str, Any]]] = lambda: [],
                 live: Callable[[], PaperLive | None] = lambda: None,
                 exchange_of: Callable[..., str | None] = lambda s, day=None: None,
                 name_of: Callable[[str], str | None] = lambda s: None,
                 index_closes: Callable[[], tuple[str | None, Closes]] = lambda: (None, []),
                 board_source: Callable[[], dict[str, Any]] = lambda: {"session_day": None, "rows": []},
                 board_depth: Callable[[list[dict[str, Any]]], dict[str, tuple[dict[str, Any], bool]]] = lambda rows: {},
                 lists: Callable[[], ListStore] | None = None,
                 minutes: Callable[[str, date], list[Any]] = lambda sym, day: [],
                 sparks: Callable[[list[str]], dict[str, list[float]]] = lambda syms: {},
                 candles: Callable[[str], list[dict[str, Any]]] = lambda sym: [],
                 ) -> APIRouter:
    """`my_store(account)`: tài khoản tập luyện khi `account` trống, tài khoản giải `account` (mã giải, #86) khi có.
    Mọi route đọc, ghi tài khoản nhận `?account=`; tài khoản giải đã kết thúc hay lệnh sau phiên cuối trả 409.
    `live()`: vòng khớp trong phiên (#85 giai đoạn 2) khi đã bật, để nạp lại sổ ngay khi đặt, hủy, sửa lệnh.
    `index_closes()`: (mã chỉ số, đóng cửa tăng dần) cho đường so sánh của tab Tài sản; rỗng thì không có đường.
    `board_source()`: giá cuối phiên mọi mã trong `cache/` cho tab Bảng giá (`wyckoff/paper/board.py`).
    `board_depth(rows)`: Bước giá theo mã cho các dòng đó, `(dữ liệu, trong phiên)`; route ghép bằng `merge_depth`.
    `sparks(mã)`: đóng cửa các phiên gần nhất cho đường giá nhỏ ở cột mã của trang Đặt lệnh.
    `candles(mã)`: nến ngày gần nhất trong `cache/` cho ngăn chi tiết của Bảng giá.
    `lists()`: danh mục tự tạo của người đang đăng nhập (`wyckoff/paper/lists.py`); thiếu thì không có route danh mục."""
    r = APIRouter()

    def list_store() -> ListStore:
        if lists is None:
            raise HTTPException(404, "Chưa bật danh mục.")
        return lists()

    def list_error(exc: ListError) -> HTTPException:
        return HTTPException({"not_found": 404, "invalid": 422}.get(exc.code, 409), str(exc))

    def list_dict(pl: PaperList) -> dict[str, Any]:
        return {"id": str(pl.id), "name": pl.name, "locked": False, "count": len(pl.symbols), "symbols": list(pl.symbols)}

    def held_symbols(account: str | None) -> list[str]:
        mine, now = my_store(account), clock()
        try:
            return mine.held(now)
        except AccountClosed as exc:
            raise closed(exc) from None

    def list_id(raw: str) -> int:
        if raw == HELD_ID:
            raise HTTPException(409, "Danh mục Nắm giữ do hệ thống tạo, không sửa được.")
        if not raw.isdigit():
            raise HTTPException(404, "Không có danh mục này.")
        return int(raw)

    def live_on() -> bool:
        """Lệnh LO, MTL của người đang đăng nhập được khớp trong phiên (phiên chơi thử vẫn khớp sau phiên)."""
        return live() is not None and not current_user().startswith("trial:")

    def covers(o: Order) -> bool:
        engine = live()
        return engine is not None and engine.covers(o)

    def poke() -> None:
        engine = live()
        if engine is not None:
            engine.poke()

    def closed(exc: AccountClosed) -> HTTPException:
        return HTTPException(409, str(exc))

    def rule_state(sym: str, bal: Balance, rules: list[Rule]) -> dict[str, Any]:
        """Trạng thái quy tắc của một mã; không có quy tắc thì không tải giá. Mã lỗi dữ liệu thì chỉ có tên quy tắc."""
        pos = bal.positions.get(sym)
        if not rules:
            return {"rules": [], "exit": NO_EXIT, "as_of": None, "held": bool(pos and pos.quantity)}
        try:
            rows = rule_bars(sym, pos.opened) if pos and pos.opened else []
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: không chặn cả trang
            rows = []
        return rule_rows(pos, rules, rows, catalog(), sma_periods, exchange_of(sym))

    def last_close(sym: str) -> float | None:
        try:
            rows = closes(sym)
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: tính theo giá vốn
            return None
        return rows[-1][1] if rows else None

    base_store = my_store

    def priced_store(account: str | None) -> PaperStore:
        """Store kèm giá đóng cửa gần nhất cho giá trị cổ phiếu ký quỹ của sức mua Margin."""
        mine = base_store(account)
        if mine.prices is None:
            mine.prices = last_close
        return mine

    my_store = priced_store

    def margin_ratio(sym: str) -> float:
        return cfg.margin_ratio_pct if marginable(sym, cfg) else 0.0

    def day_marks(mine: PaperStore, engine: PaperLive | None,
                  symbols: set[str]) -> Callable[[str, float | None], LiveMark | None]:
        """Giá phiên mới nhất của từng mã cho lãi lỗ trong phiên: giá khớp trực tiếp (ghi lại vào `paper_day_marks`),
        rồi giá trực tiếp đã ghi của phiên mà cache chưa có nến, rồi đóng cửa cuối trong cache so với phiên trước."""
        today = clock().astimezone(TZ).date()
        try:
            saved = mine.day_marks(symbols)
        except Exception:  # noqa: BLE001 - thiếu giá đã lưu thì vẫn tính theo cache
            saved = {}

        def mark(sym: str, close: float | None) -> LiveMark | None:
            if engine is not None:
                m = engine.mark(sym, close)
                if m is not None and m.ref:
                    try:
                        mine.save_day_mark(sym, today, m.price, m.ref, m.updated)
                    except Exception:  # noqa: BLE001 - không ghi được thì lần sau ghi
                        pass
                    return replace(m, session=today.isoformat(), source="live")
            try:
                rows = closes(sym)
            except Exception:  # noqa: BLE001 - mã mất dữ liệu
                rows = []
            s = saved.get(sym.upper())
            if s is not None and (not rows or s[0] > rows[-1][0]):
                return LiveMark(s[1], s[2], s[3], s[0].isoformat(), "saved")
            if len(rows) >= 2:
                return LiveMark(rows[-1][1], rows[-2][1], None, rows[-1][0].isoformat(), "close")
            return None

        return mark

    def get_quote(sym: str, kind: str) -> Quote:
        try:
            return quote(sym, kind, clock(), closes=closes, secdef=secdef(), holidays=holidays)
        except QuoteError as exc:
            raise HTTPException(422, str(exc)) from None

    @r.get("/api/paper")
    def paper_overview(account: str | None = None) -> dict[str, Any]:
        mine, now = my_store(account), clock()
        try:
            st = mine.state(now)      # tài khoản, số dư, lệnh khớp: một lượt đọc thay cho ba
        except AccountClosed as exc:
            raise closed(exc) from None
        acc, bal, fills = st.account, st.balance, st.fills
        mine.log_event("open", now)
        orders = mine.orders(limit=100)
        today = now.date().isoformat()
        recent = [d for d in _order_dicts(orders, cfg, fills) if d["status"] == "pending" or d["placed_at"][:10] == today
                  or (d["closed_at"] or "")[:10] == today]
        # Giá trực tiếp của danh mục: cùng điều kiện với khớp trong phiên; tài khoản giải đã kết thúc giữ giá phiên cuối
        engine = live() if live_on() and not acc.closed_at else None
        # Lãi lỗ trong phiên luôn tính: giá trực tiếp khi có, không thì giá đã lưu hoặc đóng cửa so với phiên trước
        since = (now.astimezone(TZ).date() - timedelta(days=14)).isoformat()
        fills_recent = [f for f in fills if f.session_date >= since]
        held = {s for s, p in bal.positions.items() if p.quantity} | {f.symbol for f in fills_recent}
        # Lệnh chờ cũng cần thị giá hiện tại (cột Giá của tab Lệnh chờ khớp): nghe thêm các mã đó
        waiting = {d["symbol"] for d in recent if d["status"] == "pending"}
        if engine is not None:
            engine.watch(held | waiting)
        marks = day_marks(mine, engine, held | waiting)
        for d in recent:
            m = marks(d["symbol"], last_close(d["symbol"])) if d["status"] == "pending" else None
            d["market_price"] = m.price if m else None
        out = summary(bal, acc.capital, last_close, marks=marks, today_fills=fills_recent, exchange_of=exchange_of)
        rules = mine.rules(now)
        for row in out["positions"]:     # nhãn Chốt lãi / Chốt lỗ của mã đang giữ
            mine_rules = [x for x in rules if x.symbol == row["symbol"]]
            state = rule_state(row["symbol"], bal, mine_rules) if row["quantity"] else None
            # Quy tắc đang đạt hoặc gần đạt (tooltip của nhãn Chốt lãi / Chốt lỗ): tên và ngưỡng, không có giá vốn
            hits = [{k: r.get(k) for k in ("side", "label", "met", "near", "threshold", "trigger", "threshold_text", "now_type")}
                    for r in (state["rules"] if state else []) if r.get("met") or r.get("near")]
            row.update(rule_count=len(mine_rules), exit=state["exit"] if state else NO_EXIT, exit_rules=hits)
        contest = next((a for a in accounts() if a["code"] == account), None) if account else None
        out["margin"] = margin_dict(mine.margin_of(acc, bal, last_close), cfg, allowed=not account)
        return {**out, "account": asdict(acc), "resets": mine.resets() if not account else 0, "contest": contest,
                "orders": recent, "as_of": now.isoformat(timespec="seconds"),
                "live_matching": live_on(),     # khớp trong phiên qua WebSocket (#85 giai đoạn 2)
                "live_prices": engine is not None and engine.in_session(now),   # giá danh mục đang theo phiên
                "config": {"fee_pct": cfg.fee_pct, "sell_tax_pct": cfg.sell_tax_pct, "liquidity_pct": cfg.liquidity_pct,
                           "max_open_orders": cfg.max_open_orders, "settle_days": cfg.settle_days,
                           "settle_time": cfg.settle_time, "capital_vnd": cfg.capital_vnd,
                           "reason_tags": tag_catalog()}}

    @r.get("/api/paper/quote/{symbol}")
    def paper_quote(symbol: str, kind: Literal["LO", "MTL", "ATO", "ATC"] = "LO") -> dict[str, Any]:
        """`kind_issue`: vì sao lúc này sàn chưa nhận loại lệnh đang chọn (chỉ MTL ngoài đợt khớp liên tục), để phiếu báo sớm."""
        q = get_quote(clean_symbol(symbol), kind)
        issue = market_order_issue(clock(), q.exchange, holidays) if kind == "MTL" and kind in q.kinds else None
        return {**_quote_dict(q), "margin_ratio_pct": margin_ratio(q.symbol), "kind_issue": issue}

    @r.post("/api/paper/orders/check")
    def paper_check(body: PaperCheckBody, account: str | None = None) -> dict[str, Any]:
        """Kiểm tra lệnh, không lưu lệnh. `impact`: tài khoản trước và sau lệnh (`wyckoff/paper/impact.py`)."""
        q = get_quote(clean_symbol(body.symbol), body.kind)
        mine, now = my_store(account), clock()
        try:
            check = mine.check(q.symbol, q.exchange, body.side, body.kind, body.price, body.quantity,
                               ref_k=q.ref_k, now=now, margin=body.margin)
            bal = mine.balance(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        return {"checks": check.checks, "ok": check.ok, "lock_vnd": check.lock_vnd, "lock_shares": check.lock_shares,
                "margin_vnd": check.margin_vnd, "impact": impact_of(mine, bal, q, body, check),
                "quote": {**_quote_dict(q), "margin_ratio_pct": margin_ratio(q.symbol)}}

    def impact_of(mine: PaperStore, bal: Balance, q: Quote, body: PaperCheckBody, check: OrderCheck) -> dict[str, Any] | None:
        """Tổng tài sản tính như ở `/api/paper` (cùng nguồn giá). Lệnh LO thiếu giá, sai bước giá hoặc ngoài trần sàn thì
        không ước tính: lệnh đó không thể khớp."""
        price = body.price if body.kind == "LO" else (q.ceiling_k if body.side == "buy" else q.ref_k)
        if price is None or any(c["name"] in ("tick", "band") and c["status"] == "fail" for c in check.checks):
            return None
        held = {s for s, p in bal.positions.items() if p.quantity} | {q.symbol}
        marks = day_marks(mine, live() if live_on() else None, held)
        nav = summary(bal, 0, last_close, marks=marks)["total"]
        mark = marks(q.symbol, last_close(q.symbol))
        return order_impact(bal, nav_vnd=nav, symbol=q.symbol, side=body.side, price_k=price,
                            mark_k=mark.price if mark else None, quantity=body.quantity, lock_vnd=check.lock_vnd,
                            exchange=q.exchange, cfg=cfg, loss_pct=body.loss_pct, profit_pct=body.profit_pct)

    @r.post("/api/paper/orders", status_code=201)
    def paper_place(body: PaperOrderBody, account: str | None = None) -> dict[str, Any]:
        throttle(f"paper:{current_user()}", 60, 60, "Đặt lệnh quá nhiều lần, thử lại sau một phút.")
        q = get_quote(clean_symbol(body.symbol), body.kind)
        mine, now = my_store(account), clock()
        try:
            o = mine.place(q.symbol, q.exchange, body.side, body.kind, body.price, body.quantity, ref_k=q.ref_k, now=now,
                           tag=body.tag, margin=body.margin)
        except OrderRejected as exc:
            raise HTTPException(422, str(exc)) from None
        except AccountClosed as exc:
            raise closed(exc) from None
        mine.log_event("order", now)
        # Phễu kích hoạt: chỉ loại tài khoản, không mã, chiều, giá, khối lượng (dữ liệu riêng)
        telemetry.track_event("paper_order_placed", current_user(), account="contest" if account else "practice",
                              trial=current_user().startswith("trial:"))
        poke()
        return _order_dict(o, cfg)

    QUOTE_MSG = "Chưa lấy được giá khớp của phiên, lệnh vẫn đang chờ. Thử lại sau ít giây."

    def with_minutes(run: Callable[[list[Any] | None], Any]) -> Any:
        """Chạy thao tác hủy, sửa lệnh trong phiên. Cần nến phút thì tải rồi chạy lại (store chưa ghi gì khi ném
        `NeedBars`). Lỗi tải nến hoặc nến chưa đủ thì 503: lệnh giữ nguyên, người dùng thử lại."""
        try:
            return run(None)
        except NeedBars as need:
            try:
                bars = minutes(need.symbol, need.day)
            except Exception:  # noqa: BLE001 - DNSE lỗi, giữ lệnh
                raise HTTPException(503, QUOTE_MSG) from None
            try:
                return run(bars)
            except QuoteUnavailable:
                raise HTTPException(503, QUOTE_MSG) from None

    @r.delete("/api/paper/orders/{order_id}")
    def paper_cancel(order_id: int) -> dict[str, Any]:
        mine, now = my_store(None), clock()   # lệnh tìm theo id và người dùng
        try:
            o = with_minutes(lambda bars: mine.cancel(order_id, now, live=covers, bars=bars))
            poke()
            return _order_dict(o, cfg)
        except OrderNotFound:
            raise HTTPException(404, "Không có lệnh này.") from None
        except ValueError as exc:      # lệnh đã đóng hoặc đã hủy
            raise HTTPException(409, str(exc)) from None

    def modify_errors(fn: Callable[[], Any]) -> Any:
        try:
            return fn()
        except OrderNotFound:
            raise HTTPException(404, "Không có lệnh này.") from None
        except OrderRejected as exc:
            raise HTTPException(422, str(exc)) from None
        except AccountClosed as exc:
            raise closed(exc) from None
        except ModifyError as exc:     # đã khớp xong, đã hủy, không phải LO, phiên đã đóng, tổng không hơn phần đã khớp
            raise HTTPException(409, str(exc)) from None

    @r.post("/api/paper/orders/{order_id}/modify/check")
    def paper_modify_check(order_id: int, body: PaperModifyCheck, account: str | None = None) -> dict[str, Any]:
        check = modify_errors(lambda: my_store(account).check_modify(order_id, body.price, body.quantity, clock()))
        return {"checks": check.checks, "ok": check.ok, "lock_vnd": check.lock_vnd, "lock_shares": check.lock_shares}

    @r.post("/api/paper/orders/{order_id}/modify", status_code=201)
    def paper_modify(order_id: int, body: PaperModifyBody, account: str | None = None) -> dict[str, Any]:
        """Sửa lệnh: hủy phần chưa khớp của lệnh cũ, trả lệnh mới (`replaces` là id lệnh cũ)."""
        throttle(f"paper:{current_user()}", 60, 60, "Đặt lệnh quá nhiều lần, thử lại sau một phút.")
        mine, now = my_store(account), clock()
        o = modify_errors(lambda: with_minutes(
            lambda bars: mine.modify(order_id, body.price, body.quantity, now, live=covers, bars=bars)))
        mine.log_event("order", now)
        poke()
        return _order_dict(o, cfg)

    @r.get("/api/paper/lists")
    def paper_lists(account: str | None = None) -> dict[str, Any]:
        """Danh mục của người dùng, **Nắm giữ** (theo vị thế của tài khoản đang xem, khóa) luôn đứng đầu."""
        held = held_symbols(account)
        mine = [list_dict(x) for x in list_store().all()]
        return {"lists": [{"id": HELD_ID, "name": "Nắm giữ", "locked": True, "count": len(held), "symbols": held}, *mine],
                "limits": {"lists": MAX_LISTS, "symbols": MAX_SYMBOLS, "name": NAME_MAX}}

    @r.post("/api/paper/lists", status_code=201)
    def paper_list_create(body: PaperListBody) -> dict[str, Any]:
        throttle(f"paper-lists:{current_user()}", 30, 60, "Thao tác danh mục quá nhiều lần, thử lại sau một phút.")
        try:
            return list_dict(list_store().create(body.name, clock().astimezone(TZ).date().isoformat()))
        except ListError as exc:
            raise list_error(exc) from None

    @r.put("/api/paper/lists/{lid}")
    def paper_list_rename(lid: str, body: PaperListBody) -> dict[str, Any]:
        try:
            return list_dict(list_store().rename(list_id(lid), body.name))
        except ListError as exc:
            raise list_error(exc) from None

    @r.delete("/api/paper/lists/{lid}", status_code=204)
    def paper_list_delete(lid: str) -> None:
        try:
            list_store().delete(list_id(lid))
        except ListError as exc:
            raise list_error(exc) from None

    @r.post("/api/paper/lists/{lid}/symbols", status_code=201)
    def paper_list_add(lid: str, body: PaperListSymbolBody) -> dict[str, Any]:
        throttle(f"paper-lists:{current_user()}", 120, 60, "Thao tác danh mục quá nhiều lần, thử lại sau một phút.")
        sym, n = clean_symbol(body.symbol), list_id(lid)
        if sym not in {row["symbol"] for row in board_source()["rows"]}:
            raise HTTPException(422, f"{sym} chưa có trong bảng giá.")
        try:
            return list_dict(list_store().add_symbol(n, sym, clock().astimezone(TZ).date().isoformat()))
        except ListError as exc:
            raise list_error(exc) from None

    @r.delete("/api/paper/lists/{lid}/symbols/{symbol}")
    def paper_list_remove(lid: str, symbol: str) -> dict[str, Any]:
        try:
            return list_dict(list_store().remove_symbol(list_id(lid), clean_symbol(symbol)))
        except ListError as exc:
            raise list_error(exc) from None

    @r.get("/api/paper/board")
    def paper_board(group: Literal["all", "vn30", "vn100", "hose", "upcom", "held", "list", "hnx", "hnx30"] = "all",
                    account: str | None = None, list_ref: str | None = Query(default=None, alias="list")) -> dict[str, Any]:
        """Tab Bảng giá: giá cuối phiên kiểu bảng điện, lọc theo nhóm; `held`: mã tài khoản đang xem đang giữ; `vn100`: rổ
        `vn100_symbols` của config/paper.yaml. `hnx`, `hnx30` chỉ còn cho trang mở từ trước 28/12/2026 (HNX ngừng giao dịch cổ
        phiếu): không có mã nào.
        Không trả số lượng, giá vốn: chỉ cờ `held` để tô dòng và lọc."""
        mine, now = my_store(account), clock()
        try:
            held = set(mine.held(now))
        except AccountClosed as exc:
            raise closed(exc) from None
        data = board_source()
        vn30 = set(cfg.margin_symbols)
        vn100 = set(cfg.vn100_symbols)
        in_list: set[str] = set()
        if group == "list":      # danh mục tự tạo (?list=<id>) hoặc Nắm giữ (?list=held)
            if list_ref == HELD_ID:
                in_list = held
            elif list_ref and list_ref.isdigit():
                try:
                    in_list = set(list_store().get(int(list_ref)).symbols)
                except ListError as exc:
                    raise list_error(exc) from None
            else:
                raise HTTPException(422, "Thiếu danh mục (tham số list).")
        picked = [row for row in data["rows"]
                  if group == "all" or (group == "vn30" and row["symbol"] in vn30) or (group == "vn100" and row["symbol"] in vn100)
                  or (group == "list" and row["symbol"] in in_list)
                  or (group == "held" and row["symbol"] in held) or (row["exchange"] or "").lower() == group]
        depth = board_depth(picked)
        rows = []
        for row in picked:
            sym = row["symbol"]
            if sym in depth:
                row = merge_depth(row, depth[sym][0], live=depth[sym][1])
            band = (row["ref"], row["floor"], row["ceiling"])
            rows.append({**row, "held": sym in held, "vn30": sym in vn30, "price_state": price_state(row["price"], *band),
                         "high_state": price_state(row["high"], *band), "low_state": price_state(row["low"], *band),
                         "bid": [{**x, "state": price_state(x["price"], *band)} for x in row["bid"]],
                         "offer": [{**x, "state": price_state(x["price"], *band)} for x in row["offer"]]})
        session_day = max([data["session_day"] or "", *(r["session"] for r in rows if r["live"])]) or None
        rows = [finish_row(r, session_day) for r in rows]
        return {"group": group, "list": list_ref if group == "list" else None, "session_day": session_day, "rows": rows,
                "counts": {"held": len(held)}, "as_of": now.isoformat(timespec="seconds"),
                "liquidity": {"groups": list(LIQUID_GROUPS), "min_value_bn": LIQUID_MIN_VALUE_BN,
                              "sessions": LIQUID_SESSIONS}}

    def book_of(account: str | None) -> tuple[PaperStore, datetime, State, PaperLive | None, dict[str, Any]]:
        """Tài khoản kèm `summary` theo giá mới nhất, dùng chung cho tab Tài sản và Danh mục để hai tab cùng số."""
        mine, now = my_store(account), clock()
        try:
            st = mine.state(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        engine = live() if live_on() and not st.account.closed_at else None
        since = (now.astimezone(TZ).date() - timedelta(days=14)).isoformat()
        fills_recent = [f for f in st.fills if f.session_date >= since]
        held = {s for s, p in st.balance.positions.items() if p.quantity} | {f.symbol for f in fills_recent}
        s = summary(st.balance, st.account.capital, last_close, marks=day_marks(mine, engine, held),
                    today_fills=fills_recent, exchange_of=exchange_of)
        return mine, now, st, engine, s

    def index_series() -> tuple[str | None, Closes]:
        try:
            return index_closes()
        except Exception:  # noqa: BLE001 - thiếu chỉ số: không có đường so sánh, độ nhạy
            return None, []

    def assets_of(period: str, account: str | None) -> dict[str, Any]:
        mine, now, st, _, s = book_of(account)
        acc, fills = st.account, st.fills
        idx_symbol, idx = index_series()
        today = now.astimezone(TZ).date()
        if acc.closed_at:     # tài khoản giải đã kết thúc: dừng ở ngày đóng
            today = min(today, datetime.fromisoformat(acc.closed_at).astimezone(TZ).date())
        opened = datetime.fromisoformat(acc.created).astimezone(TZ).date()
        return {**analytics(period=period, capital=acc.capital, opened=opened, today=today, summary=s,
                            ledger=mine.ledger(), fills=fills, closes=closes, index=idx, index_symbol=idx_symbol,
                            now=now, name_of=name_of),
                "as_of": now.isoformat(timespec="seconds")}

    @r.get("/api/paper/assets")
    def paper_assets(period: Literal["7d", "1m", "3m", "quarter", "all"] = "1m",
                     account: str | None = None) -> dict[str, Any]:
        """Tab Tài sản: NAV theo phiên (kèm VN-Index quy đổi), cơ cấu, nguồn gốc lãi lỗ, rủi ro, biến động theo phiên."""
        return assets_of(period, account)

    def rebalance_of(account: str | None, targets: dict[str, float] | None, save: bool = False) -> dict[str, Any]:
        """`targets` None thì dùng tỷ trọng đã lưu. Chỉ giữ mã đang nắm giữ; mã đã bán hết thì bỏ qua."""
        mine, now, st, _, s = book_of(account)
        if st.account.closed_at is not None:
            raise HTTPException(409, "Tài khoản giải đã đóng, chỉ còn để xem.")
        if targets and not all(0 <= v <= 100 for v in targets.values()):
            raise HTTPException(422, "Tỷ trọng phải từ 0 tới 100%.")
        held = {p["symbol"] for p in s["positions"] if p["quantity"]}
        saved = mine.targets(now, {k: st.balance.positions[k].opened or "" for k in held})
        use = saved if targets is None else {k: v for k, v in ((clean_symbol(k), v) for k, v in targets.items()) if k in held}
        if save:
            try:
                mine.set_targets(use, now)
            except AccountClosed as exc:
                raise closed(exc) from None
            saved = use
        return {**rebalance.plan(s, use, mine.open_orders(now), cfg, exchange_of), "saved": saved,
                "as_of": now.isoformat(timespec="seconds")}

    @r.get("/api/paper/rebalance")
    def paper_rebalance(account: str | None = None) -> dict[str, Any]:
        """Phương án theo tỷ trọng đã lưu. Không đặt lệnh. Dữ liệu riêng."""
        return rebalance_of(account, None)

    @r.post("/api/paper/rebalance")
    def paper_rebalance_preview(body: PaperTargetsBody, account: str | None = None) -> dict[str, Any]:
        """Phương án theo tỷ trọng đang kéo, không lưu, không đặt lệnh."""
        return rebalance_of(account, body.targets)

    @r.put("/api/paper/rebalance")
    def paper_rebalance_save(body: PaperTargetsBody, account: str | None = None) -> dict[str, Any]:
        """Lưu tỷ trọng muốn giữ của tài khoản đang chọn (thay toàn bộ, trống là xóa). Không đặt lệnh."""
        return rebalance_of(account, body.targets, save=True)

    @r.get("/api/paper/scenario")
    def paper_scenario(account: str | None = None) -> dict[str, Any]:
        """Danh mục thay đổi ra sao nếu VN-Index đổi từ -20% tới +20%, và mức đi cùng nhau của các mã. Dữ liệu riêng."""
        _, now, st, _, s = book_of(account)
        until = datetime.fromisoformat(st.account.closed_at).astimezone(TZ).date() if st.account.closed_at else None
        return {**sc.scenario(s, closes, index_series()[1], until), "as_of": now.isoformat(timespec="seconds")}

    @r.get("/api/paper/portfolio")
    def paper_portfolio(account: str | None = None) -> dict[str, Any]:
        """Tab Danh mục: mã đang giữ, khoảng cách tới mức chốt lãi, chốt lỗ tự đặt, việc cần xem lại. Dữ liệu riêng."""
        mine, now, st, engine, s = book_of(account)
        bal, held = st.balance, [p["symbol"] for p in s["positions"] if p["quantity"]]
        if engine is not None:
            engine.watch(held)      # trang tải lại trong phiên: giữ giá trực tiếp của các mã này
        rules = mine.rules(now)
        until = datetime.fromisoformat(st.account.closed_at).astimezone(TZ).date() if st.account.closed_at else None
        states = {sym: rule_state(sym, bal, [x for x in rules if x.symbol == sym]) for sym in held}
        idx = index_series()[1]
        opened = datetime.fromisoformat(st.account.created).astimezone(TZ).date()
        navs = nav_points(opened=opened, today=min(until or date.max, now.astimezone(TZ).date()), summary=s,
                          ledger=mine.ledger(), fills=st.fills, closes=closes, index=idx) if held else []
        return {**portfolio(summary=s, balance=bal, fills=st.fills, states=states, closes=closes, index=idx,
                            cfg=cfg, name_of=name_of, until=until, exchange_of=exchange_of, navs=navs,
                            volumes=lambda x: session_volumes(bars(x))),
                "as_of": now.isoformat(timespec="seconds"), "closed": st.account.closed_at is not None,
                "max_rules": MAX_RULES, "near_pct": NEAR_RULE_PCT, "fee_pct": cfg.fee_pct, "sell_tax_pct": cfg.sell_tax_pct,
                "live_prices": engine is not None and engine.in_session(now)}

    @r.get("/api/paper/orders")
    def paper_orders(status: Literal["all", "open", "done"] = "all", account: str | None = None) -> dict[str, Any]:
        orders = my_store(account).orders(limit=500)
        if status == "open":
            orders = [o for o in orders if o.status == "pending"]
        elif status == "done":
            orders = [o for o in orders if o.status != "pending"]
        return {"orders": _order_dicts(orders, cfg, my_store(account).fills())}

    def trades_of(mine: PaperStore, fills: list[FillRow], closed_at: str | None, now: datetime) -> tuple[list[dict[str, Any]], date]:
        """Mọi thương vụ của tài khoản và ngày cuối của kỳ (tài khoản giải đã kết thúc: ngày đóng)."""
        today = now.astimezone(TZ).date()
        if closed_at:
            today = min(today, datetime.fromisoformat(closed_at).astimezone(TZ).date())
        return build_trades(fills, mine.rights(), mine.order_tags(), lambda s: bars_until(s, today), today=today,
                            holidays=holidays, notes=mine.trade_notes()), today

    def bars_until(sym: str, day: date) -> list[dict[str, Any]]:
        return [b for b in bars(sym) if str(b["t"])[:10] <= day.isoformat()]

    def review_of(mine: PaperStore, period: str, symbol: str | None) -> tuple[Any, dict[str, Any]]:
        now = clock()
        try:
            st = mine.state(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        rows, today = trades_of(mine, st.fills, st.account.closed_at, now)
        opened = datetime.fromisoformat(st.account.created).astimezone(TZ).date()
        return st, review(trades=rows, fills=st.fills, sold=st.balance.sold, period=period,
                          symbol=clean_symbol(symbol) if symbol else None, opened=opened, today=today)

    @r.get("/api/paper/history")
    def paper_history(period: HistoryPeriod = "all", symbol: str | None = Query(default=None, max_length=10),
                      account: str | None = None) -> dict[str, Any]:
        """Tab Lịch sử. `review`: số liệu và thương vụ theo kỳ, mã (`wyckoff/paper/trades.py`); lệnh khớp, sổ cái trả đủ."""
        mine = my_store(account)
        st, view = review_of(mine, period, symbol)
        acc, bal, ledger = st.account, st.balance, mine.ledger()
        realized = [{"symbol": s, "realized_vnd": p.realized_vnd, "realized_pct": ratio_pct(p.realized_vnd, p.sold_cost_vnd),
                     "sold_cost_vnd": p.sold_cost_vnd} for s, p in sorted(bal.positions.items()) if p.realized_vnd]
        realized_total = sum(x["realized_vnd"] for x in realized)
        return {"account": asdict(acc), "rights": mine.rights(), "ledger": ledger, "fills": [asdict(f) for f in st.fills],
                "realized": realized, "realized_total": realized_total,
                "realized_total_pct": ratio_pct(realized_total, sum(x["sold_cost_vnd"] for x in realized)),
                "reasons": mine.reason_stats(), "margin_rate_pct": cfg.margin_rate_pct,
                "review": view, "statement": statement(ledger), "as_of": clock().isoformat(timespec="seconds")}

    @r.get("/api/paper/trades/{order_id}")
    def paper_trade(order_id: int, account: str | None = None) -> dict[str, Any]:
        """Một thương vụ (mã lệnh mua) kèm giá đóng cửa quanh lúc giữ, cho ngăn chi tiết của tab Lịch sử."""
        mine, now = my_store(account), clock()
        try:
            st = mine.state(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        rows, today = trades_of(mine, st.fills, st.account.closed_at, now)
        row = next((t for t in rows if t["id"] == order_id), None)
        if row is None:
            raise HTTPException(404, "Không có thương vụ này.")
        return trade_detail(row, lambda s: bars_until(s, today))

    @r.put("/api/paper/trades/{order_id}/note")
    def paper_trade_note(order_id: int, body: PaperTradeNoteBody, account: str | None = None) -> dict[str, Any]:
        """Ghi chú của người dùng cho một thương vụ của chính mình. Dữ liệu riêng: không gửi LLM, không vào cảnh báo."""
        note = body.note.replace("\x00", "").strip()      # Postgres không lưu ký tự NUL
        if not my_store(account).set_trade_note(order_id, note, clock()):
            raise HTTPException(404, "Không có thương vụ này.")
        return {"id": order_id, "note": note or None}

    @r.post("/api/paper/reset")
    def paper_reset(body: PaperConfirm) -> dict[str, Any]:
        mine, now = my_store(None), clock()   # chỉ tài khoản tập luyện
        acc = mine.reset(now)
        mine.log_event("reset", now)
        return {"account": asdict(acc), "resets": mine.resets()}

    # Quy tắc bán (#85 bước 6): gắn với mã trong tài khoản ảo đang mở; đặt lại vốn thì bắt đầu trống
    # Xem trước khai báo trước route theo mã để "preview" không bị hiểu là mã
    @r.get("/api/paper/rules/preview")
    def paper_rule_preview(symbol: str, kind: str, value: float | None = None, side: Literal["profit", "loss"] | None = None,
                           vol_min: float = 0.0, min_sessions: int = 1, period: int = 0,
                           account: str | None = None) -> dict[str, Any]:
        """Xem trước mức kích hoạt và trạng thái của một quy tắc chưa lưu, theo vị thế của tài khoản ảo; không lưu."""
        sym = clean_symbol(symbol)
        if kind not in PRICE_KINDS:
            raise HTTPException(422, "Loại quy tắc này chưa dùng được ở Đầu tư giả lập (cần dữ liệu cấu trúc hoặc chỉ số).")
        value = check_rule(kind, value, vol_min, min_sessions, period)
        rule = Rule(0, sym, kind, value, rule_side(kind, side), False, vol_min, min_sessions, period)
        mine, now = my_store(account), clock()
        try:
            pos = mine.balance(now).positions.get(sym)
        except AccountClosed as exc:
            raise closed(exc) from None
        day = pos.opened if pos and pos.quantity and pos.opened else now.date().isoformat()
        try:
            bars = rule_bars(sym, day)
            return preview_row(pos, rule, bars, catalog(), sma_periods, exchange_of(sym))
        except Exception as exc:  # noqa: BLE001 - mã mất dữ liệu: báo trong hộp, không chặn lưu
            raise HTTPException(422, "Chưa có dữ liệu giá của mã này để xem trước.") from exc

    @r.get("/api/paper/rules")
    def paper_rules_overview(account: str | None = None) -> dict[str, Any]:
        """Tab Quy tắc bán: mọi mã đang giữ của tài khoản đang chọn, mỗi mã có vị thế (khối lượng, giá vốn, giá đóng cửa
        gần nhất, lãi lỗ tạm tính) và trạng thái quy tắc như `/api/paper/rules/{mã}`. Mã có quy tắc đặt trước mà chưa
        giữ ở `pending`. Dữ liệu riêng của chính người dùng; không gửi đi đâu khác."""
        mine, now = my_store(account), clock()
        try:
            st = mine.state(now)
            rules = mine.rules(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        bal = st.balance
        by_symbol: dict[str, list[Rule]] = {}
        for x in rules:
            by_symbol.setdefault(x.symbol, []).append(x)
        positions = []
        for sym, pos in sorted(bal.positions.items()):
            if pos.quantity <= 0:
                continue
            state = rule_state(sym, bal, by_symbol.get(sym, []))
            close = last_close(sym)
            pnl = to_vnd(close) * pos.quantity - pos.cost_vnd if close is not None else None
            positions.append({"symbol": sym, "name": name_of(sym), "quantity": pos.quantity, "available": pos.available,
                              "avg_cost": pos.avg_cost_k, "close": close, "opened": pos.opened, "pnl_vnd": pnl,
                              "pnl_pct": ratio_pct(pnl, pos.cost_vnd) if pnl is not None else None, **state})
        held = {p["symbol"] for p in positions}
        pending = [{"symbol": sym, **rule_state(sym, bal, mine_rules)}
                   for sym, mine_rules in sorted(by_symbol.items()) if sym not in held]
        return {"positions": positions, "pending": pending, "max": MAX_RULES, "near_pct": NEAR_RULE_PCT,
                "closed": st.account.closed_at is not None, "catalog": price_catalog(catalog())}

    @r.get("/api/paper/rules/{symbol}")
    def paper_rules(symbol: str, account: str | None = None) -> dict[str, Any]:
        sym = clean_symbol(symbol)
        mine, now = my_store(account), clock()
        try:
            state = rule_state(sym, mine.balance(now), mine.rules(now, sym))
        except AccountClosed as exc:
            raise closed(exc) from None
        return {"symbol": sym, **state, "max": MAX_RULES, "catalog": price_catalog(catalog())}

    def rule_of(body: PaperRuleBody, sym: str) -> Rule:
        if body.kind not in PRICE_KINDS:
            raise HTTPException(422, "Loại quy tắc này chưa dùng được ở Đầu tư giả lập (cần dữ liệu cấu trúc hoặc chỉ số).")
        value = check_rule(body.kind, body.value, body.vol_min, body.min_sessions, body.period)
        return Rule(0, sym, body.kind, value, rule_side(body.kind, body.side), False, body.vol_min, body.min_sessions,
                    body.period)

    @r.post("/api/paper/rules", status_code=201)
    def paper_add_rule(body: PaperRuleBody, account: str | None = None) -> dict[str, Any]:
        rule = rule_of(body, clean_symbol(body.symbol))
        try:
            return asdict(my_store(account).add_rule(rule, clock()))
        except AccountClosed as exc:
            raise closed(exc) from None
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    @r.put("/api/paper/rules/{rule_id}")
    def paper_update_rule(rule_id: int, body: PaperRuleBody, account: str | None = None) -> dict[str, Any]:
        """Sửa thông số một quy tắc của tài khoản đang chọn; mã không đổi (khác mã của quy tắc thì 422). Quy tắc của
        người khác hay tài khoản khác: 404; tài khoản giải đã đóng: 409."""
        rule = rule_of(body, clean_symbol(body.symbol))
        try:
            mine = my_store(account)
            now = clock()
            current = next((x for x in mine.rules(now) if x.id == rule_id), None)
            if current is None:
                raise HTTPException(404, "Không có quy tắc này.")
            if current.symbol != rule.symbol:
                raise HTTPException(422, "Không đổi được mã của quy tắc; xóa rồi thêm quy tắc cho mã khác.")
            out = mine.update_rule(rule_id, rule, now)
        except AccountClosed as exc:
            raise closed(exc) from None
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        if out is None:
            raise HTTPException(404, "Không có quy tắc này.")
        return asdict(out)

    @r.delete("/api/paper/rules/{rule_id}", status_code=204)
    def paper_delete_rule(rule_id: int, account: str | None = None) -> None:
        try:
            gone = my_store(account).delete_rule(rule_id, clock())   # quy tắc của tài khoản đang chọn và người dùng
        except AccountClosed as exc:
            raise closed(exc) from None
        if not gone:
            raise HTTPException(404, "Không có quy tắc này.")

    # Xuất CSV (#66): chỉ tài khoản ảo đang mở của người đang đăng nhập; tên file không có dữ liệu
    @r.get("/api/paper/export/orders")
    def paper_export_orders(account: str | None = None) -> Response:
        return csv_file(paper_orders_csv(my_store(account).orders(limit=10_000)), "dau-tu-gia-lap-so-lenh")

    @r.get("/api/paper/export/fills")
    def paper_export_fills(account: str | None = None) -> Response:
        return csv_file(paper_fills_csv(list(reversed(my_store(account).fills()))), "dau-tu-gia-lap-lenh-khop")

    @r.get("/api/paper/export/trades")
    def paper_export_trades(period: HistoryPeriod = "all", symbol: str | None = Query(default=None, max_length=10),
                            account: str | None = None) -> Response:
        return csv_file(paper_trades_csv(review_of(my_store(account), period, symbol)[1]["trades"]),
                        "dau-tu-gia-lap-thuong-vu")

    @r.get("/api/paper/export/assets")
    def paper_export_assets(period: Literal["7d", "1m", "3m", "quarter", "all"] = "all",
                            account: str | None = None) -> Response:
        return csv_file(paper_assets_csv(assets_of(period, account)), "dau-tu-gia-lap-tai-san")

    @r.get("/api/paper/sparks")
    def paper_sparks(symbols: str = Query(max_length=1200)) -> dict[str, Any]:
        """Đóng cửa các phiên gần nhất theo mã (`?symbols=HPG,FPT`, tối đa 100 mã); mã không có nến thì bỏ. Giá thị trường,
        không có dữ liệu tài khoản."""
        asked = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))[:SPARK_MAX]
        return {"sparks": sparks([s for s in asked if s.isalnum() and len(s) <= 10])}

    @r.get("/api/paper/candles/{symbol}")
    def paper_candles(symbol: str) -> dict[str, Any]:
        """60 nến ngày gần nhất cho ngăn chi tiết của Bảng giá: đọc thẳng `cache/`, không chạy phân tích, chỉ phiên đã đóng.
        Giá thị trường, không có dữ liệu tài khoản."""
        sym = clean_symbol(symbol)
        rows = candles(sym)
        if not rows:
            raise HTTPException(404, f"Chưa có dữ liệu giá của {sym}.")
        return {"symbol": sym, "candles": rows}

    @r.get("/api/paper/chart/{symbol}")
    def paper_chart(symbol: str, account: str | None = None) -> dict[str, Any]:
        sym = clean_symbol(symbol)
        try:
            rows = bars(sym)              # toàn bộ lịch sử như trang Cổ phiếu
        except Exception as exc:  # noqa: BLE001 - mã không có dữ liệu
            raise HTTPException(404, f"Chưa có dữ liệu giá của {sym}.") from exc
        mine, now = my_store(account), clock()
        try:
            bal = mine.balance(now)
        except AccountClosed as exc:
            raise closed(exc) from None
        pos = bal.positions.get(sym)
        fills = [{"session_date": f.session_date, "side": f.side, "price": f.price, "quantity": f.quantity,
                  "filled_at": f.filled_at} for f in mine.fills() if f.symbol == sym]
        pending = [{"id": o.id, "side": o.side, "kind": o.kind, "price": o.limit, "quantity": o.remaining}
                   for o in mine.orders(limit=200) if o.symbol == sym and o.status == "pending" and o.limit]
        try:
            q: dict[str, Any] | None = _quote_dict(quote(sym, "LO", now, closes=closes, secdef=secdef(),
                                                          holidays=holidays))
        except QuoteError:
            q = None
        line = [b["c"] for b in rows]
        pct = round((line[-1] / line[-2] - 1) * 100, 2) if len(line) > 1 and line[-2] else None
        day = rows[-1]["t"] if rows else None
        return {"symbol": sym, "bars": [{k: b[k] for k in ("t", "o", "h", "l", "c", "v")} for b in rows],
                "ema": [{"period": n, "values": ema_values(line, n)} for n in EMA_PERIODS],
                "fills": fills, "pending": pending, "avg_cost": pos.avg_cost_k if pos else None, "quote": q,
                "day_state": day_state(line[-1], pct, exchange_of(sym, day)) if rows else None}

    @r.get("/api/paper/accounts")
    def paper_accounts() -> dict[str, Any]:
        """Ô chọn tài khoản (#86): Tập luyện và các giải đang tham gia (cả giải đã kết thúc, chỉ xem)."""
        return {"accounts": accounts()}

    return r
