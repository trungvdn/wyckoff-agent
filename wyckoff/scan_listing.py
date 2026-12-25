"""Phần mô tả ghép vào dòng quét của trang Lọc cổ phiếu (`/api/scan`, docs/screener.md): tên công ty, sàn, ngành, vốn hóa,
vòng quay, đáy và đỉnh 52 tuần, đường giá nhỏ 60 phiên.

Ghép lúc trả API nên không cần quét lại và không đổi `scanner.py` (file thuộc bộ quy tắc `engine_id`, sửa là hai lượt quét
không so được với nhau). Chỉ đọc nến tới phiên của chính dòng đó (`as_of`), nên xem lại lượt quét cũ không thấy giá về sau.
Không gọi mạng, không có dữ liệu người dùng. Đây là mô tả, không xếp hạng.
"""
from __future__ import annotations

import os
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, Protocol

from wyckoff.data.cache import cache_path
from wyckoff.fundamentals import Fundamental
from wyckoff.market_breadth import OTHER_SECTOR, Sector
from wyckoff.paper.board import read_candles

RANGE_SESSIONS = 250            # đáy, đỉnh 52 tuần theo phiên, cùng cửa sổ với `high52_pct` của scanner.py
SPARK_SESSIONS = 60             # đường giá nhỏ
READ_SESSIONS = 330             # đủ 250 phiên khi xem lại lượt quét cách đây tới 80 phiên
MAX_CACHED = 5000               # số (mã, phiên) giữ trong RAM
SPARK_LEVELS = 100              # đường giá nhỏ chỉ cần hình dạng: gửi mức 0–100 để phản hồi nhẹ


class _Named(Protocol):
    name: str
    exchange: str


_PRICES: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}


def price_shape(path: Path, as_of: str) -> dict[str, Any]:
    """`low52`, `high52` (nghìn đồng) và `spark` (mức 0–100, cũ trước mới sau) từ nến ngày tới hết phiên `as_of`. Đệm theo
    thời điểm sửa file; thiếu file hoặc chưa đủ hai phiên thì là None và rỗng."""
    empty: dict[str, Any] = {"low52": None, "high52": None, "spark": []}
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        return empty
    key = (str(path), as_of)
    hit = _PRICES.get(key)
    if hit is not None and hit[0] == mtime:
        return hit[1]
    bars = [b for b in read_candles(path, READ_SESSIONS) if b["t"] <= as_of][-RANGE_SESSIONS:]
    if len(bars) < 2:
        return empty
    closes = [b["c"] for b in bars[-SPARK_SESSIONS:]]
    lo, hi = min(closes), max(closes)
    out = {"low52": round(min(b["l"] for b in bars), 2), "high52": round(max(b["h"] for b in bars), 2),
           "spark": [round((c - lo) / (hi - lo) * SPARK_LEVELS) if hi > lo else SPARK_LEVELS // 2 for c in closes]}
    if len(_PRICES) >= MAX_CACHED:      # xem lại nhiều lượt quét cũ: bỏ hết, đọc lại dần
        _PRICES.clear()
    _PRICES[key] = (mtime, out)
    return out


def size_of(row: Mapping[str, Any], fund: Fundamental | None) -> tuple[float | None, float | None]:
    """(`cap`, `turnover_pct`): vốn hóa, tỷ đồng = cổ phiếu lưu hành × giá đóng cửa của dòng; GTGD trung bình 20 phiên chia vốn
    hóa, %. Chưa có số cổ phiếu thì cả hai là None. Dùng chung với `scan_history` để lịch sử lọc ra đúng các mã như danh sách."""
    if not fund or not fund.shares:
        return None, None
    cap = fund.shares * row["close"] / 1e6              # nghìn đồng × cổ phiếu -> tỷ đồng
    return round(cap, 1), round(row["value20"] / cap * 100, 3) if cap else None


def describe_rows(rows: Iterable[dict[str, Any]], cache_dir: str | Path, names: Mapping[str, _Named], sectors: Iterable[Sector],
                  funds: Mapping[str, Fundamental]) -> list[dict[str, Any]]:
    """Dòng quét kèm phần mô tả: tên, sàn, ngành, `cap`, `turnover_pct` (`size_of`), `low52`, `high52`, `spark` (`price_shape`)."""
    sector_of = {s: x.id for x in sectors for s in x.symbols}
    out = []
    for r in rows:
        sym = r["symbol"]
        info = names.get(sym)
        cap, turnover = size_of(r, funds.get(sym))
        out.append({**r, "name": (info.name if info else "") or None, "exchange": (info.exchange if info else "") or None,
                    "sector": sector_of.get(sym, OTHER_SECTOR[0]), "cap": cap, "turnover_pct": turnover,
                    **price_shape(cache_path(cache_dir, sym), r["as_of"])})
    return out


def sector_options(rows: Iterable[Mapping[str, Any]], sectors: Iterable[Sector]) -> list[dict[str, str]]:
    """Ngành có mặt trong lượt quét, theo thứ tự `config/sectors.yaml`, "Khác" ở cuối."""
    used = {r["sector"] for r in rows}
    return [{"id": i, "label": label} for i, label in [*((s.id, s.label) for s in sectors), OTHER_SECTOR] if i in used]
