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
# Phiên đầu tiên theo quy tắc "cả phút tốt hơn giá đặt thì khớp ở giá mở". Lệnh của phiên trước đó đã ghi sổ theo quy tắc
# cũ (khớp ở giá đặt) nên đối chiếu theo quy tắc cũ. Lên server muộn hơn, hoặc trước khi
# job sau phiên của ngày 28/12/2026 chạy xong, thì đổi ngày này theo phiên đầu tiên thực chạy quy tắc mới.
OPEN_RULE_FROM = date(2026, 12, 29)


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


def after_market(side: str, last_vnd: int, exchange: str, floor_vnd: int, ceiling_vnd: int) -> int:
    """Giá LO của phần lệnh thị trường MTL chưa khớp: giá khớp gần nhất cộng (mua) hoặc trừ (bán) một bước giá, giữ trong
    trần sàn. Trừ thì lấy bước giá ngay dưới mức đó: 50.000 đ ở HOSE lùi 50 đ còn 49.950 đ."""
    if side == "buy":
        return min(ceiling_vnd, last_vnd + tick_vnd(last_vnd, exchange))
    return max(floor_vnd, last_vnd - tick_vnd(last_vnd - 1, exchange))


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
    limit_vnd: int | None = None       # MTL: giá LO của phần còn lại

    @property
    def filled(self) -> int:
        return sum(f.quantity for f in self.fills)


def match(side: str, kind: str, price_k: float | None, quantity: int, bars: Sequence[Bar], *, not_before: datetime,
          floor_k: float, ceiling_k: float, liquidity_pct: float = 10.0, touch_fraction: float = 0.5,
          cancel_at: datetime | None = None, resting: bool = False, exchange: str = "HOSE",
          open_rule: bool = True) -> RefResult:
    """Khớp một lệnh theo bảng quy tắc của tài liệu. Đầu ra theo đồng. MTL: nến đầu tiên được xét khớp ở giá mở, phần còn
    lại chờ như LO ở giá `after_market`. `open_rule=False`: quy tắc trước `OPEN_RULE_FROM`."""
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

    market = kind == "MTL"
    limit = None if market else vnd(price_k)
    fills: list[RefFill] = []
    first = market or not resting
    for b in bars:
        if remaining <= 0:
            break
        if b.at < not_before:
            continue
        if not allowed(b):
            break
        if limit is None:
            limit = after_market(side, b.open, exchange, vnd(floor_k), vnd(ceiling_k))
        q, price = 0, limit
        better_open = b.open <= limit if buy else b.open >= limit
        crossed = b.low < limit if buy else b.high > limit
        touched = b.low == limit if buy else b.high == limit
        whole_better = b.high < limit if buy else b.low > limit      # cả phút không có giá đặt, chỉ có giá tốt hơn
        if (first and better_open) or (open_rule and whole_better):
            q, price = room(b), b.open                      # khớp ở giá mở, không xấu hơn giá thị trường
        elif crossed:
            q = room(b)
        elif touched:
            q = room(b, touch)                              # chỉ chạm giá đặt: xếp hàng, lấy một phần
        first = False
        q = min(q, remaining)
        if q > 0:
            fills.append(RefFill(b.at, price, q))
            remaining -= q
    return RefResult(fills, remaining, limit_vnd=limit if market else None)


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

def _open_rule(order: dict[str, Any]) -> bool:
    return date.fromisoformat(str(order["session_date"])[:10]) >= OPEN_RULE_FROM


def compare_order(order: dict[str, Any], fills: list[dict[str, Any]], bars: Sequence[Any], *, fee_pct: float = 0.15,
                  tax_pct: float = 0.1, liquidity_pct: float = 10.0, touch_fraction: float = 0.5,
                  holidays: Iterable[date] = (), settle_days: int = 2) -> list[str]:
    """So lệnh khớp đã lưu với kết quả của bản tính độc lập; trả danh sách chỗ lệch (rỗng là khớp tuyệt đối).

    `order`: `side, kind, price, quantity, floor_price, ceiling_price, not_before` (datetime có múi giờ), `session_date`;
    lệnh MTL thêm `exchange`, `limit_price`.
    `fills`: `quantity, price, value, fee, tax, filled_at` (datetime), `available_at` (datetime), theo thứ tự khớp.
    """
    expected = match(order["side"], order["kind"], order.get("price"), order["quantity"], to_bars(bars),
                     not_before=order["not_before"], floor_k=order["floor_price"], ceiling_k=order["ceiling_price"],
                     liquidity_pct=liquidity_pct, touch_fraction=touch_fraction, exchange=order.get("exchange") or "HOSE",
                     open_rule=_open_rule(order))
    return (compare_limit(order, expected.limit_vnd)
            + compare_fills(order, fills, expected.fills, fee_pct=fee_pct, tax_pct=tax_pct, holidays=holidays,
                            settle_days=settle_days))


