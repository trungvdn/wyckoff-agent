"""Tab Lịch của trang Vĩ mô 2.0 (#83, docs/macro.md#lịch): lịch công bố Việt Nam và Mỹ gộp trên một dòng thời gian.

Dựng từ `macro_calendar.calendar` của hai vùng nên cùng quy tắc ngày, giờ và trạng thái. Mỗi dòng thêm tên ngắn cho dòng
thời gian, ý nghĩa, 12 kỳ gần nhất của chỉ số đi kèm. Không có số dự báo của thị trường.
"""
from __future__ import annotations

from datetime import date
from typing import Any

from wyckoff.macro import MacroStore
from wyckoff.macro_calendar import calendar
from wyckoff.macro_lab import period_short
from wyckoff.macro_view import INDICATORS, _rows, periodic
from wyckoff.macro_world import enrich_calendar

AHEAD, BACK = 60, 30
SPARK = 12
SHORT = {"vn_pmi": "PMI", "vn_cpi_yoy": "CPI", "vn_gdp_yoy": "GDP", "vn_trade": "Xuất nhập khẩu", "vn_refi_rate": "Lãi suất NHNN",
         "us_pce": "PCE", "fomc": "FOMC", "us_retail": "Bán lẻ", "us_ppi": "PPI", "us_cpi_yoy": "CPI", "us_unrate": "Việc làm",
         "us_gdp": "GDP"}
# Cách gọi trong câu dẫn
SPOKEN = {**SHORT, "vn_trade": "xuất nhập khẩu", "vn_refi_rate": "lãi suất điều hành", "us_pce": "PCE Mỹ", "fomc": "họp FOMC",
          "us_retail": "bán lẻ Mỹ", "us_ppi": "PPI Mỹ", "us_cpi_yoy": "CPI Mỹ", "us_unrate": "việc làm Mỹ", "us_gdp": "GDP Mỹ"}
# Sự kiện thường được theo dõi nhiều: quyết định lãi suất, lạm phát, GDP, việc làm. Xếp cố định theo loại số liệu
SMALL = {"vn_pmi", "vn_trade", "us_ppi", "us_retail"}
# Ý nghĩa dòng lịch Việt Nam; dòng Mỹ đã có ở `macro_calendar.ABOUT`
MEANING = {
    "vn_pmi": "Khảo sát nhà quản trị mua hàng: trên 50 là sản xuất mở rộng, dưới 50 là thu hẹp.",
    "vn_cpi_yoy": "Mức tăng giá tiêu dùng so với cùng kỳ, ảnh hưởng tới dư địa điều hành lãi suất.",
    "vn_gdp_yoy": "Tốc độ tăng tổng sản phẩm trong nước so với cùng quý năm trước.",
    "vn_trade": "Xuất khẩu trừ nhập khẩu: thặng dư đi kèm nguồn cung USD tốt hơn.",
    "vn_refi_rate": "Lãi suất NHNN cho ngân hàng vay tái cấp vốn, mốc tham chiếu của mặt bằng lãi suất.",
}


def _when(e: dict) -> str:
    return e.get("local_date") or e["date"]


def _event(store: MacroStore, region: str, e: dict, day: str, sparks: dict[str, list]) -> dict[str, Any]:
    key, when = e.get("card"), _when(e)
    if key and key not in sparks:
        ind = INDICATORS[key]
        sparks[key] = [[p["period"], round(p["value"], 4)] for p in periodic(_rows(store, ind, day), ind, day)[-SPARK:]]
    m = next((x for x in e.get("metrics") or [] if x["key"] == key), None)
    prev = e.get("previous") or e.get("prev") or (m or {}).get("prev")
    value = e.get("value") if e["item"] != "fomc" else None
    past = "status" in e
    return {"id": f"{e['item']}-{e['date']}", "region": region, "item": e["item"], "short": SHORT[e["item"]],
            "name": e["name"] + (f" {period_short(e['period'], e['freq'])}" if e.get("period") and e["freq"] != "E" else ""),
            "date": when, "time": e.get("local_time"), "days": (date.fromisoformat(when) - date.fromisoformat(day)).days,
            "past": past, "status": e.get("status"), "estimated": e["estimated"], "off_day": e.get("off_day"), "source": e["source"],
            "big": e["item"] not in SMALL, "card": key, "unit": INDICATORS[key].unit if key else None, "value": value,
            # báo cáo có nhiều chỉ số: nói rõ số đang hiện là chỉ số nào
            "metric": {"us_pce": "PCE lõi", "us_unrate": "Tỷ lệ thất nghiệp", "vn_trade": "Cán cân"}.get(e["item"]),
            "prev": {"period": prev["period"], "value": prev["value"]} if prev and e["item"] != "fomc" else None,
            "meaning": MEANING.get(e["item"]) or e.get("meaning") or "", "note": e["note"],
            "spark": sparks.get(key, []) if key else []}


def _join(names: list[str]) -> str:
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " và " + names[-1]


def _day_text(e: dict) -> str:
    at = f"{e['date'][8:10]}/{e['date'][5:7]}"
    if e["days"] == 0:
        return f"lúc {e['time']} hôm nay" if e["time"] else "hôm nay"
    return "ngày mai" if e["days"] == 1 else f"ngày {at}"


def lead(events: list[dict], region: str) -> str:
    """Câu dẫn từ hai ngày công bố gần nhất sắp tới của vùng: "Kế tiếp là PMI ngày 04/01, rồi CPI và GDP ngày 06/01"."""
    ahead = [e for e in events if e["region"] == region and not e["past"]]
    if not ahead:
        return f"Chưa có kỳ công bố nào trong {AHEAD} ngày tới"
    parts = []
    for d in sorted({e["date"] for e in ahead})[:2]:
        same = [e for e in ahead if e["date"] == d]
        parts.append(f"{_join([SPOKEN[e['item']] for e in same])} {_day_text(same[0])}")
    return "Kế tiếp là " + ", rồi ".join(parts)


def agenda(store: MacroStore, day: str) -> dict[str, Any]:
    """`/api/macro/agenda`: sự kiện của cả hai vùng, cũ trước; `lead` là câu dẫn của từng trang."""
    sparks: dict[str, list] = {}
    events = []
    for region in ("vn", "world"):
        cal = calendar(store, region, day, ahead=AHEAD, back=BACK)
        if region == "world":
            enrich_calendar(store, cal, day)
        events += [_event(store, region, e, day, sparks) for e in cal["recent"] + cal["upcoming"]]
    events.sort(key=lambda e: (e["date"], e["time"] or "", e["region"], e["item"]))
    return {"today": day, "ahead": AHEAD, "back": BACK, "events": events, "lead": {r: lead(events, r) for r in ("vn", "world")}}
