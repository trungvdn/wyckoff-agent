"""Tỷ lệ giai đoạn toàn thị trường qua 250 phiên và giai đoạn theo ngành, cho Toàn cảnh Wyckoff (#7,
docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn).

Lịch sử lấy từ nhật ký giai đoạn của engine (`result.stages.series`): nhãn của một phiên chỉ dùng dữ liệu tới phiên đó. Mỗi lượt
quét đã phân tích đủ lịch sử từng mã nên tính lại được cả 250 phiên bằng cùng một bộ quy tắc, không phải nối các lượt quét cũ chạy
bằng nhiều bản engine. Nhật ký chỉ tách được ba nhóm: Markup, Markdown, và trong range hoặc chưa rõ xu hướng. Năm nhóm của bảng
ngành đọc từ dòng quét (thẻ Giai đoạn, đã xét thêm cấu trúc) nên số mã Markdown của hai phần có thể lệch vài mã.

Đếm theo trạng thái mới nhất đã biết của từng mã: mã không giao dịch ở một phiên thì giữ nhãn phiên trước, giống bản đồ chu kỳ.
Đặt ngoài `scanner.py` vì sửa file đó là đổi `engine_id`. Lớp chỉ ghi nhận: không đổi pha, tin cậy, backtest; không xếp hạng.
"""
from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from contextlib import contextmanager
from typing import TYPE_CHECKING, Any, Iterator

import pandas as pd

from wyckoff.cycle_map import LIQUID_BN
from wyckoff.db import Conn, Database, sql_step
from wyckoff.market_breadth import OTHER_SECTOR, Sector
from wyckoff.portfolio import PRICE_UNIT_VND
from wyckoff.scanner import VALUE_WINDOW, ScanStore
from wyckoff.stages import MARKDOWN, MARKUP

if TYPE_CHECKING:
    from wyckoff.pipeline import AnalysisResult

logger = logging.getLogger(__name__)

HISTORY_SESSIONS = 250
COMPARE_SESSIONS = 20       # câu kết luận so với phiên cách đây chừng này phiên
SCOPES = ("liquid", "all")
BUCKETS = ("markup", "other", "markdown")
_BUCKET = {MARKUP: "markup", MARKDOWN: "markdown"}
# Nhóm giai đoạn của dòng quét (`scanner.classify_stage`) -> đoạn của thanh ngành, theo thứ tự vẽ
SECTOR_STAGES = ("accumulation", "markup", "distribution", "markdown", "unclear")
_SECTOR_STAGE = {"Accumulation": "accumulation", "Re-accumulation": "accumulation", "Markup": "markup",
                 "Distribution": "distribution", "Re-distribution": "distribution", "Markdown": "markdown"}

MIGRATIONS = [
    # Số mã theo nhóm của từng phiên; mỗi lượt quét đủ mã thay toàn bộ bảng. "engine": bộ quy tắc đã tính
    sql_step(1, "tỷ lệ giai đoạn theo phiên",
             """CREATE TABLE IF NOT EXISTS stage_days (
                 day TEXT NOT NULL, scope TEXT NOT NULL, markup INTEGER NOT NULL, other INTEGER NOT NULL, markdown INTEGER NOT NULL,
                 engine TEXT NOT NULL, PRIMARY KEY (day, scope))"""),
]


def symbol_days(stage: pd.Series, close: pd.Series, volume: pd.Series, sessions: int = HISTORY_SESSIONS) -> pd.DataFrame:
    """`sessions` phiên cuối của một mã: `bucket` theo nhật ký giai đoạn, `liquid` theo GTGD trung bình 20 phiên tính tới chính
    phiên đó (cùng công thức với `value20` của dòng quét)."""
    value20 = (close * volume).rolling(VALUE_WINDOW, min_periods=1).mean() * PRICE_UNIT_VND / 1e9
    return pd.DataFrame({"bucket": stage.map(_BUCKET).fillna("other"), "liquid": value20.round(2) >= LIQUID_BN}).iloc[-sessions:].copy()


class StageTally:
    """Gom nhật ký giai đoạn của từng mã trong lúc quét. `scan_runner` xóa khi bắt đầu lượt mới và thêm sau mỗi mã."""

    def __init__(self) -> None:
        self._parts: dict[str, pd.DataFrame] = {}

    def clear(self) -> None:
        self._parts.clear()

    def add(self, symbol: str, result: AnalysisResult) -> None:
        self._parts[symbol] = symbol_days(result.stages.series["stage"], result.df["close"], result.df["volume"])

    def days(self, sessions: int = HISTORY_SESSIONS) -> list[dict[str, Any]]:
        """Số mã theo nhóm của `sessions` phiên gần nhất, cũ trước mới sau. Mã chưa niêm yết ở phiên nào thì không đếm phiên đó."""
        if not self._parts:
            return []
        bucket = pd.DataFrame({s: p["bucket"] for s, p in self._parts.items()}).sort_index().ffill().iloc[-sessions:]
        liquid = pd.DataFrame({s: p["liquid"].astype(float) for s, p in self._parts.items()}).sort_index().ffill().iloc[-sessions:] == 1
        counts = {b: {"all": (bucket == b).sum(axis=1), "liquid": ((bucket == b) & liquid).sum(axis=1)} for b in BUCKETS}
        return [{"day": f"{ts:%Y-%m-%d}", **{scope: [int(counts[b][scope].loc[ts]) for b in BUCKETS] for scope in SCOPES}}
                for ts in bucket.index]