def compare_limit(order: dict[str, Any], expected_vnd: int | None) -> list[str]:
    """Giá LO đã lưu của lệnh MTL so với giá tính lại; loại lệnh khác luôn rỗng."""
    if order["kind"] != "MTL":
        return []
    saved = order.get("limit_price")
    got = None if saved is None else vnd(saved)
    return [] if got == expected_vnd else [f"giá LO sau khi chuyển: lưu {got}, tính lại {expected_vnd}"]


def compare_fills(order: dict[str, Any], fills: list[dict[str, Any]], expected: Sequence[RefFill], *, fee_pct: float = 0.15,
                  tax_pct: float = 0.1, holidays: Iterable[date] = (), settle_days: int = 2, by_second: bool = False) -> list[str]:
    """So các lần khớp đã lưu với các lần khớp tính lại: giờ, giá, khối lượng, rồi giá trị, phí, thuế và mốc T+n.

    Khớp sau phiên so theo từng phút và từng lần khớp. Khớp trong phiên (`by_second`) gộp các lần khớp cùng giây, cùng
    giá (nhiều lệnh khớp thật tới trong một giây, chia nhỏ ra sao không ảnh hưởng tiền) rồi so tổng; phí và thuế kiểm
    theo giá trị của từng lần khớp đã lưu."""
    diffs: list[str] = []
    shape = "%H:%M:%S" if by_second else "%H:%M"
    cut = (lambda x: x.replace(microsecond=0)) if by_second else (lambda x: x.replace(second=0, microsecond=0))
    mine = [(cut(f["filled_at"]), vnd(f["price"]), int(f["quantity"])) for f in fills]
    want = [(cut(f.at), f.price_vnd, f.quantity) for f in expected]
    if by_second:
        def merged(rows):
            out: dict[tuple[datetime, int], int] = {}
            for at, price, qty in rows:
                out[(at, price)] = out.get((at, price), 0) + qty
            return sorted((at, price, qty) for (at, price), qty in out.items())
        same = merged(mine) == merged(want)
    else:
        same = mine == want
    if not same:
        shown = (merged(mine), merged(want)) if by_second else (mine, want)
        diffs.append(f"lần khớp: lưu {[(t.strftime(shape), p, q) for t, p, q in shown[0]]}, "
                     f"tính lại {[(t.strftime(shape), p, q) for t, p, q in shown[1]]}")
        return diffs                                       # lệch lần khớp thì phí, thuế so tiếp không có nghĩa
    sd = date.fromisoformat(order["session_date"]) if isinstance(order["session_date"], str) else order["session_date"]
    due = settle_day(sd, holidays, settle_days)
    for i, stored in enumerate(fills):
        value = vnd(stored["price"]) * int(stored["quantity"]) if by_second else expected[i].value
        label = stored["filled_at"].strftime(shape)
        fee, tax = fee_tax(order["side"], value, fee_pct, tax_pct)
        for name, got, exp in (("giá trị", int(stored["value"]), value), ("phí", int(stored["fee"]), fee),
                               ("thuế", int(stored["tax"]), tax)):
            if got != exp:
                diffs.append(f"{name} lần khớp {label}: lưu {got}, tính lại {exp}")
        avail = stored["available_at"]
        if (avail.date(), avail.hour, avail.minute) != (due, 13, 0):
            diffs.append(f"mốc T+{settle_days}: lưu {avail:%d/%m/%Y %H:%M}, tính lại {due:%d/%m/%Y} 13:00")
    return diffs


# --------------------------------------------------------------------------------------- khớp trong phiên (tick)

