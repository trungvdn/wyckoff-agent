"""Khối ngoại mua, bán theo phiên (#11, docs/data-source.md#khối-ngoại): lưu Postgres, tính số ròng cho hai thẻ.

Nguồn: DNSE `GET /price/{mã}/foreign-trading` (`wyckoff/data/dnse_foreign.py`), do `scripts/sync_foreign.py` tải sau phiên;
server chỉ đọc bảng. Khối lượng là cổ phiếu, giá trị là đồng, **gồm cả thỏa thuận** (nguồn chỉ trả tổng cộng dồn của mọi
bảng giao dịch). Giá trị là tiền thật của phiên đó nên không bị ảnh hưởng khi giá trong `cache/` được điều chỉnh; vì vậy
giao diện so các phiên bằng giá trị, không bằng khối lượng.

Bảng (dùng chung cho mọi người dùng, không có dữ liệu cá nhân):
- `foreign_days`: mỗi mã mỗi phiên một dòng. Mã đã hỏi mà không có giao dịch khối ngoại vẫn có dòng toàn số 0, để phân
  biệt "không giao dịch" với "chưa tải".
- `foreign_sessions`: phiên đã tải xong, số mã đã hỏi và số mã lỗi theo sàn. Tổng toàn sàn chỉ lấy phiên có mặt ở bảng này
  và lỗi không quá 1% số mã, nên không bao giờ hiện tổng của một phiên tải dở.

Room không lưu: trường room của DNSE trước 23/09/2026 lẫn số của mã khác (đo ngày 26/12/2026).

Lớp này chỉ mô tả: không vào pha, sự kiện, độ tin cậy, backtest hay payload LLM.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any, Iterable, Mapping, Sequence

from wyckoff.db import Database, sql_step
from wyckoff.symbols import SymbolInfo

HISTORY_START = date(2026, 4, 8)    # phiên đầu DNSE có số (đo ngày 26/12/2026: 07/04/2026 trả rỗng ở mọi mã thử)
READY_AT = time(16, 15)             # UPCoM còn cập nhật tới khoảng 16:11, HOSE tới 15:33
WINDOWS = (5, 20, 60)
SESSIONS_SHOWN = max(WINDOWS)
TOP = 5
MAX_FAILED_PCT = 1
MARKET = "HOSE"

MIGRATIONS = [
    sql_step(1, "khối ngoại theo phiên",
             """CREATE TABLE IF NOT EXISTS foreign_days (
                 symbol TEXT NOT NULL,
                 day TEXT NOT NULL,
                 exchange TEXT NOT NULL,
                 buy_volume BIGINT NOT NULL,
                 sell_volume BIGINT NOT NULL,
                 buy_vnd BIGINT NOT NULL,
                 sell_vnd BIGINT NOT NULL,
                 PRIMARY KEY (symbol, day))""",
             "CREATE INDEX IF NOT EXISTS foreign_days_day ON foreign_days (day, exchange)",
             """CREATE TABLE IF NOT EXISTS foreign_sessions (
                 day TEXT NOT NULL,
                 exchange TEXT NOT NULL,
                 asked INTEGER NOT NULL,
                 failed INTEGER NOT NULL,
                 synced_at TEXT NOT NULL,
                 PRIMARY KEY (day, exchange))"""),
]


@dataclass(frozen=True)
class ForeignDay:
    """Khối ngoại của một mã trong một phiên: cổ phiếu và đồng, cộng dồn cả phiên."""
    symbol: str
    day: str            # YYYY-MM-DD
    exchange: str       # sàn của mã ở chính phiên đó
    buy_volume: int = 0
    sell_volume: int = 0
    buy_vnd: int = 0
    sell_vnd: int = 0

    @property
    def traded(self) -> bool:
        return self.buy_volume > 0 or self.sell_volume > 0


# ------------------------------------------------------------------ phiên và danh sách mã cần hỏi

def last_ready_session(now: datetime, holidays: Iterable[date] = ()) -> date:
    """Phiên gần nhất đã có số chốt: hôm nay nếu là ngày giao dịch và đã qua `READY_AT`, không thì phiên trước."""
    from wyckoff.paper.calendar import is_trading_day, previous_trading_day

    hs = frozenset(holidays)
    today = now.date()
    return today if is_trading_day(today, hs) and now.time() >= READY_AT else previous_trading_day(today, hs)


def sessions_between(first: date, last: date, holidays: Iterable[date] = ()) -> list[date]:
    """Các ngày giao dịch từ `first` tới `last` (gồm hai đầu), mới nhất trước."""
    from wyckoff.paper.calendar import is_trading_day

    hs = frozenset(holidays)
    n = (last - first).days
    return [d for d in (last - timedelta(days=i) for i in range(n + 1)) if is_trading_day(d, hs)]


def latest_gap(days: Sequence[str], holidays: Iterable[date] = ()) -> str | None:
    """Ngày giao dịch gần nhất nằm giữa phiên đầu và phiên cuối của `days` mà không có số; None khi liền nhau."""
    have = set(days)
    if len(have) < 2:
        return None
    first, last = date.fromisoformat(min(have)), date.fromisoformat(max(have))
    return next((d.isoformat() for d in sessions_between(first, last, holidays) if d.isoformat() not in have), None)


def universe(day: date, listed: Mapping[str, tuple[str, str]], infos: Mapping[str, SymbolInfo],
             cached: Iterable[str]) -> dict[str, str]:
    """Mã -> sàn cần hỏi cho phiên `day`: mọi cổ phiếu HOSE của phiên đó (để cộng toàn sàn) và mã có nến trong `cache/`
    (trang cổ phiếu). Mã từ HNX chuyển sang HOSE thì phiên trước ngày chuyển vẫn tính theo sàn cũ."""
    out: dict[str, str] = {}
    for sym, (exchange, _) in listed.items():
        info = infos.get(sym)
        out[sym] = info.exchange_on(day) if info and info.old_exchange else exchange
    keep = set(cached)
    return {s: ex for s, ex in sorted(out.items()) if ex == MARKET or s in keep}


# ------------------------------------------------------------------ lưu trữ

class ForeignStore:
    """Server gọi `days`, `market_days`, `day_rows`; script gọi `known`, `save`."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def _ready(self) -> None:
        self.db.migrate("foreign_flow", MIGRATIONS)

    def version(self) -> tuple[str, int]:
        """Đổi mỗi khi có lần đồng bộ mới; route toàn sàn dùng để biết khi nào phải tính lại."""
        self._ready()
        with self.db.connect() as c:
            at, n = c.execute("SELECT COALESCE(MAX(synced_at), ''), COUNT(*) FROM foreign_sessions").fetchone()
        return at, int(n)

    def known(self, day: str) -> set[str]:
        """Mã đã có số của phiên `day`."""
        self._ready()
        with self.db.connect() as c:
            return {r[0] for r in c.execute("SELECT symbol FROM foreign_days WHERE day = ?", (day,)).fetchall()}

    def save(self, day: str, rows: Sequence[ForeignDay], counts: Mapping[str, tuple[int, int]], synced_at: str) -> None:
        """Ghi số của một phiên và `counts` (sàn -> số mã đã hỏi, số mã lỗi) trong cùng một giao dịch."""
        self._ready()
        with self.db.connect(write=True) as c:
            c.executemany(
                "INSERT INTO foreign_days (symbol, day, exchange, buy_volume, sell_volume, buy_vnd, sell_vnd) "
                "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (symbol, day) DO UPDATE SET exchange = EXCLUDED.exchange, "
                "buy_volume = EXCLUDED.buy_volume, sell_volume = EXCLUDED.sell_volume, buy_vnd = EXCLUDED.buy_vnd, "
                "sell_vnd = EXCLUDED.sell_vnd",
                [(r.symbol, day, r.exchange, r.buy_volume, r.sell_volume, r.buy_vnd, r.sell_vnd) for r in rows])
            c.executemany(
                "INSERT INTO foreign_sessions (day, exchange, asked, failed, synced_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT (day, exchange) DO UPDATE SET asked = EXCLUDED.asked, failed = EXCLUDED.failed, "
                "synced_at = EXCLUDED.synced_at",
                [(day, ex, asked, failed, synced_at) for ex, (asked, failed) in sorted(counts.items())])

    def days(self, symbol: str, first_day: str = "", limit: int = SESSIONS_SHOWN) -> tuple[list[ForeignDay], str | None]:
        """(`limit` phiên gần nhất của một mã, cũ trước mới sau; phiên đầu tiên có số). `first_day`: bỏ phiên trước khi mã
        có nến đầu tiên, vì tải bù hỏi cả những phiên mã chưa niêm yết và ghi số 0."""
        self._ready()
        with self.db.connect() as c:
            rows = c.execute("SELECT symbol, day, exchange, buy_volume, sell_volume, buy_vnd, sell_vnd FROM foreign_days "
                             "WHERE symbol = ? AND day >= ? ORDER BY day DESC LIMIT ?", (symbol, first_day, limit)).fetchall()
            since = c.execute("SELECT MIN(day) FROM foreign_days WHERE symbol = ? AND day >= ?", (symbol, first_day)).fetchone()
        return [ForeignDay(*r) for r in reversed(rows)], since[0] if since else None

    def market_days(self, exchange: str = MARKET, limit: int = SESSIONS_SHOWN) -> list[dict[str, Any]]:
        """Tổng toàn sàn của các phiên tải đủ, cũ trước mới sau: `day`, `buy`, `sell` (đồng), `asked`, `failed`."""
        self._ready()
        with self.db.connect() as c:
            done = {r[0]: r[1:] for r in c.execute(
                "SELECT day, asked, failed FROM foreign_sessions WHERE exchange = ? AND asked > 0 AND failed * 100 <= asked * ? "
                "ORDER BY day DESC LIMIT ?", (exchange, MAX_FAILED_PCT, limit)).fetchall()}
            if not done:
                return []
            sums = c.execute("SELECT day, SUM(buy_vnd), SUM(sell_vnd) FROM foreign_days WHERE exchange = ? AND day >= ? "
                             "GROUP BY day ORDER BY day", (exchange, min(done))).fetchall()
        return [{"day": d, "buy": int(b), "sell": int(s), "asked": done[d][0], "failed": done[d][1]}
                for d, b, s in sums if d in done]

    def day_rows(self, day: str, exchange: str = MARKET) -> list[ForeignDay]:
        self._ready()
        with self.db.connect() as c:
            return [ForeignDay(*r) for r in c.execute(
                "SELECT symbol, day, exchange, buy_volume, sell_volume, buy_vnd, sell_vnd FROM foreign_days "
                "WHERE day = ? AND exchange = ?", (day, exchange)).fetchall()]


