"""Số trong phiên của VN-Index cho trang Thị trường (V4): thanh khoản lũy kế so cùng giờ và nhận định trong phiên.

- Thanh khoản lũy kế: khối lượng khớp của chỉ số theo khung 5 phút (nến phút chỉ số DNSE, cùng nguồn với đường điểm
  của thẻ chỉ số), cộng dồn từ đầu phiên. So với phiên liền trước và trung bình 20 phiên trước **tại cùng mốc giờ**,
  nên không so khối lượng đầu phiên với tổng cả ngày. Phiên đã đóng được đệm theo ngày (không đổi).
- Nhận định trong phiên: tiêu đề, một câu tóm tắt và các ý ngắn sinh theo quy tắc cố định từ số của thẻ VN-Index
  (điểm, %, độ rộng trong phiên của sàn) và tỷ lệ thanh khoản cùng giờ. Không suy diễn nguyên nhân, không khuyến nghị.

Chỉ đọc, không có dữ liệu người dùng. Test thay nguồn nến phút bằng hàm giả, không gọi mạng.
"""
from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from typing import Any, Iterable, Mapping

from wyckoff.fmt import vn_num
from wyckoff.market_indices import INDICES, TZ, IndexIntraday, LiveSource, MinuteFetch, buckets, is_live, merge_points
from wyckoff.paper.calendar import previous_trading_day

SESSIONS = 20            # số phiên trước dùng để lấy trung bình cùng giờ
MIN_SESSIONS = 10        # ít hơn thì không tính trung bình (không đủ tin cậy)
BREADTH_TILT = 1.2       # độ rộng nghiêng về một bên khi bên này gấp 1,2 lần bên kia (cùng quy tắc nhận định phiên)
LEVEL_NEAR_PCT = 3       # mốc kỹ thuật cách điểm hiện tại quá 3% thì không đưa vào điểm cần theo dõi
LIQ_BAND_PCT = 10        # thanh khoản cao, thấp hơn trung bình khi lệch quá 10%
FLAT_PCT = 0.2           # chỉ số biến động trong ±0,2% coi là giằng co quanh tham chiếu
SYMBOL = "VNINDEX"


class VolumeHistory:
    """Đệm điểm 5 phút của các phiên đã đóng (mỗi ngày tải một lần, phiên đã đóng không đổi)."""

    def __init__(self, minutes: MinuteFetch, holidays: Iterable[date] = ()) -> None:
        self.minutes, self.holidays = minutes, frozenset(holidays)
        self._days: dict[tuple[str, date], list[dict[str, Any]]] = {}
        self._lock = threading.Lock()

    def sessions_before(self, day: date, n: int = SESSIONS) -> list[date]:
        out, d = [], day
        for _ in range(n):
            d = previous_trading_day(d, self.holidays)
            out.append(d)
        return out

    def load(self, symbol: str, days: list[date]) -> dict[date, list[dict[str, Any]]]:
        missing = [d for d in days if (symbol, d) not in self._days]

        def fetch(d: date) -> tuple[date, list[dict[str, Any]] | None]:
            try:
                return d, buckets(self.minutes(symbol, d))
            except Exception:  # noqa: BLE001 - lỗi mạng, giới hạn lượt: bỏ phiên đó, lần sau thử lại
                return d, None

        if missing:
            with ThreadPoolExecutor(max_workers=4) as pool:
                got = list(pool.map(fetch, missing))
            with self._lock:
                for d, pts in got:
                    if pts:      # phiên rỗng (nguồn chưa có) không đệm để lần sau thử lại
                        self._days[(symbol, d)] = pts
        return {d: self._days[(symbol, d)] for d in days if (symbol, d) in self._days}


