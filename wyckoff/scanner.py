"""Quét thị trường cho trang lọc cổ phiếu: mỗi mã một dòng số liệu mô tả trạng thái tại phiên cuối.

Kết quả lưu trong SQLite cục bộ (data/scanner.db) hoặc Postgres (WYCKOFF_DATABASE_URL) theo từng phiên để giữ lịch sử; việc lọc làm ở giao diện.
Đây là mô tả trạng thái theo engine, không xếp hạng và không phải khuyến nghị (bộ phát hiện range chưa
vượt được kiểm định placebo, điều tra H8).
"""
from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Iterable, Iterator

import pandas as pd

from wyckoff.config import Config
from wyckoff.db import Conn, Database, IntegrityError, Migration, add_column_step, reset_identity, sql_step
from wyckoff.portfolio import LOCAL_USER, PRICE_UNIT_VND, _named_levels

logger = logging.getLogger(__name__)

STAGE_GROUPS = ("Accumulation", "Re-accumulation", "Markup", "Distribution", "Re-distribution", "Markdown")
STAGE_STATUSES = ("confirmed", "developing", "potential")
CONFIDENCE_RANK = {"thấp": 1, "trung bình": 2, "cao": 3}
EVENT_LOOKBACK = 60          # chỉ giữ sự kiện trong chừng này phiên gần nhất
VALUE_WINDOW = 20            # GTGD và KL trung bình 20 phiên
HIGH_WINDOW = 250            # đỉnh 52 tuần ≈ 250 phiên
RETURN_WINDOWS = (20, 60)
MAX_FILTERS = 50
# Mã nguồn quyết định giai đoạn và pha của một dòng quét: đổi file nào ở đây thì hai lượt quét không so sánh được với nhau
_ENGINE_FILES = ("detectors/*.py", "indicators/*.py", "phases*.py", "pipeline.py", "revision.py", "stages.py", "strength.py", "evidence.py",
                 "config.py", "scanner.py", "web/viewmodel.py")


@lru_cache(maxsize=1)
def _source_digest() -> str:
    root, h = Path(__file__).resolve().parent, hashlib.sha256()
    for p in sorted({p for pattern in _ENGINE_FILES for p in root.glob(pattern)}):
        h.update(p.relative_to(root).as_posix().encode())
        h.update(p.read_bytes().replace(b"\r\n", b"\n"))
    return h.hexdigest()


def engine_id(cfg: Config) -> str:
    """Dấu của bộ quy tắc (mã nguồn engine và ngưỡng, trừ nguồn dữ liệu) lưu kèm lượt quét, để biết mã đổi trạng thái do
    giá hay do quy tắc."""
    rules = {k: v for k, v in asdict(cfg).items() if k != "data"}
    return hashlib.sha256(f"{_source_digest()}|{json.dumps(rules, sort_keys=True, default=str)}".encode()).hexdigest()[:16]


def classify_stage(title: str) -> tuple[str, str | None]:
    """(nhóm giai đoạn, trạng thái) từ tên giai đoạn trên dashboard. Nhiều khả năng hoặc chưa rõ -> ("unclear", None)."""
    if " hoặc " in title:
        return "unclear", None
    base = title.replace("Initial ", "")
    # Thử tên dài trước để "Re-accumulation" không bị đọc thành "Accumulation"
    for group in sorted(STAGE_GROUPS, key=len, reverse=True):
        if base.startswith(group):
            rest = base[len(group):]
            status = "developing" if "đang hình thành" in rest else "potential" if "tiềm năng" in rest else "confirmed"
            return group, status
    return "unclear", None


def _pct(a: float | None, b: float | None, d: int = 2) -> float | None:
    if a is None or b is None or b == 0 or pd.isna(a) or pd.isna(b):
        return None
    return round(float(a / b - 1) * 100, d)


def _sessions_since(dates: list[str], day: str | None) -> int | None:
    """Số phiên từ `day` đến phiên cuối (0 = phiên cuối)."""
    if not day:
        return None
    pos = pd.Index(dates).searchsorted(day)
    return None if pos >= len(dates) else len(dates) - 1 - int(pos)


