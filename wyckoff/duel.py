"""Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): khung trận 80 nến, kịch bản tổng hợp và luật cũ.

Luật đang chơi (10 hiệp, lưới đỡ, ba đai) và ba bot ở `wyckoff/duel_net.py`. File này giữ phần dùng chung: số nến, vốn, phí,
thuế (`DuelRules`), ngưỡng hòa, kịch bản tổng hợp dự phòng khi server chưa có ngân hàng biểu đồ (`wyckoff/duel_bank.py`).

`Book`, `score_orders` là luật 1 (mua tất tay, bán hết, mỗi giây một nến): chỉ còn dùng cho phòng thách đấu tạo trước ngày
đổi luật, các phòng này vẫn đấu và chấm theo luật ghi trong phòng. Module không đọc engine, không đổi pha hay tin cậy.
"""
from __future__ import annotations

import hashlib
import math
import random
from dataclasses import dataclass, field
from typing import Any

from wyckoff.paper.rules import pct_of
from wyckoff.paper.settings import PaperConfig

LEAD_BARS = 20            # nến hiện sẵn
RUN_BARS = 60             # nến chạy, mỗi giây một nến
TOTAL_BARS = LEAD_BARS + RUN_BARS
MAX_BUYS = 3
MAX_SELLS = 3
LOT = 100
DRAW_PCT = 0.1            # chênh % lợi nhuận dưới ngưỡng này là hòa


def to_vnd(price_k: float) -> int:
    """Giá nghìn đồng ra đồng: 24.55 -> 24550."""
    return int(round(price_k * 1000))


@dataclass(frozen=True)
class DuelRules:
    capital_vnd: int = 100_000_000
    fee_pct: float = 0.15
    sell_tax_pct: float = 0.1

    @classmethod
    def from_paper(cls, cfg: PaperConfig) -> "DuelRules":
        return cls(capital_vnd=int(cfg.capital_vnd), fee_pct=float(cfg.fee_pct), sell_tax_pct=float(cfg.sell_tax_pct))

    def as_dict(self) -> dict[str, Any]:
        return {"capitalVnd": self.capital_vnd, "feePct": self.fee_pct, "sellTaxPct": self.sell_tax_pct, "lot": LOT,
                "maxBuys": MAX_BUYS, "maxSells": MAX_SELLS, "leadBars": LEAD_BARS, "runBars": RUN_BARS}


@dataclass
class Book:
    """Sổ lệnh một bên. Tiền là số nguyên đồng; mua tất tay theo lô 100, bán hết."""

    rules: DuelRules
    cash: int = 0
    qty: int = 0
    buys: int = 0
    sells: int = 0
    fills: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.fills and self.cash == 0:
            self.cash = self.rules.capital_vnd

    def buy_all(self, i: int, price_k: float, reason: str = "") -> dict[str, Any] | None:
        """Mua số lô lớn nhất mà tiền mặt trả được cả phí; None khi hết lượt, đang giữ hoặc không đủ một lô."""
        if self.buys >= MAX_BUYS or self.qty > 0:
            return None
        p = to_vnd(price_k)
        if p <= 0:
            return None
        lots = int(self.cash / (p * LOT * (1 + self.rules.fee_pct / 100)))
        while lots > 0 and p * LOT * lots + pct_of(p * LOT * lots, self.rules.fee_pct) > self.cash:
            lots -= 1
        if lots <= 0:
            return None
        qty = lots * LOT
        value = p * qty
        fee = pct_of(value, self.rules.fee_pct)
        self.cash -= value + fee
        self.qty = qty
        self.buys += 1
        return self._fill(i, "BUY", price_k, qty, value, fee, 0, reason)

    def sell_all(self, i: int, price_k: float, reason: str = "", *, settle: bool = False) -> dict[str, Any] | None:
        """Bán hết; `settle` là tất toán cuối trận, không tính vào lượt Bán."""
        if self.qty <= 0 or (not settle and self.sells >= MAX_SELLS):
            return None
        p = to_vnd(price_k)
        qty = self.qty
        value = p * qty
        fee = pct_of(value, self.rules.fee_pct)
        tax = pct_of(value, self.rules.sell_tax_pct)
        self.cash += value - fee - tax
        self.qty = 0
        if not settle:
            self.sells += 1
        return self._fill(i, "SETTLE" if settle else "SELL", price_k, qty, value, fee, tax, reason)

    def nav(self, price_k: float) -> int:
        """Tài sản theo giá đóng cửa (chưa trừ phí, thuế bán): tiền mặt + cổ phiếu."""
        return self.cash + self.qty * to_vnd(price_k)

    def _fill(self, i: int, side: str, price_k: float, qty: int, value: int, fee: int, tax: int,
              reason: str) -> dict[str, Any]:
        f = {"i": i, "side": side, "price": round(price_k, 3), "qty": qty, "value": value, "fee": fee, "tax": tax,
             "cash": self.cash, "reason": reason}
        self.fills.append(f)
        return f


