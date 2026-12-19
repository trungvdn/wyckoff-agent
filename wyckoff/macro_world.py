"""View model trang Vĩ mô Thế giới V1.0 (#83, 18/12/2026, docs/macro.md#thế-giới).

Mọi con số tính ở đây từ số đã công bố tới ngày xem (`macro_view._rows` đọc `MacroStore.history(day)`), giao diện chỉ
hiển thị. Mô hình thống nhất của một chỉ số (`metric`) tách rõ:

- **Quan sát mới nhất** (`latest_value`, `latest_date`): số của phiên (chuỗi ngày) hoặc kỳ (tháng, quý) cuối cùng.
- **Thay đổi so kỳ liền trước** (`change`, `change_basis`): phiên liền trước với chuỗi ngày, tháng (quý) liền trước với
  chuỗi tháng (quý). Lãi suất, lợi suất đổi bằng điểm % (giao diện viết bps, 1 điểm % = 100 bps).
- **Các khoảng so sánh** (`horizons`: 1D, 1W, 1M, 3M, YTD, 1Y): so với quan sát gần nhất không sau mốc, trong dung sai
  (`TOLERANCE_DAYS`); chuỗi tháng, quý không có 1D, 1W (không tạo biến động ngày giả).
- **Xu hướng** (`trend`): chuỗi ngày xét bình quân của các tháng **đã kết thúc**, ghi rõ cơ sở để không mâu thuẫn với
  thay đổi theo phiên ("Đi ngang so phiên trước" và "Tăng 6 tháng" là hai câu về hai thứ khác nhau).
- **Kỳ chưa hoàn tất** (`partial_month`): tháng của ngày xem chưa hết thì bình quân tháng đó là tạm tính.
- **Phân vị 5 năm** (`pct5y`): vị trí của số mới nhất trong các quan sát 5 năm gần nhất.

Bức tranh vĩ mô toàn cầu (`pulse`), Tác động tới Việt Nam (`impact`) và Heatmap (`heatmap`) dùng các số trên; quy tắc
ghi ở `basis` của từng mục để giao diện hiện "Cơ sở đánh giá". Chỉ mô tả diễn biến và kênh tác động thường gặp, không
dự báo, không khuyến nghị mua bán (CLAUDE.md, bất biến 6). Không dùng điểm số tổng hợp 0–100.
"""
from __future__ import annotations

import bisect
from datetime import date, timedelta
from statistics import fmean, median, pstdev
from typing import Any, Callable

from wyckoff.fmt import vn_num
from wyckoff.macro import SERIES, MacroStore, period_end
from wyckoff.macro_view import (INDICATORS, SOURCE_LABEL, _contiguous, _rows, _shift, can_rebase, change, periodic,
                                prev_of, primary_source, streak)

HORIZONS = ("1d", "1w", "1m", "3m", "ytd", "1y")
HORIZON_LABEL = {"1d": "1 phiên", "1w": "1 tuần", "1m": "1 tháng", "3m": "3 tháng", "ytd": "Từ đầu năm", "1y": "1 năm"}
TOLERANCE_DAYS = 7      # chuỗi ngày: quan sát tham chiếu cách mốc tối đa 7 ngày (nghỉ lễ), xa hơn là thiếu số
PCT_YEARS = 5
PCT_MIN = {"D": 250, "M": 24, "Q": 8}   # phân vị cần ít nhất ngần này quan sát trong cửa sổ 5 năm
SPARK_DAYS = 66          # khoảng 3 tháng phiên giao dịch
# Lãi suất, lợi suất: thay đổi viết bằng bps. Tỷ lệ khác (thất nghiệp, CPI so cùng kỳ) viết bằng điểm %.
RATE_KEYS = {"us_fed_rate", "ecb_rate", "us_3m", "us_2y", "us_10y", "us_10y2y", "us_10y3m", "vn_refi_rate",
             "vn_interbank_on"}
AGG_LABEL = {"avg": "Bình quân tháng", "end": "Cuối tháng", "sum": "Tổng tháng"}


def _d(s: str) -> date:
    return date.fromisoformat(s[:10])


def _minus_months(d: date, n: int) -> date:
    y, m = d.year, d.month - n
    while m < 1:
        y, m = y - 1, m + 12
    last = int(period_end(y, m)[8:10])
    return date(y, m, min(d.day, last))


def _at_or_before(rows: list[dict], dates: list[str], target: date, tol: int) -> dict | None:
    """Quan sát gần nhất không sau `target`, cách không quá `tol` ngày."""
    i = bisect.bisect_right(dates, target.isoformat()) - 1
    if i < 0:
        return None
    r = rows[i]
    return r if (target - _d(r["period"])).days <= tol else None


def horizons(rows: list[dict], key: str) -> dict[str, dict | None]:
    """Thay đổi của quan sát mới nhất so với các mốc 1D, 1W, 1M, 3M, YTD, 1Y: {h: {ref_period, ref_value, change}}.

    Chuỗi ngày: 1D là phiên liền trước (`macro_view.prev_of`), các mốc khác là quan sát gần nhất không sau mốc lịch
    (YTD: phiên cuối năm trước). Chuỗi tháng, quý: đúng kỳ lịch (tháng trước, 3 tháng trước, tháng 12 năm trước, cùng kỳ
    năm trước); kỳ đó thiếu số thì None, không lấy kỳ gần nhất. Chuỗi tháng không có 1D, 1W; chuỗi quý không có 1M.

    >>> rows = [{"period": f"2026-{m:02d}-28", "value": float(m)} for m in range(1, 13)]
    >>> h = horizons(rows, "us_unrate"); h["1d"], h["1m"]["change"], h["3m"]["change"], h["ytd"]
    (None, 1.0, 3.0, None)
    """
    ind = INDICATORS[key]
    out: dict[str, dict | None] = {h: None for h in HORIZONS}
    if len(rows) < 2:
        return out
    last = rows[-1]
    ld = _d(last["period"])

    def put(h: str, ref: dict | None) -> None:
        if ref is not None and ref is not last:
            out[h] = {"ref_period": ref["period"], "ref_value": ref["value"],
                      "change": change(ref["value"], last["value"], ind.change)}

    if ind.freq == "D":
        dates = [r["period"] for r in rows]
        put("1d", prev_of(rows, ind))
        put("1w", _at_or_before(rows, dates, ld - timedelta(days=7), TOLERANCE_DAYS))
        put("1m", _at_or_before(rows, dates, _minus_months(ld, 1), TOLERANCE_DAYS))
        put("3m", _at_or_before(rows, dates, _minus_months(ld, 3), TOLERANCE_DAYS))
        put("ytd", _at_or_before(rows, dates, date(ld.year - 1, 12, 31), TOLERANCE_DAYS + 3))
        put("1y", _at_or_before(rows, dates, _minus_months(ld, 12), TOLERANCE_DAYS))
        return out
    by = {r["period"][:7]: r for r in rows}
    ym = last["period"][:7]
    if ind.freq == "M":
        put("1m", by.get(_shift(ym, -1)))
        put("3m", by.get(_shift(ym, -3)))
    else:
        put("3m", by.get(_shift(ym, -3)))
    if ym[5:] != "12":
        put("ytd", by.get(f"{int(ym[:4]) - 1}-12"))
    put("1y", by.get(_shift(ym, -12)))
    return out


def percentile(values: list[float], v: float) -> float:
    """Percent rank (hạng giữa cho số bằng nhau) của `v` trong `values`: 0 thấp nhất, 100 cao nhất.

    >>> percentile([1, 2, 3, 4], 4), percentile([5, 5, 5], 5)
    (87.5, 50.0)
    """
    below = sum(1 for x in values if x < v - 1e-12)
    equal = sum(1 for x in values if abs(x - v) <= 1e-12)
    return round((below + equal / 2) / len(values) * 100, 1)


def pct5y(rows: list[dict], key: str) -> dict[str, Any] | None:
    """Phân vị của quan sát mới nhất trong các quan sát 5 năm gần nhất (chuỗi ngày dùng từng phiên, không gộp tháng).
    Ít hơn `PCT_MIN` quan sát thì None."""
    ind = INDICATORS[key]
    if not rows:
        return None
    ld = _d(rows[-1]["period"])
    start = _minus_months(ld, 12 * PCT_YEARS).isoformat()
    window = [r for r in rows if r["period"] > start]
    if len(window) < PCT_MIN.get(ind.freq, 24):
        return None
    vals = [r["value"] for r in window]
    return {"pct": percentile(vals, rows[-1]["value"]), "n": len(vals), "first": window[0]["period"],
            "last": window[-1]["period"], "min": round(min(vals), 4), "max": round(max(vals), 4)}


def trend(rows: list[dict], key: str, day: str) -> dict[str, Any] | None:
    """Chiều của các kỳ gần nhất, ghi rõ cơ sở. Chuỗi ngày: bình quân (hoặc số cuối, theo `year_agg`) của các tháng đã
    kết thúc tới `day`, tháng đang chạy không tính; chuỗi tháng, quý: từng kỳ, dừng ở kỳ thiếu số."""
    ind = INDICATORS[key]
    per = periodic(rows, ind, day)
    if ind.freq == "D":
        per = [p for p in per if p["period"] <= day and p["period"] < period_end(int(day[:4]), int(day[5:7]))]
        basis = AGG_LABEL.get(ind.year_agg, "Bình quân tháng").lower()
    else:
        basis = "từng quý" if ind.freq == "Q" else "từng tháng"
    s = streak(_contiguous(per, ind))
    if not s:
        return None
    return {**s, "basis": basis, "through": per[-1]["period"], "word": "quý" if ind.freq == "Q" else "tháng"}


