"""Xuất CSV danh mục, lịch sử chốt, Giả lập mua bán (roadmap #66, docs/forward-test.md#xuất-csv) và Đầu tư giả lập
(#85, docs/paper-trading.md#xuất-csv).

Định dạng cho Excel tiếng Việt: UTF-8 có BOM, phân cách `;`, số kiểu `1.725,36`, ngày `19/11/2026`. Giá tính bằng nghìn
đồng như trên trang, tiền tính bằng đồng. Ô chữ do người dùng nhập (ghi chú, tên quy tắc) bắt đầu bằng `=`, `+`, `-`, `@`
thì thêm `'` để Excel không chạy như công thức. Dữ liệu riêng của người đang đăng nhập: không ghi ra file trên server.
"""
from __future__ import annotations

import csv
import io
from typing import Any, Iterable

from wyckoff.fmt import vn_num
from wyckoff.paper.reasons import tag_label

SIDE_TEXT = {"profit": "Chốt lãi", "loss": "Chốt lỗ"}
STATUS_TEXT = {"holding": "Đang giữ", "waiting": "Chưa có phiên", "sold": "Đã chốt", "error": "Lỗi dữ liệu"}
_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def num(x: float | None, d: int = 2) -> str:
    """1725.36 -> '1.725,36'; None -> ô trống."""
    return "" if x is None else vn_num(float(x), d)


def day(iso: str | None) -> str:
    """'2026-11-19' -> '19/11/2026'; None -> ô trống."""
    if not iso:
        return ""
    y, m, d = iso[:10].split("-")
    return f"{d}/{m}/{y}"


def text(s: str | None) -> str:
    """Ô chữ: chặn công thức (CSV injection)."""
    if not s:
        return ""
    return "'" + s if s.startswith(_FORMULA_START) else s


def to_csv(header: list[str], rows: Iterable[list[str]]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";", lineterminator="\r\n", quoting=csv.QUOTE_MINIMAL)
    w.writerow(header)
    w.writerows(rows)
    return ("﻿" + buf.getvalue()).encode("utf-8")


HOLDINGS_HEADER = ["Mã", "Số lượng", "Giá vốn (nghìn đồng)", "Ngày mua", "Giá đóng cửa (nghìn đồng)", "Ngày giá",
                   "Giá trị vốn (đồng)", "Giá trị hiện tại (đồng)", "Lãi/lỗ (đồng)", "Lãi/lỗ (%)", "Giai đoạn", "Pha",
                   "Cảnh báo", "Lỗi dữ liệu"]


def holdings_csv(rows: list[dict[str, Any]]) -> bytes:
    """Danh mục Nắm giữ từ các dòng của `/api/portfolio` (lãi/lỗ theo giá đóng cửa, chưa trừ chi phí)."""
    out = []
    for r in rows:
        ok = r.get("error") is None
        out.append([r["symbol"], num(r["quantity"], 0), num(r["cost"]), day(r["bought_on"]),
                    num(r["price"]) if ok else "", day(r["as_of"]) if ok else "", num(r["cost_value"], 0),
                    num(r["value"], 0) if ok else "", num(r["pl"], 0) if ok else "", num(r["pl_pct"]) if ok else "",
                    text(r["stage"]) if ok else "", text(r["phase"]) if ok else "",
                    "Bật" if r.get("alerts_enabled", True) else "Tắt", "" if ok else text(r["error"])])
    return to_csv(HOLDINGS_HEADER, out)


def _signal(row: dict[str, Any]) -> tuple[str, str]:
    s = row.get("signal")
    return (text(s["rule"]), day(s["date"])) if s else ("", "")


def _hold_now(row: dict[str, Any]) -> str:
    cmp = row.get("comparison")
    return num(cmp["now"]["hold_ret_pct"]) if cmp else ""


CLOSED_HEADER = ["Ngày bán", "Mã", "Loại", "Một phần", "Số lượng bán", "Giá vốn (nghìn đồng)", "Ngày mua",
                 "Giá bán (nghìn đồng)", "Giá trị vốn (đồng)", "Lợi nhuận sau chi phí (đồng)", "Lợi nhuận sau chi phí (%)",
                 "Quy tắc đạt đầu tiên", "Ngày quy tắc đạt", "Giữ tới hiện tại (%)", "Ghi chú"]