def cumulative(points: list[dict[str, Any]], labels: list[str]) -> list[int | None]:
    """Khối lượng cộng dồn tại từng mốc `labels` (HH:MM đầu khung). Sau điểm cuối của chuỗi trả None (không kéo dài
    đường); mốc nằm giữa (nghỉ trưa) giữ số đã cộng, không vẽ nối giả."""
    by = {p["t"]: int(p["volume"] or 0) for p in points}
    last = points[-1]["t"] if points else None
    out: list[int | None] = []
    total = 0
    for t in labels:
        if last is None or t > last:
            out.append(None)
            continue
        total += by.get(t, 0)
        out.append(total)
    return out


def bucket_end(t: str, size: int = 5) -> str:
    """Giờ kết thúc của khung 5 phút bắt đầu lúc `t` ("13:20" -> "13:25"): số cộng dồn tới hết khung là số "tới 13:25".
    Khung ATC (14:45, khớp một lần) kết thúc ngay tại 14:45."""
    h, m = map(int, t.split(":"))
    if (h, m) >= (14, 45):
        return t
    m += size
    return f"{h + m // 60:02d}:{m % 60:02d}"


def liquidity_profile(today: list[dict[str, Any]], history: Mapping[date, list[dict[str, Any]]],
                      prev_day: date | None, complete_until: str | None = None) -> dict[str, Any]:
    """Chuỗi cộng dồn hôm nay, phiên trước, trung bình các phiên có đủ dữ liệu, và hai mốc tách bạch:

    - `compare`: so sánh **cùng một mốc** cho cả ba số (hôm nay, trung bình, phiên trước) tại khung 5 phút đã hoàn tất
      gần nhất. `complete_until` (HH:MM): trong phiên, khung có đầu khung không quá mốc này là đã đủ (khung đang chạy
      chưa đủ khối lượng); None là phiên đã đóng, lấy khung cuối. `t` là đầu khung (khóa trong `labels`), `until` là giờ
      kết thúc khung, dùng để ghi "tới HH:MM". Chưa có khung nào hoàn tất (ATO, 5 phút đầu) thì None.
    - `live`: khối lượng cộng dồn mới nhất (gồm khung đang chạy), chỉ để hiển thị, không dùng để chia.

    Tỷ lệ chỉ tính khi mẫu số > 0; trung bình cần ít nhất `MIN_SESSIONS` phiên có dữ liệu tại mốc đó (`avg_sessions`)."""
    labels = sorted({p["t"] for pts in history.values() for p in pts} | {p["t"] for p in today})
    series = {d: cumulative(pts, labels) for d, pts in history.items()}
    avg: list[int | None] = []
    counts: list[int] = []
    for i in range(len(labels)):
        vals = [s[i] for s in series.values() if s[i] is not None]
        counts.append(len(vals))
        avg.append(int(round(sum(vals) / len(vals))) if len(vals) >= MIN_SESSIONS else None)
    cur = cumulative(today, labels)
    prev = series.get(prev_day) if prev_day else None
    compare = None
    done = [p["t"] for p in today if complete_until is None or p["t"] <= complete_until]
    if done:
        i = labels.index(done[-1])
        a, v = avg[i], cur[i]
        p = prev[i] if prev else None
        compare = {"t": labels[i], "until": bucket_end(labels[i]), "volume": v, "avg": a, "prev": p,
                   "avg_sessions": counts[i] if a is not None else 0,
                   "ratio_pct": round(v / a * 100, 1) if v is not None and a else None,
                   "vs_prev_pct": round(v / p * 100, 1) if v is not None and p else None,
                   # Mức chênh (%) = tỷ lệ − 100, tính từ số chưa làm tròn rồi mới làm tròn một lần
                   "avg_change_pct": round(v / a * 100 - 100, 1) if v is not None and a else None,
                   "prev_change_pct": round(v / p * 100 - 100, 1) if v is not None and p else None,
                   "diff_avg": v - a if v is not None and a is not None else None,
                   "diff_prev": v - p if v is not None and p is not None else None}
    live = None
    if today:
        j = labels.index(today[-1]["t"])
        live = {"t": labels[j], "until": bucket_end(labels[j]), "volume": cur[j],
                "complete": compare is not None and compare["t"] == labels[j]}
    return {"labels": labels, "today": cur, "prev": prev, "avg": avg if any(x is not None for x in avg) else None,
            "sessions": len(series), "sessions_target": SESSIONS, "compare": compare, "live": live}


