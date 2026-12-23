"""Tab Chỉ số của trang Vĩ mô 2.0 (#83, docs/macro.md#chỉ-số): nhóm chỉ số, câu đọc số mới nhất, chuỗi theo kỳ kèm số đo của
từng khoảng thời gian. Dùng chung cho Việt Nam và Thế giới, cho cả Bản đồ nhiệt (wyckoff/macro_heat.py).

Mọi số lấy từ số đã công bố tới ngày xem (`macro_view._rows`). Chuỗi theo ngày gộp thành tháng như `macro_view.periodic`
(bình quân, hoặc ngày cuối tháng với tỷ giá trung tâm); số lớn ở đầu trang là phiên mới nhất nên có thể khác điểm cuối
của đường. Chỉ mô tả: không dự báo, không chấm điểm.
"""
from __future__ import annotations

from statistics import median
from typing import Any

from wyckoff.agent.macro_summary import _date
from wyckoff.fmt import vn_num
from wyckoff.macro import MacroStore
from wyckoff.macro_insights import _outdated
from wyckoff.macro_view import INDICATORS, SOURCE_LABEL, Indicator, _rows, _shift, change, periodic, prev_period

GROUPS: dict[str, list[tuple[str, tuple[str, ...]]]] = {
    "vn": [("Tăng trưởng và lạm phát", ("vn_gdp_yoy", "vn_cpi_yoy", "vn_pmi")),
           ("Lãi suất và tỷ giá", ("vn_refi_rate", "vn_rediscount_rate", "vn_interbank_on", "vn_interbank_1w",
                                   "vn_interbank_1m", "vn_deposit_12m", "vn_central_rate", "vn_usd_avg")),
           ("Thương mại", ("vn_exports", "vn_imports", "vn_trade_balance"))],
    "world": [("Lãi suất và lợi suất", ("us_fed_rate", "ecb_rate", "us_10y", "us_2y", "us_3m", "us_10y2y", "us_10y3m")),
              ("Tiền tệ", ("usd_broad", "eur_usd", "usd_jpy", "usd_cny")),
              ("Kinh tế Mỹ", ("us_cpi_yoy", "us_core_cpi_yoy", "us_core_pce_yoy", "us_unrate", "us_nfp", "us_gdp_qoq")),
              ("Hàng hóa và rủi ro", ("brent", "wti", "copper", "iron_ore", "vix"))],
}
# Tên gọn cho danh sách và bản đồ nhiệt; không có trong bảng thì dùng tên đầy đủ của chỉ số
SHORT = {
    "vn_gdp_yoy": "GDP so cùng kỳ", "vn_cpi_yoy": "CPI so cùng kỳ", "vn_pmi": "PMI sản xuất",
    "vn_refi_rate": "Lãi suất tái cấp vốn", "vn_rediscount_rate": "Lãi suất tái chiết khấu", 
    "vn_interbank_on": "Liên ngân hàng qua đêm",
    "vn_interbank_1w": "Liên ngân hàng 1 tuần", "vn_interbank_1m": "Liên ngân hàng 1 tháng",
    "vn_deposit_12m": "Huy động 12 tháng", "vn_central_rate": "Tỷ giá trung tâm", "vn_usd_avg": "USD/VND bình quân",
    "vn_exports": "Xuất khẩu", "vn_imports": "Nhập khẩu", "vn_trade_balance": "Cán cân thương mại",
    "us_fed_rate": "Lãi suất Fed", "ecb_rate": "Lãi suất ECB", "us_10y": "Lợi suất Mỹ 10 năm",
    "us_2y": "Lợi suất Mỹ 2 năm", "us_3m": "Lợi suất Mỹ 3 tháng", "us_10y2y": "10 năm trừ 2 năm",
    "us_10y3m": "10 năm trừ 3 tháng", "usd_broad": "Chỉ số USD", "us_cpi_yoy": "CPI Mỹ", "us_core_cpi_yoy": "CPI lõi Mỹ",
    "us_core_pce_yoy": "PCE lõi Mỹ", "us_unrate": "Thất nghiệp Mỹ", "us_nfp": "Việc làm mới Mỹ", "us_gdp_qoq": "GDP Mỹ",
    "brent": "Dầu Brent", "wti": "Dầu WTI", "copper": "Giá đồng", "iron_ore": "Quặng sắt",
}
# Thay đổi viết bằng bps (1 điểm % = 100 bps): lãi suất, lợi suất
RATES = {"vn_refi_rate", "vn_rediscount_rate", "vn_interbank_on", "vn_interbank_1w", "vn_interbank_1m", "vn_deposit_12m",
         "us_fed_rate", "ecb_rate", "us_10y", "us_2y", "us_3m", "us_10y2y", "us_10y3m"}