def range_position(view: dict[str, Any], close: float) -> float | None:
    """Vị trí giá đóng cửa trong range của pha, % từ Hỗ trợ (0) tới Kháng cự (100); có thể ngoài 0–100. None khi
    pha không có đủ hai biên."""
    phase = view["phase"]
    support, resistance = phase.get("support"), phase.get("resistance")
    if support is None or resistance is None or resistance <= support:
        return None
    return round((close - support) / (resistance - support) * 100, 1)


def recent_events(view: dict[str, Any]) -> list[dict[str, Any]]:
    """Sự kiện trong `EVENT_LOOKBACK` phiên gần nhất, bỏ sự kiện bị bác bỏ, mới nhất trước; `ago` là số phiên tới phiên
    cuối (0 = phiên cuối)."""
    dates = [b["t"] for b in view["bars"]]
    events = []
    for e in view.get("events") or []:
        ago = _sessions_since(dates, e["date"])
        if ago is not None and ago <= EVENT_LOOKBACK and e["status"] != "rejected":
            events.append({"kind": e["kind"], "date": e["date"], "status": e["status"], "ago": ago})
    events.sort(key=lambda e: e["ago"])
    return events


def scan_row(view: dict[str, Any], market: dict[str, Any] | None = None, sma_periods: tuple[int, int] = (50, 200)) -> dict[str, Any]:
    """Một dòng của bảng lọc từ view model phân tích (khung ngày). `market`: payload["market"] khi có."""
    bars = view["bars"]
    dates = [b["t"] for b in bars]
    closes = pd.Series([b["c"] for b in bars], dtype=float)
    vols = pd.Series([b["v"] for b in bars], dtype=float)
    close = float(closes.iloc[-1])
    prev = float(closes.iloc[-2]) if len(closes) > 1 else close
    recent = slice(-VALUE_WINDOW, None)
    value20 = float((closes.iloc[recent] * vols.iloc[recent]).mean()) * PRICE_UNIT_VND / 1e9

    stage = view["stage"]
    group, status = classify_stage(stage["title"])
    segments = view.get("stage_segments") or []
    phase = view["phase"]
    conf = (view.get("confidence") or {}).get("level")

    levels = _named_levels(view)
    confirm_above = [p for k, p in levels if k == "confirm" and p > close]
    invalidate = [p for k, p in levels if k == "invalidate"]
    inv = max(invalidate) if invalidate else None
    range_pos = range_position(view, close)
    target = view.get("target")

    events = recent_events(view)

    sma = {n: closes.rolling(n, min_periods=n).mean().iloc[-1] for n in sma_periods}
    last = bars[-1]
    rs = (market or {}).get("rs") or {}
    return {
        "symbol": view["symbol"],
        "as_of": view["as_of"],
        "close": round(close, 2),
        "day_pct": _pct(close, prev),
        "value20": round(value20, 2),                       # tỷ đồng
        "vol20": int(vols.iloc[recent].mean()),
        "vol_ratio": last.get("vr"),
        "stage": stage["title"],
        "stage_group": group,
        "stage_status": status,
        "stage_age": len(bars) - 1 - segments[-1]["i0"] if segments else None,
        "phase": phase.get("phase"),
        "phase_title": phase["title"],
        "phase_since": phase.get("since"),
        "phase_age": _sessions_since(dates, phase.get("since")),
        "confidence": conf,
        "confidence_rank": CONFIDENCE_RANK.get(conf or "", 0),
        "events": events,
        "confirm_pct": _pct(min(confirm_above), close) if confirm_above else None,
        "invalidate_pct": _pct(inv, close),
        "invalidate_breached": inv is not None and close < inv,
        "range_pos": range_pos,
        "target_pct": _pct(target["conservative"], close) if target and not target.get("reached") else None,
        "sma_fast_pct": _pct(close, sma[sma_periods[0]]),
        "sma_slow_pct": _pct(close, sma[sma_periods[1]]),
        "ema_up": None if last.get("ema_fast") is None or last.get("ema_slow") is None else last["ema_fast"] > last["ema_slow"],
        **{f"ret{w}": _pct(close, float(closes.iloc[-1 - w])) if len(closes) > w else None for w in RETURN_WINDOWS},
        **{f"rs{w}": rs.get(f"rs_change_{w}d_pct") for w in RETURN_WINDOWS},
        "high52_pct": _pct(close, max(b["h"] for b in bars[-HIGH_WINDOW:])),
    }


