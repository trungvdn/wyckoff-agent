"""Toàn cảnh Wyckoff (docs/wyckoff-overview.md): vị trí từng mã trong chu kỳ và các mã đổi trạng thái.

Đọc từ lượt quét đã lưu (wyckoff/scanner.py), không phân tích lại. Lớp chỉ ghi nhận: xếp theo giai đoạn và pha engine đã
ghi, thứ tự trong một vùng là thanh khoản, không phải thứ hạng. Đổi trạng thái chỉ tính khi hai lượt quét chạy cùng bộ quy
tắc (`engine`): sửa engine làm nhiều mã đổi nhãn dù giá không đổi.
"""
from __future__ import annotations

from typing import Any, Callable

import pandas as pd

from wyckoff.fmt import vn_ts

LIQUID_BN = 10.0           # tỷ đồng mỗi phiên, trung bình 20 phiên: phạm vi mặc định của bản đồ
SMA, RETURN_BARS = 200, 60

# (mã vùng, tên, giải thích, phía): theo thứ tự trên đường chu kỳ
ZONES: tuple[tuple[str, str, str, int], ...] = (
    ("acc", "Accumulation", "Chưa rõ pha", 1),
    ("acc_b", "Pha B", "Xây nguyên nhân", 1),
    ("acc_c", "Pha C", "Kiểm tra cung", 1),
    ("acc_d", "Pha D", "Cầu lộ rõ", 1),
    ("acc_e", "Pha E", "Vừa rời nền", 1),
    ("reacc", "Re-accumulation", "Nghỉ giữa đà tăng", 1),
    ("markup", "Markup", "Đang theo đà", 1),
    ("dist", "Distribution", "Cung ở vùng đỉnh", -1),
    ("markdown", "Markdown", "Chờ xác nhận", -1),
    ("redist", "Re-distribution", "Nghỉ giữa đà giảm", -1),
    ("markdown_ok", "Markdown", "Đã xác nhận", -1),
    ("unclear", "Chưa phân định", "Đi ngang, chưa rõ phía nào", 0),
)
DOWN, BASING = ("markdown", "redist", "markdown_ok"), ("acc", "acc_b", "acc_c", "acc_d")   # pha E đã rời nền


def zone_of(row: dict[str, Any]) -> str:
    group, phase = row["stage_group"], row.get("phase")
    if group in ("Accumulation", "Re-accumulation") and phase == "E":
        return "acc_e"
    if group == "Accumulation":
        return f"acc_{phase.lower()}" if phase in ("B", "C", "D") else "acc"
    if group == "Markdown":
        return "markdown_ok" if row.get("stage_status") == "confirmed" else "markdown"
    return {"Re-accumulation": "reacc", "Markup": "markup", "Distribution": "dist", "Re-distribution": "redist"}.get(group, "unclear")


def state_text(row: dict[str, Any]) -> str:
    """Giai đoạn kèm pha, viết gọn cho danh sách đổi trạng thái."""
    stage, phase = row["stage"].replace("(", "").replace(")", ""), row.get("phase")
    return f"{stage}, pha {phase}" if phase in ("A", "B", "C", "D", "E") else stage


def _state(row: dict[str, Any]) -> tuple[str, str | None]:
    return zone_of(row), row.get("phase") if row.get("phase") in ("A", "B", "C", "D", "E") else None


DayState = Callable[[str, float | None, float | None, str | None], str | None]


def _no_state(symbol: str, close: float | None, pct: float | None, day: str | None) -> str | None:
    return None