def closed_csv(items: list[tuple[Any, dict[str, Any]]]) -> bytes:
    """Lịch sử chốt của Nắm giữ: mỗi phần tử là (`ClosedPosition`, dòng của `/api/portfolio/closed`). Thông tin lệnh lấy từ
    lệnh đã lưu nên dòng lỗi dữ liệu giá vẫn có ngày, giá bán và ghi chú."""
    out = []
    for c, r in items:
        ok = r.get("error") is None
        rule, rule_day = _signal(r)
        out.append([day(c.sell_date), c.symbol, SIDE_TEXT.get(c.side, c.side), "Có" if c.partial else "Không",
                    num(c.quantity, 0), num(c.cost), day(c.bought_on), num(c.sell_price), num(r["cost_value"], 0),
                    num(r.get("pl"), 0) if ok else "", num(r.get("pl_pct")) if ok else "", rule, rule_day, _hold_now(r),
                    text(c.note)])
    return to_csv(CLOSED_HEADER, out)


FORWARD_HEADER = ["Mã", "Trạng thái", "Số lượng", "Giá mua (nghìn đồng)", "Ngày mua", "Giá trị vốn (đồng)", "Loại chốt",
                  "Ngày bán", "Giá bán (nghìn đồng)", "Giá đóng cửa gần nhất (nghìn đồng)", "Ngày giá", "Lãi/lỗ (đồng)",
                  "Lãi/lỗ (%)", "Quy tắc đạt đầu tiên", "Ngày quy tắc đạt", "Giữ tới hiện tại (%)", "Ghi chú"]


def forward_csv(items: list[tuple[Any, dict[str, Any]]]) -> bytes:
    """Giả lập mua bán: mỗi phần tử là (`Position`, dòng của `/api/forward-test`). Đang giữ: lãi/lỗ theo giá đóng cửa, chưa
    trừ chi phí; đã chốt: sau chi phí khứ hồi, như trên trang."""
    out = []
    for p, r in items:
        sale = p.sale
        status = "sold" if sale is not None else r.get("status", "error")
        ok = r.get("error") is None
        rule, rule_day = _signal(r)
        out.append([p.symbol, STATUS_TEXT.get(status, status), num(p.quantity, 0), num(p.buy_price), day(p.buy_date),
                    num(r["cost_value"], 0), SIDE_TEXT.get(sale.side, sale.side) if sale else "",
                    day(sale.sell_date) if sale else "", num(sale.sell_price) if sale else "",
                    num(r.get("price")) if ok and not sale else "", day(r.get("as_of")) if ok and not sale else "",
                    num(r.get("pl"), 0) if ok else "", num(r.get("pl_pct")) if ok else "", rule, rule_day, _hold_now(r),
                    text(sale.note) if sale else ""])
    return to_csv(FORWARD_HEADER, out)


PAPER_SIDE = {"buy": "Mua", "sell": "Bán"}
PAPER_STATUS = {"pending": "Chờ khớp", "filled": "Khớp hết", "partial": "Khớp một phần", "expired": "Hết hạn",
                "canceled": "Đã hủy"}
PAPER_REASON = {"canceled": "hủy giữa phiên", "locked": "giá ở trần hoặc sàn cả phiên", "expired": "hết phiên",
                "no_data": "thiếu dữ liệu khớp", "reset": "đặt lại vốn", "modified": "đã sửa",
                "filled_before_modify": "lệnh cũ đã khớp đủ trước lúc sửa"}
PAPER_ORDERS_HEADER = ["Ngày đặt", "Giờ đặt", "Phiên", "Mã", "Sàn", "Chiều", "Loại lệnh", "Giá đặt (nghìn đồng)",
                       "Khối lượng", "Đã khớp", "Trạng thái", "Lý do", "Lý do vào lệnh"]
PAPER_FILLS_HEADER = ["Phiên", "Giờ khớp", "Mã", "Chiều", "Khối lượng", "Giá khớp (nghìn đồng)", "Giá trị (đồng)",
                      "Phí (đồng)", "Thuế (đồng)", "Về tài khoản"]