class StageHistoryStore:
    """Bảng `stage_days`: dùng chung cho mọi người dùng, chỉ có số đếm."""

    def __init__(self, db: Database) -> None:
        self.db = db

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("stage_breadth", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def replace(self, days: list[dict[str, Any]], engine: str) -> None:
        """Thay toàn bộ lịch sử trong một giao dịch. Không có phiên nào thì giữ bản cũ."""
        if not days:
            return
        with self._connect(write=True) as c:
            c.lock("stage_days")        # nút Quét lại và job quét ghi cùng lúc thì lần lượt, không trùng khóa
            c.execute("DELETE FROM stage_days")
            c.executemany("INSERT INTO stage_days (day, scope, markup, other, markdown, engine) VALUES (?, ?, ?, ?, ?, ?)",
                          [(d["day"], scope, *d[scope], engine) for d in days for scope in SCOPES])

    def days(self) -> list[dict[str, Any]]:
        out: dict[str, dict[str, Any]] = {}
        with self._connect() as c:
            for day, scope, *counts in c.execute("SELECT day, scope, markup, other, markdown FROM stage_days ORDER BY day").fetchall():
                out.setdefault(day, {"day": day})[scope] = [int(n) for n in counts]
        return list(out.values())


class RecordingScanStore(ScanStore):
    """`ScanStore` của nút Quét lại: lưu xong lượt quét thì ghi luôn lịch sử tỷ lệ giai đoạn từ `tally`. Ghi lịch sử lỗi thì chỉ
    vào nhật ký, lượt quét vừa lưu không bị ảnh hưởng."""

    def __init__(self, db: Database, user: str, owner: str | None, tally: StageTally) -> None:
        super().__init__(db, user, owner)
        self.tally = tally

    def save_scan(self, rows: list[dict[str, Any]], failed: list[dict[str, str]], *, started: str, finished: str,
                  universe: int, engine: str = "") -> str | None:
        as_of = super().save_scan(rows, failed, started=started, finished=finished, universe=universe, engine=engine)
        if as_of is not None:
            try:
                StageHistoryStore(self.db).replace(self.tally.days(), engine)
            except Exception:   # noqa: BLE001 - lượt quét đã lưu, trang giữ lịch sử của lượt trước
                logger.exception("Không lưu được lịch sử tỷ lệ giai đoạn")
        self.tally.clear()      # không giữ trong RAM của server tới lượt quét sau
        return as_of


def sector_rows(rows: Iterable[Mapping[str, Any]], sectors: Iterable[Sector], rs: Mapping[str, tuple[float, float]]) -> list[dict[str, Any]]:
    """Số mã từng giai đoạn của mỗi ngành trong lượt quét, theo thứ tự `config/sectors.yaml`, "Khác" ở cuối. `rs`: thay đổi của
    ngành trừ VN-Index, điểm % (60, 20 phiên), tính trên mọi mã của ngành ở cả hai phạm vi."""
    sectors = list(sectors)
    labels = [*((s.id, s.label) for s in sectors), OTHER_SECTOR]
    sector_of = {s: x.id for x in sectors for s in x.symbols}
    counts = {i: {scope: dict.fromkeys(SECTOR_STAGES, 0) for scope in SCOPES} for i, _ in labels}
    for r in rows:
        stage = _SECTOR_STAGE.get(r["stage_group"], "unclear")
        mine = counts[sector_of.get(r["symbol"], OTHER_SECTOR[0])]
        mine["all"][stage] += 1
        if r["value20"] >= LIQUID_BN:
            mine["liquid"][stage] += 1
    out = []
    for i, label in labels:
        total = {scope: sum(counts[i][scope].values()) for scope in SCOPES}
        if total["all"]:
            long, short = rs.get(i, (None, None))
            out.append({"id": i, "label": label, "count": total, "stages": {scope: list(counts[i][scope].values()) for scope in SCOPES},
                        "rs60": long, "rs20": short})
    return out


def breadth_view(scan: dict[str, Any] | None, days: list[dict[str, Any]], index_close: pd.Series | None, sectors: Iterable[Sector],
                 rs: Mapping[str, tuple[float, float]], *, locked: bool) -> dict[str, Any]:
    """JSON của `/api/wyckoff/breadth`. `locked`: hạng có giới hạn số mã xem mỗi ngày không nhận bảng ngành, vì ngành ít mã làm lộ
    giai đoạn của từng mã; số của cả thị trường thì vẫn gửi."""
    def close_at(day: str) -> float | None:
        ts = pd.Timestamp(day)
        return round(float(index_close.loc[ts]), 2) if index_close is not None and ts in index_close.index else None

    return {
        "as_of": scan["as_of"] if scan else None, "locked": locked, "liquid_bn": LIQUID_BN, "compare_sessions": COMPARE_SESSIONS,
        "history": [{**d, "index": close_at(d["day"])} for d in days],
        "sectors": None if locked or scan is None else sector_rows(scan["rows"], sectors, rs),
    }
