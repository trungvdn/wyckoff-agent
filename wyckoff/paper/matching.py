"""Khớp lệnh giả lập sau phiên theo nến 1 phút (#85, docs/paper-trading.md#khớp-lệnh-giai-đoạn-1).

Lệnh giả lập không khớp với nhau mà khớp theo giá khớp thật của thị trường. Mỗi lệnh xét riêng với khối lượng thật,
không cộng dồn với lệnh khác trên cùng mã.

- ATO: giá mở cửa (nến đầu phiên); ATC: giá đóng cửa (nến cuối phiên).
- LO chỉ xét nến **bắt đầu từ `not_before`** (phút sau lúc đặt lệnh, xem `calendar.session_for`): không khớp nhờ giá
  trước lúc đặt. Nến đầu tiên được xét mà giá mở đã tốt hơn giá đặt thì khớp ở giá mở (lệnh chủ động); sau đó lệnh
  chờ khớp ở giá đặt khi giá đi qua giá đặt, giá chỉ chạm đúng giá đặt thì chỉ khớp một phần (lệnh phải xếp hàng).
  Nến mà mọi giá đều tốt hơn giá đặt thì khớp ở giá mở của nến đó: thị trường không có giá đặt trong phút ấy, nên
  giá khớp luôn nằm trong khoảng thấp nhất – cao nhất của nến (từ 28/12/2026).
- MTL (lệnh thị trường giới hạn): khớp ở giá mở của nến đầu tiên được xét; phần còn lại thành lệnh LO cách giá đó một
  bước giá (`rules.market_limit`) và chờ như LO. Giá LO sau khi chuyển trả ở `MatchResult.limit_k` để lưu vào lệnh.
- Mỗi nến chỉ khớp tối đa `liquidity_pct`% khối lượng thật của nến đó, làm tròn xuống lô 100.
- Phiên mà giá cao nhất bằng giá thấp nhất bằng giá trần (không còn người bán) thì lệnh mua không khớp; đối xứng với
  giá sàn cho lệnh bán.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Iterable

from wyckoff.dnse_trading import to_vnd
from wyckoff.paper.rules import market_limit, round_lot
from wyckoff.paper.settings import PaperConfig


@dataclass(frozen=True)
class MinuteBar:
    """Nến 1 phút. `at`: đầu phút (có múi giờ); giá nghìn đồng; `volume`: số cổ phiếu."""
    at: datetime
    open: float
    high: float
    low: float
    close: float
    volume: int


@dataclass(frozen=True)
class OrderSpec:
    side: str                      # buy / sell
    kind: str                      # LO / MTL / ATO / ATC
    price_k: float | None          # giá đặt (LO), nghìn đồng
    quantity: int                  # khối lượng còn phải khớp
    not_before: datetime           # chỉ xét nến bắt đầu từ mốc này (LO)
    cancel_at: datetime | None = None   # lúc người dùng hủy: chỉ xét nến bắt đầu trước phút hủy
    resting: bool = False          # lệnh đã nằm chờ (khớp trong phiên qua WebSocket tới `not_before`): không khớp chủ động
    exchange: str | None = None    # sàn, để lấy bước giá khi MTL chuyển thành LO (bắt buộc với MTL)


@dataclass(frozen=True)
class Fill:
    at: datetime
    price_k: float
    quantity: int


@dataclass(frozen=True)
class MatchResult:
    fills: list[Fill] = field(default_factory=list)
    remaining: int = 0
    reason: str | None = None      # no_data (không có nến), locked (trần / sàn không còn đối ứng)
    limit_k: float | None = None   # giá LO mà lệnh MTL đã chuyển thành, nghìn đồng

    @property
    def filled(self) -> int:
        return sum(f.quantity for f in self.fills)


def _cap(bar: MinuteBar, cfg: PaperConfig, fraction: float = 1.0) -> int:
    return round_lot(bar.volume * cfg.liquidity_pct / 100 * fraction)


def _before_cancel(bar: MinuteBar, cancel_at: datetime | None) -> bool:
    return cancel_at is None or bar.at < cancel_at.replace(second=0, microsecond=0)


def match_order(order: OrderSpec, bars: Iterable[MinuteBar], *, floor_k: float, ceiling_k: float,
                cfg: PaperConfig) -> MatchResult:
    """Khớp một lệnh với nến 1 phút của phiên áp dụng. Không đổi `order`; phần chưa khớp ở `remaining`."""
    if order.side not in ("buy", "sell"):
        raise ValueError(f"Chiều lệnh không hợp lệ: {order.side}")
    day = sorted(bars, key=lambda b: b.at)
    remaining = order.quantity
    if not day:
        return MatchResult([], remaining, "no_data")
    buy = order.side == "buy"
    hi, lo = max(to_vnd(b.high) for b in day), min(to_vnd(b.low) for b in day)
    limit_side = to_vnd(ceiling_k) if buy else to_vnd(floor_k)
    if hi == lo == limit_side:
        return MatchResult([], remaining, "locked")

    if order.kind in ("ATO", "ATC"):
        bar = day[0] if order.kind == "ATO" else day[-1]
        if not _before_cancel(bar, order.cancel_at):
            return MatchResult([], remaining)
        qty = min(remaining, _cap(bar, cfg))
        price = bar.open if order.kind == "ATO" else bar.close
        fills = [Fill(bar.at, price, qty)] if qty > 0 else []
        return MatchResult(fills, remaining - qty)

    market = order.kind == "MTL"
    if market and order.exchange is None:
        raise ValueError("Lệnh MTL cần sàn để tính bước giá")
    if not market and order.price_k is None:
        raise ValueError("Lệnh LO cần giá")
    limit_k = None if market else order.price_k
    fills: list[Fill] = []
    first = market or not order.resting      # MTL chưa gặp giá nào thì chưa nằm chờ, dù luồng tick đã nghe mã từ trước
    for bar in day:
        if remaining <= 0:
            break
        if bar.at < order.not_before:
            continue
        if not _before_cancel(bar, order.cancel_at):
            break
        if limit_k is None:        # MTL gặp giá thị trường đầu tiên: từ đây là lệnh LO chủ động
            limit_k = market_limit(order.side, bar.open, order.exchange or "", floor_k=floor_k, ceiling_k=ceiling_k)
        limit = to_vnd(limit_k)
        o, h, l = to_vnd(bar.open), to_vnd(bar.high), to_vnd(bar.low)
        qty, price = 0, limit_k
        if first and (o <= limit if buy else o >= limit):
            qty, price = _cap(bar, cfg), bar.open
        elif (h < limit) if buy else (l > limit):      # cả phút tốt hơn giá đặt: không trả giá xấu hơn thị trường
            qty, price = _cap(bar, cfg), bar.open
        elif (l < limit) if buy else (h > limit):
            qty = _cap(bar, cfg)
        elif (l == limit) if buy else (h == limit):
            qty = _cap(bar, cfg, cfg.touch_fraction)
        first = False
        qty = min(qty, remaining)
        if qty > 0:
            fills.append(Fill(bar.at, price, qty))
            remaining -= qty
    return MatchResult(fills, remaining, limit_k=limit_k if market else None)
