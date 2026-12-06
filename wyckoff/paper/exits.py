"""Quy tắc bán của Đầu tư giả lập (#85 bước 6, docs/paper-trading.md#quy-tắc-bán).

Cùng `evaluate_rule` với Nắm giữ và Giả lập mua bán (#60), chỉ các quy tắc tính được từ chuỗi giá (`PRICE_KINDS`).
Giá vốn là giá vốn bình quân của tài khoản ảo (gồm phí mua), ngày mua là phiên mua đầu của lần nắm giữ hiện tại.
Quy tắc đạt chỉ hiện nhãn Chốt lãi / Chốt lỗ: hệ thống không tự bán, không khuyên bán.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Callable

from wyckoff.forward_test import LOOKBACK, PRICE_KINDS, _exit_state
from wyckoff.indicators.ticks import round_to_tick, tick_bands
from wyckoff.paper.store import PaperStore, Position
from wyckoff.portfolio import NEAR_RULE_PCT, Holding, Rule, evaluate_rule, rule_label

NO_EXIT = {"profit": {"ready": False, "near": False}, "loss": {"ready": False, "near": False}}


def trigger_mode(kind: str) -> str:
    """Chiều làm tròn mức kích hoạt theo điều kiện đạt của `evaluate_rule`: chốt lãi đạt khi đóng cửa >= mức (`up`), chốt
    lỗ, giảm từ đỉnh khi <= mức (`down`), các loại "dưới" khi < mức (`below`).

    >>> trigger_mode("profit_pct"), trigger_mode("loss_pct"), trigger_mode("close_below")
    ('up', 'down', 'below')
    """
    if kind == "profit_pct":
        return "up"
    return "down" if kind in ("loss_pct", "trailing_pct") else "below"


def with_trigger(row: dict[str, Any], exchange: str | None) -> dict[str, Any]:
    """Thêm `trigger`: mức kích hoạt làm tròn theo bước giá của sàn, là giá hợp lệ đầu tiên mà quy tắc đạt (giá đóng cửa
    luôn nằm trên lưới bước giá nên đạt theo `threshold` gốc cũng là đạt theo `trigger`). Chỉ để hiển thị: `met`, `near`,
    `gap_pct` vẫn theo `threshold`. Không biết sàn hay quy tắc không có mức giá thì `trigger` là None."""
    t = row.get("threshold")
    ok = exchange is not None and t is not None and row.get("now_type") in ("price", "pct")
    mode = trigger_mode(row["kind"])
    try:
        trig = round_to_tick(t, exchange, mode) if ok else None   # type: ignore[arg-type]
    except ValueError:      # sàn lạ
        trig = None
    return {**row, "trigger": trig, "trigger_mode": mode if trig is not None else None}


def _start(bars: list[dict[str, Any]], day: str) -> int | None:
    return next((i for i, b in enumerate(bars) if b["t"][:10] >= day), None)


def rule_rows(pos: Position | None, rules: list[Rule], bars: list[dict[str, Any]], catalog: list[dict[str, Any]],
              sma_periods: tuple[int, int], exchange: str | None = None) -> dict[str, Any]:
    """Trạng thái từng quy tắc của một mã và nhãn chốt. Chưa giữ cổ phiếu, hoặc chưa có phiên nào từ ngày mua (khớp hôm
    nay, cache chưa đồng bộ) thì quy tắc chỉ có tên, chưa đạt. `exchange`: sàn của mã cho `trigger` (`with_trigger`)."""
    base = [{"id": r.id, "symbol": r.symbol, "kind": r.kind, "value": r.value, "side": r.side, "sufficient": False,
             "vol_min": r.vol_min, "min_sessions": r.min_sessions, "period": r.period, "label": rule_label(r, catalog),
             "met": False, "near": False, "fresh": False, "note": None, "error": None, "set_id": None,
             "set_name": None, "key": f"p{r.id}", "in_ready": False} for r in rules]
    held = pos is not None and pos.quantity > 0 and pos.opened is not None and pos.avg_cost_k is not None
    s = _start(bars, pos.opened) if held and bars else None   # type: ignore[union-attr]
    if not held or s is None:
        return {"rules": base, "exit": NO_EXIT, "as_of": bars[-1]["t"][:10] if bars else None, "held": held}
    assert pos is not None and pos.avg_cost_k is not None and pos.opened is not None
    holding = Holding(pos.symbol, pos.quantity, pos.avg_cost_k, pos.opened)
    view = {"bars": bars[max(0, s - LOOKBACK):]}
    rows = []
    for x, r in zip(base, rules):
        ev = evaluate_rule(r, holding, view, None, catalog, sma_periods)
        rows.append(with_trigger({**ev, **{k: x[k] for k in ("label", "key", "set_id", "set_name", "in_ready")},
                                  "met": bool(ev.get("met")), "near": bool(ev.get("near"))}, exchange))
    exit_ = _exit_state(rows)
    for row in rows:
        row["in_ready"] = row["met"] and exit_[row["side"]]["ready"]
    return {"rules": rows, "exit": exit_, "as_of": bars[-1]["t"][:10], "held": True}


# Xem trước khi chưa giữ mã: loại theo đường giá chỉ cần chuỗi giá; loại theo giá vốn tính như mua ở giá đóng cửa gần nhất;
# loại còn lại cần ngày mua thật nên chỉ ghi chú
LINE_KINDS = {"close_below", "below_sma_fast", "below_sma_slow", "below_sma_n", "below_ema_fast", "below_ema_slow"}
ASSUMED_COST_KINDS = {"loss_pct", "profit_pct", "pl_below"}


def preview_row(pos: Position | None, rule: Rule, bars: list[dict[str, Any]], catalog: list[dict[str, Any]],
                sma_periods: tuple[int, int], exchange: str | None = None) -> dict[str, Any]:
    """Trạng thái của một quy tắc chưa lưu trên mã của tài khoản ảo, tại phiên cuối có trong cache. Đang giữ (và đã có
    phiên từ ngày mua) thì theo giá vốn, ngày mua thật như `rule_rows`. Chưa giữ: `assumed_cost` là giá đóng cửa gần nhất
    khi loại quy tắc theo giá vốn; loại cần ngày mua thì chỉ có `note`. `close` (giá đóng cửa phiên cuối) và `near_pct` để
    hộp thêm quy tắc tính lại ngay ở trình duyệt khi chỉ đổi mức % (`preview_extra`). Biết sàn thì có `trigger`
    (`with_trigger`) và `tick_bands` để trình duyệt làm tròn con số tạm tính theo cùng bước giá. Không lưu gì."""
    out = with_trigger({**_preview_row(pos, rule, bars, catalog, sma_periods), **preview_extra(bars)}, exchange)
    if out["trigger"] is not None:
        out["tick_bands"] = tick_bands(exchange)   # type: ignore[arg-type]
    return out


def preview_extra(bars: list[dict[str, Any]]) -> dict[str, Any]:
    """Trường thêm của kết quả xem trước, dùng chung với `/api/rules/preview` của Nắm giữ."""
    return {"close": bars[-1]["c"] if bars else None, "near_pct": NEAR_RULE_PCT}


def _preview_row(pos: Position | None, rule: Rule, bars: list[dict[str, Any]], catalog: list[dict[str, Any]],
                 sma_periods: tuple[int, int]) -> dict[str, Any]:
    if not bars:
        raise ValueError("Chưa có dữ liệu giá của mã này.")
    held = pos is not None and pos.quantity > 0 and pos.opened is not None and pos.avg_cost_k is not None
    s = _start(bars, pos.opened) if held else None   # type: ignore[union-attr]
    last = bars[-1]
    if held and s is not None:
        assert pos is not None and pos.avg_cost_k is not None and pos.opened is not None
        h = Holding(pos.symbol, pos.quantity, pos.avg_cost_k, pos.opened)
        out = evaluate_rule(rule, h, {"bars": bars[max(0, s - LOOKBACK):]}, None, catalog, sma_periods)
        return {**out, "held": True, "assumed_cost": None, "cost": pos.avg_cost_k, "as_of": last["t"][:10]}
    cost = pos.avg_cost_k if held and pos is not None and pos.avg_cost_k is not None else last["c"]
    h = Holding(rule.symbol, 100, cost, last["t"][:10])
    out = evaluate_rule(rule, h, {"bars": bars[-(LOOKBACK + 1):]}, None, catalog, sma_periods)
    if rule.kind in ASSUMED_COST_KINDS:
        return {**out, "held": held, "assumed_cost": None if held else cost, "cost": cost, "as_of": last["t"][:10]}
    if rule.kind in LINE_KINDS:
        return {**out, "held": held, "assumed_cost": None, "as_of": last["t"][:10]}
    return {**out, "held": held, "assumed_cost": None, "as_of": last["t"][:10], "met": False, "near": False,
            "threshold": None, "note": f"Chưa giữ {rule.symbol}: quy tắc này tính từ ngày mua, có mức kích hoạt sau khi lệnh mua khớp"}


def price_catalog(catalog: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Danh mục loại quy tắc chỉ giữ loại tính từ chuỗi giá."""
    out = []
    for g in catalog:
        kinds = [k for k in g["kinds"] if k["kind"] in PRICE_KINDS]
        if kinds:
            out.append({**g, "kinds": kinds})
    return out