def _clock(iso: str | None) -> str:
    return iso[11:16] if iso and len(iso) >= 16 else ""


def paper_orders_csv(orders: list[Any]) -> bytes:
    """Sổ lệnh của tài khoản ảo đang mở (`Order` của `wyckoff/paper/store.py`), mới nhất trước."""
    out = []
    for o in orders:
        status = "Chờ hủy sau phiên" if o.status == "pending" and o.canceled_at else PAPER_STATUS.get(o.status, o.status)
        out.append([day(o.placed_at), _clock(o.placed_at), day(o.session_date), o.symbol, o.exchange,
                    PAPER_SIDE.get(o.side, o.side), o.kind, num(o.price) if o.price is not None else "",
                    num(o.quantity, 0), num(o.filled, 0), status,
                    PAPER_REASON.get(o.reason or "", "") if o.status != "filled" else "",
                    tag_label(o.side, o.tag) if getattr(o, "tag", None) else ""])
    return to_csv(PAPER_ORDERS_HEADER, out)


def paper_fills_csv(fills: list[Any]) -> bytes:
    """Lệnh khớp của tài khoản ảo đang mở (`FillRow`): giá trị, phí, thuế bằng đồng, mốc về tài khoản (T+2)."""
    out = [[day(f.session_date), _clock(f.filled_at), f.symbol, PAPER_SIDE.get(f.side, f.side), num(f.quantity, 0),
            num(f.price), num(f.value, 0), num(f.fee, 0), num(f.tax, 0),
            f"{day(f.available_at)} {_clock(f.available_at)}".strip()] for f in fills]
    return to_csv(PAPER_FILLS_HEADER, out)


PAPER_TRADES_HEADER = ["Mã", "Trạng thái", "Ngày mua", "Giá mua (nghìn đồng)", "Khối lượng mua", "Ngày bán gần nhất",
                       "Giá bán bình quân (nghìn đồng)", "Khối lượng đã bán", "Số phiên giữ", "Lý do mua", "Lý do bán",
                       "Lãi lỗ đã chốt (đồng)", "Lãi lỗ đã chốt (%)", "Cao nhất khi giữ (%)", "Thấp nhất khi giữ (%)", "Ghi chú"]
TRADE_STATUS = {"open": "Đang giữ", "partial": "Bán một phần", "closed": "Đã đóng"}


def paper_trades_csv(trades: list[dict[str, Any]]) -> bytes:
    """Thương vụ của tab Lịch sử (`wyckoff/paper/trades.py`): lãi lỗ theo FIFO, sau phí và thuế."""
    out = [[t["symbol"], TRADE_STATUS[t["status"]], day(t["buy_date"]), num(t["buy_price"]), num(t["quantity"], 0),
            day(t["sell_date"]), num(t["sell_price"]), num(t["sold_quantity"], 0), num(t["held"], 0), t["reason"],
            ", ".join(dict.fromkeys(s["reason"] for s in t["sells"])), num(t["realized_vnd"], 0), num(t["realized_pct"]),
            num(t["high_pct"]), num(t["low_pct"]), text(t["note"])] for t in trades]
    return to_csv(PAPER_TRADES_HEADER, out)


PAPER_ASSETS_HEADER = ["Phiên", "Tài sản ròng cuối phiên (đồng)", "Thay đổi (đồng)", "Thay đổi (%)",
                       "Từ đầu kỳ (%)", "VN-Index từ đầu kỳ (%)", "Thấp hơn đỉnh (%)"]


def paper_assets_csv(view: dict[str, Any]) -> bytes:
    """Tài sản ròng từng phiên trong kỳ (kết quả `analytics` của `wyckoff/paper/assets.py`), mới nhất trước."""
    points = {p["date"]: p for p in view["series"]}
    out = []
    for r in view["daily"]:
        p = points[r["date"]]
        out.append([day(r["date"]), num(r["nav"], 0), num(r["change"], 0), num(r["change_pct"]), num(p["pct"]),
                    num(p["index_pct"]), num(p["drawdown_pct"])])
    return to_csv(PAPER_ASSETS_HEADER, out)
