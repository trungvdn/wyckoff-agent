"""Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): luật khớp lệnh, ba bot và kịch bản tổng hợp dự phòng.

Một trận 80 nến ngày: 20 nến hiện sẵn, 60 nến chạy (mỗi giây một nến ở trình duyệt). Người chơi và bot cùng vốn
`capital_vnd`, cùng tối đa 3 lượt Mua (tất tay) và 3 lượt Bán (bán hết), khớp ở giá đóng cửa của nến hiện tại, lô 100,
phí mỗi chiều và thuế bán theo `config/paper.yaml`. Hết nến thứ 60 thì tự tất toán ở giá đóng cửa nến cuối (không tính
vào lượt Bán).

Bot đặt lệnh ở server nhưng **chỉ thấy các nến đã hiện**: `run_bot` đi lần lượt từng phiên, mỗi bước chỉ nhận dữ liệu
tới phiên đó và rút đúng một số ngẫu nhiên (seed theo kịch bản và bot), nên cắt dữ liệu tại phiên i thì các lệnh tới
phiên i không đổi (`tests/test_duel.py::test_bot_khong_look_ahead`). Lệnh của người chơi tính lại ở trình duyệt bằng
cùng công thức (`web/lib/games/duel.ts`); giai đoạn 2 (thách đấu bạn bè) server sẽ chấm lại bằng `Book`.

Kịch bản tổng hợp (`synthetic_scenarios`) dùng khi server chưa có ngân hàng biểu đồ thật (`wyckoff/duel_bank.py`).
Module không đọc engine, không đổi pha hay tin cậy.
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
AVG_BARS = 20             # khối lượng trung bình của bot: 20 phiên trước phiên đang xét
DRAW_PCT = 0.1            # chênh % lợi nhuận dưới ngưỡng này là hòa
NO_ENTRY_TAIL = 3         # bot không mở vị thế mới ở ngần này phiên cuối (mua rồi tất toán ngay chỉ mất phí)

BOTS = ("novice", "disciplined", "composite")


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


# ---------------------------------------------------------------------------------------------------------- bot

def _avg_volume(bars: list[dict[str, float]], i: int) -> float:
    xs = [b["v"] for b in bars[max(0, i - AVG_BARS):i]]
    return sum(xs) / len(xs) if xs else 0.0


class _Bot:
    """Một bot: `step(i, seen, r)` nhận các nến tới phiên i (đúng `i + 1` nến) và một số ngẫu nhiên, trả lệnh."""

    def __init__(self) -> None:
        self.entry = 0.0      # giá mua của vị thế đang giữ
        self.holding = False

    def step(self, i: int, seen: list[dict[str, float]], r: float) -> tuple[str, str] | None:  # pragma: no cover
        raise NotImplementedError


class NoviceBot(_Bot):
    """Tập sự: vào gần như ngẫu nhiên, hay mua đuổi nến xanh lớn, cắt lỗ muộn (-12%), chốt non khi vừa có lãi."""

    def step(self, i, seen, r):
        b = seen[i]
        if not self.holding:
            bodies = [abs(x["c"] - x["o"]) for x in seen[max(0, i - 10):i]]
            avg_body = sum(bodies) / len(bodies) if bodies else 0.0
            if b["c"] > b["o"] and avg_body > 0 and b["c"] - b["o"] > 1.5 * avg_body and r < 0.7:
                return "BUY", "Mua đuổi nến xanh lớn"
            if r < 0.06:
                return "BUY", "Mua theo cảm tính"
            return None
        change = b["c"] / self.entry - 1
        if change <= -0.12:
            return "SELL", "Cắt lỗ muộn"
        if change >= 0.03 and r < 0.3:
            return "SELL", "Chốt lời non"
        if r < 0.04:
            return "SELL", "Bán theo cảm tính"
        return None


class DisciplinedBot(_Bot):
    """Trader Kỷ Luật: mua khi đóng cửa vượt đỉnh 10 phiên với khối lượng trên trung bình; cắt lỗ -5%, chốt +10%."""

    def step(self, i, seen, r):
        b = seen[i]
        if not self.holding:
            top = max(x["h"] for x in seen[max(0, i - 10):i])
            if b["c"] > top and b["v"] > _avg_volume(seen, i):
                return "BUY", "Vượt đỉnh 10 phiên, khối lượng trên trung bình"
            return None
        change = b["c"] / self.entry - 1
        if change <= -0.05:
            return "SELL", "Cắt lỗ -5%"
        if change >= 0.10:
            return "SELL", "Chốt lời +10%"
        return None


class CompositeBot(_Bot):
    """Composite Man Bot: hỗ trợ, kháng cự là đáy, đỉnh của 20 nến hiện sẵn.

    Mua ở Spring (thủng hỗ trợ, khối lượng dưới trung bình, đóng cửa lấy lại hỗ trợ; mức sai là đáy Spring) hoặc SOS
    (đóng cửa vượt kháng cự, nến tăng, khối lượng từ 1,8 lần trung bình; mức sai là đóng cửa lại dưới kháng cự cũ).
    Bán khi có UTAD (vượt đỉnh 20 phiên rồi đóng cửa lại dưới, khối lượng dưới trung bình) hoặc thủng mức sai.
    """

    SOS_VOL = 1.8

    def __init__(self) -> None:
        super().__init__()
        self.stop = 0.0

    def step(self, i, seen, r):
        lead = seen[:LEAD_BARS]
        support = min(x["l"] for x in lead)
        resistance = max(x["h"] for x in lead)
        b = seen[i]
        avg = _avg_volume(seen, i)
        if not self.holding:
            if b["l"] < support <= b["c"] and b["v"] < avg:
                self.stop = b["l"]
                return "BUY", "Spring: thủng hỗ trợ, khối lượng thấp, đóng cửa lấy lại hỗ trợ"
            if b["c"] > resistance and b["c"] > b["o"] and b["v"] >= self.SOS_VOL * avg:
                self.stop = resistance * 0.98
                return "BUY", "SOS: vượt kháng cự với khối lượng lớn"
            return None
        prev_top = max(x["h"] for x in seen[max(0, i - AVG_BARS):i])
        if b["h"] > prev_top > b["c"] and b["v"] < avg and b["c"] > self.entry:
            return "SELL", "UTAD: vượt đỉnh rồi đóng cửa lại dưới, khối lượng thấp"
        if b["c"] < self.stop:
            return "SELL", "Thủng lại hỗ trợ, cắt lỗ"
        return None


BOT_CLASSES: dict[str, type[_Bot]] = {"novice": NoviceBot, "disciplined": DisciplinedBot, "composite": CompositeBot}


def bot_seed(scenario_id: str, bot: str) -> int:
    return int(hashlib.sha1(f"duel:{scenario_id}:{bot}".encode("utf-8")).hexdigest()[:12], 16)


def run_bot(bot: str, bars: list[dict[str, float]], rules: DuelRules, seed: int) -> dict[str, Any]:
    """Lệnh của bot qua các phiên `LEAD_BARS .. len(bars) - 2`, tất toán ở nến cuối khi đủ 80 nến.

    Mỗi bước chỉ đưa cho bot `bars[:i + 1]` và đúng một số ngẫu nhiên, nên gọi với dữ liệu cắt ngắn ra cùng các lệnh
    tới phiên cắt (không look-ahead)."""
    agent = BOT_CLASSES[bot]()
    rand = random.Random(seed)
    book = Book(rules)
    last = TOTAL_BARS - 1
    for i in range(LEAD_BARS, min(len(bars), last)):
        r = rand.random()
        order = agent.step(i, bars[:i + 1], r)
        if order is None:
            continue
        side, reason = order
        price = bars[i]["c"]
        if side == "BUY" and i < TOTAL_BARS - NO_ENTRY_TAIL and book.buy_all(i, price, reason):
            agent.holding, agent.entry = True, price
        elif side == "SELL" and book.sell_all(i, price, reason):
            agent.holding, agent.entry = False, 0.0
    if len(bars) >= TOTAL_BARS and book.qty > 0:
        book.sell_all(last, bars[last]["c"], "Tất toán cuối trận", settle=True)
    final = book.nav(bars[min(len(bars), TOTAL_BARS) - 1]["c"])
    return {"fills": book.fills, "finalNavVnd": final}


def with_bots(scenario: dict[str, Any], rules: DuelRules) -> dict[str, Any]:
    """Kịch bản kèm lệnh của cả ba bot và luật trận (người chơi chọn bot ở sảnh, tái đấu ra cùng lệnh)."""
    bars = scenario["bars"]
    bots = {b: run_bot(b, bars, rules, bot_seed(scenario["id"], b)) for b in BOTS}
    return {**scenario, "bots": bots, "rules": rules.as_dict()}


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
