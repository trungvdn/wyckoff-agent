"""Thẻ 4 chỉ số trên tab Bảng giá của Đầu tư giả lập (#85, docs/paper-trading.md#thẻ-chỉ-số): VNINDEX, VN30, HNX30,
HNXINDEX, mỗi thẻ có đường điểm trong phiên, cột khối lượng, điểm tham chiếu và độ rộng thị trường.

- Đường điểm và khối lượng: nến 1 phút DNSE `/price/ohlc` (`type=INDEX`; HNXINDEX gửi mã `HNX`), gộp thành nến
  `BUCKET_MIN` phút. Khối lượng chỉ số của DNSE khoảng 0,92–0,93 lần số trong `cache/` (docs/data-source.md).
- Điểm tham chiếu: đóng cửa phiên trước, từ nến ngày DNSE.
- Độ rộng (tăng, trần, đứng, giảm, sàn) và giá trị giao dịch ước tính: đếm trên dòng của tab Bảng giá (`board()`, giá
  cuối phiên trong `cache/`), theo rổ của chỉ số. Giá trị = tổng đóng cửa × khối lượng, gần đúng vì giá đã điều chỉnh;
  DNSE không trả giá trị giao dịch của chỉ số. Chỉ có khi phiên của bảng giá trùng phiên của đường điểm.
- Đệm dùng chung cho mọi người dùng: trong phiên tải lại sau `TTL_S` giây, phiên đã đóng giữ tới phiên sau; DNSE lỗi thì
  trả số cũ kèm `stale`. Không có dữ liệu người dùng.
"""
from __future__ import annotations

import threading
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from wyckoff.paper.calendar import TZ, is_trading_day, previous_trading_day
from wyckoff.paper.matching import MinuteBar

BUCKET_MIN = 5
TTL_S = 60
OPEN, CLOSE = time(9, 0), time(15, 0)
# Phiên đóng sau 15:00; tải lần cuối sau mốc này thì giữ luôn tới phiên sau
FINAL_AFTER = time(15, 5)


@dataclass(frozen=True)
class IndexSpec:
    id: str          # tên hiển thị, khóa trong JSON
    dnse: str        # mã gửi DNSE
    group: str       # nhóm lọc của Bảng giá khi bấm tên chỉ số
    basket: str      # rổ đếm độ rộng: sàn (HOSE, HNX) hoặc danh sách (vn30, hnx30)


INDICES = (
    IndexSpec("VNINDEX", "VNINDEX", "hose", "HOSE"),
    IndexSpec("VN30", "VN30", "vn30", "vn30"),
    IndexSpec("HNX30", "HNX30", "hnx", "hnx30"),
    IndexSpec("HNXINDEX", "HNX", "hnx", "HNX"),
)

MinuteFetch = Callable[[str, date], list[MinuteBar]]
RefFetch = Callable[[str, date], float | None]


def session_day(now: datetime, holidays: Iterable[date] = ()) -> date:
    """Phiên để vẽ: hôm nay nếu là ngày giao dịch và đã tới 09:00, còn lại phiên giao dịch liền trước."""
    local = now.astimezone(TZ)
    today = local.date()
    if is_trading_day(today, holidays) and local.time() >= OPEN:
        return today
    return previous_trading_day(today, holidays)


def is_live(now: datetime, day: date) -> bool:
    local = now.astimezone(TZ)
    return local.date() == day and OPEN <= local.time() < CLOSE


def buckets(bars: list[MinuteBar], size: int = BUCKET_MIN) -> list[dict[str, Any]]:
    """Nến phút -> điểm mỗi `size` phút: `t` (HH:MM đầu khung), `close` (đóng cửa cuối khung), `volume` (tổng)."""
    out: dict[str, dict[str, Any]] = {}
    for b in sorted(bars, key=lambda x: x.at):
        local = b.at.astimezone(TZ)
        minute = local.hour * 60 + local.minute
        start = minute - minute % size
        key = f"{start // 60:02d}:{start % 60:02d}"
        hit = out.setdefault(key, {"t": key, "close": b.close, "volume": 0})
        hit["close"] = b.close
        hit["volume"] += int(b.volume)
    return list(out.values())


def breadth(rows: Iterable[Mapping[str, Any]], session: str | None) -> dict[str, Any]:
    """Đếm tăng (gồm trần), đứng, giảm (gồm sàn) trên các dòng Bảng giá của phiên `session`; giá trị ước tính bằng đồng."""
    counts = {"advances": 0, "ceilings": 0, "unchanged": 0, "declines": 0, "floors": 0}
    value = 0.0
    eps = 1e-9
    for r in rows:
        if r.get("session") != session:
            continue
        price, ref = r.get("price"), r.get("ref")
        if price is not None and r.get("volume"):
            value += float(price) * 1000 * float(r["volume"])
        if price is None or ref is None:
            continue
        ceiling, floor = r.get("ceiling"), r.get("floor")
        if abs(price - ref) < eps:
            counts["unchanged"] += 1
        elif price > ref:
            counts["advances"] += 1
            counts["ceilings"] += int(ceiling is not None and price >= ceiling - eps)
        else:
            counts["declines"] += 1
            counts["floors"] += int(floor is not None and price <= floor + eps)
    return {**counts, "value": int(round(value))}


