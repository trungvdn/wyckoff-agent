"""Job khớp lệnh sau phiên của Đầu tư giả lập (#85 bước 4, docs/paper-trading.md#khớp-lệnh-giai-đoạn-1).

Gom các (phiên, mã) còn lệnh chờ mà phiên đã đóng, tải nến phút một lần cho mỗi cặp, rồi `PaperStore.settle_session`
chốt lệnh của mọi người dùng. Tải lỗi hoặc DNSE chưa có nến thì giữ lệnh cho lần chạy sau; tới giờ mở cửa phiên kế
tiếp vẫn thiếu thì lệnh hết hạn (`no_data`). Chạy lặp an toàn: lệnh đã chốt không xét lại.
"""
from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Callable

from wyckoff.paper.calendar import TZ, hours_of
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.minutes import MinuteSource
from wyckoff.paper.store import PaperStore

logger = logging.getLogger(__name__)

CLOSE_GRACE = timedelta(minutes=5)     # chờ DNSE ghi xong nến phút cuối (ATC) sau giờ đóng cửa
FETCH_WORKERS = 3                      # số lượt gọi /price/ohlc cùng lúc; DNSE chưa công bố giới hạn, giữ thấp
FETCH_RETRIES = 2                      # thử lại khi 429, lỗi mạng, lỗi máy chủ
RETRY_BACKOFF = 2.0                    # giây, nhân đôi mỗi lần thử lại


@dataclass
class SessionResult:
    day: date
    symbol: str
    bars: int                          # số nến phút tải được; -1 là tải lỗi
    statuses: dict[str, int] = field(default_factory=dict)   # trạng thái lệnh sau khi chốt -> số lệnh
    error: str | None = None


def session_closed(day: date, exchange: str, now: datetime) -> bool:
    return now.astimezone(TZ) >= datetime.combine(day, hours_of(exchange).close, TZ) + CLOSE_GRACE


def retryable(exc: Exception) -> bool:
    """Giới hạn lượt gọi (429), lỗi mạng, lỗi máy chủ thì thử lại; khóa sai, thiếu khóa thì không."""
    return getattr(exc, "kind", None) not in ("auth", "credential", "unsupported")


def fetch_all(fetch: MinuteSource, keys: list[tuple[date, str]], *, workers: int = FETCH_WORKERS,
              retries: int = FETCH_RETRIES, sleep: Callable[[float], None] = time.sleep,
              ) -> dict[tuple[date, str], tuple[list[MinuteBar], Exception | None]]:
    """Tải nến phút cho mọi (phiên, mã), tối đa `workers` lượt gọi DNSE cùng lúc. Lỗi thử lại được thì chờ
    `RETRY_BACKOFF` × 2^lần rồi gọi lại, tối đa `retries` lần; hết lượt thì trả lỗi cuối, không ném."""
    def one(key: tuple[date, str]) -> tuple[list[MinuteBar], Exception | None]:
        day, symbol = key
        for attempt in range(retries + 1):
            try:
                return fetch(symbol, day), None
            except Exception as exc:  # noqa: BLE001 - trả về cho run_match ghi lỗi của đúng mã đó
                if attempt == retries or not retryable(exc):
                    return [], exc
                logger.info("Thử lại nến phút %s %s (lần %d): %s", symbol, day, attempt + 1, exc)
                sleep(RETRY_BACKOFF * 2 ** attempt)
        return [], None                # không tới: vòng lặp luôn trả trong lần cuối
    if not keys:
        return {}
    with ThreadPoolExecutor(max_workers=max(1, min(workers, len(keys)))) as pool:
        return dict(zip(keys, pool.map(one, keys)))


def run_match(store: PaperStore, fetch: MinuteSource, now: datetime, *, through: date | None = None,
              dry_run: bool = False, workers: int = FETCH_WORKERS, retries: int = FETCH_RETRIES,
              sleep: Callable[[float], None] = time.sleep) -> list[SessionResult]:
    """Chốt các phiên đã đóng tới ngày `through` (mặc định hôm nay). `dry_run`: tải nến, tính khớp, không ghi.
    Nến tải song song (`fetch_all`), chốt lệnh vẫn tuần tự trong một kết nối như trước."""
    if now.tzinfo is None:
        raise ValueError("now phải có múi giờ")
    through = through or now.astimezone(TZ).date()
    sessions: dict[tuple[date, str], list[str]] = {}
    for day, symbol, exchange in store.pending_sessions(through):
        sessions.setdefault((day, symbol), []).append(exchange)
    keys = [k for k, exchanges in sessions.items() if all(session_closed(k[0], ex, now) for ex in exchanges)]
    loaded = fetch_all(fetch, keys, workers=workers, retries=retries, sleep=sleep)
    results = []
    for day, symbol in keys:           # chốt tuần tự theo thứ tự cũ; chỉ phần tải nến chạy song song
        res = SessionResult(day, symbol, -1)
        bars, exc = loaded[(day, symbol)]
        if exc is None:
            res.bars = len(bars)
        else:                          # mã khác vẫn chạy; lệnh giữ tới lần sau
            logger.warning("Không tải được nến phút %s %s: %s", symbol, day, exc)
            res.error = str(exc)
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
