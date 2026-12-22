"""Lý do vào lệnh của Đầu tư giả lập (#85, docs/paper-trading.md#lý-do-vào-lệnh).

Người dùng tự chọn một nhãn khi đặt lệnh (không bắt buộc). Tab Lịch sử tổng hợp lãi lỗ đã chốt theo lý do của lệnh mua:
phần bán khớp vào lô mua cũ nhất trước (FIFO), có phí mua, phí bán, thuế bán. Tổng có thể lệch nhẹ so với lãi lỗ đã chốt
tính trên giá vốn bình quân (`PaperStore._balance`). Dữ liệu riêng của người dùng: không gửi LLM, không vào bảng giải.
Chỉ mô tả kết quả của chính người dùng, không xếp hạng hay gợi ý.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable

from wyckoff.paper.rules import ratio_pct

BUY_TAGS: dict[str, str] = {
    "wyckoff_support": "Mua theo hỗ trợ Wyckoff",
    "accumulate": "Mua tích sản",
    "practice": "Tập đặt lệnh",
    "experiment": "Mua thử nghiệm",
    "other": "Khác",
}
SELL_TAGS: dict[str, str] = {
    "take_profit": "Chốt lãi",
    "cut_loss": "Cắt lỗ",
    "rule": "Bán theo quy tắc",
    "practice": "Tập đặt lệnh",
    "other": "Khác",
}
NO_TAG = "none"
NO_TAG_LABEL = "Không ghi"
MIN_CLOSED = 5          # ít hơn số lệnh mua đã chốt này thì giao diện ghi "chưa đủ để kết luận"


def valid_tag(side: str, tag: str | None) -> bool:
    return tag is None or tag in (BUY_TAGS if side == "buy" else SELL_TAGS)


def tag_label(side: str, tag: str | None) -> str:
    return (BUY_TAGS if side == "buy" else SELL_TAGS).get(tag or "", NO_TAG_LABEL)


def tag_catalog() -> dict[str, list[dict[str, str]]]:
    """Danh sách nhãn cho form đặt lệnh, theo thứ tự hiển thị."""
    return {"buy": [{"id": k, "label": v} for k, v in BUY_TAGS.items()],
            "sell": [{"id": k, "label": v} for k, v in SELL_TAGS.items()]}


@dataclass
class _Lot:
    order_id: int
    quantity: int
    cost: float              # đồng, gồm phí mua, đã trừ tiền bù điều chỉnh quyền


@dataclass
class LotSale:
    """Phần của một lần bán khớp vào một lô mua."""
    fill: Any                # `FillRow` của lần bán
    quantity: int            # số cổ phiếu của lô này trong lần bán
    realized_vnd: float      # lãi lỗ của phần đó, sau phí và thuế


@dataclass
class ClosedLot:
    """Một lệnh mua đã bán (một phần hoặc hết) theo FIFO: lãi lỗ đã chốt, giá vốn phần đã bán (đồng)."""
    order_id: int
    symbol: str
    bought: str              # phiên khớp mua đầu tiên
    sold: str                # phiên bán cuối cùng chạm lô này
    realized_vnd: float = 0.0
    cost_vnd: float = 0.0
    parts: list[LotSale] = field(default_factory=list)   # các lần bán chạm lô, cũ trước

    @property
    def pct(self) -> float | None:
        return ratio_pct(self.realized_vnd, self.cost_vnd)


def closed_lots(fills: Iterable[Any], rights: Iterable[dict[str, Any]]) -> tuple[set[int], dict[int, ClosedLot]]:
    """Khớp FIFO lệnh bán vào lô mua cũ nhất (có phí mua, phí bán, thuế bán; tiền bù điều chỉnh quyền chia đều theo cổ
    phiếu vào các lô đang mở của mã). Trả (id mọi lệnh mua đã khớp, lô đã bán theo id lệnh mua)."""
    timeline: list[tuple[str, int, int, Any]] = [(f.session_date, 1, f.id, f) for f in fills]
    timeline += [(r["ex_day"], 0, i, r) for i, r in enumerate(rights)]
    lots: dict[str, list[_Lot]] = {}
    closed: dict[int, ClosedLot] = {}
    first_buy: dict[int, str] = {}
    bought: set[int] = set()
    for _, kind, _, item in sorted(timeline, key=lambda t: t[:3]):
        if kind == 0:
            open_lots = lots.get(item["symbol"], [])
            held = sum(lot.quantity for lot in open_lots)
            for lot in open_lots:
                lot.cost -= item["amount"] * lot.quantity / held
            continue
        f = item
        if f.side == "buy":
            bought.add(f.order_id)
            first_buy.setdefault(f.order_id, f.session_date)
            lots.setdefault(f.symbol, []).append(_Lot(f.order_id, f.quantity, float(f.value + f.fee)))
            continue
        net_per_share = (f.value - f.fee - f.tax) / f.quantity
        left, queue = f.quantity, lots.get(f.symbol, [])
        while left and queue:
            lot = queue[0]
            q = min(left, lot.quantity)
            cost = lot.cost * q / lot.quantity
            done = closed.setdefault(lot.order_id, ClosedLot(lot.order_id, f.symbol, first_buy[lot.order_id],
                                                             f.session_date))
            done.realized_vnd += net_per_share * q - cost
            done.cost_vnd += cost
            done.sold = f.session_date
            done.parts.append(LotSale(f, q, net_per_share * q - cost))
            lot.cost -= cost
            lot.quantity -= q
            left -= q
            if lot.quantity == 0:
                queue.pop(0)
    return bought, closed


def reason_stats(tags: dict[int, str | None], fills: Iterable[Any], rights: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """Lãi lỗ đã chốt theo lý do của lệnh mua.

    `tags`: id lệnh -> nhãn (None là không ghi); `fills`: `FillRow` theo thứ tự id; `rights`: dòng của
    `PaperStore.rights` (tiền bù chia đều theo cổ phiếu vào các lô đang mở của mã, như giá vốn trong `_balance`).
    Trả mỗi nhãn: số lệnh mua đã khớp, số lệnh đã bán (một phần hoặc hết), số lệnh có lãi, lãi lỗ đã chốt (đồng)."""
    bought, closed = closed_lots(fills, rights)
    realized = {oid: x.realized_vnd for oid, x in closed.items()}
    sold_cost = {oid: x.cost_vnd for oid, x in closed.items()}
    rows: dict[str, dict[str, Any]] = {}
    for oid in sorted(bought):
        tag = tags.get(oid) or NO_TAG
        tag = tag if tag in BUY_TAGS else NO_TAG
        row = rows.setdefault(tag, {"tag": tag, "label": BUY_TAGS.get(tag, NO_TAG_LABEL), "orders": 0, "closed": 0,
                                    "wins": 0, "realized_vnd": 0.0, "cost": 0.0})
        row["orders"] += 1
        if oid in realized:
            row["closed"] += 1
            row["wins"] += realized[oid] > 0
            row["realized_vnd"] += realized[oid]
            row["cost"] += sold_cost[oid]
    order = list(BUY_TAGS) + [NO_TAG]
    ranked = sorted(rows.values(), key=lambda r: order.index(r["tag"]))
    out = [{**{k: v for k, v in r.items() if k != "cost"}, "realized_vnd": round(r["realized_vnd"]),
            "realized_pct": ratio_pct(r["realized_vnd"], r["cost"])} for r in ranked]
    total = sum(r["realized_vnd"] for r in out if r["closed"])
    return {"rows": out, "realized_total": total, "realized_total_pct": ratio_pct(total, sum(r["cost"] for r in ranked)),
            "min_closed": MIN_CLOSED}