def unalerted(mine: PaperStore, now: datetime, load: Callable[[str, str], list[dict[str, Any]]],
              catalog: list[dict[str, Any]], sma_periods: tuple[int, int]
              ) -> tuple[int, list[tuple[str, str, str, str]], list[tuple[int, str]]]:
    """Cho job cảnh báo: (tài khoản, dòng (mã, bên, tên quy tắc, phiên), cặp (quy tắc, phiên mở vị thế) cần đánh dấu sau khi
    gửi được). Mỗi lần nắm giữ, một quy tắc chỉ báo lần đầu đạt; bán hết rồi mua lại thì là lần nắm giữ mới."""
    acc = mine.account(now)
    rules = mine.rules(now)
    if not rules:
        return acc.id, [], []
    done = mine.alerted(acc.id)
    hits, pairs = [], []
    for sym, r, opened, day in met_now(mine.balance(now).positions, rules, load, catalog, sma_periods):
        if (r.id, opened) in done:
            continue
        hits.append((sym, r.side, rule_label(r, catalog), day))
        pairs.append((r.id, opened))
    return acc.id, hits, pairs


def note_met(mine: PaperStore, now: datetime, load: Callable[[str, str], list[dict[str, Any]]],
             catalog: list[dict[str, Any]], sma_periods: tuple[int, int], *, dry_run: bool = False) -> int:
    """Cho chuông thông báo (docs/notifications.md#quy-tắc-và-rủi-ro): chấm mọi quy tắc trên vị thế đang giữ của tài
    khoản (cùng `rule_rows`, ngưỡng gần đạt `NEAR_RULE_PCT`) rồi ghi tin khi trạng thái chuyển lên Gần đạt hoặc Đạt so
    với lần chấm trước (`PaperStore.note_rule_states`), kể cả người chưa có kênh Telegram, email. Chấm lặp không ra tin
    lặp. Trả số quy tắc đang đạt; `dry_run` không ghi."""
    rules = mine.rules(now)
    if not rules:
        return 0
    rows = [(sym, r, rule_label(r, catalog), opened, day, state)
            for sym, r, opened, day, state in states_now(mine.balance(now).positions, rules, load, catalog, sma_periods)]
    if not dry_run:
        mine.note_rule_states(rows, now)
    return sum(1 for *_, state in rows if state == "met")