@dataclass(frozen=True)
class Tick:
    """Một lệnh khớp thật của thị trường: giờ, giá (nghìn đồng), khối lượng, khối lượng cộng dồn trong ngày."""
    at: datetime
    price: float
    qty: float
    volume: float


def replay_ticks(side: str, limit_k: float | None, quantity: int, ticks: Iterable[Tick], *, since: datetime, floor_k: float,
                 ceiling_k: float, liquidity_pct: float = 10.0, touch_fraction: float = 0.5) -> list[RefFill]:
    """Các lần khớp của `replay_order` (lệnh LO)."""
    return replay_order(side, limit_k, quantity, ticks, since=since, floor_k=floor_k, ceiling_k=ceiling_k,
                        liquidity_pct=liquidity_pct, touch_fraction=touch_fraction).fills


def replay_order(side: str, limit_k: float | None, quantity: int, ticks: Iterable[Tick], *, since: datetime, floor_k: float,
                 ceiling_k: float, liquidity_pct: float = 10.0, touch_fraction: float = 0.5,
                 exchange: str = "HOSE") -> RefResult:
    """Khớp một lệnh LO hoặc MTL (`limit_k` là None) theo từng lệnh khớp thật, đúng bảng "Khớp trong phiên" của tài liệu.

    - Lệnh mua còn chủ động (chưa gặp giá kém hơn giá đặt kể từ lúc vào sổ) khớp ở giá thị trường; đã nằm chờ thì
      giá thấp hơn giá đặt khớp ở giá đặt, đúng giá đặt thì chỉ lấy `touch_fraction`. Lệnh bán đối xứng.
    - Mỗi lệnh khớp cộng `liquidity_pct`% khối lượng vào hạn mức, đủ lô 100 thì khớp (phần lẻ cộng dồn).
    - Message lặp lại (khối lượng cộng dồn không tăng) bị bỏ. Chỉ xét lệnh khớp từ `since`.
    - Giá chạm trần (sàn) mà thấp nhất (cao nhất) của ngày tính tới lúc đó cũng là trần (sàn) thì lệnh mua (bán) bị bỏ.
    - MTL: lệnh khớp thật đầu tiên được xét (không bị bỏ vì trần, sàn) đặt giá LO bằng `after_market`, rồi theo như LO.
    """
    buy, market = side == "buy", limit_k is None
    limit, ceiling, floor = None if market else vnd(limit_k), vnd(ceiling_k), vnd(floor_k)
    liq, touch = Fraction(str(liquidity_pct)) / 100, Fraction(str(touch_fraction))
    remaining, credit, aggressive = quantity, Fraction(0), True
    seen: float | None = None
    day_low = day_high = None
    out: list[RefFill] = []
    for t in ticks:                       # theo thứ tự đến; nguồn đã lưu thì đã xếp theo khối lượng cộng dồn
        if t.qty <= 0:
            continue
        if seen is not None and t.volume <= seen:
            continue
        seen = t.volume
        p = vnd(t.price)
        day_low = p if day_low is None else min(day_low, p)
        day_high = p if day_high is None else max(day_high, p)
        if t.at < since or remaining <= 0:
            continue
        if buy and p >= ceiling and day_low >= ceiling:
            continue
        if not buy and p <= floor and day_high <= floor:
            continue
        if limit is None:
            limit = after_market(side, p, exchange, floor, ceiling)
        better = p < limit if buy else p > limit
        equal = p == limit
        fraction, price = Fraction(0), limit
        if aggressive and (better or equal):
            fraction, price = Fraction(1), p
        else:
            aggressive = False
            if better:
                fraction = Fraction(1)
            elif equal:
                fraction = touch
        if fraction <= 0:
            continue
        credit += Fraction(str(t.qty)) * liq * fraction
        n = min(lot_floor(credit), remaining)
        if n > 0:
            credit -= n
            remaining -= n
            out.append(RefFill(t.at, price, n))
    return RefResult(out, remaining, limit_vnd=limit if market else None)


ENTRY_GRACE = timedelta(seconds=10)   # lệnh vào sổ khớp trực tiếp chậm tới vài giây sau lúc đặt (nạp lại sổ, mạng)