def partial_month(key: str, rows: list[dict], day: str) -> bool:
    """Chuỗi ngày có quan sát trong tháng của `day` mà tháng chưa hết: bình quân (cuối) tháng đó là tạm tính."""
    ind = INDICATORS[key]
    if ind.freq != "D" or not rows:
        return False
    return rows[-1]["period"][:7] == day[:7] and day < period_end(int(day[:4]), int(day[5:7]))


def metric(store: MacroStore, card: dict[str, Any], day: str, sync: dict[str, dict] | None = None) -> dict[str, Any]:
    """Mô hình thống nhất của một chỉ số Thế giới (docstring module), gắn vào thẻ ở khóa `world`."""
    key = card["key"]
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    last = card.get("latest")
    src = primary_source(ind)
    st = (sync or {}).get(src or "") or {}
    basis = {"D": "phiên liền trước", "M": "tháng liền trước", "Q": "quý liền trước"}.get(ind.freq, "kỳ liền trước")
    return {
        "latest_value": last["value"] if last else None,
        "latest_date": last["period"] if last else None,
        "previous_value": (card.get("prev") or {}).get("value"),
        "previous_date": (card.get("prev") or {}).get("period"),
        "change": card.get("change"),
        "change_basis": basis,
        "frequency": ind.freq,
        "aggregation": "Quan sát theo ngày" if ind.freq == "D" else ("Số theo quý" if ind.freq == "Q" else "Số theo tháng"),
        "chart_aggregation": AGG_LABEL.get(ind.year_agg, "Bình quân tháng") if ind.freq == "D" else None,
        "unit": ind.unit,
        "source": SOURCE_LABEL.get(src or "", src),
        "release_date": last["published"] if last else None,
        "release_estimated": bool(last and last.get("published_est")),
        "updated_at": st.get("last_ok"),
        "freshness": (card.get("freshness") or {}).get("state"),
        "partial_month": partial_month(key, rows, day),
        "horizons": horizons(rows, key),
        "pct5y": pct5y(rows, key),
        "trend": trend(rows, key, day),
        "rate": card["key"] in RATE_KEYS,
        # đường diễn biến trên thẻ: chuỗi ngày 3 tháng theo phiên thật (khớp số trên thẻ), chuỗi tháng, quý 24 kỳ
        "spark": [{"p": r["period"], "v": round(r["value"], 4)} for r in rows[-SPARK_DAYS if ind.freq == "D" else -12 if ind.freq == "Q" else -24:]],
        "spark_basis": "3 tháng theo phiên" if ind.freq == "D" else ("12 quý" if ind.freq == "Q" else "24 tháng"),
    }


# ---------------------------------------------------------------------------------------------------------------------
# Bức tranh vĩ mô toàn cầu: 6 nhóm, mỗi nhóm một quy tắc ngưỡng công khai trên số của thẻ.
# Trạng thái là chiều tác động thường gặp lên điều kiện tài chính của thị trường mới nổi như Việt Nam (hỗ trợ / gây
# áp lực / trung tính), không phải dự báo hay khuyến nghị.

FED_STEP = 0.10          # DFF đổi từ 0,10 điểm % trong một phiên: Fed đổi biên lãi suất mục tiêu
FED_RECENT_DAYS = 120    # lần đổi lãi suất Fed trong 120 ngày là diễn biến của nhóm Chính sách
FED_MOVE = 0.15          # điểm %: lãi suất Fed hiệu dụng đổi từ 15 bps trong 3 tháng
YIELD_MOVE = 0.15        # điểm %: lợi suất 10 năm đổi từ 15 bps trong 1 tháng
USD_MOVE = 1.0           # %: chỉ số USD đổi từ 1% trong 1 tháng
UNRATE_MOVE = 0.3        # điểm %: thất nghiệp Mỹ đổi từ 0,3 điểm % trong 3 tháng
CPI_MOVE = 0.3           # điểm %: CPI Mỹ so cùng kỳ đổi từ 0,3 điểm % trong 3 tháng
OIL_MOVE = 10.0          # %: Brent đổi từ 10% trong 1 tháng
VIX_HIGH, VIX_LOW = 25.0, 15.0
STALE = ("late", "stale")

STATE_LABEL = {"support": "Hỗ trợ", "pressure": "Gây áp lực", "neutral": "Trung tính"}


def _h(c: dict | None, h: str) -> float | None:
    if not c or not c.get("world"):
        return None
    x = c["world"]["horizons"].get(h)
    return x["change"] if x else None


def _val(c: dict) -> str:
    v, unit = c["latest"]["value"], c["unit"]
    if unit == "%":
        return f"{vn_num(v, 2)}%"
    if unit in ("USD/thùng", "USD/tấn"):
        return f"{vn_num(v, 2)} {unit}"
    return vn_num(v, 2)


def _bps(x: float) -> str:
    n = round(x * 100)
    return f"{'+' if n > 0 else ''}{n} bps"


def _pct(x: float) -> str:
    return f"{'+' if x > 0 else ''}{vn_num(x, 2)}%"


def _date(s: str) -> str:
    return f"{s[8:10]}/{s[5:7]}/{s[:4]}"


def _month(s: str) -> str:
    return f"T{int(s[5:7])}/{s[:4]}"


def _ok(c: dict | None) -> bool:
    return bool(c and c.get("latest"))


def _stale(c: dict | None) -> bool:
    return bool(c and (c.get("freshness") or {}).get("state") in STALE)


def fed_moves(rows: list[dict], day: str, days: int = FED_RECENT_DAYS) -> list[dict]:
    """Các phiên lãi suất Fed hiệu dụng đổi từ `FED_STEP` (Fed đổi biên mục tiêu) trong `days` ngày tới `day`.

    >>> fed_moves([{"period": "2026-12-09", "value": 3.89}, {"period": "2026-12-10", "value": 4.14}], "2026-12-18")
    [{'date': '2026-12-10', 'change': 0.25}]
    """
    lo = (_d(day) - timedelta(days=days)).isoformat()
    out = []
    for a, b in zip(rows, rows[1:]):
        if b["period"] >= lo and abs(b["value"] - a["value"]) >= FED_STEP - 1e-9:
            out.append({"date": b["period"], "change": round(b["value"] - a["value"], 4)})
    return out


def _group(key: str, label: str, state: str, headline: str, text: str, lead: str, drivers: list[str], basis: str,
           strength: float, period: str | None, stale: bool = False) -> dict[str, Any]:
    return {"key": key, "label": label, "state": state, "state_label": STATE_LABEL[state], "headline": headline,
            "text": text, "lead": lead, "drivers": drivers, "basis": basis, "strength": round(strength, 2),
            "period": period, "stale": stale}


def fomc_when(e: dict | str) -> str:
    """Thời điểm công bố quyết định FOMC theo giờ Việt Nam (cùng mốc với lịch và đồng hồ đếm ngược); chỉ có ngày New
    York (dòng cũ) thì ghi ngày đó kèm múi giờ.

    >>> fomc_when({"date": "2027-01-27", "local_date": "2027-01-28", "local_time": "02:00"})
    '02:00 ngày 28/01/2027 giờ Việt Nam (14:00 ngày 27/01/2027 giờ New York)'
    """
    if isinstance(e, dict) and e.get("local_date"):
        return (f"{e['local_time']} ngày {_date(e['local_date'])} giờ Việt Nam "
                f"({e.get('origin_time', '14:00')} ngày {_date(e['date'])} giờ New York)")
    return f"ngày {_date(e if isinstance(e, str) else e['date'])} giờ New York"


def _monetary(c: dict[str, dict], fed_rows: list[dict], day: str, next_fomc: dict | str | None) -> dict | None:
    fed = c.get("us_fed_rate")
    if not _ok(fed):
        return None
    chg3 = _h(fed, "3m")
    moves = fed_moves(fed_rows, day)
    if moves:
        m = moves[-1]
        up = m["change"] > 0
        state = "pressure" if up else "support"
        # DFF đổi từ phiên sau ngày FOMC công bố: ghi ngày lãi suất hiệu dụng đổi, không gán là ngày quyết định
        head = (f"Lãi suất Fed {'tăng' if up else 'giảm'} {_bps(abs(m['change'])).lstrip('+')} "
                f"(hiệu dụng từ {_date(m['date'])})")
    elif chg3 is not None and abs(chg3) >= FED_MOVE:
        state = "pressure" if chg3 > 0 else "support"
        head = f"Lãi suất Fed {'tăng' if chg3 > 0 else 'giảm'} {_bps(abs(chg3)).lstrip('+')} trong 3 tháng"
    else:
        state = "neutral"
        head = "Fed giữ nguyên lãi suất"
    parts = [f"Lãi suất quỹ liên bang hiệu dụng {_val(fed)} ngày {_date(fed['latest']['period'])}"]
    if chg3 is not None:
        parts.append(f"{_bps(chg3)} so với 3 tháng trước")
    ecb = c.get("ecb_rate")
    if _ok(ecb):
        parts.append(f"ECB {_val(ecb)}")
    text = ", ".join(parts) + "."
    if next_fomc:
        text += f" Quyết định FOMC tiếp theo: {fomc_when(next_fomc)}."
    basis = (f"Gây áp lực khi Fed tăng lãi suất (lãi suất hiệu dụng đổi từ {vn_num(FED_STEP * 100, 0)} bps trong một "
             f"phiên trong {FED_RECENT_DAYS} ngày, hoặc tăng từ {vn_num(FED_MOVE * 100, 0)} bps trong 3 tháng); hỗ trợ khi giảm "
             "tương tự; còn lại trung tính. Lãi suất USD cao thường làm chênh lệch lãi suất USD–VND bất lợi cho VND.")
    strength = abs(moves[-1]["change"]) / FED_MOVE if moves else abs(chg3 or 0) / FED_MOVE
    return _group("monetary", "Chính sách tiền tệ", state, head, text, "us_fed_rate",
                  [k for k in ("us_fed_rate", "ecb_rate") if _ok(c.get(k))], basis, strength,
                  fed["latest"]["period"], _stale(fed))