def _changes(scan: dict[str, Any], prev: dict[str, Any] | None, state_of: DayState) -> tuple[list[dict[str, Any]], str | None]:
    """(mã đổi vùng hoặc pha, lý do không so sánh được). Mã không có phiên mới ở lượt này thì bỏ qua."""
    if prev is None:
        return [], "Mới có một lượt quét, chưa có lượt trước để so sánh."
    if not scan.get("engine") or scan["engine"] != prev.get("engine"):
        return [], f"Quy tắc đọc biểu đồ vừa được cập nhật sau lượt quét {vn_ts(pd.Timestamp(prev["as_of"]))}, nên chưa so sánh được. Danh sách có lại từ lượt quét kế tiếp."
    before = {r["symbol"]: r for r in prev["rows"]}
    out = []
    for r in scan["rows"]:
        old = before.get(r["symbol"])
        if old is None or r["as_of"] != scan["as_of"] or _state(old) == _state(r):
            continue
        out.append({"symbol": r["symbol"], "from": state_text(old), "to": state_text(r), "zone": zone_of(r), "day_pct": r["day_pct"],
                    "day_state": state_of(r["symbol"], r["close"], r["day_pct"], r["as_of"]), "value20": r["value20"]})
    return sorted(out, key=lambda x: -x["value20"]), None


def index_view(bars: pd.DataFrame | None, as_of: str) -> dict[str, Any] | None:
    """VN-Index tới phiên của lượt quét: so với trung bình 200 phiên và 60 phiên trước. Thiếu dữ liệu -> None."""
    if bars is None:
        return None
    c = bars["close"].loc[:as_of].dropna()
    if len(c) < SMA:
        return None
    last = float(c.iloc[-1])
    return {"as_of": c.index[-1].date().isoformat(), "close": round(last, 2),
            "sma_pct": round((last / float(c.iloc[-SMA:].mean()) - 1) * 100, 1),
            "ret_pct": round((last / float(c.iloc[-1 - RETURN_BARS]) - 1) * 100, 1)}


def overview(scan: dict[str, Any] | None, prev: dict[str, Any] | None, index: dict[str, Any] | None,
             viewed: set[str] | None, name_of: Callable[[str], str | None], state_of: DayState = _no_state) -> dict[str, Any]:
    """`viewed`: các mã đã xem phân tích hôm nay của hạng có `analysis_max`, None khi không giới hạn. Hạng có giới hạn chỉ
    nhận số mã từng vùng và tên các mã đã xem; tên mã khác, danh sách đổi trạng thái không gửi đi.
    `state_of(mã, giá, %, ngày)`: trần, sàn của phiên để giao diện tô màu."""
    if scan is None:
        return {"as_of": None, "locked": viewed is not None, "liquid_bn": LIQUID_BN, "zones": [], "totals": None, "rows": [],
                "index": None, "changes": None}
    placed = [(r, zone_of(r)) for r in scan["rows"]]
    count = lambda ids, liquid: sum(z in ids and (not liquid or r["value20"] >= LIQUID_BN) for r, z in placed)   # noqa: E731
    everything = tuple(z[0] for z in ZONES)
    total = lambda ids: {"liquid": count(ids, True), "all": count(ids, False)}   # noqa: E731
    changes, reason = _changes(scan, prev, state_of)
    changed = {"liquid": sum(c["value20"] >= LIQUID_BN for c in changes), "all": len(changes)}
    rows = [{"symbol": r["symbol"], "name": name_of(r["symbol"]), "zone": z, "stage": state_text(r), "as_of": r["as_of"], "stale": r["as_of"] != scan["as_of"],
             "close": r["close"], "day_pct": r["day_pct"], "day_state": state_of(r["symbol"], r["close"], r["day_pct"], r["as_of"]),
             "value20": r["value20"], "rs60": r.get("rs60"),
             "confirm_pct": r.get("confirm_pct"), "invalidate_pct": r.get("invalidate_pct")}
            for r, z in sorted(placed, key=lambda x: -x[0]["value20"]) if viewed is None or r["symbol"] in viewed]
    return {
        "as_of": scan["as_of"], "locked": viewed is not None, "liquid_bn": LIQUID_BN,
        "zones": [{"id": i, "name": n, "hint": h, "side": s, "count": total((i,))} for i, n, h, s in ZONES],
        "totals": {"scanned": total(everything), "down": total(DOWN), "basing": total(BASING)},
        "rows": rows, "index": index,
        "changes": {"since": prev["as_of"] if prev else None, "reason": reason, "count": changed, "rows": [] if viewed is not None else changes},
    }
