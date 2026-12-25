"""Thông báo của Đầu tư giả lập: nhóm `trade` (lệnh) và `risk` (quy tắc bán đạt, Call margin) của
`wyckoff/notifications.py` (docs/notifications.md#giao-dịch-giả-lập, #quy-tắc-và-rủi-ro).

`PaperStore` gọi các hàm ở đây trong cùng giao dịch với lệnh và lần khớp. Mỗi lệnh có tối đa:

- `order:<id>:placed`: lệnh đã đặt (lệnh sửa thì loại `modified`, ghi lệnh mới thay cho lệnh cũ);
- `order:<id>:cancel`: lệnh đã hủy, hoặc đã gửi yêu cầu hủy (phần chưa khớp hủy khi chốt sau phiên);
- `order:<id>:partial`: khớp một phần trong phiên, ghi đè mỗi lần khớp thêm (không thành chuỗi tin);
- `order:<id>:closed`: lệnh đóng: khớp hết, khớp một phần rồi hết hiệu lực, hết hạn, bán giải chấp.

Lệnh bán khớp có lãi lỗ đã chốt của chính lệnh đó (theo giá vốn bình quân, như tab Lịch sử). Câu chữ chỉ mô tả việc
đã xảy ra. Lệnh đã sửa mà các lệnh trước trong chuỗi đã khớp một phần (`prior_filled`): khối lượng đã khớp trong câu là
tổng cả chuỗi, vì khối lượng đặt cũng là tổng; giá TB, giá trị, phí, thuế, lãi lỗ vẫn chỉ của lệnh này nên ghi rõ.
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from wyckoff import notifications as nt
from wyckoff import telemetry
from wyckoff.db import Conn
from wyckoff.fmt import vn_g, vn_num
from wyckoff.paper.rules import ratio_pct

if TYPE_CHECKING:
    from wyckoff.paper.store import Order

CATEGORY = "trade"
REASONS = {
    "locked": "giá nằm ở trần hoặc sàn cả phiên",
    "expired": "hết phiên",
    "no_data": "thiếu dữ liệu khớp",
    "contest_end": "giải đã kết thúc",
    "contest_left": "bạn đã rời giải",
    "canceled": "hủy giữa phiên",
    "reset": "đặt lại vốn",
}


def _account(c: Conn, account_id: int) -> tuple[str | None, str]:
    """(mã giải hoặc None, nhãn tài khoản)."""
    r = c.execute("SELECT contest_id FROM paper_accounts WHERE id = ?", (account_id,)).fetchone()
    if r is None or r[0] is None:
        return None, "Tập luyện"
    # Bảng giải do wyckoff/contests.py tạo; chưa có (test, máy chưa mở giải) thì không truy vấn: lỗi truy vấn làm hỏng cả
    # giao dịch của lệnh
    if c.execute("SELECT to_regclass('contests')").fetchone()[0] is None:
        return None, "Tài khoản giải"
    ct = c.execute("SELECT code, name FROM contests WHERE id = ?", (int(r[0]),)).fetchone()
    return (ct[0], ct[1]) if ct else (None, "Tài khoản giải")


def _link(code: str | None) -> str:
    return "/dau-tu-gia-lap/so-lenh" + (f"?tai-khoan={code}" if code else "")


def _fills(c: Conn, order_id: int) -> tuple[int, int, int, int, str | None]:
    """(khối lượng, giá trị, phí, thuế, lần khớp cuối) của lệnh."""
    r = c.execute("SELECT COALESCE(SUM(quantity), 0), COALESCE(SUM(value), 0), COALESCE(SUM(fee), 0), "
                  "COALESCE(SUM(tax), 0), MAX(filled_at) FROM paper_fills WHERE order_id = ?", (order_id,)).fetchone()
    return int(r[0]), int(r[1]), int(r[2]), int(r[3]), r[4]


def _base(c: Conn, o: "Order") -> tuple[str | None, str, dict[str, Any]]:
    code, label = _account(c, o.account_id)
    data = {"order_id": o.id, "account": label, "contest": code, "symbol": o.symbol, "exchange": o.exchange,
            "side": o.side, "kind": o.kind, "price": o.price, "quantity": o.quantity, "filled": o.filled,
            "prior_filled": o.prior_filled, "status": o.status, "reason": o.reason, "session_date": o.session_date, "placed_at": o.placed_at}
    return code, label, data


def _tail(code: str | None, label: str) -> str:
    return f" · {label}" if code else ""


def _head(o: "Order") -> str:
    """'Bán 1.200 OCB giá ATC' / 'Mua 1.000 HPG giá 25.45'."""
    return f"{nt.SIDE_LABELS[o.side]} {nt.qty_text(o.quantity)} {o.symbol} giá {nt.price_text(o.kind, o.price)}"


def _done(o: "Order", filled: int, total: bool = False) -> str:
    """Khối lượng đã khớp của cả chuỗi sửa: '600', '600/1.000' (`total`), '600/1.000 (400 ở lệnh trước)'."""
    text = nt.qty_text(o.prior_filled + filled) + (f"/{nt.qty_text(o.quantity)}" if total else "")
    return f"{text} ({nt.qty_text(o.prior_filled)} ở lệnh trước)" if o.prior_filled else text


def _rest(o: "Order", text: str) -> str:
    """Câu về phần chưa khớp; lệnh cũ khớp vượt tổng mới ngay lúc sửa thì lệnh này không còn phần nào nên bỏ câu đó."""
    return f", {text}" if o.remaining else ""


def placed(c: Conn, o: "Order", user: str, now: datetime) -> None:
    code, label, data = _base(c, o)
    if o.replaces is not None:
        title, kind = "Lệnh đã sửa", "modified"
        data["replaces"] = o.replaces
    else:
        title, kind = "Lệnh đã đặt", "placed"
    nt.push(c, user, CATEGORY, kind, title, f"{_head(o)}{_tail(code, label)}", key=f"order:{o.id}:placed", at=now,
            data=data, link=_link(code))


def cancel(c: Conn, o: "Order", user: str, now: datetime) -> None:
    """Sau `PaperStore.cancel`: lệnh đóng ngay thì Lệnh đã hủy, còn chờ chốt thì Đã gửi yêu cầu hủy."""
    code, label, data = _base(c, o)
    if o.status == "pending":
        title, body = "Đã gửi yêu cầu hủy", f"{_head(o)}: phần chưa khớp hủy khi chốt sau phiên"
    elif o.status == "partial":
        title, body = "Lệnh đã hủy", f"{_head(o)}: đã khớp {_done(o, o.filled)}{_rest(o, 'hủy phần còn lại')}"
    elif o.prior_filled:
        title, body = "Lệnh đã hủy", (f"{_head(o)}: đã khớp {nt.qty_text(o.prior_filled)} ở lệnh trước"
                                      f"{_rest(o, 'hủy phần còn lại')}")
    else:
        title, body = "Lệnh đã hủy", _head(o)
    nt.push(c, user, CATEGORY, "canceled", title, body + _tail(code, label), key=f"order:{o.id}:cancel", at=now,
            data=data, link=_link(code), replace=True)


def _filled_data(c: Conn, o: "Order", data: dict[str, Any], realized: tuple[int, int] | None) -> None:
    qty, value, fee, tax, last = _fills(c, o.id)
    data.update({"filled": qty, "value_vnd": value, "fee_vnd": fee, "tax_vnd": tax, "last_fill_at": last,
                 "avg_price": round(value / qty / 1000, 4) if qty else None})
    if realized is not None and o.side == "sell":
        pnl, cost = realized
        data.update({"realized_vnd": pnl, "realized_pct": ratio_pct(pnl, cost)})


def _avg(data: dict[str, Any]) -> str:
    return nt.price_text("LO", data["avg_price"])


def _avg_note(o: "Order", data: dict[str, Any]) -> str:
    """'giá TB 27.05'; có phần khớp ở lệnh trước thì 'giá TB lệnh này 27.05'."""
    return f"giá TB {'lệnh này ' if o.prior_filled else ''}{_avg(data)}"


def live_fill(c: Conn, o: "Order", user: str, now: datetime) -> None:
    """Khớp thêm trong phiên mà lệnh chưa đủ khối lượng: một dòng cho lệnh, ghi đè mỗi lần."""
    code, label, data = _base(c, o)
    _filled_data(c, o, data, None)
    body = f"{_head(o)}: đã khớp {_done(o, data['filled'], total=True)}, {_avg_note(o, data)}{_tail(code, label)}"
    nt.push(c, user, CATEGORY, "partial", "Khớp một phần", body, key=f"order:{o.id}:partial", at=now, data=data,
            link=_link(code), replace=True)


def closed(c: Conn, o: "Order", user: str, now: datetime, realized: tuple[int, int] | None = None) -> None:
    """Lệnh vừa đóng (job sau phiên, khớp đủ trong phiên, bán giải chấp, hết giải). `realized`: (lãi lỗ đã chốt, giá
    vốn phần bán) của lệnh bán. Lệnh đóng vì đã sửa không có tin riêng (tin Lệnh đã sửa của lệnh mới thay)."""
    if o.reason in ("modified", "filled_before_modify"):
        return
    code, label, data = _base(c, o)
    _filled_data(c, o, data, realized)
    tail = _tail(code, label)
    pnl = ""
    if "realized_vnd" in data:
        where = "ở lệnh này " if o.prior_filled else ""
        pnl = f". Lãi lỗ đã chốt {where}{nt.pnl_text(data['realized_vnd'], data['realized_pct'])}"
    if o.reason == "force_sell":
        kind, title = "force_sell", "Bán giải chấp Margin"
        body = f"Bán {nt.qty_text(data['filled'])} {o.symbol} giá {_avg(data)} vì Rtt dưới ngưỡng giải chấp{pnl}{tail}"
    elif o.status == "filled":
        kind, title = "filled", "Khớp toàn bộ"
        body = f"{_head(o)}: khớp {_done(o, data['filled'])}, {_avg_note(o, data)}{pnl}{tail}"
    elif o.status == "partial":
        kind, title = "partial_closed", "Khớp một phần"
        why = REASONS.get(o.reason or "", "hết phiên")
        body = (f"{_head(o)}: khớp {_done(o, data['filled'], total=True)}, {_avg_note(o, data)}, "
                f"phần còn lại hết hiệu lực ({why}){pnl}{tail}")
    elif o.status == "canceled":
        # Hủy giữa phiên, chốt sau phiên mà chưa khớp gì: cập nhật tin yêu cầu hủy thành đã hủy
        cancel(c, o, user, now)
        return
    else:
        kind, title = "expired", "Lệnh hết hạn"
        why = REASONS.get(o.reason or "", "hết phiên")
        rest = _rest(o, f"phần còn lại hết hiệu lực ({why})")
        if data["filled"]:           # khớp một phần trong phiên rồi thiếu nến phút, hết giải hoặc rời giải
            body = f"{_head(o)}: đã khớp {_done(o, data['filled'], total=True)}, {_avg_note(o, data)}{rest}{pnl}{tail}"
        elif o.prior_filled:
            body = f"{_head(o)}: đã khớp {nt.qty_text(o.prior_filled)} ở lệnh trước{rest}{tail}"
        else:
            body = f"{_head(o)}: chưa khớp ({why}){tail}"
    nt.push(c, user, CATEGORY, kind, title, body, key=f"order:{o.id}:closed", at=now, data=data, link=_link(code))
    if kind in ("filled", "partial_closed"):
        # Bước "có kết quả khớp" của hành trình beta (docs/beta-test-script.md): chỉ đếm, không mã, giá, khối lượng
        telemetry.track_event("paper_fill", user, outcome=kind)


# ---------------------------------------------------------------------- nhóm Quy tắc và rủi ro (`risk`)

RULE_SIDES = {"profit": "Chốt lãi", "loss": "Chốt lỗ"}


def rule_state_key(rule_id: int, opened: str, state: str, n: int = 1) -> str:
    """Khóa chống trùng của tin quy tắc: theo quy tắc, lần nắm giữ (phiên mở vị thế) và lần thứ `n` vào trạng thái đó.
    Lần Đạt đầu giữ khóa cũ `rule:<quy tắc>:<phiên mở>` nên tin đã gửi trước khi có `paper_rule_states` không lặp lại.
    >>> rule_state_key(7, "2026-11-23", "met"), rule_state_key(7, "2026-11-23", "met", 2)
    ('rule:7:2026-11-23', 'rule:7:2026-11-23:met2')
    >>> rule_state_key(7, "2026-11-23", "near")
    'rule:7:2026-11-23:near'
    """
    if state == "met":
        return f"rule:{rule_id}:{opened}" if n <= 1 else f"rule:{rule_id}:{opened}:met{n}"
    return f"rule:{rule_id}:{opened}:near" if n <= 1 else f"rule:{rule_id}:{opened}:near{n}"


def _rule_data(c: Conn, user: str, rule_id: int, symbol: str, side: str, label: str, opened: str, day: str | None,
               state: str) -> tuple[dict[str, Any], str]:
    """`data` và link của tin quy tắc: chỉ mã, tên quy tắc, trạng thái, phiên; không khối lượng, giá vốn."""
    row = c.execute("SELECT account_id FROM paper_rules WHERE id = ? AND user_key = ?", (rule_id, user)).fetchone()
    code, account = _account(c, int(row[0])) if row else (None, "Tập luyện")
    link = f"/dau-tu-gia-lap?ma={symbol}" + (f"&tai-khoan={code}" if code else "")
    return ({"symbol": symbol, "side": side, "rule": label, "rule_id": rule_id, "opened": opened, "day": day,
             "state": state, "account": account, "contest": code}, link)


def rule_met(c: Conn, user: str, *, rule_id: int, symbol: str, side: str, label: str, opened: str, day: str | None,
             now: datetime, n: int = 1) -> None:
    """Quy tắc bán của vị thế Đầu tư giả lập chuyển sang Đạt trong một lần nắm giữ (`n`: lần thứ mấy vào Đạt, khóa
    `rule_state_key`). Ghi riêng với `paper_rule_alerts` của tin Telegram: không cần kênh nhận. Hệ thống không tự bán."""
    name = RULE_SIDES.get(side, side)
    when = f" · đóng cửa {date_text(day)}" if day else ""
    data, link = _rule_data(c, user, rule_id, symbol, side, label, opened, day, "met")
    nt.push(c, user, "risk", f"rule_{side}", f"Đạt quy tắc {name}", f"{symbol}: {label}{when}. Hệ thống không tự bán.",
            key=rule_state_key(rule_id, opened, "met", n), at=now, data=data, link=link)


def rule_near(c: Conn, user: str, *, rule_id: int, symbol: str, side: str, label: str, opened: str, day: str | None,
              now: datetime, n: int = 1) -> None:
    """Quy tắc bán chuyển sang Gần đạt (cùng ngưỡng `NEAR_RULE_PCT` của `evaluate_rule`), khóa `rule_state_key`."""
    name = RULE_SIDES.get(side, side)
    when = f" · đóng cửa {date_text(day)}" if day else ""
    data, link = _rule_data(c, user, rule_id, symbol, side, label, opened, day, "near")
    nt.push(c, user, "risk", "rule_near", f"Gần đạt quy tắc {name}",
            f"{symbol}: {label}{when}. Hệ thống không tự bán, bạn tự quyết định và đặt lệnh.",
            key=rule_state_key(rule_id, opened, "near", n), at=now, data=data, link=link)


def margin_call(c: Conn, user: str, *, account_id: int, day: str, rtt_pct: float, call_pct: float, force_pct: float,
                debt_vnd: int, now: datetime) -> None:
    """Rtt sau phiên `day` nằm giữa ngưỡng giải chấp và ngưỡng Call (khóa `margin:<tài khoản>:call:<phiên>`, mỗi phiên
    một tin). Dưới ngưỡng giải chấp thì job bán ngay và tin là `force_sell` của nhóm Giao dịch giả lập."""
    nt.push(c, user, "risk", "margin_call", "Call margin",
            f"Tỷ lệ ký quỹ {vn_num(rtt_pct, 2)}% dưới ngưỡng Call {vn_g(call_pct)}% · đóng cửa {date_text(day)}. "
            f"Dưới {vn_g(force_pct)}% thì bán giải chấp sau phiên.",
            key=f"margin:{account_id}:call:{day}", at=now,
            data={"account": "Tập luyện", "day": day, "rtt_pct": round(rtt_pct, 2), "call_pct": call_pct,
                  "force_pct": force_pct, "debt_vnd": debt_vnd},
            link="/dau-tu-gia-lap/tai-san")


def date_text(iso: str) -> str:
    """'2026-12-04' -> '04/12/2026'."""
    y, m, d = iso[:10].split("-")
    return f"{d}/{m}/{y}"