def _yields(c: dict[str, dict]) -> dict | None:
    y10 = c.get("us_10y")
    if not _ok(y10):
        return None
    m1 = _h(y10, "1m")
    if m1 is not None and abs(m1) >= YIELD_MOVE:
        state = "pressure" if m1 > 0 else "support"
        head = f"Lợi suất 10 năm {'tăng' if m1 > 0 else 'giảm'} {_bps(abs(m1)).lstrip('+')} trong 1 tháng"
    else:
        state = "neutral"
        head = "Lợi suất 10 năm ít thay đổi trong 1 tháng"
    parts = [f"US10Y {_val(y10)}" + (f" ({_bps(m1)} so với 1 tháng trước)" if m1 is not None else "")]
    y2, sp = c.get("us_2y"), c.get("us_10y2y")
    if _ok(y2):
        parts.append(f"US2Y {_val(y2)}")
    if _ok(sp):
        v = sp["latest"]["value"]
        parts.append(f"chênh lệch 10 năm – 2 năm {_bps(v)}" + (", đường cong đảo ngược" if v < 0 else ""))
    basis = (f"Gây áp lực khi lợi suất trái phiếu Mỹ 10 năm tăng từ {vn_num(YIELD_MOVE * 100, 0)} bps trong 1 tháng (chi "
             "phí vốn toàn cầu cao hơn, tài sản rủi ro ở thị trường mới nổi kém hấp dẫn tương đối); hỗ trợ khi giảm tương "
             "tự; còn lại trung tính.")
    return _group("yields", "Lợi suất và thanh khoản", state, head, "; ".join(parts) + ".", "us_10y",
                  [k for k in ("us_10y", "us_2y", "us_10y2y") if _ok(c.get(k))], basis, abs(m1 or 0) / YIELD_MOVE,
                  y10["latest"]["period"], _stale(y10))


def _fx(c: dict[str, dict]) -> dict | None:
    usd = c.get("usd_broad")
    if not _ok(usd):
        return None
    m1 = _h(usd, "1m")
    if m1 is not None and abs(m1) >= USD_MOVE:
        state = "pressure" if m1 > 0 else "support"
        head = f"USD {'mạnh lên' if m1 > 0 else 'suy yếu'} {_pct(abs(m1)).lstrip('+')} trong 1 tháng"
    else:
        state = "neutral"
        head = "Chỉ số USD ít thay đổi trong 1 tháng"
    parts = [f"Chỉ số USD rộng (Fed, không phải DXY) {_val(usd)}" + (f", {_pct(m1)} so với 1 tháng trước" if m1 is not None else "")]
    cny = c.get("usd_cny")
    if _ok(cny) and _h(cny, "1m") is not None:
        parts.append(f"USD/CNY {vn_num(cny['latest']['value'], 4)} ({_pct(_h(cny, '1m'))})")
    basis = (f"Gây áp lực khi chỉ số USD rộng của Fed tăng từ {vn_num(USD_MOVE, 0)}% trong 1 tháng (áp lực lên tỷ giá USD/VND, "
             "dòng vốn ngoại); hỗ trợ khi giảm tương tự; còn lại trung tính.")
    return _group("fx", "Tiền tệ và tỷ giá", state, head, "; ".join(parts) + ".", "usd_broad",
                  [k for k in ("usd_broad", "usd_cny", "usd_jpy", "eur_usd") if _ok(c.get(k))], basis,
                  abs(m1 or 0) / USD_MOVE, usd["latest"]["period"], _stale(usd))


def _growth(c: dict[str, dict]) -> dict | None:
    un, nfp, gdp = c.get("us_unrate"), c.get("us_nfp"), c.get("us_gdp_qoq")
    if not _ok(un):
        return None
    m3 = _h(un, "3m")
    if m3 is not None and abs(m3) >= UNRATE_MOVE:
        state = "pressure" if m3 > 0 else "support"
        head = f"Thất nghiệp Mỹ {'tăng' if m3 > 0 else 'giảm'} {vn_num(abs(m3), 1)} điểm % trong 3 tháng"
    else:
        state = "neutral"
        head = f"Thất nghiệp Mỹ ổn định quanh {_val(un)}"
    parts = [f"Tỷ lệ thất nghiệp {_month(un['latest']['period'])} {_val(un)}"]
    if _ok(nfp):
        parts.append(f"việc làm phi nông nghiệp {'+' if nfp['latest']['value'] > 0 else ''}{vn_num(nfp['latest']['value'], 0)} nghìn")
    if _ok(gdp):
        parts.append(f"GDP thực {_period_q(gdp['latest']['period'])} {_val(gdp)} (năm hóa)")
    basis = (f"Gây áp lực khi thất nghiệp Mỹ tăng từ {vn_num(UNRATE_MOVE, 1)} điểm % trong 3 tháng (cầu của thị trường xuất "
             "khẩu lớn nhất của Việt Nam có thể yếu đi); hỗ trợ khi giảm tương tự; còn lại trung tính.")
    return _group("growth", "Tăng trưởng và việc làm", state, head, "; ".join(parts) + ".", "us_unrate",
                  [k for k in ("us_unrate", "us_nfp", "us_gdp_qoq") if _ok(c.get(k))], basis,
                  abs(m3 or 0) / UNRATE_MOVE, un["latest"]["period"], _stale(un))


def _period_q(p: str) -> str:
    return f"Q{(int(p[5:7]) + 2) // 3}/{p[:4]}"


def _inflation(c: dict[str, dict]) -> dict | None:
    cpi = c.get("us_cpi_yoy")
    if not _ok(cpi):
        return None
    m3 = _h(cpi, "3m")
    if m3 is not None and abs(m3) >= CPI_MOVE:
        state = "pressure" if m3 > 0 else "support"
        head = f"Lạm phát Mỹ {'tăng tốc' if m3 > 0 else 'hạ nhiệt'}: {_val(cpi)} so cùng kỳ"
    else:
        state = "neutral"
        head = f"Lạm phát Mỹ ít thay đổi: {_val(cpi)} so cùng kỳ"
    parts = [f"CPI {_month(cpi['latest']['period'])} {_val(cpi)}" +
             (f", {'+' if m3 > 0 else ''}{vn_num(m3, 2)} điểm % so với 3 tháng trước" if m3 is not None else "")]
    for k, n in (("us_core_cpi_yoy", "CPI lõi"), ("us_core_pce_yoy", "PCE lõi")):
        if _ok(c.get(k)):
            parts.append(f"{n} {_month(c[k]['latest']['period'])} {_val(c[k])}")
    basis = (f"Gây áp lực khi CPI Mỹ so cùng kỳ tăng từ {vn_num(CPI_MOVE, 1)} điểm % trong 3 tháng (Fed khó nới lỏng); hỗ "
             "trợ khi giảm tương tự; còn lại trung tính.")
    return _group("inflation", "Lạm phát", state, head, "; ".join(parts) + ".", "us_cpi_yoy",
                  [k for k in ("us_cpi_yoy", "us_core_cpi_yoy", "us_core_pce_yoy") if _ok(c.get(k))], basis,
                  abs(m3 or 0) / CPI_MOVE, cpi["latest"]["period"], _stale(cpi))


def _commodities(c: dict[str, dict]) -> dict | None:
    brent, vix = c.get("brent"), c.get("vix")
    if not _ok(brent) and not _ok(vix):
        return None
    votes, parts, heads, strength = [], [], [], 0.0
    if _ok(brent):
        m1 = _h(brent, "1m")
        parts.append(f"Brent {_val(brent)}" + (f" ({_pct(m1)} trong 1 tháng)" if m1 is not None else ""))
        if m1 is not None and abs(m1) >= OIL_MOVE:
            votes.append("pressure" if m1 > 0 else "support")
            heads.append(f"Dầu Brent {'tăng' if m1 > 0 else 'giảm'} {_pct(abs(m1)).lstrip('+')} trong 1 tháng")
            strength = max(strength, abs(m1) / OIL_MOVE)
    if _ok(vix):
        v = vix["latest"]["value"]
        parts.append(f"VIX {vn_num(v, 2)}")
        if v >= VIX_HIGH:
            votes.append("pressure")
            heads.append(f"VIX ở mức cao {vn_num(v, 1)}: tâm lý né rủi ro")
            strength = max(strength, v / VIX_HIGH)
        elif v <= VIX_LOW:
            votes.append("support")
            heads.append(f"VIX thấp {vn_num(v, 1)}: tâm lý thị trường ổn định")
            strength = max(strength, VIX_LOW / max(v, 1))
    state = votes[0] if votes and len(set(votes)) == 1 else "neutral"
    head = heads[0] if len(heads) == 1 or (heads and state != "neutral") else \
        ("Tín hiệu trái chiều giữa giá dầu và VIX" if heads else "Giá dầu và VIX ít biến động")
    basis = (f"Dầu Brent tăng từ {vn_num(OIL_MOVE, 0)}% trong 1 tháng gây áp lực (chi phí nhiên liệu, lạm phát nhập khẩu), giảm "
             f"tương tự là hỗ trợ; VIX từ {vn_num(VIX_HIGH, 0)} là né rủi ro (áp lực), tới {vn_num(VIX_LOW, 0)} là ổn định (hỗ "
             "trợ). Hai tín hiệu ngược chiều thì trung tính.")
    lead = "brent" if _ok(brent) else "vix"
    return _group("commodities", "Hàng hóa và rủi ro", state, head, "; ".join(parts) + ".", lead,
                  [k for k in ("brent", "wti", "copper", "iron_ore", "vix") if _ok(c.get(k))], basis, strength,
                  (brent or vix)["latest"]["period"], _stale(c.get(lead)))


