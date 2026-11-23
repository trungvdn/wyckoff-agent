"""Ngày giao dịch, giờ phiên, phiên áp dụng của lệnh và mốc T+2 (#85, docs/paper-trading.md#quy-tắc-đặt-lệnh-oms).

Giờ Việt Nam. Ngày giao dịch là thứ Hai – thứ Sáu trừ ngày nghỉ trong `config/holidays.yaml`.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Iterable
from zoneinfo import ZoneInfo

import yaml

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ROOT = Path(__file__).resolve().parents[2]
HOLIDAYS_PATH = ROOT / "config" / "holidays.yaml"


@dataclass(frozen=True)
class Hours:
    """Giờ giao dịch của một sàn. `ato_end` trống: sàn không có ATO; `atc` sai: sàn không có ATC."""
    open: time
    morning_end: time
    afternoon: time
    close: time
    ato_end: time | None
    atc: bool


HOURS = {
    "HOSE": Hours(time(9, 0), time(11, 30), time(13, 0), time(14, 45), time(9, 15), True),
    "HNX": Hours(time(9, 0), time(11, 30), time(13, 0), time(14, 45), None, True),
    "UPCOM": Hours(time(9, 0), time(11, 30), time(13, 0), time(15, 0), None, False),
}
KINDS = ("LO", "ATO", "ATC")


def load_holidays(path: str | Path | None = HOLIDAYS_PATH) -> frozenset[date]:
    if path is None or not Path(path).exists():
        return frozenset()
    with open(path, encoding="utf-8") as fh:
        raw = yaml.safe_load(fh) or {}
    return frozenset(d if isinstance(d, date) else date.fromisoformat(str(d)) for d in raw.get("holidays") or [])


def is_trading_day(d: date, holidays: Iterable[date] = ()) -> bool:
    return d.weekday() < 5 and d not in holidays


def next_trading_day(d: date, holidays: Iterable[date] = ()) -> date:
    """Ngày giao dịch đầu tiên sau `d` (không tính `d`)."""
    hs = frozenset(holidays)
    d += timedelta(days=1)
    while not is_trading_day(d, hs):
        d += timedelta(days=1)
    return d


def previous_trading_day(d: date, holidays: Iterable[date] = ()) -> date:
    """Ngày giao dịch gần nhất trước `d` (không tính `d`)."""
    hs = frozenset(holidays)
    d -= timedelta(days=1)
    while not is_trading_day(d, hs):
        d -= timedelta(days=1)
    return d


def add_trading_days(d: date, n: int, holidays: Iterable[date] = ()) -> date:
    hs = frozenset(holidays)
    for _ in range(n):
        d = next_trading_day(d, hs)
    return d


def settle_at(trade_day: date, holidays: Iterable[date] = (), *, days: int = 2, at: time = time(13, 0)) -> datetime:
    """Mốc cổ phiếu, tiền về khả dụng của lệnh khớp ngày `trade_day`: giờ `at` ngày T+`days` (ngày giao dịch)."""
    return datetime.combine(add_trading_days(trade_day, days, holidays), at, TZ)


def hours_of(exchange: str) -> Hours:
    try:
        return HOURS[exchange.upper()]
    except KeyError:
        raise ValueError(f"Sàn không hỗ trợ: {exchange}") from None


def kind_supported(kind: str, exchange: str) -> bool:
    """LO mọi sàn; ATO chỉ HOSE; ATC HOSE, HNX."""
    h = hours_of(exchange)
    return kind == "LO" or (kind == "ATO" and h.ato_end is not None) or (kind == "ATC" and h.atc)


@dataclass(frozen=True)
class Session:
    """Phiên áp dụng của một lệnh: ngày giao dịch và mốc sớm nhất của nến phút được xét khi khớp."""
    day: date
    not_before: datetime


def _at(d: date, t: time) -> datetime:
    return datetime.combine(d, t, TZ)


def session_for(placed_at: datetime, exchange: str, kind: str = "LO", holidays: Iterable[date] = ()) -> Session:
    """Lệnh đặt lúc `placed_at` thuộc phiên nào, và chỉ được khớp với nến phút bắt đầu từ `not_before`.

    - Ngày giao dịch, trước giờ mở cửa: phiên hôm đó, từ giờ mở cửa.
    - Trong giờ giao dịch: phiên hôm đó, từ phút sau lúc đặt (không khớp nhờ giá trước lúc đặt).
    - Nghỉ trưa: phiên hôm đó, từ 13:00.
    - Sau hạn của loại lệnh (LO, ATC: giờ đóng cửa; ATO: hết đợt ATO), ngày nghỉ: phiên giao dịch kế tiếp.
    """
    if placed_at.tzinfo is None:
        raise ValueError("placed_at phải có múi giờ")
    if kind not in KINDS:
        raise ValueError(f"Loại lệnh không hỗ trợ: {kind}")
    hs = frozenset(holidays)
    h = hours_of(exchange)
    t = placed_at.astimezone(TZ)
    d = t.date()
    if is_trading_day(d, hs):
        cutoff = h.ato_end if kind == "ATO" else h.close
        if cutoff is not None and t < _at(d, cutoff):
            if kind != "LO" or t < _at(d, h.open):   # ATO, ATC khớp theo giá mở, đóng cửa của cả phiên
                return Session(d, _at(d, h.open))
            if _at(d, h.morning_end) <= t < _at(d, h.afternoon):
                return Session(d, _at(d, h.afternoon))
            minute = t.replace(second=0, microsecond=0) + timedelta(minutes=1)
            return Session(d, minute)
    nxt = next_trading_day(d, hs)
    return Session(nxt, _at(nxt, h.open))
