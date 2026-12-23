"""Luật lưới đỡ của Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù), bản luật 2 từ 23/12/2026.

Trận 80 nến ngày: 20 nến hiện sẵn, rồi 10 hiệp, mỗi hiệp 6 nến. Đầu hiệp mỗi bên chọn một trong ba việc:

- đang đứng ngoài: `O` đứng ngoài, `N` vào với lưới gần, `F` vào với lưới xa. Lưới là mức cắt lỗ, cách giá `NEAR_ATR` hoặc
  `FAR_ATR` lần độ rung (ATR 14 nến). Khối lượng tính theo lưới để chạm lưới thì mất cỡ `RISK_PCT`% vốn: lưới gần mua
  nhiều, lưới xa mua ít, không bao giờ quá tiền mặt đang có;
- đang giữ: `H` giữ nguyên lưới, `U` kéo lưới lên cách giá `PULL_ATR` lần độ rung (không bao giờ hạ xuống), `X` bán hết.

Mua, bán khớp ở giá đóng cửa của nến cuối trước hiệp. Trong hiệp, nến nào có giá thấp nhất chạm lưới thì bán hết ở giá
lưới, mở cửa đã thấp hơn lưới thì bán ở giá mở cửa ("ngã"). Hết 10 hiệp thì tất toán ở giá đóng cửa nến cuối. Tiền và giá là
số nguyên đồng, lô 100, phí, thuế theo `DuelRules`.

Bot và hệ thống chỉ nhận số đo của các nến đã hiện (`feats` đọc tới nến `i`), mỗi hiệp rút đúng hai số ngẫu nhiên, nên cắt dữ
liệu tại hiệp r thì các lựa chọn tới hiệp r không đổi (`tests/test_duel_net.py::test_khong_nhin_truoc`).

`web/lib/games/duelNet.ts` chép đúng luật này để chạy nến ở trình duyệt; `web/lib/duelNet.test.mjs` đối chiếu từng đồng với
`web/lib/fixtures/duel-net.json` do test Python kiểm. Kết quả tính thưởng luôn do server chấm lại (`play`).
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Any, Callable

from wyckoff.duel import (LEAD_BARS, LOT, RUN_BARS, TOTAL_BARS, DuelRules, OrderError, bot_seed, outcome_of, to_vnd)
from wyckoff.paper.rules import pct_of

RULES = 2                 # bản luật, ghi trong phòng (`rules.version`) và chi tiết ván (`detail.rules`)
ROUNDS = 10
ROUND_BARS = RUN_BARS // ROUNDS
NEAR_ATR, FAR_ATR, PULL_ATR = 1.2, 2.5, 2.0
RISK_PCT = 2.0
ATR_BARS = 14
THICK_ATR = 2.5           # lãi từ ngần này lần độ rung mới gọi là dày: bán trước đó là "bán non"
SYS_PULL_ATR = 6.0        # hệ thống chỉ kéo lưới khi lãi đã rất dày: kéo liên tục thì kém hơn để yên
OUT_PICKS, IN_PICKS = "ONF", "HUX"
WIN_SEEDS, DRAW_SEEDS, BELT_SEEDS = 8, 4, 4      # tối đa 8 + 3 đai x 4 = 20
# Ba đai kỷ luật: mỗi đai mất khi có ít nhất một lần phạm lỗi tương ứng
KNIFE, REENTRY, EARLY = "knife", "reentry", "early"
BELTS = (KNIFE, REENTRY, EARLY)


def rules_dict(rules: DuelRules) -> dict[str, Any]:
    return {"version": RULES, "capitalVnd": rules.capital_vnd, "feePct": rules.fee_pct, "sellTaxPct": rules.sell_tax_pct,
            "lot": LOT, "leadBars": LEAD_BARS, "rounds": ROUNDS, "roundBars": ROUND_BARS, "nearAtr": NEAR_ATR,
            "farAtr": FAR_ATR, "pullAtr": PULL_ATR, "riskPct": RISK_PCT, "thickAtr": THICK_ATR,
            "seeds": {"win": WIN_SEEDS, "draw": DRAW_SEEDS, "belt": BELT_SEEDS}}


def _round(x: float) -> int:
    return math.floor(x + 0.5)


def _mean(xs: list[float]) -> float:
    return sum(xs) / len(xs)


@dataclass(frozen=True)
class Feats:
    """Số đo ở nến `i` từ các nến 0..i (giá bằng đồng)."""

    close: int
    atr: float
    pos: float            # vị trí giá trong biên 20 nến: 0 là đáy, 1 là đỉnh
    vol: float            # khối lượng 6 nến so với 20 nến
    slope: float          # nền giá (trung bình 20 nến) đổi so với 6 nến trước, tính bằng độ rung
    mom: float            # giá đổi trong 6 nến, tính bằng độ rung


def feats(bars: list[dict[str, float]], i: int) -> Feats:
    seen = bars[max(0, i - 25):i + 1]
    c = [to_vnd(b["c"]) for b in seen]
    h, lo = [to_vnd(b["h"]) for b in seen], [to_vnd(b["l"]) for b in seen]
    v = [b["v"] for b in seen]
    n = len(seen)
    atr = _mean([max(h[k], c[k - 1]) - min(lo[k], c[k - 1]) for k in range(n - ATR_BARS, n)]) or 1.0
    top, low = max(h[-20:]), min(lo[-20:])
    vol20 = _mean(v[-20:])
    before = c[-26:-6]
    return Feats(close=c[-1], atr=atr, pos=(c[-1] - low) / (top - low) if top > low else 0.5,
                 vol=_mean(v[-6:]) / vol20 if vol20 > 0 else 1.0, slope=(_mean(c[-20:]) - _mean(before)) / atr,
                 mom=(c[-1] - c[-7]) / atr)


@dataclass
class NetBook:
    rules: DuelRules
    cash: int = 0
    qty: int = 0
    net: int = 0
    entry: int = 0
    fell: bool = False                # vừa ngã ở hiệp trước
    log: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.cash = self.cash or self.rules.capital_vnd

    def gain(self, f: Feats) -> float:
        """Lãi của vị thế tính bằng độ rung; đứng ngoài là 0."""
        return (f.close - self.entry) / f.atr if self.qty else 0.0

    def fault(self, pick: str, f: Feats) -> str | None:
        if not self.qty and pick in "NF":
            if self.fell:
                return REENTRY
            return KNIFE if f.pos < 0.5 and f.slope < 0 else None
        if pick == "X" and 0 < self.gain(f) <= THICK_ATR:
            return EARLY
        return None

    def act(self, pick: str, f: Feats) -> None:
        if len(pick) != 1 or pick not in (IN_PICKS if self.qty else OUT_PICKS):
            raise OrderError("Lựa chọn không hợp với lúc đang giữ hoặc đang đứng ngoài.")
        fault = self.fault(pick, f)
        self.fell = False
        if pick in "NF":
            self._enter(f, NEAR_ATR if pick == "N" else FAR_ATR)
        elif pick == "U":
            self.net = max(self.net, _round(f.close - PULL_ATR * f.atr))
        elif pick == "X":
            self._sell(f.close)
        self.log.append({"pick": pick, "in": self.qty > 0, "net": self.net, "fault": fault, "fall": None})

    def _enter(self, f: Feats, k: float) -> None:
        net = max(1, _round(f.close - k * f.atr))
        lot_value = f.close * LOT
        by_risk = int(self.cash * RISK_PCT / 100 / ((f.close - net) * LOT)) if f.close > net else 0
        lots = min(max(1, by_risk), self.cash // lot_value)
        while lots > 0 and lots * lot_value + pct_of(lots * lot_value, self.rules.fee_pct) > self.cash:
            lots -= 1
        if lots <= 0:
            raise OrderError("Không đủ tiền cho một lô 100 cổ phiếu.")
        value = lots * lot_value
        self.cash -= value + pct_of(value, self.rules.fee_pct)
        self.qty, self.net, self.entry = lots * LOT, net, f.close

    def _sell(self, price: int) -> None:
        value = price * self.qty
        self.cash += value - pct_of(value, self.rules.fee_pct) - pct_of(value, self.rules.sell_tax_pct)
        self.qty = 0

    def bar(self, i: int, b: dict[str, float]) -> None:
        if self.qty and to_vnd(b["l"]) <= self.net:
            price = min(to_vnd(b["o"]), self.net)
            self.log[-1]["fall"] = {"i": i, "price": price, "won": price > self.entry}
            self._sell(price)
            self.fell = True

    def settle(self, price: int) -> int:
        if self.qty:
            self._sell(price)
        return self.cash


Policy = Callable[[NetBook, Feats, int, float, float], str]


def _novice(k: NetBook, f: Feats, r: int, a: float, b: float) -> str:
    """Tập sự: đuổi giá vừa tăng, ngã là nhảy vào lại, lãi mỏng đã bán, không kéo lưới."""
    if not k.qty:
        return "N" if f.mom > 0.8 or k.fell or a < 0.3 else "O"
    return "X" if f.close > k.entry * 1.02 and a < 0.6 else "H"


def _disciplined(k: NetBook, f: Feats, r: int, a: float, b: float) -> str:
    """Trader Kỷ Luật: chờ giá ở vùng cao kèm khối lượng mới vào, lưới xa, có lãi là kéo lưới."""
    if not k.qty:
        return "F" if f.pos > 0.75 and f.vol > 1 else "O"
    return "U" if f.close > k.entry else "H"


def _composite(k: NetBook, f: Feats, r: int, a: float, b: float) -> str:
    """Composite Man: vào lưới gần ở vùng thấp vắng người hoặc cú vượt đông người, bán ở đỉnh vắng người."""
    if not k.qty:
        quiet_low = f.pos < 0.45 and f.vol < 0.9 and f.mom > -1.5
        return "N" if quiet_low or (f.pos > 0.8 and f.vol > 1.15) else "O"
    if f.pos > 0.85 and f.vol < 0.8:
        return "X"
    return "U" if k.gain(f) > 1.5 else "H"


BOT_POLICIES: dict[str, Policy] = {"novice": _novice, "disciplined": _disciplined, "composite": _composite}
BOTS = tuple(BOT_POLICIES)


def _system(k: NetBook, f: Feats, r: int) -> tuple[str, str]:
    """Quy tắc của hệ thống và mã lý do (câu chữ ở giao diện): theo xu hướng, lưới gần, để lãi chạy."""
    if k.qty:
        return ("U", "pull") if k.gain(f) > SYS_PULL_ATR else ("H", "hold")
    if r == ROUNDS - 1:
        return "O", "last"
    if f.slope <= 0.5:
        return "O", "down" if f.slope < 0 else "flat"
    return ("N", "enter") if f.pos >= 0.5 else ("O", "low")


def _run(bars: list[dict[str, float]], rules: DuelRules, choose: Callable[[NetBook, Feats, int], str]) -> NetBook:
    """Chạy các hiệp có đủ nến; thiếu nến (dữ liệu cắt ngắn) thì dừng, không tất toán."""
    k = NetBook(rules)
    for r in range(ROUNDS):
        i = LEAD_BARS - 1 + r * ROUND_BARS
        if i >= len(bars):
            break
        f = feats(bars, i)
        k.act(choose(k, f, r), f)
        for j in range(i + 1, min(i + ROUND_BARS, len(bars) - 1) + 1):
            k.bar(j, bars[j])
    if len(bars) >= TOTAL_BARS:
        k.settle(to_vnd(bars[TOTAL_BARS - 1]["c"]))
    return k


def _result(k: NetBook) -> dict[str, Any]:
    entered = any(x["pick"] in "NF" for x in k.log)
    faults = {x["fault"] for x in k.log}
    return {"picks": "".join(x["pick"] for x in k.log), "finalNavVnd": k.cash,
            "roiPct": (k.cash / k.rules.capital_vnd - 1) * 100, "entered": entered,
            "belts": [b for b in BELTS if entered and b not in faults], "log": k.log}


def play(bars: list[dict[str, float]], rules: DuelRules, picks: str) -> dict[str, Any]:
    """Chấm một trận từ 10 lựa chọn; sai số hiệp hay lựa chọn không hợp thì `OrderError`."""
    if len(bars) != TOTAL_BARS:
        raise OrderError("Kịch bản không đủ 80 nến.")
    if not isinstance(picks, str) or len(picks) != ROUNDS:
        raise OrderError(f"Cần đúng {ROUNDS} lựa chọn.")
    return _result(_run(bars, rules, lambda k, f, r: picks[r]))


def run_bot(bot: str, bars: list[dict[str, float]], rules: DuelRules, seed: int) -> dict[str, Any]:
    rand, policy = random.Random(seed), BOT_POLICIES[bot]
    return _result(_run(bars, rules, lambda k, f, r: policy(k, f, r, rand.random(), rand.random())))


def run_system(bars: list[dict[str, float]], rules: DuelRules) -> dict[str, Any]:
    why: list[str] = []

    def choose(k: NetBook, f: Feats, r: int) -> str:
        pick, code = _system(k, f, r)
        why.append(code)
        return pick

    return {**_result(_run(bars, rules, choose)), "why": why}


def bot_result(scenario: dict[str, Any], bot: str, rules: DuelRules) -> dict[str, Any]:
    return run_bot(bot, scenario["bars"], rules, bot_seed(scenario["id"], bot))


def with_bots(scenario: dict[str, Any], rules: DuelRules) -> dict[str, Any]:
    """Kịch bản kèm lựa chọn của ba bot, hệ thống và luật trận. Diễn biến do trình duyệt chạy lại từ lựa chọn."""
    return {**scenario, "bots": {b: bot_result(scenario, b, rules)["picks"] for b in BOTS},
            "system": system_of(scenario["bars"], rules), "rules": rules_dict(rules)}


def system_of(bars: list[dict[str, float]], rules: DuelRules) -> dict[str, Any]:
    s = run_system(bars, rules)
    return {"picks": s["picks"], "why": s["why"]}


def entered(picks: str) -> bool:
    return "N" in picks or "F" in picks


def net_outcome(me_pct: float, foe_pct: float, me_in: bool, foe_in: bool = True) -> str:
    """win / draw / lose. Cả trận không vào sân thì không được thắng: không vào là thua, cả hai cùng không vào là hòa. Bot
    đứng ngoài là theo quy tắc của bot nên vẫn tính 0% như thường (`foe_in` để mặc định)."""
    if not me_in or not foe_in:
        return "draw" if me_in == foe_in else ("win" if me_in else "lose")
    return outcome_of(me_pct, foe_pct)


def seeds_of(outcome: str | None, belts: list[str]) -> int:
    return {"win": WIN_SEEDS, "draw": DRAW_SEEDS}.get(outcome or "", 0) + BELT_SEEDS * len(belts)


def judge(scenario: dict[str, Any], bot: str, rules: DuelRules, picks: Any) -> tuple[str, int]:
    """(kết quả, Hạt Mầm) của một trận với bot, server chấm lại từ lựa chọn."""
    me = play(scenario["bars"], rules, picks)
    outcome = net_outcome(me["roiPct"], bot_result(scenario, bot, rules)["roiPct"], me["entered"])
    return outcome, seeds_of(outcome, me["belts"]) if me["entered"] else 0
