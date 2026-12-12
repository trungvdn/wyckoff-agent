"""Danh sách VN30 cho cột trái trang Phương pháp Wyckoff (Wyckoff Workspace): 30 mã lấy từ lượt quét mới nhất.

Không phân tích lại: pha, giai đoạn, giá, % ngày, sự kiện gần nhất và vị trí trong range đọc từ `scan_rows` (wyckoff/scanner.py), nên cùng nguồn với trang Lọc
cổ phiếu. Mã đã có trong lượt quét mà chưa được xem phân tích hôm nay (`analysis_max`) thì bị khóa như ở Watchlist:
giữ giá và % ngày, bỏ pha, giai đoạn, sự kiện và vị trí trong range. Rổ là `VN30` của Đầu tư giả lập (wyckoff/paper/settings.py).
"""
from __future__ import annotations

from typing import Any

from wyckoff.paper.settings import VN30
from wyckoff.watchlist import last_event


def vn30_view(scan: dict[str, Any] | None, viewed: set[str] | None, symbols: tuple[str, ...] = VN30) -> dict[str, Any]:
    """View model cho `/api/watchlist/vn30`. `scan` là `ScanStore.scan()` (None khi chưa có lượt quét nào);
    `viewed` là các mã đã xem phân tích hôm nay, None khi gói không giới hạn `analysis_max`."""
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
            "range_pos": None if locked else r.get("range_pos"),
            "locked": locked,
        })
    return {"rows": rows, "count": len(rows), "as_of": scan["as_of"] if scan else None}