MIN_GROUPS = 4        # ít hơn 4 nhóm có số còn mới thì chưa kết luận trạng thái chung


def pulse(cards: dict[str, dict], fed_rows: list[dict], day: str, next_fomc: dict | str | None) -> dict[str, Any]:
    """Bức tranh vĩ mô toàn cầu: 6 nhóm (bỏ nhóm thiếu số), trạng thái chung khi đủ `MIN_GROUPS` nhóm có số còn mới.

    Trạng thái chung đếm nhóm hỗ trợ và gây áp lực (không phải điểm số), nhãn theo `regime`. Nhóm có số chậm cập nhật
    vẫn hiện nhưng không được đếm.
    """
    groups = [g for g in (_monetary(cards, fed_rows, day, next_fomc), _yields(cards), _fx(cards), _growth(cards),
                          _inflation(cards), _commodities(cards)) if g]
    for g in groups:
        g.update(_delta(g, cards, fed_rows, day))
    fresh = [g for g in groups if not g["stale"]]
    sup = [g for g in fresh if g["state"] == "support"]
    pre = [g for g in fresh if g["state"] == "pressure"]
    overall = None
    if len(fresh) >= MIN_GROUPS:
        overall = {**regime(len(sup), len(pre)),
                   "counts": {"support": len(sup), "pressure": len(pre), "neutral": len(fresh) - len(sup) - len(pre)}}
    key_moves = sorted([g for g in fresh if g["state"] != "neutral"], key=lambda g: -g["strength"])[:3]
    return {"overall": overall, "groups": groups, "key": [g["key"] for g in key_moves],
            "support": [g["key"] for g in sup], "pressure": [g["key"] for g in pre],
            "headline": headline([g["short"] for g in key_moves[:2]]),
            "basis": (f"Mỗi nhóm có một quy tắc ngưỡng công khai trên số đã công bố (xem từng nhóm). Trạng thái chung chỉ "
                      f"nêu khi có ít nhất {MIN_GROUPS} nhóm có số còn mới, đếm số nhóm: từ 4 nhóm gây áp lực và không nhóm "
                      "nào hỗ trợ là Áp lực cao; nhóm gây áp lực hơn nhóm hỗ trợ từ 2 là Thận trọng; ngược lại là Thuận "
                      "lợi; có cả nhóm hỗ trợ và gây áp lực là Phân hóa; còn lại Trung tính. Không phải điểm số, không dự "
                      "báo. Tiêu đề ghép hai diễn biến mạnh nhất so với ngưỡng của nhóm.")}


def regime(sup: int, pre: int) -> dict[str, str]:
    """Nhãn trạng thái chung từ số nhóm hỗ trợ và gây áp lực (không phải điểm số).

    >>> regime(0, 4)["label"], regime(1, 3)["label"], regime(3, 1)["label"], regime(2, 3)["label"], regime(0, 1)["label"]
    ('Áp lực cao', 'Thận trọng', 'Thuận lợi', 'Phân hóa', 'Trung tính')
    """
    if pre >= 4 and sup == 0:
        return {"state": "pressure", "tone": "high", "label": "Áp lực cao"}
    if pre - sup >= 2:
        return {"state": "pressure", "tone": "caution", "label": "Thận trọng"}
    if sup - pre >= 2:
        return {"state": "support", "tone": "favorable", "label": "Thuận lợi"}
    if sup and pre:
        return {"state": "neutral", "tone": "mixed", "label": "Phân hóa"}
    return {"state": "neutral", "tone": "neutral", "label": "Trung tính"}


def headline(shorts: list[str]) -> str:
    """Tiêu đề Bức tranh: hai diễn biến mạnh nhất, viết thường chữ đầu của vế sau trừ từ viết tắt (USD, Fed).

    >>> headline(["USD mạnh lên", "Lợi suất dài hạn hạ nhiệt"])
    'USD mạnh lên, lợi suất dài hạn hạ nhiệt'
    >>> headline(["Lạm phát Mỹ tăng tốc", "Fed tăng lãi suất"])
    'Lạm phát Mỹ tăng tốc, Fed tăng lãi suất'
    >>> headline([])
    'Các nhóm vĩ mô chưa có biến động vượt ngưỡng'
    """
    if not shorts:
        return "Các nhóm vĩ mô chưa có biến động vượt ngưỡng"
    out = shorts[0]
    for t in shorts[1:]:
        keep = t.split(" ")[0] in ACRONYMS
        out += ", " + (t if keep else t[0].lower() + t[1:])
    return out


ACRONYMS = {"USD", "Fed", "VIX", "CPI", "GDP", "ECB", "PCE", "NFP"}


def _fmt_delta(x: float, c: dict) -> str:
    """Lãi suất, lợi suất đổi bằng bps; tỷ lệ khác (thất nghiệp, CPI so cùng kỳ) bằng điểm %."""
    if c["unit"] == "%" and c["change_kind"] == "pt":
        if (c.get("world") or {}).get("rate"):
            return _bps(x)
        return f"{'+' if x > 0 else ''}{vn_num(x, 2)} điểm %"
    if c["change_kind"] == "pct":
        return _pct(x)
    return f"{'+' if x > 0 else ''}{vn_num(x, 2)}"


def _delta(g: dict, cards: dict[str, dict], fed_rows: list[dict], day: str) -> dict[str, Any]:
    """Diễn biến gọn của nhóm cho Tổng quan: cụm từ ngắn (`short`), chỉ số dẫn, thay đổi kèm khoảng (`delta`)."""
    lead = cards.get(g["lead"]) or {}
    name = {"us_fed_rate": "Lãi suất Fed", "us_10y": "Lợi suất TP Mỹ 10 năm", "usd_broad": "Chỉ số USD rộng",
            "us_unrate": "Thất nghiệp Mỹ", "us_cpi_yoy": "CPI Mỹ", "brent": "Dầu Brent", "vix": "VIX"}.get(g["lead"], g["lead"])
    h = "1m"
    if g["key"] == "monetary":
        moves = fed_moves(fed_rows, day)
        if moves:
            m = moves[-1]
            short = "Fed tăng lãi suất" if m["change"] > 0 else "Fed giảm lãi suất"
            return {"short": short, "lead_name": name, "delta": {"text": _bps(m["change"]), "h": "kỳ họp",
                                                                 "dir": "up" if m["change"] > 0 else "down"}}
        h = "3m"
        short = {"pressure": "Fed thắt chặt", "support": "Fed nới lỏng"}.get(g["state"], "Fed giữ lãi suất")
    elif g["key"] == "yields":
        short = {"pressure": "Lợi suất dài hạn tăng", "support": "Lợi suất dài hạn hạ nhiệt"}.get(g["state"], "Lợi suất dài hạn ít đổi")
    elif g["key"] == "fx":
        short = {"pressure": "USD mạnh lên", "support": "USD suy yếu"}.get(g["state"], "USD ít đổi")
    elif g["key"] == "growth":
        h = "3m"
        short = {"pressure": "Thất nghiệp Mỹ tăng", "support": "Thất nghiệp Mỹ giảm"}.get(g["state"], "Việc làm Mỹ ổn định")
    elif g["key"] == "inflation":
        h = "3m"
        short = {"pressure": "Lạm phát Mỹ tăng tốc", "support": "Lạm phát Mỹ hạ nhiệt"}.get(g["state"], "Lạm phát Mỹ ít đổi")
    elif g["lead"] == "vix":
        h = "level"
        v = (lead.get("latest") or {}).get("value", 0)
        short = "VIX ở mức cao" if v >= VIX_HIGH else "VIX thấp" if v <= VIX_LOW else "VIX trung bình"
    else:
        x1 = _h(lead, "1m")
        short = ("Giá dầu ít đổi" if x1 is None or abs(x1) < OIL_MOVE else "Giá dầu tăng mạnh" if x1 > 0
                 else "Giá dầu giảm mạnh")
    if h == "level":
        v = lead.get("latest", {}).get("value")
        return {"short": short, "lead_name": name,
                "delta": {"text": vn_num(v, 2) if v is not None else "—", "h": "mức", "dir": None}}
    x = _h(lead, h) if lead else None
    return {"short": short, "lead_name": name,
            "delta": {"text": _fmt_delta(x, lead) if x is not None else "—", "h": {"1m": "1T", "3m": "3T"}[h],
                      "dir": None if x is None else "flat" if abs(x) < 1e-9 else "up" if x > 0 else "down"}}


# ---------------------------------------------------------------------------------------------------------------------
# Thế giới ảnh hưởng gì đến Việt Nam: kênh tác động thường gặp, mức cần theo dõi theo độ lớn biến động so với ngưỡng.

