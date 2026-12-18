"""Nến 1 phút của một phiên từ DNSE REST `/price/ohlc` (`resolution=1`) cho job khớp sau phiên (#85 bước 4).

Cùng khóa market data `WYCKOFF_DNSE_MD_*` và cách ký với `wyckoff/data/dnse_ohlc.py`, `RealtimeHub.prime` (#70). Nến phút
là giá thật chưa điều chỉnh của phiên, khối lượng tính bằng cổ phiếu. Chỉ server dùng, không trả cho trình duyệt.
Chỉ lệnh GET.
"""
from __future__ import annotations

import json
import urllib.parse
import uuid
from datetime import date, datetime, time
from pathlib import Path
from typing import Any, Callable, Mapping

from wyckoff.data.dnse_ohlc import KEY_HINT, DnseDataError, _message, dnse_keys
from wyckoff.dnse import Transport, rfc2822_now, sign, urllib_transport
from wyckoff.paper.calendar import TZ
from wyckoff.paper.matching import MinuteBar

PATH = "/price/ohlc"
MAX_PAGES = 5

MinuteSource = Callable[[str, date], list[MinuteBar]]


def parse_minutes(data: Any, day: date) -> list[MinuteBar]:
    """`{t, o, h, l, c, v}` (t là giây Unix, đầu phút) -> nến của ngày `day`, theo giờ, bỏ dòng thiếu số."""
    if not isinstance(data, dict) or not data.get("t"):
        return []
    n = len(data["t"])
    if any(len(data.get(k) or []) != n for k in "ohlcv"):
        raise DnseDataError("DNSE trả nến phút thiếu cột hoặc lệch độ dài")
    out: dict[datetime, MinuteBar] = {}
    for i, stamp in enumerate(data["t"]):
        try:
            at = datetime.fromtimestamp(float(stamp), TZ)
            o, h, lo, c, v = (float(data[k][i]) for k in "ohlcv")
        except (TypeError, ValueError):
            continue
        if at.date() == day:
            out[at] = MinuteBar(at, o, h, lo, c, v)
    return [out[k] for k in sorted(out)]


def _now() -> datetime:
    return datetime.now(TZ)


def dnse_minutes(*, environ: Mapping[str, str] | None = None, env_file: Path | None = None,
                 transport: Transport | None = None, kind: str = "STOCK",
                 clock: Callable[[], datetime] | None = None) -> MinuteSource:
    """Hàm tải nến phút `(mã, ngày) -> list[MinuteBar]`. `kind`: STOCK hoặc INDEX (thẻ chỉ số của Bảng giá,
    `wyckoff/market_indices.py`). Lỗi mạng, khóa, giới hạn lượt gọi đều ném `DnseDataError`."""
    send = transport or urllib_transport

    def _fetch(symbol: str, day: date) -> list[MinuteBar]:
        key, secret, base = dnse_keys(environ, env_file)
        start = int(datetime.combine(day, time(0, 0), TZ).timestamp())
        # `to` ở tương lai (cuối ngày khi phiên đang chạy) thì DNSE trả rỗng: cắt về lúc gọi (+60 giây cho nến đang chạy)
        end = int(datetime.combine(day, time(23, 59, 59), TZ).timestamp())
        to = min(end, int((clock or _now)().timestamp()) + 60)
        query: dict[str, Any] = {"symbol": symbol.upper(), "resolution": "1", "type": kind, "from": start, "to": to}
        bars: dict[datetime, MinuteBar] = {}
        for _ in range(MAX_PAGES):
            headers = sign("GET", PATH, key, secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
            status, body = send(f"{base}{PATH}?{urllib.parse.urlencode(query)}", headers)
            if status in (401, 403):
                raise DnseDataError(f"DNSE từ chối khóa ({status}); {KEY_HINT}", kind="auth")
            if status == 429:          # job sau phiên chờ rồi thử lại (`wyckoff/paper/job.py::fetch_all`)
                raise DnseDataError(f"DNSE giới hạn lượt gọi (429) khi tải nến phút {symbol}", kind="rate_limit")
            if status != 200:
                raise DnseDataError(f"DNSE trả {status} khi tải nến phút {symbol}: {_message(body)}")
            data = json.loads(body or b"null")
            for b in parse_minutes(data, day):
                bars[b.at] = b
            nxt = int((data or {}).get("nextTime") or 0) if isinstance(data, dict) else 0
            if nxt <= query["from"] or nxt > to:
                break
            query["from"] = nxt
        return [bars[k] for k in sorted(bars)]

    return _fetch
