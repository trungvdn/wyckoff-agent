"""Kết nối công ty chứng khoán chỉ đọc (roadmap #19, docs/broker-dnse.md): DNSE.

- API key và secret của người dùng mã hóa bằng `wyckoff/sealed.py` (hai loại `dnse_api_key`, `dnse_api_secret`, mỗi
  giá trị được thêm vào bộ lọc log riêng). Bảng `user_broker` chỉ giữ phần không bí mật: tiểu khoản, 4 ký tự cuối
  của key, thời điểm kết nối và đồng bộ.
- Đồng bộ vào Nắm giữ luôn qua bước xem trước; người dùng chọn từng mã. Mã mới lấy ngày mua từ vị thế DNSE; mã đã
  có chỉ đổi số lượng, giá vốn, **giữ ngày mua** để quy tắc theo phiên nắm giữ, đỉnh từ lúc mua không đặt lại.
  Mã không còn trên DNSE không bị xóa: người dùng tự chốt (#61).
- Số dư, vị thế là dữ liệu riêng: không gửi LLM, không vào tin cảnh báo (bất biến 4 trong CLAUDE.md).
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Iterator

from wyckoff.db import Conn, Database, sql_step
from wyckoff.dnse import RemoteHolding
from wyckoff.portfolio import DuplicateHolding, Holding, PortfolioFull, PortfolioStore
from wyckoff.sealed import SecretStore, SecretValue

DNSE = "dnse"
KEY_KIND = "dnse_api_key"
SECRET_KIND = "dnse_api_secret"
COST_TOLERANCE = 0.0005   # nghìn đồng: chênh dưới 0,5 đồng coi là bằng

MIGRATIONS = [
    sql_step(1, "kết nối công ty chứng khoán",
             """CREATE TABLE IF NOT EXISTS user_broker (
                 user_key TEXT NOT NULL,
                 broker TEXT NOT NULL,
                 account_no TEXT NOT NULL,
                 key_tail TEXT NOT NULL,
                 connected_at TEXT NOT NULL,
                 synced_at TEXT,
                 PRIMARY KEY (user_key, broker))""",
             """CREATE TABLE IF NOT EXISTS user_broker_symbols (
                 user_key TEXT NOT NULL,
                 broker TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 synced_at TEXT NOT NULL,
                 PRIMARY KEY (user_key, broker, symbol))"""),
]


@dataclass(frozen=True)
class Link:
    broker: str
    account_no: str
    key_tail: str        # 4 ký tự cuối của API key, để người dùng nhận ra key đang dùng
    connected_at: str
    synced_at: str | None


class BrokerStore:
    """Kết nối DNSE của một người dùng. `for_user(key)` trả store cùng database cho người khác."""

    def __init__(self, db: Database, user: str, secrets: SecretStore) -> None:
        self.db = db
        self.user = user
        self.secrets = secrets.for_user(user)

    def for_user(self, user: str) -> "BrokerStore":
        return BrokerStore(self.db, user, self.secrets)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("broker", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def link(self) -> Link | None:
        with self._connect() as c:
            r = c.execute("SELECT broker, account_no, key_tail, connected_at, synced_at FROM user_broker "
                          "WHERE user_key = ? AND broker = ?", (self.user, DNSE)).fetchone()
        return Link(*r) if r else None

    def connect(self, api_key: str, api_secret: str, account_no: str, at: str) -> Link:
        """Ghi key, secret (mã hóa) và tiểu khoản. Thiếu WYCKOFF_DATA_KEY thì DataKeyMissing, không ghi gì."""
        self.secrets.put(KEY_KIND, api_key)
        self.secrets.put(SECRET_KIND, api_secret)
        tail = api_key[-4:]
        with self._connect(write=True) as c:
            c.execute("INSERT INTO user_broker (user_key, broker, account_no, key_tail, connected_at, synced_at) "
                      "VALUES (?, ?, ?, ?, ?, NULL) ON CONFLICT (user_key, broker) DO UPDATE SET "
                      "account_no = EXCLUDED.account_no, key_tail = EXCLUDED.key_tail, connected_at = EXCLUDED.connected_at",
                      (self.user, DNSE, account_no, tail, at))
        return Link(DNSE, account_no, tail, at, None)

    def set_account(self, account_no: str) -> bool:
        with self._connect(write=True) as c:
            return c.execute("UPDATE user_broker SET account_no = ? WHERE user_key = ? AND broker = ?",
                             (account_no, self.user, DNSE)).rowcount > 0

    def credentials(self) -> tuple[SecretValue, SecretValue] | None:
        key, secret = self.secrets.get(KEY_KIND), self.secrets.get(SECRET_KIND)
        return (key, secret) if key is not None and secret is not None else None

    def disconnect(self) -> bool:
        """Xóa key, secret, tiểu khoản và dấu mã đã đồng bộ. Mã trong Nắm giữ ở lại như dữ liệu nhập tay."""
        self.secrets.delete(KEY_KIND)
        self.secrets.delete(SECRET_KIND)
        with self._connect(write=True) as c:
            c.execute("DELETE FROM user_broker_symbols WHERE user_key = ? AND broker = ?", (self.user, DNSE))
            return c.execute("DELETE FROM user_broker WHERE user_key = ? AND broker = ?", (self.user, DNSE)).rowcount > 0

    def synced_symbols(self) -> set[str]:
        with self._connect() as c:
            rows = c.execute("SELECT symbol FROM user_broker_symbols WHERE user_key = ? AND broker = ?",
                             (self.user, DNSE)).fetchall()
        return {r[0] for r in rows}

    def mark_synced(self, symbols: Iterable[str], at: str) -> None:
        with self._connect(write=True) as c:
            for s in symbols:
                c.execute("INSERT INTO user_broker_symbols (user_key, broker, symbol, synced_at) VALUES (?, ?, ?, ?) "
                          "ON CONFLICT (user_key, broker, symbol) DO UPDATE SET synced_at = EXCLUDED.synced_at",
                          (self.user, DNSE, s, at))
            c.execute("UPDATE user_broker SET synced_at = ? WHERE user_key = ? AND broker = ?", (at, self.user, DNSE))


def _same_cost(a: float, b: float) -> bool:
    return abs(a - b) < COST_TOLERANCE


def build_preview(local: list[Holding], remote: list[RemoteHolding], synced: set[str]) -> list[dict[str, Any]]:
    """So DNSE với Nắm giữ. `action`: `add` (chỉ có trên DNSE), `update` (khác số lượng hoặc giá vốn), `same`,
    `missing` (có trong Nắm giữ, không có trên DNSE: chỉ báo, không xóa). Sắp xếp theo việc cần làm rồi theo mã."""
    mine = {h.symbol: h for h in local}
    rows: list[dict[str, Any]] = []
    for r in remote:
        h = mine.get(r.symbol)
        row: dict[str, Any] = {"symbol": r.symbol, "remote": {"quantity": r.quantity, "cost": r.cost, "bought_on": r.bought_on},
                               "local": None, "synced": r.symbol in synced}
        if h is None:
            row["action"] = "add"
        else:
            row["local"] = {"quantity": h.quantity, "cost": h.cost, "bought_on": h.bought_on}
            row["action"] = "same" if h.quantity == r.quantity and _same_cost(h.cost, r.cost) else "update"
        rows.append(row)
    held = {r.symbol for r in remote}
    for h in local:
        if h.symbol not in held:
            rows.append({"symbol": h.symbol, "remote": None, "action": "missing", "synced": h.symbol in synced,
                         "local": {"quantity": h.quantity, "cost": h.cost, "bought_on": h.bought_on}})
    order = {"add": 0, "update": 1, "missing": 2, "same": 3}
    return sorted(rows, key=lambda x: (order[x["action"]], x["symbol"]))


def apply_sync(portfolio: PortfolioStore, remote: list[RemoteHolding], symbols: Iterable[str], limit: int | None,
               check_symbol: Callable[[str], None]) -> list[dict[str, Any]]:
    """Ghi các mã đã chọn từ ảnh chụp DNSE (không lấy số từ trình duyệt). Kết quả theo từng mã: `added`, `updated`,
    `unchanged` hoặc `error` kèm `message`; một mã lỗi không chặn mã khác. `check_symbol` ném lỗi khi mã không có
    dữ liệu giá (giống thêm mã bằng tay)."""
    by_symbol = {r.symbol: r for r in remote}
    out = []
    for s in dict.fromkeys(symbols):   # bỏ trùng, giữ thứ tự
        r = by_symbol.get(s)
        if r is None:
            out.append({"symbol": s, "result": "error", "message": f"{s} không có trong vị thế DNSE."})
            continue
        current = next((h for h in portfolio.list() if h.symbol == s), None)
        if current is not None:
            if current.quantity == r.quantity and _same_cost(current.cost, r.cost):
                out.append({"symbol": s, "result": "unchanged"})
                continue
            portfolio.update(Holding(s, r.quantity, r.cost, current.bought_on, current.alerts_enabled))
            out.append({"symbol": s, "result": "updated"})
            continue
        try:
            check_symbol(s)
        except Exception:  # noqa: BLE001 - mã không có dữ liệu: báo theo dòng
            out.append({"symbol": s, "result": "error", "message": f"Chưa có dữ liệu giá của {s}."})
            continue
        try:
            portfolio.add(Holding(s, r.quantity, r.cost, r.bought_on), limit)
            out.append({"symbol": s, "result": "added"})
        except PortfolioFull:
            out.append({"symbol": s, "result": "error", "message": "Đã đủ số mã Nắm giữ của gói hiện tại."})
        except DuplicateHolding:
            out.append({"symbol": s, "result": "unchanged"})
    return out