Impact = dict[str, Any]
IMPACT: list[Impact] = [
    {"key": "usd", "factor": "Chỉ số USD", "lead": "usd_broad", "horizon": "1m", "move": USD_MOVE, "vn": "vn_central_rate",
     "channel": "Tỷ giá USD/VND, dòng vốn ngoại",
     "sectors": "Xuất khẩu, nhập khẩu nguyên liệu, doanh nghiệp vay nợ USD",
     "mechanism": "USD mạnh lên so với rổ tiền tệ thường đi kèm áp lực lên tỷ giá USD/VND và dòng vốn ngoại rời thị trường "
                  "mới nổi; USD yếu đi thì ngược lại.",
     "benefit": "Doanh nghiệp có doanh thu bằng USD và chi phí bằng VND (dệt may, thủy sản, gỗ) khi USD mạnh lên.",
     "pressure": "Doanh nghiệp nhập khẩu nguyên liệu hoặc vay nợ bằng USD (thép, phân bón, hàng không) khi USD mạnh lên.",
     "change_if": "Chỉ số USD đảo chiều quá 1% trong một tháng, hoặc NHNN điều chỉnh tỷ giá trung tâm, can thiệp thị trường.",
     "links": [("Tỷ giá trung tâm USD/VND", "/thi-truong/vi-mo?muc=chi-so&chi-so=vn_central_rate")]},
    {"key": "yield", "factor": "Lợi suất TP Mỹ 10 năm", "lead": "us_10y", "horizon": "1m", "move": YIELD_MOVE,
     "vn": "vn_interbank_on", "channel": "Chi phí vốn toàn cầu, định giá cổ phiếu",
     "sectors": "Ngân hàng, bất động sản, chứng khoán",
     "mechanism": "Lợi suất trái phiếu Mỹ là mặt bằng chi phí vốn toàn cầu: tăng thì tài sản rủi ro ở thị trường mới nổi kém "
                  "hấp dẫn tương đối và định giá cổ phiếu thường chịu áp lực.",
     "benefit": "Nhóm ít nợ vay, có tiền mặt ròng khi lợi suất tăng; nhóm nhạy lãi suất khi lợi suất giảm.",
     "pressure": "Nhóm nhạy lãi suất, dùng đòn bẩy cao (bất động sản, chứng khoán) khi lợi suất tăng.",
     "change_if": "Lợi suất 10 năm đảo chiều quá 15 bps trong một tháng, hoặc Fed thay đổi định hướng chính sách.",
     "links": [("Lãi suất liên ngân hàng qua đêm", "/thi-truong/vi-mo?muc=chi-so&chi-so=vn_interbank_on")]},
    {"key": "fed", "factor": "Lãi suất Fed", "lead": "us_fed_rate", "horizon": "3m", "move": FED_MOVE, "vn": "vn_refi_rate",
     "channel": "Điều kiện tài chính quốc tế, chênh lệch lãi suất USD–VND",
     "sectors": "Ngân hàng, chứng khoán, bất động sản",
     "mechanism": "Fed tăng lãi suất làm chênh lệch lãi suất USD–VND bất lợi cho VND, thu hẹp dư địa nới lỏng của NHNN; Fed "
                  "giảm lãi suất thì nới dư địa này.",
     "benefit": "Nhóm hưởng lợi từ mặt bằng lãi suất thấp (bất động sản, chứng khoán) khi Fed giảm lãi suất.",
     "pressure": "Cùng các nhóm này khi Fed tăng lãi suất hoặc giữ lâu ở mức cao.",
     "change_if": "Fed thay đổi lãi suất ở cuộc họp FOMC tiếp theo hoặc thay đổi dự phóng lãi suất (SEP).",
     "links": [("Lãi suất tái cấp vốn NHNN", "/thi-truong/vi-mo?muc=chi-so&chi-so=vn_refi_rate")]},
    {"key": "oil", "factor": "Dầu Brent", "lead": "brent", "horizon": "1m", "move": OIL_MOVE, "vn": "vn_cpi_yoy",
     "channel": "Chi phí nhiên liệu, lạm phát nhập khẩu",
     "sectors": "Dầu khí, vận tải, hàng không, nhựa và hóa chất",
     "mechanism": "Giá dầu tăng làm tăng chi phí nhiên liệu và giá xăng dầu trong nước, có thể đẩy CPI Việt Nam lên; giá dầu "
                  "giảm thì ngược lại.",
     "benefit": "Doanh nghiệp khai thác, dịch vụ dầu khí khi giá dầu tăng; nhóm dùng nhiều nhiên liệu khi giá dầu giảm.",
     "pressure": "Hàng không, vận tải, logistics, nhựa và hóa chất khi giá dầu tăng.",
     "change_if": "Brent đảo chiều quá 10% trong một tháng, hoặc OPEC+ thay đổi sản lượng.",
     "links": [("CPI Việt Nam", "/thi-truong/vi-mo?muc=chi-so&chi-so=vn_cpi_yoy")]},
    {"key": "vix", "factor": "VIX", "lead": "vix", "horizon": "level", "move": VIX_HIGH, "vn": None,
     "channel": "Khẩu vị rủi ro, dòng vốn ngoại",
     "sectors": "Cổ phiếu vốn hóa lớn khối ngoại sở hữu nhiều, chứng khoán",
     "mechanism": "VIX cao là tâm lý né rủi ro trên thị trường Mỹ, thường đi kèm dòng vốn rút khỏi thị trường mới nổi; VIX thấp "
                  "là tâm lý ổn định.",
     "benefit": "Nhóm phòng thủ (tiện ích, hàng tiêu dùng thiết yếu) thường ít biến động hơn khi VIX cao.",
     "pressure": "Cổ phiếu khối ngoại sở hữu nhiều và nhóm chứng khoán khi VIX tăng mạnh.",
     "change_if": f"VIX vượt {vn_num(VIX_HIGH, 0)} (né rủi ro) hoặc về dưới {vn_num(VIX_LOW, 0)} (ổn định).",
     "links": [("VN-Index tổng quan thị trường", "/thi-truong")]},
    {"key": "cny", "factor": "USD/CNY", "lead": "usd_cny", "horizon": "1m", "move": 1.0, "vn": None,
     "channel": "Cạnh tranh hàng Trung Quốc, giá nguyên liệu nhập",
     "sectors": "Thép, dệt may, hàng tiêu dùng, nguyên liệu nhập từ Trung Quốc",
     "mechanism": "Nhân dân tệ yếu đi (USD/CNY tăng) làm hàng Trung Quốc rẻ hơn: nguyên liệu nhập rẻ hơn nhưng cạnh tranh "
                  "với hàng Việt Nam ở trong nước và thị trường xuất khẩu gay gắt hơn.",
     "benefit": "Doanh nghiệp nhập nguyên liệu từ Trung Quốc khi nhân dân tệ yếu đi.",
     "pressure": "Ngành cạnh tranh trực tiếp với hàng Trung Quốc (thép, dệt may) khi nhân dân tệ yếu đi.",
     "change_if": "USD/CNY đảo chiều quá 1% trong một tháng, hoặc Ngân hàng Nhân dân Trung Quốc đổi tỷ giá tham chiếu.",
     "links": []},
    {"key": "copper", "factor": "Giá đồng", "lead": "copper", "horizon": "3m", "move": 10.0, "vn": None,
     "channel": "Giá nguyên liệu kim loại màu",
     "sectors": "Dây cáp điện, thiết bị điện, xây lắp điện",
     "mechanism": "Đồng là nguyên liệu chính của dây cáp điện và thiết bị điện: giá đồng tăng làm tăng chi phí đầu vào, giá "
                  "giảm thì ngược lại.",
     "benefit": "Doanh nghiệp có tồn kho đồng giá thấp khi giá tăng; nhóm dùng nhiều đồng khi giá giảm.",
     "pressure": "Doanh nghiệp dây cáp, thiết bị điện không chuyển được chi phí sang giá bán khi giá đồng tăng.",
     "change_if": "Giá đồng đảo chiều quá 10% trong ba tháng.",
     "links": []},
    {"key": "iron_ore", "factor": "Giá quặng sắt", "lead": "iron_ore", "horizon": "3m", "move": 10.0, "vn": None,
     "channel": "Giá nguyên liệu luyện thép",
     "sectors": "Thép, xây dựng, vật liệu xây dựng",
     "mechanism": "Quặng sắt là chi phí đầu vào chính của thép lò cao: giá quặng tăng làm tăng giá thành thép, giá giảm thì "
                  "ngược lại.",
     "benefit": "Doanh nghiệp thép có tồn kho quặng giá thấp khi giá tăng; nhóm dùng nhiều thép khi giá giảm.",
     "pressure": "Doanh nghiệp thép lò cao không chuyển được chi phí sang giá bán khi giá quặng tăng.",
     "change_if": "Giá quặng sắt đảo chiều quá 10% trong ba tháng.",
     "links": []},
]

