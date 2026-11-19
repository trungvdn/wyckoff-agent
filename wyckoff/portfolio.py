"""Danh mục nắm giữ: lưu cục bộ bằng SQLite, tính lãi/lỗ, mức giá gần nhất, thay đổi so với phiên trước.

Dữ liệu là thông tin riêng: file SQLite nằm trong thư mục đã đưa vào .gitignore (hoặc database Postgres
khi đặt WYCKOFF_DATABASE_URL), không gửi cho LLM.
Giá tính bằng nghìn đồng như phần còn lại của hệ thống; giá trị tiền tính bằng đồng.
"""
from __future__ import annotations

import json
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import date
from typing import Any, Iterable, Iterator

import pandas as pd

from wyckoff.db import Conn, Database, IntegrityError, Migration, add_column_step, reset_identity, sql_step
from wyckoff.fmt import vn_g, vn_num

PRICE_UNIT_VND = 1000
NEAR_RULE_PCT = 2.0   # giá còn cách ngưỡng không quá chừng này (%) thì báo "gần đạt"
NOTE_MAX_CHARS = 500  # ghi chú lý do chốt (#66)


def clean_note(note: str | None) -> str | None:
    """Ghi chú lý do chốt (#66): bỏ khoảng trắng hai đầu, thống nhất xuống dòng; rỗng thì None. Dài quá `NOTE_MAX_CHARS`
    thì ValueError (API đã kiểm trước)."""
    if note is None:
        return None
    s = note.replace("\r\n", "\n").replace("\r", "\n").strip()
    if len(s) > NOTE_MAX_CHARS:
        raise ValueError(f"Ghi chú tối đa {NOTE_MAX_CHARS} ký tự.")
    return s or None


class PortfolioFull(ValueError):
    """Đã đủ số mã nắm giữ của hạng gói (`portfolio_max`, #43)."""


class DuplicateHolding(ValueError):
    """Mã đã có trong danh mục."""


class HoldingGone(ValueError):
    """Bỏ lệnh chốt một phần (#63) khi mã không còn trong danh mục (đã bán hết hoặc đã xóa)."""


class HoldingChanged(ValueError):
    """Bỏ lệnh mua thêm (#65) khi mã đã đổi sau lệnh đó (chốt, sửa, mua thêm) hoặc không còn trong danh mục."""


class BadBuyDate(ValueError):
    """Ngày mua thêm (#65) trước ngày mua đầu của mã."""


class BadQuantity(ValueError):
    """Số lượng bán không hợp lệ (#63): phải từ 1 tới số đang giữ."""


class DuplicateRule(ValueError):
    """Mã đã có quy tắc giống hệt."""


class DuplicateRuleSet(ValueError):
    """Đã có bộ quy tắc cùng tên (#38)."""


class RuleSetsFull(ValueError):
    """Đã đủ số bộ quy tắc (`MAX_RULE_SETS`), hoặc bộ đã đủ số quy tắc (`MAX_SET_RULES`)."""


class UnknownRuleSet(ValueError):
    """Bộ quy tắc không có, hoặc thuộc người khác."""


@dataclass(frozen=True)
class Holding:
    symbol: str
    quantity: int
    cost: float        # giá vốn trung bình, nghìn đồng
    bought_on: str     # YYYY-MM-DD
    alerts_enabled: bool = True   # tắt thì job và nút gửi thông báo bỏ qua mã này


@dataclass(frozen=True)
class Rule:
    id: int
    symbol: str
    kind: str
    # % với quy tắc theo giá vốn; nghìn đồng với mức giá tự nhập; với đường trung bình là % so với đường, 0 hoặc âm
    value: float | None = None
    side: str = "loss"           # "profit": chốt lãi; "loss": chốt lỗ
    sufficient: bool = False     # "đạt là đủ": chỉ cần quy tắc này đạt là cả nhóm đủ điều kiện chốt
    # Hai điều kiện thêm cho quy tắc "đóng cửa dưới một mức" (#38): khối lượng phiên đầu tiên xuống dưới mức
    # ít nhất bấy nhiêu lần trung bình (0: không xét), và nằm dưới mức ít nhất bấy nhiêu phiên liên tục
    vol_min: float = 0.0
    min_sessions: int = 1
    period: int = 0              # chu kỳ của quy tắc "đóng cửa dưới SMA chu kỳ tự chọn" (`below_sma_n`); loại khác là 0


@dataclass(frozen=True)
class RuleSet:
    """Bộ quy tắc dùng chung cho nhiều mã (#38). `rules`: các quy tắc trong bộ (`symbol` để trống);
    `symbols`: các mã đang gắn bộ này."""
    id: int
    name: str
    rules: tuple[Rule, ...] = ()
    symbols: tuple[str, ...] = ()


@dataclass(frozen=True)
class ClosedPosition:
    """Lệnh chốt lãi / chốt lỗ một mã đang giữ (#61): mã rời Nắm giữ, quy tắc và bộ quy tắc gắn với mã lưu kèm để bỏ chốt
    thì trả lại nguyên trạng. `signal`: lần đầu quy tắc theo giá đạt từ ngày mua tới ngày chốt (ngày, nhãn, bên)."""
    id: int
    symbol: str
    quantity: int
    cost: float          # nghìn đồng
    bought_on: str
    sell_date: str
    sell_price: float    # nghìn đồng
    side: str            # profit | loss
    signal: tuple[str, str, str] | None = None
    rules: tuple[Rule, ...] = ()
    set_ids: tuple[int, ...] = ()
    alerts_enabled: bool = True
    quantity_before: int | None = None   # số đang giữ trước lệnh này (#63); lệnh cũ của #61 là None (bán toàn bộ)
    partial: bool = False                # bán một phần: mã còn ở Nắm giữ, quy tắc ở lại với mã
    note: str | None = None              # ghi chú lý do chốt (#66): dữ liệu riêng, không gửi LLM, không vào tin cảnh báo


@dataclass(frozen=True)
class Buy:
    """Lệnh mua thêm một mã đang giữ (#65). Giá vốn sau lệnh là bình quân gia quyền; ngày mua đầu (`bought_on` của mã) giữ
    nguyên nên quy tắc theo phiên nắm giữ, đỉnh từ lúc mua... vẫn tính từ ngày mua đầu. Lưu trạng thái trước và sau lệnh để bỏ
    lệnh trả lại đúng như cũ."""
    id: int
    symbol: str
    buy_date: str        # YYYY-MM-DD
    quantity: int
    price: float         # nghìn đồng
    quantity_before: int
    cost_before: float
    quantity_after: int
    cost_after: float


MAX_RULE_SETS = 10     # số bộ quy tắc tối đa của một người dùng
MAX_SET_RULES = 10     # số quy tắc tối đa trong một bộ
RULE_SET_NAME_MAX = 60

LOCAL_USER = "local"   # chủ dữ liệu khi máy chủ chưa bật đăng nhập (chỉ chạy trên 127.0.0.1)

# Schema của danh mục (wyckoff/db.py). Bước 1–4 là schema một người dùng (bảng cũ, giữ nguyên không xóa);
# bước 5–6 (#34) tạo bảng mới có `user_key` rồi chép dữ liệu cũ sang cho chủ dữ liệu cũ (`owner`).
_LEGACY_STEPS = [
    sql_step(1, "danh mục, quy tắc, trạng thái cảnh báo",
             """CREATE TABLE IF NOT EXISTS holdings (
                 symbol TEXT PRIMARY KEY,
                 quantity BIGINT NOT NULL CHECK (quantity > 0),
                 cost DOUBLE PRECISION NOT NULL CHECK (cost > 0),
                 bought_on TEXT NOT NULL)""",
             """CREATE TABLE IF NOT EXISTS rules (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 symbol TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 value DOUBLE PRECISION)""",
             "CREATE UNIQUE INDEX IF NOT EXISTS rules_unique ON rules (symbol, kind, COALESCE(value, -1))",
             """CREATE TABLE IF NOT EXISTS alert_state (
                 symbol TEXT PRIMARY KEY,
                 state TEXT NOT NULL,
                 as_of TEXT NOT NULL)""",
             """CREATE TABLE IF NOT EXISTS alert_log (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                 as_of TEXT,
                 message TEXT NOT NULL)"""),
    # Dữ liệu cũ: mặc định bật thông báo
    add_column_step(2, "bật/tắt thông báo theo mã", "holdings", "alerts_enabled", "INTEGER NOT NULL DEFAULT 1"),
    # Dữ liệu tạo trước khi có "đạt là đủ"
    add_column_step(3, "đạt là đủ", "rules", "sufficient", "INTEGER NOT NULL DEFAULT 0"),
    # Dữ liệu tạo trước khi có chốt lãi / chốt lỗ
    add_column_step(4, "chốt lãi / chốt lỗ", "rules", "side", "TEXT NOT NULL DEFAULT 'loss'",
                    "UPDATE rules SET side = 'profit' WHERE kind = 'profit_pct'"),
    sql_step(5, "tách dữ liệu theo người dùng",
             """CREATE TABLE IF NOT EXISTS user_holdings (
                 user_key TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 quantity BIGINT NOT NULL CHECK (quantity > 0),
                 cost DOUBLE PRECISION NOT NULL CHECK (cost > 0),
                 bought_on TEXT NOT NULL,
                 alerts_enabled INTEGER NOT NULL DEFAULT 1,
                 PRIMARY KEY (user_key, symbol))""",
             """CREATE TABLE IF NOT EXISTS user_rules (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 value DOUBLE PRECISION,
                 side TEXT NOT NULL DEFAULT 'loss',
                 sufficient INTEGER NOT NULL DEFAULT 0)""",
             "CREATE UNIQUE INDEX IF NOT EXISTS user_rules_unique ON user_rules (user_key, symbol, kind, COALESCE(value, -1))",
             """CREATE TABLE IF NOT EXISTS user_alert_state (
                 user_key TEXT NOT NULL,
                 symbol TEXT NOT NULL,
                 state TEXT NOT NULL,
                 as_of TEXT NOT NULL,
                 PRIMARY KEY (user_key, symbol))""",
             """CREATE TABLE IF NOT EXISTS user_alert_log (
                 id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                 as_of TEXT,
                 message TEXT NOT NULL)"""),
]


