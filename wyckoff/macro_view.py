"""View model cho trang Vĩ mô (#83, docs/macro.md#giao-diện): thẻ chỉ số và chuỗi cho biểu đồ.

Mọi con số tính ở đây (thay đổi, chuỗi tăng giảm liên tiếp, cao nhất / thấp nhất, gộp theo tháng và năm, số đo trong
khoảng thời gian); giao diện chỉ hiển thị. Đọc tại một ngày (`day`) bằng `MacroStore.history`, nên chỉ thấy số đã
công bố tới ngày đó. Chỉ mô tả diễn biến, không dự báo và không gắn tốt / xấu cho chiều tăng giảm.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from statistics import fmean
from typing import Any

from wyckoff.macro import SERIES, MacroStore, period_end
from wyckoff.macro_sources import yoy

SOURCE_LABEL = {"sbv": "NHNN", "nso": "Cục Thống kê", "imf": "IMF", "fred": "FRED", "spglobal": "S&P Global",
                "worldbank": "World Bank", "banks": "Biểu lãi suất ngân hàng"}
SPARK = 24          # số kỳ của đường diễn biến trên thẻ
NEW_DAYS = 10       # nhãn "Mới" trên thẻ: số vừa công bố trong 10 ngày (ngày công bố và 9 ngày sau)
EXTREME = 24        # "cao nhất / thấp nhất N kỳ" xét trong N kỳ gần nhất


@dataclass(frozen=True)
class Indicator:
    key: str
    name: str
    unit: str
    freq: str           # D, M, Q của số gốc
    year_agg: str       # avg, end, sum
    change: str         # pt: điểm %, pct: % thay đổi, abs: chênh lệch tuyệt đối
    desc: str
    base: tuple[str, ...]   # chuỗi lưu trong database dùng để tính
    step: bool = False      # mức giữ nguyên tới lần đổi sau (lãi suất điều hành): mỗi tháng tới ngày xem lấy mức đang áp dụng
    annual: str | None = None   # chuỗi số cả năm: xem theo năm dùng số này thay cho gộp các kỳ (GDP)
    bar: str | None = None      # chuỗi năm vẽ thành cột cạnh đường % khi xem theo năm (quy mô GDP, tỷ USD)


def _ind(key: str, change: str, desc: str, *, name: str | None = None, unit: str | None = None,
         freq: str | None = None, year_agg: str | None = None, base: tuple[str, ...] | None = None,
         step: bool = False, annual: str | None = None, bar: str | None = None) -> Indicator:
    s = SERIES.get(key)
    return Indicator(key, name or s.name, unit or s.unit, freq or s.freq, year_agg or s.year_agg, change, desc,
                     base or (key,), step, annual, bar)


INDICATORS: dict[str, Indicator] = {i.key: i for i in [
    _ind("vn_refi_rate", "pt", "Lãi suất NHNN cho tổ chức tín dụng vay tái cấp vốn, %/năm; giữ nguyên tới quyết định sau",
         step=True),
    _ind("vn_interbank_on", "pt", "Lãi suất bình quân liên ngân hàng kỳ hạn qua đêm, %/năm"),
    _ind("vn_rediscount_rate", "pt", "Lãi suất NHNN tái chiết khấu giấy tờ có giá cho tổ chức tín dụng, %/năm",
         step=True),
    _ind("vn_deposit_12m", "pt", "Lãi suất tiền gửi VND kỳ hạn 12 tháng, bình quân niêm yết tại quầy của Vietcombank, "
         "BIDV, VietinBank, Agribank, %/năm; nhập tay mỗi tháng"),
    _ind("vn_interbank_1w", "pt", "Lãi suất bình quân liên ngân hàng kỳ hạn 1 tuần, %/năm"),
    _ind("vn_interbank_1m", "pt", "Lãi suất bình quân liên ngân hàng kỳ hạn 1 tháng, %/năm"),
    _ind("vn_pmi", "abs", "Chỉ số nhà quản trị mua hàng ngành sản xuất (S&P Global); trên 50 điểm là điều kiện kinh "
         "doanh cải thiện so với tháng trước, dưới 50 là suy giảm"),
    _ind("vn_central_rate", "pct", "Tỷ giá trung tâm NHNN công bố mỗi ngày, đồng; theo tháng, theo năm là số cuối kỳ"),
    _ind("vn_usd_avg", "pct", "Tỷ giá USD/VND bình quân tháng, đồng"),
    _ind("vn_cpi_yoy", "pt", "Chỉ số giá tiêu dùng, % so cùng kỳ năm trước"),
    _ind("vn_gdp_yoy", "pt", "Tổng sản phẩm trong nước, % so cùng kỳ năm trước, theo quý; theo năm là số cả năm",
         annual="vn_gdp_annual", bar="vn_gdp_usd"),
    _ind("vn_exports", "pct", "Trị giá hàng hóa xuất khẩu trong tháng, triệu USD"),
    _ind("vn_imports", "pct", "Trị giá hàng hóa nhập khẩu trong tháng, triệu USD"),
    _ind("vn_trade_balance", "abs", "Xuất khẩu trừ nhập khẩu trong tháng, triệu USD", name="Cán cân thương mại",
         unit="triệu USD", freq="M", year_agg="sum", base=("vn_exports", "vn_imports")),
    _ind("us_fed_rate", "pt", "Lãi suất quỹ liên bang hiệu dụng, %/năm"),
    _ind("us_2y", "pt", "Lợi suất trái phiếu chính phủ Mỹ kỳ hạn 2 năm, %"),
    _ind("us_10y", "pt", "Lợi suất trái phiếu chính phủ Mỹ kỳ hạn 10 năm, %"),
    _ind("us_cpi_yoy", "pt", "CPI Mỹ, % so cùng kỳ năm trước", name="CPI Mỹ so cùng kỳ", unit="%", freq="M",
         year_agg="avg", base=("us_cpi_index",)),
    _ind("brent", "pct", "Giá dầu Brent giao ngay, USD/thùng"),
    _ind("usd_broad", "pct", "Chỉ số USD so với rổ tiền tệ rộng (Fed)"),
    _ind("wti", "pct", "Giá dầu WTI giao ngay, USD/thùng"),
    _ind("eur_usd", "pct", "Số USD đổi một EUR (Fed H.10)"),
    _ind("usd_cny", "pct", "Số nhân dân tệ đổi một USD (Fed H.10)"),
    _ind("usd_jpy", "pct", "Số yên đổi một USD (Fed H.10)"),
    _ind("us_3m", "pt", "Lợi suất tín phiếu kho bạc Mỹ kỳ hạn 3 tháng, %"),
    _ind("us_unrate", "pt", "Tỷ lệ thất nghiệp Mỹ, %, theo tháng"),
    _ind("vix", "pct", "Chỉ số biến động kỳ vọng của S&P 500 (CBOE)"),
]}
# Thẻ mặc định: Việt Nam 10 thẻ (05/12/2026: thêm PMI sản xuất, Nhập khẩu; danh sách 10 dòng cao vừa khung biểu đồ
# bên cạnh trong một màn hình), Thế giới 8 thẻ. Thứ tự theo nhóm: lãi suất, tỷ giá, lạm phát, tăng trưởng và thương mại.
# Người dùng thêm, bỏ, đổi chỗ trong CATALOG của vùng (lưu theo tài khoản ở user_settings.macro_cards).
DEFAULTS = {
    "vn": ["vn_refi_rate", "vn_interbank_on", "vn_central_rate", "vn_usd_avg", "vn_cpi_yoy", "vn_gdp_yoy", "vn_pmi",
           "vn_exports", "vn_imports", "vn_trade_balance"],
    "world": ["us_fed_rate", "us_2y", "us_10y", "us_cpi_yoy", "brent", "usd_broad", "wti", "eur_usd"],
}
CATALOG = {
    "vn": DEFAULTS["vn"] + ["vn_deposit_12m", "vn_rediscount_rate", "vn_interbank_1w", "vn_interbank_1m"],
    "world": DEFAULTS["world"] + ["usd_cny", "usd_jpy", "us_3m", "us_unrate", "vix"],
}
REGIONS = tuple(DEFAULTS)


def valid_cards(region: str, cards: list[str]) -> list[str]:
    """Kiểm tra bố cục người dùng gửi: ít nhất một thẻ, không trùng, mọi mã thuộc danh mục của vùng."""
    if not cards:
        raise ValueError("Cần giữ ít nhất một thẻ.")
    if len(set(cards)) != len(cards):
        raise ValueError("Mỗi chỉ số chỉ có một thẻ.")
    unknown = [k for k in cards if k not in CATALOG[region]]
    if unknown:
        raise ValueError(f"Chỉ số không có trong danh mục: {', '.join(unknown)}.")
    return list(cards)


def _rows(store: MacroStore, ind: Indicator, day: str) -> list[dict]:
    """Các kỳ của chỉ số (kỳ gốc), mỗi kỳ có period, value, published, published_est, source."""
    if ind.key == "vn_trade_balance":
        exp = {r["period"]: r for r in store.history("vn_exports", day)}
        imp = {r["period"]: r for r in store.history("vn_imports", day)}
        return [{**exp[p], "value": round(exp[p]["value"] - imp[p]["value"], 3),
                 "published": max(exp[p]["published"], imp[p]["published"]),
                 "published_est": exp[p]["published_est"] or imp[p]["published_est"]}
                for p in sorted(exp.keys() & imp.keys())]
    if ind.key == "us_cpi_yoy":
        rows = store.history("us_cpi_index", day)
        by = {r["period"]: r for r in rows}
        return [{**by[p], "value": v} for p, v in yoy([(r["period"], r["value"]) for r in rows])]
    return store.history(ind.key, day)


def _months(first: str, last: str) -> list[str]:
    """Các tháng YYYY-MM từ `first` tới `last`, gồm cả hai đầu."""
    y, m = int(first[:4]), int(first[5:7])
    out = []
    while f"{y}-{m:02d}" <= last:
        out.append(f"{y}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def periodic(rows: list[dict], ind: Indicator, day: str | None = None) -> list[dict]:
    """Chuỗi theo kỳ để so sánh và vẽ: số ngày gộp thành tháng (bình quân, hoặc ngày cuối tháng với `end`).

    Chỉ số `step` (mức giữ tới lần đổi sau): mỗi tháng từ lần có số đầu tiên tới tháng của `day` lấy mức đang áp dụng
    cuối tháng (tháng của `day` lấy mức tại `day`); chỉ dùng các dòng đã công bố tới `day` nên không look-ahead.
    """
    if ind.step and rows and day:
        out, i, level = [], 0, None
        for ym in _months(rows[0]["period"][:7], day[:7]):
            end = min(period_end(int(ym[:4]), int(ym[5:])), day)
            while i < len(rows) and rows[i]["period"] <= end:
                level = rows[i]["value"]
                i += 1
            out.append({"period": period_end(int(ym[:4]), int(ym[5:])), "value": level, "n": 1})
        return out
    if ind.freq != "D":
        return [{"period": r["period"], "value": r["value"], "n": 1} for r in rows]
    months: dict[str, list[float]] = {}
    for r in rows:
        months.setdefault(r["period"][:7], []).append(r["value"])
    out = []
    for ym, vals in sorted(months.items()):
        value = vals[-1] if ind.year_agg == "end" else fmean(vals)
        out.append({"period": period_end(int(ym[:4]), int(ym[5:])), "value": round(value, 4), "n": len(vals)})
    return out


def change(prev: float | None, last: float, kind: str) -> float | None:
    if prev is None:
        return None
    if kind == "pct":
        return round((last / prev - 1) * 100, 4) if prev else None
    return round(last - prev, 4)


def streak(values: list[float]) -> dict[str, Any] | None:
    """Chiều của các kỳ gần nhất: {dir: up|down|flat, n: số kỳ liên tiếp}. Cần ít nhất hai kỳ."""
    if len(values) < 2:
        return None
    def sign(a: float, b: float) -> int:
        return (b > a + 1e-9) - (b < a - 1e-9)
    s = sign(values[-2], values[-1])
    n = 1
    for i in range(len(values) - 2, 0, -1):
        if sign(values[i - 1], values[i]) != s:
            break
        n += 1
    return {"dir": {1: "up", -1: "down", 0: "flat"}[s], "n": n}


def extreme(values: list[float], window: int = EXTREME) -> dict[str, Any] | None:
    """Kỳ cuối cao nhất hoặc thấp nhất trong `window` kỳ gần nhất (chỉ khi đủ `window` kỳ)."""
    if len(values) < window:
        return None
    recent = values[-window:]
    if max(recent) == min(recent):
        return None         # đi ngang cả khoảng: không phải cao nhất hay thấp nhất
    if recent[-1] >= max(recent):
        return {"kind": "max", "n": window}
    if recent[-1] <= min(recent):
        return {"kind": "min", "n": window}
    return None


def is_new(freq: str, published: str, day: str) -> bool:
    """Thẻ có nhãn "Mới": số mới nhất công bố trong `NEW_DAYS` ngày tính tới `day`. Chuỗi theo ngày (tỷ giá, lãi suất liên
    ngân hàng, thị trường Mỹ) đổi mỗi ngày nên không gắn nhãn: nhãn luôn bật thì không còn nói được gì."""
    if freq == "D":
        return False
    return 0 <= (date.fromisoformat(day) - date.fromisoformat(published)).days < NEW_DAYS


def card(store: MacroStore, key: str, day: str) -> dict[str, Any]:
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    meta = {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "change_kind": ind.change, "desc": ind.desc,
            "step": ind.step}
    if not rows:
        return {**meta, "latest": None, "prev": None, "change": None, "streak": None, "extreme": None, "spark": [],
                "source": None, "fresh": False}
    last, prev = rows[-1], rows[-2] if len(rows) > 1 else None
    per = [p["value"] for p in periodic(rows, ind, day)]
    return {
        **meta,
        "latest": {"period": last["period"], "value": last["value"], "published": last["published"],
                   "published_est": last["published_est"]},
        "prev": {"period": prev["period"], "value": prev["value"]} if prev else None,
        "change": change(prev["value"] if prev else None, last["value"], ind.change),
        "streak": streak(per),
        "extreme": extreme(per),
        "spark": [round(v, 4) for v in per[-SPARK:]],
        "source": SOURCE_LABEL.get(last["source"], last["source"]),
        "fresh": is_new(ind.freq, last["published"], day),
    }


def overview(store: MacroStore, region: str, day: str, layout: list[str] | None = None) -> dict[str, Any]:
    """`/api/macro?region=`: thẻ của một vùng theo bố cục (`layout`, None là mặc định), số đã công bố tới `day`.

    Kèm `catalog` (mọi chỉ số thêm được) để giao diện dựng danh sách "Thêm thẻ". Mã lạ trong bố cục đã lưu (chỉ số đã
    bỏ khỏi danh mục) thì bỏ qua; không còn mã nào thì về mặc định. `summary` là Tóm tắt kỳ này mới nhất viết tới
    `day` (do `scripts/sync_macro.py` ghi, viết theo thẻ mặc định của vùng), None khi chưa có.
    """
    keys = [k for k in (layout or []) if k in CATALOG[region]] or DEFAULTS[region]
    cards = [card(store, k, day) for k in keys]
    published = [c["latest"]["published"] for c in cards if c["latest"]]
    catalog = [{"key": k, "name": INDICATORS[k].name, "unit": INDICATORS[k].unit, "freq": INDICATORS[k].freq,
                "desc": INDICATORS[k].desc} for k in CATALOG[region]]
    summary = store.summary(region, day)
    if summary:
        summary = {k: summary[k] for k in ("day", "points", "sentences", "indicators", "source", "model", "created")
                   if k in summary}
    return {"region": region, "as_of": day, "updated": max(published) if published else None, "indicators": cards,
            "layout": {"cards": keys, "custom": keys != DEFAULTS[region], "defaults": DEFAULTS[region]},
            "catalog": catalog, "summary": summary}


def _aggregate(points: list[dict], how: str) -> float:
    vals = [p["value"] for p in points]
    return sum(vals) if how == "sum" else vals[-1] if how == "end" else fmean(vals)


def series(store: MacroStore, key: str, day: str, *, mode: str = "month", start: str | None = None,
           end: str | None = None) -> dict[str, Any]:
    """`/api/macro/series/{key}`: chuỗi cho biểu đồ trong khoảng [start, end] (YYYY-MM), theo tháng hoặc theo năm.

    Theo tháng: số ngày gộp thành tháng, số quý giữ theo quý. Theo năm: gộp theo `year_agg` của chỉ số; năm có ít
    kỳ hơn một năm đủ (12 tháng, 4 quý) trong khoảng thì `partial`, và số đo (`stats`) bỏ năm thiếu kỳ khi còn năm đủ.
    Chỉ số có số cả năm (`annual`, GDP): năm có số cả năm đã công bố tới `day` lấy số đó (kể cả năm chưa có số quý),
    năm chưa có thì gộp các quý như trên, điểm lấy số cả năm có `annual`.
    Chỉ số có cột (`bar`, quy mô GDP tỷ USD): theo năm mỗi điểm có `bar` (None khi năm đó chưa có số), kèm `bar` ở
    gốc response mô tả chuỗi cột; theo tháng `bar` là None.
    """
    ind = INDICATORS[key]
    per = periodic(_rows(store, ind, day), ind, day)
    annual = {r["period"][:4]: r for r in store.history(ind.annual, day)} if ind.annual and mode == "year" else {}
    if annual:
        # năm chỉ có số cả năm (trước bảng quý) vẫn vẽ được: khoảng chọn mở rộng tới tháng 1 năm đầu của số cả năm
        per_years = {p["period"][:4] for p in per}
        per = sorted(per + [{"period": f"{y}-01-31", "value": None, "n": 0} for y in annual if y not in per_years],
                     key=lambda p: p["period"])
    first = per[0]["period"][:7] if per else None
    last = per[-1]["period"][:7] if per else None
    lo, hi = start or first, end or last
    if lo and hi and lo > hi:
        lo, hi = hi, lo
    window = [p for p in per if (not lo or p["period"][:7] >= lo) and (not hi or p["period"][:7] <= hi)]

    if mode == "year":
        full = 4 if ind.freq == "Q" else 12
        years: dict[str, list[dict]] = {}
        for p in window:
            years.setdefault(p["period"][:4], []).append(p)
        points = []
        for y, ps in sorted(years.items()):
            ps = [p for p in ps if p["value"] is not None]
            whole = y in annual and (len(ps) >= full or not ps)   # cắt khoảng giữa năm thì vẫn gộp các quý trong khoảng
            if whole:
                points.append({"period": y, "value": round(annual[y]["value"], 4), "count": full, "partial": False,
                               "annual": True})
            elif ps:
                points.append({"period": y, "value": round(_aggregate(ps, ind.year_agg), 4), "count": len(ps),
                               "partial": len(ps) < full})
    else:
        points = [{"period": p["period"], "value": p["value"], "count": p["n"], "partial": False} for p in window]

    bar = None
    if mode == "year" and ind.bar:
        values = {r["period"][:4]: r["value"] for r in store.history(ind.bar, day)}
        for p in points:
            p["bar"] = round(values[p["period"]], 4) if p["period"] in values else None
        s = SERIES[ind.bar]
        bar = {"key": ind.bar, "name": s.name, "unit": s.unit}

    # Số đo chỉ tính năm đủ kỳ (nếu có): năm thiếu kỳ có tổng nhỏ hơn hẳn, làm sai cao nhất, thấp nhất, thay đổi
    full_points = [p for p in points if not p["partial"]] or points
    stats = None
    if full_points:
        hi_p = max(full_points, key=lambda p: p["value"])
        lo_p = min(full_points, key=lambda p: p["value"])
        stats = {"last": full_points[-1], "max": hi_p, "min": lo_p, "first": full_points[0],
                 "change": change(full_points[0]["value"], full_points[-1]["value"], ind.change),
                 "partial_excluded": len(full_points) < len(points)}
    return {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "year_agg": ind.year_agg,
            "change_kind": ind.change, "desc": ind.desc, "step": ind.step, "mode": mode, "start": lo, "end": hi,
            "available": {"first": first, "last": last}, "points": points, "stats": stats, "bar": bar}


def valid_month(value: str | None) -> bool:
    return value is None or (len(value) == 7 and value[4] == "-" and value[:4].isdigit() and value[5:].isdigit()
                             and 1 <= int(value[5:]) <= 12)
