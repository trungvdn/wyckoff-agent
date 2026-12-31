"""Giá trong phiên của mọi mã HOSE cho mốc "1 phiên" ở phần Cổ phiếu của trang Thị trường (`/api/realtime/market/stocks`,
docs/broker-dnse.md#giá-trong-phiên-của-mọi-mã-hose).

DNSE cho mỗi khóa tối đa 200 kênh WebSocket (đo ngày 23/12/2026: `MAX_CHANNELS_EXCEEDED`), không đủ cho hơn 300 mã HOSE,
nên ghép hai nguồn: mã mà `RealtimeHub` đang nghe `tick_extra` (rổ VN30 của Bảng giá, mã có người mở) lấy thẳng lệnh khớp
mới nhất trong RAM; các mã còn lại hỏi `GET /price/{mã}/trades/latest` xoay vòng, mã vốn hóa lớn hỏi dày hơn. Mã trong danh
sách người dùng đang mở ở cột trái trang Phương pháp Wyckoff (`focus`) chiếm chỗ hỏi dày trước, tổng số lần gọi không tăng.

Giá tham chiếu bắt đầu từ đóng cửa phiên trước trong `cache/`, rồi thay dần bằng `secdef` (đúng cả ngày không hưởng quyền).
`secdef` có hạn mức riêng rất thấp, dùng chung với Bước giá (cùng ngày đo: 429 sau vài trăm lần gọi), nên chỉ hỏi một mã mỗi
`REF_EVERY` giây, mã lệch xa đóng cửa trước hỏi trước, dùng lại số hub đã có, và gặp lỗi thì nghỉ `REF_PAUSE` giây.

Chỉ chạy khi có người đang xem (`touch`), trong giờ khớp lệnh HOSE; nghỉ trưa và sau đóng cửa mỗi mã chỉ hỏi thêm một lần
để chốt giá. Giá chỉ nằm trong RAM: không vào `cache/`, database, phân tích hay cảnh báo. Giá nghìn đồng, chưa điều chỉnh.
"""
from __future__ import annotations

import asyncio
import logging
import time as _time
import urllib.parse
from collections.abc import Callable, Iterable, Mapping, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, time
from statistics import median
from typing import Any

from wyckoff.market_breadth import price_state
from wyckoff.realtime import TZ, Info, RealtimeHub, parse_depth, parse_secdef

logger = logging.getLogger(__name__)

LEASE_SECONDS = 45
# Khung giờ có khớp lệnh trên HOSE: từ lúc có giá mở cửa ATO; mốc cuối trễ một phút để nhận lệnh khớp cuối và giá ATC
WINDOWS = ((time(9, 14), time(11, 31)), (time(13, 0), time(14, 46)))
BIG = 50                    # số mã (ngoài mã đang nghe trực tiếp) được hỏi dày hơn: mã người dùng đang mở, rồi vốn hóa lớn nhất
BIG_EVERY, SMALL_EVERY = 20.0, 120.0   # giây; khoảng 4,5 lần gọi mỗi giây, dưới 70.000 mỗi phiên (hạn mức 100.000)
BATCH, FIRST_BATCH = 5, 24  # số mã mỗi giây: lúc chạy đều, lúc mới mở trang (chưa có giá nào)
WORKERS = 8
REF_EVERY = 4.0             # giây giữa hai lần hỏi `secdef`: 300 mã trong khoảng 20 phút
REF_PAUSE = 900.0           # nghỉ sau khi `secdef` lỗi (hết hạn mức), để không lấy phần của Bước giá
READY_PCT = 90              # đủ chừng này % số mã đã hỏi thì mới vẽ, để không lẫn giá hôm nay với hôm trước


@dataclass(frozen=True)
class Last:
    """Lần hỏi gần nhất của một mã trong ngày: giá khớp cuối (None: chưa khớp lệnh nào hoặc lỗi), giờ khớp."""
    at: datetime
    price: float | None
    traded: datetime | None


def matching(now: datetime) -> bool:
    t = now.astimezone(TZ).time()
    return any(a <= t < b for a, b in WINDOWS)


def last_mark(now: datetime) -> datetime | None:
    """Mốc cuối khung khớp lệnh gần nhất đã qua trong ngày: giá hỏi sau mốc này không cần hỏi lại tới khung sau."""
    local = now.astimezone(TZ)
    ends = [b for _, b in WINDOWS if b <= local.time()]
    return datetime.combine(local.date(), ends[-1], TZ) if ends else None


def parse_latest(data: Any, now: datetime) -> tuple[float, datetime] | None:
    """`/price/{mã}/trades/latest`: lệnh khớp mới nhất của bảng lô chẵn G1, chỉ nhận lệnh của hôm nay."""
    rows = data.get("trades") if isinstance(data, dict) else None
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, dict) or row.get("boardId") not in (None, "G1"):
            continue
        raw = row.get("time")
        at: datetime | None = None
        if isinstance(raw, str):
            try:
                at = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            except ValueError:
                continue
            at = at.replace(tzinfo=TZ) if at.tzinfo is None else at.astimezone(TZ)
        parsed = parse_depth({**row, "T": "te", "time": at.timestamp() if at else raw}, now)
        if parsed is None or parsed[1].day != now.astimezone(TZ).date():
            continue
        return parsed[1].price, parsed[1].updated    # type: ignore[union-attr]
    return None


