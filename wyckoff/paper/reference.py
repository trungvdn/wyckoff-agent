"""Bản tính độc lập để đối chiếu khớp lệnh giả lập (beta kín 1.3, docs/paper-trading.md#đối-chiếu-độ-đúng).

Viết lại từ **quy tắc trong tài liệu** (bảng "Khớp lệnh giai đoạn 1", "Hạch toán và thanh toán T+2"), không gọi
`matching.py`, `rules.py` hay `calendar.py`: số nguyên đồng và `Fraction`, không `float`. Nếu cả hai bản cùng đi qua
một dữ liệu mà ra kết quả khác nhau thì một trong hai sai so với tài liệu. Dùng bởi `scripts/paper_verify.py`
(đối chiếu lệnh khớp thật) và `tests/test_paper_golden.py` (đối chiếu bộ mẫu tính tay).

Giá đưa vào là nghìn đồng như phần còn lại của app, đổi sang đồng ngay ở đầu hàm.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from fractions import Fraction
from typing import Any, Iterable, Sequence

LOT = 100


def vnd(price_k: float) -> int:
    """Nghìn đồng -> đồng (giá luôn là bội số bước giá nên làm tròn không mất gì)."""
    return int(round(price_k * 1000))


def round_half_up(x: Fraction) -> int:
    return int((x + Fraction(1, 2)) // 1)


def pct_of(value_vnd: int, pct: float | str) -> int:
    """`pct`% của `value_vnd` làm tròn tới đồng, nửa đồng làm tròn lên."""
    return round_half_up(Fraction(value_vnd) * Fraction(str(pct)) / 100)


def tick_vnd(price_vnd: int, exchange: str) -> int:
    """Bước giá: HOSE dưới 10.000 đ bước 10, từ 10.000 đến dưới 50.000 đ bước 50, từ 50.000 đ bước 100; HNX, UPCOM 100."""
    if exchange.upper() != "HOSE":
        return 100
    if price_vnd < 10_000:
        return 10
    return 50 if price_vnd < 50_000 else 100


BAND_PCT = {"HOSE": 7, "HNX": 10, "UPCOM": 15}


def band_vnd(ref_vnd: int, exchange: str) -> tuple[int, int]:
    """(sàn, trần) đồng: trần làm tròn xuống, sàn làm tròn lên theo bước giá của chính mức đó."""
    pct = BAND_PCT[exchange.upper()]
    hi = Fraction(ref_vnd * (100 + pct), 100)
    lo = Fraction(ref_vnd * (100 - pct), 100)
    t_hi, t_lo = tick_vnd(int(hi), exchange), tick_vnd(int(lo), exchange)
    ceiling = int(hi // t_hi) * t_hi
    floor = -int(-lo // t_lo) * t_lo
    return floor, ceiling


def lot_floor(x: Fraction) -> int:
    return max(0, int(x // LOT) * LOT)


# ----------------------------------------------------------------------------------------------- ngày giao dịch

def trading_day(d: date, holidays: Iterable[date]) -> bool:
    return d.weekday() < 5 and d not in set(holidays)


def settle_day(trade_day: date, holidays: Iterable[date], days: int = 2) -> date:
    """Ngày T+`days` tính theo ngày giao dịch (bỏ thứ Bảy, Chủ nhật và ngày nghỉ)."""
    hs = set(holidays)
    d = trade_day
    for _ in range(days):
        d += timedelta(days=1)
        while not trading_day(d, hs):
            d += timedelta(days=1)
    return d


# ---------------------------------------------------------------------------------------------------- khớp lệnh

@dataclass(frozen=True)
class Bar:
    at: datetime
    open: int
    high: int
    low: int
    close: int
    volume: Fraction


def to_bars(raw: Iterable[Any]) -> list[Bar]:
    """Nhận `MinuteBar` hoặc dict có `at, open, high, low, close, volume` (giá nghìn đồng) -> `Bar` đồng, theo giờ."""
    out = []
    for b in raw:
        g = (lambda k: b[k]) if isinstance(b, dict) else (lambda k: getattr(b, k))
        out.append(Bar(g("at"), vnd(g("open")), vnd(g("high")), vnd(g("low")), vnd(g("close")), Fraction(str(g("volume")))))
    return sorted(out, key=lambda x: x.at)


@dataclass(frozen=True)
class RefFill:
    at: datetime
    price_vnd: int
    quantity: int

    @property
    def value(self) -> int:
        return self.price_vnd * self.quantity


@dataclass
class RefResult:
    fills: list[RefFill] = field(default_factory=list)
    remaining: int = 0
    reason: str | None = None

    @property
    def filled(self) -> int:
        return sum(f.quantity for f in self.fills)


def match(side: str, kind: str, price_k: float | None, quantity: int, bars: Sequence[Bar], *, not_before: datetime,
          floor_k: float, ceiling_k: float, liquidity_pct: float = 10.0, touch_fraction: float = 0.5,
          cancel_at: datetime | None = None, resting: bool = False) -> RefResult:
    """Khớp một lệnh theo bảng quy tắc của tài liệu. Đầu ra theo đồng."""
    buy = side == "buy"
    remaining = quantity
    if not bars:
        return RefResult([], remaining, "no_data")
    liq = Fraction(str(liquidity_pct)) / 100
    touch = Fraction(str(touch_fraction))
    high, low = max(b.high for b in bars), min(b.low for b in bars)
    limit_side = vnd(ceiling_k) if buy else vnd(floor_k)
    if high == low == limit_side:
        return RefResult([], remaining, "locked")          # trần, sàn không còn đối ứng

    def room(b: Bar, frac: Fraction = Fraction(1)) -> int:
        return lot_floor(b.volume * liq * frac)

    def allowed(b: Bar) -> bool:
        return cancel_at is None or b.at < cancel_at.replace(second=0, microsecond=0)

    if kind in ("ATO", "ATC"):
        b = bars[0] if kind == "ATO" else bars[-1]
        if not allowed(b):
            return RefResult([], remaining)
        q = min(remaining, room(b))
        fills = [RefFill(b.at, b.open if kind == "ATO" else b.close, q)] if q > 0 else []
        return RefResult(fills, remaining - q)

    limit = vnd(price_k)
    fills: list[RefFill] = []
    first = not resting
    for b in bars:
        if remaining <= 0:
            break
        if b.at < not_before:
            continue
        if not allowed(b):
            break
        q, price = 0, limit
        better_open = b.open <= limit if buy else b.open >= limit
        crossed = b.low < limit if buy else b.high > limit
        touched = b.low == limit if buy else b.high == limit
        if first and better_open:
            q, price = room(b), b.open                      # lệnh chủ động: khớp ngay ở giá mở
        elif crossed:
            q = room(b)
        elif touched:
            q = room(b, touch)                              # chỉ chạm giá đặt: xếp hàng, lấy một phần
        first = False
        q = min(q, remaining)
        if q > 0:
            fills.append(RefFill(b.at, price, q))
            remaining -= q
    return RefResult(fills, remaining)


def fee_tax(side: str, value_vnd: int, fee_pct: float, tax_pct: float) -> tuple[int, int]:
    """(phí, thuế) của một lần khớp: phí cả hai chiều, thuế chỉ khi bán."""
    return pct_of(value_vnd, fee_pct), (pct_of(value_vnd, tax_pct) if side == "sell" else 0)


def net_cash(side: str, value_vnd: int, fee_pct: float, tax_pct: float) -> int:
    """Tiền ròng của một lần khớp: mua âm (giá trị + phí), bán dương (giá trị − phí − thuế)."""
    fee, tax = fee_tax(side, value_vnd, fee_pct, tax_pct)
    return -(value_vnd + fee) if side == "buy" else value_vnd - fee - tax


def rights_amount(quantity: int, mark_k: float, adjusted_k: float) -> int:
    """Tiền bù quyền: số cổ phiếu × (mốc − giá đã điều chỉnh) × 1.000 đồng."""
    return round_half_up(Fraction(quantity) * (Fraction(str(mark_k)) - Fraction(str(adjusted_k))) * 1000)


# ------------------------------------------------------------------------------------------------- đối chiếu

def compare_order(order: dict[str, Any], fills: list[dict[str, Any]], bars: Sequence[Any], *, fee_pct: float = 0.15,
                  tax_pct: float = 0.1, liquidity_pct: float = 10.0, touch_fraction: float = 0.5,
                  holidays: Iterable[date] = (), settle_days: int = 2) -> list[str]:
    """So lệnh khớp đã lưu với kết quả của bản tính độc lập; trả danh sách chỗ lệch (rỗng là khớp tuyệt đối).

    `order`: `side, kind, price, quantity, floor_price, ceiling_price, not_before` (datetime có múi giờ), `session_date`.
    `fills`: `quantity, price, value, fee, tax, filled_at` (datetime), `available_at` (datetime), theo thứ tự khớp.
    """
    ref = match(order["side"], order["kind"], order.get("price"), order["quantity"], to_bars(bars),
                not_before=order["not_before"], floor_k=order["floor_price"], ceiling_k=order["ceiling_price"],
                liquidity_pct=liquidity_pct, touch_fraction=touch_fraction)
    diffs: list[str] = []
    mine = [(f["filled_at"].replace(second=0, microsecond=0), vnd(f["price"]), int(f["quantity"])) for f in fills]
    want = [(f.at, f.price_vnd, f.quantity) for f in ref.fills]
    if mine != want:
        diffs.append(f"lần khớp: lưu {[(t.strftime('%H:%M'), p, q) for t, p, q in mine]}, "
                     f"tính lại {[(t.strftime('%H:%M'), p, q) for t, p, q in want]}")
        return diffs                                       # lệch lần khớp thì phí, thuế so tiếp không có nghĩa
    sd = date.fromisoformat(order["session_date"]) if isinstance(order["session_date"], str) else order["session_date"]
    due = settle_day(sd, holidays, settle_days)
    for stored, f in zip(fills, ref.fills):
        fee, tax = fee_tax(order["side"], f.value, fee_pct, tax_pct)
        for name, got, exp in (("giá trị", int(stored["value"]), f.value), ("phí", int(stored["fee"]), fee),
                               ("thuế", int(stored["tax"]), tax)):
            if got != exp:
                diffs.append(f"{name} lần khớp {f.at:%H:%M}: lưu {got}, tính lại {exp}")
        avail = stored["available_at"]
        if (avail.date(), avail.hour, avail.minute) != (due, 13, 0):
            diffs.append(f"mốc T+{settle_days}: lưu {avail:%d/%m/%Y %H:%M}, tính lại {due:%d/%m/%Y} 13:00")
    return diffs
