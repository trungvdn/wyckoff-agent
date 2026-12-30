"""Báo ở chuông khi mẫu hình LTSR chuyển trạng thái ở mã người dùng đang theo dõi hoặc nắm giữ (docs/ltsr.md#báo-ở-chuông).

`scripts/send_alerts.py` gọi sau phiên. Chỉ xét lần chuyển trạng thái được biết ở đúng phiên mới nhất, theo nến đã đóng; hệ thống không
phân tích nến đang chạy nên không có tin tạm trong phiên. Mỗi trạng thái mỗi phiên một tin gom mọi mã, khóa `ltsr:<loại>:<phiên>` nên job
chạy lặp không báo hai lần. Tin không nói mã nào đang nắm giữ, không khuyến nghị; chỉ nằm ở chuông. Tin Telegram của R, ST, C ở
`wyckoff/ltsr/telegram.py`.
"""
from __future__ import annotations

import logging
from collections.abc import Callable, Iterable
from datetime import date, timedelta
from typing import Any

from wyckoff.fmt import vn_int
from wyckoff.ltsr.engine import State
from wyckoff.notifications import NotificationStore

logger = logging.getLogger(__name__)

# Trạng thái -> (loại tin, câu đi sau tên mã hoặc số mã)
KINDS = {
    State.LOW_VOLUME_TEST.value: ("ltsr_test_detected", "có phiên kiểm tra cung khối lượng thấp"),
    State.SELL_OFF.value: ("ltsr_sell_off_detected", "có phiên bán mạnh sau phiên kiểm tra cung"),
    State.REJECTION.value: ("ltsr_rejection_detected", "có dấu hiệu lực bán không tiếp diễn"),
    State.RETEST.value: ("ltsr_retest_detected", "đang kiểm tra lại vùng đáy"),
    State.CONFIRMED.value: ("ltsr_confirmed", "đủ điều kiện xác nhận mẫu hình LTSR"),
    State.FAILED.value: ("ltsr_failed", "có mẫu hình LTSR thất bại"),
}
BODY_SYMBOLS = 8
MAX_AGE_DAYS = 30                       # mã ngừng cập nhật giá: phiên cuối cũ hơn thì không báo (tin cũ bị dọn sau 90 ngày, báo lại là trùng)


def symbol_events(symbol: str, view: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Lần chuyển trạng thái biết ở phiên mới nhất; một mẫu hình đi nhiều bước trong một phiên thì chỉ lấy bước cuối."""
    if not view:
        return []
    out = []
    # Mẫu hình vừa thất bại không hiện ở trang nên nằm riêng ở `just_failed`
    for p in filter(None, [view.get("current"), *view.get("past", []), *view.get("just_failed", [])]):
        today = [e for e in p["events"] if e["detected"] == view["as_of"] and e["state"] in KINDS]
        if today:
            e = today[-1]
            out.append({"symbol": symbol, "pattern": p["id"], "state": e["state"], "reason": e["reason"], "score": e["score"], "event_day": e["date"], "day": view["as_of"]})
    return out


def _day(iso: str) -> str:
    y, m, d = iso.split("-")
    return f"{d}/{m}/{y}"


def notices(events: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Gom sự kiện của các mã thành tin, theo thứ tự của `KINDS`."""
    out = []
    rows = sorted(events, key=lambda e: e["symbol"])
    for state, (kind, text) in KINDS.items():
        for day in sorted({e["day"] for e in rows if e["state"] == state}):
            items = [e for e in rows if e["state"] == state and e["day"] == day]
            names = list(dict.fromkeys(e["symbol"] for e in items))
            one = len(names) == 1
            listed = ", ".join(names[:BODY_SYMBOLS]) + (f" và {vn_int(len(names) - BODY_SYMBOLS)} mã khác" if len(names) > BODY_SYMBOLS else "")
            body = f"Theo giá đóng cửa phiên {_day(day)}. " + (items[-1]["reason"] if one else f"{listed}.")
            out.append({
                "kind": kind, "key": f"ltsr:{kind}:{day}", "title": f"{names[0]} {text}" if one else f"{vn_int(len(names))} mã {text}", "body": body,
                "data": {"day": day, "items": [{k: e[k] for k in ("symbol", "reason", "score", "event_day")} for e in items]},
                "link": f"/co-phieu/{names[0]}?mau-hinh=1" if one else f"/loc-co-phieu?dk=ltsr_state:{state};ltsr_ago:..0"})
    return out


def check_ltsr(store: NotificationStore, symbols: Iterable[str], load: Callable[[str], dict[str, Any] | None], *, dry_run: bool = False,
               today: date | None = None) -> list[dict[str, Any]]:
    """Các tin của một người dùng ở phiên mới nhất; `dry_run` không ghi. `load`: khối `ltsr` của một mã."""
    events: list[dict[str, Any]] = []
    oldest = ((today or date.today()) - timedelta(days=MAX_AGE_DAYS)).isoformat()
    for s in sorted(set(symbols)):
        try:
            events += [e for e in symbol_events(s, load(s)) if e["day"] >= oldest]
        except Exception as exc:  # noqa: BLE001 - một mã lỗi không làm hỏng các mã khác
            logger.warning("Không xét được mẫu hình LTSR của %s: %s", s, type(exc).__name__)
    out = notices(events)
    if not dry_run:
        for n in out:
            store.add("risk", n["kind"], n["title"], n["body"], key=n["key"], data=n["data"], link=n["link"])
    return out
