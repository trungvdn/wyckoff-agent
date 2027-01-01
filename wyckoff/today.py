"""Trang Hôm nay (`/`, docs/handoff-dashboard.md#trang-hôm-nay): câu kết luận, việc cần xem, bảng Mã của bạn, lịch sắp tới.

Hàm thuần: nhận số các phần khác đã tính, không đọc database, không gọi mạng; route ở `wyckoff/web/today_routes.py` nạp dữ
liệu. Chỉ mô tả trạng thái và quy tắc người dùng tự đặt, không khuyên mua bán, không xếp hạng mã. Kết quả có dữ liệu danh
mục nên là dữ liệu riêng: không gửi LLM, không ghi log.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Any, Callable, Iterable

from wyckoff.fmt import vn_board_price, vn_int, vn_num
from wyckoff.paper.calendar import TZ, hours_of, is_trading_day, next_trading_day

TODO_MAX = 5             # số việc hiện ở khung Cần bạn xem; còn lại chỉ báo số lượng
UPCOMING_MAX = 6         # số dòng của Sắp tới
UPCOMING_DAYS = 45       # chỉ lấy sự kiện trong bấy nhiêu ngày tới
CHANGES_MAX = 6          # số mã vừa đổi giai đoạn
INDEX_SESSIONS = 60      # số phiên của đường VN-Index khi chưa có lệnh khớp nào
WEEKDAYS = ("Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật")
PAPER, PAPER_PORTFOLIO, PAPER_ORDERS, PORTFOLIO = "/dau-tu-gia-lap", "/dau-tu-gia-lap/danh-muc", "/dau-tu-gia-lap/so-lenh", "/danh-muc"
JOURNEY, PULSE, CONTESTS = "/hanh-trinh", "/tro-choi/du-doan-phien-mai", "/giai-dau"
MACRO = {"vn": "/thi-truong/vi-mo", "world": "/thi-truong/the-gioi"}
NO_EXIT = {"profit": {"ready": False, "near": False}, "loss": {"ready": False, "near": False}}


def _day(d: date) -> str:
    return f"{WEEKDAYS[d.weekday()]} {d:%d/%m}"


# ------------------------------------------------------------------ phiên

def session_state(now: datetime, holidays: Iterable[date] = ()) -> dict[str, Any]:
    """Trạng thái phiên HOSE lúc `now`. `phase`: pre (chưa mở cửa), open, lunch, closed, off (ngày nghỉ)."""
    hs = frozenset(holidays)
    now = now.astimezone(TZ)
    d, t, h = now.date(), now.time(), hours_of("HOSE")
    if not is_trading_day(d, hs):
        phase, label = "off", "Thị trường nghỉ hôm nay"
    elif t < h.open:
        phase, label = "pre", "Chưa mở cửa"
    elif h.morning_end <= t < h.afternoon:
        phase, label = "lunch", "Nghỉ trưa"
    elif t < h.close:
        phase, label = "open", "Đang giao dịch"
    else:
        phase, label = "closed", "Đã đóng cửa"
    nxt = d if phase == "pre" else next_trading_day(d, hs)
    detail = {"open": f"đóng cửa lúc {h.close:%H:%M}", "lunch": f"giao dịch lại lúc {h.afternoon:%H:%M}",
              "pre": f"phiên hôm nay bắt đầu {h.open:%H:%M}"}.get(phase, f"phiên kế tiếp {h.open:%H:%M} {_day(nxt)}")
    return {"day": d.isoformat(), "phase": phase, "label": label, "detail": detail, "next_day": nxt.isoformat(),
            "live": phase in ("open", "lunch")}


# ------------------------------------------------------------------ câu kết luận

def _move(pct: float, flat: str = "đứng giá") -> tuple[str, str | None, str]:
    """(động từ, số, sắc thái): -0.92 -> ('giảm', '0,92%', 'neg'). Dưới 0,005% coi như không đổi."""
    if abs(pct) < 0.005:
        return flat, None, "flat"
    return ("tăng", f"{vn_num(pct)}%", "pos") if pct > 0 else ("giảm", f"{vn_num(-pct)}%", "neg")


def _phrase(name: str, pct: float, flat: str = "đứng giá") -> list[dict[str, Any]]:
    verb, num, tone = _move(pct, flat)
    if num is None:
        return [{"text": f"{name} {verb}", "tone": None}]
    return [{"text": f"{name} ", "tone": None}, {"text": f"{verb} {num}", "tone": tone}]


def headline(*, today: date, live: bool, index: dict[str, Any] | None, paper: dict[str, Any] | None,
             liquidity: dict[str, Any] | None = None) -> dict[str, Any]:
    """Câu mở đầu trang và một dòng giải thích.

    `index`: thẻ VN-Index (`change_pct`, `current_index`, `breadth`, `day`); `paper`: `day_pct`, `day` của tài khoản giả lập,
    None khi chưa giữ mã nào. Hai bên khác phiên thì không so sánh, chỉ nói về VN-Index. `title` là các đoạn chữ kèm sắc
    thái để giao diện tô màu phần tăng, giảm."""
    idx = index if index and index.get("change_pct") is not None else None
    mine = paper if paper and paper.get("day_pct") is not None else None
    if idx and mine and mine["day"] != idx["day"]:
        mine = None
    day = (idx or mine or {}).get("day")
    if day is None:
        return {"title": [{"text": "Chưa có số liệu của phiên gần nhất", "tone": None}],
                "sub": "Các phần bên dưới vẫn dùng được, số liệu tự hiện khi có.", "day": None}
    prefix = "" if day == today.isoformat() else f"Phiên {date.fromisoformat(day):%d/%m}: "
    parts: list[dict[str, Any]] = [{"text": prefix, "tone": None}] if prefix else []
    name = lambda s: s if not prefix else s[0].lower() + s[1:]   # noqa: E731 - sau dấu hai chấm viết thường
    subs: list[str] = []
    up = down = None
    if idx and idx.get("breadth"):
        up, down = idx["breadth"]["advances"], idx["breadth"]["declines"]
    if mine and idx:
        a, b = mine["day_pct"], idx["change_pct"]
        joint = " trong khi " if a * b < 0 else ", "
        parts += [*_phrase(name("Danh mục giả lập"), a, "không đổi"), {"text": joint, "tone": None}, *_phrase("VN-Index", b)]
        gap = round(a - b, 2)
        subs.append("Danh mục đi ngang với chỉ số." if gap == 0 else
                    f"Danh mục {'tốt hơn' if gap > 0 else 'kém hơn'} chỉ số {vn_num(abs(gap))} điểm %.")
        if up is not None:
            subs.append(f"{vn_int(up)} mã tăng, {vn_int(down)} mã giảm trên HOSE.")
    elif idx:
        parts += _phrase("VN-Index", idx["change_pct"])
        if up is not None and up != down:
            hi, lo, verb, other = (up, down, "tăng", "giảm") if up > down else (down, up, "giảm", "tăng")
            parts.append({"text": f", {vn_int(hi)} mã {verb} so với {vn_int(lo)} mã {other}", "tone": None})
        if idx.get("current_index") is not None:
            subs.append(f"Chỉ số {'đang ở' if live else 'đóng cửa ở'} {vn_num(idx['current_index'])} điểm.")
    else:
        assert mine is not None
        parts += _phrase(name("Danh mục giả lập"), mine["day_pct"], "không đổi")
    cmp_ = (liquidity or {}).get("compare")
    if idx and cmp_ and cmp_.get("avg_change_pct") is not None:
        x, n = cmp_["avg_change_pct"], cmp_.get("avg_sessions") or 20
        at = f" tới {cmp_['until']}" if live and cmp_.get("until") else ""
        subs.append(f"Khối lượng khớp{at} ngang trung bình {n} phiên." if abs(x) < 1 else
                    f"Khối lượng khớp{at} {'cao hơn' if x > 0 else 'thấp hơn'} {vn_num(abs(x), 1)}% so với trung bình {n} phiên.")
    return {"title": parts, "sub": " ".join(subs), "day": day}


# ------------------------------------------------------------------ cần bạn xem

def _names(symbols: list[str], most: int = 3) -> str:
    return ", ".join(symbols[:most]) + (f" và {len(symbols) - most} mã khác" if len(symbols) > most else "")


def _todo(kind: str, tone: str, title: str, detail: str | None, href: str, action: str) -> dict[str, Any]:
    return {"kind": kind, "tone": tone, "title": title, "detail": detail, "href": href, "action": action}


def paper_todos(review: list[dict[str, Any]], total: int | None) -> list[dict[str, Any]]:
    """Từ khối Cần xem lại của tab Danh mục (`wyckoff/paper/holdings.py::review`), giữ nguyên thứ tự."""
    side = {"loss": "chốt lỗ", "profit": "chốt lãi"}
    out = []
    for r in review:
        syms, what, _, state = r["symbols"], *r["kind"].partition("_")
        level = f"mức {vn_board_price(r['trigger'])}" if r.get("trigger") else None
        rule = ", ".join(x for x in (r.get("label"), level) if x) or None
        if state in ("met", "near") and what in side:
            met = state == "met"
            out.append(_todo(r["kind"], "neg" if met and what == "loss" else "pos" if met else "warn",
                             f"{_names(syms)} {'đã đạt' if met else 'gần đạt'} quy tắc {side[what]} bạn đặt", rule,
                             PAPER_PORTFOLIO, "Xem quy tắc"))
        elif r["kind"] == "unchecked":
            out.append(_todo(r["kind"], "warn", f"{_names(syms)} chưa chấm được quy tắc bán", "Thiếu dữ liệu giá của mã.",
                             PAPER_PORTFOLIO, "Xem danh mục"))
        elif r["kind"] == "no_loss":
            pct = round(r["value"] / total * 100, 1) if total and total > 0 else None
            out.append(_todo(r["kind"], "warn", f"{_names(syms)} chưa có mức chốt lỗ",
                             f"Đang chiếm {vn_num(pct, 1)}% tổng tài sản." if pct else None,
                             f"{PAPER}?ma={syms[0]}&quy-tac=1" if len(syms) == 1 else PAPER_PORTFOLIO, "Đặt mức"))
    return out


def holding_todos(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Quy tắc đã đạt, gần đạt ở Nắm giữ (danh mục thật): chỉ tên mã và tên quy tắc."""
    out = []
    for state, key in (("met", "ready"), ("near", "near")):
        for side, what in (("loss", "chốt lỗ"), ("profit", "chốt lãi")):
            for r in rows:
                if r.get("error") or not (r.get("exit") or NO_EXIT)[side][key]:
                    continue
                hit = next((x for x in r["rules"] if x["side"] == side and x.get(state)), None)
                tone = "warn" if state == "near" else "neg" if side == "loss" else "pos"
                out.append(_todo(f"holding_{side}_{state}", tone,
                                 f"{r['symbol']} (Nắm giữ) {'đã đạt' if state == 'met' else 'gần đạt'} quy tắc {what} bạn đặt",
                                 hit.get("label") if hit else None, PORTFOLIO, "Xem quy tắc"))
    return out