def _pct(x: float) -> str:
    return f"{'+' if x > 0 else '-' if x < 0 else ''}{vn_num(abs(x), 2)}%"


def _pts(x: float) -> str:
    return f"{'+' if x > 0 else '-' if x < 0 else ''}{vn_num(abs(x), 2)}"


def vs_base(ratio: float | None, change: float | None, base: str) -> str | None:
    """Câu so khối lượng với một mốc, chung cho tóm tắt, bảng đánh giá, điểm theo dõi. `ratio` = hiện tại ÷ mốc × 100,
    `change` = ratio − 100 (cả hai đã làm tròn 1 chữ số từ số gốc). Chênh dưới 0,05 điểm % thì "tương đương".

    >>> vs_base(87.6, -12.4, "TB20 cùng giờ")
    'đạt 87,6% TB20 cùng giờ, thấp hơn 12,4%'
    >>> vs_base(104.7, 4.7, "phiên trước cùng giờ")
    'đạt 104,7% phiên trước cùng giờ, cao hơn 4,7%'
    """
    if ratio is None or change is None:
        return None
    head = f"đạt {vn_num(ratio, 1)}% {base}"
    if abs(change) < 0.05:
        return f"{head}, tương đương"
    return f"{head}, {'cao' if change > 0 else 'thấp'} hơn {vn_num(abs(change), 1)}%"


def day_position(current: float, high: float | None, low: float | None) -> str | None:
    """Vị trí trong biên độ ngày: "high" khi ở 20% trên cùng, "low" khi ở 20% dưới cùng, "mid" còn lại."""
    if high is None or low is None or high <= low:
        return None
    r = (current - low) / (high - low)
    return "high" if r >= 0.8 else "low" if r <= 0.2 else "mid"


