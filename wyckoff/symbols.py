"""Danh sách mã kèm tên công ty cho ô tìm cổ phiếu (#90, docs/handoff-dashboard.md).

`config/symbols.csv` (UTF-8, có commit): `symbol, exchange, name, alias, old_exchange, moved_at`. Tên công ty lấy từ file
danh sách chứng khoán niêm yết của sàn qua `scripts/sync_symbols.py`; `alias` là tên thường gọi viết tay (Vinamilk, Thế Giới
Di Động...), giữ nguyên khi đồng bộ lại. Mã của sàn khác với file đang đồng bộ cũng giữ nguyên. Server chỉ đọc file này.

Mã chuyển sàn: `exchange` là sàn hiện tại, `old_exchange` và `moved_at` (YYYY-MM-DD, phiên đầu trên sàn mới) là lần chuyển
gần nhất. Trần, sàn của một phiên cũ phải tính theo sàn của phiên đó (`SymbolInfo.exchange_on`): cổ phiếu HNX chuyển sang
HOSE từ 28/12/2026, phiên cuối trên HNX là 23/12/2026 (docs/data-source.md#hnx-chuyển-sang-hose).
"""
from __future__ import annotations

import csv
import io
from dataclasses import dataclass, field, replace
from datetime import date
from pathlib import Path
from typing import Any, Iterable, Mapping

SYMBOLS_PATH = Path(__file__).resolve().parents[1] / "config" / "symbols.csv"
COLUMNS = ("symbol", "exchange", "name", "alias", "old_exchange", "moved_at")
EXCHANGES = ("HOSE", "HNX", "UPCOM")


@dataclass(frozen=True)
class SymbolInfo:
    symbol: str
    exchange: str
    name: str
    alias: str = ""
    old_exchange: str = ""
    moved_at: str = ""      # YYYY-MM-DD, phiên đầu trên `exchange`; trống khi chưa từng chuyển sàn

    def exchange_on(self, day: date | str | None) -> str:
        """Sàn của mã ở phiên `day` (ngày hoặc chuỗi YYYY-MM-DD); None là sàn hiện tại."""
        text = day.isoformat()[:10] if isinstance(day, date) else day
        return self.old_exchange if text and self.old_exchange and text < self.moved_at else self.exchange


def load_symbols(path: str | Path = SYMBOLS_PATH) -> dict[str, SymbolInfo]:
    """Đọc `config/symbols.csv`; thiếu file thì trả rỗng (ô tìm vẫn tìm được theo mã)."""
    p = Path(path)
    if not p.exists():
        return {}
    with p.open(encoding="utf-8-sig", newline="") as f:
        rows = csv.DictReader(f)
        return {r["symbol"].strip().upper(): SymbolInfo(r["symbol"].strip().upper(), (r.get("exchange") or "").strip(),
                                                       (r.get("name") or "").strip(), (r.get("alias") or "").strip(),
                                                       (r.get("old_exchange") or "").strip(), (r.get("moved_at") or "").strip())
                for r in rows if (r.get("symbol") or "").strip()}


def write_symbols(rows: Iterable[SymbolInfo], path: str | Path = SYMBOLS_PATH) -> None:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(COLUMNS)
    for r in sorted(rows, key=lambda r: r.symbol):
        w.writerow([getattr(r, c) for c in COLUMNS])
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
    moved: list[tuple[str, str, str]] = field(default_factory=list)    # mã, sàn cũ, sàn mới


def _move(info: SymbolInfo, exchange: str, moved_at: str) -> SymbolInfo:
    return replace(info, exchange=exchange, old_exchange=info.exchange, moved_at=moved_at)


def move_exchanges(current: dict[str, SymbolInfo], exchange_of: Mapping[str, str], moved_at: str) -> SyncResult:
    """Mã đã có trong file mà nguồn ghi sàn khác: đổi sàn, giữ tên và `alias`, ghi sàn cũ và ngày chuyển. Chạy trước
    `merge_listing` để mã đổi sàn không bị coi là rời sàn cũ rồi mất tên."""
    rows, moved = dict(current), []
    for sym, info in current.items():
        new = (exchange_of.get(sym) or "").upper()
        if new and new != info.exchange:
            rows[sym] = _move(info, new, moved_at)
            moved.append((sym, info.exchange, new))
    return SyncResult(sorted(rows.values(), key=lambda r: r.symbol), [], [], [], sorted(moved))


def merge_listing(current: dict[str, SymbolInfo], listing: dict[str, str], exchange: str, moved_at: str = "") -> SyncResult:
    """Ghép danh sách niêm yết của một sàn vào file hiện có: thêm mã mới, cập nhật tên, bỏ mã của sàn đó đã rời file;
    giữ `alias` và mã của sàn khác. Mã đang ở sàn khác thì chuyển sang sàn này (`moved`, ghi ngày `moved_at`). Danh sách
    rỗng thì báo lỗi: nguồn hỏng hoặc sàn đã đóng, không phải mọi mã cùng rời sàn."""
    exchange = exchange.upper()
    if not listing:
        raise ValueError(f"Danh sách mã {exchange} rỗng, không ghép để khỏi mất mã đang có.")
    rows = {s: r for s, r in current.items() if r.exchange != exchange}
    added, renamed, moved = [], [], []
    for sym, name in listing.items():
        old = current.get(sym)
        if old is None:
            added.append(sym)
            rows[sym] = SymbolInfo(sym, exchange, name)
            continue
        if old.name != name:
            renamed.append((sym, old.name, name))
        if old.exchange != exchange:
            moved.append((sym, old.exchange, exchange))
            old = _move(old, exchange, moved_at)
        rows[sym] = replace(old, name=name)
    removed = sorted(s for s, r in current.items() if r.exchange == exchange and s not in listing)
    return SyncResult(sorted(rows.values(), key=lambda r: r.symbol), sorted(added), sorted(renamed), removed, sorted(moved))


def symbol_rows(tradable: Iterable[str], names: dict[str, SymbolInfo]) -> list[dict[str, Any]]:
    """Dòng cho `/api/symbols`: mỗi mã có dữ liệu giá một dòng, tên và sàn nếu có trong `config/symbols.csv`."""
    out = []
    for sym in sorted(set(tradable)):
        info = names.get(sym)
        out.append({"symbol": sym, "exchange": info.exchange if info else None, "name": info.name if info else None,
                    "alias": (info.alias or None) if info else None})
    return out