def copy_legacy(c: Conn, owner: str) -> None:
    """Chép danh mục, quy tắc, cảnh báo của bảng một người dùng (trước #34) sang bảng theo người dùng, cho `owner`."""
    if c.execute("SELECT COUNT(*) FROM user_holdings").fetchone()[0] or c.execute("SELECT COUNT(*) FROM user_rules").fetchone()[0]:
        return   # đã có dữ liệu theo người dùng: không chép lại
    c.execute("INSERT INTO user_holdings (user_key, symbol, quantity, cost, bought_on, alerts_enabled) "
              "SELECT ?, symbol, quantity, cost, bought_on, alerts_enabled FROM holdings", (owner,))
    c.execute("INSERT INTO user_rules (id, user_key, symbol, kind, value, side, sufficient) "
              "SELECT id, ?, symbol, kind, value, side, sufficient FROM rules", (owner,))
    c.execute("INSERT INTO user_alert_state (user_key, symbol, state, as_of) SELECT ?, symbol, state, as_of FROM alert_state", (owner,))
    c.execute("INSERT INTO user_alert_log (user_key, sent_at, as_of, message) "
              "SELECT ?, sent_at, as_of, message FROM alert_log ORDER BY id", (owner,))
    reset_identity(c, "user_rules")


def migrations(owner: str) -> list[Migration]:
    """Các bước schema; bước 6 gán danh mục, quy tắc, cảnh báo cũ (một người dùng) cho `owner`."""
    return [*_LEGACY_STEPS, Migration(6, "chép dữ liệu cũ cho chủ dữ liệu", lambda c: copy_legacy(c, owner)),
            # #38: quy tắc cũ không xét khối lượng, chỉ cần một phiên
            add_column_step(7, "khối lượng của quy tắc đóng cửa dưới", "user_rules", "vol_min", "DOUBLE PRECISION NOT NULL DEFAULT 0"),
            add_column_step(8, "số phiên nằm dưới của quy tắc", "user_rules", "min_sessions", "INTEGER NOT NULL DEFAULT 1"),
            sql_step(9, "bộ quy tắc dùng chung",
                     """CREATE TABLE IF NOT EXISTS user_rule_sets (
                         id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                         user_key TEXT NOT NULL,
                         name TEXT NOT NULL,
                         created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)""",
                     "CREATE UNIQUE INDEX IF NOT EXISTS user_rule_sets_name ON user_rule_sets (user_key, name)",
                     """CREATE TABLE IF NOT EXISTS user_rule_set_items (
                         id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                         user_key TEXT NOT NULL,
                         set_id BIGINT NOT NULL,
                         kind TEXT NOT NULL,
                         value DOUBLE PRECISION,
                         side TEXT NOT NULL DEFAULT 'loss',
                         sufficient INTEGER NOT NULL DEFAULT 0,
                         vol_min DOUBLE PRECISION NOT NULL DEFAULT 0,
                         min_sessions INTEGER NOT NULL DEFAULT 1)""",
                     "CREATE UNIQUE INDEX IF NOT EXISTS user_rule_set_items_unique ON user_rule_set_items (set_id, kind, COALESCE(value, -1))",
                     """CREATE TABLE IF NOT EXISTS user_symbol_rule_sets (
                         user_key TEXT NOT NULL,
                         symbol TEXT NOT NULL,
                         set_id BIGINT NOT NULL,
                         PRIMARY KEY (user_key, symbol, set_id))"""),
            # SMA chu kỳ tự chọn: SMA9 và SMA20 cùng biên độ là hai quy tắc khác nhau, nên chỉ mục duy nhất tính cả chu kỳ
            add_column_step(10, "chu kỳ SMA tự chọn của quy tắc", "user_rules", "period", "INTEGER NOT NULL DEFAULT 0"),
            add_column_step(11, "chu kỳ SMA tự chọn trong bộ quy tắc", "user_rule_set_items", "period", "INTEGER NOT NULL DEFAULT 0"),
            sql_step(12, "quy tắc trùng tính cả chu kỳ SMA",
                     "DROP INDEX IF EXISTS user_rules_unique",
                     "CREATE UNIQUE INDEX IF NOT EXISTS user_rules_unique ON user_rules (user_key, symbol, kind, COALESCE(value, -1), period)",
                     "DROP INDEX IF EXISTS user_rule_set_items_unique",
                     "CREATE UNIQUE INDEX IF NOT EXISTS user_rule_set_items_unique ON user_rule_set_items (set_id, kind, COALESCE(value, -1), period)"),
            # #61: chốt lãi / chốt lỗ ở Nắm giữ; quy tắc, bộ quy tắc gắn với mã lưu dạng JSON để bỏ chốt trả lại nguyên trạng
            sql_step(13, "lịch sử chốt của Nắm giữ",
                     """CREATE TABLE IF NOT EXISTS user_closed_positions (
                         id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                         user_key TEXT NOT NULL,
                         symbol TEXT NOT NULL,
                         quantity BIGINT NOT NULL,
                         cost DOUBLE PRECISION NOT NULL,
                         bought_on TEXT NOT NULL,
                         sell_date TEXT NOT NULL,
                         sell_price DOUBLE PRECISION NOT NULL,
                         side TEXT NOT NULL,
                         signal_date TEXT,
                         signal_rule TEXT,
                         signal_side TEXT,
                         rules_json TEXT NOT NULL DEFAULT '[]',
                         set_ids_json TEXT NOT NULL DEFAULT '[]',
                         alerts_enabled INTEGER NOT NULL DEFAULT 1,
                         created TEXT NOT NULL)""",
                     "CREATE INDEX IF NOT EXISTS user_closed_positions_user ON user_closed_positions (user_key)"),
            # #63: chốt một phần; lệnh cũ là bán toàn bộ (partial = 0, quantity_before để trống)
            sql_step(14, "chốt một phần",
                     "ALTER TABLE user_closed_positions ADD COLUMN IF NOT EXISTS quantity_before BIGINT",
                     "ALTER TABLE user_closed_positions ADD COLUMN IF NOT EXISTS partial INTEGER NOT NULL DEFAULT 0"),
            # #65: mua thêm ở Nắm giữ; trạng thái trước và sau lệnh để bỏ lệnh
            sql_step(15, "lệnh mua thêm",
                     """CREATE TABLE IF NOT EXISTS user_holding_buys (
                         id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                         user_key TEXT NOT NULL,
                         symbol TEXT NOT NULL,
                         buy_date TEXT NOT NULL,
                         quantity BIGINT NOT NULL CHECK (quantity > 0),
                         price DOUBLE PRECISION NOT NULL CHECK (price > 0),
                         quantity_before BIGINT NOT NULL,
                         cost_before DOUBLE PRECISION NOT NULL,
                         quantity_after BIGINT NOT NULL,
                         cost_after DOUBLE PRECISION NOT NULL,
                         created TEXT NOT NULL)""",
                     "CREATE INDEX IF NOT EXISTS user_holding_buys_user ON user_holding_buys (user_key, symbol)"),
            # #66: ghi chú lý do chốt; lệnh cũ không có ghi chú
            add_column_step(16, "ghi chú lệnh chốt", "user_closed_positions", "note", "TEXT")]


MIGRATIONS = migrations(LOCAL_USER)   # cho tài liệu và script; store dùng migrations(owner) của chính nó


