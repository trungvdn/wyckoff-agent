"""Thẻ 4 chỉ số trên tab Bảng giá của Đầu tư giả lập (#85, docs/paper-trading.md#thẻ-chỉ-số): VNINDEX, VN30, VN100,
UPCOMINDEX, mỗi thẻ có đường điểm trong phiên, cột khối lượng, điểm tham chiếu và độ rộng thị trường. HNX30, HNXINDEX
ngừng tính từ 28/12/2026 (cổ phiếu HNX chuyển sang HOSE), thay bằng VN100, UPCOMINDEX.

- Đường điểm và khối lượng: nến 1 phút DNSE `/price/ohlc` (`type=INDEX`; UPCOMINDEX gửi mã `UPCOM`), gộp thành nến
  `BUCKET_MIN` phút. Khối lượng chỉ số của DNSE khoảng 0,92–0,93 lần số trong `cache/` (docs/data-source.md).
- Điểm tham chiếu: đóng cửa phiên trước, từ nến ngày DNSE.
- Độ rộng (tăng, trần, đứng, giảm, sàn) và giá trị giao dịch ước tính: đếm trên dòng của tab Bảng giá (`board()`, giá
  cuối phiên trong `cache/`), theo rổ của chỉ số. Giá trị = tổng đóng cửa × khối lượng, gần đúng vì giá đã điều chỉnh;
  DNSE không trả giá trị giao dịch của chỉ số. Chỉ có khi phiên của bảng giá trùng phiên của đường điểm.
- Đầu phiên chỉ số nào chưa có nến hôm nay thì trả đường điểm, khối lượng, số của phiên liền trước kèm
  `previous_session`, `points_day` (thẻ ghi "Phiên trước"); giá trị ước tính và độ rộng cũng của phiên đó.
- Luồng realtime (khi máy chủ bật `WYCKOFF_REALTIME=1`, 30/11/2026): `RealtimeHub` nghe kênh `market_index` (5 giây
  một lần) và nến phút `ohlc.1` của 4 chỉ số; có số hôm nay thì điểm, +/-, Tổng KL, giá trị (số thật, không ước tính)
  và độ rộng trong phiên lấy từ luồng, đường điểm là REST nối thêm nến của luồng (`source: "realtime"`). Mọi người
  dùng đều xem được (người dùng chọn 30/11/2026).
- Đệm dùng chung cho mọi người dùng: trong phiên tải lại sau `TTL_S` giây, phiên đã đóng giữ tới phiên sau; DNSE lỗi thì
  trả số cũ kèm `stale`. Không có dữ liệu người dùng.
"""
from __future__ import annotations

import threading
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, replace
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
    basket: str      # rổ đếm độ rộng: sàn (HOSE, UPCOM) hoặc danh sách (vn30, vn100)


INDICES = (
    IndexSpec("VNINDEX", "VNINDEX", "hose", "HOSE"),
    IndexSpec("VN30", "VN30", "vn30", "vn30"),
    IndexSpec("VN100", "VN100", "vn100", "vn100"),
    IndexSpec("UPCOMINDEX", "UPCOM", "upcom", "UPCOM"),
)

MinuteFetch = Callable[[str, date], list[MinuteBar]]
RefFetch = Callable[[str, date], float | None]
# (mã DNSE, ngày) -> (ảnh chụp `market_index` hoặc None, nến phút của luồng): `RealtimeHub.index_live`
LiveSource = Callable[[str, date], tuple[Any, list[MinuteBar]]]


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


ATC_MINUTES = range(14 * 60 + 30, 14 * 60 + 45)


def _minute(b: MinuteBar) -> int:
    local = b.at.astimezone(TZ)
    return local.hour * 60 + local.minute


