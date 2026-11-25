"""Khớp lệnh Đầu tư giả lập trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên).

Bật bằng `WYCKOFF_PAPER_LIVE=1` (cần nến realtime `WYCKOFF_REALTIME=1` và khóa `WYCKOFF_DNSE_MD_*`); MVP nội bộ, chưa
có thỏa thuận phân phối dữ liệu với DNSE nên tắt mặc định. Chỉ lệnh LO của tài khoản đã đăng ký; ATO, ATC và phiên chơi
thử vẫn khớp sau phiên.

- `LiveMatcher` (thuần, không I/O): sổ lệnh chờ theo mã trong RAM; mỗi lệnh khớp (tick) của kênh `tick_extra` với giá
  `P`, khối lượng `V` cho ra các lần khớp. Lệnh mua còn "chủ động" (mọi tick từ lúc đặt đều có `P` ≤ giá đặt) thì khớp
  ở `P`; khi đã nằm chờ thì khớp ở giá đặt lúc `P` < giá đặt, `P` bằng giá đặt thì chỉ một phần. Lệnh bán đối xứng.
  Thanh khoản: mỗi tick cộng `liquidity_pct`% của `V` (chạm đúng giá đặt thì nhân `touch_fraction`) vào hạn mức của
  lệnh, đủ lô 100 thì khớp. Trần (sàn) mà giá thấp nhất (cao nhất) của ngày cũng là trần (sàn) thì lệnh mua (bán) không
  khớp, như quy tắc không còn đối ứng của giai đoạn 1. Chỉ xét tick từ lúc lệnh vào sổ: không look-ahead.
- `PaperLive` (vòng chạy trong tiến trình api): mỗi `SYNC_SECONDS` (hoặc ngay khi đặt, hủy, sửa lệnh) nạp lệnh chờ từ
  Postgres, giao các mã cho `RealtimeHub.match_symbols`, nhận tick qua `on_trade`, ghi khớp bằng `PaperStore.apply_live`.
  Lệnh vào sổ trễ (server khởi động lại, mất kết nối, mã mới đăng ký) thì phần hở được bù bằng nến phút như job sau phiên
  trước khi khớp tiếp theo tick. `live_until` của lệnh là mốc cuối đã xét liên tục; job sau phiên chỉ khớp phần sau mốc.
- Postgres là nguồn gốc; sổ trong RAM chỉ là bản sao. API phải chạy một tiến trình (nhiều tiến trình: giai đoạn 3).
"""
from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Callable

from wyckoff.dnse_trading import to_vnd
from wyckoff.paper.matching import Fill, OrderSpec, match_order
from wyckoff.paper.minutes import MinuteSource
from wyckoff.paper.rules import round_lot
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Order, PaperStore

logger = logging.getLogger(__name__)

SYNC_SECONDS = 5           # nạp lại lệnh chờ từ Postgres
MARK_SECONDS = 15          # ghi `live_until` của lệnh chưa có gì để khớp
GAP = timedelta(minutes=1)  # luồng tick bắt đầu trễ hơn mốc đã xét từ một phút: bù bằng nến phút
STALE = timedelta(seconds=3 * SYNC_SECONDS)   # vòng chạy im lâu hơn thì coi như không còn khớp trực tiếp


@dataclass
class LiveOrder:
    id: int
    symbol: str
    side: str                 # buy / sell
    limit: float              # giá đặt, nghìn đồng
    remaining: int            # còn phải khớp (theo `_target`, trừ phần đã khớp)
    since: datetime           # chỉ xét tick từ mốc này
    floor: float
    ceiling: float
    aggressive: bool = True   # chưa gặp tick nào kém hơn giá đặt: khớp ở giá thị trường
    credit: float = 0.0       # khối lượng được phép khớp cộng dồn, chưa đủ lô


@dataclass(frozen=True)
class LiveFill:
    order_id: int
    fill: Fill