def bot_seed(scenario_id: str, bot: str) -> int:
    return int(hashlib.sha1(f"duel:{scenario_id}:{bot}".encode("utf-8")).hexdigest()[:12], 16)


# ---------------------------------------------------------------------------------------- kịch bản tổng hợp

SYNTHETIC = {
    "spring": ("Tích lũy có Spring", "Vùng đi ngang, cú thủng hỗ trợ khối lượng thấp rồi giá đi lên."),
    "sos": ("Bứt phá SOS", "Vùng đi ngang, nến tăng mạnh vượt kháng cự với khối lượng lớn rồi tăng tiếp."),
    "utad": ("Phân phối có UTAD", "Vùng đi ngang trên cao, cú vượt đỉnh hụt hơi rồi giá giảm sâu."),
    "downtrend": ("Xu hướng giảm", "Giá giảm dần, các nhịp hồi yếu, khối lượng tăng ở các phiên giảm."),
    "sideways": ("Đi ngang", "Giá dao động trong biên hẹp suốt trận, mua bán nhiều chỉ tốn phí."),
    "bear-trap": ("Bẫy giảm", "Giá thủng hỗ trợ với khối lượng lớn khiến nhiều người bán tháo, rồi bật lên mạnh."),
}


def _path(kind: str) -> list[tuple[float, float]]:
    """Mục tiêu giá đóng cửa (tỷ lệ so với giá đầu) và hệ số khối lượng của từng phiên 0..79."""
    out: list[tuple[float, float]] = []
    for i in range(TOTAL_BARS):
        wave = 0.03 * math.sin(i / 3.2)      # dao động trong vùng
        level, vol = 1.0 + wave, 1.0
        if kind == "spring":
            if 34 <= i <= 36:
                level, vol = 0.955 - 0.01 * (i == 35), 0.65
            elif i == 37:
                level, vol = 0.99, 0.8
            elif i > 37:
                level, vol = 1.0 + 0.0045 * (i - 37) + 0.015 * math.sin(i / 2.5), 1.25
        elif kind == "sos":
            if i == 40:
                level, vol = 1.075, 2.6
            elif i > 40:
                level, vol = 1.08 + 0.004 * (i - 40) + 0.015 * math.sin(i / 2.7), 1.4
        elif kind == "utad":
            if i == 33:
                level, vol = 1.045, 0.7
            elif i == 34:
                level, vol = 1.0, 0.9
            elif i > 34:
                level, vol = 0.99 - 0.0042 * (i - 34) + 0.012 * math.sin(i / 2.4), 1.35
        elif kind == "downtrend":
            level, vol = 1.0 - 0.004 * i + 0.025 * math.sin(i / 3.0), 1.2 if math.cos(i / 3.0) < 0 else 0.8
        elif kind == "sideways":
            level, vol = 1.0 + 0.02 * math.sin(i / 2.6), 0.9
        elif kind == "bear-trap":
            if 32 <= i <= 35:
                level, vol = 0.95 - 0.015 * (i - 32), 2.3
            elif 36 <= i <= 40:
                level, vol = 0.92 + 0.02 * (i - 35), 1.6
            elif i > 40:
                level, vol = 1.03 + 0.003 * (i - 40) + 0.015 * math.sin(i / 2.5), 1.2
        out.append((level, vol))
    return out