def settled(bars: Iterable[MinuteBar]) -> list[MinuteBar]:
    """Nến phút của chỉ số, xếp theo giờ, bỏ số tạm tính. Từ 14:30 tới trước 14:45 (chờ khớp ATC) nguồn ghi chỉ số theo giá
    dự kiến khớp, có thể nằm ngoài biên độ thật của phiên: chỉ giữ giá mở của phút 14:30 (lần khớp liên tục cuối), các
    phút sau đứng ở mức đó; khối lượng giữ nguyên."""
    out: list[MinuteBar] = []
    for b in sorted(bars, key=lambda x: x.at):
        if _minute(b) in ATC_MINUTES:
            p = b.open if _minute(b) == ATC_MINUTES.start or not out else out[-1].close
            b = replace(b, open=p, high=p, low=p, close=p)
        out.append(b)
    return out


def buckets(bars: list[MinuteBar], size: int = BUCKET_MIN) -> list[dict[str, Any]]:
    """Nến phút -> khung mỗi `size` phút: `t` (HH:MM đầu khung), `open` (mở cửa nến đầu), `high`, `low` (cao, thấp
    nhất của các nến phút trong khung), `close` (đóng cửa nến cuối), `volume` (tổng). Đường điểm vẽ `close`; biên độ
    thật của phiên đọc từ `high`, `low` (`extremes`), không lấy cực trị của chuỗi đóng cửa.
    Bỏ số tạm tính lúc ATC (`settled`)."""
    out: dict[str, dict[str, Any]] = {}
    for b in settled(bars):
        minute = _minute(b)
        start = minute - minute % size
        key = f"{start // 60:02d}:{start % 60:02d}"
        hit = out.setdefault(key, {"t": key, "open": b.open, "high": b.high, "low": b.low, "close": b.close, "volume": 0})
        hit["high"] = max(hit["high"], b.high)
        hit["low"] = min(hit["low"], b.low)
        hit["close"] = b.close
        hit["volume"] += int(b.volume)
    return list(out.values())


def extremes(points: list[dict[str, Any]], ohlc: Mapping[str, float] | None) -> dict[str, Any] | None:
    """Cao, thấp thật của phiên (`ohlc`: `_day_ohlc`) kèm khung 5 phút đầu tiên chạm mức đó (`t`). Cực trị chỉ có trong
    số của sàn (luồng `market_index` tính cả trước khi có nến phút) mà không khung nào chạm tới thì `t` là None: giao
    diện không đặt điểm đánh dấu ở giờ giả. Khung cũ thiếu `high`/`low` thì dùng `close`."""
    if not ohlc:
        return None
    eps = 0.005

    def first(key: str, value: float) -> str | None:
        for p in points:
            v = p.get(key, p.get("close"))
            if v is not None and abs(v - value) <= eps:
                return p["t"]
        return None

    return {"high": {"value": ohlc["high"], "t": first("high", ohlc["high"])},
            "low": {"value": ohlc["low"], "t": first("low", ohlc["low"])}}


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
    ohlc: dict[str, Any] | None = None     # nến ngày của phiên `day` gộp từ nến phút (chế độ Ngày của thẻ)


def candle(bars: list[MinuteBar]) -> dict[str, Any] | None:
    """Nến ngày từ nến phút của một phiên: mở cửa nến đầu, đóng cửa nến cuối, cao/thấp nhất, tổng khối lượng."""
    if not bars:
        return None
    ordered = settled(bars)
    return {"open": ordered[0].open, "high": max(b.high for b in ordered), "low": min(b.low for b in ordered),
            "close": ordered[-1].close, "volume": sum(int(b.volume) for b in ordered)}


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
        return _Entry(day, buckets(bars), ref, now, final and bool(bars), candle(bars))

    def series(self, now: datetime) -> tuple[date, dict[str, tuple[_Entry | None, bool]]]:
        """(phiên, {chỉ số: (dữ liệu, cũ)}). Chỉ số nào hôm nay chưa có nến (đầu phiên: HOSE khớp từ 09:15 và nến phút
        chỉ số của DNSE về trễ khoảng 20 phút; nghỉ lễ chưa ghi lịch) thì lùi riêng chỉ số đó về phiên liền trước
        (`_Entry.day` khác phiên trả về); có nến hôm nay thì tự chuyển về hôm nay. Phiên đã đóng được đệm tới phiên sau
        nên lùi chỉ tốn một lần gọi DNSE mỗi chỉ số mỗi ngày."""
        day = session_day(now, self.holidays)
        today = now.astimezone(TZ).date()
        out: dict[str, tuple[_Entry | None, bool]] = {}
        with self._lock:
            for spec in INDICES:
                entry, stale = self._get(spec, day, now)
                if day == today and not (entry and entry.points):
                    back, back_stale = self._get(spec, previous_trading_day(day, self.holidays), now)
                    if back and back.points:
                        entry, stale = back, back_stale
                out[spec.id] = (entry, stale)
        return day, out

    def cached_ref(self, dnse: str, day: date) -> float | None:
        """Tham chiếu đã đệm (không gọi DNSE), cho thẻ dựng từ luồng khi ảnh chụp `market_index` chưa về."""
        return self._refs.get((dnse, day))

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


