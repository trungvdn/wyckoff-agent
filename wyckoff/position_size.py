"""Tính khối lượng theo mức lỗ chịu được cho Kế hoạch của bạn ở trang Phương pháp Wyckoff (docs/wyckoff-reading.md#kế-hoạch-của-bạn).

Tiền là số nguyên đồng, khối lượng làm tròn xuống lô 100 (.claude/rules/money.md). Chỉ tính rồi trả về, không lưu, không
ghi log: vốn của người dùng là dữ liệu riêng.
"""
from __future__ import annotations

from typing import Any

from wyckoff.paper.rules import LOT, pct_of, price_band, ratio_pct, to_vnd


def position_size(entry_k: float, stop_k: float, capital_vnd: int, risk_pct: float, *, exchange: str,
                  fee_pct: float, sell_tax_pct: float) -> dict[str, Any]:
    """Khối lượng tối đa để lỗ khi bán ở `stop_k` (gồm phí hai chiều, thuế bán) không quá `risk_pct`% vốn, và không vượt
    vốn. `floor_loss_vnd`: lỗ nếu giá giảm sàn hai phiên liền trước khi cổ phiếu về (T+2)."""
    entry, stop = to_vnd(entry_k), to_vnd(stop_k)

    def loss(qty: int, exit_vnd: int) -> int:
        buy, sell = entry * qty, exit_vnd * qty
        return buy + pct_of(buy, fee_pct) - (sell - pct_of(sell, fee_pct) - pct_of(sell, sell_tax_pct))

    def fits(lots: int) -> bool:
        qty = lots * LOT
        return loss(qty, stop) <= budget and entry * qty + pct_of(entry * qty, fee_pct) <= capital_vnd

    budget = pct_of(capital_vnd, risk_pct)
    lo, hi = 0, capital_vnd // (entry * LOT)
    while lo < hi:                                   # lỗ và tiền mua đều tăng theo số lô
        mid = (lo + hi + 1) // 2
        lo, hi = (mid, hi) if fits(mid) else (lo, mid - 1)
    qty = lo * LOT
    floor2 = price_band(price_band(entry_k, exchange)[0], exchange)[0]
    out = {"quantity": qty, "value_vnd": entry * qty, "loss_vnd": loss(qty, stop) if qty else 0, "floor_price": floor2,
           "floor_loss_vnd": loss(qty, to_vnd(floor2)) if qty else 0, "budget_vnd": budget, "fee_pct": fee_pct, "sell_tax_pct": sell_tax_pct}
    return {**out, "value_pct": ratio_pct(out["value_vnd"], capital_vnd), "floor_loss_pct": ratio_pct(out["floor_loss_vnd"], capital_vnd)}
