"""Job khớp lệnh sau phiên của Đầu tư giả lập (#85 bước 4, docs/paper-trading.md#khớp-lệnh-giai-đoạn-1).

Gom các (phiên, mã) còn lệnh chờ mà phiên đã đóng, tải nến phút một lần cho mỗi cặp, rồi `PaperStore.settle_session`
chốt lệnh của mọi người dùng. Tải lỗi hoặc DNSE chưa có nến thì giữ lệnh cho lần chạy sau; tới giờ mở cửa phiên kế
tiếp vẫn thiếu thì lệnh hết hạn (`no_data`). Chạy lặp an toàn: lệnh đã chốt không xét lại.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from wyckoff.paper.calendar import TZ, hours_of
from wyckoff.paper.minutes import MinuteSource
from wyckoff.paper.store import PaperStore

logger = logging.getLogger(__name__)

CLOSE_GRACE = timedelta(minutes=5)     # chờ DNSE ghi xong nến phút cuối (ATC) sau giờ đóng cửa


@dataclass
class SessionResult:
    day: date
    symbol: str
    bars: int                          # số nến phút tải được; -1 là tải lỗi
    statuses: dict[str, int] = field(default_factory=dict)   # trạng thái lệnh sau khi chốt -> số lệnh
    error: str | None = None


def session_closed(day: date, exchange: str, now: datetime) -> bool:
    return now.astimezone(TZ) >= datetime.combine(day, hours_of(exchange).close, TZ) + CLOSE_GRACE


def run_match(store: PaperStore, fetch: MinuteSource, now: datetime, *, through: date | None = None,
              dry_run: bool = False) -> list[SessionResult]:
    """Chốt các phiên đã đóng tới ngày `through` (mặc định hôm nay). `dry_run`: tải nến, tính khớp, không ghi."""
    if now.tzinfo is None:
        raise ValueError("now phải có múi giờ")
    through = through or now.astimezone(TZ).date()
    sessions: dict[tuple[date, str], list[str]] = {}
    for day, symbol, exchange in store.pending_sessions(through):
        sessions.setdefault((day, symbol), []).append(exchange)
    results = []
    for (day, symbol), exchanges in sessions.items():
        if not all(session_closed(day, ex, now) for ex in exchanges):
            continue
        res = SessionResult(day, symbol, -1)
        try:
            bars = fetch(symbol, day)
            res.bars = len(bars)
        except Exception as exc:  # noqa: BLE001 - mã khác vẫn chạy; lệnh giữ tới lần sau
            logger.warning("Không tải được nến phút %s %s: %s", symbol, day, exc)
            res.error = str(exc)
            bars = []
        usable = bars or None          # rỗng: DNSE chưa có nến (hoặc mã ngừng giao dịch) -> như thiếu dữ liệu
        if dry_run:
            if usable is not None:
                for _, r in store.preview_session(day, symbol, usable):
                    key = "filled" if r.remaining == 0 else ("partial" if r.filled else "expired")
                    res.statuses[key] = res.statuses.get(key, 0) + 1
        else:
            for o in store.settle_session(day, symbol, usable, now):
                res.statuses[o.status] = res.statuses.get(o.status, 0) + 1
        results.append(res)
    return results
