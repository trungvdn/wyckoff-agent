"""Bộ lọc của trang Lọc cổ phiếu, bản chạy ở server (docs/screener.md#báo-ở-chuông).

Trang lọc ngay trong trình duyệt bằng `web/lib/screener.ts`; job sau lượt quét (`wyckoff/filter_alerts.py`) cần cùng kết quả để biết
mã nào mới khớp. File này chép `normalizeFilters`, `needsRules`, `matches` của file đó. Hai bản đối chiếu bằng dữ liệu chung
`web/lib/fixtures/screener-filters.json` (`tests/test_scan_filter.py`, `web/lib/screenerFilters.test.mjs`): sửa một bên mà quên bên
kia thì test đỏ. Không đặt trong `scanner.py` vì sửa file đó là đổi `engine_id`.
"""
from __future__ import annotations

import math
from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass
from typing import Any

EVENT_WITHIN = 10
EVENT_MAX = 60                  # lượt quét chỉ giữ sự kiện trong 60 phiên gần nhất
EVENTS = ("PS", "SC", "SC failed", "AR", "ST", "Spring", "Test", "SOS nội bộ", "SOS", "LPS",
          "PSY", "BC", "AR(d)", "ST(d)", "UT", "UTAD", "SOW nội bộ", "SOW", "LPSY")
RANGES = ("phase_age", "confirm_pct", "invalidate_gap", "range_pos", "rs20", "rs60", "day_pct", "ret20", "ret60", "sma_fast_pct",
          "sma_slow_pct", "high52_pct", "value20", "vol_ratio", "turnover_pct", "cap", "close", "ltsr_score", "ltsr_ago")
# Giá trị chọn được của từng điều kiện dạng danh sách; rỗng (ngành) thì nhận mọi chữ
SETS: dict[str, tuple[str, ...]] = {
    "stage_group": ("Accumulation", "Re-accumulation", "Markup", "Distribution", "Re-distribution", "Markdown", "unclear"),
    "stage_status": ("confirmed", "developing", "potential"),
    "phase": ("A", "B", "C", "D", "E", "invalid"),
    "confidence_rank": ("1", "2", "3"),
    "exchange": ("HOSE", "HNX", "UPCOM"),
    "sector": (),
    "ltsr_state": ("CONTRACTION", "LOW_VOLUME_TEST", "SELL_OFF", "REJECTION", "RETEST", "CONFIRMED", "FAILED"),
}
FLAGS = ("watched", "not_held")
# Điều kiện dựa vào nhận định Wyckoff: hai phiên quét bằng hai bộ quy tắc khác nhau thì không so được
# Mẫu hình LTSR (wyckoff/ltsr) có thêm bộ ngưỡng riêng: hai lượt quét còn phải cùng `ltsr.v`
LTSR_FIELDS = frozenset({"ltsr_state", "ltsr_score", "ltsr_ago"})
RULE_FIELDS = LTSR_FIELDS | frozenset({"stage_group", "stage_status", "phase", "confidence_rank", "phase_age", "confirm_pct", "invalidate_gap", "range_pos", "event"})

Cond = dict[str, Any]


@dataclass(frozen=True)
class FilterContext:
    """Danh sách của người dùng mà hai điều kiện "Của bạn" cần."""
    watched: Collection[str] = frozenset()
    held: Collection[str] = frozenset()


def _number(x: Any) -> float | None:
    return x if isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) else None


def _pos_int(x: Any, default: int, most: int = 10_000) -> int:
    n = _number(x)
    return min(int(n), most) if n is not None and n == int(n) and n > 0 else default


def _text(x: Any) -> str | None:
    if isinstance(x, str):
        return x
    n = _number(x)
    return None if n is None else str(int(n)) if n == int(n) else str(n)


def _strings(xs: Any) -> list[str]:
    return list(dict.fromkeys(t for x in xs if (t := _text(x)) is not None)) if isinstance(xs, list) else []


def _read_cond(raw: Any) -> Cond | None:
    c = raw if isinstance(raw, dict) else {}
    cid = c.get("id")
    if not isinstance(cid, str):
        return None
    if cid in RANGES:
        return {"id": cid, "min": _number(c.get("min")), "max": _number(c.get("max"))}
    if cid == "event":
        return {"id": cid, "in": [x for x in _strings(c.get("in")) if x in EVENTS], "within": _pos_int(c.get("within"), EVENT_WITHIN, EVENT_MAX),
                "confirmed": c.get("confirmed") is True}
    if cid in FLAGS:
        return {"id": cid}
    if cid in SETS:
        return {"id": cid, "in": [x for x in _strings(c.get("in")) if not SETS[cid] or x in SETS[cid]]}
    return None