def live_brief(card: Mapping[str, Any], liq: Mapping[str, Any] | None,
               levels: Iterable[Mapping[str, Any]] | None = None) -> dict[str, Any] | None:
    """Nhận định phiên từ thẻ VN-Index và thanh khoản cùng mốc. Quy tắc cố định, kiểm thử được:

    - Tiêu đề: chiều chỉ số (lệch tham chiếu quá ±0,2%) ghép với độ rộng (một bên gấp 1,2 lần bên kia).
    - `assess`: bảng đánh giá nhanh (diễn biến chỉ số, độ rộng, thanh khoản cùng giờ), mỗi dòng một mức chữ và một chi tiết.
    - `watch`: tối đa 3 điều kiện quan sát cụ thể, mỗi câu bắt đầu bằng chủ đề ("Độ rộng:", "Thanh khoản:", "Kỹ thuật:"),
      viết dạng câu hỏi có số, không lặp tiêu đề, không dự báo. Trong phiên hỏi về phần còn lại của phiên; sau đóng cửa
      hỏi về phiên kế tiếp. Mốc kỹ thuật (`levels`: EMA, SMA của `market_overview`, đã đóng) gần điểm hiện tại nhất;
      khoảng cách = (mốc − điểm hiện tại) ÷ điểm hiện tại.
    Độ rộng chỉ dùng khi cùng phiên với điểm số; tăng gồm mã trần, giảm gồm mã sàn. Thiếu điểm hoặc tham chiếu thì None.
    Không suy diễn nguyên nhân, dòng tiền tổ chức; không khuyến nghị mua bán."""
    change, pct, current = card.get("change"), card.get("change_pct"), card.get("current_index")
    if change is None or pct is None or current is None:
        return None
    b = card.get("breadth") or {}
    same = card.get("breadth_session") == card.get("points_day")
    up, down = (b.get("advances"), b.get("declines")) if same else (None, None)
    has_breadth = up is not None and down is not None and (up + down) > 0
    tilt = None
    if has_breadth:
        tilt = "pos" if up > down * BREADTH_TILT else "neg" if down > up * BREADTH_TILT else "flat"
    move = "pos" if pct > FLAT_PCT else "neg" if pct < -FLAT_PCT else "flat"
    tone = move if move != "flat" else (tilt or "flat")

    if move == "pos":
        title = {"pos": "Chỉ số tăng, độ rộng ủng hộ", "flat": "Chỉ số tăng, độ rộng cân bằng",
                 "neg": "Chỉ số tăng, độ rộng còn yếu", None: "Chỉ số tăng"}[tilt]
    elif move == "neg":
        title = {"neg": "Chỉ số giảm, bên bán chiếm ưu thế", "flat": "Chỉ số giảm, độ rộng cân bằng",
                 "pos": "Chỉ số giảm nhưng số mã tăng nhiều hơn", None: "Chỉ số giảm"}[tilt]
    else:
        title = {"pos": "Giằng co quanh tham chiếu, số mã tăng nhiều hơn", "neg": "Giằng co quanh tham chiếu, số mã giảm nhiều hơn",
                 "flat": "Giằng co quanh tham chiếu", None: "Giằng co quanh tham chiếu"}[tilt]

    cmp_ = (liq or {}).get("compare") or {}
    ratio = cmp_.get("ratio_pct")
    liq_lvl = None if ratio is None else "high" if ratio > 100 + LIQ_BAND_PCT else "low" if ratio < 100 - LIQ_BAND_PCT else "mid"
    ohlc = card.get("day_ohlc") or {}
    pos = day_position(current, ohlc.get("high"), ohlc.get("low"))

    # Diễn giải 1–2 câu: điểm số, độ rộng (khi ngược chiều thì nói rõ), thanh khoản cùng giờ
    summary = f"VN-Index {_pts(change)} điểm ({_pct(pct)}) lên {vn_num(current, 2)}" if change > 0 else \
        f"VN-Index {_pts(change)} điểm ({_pct(pct)}) xuống {vn_num(current, 2)}" if change < 0 else \
        f"VN-Index đứng ở {vn_num(current, 2)} điểm"
    if has_breadth:
        against = (move == "pos" and tilt == "neg") or (move == "neg" and tilt == "pos")
        summary += (f", nhưng số mã {'giảm' if tilt == 'neg' else 'tăng'} ({down if tilt == 'neg' else up}) nhiều hơn số mã "
                    f"{'tăng' if tilt == 'neg' else 'giảm'} ({up if tilt == 'neg' else down})") if against else f"; {up} mã tăng, {down} mã giảm"
    summary += "."
    n = cmp_.get("avg_sessions")
    vs_avg = vs_base(ratio, cmp_.get("avg_change_pct"), f"trung bình {n} phiên cùng giờ")
    if liq_lvl and vs_avg:
        summary += f" Khối lượng tới {cmp_['until']} {vs_avg}."

    assess: list[dict[str, Any]] = [{
        "id": "index", "label": "Diễn biến chỉ số",
        "value": {"pos": "Tích cực", "neg": "Tiêu cực", "flat": "Đi ngang"}[move], "tone": move,
        "detail": f"{_pts(change)} điểm ({_pct(pct)})"}]
    if has_breadth:
        assess.append({"id": "breadth", "label": "Độ rộng", "value": {"pos": "Tốt", "neg": "Yếu", "flat": "Cân bằng"}[tilt],
                       "tone": tilt, "detail": f"{up} tăng / {down} giảm"})
    if liq_lvl:
        assess.append({"id": "liquidity", "label": "Thanh khoản",
                       "value": {"high": "Trên trung bình", "low": "Dưới trung bình", "mid": "Xấp xỉ trung bình"}[liq_lvl],
                       "tone": "flat", "detail": f"{vs_base(ratio, cmp_.get('avg_change_pct'), f'TB{n}') or ''} tới {cmp_['until']}",
                       "ratio_pct": ratio})

    live = card.get("session_status") == "live" and not card.get("previous_session")
    rest = "tới cuối phiên" if live else "ở phiên kế tiếp"
    watch: list[str] = []
    if has_breadth:
        if tilt == "neg" or (move == "neg" and tilt != "pos"):
            watch.append(f"Độ rộng: khoảng cách giữa {up} mã tăng và {down} mã giảm có thu hẹp {rest} không?")
        elif tilt == "pos":
            watch.append(f"Độ rộng: số mã tăng ({up}) có giữ được ưu thế so với số mã giảm ({down}) {rest} không?")
        else:
            watch.append(f"Độ rộng: {up} mã tăng, {down} mã giảm đang cân bằng; bên nào chiếm ưu thế {rest}?")
    if liq_lvl and vs_avg:
        if liq_lvl == "low":
            ask = "có tiến gần mức trung bình (100%) " + rest + " không?"
        elif liq_lvl == "high":
            ask = "mức cao này có duy trì " + rest + " không?"
        else:
            ask = "có tách khỏi mức trung bình " + rest + " không?"
        watch.append(f"Thanh khoản: khối lượng tới {cmp_['until']} {vs_avg}; {ask}")
    near = _nearest_level(levels, current)
    if near is not None:
        lv, dist = near
        verb = "vượt" if dist > 0 else "giữ trên"
        side = "phía trên" if dist > 0 else "phía dưới"
        watch.append(f"Kỹ thuật: VN-Index có {verb} {lv['label']} tại {vn_num(lv['value'], 2)} điểm không? "
                     f"Mốc ở {side}, cách điểm hiện tại {vn_num(abs(dist), 2)}%.")
    elif pos in ("high", "low"):
        edge = "cao" if pos == "high" else "thấp"
        watch.append(f"Kỹ thuật: chỉ số đang sát mức {edge} nhất phiên ({vn_num(ohlc[pos], 2)}); mức này có bị vượt {rest} không?")
    return {"day": card.get("points_day"), "at": card.get("updated"), "title": title, "summary": summary,
            "tone": tone, "assess": assess, "watch": watch[:3]}


