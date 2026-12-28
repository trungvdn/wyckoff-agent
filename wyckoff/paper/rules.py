"""Kiểm tra lệnh giả lập trước khi nhận (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms).

Tiền tính bằng đồng (số nguyên), giá lệnh nhập theo nghìn đồng như phần còn lại của app. Mỗi dòng kiểm tra cùng dạng
`check_order` của #20 (`name`, `label`, `status` `ok` / `fail`, `detail`) để form lệnh dùng chung cách hiện.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Iterable

from wyckoff.dnse_trading import LOT, to_vnd
from wyckoff.fmt import vn_board_price, vn_g
from wyckoff.indicators.ticks import round_to_tick, tick_size
from wyckoff.paper.calendar import KINDS, continuous_hours, in_continuous, kind_supported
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


def market_limit(side: str, last_k: float, exchange: str, *, floor_k: float, ceiling_k: float) -> float:
    """Giá của lệnh LO mà phần chưa khớp của lệnh thị trường MTL chuyển thành: giá khớp gần nhất cộng (mua) hoặc trừ
    (bán) một bước giá, không vượt trần, sàn.

    >>> market_limit("buy", 27.0, "HOSE", floor_k=25.2, ceiling_k=28.95), market_limit("sell", 50.0, "HOSE", floor_k=46.5, ceiling_k=53.5)
    (27.05, 49.95)
    >>> market_limit("buy", 28.95, "HOSE", floor_k=25.2, ceiling_k=28.95)
    28.95
    """
    if side == "buy":
        return min(ceiling_k, round_to_tick(last_k + 0.001, exchange, "up"))
    return max(floor_k, round_to_tick(last_k, exchange, "below"))


def market_hours_text(exchange: str) -> str:
    """'9:15–11:30 và 13:00–14:30': giờ nhận lệnh MTL của sàn, cho câu báo trên form."""
    spans = continuous_hours(exchange)
    return " và ".join(f"{a.hour}:{a.minute:02d}–{b.hour}:{b.minute:02d}" for a, b in spans) if spans else ""


def market_order_issue(now: datetime, exchange: str, holidays: Iterable[date] = ()) -> str | None:
    """Vì sao lúc `now` sàn chưa nhận lệnh MTL; None là nhận được. Lệnh MTL không giữ lại cho phiên sau."""
    if in_continuous(now, exchange, holidays):
        return None
    return (f"{exchange.upper()} chỉ nhận lệnh MTL lúc {market_hours_text(exchange)}. "
            "Đặt lại trong giờ này hoặc chọn LO.")


def round_lot(qty: float) -> int:
    """Làm tròn xuống bội số của lô 100."""
    return max(0, int(qty // LOT) * LOT)


@dataclass(frozen=True)
class OrderCheck:
    checks: list[dict[str, str]]
    lock_vnd: int = 0        # tiền phong tỏa (lệnh mua), đồng
    lock_shares: int = 0     # cổ phiếu phong tỏa (lệnh bán)
    margin_vnd: int = 0      # phần vay Margin của lệnh mua: tỷ lệ vay × giá trị lệnh (tài khoản Tập luyện)

    @property
    def ok(self) -> bool:
        return all(c["status"] == "ok" for c in self.checks)


def _check(name: str, label: str, ok: bool, detail_ok: str, detail_fail: str) -> dict[str, str]:
    return {"name": name, "label": label, "status": "ok" if ok else "fail", "detail": detail_ok if ok else detail_fail}


def _vnd(x: int) -> str:
    return f"{x:,}".replace(",", ".") + " đ"


def buy_lock_vnd(kind: str, price_k: float | None, qty: int, ceiling_k: float, cfg: PaperConfig, *,
                 margin_pct: float = 0) -> int:
    """Tiền mặt phong tỏa của lệnh mua: giá đặt (MTL, ATO, ATC lấy giá trần) × khối lượng + phí mua. Lệnh dùng Margin
    (`margin_pct` > 0) chỉ phong tỏa vốn tự có: giá trị trừ phần vay (`borrow_vnd`) + phí.
    Ví dụ: 40.000.000 đ, Margin 50%, phí 0,15% -> 20.000.000 + 60.000 = 20.060.000 đ."""
    value = to_vnd(ceiling_k if kind != "LO" or price_k is None else price_k) * qty
    return value - borrow_vnd(value, margin_pct) + pct_of(value, cfg.fee_pct)


def borrow_vnd(value_vnd: int, margin_pct: float) -> int:
    """Phần vay Margin của một giá trị mua: `margin_pct`% giá trị, làm tròn tới đồng; 0 khi không dùng Margin."""
    return pct_of(value_vnd, margin_pct) if margin_pct > 0 else 0


def check_order(side: str, kind: str, price_k: float | None, qty: int, *, exchange: str, ref_k: float,
                cash_available_vnd: int, shares_available: int, open_orders: int, cfg: PaperConfig,
                margin_pct: float = 0, matched: int = 0) -> OrderCheck:
    """Kiểm tra lệnh trước khi nhận. `ref_k`: giá tham chiếu của phiên áp dụng (đóng cửa phiên trước, hoặc `secdef`).
    `cash_available_vnd`, `shares_available`: tiền khả dụng, cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa).
    `margin_pct`: tỷ lệ vay của lệnh mua dùng Margin (0 là 100% tiền mặt); tiền mặt chỉ phải trả phần còn lại cộng phí,
    phần vay là `OrderCheck.margin_vnd`. `matched`: khi sửa lệnh, `qty` là tổng muốn có và `matched` là phần đã khớp; tiền,
    cổ phiếu cần có chỉ tính phần còn lại."""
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
    left = max(0, qty - matched)
    if side == "buy":
        lock_vnd = buy_lock_vnd(kind, price_k, left, ceiling_k, cfg, margin_pct=margin_pct) if price_ok and left > 0 else 0
        basis = "giá trần" if kind != "LO" else "giá đặt"
        detail = f"Phong tỏa {_vnd(lock_vnd)} ({basis} + phí {vn_g(cfg.fee_pct)}%)"
        if margin_pct <= 0:
            out.append(_check("power", "Sức mua", lock_vnd <= cash_available_vnd, detail,
                              f"Cần {_vnd(lock_vnd)}, tiền khả dụng {_vnd(cash_available_vnd)}."))
        else:
            value = to_vnd(ceiling_k if kind != "LO" or price_k is None else price_k) * left if price_ok else 0
            margin_vnd = borrow_vnd(value, margin_pct)
            out.append(_check("power", "Sức mua Margin", lock_vnd <= cash_available_vnd,
                              f"Tiền mặt {_vnd(lock_vnd)} ({vn_g(100 - margin_pct)}% + phí), vay Margin {_vnd(margin_vnd)}",
                              f"Cần tiền mặt {_vnd(lock_vnd)} ({vn_g(100 - margin_pct)}% + phí), "
                              f"tiền khả dụng {_vnd(cash_available_vnd)}."))
    else:
        lock_shares = left
        have = f"{shares_available:,}".replace(",", ".")      # chỉ đổi dấu trong con số, không đổi dấu phẩy của câu
        out.append(_check("power", "Cổ phiếu khả dụng", left <= shares_available,
                          f"Khả dụng {have} cổ phiếu",
                          f"Chỉ có {have} cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa)."))
    out.append(_check("open", "Số lệnh chờ", open_orders < cfg.max_open_orders,
                      f"{open_orders}/{cfg.max_open_orders} lệnh chờ",
                      f"Đã có {cfg.max_open_orders} lệnh chờ, hủy bớt trước khi đặt thêm."))
    return OrderCheck(out, lock_vnd, lock_shares, margin_vnd)


def weight_check(after_vnd: int, nav_vnd: int, max_pct: float, *, at_ceiling: bool = False) -> dict[str, str]:
    """Giới hạn tỷ trọng một mã của giải (#102, `max_symbol_weight` của #86): giá trị mã sau lệnh mua (đang giữ, lệnh mua
    chờ và lệnh này) không vượt `max_pct`% tổng tài sản. `nav_vnd`: tiền mặt + giá trị cổ phiếu − dư nợ. `at_ceiling`:
    giá trị đã tính theo giá trần (lệnh MTL), nói rõ trong chi tiết."""
    basis = ", tính theo giá trần" if at_ceiling else ""
    limit = pct_of(max(0, nav_vnd), max_pct)
    after_pct = round(after_vnd / nav_vnd * 100, 2) if nav_vnd > 0 else 100.0
    return _check("weight", "Tỷ trọng một mã", after_vnd <= limit,
                  f"Sau lệnh {vn_g(after_pct)}% tổng tài sản{basis}, giải giới hạn {vn_g(max_pct)}%",
                  f"Sau lệnh mã này chiếm {vn_g(after_pct)}% tổng tài sản{basis}, giải giới hạn {vn_g(max_pct)}% "
                  f"(tối đa {_vnd(limit)}).")


def buy_cost_vnd(price_k: float, qty: int, cfg: PaperConfig) -> tuple[int, int]:
    """(giá trị khớp, phí) của một lần khớp mua."""
    value = to_vnd(price_k) * qty
    return value, pct_of(value, cfg.fee_pct)


def sell_proceeds_vnd(price_k: float, qty: int, cfg: PaperConfig) -> tuple[int, int, int]:
    """(giá trị khớp, phí, thuế) của một lần khớp bán; tiền về = giá trị − phí − thuế."""
    value = to_vnd(price_k) * qty
    return value, pct_of(value, cfg.fee_pct), pct_of(value, cfg.sell_tax_pct)