# ------------------------------------------------------------------ lưu trữ

class DuplicateFilter(ValueError):
    """Đã có bộ lọc trùng tên."""


@dataclass(frozen=True)
class SavedFilter:
    id: int
    name: str
    filters: dict[str, Any]
    updated: str


_LEGACY_STEPS = [
    sql_step(1, "kết quả quét và bộ lọc",
             """CREATE TABLE IF NOT EXISTS scans (
                 as_of TEXT PRIMARY KEY, started TEXT NOT NULL, finished TEXT NOT NULL,
                 universe INTEGER NOT NULL, failed TEXT NOT NULL)""",
             """CREATE TABLE IF NOT EXISTS scan_rows (
                 as_of TEXT NOT NULL REFERENCES scans(as_of) ON DELETE CASCADE,
                 symbol TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (as_of, symbol))""",
             """CREATE TABLE IF NOT EXISTS filters (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, name TEXT NOT NULL UNIQUE, filters TEXT NOT NULL, updated TEXT NOT NULL)"""),
    # #34: bộ lọc theo người dùng; kết quả quét vẫn dùng chung
    sql_step(2, "bộ lọc theo người dùng",
             """CREATE TABLE IF NOT EXISTS user_filters (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_key TEXT NOT NULL, name TEXT NOT NULL, filters TEXT NOT NULL, updated TEXT NOT NULL,
                 UNIQUE (user_key, name))"""),
]


def copy_legacy(c: Conn, owner: str) -> None:
    """Chép bộ lọc của bảng một người dùng (trước #34) sang `user_filters`, cho `owner`."""
    if c.execute("SELECT COUNT(*) FROM user_filters").fetchone()[0]:
        return
    c.execute("INSERT INTO user_filters (id, user_key, name, filters, updated) SELECT id, ?, name, filters, updated FROM filters",
              (owner,))
    reset_identity(c, "user_filters")


def migrations(owner: str) -> list[Migration]:
    """Bước 3 gán các bộ lọc cũ (một người dùng) cho `owner`."""
    return [*_LEGACY_STEPS, Migration(3, "chép bộ lọc cũ cho chủ dữ liệu", lambda c: copy_legacy(c, owner)),
            add_column_step(4, "bộ quy tắc của lượt quét", "scans", "engine", "TEXT NOT NULL DEFAULT ''")]


MIGRATIONS = migrations(LOCAL_USER)


