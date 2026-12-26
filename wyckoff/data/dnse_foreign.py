"""Khối ngoại theo phiên từ DNSE `GET /price/{mã}/foreign-trading` (#11, docs/data-source.md#khối-ngoại), chỉ GET.

Khóa market data `WYCKOFF_DNSE_MD_*` như nến ngày. Đo ngày 26/12/2026 bằng khóa production:

- Mỗi lần gọi nhận khoảng tối đa 24 giờ, trả các lần cập nhật trong phiên, **mới nhất trước**. Các trường `total*` cộng dồn
  cả phiên và gộp mọi bảng (khớp lệnh, lô lẻ, thỏa thuận), nên chỉ cần `limit=1`.
- Tổng 225 cổ phiếu HOSE ngày 25/12/2026 ra bán ròng 490,1 tỷ, VIC bán ròng 463,8 tỷ, khớp số báo chí đăng.
- Có số từ 08/04/2026. Mã không có giao dịch khối ngoại trong phiên thì danh sách rỗng.
- Header báo `X-Ratelimit-Limit: 100000`, nhưng đường này còn một giới hạn riêng không ghi ở header: 429 `OA-400` sau khoảng
  10.000 lần gọi trong ngày 26/12/2026 (6.000 lần cuối trong khoảng 5 phút), không có `Retry-After`. Các đường khác của
  cùng khóa không bị ảnh hưởng. Vì vậy tải bù chia thành nhiều lượt.
"""
from __future__ import annotations

import http.client
import json
import logging
import time as time_mod
import urllib.parse
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import date, datetime, time
from pathlib import Path
from typing import Any, Callable, Mapping, Protocol

from wyckoff.data.dnse_ohlc import TZ, DnseDataError, dnse_keys
from wyckoff.data.fetcher import RateLimitError
from wyckoff.dnse import Transport, rfc2822_now, sign, urllib_transport
from wyckoff.foreign_flow import ForeignDay, ForeignStore

logger = logging.getLogger(__name__)

PATH = "/price/{symbol}/foreign-trading"
EXCHANGE_OF_MARKET = {"STO": "HOSE", "STX": "HNX", "UPX": "UPCOM"}
DAY_S = 24 * 3600
RETRY_WAIT_S = 1.0
MIN_TRADED = 150    # 12 phiên 10–25/12/2026 có 235–335 mã có khối ngoại; ít hơn mức này là ngày nghỉ hoặc nguồn chưa đủ số


def parse_day(data: Any, symbol: str, day: date, exchange: str) -> ForeignDay:
    """Dòng mới nhất của phiên -> `ForeignDay`; danh sách rỗng là không có giao dịch khối ngoại. Trả nhầm mã hay nhầm ngày
    thì báo lỗi thay vì ghi số sai."""
    rows = data.get("foreigners") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        raise DnseDataError(f"DNSE trả khối ngoại {symbol} sai định dạng")
    if not rows:
        return ForeignDay(symbol, day.isoformat(), exchange)
    r = rows[0]
    if str(r.get("symbol") or "").upper() != symbol or str(r.get("time") or "")[:10] != day.isoformat():
        raise DnseDataError(f"DNSE trả khối ngoại {symbol} ngày {day} lẫn mã hoặc ngày khác")
    try:
        nums = [int(r[k]) for k in ("totalBuyVolume", "totalSellVolume", "totalBuyTradedAmount", "totalSellTradedAmount")]
    except (KeyError, TypeError, ValueError):
        raise DnseDataError(f"DNSE trả khối ngoại {symbol} ngày {day} thiếu số") from None
    if min(nums) < 0:
        raise DnseDataError(f"DNSE trả khối ngoại {symbol} ngày {day} có số âm")
    return ForeignDay(symbol, day.isoformat(), EXCHANGE_OF_MARKET.get(str(r.get("marketId") or "").upper(), exchange), *nums)


class Client(Protocol):
    def day(self, symbol: str, day: date, exchange: str) -> ForeignDay: ...


