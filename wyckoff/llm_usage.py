"""Chi phí LLM và hạn mức hỏi Agent (roadmap #41, docs/llm-usage.md).

- Mỗi lần hỏi Agent hoặc diễn giải có gọi LLM ghi một dòng `llm_usage`: người dùng, loại, model, số lần gọi, token,
  chi phí (USD, theo `config/llm_prices.yaml`). Không lưu câu hỏi, câu trả lời hay mã cổ phiếu.
- Hạn mức chỉ áp cho hỏi Agent, theo ngày và tháng giờ Việt Nam (`ask_quota` trong `config/plans.yaml`).
  Một lượt là một câu hỏi có ít nhất một lần gọi LLM được tính tiền; câu trả lời theo mẫu không gọi LLM thì không tính.
- Lượt được giữ chỗ (`reserve_ask`) trong một giao dịch có khóa theo người dùng, nên hai câu hỏi gửi cùng lúc không
  vượt hạn mức; xong thì `finish_ask` ghi token và bỏ lượt nếu không gọi được LLM.
- Trần chi phí toàn hệ thống trong ngày (`WYCKOFF_LLM_DAILY_BUDGET_USD`): chạm trần thì mọi lượt hỏi và diễn giải
  chuyển sang trả lời theo mẫu.
"""
from __future__ import annotations

import logging
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Iterator

import yaml

from wyckoff.agent.llm import Usage
from wyckoff.db import ID, Conn, Database, sql_step

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PRICES_PATH = ROOT / "config" / "llm_prices.yaml"
DEFAULT_PLANS_PATH = ROOT / "config" / "plans.yaml"
KINDS = ("ask", "explain")

MIGRATIONS = [
    sql_step(1, "lượt dùng và chi phí LLM",
             f"""CREATE TABLE IF NOT EXISTS llm_usage (
                 id {ID},
                 user_key TEXT NOT NULL,
                 kind TEXT NOT NULL,
                 day TEXT NOT NULL,
                 created TEXT NOT NULL,
                 model TEXT,
                 source TEXT,
                 calls INTEGER NOT NULL DEFAULT 0,
                 input_tokens BIGINT NOT NULL DEFAULT 0,
                 output_tokens BIGINT NOT NULL DEFAULT 0,
                 cache_write_tokens BIGINT NOT NULL DEFAULT 0,
                 cache_read_tokens BIGINT NOT NULL DEFAULT 0,
                 cost_usd DOUBLE PRECISION,
                 counted INTEGER NOT NULL DEFAULT 0)""",
             "CREATE INDEX IF NOT EXISTS llm_usage_user_day ON llm_usage (user_key, kind, day)",
             "CREATE INDEX IF NOT EXISTS llm_usage_day ON llm_usage (day)"),
]


class UsageConfigError(ValueError):
    """Bảng giá hoặc hạn mức sai định dạng: máy chủ không khởi động."""


@dataclass(frozen=True)
class Price:
    """USD cho mỗi triệu token."""
    input: float
    output: float
    cache_write: float
    cache_read: float


@dataclass(frozen=True)
class AskQuota:
    per_day: int
    per_month: int


DEFAULT_QUOTA = {"paid": AskQuota(50, 1000), "free": AskQuota(5, 50)}


class QuotaExceeded(Exception):
    def __init__(self, scope: str, used: int, limit: int, resets: date) -> None:
        self.scope, self.used, self.limit, self.resets = scope, used, limit, resets
        when = "hôm nay" if scope == "day" else "tháng này"
        super().__init__(f"Đã dùng hết {limit} lượt hỏi Agent {when}. "
                         f"Lượt hỏi được đặt lại lúc 00:00 ngày {resets.strftime('%d/%m/%Y')}.")


def load_prices(path: str | Path | None = None) -> dict[str, Price]:
    raw = yaml.safe_load(Path(path or DEFAULT_PRICES_PATH).read_text(encoding="utf-8")) or {}
    out: dict[str, Price] = {}
    for model, p in (raw.get("models") or {}).items():
        try:
            price = Price(float(p["input"]), float(p["output"]), float(p["cache_write"]), float(p["cache_read"]))
        except (KeyError, TypeError, ValueError) as exc:
            raise UsageConfigError(f"Giá model {model!r} trong llm_prices.yaml thiếu input, output, cache_write hoặc cache_read") from exc
        if min(price.input, price.output, price.cache_write, price.cache_read) < 0:
            raise UsageConfigError(f"Giá model {model!r} không được âm.")
        out[str(model)] = price
    return out