def _nearest_level(levels: Iterable[Mapping[str, Any]] | None, current: float) -> tuple[Mapping[str, Any], float] | None:
    """Mốc kỹ thuật (EMA, SMA) gần điểm hiện tại nhất và khoảng cách % = (mốc − hiện tại) ÷ hiện tại × 100. Bỏ tham
    chiếu (`ref`, đã có ở tiêu đề) và mốc xa quá `LEVEL_NEAR_PCT`."""
    best = None
    for lv in levels or []:
        v = lv.get("value")
        if lv.get("id") == "ref" or v is None or not current:
            continue
        dist = (float(v) - current) / current * 100
        if abs(dist) <= LEVEL_NEAR_PCT and (best is None or abs(dist) < abs(best[1])):
            best = (lv, dist)
    return best


def regroup(points: list[dict[str, Any]], size: int) -> list[dict[str, Any]]:
    """Khung 5 phút -> khung `size` phút (bội số của 5): mở của khung đầu, cao/thấp rộng nhất, đóng của khung cuối,
    khối lượng cộng. Khung thiếu `open`/`high`/`low` (số đệm cũ) dùng `close`. `t` là giờ đầu khung mới.

    >>> regroup([{"t": "09:15", "open": 1, "high": 3, "low": 1, "close": 2, "volume": 5},
    ...          {"t": "09:25", "close": 4, "volume": 1}], 15)
    [{'t': '09:15', 'open': 1, 'high': 4, 'low': 1, 'close': 4, 'volume': 6}]
    """
    out: dict[str, dict[str, Any]] = {}
    for p in sorted(points, key=lambda x: x["t"]):
        h, m = map(int, p["t"].split(":"))
        start = h * 60 + m - (h * 60 + m) % size
        key = f"{start // 60:02d}:{start % 60:02d}"
        o, hi, lo = p.get("open", p["close"]), p.get("high", p["close"]), p.get("low", p["close"])
        cur = out.get(key)
        if cur is None:
            out[key] = {"t": key, "open": o, "high": hi, "low": lo, "close": p["close"], "volume": int(p["volume"])}
        else:
            cur.update(high=max(cur["high"], hi), low=min(cur["low"], lo), close=p["close"], volume=cur["volume"] + int(p["volume"]))
    return list(out.values())