# Vẽ bậc thang: mức giữ nguyên giữa hai lần đổi
STAIRS = {"vn_refi_rate", "vn_rediscount_rate", "us_fed_rate", "ecb_rate"}
WINDOWS = (1, 3, 5, 10, 0)      # năm; 0 là toàn bộ lịch sử đã lưu
MIN_COMPARE = 13               # ít kỳ hơn thì không đưa vào ô "So với"
RECENT = 6                      # số kỳ ở bảng "Các kỳ gần nhất"
BASE = {"D": "phiên trước", "M": "tháng trước", "Q": "quý trước"}


def short(key: str) -> str:
    return SHORT.get(key) or INDICATORS[key].name


def period_short(p: str, freq: str) -> str:
    """Kỳ viết gọn trong câu.

    >>> period_short("2026-11-30", "M"), period_short("2026-09-30", "Q"), period_short("2026-12-22", "D")
    ('T11/2026', 'Q3/2026', '22/12/2026')
    """
    if freq == "D":
        return _date(p)
    m = int(p[5:7])
    return f"Q{(m + 2) // 3}/{p[:4]}" if freq == "Q" else f"T{m}/{p[:4]}"


def amount(c: float, key: str) -> str:
    """Độ lớn của một thay đổi, không dấu: 7 bps, 1,94 điểm %, 2,49%, 0,30 tỷ USD.

    >>> amount(-0.07, "us_10y"), amount(-1.94, "vn_cpi_yoy"), amount(300.0, "vn_trade_balance"), amount(-0.4, "vn_pmi")
    ('7 bps', '1,94 điểm %', '0,30 tỷ USD', '0,4 điểm')
    """
    ind, a = INDICATORS[key], abs(c)
    if key in RATES:
        return f"{vn_num(round(a * 100), 0)} bps"
    if ind.change == "pct":
        return f"{vn_num(a)}%"
    if ind.change == "pt":
        return f"{vn_num(a)} điểm %"
    if ind.unit == "triệu USD":
        return f"{vn_num(a / 1000)} tỷ USD"
    if ind.unit == "nghìn việc làm":
        return f"{vn_num(a, 0)} nghìn việc làm"
    return f"{vn_num(a, 1)} {ind.unit}"


def say(c: dict[str, Any]) -> str | None:
    """Một câu đọc số mới nhất của thẻ `macro_view.card`: kỳ nào, tăng giảm bao nhiêu so với kỳ liền trước.

    Mức điều hành nói ngày áp dụng và lần đổi gần nhất. Số chậm cập nhật thì chỉ nói số dừng ở đâu, không nói tăng giảm.
    Kỳ liền trước thiếu số thì nói rõ chưa có số để so."""
    last = c.get("latest")
    if not last:
        return None
    key, p, x = c["key"], period_short(last["period"], c["freq"]), c.get("change")
    if c.get("step"):
        after = f", sau lần {'tăng' if x > 0 else 'giảm'} {amount(x, key)}" if x else ""
        return f"Áp dụng từ {_date(last['period'])} tới nay{after}."
    if _outdated(c):
        return (f"Số mới nhất là ngày {p}, đang chờ nguồn cập nhật." if c["freq"] == "D"
                else f"Số mới nhất là {p}, đang chậm so với lịch.")
    base = BASE[c["freq"]]
    if x is None:
        return f"{p}. Chưa có số {base} để so."
    if abs(x) < 1e-9:
        return f"{p}, không đổi so với {base}."
    return f"{p}, {'tăng' if x > 0 else 'giảm'} {amount(x, key)} so với {base}."


def comparable(store: MacroStore) -> list[dict[str, str]]:
    """Chỉ số của cả hai vùng đủ kỳ để đặt cạnh (ít nhất `MIN_COMPARE` kỳ đã lưu), theo thứ tự nhóm."""
    out, have = [], store.counts()
    for region, groups in GROUPS.items():
        for _, keys in groups:
            for key in keys:
                ind = INDICATORS[key]
                # mức điều hành: một mức cũng kéo dài nhiều tháng; chuỗi ngày: khoảng 20 số mỗi tháng
                need = 1 if ind.step else MIN_COMPARE * (20 if ind.freq == "D" else 1)
                if all(have.get(b, (0, None))[0] >= need for b in ind.base):
                    out.append({"key": key, "name": short(key), "region": region})
    return out


def page(region: str, cards: list[dict], compare: list[dict] | None = None) -> dict[str, Any]:
    """Phần đi cùng `/api/macro`: nhóm, tên gọn và câu đọc của từng thẻ (đổi chỉ số không phải chờ tải mới có chữ)."""
    by = {c["key"]: c for c in cards}
    return {"groups": [{"name": n, "keys": [k for k in ks if k in by]} for n, ks in GROUPS[region]],
            "short": {k: short(k) for k in by}, "say": {k: say(c) for k, c in by.items()},
            "rates": sorted(RATES & by.keys()), "stairs": sorted(STAIRS & by.keys()),
            "compare": compare or []}