class LiveMatcher:
    """Sổ lệnh chờ trong RAM và luật khớp theo tick. Không I/O; gọi từ một luồng (vòng lặp sự kiện của api)."""

    def __init__(self, cfg: PaperConfig) -> None:
        self.cfg = cfg
        self.orders: dict[int, LiveOrder] = {}
        self._volume: dict[str, float] = {}    # tổng KL trong ngày đã thấy: message lặp lại bị bỏ

    def symbols(self) -> set[str]:
        return {o.symbol for o in self.orders.values()}

    def sync(self, orders: list[LiveOrder]) -> None:
        """Thay sổ bằng danh sách mới từ Postgres. Lệnh đã có giữ trạng thái (chủ động, hạn mức); khối lượng còn lại lấy
        số nhỏ hơn vì lần khớp vừa tính có thể chưa kịp ghi."""
        fresh: dict[int, LiveOrder] = {}
        for o in orders:
            cur = self.orders.get(o.id)
            if cur is not None:
                cur.remaining = min(cur.remaining, o.remaining)
                cur.since = max(cur.since, o.since)
                o = cur
            if o.remaining > 0:
                fresh[o.id] = o
        self.orders = fresh

    def drop(self, order_id: int) -> None:
        self.orders.pop(order_id, None)

    def on_trade(self, symbol: str, price: float, qty: float | None, at: datetime, *, volume: float | None = None,
                 low: float | None = None, high: float | None = None) -> list[LiveFill]:
        """Một lệnh khớp thật của `symbol`: giá nghìn đồng, `qty` cổ phiếu, `volume` tổng KL từ đầu ngày (lọc lặp),
        `low`, `high` thấp, cao nhất của ngày (trần, sàn không còn đối ứng)."""
        if qty is None or qty <= 0:
            return []
        if volume is not None:
            seen = self._volume.get(symbol)
            if seen is not None and volume <= seen:
                return []
            self._volume[symbol] = volume
        p = to_vnd(price)
        out: list[LiveFill] = []
        for o in self.orders.values():
            if o.symbol != symbol or o.remaining <= 0 or at < o.since:
                continue
            buy, limit = o.side == "buy", to_vnd(o.limit)
            if buy and p >= to_vnd(o.ceiling) and (low is None or to_vnd(low) >= to_vnd(o.ceiling)):
                continue          # trắng bên bán: cả ngày chỉ khớp ở trần
            if not buy and p <= to_vnd(o.floor) and (high is None or to_vnd(high) <= to_vnd(o.floor)):
                continue
            better, touch = (p < limit, p == limit) if buy else (p > limit, p == limit)
            fraction, fill_price = 0.0, o.limit
            if o.aggressive and (better or touch):
                fraction, fill_price = 1.0, price
            else:
                o.aggressive = False
                if better:
                    fraction = 1.0
                elif touch:
                    fraction = self.cfg.touch_fraction
            if fraction <= 0:
                continue
            o.credit += qty * self.cfg.liquidity_pct / 100 * fraction
            n = min(round_lot(o.credit), o.remaining)
            if n > 0:
                o.credit -= n
                o.remaining -= n
                out.append(LiveFill(o.id, Fill(at, fill_price, n)))
        return out


def live_order(o: Order, since: datetime) -> LiveOrder:
    assert o.price is not None
    return LiveOrder(o.id, o.symbol, o.side, o.price, o.remaining, since, o.floor_price, o.ceiling_price)


@dataclass
class _State:
    last_step: datetime | None = None
    last_mark: datetime | None = None
    queue: list[LiveFill] = field(default_factory=list)