class ScanStore:
    """Kết quả quét theo phiên (dùng chung) và bộ lọc của người dùng `user`. `target`: file SQLite hoặc Database dùng chung.

    `owner`: người nhận bộ lọc cũ (trước #34) ở lần migrate đầu. `for_user(key)` đổi người dùng.
    """

    def __init__(self, db: Database, user: str = LOCAL_USER, owner: str | None = None) -> None:
        self.db = db
        self.user = user
        self.owner = owner or user

    def for_user(self, user: str) -> "ScanStore":
        return ScanStore(self.db, user, self.owner)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("scanner", migrations(self.owner))
        with self.db.connect(write=write) as c:
            yield c

    def save_scan(self, rows: list[dict[str, Any]], failed: list[dict[str, str]], *, started: str, finished: str,
                  universe: int, engine: str = "") -> str | None:
        """Lưu một lượt quét dưới phiên mới nhất trong các dòng. Quét lại cùng phiên thì thay lượt cũ. Không có dòng -> None."""
        if not rows:
            return None
        as_of = max(r["as_of"] for r in rows)
        with self._connect(write=True) as conn:
            conn.execute("DELETE FROM scans WHERE as_of = ?", (as_of,))
            conn.execute("INSERT INTO scans (as_of, started, finished, universe, failed, engine) VALUES (?, ?, ?, ?, ?, ?)",
                         (as_of, started, finished, universe, json.dumps(failed, ensure_ascii=False), engine))
            conn.executemany("INSERT INTO scan_rows VALUES (?, ?, ?)",
                             [(as_of, r["symbol"], json.dumps(r, ensure_ascii=False)) for r in rows])
        return as_of

    def sessions(self) -> list[str]:
        with self._connect() as conn:
            return [r[0] for r in conn.execute("SELECT as_of FROM scans ORDER BY as_of DESC").fetchall()]

    def scan(self, as_of: str | None = None, symbols: Iterable[str] | None = None) -> dict[str, Any] | None:
        """Một lượt quét (mặc định lượt của phiên mới nhất). `symbols`: chỉ đọc dòng của các mã này (rổ VN30), không đọc
        và parse cả lượt."""
        with self._connect() as conn:
            q = "SELECT as_of, started, finished, universe, failed, engine FROM scans "
            meta = conn.execute(q + ("WHERE as_of = ?" if as_of else "ORDER BY as_of DESC LIMIT 1"),
                                (as_of,) if as_of else ()).fetchone()
            if meta is None:
                return None
            where, params = "WHERE as_of = ?", [meta[0]]
            if symbols is not None:
                wanted = sorted(set(symbols))
                where += f" AND symbol IN ({', '.join('?' for _ in wanted)})" if wanted else " AND FALSE"
                params += wanted
            rows = [json.loads(d) for (d,) in
                    conn.execute(f"SELECT data FROM scan_rows {where} ORDER BY symbol", tuple(params)).fetchall()]
        return {"as_of": meta[0], "started": meta[1], "finished": meta[2], "universe": meta[3],
                "failed": json.loads(meta[4]), "engine": meta[5], "rows": rows}

    def latest_two(self) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
        """Lượt quét mới nhất và lượt liền trước."""
        days = self.sessions()[:2]
        scans = [self.scan(d) for d in days]
        return (scans[0] if scans else None), (scans[1] if len(scans) > 1 else None)

    def filters(self) -> list[SavedFilter]:
        with self._connect() as conn:
            rows = conn.execute("SELECT id, name, filters, updated FROM user_filters WHERE user_key = ? ORDER BY LOWER(name), name",
                                (self.user,)).fetchall()
        return [SavedFilter(int(i), n, json.loads(f), u) for i, n, f, u in rows]

    def add_filter(self, name: str, filters: dict[str, Any]) -> SavedFilter:
        now = datetime.now().isoformat(timespec="seconds")
        try:
            with self._connect(write=True) as conn:
                if conn.execute("SELECT COUNT(*) FROM user_filters WHERE user_key = ?", (self.user,)).fetchone()[0] >= MAX_FILTERS:
                    raise ValueError(f"Chỉ lưu được tối đa {MAX_FILTERS} bộ lọc")
                fid = conn.insert("INSERT INTO user_filters (user_key, name, filters, updated) VALUES (?, ?, ?, ?)",
                                  (self.user, name, json.dumps(filters, ensure_ascii=False), now))
        except IntegrityError as exc:
            raise DuplicateFilter(f"Đã có bộ lọc tên “{name}”") from exc
        return SavedFilter(int(fid), name, filters, now)

    def update_filter(self, filter_id: int, name: str, filters: dict[str, Any]) -> SavedFilter | None:
        now = datetime.now().isoformat(timespec="seconds")
        try:
            with self._connect(write=True) as conn:
                count = conn.execute("UPDATE user_filters SET name = ?, filters = ?, updated = ? WHERE id = ? AND user_key = ?",
                                     (name, json.dumps(filters, ensure_ascii=False), now, filter_id, self.user)).rowcount
        except IntegrityError as exc:
            raise DuplicateFilter(f"Đã có bộ lọc tên “{name}”") from exc
        return SavedFilter(filter_id, name, filters, now) if count else None

    def delete_filter(self, filter_id: int) -> bool:
        with self._connect(write=True) as conn:
            return conn.execute("DELETE FROM user_filters WHERE id = ? AND user_key = ?", (filter_id, self.user)).rowcount > 0


# ------------------------------------------------------------------ chạy quét

