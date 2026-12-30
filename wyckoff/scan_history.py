"""Lịch sử các lượt quét và nến ngày cho trang Lọc cổ phiếu (docs/screener.md#lịch-sử-bộ-lọc).

Trình duyệt tự lọc nên cần số của mọi mã ở các phiên trước để đếm "bộ lọc này khớp bao nhiêu mã từng phiên" và tìm mã mới khớp.
`HistoryCache` gửi đúng các trường dùng để lọc, dạng cột cho nhẹ (26 phiên x 407 mã 1,19 MB, còn 0,43 MB khi nén). Đọc
từ lượt quét đã lưu, không phân tích lại.

`rules` đánh số bộ quy tắc Wyckoff (`engine_id` ở scanner.py) của từng phiên: hai phiên khác số, hoặc None (lượt quét cũ không
ghi bộ quy tắc), thì điều kiện Wyckoff không so được với nhau. Đặt ngoài `scanner.py` vì sửa file đó là đổi `engine_id`.
Vốn hóa của phiên cũ dùng số cổ phiếu hiện có, giống `scan_listing.describe_rows`.
"""
from __future__ import annotations

import json
import threading
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

from wyckoff.data.cache import cache_path
from wyckoff.fundamentals import Fundamental
from wyckoff.market_breadth import OTHER_SECTOR, Sector
from wyckoff.paper.board import read_candles
from wyckoff.scan_filter import ltsr_version
from wyckoff.scan_listing import READ_SESSIONS, size_of
from wyckoff.scanner import ScanStore

MAX_SESSIONS = 30               # số phiên quét gần nhất gửi đi, khoảng sáu tuần giao dịch
CANDLE_SESSIONS = 90            # nến ngày của khung xem nhanh; lưới biểu đồ dùng 70 nến cuối
MAX_CANDLE_SYMBOLS = 100        # bằng số mã nhiều nhất trên một trang kết quả
# Trường số và chữ mà điều kiện lọc dùng (FIELDS của web/lib/screener.ts); cap, turnover_pct tính ở đây
NUMBERS = ("close", "day_pct", "value20", "vol_ratio", "phase_age", "confidence_rank", "confirm_pct", "invalidate_pct", "range_pos",
           "sma_fast_pct", "sma_slow_pct", "ret20", "ret60", "rs20", "rs60", "high52_pct", "ltsr_score", "ltsr_ago")
TEXTS = ("stage_group", "stage_status", "phase", "ltsr_state")


def build_history(scans: Iterable[dict[str, Any]], names: Mapping[str, Any], sectors: Iterable[Sector],
                  funds: Mapping[str, Fundamental]) -> dict[str, Any]:
    """`scans`: các lượt quét (`ScanStore.scan`), thứ tự bất kỳ. Phiên cũ trước mới sau; trong một phiên, phần tử thứ i của mọi
    cột là mã `symbols[at[i]]`. Cột chữ là số thứ tự trong `words`; mỗi sự kiện là [loại trong `words`, số phiên trước, đã xác nhận]."""
    days = sorted(scans, key=lambda s: s["as_of"])
    symbols = sorted({r["symbol"] for s in days for r in s["rows"]})
    index = {s: i for i, s in enumerate(symbols)}
    sector_of = {s: x.id for x in sectors for s in x.symbols}
    words: dict[str, int] = {}
    rules: dict[str, int] = {}
    ltsr: dict[str, int] = {}

    def word(text: str | None) -> int | None:
        return None if text is None else words.setdefault(text, len(words))

    out = []
    for s in days:
        rows, engine = s["rows"], s.get("engine") or ""
        sizes = [size_of(r, funds.get(r["symbol"])) for r in rows]
        out.append({
            "as_of": s["as_of"],
            "rules": rules.setdefault(engine, len(rules) + 1) if engine else None,
            "ltsr": ltsr.setdefault(v, len(ltsr) + 1) if (v := ltsr_version(rows)) else None,     # bộ ngưỡng mẫu hình LTSR
            "at": [index[r["symbol"]] for r in rows],
            "cols": {**{f: [r.get(f) for r in rows] for f in NUMBERS}, **{f: [word(r.get(f)) for r in rows] for f in TEXTS},
                     "cap": [cap for cap, _ in sizes], "turnover_pct": [t for _, t in sizes]},
            "events": [[[word(e["kind"]), e["ago"], int(e["status"] == "confirmed")] for e in r.get("events") or []] for r in rows],
        })
    return {"symbols": symbols, "words": list(words), "sessions": out,
            "exchange": [(names[s].exchange or None) if s in names else None for s in symbols],
            "sector": [sector_of.get(s, OTHER_SECTOR[0]) for s in symbols]}


class HistoryCache:
    """JSON của `build_history` cho `limit` lượt quét gần nhất, giữ trong RAM tới khi có lượt quét mới hoặc file ngành, số cổ
    phiếu, tên mã đổi (các hàm đọc file trả lại đúng đối tượng cũ khi file chưa đổi nên so rất nhanh). Không có dữ liệu người dùng."""

    def __init__(self, store: ScanStore, limit: int = MAX_SESSIONS) -> None:
        self.store, self.limit = store, limit
        self._lock = threading.Lock()
        self._hit: tuple[list[tuple], tuple[Any, ...], bytes] | None = None

    def _scans(self) -> list[tuple]:
        days = self.store.sessions()[:self.limit]       # chạy migration nếu database còn trống
        if not days:
            return []
        with self.store.db.connect() as conn:
            return [tuple(r) for r in conn.execute("SELECT as_of, finished, engine FROM scans WHERE as_of >= ? ORDER BY as_of", (days[-1],)).fetchall()]

    def json(self, names: Mapping[str, Any], sectors: Iterable[Sector], funds: Mapping[str, Fundamental]) -> bytes:
        parts = (names, sectors, funds)
        with self._lock:        # nhiều người mở trang ngay sau lượt quét mới: chỉ một luồng dựng lại
            scans = self._scans()
            if self._hit is None or self._hit[0] != scans or any(a is not b and a != b for a, b in zip(self._hit[1], parts)):
                data = build_history(filter(None, (self.store.scan(day) for day, *_ in scans)), names, sectors, funds)
                self._hit = (scans, parts, json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode())
            return self._hit[2]


def candles(cache_dir: str | Path, symbols: Iterable[str], as_of: str, sessions: int = CANDLE_SESSIONS) -> dict[str, dict[str, list]]:
    """Nến ngày tới hết phiên `as_of` của từng mã, dạng cột, cũ trước mới sau; giá nghìn đồng, `v` cổ phiếu. Xem lại phiên cũ không
    thấy giá về sau. Mã chưa có file giá thì các cột rỗng."""
    out = {}
    for sym in symbols:
        bars = [b for b in read_candles(cache_path(cache_dir, sym), READ_SESSIONS) if b["t"] <= as_of][-sessions:]
        out[sym] = {"t": [b["t"] for b in bars], **{k: [round(b[k], 2) for b in bars] for k in "ohlc"}, "v": [b["v"] for b in bars]}
    return out
