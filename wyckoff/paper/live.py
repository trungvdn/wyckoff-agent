"""Khớp lệnh Đầu tư giả lập trong phiên qua WebSocket (#85 giai đoạn 2, docs/paper-trading.md#khớp-trong-phiên).

Bật bằng `WYCKOFF_PAPER_LIVE=1` (cần nến realtime `WYCKOFF_REALTIME=1` và khóa `WYCKOFF_DNSE_MD_*`); MVP nội bộ, chưa
có thỏa thuận phân phối dữ liệu với DNSE nên tắt mặc định. Chỉ lệnh LO, MTL của tài khoản đã đăng ký; ATO, ATC và phiên
chơi thử vẫn khớp sau phiên.

- `LiveMatcher` (thuần, không I/O): sổ lệnh chờ theo mã trong RAM; mỗi lệnh khớp (tick) của kênh `tick_extra` với giá
  `P`, khối lượng `V` cho ra các lần khớp. Lệnh mua còn "chủ động" (mọi tick từ lúc đặt đều có `P` ≤ giá đặt) thì khớp
  ở `P`; khi đã nằm chờ thì khớp ở giá đặt lúc `P` < giá đặt, `P` bằng giá đặt thì chỉ một phần. Lệnh bán đối xứng.
  Thanh khoản: mỗi tick cộng `liquidity_pct`% của `V` (chạm đúng giá đặt thì nhân `touch_fraction`) vào hạn mức của
  lệnh, đủ lô 100 thì khớp. Trần (sàn) mà giá thấp nhất (cao nhất) của ngày cũng là trần (sàn) thì lệnh mua (bán) không
  khớp, như quy tắc không còn đối ứng của giai đoạn 1. Chỉ xét tick từ lúc lệnh vào sổ: không look-ahead.
- Lệnh MTL chưa có giá (`limit` là None): tick đầu tiên đặt giá LO cách `P` một bước giá (`rules.market_limit`), từ đó khớp
  như lệnh LO chủ động. Giá này ghi vào `paper_orders.limit_price` cùng lần khớp để khởi động lại server không mất.
- `PaperLive` (vòng chạy trong tiến trình api): mỗi `SYNC_SECONDS` (hoặc ngay khi đặt, hủy, sửa lệnh) nạp lệnh chờ từ
  Postgres, giao các mã cho `RealtimeHub.match_symbols`, nhận tick qua `on_trade`, ghi khớp bằng `PaperStore.apply_live`.
  Lệnh vào sổ trễ (server khởi động lại, mất kết nối, mã mới đăng ký) thì phần hở được bù bằng nến phút như job sau phiên
  trước khi khớp tiếp theo tick. `live_until` của lệnh là mốc cuối đã xét liên tục; job sau phiên chỉ khớp phần sau mốc.
- Postgres là nguồn gốc; sổ trong RAM chỉ là bản sao. API phải chạy một tiến trình (nhiều tiến trình: giai đoạn 3).
- Giá trực tiếp của danh mục: `/api/paper` gọi `watch` với các mã đang giữ, mỗi vòng `step` giữ hub nghe nến của các
  mã đó tới `WATCH_SECONDS` sau lần gọi cuối; `mark` trả giá khớp gần nhất hôm nay, giá tham chiếu. Chỉ để hiển thị:
  xếp hạng giải, job sau phiên, quy tắc bán vẫn dùng giá đóng cửa.
"""
from __future__ import annotations

import asyncio
import logging
import time
import zlib
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Callable, Iterable

from wyckoff.dnse_trading import to_vnd
from wyckoff.paper.matching import Fill, match_order
from wyckoff.paper.minutes import MinuteSource
from wyckoff.paper.rules import market_limit, round_lot
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Order, PaperStore, order_spec
from wyckoff.realtime import is_held

logger = logging.getLogger(__name__)

WATCH_SECONDS = 60         # giữ nghe giá mã trong danh mục sau lần mở trang cuối

SYNC_SECONDS = 5           # nạp lại lệnh chờ từ Postgres
MARK_SECONDS = 15          # ghi `live_until` của lệnh chưa có gì để khớp
GAP = timedelta(minutes=1)  # luồng tick bắt đầu trễ hơn mốc đã xét từ một phút: bù bằng nến phút
STALE = timedelta(seconds=3 * SYNC_SECONDS)   # vòng chạy im lâu hơn thì coi như không còn khớp trực tiếp