class PaperLive:
    """Vòng khớp trong phiên. `hub()` trả `RealtimeHub` dùng chung (có `match_symbols`, `coverage`, `ensure_running`);
    `minutes` tải nến phút để bù phần hở. Tạo lúc dựng app, chạy bằng `run()` trong lifespan của api."""

    def __init__(self, store: PaperStore, hub: Callable[[], Any], clock: Callable[[], datetime], cfg: PaperConfig, *,
                 minutes: MinuteSource | None = None, in_session: Callable[[datetime], bool]) -> None:
        self.store = store
        self.hub = hub
        self.clock = clock
        self.matcher = LiveMatcher(cfg)
        self.minutes = minutes
        self.in_session = in_session
        self.state = _State()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._wake: asyncio.Event | None = None

    # ------------------------------------------------------------------ gọi từ route và hub
    def poke(self) -> None:
        """Đặt, hủy, sửa lệnh: nạp lại sổ ngay (an toàn khi gọi từ luồng của route đồng bộ)."""
        if self._loop is not None and self._wake is not None:
            self._loop.call_soon_threadsafe(self._wake.set)

    def covers(self, order: Order) -> bool:
        """Luồng tick đang khớp lệnh này (đã vào sổ, kết nối còn đăng ký mã, vòng chạy còn sống)."""
        last = self.state.last_step
        if order.id not in self.matcher.orders or last is None or self.clock() - last > STALE:
            return False
        try:
            return self.hub().coverage(order.symbol) is not None
        except Exception:  # noqa: BLE001 - chưa dựng được hub
            return False

    def on_trade(self, symbol: str, trade: Any) -> None:
        """Hub gọi với mỗi `Trade` của `tick_extra` (cùng luồng vòng lặp sự kiện)."""
        fills = self.matcher.on_trade(symbol, trade.price, trade.qty, trade.updated, volume=trade.volume,
                                      low=trade.low, high=trade.high)
        if fills:
            self.state.queue.extend(fills)
            if self._wake is not None:
                self._wake.set()

    # ------------------------------------------------------------------ vòng chạy
    async def run(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._wake = asyncio.Event()
        while True:
            try:
                await asyncio.wait_for(self._wake.wait(), SYNC_SECONDS)
            except TimeoutError:
                pass
            self._wake.clear()
            try:
                await self.step()
            except Exception:  # noqa: BLE001 - lỗi một vòng không dừng khớp; job sau phiên vẫn bù
                logger.exception("Vòng khớp trong phiên lỗi")

    async def flush(self) -> None:
        """Ghi các lần khớp đang chờ, gom theo lệnh."""
        queue, self.state.queue = self.state.queue, []
        by_order: dict[int, list[Fill]] = {}
        for x in queue:
            by_order.setdefault(x.order_id, []).append(x.fill)
        now = self.clock()
        for oid, fills in by_order.items():
            o = await asyncio.to_thread(self.store.apply_live, oid, fills, now)
            if o is None or o.status != "pending":
                self.matcher.drop(oid)

    async def step(self) -> None:
        """Một vòng: ghi khớp, nạp lại lệnh chờ, giao mã cho hub, bù phần hở, ghi mốc đã xét."""
        await self.flush()
        now = self.clock()
        hub = self.hub()
        if not self.in_session(now):
            hub.match_symbols = set()
            self.matcher.sync([])
            self.state.last_step = now
            return
        orders = await asyncio.to_thread(self.store.live_orders, now.date())
        hub.match_symbols = {o.symbol for o in orders}
        if hub.match_symbols:
            hub.ensure_running()
        ready: list[LiveOrder] = []
        for o in orders:
            cov = hub.coverage(o.symbol)
            if cov is None:
                continue                      # chưa đăng ký được mã: lệnh chờ tới vòng sau (hoặc job sau phiên)
            cur = self.matcher.orders.get(o.id)
            if cur is not None and cur.since >= cov:
                ready.append(live_order(o, cur.since))
                continue
            start = max(cov, datetime.fromisoformat(o.placed_at))   # không xét tick trước lúc đặt lệnh
            o = await asyncio.to_thread(self._catch_up, o, start, now)
            if o is not None and o.status == "pending":
                ready.append(live_order(o, start))
        self.matcher.sync(ready)
        self.state.last_step = now
        if self.state.last_mark is None or now - self.state.last_mark >= timedelta(seconds=MARK_SECONDS):
            await asyncio.to_thread(self.store.mark_live, list(self.matcher.orders), now)
            self.state.last_mark = now

    def _catch_up(self, o: Order, cov: datetime, now: datetime) -> Order | None:
        """Lệnh mới vào sổ hoặc luồng tick vừa đăng ký lại: phần từ mốc đã xét tới lúc luồng bắt đầu được bù bằng nến
        phút (chỉ nến trọn phút trước `cov`, như job sau phiên). Trả lệnh sau khi ghi."""
        base = datetime.fromisoformat(o.live_until or o.placed_at)
        if cov - base < GAP or self.minutes is None:
            return self.store.apply_live(o.id, [], now, covered=cov)
        start = datetime.fromisoformat(o.not_before)
        resting = o.live_until is not None
        if resting:
            start = max(start, base.replace(second=0, microsecond=0) + timedelta(minutes=1))
        try:
            bars = [b for b in self.minutes(o.symbol, cov.date()) if b.at + timedelta(minutes=1) <= cov]
        except Exception as exc:  # noqa: BLE001 - không bù được thì để job sau phiên làm, không khớp theo tick
            logger.warning("Không tải được nến phút để bù %s: %s", o.symbol, exc)
            return None
        spec = OrderSpec(o.side, o.kind, o.price, o.remaining, start, None, resting)
        result = match_order(spec, bars, floor_k=o.floor_price, ceiling_k=o.ceiling_price, cfg=self.matcher.cfg)
        return self.store.apply_live(o.id, result.fills, now, covered=cov)