# ------------------------------------------------------------------ tính số cho giao diện (thuần, tiền là số nguyên đồng)

def _total(days: Sequence[tuple[str, int, int]]) -> dict[str, int]:
    buy, sell = sum(d[1] for d in days), sum(d[2] for d in days)
    return {"buy": buy, "sell": sell, "net": buy - sell}


def _streak(days: Sequence[tuple[str, int, int]]) -> dict[str, Any] | None:
    """Chuỗi phiên liền nhau tới phiên cuối có số ròng cùng dấu; phiên cuối ròng bằng 0 thì không có chuỗi. `at_least`: chuỗi
    chạm phiên đầu tiên có số nên có thể còn dài hơn."""
    if not days or days[-1][1] == days[-1][2]:
        return None
    up = days[-1][1] > days[-1][2]
    n = 0
    for _, buy, sell in reversed(days):
        if buy == sell or (buy > sell) != up:
            break
        n += 1
    return {"side": "buy" if up else "sell", "sessions": n, "net": _total(days[-n:])["net"], "at_least": n == len(days)}


def flow_view(days: Sequence[tuple[str, int, int]], gap: str | None = None) -> dict[str, Any]:
    """Phần chung của hai thẻ. `days`: (phiên, mua, bán) theo đồng, cũ trước mới sau. `gap` (`latest_gap`): phiên thiếu số
    gần nhất; phiên trước, cửa sổ và chuỗi phiên chỉ tính trên các phiên liền nhau sau đó, không nối qua chỗ thiếu.
    Cửa sổ chưa đủ phiên trả None."""
    if not days:
        return {"available": False, "session_day": None, "last": None, "prev": None, "windows": {str(n): None for n in WINDOWS},
                "streak": None, "gap": None, "sessions": []}
    shown = days
    if gap is not None:
        days = [d for d in days if d[0] > gap]
    return {
        "available": True,
        "session_day": days[-1][0],
        "last": _total(days[-1:]),
        "prev": {"day": days[-2][0], **_total(days[-2:-1])} if len(days) > 1 else None,
        "windows": {str(n): _total(days[-n:]) if len(days) >= n else None for n in WINDOWS},
        "streak": _streak(days),
        "gap": gap,
        "sessions": [{"t": d, "buy": b, "sell": s, "net": b - s} for d, b, s in shown[-SESSIONS_SHOWN:]],
    }