def _from_legacy(f: Mapping[str, Any]) -> list[Cond]:
    """Bộ lọc lưu trước tháng 12/2026: mỗi nhóm một trường, điều kiện số chỉ có một phía."""
    out: list[Cond] = []
    nums = f.get("num") if isinstance(f.get("num"), dict) else {}

    def add_range(key: str) -> None:
        c = nums.get(key) if isinstance(nums.get(key), dict) else {}
        value, op = _number(c.get("value")), c.get("op")
        if value is not None and op in (">=", "<="):
            out.append({"id": key, "min": value if op == ">=" else None, "max": value if op == "<=" else None})

    def add_set(key: str, values: Any) -> None:
        c = _read_cond({"id": key, "in": values})
        if c and c["in"]:
            out.append(c)

    add_range("value20")
    add_set("stage_group", f.get("stages"))
    add_set("stage_status", f.get("statuses"))
    add_set("phase", f.get("phases"))
    if (least := _number(f.get("minConfidence")) or 0) > 0:
        add_set("confidence_rank", [x for x in SETS["confidence_rank"] if int(x) >= least])
    if isinstance(event := f.get("event"), str) and (event == "*" or event in EVENTS):
        out.append({"id": "event", "in": [] if event == "*" else [event], "within": _pos_int(f.get("eventWithin"), EVENT_WITHIN, EVENT_MAX), "confirmed": False})
    if f.get("phaseChangedWithin") is not None:
        out.append({"id": "phase_age", "min": None, "max": _pos_int(f["phaseChangedWithin"], 5)})
    for key in ("confirm_pct", "invalidate_gap", "sma_fast_pct", "rs60", "close", "vol_ratio"):
        add_range(key)
    if f.get("excludeHeld"):
        out.append({"id": "not_held"})
    return out


def normalize(raw: Any) -> list[Cond]:
    """Bộ lọc đã lưu, kiểu mới hoặc cũ -> danh sách điều kiện hợp lệ, mỗi loại một lần (`normalizeFilters`)."""
    f = raw if isinstance(raw, dict) else {}
    conds = [_read_cond(c) for c in f["conds"]] if isinstance(f.get("conds"), list) else _from_legacy(f)
    out: dict[str, Cond] = {}
    for c in conds:
        if c is not None:
            out.setdefault(c["id"], c)
    return list(out.values())


def is_active(c: Cond) -> bool:
    """Điều kiện chưa chọn gì thì chưa loại mã nào."""
    if c["id"] in RANGES:
        return c["min"] is not None or c["max"] is not None
    return bool(c["in"]) if c["id"] in SETS else True


def needs_rules(conds: Iterable[Cond]) -> bool:
    return any(is_active(c) and c["id"] in RULE_FIELDS for c in conds)


def needs_ltsr(conds: Iterable[Cond]) -> bool:
    return any(is_active(c) and c["id"] in LTSR_FIELDS for c in conds)


def ltsr_version(rows: Iterable[Mapping[str, Any]]) -> str | None:
    """Bộ ngưỡng LTSR của một lượt quét; None: lượt quét chưa có mẫu hình này, hoặc lẫn nhiều bộ."""
    found = {v for r in rows if (v := (r.get("ltsr") or {}).get("v"))}
    return found.pop() if len(found) == 1 else None


def passes(row: Mapping[str, Any], c: Cond, ctx: FilterContext) -> bool:
    cid = c["id"]
    if not is_active(c):
        return True
    if cid in RANGES:
        x = row.get("invalidate_pct" if cid == "invalidate_gap" else cid)
        if x is None:
            return False
        x = -x if cid == "invalidate_gap" else x
        return (c["min"] is None or x >= c["min"]) and (c["max"] is None or x <= c["max"])
    if cid in SETS:
        x = row.get(cid)
        return x is not None and str(x) in c["in"]
    if cid == "event":
        return any(e["ago"] <= c["within"] and (not c["confirmed"] or e["status"] == "confirmed") and (not c["in"] or e["kind"] in c["in"])
                   for e in row.get("events") or [])
    return row["symbol"] in ctx.watched if cid == "watched" else row["symbol"] not in ctx.held


def matches(row: Mapping[str, Any], conds: Iterable[Cond], ctx: FilterContext = FilterContext()) -> bool:
    return all(passes(row, c, ctx) for c in conds)