def _realtime_card(spec: IndexSpec, day: date, entry: _Entry | None, tick: Any, minutes: list[MinuteBar],
                   rest_ref: float | None, live: bool) -> dict[str, Any]:
    """Thẻ dựng từ luồng WebSocket (`tick`: `IndexTick` của wyckoff/realtime.py, có thể None khi mới có nến phút)."""
    rest = entry.points if entry and entry.day == day else []    # REST lùi về phiên trước thì không ghép
    points = merge_points(rest, buckets(minutes))
    ref = (tick.prior if tick and tick.prior else None) or rest_ref
    current = tick.value if tick else (points[-1]["close"] if points else None)
    change = round(current - ref, 2) if current is not None and ref else None
    counts = None
    if tick is not None and tick.advances is not None and tick.declines is not None:
        counts = {"advances": tick.advances, "ceilings": tick.ceilings or 0, "unchanged": tick.unchanged or 0,
                  "declines": tick.declines, "floors": tick.floors or 0}
    volume = tick.volume if tick and tick.volume is not None else (sum(p["volume"] for p in points) or None)
    ohlc = _day_ohlc(entry, day, tick, minutes)
    return {
        "day_ohlc": ohlc, "extremes": extremes(points, ohlc),
        "id": spec.id, "group": spec.group, "ref_index": ref, "current_index": current, "change": change,
        "change_pct": round((current - ref) / ref * 100, 2) if change is not None and ref else None,
        "total_volume": volume, "total_value": tick.value_vnd if tick else None, "value_estimated": False,
        "breadth": counts or {k: 0 for k in ("advances", "ceilings", "unchanged", "declines", "floors")},
        "breadth_session": day.isoformat() if counts else None, "breadth_basket": spec.basket,
        "session_status": "live" if live else "closed", "stale": False, "source": "realtime",
        "updated": tick.updated.astimezone(TZ).isoformat(timespec="seconds") if tick else None,
        "points_day": day.isoformat(), "previous_session": False,
        "points": [_point(p) for p in points],
    }


def _day_ohlc(entry: _Entry | None, day: date, tick: Any = None, minutes: list[MinuteBar] | None = None
              ) -> dict[str, float] | None:
    """Mở, cao, thấp của phiên `day` cho thẻ chỉ số: nến phút REST đã gộp (`entry.ohlc`), cao thấp của luồng realtime
    (`tick.high`, `tick.low`) và nến phút của luồng thì lấy mức rộng hơn. Thiếu một trong ba thì trả None (giao diện
    hiện "—", không lấy số của phiên khác)."""
    base = entry.ohlc if entry is not None and entry.day == day and entry.ohlc else None
    bars = settled(minutes or [])
    opens = [base["open"]] if base else ([bars[0].open] if bars else [])
    highs = ([base["high"]] if base else []) + [b.high for b in bars] + ([tick.high] if tick and tick.high else [])
    lows = ([base["low"]] if base else []) + [b.low for b in bars] + ([tick.low] if tick and tick.low else [])
    if not opens or not highs or not lows:
        return None
    return {"open": float(opens[0]), "high": float(max(highs)), "low": float(min(lows))}