@dataclass
class LiveOrder:
    id: int
    symbol: str
    side: str                 # buy / sell
    limit: float | None       # giá đặt, nghìn đồng; None: lệnh MTL chưa gặp giá thị trường nào
    remaining: int            # còn phải khớp (theo `_target`, trừ phần đã khớp)
    since: datetime           # chỉ xét tick từ mốc này
    floor: float
    ceiling: float
    aggressive: bool = True   # chưa gặp tick nào kém hơn giá đặt: khớp ở giá thị trường
    credit: float = 0.0       # khối lượng được phép khớp cộng dồn, chưa đủ lô
    exchange: str = ""        # sàn, để lấy bước giá khi lệnh MTL chuyển thành LO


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
        self.converted: dict[int, tuple[float, datetime]] = {}   # lệnh MTL vừa chuyển thành LO: (giá, lúc chuyển), chờ ghi

    def symbols(self) -> set[str]:
        return {o.symbol for o in self.orders.values()}

    def sync(self, orders: list[LiveOrder]) -> None:
        """Thay sổ bằng danh sách mới từ Postgres. Lệnh đã có giữ trạng thái (chủ động, hạn mức); khối lượng còn lại lấy
        số nhỏ hơn vì lần khớp vừa tính có thể chưa kịp ghi. Lệnh MTL mà Postgres đã có giá LO khác sổ (phần bù bằng nến
        phút vừa đặt giá) thì vào sổ lại từ đầu theo giá đã lưu: tiền phong tỏa đã tính theo giá đó."""
        fresh: dict[int, LiveOrder] = {}
        for o in orders:
            cur = self.orders.get(o.id)
            if cur is not None and o.limit is not None and cur.limit != o.limit:
                self.converted.pop(o.id, None)
                cur = None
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
            buy = o.side == "buy"
            if buy and p >= to_vnd(o.ceiling) and (low is None or to_vnd(low) >= to_vnd(o.ceiling)):
                continue          # trắng bên bán: cả ngày chỉ khớp ở trần
            if not buy and p <= to_vnd(o.floor) and (high is None or to_vnd(high) <= to_vnd(o.floor)):
                continue
            if o.limit is None:
                o.limit = market_limit(o.side, price, o.exchange, floor_k=o.floor, ceiling_k=o.ceiling)
                self.converted[o.id] = (o.limit, at)
            limit = to_vnd(o.limit)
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
    return LiveOrder(o.id, o.symbol, o.side, o.limit, o.remaining, since, o.floor_price, o.ceiling_price,
                     exchange=o.exchange)


@dataclass(frozen=True)
class LiveMark:
    """Giá của một mã trong một phiên (nghìn đồng), giá tham chiếu phiên, giờ cập nhật. `session`: ngày phiên ISO
    (None là hôm nay, giá khớp trực tiếp); `source`: `live` (hub), `saved` (giá trực tiếp đã lưu, `paper_day_marks`),
    `close` (đóng cửa trong cache so với đóng cửa phiên trước)."""
    price: float
    ref: float | None
    updated: str | None
    session: str | None = None
    source: str = "live"


@dataclass
class _State:
    last_step: datetime | None = None
    last_mark: datetime | None = None
    queue: list[LiveFill] = field(default_factory=list)


class LeaderLock:
    """Chốt một người khớp: khóa advisory theo phiên của Postgres trên một kết nối riêng, ngoài pool.

    Mỗi tiến trình api có sổ `LiveMatcher` riêng; hai tiến trình cùng khớp thì một lệnh bị khớp hai lần. Chỉ tiến trình
    giữ khóa được chạy vòng khớp. Tiến trình chết hoặc mất kết nối thì Postgres tự nhả khóa, tiến trình khác nhận ở
    vòng sau (tối đa `SYNC_SECONDS`). `held()` kiểm tra kết nối còn sống để không khớp khi đã mất khóa mà không biết."""

    KEY = zlib.crc32(b"wyckoff.paper.live.leader")

    def __init__(self, url: str) -> None:
        self.url = url
        self._conn: Any = None

    def held(self) -> bool:
        """Còn giữ khóa không; chưa giữ thì thử lấy. Lỗi kết nối coi như không giữ (không khớp, thử lại vòng sau)."""
        import psycopg
        try:
            if self._conn is not None:
                self._conn.execute("SELECT 1")            # kết nối đứt thì ném lỗi: khóa đã mất
                return True
        except Exception:  # noqa: BLE001
            self.release()
            return False
        try:
            conn = psycopg.connect(self.url, autocommit=True, connect_timeout=5)
            if conn.execute("SELECT pg_try_advisory_lock(%s)", (self.KEY,)).fetchone()[0]:
                self._conn = conn
                logger.info("Nhận quyền khớp trong phiên (tiến trình này giữ khóa)")
                return True
            conn.close()
        except Exception:  # noqa: BLE001 - Postgres tạm không với tới: không khớp vòng này
            logger.warning("Không lấy được khóa khớp trong phiên", exc_info=True)
        return False

    def release(self) -> None:
        conn, self._conn = self._conn, None
        if conn is not None:
            try:
                conn.close()
            except Exception:  # noqa: BLE001
                pass