# Tác động kinh tế tới Việt Nam theo chiều biến động (khác chiều số học): hỗ trợ, gây áp lực, phân hóa (tùy ngành).
# `short`: kênh ngắn cho Tổng quan; `flow`: chuỗi truyền dẫn theo chiều tăng / giảm.
IMPACT_EFFECT: dict[str, dict[str, Any]] = {
    "usd": {"up": "pressure", "down": "support", "short": "Tỷ giá, dòng vốn",
            "flow": {"up": ["USD mạnh lên", "Áp lực tỷ giá USD/VND", "Chi phí nhập khẩu, nợ USD tăng"],
                     "down": ["USD suy yếu", "Tỷ giá USD/VND bớt áp lực", "Dòng vốn ngoại dễ quay lại"]}},
    "yield": {"up": "pressure", "down": "support", "short": "Chi phí vốn",
              "flow": {"up": ["Lợi suất Mỹ tăng", "Chi phí vốn toàn cầu tăng", "Định giá cổ phiếu chịu áp lực"],
                       "down": ["Lợi suất Mỹ giảm", "Chi phí vốn toàn cầu giảm", "Định giá cổ phiếu bớt áp lực"]}},
    "fed": {"up": "pressure", "down": "support", "short": "Chênh lệch lãi suất",
            "flow": {"up": ["Fed tăng lãi suất", "Chênh lệch lãi suất USD–VND bất lợi", "Dư địa nới lỏng của NHNN hẹp lại"],
                     "down": ["Fed giảm lãi suất", "Chênh lệch lãi suất USD–VND thu hẹp", "NHNN có thêm dư địa nới lỏng"]}},
    "oil": {"up": "mixed", "down": "mixed", "short": "Chi phí nhiên liệu",
            "flow": {"up": ["Giá dầu tăng", "Chi phí nhiên liệu tăng", "Áp lực CPI, lợi cho dầu khí"],
                     "down": ["Giá dầu giảm", "Chi phí nhiên liệu giảm", "Lợi cho vận tải, bất lợi cho dầu khí"]}},
    "vix": {"up": "pressure", "down": "support", "short": "Khẩu vị rủi ro",
            "flow": {"up": ["VIX cao", "Nhà đầu tư né rủi ro", "Dòng vốn rút khỏi thị trường mới nổi"],
                     "down": ["VIX thấp", "Tâm lý ổn định", "Dòng vốn ít biến động"]}},
    "cny": {"up": "mixed", "down": "mixed", "short": "Cạnh tranh hàng Trung Quốc",
            "flow": {"up": ["Nhân dân tệ yếu đi", "Hàng Trung Quốc rẻ hơn", "Nguyên liệu nhập rẻ, cạnh tranh gay gắt"],
                     "down": ["Nhân dân tệ mạnh lên", "Hàng Trung Quốc đắt hơn", "Bớt cạnh tranh, nguyên liệu nhập đắt"]}},
    "copper": {"up": "mixed", "down": "mixed", "short": "Giá nguyên liệu",
               "flow": {"up": ["Giá đồng tăng", "Chi phí dây cáp, thiết bị điện tăng", "Biên lợi nhuận chịu áp lực"],
                        "down": ["Giá đồng giảm", "Chi phí đầu vào giảm", "Tồn kho giá cao bị giảm giá trị"]}},
    "iron_ore": {"up": "mixed", "down": "mixed", "short": "Giá nguyên liệu",
                 "flow": {"up": ["Quặng sắt tăng", "Giá thành thép tăng", "Biên lợi nhuận thép chịu áp lực"],
                          "down": ["Quặng sắt giảm", "Giá thành thép giảm", "Tồn kho giá cao bị giảm giá trị"]}},
}
EFFECT_LABEL = {"support": "Hỗ trợ", "pressure": "Gây áp lực", "mixed": "Phân hóa", "neutral": "Trung tính"}
SYNC_DAYS = 7          # hai chuỗi theo ngày lệch hơn 7 ngày quan sát thì cảnh báo, không coi là đồng kỳ


def sync_check(world_period: str, world_freq: str, vn_period: str, vn_freq: str) -> dict[str, Any]:
    """So ngày quan sát của chỉ số thế giới và chỉ số Việt Nam đặt cạnh: lệch bao nhiêu ngày, có cảnh báo không.

    >>> sync_check("2026-12-11", "D", "2026-11-20", "D")["warn"]
    True
    >>> sync_check("2026-12-11", "D", "2026-12-10", "D")["warn"]
    False
    >>> sync_check("2026-12-11", "D", "2026-11-30", "M")["kind"]
    'freq'
    """
    gap = abs((_d(world_period) - _d(vn_period)).days)
    if world_freq != vn_freq:
        return {"gap_days": gap, "warn": True, "kind": "freq",
                "note": "Hai chỉ số khác tần suất (ngày và tháng): chỉ đặt cạnh để tham khảo, không phải số đồng kỳ."}
    warn = gap > (SYNC_DAYS if world_freq == "D" else 31)
    return {"gap_days": gap, "warn": warn, "kind": "gap" if warn else "ok",
            "note": f"Hai số lệch {gap} ngày quan sát: không coi là đồng kỳ." if warn else ""}


def _move_text(c: dict, h: str) -> tuple[str, float | None]:
    if h == "level":
        return f"{vn_num(c['latest']['value'], 2)} điểm", c["latest"]["value"]
    x = _h(c, h)
    if x is None:
        return "Chưa đủ số để so", None
    word = HORIZON_LABEL[h].lower()
    if c["unit"] == "%" and c["change_kind"] == "pt":
        return f"{_bps(x)} trong {word}", x
    return f"{_pct(x)} trong {word}", x


def impact(cards: dict[str, dict], vn_cards: dict[str, dict],
           rows_of: Callable[[str], list[dict]] | None = None) -> list[dict[str, Any]]:
    """Bảng "Thế giới ảnh hưởng gì đến Việt Nam?": chỉ dòng có số. Mức cần theo dõi theo |biến động| so với ngưỡng của
    Bức tranh vĩ mô: từ 2 lần ngưỡng là Cao, từ 1 lần là Vừa, còn lại Thấp (VIX: theo mức so với 25 và 15).

    Mỗi dòng một chuỗi (đồng và quặng sắt tách hai dòng). `effect` là tác động kinh tế dự kiến (`IMPACT_EFFECT`), khác
    chiều số học `direction`. Chỉ số Việt Nam đặt cạnh kèm `sync` (lệch ngày quan sát); `rows_of(key)` cho số thế giới
    tại ngày quan sát của chỉ số Việt Nam (`at_vn`) khi cùng tần suất ngày."""
    out = []
    for spec in IMPACT:
        c = cards.get(spec["lead"])
        if not _ok(c):
            continue
        text, x = _move_text(c, spec["horizon"])
        if spec["horizon"] == "level":
            level = 3 if x >= VIX_HIGH * 1.2 else 2 if x >= VIX_HIGH else 1
            direction = "up" if x >= VIX_HIGH else "down" if x <= VIX_LOW else "flat"
        else:
            r = abs(x) / spec["move"] if x is not None else 0
            level = 3 if r >= 2 else 2 if r >= 1 else 1
            direction = "flat" if x is None or r < 1 else "up" if x > 0 else "down"
        eff = IMPACT_EFFECT[spec["key"]]
        effect = eff[direction] if direction in ("up", "down") else "neutral"
        # chiều số học của biến động (kể cả dưới ngưỡng) để chọn chuỗi truyền dẫn
        raw_dir = direction if direction != "flat" else ("up" if (x or 0) > 0 else "down")
        vn = vn_cards.get(spec["vn"] or "")
        vn_ref = None
        if _ok(vn):
            if vn.get("step"):
                # lãi suất điều hành: mức giữ nguyên tới lần đổi sau, ngày là ngày áp dụng, không phải ngày quan sát
                sync = {"gap_days": None, "warn": False, "kind": "effective",
                        "note": f"Mức áp dụng từ {_date(vn['latest']['period'])}, còn hiệu lực tới nay."}
            else:
                sync = sync_check(c["latest"]["period"], c["freq"], vn["latest"]["period"], vn["freq"])
            at_vn = None
            if sync["kind"] == "gap" and rows_of:
                rs = rows_of(spec["lead"])
                hit = [r for r in rs if r["period"] <= vn["latest"]["period"]]
                if hit and (_d(vn["latest"]["period"]) - _d(hit[-1]["period"])).days <= SYNC_DAYS:
                    at_vn = {"period": hit[-1]["period"], "value": hit[-1]["value"]}
            vn_ref = {"key": vn["key"], "name": vn["name"], "value": vn["latest"]["value"], "unit": vn["unit"],
                      "period": vn["latest"]["period"], "freq": vn["freq"], "sync": sync, "world_at_vn": at_vn}
        out.append({**{k: spec[k] for k in ("key", "factor", "lead", "channel", "sectors", "mechanism", "benefit",
                                            "pressure", "change_if")},
                    "sector_list": [t.strip()[0].upper() + t.strip()[1:] for t in spec["sectors"].split(",") if t.strip()],
                    "short": eff["short"], "flow": eff["flow"][raw_dir], "effect": effect,
                    "effect_label": EFFECT_LABEL[effect], "threshold": spec["move"],
                    "links": [{"label": a, "href": b} for a, b in spec["links"]],
                    "move": text, "change": x if spec["horizon"] != "level" else None, "direction": direction,
                    "level": level, "horizon": spec["horizon"], "value": c["latest"]["value"], "unit": c["unit"],
                    "change_kind": c["change_kind"], "period": c["latest"]["period"], "freq": c["freq"],
                    "source": c.get("source"), "stale": _stale(c), "vn": vn_ref})
    return sorted(out, key=lambda r: (-r["level"], IMPACT_ORDER.index(r["key"])))


IMPACT_ORDER = [s["key"] for s in IMPACT]


