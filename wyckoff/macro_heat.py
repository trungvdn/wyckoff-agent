"""Bản đồ nhiệt của tab Chỉ số, trang Vĩ mô 2.0 (#83, docs/macro.md#bản-đồ-nhiệt), dùng chung cho Việt Nam và Thế giới.

Mỗi hàng một chỉ số, mỗi ô một kỳ. Màu so chỉ số với chính nó, chỉ dùng số tới kỳ của ô:

- **Mức cao thấp** (`level`): bách phân vị của kỳ đó trong 60 tháng tính tới kỳ đó, cần ít nhất 12 kỳ.
- **Mức thay đổi** (`move`): thay đổi so với kỳ liền trước chia cho độ lệch chuẩn các thay đổi của 60 tháng trước đó.

Cả hai xếp thành bảy bậc -3..3. Cao hay thấp không có nghĩa tốt hay xấu.
"""
from __future__ import annotations

from statistics import pstdev
from typing import Any

from wyckoff.macro import MacroStore, period_end
from wyckoff.macro_insights import _outdated
from wyckoff.macro_lab import GROUPS, short
from wyckoff.macro_view import INDICATORS, _months_apart, _rows, _shift, card, change, periodic

MONTHS = 60         # số tháng trên bản đồ, cũng là cửa sổ để xếp mức
MIN_PERIODS = 12    # ít kỳ hơn thì chưa xếp
HIGH = 2            # từ bậc này là vùng cao (từ 80% trở lên), đối xứng là vùng thấp


def level_of(below_pct: float) -> int:
    """Bậc của bách phân vị 0-100.

    >>> [level_of(p) for p in (0, 10, 15, 30, 50, 60, 80, 90, 100)]
    [-3, -3, -2, -1, 0, 1, 2, 3, 3]
    """
    p = below_pct
    return -3 if p <= 10 else -2 if p <= 20 else -1 if p <= 40 else 3 if p >= 90 else 2 if p >= 80 else 1 if p >= 60 else 0


def move_of(x: float, before: list[float]) -> int | None:
    """Bậc của thay đổi `x` so với độ lớn thường gặp của các thay đổi trước nó: dưới 0,5 lần độ lệch chuẩn là 0, dưới 1
    lần là 1, dưới 2 lần là 2, còn lại là 3. Trước đó không đổi lần nào thì một lần đổi bất kỳ là 3.

    >>> move_of(0.0, [0.0] * 12), move_of(-0.5, [0.0] * 12), move_of(1.0, [1.0, -1.0] * 6), move_of(1.0, [1.0])
    (0, -3, 2, None)
    """
    if len(before) < MIN_PERIODS:
        return None
    if abs(x) < 1e-9:
        return 0
    sd = pstdev(before)
    z = abs(x) / sd if sd > 1e-9 else 3.0
    n = 0 if z < 0.5 else 1 if z < 1 else 2 if z < 2 else 3
    return n if x > 0 else -n


def cells(per: list[dict], kind: str, step_months: int, first: str, last: str) -> list[list[Any]]:
    """Ô của các kỳ trong [first, last] (YYYY-MM): [tháng, giá trị, level, move, % số kỳ thấp hơn, thay đổi]."""
    moves: list[tuple[str, float]] = []
    out = []
    for i, p in enumerate(per):
        ym, v = p["period"][:7], p["value"]
        x = None
        if i and _months_apart(per[i - 1]["period"], p["period"]) == step_months:
            x = change(per[i - 1]["value"], v, kind)
        lo = _shift(ym, -MONTHS)        # cửa sổ 60 tháng gồm cả kỳ đang xét
        before = [m for t, m in moves if t >= lo]
        if x is not None:
            moves.append((ym, x))
        if not first <= ym <= last:
            continue
        window = [q["value"] for q in per[:i + 1] if q["period"][:7] > lo]
        lvl = pct = None
        if len(window) >= MIN_PERIODS:
            below, equal = sum(q < v for q in window), sum(q == v for q in window)
            lvl = level_of(100 * (below + 0.5 * (equal - 1)) / (len(window) - 1))
            pct = round(100 * below / (len(window) - 1))
        out.append([ym, round(v, 4), lvl, None if x is None else move_of(x, before), pct, x])
    return out


def _lead(rows: list[dict]) -> dict[str, str]:
    """Câu kết luận: bao nhiêu chỉ số đang ở vùng cao, vùng thấp của 5 năm. Chỉ số chậm cập nhật không tính."""
    live = [r for r in rows if not r["late"] and r["cells"] and r["cells"][-1][2] is not None]
    hi = [r["name"] for r in live if r["cells"][-1][2] >= HIGH]
    lo = [r["name"] for r in live if r["cells"][-1][2] <= -HIGH]
    late = sum(r["late"] for r in rows)
    text = (f"Vùng cao: {', '.join(hi)}. " if hi else "") + (f"Vùng thấp: {', '.join(lo)}." if lo else "Không có chỉ số nào ở vùng thấp.")
    if late:
        text += f" Không tính {late} chỉ số đang chậm cập nhật."
    n = len(live)
    return {"title": (f"{len(hi)} trong {n} chỉ số đang ở vùng cao của 5 năm" if hi else
                      f"Không chỉ số nào trong {n} chỉ số đang ở vùng cao của 5 năm") if n else "Chưa đủ số để xếp vùng cao, vùng thấp",
            "text": text if n else "Cần ít nhất 12 kỳ của một chỉ số để xếp mức cao thấp."}


def heat(store: MacroStore, region: str, day: str) -> dict[str, Any]:
    """`/api/macro/heat?region=`. Tháng cuối là tháng gần nhất có số của ít nhất một chỉ số (không kể mức điều hành, vốn
    kéo dài tới hôm nay). Chỉ số chưa có số thì không có hàng."""
    found = []
    for name, keys in GROUPS[region]:
        for key in keys:
            ind = INDICATORS[key]
            rows = _rows(store, ind, day)
            if rows:
                found.append((name, ind, periodic(rows, ind, day)))
    moving = [per[-1]["period"][:7] for _, ind, per in found if not ind.step]
    last = max(moving, default=day[:7])
    first = _shift(last, 1 - MONTHS)
    out = []
    for name, ind, per in found:
        c = card(store, ind.key, day)
        out.append({"key": ind.key, "name": short(ind.key), "group": name, "unit": ind.unit, "freq": "Q" if ind.freq == "Q" else "M",
                    "change_kind": ind.change, "value": c["latest"]["value"], "period": c["latest"]["period"],
                    "late": _outdated(c), "cells": cells(per, ind.change, 3 if ind.freq == "Q" else 1, first, last)})
    return {"region": region, "last": period_end(int(last[:4]), int(last[5:])), "months": MONTHS, "lead": _lead(out), "rows": out}
