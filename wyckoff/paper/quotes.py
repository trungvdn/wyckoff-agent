"""Sàn, giá tham chiếu, trần sàn của phiên áp dụng cho form lệnh Đầu tư giả lập (#85 bước 5).

- **Sàn:** `marketId` trong `/price/{mã}/secdef` của DNSE (khóa market data `WYCKOFF_DNSE_MD_*`), lưu đệm theo ngày.
  Mã DEMO (dữ liệu tổng hợp) coi là HOSE để chạy thử không cần mạng.
- **Giá tham chiếu:** lệnh thuộc phiên hôm nay dùng `basicPrice` của `secdef` (đúng cả ngày giao dịch không hưởng
  quyền). Lệnh thuộc phiên sau, hoặc không lấy được `secdef`: giá đóng cửa phiên liền trước trong `cache/`; cache chưa
  có phiên đó (chưa đồng bộ giá sau phiên) thì báo lỗi, không đoán.
"""
from __future__ import annotations

import json
import threading
import urllib.parse
import uuid
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Callable, Iterable

from wyckoff.dnse import Transport, rfc2822_now, sign, urllib_transport
from wyckoff.paper.calendar import TZ, KINDS, kind_supported, previous_trading_day, session_for
from wyckoff.paper.rules import price_band
from wyckoff.realtime import Info, parse_secdef

DEMO = "DEMO"
SecdefSource = Callable[[str], Info | None]
CloseSource = Callable[[str], list[tuple[date, float]]]     # (ngày, giá đóng cửa) tăng dần


class QuoteError(ValueError):
    pass


@dataclass(frozen=True)
class Quote:
    symbol: str
    exchange: str
    session_day: date
    not_before: datetime
    ref_k: float
    floor_k: float
    ceiling_k: float
    ref_source: str               # "secdef" hoặc "close"
    last_close_k: float | None    # đóng cửa gần nhất trong cache (giá trị cổ phiếu, biểu đồ)
    last_date: date | None
    kinds: tuple[str, ...]        # loại lệnh sàn này nhận


def dnse_secdef(api_key: str, api_secret: str, base_url: str, *, transport: Transport | None = None) -> SecdefSource:
    """`mã -> Info` từ DNSE, lưu đệm theo (mã, ngày). Lỗi mạng hay khóa trả None để dùng giá đóng cửa trong cache."""
    send = transport or urllib_transport
    cache: dict[tuple[str, date], Info | None] = {}
    lock = threading.Lock()

    def fetch(symbol: str) -> Info | None:
        if not api_key or not api_secret:
            return None
        key = (symbol, datetime.now(TZ).date())
        with lock:
            if key in cache:
                return cache[key]
        path = f"/price/{urllib.parse.quote(symbol, safe='')}/secdef"
        headers = sign("GET", path, api_key, api_secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
        try:
            status, body = send(base_url.rstrip("/") + path, headers)
            info = parse_secdef(json.loads(body or b"null")) if status == 200 else None
        except Exception:  # noqa: BLE001 - thiếu secdef thì dùng cache, lỗi không làm hỏng form
            info = None
        if info is not None:           # lỗi thì lần sau hỏi lại
            with lock:
                cache[key] = info
        return info

    return fetch


def quote(symbol: str, kind: str, now: datetime, *, closes: CloseSource, secdef: SecdefSource,
          holidays: Iterable[date] = ()) -> Quote:
    symbol = symbol.upper()
    if kind not in KINDS:
        raise QuoteError(f"Loại lệnh không hỗ trợ: {kind}")
    hs = frozenset(holidays)
    info = None if symbol == DEMO else secdef(symbol)
    exchange = "HOSE" if symbol == DEMO else (info.exchange if info else None)
    if exchange is None:
        raise QuoteError(f"Chưa xác định được sàn của {symbol} (không lấy được thông tin mã từ DNSE). Thử lại sau.")
    try:
        rows = closes(symbol)
    except Exception as exc:  # noqa: BLE001 - mã không có dữ liệu giá
        raise QuoteError(f"Chưa có dữ liệu giá của {symbol}.") from exc
    last_date, last_close = (rows[-1] if rows else (None, None))
    session = session_for(now, exchange, kind, hs)
    today = now.astimezone(TZ).date()
    if info is not None and info.ref and session.day == today:
        ref, source = float(info.ref), "secdef"
    else:
        prev = previous_trading_day(session.day, hs)
        before = [(d, c) for d, c in rows if d < session.day]
        if not before or (symbol != DEMO and before[-1][0] < prev):
            raise QuoteError(f"Chưa có giá đóng cửa phiên {prev:%d/%m/%Y} của {symbol}: đặt lại sau khi đồng bộ giá cuối ngày.")
        ref, source = float(before[-1][1]), "close"
    floor_k, ceiling_k = price_band(ref, exchange)
    kinds = tuple(k for k in KINDS if kind_supported(k, exchange))
    return Quote(symbol, exchange, session.day, session.not_before, ref, floor_k, ceiling_k, source,
                 last_close, last_date, kinds)


def view_closes(bars: list[dict[str, Any]]) -> list[tuple[date, float]]:
    """Nến của view model (`t` ISO, `c`) -> (ngày, đóng cửa)."""
    out = []
    for b in bars:
        if b.get("c") is not None:
            out.append((date.fromisoformat(str(b["t"])[:10]), float(b["c"])))
    return out