# ---------------------------------------------------------------------------------------------------------------------
# Heatmap Thế giới: mỗi hàng một chỉ số, cột là các khoảng so sánh. Màu theo cường độ của chính chỉ số đó: thay đổi
# chia cho độ lệch chuẩn các thay đổi cùng khoảng trong 5 năm (không so đơn vị khác nhau trên cùng một thang).

HEAT_GROUP = {"us_fed_rate": "monetary", "ecb_rate": "monetary", "us_3m": "yields", "us_2y": "yields",
              "us_10y": "yields", "us_10y2y": "yields", "us_10y3m": "yields", "usd_broad": "fx", "eur_usd": "fx",
              "usd_cny": "fx", "usd_jpy": "fx", "us_unrate": "growth", "us_nfp": "growth", "us_gdp_qoq": "growth",
              "us_cpi_yoy": "inflation", "us_core_cpi_yoy": "inflation", "us_core_pce_yoy": "inflation",
              "brent": "commodities", "wti": "commodities", "copper": "commodities", "iron_ore": "commodities",
              "vix": "commodities"}
GROUP_LABEL = {"monetary": "Chính sách tiền tệ", "yields": "Lợi suất và thanh khoản", "fx": "Tiền tệ và tỷ giá",
               "growth": "Tăng trưởng và việc làm", "inflation": "Lạm phát", "commodities": "Hàng hóa và rủi ro"}
HEAT_SAMPLE = 3         # chuỗi ngày: lấy mẫu mỗi 3 phiên để ước độ lệch chuẩn (đủ chính xác, nhẹ hơn)
HEAT_MIN = 20


def _ref_index(rows: list[dict], dates: list[str], i: int, key: str, h: str) -> int | None:
    """Chỉ số dòng tham chiếu của khoảng `h` cho quan sát thứ `i` (cùng quy tắc với `horizons`), chỉ dùng dòng tới `i`."""
    ind = INDICATORS[key]
    d = _d(rows[i]["period"])
    if ind.freq == "D":
        if h == "1d":
            if i == 0:
                return None
            return i - 1 if (d - _d(rows[i - 1]["period"])).days <= 10 else None
        target = {"1w": d - timedelta(days=7), "1m": _minus_months(d, 1), "3m": _minus_months(d, 3),
                  "1y": _minus_months(d, 12)}.get(h)
        if target is None:
            return None
        j = bisect.bisect_right(dates, target.isoformat(), 0, i) - 1
        return j if j >= 0 and (target - _d(rows[j]["period"])).days <= TOLERANCE_DAYS else None
    back = {"1m": 1, "3m": 3, "1y": 12}.get(h)
    if back is None or (ind.freq == "Q" and h == "1m"):
        return None
    want = _shift(rows[i]["period"][:7], -back)
    j = bisect.bisect_left(dates, want, 0, i)
    return j if j < i and dates[j][:7] == want else None


def _hist_changes(rows: list[dict], key: str, h: str) -> list[float]:
    """Các thay đổi lịch sử cùng khoảng `h` trong 5 năm tới quan sát cuối (lấy mẫu với chuỗi ngày)."""
    if len(rows) < 2:
        return []
    ind = INDICATORS[key]
    dates = [r["period"] for r in rows]
    start = _minus_months(_d(dates[-1]), 12 * PCT_YEARS).isoformat()
    first = max(bisect.bisect_right(dates, start), 1)
    step = HEAT_SAMPLE if ind.freq == "D" else 1
    out = []
    for i in range(len(rows) - 1, first - 1, -step):
        j = _ref_index(rows, dates, i, key, h)
        if j is not None:
            x = change(rows[j]["value"], rows[i]["value"], ind.change)
            if x is not None:
                out.append(x)
    return out


def _tone(x: float | None, sd: float | None) -> tuple[int | None, float | None]:
    if x is None or not sd:
        return None, None
    z = x / sd
    level = 2 if abs(z) >= 1.5 else 1 if abs(z) >= 0.5 else 0
    return (level if z > 0 else -level), round(z, 2)


def heatmap(store: MacroStore, cards: dict[str, dict], day: str) -> dict[str, Any]:
    rows_out = []
    for key in HEAT_GROUP:
        c = cards.get(key)
        if not _ok(c) or not c.get("world"):
            continue
        ind = INDICATORS[key]
        rows = _rows(store, ind, day)
        w = c["world"]
        cells = {}
        for h in HORIZONS:
            x = w["horizons"].get(h)
            if x is None:
                cells[h] = None
                continue
            hist = _hist_changes(rows, key, h) if h != "ytd" else []
            sd = pstdev(hist) if len(hist) >= HEAT_MIN else None
            tone, z = _tone(x["change"], sd)
            cells[h] = {**x, "tone": tone, "z": z}
        rows_out.append({"key": key, "name": c["name"], "unit": c["unit"], "freq": c["freq"],
                         "change_kind": c["change_kind"], "rate": w["rate"], "group": HEAT_GROUP[key],
                         "value": c["latest"]["value"], "date": c["latest"]["period"], "cells": cells,
                         "pct5y": w["pct5y"], "source": c.get("source"), "stale": _stale(c)})
    return {"horizons": list(HORIZONS), "labels": HORIZON_LABEL, "groups": GROUP_LABEL, "rows": rows_out,
            "basis": "Màu theo cường độ của chính chỉ số: thay đổi chia cho độ lệch chuẩn các thay đổi cùng khoảng trong 5 "
                     "năm (đậm khi từ 1,5 lần, nhạt khi từ 0,5 lần). Xanh là tăng, đỏ là giảm về mặt số học, không phải "
                     "tốt hay xấu. Từ đầu năm không tô màu. Chuỗi tháng, quý không có cột 1 phiên, 1 tuần."}


# ---------------------------------------------------------------------------------------------------------------------
# Chuỗi cho tab Chỉ số: độ phân giải ngày, tuần, tháng, quý, năm; nhiều chuỗi để so sánh.

RES = ("day", "week", "month", "quarter", "year")
# Chỉ số Việt Nam đặt cạnh trong bảng Tác động và chọn được ở So sánh
VN_REFS = ("vn_central_rate", "vn_interbank_on", "vn_refi_rate", "vn_cpi_yoy")


def valid_day(v: str) -> bool:
    try:
        return len(v) == 10 and date.fromisoformat(v).isoformat() == v
    except ValueError:
        return False