def load_ask_quota(path: str | Path | None = None) -> dict[str, AskQuota]:
    """Đọc `ask_quota` trong plans.yaml; thiếu mục nào thì dùng mặc định của mục đó."""
    raw = yaml.safe_load(Path(path or DEFAULT_PLANS_PATH).read_text(encoding="utf-8")) or {}
    section = raw.get("ask_quota") or {}
    out = dict(DEFAULT_QUOTA)
    for tier in ("paid", "free"):
        if tier not in section:
            continue
        item = section[tier] or {}
        try:
            q = AskQuota(int(item["per_day"]), int(item["per_month"]))
        except (KeyError, TypeError, ValueError) as exc:
            raise UsageConfigError(f"ask_quota.{tier} trong plans.yaml cần per_day và per_month là số nguyên") from exc
        if q.per_day < 0 or q.per_month < 0:
            raise UsageConfigError(f"ask_quota.{tier}: hạn mức không được âm.")
        out[tier] = q
    return out


def cost_usd(prices: dict[str, Price], model: str | None, usage: Usage) -> float | None:
    """Chi phí USD của `usage`; model chưa có giá thì None."""
    price = prices.get(model or "")
    if price is None:
        return None
    return (usage.input_tokens * price.input + usage.output_tokens * price.output
            + usage.cache_write_tokens * price.cache_write + usage.cache_read_tokens * price.cache_read) / 1_000_000


def month_start(d: date) -> date:
    return d.replace(day=1)


def next_month(d: date) -> date:
    return (d.replace(day=28) + timedelta(days=4)).replace(day=1)


