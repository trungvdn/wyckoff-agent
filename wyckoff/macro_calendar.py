"""Lịch công bố số liệu vĩ mô (#83, docs/macro.md#lịch-công-bố).

Hai phần cho mỗi vùng tại một ngày xem `day`:
- **Sắp công bố** (`AHEAD` ngày tới): kỳ tiếp theo của các chỉ số có lịch, ngày lấy từ
  - lịch chính thức của cơ quan công bố: CPI và thất nghiệp Mỹ theo lịch phát hành của FRED (`fred/release/dates`, do
    `scripts/sync_macro.py --source lich` ghi vào bảng `macro_calendar`), họp FOMC theo bảng `FOMC_MEETINGS` chép từ
    trang lịch của Fed;
  - quy tắc quen thuộc của nguồn, đánh dấu ước tính: Cục Thống kê họp báo số liệu tháng, quý quanh ngày 06 tháng sau
    (CPI, xuất nhập khẩu, GDP); S&P Global công bố PMI ngày làm việc đầu tiên của tháng sau.
- **Vừa công bố** (`BACK` ngày qua): kỳ mới nhất có ngày công bố trong khoảng, kèm số và thay đổi như thẻ chỉ số; kỳ
  đã quá ngày ước tính mà chưa có số thì ghi "chưa có số"; họp FOMC đã diễn ra.

Chỉ đọc số đã công bố tới `day` và dòng lịch đã lấy về tới `day`. Không có số dự báo hay đồng thuận thị trường: lịch
chỉ nói khi nào có số, không nói số sẽ là bao nhiêu.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from typing import Any
from zoneinfo import ZoneInfo

from wyckoff.macro import MacroStore, period_end
from wyckoff.macro_sources import pmi_release_day
from wyckoff.macro_view import card

AHEAD = 60          # số ngày tới của phần Sắp công bố
BACK = 30           # số ngày qua của phần Vừa công bố
WORLD_AHEAD, WORLD_BACK = 90, 45   # trang Thế giới: bộ lọc Tuần này, Tuần tới, Tùy chỉnh cần khoảng dài hơn

# Lịch phát hành FRED -> chỉ số (docs/macro.md#lịch-công-bố). Chuỗi ngày (lãi suất, lợi suất, tỷ giá, dầu, VIX) có số
# mỗi ngày làm việc nên không đưa vào lịch.
FRED_RELEASES = {10: "us_cpi_yoy", 50: "us_unrate", 54: "us_pce", 53: "us_gdp", 9: "us_retail", 46: "us_ppi"}
VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
TZ_LABEL = {"America/New_York": "giờ New York"}

# Họp FOMC: (ngày thứ hai của cuộc họp, ngày ra tuyên bố, giờ Washington; có Tóm tắt dự phóng kinh tế SEP). Chép từ
# federalreserve.gov/monetarypolicy/fomccalendars.htm ngày 22/11/2026 (trang cập nhật 18/11/2026). 2026 đối chiếu
# thêm lịch đã công bố từ năm 2025; 2027 mới có một nguồn và Fed ghi mỗi ngày họp là tạm định tới khi cuộc họp liền
# trước xác nhận. Trang chưa ghi cuộc họp tháng 12/2027 (cuộc họp sau 17/11/2027 là 25-26/01/2028). Thêm năm mới: chép
# lại từ trang này.
FOMC_MEETINGS: tuple[tuple[str, bool], ...] = (
    ("2026-01-28", False), ("2026-03-18", True), ("2026-04-29", False), ("2026-06-17", True),
    ("2026-07-29", False), ("2026-09-16", True), ("2026-10-28", False), ("2026-12-09", True),
    ("2027-01-27", False), ("2027-03-17", False), ("2027-04-28", False), ("2027-06-09", False),
    ("2027-07-28", False), ("2027-09-15", False), ("2027-10-27", False), ("2027-11-17", False),
    ("2028-01-26", False),
)
FOMC_NOTE = "Tuyên bố lãi suất lúc 14:00 giờ Washington, rạng sáng hôm sau giờ Việt Nam"


@dataclass(frozen=True)
class Item:
    key: str                # mã dòng lịch
    name: str
    region: str
    card: str | None        # chỉ số trên trang (thẻ, biểu đồ); None: không có thẻ
    base: str | None        # chuỗi lưu trong database xác định kỳ mới nhất (quy tắc ước tính)
    freq: str               # M, Q; E: sự kiện (họp FOMC)
    rule: str               # nso, pmi: quy tắc ước tính; fred, fomc: lịch chính thức; none: chỉ ở phần vừa công bố
    source: str
    note: str = ""
    # Giờ công bố theo lịch của cơ quan công bố (BLS, BEA 08:30, FOMC 14:00 giờ Washington) và múi giờ gốc; None khi
    # chỉ biết ngày (không tự tạo giờ). Giờ Việt Nam đổi bằng zoneinfo nên đúng cả khi Mỹ đổi giờ mùa hè (DST).
    time: str | None = None
    tz: str | None = None


ITEMS: dict[str, Item] = {i.key: i for i in [
    Item("vn_cpi_yoy", "CPI", "vn", "vn_cpi_yoy", "vn_cpi_yoy", "M", "nso", "Cục Thống kê",
         "Họp báo số liệu kinh tế - xã hội tháng, thường ngày 06 tháng sau"),
    Item("vn_trade", "Xuất nhập khẩu, cán cân thương mại", "vn", "vn_trade_balance", "vn_exports", "M", "nso",
         "Cục Thống kê", "Cùng họp báo với CPI"),
    Item("vn_gdp_yoy", "GDP", "vn", "vn_gdp_yoy", "vn_gdp_yoy", "Q", "nso", "Cục Thống kê",
         "Họp báo số liệu quý, thường ngày 06 tháng sau quý"),
    Item("vn_pmi", "PMI sản xuất", "vn", "vn_pmi", "vn_pmi", "M", "pmi", "S&P Global",
         "Ngày làm việc đầu tiên của tháng sau"),
    Item("vn_refi_rate", "Lãi suất điều hành NHNN", "vn", "vn_refi_rate", None, "E", "none", "NHNN",
         "Không có lịch, đổi theo quyết định của Thống đốc"),
    Item("fomc", "Họp FOMC", "world", "us_fed_rate", None, "E", "fomc", "Fed", FOMC_NOTE, "14:00", "America/New_York"),
    Item("us_cpi_yoy", "CPI Mỹ", "world", "us_cpi_yoy", None, "M", "fred", "BLS, lịch FRED",
         "Kèm CPI lõi (trừ lương thực, năng lượng)", "08:30", "America/New_York"),
    Item("us_unrate", "Báo cáo việc làm Mỹ (NFP, thất nghiệp)", "world", "us_unrate", None, "M", "fred",
         "BLS, lịch FRED", "Employment Situation: việc làm phi nông nghiệp và tỷ lệ thất nghiệp", "08:30",
         "America/New_York"),
    Item("us_pce", "Thu nhập, chi tiêu cá nhân Mỹ (PCE)", "world", "us_core_pce_yoy", None, "M", "fred",
         "BEA, lịch FRED", "Kèm PCE lõi, thước đo lạm phát Fed theo dõi", "08:30", "America/New_York"),
    Item("us_gdp", "GDP Mỹ", "world", "us_gdp_qoq", None, "Q", "fred", "BEA, lịch FRED",
         "Mỗi quý ba lần ước tính (sơ bộ, lần hai, lần ba); lịch chỉ hiện lần chưa có số", "08:30", "America/New_York"),
    # chỉ có lịch, chưa lưu số: cột Thực tế để trống, không tự tạo
    Item("us_retail", "Doanh số bán lẻ Mỹ", "world", None, None, "M", "fred", "Census, lịch FRED",
         "Trang chưa lưu số liệu của báo cáo này", "08:30", "America/New_York"),
    Item("us_ppi", "Chỉ số giá sản xuất Mỹ (PPI)", "world", None, None, "M", "fred", "BLS, lịch FRED",
         "Trang chưa lưu số liệu của báo cáo này", "08:30", "America/New_York"),
]}
# Cơ quan công bố, ý nghĩa và thị trường liên quan của dòng lịch (ngăn chi tiết ở trang Thế giới)
ABOUT = {
    "fomc": ("Ủy ban Thị trường Mở Liên bang (Fed)", "Quyết định biên lãi suất quỹ liên bang mục tiêu; cuộc họp có SEP kèm "
             "dự phóng lãi suất, tăng trưởng, lạm phát của các thành viên.", "Lợi suất TP Mỹ, USD, vàng, chứng khoán toàn cầu"),
    "us_cpi_yoy": ("Cục Thống kê Lao động Mỹ (BLS)", "Giá hàng hóa, dịch vụ tiêu dùng; là đầu vào chính để thị trường đoán "
                   "hướng lãi suất của Fed.", "Lợi suất TP Mỹ, USD, chứng khoán"),
    "us_unrate": ("Cục Thống kê Lao động Mỹ (BLS)", "Số việc làm phi nông nghiệp tăng thêm và tỷ lệ thất nghiệp: sức khỏe thị "
                  "trường lao động Mỹ.", "USD, lợi suất TP Mỹ, chứng khoán"),
    "us_pce": ("Cục Phân tích Kinh tế Mỹ (BEA)", "Chi tiêu tiêu dùng và chỉ số giá PCE; PCE lõi là thước đo lạm phát mục tiêu "
               "2% của Fed.", "Lợi suất TP Mỹ, USD"),
    "us_gdp": ("Cục Phân tích Kinh tế Mỹ (BEA)", "Tăng trưởng kinh tế Mỹ so quý trước, năm hóa.", "USD, chứng khoán, giá hàng hóa"),
    "us_retail": ("Cục Điều tra Dân số Mỹ (Census)", "Doanh số bán lẻ và dịch vụ ăn uống: sức chi tiêu của người tiêu dùng Mỹ.",
                  "USD, lợi suất TP Mỹ, chứng khoán"),
    "us_ppi": ("Cục Thống kê Lao động Mỹ (BLS)", "Giá bán của nhà sản xuất: áp lực chi phí có thể truyền sang giá tiêu dùng.",
               "Lợi suất TP Mỹ, USD"),
}


def _iso(d: date) -> str:
    return d.isoformat()


def next_period(period: str, freq: str) -> str:
    """Ngày cuối kỳ của kỳ sau `period` (ngày cuối tháng hoặc quý)."""
    months = 3 if freq == "Q" else 1
    y, m = int(period[:4]), int(period[5:7]) + months
    y, m = y + (m - 1) // 12, (m - 1) % 12 + 1
    return period_end(y, m)


def nso_release_day(period: str) -> str:
    """Ngày 06 của tháng sau kỳ `period` (ngày cuối tháng hoặc quý): Cục Thống kê họp báo quanh ngày này (từ 2023)."""
    d = date.fromisoformat(period) + timedelta(days=1)
    return _iso(d.replace(day=6))


def rule_release_day(item: Item, period: str) -> str:
    return nso_release_day(period) if item.rule == "nso" else pmi_release_day(period[:7])


def release_period(release_date: str, freq: str = "M") -> str:
    """Kỳ của một lần phát hành FRED: theo tháng (CPI, việc làm, PCE) là tháng trước tháng phát hành; theo quý (GDP) là
    quý gần nhất kết thúc trước ngày phát hành ít nhất 25 ngày (ước tính sơ bộ cuối tháng đầu quý sau).

    >>> release_period("2026-12-10"), release_period("2027-01-28", "Q"), release_period("2027-03-25", "Q"), release_period("2027-04-29", "Q")
    ('2026-11-30', '2026-12-31', '2026-12-31', '2027-03-31')
    """
    if freq == "Q":
        d = date.fromisoformat(release_date) - timedelta(days=25)
        q = (d.month - 1) // 3 * 3      # tháng cuối của quý đã kết thúc gần nhất
        return period_end(d.year, q) if q else period_end(d.year - 1, 12)
    d = date.fromisoformat(release_date).replace(day=1) - timedelta(days=1)
    return _iso(d)


WEEKDAY = ("thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ nhật")


@lru_cache(maxsize=1)
def _holidays() -> frozenset[date]:
    from wyckoff.paper.calendar import load_holidays
    try:
        return load_holidays()
    except OSError:
        return frozenset()


def off_day(when: str) -> str | None:
    """Tên ngày nghỉ khi `when` rơi vào cuối tuần hoặc ngày nghỉ lễ (`config/holidays.yaml`), để lịch ước tính ghi rõ
    ngày có thể lệch; None khi là ngày làm việc.

    >>> off_day("2026-12-06"), off_day("2026-12-07")
    ('Chủ nhật', None)
    """
    d = date.fromisoformat(when)
    if d.weekday() >= 5:
        return WEEKDAY[d.weekday()]
    return "ngày nghỉ lễ" if d in _holidays() else None


def _entry(item: Item, when: str, period: str | None, *, estimated: bool, note: str | None = None,
           **extra: Any) -> dict[str, Any]:
    note = item.note if note is None else note
    off = off_day(when) if estimated else None
    if off:
        note += f"; ngày ước tính rơi vào {off}, nguồn có thể công bố sớm hoặc muộn hơn"
    timing = release_time(item, when)
    return {"item": item.key, "name": item.name, "card": item.card, "date": when, "period": period,
            "freq": item.freq, "estimated": estimated, "source": item.source, "note": note, "off_day": off,
            **timing, **about(item.key), **extra}


def about(key: str) -> dict[str, str]:
    """Cơ quan công bố, ý nghĩa, thị trường liên quan (`ABOUT`); rỗng với dòng lịch Việt Nam."""
    if key not in ABOUT:
        return {}
    agency, meaning, markets = ABOUT[key]
    return {"agency": agency, "meaning": meaning, "markets": markets, "country": "Mỹ"}


def release_time(item: Item, when: str) -> dict[str, Any]:
    """Giờ công bố đổi sang giờ Việt Nam (zoneinfo, đúng DST): {at_local, local_date, local_time, origin_time, origin_tz}.
    Dòng chỉ biết ngày thì rỗng.

    >>> release_time(ITEMS["us_cpi_yoy"], "2027-01-13")["local_time"], release_time(ITEMS["us_cpi_yoy"], "2027-07-14")["local_time"]
    ('20:30', '19:30')
    >>> release_time(ITEMS["fomc"], "2027-01-27")["local_date"]
    '2027-01-28'
    """
    if not item.time or not item.tz:
        return {}
    hh, mm = (int(x) for x in item.time.split(":"))
    at = datetime.combine(date.fromisoformat(when), time(hh, mm), ZoneInfo(item.tz)).astimezone(VN_TZ)
    return {"at_local": at.isoformat(), "local_date": at.date().isoformat(), "local_time": at.strftime("%H:%M"),
            "origin_time": item.time, "origin_tz": TZ_LABEL.get(item.tz, item.tz)}


def _fomc(day: str, lo: str, hi: str) -> tuple[list[dict], list[dict]]:
    item = ITEMS["fomc"]
    upcoming, recent = [], []
    for i, (when, sep) in enumerate(FOMC_MEETINGS):
        if not lo <= when <= hi:
            continue
        # Fed: ngày họp là tạm định tới khi cuộc họp liền trước xác nhận
        tentative = i > 0 and FOMC_MEETINGS[i - 1][0] > day
        note = item.note + (", kèm dự phóng kinh tế (SEP)" if sep else "")
        if tentative:
            note += "; ngày tạm định tới cuộc họp trước"
        if when >= day:
            upcoming.append(_entry(item, when, None, estimated=tentative, note=note))
        else:
            recent.append(_entry(item, when, None, estimated=False, note=note, status="held"))
    return upcoming, recent


def calendar(store: MacroStore, region: str, day: str, *, ahead: int = AHEAD, back: int = BACK) -> dict[str, Any]:
    """Lịch công bố của `region` tại ngày `day`: {upcoming, recent, ahead, back}.

    `upcoming` tăng dần theo ngày, mỗi dòng có `days` (số ngày từ `day`); `recent` mới nhất trước, `status` là
    published (kèm value, unit, change, change_kind, prev như thẻ chỉ số), missing (quá ngày ước tính chưa có số) hoặc
    held (họp FOMC đã diễn ra). `period` là ngày cuối kỳ, None với họp FOMC; `estimated` khi ngày là ước tính.
    """
    d = date.fromisoformat(day)
    lo, hi = _iso(d - timedelta(days=back)), _iso(d + timedelta(days=ahead))
    upcoming: list[dict] = []
    recent: list[dict] = []
    fred = {}
    for row in store.calendar_rows(day, lo, hi):
        fred.setdefault(row["item"], []).append(row["release_date"])

    for item in (i for i in ITEMS.values() if i.region == region):
        c = card(store, item.card, day) if item.card else None
        latest = c["latest"] if c else None

        # vừa công bố: kỳ mới nhất có ngày công bố trong khoảng (lãi suất điều hành: kỳ là ngày áp dụng). Lịch FRED có
        # ngày phát hành chính thức của kỳ đó thì dùng ngày chính thức (ngày lưu là ngày đồng bộ lấy về)
        official = next((w for w in fred.get(item.key, []) if latest and w <= day
                         and release_period(w, item.freq) == latest["period"]), None) if item.rule == "fred" else None
        if latest and official and lo <= official:
            recent.append(_entry(item, official, latest["period"], estimated=False,
                                 status="published", value=latest["value"], unit=c["unit"], change=c["change"],
                                 change_kind=c["change_kind"], prev=c["prev"]))
        elif latest and lo <= latest["published"] <= day and item.rule != "fomc":
            recent.append(_entry(item, latest["published"], latest["period"], estimated=latest["published_est"],
                                 status="published", value=latest["value"], unit=c["unit"], change=c["change"],
                                 change_kind=c["change_kind"], prev=c["prev"]))

        # kỳ liền sau kỳ mới nhất: kèm số kỳ mới nhất (cột "Kỳ trước" của bảng lịch); kỳ xa hơn thì kỳ trước của nó chưa
        # công bố nên không kèm. Không có số dự báo
        nxt = next_period(latest["period"], item.freq) if latest and item.freq != "E" else None
        known = {"previous": {"period": latest["period"], "value": latest["value"]}, "unit": c["unit"],
                 "change_kind": c["change_kind"]} if latest and item.freq != "E" else {}
        n_up, n_rec = len(upcoming), len(recent)

        if item.rule == "fomc":
            up, past = _fomc(day, lo, hi)
            upcoming += up
            recent += past
        elif item.rule == "fred":
            last = latest["period"] if latest else ""
            for when in fred.get(item.key, []):
                period = release_period(when, item.freq)
                if period <= last:
                    continue
                if when >= day:
                    upcoming.append(_entry(item, when, period, estimated=False))
                elif not item.card:
                    recent.append(_entry(item, when, period, estimated=False, status="released"))
                else:
                    # đã qua ngày phát hành mà kho chưa có kỳ đó (FRED chưa cập nhật, đồng bộ lỗi)
                    recent.append(_entry(item, when, period, estimated=False, status="missing"))
        elif item.rule in ("nso", "pmi"):
            base = store.latest(item.base, day)
            if base is None:
                continue
            period = next_period(base[0], item.freq)
            while (when := rule_release_day(item, period)) <= hi:
                if when >= day:
                    upcoming.append(_entry(item, when, period, estimated=True))
                elif when >= lo:
                    # quá ngày ước tính mà chưa có số (Cục Thống kê dời họp báo, nguồn chưa đồng bộ)
                    recent.append(_entry(item, when, period, estimated=True, status="missing"))
                period = next_period(period, item.freq)
        for e in upcoming[n_up:] + [e for e in recent[n_rec:] if e.get("status") == "missing"]:
            if e["period"] == nxt:
                e.update(known)

    for e in upcoming:
        # số ngày theo ngày Việt Nam của mốc công bố (FOMC 14:00 New York là 02:00 hôm sau giờ Việt Nam), cùng mốc với
        # đồng hồ đếm ngược; dòng chỉ biết ngày thì theo ngày đó
        e["days"] = (date.fromisoformat(e.get("local_date") or e["date"]) - d).days     # 0: hôm nay

    def order(e: dict) -> tuple:
        return e["date"], e["item"]
    return {"upcoming": sorted(upcoming, key=order), "recent": sorted(recent, key=order, reverse=True),
            "ahead": ahead, "back": back}


# Chỉ số chịu ảnh hưởng khi một dòng lịch quá ngày mà chưa có số (xuất nhập khẩu: cả hai chuỗi và cán cân)
LATE_CARDS = {"vn_trade": ("vn_trade_balance", "vn_exports", "vn_imports")}


def mark_late(cards: list[dict], cal: dict[str, Any]) -> None:
    """Gắn `late` ({date, period}: ngày công bố dự kiến đã qua, kỳ chưa có số) vào thẻ có kỳ quá hạn trong phần vừa công
    bố của lịch; thẻ khác `late` là None. Giao diện báo "chậm cập nhật" thay vì để số cũ như số mới."""
    late: dict[str, dict] = {}
    for e in cal["recent"]:
        if e.get("status") != "missing":
            continue
        for key in LATE_CARDS.get(e["item"], (e["card"],)):
            if key and key not in late:
                late[key] = {"date": e["date"], "period": e["period"], "estimated": e["estimated"]}
    for c in cards:
        c["late"] = late.get(c["key"])


def known_items() -> set[str]:
    """Mã dòng lịch FRED lưu được trong `macro_calendar`."""
    return set(FRED_RELEASES.values())

