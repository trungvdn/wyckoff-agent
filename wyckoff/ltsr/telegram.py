"""Tin Telegram khi mẫu hình LTSR có R, ST hoặc C ở mã người dùng theo dõi hoặc nắm giữ (docs/ltsr.md#báo-ở-telegram).

`scripts/send_alerts.py` gọi sau phiên, theo nến đã đóng, thành một tin riêng chỉ đi tới chat Telegram của chính người đó (không gửi email).
Khác chuông: một mã có hai mốc trong cùng phiên (ví dụ R rồi C) thì ghi đủ cả hai. Mỗi mốc một dòng ở `user_ltsr_alerts`, có `sent_at` sau khi
gửi được: job chạy lặp không gửi trùng, gửi lỗi thì lần sau gửi lại. Tin không có số lượng, giá vốn, không nói mã nào đang nắm giữ, không khuyến nghị.
"""
from __future__ import annotations

import logging
from collections.abc import Callable, Iterable, Iterator
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from typing import Any

from wyckoff.db import Conn, Database, sql_step
from wyckoff.ltsr.alerts import MAX_AGE_DAYS
from wyckoff.ltsr.engine import State

logger = logging.getLogger(__name__)

# Mốc có tin Telegram -> (ký hiệu trên biểu đồ, mô tả); T, SO, thất bại chỉ báo ở chuông
LABELS = {
    State.REJECTION.value: ("R", "từ chối giảm"),
    State.RETEST.value: ("ST", "kiểm tra lại vùng đáy"),
    State.CONFIRMED.value: ("C", "đủ điều kiện xác nhận"),
}
SEND_DAYS = 7                           # dòng chưa gửi được cũ hơn thì bỏ
NOTE = "ℹ️ Mẫu hình nghiên cứu của Paper2Pro, kiểm thử lịch sử chưa cho thấy lợi thế. Chỉ mô tả, không phải khuyến nghị."

MIGRATIONS = [
    sql_step(1, "tin Telegram của mẫu hình LTSR",
             """CREATE TABLE IF NOT EXISTS user_ltsr_alerts (
                 user_key TEXT NOT NULL,
                 event_key TEXT NOT NULL,
                 line TEXT NOT NULL,
                 created TEXT NOT NULL,
                 sent_at TEXT,
                 PRIMARY KEY (user_key, event_key))"""),
]


def _day(iso: str) -> str:
    return date.fromisoformat(iso).strftime("%d/%m/%Y")


def symbol_lines(symbol: str, view: dict[str, Any] | None) -> list[tuple[str, str]]:
    """(khóa, dòng tin) của mọi mốc R, ST, C hệ thống biết ở phiên mới nhất của mã, theo thứ tự xảy ra."""
    if not view:
        return []
    out = []
    for p in filter(None, [view.get("current"), *view.get("past", [])]):
        for e in p["events"]:
            if e["state"] not in LABELS or e["detected"] != view["as_of"]:
                continue
            mark, text = LABELS[e["state"]]
            when = f"phiên {_day(e['date'])}" + (f", biết ở phiên {_day(e['detected'])}" if e["date"] != e["detected"] else "")
            out.append((f"{symbol}:{p['id']}:{e['state']}:{e['detected']}", f"{symbol}  {mark} ({text}) · {when}. {e['reason']}"))
    return out


def message(lines: list[str]) -> str:
    return "\n\n".join(["🧭 Paper2Pro · MẪU HÌNH LTSR", "\n".join(lines), NOTE])


class LtsrAlertStore:
    """Các mốc đã ghi và đã gửi của một người dùng."""

    def __init__(self, db: Database, user: str) -> None:
        self.db, self.user = db, user

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("ltsr_alerts", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def known(self) -> set[str]:
        with self._connect() as c:
            return {r[0] for r in c.execute("SELECT event_key FROM user_ltsr_alerts WHERE user_key = ?", (self.user,)).fetchall()}

    def add(self, items: Iterable[tuple[str, str]], now: datetime) -> None:
        with self._connect(write=True) as c:
            for key, line in items:
                c.execute("INSERT INTO user_ltsr_alerts (user_key, event_key, line, created) VALUES (?, ?, ?, ?) ON CONFLICT (user_key, event_key) DO NOTHING",
                          (self.user, key, line, now.date().isoformat()))

    def unsent(self, now: datetime) -> list[tuple[str, str]]:
        since = (now.date() - timedelta(days=SEND_DAYS)).isoformat()
        with self._connect() as c:
            return [(r[0], r[1]) for r in c.execute("SELECT event_key, line FROM user_ltsr_alerts WHERE user_key = ? AND sent_at IS NULL AND created >= ? "
                                                    "ORDER BY created, line", (self.user, since)).fetchall()]

    def mark_sent(self, keys: Iterable[str], now: datetime) -> None:
        with self._connect(write=True) as c:
            for key in keys:
                c.execute("UPDATE user_ltsr_alerts SET sent_at = ? WHERE user_key = ? AND event_key = ?", (now.isoformat(), self.user, key))


def send_ltsr(store: LtsrAlertStore, symbols: Iterable[str], load: Callable[[str], dict[str, Any] | None], send: Callable[[str], None] | None,
              now: datetime, *, dry_run: bool = False) -> str | None:
    """Gửi các mốc chưa gửi của một người dùng, trả nội dung tin (None: không có gì mới). `dry_run` không ghi, không gửi.
    Lỗi gửi (`AlertSendError`) ném ra nơi gọi, mốc giữ nguyên là chưa gửi."""
    oldest = (now.date() - timedelta(days=MAX_AGE_DAYS)).isoformat()
    found: list[tuple[str, str]] = []
    for s in sorted(set(symbols)):
        try:
            view = load(s)
            if view and view["as_of"] >= oldest:
                found += symbol_lines(s, view)
        except Exception as exc:  # noqa: BLE001 - một mã lỗi không làm hỏng các mã khác
            logger.warning("Không xét được mẫu hình LTSR của %s: %s", s, type(exc).__name__)
    known = store.known()
    fresh = [x for x in found if x[0] not in known]
    if dry_run:
        waiting = store.unsent(now) + fresh
        return message([line for _, line in waiting]) if waiting else None
    if send is None:                    # chưa liên kết Telegram: không ghi, để lúc liên kết không nhận dồn tin cũ
        return None
    if fresh:
        store.add(fresh, now)
    waiting = store.unsent(now)
    if not waiting:
        return None
    text = message([line for _, line in waiting])
    send(text)
    store.mark_sent([key for key, _ in waiting], now)
    return text