def multi_day_view(intraday: IndexIntraday, history: VolumeHistory, now: datetime, live_source: LiveSource | None = None,
                   sessions: int = 5, size: int = 15) -> dict[str, Any]:
    """JSON cho `/api/market/intraday-5d`: nến `size` phút của VN-Index trong `sessions` phiên gần nhất (gồm phiên hôm
    nay khi đã có điểm), cũ trước. Phiên đã đóng lấy từ đệm `VolumeHistory` (cùng nến phút DNSE của thanh khoản cùng
    giờ), phiên hôm nay ghép REST và luồng như `session_view`. Phiên nguồn chưa có thì thiếu, không tự điền
    (`complete` false); không có điểm cho khoảng nghỉ trưa, ngoài giờ."""
    day, data = intraday.series(now)
    spec = next(s for s in INDICES if s.id == SYMBOL)
    entry, _ = data[SYMBOL]
    rest = entry.points if entry and entry.day == day else []
    stream = buckets(live_source(spec.dnse, day)[1]) if live_source else []
    today = merge_points(rest, stream)
    rows: list[tuple[date, list[dict[str, Any]]]] = [(day, today)] if today else []
    past = history.sessions_before(day, sessions - len(rows))
    loaded = history.load(spec.dnse, past)
    rows += [(d, loaded[d]) for d in past if loaded.get(d)]
    rows.sort(key=lambda r: r[0])
    return {"symbol": SYMBOL, "bucket_minutes": size, "requested": sessions, "complete": len(rows) == sessions,
            "session_status": "live" if is_live(now, day) and bool(today) else "closed",
            "as_of": now.astimezone(TZ).isoformat(timespec="seconds"),
            "sessions": [{"day": d.isoformat(), "points": regroup(pts, size)} for d, pts in rows]}


def session_view(intraday: IndexIntraday, history: VolumeHistory, now: datetime,
                 live_source: LiveSource | None = None) -> dict[str, Any]:
    """JSON cho `/api/market/session`: đường khối lượng lũy kế hôm nay, phiên trước, trung bình cùng giờ và nhận định
    trong phiên. `card`: thẻ VN-Index đã dựng (cùng số với thanh chỉ số), truyền vào từ route."""
    day, data = intraday.series(now)
    spec = next(s for s in INDICES if s.id == SYMBOL)
    entry, _ = data[SYMBOL]
    rest = entry.points if entry and entry.day == day else []
    stream = buckets(live_source(spec.dnse, day)[1]) if live_source else []
    today = merge_points(rest, stream)
    # Hôm nay chưa có điểm nào (đầu phiên, nghỉ lễ): xem lại phiên gần nhất có dữ liệu
    shown = day
    if not today and entry and entry.day != day and entry.points:
        shown, today = entry.day, entry.points
    past = history.sessions_before(shown)
    loaded = history.load(spec.dnse, past)
    live = is_live(now, day) and shown == day
    cut = None
    if live:      # khung có đầu khung + 5 phút <= bây giờ là khung đã đủ
        m = now.astimezone(TZ)
        mins = m.hour * 60 + m.minute - 5
        cut = f"{mins // 60:02d}:{mins % 60:02d}"
    liq = liquidity_profile(today, loaded, past[0] if past else None, cut)
    return {"session_day": shown.isoformat(), "current_day": day.isoformat(),
            "session_status": "live" if live else "closed",
            "as_of": now.astimezone(TZ).isoformat(timespec="seconds"), "unit": "shares", "bucket_minutes": 5,
            "prev_day": past[0].isoformat() if past else None,
            "first_t": today[0]["t"] if today else None, "liquidity": liq}


__all__ = ["VolumeHistory", "bucket_end", "cumulative", "day_position", "live_brief", "multi_day_view", "regroup", "vs_base", "liquidity_profile", "session_view"]