@dataclass
class ScanProgress:
    running: bool = False
    total: int = 0
    done: int = 0
    current: str | None = None
    waiting: str | None = None           # đang chờ hạn mức nguồn dữ liệu
    failed: list[dict[str, str]] = field(default_factory=list)
    started: str | None = None
    finished: str | None = None
    elapsed_s: float = 0.0
    stopped: bool = False
    as_of: str | None = None             # phiên vừa lưu
    error: str | None = None
    engine: str = ""                     # bộ quy tắc của lượt quét (`engine_id`), không gửi ra giao diện

    def as_dict(self) -> dict[str, Any]:
        eta = (self.elapsed_s / self.done * (self.total - self.done)) if self.running and self.done else None
        return {**{k: v for k, v in self.__dict__.items() if k != "engine"}, "failed": list(self.failed), "eta_s": None if eta is None else round(eta)}


def run_scan(symbols: Iterable[str], analyze: Callable[[str], dict[str, Any]], *,
             update: Callable[[str], None] | None = None, progress: ScanProgress | None = None,
             stop: threading.Event | None = None) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """Quét lần lượt từng mã; lỗi một mã không dừng cả lượt. `update`: cập nhật giá trước khi phân tích
    (lỗi thì vẫn phân tích trên dữ liệu đang có và ghi chú lại)."""
    symbols = list(symbols)
    p = progress or ScanProgress()
    p.total, p.done = len(symbols), 0
    t0 = time.monotonic()
    rows: list[dict[str, Any]] = []
    failed: list[dict[str, str]] = []
    for symbol in symbols:
        if stop is not None and stop.is_set():
            p.stopped = True
            break
        p.current = symbol
        if update is not None:
            try:
                update(symbol)
            except Exception as exc:  # noqa: BLE001 - lỗi nguồn dữ liệu của một mã
                logger.warning("Không cập nhật được giá %s: %s", symbol, exc)
                failed.append({"symbol": symbol, "reason": "không cập nhật được giá, dùng dữ liệu đang có"})
        try:
            rows.append(analyze(symbol))
        except Exception as exc:  # noqa: BLE001 - mã thiếu dữ liệu hoặc lỗi phân tích
            logger.warning("Không quét được %s: %s", symbol, exc)
            failed.append({"symbol": symbol, "reason": str(exc) or type(exc).__name__})
        p.done += 1
        p.waiting = None
        p.elapsed_s = time.monotonic() - t0
        p.failed = failed
    p.current = None
    return rows, failed


class ScanJob:
    """Một lượt quét chạy nền cho API, có tiến độ và nút dừng. Mỗi lúc chỉ một lượt."""

    def __init__(self, store: ScanStore, make_runner: Callable[[ScanProgress], tuple[list[str], Callable[[str], dict[str, Any]], Callable[[str], None] | None]]):
        self.store = store
        self._make_runner = make_runner
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.progress = ScanProgress()

    def start(self) -> bool:
        with self._lock:
            if self.progress.running:
                return False
            self._stop.clear()
            self.progress = ScanProgress(running=True, started=datetime.now().isoformat(timespec="seconds"))
            self._thread = threading.Thread(target=self._run, name="scan-market", daemon=True)
            self._thread.start()
            return True

    def stop(self) -> bool:
        if not self.progress.running:
            return False
        self._stop.set()
        return True

    def wait(self, timeout: float | None = None) -> None:
        if self._thread is not None:
            self._thread.join(timeout)

    def _run(self) -> None:
        p = self.progress
        try:
            symbols, analyze, update = self._make_runner(p)
            rows, failed = run_scan(symbols, analyze, update=update, progress=p, stop=self._stop)
            if not p.stopped:
                p.as_of = self.store.save_scan(rows, failed, started=p.started or "", universe=len(symbols),
                                               finished=datetime.now().isoformat(timespec="seconds"), engine=p.engine)
                if p.as_of is None:
                    p.error = "Không quét được mã nào"
        except Exception as exc:  # noqa: BLE001 - báo lỗi cho giao diện thay vì làm chết luồng
            logger.exception("Lượt quét lỗi")
            p.error = str(exc) or type(exc).__name__
        finally:
            p.finished = datetime.now().isoformat(timespec="seconds")
            p.running = False