class UsageStore:
    """Mở kết nối theo từng thao tác. `now` trả datetime có múi giờ (giờ Việt Nam)."""

    def __init__(self, db: Database, now: Callable[[], datetime], prices: dict[str, Price] | None = None) -> None:
        self.db = db
        self.now = now
        self.prices = prices if prices is not None else load_prices()
        self._warned: set[str] = set()

    @contextmanager
    def _connect(self) -> Iterator[Conn]:
        self.db.migrate("llm_usage", MIGRATIONS)
        with self.db.connect() as c:
            yield c

    def today(self) -> date:
        return self.now().date()

    def _cost(self, model: str | None, usage: Usage) -> float | None:
        cost = cost_usd(self.prices, model, usage)
        if cost is None and usage.calls and model and model not in self._warned:
            self._warned.add(model)
            logger.warning("Model %s chưa có giá trong config/llm_prices.yaml: chỉ ghi token, không tính chi phí", model)
        return cost

    @staticmethod
    def _counts(c: Conn, user: str, today: date) -> tuple[int, int]:
        row = c.execute("SELECT COALESCE(SUM(CASE WHEN day = ? THEN 1 ELSE 0 END), 0), COUNT(*) FROM llm_usage "
                        "WHERE user_key = ? AND kind = 'ask' AND counted = 1 AND day >= ? AND day <= ?",
                        (today.isoformat(), user, month_start(today).isoformat(), today.isoformat())).fetchone()
        return int(row[0]), int(row[1])

    # Hỏi Agent -------------------------------------------------------------------

    def reserve_ask(self, user: str, quota: AskQuota | None) -> int:
        """Giữ chỗ một lượt hỏi; `quota` None là không giới hạn. Hết lượt thì ném QuotaExceeded."""
        now = self.now()
        today = now.date()
        with self._connect() as c:
            c.lock(f"llm_usage:{user}")
            if quota is not None:
                day_used, month_used = self._counts(c, user, today)
                if day_used >= quota.per_day:
                    raise QuotaExceeded("day", day_used, quota.per_day, today + timedelta(days=1))
                if month_used >= quota.per_month:
                    raise QuotaExceeded("month", month_used, quota.per_month, next_month(today))
            return c.insert("INSERT INTO llm_usage (user_key, kind, day, created, counted) VALUES (?, 'ask', ?, ?, 1)",
                            (user, today.isoformat(), now.isoformat(timespec="seconds")))

    def finish_ask(self, row_id: int, model: str | None, usage: Usage, source: str) -> None:
        """Ghi token, chi phí của lượt đã giữ chỗ; không có lần gọi nào được tính tiền thì trả lại lượt."""
        with self._connect() as c:
            c.execute("UPDATE llm_usage SET model = ?, source = ?, calls = ?, input_tokens = ?, output_tokens = ?, "
                      "cache_write_tokens = ?, cache_read_tokens = ?, cost_usd = ?, counted = ? WHERE id = ?",
                      (model, source, usage.calls, usage.input_tokens, usage.output_tokens, usage.cache_write_tokens,
                       usage.cache_read_tokens, self._cost(model, usage), 1 if usage.calls else 0, row_id))

    # Diễn giải và việc khác ----------------------------------------------------------

    def record(self, user: str, kind: str, model: str | None, usage: Usage, source: str) -> None:
        """Ghi lượt dùng không tính hạn mức (diễn giải). Không gọi LLM lần nào thì không ghi."""
        if not usage.calls:
            return
        now = self.now()
        with self._connect() as c:
            c.execute("INSERT INTO llm_usage (user_key, kind, day, created, model, source, calls, input_tokens, output_tokens, "
                      "cache_write_tokens, cache_read_tokens, cost_usd, counted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)",
                      (user, kind, now.date().isoformat(), now.isoformat(timespec="seconds"), model, source, usage.calls,
                       usage.input_tokens, usage.output_tokens, usage.cache_write_tokens, usage.cache_read_tokens,
                       self._cost(model, usage)))

    # Đọc ---------------------------------------------------------------------------

    def spent_today(self) -> float:
        with self._connect() as c:
            row = c.execute("SELECT COALESCE(SUM(cost_usd), 0) FROM llm_usage WHERE day = ?", (self.today().isoformat(),)).fetchone()
        return float(row[0])

    def ask_view(self, user: str, quota: AskQuota | None, tier: str) -> dict[str, Any]:
        """Số lượt đã dùng và còn lại cho giao diện. `tier`: admin | paid | free."""
        today = self.today()
        with self._connect() as c:
            day_used, month_used = self._counts(c, user, today)

        def part(used: int, limit: int | None, resets: date) -> dict[str, Any]:
            return {"used": used, "limit": limit, "remaining": None if limit is None else max(limit - used, 0),
                    "resets": resets.isoformat()}

        return {"tier": tier, "unlimited": quota is None,
                "day": part(day_used, None if quota is None else quota.per_day, today + timedelta(days=1)),
                "month": part(month_used, None if quota is None else quota.per_month, next_month(today))}

    def report(self, days: int = 30, by: str = "day", user: str | None = None) -> list[dict[str, Any]]:
        """Tổng theo ngày, người dùng hoặc model trong `days` ngày gần nhất (tính cả hôm nay); `user` lọc một người."""
        column = {"day": "day", "user": "user_key", "model": "COALESCE(model, '')"}[by]
        since = (self.today() - timedelta(days=max(days, 1) - 1)).isoformat()
        with self._connect() as c:
            rows = c.execute(
                f"SELECT {column} AS k, "
                "SUM(CASE WHEN kind = 'ask' AND counted = 1 THEN 1 ELSE 0 END), "
                "SUM(CASE WHEN kind = 'explain' THEN 1 ELSE 0 END), "
                "SUM(calls), SUM(input_tokens), SUM(output_tokens), SUM(cache_write_tokens), SUM(cache_read_tokens), "
                "COALESCE(SUM(cost_usd), 0), SUM(CASE WHEN calls > 0 AND cost_usd IS NULL THEN 1 ELSE 0 END) "
                f"FROM llm_usage WHERE day >= ? AND calls > 0 {'AND user_key = ?' if user is not None else ''} "
                f"GROUP BY {column} ORDER BY k", (since,) if user is None else (since, user)).fetchall()
        keys = ("key", "asks", "explains", "calls", "input_tokens", "output_tokens", "cache_write_tokens",
                "cache_read_tokens", "cost_usd", "unpriced")
        return [dict(zip(keys, (r[0], *(int(v or 0) for v in r[1:8]), float(r[8] or 0), int(r[9] or 0)))) for r in rows]
