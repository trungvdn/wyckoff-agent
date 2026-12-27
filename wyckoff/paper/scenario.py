"""Thử kịch bản ở tab Danh mục (#85, docs/paper-trading.md#thử-kịch-bản): danh mục thay đổi ra sao nếu VN-Index đổi một mức, và các
mã có đi cùng nhau không.

Hàm thuần. Chỉ là phép nhân theo quan hệ 120 phiên gần nhất, mô tả quá khứ, không phải dự báo. Tính sẵn mọi nấc để kéo thanh
trượt không phải gọi lại server. Dữ liệu riêng, không gửi LLM.
"""
from __future__ import annotations

import statistics
from datetime import date
from typing import Any, Callable

from wyckoff.paper.assets import Closes
from wyckoff.paper.holdings import BETA_MIN, BETA_SESSIONS, beta
from wyckoff.paper.rules import ratio_pct

SHOCKS = range(-20, 21)      # % thay đổi của VN-Index
CORR_SYMBOLS = 8             # bảng cùng chiều chỉ gồm các mã giá trị lớn nhất


def correlation(a: Closes, b: Closes) -> float | None:
    """Tương quan % từng phiên của hai mã trên các phiên chung gần nhất; chưa đủ `BETA_MIN` phiên hoặc giá đứng yên: None."""
    x, y = dict(a), dict(b)
    days = sorted(x.keys() & y.keys())[-(BETA_SESSIONS + 1):]
    pairs = [(x[n] / x[m] - 1, y[n] / y[m] - 1) for m, n in zip(days, days[1:]) if x[m] > 0 and y[m] > 0]
    if len(pairs) < BETA_MIN:
        return None
    try:
        return round(statistics.correlation([p[0] for p in pairs], [p[1] for p in pairs]), 2)
    except statistics.StatisticsError:
        return None


def scenario(summary: dict[str, Any], closes: Callable[[str], Closes], index: Closes,
             until: date | None = None) -> dict[str, Any]:
    """`steps`: mỗi nấc VN-Index một dòng, `values` theo thứ tự `symbols`, không lỗ quá giá trị đang giữ. Mã chưa đủ dữ liệu nằm ở
    `missing` và không cộng vào tổng. `effective`: số mã chia đều có cùng mức phân tán theo tỷ trọng (1 / tổng bình phương)."""
    def load(sym: str) -> Closes:
        try:
            return [x for x in closes(sym) if until is None or x[0] <= until]
        except Exception:  # noqa: BLE001 - mã mất dữ liệu: vào `missing`, các mã khác vẫn tính
            return []

    index = [x for x in index if until is None or x[0] <= until]
    held = sorted((p for p in summary["positions"] if p["quantity"]), key=lambda p: -p["market_value"])
    series = {p["symbol"]: load(p["symbol"]) for p in held}
    betas = {s: beta(v, index) for s, v in series.items()}
    use = [p for p in held if betas[p["symbol"]] is not None]
    last = max(index)[1] if index else None
    steps = []
    for k in SHOCKS:
        values = [max(-p["market_value"], round(p["market_value"] * betas[p["symbol"]] * k / 100)) for p in use]
        steps.append({"shock": k, "values": values, "total": sum(values), "total_pct": ratio_pct(sum(values), summary["total"]),
                      "nav": summary["total"] + sum(values),
                      "index_level": round(last * (1 + k / 100), 2) if last else None})
    names = [p["symbol"] for p in held[:CORR_SYMBOLS]]
    matrix: list[list[float | None]] = [[None] * len(names) for _ in names]
    top: dict[str, Any] | None = None
    for i, a in enumerate(names):
        for j in range(i + 1, len(names)):
            c = correlation(series[a], series[names[j]])
            matrix[i][j] = matrix[j][i] = c
            if c is not None and (top is None or c > top["value"]):
                top = {"a": a, "b": names[j], "value": c}
    stock = sum(p["market_value"] for p in held)
    return {"symbols": [{"symbol": p["symbol"], "value": p["market_value"], "beta": betas[p["symbol"]]} for p in use],
            "missing": [p["symbol"] for p in held if betas[p["symbol"]] is None], "steps": steps,
            "correlation": {"symbols": names, "matrix": matrix, "top": top}, "held": len(held),
            "effective": round(1 / sum((p["market_value"] / stock) ** 2 for p in held), 1) if stock > 0 else None}
