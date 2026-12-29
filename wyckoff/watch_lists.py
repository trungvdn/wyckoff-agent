"""Các danh sách mã ở cột trái trang Phương pháp Wyckoff (docs/watchlist.md#các-danh-sách-ở-cột-trái): VN30, Nắm giữ, Nắm giữ giả
lập, danh mục tự tạo ở Bảng giá, từng ngành. Danh sách **Theo dõi** có route riêng (`/api/watchlist`).

Không phân tích lại: pha, giai đoạn, giá, % ngày và sự kiện gần nhất đọc từ lượt quét mới nhất (`scan_rows`, wyckoff/scanner.py), nên
cùng nguồn với trang Lọc cổ phiếu. Mã đã có trong lượt quét mà chưa được xem phân tích hôm nay (`analysis_max`) thì bị khóa như ở
Theo dõi: giữ giá và % ngày, bỏ pha, giai đoạn, sự kiện. Chỉ trả mã và số liệu thị trường, không có số lượng hay giá vốn.
"""
from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from wyckoff.market_breadth import Sector
from wyckoff.paper.lists import PaperList
from wyckoff.paper.settings import VN30
from wyckoff.watchlist import last_event

WATCH, INDEX30, HELD, PAPER = "watch", "vn30", "held", "paper"
MINE_PREFIX, SECTOR_PREFIX = "my-", "sector-"


@dataclass(frozen=True)
class ListItems:
    """Mã của từng nguồn, thuộc người đang đăng nhập."""

    watch: Sequence[str] = ()
    held: Sequence[str] | None = ()      # None: hạng không có Danh mục, danh sách này không tồn tại
    paper: Sequence[str] = ()
    mine: Sequence[PaperList] = ()
    sectors: Sequence[Sector] = field(default=())

    def symbols(self, list_id: str) -> tuple[str, ...] | None:
        """Mã của một danh sách theo id của `list_groups`; None khi không có danh sách đó."""
        fixed = {WATCH: self.watch, INDEX30: VN30, HELD: self.held, PAPER: self.paper}
        named = {f"{MINE_PREFIX}{x.id}": x.symbols for x in self.mine} | {f"{SECTOR_PREFIX}{x.id}": x.symbols for x in self.sectors}
        found = fixed.get(list_id, named.get(list_id))
        return None if found is None else tuple(dict.fromkeys(found))     # nhiều lần mua một mã chỉ hiện một dòng


def list_groups(mine: Sequence[PaperList], sectors: Sequence[Sector], *, held: bool = True) -> list[dict[str, Any]]:
    """Nhóm lựa chọn cho ô chọn danh sách; nhóm trống thì bỏ. `held`: tài khoản dùng được Danh mục."""
    named = [(None, [(WATCH, "Theo dõi"), (INDEX30, "VN30"), *([(HELD, "Nắm giữ")] if held else []), (PAPER, "Nắm giữ giả lập")]),
             ("Danh mục tự tạo", [(f"{MINE_PREFIX}{x.id}", x.name) for x in mine]),
             ("Ngành", [(f"{SECTOR_PREFIX}{x.id}", x.label) for x in sectors])]
    return [{"label": label, "lists": [{"id": lid, "label": name} for lid, name in lists]}
            for label, lists in named if lists]


def list_view(scan: dict[str, Any] | None, viewed: set[str] | None, symbols: Sequence[str]) -> dict[str, Any]:
    """View model cho `/api/watchlist/lists/{id}`. `scan` là `ScanStore.scan()` (None khi chưa có lượt quét nào); `viewed` là các
    mã được xem phân tích (đã xem hôm nay, DEMO, chỉ số), None khi không giới hạn; mã khác bị khóa."""
    by_symbol = {r["symbol"]: r for r in (scan or {}).get("rows", [])}
    rows: list[dict[str, Any]] = []
    for sym in symbols:
        r = by_symbol.get(sym)
        if r is None:
            reason = "Chưa có trong lượt quét gần nhất" if scan else "Chưa có lượt quét nào"
            rows.append({"symbol": sym, "as_of": None, "error": reason, "stage": None, "phase": None})
            continue
        locked = viewed is not None and sym not in viewed
        rows.append({
            "symbol": sym, "as_of": r["as_of"], "error": None,
            "price": r["close"], "day_pct": r["day_pct"],
            "stage": None if locked else r["stage"], "phase": None if locked else r["phase_title"],
            "last_event": None if locked else last_event(r.get("events") or []),
            "locked": locked,
        })
    return {"rows": rows, "count": len(rows), "as_of": scan["as_of"] if scan else None}
