"""View model cho trang Vĩ mô (#83, docs/macro.md#giao-diện): thẻ chỉ số và chuỗi cho biểu đồ.

Mọi con số tính ở đây (thay đổi, chuỗi tăng giảm liên tiếp, cao nhất / thấp nhất, gộp theo tháng và năm, số đo trong
khoảng thời gian); giao diện chỉ hiển thị. Đọc tại một ngày (`day`) bằng `MacroStore.history`, nên chỉ thấy số đã
công bố tới ngày đó. Chỉ mô tả diễn biến, không dự báo và không gắn tốt / xấu cho chiều tăng giảm.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date, timedelta
from statistics import fmean
from typing import Any

from wyckoff.macro import SERIES, MacroStore, period_end
from wyckoff.macro_sources import yoy

SOURCE_LABEL = {"sbv": "NHNN", "nso": "Cục Thống kê", "imf": "IMF", "fred": "FRED", "spglobal": "S&P Global",
                "worldbank": "World Bank", "banks": "Biểu lãi suất ngân hàng"}
SPARK = 24          # số kỳ của đường diễn biến trên thẻ
NEW_DAYS = 10       # nhãn "Mới" trên thẻ: số vừa công bố trong 10 ngày (ngày công bố và 9 ngày sau)
EXTREME = 24        # "cao nhất / thấp nhất N kỳ" xét trong N kỳ gần nhất
GRACE_DAYS = {"M": 7, "Q": 10}   # chuỗi tháng, quý: quá ngày công bố thường lệ của kỳ sau bao nhiêu ngày thì báo chậm
STALE_DAYS = 7      # chuỗi theo ngày: quá 7 ngày chưa có số mới thì báo chậm cập nhật (nguồn hoặc job đồng bộ dừng)
DAY_GAP_MAX = 10    # chuỗi ngày: so với phiên trước chỉ khi cách không quá 10 ngày (Tết dài nhất), xa hơn là thiếu số
LONG_LAG_DAYS = 45  # nguồn công bố trễ từ 45 ngày sau cuối kỳ (IMF): kỳ đã qua mà chưa có số là "chờ nguồn", không phải đúng lịch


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
    # Thế giới V1.0 (18/12/2026)
    _ind("us_10y2y", "pt", "Lợi suất 10 năm trừ lợi suất 2 năm của trái phiếu chính phủ Mỹ, cùng ngày quan sát, điểm %; "
         "âm là đường cong đảo ngược", name="Chênh lệch 10 năm – 2 năm", unit="%", freq="D", year_agg="avg",
         base=("us_10y", "us_2y")),
    _ind("us_10y3m", "pt", "Lợi suất 10 năm trừ lợi suất tín phiếu 3 tháng của Mỹ, cùng ngày quan sát, điểm %",
         name="Chênh lệch 10 năm – 3 tháng", unit="%", freq="D", year_agg="avg", base=("us_10y", "us_3m")),
    _ind("us_core_cpi_yoy", "pt", "CPI Mỹ trừ lương thực và năng lượng (BLS, điều chỉnh mùa vụ), % so cùng kỳ năm trước",
         name="CPI lõi Mỹ so cùng kỳ", unit="%", freq="M", year_agg="avg", base=("us_core_cpi_index",)),
    _ind("us_core_pce_yoy", "pt", "Chỉ số giá chi tiêu tiêu dùng cá nhân trừ lương thực và năng lượng (BEA), % so cùng kỳ; "
         "thước đo lạm phát Fed theo dõi", name="PCE lõi Mỹ so cùng kỳ", unit="%", freq="M", year_agg="avg",
         base=("us_core_pce_index",)),
    _ind("us_nfp", "abs", "Số việc làm phi nông nghiệp Mỹ tăng thêm trong tháng (BLS, điều chỉnh mùa vụ), nghìn việc làm; "
         "tính từ tổng số việc làm theo bản số liệu mới nhất", name="Việc làm phi nông nghiệp (NFP)",
         unit="nghìn việc làm", freq="M", year_agg="sum", base=("us_payrolls",)),
    _ind("us_gdp_qoq", "pt", "Tăng trưởng GDP thực Mỹ so quý trước, năm hóa (BEA), %"),
    _ind("ecb_rate", "pt", "Lãi suất công cụ tiền gửi của Ngân hàng Trung ương châu Âu (ECB), %/năm"),
    _ind("copper", "pct", "Giá đồng thế giới bình quân tháng (IMF), USD/tấn"),
    _ind("iron_ore", "pct", "Giá quặng sắt bình quân tháng (IMF), USD/tấn"),
]}
# Chuỗi % so cùng kỳ tính từ chuỗi chỉ số giá lưu trong database
YOY_OF = {"us_cpi_yoy": "us_cpi_index", "us_core_cpi_yoy": "us_core_cpi_index", "us_core_pce_yoy": "us_core_pce_index"}
# Chênh lệch lợi suất: hai chuỗi ngày trừ nhau chỉ ở ngày cả hai cùng có số (không nội suy, không lấy ngày gần nhất)
SPREAD_OF = {"us_10y2y": ("us_10y", "us_2y"), "us_10y3m": ("us_10y", "us_3m")}
# Thẻ mặc định: Việt Nam 10 thẻ (05/12/2026: thêm PMI sản xuất, Nhập khẩu; danh sách 10 dòng cao vừa khung biểu đồ
# bên cạnh trong một màn hình), Thế giới 8 thẻ. Thứ tự theo nhóm: lãi suất, tỷ giá, lạm phát, tăng trưởng và thương mại.
# Người dùng thêm, bỏ, đổi chỗ trong CATALOG của vùng (lưu theo tài khoản ở user_settings.macro_cards).
# Thẻ mặc định ở Tổng quan. Việt Nam (từ 18/12/2026): 8 thẻ, hàng 1 tăng trưởng, giá, tỷ giá; hàng 2 tiền tệ, thương mại
DEFAULTS = {
    "vn": ["vn_gdp_yoy", "vn_cpi_yoy", "vn_pmi", "vn_central_rate", "vn_refi_rate", "vn_exports", "vn_imports",
           "vn_trade_balance"],
    # Thế giới V1.0 (18/12/2026): 8 thẻ theo 6 nhóm của Bức tranh vĩ mô toàn cầu (chính sách, lợi suất, USD, việc
    # làm, lạm phát, hàng hóa và rủi ro)
    "world": ["us_fed_rate", "us_10y", "us_2y", "usd_broad", "us_cpi_yoy", "us_unrate", "brent", "vix"],
}
# Chỉ số Tóm tắt kỳ này đọc (wyckoff/agent/macro_summary.py): giữ riêng để đổi thẻ mặc định không đổi nội dung tóm tắt
SUMMARY_CARDS = {
    "vn": ["vn_refi_rate", "vn_interbank_on", "vn_central_rate", "vn_usd_avg", "vn_cpi_yoy", "vn_gdp_yoy", "vn_pmi",
           "vn_exports", "vn_imports", "vn_trade_balance"],
    # giữ bộ thẻ cũ: đổi thẻ mặc định không đổi nội dung tóm tắt đã viết
    "world": ["us_fed_rate", "us_2y", "us_10y", "us_cpi_yoy", "brent", "usd_broad", "wti", "eur_usd"],
}
CATALOG = {
    "vn": DEFAULTS["vn"] + ["vn_interbank_on", "vn_usd_avg", "vn_deposit_12m", "vn_rediscount_rate", "vn_interbank_1w",
                            "vn_interbank_1m"],
    "world": DEFAULTS["world"] + ["us_3m", "us_10y2y", "us_10y3m", "ecb_rate", "usd_cny", "usd_jpy", "eur_usd",
                                  "us_core_cpi_yoy", "us_core_pce_yoy", "us_nfp", "us_gdp_qoq", "wti", "copper",
                                  "iron_ore"],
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


def first_releases(store: MacroStore, ind: Indicator, day: str) -> dict[str, dict]:
    """{kỳ: {value, published, published_est}} theo lần công bố đầu tiên của kỳ, giá trị là bản mới nhất đã công bố
    tới hết tháng đó (số sửa sau tháng đó không được dùng ngược về). Chỉ kỳ có số sửa; chuỗi ghép từ hai chuỗi (cán
    cân thương mại) lấy ngày muộn hơn của hai chuỗi. Chuỗi tính từ chỉ số khác (CPI Mỹ) không có, dùng bản đang dùng."""
    def at(rel: list[tuple[str, float, bool]], until: str) -> float:
        return [v for d, v, _ in rel if d <= until][-1]

    def month_end(d: str) -> str:
        return period_end(int(d[:4]), int(d[5:7]))

    if ind.key == "vn_trade_balance":
        exp, imp = store.releases("vn_exports", day), store.releases("vn_imports", day)
        out = {}
        for p in exp.keys() & imp.keys():
            if len(exp[p]) == 1 and len(imp[p]) == 1:
                continue
            e0, i0 = exp[p][0], imp[p][0]
            pub = max(e0[0], i0[0])
            out[p] = {"value": round(at(exp[p], month_end(pub)) - at(imp[p], month_end(pub)), 3),
                      "published": pub, "published_est": e0[2] or i0[2]}
        return out
    if ind.key not in SERIES:
        return {}
    return {p: {"value": at(rel, month_end(rel[0][0])), "published": rel[0][0], "published_est": rel[0][2]}
            for p, rel in store.releases(ind.key, day).items() if len(rel) > 1}


def _rows(store: MacroStore, ind: Indicator, day: str) -> list[dict]:
    """Các kỳ của chỉ số (kỳ gốc), mỗi kỳ có period, value, published, published_est, source."""
    if ind.key == "vn_trade_balance":
        exp = {r["period"]: r for r in store.history("vn_exports", day)}
        imp = {r["period"]: r for r in store.history("vn_imports", day)}
        return [{**exp[p], "value": round(exp[p]["value"] - imp[p]["value"], 3),
                 "published": max(exp[p]["published"], imp[p]["published"]),
                 "published_est": exp[p]["published_est"] or imp[p]["published_est"]}
                for p in sorted(exp.keys() & imp.keys())]
    if ind.key in YOY_OF:
        rows = store.history(YOY_OF[ind.key], day)
        by = {r["period"]: r for r in rows}
        return [{**by[p], "value": v} for p, v in yoy([(r["period"], r["value"]) for r in rows])]
    if ind.key in SPREAD_OF:
        a, b = (({r["period"]: r for r in store.history(k, day)}) for k in SPREAD_OF[ind.key])
        return [{**a[p], "value": round(a[p]["value"] - b[p]["value"], 4),
                 "published": max(a[p]["published"], b[p]["published"]),
                 "published_est": a[p]["published_est"] or b[p]["published_est"]} for p in sorted(a.keys() & b.keys())]
    if ind.key == "us_nfp":
        # thay đổi tổng số việc làm so với đúng tháng liền trước (tháng thiếu số thì không có thay đổi)
        rows = store.history("us_payrolls", day)
        by = {r["period"][:7]: r for r in rows}
        out = []
        for r in rows:
            p = by.get(_shift(r["period"][:7], -1))
            if p:
                out.append({**r, "value": round(r["value"] - p["value"], 1),
                            "published": max(r["published"], p["published"])})
        return out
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
        return [{"period": r["period"], "value": r["value"], "n": 1, "published": r.get("published"),
                 "published_est": r.get("published_est", False)} for r in rows]
    months: dict[str, list[float]] = {}
    for r in rows:
        months.setdefault(r["period"][:7], []).append(r["value"])
    out = []
    for ym, vals in sorted(months.items()):
        value = vals[-1] if ind.year_agg == "end" else fmean(vals)
        out.append({"period": period_end(int(ym[:4]), int(ym[5:])), "value": round(value, 4), "n": len(vals)})
    return out


def prev_period(period: str, freq: str) -> str | None:
    """Kỳ liền trước theo lịch (cuối tháng trước, cuối quý trước) để so kỳ trước; chuỗi ngày không có (None).

    So kỳ trước luôn so với đúng kỳ liền trước, không lấy kỳ có số gần nhất khi kỳ đó thiếu (V5.1).

    >>> prev_period("2026-11-30", "M"), prev_period("2026-01-31", "M"), prev_period("2026-03-31", "Q"), prev_period("2026-11-20", "D")
    ('2026-10-31', '2025-12-31', '2025-12-31', None)
    """
    if freq not in ("M", "Q"):
        return None
    ym = _shift(period[:7], -3 if freq == "Q" else -1)
    return period_end(int(ym[:4]), int(ym[5:]))


def prev_of(rows: list[dict], ind: Indicator) -> dict | None:
    """Dòng để so kỳ trước của dòng cuối `rows`: tháng, quý là đúng kỳ liền trước (thiếu thì None); chuỗi ngày là phiên
    liền trước nếu cách không quá `DAY_GAP_MAX` ngày (nghỉ lễ dài nhất), xa hơn thì None (không so 20/11 với 31/08);
    mức điều hành (`step`: lần đổi trước) là dòng liền trước.

    >>> rows = [{"period": "2026-08-31", "value": 1.0}, {"period": "2026-11-30", "value": 2.0}]
    >>> prev_of(rows, INDICATORS["vn_usd_avg"]) is None, prev_of(rows[:1] + [{"period": "2026-09-30", "value": 2.0}], INDICATORS["vn_usd_avg"])["value"]
    (True, 1.0)
    """
    if len(rows) < 2:
        return None
    if ind.step:
        return rows[-2]
    if ind.freq not in ("M", "Q"):
        gap = (date.fromisoformat(rows[-1]["period"][:10]) - date.fromisoformat(rows[-2]["period"][:10])).days
        return rows[-2] if gap <= DAY_GAP_MAX else None
    want = prev_period(rows[-1]["period"], ind.freq)
    return rows[-2] if rows[-2]["period"] == want else None


def change(prev: float | None, last: float, kind: str) -> float | None:
    if prev is None:
        return None
    if kind == "pct":
        return round((last / prev - 1) * 100, 4) if prev else None
    return round(last - prev, 4)


def _contiguous(per_rows: list[dict], ind: Indicator) -> list[float]:
    """Đoạn cuối liền kỳ của chuỗi theo kỳ (dừng ở kỳ thiếu số): chuỗi tăng giảm liên tiếp không nối qua kỳ thiếu.

    >>> _contiguous([{"period": "2026-07-31", "value": 1}, {"period": "2026-08-31", "value": 2}, {"period": "2026-11-30", "value": 3}], INDICATORS["vn_usd_avg"])
    [3]
    """
    out: list[float] = []
    last_period = ""
    for p in reversed(per_rows):
        if p["value"] is None:
            break
        if out and ind.freq in ("M", "Q", "D") and not ind.step:
            gap = _months_apart(p["period"], last_period)
            if gap > (3 if ind.freq == "Q" else 1):
                break
        out.append(p["value"])
        last_period = p["period"]
    return out[::-1]


def _months_apart(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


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


def can_rebase(ind: Indicator) -> bool:
    """Chuỗi đưa về Base 100 được: chỉ chuỗi mức (tỷ giá, kim ngạch; thay đổi tính bằng %). Chuỗi tỷ lệ % (CPI, lãi
    suất, GDP so cùng kỳ), chỉ số khuếch tán quanh 50 (PMI) và chuỗi đổi dấu (cán cân) chia cho kỳ gốc thì vô nghĩa."""
    return ind.change == "pct"


def freshness(ind: Indicator, last: dict | None, day: str) -> dict[str, Any]:
    """Độ mới của số mới nhất theo tần suất công bố: {state, expected, next_period}.

    - `empty`: chưa có số.
    - `effective`: mức giữ tới lần đổi sau (lãi suất điều hành): số cũ vẫn là mức đang áp dụng.
    - `stale`: chuỗi ngày quá `STALE_DAYS` ngày chưa có số mới.
    - `late`: chuỗi tháng, quý: kỳ sau lẽ ra đã có (ngày cuối kỳ sau + độ trễ công bố thường lệ của nguồn chậm nhất +
      `GRACE_DAYS`) mà chưa có; `expected` là ngày công bố thường lệ đó.
    - `new`: vừa công bố trong `NEW_DAYS` ngày (không áp cho chuỗi ngày); còn lại `current`.
    - `waiting` (chỉ Việt Nam, V5.1): kỳ sau đã kết thúc, chưa quá hạn `late`, nhưng nguồn có độ trễ dài (từ
      `LONG_LAG_DAYS` ngày, như IMF cho USD/VND bình quân) hoặc đã qua ngày công bố thường lệ: đang chờ nguồn, không
      tính là đúng lịch ở header.

    >>> freshness(INDICATORS["vn_exports"], {"period": "2026-10-31", "published": "2026-11-06"}, "2026-12-18")["state"]
    'late'
    >>> freshness(INDICATORS["vn_gdp_yoy"], {"period": "2026-09-30", "published": "2026-10-03"}, "2026-12-18")["state"]
    'current'
    >>> freshness(INDICATORS["vn_usd_avg"], {"period": "2026-08-31", "published": "2026-11-14"}, "2026-12-18")["state"]
    'waiting'
    """
    if not last:
        return {"state": "empty", "expected": None, "next_period": None}
    if ind.step:
        return {"state": "effective", "expected": None, "next_period": None}
    if ind.freq == "D":
        age = (date.fromisoformat(day) - date.fromisoformat(last["published"])).days
        return {"state": "stale" if age > STALE_DAYS else "current", "expected": None, "next_period": None}
    y, m = int(last["period"][:4]), int(last["period"][5:7]) + (3 if ind.freq == "Q" else 1)
    nxt = period_end(y + (m - 1) // 12, (m - 1) % 12 + 1)
    lag = max(SERIES[b].publish_lag_days for b in ind.base if b in SERIES) if any(b in SERIES for b in ind.base) else 0
    expected = date.fromisoformat(nxt) + timedelta(days=lag)
    today = date.fromisoformat(day)
    if today > expected + timedelta(days=GRACE_DAYS.get(ind.freq, 7)):
        state = "late"
    elif ind.key.startswith("vn_") and date.fromisoformat(nxt) < today and (lag >= LONG_LAG_DAYS or today > expected):
        state = "waiting"
    elif is_new(ind.freq, last["published"], day):
        state = "new"
    else:
        state = "current"
    return {"state": state, "expected": expected.isoformat(), "next_period": nxt}


# Tình trạng dữ liệu (V4 18/12/2026, docs/macro.md#tình-trạng-dữ-liệu): vì sao một chỉ số chậm. Nguồn nhập tay (PMI,
# lãi suất huy động) không có job tự lấy; nguồn tự động đọc kết quả đồng bộ gần nhất ở `macro_sync_status`.
MANUAL_SOURCES = {"spglobal", "banks"}
SYNC_NAME = {"spglobal": "pmi"}     # tên nguồn của bảng nhập tay trong `scripts/sync_macro.py`
REASONS = {
    "on_time": "Đúng lịch",
    "effective": "Đang hiệu lực",
    "no_data": "Chưa có số liệu",
    "sync_failed": "Đồng bộ thất bại",
    "source_blocked": "Nguồn chặn truy cập",
    "sync_partial": "Đồng bộ một phần",
    "source_pending": "Nguồn chưa công bố kỳ mới",
    "awaiting_source": "Đang chờ nguồn công bố",
    "manual_pending": "Chờ nhập tay kỳ mới",
}


def primary_source(ind: Indicator) -> str | None:
    """Nguồn chính của chỉ số: nguồn đầu tiên của chuỗi gốc đầu tiên (tỷ giá trung tâm: NHNN, xuất khẩu: Cục Thống kê)."""
    s = SERIES.get(ind.base[0])
    return s.sources[0] if s and s.sources else None


def reason(ind: Indicator, state: str, sync: dict[str, dict]) -> str:
    """Lý do của trạng thái độ mới: đúng lịch, hiệu lực, chưa có số; chậm thì do đồng bộ lỗi, nguồn chưa công bố hay
    chờ nhập tay.

    >>> reason(INDICATORS["vn_central_rate"], "stale", {"sbv": {"status": "failed"}})
    'sync_failed'
    >>> reason(INDICATORS["vn_exports"], "late", {"nso": {"status": "ok"}})
    'source_pending'
    >>> reason(INDICATORS["vn_pmi"], "late", {})
    'manual_pending'
    >>> reason(INDICATORS["vn_central_rate"], "stale", {"sbv": {"status": "failed", "error": "SourceBlocked: NHNN từ chối truy cập"}})
    'source_blocked'
    """
    if state == "empty":
        return "no_data"
    if state == "effective":
        return "effective"
    if state == "waiting":
        return "awaiting_source"
    if state not in ("late", "stale"):
        return "on_time"
    src = primary_source(ind)
    if src in MANUAL_SOURCES:
        return "manual_pending"
    rec = sync.get(SYNC_NAME.get(src or "", src or "")) or {}
    st = rec.get("status")
    if st == "failed" and "SourceBlocked" in (rec.get("error") or ""):
        return "source_blocked"   # tường lửa của nguồn chặn máy đồng bộ: khác lỗi tách số, khác nguồn chưa công bố
    return {"failed": "sync_failed", "partial": "sync_partial"}.get(st or "", "source_pending")


def data_status(cards: list[dict], sync: dict[str, dict]) -> dict[str, Any]:
    """Tổng hợp cho header: số chỉ số có số liệu đúng lịch trên tổng số, từng chỉ số kèm nguồn, kỳ, lý do và lần đồng bộ
    gần nhất của nguồn. Chỉ trạng thái nguồn, không có nội dung lỗi thô (lỗi chi tiết ở log của job)."""
    items = []
    for c in cards:
        ind = INDICATORS[c["key"]]
        f = c.get("freshness") or {}
        src = primary_source(ind)
        st = sync.get(SYNC_NAME.get(src or "", src or "")) or {}
        hist = c.get("history") or {}
        items.append({"key": c["key"], "name": c["name"], "freq": c["freq"], "state": f.get("state"),
                      "history_n": hist.get("n"), "lag_days": max((SERIES[b].publish_lag_days for b in ind.base if b in SERIES), default=None),
                      "reason": f.get("reason"), "period": (c.get("latest") or {}).get("period"),
                      "published": (c.get("latest") or {}).get("published"), "expected": f.get("expected"),
                      "next_period": f.get("next_period"), "source": SOURCE_LABEL.get(src or "", src),
                      "manual": src in MANUAL_SOURCES,
                      "sync": {k: st.get(k) for k in ("last_run", "last_ok", "status")} if st else None})
    with_data = [i for i in items if i["state"] != "empty"]
    ok = [i for i in with_data if i["reason"] in ("on_time", "effective")]
    waiting = [i for i in with_data if i["reason"] == "awaiting_source"]
    return {"total": len(with_data), "on_time": len(ok), "waiting": len(waiting),
            "late": len(with_data) - len(ok) - len(waiting), "empty": len(items) - len(with_data), "items": items}


def year_ago(rows: list[dict], ind: Indicator) -> dict | None:
    """Cùng kỳ năm trước của kỳ mới nhất (so sánh YoY): tháng, quý cùng tên năm trước; chuỗi ngày lấy ngày gần nhất
    không sau ngày đó năm trước, cách không quá 7 ngày, không có thì số cuối của cùng tháng năm trước (lịch sử dựng
    lại chỉ có số cuối tháng). `period` của kết quả là ngày thật được so. None khi chưa có số năm trước."""
    if len(rows) < 2:
        return None
    last = rows[-1]["period"]
    y, m = int(last[:4]) - 1, int(last[5:7])
    if ind.freq != "D":
        target = period_end(y, m)
        return next((r for r in reversed(rows) if r["period"] == target), None)
    target = date(y, m, min(int(last[8:10]), 28 if m == 2 else 30 if m in (4, 6, 9, 11) else 31))
    month = target.isoformat()[:7]
    same_month = None
    for r in reversed(rows):
        d = date.fromisoformat(r["period"])
        if d <= target and (target - d).days <= 7:
            return r
        if same_month is None and r["period"][:7] == month:
            same_month = r
    return same_month


def range12(per: list[dict], ind: Indicator) -> dict[str, Any] | None:
    """Khoảng dao động một năm gần nhất (12 tháng, 4 quý) của chuỗi theo kỳ: thấp nhất, cao nhất, bình quân."""
    n = 4 if ind.freq == "Q" else 12
    vals = [p["value"] for p in per[-n:] if p["value"] is not None]
    if len(vals) < 2:
        return None
    return {"min": round(min(vals), 4), "max": round(max(vals), 4), "avg": round(fmean(vals), 4), "n": len(vals)}


def card(store: MacroStore, key: str, day: str) -> dict[str, Any]:
    """Thẻ chỉ số tại `day`. Ngoài số mới nhất và thay đổi so với kỳ trước còn có `yoy` (so cùng kỳ năm trước, cùng
    loại thay đổi), `range12` (khoảng một năm gần nhất), `age_days` (số ngày từ lúc công bố số mới nhất), `stale` (chuỗi
    theo ngày quá `STALE_DAYS` ngày chưa có số mới), `spark_periods` (kỳ của từng điểm trên đường diễn biến). Chỉ số giữ
    mức (`step`): `latest.period` là ngày bắt đầu hiệu lực, mức còn áp dụng tại `day` (quyết định sau chưa công bố thì
    không thấy)."""
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    meta = {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "change_kind": ind.change, "desc": ind.desc,
            "step": ind.step}
    if not rows:
        return {**meta, "latest": None, "prev": None, "change": None, "streak": None, "extreme": None, "spark": [],
                "spark_periods": [], "source": None, "fresh": False, "yoy": None, "range12": None, "age_days": None,
                "stale": False, "freshness": freshness(ind, None, day), "history": None, "rebase": can_rebase(ind)}
    last, prev = rows[-1], prev_of(rows, ind)
    # kỳ liền trước thiếu số: ghi kỳ đó để giao diện nói "chưa có số T10/2026 để so", không so với kỳ cũ hơn
    prev_missing = prev_period(last["period"], ind.freq) if prev is None and len(rows) > 1 and not ind.step else None
    per_rows = periodic(rows, ind, day)
    per = [p["value"] for p in per_rows]
    ago = None if ind.step else year_ago(rows, ind)
    age = (date.fromisoformat(day) - date.fromisoformat(last["published"])).days
    return {
        **meta,
        "latest": {"period": last["period"], "value": last["value"], "published": last["published"],
                   "published_est": last["published_est"]},
        "prev": {"period": prev["period"], "value": prev["value"]} if prev else None,
        "change": change(prev["value"] if prev else None, last["value"], ind.change),
        "prev_missing": prev_missing,
        "streak": streak(_contiguous(per_rows, ind)),
        "extreme": extreme(per),
        "spark": [round(v, 4) for v in per[-SPARK:]],
        "source": SOURCE_LABEL.get(last["source"], last["source"]),
        "fresh": is_new(ind.freq, last["published"], day),
        "spark_periods": [p["period"] for p in per_rows[-SPARK:]],
        "yoy": {"period": ago["period"], "value": ago["value"], "change": change(ago["value"], last["value"], ind.change)}
        if ago else None,
        "range12": range12(per_rows, ind),
        "age_days": age,
        "stale": ind.freq == "D" and not ind.step and age > STALE_DAYS,
        "freshness": freshness(ind, last, day),
        # lịch sử đã lưu (kỳ đầu, số kỳ theo tháng, quý): giao diện khóa khoảng 3N, 5N... dài hơn lịch sử
        "history": {"first": per_rows[0]["period"][:7], "n": len(per_rows)} if per_rows else None,
        "rebase": can_rebase(ind),
    }


def overview(store: MacroStore, region: str, day: str, layout: list[str] | None = None) -> dict[str, Any]:
    """`/api/macro?region=`: thẻ của một vùng theo bố cục (`layout`, None là mặc định), số đã công bố tới `day`.

    Kèm `catalog` (mọi chỉ số thêm được) để giao diện dựng danh sách "Thêm thẻ". Mã lạ trong bố cục đã lưu (chỉ số đã
    bỏ khỏi danh mục) thì bỏ qua; không còn mã nào thì về mặc định. `summary` là Tóm tắt kỳ này mới nhất viết tới
    `day` (do `scripts/sync_macro.py` ghi, viết theo thẻ mặc định của vùng), None khi chưa có.
    """
    keys = [k for k in (layout or []) if k in CATALOG[region]] or DEFAULTS[region]
    every = {k: card(store, k, day) for k in CATALOG[region]}
    sync = store.sync_status()
    for c in every.values():
        c["freshness"]["reason"] = reason(INDICATORS[c["key"]], c["freshness"]["state"], sync)
    cards = [every[k] for k in keys]
    published = [c["latest"]["published"] for c in cards if c["latest"]]
    catalog = [{"key": k, "name": INDICATORS[k].name, "unit": INDICATORS[k].unit, "freq": INDICATORS[k].freq,
                "desc": INDICATORS[k].desc} for k in CATALOG[region]]
    summary = store.summary(region, day)
    if summary:
        summary = {k: summary[k] for k in ("day", "points", "sentences", "indicators", "source", "model", "created")
                   if k in summary}
    return {"region": region, "as_of": day, "updated": max(published) if published else None, "indicators": cards,
            # chỉ số còn lại của danh mục (không ở bố cục): tab Chỉ số liệt kê đủ danh mục, ghim để đưa lên Tổng quan
            "extra": [every[k] for k in CATALOG[region] if k not in keys],
            "layout": {"cards": keys, "custom": keys != DEFAULTS[region], "defaults": DEFAULTS[region]},
            "catalog": catalog, "summary": summary,
            "data_status": data_status(list(every.values()), sync),
            "heatmap": heatmap(store, day) if region == "vn" else None}


def _aggregate(points: list[dict], how: str) -> float:
    vals = [p["value"] for p in points]
    return sum(vals) if how == "sum" else vals[-1] if how == "end" else fmean(vals)


def monthly_close(rows: list[tuple[str, float]]) -> list[dict]:
    """Giá đóng cửa phiên cuối mỗi tháng từ các phiên (ngày YYYY-MM-DD, giá) tăng dần, kỳ là ngày cuối tháng như chuỗi
    vĩ mô: VN-Index đặt cạnh chỉ số vĩ mô trên biểu đồ."""
    last: dict[str, float] = {}
    for d, v in rows:
        last[d[:7]] = v
    return [{"period": period_end(int(ym[:4]), int(ym[5:])), "value": round(v, 2)} for ym, v in sorted(last.items())]


def gaps(points: list[dict], freq: str) -> list[dict[str, str]]:
    """Các đoạn kỳ thiếu số giữa kỳ đầu và kỳ cuối có số (tháng, hoặc quý với chuỗi quý): [{from, to}] dạng YYYY-MM.
    Biểu đồ không nối liền qua đoạn thiếu như thể có số.

    >>> gaps([{"period": "2026-08-31", "value": 1}, {"period": "2026-11-30", "value": 2}], "M")
    [{'from': '2026-09', 'to': '2026-10'}]
    >>> gaps([{"period": "2026-06-30", "value": 1}, {"period": "2026-09-30", "value": 2}], "Q")
    []
    """
    step = 3 if freq == "Q" else 1
    have = sorted({p["period"][:7] for p in points if p.get("value") is not None})
    out: list[dict[str, str]] = []
    for a, b in zip(have, have[1:]):
        missing = _months(a, b)[1:-1] if step == 1 else [m for m in _months(a, b)[1:-1] if int(m[5:]) % 3 == 0]
        if missing:
            out.append({"from": missing[0], "to": missing[-1]})
    return out


# Phép biến đổi của tab Chỉ số (V4 18/12/2026): tính ở server trên chuỗi theo kỳ đầy đủ (trước khi cắt khoảng) để kỳ
# đầu khoảng vẫn có kỳ trước, cùng kỳ năm trước. Mỗi chỉ số chỉ nhận phép có nghĩa (`transforms`).
TRANSFORM_LABEL = {"prev": "So kỳ trước", "yoy": "So cùng kỳ", "ytd": "Từ đầu năm", "ma3": "TB trượt 3 kỳ",
                   "ma12": "TB trượt 12 tháng", "season": "Mùa vụ"}


def transforms(ind: Indicator) -> list[str]:
    """Phép biến đổi hợp lệ: mức điều hành (bậc thang) không có; so cùng kỳ của chuỗi đã là so cùng kỳ (CPI, GDP) thì
    không lặp; từ đầu năm chỉ cho chuỗi cộng dồn (kim ngạch, cán cân) và CPI (bình quân từ đầu năm, cách Cục Thống kê
    công bố); trung bình 12 tháng và mùa vụ chỉ cho chuỗi tháng.

    >>> transforms(INDICATORS["vn_exports"])
    ['prev', 'yoy', 'ytd', 'ma3', 'ma12', 'season']
    >>> transforms(INDICATORS["vn_gdp_yoy"]), transforms(INDICATORS["vn_refi_rate"])
    (['prev', 'ma3'], [])
    """
    if ind.step:
        return []
    already_yoy = ind.key.endswith("_yoy")
    out = ["prev"] + ([] if already_yoy else ["yoy"])
    if ind.freq == "M" and (ind.year_agg == "sum" or ind.key == "vn_cpi_yoy"):
        out.append("ytd")
    out.append("ma3")
    if ind.freq in ("M", "D"):
        out += ["ma12", "season"]
    return out


def transform_meta(ind: Indicator, how: str) -> dict[str, str]:
    """Đơn vị và loại thay đổi của chuỗi sau biến đổi: so kỳ trước, cùng kỳ của chuỗi mức là %, của chuỗi tỷ lệ là
    điểm %, của chuỗi tuyệt đối giữ đơn vị; từ đầu năm, trung bình trượt giữ đơn vị."""
    label = TRANSFORM_LABEL[how]
    if how == "prev" and ind.freq == "Q":
        label = "So quý trước"
    if how in ("prev", "yoy"):
        if ind.change == "pct":
            return {"key": how, "label": label, "unit": "%", "change_kind": "pt"}
        return {"key": how, "label": label, "unit": "điểm %" if ind.unit == "%" else ind.unit, "change_kind": "abs"}
    if how == "ytd":
        label = "Lũy kế từ đầu năm" if ind.year_agg == "sum" else "Bình quân từ đầu năm"
    return {"key": how, "label": label, "unit": ind.unit, "change_kind": ind.change}


def _shift(ym: str, months: int) -> str:
    y, m = int(ym[:4]), int(ym[5:7]) - 1 + months
    return f"{y + m // 12}-{m % 12 + 1:02d}"


def apply_transform(per: list[dict], ind: Indicator, how: str) -> list[dict]:
    """Chuỗi theo kỳ sau biến đổi. Kỳ thiếu số tham chiếu (kỳ trước, cùng kỳ năm trước, tháng đầu năm, đủ cửa sổ trượt
    liền nhau) thì bỏ, không nội suy.

    >>> pts = [{"period": f"2026-{m:02d}-28", "value": float(m)} for m in (1, 2, 3, 5)]
    >>> [p["value"] for p in apply_transform(pts, INDICATORS["vn_exports"], "ytd")]
    [1.0, 3.0, 6.0]
    >>> [p["value"] for p in apply_transform(pts, INDICATORS["vn_trade_balance"], "prev")]
    [1.0, 1.0]
    """
    step = 3 if ind.freq == "Q" else 1
    have = {p["period"][:7]: p["value"] for p in per if p["value"] is not None}
    out = []
    for p in per:
        ym, v = p["period"][:7], p["value"]
        if v is None:
            continue
        if how in ("prev", "yoy"):
            ref = have.get(_shift(ym, -step if how == "prev" else -12))
            val = change(ref, v, ind.change) if ref is not None else None
        elif how == "ytd":
            months = [have.get(f"{ym[:4]}-{m:02d}") for m in range(1, int(ym[5:]) + 1)]
            val = None if any(x is None for x in months) else \
                (sum(months) if ind.year_agg == "sum" else fmean(months))   # type: ignore[arg-type]
        else:
            n = int(how[2:])
            window = [have.get(_shift(ym, -i * step)) for i in range(n)]
            val = None if any(x is None for x in window) else fmean(window)   # type: ignore[arg-type]
        if val is not None:
            out.append({**p, "value": round(val, 4)})
    return out


def season(per: list[dict], ind: Indicator, day: str) -> dict[str, Any]:
    """So sánh mùa vụ theo tháng 1–12: năm của `day` (hoặc năm có số gần nhất), năm trước, bình quân 3 năm và 5 năm
    trước đó (chỉ tháng đủ số của mọi năm trong nhóm). Không dùng số sau `day` (per đã lọc theo ngày công bố)."""
    by: dict[str, dict[int, float]] = {}
    for p in per:
        if p["value"] is not None:
            by.setdefault(p["period"][:4], {})[int(p["period"][5:7])] = p["value"]
    years = sorted(by)
    if not years:
        return {"lines": []}
    cur = years[-1]
    lines = [{"key": "cur", "label": f"Năm {cur}", "values": [by[cur].get(m) for m in range(1, 13)]}]
    prev = str(int(cur) - 1)
    if prev in by:
        lines.append({"key": "prev", "label": f"Năm {prev}", "values": [by[prev].get(m) for m in range(1, 13)]})
    for n in (3, 5):
        group = [str(int(cur) - i) for i in range(1, n + 1)]
        if all(y in by for y in group):
            vals = []
            for m in range(1, 13):
                xs = [by[y].get(m) for y in group]
                vals.append(round(fmean(xs), 4) if all(x is not None for x in xs) else None)   # type: ignore[arg-type]
            lines.append({"key": f"avg{n}", "label": f"Bình quân {n} năm {group[-1]}–{group[0]}", "values": vals})
    return {"lines": lines}


def _rebase(points: list[dict], base_month: str) -> list[float | None]:
    base = next((p["value"] for p in points if p["period"][:7] == base_month), None)
    return [None if not base or p["value"] is None else round(p["value"] / base * 100, 4) for p in points]


def series(store: MacroStore, key: str, day: str, *, mode: str = "month", start: str | None = None,
           end: str | None = None, overlay: dict[str, Any] | None = None, base100: bool = False,
           align: str = "period", transform: str = "none") -> dict[str, Any]:
    """`/api/macro/series/{key}`: chuỗi cho biểu đồ trong khoảng [start, end] (YYYY-MM), theo tháng hoặc theo năm.

    Theo tháng: số ngày gộp thành tháng, số quý giữ theo quý. Theo năm: gộp theo `year_agg` của chỉ số; năm có ít
    kỳ hơn một năm đủ (12 tháng, 4 quý) trong khoảng thì `partial`, và số đo (`stats`) bỏ năm thiếu kỳ khi còn năm đủ.
    Chỉ số có số cả năm (`annual`, GDP): năm có số cả năm đã công bố tới `day` lấy số đó (kể cả năm chưa có số quý),
    năm chưa có thì gộp các quý như trên, điểm lấy số cả năm có `annual`.
    Chỉ số có cột (`bar`, quy mô GDP tỷ USD): theo năm mỗi điểm có `bar` (None khi năm đó chưa có số), kèm `bar` ở
    gốc response mô tả chuỗi cột; theo tháng `bar` là None.
    `shown`: kỳ đầu, kỳ cuối thực có số trong khoảng; khoảng chọn dài hơn lịch sử đã lưu thì `truncated` để giao diện
    báo (chọn 5 năm mà PMI mới có 2 năm). `overlay` ({key, name, unit, points} theo tháng): chuỗi thứ hai vẽ cạnh (chỉ
    số khác, VN-Index), cắt cùng khoảng; `base100` thêm `idx` cho cả hai chuỗi: 100 tại tháng đầu cả hai cùng có số.
    `align="published"` (theo tháng, chuỗi tháng, quý): đặt mỗi số vào tháng công bố thay vì tháng của kỳ dữ liệu, để
    so với VN-Index không dùng số trước khi thị trường biết (số tháng 10 công bố 06/11 nằm ở tháng 11); tháng có hai kỳ
    cùng công bố giữ kỳ mới hơn. `period` giữ kỳ dữ liệu ở `data_period`.
    """
    ind = INDICATORS[key]
    per = periodic(_rows(store, ind, day), ind, day)
    if transform not in ("none", *transforms(ind)):
        raise ValueError(f"{ind.name} không có phép biến đổi {transform}")
    meta = None
    if transform == "season":
        return {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "change_kind": ind.change,
                "desc": ind.desc, "step": ind.step, "mode": "month", "transform": {"key": "season", "label": "Mùa vụ",
                "unit": ind.unit, "change_kind": ind.change}, "transforms": transforms(ind), "season": season(per, ind, day),
                "points": [], "stats": None, "overlay": None, "bar": None, "start": None, "end": None,
                "available": {"first": per[0]["period"][:7] if per else None, "last": per[-1]["period"][:7] if per else None},
                "shown": {"first": None, "last": None, "truncated": False}, "year_agg": ind.year_agg,
                "rebase": False, "align": "period", "gaps": []}
    if transform != "none":
        if mode != "month":
            raise ValueError("Phép biến đổi chỉ dùng khi xem theo tháng, quý")
        meta = transform_meta(ind, transform)
        per = apply_transform(per, ind, transform)
        ind = replace(ind, unit=meta["unit"], change=meta["change_kind"])
    # so kỳ trước của từng kỳ (cho bảng số liệu, xuất CSV): đúng kỳ liền trước theo lịch, thiếu thì None; tính trước khi
    # đặt theo tháng công bố nên luôn so theo kỳ dữ liệu. Chuỗi ngày đã gộp tháng nên so tháng trước.
    step_m = 3 if ind.freq == "Q" else 1
    have = {p["period"][:7]: p["value"] for p in per if p["value"] is not None}
    prev_chg = {ym: (change(have.get(_shift(ym, -step_m)), v, ind.change) if have.get(_shift(ym, -step_m)) is not None
                     else None) for ym, v in have.items()}
    aligned = align == "published" and mode == "month" and ind.freq in ("M", "Q") and not ind.step
    if aligned:
        moved: dict[str, dict] = {}
        first = first_releases(store, ind, day) if transform == "none" else {}
        for p in per:
            if p["period"] in first:
                # kỳ có số sửa: đặt ở tháng công bố đầu tiên, giá trị là bản biết được tới hết tháng đó (V5.1)
                p = {**p, **first[p["period"]]}
            if p.get("published"):
                y, m = int(p["published"][:4]), int(p["published"][5:7])
                moved[f"{y}-{m:02d}"] = {**p, "period": period_end(y, m), "data_period": p["period"]}
        per = [moved[k] for k in sorted(moved)]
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
        # so năm trước: chỉ khi năm liền trước có điểm và cả hai năm đủ kỳ (năm thiếu kỳ không so với năm đủ)
        by_year = {p["period"]: p for p in points}
        for p in points:
            b = by_year.get(str(int(p["period"]) - 1))
            p["change"] = (change(b["value"], p["value"], ind.change)
                           if b and not b["partial"] and not p["partial"] else None)
    else:
        points = [{"period": p["period"], "value": p["value"], "count": p["n"], "partial": False,
                   "change": prev_chg.get((p.get("data_period") or p["period"])[:7]),
                   **({"published": p["published"], "published_est": p["published_est"]} if p.get("published") else {}),
                   **({"data_period": p["data_period"]} if p.get("data_period") else {})}
                  for p in window]

    bar = None
    if mode == "year" and ind.bar:
        values = {r["period"][:4]: r["value"] for r in store.history(ind.bar, day)}
        for p in points:
            p["bar"] = round(values[p["period"]], 4) if p["period"] in values else None
        s = SERIES[ind.bar]
        bar = {"key": ind.bar, "name": s.name, "unit": s.unit}

    over = None
    if overlay and mode == "month":
        o_points = [{"period": p["period"], "value": p["value"]} for p in overlay["points"]
                    if (not lo or p["period"][:7] >= lo) and (not hi or p["period"][:7] <= hi)]
        months = {p["period"][:7] for p in points if p["value"] is not None}
        # kỳ trùng: chuỗi quý so với chuỗi tháng thì trùng ở tháng cuối quý
        overlap = len(months & {p["period"][:7] for p in o_points if p["value"] is not None})
        o_freq = overlay.get("freq", "M")
        over = {"key": overlay["key"], "name": overlay["name"], "unit": overlay["unit"], "points": o_points, "base": None,
                "overlap": overlap, "rebase": overlay.get("rebase", False), "freq": o_freq,
                "gaps": gaps(o_points, "Q" if o_freq == "Q" else "M")}
        if base100 and can_rebase(ind) and over["rebase"]:
            # kỳ gốc chung: tháng đầu cả hai chuỗi cùng có số dương (chia cho 0 hay số âm thì chỉ số vô nghĩa)
            common = sorted({p["period"][:7] for p in points if p["value"] is not None and p["value"] > 0}
                            & {p["period"][:7] for p in o_points if p["value"] is not None and p["value"] > 0})
            if common:
                for p, v in zip(points, _rebase(points, common[0])):
                    p["idx"] = v
                for p, v in zip(o_points, _rebase(o_points, common[0])):
                    p["idx"] = v
                over["base"] = common[0]

    # Số đo chỉ tính năm đủ kỳ (nếu có): năm thiếu kỳ có tổng nhỏ hơn hẳn, làm sai cao nhất, thấp nhất, thay đổi
    full_points = [p for p in points if not p["partial"]] or points
    stats = None
    if full_points:
        hi_p = max(full_points, key=lambda p: p["value"])
        lo_p = min(full_points, key=lambda p: p["value"])
        stats = {"last": full_points[-1], "max": hi_p, "min": lo_p, "first": full_points[0],
                 "change": change(full_points[0]["value"], full_points[-1]["value"], ind.change),
                 "avg": round(fmean(p["value"] for p in full_points), 4), "n": len(full_points),
                 "partial_excluded": len(full_points) < len(points)}
    shown = {"first": points[0]["period"][:7] if points else None, "last": points[-1]["period"][:7] if points else None}
    shown["truncated"] = bool(points and lo and first and lo < first)
    return {"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "year_agg": ind.year_agg,
            "change_kind": ind.change, "desc": ind.desc, "step": ind.step, "mode": mode, "start": lo, "end": hi,
            "available": {"first": first, "last": last}, "shown": shown, "points": points, "stats": stats, "bar": bar,
            "overlay": over, "rebase": can_rebase(ind) and transform == "none", "align": "published" if aligned else "period",
            "transform": meta, "transforms": transforms(INDICATORS[key]),
            "gaps": gaps(points, "Q" if ind.freq == "Q" else "M") if mode == "month" and not aligned else []}


# Macro Heatmap (V4 18/12/2026, docs/macro.md#macro-heatmap): mỗi hàng một chỉ số, mỗi cột một tháng. Màu ô (`tone`,
# -2..2) chỉ dùng số tới kỳ của ô (cửa sổ lùi), không dùng kỳ sau, và theo đặc tính chỉ số chứ không mặc định tăng là tốt.
HEATMAP_KEYS = ("vn_gdp_yoy", "vn_cpi_yoy", "vn_pmi", "vn_central_rate", "vn_usd_avg", "vn_refi_rate", "vn_interbank_on",
                "vn_exports", "vn_imports", "vn_trade_balance")
HEATMAP_MODE = {"vn_pmi": "threshold", "vn_trade_balance": "sign", "vn_refi_rate": "policy"}
HEAT_WINDOW = 24      # cửa sổ lùi của cách tô "range": vị trí so với 24 kỳ trước đó (gồm kỳ đang xét)
HEAT_MIN_OBS = 6      # ít hơn 6 kỳ trong cửa sổ thì chưa đủ để nói cao hay thấp: ô không tô
HEAT_PCT_MIN = 12     # bách phân vị lịch sử cần ít nhất 12 kỳ tới ô đó, ít hơn thì không tính
HEAT_PCT_WINDOW = 36  # cách xem "36 kỳ gần nhất": bách phân vị trong 36 kỳ tới ô đó (đủ 36 kỳ mới tính)
# Nhóm hàng của Heatmap, trùng 4 trụ của Bức tranh vĩ mô
HEATMAP_GROUP = {"vn_gdp_yoy": "growth", "vn_pmi": "growth", "vn_cpi_yoy": "inflation", "vn_refi_rate": "monetary",
                 "vn_interbank_on": "monetary", "vn_central_rate": "fx", "vn_usd_avg": "fx", "vn_exports": "fx",
                 "vn_imports": "fx", "vn_trade_balance": "fx"}


def _tone_change(changes: list[float], step: bool) -> int | None:
    """Mức màu −2..2 của thay đổi cuối `changes` so với độ lớn thay đổi thường lệ tới kỳ đó (trung vị |thay đổi| của
    tối đa 24 kỳ). Lãi suất điều hành: tháng giữ nguyên 0, có đổi ±2. Chưa đủ 6 thay đổi thì None.

    >>> _tone_change([0.1, -0.2, 0.1, 0.3, -0.1, 0.5], False), _tone_change([0.1, 0.2], False), _tone_change([0, -0.5], True)
    (2, None, -2)
    """
    c = changes[-1]
    if step:
        return 0 if abs(c) < 1e-9 else (2 if c > 0 else -2)
    window = changes[-HEAT_WINDOW:]
    if len(window) < HEAT_MIN_OBS:
        return None
    mags = sorted(abs(x) for x in window)
    median = mags[len(mags) // 2]
    if abs(c) < 1e-9:
        return 0
    return (1 if c > 0 else -1) * (2 if abs(c) > median else 1)


def _percentile(history: list[float]) -> float | None:
    """Bách phân vị (percent rank, hạng giữa cho số bằng nhau) của số cuối trong `history` (lịch sử tới nó, không có số
    sau): (số kỳ nhỏ hơn + nửa số kỳ bằng nó, kể cả chính nó) / số kỳ × 100. Ít hơn `HEAT_PCT_MIN` kỳ thì None.

    Số cao nhất từ trước tới kỳ đó cho gần 100 (12 kỳ: 95,8; 120 kỳ: 99,6, hiện P100 sau làm tròn); chuỗi giữ nguyên
    một mức cho 50 chứ không phải 100 (V5.1: trước đây đếm "nhỏ hơn hoặc bằng" nên mức không đổi cũng là P100).

    >>> _percentile(list(range(1, 13))), _percentile([3, 1, 2]), _percentile([5] * 11 + [1]), _percentile([4.5] * 12)
    (95.8, None, 4.2, 50.0)
    """
    if len(history) < HEAT_PCT_MIN:
        return None
    v = history[-1]
    below = sum(1 for x in history if x < v - 1e-12)
    equal = sum(1 for x in history if abs(x - v) <= 1e-12)
    return round((below + equal / 2) / len(history) * 100, 1)


def _tone_pct(pct: float | None) -> int | None:
    """Bách phân vị ra 5 mức: dưới 10 −2, dưới 30 −1, tới 70 0, tới 90 +1, trên 90 +2."""
    if pct is None:
        return None
    return -2 if pct < 10 else -1 if pct < 30 else 0 if pct <= 70 else 1 if pct <= 90 else 2


def _tone(mode: str, history: list[float], prev: float | None) -> int | None:
    """Mức màu -2..2 của số cuối `history` chỉ từ các số tới nó.

    - range: vị trí trong khoảng thấp nhất – cao nhất của tối đa 24 kỳ gần nhất (thấp −2, cao +2).
    - threshold (PMI): khoảng cách tới 50 điểm, mỗi 1,5 điểm một bậc.
    - sign (cán cân): thặng dư dương, thâm hụt âm; lớn hơn trung vị độ lớn của cửa sổ thì đậm hơn.
    - policy (lãi suất điều hành): chỉ tô tháng có đổi (+2 tăng, −2 giảm), tháng giữ nguyên là 0.

    >>> _tone("range", [1, 2, 3, 4, 5, 6], 5), _tone("threshold", [52.1], 52.3), _tone("policy", [4.5, 4.5], 4.5)
    (2, 1, 0)
    """
    v = history[-1]
    if mode == "threshold":
        return max(-2, min(2, round((v - 50) / 1.5)))
    if mode == "policy":
        return 0 if prev is None or abs(v - prev) < 1e-9 else (2 if v > prev else -2)
    window = history[-HEAT_WINDOW:]
    if mode == "sign":
        mags = sorted(abs(x) for x in window)
        median = mags[len(mags) // 2] if mags else 0
        return 0 if v == 0 else (1 if v > 0 else -1) * (2 if abs(v) > median else 1)
    if len(window) < HEAT_MIN_OBS:
        return None
    lo, hi = min(window), max(window)
    return 0 if hi == lo else round((v - lo) / (hi - lo) * 4) - 2


def heatmap(store: MacroStore, day: str, months: int = 24) -> dict[str, Any]:
    """Bảng màu `months` tháng gần nhất có số của các chỉ số trong `HEATMAP_KEYS` (bỏ chỉ số chưa có số). Mỗi ô: kỳ,
    giá trị, thay đổi so kỳ trước, `tone`; chuỗi quý chỉ có ô ở tháng cuối quý (tháng khác `na`), không tạo số tháng;
    tháng thiếu số là `value: None`. Chuỗi ngày gộp theo tháng như biểu đồ.

    Ba cách xem dùng chung ô: `tone` (giá trị, theo đặc tính chỉ số), `tone_change` (thay đổi so kỳ trước so với độ lớn
    thường lệ), `pct` / `tone_pct` (bách phân vị trong lịch sử tới kỳ đó). Mọi mức màu chỉ dùng số tới kỳ của ô."""
    rows_out, last_month = [], None
    per_by = {}
    for key in HEATMAP_KEYS:
        ind = INDICATORS[key]
        per = [p for p in periodic(_rows(store, ind, day), ind, day) if p["value"] is not None]
        if per:
            per_by[key] = per
            if not ind.step:     # mức điều hành kéo tới tháng đang xem: không dùng để chọn cột cuối
                last_month = max(last_month or "", per[-1]["period"][:7])
    if not last_month:
        return {"months": [], "rows": []}
    cols = _months(_shift(last_month, -(months - 1)), last_month)
    for key, per in per_by.items():
        ind = INDICATORS[key]
        step = 3 if ind.freq == "Q" else 1
        mode = HEATMAP_MODE.get(key, "range")
        values = [p["value"] for p in per]
        at = {p["period"][:7]: i for i, p in enumerate(per)}
        cells = []
        for ym in cols:
            if ind.freq == "Q" and int(ym[5:]) % 3:
                cells.append({"period": ym, "na": True})
                continue
            i = at.get(ym)
            if i is None:
                cells.append({"period": ym, "value": None})
                continue
            # so kỳ trước: đúng tháng (quý) liền trước theo lịch; kỳ đó thiếu số thì không có thay đổi (V5.1)
            j = at.get(_shift(ym, -step))
            prev = values[j] if j is not None else None
            chg = change(prev, values[i], ind.change) if prev is not None else None
            diffs = [values[k] - values[at[pk]] for k in range(1, i + 1)
                     if (pk := _shift(per[k]["period"][:7], -step)) in at]
            pct = _percentile(values[:i + 1])
            pct36 = _percentile(values[:i + 1][-HEAT_PCT_WINDOW:]) if i + 1 >= HEAT_PCT_WINDOW else None
            cells.append({"period": ym, "value": round(values[i], 4), "change": chg,
                          "ref": per[j]["period"][:7] if j is not None else None,
                          "tone": _tone(mode, values[:i + 1], prev),
                          "tone_change": _tone_change(diffs, ind.step) if diffs and chg is not None else None,
                          "pct": pct, "tone_pct": _tone_pct(pct), "pct36": pct36, "tone_pct36": _tone_pct(pct36),
                          "n": i + 1})
        rows_out.append({"key": key, "name": ind.name, "unit": ind.unit, "freq": ind.freq, "change_kind": ind.change,
                         "group": HEATMAP_GROUP.get(key, "fx"),
                         "mode": mode, "source": SOURCE_LABEL.get(primary_source(ind) or "", primary_source(ind)),
                         "cells": cells})
    return {"months": cols, "rows": rows_out, "window": HEAT_WINDOW}


def valid_month(value: str | None) -> bool:
    return value is None or (len(value) == 7 and value[4] == "-" and value[:4].isdigit() and value[5:].isdigit()
                             and 1 <= int(value[5:]) <= 12)
