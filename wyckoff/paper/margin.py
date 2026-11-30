"""Giao dịch ký quỹ (Margin) của tài khoản Tập luyện (#85, docs/paper-trading.md#margin). Hàm thuần, không I/O.

Chỉ tài khoản Tập luyện bật được; tài khoản giải luôn tắt để ROI của bảng xếp hạng so được với nhau. Tiền tính bằng
đồng (số nguyên), giá theo nghìn đồng như phần còn lại của Đầu tư giả lập.

- Margin chọn cho từng lệnh mua mã được cấp margin (`paper_orders.use_margin`), không có công tắc chung.
  Chế độ vốn của lệnh: Tiền mặt (100% tiền mặt) hoặc Margin (vay đúng `margin_ratio_pct`% giá trị lệnh ngay khi khớp,
  tiền mặt chỉ trả phần còn lại cộng phí; không còn "trừ hết tiền mặt rồi mới vay phần thiếu").
- Dư nợ không có bảng riêng: tổng các dòng sổ cái `margin_draw` (giải ngân, số dương vào tiền mặt) và `margin_repay`
  (trả nợ gốc, số âm), gắn với mã của lệnh mua (`paper_ledger.symbol`). Lãi vay là dòng `margin_interest` (số âm), không cộng vào dư nợ trừ khi tiền mặt không đủ trả.
- Giá trị ký quỹ `M`: giá trị cổ phiếu được cấp margin đang giữ (cả phần chờ về) theo giá đóng cửa gần nhất.
- NAV = tiền mặt + giá trị mọi cổ phiếu − dư nợ. Tỷ lệ ký quỹ Rtt = NAV / M × 100.
- Sức mua chỉ tính đòn bẩy trên tiền khả dụng hiện tại (người dùng chốt 27/11/2026), không trên vốn gốc hay giá trị
  cổ phiếu đang giữ: mã được cấp margin = tiền khả dụng × 2 (tỷ lệ 50%, tức 1:1), mã ngoài rổ = tiền khả dụng. Mua
  vượt tiền khả dụng thì phần chênh lệch là dư nợ. Đã dùng hết tiền khả dụng (kể cả khi đang có dư nợ) thì sức mua 0.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_FLOOR, ROUND_HALF_UP, Decimal
from typing import Callable, Mapping

from wyckoff.paper.settings import PaperConfig

DRAW, REPAY, INTEREST = "margin_draw", "margin_repay", "margin_interest"
DEBT_KINDS = (DRAW, REPAY)
SAFE, CALL, FORCE = "safe", "call", "force_sell"


def marginable(symbol: str, cfg: PaperConfig) -> bool:
    return symbol.upper() in cfg.margin_symbols


def daily_interest(debt_vnd: int, cfg: PaperConfig) -> int:
    """Lãi một ngày lịch của dư nợ: dư nợ × lãi suất năm / 365, làm tròn tới đồng."""
    if debt_vnd <= 0:
        return 0
    return int((Decimal(debt_vnd) * Decimal(str(cfg.margin_rate_pct)) / 100 / 365).quantize(Decimal(1), ROUND_HALF_UP))


def status_of(rtt_pct: float | None, cfg: PaperConfig) -> str | None:
    """`safe` ≥ ngưỡng Call, `call` giữa hai ngưỡng, `force_sell` dưới ngưỡng giải chấp; không có dư nợ thì None."""
    if rtt_pct is None:
        return None
    if rtt_pct >= cfg.margin_call_pct:
        return SAFE
    return CALL if rtt_pct >= cfg.margin_force_pct else FORCE


def buy_power(free_vnd: int, cfg: PaperConfig, *, symbol_marginable: bool) -> int:
    """Số tiền tối đa một lệnh mua được dùng (gồm phí). `free_vnd`: tiền khả dụng (tiền mặt − phong tỏa; tiền bán chờ
    về T+2 đã tính), âm khi lệnh mua chờ khớp đang dùng tiền vay (khi đó sức mua 0). Mã được cấp margin: tiền khả dụng × 100 /
    (100 − tỷ lệ cho vay), với 50% là × 2. Ví dụ: tiền khả dụng 60.000.000 đ -> 120.000.000 đ; mã ngoài rổ 60.000.000 đ."""
    cash = max(0, free_vnd)
    if not symbol_marginable:
        return cash
    return int((Decimal(cash) * 100 / (100 - Decimal(str(cfg.margin_ratio_pct)))).to_integral_value(ROUND_FLOOR))


def repay_plan(debts: Mapping[str | None, int], symbol: str, amount_vnd: int) -> list[tuple[str | None, int]]:
    """Tiền bán `amount_vnd` của mã `symbol` trả nợ gốc theo thứ tự: nợ của chính mã đó, nợ chung (None, vay trả lãi),
    rồi nợ của mã khác (lớn trước). Trả [(mã của khoản nợ, số tiền trả)].
    Ví dụ: nợ {HPG: 30, FPT: 50, None: 5}, bán HPG được 60 -> [(HPG, 30), (None, 5), (FPT, 25)]."""
    out: list[tuple[str | None, int]] = []
    left = amount_vnd
    for key in sorted((k for k, v in debts.items() if v > 0), key=lambda k: (k != symbol, k is not None, -debts[k])):
        if left <= 0:
            break
        pay = min(debts[key], left)
        out.append((key, pay))
        left -= pay
    return out


def force_sell_value(nav_vnd: int, margin_value_vnd: int, cfg: PaperConfig) -> int:
    """Giá trị cổ phiếu ký quỹ cần bán để Rtt về ngưỡng Call. Bán S thì M giảm S, NAV chỉ giảm phí và thuế bán:
    NAV − S × c = Call × (M − S), nên S = (Call × M − NAV) / (Call − c)."""
    call = cfg.margin_call_pct / 100
    cost = (cfg.fee_pct + cfg.sell_tax_pct) / 100
    need = (call * margin_value_vnd - nav_vnd) / (call - cost)
    return max(0, min(margin_value_vnd, int(-(-need // 1))))


@dataclass(frozen=True)
class MarginState:
    allowed: bool               # tài khoản Tập luyện (tài khoản giải không dùng Margin)
    debt: int                   # dư nợ gốc, đồng
    margin_value: int           # M: giá trị cổ phiếu được cấp margin, đồng
    stock_value: int            # giá trị mọi cổ phiếu, đồng
    nav: int                    # tiền mặt + giá trị cổ phiếu − dư nợ
    rtt_pct: float | None       # None khi không có dư nợ
    status: str | None
    power_marginable: int       # sức mua mã được cấp margin
    power_cash: int             # sức mua mã ngoài rổ (chỉ tiền khả dụng)


def margin_state(*, allowed: bool, cash: int, free: int, debt: int, holdings: Mapping[str, tuple[int, int]],
                 price_of: Callable[[str], float | None], cfg: PaperConfig) -> MarginState:
    """`holdings`: mã -> (khối lượng, giá vốn còn lại); thiếu giá thì tính theo giá vốn như thẻ Giá trị cổ phiếu."""
    stock = margin = 0
    for sym, (qty, cost) in holdings.items():
        if not qty:
            continue
        price = price_of(sym)
        value = round(qty * price * 1000) if price is not None else cost
        stock += value
        if marginable(sym, cfg):
            margin += value
    nav = cash + stock - debt
    if debt > 0:
        rtt: float | None = round(nav / margin * 100, 2) if margin > 0 else 0.0
    else:
        rtt = None
    pm = buy_power(free, cfg, symbol_marginable=True) if allowed else max(0, free)
    return MarginState(allowed, debt, margin, stock, nav, rtt, status_of(rtt, cfg), pm, max(0, free))