def compare_live(order: dict[str, Any], fills: list[dict[str, Any]], ticks: Sequence[Tick], bars: Sequence[Any] | None, *,
                 placed_at: datetime, live_until: datetime, fee_pct: float = 0.15, tax_pct: float = 0.1,
                 liquidity_pct: float = 10.0, touch_fraction: float = 0.5, holidays: Iterable[date] = (),
                 settle_days: int = 2) -> tuple[list[str], list[str]]:
    """Đối chiếu lệnh có khớp trong phiên: (chỗ lệch, phần chưa đối chiếu được).

    Phần tới `live_until` khớp lại theo từng lệnh khớp thật đã lưu (`ticks`, theo khối lượng cộng dồn), chấp nhận lệnh
    vào sổ ngay lúc đặt hoặc chậm tới `ENTRY_GRACE` (thử từng mốc lệnh khớp trong khoảng đó làm lúc vào sổ). Phần sau `live_until` do job sau phiên khớp bằng nến phút như lệnh
    đã nằm chờ (không khớp chủ động ở nến đầu), cần `bars`; không có thì ghi vào phần chưa đối chiếu được.
    """
    live_ticks = [t for t in ticks if t.at <= live_until]
    stored_live = [f for f in fills if f["filled_at"] <= live_until]
    stored_job = [f for f in fills if f["filled_at"] > live_until]
    args = dict(floor_k=order["floor_price"], ceiling_k=order["ceiling_price"], liquidity_pct=liquidity_pct,
                touch_fraction=touch_fraction)
    def key(xs):
        out: dict[tuple[datetime, int], int] = {}
        for x in xs:
            k = (x.at.replace(microsecond=0), x.price_vnd)
            out[k] = out.get(k, 0) + x.quantity
        return sorted((a, p, q) for (a, p), q in out.items())
    mine = key([RefFill(f["filled_at"], vnd(f["price"]), int(f["quantity"])) for f in stored_live])
    near = [t.at for t in live_ticks if placed_at < t.at <= placed_at + ENTRY_GRACE]
    entries = [placed_at, *near, *(a + timedelta(microseconds=1) for a in near)]     # vào sổ trước hoặc sau từng lệnh khớp
    market, exchange = order["kind"] == "MTL", order.get("exchange") or "HOSE"
    runs = [replay_order(order["side"], None if market else order["price"], order["quantity"], live_ticks, since=s,
                         exchange=exchange, **args) for s in entries]
    same = [r for r in runs if key(r.fills) == mine]
    # Lệnh MTL: nhiều mốc vào sổ có thể ra cùng lần khớp nhưng khác giá LO; ưu tiên mốc ra đúng giá đã lưu
    result = next((r for r in same if not compare_limit(order, r.limit_vnd)), same[0] if same else runs[0])
    chosen = result.fills
    diffs = compare_fills(order, stored_live, chosen, fee_pct=fee_pct, tax_pct=tax_pct, holidays=holidays,
                          settle_days=settle_days, by_second=True)
    notes: list[str] = []
    left = order["quantity"] - sum(f.quantity for f in chosen)
    if not stored_job and left <= 0:
        return diffs + compare_limit(order, result.limit_vnd), notes
    if not bars:
        if stored_job:
            notes.append("phần khớp sau phiên: thiếu nến phút")
        return diffs + (compare_limit(order, result.limit_vnd) if result.limit_vnd is not None else []), notes
    start = max(order["not_before"], live_until.replace(second=0, microsecond=0) + timedelta(minutes=1))
    # MTL đã gặp giá trong phiên thì phần còn lại là LO ở giá đó; chưa gặp giá nào thì vẫn là MTL
    limit_k = order["price"] if not market else None if result.limit_vnd is None else result.limit_vnd / 1000
    job = match(order["side"], "MTL" if limit_k is None else "LO", limit_k, left, to_bars(bars), not_before=start, resting=True,
                liquidity_pct=liquidity_pct, touch_fraction=touch_fraction, floor_k=order["floor_price"],
                ceiling_k=order["ceiling_price"], exchange=exchange, open_rule=_open_rule(order))
    diffs += compare_limit(order, result.limit_vnd if result.limit_vnd is not None else job.limit_vnd)
    diffs += [f"sau phiên: {d}" for d in compare_fills(order, stored_job, job.fills, fee_pct=fee_pct, tax_pct=tax_pct,
                                                        holidays=holidays, settle_days=settle_days)]
    return diffs, notes