def merge_points(rest: list[dict[str, Any]], stream: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Ghép điểm 5 phút của REST (trễ) và của luồng WebSocket (từ lúc bắt đầu nghe). Cùng khung: đóng cửa lấy của luồng
    (mới hơn), mở cửa của REST (luồng bắt đầu giữa khung thì thiếu phần đầu), cao/thấp lấy mức rộng hơn, khối lượng
    lấy số lớn hơn."""
    out = {p["t"]: dict(p) for p in rest}
    for p in stream:
        hit = out.get(p["t"])
        if not hit:
            out[p["t"]] = dict(p)
            continue
        merged = {**p, "volume": max(p["volume"], hit["volume"])}
        if "open" in hit:
            merged["open"] = hit["open"]
        for key, pick in (("high", max), ("low", min)):
            vals = [x[key] for x in (hit, p) if x.get(key) is not None]
            if vals:
                merged[key] = pick(vals)
        out[p["t"]] = merged
    return [out[k] for k in sorted(out)]


def _point(p: Mapping[str, Any]) -> dict[str, Any]:
    """Điểm của đường VN-Index trên thẻ: `index` là đóng cửa khung; `open`, `high`, `low` cho biểu đồ nến 5 phút."""
    out = {"t": p["t"], "index": p["close"], "volume": p["volume"]}
    for key in ("open", "high", "low"):
        if p.get(key) is not None:
            out[key] = p[key]
    return out


def indices_view(intraday: IndexIntraday, board: Mapping[str, Any], baskets: Mapping[str, Iterable[str]],
                 now: datetime, live_source: LiveSource | None = None) -> dict[str, Any]:
    """JSON cho `/api/market/indices-intraday`. `board`: kết quả `board()` (giá cuối phiên trong cache/); `baskets`: rổ
    theo tên (`vn30`, `vn100`). `live_source(mã DNSE, ngày)`: ảnh chụp kênh `market_index` và nến phút `ohlc.1` của
    luồng WebSocket DNSE (`RealtimeHub.index_live`); có số của hôm nay thì điểm, +/-, Tổng KL, giá trị (số thật của
    sàn) và độ rộng (của cả rổ, trong phiên) lấy từ luồng, đường điểm là REST nối thêm nến của luồng."""
    day, data = intraday.series(now)
    rows = board.get("rows") or []
    board_session = board.get("session_day")
    sets = {k: {s.upper() for s in v} for k, v in baskets.items()}
    live = is_live(now, day)
    items = []
    for spec in INDICES:
        entry, stale = data[spec.id]
        tick, minutes = live_source(spec.dnse, day) if live_source else (None, [])
        if tick is not None or minutes:
            items.append(_realtime_card(spec, day, entry, tick, minutes, intraday.cached_ref(spec.dnse, day), live))
            continue
        points = entry.points if entry else []
        # Đường điểm của phiên liền trước khi hôm nay chưa có nến: số trên thẻ là đóng cửa phiên đó (= TC hôm nay)
        points_day = entry.day if entry and entry.points else day
        previous = points_day != day
        ref = entry.ref if entry else None
        current = points[-1]["close"] if points else None
        change = round(current - ref, 2) if current is not None and ref else None
        if spec.basket in sets:
            picked = [r for r in rows if r["symbol"] in sets[spec.basket]]
        else:
            picked = [r for r in rows if (r.get("exchange") or "") == spec.basket]
        b = breadth(picked, board_session)
        same = board_session == points_day.isoformat()
        ohlc = _day_ohlc(entry, points_day)
        items.append({
            "day_ohlc": ohlc, "extremes": extremes(points, ohlc),
            "id": spec.id, "group": spec.group, "ref_index": ref, "current_index": current, "change": change,
            "change_pct": round((current - ref) / ref * 100, 2) if change is not None and ref else None,
            "total_volume": sum(p["volume"] for p in points) if points else None,
            "total_value": b["value"] if same and b["value"] else None, "value_estimated": True,
            "breadth": {k: b[k] for k in ("advances", "ceilings", "unchanged", "declines", "floors")},
            "breadth_session": board_session, "breadth_basket": spec.basket,
            "session_status": "live" if live else "closed", "stale": stale, "source": "rest",
            "points_day": points_day.isoformat(), "previous_session": previous,
            "points": [_point(p) for p in points],
        })
    return {"session_day": day.isoformat(), "session_status": "live" if live else "closed",
            "bucket_minutes": BUCKET_MIN, "as_of": now.astimezone(TZ).isoformat(timespec="seconds"), "indices": items}


# Chế độ Ngày của thẻ (docs/paper-trading.md#thẻ-chỉ-số): nến ngày DNSE của chỉ số, phiên hôm nay gộp từ nến phút
DAILY_SESSIONS = 60          # số phiên hiển thị
DAILY_LOOKBACK_DAYS = 130    # lịch dương lùi lại để đủ phiên sau cuối tuần và lễ
DAILY_TTL_S = 3600           # lịch sử các phiên đã đóng đổi rất chậm, đệm một giờ
# (mã DNSE, từ, đến) -> [{"day": date, "open", "high", "low", "close", "volume"}] theo thứ tự ngày
DailyFetch = Callable[[str, date, date], list[dict[str, Any]]]


class IndexDaily:
    """Đệm nến ngày của 4 chỉ số. `daily` do app truyền vào (test thay nguồn giả, không gọi mạng)."""

    def __init__(self, daily: DailyFetch, sessions: int = DAILY_SESSIONS) -> None:
        self.daily, self.sessions = daily, sessions
        self._hist: dict[str, tuple[datetime, list[dict[str, Any]]]] = {}
        self._lock = threading.Lock()

    def _history(self, dnse: str, day: date, now: datetime) -> list[dict[str, Any]]:
        hit = self._hist.get(dnse)
        if hit and now - hit[0] < timedelta(seconds=DAILY_TTL_S):
            return hit[1]
        rows = self.daily(dnse, day - timedelta(days=DAILY_LOOKBACK_DAYS), day)
        self._hist[dnse] = (now, rows)
        return rows

    def candles(self, dnse: str, day: date, now: datetime, today: dict[str, Any] | None) -> tuple[list[dict[str, Any]], bool]:
        """(nến của `sessions` phiên gần nhất đến `day`, cũ). `today`: nến của phiên `day` gộp từ nến phút, ưu tiên hơn
        nến DNSE của cùng ngày. DNSE lỗi thì trả lịch sử đã đệm kèm cờ cũ; chưa có gì thì rỗng."""
        with self._lock:
            stale = False
            try:
                rows = self._history(dnse, day, now)
            except Exception:  # noqa: BLE001 - lỗi mạng, khóa, giới hạn lượt: giữ số cũ, báo cũ
                rows = self._hist.get(dnse, (now, []))[1]
                stale = True
        by_day = {r["day"]: r for r in rows if r["day"] <= day}
        if today:
            by_day[day] = {"day": day, **today}
        return [by_day[d] for d in sorted(by_day)][-self.sessions:], stale


def daily_view(daily: IndexDaily, intraday: IndexIntraday, now: datetime) -> dict[str, Any]:
    """JSON cho `/api/market/indices-daily`: nến ngày của 4 chỉ số. Phiên hôm nay lấy từ nến phút đã đệm của
    `intraday` (cùng nguồn với thẻ Phút, không gọi DNSE thêm)."""
    day, data = intraday.series(now)
    items = []
    for spec in INDICES:
        entry, _ = data[spec.id]
        today = entry.ohlc if entry is not None and entry.day == day else None
        rows, stale = daily.candles(spec.dnse, day, now, today)
        items.append({
            "id": spec.id, "stale": stale,
            "candles": [{"date": r["day"].isoformat(), "open": r["open"], "high": r["high"], "low": r["low"],
                         "close": r["close"], "volume": int(r["volume"])} for r in rows],
        })
    return {"session_day": day.isoformat(), "session_status": "live" if is_live(now, day) else "closed",
            "as_of": now.astimezone(TZ).isoformat(timespec="seconds"), "indices": items}