class ForeignClient:
    """Gọi DNSE, thử lại khi mạng lỗi hay máy chủ trả 5xx. Hết hạn mức (429) hoặc sai khóa thì ném lỗi ngay để dừng cả lượt."""

    def __init__(self, *, environ: Mapping[str, str] | None = None, env_file: Path | None = None,
                 transport: Transport | None = None, retries: int = 3, sleep: Callable[[float], None] = time_mod.sleep) -> None:
        self._key, self._secret, self._base = dnse_keys(environ, env_file)
        self._send = transport or urllib_transport
        self._retries = max(1, retries)
        self._sleep = sleep

    def day(self, symbol: str, day: date, exchange: str) -> ForeignDay:
        path = PATH.format(symbol=symbol)
        start = int(datetime.combine(day, time(0, 0), TZ).timestamp())
        query = urllib.parse.urlencode({"from": start, "to": start + DAY_S - 1, "limit": 1})
        problem = ""
        for attempt in range(self._retries):
            if attempt:
                self._sleep(RETRY_WAIT_S * attempt)
            headers = sign("GET", path, self._key, self._secret, date_value=rfc2822_now(), nonce=uuid.uuid4().hex)
            try:
                status, body = self._send(f"{self._base}{path}?{query}", headers)
            except (OSError, http.client.HTTPException) as exc:      # URLError, timeout, đứt kết nối, thân trả về bị cắt
                problem = type(exc).__name__
                continue
            if status in (401, 403):
                raise DnseDataError(f"DNSE từ chối khóa ({status})", kind="auth")
            if status == 429:
                raise RateLimitError("DNSE báo hết hạn mức gọi khối ngoại (429)")
            if status != 200:
                problem = f"HTTP {status}"
                if status < 500:
                    break
                continue
            try:
                data = json.loads(body or b"null")
            except ValueError:
                problem = "JSON hỏng"
                continue
            return parse_day(data, symbol, day, exchange)
        raise DnseDataError(f"Không tải được khối ngoại {symbol} ngày {day}: {problem}")


@dataclass
class DayReport:
    day: date
    asked: int = 0                              # số mã phải hỏi ở lượt này (chưa có trong bảng)
    rows: list[ForeignDay] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    empty: bool = False                         # nguồn không có số cho phiên này: không ghi gì


def sync_day(client: Client, store: ForeignStore | None, day: date, symbols: Mapping[str, str], *, workers: int = 4,
             refresh: bool = False, synced_at: str = "") -> DayReport:
    """Hỏi các mã chưa có số của một phiên rồi ghi một lần. `store` None là chạy thử, không đọc và không ghi database.

    Hết hạn mức hay sai khóa giữa chừng thì ném lỗi và không ghi phiên đó, nên bảng không có phiên dở dang. Phiên chưa có
    dòng nào mà nguồn gần như rỗng (ngày nghỉ, nguồn chưa cập nhật) cũng không ghi: nếu ghi, số 0 đó sẽ bị coi là số thật.
    `refresh`: hỏi lại mọi mã rồi ghi đè; mã lỗi mà đã có số cũ thì giữ số cũ, không tính là thiếu.
    """
    key = day.isoformat()
    have = store.known(key) if store is not None else set()
    known = set() if refresh else have
    todo = {s: ex for s, ex in symbols.items() if s not in known}
    rep = DayReport(day, asked=len(todo))
    if todo:
        with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
            jobs = {pool.submit(client.day, s, day, ex): s for s, ex in todo.items()}
            try:
                for job in as_completed(jobs):
                    try:
                        rep.rows.append(job.result())
                    except RateLimitError:
                        raise
                    except DnseDataError as exc:
                        if exc.kind in ("auth", "credential"):
                            raise
                        logger.warning("%s", exc)
                        rep.failed.append(jobs[job])
            except BaseException:
                pool.shutdown(wait=False, cancel_futures=True)
                raise
    rep.rows.sort(key=lambda r: r.symbol)
    rep.failed.sort()
    if not known and sum(r.traded for r in rep.rows) < MIN_TRADED:
        rep.empty = True
        return rep
    if store is not None:
        counts: dict[str, tuple[int, int]] = {}
        for sym, ex in symbols.items():
            asked, failed = counts.get(ex, (0, 0))
            counts[ex] = (asked + 1, failed + (sym in rep.failed and sym not in have))
        store.save(key, rep.rows, counts, synced_at or datetime.now(TZ).isoformat(timespec="seconds"))
    return rep