def make_synthetic(kind: str, variant: int = 1) -> dict[str, Any]:
    """Một kịch bản tổng hợp tất định (seed theo dạng và biến thể); giá nghìn đồng, bước 0,05."""
    rand = random.Random(f"duel-synthetic:{kind}:{variant}")
    base = round(rand.uniform(18, 60), 1)
    base_vol = rand.randint(8, 30) * 100_000
    bars: list[dict[str, float]] = []
    prev = base
    for level, vol_k in _path(kind):
        close = max(0.5, base * level * (1 + rand.uniform(-0.008, 0.008)))
        close = round(round(close / 0.05) * 0.05, 2)
        open_ = round(round((prev + rand.uniform(-0.3, 0.3) * abs(close - prev)) / 0.05) * 0.05, 2)
        span = abs(close - open_) + base * rand.uniform(0.004, 0.015)
        high = round(round((max(open_, close) + span * rand.uniform(0.15, 0.6)) / 0.05) * 0.05, 2)
        low = round(round((min(open_, close) - span * rand.uniform(0.15, 0.6)) / 0.05) * 0.05, 2)
        bars.append({"o": open_, "h": max(high, open_, close), "l": min(low, open_, close), "c": close,
                     "v": int(base_vol * vol_k * rand.uniform(0.75, 1.25))})
        prev = close
    if kind == "spring":            # đuôi dưới rõ ở phiên Spring: thủng đáy 20 nến đầu rồi đóng cửa lại trên
        support = min(b["l"] for b in bars[:LEAD_BARS])
        b = bars[35]
        b["l"] = round(support * 0.965, 2)
        b["c"] = b["o"] = max(b["c"], round(support + 0.05, 2))
        b["h"] = max(b["h"], b["c"])
    name, note = SYNTHETIC[kind]
    c0, c1 = bars[LEAD_BARS - 1]["c"], bars[-1]["c"]
    return {
        "id": f"syn-{kind}-{variant}", "source": "synthetic", "family": kind, "patternName": name, "patternNote": note,
        "symbol": None, "startDate": None, "endDate": None, "events": [], "phaseEnd": None,
        "runChangePct": round((c1 / c0 - 1) * 100, 1), "bars": bars,
    }


def synthetic_scenarios() -> list[dict[str, Any]]:
    return [make_synthetic(k) for k in SYNTHETIC]


# ------------------------------------------------------------------------------- chấm lại lệnh người chơi

class OrderError(ValueError):
    """Nhật ký lệnh không hợp lệ (sai phiên, sai thứ tự, vượt lượt, không khớp được)."""


def score_orders(bars: list[dict[str, float]], rules: DuelRules, orders: list[dict[str, Any]]) -> dict[str, Any]:
    """Chấm lại nhật ký lệnh của người chơi bằng `Book`: mỗi lệnh `{"i": phiên, "side": "BUY" | "SELL"}`, phiên không
    giảm trong `LEAD_BARS .. 78`, mỗi lệnh phải khớp được (mua khi đang cầm tiền, bán khi đang giữ, còn lượt). Tất toán ở
    nến cuối. Trả lệnh khớp, tài sản cuối (đồng) và % lợi nhuận; nhật ký sai thì `OrderError`."""
    if len(bars) != TOTAL_BARS:
        raise OrderError("Kịch bản không đủ 80 nến.")
    if len(orders) > MAX_BUYS + MAX_SELLS:
        raise OrderError("Quá số lượt lệnh.")
    book = Book(rules)
    prev = -1
    for o in orders:
        i, side = o.get("i"), o.get("side")
        if not isinstance(i, int) or isinstance(i, bool) or not LEAD_BARS <= i < TOTAL_BARS - 1 or i < prev:
            raise OrderError("Phiên của lệnh không hợp lệ.")
        price = bars[i]["c"]
        fill = book.buy_all(i, price) if side == "BUY" else book.sell_all(i, price) if side == "SELL" else None
        if fill is None:
            raise OrderError("Lệnh không khớp được theo luật trận.")
        prev = i
    last = TOTAL_BARS - 1
    if book.qty > 0:
        book.sell_all(last, bars[last]["c"], settle=True)
    nav = book.nav(bars[last]["c"])
    return {"fills": book.fills, "finalNavVnd": nav, "roiPct": (nav / rules.capital_vnd - 1) * 100}


def outcome_of(me_pct: float, foe_pct: float) -> str:
    """win / draw / lose; chênh dưới `DRAW_PCT` điểm % là hòa (như `outcomeOf` ở trình duyệt)."""
    if abs(me_pct - foe_pct) < DRAW_PCT:
        return "draw"
    return "win" if me_pct > foe_pct else "lose"