class PortfolioStore:
    """Danh mục của một người dùng (`user`). Mở kết nối theo từng thao tác nên dùng được từ nhiều luồng.

    `target`: đường dẫn file SQLite, hoặc Database dùng chung (Postgres khi đặt WYCKOFF_DATABASE_URL).
    `owner`: người nhận dữ liệu cũ (trước #34) ở lần migrate đầu; mặc định là `user`.
    `for_user(key)` trả store cùng database cho người dùng khác.
    """

    def __init__(self, db: Database, user: str = LOCAL_USER, owner: str | None = None) -> None:
        self.db = db
        self.user = user
        self.owner = owner or user

    def for_user(self, user: str) -> "PortfolioStore":
        return PortfolioStore(self.db, user, self.owner)

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("portfolio", migrations(self.owner))
        with self.db.connect(write=write) as c:
            yield c

    def list(self) -> list[Holding]:
        with self._connect() as conn:
            rows = conn.execute("SELECT symbol, quantity, cost, bought_on, alerts_enabled FROM user_holdings "
                                "WHERE user_key = ? ORDER BY symbol", (self.user,)).fetchall()
        return [Holding(r[0], int(r[1]), float(r[2]), r[3], bool(r[4])) for r in rows]

    def add(self, h: Holding, limit: int | None = None) -> None:
        """`limit`: số mã tối đa (None: không giới hạn), kiểm trong cùng giao dịch có khóa theo người dùng."""
        try:
            with self._connect(write=True) as conn:
                if limit is not None:
                    conn.lock(f"portfolio:{self.user}")
                    held = conn.execute("SELECT symbol FROM user_holdings WHERE user_key = ?", (self.user,)).fetchall()
                    if len(held) >= limit and h.symbol not in {r[0] for r in held}:
                        raise PortfolioFull(h.symbol)
                conn.execute("INSERT INTO user_holdings (user_key, symbol, quantity, cost, bought_on, alerts_enabled) "
                             "VALUES (?, ?, ?, ?, ?, ?)",
                             (self.user, h.symbol, h.quantity, h.cost, h.bought_on, int(h.alerts_enabled)))
                # Lệnh mua thêm còn lại từ lần giữ trước (đã chốt hết) không thuộc vị thế mới
                conn.execute("DELETE FROM user_holding_buys WHERE user_key = ? AND symbol = ?", (self.user, h.symbol))
        except IntegrityError as exc:
            raise DuplicateHolding(h.symbol) from exc

    def update(self, h: Holding) -> bool:
        with self._connect(write=True) as conn:
            cur = conn.execute("UPDATE user_holdings SET quantity = ?, cost = ?, bought_on = ? WHERE user_key = ? AND symbol = ?",
                               (h.quantity, h.cost, h.bought_on, self.user, h.symbol))
            return cur.rowcount > 0

    def set_alerts(self, symbol: str, enabled: bool) -> bool:
        with self._connect(write=True) as conn:
            return conn.execute("UPDATE user_holdings SET alerts_enabled = ? WHERE user_key = ? AND symbol = ?",
                                (int(enabled), self.user, symbol)).rowcount > 0

    def delete(self, symbol: str) -> bool:
        with self._connect(write=True) as conn:
            conn.execute("DELETE FROM user_rules WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            conn.execute("DELETE FROM user_symbol_rule_sets WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            conn.execute("DELETE FROM user_holding_buys WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            return conn.execute("DELETE FROM user_holdings WHERE user_key = ? AND symbol = ?", (self.user, symbol)).rowcount > 0

    _RULE_COLS = "id, symbol, kind, value, side, sufficient, vol_min, min_sessions, period"

    @staticmethod
    def _rule(r: Any) -> Rule:
        return Rule(int(r[0]), r[1], r[2], None if r[3] is None else float(r[3]), r[4], bool(r[5]), float(r[6]), int(r[7]), int(r[8]))

    def rules(self) -> dict[str, list[Rule]]:
        """Mọi quy tắc, gom theo mã."""
        with self._connect() as conn:
            rows = conn.execute(f"SELECT {self._RULE_COLS} FROM user_rules WHERE user_key = ? ORDER BY id",
                                (self.user,)).fetchall()
        out: dict[str, list[Rule]] = {}
        for r in rows:
            out.setdefault(r[1], []).append(self._rule(r))
        return out

    def rule(self, rule_id: int) -> Rule | None:
        with self._connect() as conn:
            row = conn.execute(f"SELECT {self._RULE_COLS} FROM user_rules WHERE id = ? AND user_key = ?",
                               (rule_id, self.user)).fetchone()
        return self._rule(row) if row else None

    def add_rule(self, symbol: str, kind: str, value: float | None, side: str = "loss", sufficient: bool = False,
                 vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> Rule:
        try:
            with self._connect(write=True) as conn:
                rid = conn.insert("INSERT INTO user_rules (user_key, symbol, kind, value, side, sufficient, vol_min, min_sessions, period) "
                                  "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                                  (self.user, symbol, kind, value, side, int(sufficient), vol_min, min_sessions, period))
        except IntegrityError as exc:
            raise DuplicateRule(symbol) from exc
        return Rule(int(rid), symbol, kind, value, side, sufficient, vol_min, min_sessions, period)

    def update_rule(self, rule_id: int, kind: str, value: float | None, side: str = "loss", sufficient: bool = False,
                    vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> bool:
        try:
            with self._connect(write=True) as conn:
                return conn.execute("UPDATE user_rules SET kind = ?, value = ?, side = ?, sufficient = ?, vol_min = ?, min_sessions = ?, "
                                    "period = ? WHERE id = ? AND user_key = ?",
                                    (kind, value, side, int(sufficient), vol_min, min_sessions, period, rule_id, self.user)).rowcount > 0
        except IntegrityError as exc:
            raise DuplicateRule(str(rule_id)) from exc

    def delete_rule(self, rule_id: int) -> bool:
        with self._connect(write=True) as conn:
            return conn.execute("DELETE FROM user_rules WHERE id = ? AND user_key = ?", (rule_id, self.user)).rowcount > 0

    # -------------------------------------------------------------- mua thêm (#65)
    _BUY_COLS = "id, symbol, buy_date, quantity, price, quantity_before, cost_before, quantity_after, cost_after"

    @staticmethod
    def _buy(r: Any) -> Buy:
        return Buy(int(r[0]), r[1], r[2], int(r[3]), float(r[4]), int(r[5]), float(r[6]), int(r[7]), float(r[8]))

    def buy(self, symbol: str, buy_date: str, quantity: int, price: float, created: str) -> Buy | None:
        """Mua thêm `quantity` cổ phiếu giá `price`: cộng số lượng, giá vốn bình quân gia quyền; ngày mua đầu, quy tắc, bộ quy tắc,
        cảnh báo giữ nguyên. Không giữ mã thì None; ngày mua trước ngày mua đầu thì BadBuyDate."""
        if quantity < 1 or price <= 0:
            raise ValueError("Số lượng và giá mua phải lớn hơn 0.")
        with self._connect(write=True) as conn:
            conn.lock(f"portfolio:{self.user}")
            h = conn.execute("SELECT quantity, cost, bought_on FROM user_holdings WHERE user_key = ? AND symbol = ?",
                             (self.user, symbol)).fetchone()
            if h is None:
                return None
            if buy_date < h[2]:
                raise BadBuyDate(symbol)
            before_q, before_c = int(h[0]), float(h[1])
            after_q = before_q + int(quantity)
            after_c = round((before_q * before_c + int(quantity) * float(price)) / after_q, 4)
            conn.execute("UPDATE user_holdings SET quantity = ?, cost = ? WHERE user_key = ? AND symbol = ?",
                         (after_q, after_c, self.user, symbol))
            bid = conn.insert("INSERT INTO user_holding_buys (user_key, symbol, buy_date, quantity, price, quantity_before, cost_before, "
                              "quantity_after, cost_after, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                              (self.user, symbol, buy_date, int(quantity), float(price), before_q, before_c, after_q, after_c, created))
        return Buy(int(bid), symbol, buy_date, int(quantity), float(price), before_q, before_c, after_q, after_c)

    def buys(self) -> dict[str, list[Buy]]:
        """Lệnh mua thêm, gom theo mã, mới trước."""
        with self._connect() as conn:
            rows = conn.execute(f"SELECT {self._BUY_COLS} FROM user_holding_buys WHERE user_key = ? ORDER BY id DESC",
                                (self.user,)).fetchall()
        out: dict[str, list[Buy]] = {}
        for r in rows:
            out.setdefault(r[1], []).append(self._buy(r))
        return out

    def undo_buy(self, buy_id: int) -> str | None:
        """Bỏ lệnh mua thêm: trả số lượng, giá vốn về trước lệnh. Chỉ được khi mã chưa đổi sau lệnh (số lượng, giá vốn còn
        đúng như sau lệnh và không có lệnh mua thêm mới hơn), nếu không thì HoldingChanged. Không có lệnh thì None."""
        with self._connect(write=True) as conn:
            conn.lock(f"portfolio:{self.user}")
            row = conn.execute(f"SELECT {self._BUY_COLS} FROM user_holding_buys WHERE user_key = ? AND id = ?",
                               (self.user, buy_id)).fetchone()
            if row is None:
                return None
            b = self._buy(row)
            h = conn.execute("SELECT quantity, cost FROM user_holdings WHERE user_key = ? AND symbol = ?",
                             (self.user, b.symbol)).fetchone()
            later = conn.execute("SELECT COUNT(*) FROM user_holding_buys WHERE user_key = ? AND symbol = ? AND id > ?",
                                 (self.user, b.symbol, buy_id)).fetchone()[0]
            if h is None or later or int(h[0]) != b.quantity_after or abs(float(h[1]) - b.cost_after) > 1e-9:
                raise HoldingChanged(b.symbol)
            conn.execute("UPDATE user_holdings SET quantity = ?, cost = ? WHERE user_key = ? AND symbol = ?",
                         (b.quantity_before, b.cost_before, self.user, b.symbol))
            conn.execute("DELETE FROM user_holding_buys WHERE user_key = ? AND id = ?", (self.user, buy_id))
        return b.symbol

    # -------------------------------------------------------------- chốt lãi, chốt lỗ (#61)
    _CLOSED_COLS = ("id, symbol, quantity, cost, bought_on, sell_date, sell_price, side, signal_date, signal_rule, signal_side, "
                    "rules_json, set_ids_json, alerts_enabled, quantity_before, partial, note")

    def close(self, symbol: str, sell_date: str, sell_price: float, side: str, signal: tuple[str, str, str] | None,
              created: str, quantity: int | None = None, note: str | None = None) -> int | None:
        """Chốt `quantity` cổ phiếu của mã (mặc định toàn bộ), ghi lịch sử kèm quy tắc và bộ quy tắc đang gắn. Bán toàn bộ thì
        bỏ mã khỏi Nắm giữ (thôi cảnh báo); bán một phần (#63) thì chỉ giảm số lượng, giá vốn, quy tắc, cảnh báo giữ nguyên.
        Không giữ mã này thì None; số lượng ngoài khoảng 1 tới số đang giữ thì BadQuantity. `note`: ghi chú lý do chốt (#66)."""
        note = clean_note(note)
        with self._connect(write=True) as conn:
            conn.lock(f"portfolio:{self.user}")
            h = conn.execute("SELECT quantity, cost, bought_on, alerts_enabled FROM user_holdings WHERE user_key = ? AND symbol = ?",
                             (self.user, symbol)).fetchone()
            if h is None:
                return None
            held = int(h[0])
            sold = held if quantity is None else int(quantity)
            if not 1 <= sold <= held:
                raise BadQuantity(symbol)
            partial = sold < held
            rules = conn.execute(f"SELECT {self._RULE_COLS} FROM user_rules WHERE user_key = ? AND symbol = ? ORDER BY id",
                                 (self.user, symbol)).fetchall()
            set_ids = [int(r[0]) for r in conn.execute("SELECT set_id FROM user_symbol_rule_sets WHERE user_key = ? AND symbol = ? "
                                                         "ORDER BY set_id", (self.user, symbol)).fetchall()]
            snapshot = [{k: v for k, v in asdict(self._rule(r)).items() if k not in ("id", "symbol")} for r in rules]
            cid = conn.insert("INSERT INTO user_closed_positions (user_key, symbol, quantity, cost, bought_on, sell_date, sell_price, side, "
                              "signal_date, signal_rule, signal_side, rules_json, set_ids_json, alerts_enabled, created, "
                              "quantity_before, partial, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                              (self.user, symbol, sold, float(h[1]), h[2], sell_date, sell_price, side,
                               *(signal or (None, None, None)), json.dumps(snapshot, ensure_ascii=False), json.dumps(set_ids),
                               int(h[3]), created, held, int(partial), note))
            if partial:   # quy tắc lưu kèm chỉ để hiện và so sánh; mã, quy tắc, cảnh báo ở lại Nắm giữ
                conn.execute("UPDATE user_holdings SET quantity = ? WHERE user_key = ? AND symbol = ?", (held - sold, self.user, symbol))
                return int(cid)
            conn.execute("DELETE FROM user_rules WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            conn.execute("DELETE FROM user_symbol_rule_sets WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            conn.execute("DELETE FROM user_holdings WHERE user_key = ? AND symbol = ?", (self.user, symbol))
        return int(cid)

    def closed(self) -> list[ClosedPosition]:
        """Lịch sử chốt, mới chốt trước."""
        with self._connect() as conn:
            rows = conn.execute(f"SELECT {self._CLOSED_COLS} FROM user_closed_positions WHERE user_key = ? "
                                "ORDER BY sell_date DESC, id DESC", (self.user,)).fetchall()
        out = []
        for r in rows:
            rules = tuple(Rule(0, r[1], **x) for x in json.loads(r[11] or "[]"))
            out.append(ClosedPosition(int(r[0]), r[1], int(r[2]), float(r[3]), r[4], r[5], float(r[6]), r[7],
                                      (r[8], r[9] or "", r[10] or "loss") if r[8] else None, rules,
                                      tuple(int(x) for x in json.loads(r[12] or "[]")), bool(r[13]),
                                      None if r[14] is None else int(r[14]), bool(r[15]), r[16]))
        return out

    def set_note(self, closed_id: int, note: str | None) -> bool:
        """Sửa hoặc xóa ghi chú của một lệnh chốt (#66); lệnh không có hoặc của người khác thì False."""
        note = clean_note(note)
        with self._connect(write=True) as conn:
            return conn.execute("UPDATE user_closed_positions SET note = ? WHERE user_key = ? AND id = ?",
                                (note, self.user, closed_id)).rowcount > 0

    def reopen(self, closed_id: int, limit: int | None = None) -> str | None:
        """Bỏ lệnh chốt. Bán toàn bộ: trả mã về Nắm giữ cùng quy tắc và bộ quy tắc (bộ đã xóa thì bỏ qua); đang giữ lại mã đó
        thì DuplicateHolding; đủ số mã thì PortfolioFull. Bán một phần (#63): cộng lại số lượng vào mã đang giữ, giá vốn bình
        quân gia quyền; mã không còn giữ thì HoldingGone. Không có lệnh thì None."""
        with self._connect(write=True) as conn:
            conn.lock(f"portfolio:{self.user}")
            row = conn.execute(f"SELECT {self._CLOSED_COLS} FROM user_closed_positions WHERE user_key = ? AND id = ?",
                               (self.user, closed_id)).fetchone()
            if row is None:
                return None
            symbol = row[1]
            if row[15]:
                h = conn.execute("SELECT quantity, cost FROM user_holdings WHERE user_key = ? AND symbol = ?",
                                 (self.user, symbol)).fetchone()
                if h is None:
                    raise HoldingGone(symbol)
                qty = int(h[0]) + int(row[2])
                cost = (int(h[0]) * float(h[1]) + int(row[2]) * float(row[3])) / qty
                conn.execute("UPDATE user_holdings SET quantity = ?, cost = ? WHERE user_key = ? AND symbol = ?",
                             (qty, round(cost, 4), self.user, symbol))
                conn.execute("DELETE FROM user_closed_positions WHERE user_key = ? AND id = ?", (self.user, closed_id))
                return symbol
            held = {r[0] for r in conn.execute("SELECT symbol FROM user_holdings WHERE user_key = ?", (self.user,)).fetchall()}
            if symbol in held:
                raise DuplicateHolding(symbol)
            if limit is not None and len(held) >= limit:
                raise PortfolioFull(symbol)
            conn.execute("INSERT INTO user_holdings (user_key, symbol, quantity, cost, bought_on, alerts_enabled) VALUES (?, ?, ?, ?, ?, ?)",
                         (self.user, symbol, int(row[2]), float(row[3]), row[4], int(row[13])))
            conn.execute("DELETE FROM user_rules WHERE user_key = ? AND symbol = ?", (self.user, symbol))   # quy tắc mồ côi nếu có
            for x in json.loads(row[11] or "[]"):
                conn.execute("INSERT INTO user_rules (user_key, symbol, kind, value, side, sufficient, vol_min, min_sessions, period) "
                             "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                             (self.user, symbol, x["kind"], x["value"], x["side"], int(x["sufficient"]), x["vol_min"],
                              x["min_sessions"], x["period"]))
            for sid in json.loads(row[12] or "[]"):
                if self._owns_set(conn, int(sid)):
                    conn.execute("INSERT INTO user_symbol_rule_sets (user_key, symbol, set_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                                 (self.user, symbol, int(sid)))
            conn.execute("DELETE FROM user_closed_positions WHERE user_key = ? AND id = ?", (self.user, closed_id))
        return symbol

    # -------------------------------------------------------------- bộ quy tắc (#38)
    _ITEM_COLS = "id, kind, value, side, sufficient, vol_min, min_sessions, period"

    @staticmethod
    def _item(r: Any) -> Rule:
        return Rule(int(r[0]), "", r[1], None if r[2] is None else float(r[2]), r[3], bool(r[4]), float(r[5]), int(r[6]), int(r[7]))

    def rule_sets(self) -> list[RuleSet]:
        """Mọi bộ quy tắc, theo thứ tự tạo, kèm quy tắc trong bộ và các mã đang gắn."""
        with self._connect() as conn:
            sets = conn.execute("SELECT id, name FROM user_rule_sets WHERE user_key = ? ORDER BY id", (self.user,)).fetchall()
            items = conn.execute(f"SELECT set_id, {self._ITEM_COLS} FROM user_rule_set_items WHERE user_key = ? ORDER BY id",
                                 (self.user,)).fetchall()
            links = conn.execute("SELECT set_id, symbol FROM user_symbol_rule_sets WHERE user_key = ? ORDER BY symbol",
                                 (self.user,)).fetchall()
        return [RuleSet(int(s[0]), s[1], tuple(self._item(r[1:]) for r in items if r[0] == s[0]),
                        tuple(sym for sid, sym in links if sid == s[0])) for s in sets]

    def rule_set(self, set_id: int) -> RuleSet | None:
        return next((s for s in self.rule_sets() if s.id == set_id), None)

    def _owns_set(self, conn: Conn, set_id: int) -> bool:
        return conn.execute("SELECT 1 FROM user_rule_sets WHERE id = ? AND user_key = ?", (set_id, self.user)).fetchone() is not None

    def add_rule_set(self, name: str) -> RuleSet:
        try:
            with self._connect(write=True) as conn:
                conn.lock(f"rule_sets:{self.user}")
                count = conn.execute("SELECT COUNT(*) FROM user_rule_sets WHERE user_key = ?", (self.user,)).fetchone()[0]
                if count >= MAX_RULE_SETS:
                    raise RuleSetsFull(name)
                sid = conn.insert("INSERT INTO user_rule_sets (user_key, name) VALUES (?, ?)", (self.user, name))
        except IntegrityError as exc:
            raise DuplicateRuleSet(name) from exc
        return RuleSet(int(sid), name)

    def rename_rule_set(self, set_id: int, name: str) -> bool:
        try:
            with self._connect(write=True) as conn:
                return conn.execute("UPDATE user_rule_sets SET name = ? WHERE id = ? AND user_key = ?",
                                    (name, set_id, self.user)).rowcount > 0
        except IntegrityError as exc:
            raise DuplicateRuleSet(name) from exc

    def delete_rule_set(self, set_id: int) -> bool:
        """Xóa bộ, các quy tắc trong bộ và việc gắn bộ vào các mã."""
        with self._connect(write=True) as conn:
            if not self._owns_set(conn, set_id):
                return False
            conn.execute("DELETE FROM user_rule_set_items WHERE set_id = ? AND user_key = ?", (set_id, self.user))
            conn.execute("DELETE FROM user_symbol_rule_sets WHERE set_id = ? AND user_key = ?", (set_id, self.user))
            return conn.execute("DELETE FROM user_rule_sets WHERE id = ? AND user_key = ?", (set_id, self.user)).rowcount > 0

    def add_set_rule(self, set_id: int, kind: str, value: float | None, side: str = "loss", sufficient: bool = False,
                     vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> Rule:
        try:
            with self._connect(write=True) as conn:
                conn.lock(f"rule_sets:{self.user}")
                if not self._owns_set(conn, set_id):
                    raise UnknownRuleSet(str(set_id))
                count = conn.execute("SELECT COUNT(*) FROM user_rule_set_items WHERE set_id = ?", (set_id,)).fetchone()[0]
                if count >= MAX_SET_RULES:
                    raise RuleSetsFull(str(set_id))
                rid = conn.insert("INSERT INTO user_rule_set_items (user_key, set_id, kind, value, side, sufficient, vol_min, min_sessions, "
                                  "period) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                                  (self.user, set_id, kind, value, side, int(sufficient), vol_min, min_sessions, period))
        except IntegrityError as exc:
            raise DuplicateRule(str(set_id)) from exc
        return Rule(int(rid), "", kind, value, side, sufficient, vol_min, min_sessions, period)

    def update_set_rule(self, set_id: int, rule_id: int, kind: str, value: float | None, side: str = "loss",
                        sufficient: bool = False, vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> bool:
        try:
            with self._connect(write=True) as conn:
                return conn.execute("UPDATE user_rule_set_items SET kind = ?, value = ?, side = ?, sufficient = ?, vol_min = ?, "
                                    "min_sessions = ?, period = ? WHERE id = ? AND set_id = ? AND user_key = ?",
                                    (kind, value, side, int(sufficient), vol_min, min_sessions, period, rule_id, set_id,
                                     self.user)).rowcount > 0
        except IntegrityError as exc:
            raise DuplicateRule(str(set_id)) from exc

    def delete_set_rule(self, set_id: int, rule_id: int) -> bool:
        with self._connect(write=True) as conn:
            return conn.execute("DELETE FROM user_rule_set_items WHERE id = ? AND set_id = ? AND user_key = ?",
                                (rule_id, set_id, self.user)).rowcount > 0

    def set_symbol_rule_sets(self, symbol: str, set_ids: Iterable[int]) -> bool:
        """Thay các bộ gắn vào mã. Mã không có trong danh mục -> False; bộ không phải của mình -> UnknownRuleSet."""
        ids = sorted(set(set_ids))
        with self._connect(write=True) as conn:
            if conn.execute("SELECT 1 FROM user_holdings WHERE user_key = ? AND symbol = ?", (self.user, symbol)).fetchone() is None:
                return False
            for sid in ids:
                if not self._owns_set(conn, sid):
                    raise UnknownRuleSet(str(sid))
            conn.execute("DELETE FROM user_symbol_rule_sets WHERE user_key = ? AND symbol = ?", (self.user, symbol))
            conn.executemany("INSERT INTO user_symbol_rule_sets (user_key, symbol, set_id) VALUES (?, ?, ?)",
                             [(self.user, symbol, sid) for sid in ids])
        return True

    def alert_states(self) -> dict[str, tuple[dict[str, Any], str]]:
        """Trạng thái lần cảnh báo trước của từng mã: (trạng thái, phiên)."""
        with self._connect() as conn:
            rows = conn.execute("SELECT symbol, state, as_of FROM user_alert_state WHERE user_key = ?", (self.user,)).fetchall()
        return {sym: (json.loads(state), as_of) for sym, state, as_of in rows}

    def save_alert_states(self, states: dict[str, tuple[dict[str, Any], str]]) -> None:
        """Thay toàn bộ trạng thái; mã đã bán không còn trong `states` thì bị xóa."""
        with self._connect(write=True) as conn:
            conn.execute("DELETE FROM user_alert_state WHERE user_key = ?", (self.user,))
            conn.executemany("INSERT INTO user_alert_state (user_key, symbol, state, as_of) VALUES (?, ?, ?, ?)",
                             [(self.user, sym, json.dumps(state, ensure_ascii=False), as_of) for sym, (state, as_of) in states.items()])

    def log_alert(self, as_of: str | None, message: str) -> None:
        with self._connect(write=True) as conn:
            conn.execute("INSERT INTO user_alert_log (user_key, as_of, message) VALUES (?, ?, ?)", (self.user, as_of, message))

    def alert_log(self) -> list[tuple[str | None, str]]:
        with self._connect() as conn:
            return [(r[0], r[1]) for r in conn.execute("SELECT as_of, message FROM user_alert_log WHERE user_key = ? ORDER BY id",
                                                       (self.user,)).fetchall()]


def _level_ref(kind: str, price: float, close: float) -> dict[str, Any]:
    return {"kind": kind, "price": price, "pct": round((price / close - 1) * 100, 2),
            # Mọi mức vô hiệu của hệ thống đều có dạng "đóng cửa dưới X"
            "breached": kind == "invalidate" and close < price}


def _named_levels(view: dict[str, Any]) -> list[tuple[str, float]]:
    return [(lv["type"], lv["price"]) for lv in view["levels"]
            if lv.get("price") is not None and lv["type"] in ("confirm", "invalidate")
            # Thủng đáy SC chỉ làm vùng climax kéo dài, hệ thống không coi là vô hiệu
            and "không phải vô hiệu" not in (lv.get("label") or "")]


def _range_levels(view: dict[str, Any]) -> list[tuple[str, float]]:
    p = view["phase"]
    return [(k, p[k]) for k in ("support", "resistance") if p.get(k) is not None]


def nearest_levels(view: dict[str, Any], close: float) -> dict[str, dict[str, Any] | None]:
    """Mức gần nhất ở dưới và ở trên giá. Ưu tiên mức xác nhận / vô hiệu; không có thì dùng hỗ trợ / kháng cự."""
    out: dict[str, dict[str, Any] | None] = {}
    for side, is_side, pick in (("below", lambda p: p < close, max), ("above", lambda p: p > close, min)):
        chosen = None
        for group in (_named_levels(view), _range_levels(view)):
            matches = [lv for lv in group if is_side(lv[1])]
            if matches:
                chosen = pick(matches, key=lambda lv: lv[1])
                break
        out[side] = _level_ref(chosen[0], chosen[1], close) if chosen else None
    return out


def session_changes(now: dict[str, Any], prev: dict[str, Any], close: float, prev_close: float) -> list[dict[str, Any]]:
    """Những gì khác so với phiên trước: giai đoạn, pha, và các mức giá mà giá đóng cửa vừa cắt qua."""
    out: list[dict[str, Any]] = []
    if now["stage"]["title"] != prev["stage"]["title"]:
        out.append({"kind": "stage", "from": prev["stage"]["title"], "to": now["stage"]["title"]})
    if now["phase"]["title"] != prev["phase"]["title"]:
        out.append({"kind": "phase", "from": prev["phase"]["title"], "to": now["phase"]["title"]})
    seen: set[float] = set()
    for kind, price in _named_levels(now) + _range_levels(now):   # cùng một giá thì giữ tên cụ thể hơn
        if price in seen:
            continue
        seen.add(price)
        if prev_close >= price > close or prev_close <= price < close:
            out.append({"kind": "level", "level": kind, "price": price, "direction": "below" if close < price else "above",
                        "close": close, "prev_close": prev_close})
    return out


# ------------------------------------------------------------------ quy tắc bán
# Hệ thống chỉ báo đạt hay chưa kèm con số; quyết định bán thuộc về người dùng.

COST_KINDS = {"loss_pct", "profit_pct"}
VALUE_KINDS = COST_KINDS | {"close_below"}
MA_KINDS = {"below_sma_fast": "sma_fast", "below_sma_slow": "sma_slow", "below_ema_fast": "ema_fast", "below_ema_slow": "ema_slow",
            "below_sma_n": "sma_n"}   # sma_n: SMA chu kỳ tự chọn, chu kỳ ở `Rule.period`
SMA_PERIOD_RANGE = (2, 250)   # chu kỳ SMA tự chọn, số phiên
STAGE_KINDS = {"stage_distribution": ("Distribution", "distribution"), "stage_markdown": ("Markdown", "down")}
# #38: loại cần nhập số, và loại không cần
NUMBER_KINDS = {"trailing_pct", "held_sessions", "pl_below", "volume_down", "exhaustion_gap", "rs_weak"}
PLAIN_KINDS = {"below_support", "max_volume_down", "below_max_volume_down_low"}
# Quy tắc dạng "đóng cửa dưới một mức": nhận thêm điều kiện khối lượng và số phiên nằm dưới
BELOW_KINDS = {"close_below", "below_invalidate", "below_support", "below_max_volume_down_low"} | set(MA_KINDS)
RULE_KINDS = VALUE_KINDS | set(MA_KINDS) | set(STAGE_KINDS) | {"below_invalidate"} | NUMBER_KINDS | PLAIN_KINDS
FIXED_SIDE = {"loss_pct": "loss", "profit_pct": "profit"}   # hai loại này tự nó đã là chốt lỗ, chốt lãi
RULE_SIDES = {"profit", "loss"}

HOLD_NEAR_SESSIONS = 3        # nắm giữ đủ N phiên: còn từng này phiên trở xuống thì báo "gần đạt"
VOLUME_WINDOW = 5             # phiên giảm khối lượng lớn: xét trong từng này phiên gần nhất
MAX_VOLUME_MIN_HELD = 10      # khối lượng lớn nhất từ lúc mua: chỉ xét khi đã nắm giữ từng này phiên
GAP_RUN_SESSIONS = 20         # khoảng trống kiệt sức: đợt tăng tính trong từng này phiên trước gap
GAP_VOL_RATIO = 1.5           # khối lượng phiên gap ít nhất từng này lần trung bình
GAP_FILL_SESSIONS = 5         # gap phải bị lấp trong từng này phiên, quá hạn thì không còn là ứng viên
RS_CHANGE_SESSIONS = 60       # RS yếu: thay đổi RS trong từng này phiên
MAX_VOL_MIN = 50.0
MAX_MIN_SESSIONS = 250


def rule_catalog(sma_periods: tuple[int, int], ema_periods: tuple[int, int]) -> list[dict[str, Any]]:
    """Các loại quy tắc cho form: mỗi nhóm một danh sách, `value_label` khác None nghĩa là cần nhập số.
    `below_options`: có thêm hai ô khối lượng và số phiên nằm dưới."""
    f, s = sma_periods
    ef, es = ema_periods
    below = {"below_options": True}
    offset = {"value_label": "Dưới đường bao nhiêu (%)", "default_value": 0, "value_hint": "0: chỉ cần đóng cửa dưới đường. -4: đóng cửa dưới đường 4%.", **below}
    return [
        {"group": "Theo giá vốn", "kinds": [
            {"kind": "loss_pct", "label": "Lỗ quá (%)", "value_label": "Mức lỗ (%)", "fixed_side": "loss"},
            {"kind": "profit_pct", "label": "Lãi đạt (%)", "value_label": "Mức lãi (%)", "fixed_side": "profit"},
            {"kind": "pl_below", "label": "Lãi dưới (%)", "value_label": "Mức lãi (%)", "default_value": 5,
             "value_hint": "Đạt khi lãi dưới mức này, kể cả khi đang lỗ. 0: đang lỗ. Đặt cùng \"Nắm giữ đủ N phiên\" để dừng theo thời gian."},
        ]},
        {"group": "Theo đỉnh và thời gian nắm giữ", "kinds": [
            {"kind": "trailing_pct", "label": "Giảm từ đỉnh kể từ lúc mua (%)", "value_label": "Mức giảm từ đỉnh (%)", "default_value": 10,
             "value_hint": "Đỉnh là giá đóng cửa cao nhất từ ngày mua."},
            {"kind": "held_sessions", "label": "Nắm giữ đủ số phiên", "value_label": "Số phiên", "default_value": 20, "value_step": 1},
        ]},
        {"group": "Theo mức giá", "kinds": [
            {"kind": "close_below", "label": "Đóng cửa dưới mức giá tự nhập", "value_label": "Mức giá (nghìn đồng)", **below},
        ]},
        {"group": "Theo đường trung bình", "kinds": [
            {"kind": "below_sma_fast", "label": f"Đóng cửa dưới SMA{f}", "line": f"SMA{f}", **offset},
            {"kind": "below_sma_n", "label": "Đóng cửa dưới SMA chu kỳ tự chọn", "line": "SMA", "period_label": "Chu kỳ SMA (phiên)",
             "default_period": 9, "period_min": SMA_PERIOD_RANGE[0], "period_max": SMA_PERIOD_RANGE[1], **offset},
            {"kind": "below_sma_slow", "label": f"Đóng cửa dưới SMA{s}", "line": f"SMA{s}", **offset},
            {"kind": "below_ema_fast", "label": f"Đóng cửa dưới EMA{ef}", "line": f"EMA{ef}", **offset},
            {"kind": "below_ema_slow", "label": f"Đóng cửa dưới EMA{es}", "line": f"EMA{es}", **offset},
        ]},
        {"group": "Theo cấu trúc Wyckoff", "kinds": [
            {"kind": "below_invalidate", "label": "Đóng cửa dưới mức vô hiệu", "value_label": None, **below},
            {"kind": "below_support", "label": "Đóng cửa dưới hỗ trợ của trading range", "value_label": None, **below},
            {"kind": "stage_distribution", "label": "Giai đoạn là Distribution", "value_label": None},
            {"kind": "stage_markdown", "label": "Giai đoạn là Markdown", "value_label": None},
        ]},
        {"group": "Theo khối lượng và khoảng trống giá", "kinds": [
            {"kind": "volume_down", "label": "Phiên giảm có khối lượng lớn", "value_label": "Khối lượng từ (lần trung bình)", "default_value": 2,
             "value_hint": f"Xét {VOLUME_WINDOW} phiên gần nhất, không tính phiên trước ngày mua."},
            {"kind": "max_volume_down", "label": "Phiên khối lượng lớn nhất từ lúc mua là phiên giảm", "value_label": None,
             "value_hint": f"Chỉ xét khi đã nắm giữ từ {MAX_VOLUME_MIN_HELD} phiên."},
            {"kind": "below_max_volume_down_low", "label": "Đóng cửa dưới đáy phiên giảm có khối lượng lớn nhất", "value_label": None,
             "value_hint": "Phiên giảm có khối lượng lớn nhất kể từ ngày mua.", **below},
            {"kind": "exhaustion_gap", "label": "Khoảng trống kiệt sức", "value_label": "Đợt tăng trước gap từ (%)", "default_value": 20,
             "value_hint": f"Gap tăng có khối lượng từ {vn_g(GAP_VOL_RATIO)} lần trung bình sau đợt tăng trong {GAP_RUN_SESSIONS} phiên, "
                           f"rồi bị lấp trong {GAP_FILL_SESSIONS} phiên. Chỉ là mô tả theo mẫu hình, chưa được kiểm định."},
        ]},
        {"group": "Theo thị trường", "kinds": [
            {"kind": "rs_weak", "label": "RS yếu so với chỉ số", "value_label": f"RS {RS_CHANGE_SESSIONS} phiên giảm quá (%)", "default_value": 0,
             "value_hint": f"Đạt khi RS nằm dưới đường trung bình của nó và RS {RS_CHANGE_SESSIONS} phiên giảm quá mức này. 0: chỉ cần RS giảm."},
        ]},
    ]


def _number_error(kind: str, value: float) -> str | None:
    if kind == "trailing_pct" and not 0 < value < 100:
        return "Mức giảm từ đỉnh phải lớn hơn 0 và nhỏ hơn 100%."
    if kind == "held_sessions" and (value != int(value) or not 1 <= value <= 1000):
        return "Số phiên là số nguyên từ 1 đến 1.000."
    if kind == "pl_below" and not -100 < value <= 10_000:
        return "Mức lãi phải lớn hơn -100%."
    if kind == "volume_down" and not 0 < value <= MAX_VOL_MIN:
        return f"Khối lượng tính bằng số lần trung bình, lớn hơn 0 và không quá {vn_g(MAX_VOL_MIN)}."
    if kind == "exhaustion_gap" and not 0 < value <= 1000:
        return "Mức tăng phải lớn hơn 0."
    if kind == "rs_weak" and not 0 <= value < 100:
        return "Nhập 0 hoặc số dương nhỏ hơn 100, ví dụ 5 là RS giảm quá 5%."
    return None


def validate_rule(kind: str, value: float | None, vol_min: float = 0.0, min_sessions: int = 1, period: int = 0) -> str | None:
    """Lỗi của loại / giá trị / điều kiện thêm, không có lỗi trả về None."""
    if kind not in RULE_KINDS:
        return f"Loại quy tắc không hợp lệ: {kind}."
    lo, hi = SMA_PERIOD_RANGE
    if kind == "below_sma_n" and not lo <= period <= hi:
        return f"Chu kỳ SMA là số nguyên từ {lo} đến {hi} phiên."
    if kind != "below_sma_n" and period:
        return "Chỉ quy tắc SMA chu kỳ tự chọn có chu kỳ."
    if kind not in BELOW_KINDS and (vol_min or min_sessions != 1):
        return "Loại quy tắc này không có điều kiện khối lượng, số phiên nằm dưới."
    if not 0 <= vol_min <= MAX_VOL_MIN:
        return f"Khối lượng tính bằng số lần trung bình, từ 0 đến {vn_g(MAX_VOL_MIN)}."
    if not 1 <= min_sessions <= MAX_MIN_SESSIONS:
        return f"Số phiên nằm dưới từ 1 đến {MAX_MIN_SESSIONS}."
    if kind in MA_KINDS:
        return None if value is None or -100 < value <= 0 else "Nhập 0 hoặc số âm, ví dụ -4 là đóng cửa dưới đường 4%."
    if kind == "rs_weak" and value is None:
        return None
    if kind in NUMBER_KINDS:
        return "Nhập một số." if value is None else _number_error(kind, value)
    if kind in VALUE_KINDS and (value is None or value <= 0):
        return "Nhập một số lớn hơn 0."
    if kind not in VALUE_KINDS and value is not None:
        return "Loại quy tắc này không cần nhập số."
    if kind == "loss_pct" and value >= 100:
        return "Mức lỗ phải nhỏ hơn 100%."
    if kind == "profit_pct" and value > 10_000:
        return "Mức lãi quá lớn."
    if kind == "close_below" and value > 100_000:
        return "Mức giá quá lớn, tính bằng nghìn đồng."
    return None


def normalize_rule_value(kind: str, value: float | None) -> float | None:
    """Đường trung bình, RS không nhập gì nghĩa là 0, để hai cách gửi không thành hai quy tắc khác nhau."""
    return 0.0 if (kind in MA_KINDS or kind == "rs_weak") and value is None else value


def normalize_rule_side(kind: str, side: str | None) -> str:
    """Chốt lãi hay chốt lỗ. Loại theo lãi / lỗ so với giá vốn thì cố định; loại khác mặc định chốt lỗ."""
    return FIXED_SIDE.get(kind) or side or "loss"


def _base_label(rule: Rule, catalog: list[dict[str, Any]]) -> str:
    v = rule.value
    if rule.kind == "loss_pct":
        return f"Lỗ quá {vn_g(v)}%"
    if rule.kind == "profit_pct":
        return f"Lãi đạt {vn_g(v)}%"
    if rule.kind == "pl_below":
        return f"Lãi dưới {vn_g(v)}%"
    if rule.kind == "close_below":
        return f"Đóng cửa dưới {vn_num(v)}"
    if rule.kind == "trailing_pct":
        return f"Giảm {vn_g(v)}% từ đỉnh kể từ lúc mua"
    if rule.kind == "held_sessions":
        return f"Nắm giữ đủ {vn_g(v)} phiên"
    if rule.kind == "volume_down":
        return f"Phiên giảm có khối lượng từ {vn_g(v)} lần trung bình"
    if rule.kind == "exhaustion_gap":
        return f"Khoảng trống kiệt sức sau đợt tăng {vn_g(v)}%"
    if rule.kind == "rs_weak":
        return f"RS yếu so với chỉ số, RS {RS_CHANGE_SESSIONS} phiên giảm quá {vn_g(v)}%" if v else "RS yếu so với chỉ số"
    if rule.kind == "below_sma_n":
        label = f"Đóng cửa dưới SMA{rule.period}"
    else:
        label = next(k["label"] for g in catalog for k in g["kinds"] if k["kind"] == rule.kind)
    return f"{label} {vn_g(abs(v))}%" if rule.kind in MA_KINDS and v else label


def rule_label(rule: Rule, catalog: list[dict[str, Any]]) -> str:
    """Tên quy tắc như hiển thị: loại, giá trị và điều kiện thêm."""
    label = _base_label(rule, catalog)
    if rule.vol_min:
        label += f" · khối lượng từ {vn_g(rule.vol_min)} lần"
    if rule.min_sessions > 1:
        label += f" · {rule.min_sessions} phiên"
    return label


def _streak(dates: list[str], flags: list[bool], bought_on: str) -> tuple[str, int] | None:
    """Phiên đầu của chuỗi đạt liên tục đến phiên cuối, chỉ tính từ ngày mua. Phiên cuối chưa đạt -> None."""
    if not flags[-1]:
        return None
    i = len(flags) - 1
    while i > 0 and flags[i - 1] and dates[i - 1] >= bought_on:
        i -= 1
    return dates[i], len(flags) - i


def _start(dates: list[str], bought_on: str) -> int:
    """Phiên đầu tiên từ ngày mua; ngày mua sau phiên cuối -> len(dates) (chưa nắm giữ phiên nào)."""
    return next((i for i, d in enumerate(dates) if d >= bought_on), len(dates))


def _vn_date(iso: str) -> str:
    return date.fromisoformat(iso).strftime("%d/%m/%Y")


def _ma_series(view: dict[str, Any], name: str, sma_periods: tuple[int, int], period: int = 0) -> list[float | None]:
    bars = view["bars"]
    if name.startswith("ema"):
        return [b[name] for b in bars]
    n = period if name == "sma_n" else sma_periods[0 if name == "sma_fast" else 1]
    sma = pd.Series([b["c"] for b in bars], dtype=float).rolling(n, min_periods=n).mean()
    return [None if pd.isna(x) else float(x) for x in sma]


def _stage_kind(view: dict[str, Any]) -> str | None:
    segments = view.get("stage_segments") or []
    return segments[-1]["kind"] if segments else None


def _met_from_flags(out: dict[str, Any], dates: list[str], flags: list[bool], bought_on: str) -> bool:
    streak = _streak(dates, flags, bought_on)
    if streak:
        out.update(met=True, since=streak[0], sessions=streak[1], fresh=streak[1] == 1)
    return bool(streak)


def _eval_held(out: dict[str, Any], rule: Rule, dates: list[str], bought_on: str) -> dict[str, Any]:
    s = _start(dates, bought_on)
    held, n = len(dates) - s, int(rule.value)
    out.update(now=held, now_type="sessions", threshold=n, detail=f"{held}/{n} phiên")
    if held >= n:
        sessions = held - n + 1
        out.update(met=True, since=dates[s + n - 1], sessions=sessions, fresh=sessions == 1, detail=f"đã nắm giữ {held} phiên")
    else:
        out["near"] = n - held <= HOLD_NEAR_SESSIONS
    return out


def _down(closes: list[float], i: int) -> bool:
    return i > 0 and closes[i] < closes[i - 1]


def _change(closes: list[float], i: int) -> float:
    return (closes[i] / closes[i - 1] - 1) * 100


def _eval_volume_down(out: dict[str, Any], rule: Rule, bars: list[dict[str, Any]], dates: list[str], closes: list[float],
                      bought_on: str) -> dict[str, Any]:
    n = len(bars)
    s = _start(dates, bought_on)

    def hits_until(last: int) -> list[int]:
        lo = max(s, last - VOLUME_WINDOW + 1, 1)
        return [i for i in range(lo, last + 1) if _down(closes, i) and (bars[i].get("vr") or 0) >= rule.value]

    hits = hits_until(n - 1)
    out.update(now_type="ratio", now=None, threshold=rule.value)
    if hits:
        i = hits[-1]
        out.update(now=bars[i].get("vr"), reference_date=dates[i], met=True, since=dates[hits[0]], sessions=n - hits[0],
                   fresh=hits[0] == n - 1 and not hits_until(n - 2),
                   detail=f"Phiên {_vn_date(dates[i])}: giảm {vn_num(abs(_change(closes, i)))}%, khối lượng {vn_num(bars[i].get('vr'))} lần trung bình")
        return out
    downs = [i for i in range(max(s, n - VOLUME_WINDOW, 1), n) if _down(closes, i) and bars[i].get("vr") is not None]
    if downs:
        i = max(downs, key=lambda k: bars[k]["vr"])
        out.update(now=bars[i]["vr"], reference_date=dates[i],
                   detail=f"Phiên giảm có khối lượng lớn nhất trong {VOLUME_WINDOW} phiên: {vn_num(bars[i]['vr'])} lần trung bình")
    else:
        out["detail"] = f"Không có phiên giảm trong {VOLUME_WINDOW} phiên gần nhất"
    return out


def _eval_max_volume_down(out: dict[str, Any], bars: list[dict[str, Any]], dates: list[str], closes: list[float],
                          bought_on: str) -> dict[str, Any]:
    n = len(bars)
    s = _start(dates, bought_on)
    held = n - s
    out.update(now_type="ratio", now=None)
    if held < MAX_VOLUME_MIN_HELD:
        out["note"] = f"Cần nắm giữ từ {MAX_VOLUME_MIN_HELD} phiên, đang {held} phiên"
        return out
    # Phiên khối lượng lớn nhất tính đến từng phiên (phiên trước nếu bằng nhau), để biết "đạt từ"
    flags, top = [False] * n, s
    for i in range(s, n):
        if bars[i]["v"] > bars[top]["v"]:
            top = i
        flags[i] = i - s + 1 >= MAX_VOLUME_MIN_HELD and _down(closes, top)
    down = _down(closes, top)
    move = f"{'giảm' if down else 'tăng'} {vn_num(abs(_change(closes, top)))}%" if top > 0 else "phiên đầu dữ liệu"
    out.update(now=bars[top].get("vr"), reference_date=dates[top],
               detail=f"Phiên {_vn_date(dates[top])}: khối lượng {vn_num(bars[top].get('vr'))} lần trung bình, {move}")
    _met_from_flags(out, dates, flags, bought_on)
    return out


def _exhaustion_gap(bars: list[dict[str, Any]], closes: list[float], s: int, run_min: float) -> tuple[int, float, float, int | None] | None:
    """Gap kiệt sức gần nhất từ ngày mua: (phiên gap, mép gap, mức tăng %, phiên lấp gap hoặc None khi còn chờ).
    Gap chưa lấp mà quá hạn thì bỏ qua, xét gap trước đó."""
    n = len(bars)
    for g in range(n - 1, max(s, GAP_RUN_SESSIONS, 1) - 1, -1):
        edge = bars[g - 1]["h"]
        if not (bars[g]["l"] > edge and (bars[g].get("vr") or 0) >= GAP_VOL_RATIO):
            continue
        run = (closes[g - 1] / min(closes[g - GAP_RUN_SESSIONS:g]) - 1) * 100
        if run < run_min:
            continue
        fill = next((f for f in range(g + 1, min(g + GAP_FILL_SESSIONS, n - 1) + 1) if closes[f] < edge), None)
        if fill is None and n - 1 - g > GAP_FILL_SESSIONS:
            continue
        return g, edge, run, fill
    return None


def _eval_rs(out: dict[str, Any], rule: Rule, bars: list[dict[str, Any]], dates: list[str], bought_on: str) -> dict[str, Any]:
    rs = [b.get("rs") for b in bars]
    sma = [b.get("rs_sma") for b in bars]
    w = RS_CHANGE_SESSIONS
    x = rule.value or 0
    chg = [(rs[i] / rs[i - w] - 1) * 100 if i >= w and rs[i] is not None and rs[i - w] else None for i in range(len(bars))]
    out.update(now_type="pct", now=None, threshold_text=f"RS {w} phiên giảm quá {vn_g(x)}%, RS dưới đường trung bình" if x
               else "RS giảm và dưới đường trung bình")
    if chg[-1] is None or sma[-1] is None:
        out["note"] = "Chưa có dữ liệu RS so với chỉ số"
        return out
    flags = [c is not None and m is not None and r < m and c <= -x for r, m, c in zip(rs, sma, chg)]
    vs = (rs[-1] / sma[-1] - 1) * 100
    out.update(now=round(chg[-1], 1), reference=round(vs, 2),
               detail=f"RS {w} phiên {'+' if chg[-1] > 0 else ''}{vn_num(chg[-1], 1)}%, RS {'dưới' if vs < 0 else 'trên'} đường trung bình {vn_num(abs(vs))}%")
    if not _met_from_flags(out, dates, flags, bought_on):
        out["near"] = vs < 0 or abs(round(vs, 2)) <= NEAR_RULE_PCT
    return out


def _finish_below(out: dict[str, Any], rule: Rule, bars: list[dict[str, Any]], dates: list[str], flags: list[bool],
                  bought_on: str) -> None:
    """Quy tắc "đóng cửa dưới một mức" kèm điều kiện khối lượng và số phiên nằm dưới (mặc định không đổi gì)."""
    streak = _streak(dates, flags, bought_on)
    if streak is None:
        return
    n = streak[1]
    i0 = len(dates) - n
    j = i0   # phiên đầu tiên thực sự xuống dưới mức, kể cả trước ngày mua, để xét khối lượng
    while j > 0 and flags[j - 1]:
        j -= 1
    vr = bars[j].get("vr")
    parts = []
    vol_ok = rule.vol_min <= 0 or (vr is not None and vr >= rule.vol_min)
    if rule.min_sessions > 1:
        parts.append(f"dưới mức {min(n, rule.min_sessions)}/{rule.min_sessions} phiên")
    if rule.vol_min > 0:
        parts.append(f"khối lượng phiên {_vn_date(dates[j])} {'chưa có' if vr is None else vn_num(vr)} lần trung bình"
                     + ("" if vol_ok else f", cần từ {vn_g(rule.vol_min)} lần"))
    if parts:
        text = ", ".join(parts)
        out["detail"] = text[0].upper() + text[1:]
    if vol_ok and n >= rule.min_sessions:
        sessions = n - rule.min_sessions + 1
        out.update(met=True, since=dates[i0 + rule.min_sessions - 1], sessions=sessions, fresh=sessions == 1)
    else:
        out["near"] = vol_ok   # đã dưới mức, chỉ còn thiếu số phiên
    out["below"] = True


def evaluate_rule(rule: Rule, h: Holding, view: dict[str, Any], prev_view: dict[str, Any] | None,
                  catalog: list[dict[str, Any]], sma_periods: tuple[int, int] = (50, 200)) -> dict[str, Any]:
    """Trạng thái của một quy tắc tại phiên cuối. Chỉ tính theo giá đóng cửa (đáy, đỉnh phiên chỉ dùng làm mức tham chiếu)."""
    bars = view["bars"]
    dates = [b["t"] for b in bars]
    closes = [b["c"] for b in bars]
    close = closes[-1]
    out: dict[str, Any] = {**asdict(rule), "label": rule_label(rule, catalog), "now": close, "now_type": "price",
                           "threshold": None, "threshold_text": None, "reference": None, "reference_date": None,
                           "detail": None, "met": False, "fresh": False, "near": False, "since": None, "sessions": None,
                           "gap_pct": None, "note": None, "error": None, **_group_fields(rule, None)}

    if rule.kind in STAGE_KINDS:
        name, seg_kind = STAGE_KINDS[rule.kind]
        out.update(now=view["stage"]["title"], now_type="text", threshold_text=name)
        if _stage_kind(view) == seg_kind:   # "tiềm năng" và "đang hình thành" chưa tính là đạt
            first = view["stage_segments"][-1]["i0"]
            since = max(dates[first], h.bought_on) if h.bought_on <= dates[-1] else dates[-1]
            out.update(met=True, since=since, sessions=sum(d >= since for d in dates),
                       fresh=prev_view is not None and _stage_kind(prev_view) != seg_kind)
        else:   # giai đoạn đang hình thành hoặc còn tiềm năng là bước ngay trước khi đạt
            out["near"] = _stage_kind(view) in (f"{seg_kind}_potential", f"{seg_kind}_developing")
        return out
    if rule.kind == "held_sessions":
        return _eval_held(out, rule, dates, h.bought_on)
    if rule.kind == "volume_down":
        return _eval_volume_down(out, rule, bars, dates, closes, h.bought_on)
    if rule.kind == "max_volume_down":
        return _eval_max_volume_down(out, bars, dates, closes, h.bought_on)
    if rule.kind == "rs_weak":
        return _eval_rs(out, rule, bars, dates, h.bought_on)

    if rule.kind in COST_KINDS | {"pl_below"}:
        factor = 1 - rule.value / 100 if rule.kind == "loss_pct" else 1 + rule.value / 100
        threshold = h.cost * factor
        flags = [c <= threshold if rule.kind == "loss_pct" else c >= threshold if rule.kind == "profit_pct" else c < threshold
                 for c in closes]
        out.update(now=round((close / h.cost - 1) * 100, 2), now_type="pct")
    elif rule.kind == "trailing_pct":
        s = _start(dates, h.bought_on)
        if s >= len(dates):
            out["note"] = "Chưa có phiên nào từ ngày mua"
            return out
        factor, peak, top, flags = 1 - rule.value / 100, closes[s], s, [False] * len(closes)
        for i in range(s, len(closes)):   # đỉnh tính đến từng phiên, để biết "đạt từ"
            if closes[i] > peak:
                peak, top = closes[i], i
            flags[i] = closes[i] <= peak * factor
        threshold = peak * factor
        out.update(reference=peak, reference_date=dates[top], detail=f"Đỉnh {vn_num(peak)} ngày {_vn_date(dates[top])}")
    elif rule.kind == "exhaustion_gap":
        gap = _exhaustion_gap(bars, closes, _start(dates, h.bought_on), rule.value)
        if gap is None:
            out["detail"] = "Chưa có khoảng trống kiệt sức từ ngày mua"
            return out
        g, threshold, run, fill = gap
        out.update(reference_date=dates[g], detail=f"Gap tăng {_vn_date(dates[g])} sau đợt tăng {vn_num(run, 1)}%, "
                                                     + ("chưa lấp" if fill is None else f"lấp ngày {_vn_date(dates[fill])}"))
        flags = [fill is not None and i >= fill and c < threshold for i, c in enumerate(closes)]
    elif rule.kind == "close_below":
        threshold = rule.value
        flags = [c < threshold for c in closes]
    elif rule.kind in ("below_invalidate", "below_support"):
        if rule.kind == "below_invalidate":
            levels = [p for kind, p in _named_levels(view) if kind == "invalidate"]
            # Mức của phiên cuối; "đạt từ" tính theo mức này vì không lưu lại mức của các phiên trước
            level = max(levels) if levels else None
        else:
            level = view["phase"].get("support")
        if level is None:
            out["note"] = "Cấu trúc hiện tại chưa có mức vô hiệu" if rule.kind == "below_invalidate" else "Không có trading range hiện tại"
            return out
        threshold = level
        flags = [c < threshold for c in closes]
    elif rule.kind == "below_max_volume_down_low":
        s = _start(dates, h.bought_on)
        downs = [i for i in range(max(s, 1), len(bars)) if _down(closes, i)]
        if not downs:
            out["note"] = "Chưa có phiên giảm nào từ ngày mua"
            return out
        ref = max(downs, key=lambda i: (bars[i]["v"], -i))
        threshold = bars[ref]["l"]
        out.update(reference_date=dates[ref],
                   detail=f"Phiên {_vn_date(dates[ref])}: giảm {vn_num(abs(_change(closes, ref)))}%, đáy {vn_num(threshold)}, "
                          f"khối lượng {vn_num(bars[ref].get('vr'))} lần trung bình")
        flags = [i > ref and c < threshold for i, c in enumerate(closes)]
    else:
        ma = _ma_series(view, MA_KINDS[rule.kind], sma_periods, rule.period)
        if ma[-1] is None:
            out["note"] = "Chưa đủ dữ liệu để tính đường trung bình"
            return out
        factor = 1 + (rule.value or 0) / 100   # -4 -> đóng cửa dưới đường 4%
        threshold = ma[-1] * factor
        out["reference"] = round(ma[-1], 2)
        flags = [m is not None and c < m * factor for c, m in zip(closes, ma)]

    out["threshold"] = round(threshold, 2)
    if rule.kind in BELOW_KINDS:
        _finish_below(out, rule, bars, dates, flags, h.bought_on)
        if out.pop("below", False):
            return out
    elif _met_from_flags(out, dates, flags, h.bought_on):
        return out
    out["gap_pct"] = round((threshold / close - 1) * 100, 2)
    out["near"] = abs(out["gap_pct"]) <= NEAR_RULE_PCT   # so số đã làm tròn để khớp với con số hiển thị
    return out


def _rule_order(r: dict[str, Any]) -> tuple[int, float]:
    """Vừa đạt, đã đạt, gần đạt, rồi chưa đạt theo độ gần ngưỡng; không tính được khoảng cách thì xếp cuối."""
    if r["met"]:
        return (0 if r["fresh"] else 1, 0.0)
    gap = abs(r["gap_pct"]) if r["gap_pct"] is not None else 0.0
    if r["near"]:
        return (2, gap)
    return (3, gap) if r["gap_pct"] is not None else (4, 0.0)


def _exit_group(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Một nhóm quy tắc. `ready`: đạt toàn bộ, hoặc có một quy tắc "đạt là đủ" đã đạt.
    `near`: chưa đủ, nhưng mọi quy tắc còn lại đều gần đạt, hoặc có một quy tắc "đạt là đủ" gần đạt."""
    met = sum(x["met"] for x in items)
    sufficient_met = [x for x in items if x["sufficient"] and x["met"]]
    all_met = bool(items) and met == len(items)
    ready = all_met or bool(sufficient_met)
    # Đủ nhờ "đạt là đủ" thì chỉ tính vừa đủ khi chưa có quy tắc đó nào đạt từ trước
    fresh = all(x["fresh"] for x in sufficient_met) if sufficient_met else any(x["fresh"] for x in items)
    near = not ready and bool(items) and (all(x["met"] or x["near"] for x in items) or any(x["sufficient"] and x["near"] for x in items))
    return {"total": len(items), "met": met, "ready": ready, "fresh": ready and fresh, "near": near,
            "by_sufficient": bool(sufficient_met), "has_sufficient": any(x["sufficient"] for x in items)}


def _group_fields(rule: Rule, rule_set: RuleSet | None) -> dict[str, Any]:
    """Quy tắc thuộc nhóm nào: quy tắc riêng của mã (`set_id` None) hay một bộ quy tắc. `key` không trùng giữa hai loại."""
    if rule_set is None:
        return {"set_id": None, "set_name": None, "key": f"r{rule.id}", "in_ready": False}
    return {"set_id": rule_set.id, "set_name": rule_set.name, "key": f"s{rule_set.id}-{rule.id}", "in_ready": False}


def _combine(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Một phía (chốt lãi / chốt lỗ) gộp từ các nhóm: đủ khi một nhóm bất kỳ đủ."""
    ready = [g for g in groups if g["ready"]]
    return {"total": sum(g["total"] for g in groups), "met": sum(g["met"] for g in groups), "ready": bool(ready),
            # vừa đủ chỉ khi trước đó không nhóm nào đủ
            "fresh": bool(ready) and all(g["fresh"] for g in ready), "near": not ready and any(g["near"] for g in groups),
            "by_sufficient": any(g["by_sufficient"] for g in ready), "has_sufficient": any(g["has_sufficient"] for g in groups)}


def exit_status(items: list[dict[str, Any]], rule_sets: Iterable[RuleSet] = ()) -> dict[str, Any]:
    """Trạng thái chốt của một mã. Quy tắc riêng là một nhóm, mỗi bộ quy tắc gắn vào mã là một nhóm riêng (#38);
    mỗi phía đủ điều kiện khi một nhóm bất kỳ đủ. Đánh dấu `in_ready` cho các quy tắc làm nhóm đủ điều kiện.
    `attention`: mức cần chú ý nhất, đủ điều kiện chốt lỗ trước chốt lãi, rồi gần đạt."""
    groups: list[dict[str, Any]] = []
    for set_id, name in [(None, None), *((s.id, s.name) for s in rule_sets)]:
        mine = [x for x in items if x.get("set_id") == set_id]
        g: dict[str, Any] = {"set_id": set_id, "name": name}
        for side in ("profit", "loss"):
            g[side] = _exit_group([x for x in mine if x["side"] == side])
            if g[side]["ready"]:
                for x in mine:
                    if x["side"] == side and x["met"] and (x["sufficient"] or not g[side]["by_sufficient"]):
                        x["in_ready"] = True
        groups.append(g)
    combined = {side: _combine([g[side] for g in groups]) for side in ("profit", "loss")}
    attention = ("loss" if combined["loss"]["ready"] else "profit" if combined["profit"]["ready"]
                 else "near" if combined["loss"]["near"] or combined["profit"]["near"] else None)
    return {"exit": combined, "exit_groups": groups, "attention": attention}


def evaluate_rules(h: Holding, view: dict[str, Any], prev_view: dict[str, Any] | None, rules: Iterable[Rule],
                   rule_sets: Iterable[RuleSet], catalog: list[dict[str, Any]], sma_periods: tuple[int, int]) -> list[dict[str, Any]]:
    """Quy tắc riêng rồi quy tắc của từng bộ, mỗi nhóm xếp theo `_rule_order`."""
    out = sorted((evaluate_rule(r, h, view, prev_view, catalog, sma_periods) for r in rules), key=_rule_order)
    for s in rule_sets:
        out += sorted(({**evaluate_rule(r, h, view, prev_view, catalog, sma_periods), **_group_fields(r, s), "symbol": h.symbol}
                       for r in s.rules), key=_rule_order)
    return out


def _attention_rank(row: dict[str, Any]) -> int:
    """Vừa đủ điều kiện chốt, đã đủ, gần đạt, còn lại."""
    groups = row["exit"].values()
    if any(g["fresh"] for g in groups):
        return 3
    return {"loss": 2, "profit": 2, "near": 1}.get(row["attention"], 0)


def holding_row(h: Holding, view: dict[str, Any], prev_view: dict[str, Any] | None, rules: Iterable[Rule] = (),
                catalog: list[dict[str, Any]] | None = None, sma_periods: tuple[int, int] = (50, 200),
                rule_sets: Iterable[RuleSet] = ()) -> dict[str, Any]:
    """Một dòng của bảng danh mục từ view model phân tích của mã đó. `rule_sets`: các bộ quy tắc gắn vào mã (#38)."""
    rule_sets = list(rule_sets)
    bars = view["bars"]
    price = bars[-1]["c"]
    prev_close = bars[-2]["c"] if len(bars) > 1 else price
    cost_value = h.quantity * h.cost * PRICE_UNIT_VND
    value = h.quantity * price * PRICE_UNIT_VND
    items = evaluate_rules(h, view, prev_view, rules, rule_sets, catalog or [], sma_periods)
    return {
        **asdict(h),
        "as_of": view["as_of"],
        "price": price,
        "prev_close": prev_close,
        "day_pct": round((price / prev_close - 1) * 100, 2),
        "day_value": round(h.quantity * (price - prev_close) * PRICE_UNIT_VND),
        "value": round(value),
        "cost_value": round(cost_value),
        "pl": round(value - cost_value),
        "pl_pct": round((price / h.cost - 1) * 100, 2),
        "stage": view["stage"]["title"],
        "phase": view["phase"]["title"],
        **nearest_levels(view, price),
        "changes": session_changes(view, prev_view, price, prev_close) if prev_view is not None else None,
        "rules": items,
        **exit_status(items, rule_sets),
        "error": None,
    }


def error_row(h: Holding, message: str, rules: Iterable[Rule] = (), catalog: list[dict[str, Any]] | None = None,
              rule_sets: Iterable[RuleSet] = ()) -> dict[str, Any]:
    """Mã không tải được dữ liệu: vẫn hiện để sửa hoặc xóa, không tính vào tổng."""
    rule_sets = list(rule_sets)
    pairs = [(r, None) for r in rules] + [(r, s) for s in rule_sets for r in s.rules]
    items = [{**asdict(r), "symbol": h.symbol, **_group_fields(r, s), "label": rule_label(r, catalog or []), "now": None, "now_type": "price", "threshold": None,
              "threshold_text": None, "reference": None, "reference_date": None, "detail": None, "met": False, "fresh": False,
              "near": False, "since": None, "sessions": None, "gap_pct": None,
              "note": "Không tải được dữ liệu của mã", "error": message} for r, s in pairs]
    return {**asdict(h), "cost_value": round(h.quantity * h.cost * PRICE_UNIT_VND), "changes": None, "rules": items,
            **exit_status(items, rule_sets), "error": message}


def portfolio_view(rows: list[dict[str, Any]], notices: list[str] | None = None,
                   catalog: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Tổng hợp danh mục. Mã vừa đủ điều kiện chốt, đã đủ, gần đạt xếp trước, sau đó theo giá trị giảm dần; mã lỗi cuối cùng."""
    ok = [r for r in rows if r["error"] is None]
    value = sum(r["value"] for r in ok)
    cost = sum(r["cost_value"] for r in ok)
    day = sum(r["day_value"] for r in ok)
    prev_value = value - day
    latest = max((r["as_of"] for r in ok), default=None)
    all_rules = [x for r in rows for x in r["rules"]]
    warnings = [f"{r['symbol']}: {r['error']}" for r in rows if r["error"]]
    warnings += [f"{r['symbol']}: dữ liệu chỉ đến {date.fromisoformat(r['as_of']):%d/%m/%Y}" for r in ok if r["as_of"] != latest]
    return {
        "as_of": latest,
        "summary": {
            "count": len(rows),
            "value": value,
            "cost": cost,
            "pl": value - cost,
            "pl_pct": round((value / cost - 1) * 100, 2) if cost else None,
            "day": day,
            "day_pct": round((value / prev_value - 1) * 100, 2) if prev_value else None,
            "rules_total": len(all_rules),
            "rules_met": sum(x["met"] for x in all_rules),
            "rules_fresh": sum(x["fresh"] for x in all_rules),
            "symbols_with_rules": sum(bool(r["rules"]) for r in rows),
            "symbols_profit": sum(r["exit"]["profit"]["ready"] for r in rows),
            "symbols_loss": sum(r["exit"]["loss"]["ready"] for r in rows),
            "symbols_near": sum(r["attention"] == "near" for r in rows),
        },
        "near_pct": NEAR_RULE_PCT,
        "rows": sorted(rows, key=lambda r: (r["error"] is None, _attention_rank(r), r.get("value", 0)), reverse=True),
        "rule_catalog": catalog or [],
        "notices": list(notices or []),
        "warnings": warnings,
    }