def states_now(positions: dict[str, Position], rules: list[Rule], load: Callable[[str, str], list[dict[str, Any]]],
               catalog: list[dict[str, Any]], sma_periods: tuple[int, int]) -> list[tuple[str, Rule, str, str, str]]:
    """(mã, quy tắc, phiên mở vị thế, phiên chấm, trạng thái `none` / `near` / `met`) của mọi quy tắc trên vị thế đang
    giữ, ở phiên mới nhất có trong cache. Mã không tải được giá, hoặc chưa có phiên nào từ ngày mua thì bỏ qua (lần sau
    xét lại, không coi là rời trạng thái)."""
    out = []
    by_symbol: dict[str, list[Rule]] = {}
    for r in rules:
        by_symbol.setdefault(r.symbol, []).append(r)
    for sym, mine in sorted(by_symbol.items()):
        pos = positions.get(sym)
        if pos is None or pos.quantity <= 0 or pos.opened is None:
            continue
        try:
            bars = load(sym, pos.opened)
        except Exception:  # noqa: BLE001 - một mã lỗi không làm hỏng cả tin
            continue
        res = rule_rows(pos, mine, bars, catalog, sma_periods)
        if res["exit"] is NO_EXIT:     # chưa chấm được (chưa có phiên từ ngày mua): giữ trạng thái lần trước
            continue
        for row, r in zip(res["rules"], mine):
            if not row.get("error"):      # lỗi chấm (thiếu dữ liệu chỉ báo) không tính là rời trạng thái
                out.append((sym, r, pos.opened, res["as_of"], rule_state(row)))
    return out


def rule_state(row: dict[str, Any]) -> str:
    """`met` / `near` / `none` của một dòng `rule_rows` (Đạt thắng Gần đạt)."""
    return "met" if row.get("met") else "near" if row.get("near") else "none"


def met_now(positions: dict[str, Position], rules: list[Rule], load: Callable[[str, str], list[dict[str, Any]]],
            catalog: list[dict[str, Any]], sma_periods: tuple[int, int]) -> list[tuple[str, Rule, str, str]]:
    """(mã, quy tắc, phiên mở vị thế, phiên đạt) của các quy tắc đang đạt ở phiên mới nhất, cho job cảnh báo.
    Mã không tải được giá thì bỏ qua (lần sau xét lại)."""
    out = []
    by_symbol: dict[str, list[Rule]] = {}
    for r in rules:
        by_symbol.setdefault(r.symbol, []).append(r)
    for sym, mine in sorted(by_symbol.items()):
        pos = positions.get(sym)
        if pos is None or pos.quantity <= 0 or pos.opened is None:
            continue
        try:
            bars = load(sym, pos.opened)
        except Exception:  # noqa: BLE001 - một mã lỗi không làm hỏng cả tin
            continue
        res = rule_rows(pos, mine, bars, catalog, sma_periods)
        for row, r in zip(res["rules"], mine):
            if row["met"]:
                out.append((sym, r, pos.opened, res["as_of"]))
    return out