def windows(points: list[dict], day: str) -> list[dict[str, Any]]:
    """Số đo của từng khoảng (`WINDOWS`) tính từ tháng của `day` lùi lại: vị trí bắt đầu trong `points`, thấp nhất, trung
    vị, cao nhất kèm kỳ, và `above`: phần trăm số kỳ khác trong khoảng thấp hơn kỳ mới nhất (null khi cả khoảng đi
    ngang). Khoảng dài hơn mà không có thêm kỳ nào thì bỏ, khoảng dưới hai kỳ thì bỏ."""
    out: list[dict[str, Any]] = []
    for y in WINDOWS:
        after = _shift(day[:7], -12 * y) if y else ""
        start = next((i for i, p in enumerate(points) if p["period"][:7] > after), len(points))
        if len(points) - start < 2 or (out and out[-1]["start"] == start):
            continue
        part = points[start:]
        vals = [p["value"] for p in part]
        lo, hi = min(vals), max(vals)
        last = vals[-1]
        out.append({"years": y, "start": start, "n": len(part),
                    "min": {"period": part[vals.index(lo)]["period"], "value": lo},
                    "max": {"period": part[len(vals) - 1 - vals[::-1].index(hi)]["period"], "value": hi},
                    "median": round(median(vals), 4),
                    "above": None if hi == lo else round(100 * sum(v < last for v in vals) / (len(vals) - 1))})
    return out


def recent(rows: list[dict], ind: Indicator, per: list[dict]) -> list[dict[str, Any]]:
    """Các kỳ gần nhất, mới trước, kèm thay đổi so với đúng kỳ liền trước (thiếu kỳ thì null). Mức điều hành thì liệt kê
    các lần đổi mức thay cho các tháng giống nhau."""
    src = rows if ind.step else per
    out = []
    for i in range(len(src) - 1, max(-1, len(src) - 1 - RECENT), -1):
        prev = src[i - 1] if i else None
        if prev and not ind.step:
            want = prev_period(src[i]["period"], "Q" if ind.freq == "Q" else "M")
            prev = prev if prev["period"] == want else None
        out.append({"period": src[i]["period"], "value": src[i]["value"],
                    "change": change(prev["value"] if prev else None, src[i]["value"], ind.change)})
    return out


def series(store: MacroStore, key: str, day: str) -> dict[str, Any]:
    """`/api/macro/lab/{key}`: toàn bộ kỳ đã công bố tới `day`, số đo từng khoảng, các kỳ gần nhất."""
    ind = INDICATORS[key]
    rows = _rows(store, ind, day)
    per = [{"period": p["period"], "value": round(p["value"], 4)} for p in periodic(rows, ind, day)]
    agg = None if ind.step or ind.freq != "D" else "cuối tháng" if ind.year_agg == "end" else "bình quân tháng"
    src = rows[-1]["source"] if rows else None
    return {"key": key, "name": ind.name, "short": short(key), "unit": ind.unit, "freq": "Q" if ind.freq == "Q" else "M",
            "native_freq": ind.freq, "change_kind": ind.change, "rate": key in RATES, "stairs": key in STAIRS,
            "aggregation": agg, "desc": ind.desc, "source": SOURCE_LABEL.get(src, src),
            # tháng đang chạy của chuỗi ngày: bình quân tạm tính tới phiên mới nhất
            "partial": bool(agg and per and per[-1]["period"][:7] == day[:7]),
            "points": [[p["period"], p["value"]] for p in per], "windows": windows(per, day),
            "recent": recent(rows, ind, per), "recent_kind": "decision" if ind.step else "period"}


def vnindex(points: list[dict], day: str) -> dict[str, Any]:
    """VN-Index đóng cửa cuối tháng, chỉ để đặt cạnh một chỉ số ở ô "So với"."""
    per = [{"period": p["period"], "value": p["value"]} for p in points if p.get("value") is not None and p["period"][:7] <= day[:7]]
    return {"key": "vnindex", "name": "VN-Index", "short": "VN-Index", "unit": "điểm", "freq": "M", "native_freq": "D",
            "change_kind": "pct", "rate": False, "stairs": False, "aggregation": "cuối tháng", "desc": "", "source": "DNSE",
            "partial": bool(per and per[-1]["period"][:7] == day[:7]),
            "points": [[p["period"], p["value"]] for p in per], "windows": windows(per, day), "recent": [],
            "recent_kind": "period"}
