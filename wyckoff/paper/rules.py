"""Kiểm tra lệnh giả lập trước khi nhận (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms).

Tiền tính bằng đồng (số nguyên), giá lệnh nhập theo nghìn đồng như phần còn lại của app. Mỗi dòng kiểm tra cùng dạng
`check_order` của #20 (`name`, `label`, `status` `ok` / `fail`, `detail`) để form lệnh dùng chung cách hiện.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from wyckoff.dnse_trading import LOT, to_vnd
from wyckoff.fmt import vn_board_price, vn_g
from wyckoff.indicators.ticks import tick_size
from wyckoff.paper.calendar import KINDS, kind_supported
from wyckoff.paper.settings import PaperConfig

# Biên độ dao động trong ngày so với giá tham chiếu (cùng `BANDS` của wyckoff/realtime.py)
BANDS_PCT = {"HOSE": 7, "HNX": 10, "UPCOM": 15}
SIDES = ("buy", "sell")


def pct_of(value_vnd: int, pct: float) -> int:
    """`pct`% của `value_vnd`, làm tròn tới đồng (nửa đồng làm tròn lên)."""
    return int((Decimal(value_vnd) * Decimal(str(pct)) / 100).quantize(Decimal(1), ROUND_HALF_UP))


def ratio_pct(num_vnd: float | None, base_vnd: float | None) -> float | None:
    """Tỷ lệ % lãi lỗ so với vốn bỏ ra, 2 chữ số thập phân; thiếu số hoặc vốn không dương thì None."""
    if num_vnd is None or not base_vnd or base_vnd <= 0:
        return None
    return round(num_vnd / base_vnd * 100, 2)


def _tick_vnd(price_vnd: float, exchange: str) -> int:
    return to_vnd(tick_size(price_vnd / 1000, exchange))


def price_band(ref_k: float, exchange: str) -> tuple[float, float]:
    """(sàn, trần) nghìn đồng từ giá tham chiếu: trần làm tròn xuống, sàn làm tròn lên theo bước giá của chính mức đó."""
    ex = exchange.upper()
    ref = to_vnd(ref_k)
    band = BANDS_PCT[ex]
    hi = ref * (100 + band) / 100
    lo = ref * (100 - band) / 100
    t_hi, t_lo = _tick_vnd(hi, ex), _tick_vnd(lo, ex)
    ceiling = int(hi // t_hi) * t_hi
    floor = -int(-lo // t_lo) * t_lo
    return floor / 1000, ceiling / 1000


def round_lot(qty: float) -> int:
    """Làm tròn xuống bội số của lô 100."""
    return max(0, int(qty // LOT) * LOT)


@dataclass(frozen=True)
class OrderCheck:
    checks: list[dict[str, str]]
    lock_vnd: int = 0        # tiền phong tỏa (lệnh mua), đồng
    lock_shares: int = 0     # cổ phiếu phong tỏa (lệnh bán)
    margin_vnd: int = 0      # phần vay Margin dự kiến của lệnh mua: phong tỏa vượt tiền khả dụng (tài khoản Tập luyện)

    @property
    def ok(self) -> bool:
        return all(c["status"] == "ok" for c in self.checks)


def _check(name: str, label: str, ok: bool, detail_ok: str, detail_fail: str) -> dict[str, str]:
    return {"name": name, "label": label, "status": "ok" if ok else "fail", "detail": detail_ok if ok else detail_fail}


def _vnd(x: int) -> str:
    return f"{x:,}".replace(",", ".") + " đ"


def buy_lock_vnd(kind: str, price_k: float | None, qty: int, ceiling_k: float, cfg: PaperConfig) -> int:
    """Tiền phong tỏa của lệnh mua: giá đặt (ATO, ATC lấy giá trần) × khối lượng + phí mua."""
    value = to_vnd(ceiling_k if kind != "LO" or price_k is None else price_k) * qty
    return value + pct_of(value, cfg.fee_pct)


def check_order(side: str, kind: str, price_k: float | None, qty: int, *, exchange: str, ref_k: float,
                cash_available_vnd: int, shares_available: int, open_orders: int, cfg: PaperConfig,
                margin_power_vnd: int | None = None) -> OrderCheck:
    """Kiểm tra lệnh trước khi nhận. `ref_k`: giá tham chiếu của phiên áp dụng (đóng cửa phiên trước, hoặc `secdef`).
    `cash_available_vnd`, `shares_available`: tiền khả dụng, cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa).
    `margin_power_vnd`: sức mua Margin của mã (`margin.buy_power`) khi tài khoản bật Margin; phần phong tỏa vượt tiền
    khả dụng là phần vay dự kiến (`OrderCheck.margin_vnd`)."""
    if side not in SIDES:
        raise ValueError(f"Chiều lệnh không hợp lệ: {side}")
    if kind not in KINDS:
        raise ValueError(f"Loại lệnh không hỗ trợ: {kind}")
    ex = exchange.upper()
    floor_k, ceiling_k = price_band(ref_k, ex)
    out = [_check("kind", "Loại lệnh", kind_supported(kind, ex), f"Lệnh {kind} sàn {ex}",
                  f"Sàn {ex} không có lệnh {kind}.")]
    out.append(_check("lot", "Lô 100", qty > 0 and qty % LOT == 0, f"{qty:,} cổ phiếu".replace(",", "."),
                      f"Khối lượng phải là bội số của {LOT} (lô lẻ chưa hỗ trợ)."))
    if kind == "LO":
        if price_k is None or price_k <= 0:
            out.append(_check("tick", "Bước giá", False, "", "Lệnh LO cần giá lớn hơn 0."))
            price_ok = False
        else:
            tick = to_vnd(tick_size(price_k, ex))
            tick_ok = to_vnd(price_k) % tick == 0
            out.append(_check("tick", "Bước giá", tick_ok, f"Sàn {ex}, bước {tick} đồng",
                              f"Sàn {ex}: giá phải là bội số của {tick} đồng."))
            band_ok = floor_k - 1e-9 <= price_k <= ceiling_k + 1e-9
            out.append(_check("band", "Trần, sàn", band_ok, f"Trong khoảng sàn {vn_board_price(floor_k)} – trần {vn_board_price(ceiling_k)}",
                              f"Giá ngoài khoảng sàn {vn_board_price(floor_k)} – trần {vn_board_price(ceiling_k)}."))
            price_ok = tick_ok and band_ok
    else:
        price_ok = True
    lock_vnd = lock_shares = margin_vnd = 0
    if side == "buy":
        lock_vnd = buy_lock_vnd(kind, price_k, qty, ceiling_k, cfg) if price_ok and qty > 0 else 0
        basis = "giá trần" if kind != "LO" else "giá đặt"
        detail = f"Phong tỏa {_vnd(lock_vnd)} ({basis} + phí {vn_g(cfg.fee_pct)}%)"
        if margin_power_vnd is None:
            out.append(_check("power", "Sức mua", lock_vnd <= cash_available_vnd, detail,
                              f"Cần {_vnd(lock_vnd)}, tiền khả dụng {_vnd(cash_available_vnd)}."))
        else:
            cash = max(0, cash_available_vnd)
            margin_vnd = max(0, lock_vnd - cash)
            power = max(cash, margin_power_vnd)
            out.append(_check("power", "Sức mua", lock_vnd <= power,
                              detail + (f", vay Margin dự kiến {_vnd(margin_vnd)}" if margin_vnd else ""),
                              f"Cần {_vnd(lock_vnd)}, sức mua gồm Margin {_vnd(power)}."))
    else:
        lock_shares = qty
        out.append(_check("power", "Cổ phiếu khả dụng", qty <= shares_available,
                          f"Khả dụng {shares_available:,} cổ phiếu".replace(",", "."),
                          f"Chỉ có {shares_available:,} cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa).".replace(",", ".")))
    out.append(_check("open", "Số lệnh chờ", open_orders < cfg.max_open_orders,
                      f"{open_orders}/{cfg.max_open_orders} lệnh chờ",
                      f"Đã có {cfg.max_open_orders} lệnh chờ, hủy bớt trước khi đặt thêm."))
    return OrderCheck(out, lock_vnd, lock_shares, margin_vnd)


def buy_cost_vnd(price_k: float, qty: int, cfg: PaperConfig) -> tuple[int, int]:
    """(giá trị khớp, phí) của một lần khớp mua."""
    value = to_vnd(price_k) * qty
    return value, pct_of(value, cfg.fee_pct)


def sell_proceeds_vnd(price_k: float, qty: int, cfg: PaperConfig) -> tuple[int, int, int]:
    """(giá trị khớp, phí, thuế) của một lần khớp bán; tiền về = giá trị − phí − thuế."""
    value = to_vnd(price_k) * qty
    return value, pct_of(value, cfg.fee_pct), pct_of(value, cfg.sell_tax_pct)