class LiveBoard:
    """Giữ giá trong phiên của `symbols` (đã xếp theo vốn hóa giảm dần). `step` chạy được một mình trong test."""

    def __init__(self, hub: Callable[[], RealtimeHub], clock: Callable[[], datetime],
                 monotonic: Callable[[], float] = _time.monotonic) -> None:
        self._hub, self._clock, self._mono = hub, clock, monotonic
        self.symbols: tuple[str, ...] = ()
        self.until = 0.0
        self.focus: dict[str, float] = {}       # mã trong danh sách đang có người mở -> hạn giữ
        self.day: date | None = None
        self.info: dict[str, Info] = {}         # tham chiếu hôm nay đã xác nhận bằng `secdef`
        self.closes: dict[str, float] = {}      # đóng cửa phiên trước, dùng tới khi có `info`
        self._ref_at = 0.0                      # sớm nhất được hỏi `secdef` lần nữa
        self.last: dict[str, Last] = {}
        self._fails = 0
        self._task: asyncio.Task[None] | None = None

    # ------------------------------------------------------------------ người xem
    def touch(self, closes: Mapping[str, float], focus: Iterable[str] = ()) -> None:
        """Gia hạn việc cập nhật. `closes`: mã -> đóng cửa phiên trước, đã xếp theo vốn hóa giảm dần. `focus`: mã của danh
        sách đang mở, được hỏi trước và hỏi dày."""
        self.symbols, self.closes = tuple(closes), dict(closes)
        mono = self._mono()
        self.until = mono + LEASE_SECONDS
        self.focus = {s: t for s, t in self.focus.items() if t > mono} | {s: self.until for s in focus if s in self.closes}
        self._roll()

    def _roll(self) -> None:
        today = self._clock().astimezone(TZ).date()
        if self.day != today:
            self.day, self.info, self.last = today, {}, {}

    # ------------------------------------------------------------------ nguồn giá
    def _stream(self, s: str) -> tuple[float, datetime] | None:
        """Lệnh khớp hôm nay của mã mà hub đang nghe liên tục."""
        hub = self._hub()
        trade = hub.trades.get(s)
        if hub.coverage(s) is None or trade is None or trade.day != self.day:
            return None
        return trade.price, trade.updated

    def due(self) -> list[str]:
        """Mã cần hỏi, quá hạn lâu nhất trước; chưa hỏi lần nào thì mã đang có người mở, rồi theo thứ tự vốn hóa."""
        now, mark = self._clock(), last_mark(self._clock())
        running = matching(now)
        if not running and mark is None:
            return []                       # trước giờ mở cửa
        first, again = [], []
        rank = 0
        focus = self.focus      # `touch` thay cả dict, không sửa tại chỗ: đọc một lần vì hàm này chạy ở luồng khác
        for s in sorted(self.symbols, key=lambda x: x not in focus):
            seen = self.last.get(s)
            streamed = self._stream(s) is not None
            every = BIG_EVERY if rank < BIG else SMALL_EVERY
            rank += 0 if streamed else 1
            if seen is None and not streamed:
                first.append(s)
            elif streamed or seen is None:
                continue
            elif running:
                late = (now - seen.at).total_seconds() / every
                if late >= 1:
                    again.append((late, s))
            elif mark is not None and seen.at < mark:
                again.append((1.0, s))
        return first[:FIRST_BATCH] or [s for _, s in sorted(again, key=lambda x: -x[0])[:BATCH]]

    def _fetch(self, s: str) -> bool:
        now, ok, got = self._clock(), True, None
        try:
            got = parse_latest(self._hub()._get(f"/price/{urllib.parse.quote(s, safe='')}/trades/latest", {"boardId": "G1"}), now)
        except Exception as exc:  # noqa: BLE001 - giữ giá đã có
            logger.info("Không lấy được giá %s: %s", s, type(exc).__name__)
            ok = False
        old = self.last.get(s)
        if got is None and old is not None:
            got = (old.price, old.traded) if old.price is not None else None    # type: ignore[assignment]
        self.last[s] = Last(now, got[0] if got else None, got[1] if got else None)
        return ok

    def refs(self) -> dict[str, float]:
        return {s: float(i.ref) if (i := self.info.get(s)) and i.ref else self.closes[s] for s in self.symbols}

    def confirm_ref(self) -> str | None:
        """Xác nhận tham chiếu của một mã bằng `secdef`; trả mã vừa hỏi, None khi chưa tới lượt hoặc đã đủ."""
        hub = self._hub()
        for s in self.symbols:       # mã hub đã hỏi hôm nay (Bước giá, nến realtime): dùng lại, không gọi thêm
            if s not in self.info and {(s, self.day)} & (hub._primed | hub._info_tried) and (i := hub.info.get(s)) and i.ref:
                self.info[s] = i
        if self._mono() < self._ref_at:
            return None
        # Lệch đóng cửa trước nhiều nhất thì hỏi trước: nhiều khả năng là ngày không hưởng quyền
        todo = sorted((s for s in self.symbols if s not in self.info and self._now(s)),
                      key=lambda s: -abs(self._now(s)[0] / self.closes[s] - 1))     # type: ignore[index]
        if not todo:
            return None
        s = todo[0]
        try:
            self.info[s] = parse_secdef(hub._get(f"/price/{urllib.parse.quote(s, safe='')}/secdef"))
            self._ref_at = self._mono() + REF_EVERY
        except Exception as exc:  # noqa: BLE001 - còn đóng cửa phiên trước để dùng
            logger.info("Tạm dừng hỏi tham chiếu %d giây, lỗi ở %s: %s", REF_PAUSE, s, exc)
            self._ref_at = self._mono() + REF_PAUSE
        return s

    def step(self, pool: ThreadPoolExecutor | None = None) -> int:
        """Một lượt hỏi giá; trả số mã đã hỏi. Cả lượt đều lỗi thì đếm để vòng lặp nghỉ lâu hơn."""
        self._roll()
        todo = self.due()
        if not todo:
            return 0
        done = list((pool.map if pool else map)(self._fetch, todo))
        self._fails = 0 if any(done) else self._fails + 1
        return len(todo)

    def ensure_running(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.get_running_loop().create_task(self.run())

    async def run(self) -> None:
        with ThreadPoolExecutor(WORKERS, thread_name_prefix="market-live") as pool:
            while self.until > self._mono():
                try:
                    await asyncio.to_thread(self.step, pool)
                    await asyncio.to_thread(self.confirm_ref)
                except Exception:  # noqa: BLE001 - lỗi một vòng không dừng việc cập nhật
                    logger.exception("Cập nhật giá mọi mã HOSE lỗi")
                    self._fails += 1
                filling = matching(self._clock()) and any(s not in self.last for s in self.symbols)
                await asyncio.sleep(0.05 if filling and not self._fails else min(30, 1 + 3 * self._fails))

    # ------------------------------------------------------------------ kết quả
    def view(self, index_pct: float | None) -> dict[str, Any]:
        return live_view(self.symbols, self.refs(), {s: x for s in self.symbols if (x := self._now(s))}, self.last,
                         self._clock(), index_pct)

    def _now(self, s: str) -> tuple[float, datetime] | None:
        polled = self.last.get(s)
        best = (polled.price, polled.traded) if polled and polled.price is not None and polled.traded else None
        live = self._stream(s)
        return live if live and (best is None or live[1] >= best[1]) else best


def live_view(symbols: Sequence[str], refs: Mapping[str, float], prices: Mapping[str, tuple[float, datetime]],
              asked: Mapping[str, Any], now: datetime, index_pct: float | None) -> dict[str, Any]:
    """JSON của route. `stocks`: mã -> [giá, % so với tham chiếu, trạng thái giá]; mã chưa khớp lệnh nào hôm nay nằm ở tham
    chiếu và đếm riêng ở `untraded`. `status`: `loading` (chưa hỏi đủ mã), `waiting` (chưa có mã nào khớp), `live`, `closed`."""
    known = [s for s in symbols if (s in asked or s in prices) and refs.get(s)]
    status = "closed" if (mark := last_mark(now)) and mark.time() == WINDOWS[-1][1] else "live"
    if not symbols or len(known) * 100 < READY_PCT * len(symbols):
        status = "loading"
    elif not prices:
        status = "waiting"
    out: dict[str, Any] = {"status": status, "session_day": now.astimezone(TZ).date().isoformat(), "updated": None,
                           "loaded": len(known), "total": len(symbols), "stocks": {}, "distribution": None}
    if status in ("loading", "waiting"):
        return out
    stocks: dict[str, list[Any]] = {}
    for s in known:
        ref = refs[s]
        price = prices[s][0] if s in prices else ref
        stocks[s] = [price, round((price / ref - 1) * 100, 2), price_state(price, ref, "HOSE")]
    pct = [x[1] for x in stocks.values()]
    out["stocks"] = stocks
    out["updated"] = max(at for _, at in prices.values()).astimezone(TZ).isoformat(timespec="seconds")
    out["distribution"] = {
        "n": len(pct), "up": sum(p > 0 for p in pct), "down": sum(p < 0 for p in pct), "unchanged": sum(p == 0 for p in pct),
        "untraded": sum(s not in prices for s in known), "median": round(median(pct), 2),
        "index": round(index_pct, 2) if index_pct is not None else None,
        "below_index": sum(p < round(index_pct, 2) for p in pct) if index_pct is not None else None}
    return out