@dataclass
class _Entry:
    day: date
    points: list[dict[str, Any]]
    ref: float | None
    fetched_at: datetime
    final: bool


class IndexIntraday:
    """Đệm đường điểm trong phiên của 4 chỉ số. `minutes(mã DNSE, ngày)`, `ref(mã DNSE, ngày)` do app truyền vào (test
    thay nguồn giả, không gọi mạng)."""

    def __init__(self, minutes: MinuteFetch, ref: RefFetch, holidays: Iterable[date] = ()) -> None:
        self.minutes, self.ref, self.holidays = minutes, ref, frozenset(holidays)
        self._cache: dict[str, _Entry] = {}
        self._refs: dict[tuple[str, date], float] = {}
        self._errors: dict[str, str] = {}
        self._lock = threading.Lock()

    def _fresh(self, entry: _Entry | None, day: date, now: datetime) -> bool:
        if entry is None or entry.day != day:
            return False
        return entry.final or now - entry.fetched_at < timedelta(seconds=TTL_S)

    def _load(self, spec: IndexSpec, day: date, now: datetime) -> _Entry:
        bars = self.minutes(spec.dnse, day)
        ref = self._refs.get((spec.dnse, day))
        if ref is None:
            ref = self.ref(spec.dnse, day)
            if ref is not None:
                self._refs[(spec.dnse, day)] = ref
        local = now.astimezone(TZ)
        final = local.date() > day or local.time() >= FINAL_AFTER
        return _Entry(day, buckets(bars), ref, now, final and bool(bars))

    def series(self, now: datetime) -> tuple[date, dict[str, tuple[_Entry | None, bool]]]:
        """(phiên, {chỉ số: (dữ liệu, cũ)}). Hôm nay chưa có nến nào (nghỉ lễ chưa ghi lịch) thì lùi về phiên trước."""
        day = session_day(now, self.holidays)
        with self._lock:
            out = {spec.id: self._get(spec, day, now) for spec in INDICES}
            if day == now.astimezone(TZ).date() and all(not (e and e.points) for e, _ in out.values()):
                prev = previous_trading_day(day, self.holidays)
                back = {spec.id: self._get(spec, prev, now) for spec in INDICES}
                if any(e and e.points for e, _ in back.values()):
                    return prev, back
        return day, out

    def _get(self, spec: IndexSpec, day: date, now: datetime) -> tuple[_Entry | None, bool]:
        key = f"{spec.id}:{day.isoformat()}"
        entry = self._cache.get(key)
        if self._fresh(entry, day, now):
            return entry, False
        try:
            entry = self._load(spec, day, now)
        except Exception as exc:  # noqa: BLE001 - lỗi mạng, khóa, giới hạn lượt: giữ số cũ, báo cũ
            self._errors[spec.id] = str(exc)
            return self._cache.get(key), True
        self._cache[key] = entry
        self._errors.pop(spec.id, None)
        return entry, False


def indices_view(intraday: IndexIntraday, board: Mapping[str, Any], baskets: Mapping[str, Iterable[str]],
                 now: datetime) -> dict[str, Any]:
    """JSON cho `/api/market/indices-intraday`. `board`: kết quả `board()` (giá cuối phiên trong cache/); `baskets`: rổ
    theo tên (`vn30`, `hnx30`)."""
    day, data = intraday.series(now)
    rows = board.get("rows") or []
    board_session = board.get("session_day")
    sets = {k: {s.upper() for s in v} for k, v in baskets.items()}
    live = is_live(now, day)
    items = []
    for spec in INDICES:
        entry, stale = data[spec.id]
        points = entry.points if entry else []
        ref = entry.ref if entry else None
        current = points[-1]["close"] if points else None
        change = round(current - ref, 2) if current is not None and ref else None
        if spec.basket in sets:
            picked = [r for r in rows if r["symbol"] in sets[spec.basket]]
        else:
            picked = [r for r in rows if (r.get("exchange") or "") == spec.basket]
        b = breadth(picked, board_session)
        same = board_session == day.isoformat()
        items.append({
            "id": spec.id, "group": spec.group, "ref_index": ref, "current_index": current, "change": change,
            "change_pct": round((current - ref) / ref * 100, 2) if change is not None and ref else None,
            "total_volume": sum(p["volume"] for p in points) if points else None,
            "total_value": b["value"] if same and b["value"] else None, "value_estimated": True,
            "breadth": {k: b[k] for k in ("advances", "ceilings", "unchanged", "declines", "floors")},
            "breadth_session": board_session, "breadth_basket": spec.basket,
            "session_status": "live" if live else "closed", "stale": stale,
            "points": [{"t": p["t"], "index": p["close"], "volume": p["volume"]} for p in points],
        })
    return {"session_day": day.isoformat(), "session_status": "live" if live else "closed",
            "bucket_minutes": BUCKET_MIN, "as_of": now.astimezone(TZ).isoformat(timespec="seconds"), "indices": items}
