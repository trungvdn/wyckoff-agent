"""Danh sách mã kèm tên công ty cho ô tìm cổ phiếu (#90, docs/handoff-dashboard.md).

`config/symbols.csv` (UTF-8, có commit): `symbol, exchange, name, alias`. Tên công ty lấy từ file danh sách chứng khoán
niêm yết của sàn qua `scripts/sync_symbols.py`; `alias` là tên thường gọi viết tay (Vinamilk, Thế Giới Di Động...), giữ
nguyên khi đồng bộ lại. Mã của sàn khác với file đang đồng bộ cũng giữ nguyên. Server chỉ đọc file này.
"""
from __future__ import annotations

import csv
import io
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Iterable

SYMBOLS_PATH = Path(__file__).resolve().parents[1] / "config" / "symbols.csv"
COLUMNS = ("symbol", "exchange", "name", "alias")
EXCHANGES = ("HOSE", "HNX", "UPCOM")


@dataclass(frozen=True)
class SymbolInfo:
    symbol: str
    exchange: str
    name: str
    alias: str = ""


def load_symbols(path: str | Path = SYMBOLS_PATH) -> dict[str, SymbolInfo]:
    """Đọc `config/symbols.csv`; thiếu file thì trả rỗng (ô tìm vẫn tìm được theo mã)."""
    p = Path(path)
    if not p.exists():
        return {}
    with p.open(encoding="utf-8-sig", newline="") as f:
        rows = csv.DictReader(f)
        return {r["symbol"].strip().upper(): SymbolInfo(r["symbol"].strip().upper(), (r.get("exchange") or "").strip(),
                                                       (r.get("name") or "").strip(), (r.get("alias") or "").strip())
                for r in rows if (r.get("symbol") or "").strip()}


def write_symbols(rows: Iterable[SymbolInfo], path: str | Path = SYMBOLS_PATH) -> None:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(COLUMNS)
    for r in sorted(rows, key=lambda r: r.symbol):
        w.writerow([r.symbol, r.exchange, r.name, r.alias])
    Path(path).write_text(buf.getvalue(), encoding="utf-8", newline="")


def read_listing(path: str | Path) -> dict[str, str]:
    """Mã -> tên doanh nghiệp từ file Excel danh sách niêm yết của sàn (cột `Mã CK`, `Tên DN niêm yết`)."""
    from openpyxl import load_workbook

    ws = load_workbook(Path(path), read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(c or "").strip().lower() for c in next(rows)]
    try:
        i_sym = next(i for i, h in enumerate(header) if h in ("mã ck", "mã chứng khoán", "mã"))
        i_name = next(i for i, h in enumerate(header) if h.startswith("tên"))
    except StopIteration:
        raise ValueError(f"Không thấy cột Mã CK và Tên DN trong {Path(path).name}: {header}") from None
    out: dict[str, str] = {}
    for r in rows:
        sym = str(r[i_sym] or "").strip().upper()
        name = " ".join(str(r[i_name] or "").split())
        if sym and name:
            out[sym] = name
    return out


@dataclass
class SyncResult:
    rows: list[SymbolInfo]
    added: list[str]
    renamed: list[tuple[str, str, str]]     # mã, tên cũ, tên mới
    removed: list[str]                      # mã của sàn này không còn trong file niêm yết


def merge_listing(current: dict[str, SymbolInfo], listing: dict[str, str], exchange: str) -> SyncResult:
    """Ghép danh sách niêm yết của một sàn vào file hiện có: thêm mã mới, cập nhật tên, bỏ mã của sàn đó đã rời file;
    giữ `alias` và mã của sàn khác."""
    exchange = exchange.upper()
    rows = {s: r for s, r in current.items() if r.exchange != exchange}
    added, renamed = [], []
    for sym, name in listing.items():
        old = current.get(sym)
        if old is None:
            added.append(sym)
            rows[sym] = SymbolInfo(sym, exchange, name)
            continue
        if old.name != name:
            renamed.append((sym, old.name, name))
        rows[sym] = replace(old, exchange=exchange, name=name)
    removed = sorted(s for s, r in current.items() if r.exchange == exchange and s not in listing)
    return SyncResult(sorted(rows.values(), key=lambda r: r.symbol), sorted(added), sorted(renamed), removed)


def symbol_rows(tradable: Iterable[str], names: dict[str, SymbolInfo]) -> list[dict[str, Any]]:
    """Dòng cho `/api/symbols`: mỗi mã có dữ liệu giá một dòng, tên và sàn nếu có trong `config/symbols.csv`."""
    out = []
    for sym in sorted(set(tradable)):
        info = names.get(sym)
        out.append({"symbol": sym, "exchange": info.exchange if info else None, "name": info.name if info else None,
                    "alias": (info.alias or None) if info else None})
    return out