def stock_view(symbol: str, days: Sequence[ForeignDay], since: str | None, gap: str | None = None) -> dict[str, Any]:
    return {"symbol": symbol, "since": since, **flow_view([(d.day, d.buy_vnd, d.sell_vnd) for d in days], gap)}


def market_view(days: Sequence[Mapping[str, Any]], last_rows: Sequence[ForeignDay], names: Mapping[str, str],
                gap: str | None = None) -> dict[str, Any]:
    """Thẻ Khối ngoại của trang Thị trường: tổng HOSE theo phiên và các mã mua ròng, bán ròng nhiều nhất phiên cuối.
    Danh sách mã xếp theo số tiền đã giao dịch, không phải đánh giá mã nào tốt."""
    nets = sorted(((r.buy_vnd - r.sell_vnd, r.symbol) for r in last_rows if r.traded), key=lambda x: (-abs(x[0]), x[1]))

    def top(sign: int) -> list[dict[str, Any]]:
        return [{"symbol": s, "name": names.get(s), "net": n} for n, s in nets if n * sign > 0][:TOP]

    return {
        "exchange": MARKET, **flow_view([(d["day"], d["buy"], d["sell"]) for d in days], gap),
        "top_buy": top(1), "top_sell": top(-1),
        "buyers": sum(1 for n, _ in nets if n > 0), "sellers": sum(1 for n, _ in nets if n < 0),
        "missing": days[-1]["failed"] if days else 0,
    }


# ------------------------------------------------------------------ mã DEMO

def demo_days(bars: Iterable[tuple[str, float, float]]) -> list[ForeignDay]:
    """Số khối ngoại tổng hợp cho mã DEMO từ (phiên, giá đóng cửa nghìn đồng, khối lượng): tất định theo ngày, không
    phải dữ liệu thật."""
    out = []
    for day, close, volume in bars:
        rnd = random.Random(f"foreign:{day}")
        buy, sell = (int(volume * rnd.uniform(0.02, 0.18)) // 100 * 100 for _ in range(2))
        price = int(round(close * 1000))
        out.append(ForeignDay("DEMO", day, MARKET, buy, sell, buy * price, sell * price))
    return out