def _bucket(period: str, res: str) -> str:
    d = _d(period)
    if res == "week":
        end = d + timedelta(days=6 - d.weekday())
        return end.isoformat()
    if res == "month":
        return period_end(d.year, d.month)
    if res == "quarter":
        return period_end(d.year, (d.month + 2) // 3 * 3)
    return f"{d.year}-12-31"


def resample(rows: list[dict], key: str, res: str, day: str) -> list[dict]:
    """Chuỗi ở độ phân giải `res`. Chuỗi ngày: tuần lấy phiên cuối tuần; tháng, quý, năm gộp theo `year_agg` của chỉ
    số (bình quân với lãi suất, lợi suất, giá dầu; cuối kỳ với chỉ số USD). Chuỗi tháng, quý không tạo điểm ngày hay
    tuần: `day`, `week` giữ kỳ gốc; quý, năm gộp theo `year_agg`. Kỳ chưa kết thúc tới `day` ghi `partial`."""
    ind = INDICATORS[key]
    native = {"D": "day", "M": "month", "Q": "quarter"}.get(ind.freq, "month")
    order = list(RES)
    if order.index(res) <= order.index(native):
        return [{"period": r["period"], "value": r["value"]} for r in rows]
    groups: dict[str, list[dict]] = {}
    for r in rows:
        groups.setdefault(_bucket(r["period"], res), []).append(r)
    how = "end" if res == "week" else ind.year_agg
    out = []
    for end, rs in sorted(groups.items()):
        vals = [r["value"] for r in rs]
        v = vals[-1] if how == "end" else sum(vals) if how == "sum" else fmean(vals)
        out.append({"period": end, "value": round(v, 4), "n": len(rs), "last_obs": rs[-1]["period"],
                    **({"partial": True} if end > day else {})})
    return out


def window_stats(points: list[dict], key: str, history: list[dict] | None = None) -> dict[str, Any] | None:
    """Số đo trong khoảng đang xem: mới nhất, cao nhất, thấp nhất, trung bình, trung vị, thay đổi đầu tới cuối, phân
    vị của số cuối trong khoảng, chuỗi tăng giảm liên tiếp theo điểm đang vẽ."""
    pts = [p for p in points if p["value"] is not None]
    if not pts:
        return None
    ind = INDICATORS[key]
    vals = [p["value"] for p in pts]
    hi, lo = max(pts, key=lambda p: p["value"]), min(pts, key=lambda p: p["value"])
    s = streak(vals) if len(vals) >= 2 else None
    return {"last": pts[-1], "first": pts[0], "max": hi, "min": lo, "avg": round(fmean(vals), 4),
            "median": round(median(vals), 4), "change": change(pts[0]["value"], pts[-1]["value"], ind.change),
            "pct": percentile(vals, vals[-1]) if len(vals) >= 5 else None, "n": len(vals), "streak": s,
            "partial_last": bool(pts[-1].get("partial"))}


def events(store: MacroStore, day: str, lo: str, hi: str, fed_rows: list[dict]) -> list[dict[str, Any]]:
    """Mốc sự kiện chính thức trên biểu đồ trong [lo, hi]: họp FOMC (lịch Fed), ngày công bố CPI và báo cáo việc làm Mỹ
    (lịch phát hành FRED đã lấy về), phiên Fed đổi lãi suất (từ số DFF). Không có sự kiện ước tính."""
    from wyckoff.macro_calendar import FOMC_MEETINGS
    out = [{"date": d, "kind": "fomc", "label": "Quyết định FOMC 14:00 giờ New York" + (" (kèm SEP)" if sep else "")}
           for d, sep in FOMC_MEETINGS if lo <= d <= min(hi, day)]
    names = {"us_cpi_yoy": ("cpi", "Công bố CPI Mỹ"), "us_unrate": ("nfp", "Báo cáo việc làm Mỹ")}
    for r in store.calendar_rows(day, lo, min(hi, day)):
        if r["item"] in names:
            k, n = names[r["item"]]
            out.append({"date": r["release_date"], "kind": k, "label": n})
    for m in fed_moves(fed_rows, day, days=10 ** 5):
        if lo <= m["date"] <= hi:
            out.append({"date": m["date"], "kind": "policy",
                        "label": f"Fed {'tăng' if m['change'] > 0 else 'giảm'} {_bps(abs(m['change'])).lstrip('+')}"})
    return sorted(out, key=lambda e: e["date"])


def _lookup(store: MacroStore, key: str, day: str, extra: Callable[[str], list[dict] | None]) -> tuple[dict, list[dict]]:
    got = extra(key)
    if got is not None:
        return {"key": key, "name": "VN-Index", "unit": "điểm", "freq": "D", "change_kind": "pct", "rebase": True,
                "source": "HOSE"}, got
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    return {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "change_kind": ind.change,
            "rebase": can_rebase(ind), "source": SOURCE_LABEL.get(primary_source(ind) or "", primary_source(ind)),
            "desc": ind.desc, "year_agg": ind.year_agg}, rows


def series(store: MacroStore, keys: list[str], day: str, *, start: str | None = None, end: str | None = None,
           res: str = "day", base100: bool = False,
           extra: Callable[[str], list[dict] | None] = lambda k: None) -> dict[str, Any]:
    """`/api/macro/world/series`: một hoặc nhiều chuỗi (chuỗi đầu là chính) trong [start, end] (YYYY-MM-DD).

    Mỗi chuỗi giữ ngày quan sát thật của nó: chuỗi tháng so với chuỗi ngày không bị kéo về cùng ngày, không nội suy.
    `base100`: chỉ chuỗi mức (thay đổi tính bằng %) đưa về 100 tại điểm đầu tiên không trước mốc chung (ngày muộn nhất
    trong các điểm đầu của các chuỗi trong khoảng); gốc bằng 0 hoặc âm thì chuỗi đó không có `idx` (`base_invalid`).
    `extra(key)` trả các phiên của chuỗi ngoài kho vĩ mô (VN-Index) hoặc None."""
    if res not in RES:
        raise ValueError(f"Độ phân giải là một trong {', '.join(RES)}")
    out = []
    fed_rows: list[dict] = []
    for key in keys:
        meta, rows = _lookup(store, key, day, extra)
        if key == "us_fed_rate":
            fed_rows = rows
        pts = resample(rows, key, res, day) if key in INDICATORS else \
            [{"period": r["period"], "value": r["value"]} for r in rows]
        if key not in INDICATORS and res != "day":
            groups: dict[str, dict] = {}
            for p in pts:
                groups[_bucket(p["period"], res)] = {"period": _bucket(p["period"], res), "value": p["value"],
                                                     "last_obs": p["period"]}
            pts = [{**v, **({"partial": True} if k > day else {})} for k, v in sorted(groups.items())]
        avail = {"first": pts[0]["period"] if pts else None, "last": pts[-1]["period"] if pts else None}
        win = [p for p in pts if (not start or p["period"] >= start) and (not end or p["period"] <= end)]
        out.append({**meta, "points": win, "available": avail,
                    "stats": window_stats(win, key) if key in INDICATORS else None})
    base = None
    if base100 and len(out) > 1:
        firsts = [s["points"][0]["period"] for s in out if s["points"]]
        base = max(firsts) if firsts else None
        for s in out:
            if not s["rebase"] or not base:
                s["base_invalid"] = not s["rebase"]
                continue
            ref = next((p for p in s["points"] if p["period"] >= base), None)
            if not ref or ref["value"] <= 0:
                s["base_invalid"] = True
                continue
            for p in s["points"]:
                p["idx"] = round(p["value"] / ref["value"] * 100, 4)
            s["base_period"] = ref["period"]
    lo = start or min((s["points"][0]["period"] for s in out if s["points"]), default=day)
    hi = end or day
    if not fed_rows:
        fed_rows = _rows(store, INDICATORS["us_fed_rate"], day)
    return {"res": res, "start": start, "end": end, "series": out, "base": base,
            "events": events(store, day, lo, hi, fed_rows)}


# Các chỉ số của một lần công bố (lịch Thế giới): mỗi chỉ số có số, kỳ trước, đơn vị riêng; không dùng một số đại diện
# cho cả báo cáo. Họp FOMC không có số "thực tế": lãi suất hiệu dụng (EFFR) không phải biên mục tiêu.
RELEASE_METRICS: dict[str, list[tuple[str, str]]] = {
    "us_cpi_yoy": [("us_cpi_yoy", "CPI so cùng kỳ"), ("us_core_cpi_yoy", "CPI lõi so cùng kỳ")],
    "us_unrate": [("us_nfp", "Việc làm phi nông nghiệp (NFP), thay đổi"), ("us_unrate", "Tỷ lệ thất nghiệp")],
    "us_pce": [("us_core_pce_yoy", "PCE lõi so cùng kỳ")],
    "us_gdp": [("us_gdp_qoq", "GDP thực, quý so quý năm hóa")],
}


def release_metrics(store: MacroStore, item: str, period: str | None, day: str,
                    cache: dict[str, list[dict]] | None = None) -> list[dict[str, Any]]:
    """Số của từng chỉ số trong lần công bố kỳ `period`: số của đúng kỳ đó (không lấy số kỳ sau), kỳ liền trước, thay
    đổi, `revised` khi kỳ đó đã có số sửa sau lần công bố đầu (`MacroStore.releases`). Chưa có số kỳ đó thì value None."""
    out = []
    cache = cache if cache is not None else {}
    for key, label in RELEASE_METRICS.get(item, []):
        ind = INDICATORS.get(key)
        if not ind:
            continue
        rows = cache.setdefault(key, _rows(store, ind, day))
        by = {r["period"]: r["value"] for r in rows}
        periods = [r["period"] for r in rows]
        value = by.get(period) if period else None
        if period:
            before = [p for p in periods if p < period]
        else:
            before = periods
        prev_p = before[-1] if before else None
        prev = {"period": prev_p, "value": by[prev_p]} if prev_p else None
        revised = False
        if value is not None and len(ind.base) == 1:
            versions = store.releases(ind.base[0], day).get(period, [])
            revised = len(versions) > 1
        out.append({"key": key, "label": label, "unit": ind.unit, "change_kind": ind.change, "freq": ind.freq, "period": period,
                    "value": value, "prev": prev,
                    "change": change(prev["value"], value, ind.change) if value is not None and prev else None,
                    "revised": revised})
    return out


def enrich_calendar(store: MacroStore, cal: dict[str, Any] | None, day: str) -> dict[str, Any] | None:
    """Gắn `metrics` (từng chỉ số của lần công bố) vào dòng lịch Thế giới."""
    if not cal:
        return cal
    cache: dict[str, list[dict]] = {}
    for e in cal["upcoming"] + cal["recent"]:
        if e["item"] in RELEASE_METRICS:
            e["metrics"] = release_metrics(store, e["item"], e.get("period"), day, cache)
    return cal


def page(store: MacroStore, page_data: dict[str, Any], day: str, vn_cards: dict[str, dict],
         cal: dict[str, Any] | None) -> dict[str, Any]:
    """Gắn mô hình thống nhất vào mọi thẻ và dựng Bức tranh, Tác động tới Việt Nam, Heatmap cho trang Thế giới."""
    sync = store.sync_status()
    every = page_data["indicators"] + page_data["extra"]
    for c in every:
        c["world"] = metric(store, c, day, sync)
    by = {c["key"]: c for c in every}
    fed_rows = _rows(store, INDICATORS["us_fed_rate"], day)
    next_fomc = next((e for e in (cal or {}).get("upcoming", []) if e["item"] == "fomc"), None)
    return {"pulse": pulse(by, fed_rows, day, next_fomc),
            "impact": impact(by, vn_cards, lambda k: _rows(store, INDICATORS[k], day)),
            "heatmap": heatmap(store, by, day)}


def sources() -> list[dict[str, str]]:
    """Nguồn và chuỗi gốc của các chỉ số Thế giới (mục Nguồn dữ liệu và phương pháp)."""
    from wyckoff.macro_sources import FRED_SERIES
    inv = {v: k for k, v in FRED_SERIES.items()}
    out = []
    for key in INDICATORS:
        ind = INDICATORS[key]
        if key.startswith("vn_"):
            continue
        ids = [inv[b] for b in ind.base if b in inv]
        if not ids:
            continue
        out.append({"key": key, "name": ind.name, "series": " − ".join(ids), "freq": ind.freq,
                    "unit": ind.unit, "source": "FRED (Fed St. Louis)", "desc": ind.desc})
    return out


__all__ = ["page", "series", "metric", "horizons", "pct5y", "trend", "pulse", "impact", "heatmap", "resample",
           "window_stats", "events", "percentile", "sources", "SERIES"]