class PaperLive:
    """Vòng khớp trong phiên. `hub()` trả `RealtimeHub` dùng chung (có `match_symbols`, `coverage`, `ensure_running`);
    `minutes` tải nến phút để bù phần hở. Tạo lúc dựng app, chạy bằng `run()` trong lifespan của api."""

    def __init__(self, store: PaperStore, hub: Callable[[], Any], clock: Callable[[], datetime], cfg: PaperConfig, *,
                 minutes: MinuteSource | None = None, in_session: Callable[[datetime], bool],
                 leader: LeaderLock | None = None) -> None:
        self.store = store
        self.leader = leader                    # None: luôn là người khớp (test, một tiến trình)
        self.hub = hub
        self.clock = clock
        self.matcher = LiveMatcher(cfg)
        self.minutes = minutes
        self.in_session = in_session
        self.state = _State()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._wake: asyncio.Event | None = None
        self._monotonic = time.monotonic
        self.watched: dict[str, float] = {}     # mã trong danh mục đang mở trang -> hạn nghe giá (monotonic)

    # ------------------------------------------------------------------ giá trực tiếp của danh mục
    def watch(self, symbols: Iterable[str]) -> None:
        """Route `/api/paper` (luồng đồng bộ): nghe giá các mã này tới `WATCH_SECONDS` sau lần gọi cuối."""
        until = self._monotonic() + WATCH_SECONDS
        for s in symbols:
            self.watched[s] = until

    def watching(self) -> set[str]:
        now = self._monotonic()
        alive = {s for s, until in list(self.watched.items()) if until > now}
        for s in set(self.watched) - alive:
            self.watched.pop(s, None)
        return alive

    def mark(self, symbol: str, last_close: float | None) -> LiveMark | None:
        """Giá khớp gần nhất hôm nay từ hub; `None` khi chưa có hoặc giá trong `cache/` đang chờ điều chỉnh quyền
        (khác mặt bằng giá với giá trực tiếp)."""
        try:
            hub = self.hub()
        except Exception:  # noqa: BLE001 - chưa dựng được hub
            return None
        q = hub.quote(symbol)
        if q is None:
            return None
        if last_close and is_held(hub.candle(symbol), hub.info.get(symbol), last_close):
            return None
        return LiveMark(float(q["price"]), q["ref"], q["updated"])

    async def _keep_watching(self, hub: Any) -> None:
        watched = self.watching()
        for s in watched:
            hub.touch(s)
            if hub.needs_prime(s):
                await asyncio.to_thread(hub.prime, s)
        if watched:
            hub.ensure_running()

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
        if fills or self.matcher.converted:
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
        """Ghi các lần khớp đang chờ, gom theo lệnh, và giá LO của lệnh MTL vừa chuyển (cả khi chưa khớp được lô nào)."""
        queue, self.state.queue = self.state.queue, []
        converted, self.matcher.converted = self.matcher.converted, {}
        by_order: dict[int, list[Fill]] = {}
        for x in queue:
            by_order.setdefault(x.order_id, []).append(x.fill)
        now = self.clock()
        for oid in {**by_order, **converted}:
            limit, seen = converted.get(oid, (None, None))
            fills = by_order.get(oid, [])
            o = await asyncio.to_thread(self.store.apply_live, oid, fills, now, None if fills else seen, limit)
            if o is None or o.status != "pending":
                self.matcher.drop(oid)

    async def step(self) -> None:
        """Một vòng: ghi khớp, nạp lại lệnh chờ, giao mã cho hub, bù phần hở, ghi mốc đã xét."""
        if self.leader is not None and not await asyncio.to_thread(self.leader.held):
            self.matcher.sync([])                  # không giữ khóa: bỏ sổ, bỏ lần khớp chưa ghi, nhường tiến trình giữ khóa
            self.state.queue = []
            self.matcher.converted = {}
            self.state.last_step = None
            try:
                self.hub().match_symbols = set()
            except Exception:  # noqa: BLE001 - chưa dựng được hub
                pass
            return
        await self.flush()
        now = self.clock()
        hub = self.hub()
        if not self.in_session(now):
            hub.match_symbols = set()
            self.matcher.sync([])
            self.state.last_step = now
            return
        await self._keep_watching(hub)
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
        spec = order_spec(o, o.remaining, start, resting)
        result = match_order(spec, bars, floor_k=o.floor_price, ceiling_k=o.ceiling_price, cfg=self.matcher.cfg)
        return self.store.apply_live(o.id, result.fills, now, covered=cov, limit_k=result.limit_k)