def order_todo(orders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    waiting = [o for o in orders if o.get("status") == "pending"]
    if not waiting:
        return []

    def one(o: dict[str, Any]) -> str:
        at = o["kind"] if o.get("price") is None else f"giá {vn_board_price(o['price'])}"
        return f"{'Mua' if o['side'] == 'buy' else 'Bán'} {vn_int(o.get('remaining') or o['quantity'])} {o['symbol']} {at}"
    more = f" và {len(waiting) - 2} lệnh khác" if len(waiting) > 2 else ""
    return [_todo("orders", "info", f"{len(waiting)} lệnh đang chờ khớp", "; ".join(one(o) for o in waiting[:2]) + more,
                  PAPER_ORDERS, "Xem sổ lệnh")]


def contest_todos(contests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Giải tháng đang tham gia còn thiếu phiên có lệnh khớp và vẫn còn kịp (`ContestStore.session_warning`)."""
    out = []
    for ct in contests:
        w = ct.get("warning")
        if w and w["reachable"]:
            out.append(_todo("contest", "warn", f"{ct['name']}: cần thêm {w['required'] - w['active_sessions']} phiên có lệnh khớp",
                             f"Mới có {w['active_sessions']}/{w['required']} phiên, giải còn {w['sessions_left']} phiên.",
                             f"{CONTESTS}/{ct['code']}", "Mở giải"))
    return out


def journey_todos(journey: dict[str, Any]) -> list[dict[str, Any]]:
    ready = [s for s in [*journey["stages"], *journey.get("chests", [])] if s.get("claimable")]
    if not ready:
        return []
    xp, gems = sum(s["xp"] for s in ready), sum(s["gems"] for s in ready)
    got = " và ".join(x for x in (f"{vn_int(xp)} XP" if xp else "", f"{vn_int(gems)} Ngọc" if gems else "") if x)
    return [_todo("journey", "pos", f"Có thưởng Hành trình chưa nhận: {got}" if got else "Có thưởng Hành trình chưa nhận",
                  "Hoàn thành " + ", ".join(s["title"] for s in ready[:2]) + ".", JOURNEY, "Nhận thưởng")]


def pulse_todos(pulse: dict[str, Any], today: date) -> list[dict[str, Any]]:
    if pulse["status"] != "open" or pulse["voted"]:
        return []
    lock = datetime.fromisoformat(pulse["lock_at"]).astimezone(TZ)
    when = "hôm nay" if lock.date() == today else _day(lock.date())
    return [_todo("pulse", "info", f"Chưa gieo hạt dự đoán phiên {date.fromisoformat(pulse['day']):%d/%m}",
                  f"Chốt sổ lúc {lock:%H:%M} {when}.", PULSE, "Gieo hạt")]


def rank_todos(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Quy tắc đã đạt trước, rồi việc có hạn, gần đạt, lệnh chờ, còn thiếu, cuối cùng là phần thưởng và trò chơi."""
    order = ("loss_met", "holding_loss_met", "profit_met", "holding_profit_met", "contest", "loss_near", "holding_loss_near",
             "profit_near", "holding_profit_near", "orders", "unchecked", "no_loss", "journey", "pulse")
    ranked = sorted(items, key=lambda x: order.index(x["kind"]) if x["kind"] in order else len(order))
    return {"items": ranked[:TODO_MAX], "count": len(ranked)}


# ------------------------------------------------------------------ mã của bạn

def _rule_state(ex: dict[str, Any], count: int) -> str:
    """`loss_met`, `profit_met`, `loss_near`, `profit_near`, `set` (có quy tắc, chưa tới), `none`."""
    for state, key in (("met", "ready"), ("near", "near")):
        for side in ("loss", "profit"):
            if ex[side][key]:
                return f"{side}_{state}"
    return "set" if count else "none"


def symbol_rows(*, paper: list[dict[str, Any]], holdings: list[dict[str, Any]], watch: list[str],
                board: dict[str, dict[str, Any]], sparks: dict[str, list[float]], stage_of: Callable[[str], tuple[str | None, bool]],
                price_state: Callable[..., str | None]) -> list[dict[str, Any]]:
    """Gộp mã đang giữ ở Đầu tư giả lập, Nắm giữ và Theo dõi, mỗi mã một dòng. Giá: của tài khoản giả lập (có thể trực
    tiếp) rồi tới Bảng giá. `positions`: lãi lỗ tạm tính theo từng nơi giữ, không cộng gộp tiền ảo với tiền thật.
    `stage_of` trả (giai đoạn, bị khóa theo hạng)."""
    own = {p["symbol"]: p for p in paper}
    real = {h["symbol"]: h for h in holdings}
    out = []
    for sym in dict.fromkeys([*own, *real, *watch]):
        p, h, b = own.get(sym), real.get(sym), board.get(sym)
        row: dict[str, Any] = {"symbol": sym, "name": (b or {}).get("name") or (p or {}).get("name"),
                               "sources": [k for k, ok in (("paper", p), ("holding", h), ("watch", sym in watch)) if ok],
                               "price": None, "change_pct": None, "state": None, "spark": sparks.get(sym, []), "positions": []}
        if p and p.get("price") is not None:
            ref = p.get("ref")
            row.update(price=p["price"], change_pct=round((p["price"] / ref - 1) * 100, 2) if ref else None, state=p["price_state"])
        elif b:
            row.update(price=b["price"], change_pct=b["change_pct"], state=price_state(b["price"], b["ref"], b["floor"], b["ceiling"]))
        elif h and not h.get("error"):
            row.update(price=h["price"], change_pct=h["day_pct"],
                       state=h["day_state"] if h.get("day_state") in ("ceiling", "floor")
                       else "up" if h["day_pct"] > 0 else "down" if h["day_pct"] < 0 else "ref")
        if p:
            row["positions"].append({"source": "paper", "pnl_vnd": p["unrealized_vnd"], "pnl_pct": p["unrealized_pct"],
                                     "rule": _rule_state(p["exit"], p["rule_count"])})
        if h:
            row["positions"].append({"source": "holding", "pnl_vnd": h.get("pl"), "pnl_pct": h.get("pl_pct"),
                                     "rule": _rule_state(h.get("exit") or NO_EXIT, len(h.get("rules") or []))})
        row["stage"], row["stage_locked"] = stage_of(sym)
        out.append(row)
    return out


# ------------------------------------------------------------------ toàn cảnh, sắp tới

# Gộp 12 vùng của `cycle_map.ZONES` thành bảy đoạn của thanh chu kỳ, theo thứ tự trên đường chu kỳ
CYCLE_GROUPS = (("acc", "Accumulation", 1, ("acc", "acc_b", "acc_c", "acc_d", "acc_e")), ("markup", "Markup", 1, ("markup",)),
                ("reacc", "Re-accumulation", 1, ("reacc",)), ("dist", "Distribution", -1, ("dist",)),
                ("markdown", "Markdown", -1, ("markdown", "markdown_ok")), ("redist", "Re-distribution", -1, ("redist",)),
                ("unclear", "Chưa phân định", 0, ("unclear",)))


def cycle_brief(view: dict[str, Any], mine: set[str]) -> dict[str, Any]:
    """Rút gọn `cycle_map.overview`: số mã đủ thanh khoản từng giai đoạn, mã vừa đổi giai đoạn (mã của người dùng trước, còn
    lại giữ thứ tự theo thanh khoản), không gửi danh sách đầy đủ."""
    if not view.get("zones"):
        return {"as_of": None, "locked": view.get("locked", False), "liquid_bn": view.get("liquid_bn"), "lead": None, "groups": [],
                "total": 0, "changes": [], "change_count": 0, "since": None, "reason": None}
    ch, total = view["changes"], view["totals"]["scanned"]["liquid"]
    count = {z["id"]: z["count"]["liquid"] for z in view["zones"]}
    groups = [{"id": i, "name": n, "side": s, "count": (k := sum(count.get(z, 0) for z in ids)),
               "pct": round(k / total * 100, 1) if total else 0.0} for i, n, s, ids in CYCLE_GROUPS]
    groups = [g for g in groups if g["count"]]
    named = [g for g in groups if g["id"] != "unclear"]
    top = max(named, key=lambda g: g["count"], default=None)
    liquid = [c for c in ch["rows"] if c["value20"] >= view["liquid_bn"] or c["symbol"] in mine]
    picked = sorted(liquid, key=lambda c: c["symbol"] not in mine)[:CHANGES_MAX]
    return {"as_of": view["as_of"], "locked": view["locked"], "liquid_bn": view["liquid_bn"], "groups": groups, "total": total,
            "lead": f"{vn_int(top['count'])} trong {vn_int(total)} mã đủ thanh khoản đang ở {top['name']}." if top else None,
            "changes": [{"symbol": c["symbol"], "from": c["from"], "to": c["to"], "mine": c["symbol"] in mine} for c in picked],
            "change_count": ch["count"]["liquid"], "since": ch["since"], "reason": ch["reason"]}


def upcoming(*, now: datetime, holidays: Iterable[date], incoming: list[dict[str, Any]], macro: list[dict[str, Any]],
             contests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Việc có ngày trong `UPCOMING_DAYS` ngày tới, gần trước. Ngày ước tính có `estimated`; giờ trống là chưa có giờ."""
    now = now.astimezone(TZ)
    today, last = now.date(), now.date() + timedelta(days=UPCOMING_DAYS)
    out: list[dict[str, Any]] = []

    def add(kind: str, day: date, at: str | None, title: str, detail: str | None, href: str | None, estimated: bool = False) -> None:
        if not today <= day <= last or (day == today and at is not None and time.fromisoformat(at) <= now.time()):
            return
        out.append({"kind": kind, "date": day.isoformat(), "time": at, "days": (day - today).days, "title": title, "detail": detail,
                    "href": href, "estimated": estimated})

    for x in incoming:
        at = datetime.fromisoformat(x["at"]).astimezone(TZ)
        if x["side"] == "buy":
            add("settle", at.date(), f"{at:%H:%M}", f"{vn_int(x['quantity'])} {x['symbol']} về tài khoản giả lập", "Từ lúc này bán được.",
                PAPER_PORTFOLIO)
        else:
            add("settle", at.date(), f"{at:%H:%M}", f"Tiền bán {x['symbol']} về tài khoản giả lập", f"{vn_int(x['cash'] or 0)} đ",
                PAPER_PORTFOLIO)
    for e in macro:
        if not e["past"]:
            add("macro", date.fromisoformat(e["date"]), e["time"], e["name"], e.get("meaning"), MACRO.get(e["region"]), bool(e["estimated"]))
    for ct in contests:
        if ct["status"] == "running" and ct.get("joined") and not ct.get("left"):
            add("contest", date.fromisoformat(ct["end_day"]), None, f"{ct['name']} kết thúc", "Xếp hạng theo giá đóng cửa phiên cuối.",
                f"{CONTESTS}/{ct['code']}")
        elif ct["status"] == "upcoming" or ct.get("registration_open"):
            add("contest", date.fromisoformat(ct["start_day"]), None, f"{ct['name']} bắt đầu", None, f"{CONTESTS}/{ct['code']}")
    off = sorted(d for d in holidays if today < d <= last and d.weekday() < 5)
    while off:                                      # gộp các ngày nghỉ liền nhau thành một dòng
        first = end = off.pop(0)
        while off and all((end + timedelta(days=i)).weekday() >= 5 for i in range(1, (off[0] - end).days)):
            end = off.pop(0)
        add("holiday", first, None, "Thị trường nghỉ giao dịch", None if end == first else f"Đến hết {_day(end)}.", None)
    out.sort(key=lambda x: (x["date"], x["time"] or "99"))
    return out[:UPCOMING_MAX]


def learn_brief(journey: dict[str, Any]) -> dict[str, Any]:
    """Nhiệm vụ kế tiếp của Hành trình: nhiệm vụ chưa xong đầu tiên của chặng đang học."""
    stages = journey["stages"]
    done = sum(m["done"] for s in stages for m in s["missions"])
    total = sum(len(s["missions"]) for s in stages)
    cur = next((s for s in stages if s["status"] == "current"), None)
    nxt = next((m for m in cur["missions"] if not m["done"]), None) if cur else None
    return {"done": done, "total": total, "streak": journey["streak"],
            "stage": {"number": cur["number"], "title": cur["title"], "done": sum(m["done"] for m in cur["missions"]), "total": len(cur["missions"])} if cur else None,
            "mission": {k: nxt[k] for k in ("title", "href", "action", "count", "target")} if nxt else None}
