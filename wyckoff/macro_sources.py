"""Lấy và tách số liệu vĩ mô từ từng nguồn (roadmap #83, docs/macro.md#kiểm-tra-nguồn).

Hàm `parse_*` chỉ tách số từ nội dung đã tải (có test, không gọi mạng). Hàm `fetch_*` gọi mạng và trả danh sách
`Observation`; chỉ script (`scripts/sync_macro.py`, `scripts/check_macro.py`) gọi, server không gọi nguồn ngoài.

File Excel của Cục Thống kê đổi bố cục theo kỳ, nên bộ tách tìm theo chữ ở tiêu đề hàng và cột, không theo vị trí
ô, và báo `ValueError` khi không thấy thay vì đoán.
"""
from __future__ import annotations

import csv
import html
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import logging
from datetime import date, datetime, timedelta
from typing import Any, Callable

from wyckoff.macro import SERIES, Observation, period_end, quarter_end

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) wyckoff-macro"
TIMEOUT = 40
# lỗi mạng tạm thời (timeout, DNS chập chờn, 5xx): thử lại, đợi 3 rồi 8 giây; 4xx, 429 không thử lại
RETRY_WAITS = (3.0, 8.0)

SBV_RATE_URL = "https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1"
# Lãi suất NHNN quy định và lãi suất liên ngân hàng (sbv.gov.vn/lãi-suất1); trang chỉ có ngày gần nhất
SBV_POLICY_URL = "https://sbv.gov.vn/l%C3%A3i-su%E1%BA%A5t1"

# Các lần đổi lãi suất điều hành từ 2014, theo quyết định của Thống đốc NHNN (văn bản pháp luật, đối chiếu ít nhất hai
# nguồn ngày 20/11/2026, docs/macro.md#lịch-sử-lãi-suất-tái-cấp-vốn-20112026). Trang lãi suất NHNN chỉ hiện mức đang
# áp dụng nên lịch sử nhập tay; quyết định mới thì `fetch_sbv` tự lấy, không cần thêm dòng.
# (ngày áp dụng, ngày ký, quyết định, tái cấp vốn %, tái chiết khấu %)
SBV_POLICY_DECISIONS: tuple[tuple[str, str, str, float, float], ...] = (
    ("2014-03-18", "2014-03-17", "496/QĐ-NHNN", 6.5, 4.5),
    ("2017-07-10", "2017-07-07", "1424/QĐ-NHNN", 6.25, 4.25),
    ("2019-09-16", "2019-09-12", "1870/QĐ-NHNN", 6.0, 4.0),
    ("2020-03-17", "2020-03-16", "418/QĐ-NHNN", 5.0, 3.5),
    ("2020-05-13", "2020-05-12", "918/QĐ-NHNN", 4.5, 3.0),
    ("2020-10-01", "2020-09-30", "1728/QĐ-NHNN", 4.0, 2.5),
    ("2022-09-23", "2022-09-22", "1606/QĐ-NHNN", 5.0, 3.5),
    ("2022-10-25", "2022-10-24", "1809/QĐ-NHNN", 6.0, 4.5),
    ("2023-03-15", "2023-03-14", "313/QĐ-NHNN", 6.0, 3.5),
    ("2023-04-03", "2023-03-31", "574/QĐ-NHNN", 5.5, 3.5),
    ("2023-05-25", "2023-05-23", "950/QĐ-NHNN", 5.0, 3.5),
    ("2023-06-19", "2023-06-16", "1123/QĐ-NHNN", 4.5, 3.0),
)
# PMI sản xuất Việt Nam của S&P Global (dữ liệu có bản quyền, cần văn bản đồng ý trước giai đoạn 3, docs/macro.md#pmi).
# Trang `pmi.spglobal.com` chặn truy cập tự động (CloudFront 403), nên số nhập tay: lịch sử ở đây, đối chiếu ít nhất hai
# bài đưa tin bản tin S&P Global ngày 20/11/2026; tháng mới nhập bằng `sync_macro.py --manual vn_pmi YYYY-MM số`.
# (tháng, PMI)
PMI_HISTORY: tuple[tuple[str, float], ...] = (
    ("2024-11", 50.8), ("2024-12", 49.8), ("2025-01", 48.9), ("2025-02", 49.2), ("2025-03", 50.5),
    ("2025-04", 45.6), ("2025-05", 49.8), ("2025-06", 48.9), ("2025-07", 52.4), ("2025-08", 50.4),
    ("2025-09", 50.4), ("2025-10", 54.5), ("2025-11", 53.8), ("2025-12", 53.0), ("2026-01", 52.5),
    ("2026-02", 54.3), ("2026-03", 51.2), ("2026-04", 50.5), ("2026-05", 52.8), ("2026-06", 51.8),
    ("2026-07", 52.9), ("2026-08", 53.3), ("2026-09", 51.9), ("2026-10", 52.3),
    # T11/2026 (S&P Global công bố 01/12/2026): 52,1, đối chiếu VCCI và VOV ngày 18/12/2026. S&P công bố một chữ số
    # thập phân; số 52,00 từng hiện ở giao diện là bản nhập tay khác, cần soát ở database production.
    ("2026-11", 52.1),
)
# GDP so cùng kỳ theo quý của Cục Thống kê (dữ liệu nhà nước). Trang danh sách báo cáo chỉ giữ vài bài gần nhất và
# không có API (IMF QNEA không có số của Việt Nam, PX-Web không có tài khoản quốc gia), nên lịch sử nhập tay, đối chiếu
# trang nso.gov.vn và ít nhất một báo ngày 21/11/2026 (docs/macro.md#gdp-theo-quý). Mỗi năm lấy bốn quý trong báo cáo
# quý IV và cả năm (số các quý I–III ở đây đã được tính lại so với lần công bố đầu), kèm số cả năm của cùng báo cáo
# (cột năm của thẻ GDP); ngày công bố là ngày họp báo của báo cáo đó; năm đang chạy lấy báo cáo mới nhất, chưa có số
# cả năm. Quý mới: `sync_macro.py --manual vn_gdp_yoy YYYY-MM số`.
# (ngày công bố, % cả năm hoặc None, ((quý, % so cùng kỳ), ...))
GDP_HISTORY: tuple[tuple[str, float | None, tuple[tuple[str, float], ...]], ...] = (
    ("2016-12-28", 6.21, (("2016-Q1", 5.48), ("2016-Q2", 5.78), ("2016-Q3", 6.56), ("2016-Q4", 6.68))),
    ("2017-12-27", 6.81, (("2017-Q1", 5.15), ("2017-Q2", 6.28), ("2017-Q3", 7.46), ("2017-Q4", 7.65))),
    ("2018-12-27", 7.08, (("2018-Q1", 7.45), ("2018-Q2", 6.73), ("2018-Q3", 6.88), ("2018-Q4", 7.31))),
    ("2019-12-27", 7.02, (("2019-Q1", 6.82), ("2019-Q2", 6.73), ("2019-Q3", 7.48), ("2019-Q4", 6.97))),
    ("2020-12-27", 2.91, (("2020-Q1", 3.68), ("2020-Q2", 0.39), ("2020-Q3", 2.69), ("2020-Q4", 4.48))),
    ("2021-12-29", 2.58, (("2021-Q1", 4.72), ("2021-Q2", 6.73), ("2021-Q3", -6.02), ("2021-Q4", 5.22))),
    ("2022-12-29", 8.02, (("2022-Q1", 5.05), ("2022-Q2", 7.83), ("2022-Q3", 13.71), ("2022-Q4", 5.92))),
    ("2023-12-29", 5.05, (("2023-Q1", 3.41), ("2023-Q2", 4.25), ("2023-Q3", 5.47), ("2023-Q4", 6.72))),
    ("2025-01-06", 7.09, (("2024-Q1", 5.98), ("2024-Q2", 7.25), ("2024-Q3", 7.43), ("2024-Q4", 7.55))),
    ("2026-01-05", 8.02, (("2025-Q1", 7.05), ("2025-Q2", 8.16), ("2025-Q3", 8.25), ("2025-Q4", 8.46))),
    ("2026-10-03", None, (("2026-Q1", 8.15), ("2026-Q2", 8.81), ("2026-Q3", 9.95))),
)
# Chuỗi nhập tay được: mã -> nguồn
MANUAL_SERIES = {"vn_pmi": "spglobal", "vn_gdp_yoy": "nso", "vn_deposit_12m": "banks"}

# Kỳ sai đã lưu từ trang NHNN trước khi sửa ngày áp dụng (trang ghi 1123/QĐ-NHNN ký 16/06/2023 áp dụng từ 19/03/2023):
# `sync_macro.py` xóa khi chạy nguồn `qd`.
SBV_WRONG_PERIODS = (("vn_refi_rate", "2023-03-19"), ("vn_rediscount_rate", "2023-03-19"))
VCB_URL = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
NSO = "https://www.nso.gov.vn"
NSO_CPI_LIST = f"{NSO}/cpi-vi/"
NSO_REPORTS = f"{NSO}/bao-cao-tinh-hinh-kinh-te-xa-hoi-hang-thang/"
# Sitemap WordPress của nso.gov.vn: có mọi bài, kể cả báo cáo quý không hiện trên trang danh sách (báo cáo quý III/2026
# nằm ở mục tin-tuc-thong-ke), docs/macro.md#báo-cáo-quý
NSO_SITEMAP = f"{NSO}/wp-sitemap.xml"
NSO_REPORT_URL = r"https://www\.nso\.gov\.vn/[a-z0-9-]+/(20\d\d)/(\d\d)/bao-cao-tinh-hinh-kinh-te-xa-hoi-[a-z0-9-]+/"
IMF = "https://api.imf.org/external/sdmx/2.1/data"
IMF_KEYS = {
    "cpi_index": "IMF.STA,CPI/VNM.CPI._T.IX.M",
    "vn_usd_avg": "IMF.STA,ER/VNM.XDC_USD.PA_RT.M",
    # tỷ giá chính thức cuối tháng = tỷ giá trung tâm NHNN (cuối 2024: 24.335), docs/macro.md#tỷ-giá-trung-tâm
    "vn_central_rate": "IMF.STA,ER/VNM.XDC_USD.EOP_RT.M",
    "vn_exports": "IMF.STA,ITG/VNM.XG.FOB_USD.M",
    "vn_imports": "IMF.STA,ITG/VNM.MG.CIF_USD.M",
}
# NHNN công bố tỷ giá trung tâm từ 04/01/2016; trước đó tỷ giá chính thức là tỷ giá bình quân liên ngân hàng
CENTRAL_RATE_FROM = "2016-01"
WB_GDP_URL = "https://api.worldbank.org/v2/country/VN/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=5"
WB_HISTORY = "https://api.worldbank.org/v2/country/VN/indicator/{indicator}?format=json&per_page=100&date={start}:{end}"
# chỉ tiêu World Bank -> (chuỗi, hệ số đổi đơn vị)
WB_SERIES = {"NY.GDP.MKTP.KD.ZG": ("vn_gdp_annual", 1.0), "NY.GDP.MKTP.CD": ("vn_gdp_usd", 1e-9)}
FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
FRED_KEY_ENV = "WYCKOFF_FRED_API_KEY"
# Chỉ thêm chuỗi mà ghi chú (`notes`) trên FRED không có chữ "Copyright" (docs/macro.md#bản-quyền)
# và chưa lấy được từ nguồn gốc: giá dầu (EIA), PCE lõi và GDP Mỹ (BEA) cần khóa riêng; CPI, việc làm (BLS) tạm lấy
# qua FRED vì BLS chặn VM Azure (docs/macro.md#bls-chặn-vm)
FRED_SERIES = {"DCOILBRENTEU": "brent", "DCOILWTICO": "wti", "PCEPILFE": "us_core_pce_index",
               "A191RL1Q225SBEA": "us_gdp_qoq", "CPIAUCSL": "us_cpi_index", "CPILFESL": "us_core_cpi_index",
               "UNRATE": "us_unrate", "PAYEMS": "us_payrolls"}
# FRED ghi ngày đầu kỳ, kho lưu ngày cuối kỳ (tháng, quý)
FRED_MONTHLY = {"us_core_pce_index", "us_cpi_index", "us_core_cpi_index", "us_unrate", "us_payrolls"}
FRED_QUARTERLY = {"us_gdp_qoq"}
# Nguồn gốc số liệu Mỹ, không cần khóa (docs/macro.md#nguồn-gốc-số-liệu-mỹ). Không dùng gói CSV của Data Download
# Program: Fed gỡ ngày 31/03/2027.
TREASURY_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all"
                "?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv")
TREASURY_SERIES = {"3 Mo": "us_3m", "2 Yr": "us_2y", "10 Yr": "us_10y"}   # cột của file -> chuỗi
NYFED_URL = "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate={start}&endDate={end}"
H10_URL = "https://www.federalreserve.gov/releases/h10/{page}"
H10_SERIES = {"hist/dat00_eu.htm": "eur_usd", "hist/dat00_ch.htm": "usd_cny", "hist/dat00_ja.htm": "usd_jpy",
              "summary/jrxwtfb_nb.htm": "usd_broad"}
# BLS: chưa dùng khi đồng bộ, VM Azure bị chặn 403; chạy tay trên máy khác bằng `--source bls` (docs/macro.md#bls-chặn-vm)
BLS_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/"
BLS_SERIES = {"CUSR0000SA0": "us_cpi_index", "CUSR0000SA0L1E": "us_core_cpi_index", "LNS14000000": "us_unrate",
              "CES0000000001": "us_payrolls"}
BLS_YEARS = 10      # API v1 không khóa: tối đa 10 năm một lượt, 25 lượt một ngày
# chuỗi -> (cơ quan công bố, mã ở nguồn) cho bảng Nguồn dữ liệu của trang Thế giới
ORIGIN_IDS = {**{k: ("treasury", f"Par yield {c}") for c, k in TREASURY_SERIES.items()}, "us_fed_rate": ("nyfed", "EFFR"),
              "eur_usd": ("fed", "H.10 EUR"), "usd_cny": ("fed", "H.10 CNY"), "usd_jpy": ("fed", "H.10 JPY"),
              "usd_broad": ("fed", "H.10 Broad"),
              **{k: ("fred", c) for c, k in FRED_SERIES.items()}}
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4}

Fetch = Callable[[str, str], bytes]
Post = Callable[[str, dict], bytes]

logger = logging.getLogger(__name__)


def transient(exc: Exception) -> bool:
    """Lỗi đáng thử lại: HTTP 5xx, hết thời gian, không phân giải được tên miền, ngắt kết nối. HTTP 4xx là lỗi thật."""
    if isinstance(exc, urllib.error.HTTPError):
        return exc.code >= 500
    return isinstance(exc, (urllib.error.URLError, TimeoutError, ConnectionError))


def http_post(url: str, body: dict) -> bytes:
    """POST thân JSON, thử lại như `http_get` (BLS nhận danh sách chuỗi và khoảng năm qua POST)."""
    return _open(urllib.request.Request(url, data=json.dumps(body).encode(),
                                        headers={"User-Agent": USER_AGENT, "Content-Type": "application/json"}))


def http_get(url: str, accept: str = "*/*") -> bytes:
    return _open(urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept}))


def _open(req: urllib.request.Request) -> bytes:
    for wait in (*RETRY_WAITS, None):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:  # noqa: S310 - chỉ URL cố định của module
                return resp.read()
        except Exception as exc:  # noqa: BLE001 - chỉ bắt để quyết định thử lại, lỗi cuối vẫn ném ra
            if wait is None or not transient(exc):
                raise
            time.sleep(wait)
    raise AssertionError("không tới được")   # vòng lặp luôn return hoặc raise


# ---------- tách số liệu ----------

def vn_number(text: str) -> float:
    """`25.659` -> 25659; `26.891,00` -> 26891.0; `5,09` -> 5.09."""
    return float(text.strip().replace(".", "").replace(",", "."))


def html_text(page: str) -> str:
    page = re.sub(r"<script.*?</script>|<style.*?</style>", " ", page, flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page))).strip()


def links(page: str, pattern: str) -> list[str]:
    """Các link khớp `pattern`, theo thứ tự xuất hiện, không trùng."""
    seen: list[str] = []
    for href in re.findall(r'href="([^"]+)"', page):
        if re.search(pattern, href) and href not in seen:
            seen.append(href)
    return seen


def parse_sbv_central_rate(page: str) -> tuple[str, float]:
    """(ngày áp dụng YYYY-MM-DD, tỷ giá trung tâm USD/VND) từ trang tỷ giá của NHNN."""
    text = html_text(page)
    rate = re.search(r"1 Đô la Mỹ\s*=\s*([\d.]+)\s*VND", text)
    day = re.search(r"áp dụng cho ngày (\d{2})/(\d{2})/(\d{4})", text)
    if not rate or not day:
        raise ValueError("không thấy tỷ giá trung tâm trong trang")
    return f"{day[3]}-{day[2]}-{day[1]}", vn_number(rate[1])


def _vn_date(text: str) -> str:
    d, m, y = text.split("/")
    return f"{y}-{m}-{d}"


def parse_sbv_policy_rates(page: str) -> dict[str, tuple[float, str, str]]:
    """Lãi suất NHNN quy định: {tên: (giá trị %/năm, ngày quyết định, ngày áp dụng)}, ngày dạng YYYY-MM-DD.

    Mỗi dòng có dạng `Lãi suất tái cấp vốn 4,500% 1123/QĐ-NHNN ngày 16/06/2023 19/03/2023`.
    """
    rows = re.findall(r"Lãi suất (tái cấp vốn|tái chiết khấu)\s+([\d,]+)\s*%\s+\S+\s+ngày (\d{2}/\d{2}/\d{4})\s+"
                      r"(\d{2}/\d{2}/\d{4})", html_text(page))
    if not any(name == "tái cấp vốn" for name, *_ in rows):
        raise ValueError("không thấy lãi suất tái cấp vốn trong trang")
    return {name: (vn_number(value), _vn_date(decided), _vn_date(applied)) for name, value, decided, applied in rows}


def parse_sbv_interbank(page: str) -> tuple[str, dict[str, tuple[float, float]]]:
    """(ngày áp dụng, {kỳ hạn: (lãi suất bình quân %/năm, doanh số tỷ đồng)}) của thị trường liên ngân hàng."""
    text = html_text(page)
    day = re.search(r"Ngày áp dụng: (\d{2}/\d{2}/\d{4}) Thời hạn Lãi suất BQ liên Ngân hàng", text)
    if not day:
        raise ValueError("không thấy bảng lãi suất liên ngân hàng trong trang")
    table = text[day.end():].split("Ghi chú", 1)[0]
    tenors = {t: (vn_number(r), vn_number(v)) for t, r, v in
              re.findall(r"(Qua đêm|\d+ Tuần|\d+ Tháng) ([\d,]+) ([\d.,]+)", table)}
    if "Qua đêm" not in tenors:
        raise ValueError("không thấy kỳ hạn qua đêm")
    return _vn_date(day[1]), tenors


def parse_vcb_usd(xml: str) -> tuple[str, float, float]:
    """(thời điểm như nguồn ghi, giá mua chuyển khoản, giá bán) của USD từ XML Vietcombank."""
    stamp = re.search(r"<DateTime>([^<]+)</DateTime>", xml)
    usd = re.search(r'CurrencyCode="USD"[^>]*Transfer="([\d.,]+)"[^>]*Sell="([\d.,]+)"', xml)
    if not stamp or not usd:
        raise ValueError("không thấy USD trong XML")
    return stamp[1].strip(), float(usd[1].replace(",", "")), float(usd[2].replace(",", ""))


def _cells(rows: list[list[Any]]) -> list[list[str]]:
    return [[re.sub(r"\s+", " ", "" if c is None else str(c)).strip() for c in row] for row in rows]


def column_headers(rows: list[list[Any]], first_data_label: str) -> tuple[list[str], int]:
    """Ghép chữ tiêu đề của từng cột (các hàng trước hàng dữ liệu đầu tiên), điền ngang ô gộp; trả kèm chỉ số hàng đó.

    Ô gộp trong Excel chỉ có chữ ở ô đầu, nên chữ được kéo sang phải tới ô có chữ tiếp theo trong cùng hàng.
    """
    cells = _cells(rows)
    data_row = next((i for i, r in enumerate(cells) if r and r[0].upper().startswith(first_data_label.upper())), None)
    if data_row is None:
        raise ValueError(f"không thấy hàng {first_data_label!r}")
    width = max(len(r) for r in cells[:data_row + 1])
    headers = [""] * width
    for row in cells[:data_row]:
        carry = ""
        for j in range(width):
            text = row[j] if j < len(row) else ""
            if text:
                carry = text
            elif j == 0:
                carry = ""
            if j > 0 and carry:
                headers[j] = f"{headers[j]} {carry}".strip()
    return headers, data_row


def _number(row: list[str], col: int) -> float:
    try:
        return float(row[col])
    except (IndexError, ValueError) as exc:
        raise ValueError(f"ô cột {col} không phải số") from exc


VN_MONTH_WORDS = {"một": 1, "hai": 2, "ba": 3, "tư": 4, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9,
                  "mười": 10, "mười một": 11, "mười hai": 12}


def parse_nso_cpi_text(page: str, article: str) -> tuple[str, float]:
    """(kỳ YYYY-MM, CPI so cùng kỳ %) từ câu mở đầu của bài công bố CPI, khi file Excel kèm bài bị gỡ.

    Câu có dạng "Chỉ số giá tiêu dùng (CPI) tháng Mười Một giảm 1,41% so với tháng trước; ... và tăng 3,14% so với cùng
    kỳ năm trước". Năm lấy từ tiêu đề "... năm 2026"; tháng trong câu phải là tháng liền trước tháng đăng bài (CPI tháng M
    công bố đầu tháng M+1), lệch thì báo lỗi thay vì ghi sai kỳ.

    >>> parse_nso_cpi_text("CPI tháng Mười Một năm 2026. Chỉ số giá tiêu dùng (CPI) tháng Mười Một giảm 1,41% so với tháng trước; tăng 3,14% so với cùng kỳ năm trước.", "https://www.nso.gov.vn/a/2026/12/b/")
    ('2026-11', 3.14)
    """
    text = html_text(page)
    m = re.search(r"Chỉ số giá tiêu dùng \(CPI\) tháng ([A-Za-zÀ-ỹ ]+?) (?:tăng|giảm)[^.]*?"
                  r"(tăng|giảm) ([\d,]+)% so với cùng kỳ năm trước", text)
    published = article_month(article)
    year = re.search(r"năm (20\d\d)", text)
    if not m or not published or not year:
        raise ValueError(f"không thấy câu CPI so cùng kỳ trong bài: {article}")
    month = VN_MONTH_WORDS.get(m[1].strip().lower())
    pub_y, pub_m = int(published[:4]), int(published[5:7])
    expect = (pub_y, pub_m - 1) if pub_m > 1 else (pub_y - 1, 12)
    if month is None or (int(year[1]), month) != expect:
        raise ValueError(f"tháng CPI trong bài không khớp tháng đăng: {article}")
    value = vn_number(m[3]) * (1 if m[2] == "tăng" else -1)
    return f"{expect[0]}-{expect[1]:02d}", value


TRADE_TEXT_TOLERANCE = 0.02   # tỷ USD: các số trong bài làm tròn 2 chữ số, xuất khẩu − nhập khẩu lệch cán cân tối đa 0,02


def parse_nso_trade_text(page: str, article: str) -> tuple[int, int, float, float]:
    """(năm, tháng, xuất khẩu, nhập khẩu, đơn vị triệu USD) từ văn bản báo cáo kinh tế xã hội tháng, khi file Excel kèm
    bài bị gỡ (Cục Thống kê trả 404 cho file biểu của báo cáo tháng 11/2026).

    Câu có dạng "Kim ngạch xuất khẩu hàng hóa tháng Mười Một đạt 65,32 tỷ USD" và tương tự cho nhập khẩu. Tháng phải là
    tháng liền trước tháng đăng bài; câu cán cân ("... tháng Mười Một xuất siêu 4,24 tỷ USD", "nhập siêu" là âm) nếu có
    phải khớp xuất khẩu − nhập khẩu trong `TRADE_TEXT_TOLERANCE`, lệch thì báo lỗi thay vì ghi số sai. Số trong bài làm
    tròn tới 0,01 tỷ USD (10 triệu USD), thô hơn file Excel (triệu USD).

    >>> parse_nso_trade_text("Báo cáo tháng Mười Một năm 2026. Kim ngạch xuất khẩu hàng hóa tháng Mười Một đạt 65,32 tỷ USD, tăng 1,0%. Kim ngạch nhập khẩu hàng hóa tháng Mười Một đạt 61,08 tỷ USD. Cán cân thương mại hàng hóa tháng Mười Một xuất siêu 4,24 tỷ USD.", "https://www.nso.gov.vn/a/2026/12/b/")
    (2026, 11, 65320.0, 61080.0)
    """
    text = html_text(page)
    published = article_month(article)
    year = re.search(r"năm (20\d\d)", text)
    if not published or not year:
        raise ValueError(f"không thấy kỳ của báo cáo: {article}")
    pub_y, pub_m = int(published[:4]), int(published[5:7])
    expect = (pub_y, pub_m - 1) if pub_m > 1 else (pub_y - 1, 12)

    def month_of(word: str) -> int | None:
        return VN_MONTH_WORDS.get(word.strip().lower())

    found: dict[str, float] = {}
    for key, word in (("x", "xuất khẩu"), ("m", "nhập khẩu")):
        m = re.search(rf"Kim ngạch {word} hàng hóa tháng ([A-Za-zÀ-ỹ ]+?) (?:ước )?đạt ([\d.,]+) tỷ USD", text)
        if not m or month_of(m[1]) != expect[1]:
            raise ValueError(f"không thấy câu kim ngạch {word} tháng {expect[1]} trong bài: {article}")
        found[key] = vn_number(m[2])
    b = re.search(r"Cán cân thương mại hàng hóa tháng ([A-Za-zÀ-ỹ ]+?) (xuất siêu|nhập siêu) ([\d.,]+) tỷ USD", text)
    if b and month_of(b[1]) == expect[1]:
        balance = vn_number(b[3]) * (1 if b[2] == "xuất siêu" else -1)
        if abs(found["x"] - found["m"] - balance) > TRADE_TEXT_TOLERANCE + 1e-9:
            raise ValueError(f"xuất khẩu − nhập khẩu không khớp cán cân trong bài: {article}")
    return expect[0], expect[1], round(found["x"] * 1000, 2), round(found["m"] * 1000, 2)


def parse_nso_gdp_text(page: str, article: str) -> tuple[int, int, float]:
    """(năm, quý, GDP so cùng kỳ %) từ câu mở đầu báo cáo quý, khi file biểu GDP kèm bài bị gỡ.

    Câu có dạng "Tổng sản phẩm trong nước (GDP) quý III/2026 ước tính tăng 9,95% so với cùng kỳ năm trước". Quý phải
    kết thúc trước tháng đăng bài và cách tối đa 2 tháng (báo cáo quý đăng đầu tháng sau quý), lệch thì báo lỗi.

    >>> parse_nso_gdp_text("Tổng sản phẩm trong nước (GDP) quý III/2026 ước tính tăng 9,95% so với cùng kỳ năm trước.", "https://www.nso.gov.vn/a/2026/10/b/")
    (2026, 3, 9.95)
    """
    text = html_text(page)
    m = re.search(r"Tổng sản phẩm trong nước \(GDP\) quý (IV|I{1,3})/(20\d\d) ước (?:tính )?(tăng|giảm) ([\d,]+)% so với "
                  r"cùng kỳ năm trước", text)
    published = article_month(article)
    if not m or not published:
        raise ValueError(f"không thấy câu GDP quý trong bài: {article}")
    year, quarter = int(m[2]), ROMAN[m[1]]
    months = (int(published[:4]) - year) * 12 + int(published[5:7]) - quarter * 3
    if not 1 <= months <= 2:
        raise ValueError(f"quý GDP trong bài không khớp tháng đăng: {article}")
    return year, quarter, vn_number(m[4]) * (1 if m[3] == "tăng" else -1)


def parse_nso_cpi_table(rows: list[list[Any]]) -> tuple[str, float]:
    """(kỳ YYYY-MM, CPI so cùng kỳ %) từ sheet "Cả nước" của file Excel CPI tháng.

    Tiêu đề có "Tháng M năm Y"; cột tiêu đề "Tháng M năm Y-1" là chỉ số so cùng kỳ (cùng kỳ = 100).
    """
    cells = _cells(rows)
    title = next((m for row in cells[:8] for c in row if (m := re.search(r"Tháng (\d{1,2}) năm (\d{4})", c))), None)
    if not title:
        raise ValueError("không thấy kỳ trong tiêu đề")
    month, year = int(title[1]), int(title[2])
    prev = re.compile(rf"Tháng {month} năm {year - 1}")
    for i, row in enumerate(cells):
        col = next((j for j, c in enumerate(row) if prev.search(c)), None)
        if col is None:
            continue
        for data in cells[i + 1:]:
            if data and data[0].upper().startswith("CHỈ SỐ GIÁ TIÊU DÙNG"):
                return f"{year}-{month:02d}", round(_number(data, col) - 100, 4)
        break
    raise ValueError("không thấy cột so cùng kỳ hoặc hàng CPI")


def parse_nso_trade_sheet(rows: list[list[Any]]) -> tuple[int, int, float]:
    """(năm, tháng, trị giá triệu USD) của tháng báo cáo từ sheet "XK tháng" hoặc "NK tháng" của báo cáo tháng.

    Cột cần: tiêu đề có "Tháng M năm Y" (chữ T hoa, không phải cột lũy kế "10 tháng") và "Trị giá"; hàng "TỔNG TRỊ GIÁ".
    """
    headers, data_row = column_headers(rows, "TỔNG TRỊ GIÁ")
    for j, h in enumerate(headers):
        m = re.search(r"Tháng (\d{1,2}) năm (\d{4})", h)
        if m and h.endswith("Trị giá"):
            return int(m[2]), int(m[1]), _number(_cells(rows)[data_row], j)
    raise ValueError("không thấy cột trị giá của tháng")


def parse_nso_gdp_sheet(rows: list[list[Any]]) -> list[tuple[int, int, float]]:
    """[(năm, quý, GDP so cùng kỳ %)] từ sheet "GDP-SS" của báo cáo quý (khối "So với cùng kỳ năm trước")."""
    headers, data_row = column_headers(rows, "TỔNG SỐ")
    data = _cells(rows)[data_row]
    out = []
    for j, h in enumerate(headers):
        if "cùng kỳ" not in h:
            continue
        m = re.search(r"Quý (IV|I{1,3}) năm (\d{4})", h)
        if m:
            out.append((int(m[2]), ROMAN[m[1]], round(_number(data, j) - 100, 4)))
    if not out:
        raise ValueError("không thấy cột GDP so cùng kỳ theo quý")
    return out


def parse_imf(data: dict) -> list[tuple[str, float]]:
    """[(kỳ IMF như `2026-M09`, giá trị)] tăng dần theo kỳ từ phản hồi SDMX-JSON."""
    body = data.get("data", data)
    series = body["dataSets"][0]["series"]
    if not series:
        raise ValueError("IMF trả chuỗi rỗng")
    obs = next(iter(series.values())).get("observations") or {}
    if not obs:
        raise ValueError("IMF trả chuỗi không có quan sát")
    periods = body["structure"]["dimensions"]["observation"][0]["values"]
    return sorted((periods[int(k)]["id"], float(v[0])) for k, v in obs.items() if v and v[0] is not None)


def imf_month_end(period: str) -> str:
    m = re.fullmatch(r"(\d{4})-M(\d{2})", period)
    if not m:
        raise ValueError(f"kỳ IMF lạ: {period}")
    return period_end(int(m[1]), int(m[2]))


def parse_fred(data: dict) -> list[tuple[str, float]]:
    """[(ngày, giá trị)], bỏ ngày FRED ghi "." (không có số)."""
    return [(r["date"], float(r["value"])) for r in data.get("observations") or [] if r.get("value") not in (None, "", ".")]


def parse_treasury(text: str) -> list[tuple[str, str, float]]:
    """[(chuỗi, ngày, lợi suất %)] từ file CSV một năm của Bộ Tài chính Mỹ; ô trống (ngày không có kỳ hạn đó) bỏ qua."""
    rows = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    missing = {"Date", *TREASURY_SERIES} - set(rows.fieldnames or [])
    if missing:
        raise ValueError(f"file lợi suất của Bộ Tài chính Mỹ thiếu cột {', '.join(sorted(missing))}")
    return [(key, datetime.strptime(r["Date"].strip(), "%m/%d/%Y").date().isoformat(), float(r[col]))
            for r in rows for col, key in TREASURY_SERIES.items() if (r[col] or "").strip() not in ("", "N/A")]


def parse_nyfed_effr(data: dict) -> list[tuple[str, float]]:
    """[(ngày, lãi suất Fed hiệu dụng %)] từ API của Fed New York, tăng dần; ngày chưa có số thì bỏ."""
    return sorted((r["effectiveDate"], float(r["percentRate"])) for r in data["refRates"]
                  if r.get("type") == "EFFR" and r.get("percentRate") is not None)


def parse_h10(page: str) -> list[tuple[str, float]]:
    """[(ngày, giá trị)] từ một trang lịch sử H.10 của Fed (`18-DEC-26`, từ năm 2000); ngày nghỉ ghi ND thì bỏ."""
    out = [(datetime.strptime(d.title(), "%d-%b-%y").date().isoformat(), float(v))
           for d, v in re.findall(r"(?<!\d)(\d{1,2}-[A-Z]{3}-\d{2})\s+(\d+(?:\.\d+)?)(?![\d-])", html_text(page), re.I)]
    if not out:
        raise ValueError("không thấy bảng số trong trang H.10")
    return out


def parse_bls(data: dict) -> list[tuple[str, str, float]]:
    """[(chuỗi, ngày cuối tháng, giá trị)] từ API BLS; bỏ số cả năm (M13) và tháng BLS không công bố (ghi "-")."""
    if data.get("status") != "REQUEST_SUCCEEDED":
        raise ValueError("BLS từ chối: " + ("; ".join(data.get("message") or []) or str(data.get("status"))))
    out = []
    for s in data["Results"]["series"]:
        key = BLS_SERIES[s["seriesID"]]
        if not s.get("data"):
            raise ValueError(f"BLS không trả số cho {s['seriesID']}")
        for r in s["data"]:
            month = int(r["period"][1:])
            if r["period"][0] == "M" and month <= 12 and r["value"].strip() not in ("", "-"):
                out.append((key, period_end(int(r["year"]), month), float(r["value"])))
    return out


def yoy(points: list[tuple[str, float]]) -> list[tuple[str, float]]:
    """% so cùng kỳ từ chuỗi chỉ số theo tháng (kỳ YYYY-MM-DD cuối tháng)."""
    by = {p[:7]: v for p, v in points}
    out = []
    for p, v in points:
        prev = f"{int(p[:4]) - 1}{p[4:7]}"
        if prev in by and by[prev]:
            out.append((p, round((v / by[prev] - 1) * 100, 4)))
    return out


# ---------- lấy từ nguồn ----------

def _xlsx_rows(content: bytes, sheet_pattern: str) -> list[list[Any]]:
    from openpyxl import load_workbook   # chỉ script cần, server không đọc Excel
    book = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    name = next((n for n in book.sheetnames if re.search(sheet_pattern, n, re.I)), None)
    if name is None:
        raise ValueError(f"không thấy sheet {sheet_pattern!r} trong {book.sheetnames}")
    return [list(r) for r in book[name].iter_rows(values_only=True)]


def _first_xlsx(get: Fetch, article: str) -> bytes:
    files = links(get(article, "*/*").decode("utf-8", "replace"), r"\.xlsx?$")
    if not files:
        raise ValueError(f"bài không có file Excel: {article}")
    return get(files[0], "*/*")


class SourceBlocked(RuntimeError):
    """Nguồn trả trang chặn của tường lửa (không phải trang số liệu): lỗi truy cập, không phải nguồn chưa công bố."""


def check_blocked(page: str, source: str) -> str:
    """Báo `SourceBlocked` khi trang là trang từ chối của tường lửa hoặc thử thách chống bot. Không thử vượt.

    >>> check_blocked("<html><title>Request Rejected</title></html>", "NHNN")
    Traceback (most recent call last):
    ...
    wyckoff.macro_sources.SourceBlocked: NHNN từ chối truy cập (tường lửa, Request Rejected); không vượt, cần đồng bộ từ máy được phép
    """
    if "Request Rejected" in page[:2000] or ("TSPD" in page[:4000] and len(page) < 20000):
        kind = "Request Rejected" if "Request Rejected" in page[:2000] else "thử thách JavaScript chống bot"
        raise SourceBlocked(f"{source} từ chối truy cập (tường lửa, {kind}); không vượt, cần đồng bộ từ máy được phép")
    return page


def fetch_sbv(get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Tỷ giá trung tâm, lãi suất tái cấp vốn và liên ngân hàng qua đêm của NHNN (chỉ ngày gần nhất: trang không có
    lịch sử, nên lịch sử liên ngân hàng chỉ tích lũy theo từng lần đồng bộ, không dựng lại được từ nguồn này)."""
    day, value = parse_sbv_central_rate(check_blocked(get(SBV_RATE_URL, "*/*").decode("utf-8", "replace"), "NHNN"))
    out = [Observation("vn_central_rate", day, value, "sbv", published=day)]
    page = check_blocked(get(SBV_POLICY_URL, "*/*").decode("utf-8", "replace"), "NHNN")
    policy = parse_sbv_policy_rates(page)
    for name, key in (("tái cấp vốn", "vn_refi_rate"), ("tái chiết khấu", "vn_rediscount_rate")):
        if name in policy:
            value, decided, applied = policy[name]
            out.append(Observation(key, policy_applied(decided, applied), value, "sbv", published=decided))
    ib_day, tenors = parse_sbv_interbank(page)
    for tenor, key in (("Qua đêm", "vn_interbank_on"), ("1 Tuần", "vn_interbank_1w"), ("1 Tháng", "vn_interbank_1m")):
        if tenor in tenors:
            out.append(Observation(key, ib_day, tenors[tenor][0], "sbv", published=ib_day))
    return out


def policy_applied(decided: str, applied: str) -> str:
    """Ngày áp dụng của quyết định ký ngày `decided`. Trang NHNN có lúc ghi ngày áp dụng trước ngày ký (1123/QĐ-NHNN ký
    16/06/2023, trang ghi áp dụng từ 19/03/2023): lấy theo bảng quyết định nếu có, không thì lấy ngày ký."""
    if applied >= decided:
        return applied
    known = [a for a, d, *_ in SBV_POLICY_DECISIONS if d == decided]
    return known[0] if known else decided


def sbv_policy_history() -> list[Observation]:
    """Lịch sử tái cấp vốn, tái chiết khấu từ `SBV_POLICY_DECISIONS`: mỗi lần mức đổi một kỳ (ngày áp dụng), công bố
    là ngày ký. Không gọi mạng."""
    out: list[Observation] = []
    prev: dict[str, float] = {}
    for applied, decided, _, refi, rediscount in SBV_POLICY_DECISIONS:
        for key, value in (("vn_refi_rate", refi), ("vn_rediscount_rate", rediscount)):
            if prev.get(key) != value:
                out.append(Observation(key, applied, value, "sbv", published=decided))
                prev[key] = value
    return out


def pmi_release_day(month: str) -> str:
    """Ngày S&P Global công bố PMI của tháng `month` (YYYY-MM): ngày làm việc đầu tiên của tháng sau, bỏ 01/01."""
    y, m = int(month[:4]), int(month[5:7])
    d = date(y + m // 12, m % 12 + 1, 1)
    while d.weekday() >= 5 or (d.month == 1 and d.day == 1):
        d += timedelta(days=1)
    return d.isoformat()


def pmi_history() -> list[Observation]:
    """`PMI_HISTORY` thành quan sát; kỳ là ngày cuối tháng, ngày công bố ước tính theo lịch S&P Global. Không gọi mạng."""
    return [Observation("vn_pmi", period_end(int(m[:4]), int(m[5:7])), v, "spglobal", pmi_release_day(m), True)
            for m, v in PMI_HISTORY]


def gdp_history() -> list[Observation]:
    """`GDP_HISTORY` thành quan sát: các quý (kỳ là ngày cuối quý) và số cả năm (kỳ 31/12); ngày công bố là ngày họp
    báo của báo cáo. Không gọi mạng."""
    out = []
    for published, whole, quarters in GDP_HISTORY:
        out += [Observation("vn_gdp_yoy", quarter_end(int(q[:4]), int(q[-1])), v, "nso", published) for q, v in quarters]
        if whole is not None:
            out.append(Observation("vn_gdp_annual", f"{quarters[0][0][:4]}-12-31", whole, "nso", published))
    return out


def gdp_first_year() -> int:
    """Năm đầu của bảng `GDP_HISTORY`: World Bank chỉ lấy các năm trước đó."""
    return min(int(q[:4]) for _, _, quarters in GDP_HISTORY for q, _ in quarters)


def fetch_worldbank(start_year: int, end_year: int, get: Fetch = lambda u, a: http_get(u, a), *,
                    indicator: str = "NY.GDP.MKTP.KD.ZG") -> list[Observation]:
    """Một chỉ tiêu năm của World Bank (CC BY 4.0, `WB_SERIES`); kỳ là 31/12, năm chưa có số thì bỏ.

    - `NY.GDP.MKTP.KD.ZG`: GDP tăng trưởng, %. World Bank dùng chuỗi đã tính lại sau lần đánh giá lại quy mô GDP năm
      2021 (2016: 6,69% so với 6,21% Cục Thống kê công bố), lệch với số quý trong `GDP_HISTORY`; `sync_macro.py` chỉ
      lấy các năm trước bảng đó.
    - `NY.GDP.MKTP.CD`: quy mô GDP theo giá hiện hành, đổi ra tỷ USD (2024: 476,3, bằng số Cục Thống kê công bố).
    """
    series, scale = WB_SERIES[indicator]
    data = json.loads(get(WB_HISTORY.format(indicator=indicator, start=start_year, end=end_year), "application/json"))
    if not isinstance(data, list) or len(data) < 2 or data[1] is None:
        raise ValueError(f"World Bank không trả số {indicator}")
    return [Observation(series, f"{r['date']}-12-31", round(float(r["value"]) * scale, 4), "worldbank")
            for r in sorted(data[1], key=lambda r: r["date"]) if r.get("value") is not None]


def manual_observation(series: str, month: str, value: str, published: str) -> Observation:
    """Một số nhập tay (`sync_macro.py --manual`): chỉ chuỗi trong `MANUAL_SERIES`, kỳ YYYY-MM, số kiểu `52,3` hay `52.3`.

    Chuỗi theo quý (GDP) nhập tháng cuối quý: 2026-12 là quý IV/2026.
    """
    if series not in MANUAL_SERIES:
        raise ValueError(f"chuỗi không nhập tay được: {series} (chọn {', '.join(MANUAL_SERIES)})")
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        raise ValueError(f"tháng phải có dạng YYYY-MM: {month}")
    if SERIES[series].freq == "Q" and int(month[5:7]) % 3:
        raise ValueError(f"chuỗi theo quý: nhập tháng cuối quý (03, 06, 09, 12), không phải {month}")
    period = period_end(int(month[:4]), int(month[5:7]))
    if published <= period:
        raise ValueError(f"ngày công bố {published} phải sau kỳ {period}")
    return Observation(series, period, float(value.replace(",", ".")), MANUAL_SERIES[series], published)


def parse_sitemap_index(xml: str) -> list[str]:
    """Các sitemap bài viết tiếng Việt (`wp-sitemap-posts-post-N.xml`, bỏ bản /en/) theo thứ tự N."""
    locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", xml)
    posts = [u for u in locs if re.search(r"/wp-sitemap-posts-post-\d+\.xml$", u) and "/en/" not in u]
    return sorted(posts, key=lambda u: int(re.search(r"-(\d+)\.xml$", u)[1]))


def report_articles(*pages: str) -> list[str]:
    """Bài "Báo cáo tình hình kinh tế - xã hội" (tháng và quý) trong các trang hoặc sitemap, mới nhất trước theo
    năm/tháng trong đường dẫn, không trùng."""
    found: dict[str, tuple[int, int]] = {}
    for page in pages:
        for m in re.finditer(NSO_REPORT_URL, page):
            found.setdefault(m[0], (int(m[1]), int(m[2])))
    return sorted(found, key=lambda u: found[u], reverse=True)


def article_month(url: str) -> str | None:
    """Ngày 01 của tháng trong đường dẫn bài (`/.../2026/10/...`): chặn dưới của ngày đăng bài."""
    m = re.search(r"/(20\d\d)/(\d\d)/", url)
    return f"{m[1]}-{m[2]}-01" if m else None


def nso_cpi_articles(listing: str) -> list[str]:
    """Bài công bố CPI trên trang danh sách, mới nhất trước theo tháng trong đường dẫn.

    Bài nằm ở nhiều chuyên mục (`/du-lieu-va-so-lieu-thong-ke/`, `/tin-tuc-thong-ke/` từ bài tháng 11/2026), nên chỉ
    lọc theo phần `/<năm>/<tháng>/chi-so-gia-tieu-dung`; chỉ nhận một chuyên mục thì bỏ sót bài mới và lấy nhầm bài cũ.
    """
    found = links(listing, r"nso\.gov\.vn/[a-z0-9-]+/20\d\d/\d\d/chi-so-gia-tieu-dung")
    return sorted(found, key=lambda u: article_month(u) or "", reverse=True)


def nso_report_list(get: Fetch, listing: str, *, all_pages: bool = False) -> list[str]:
    """Báo cáo kinh tế - xã hội từ sitemap (hằng ngày: hai sitemap mới nhất; dựng lịch sử: mọi sitemap) gộp với trang
    danh sách. Sitemap lỗi thì chỉ dùng trang danh sách như trước."""
    try:
        posts = parse_sitemap_index(get(NSO_SITEMAP, "application/xml").decode("utf-8", "replace"))
        maps = [get(u, "application/xml").decode("utf-8", "replace") for u in (posts if all_pages else posts[-2:])]
    except Exception:  # noqa: BLE001 - sitemap chỉ bổ sung cho trang danh sách
        maps = []
    return report_articles(listing, *maps)


def fetch_nso(get: Fetch = lambda u, a: http_get(u, a), *, reports: int = 1) -> list[Observation]:
    """CPI, xuất nhập khẩu theo tháng và GDP theo quý từ `reports` bài công bố mới nhất của mỗi loại.

    Đồng bộ hằng ngày lấy 1 bài; dựng lịch sử lấy mọi bài trên trang danh sách để lấp các tháng IMF chưa có.
    Bài mới nhất phải tách được, bài cũ hơn tách lỗi thì bỏ qua vì bố cục cũ có thể khác. Ba phần CPI, xuất nhập khẩu,
    GDP độc lập: một phần lỗi (file Excel bị gỡ) thì ghi cảnh báo và vẫn trả các phần còn lại; cả ba lỗi mới ném.
    """
    out: list[Observation] = []
    errors: list[tuple[str, Exception]] = []

    def each(articles: list[str], parse: Callable[[str], list[Observation]]) -> None:
        for i, article in enumerate(articles[:reports]):
            try:
                out.extend(parse(article))
            except Exception:  # noqa: BLE001 - bài cũ hơn lỗi (đổi mẫu, file đính kèm bị gỡ) thì bỏ, bài mới nhất phải đọc được
                if i == 0:
                    raise

    def part(name: str, run: Callable[[], None]) -> None:
        try:
            run()
        except Exception as exc:  # noqa: BLE001 - ghi lại, phần khác vẫn chạy
            errors.append((name, exc))

    def cpi(article: str) -> list[Observation]:
        try:
            period, value = parse_nso_cpi_table(_xlsx_rows(_first_xlsx(get, article), r"^Cả nước$"))
        except Exception as exc:  # noqa: BLE001 - file Excel bị gỡ (404) hay đổi mẫu: đọc câu mở đầu của bài
            try:
                period, value = parse_nso_cpi_text(get(article, "*/*").decode("utf-8", "replace"), article)
            except ValueError:
                raise exc from None
        return [Observation("vn_cpi_yoy", period_end(int(period[:4]), int(period[5:])), value, "nso",
                            reported=article_month(article))]

    def run_cpi() -> None:
        articles = nso_cpi_articles(get(NSO_CPI_LIST, "*/*").decode("utf-8", "replace"))
        if not articles:
            raise ValueError("không thấy bài công bố CPI")
        each(articles, cpi)

    part("CPI", run_cpi)

    monthly: list[str] = []

    def run_list() -> None:
        listing = get(NSO_REPORTS, "*/*").decode("utf-8", "replace")
        # Báo cáo tháng và quý (báo cáo quý có cả số tháng cuối quý), mới nhất trước. Trang danh sách có khi thiếu báo
        # cáo quý (quý III/2026), nên lấy thêm từ sitemap.
        monthly.extend(nso_report_list(get, listing, all_pages=reports > 1))
        if not monthly:
            raise ValueError("không thấy báo cáo kinh tế xã hội")

    def trade(article: str) -> list[Observation]:
        try:
            book = _first_xlsx(get, article)
            pairs = []
            for key, pattern in (("vn_exports", r"\bXK\b"), ("vn_imports", r"\bNK\b")):
                year, month, value = parse_nso_trade_sheet(_xlsx_rows(book, pattern))
                pairs.append((key, year, month, value))
        except Exception as exc:  # noqa: BLE001 - file biểu bị gỡ (404) hay đổi mẫu: đọc văn bản báo cáo
            try:
                year, month, x, m = parse_nso_trade_text(get(article, "*/*").decode("utf-8", "replace"), article)
            except ValueError:
                raise exc from None
            pairs = [("vn_exports", year, month, x), ("vn_imports", year, month, m)]
        return [Observation(key, period_end(y, mo), v, "nso", reported=article_month(article)) for key, y, mo, v in pairs]

    def gdp(article: str) -> list[Observation]:
        try:
            rows = parse_nso_gdp_sheet(_xlsx_rows(_first_xlsx(get, article), r"GDP-SS"))
        except Exception as exc:  # noqa: BLE001 - file biểu bị gỡ (404): đọc câu mở đầu, chỉ có quý báo cáo
            try:
                rows = [parse_nso_gdp_text(get(article, "*/*").decode("utf-8", "replace"), article)]
            except ValueError:
                raise exc from None
        return [Observation("vn_gdp_yoy", quarter_end(y, q), v, "nso", reported=article_month(article)) for y, q, v in rows]

    part("báo cáo tháng", run_list)
    if monthly:
        part("xuất nhập khẩu", lambda: each(monthly, trade))
        part("GDP", lambda: each([a for a in monthly if "bao-cao-tinh-hinh-kinh-te-xa-hoi-quy-" in a], gdp))
    if errors and not out:
        raise errors[0][1]
    for name, exc in errors:
        logger.warning("Cục Thống kê, phần %s lỗi, các phần khác vẫn ghi: %s", name, exc)
    return out


def fetch_imf(start_year: int, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Lịch sử theo tháng từ IMF (chậm 2–4 tháng): tỷ giá bình quân, CPI so cùng kỳ, xuất nhập khẩu (triệu USD)."""
    def series(key: str, start: int) -> list[tuple[str, float]]:
        data = json.loads(get(f"{IMF}/{IMF_KEYS[key]}?startPeriod={start}", "application/json"))
        return [(imf_month_end(p), v) for p, v in parse_imf(data)]

    out = [Observation("vn_usd_avg", p, v, "imf") for p, v in series("vn_usd_avg", start_year)]
    out += [Observation("vn_central_rate", p, v, "imf")
            for p, v in series("vn_central_rate", max(start_year, int(CENTRAL_RATE_FROM[:4]))) if p >= CENTRAL_RATE_FROM]
    out += [Observation("vn_cpi_yoy", p, v, "imf") for p, v in yoy(series("cpi_index", start_year - 1))
            if p >= f"{start_year}"]
    for key in ("vn_exports", "vn_imports"):
        out += [Observation(key, p, round(v / 1e6, 3), "imf") for p, v in series(key, start_year)]
    return out


def fetch_fred(api_key: str, start: str, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    out: list[Observation] = []
    for sid, key in FRED_SERIES.items():
        query = urllib.parse.urlencode({"series_id": sid, "api_key": api_key, "file_type": "json",
                                        "observation_start": start})
        for day, value in parse_fred(json.loads(get(f"{FRED_URL}?{query}", "application/json"))):
            if key in FRED_MONTHLY:
                day = period_end(int(day[:4]), int(day[5:7]))
            elif key in FRED_QUARTERLY:
                day = period_end(int(day[:4]), (int(day[5:7]) - 1) // 3 * 3 + 3)   # 2026-07-01 là quý III: 30/09
            out.append(Observation(key, day, value, "fred"))
    return out


def fetch_treasury(start_year: int, year: int, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Lợi suất 3 tháng, 2 năm, 10 năm, mỗi năm một file. Đầu tháng 1 năm mới chưa có file (404) thì dùng năm trước."""
    out: list[Observation] = []
    for y in range(start_year, year + 1):
        try:
            text = get(TREASURY_URL.format(year=y), "text/csv").decode("utf-8", "replace")
        except urllib.error.HTTPError as exc:
            if exc.code == 404 and y == year and out:
                break
            raise
        out += [Observation(key, day, value, "treasury") for key, day, value in parse_treasury(text)]
    return sorted(out, key=lambda o: (o.series, o.period))


def fetch_nyfed(start: str, end: str, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    rows = parse_nyfed_effr(json.loads(get(NYFED_URL.format(start=start, end=end), "application/json")))
    if not rows:
        raise ValueError(f"Fed New York không trả lãi suất nào từ {start} tới {end}")
    return [Observation("us_fed_rate", day, value, "nyfed") for day, value in rows]


def fetch_h10(start: str, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Tỷ giá và chỉ số USD rộng (H.10, Fed cập nhật mỗi thứ Hai) từ ngày `start`."""
    return [Observation(key, day, value, "fed") for page, key in H10_SERIES.items()
            for day, value in parse_h10(get(H10_URL.format(page=page), "text/html").decode("utf-8", "replace")) if day >= start]


def fetch_bls(start_year: int, year: int, post: Post = lambda u, b: http_post(u, b)) -> list[Observation]:
    """CPI, CPI lõi, thất nghiệp, việc làm phi nông nghiệp (đều đã điều chỉnh mùa vụ), mỗi lượt tối đa `BLS_YEARS` năm."""
    out: list[Observation] = []
    for y in range(start_year, year + 1, BLS_YEARS):
        body = {"seriesid": list(BLS_SERIES), "startyear": str(y), "endyear": str(min(y + BLS_YEARS - 1, year))}
        out += [Observation(key, day, value, "bls") for key, day, value in parse_bls(json.loads(post(BLS_URL, body)))]
    return sorted(out, key=lambda o: (o.series, o.period))


FRED_RELEASE_DATES_URL = "https://api.stlouisfed.org/fred/release/dates"


def parse_fred_release_dates(data: dict) -> list[str]:
    """Ngày phát hành (YYYY-MM-DD) trong response `fred/release/dates`, tăng dần, không trùng."""
    return sorted({r["date"] for r in data.get("release_dates", [])})


def fetch_fred_calendar(api_key: str, start: str, releases: dict[int, str],
                        get: Fetch = lambda u, a: http_get(u, a)) -> dict[str, list[str]]:
    """Lịch phát hành FRED từ ngày `start`, cả các ngày sắp tới chưa có số: {mã dòng lịch: [ngày]}."""
    out: dict[str, list[str]] = {}
    for rid, item in releases.items():
        query = urllib.parse.urlencode({"release_id": rid, "api_key": api_key, "file_type": "json",
                                        "realtime_start": start, "realtime_end": "9999-12-31",
                                        "include_release_dates_with_no_data": "true", "sort_order": "asc",
                                        "limit": 1000})
        out[item] = parse_fred_release_dates(json.loads(get(f"{FRED_RELEASE_DATES_URL}?{query}", "application/json")))
    return out


def months_behind(period: str, today: date) -> int | None:
    """Số tháng từ kỳ tới tháng hiện tại: `2026-M09`, `2026-09`, `2026-09-30`, `2026-Q2`, `2025`."""
    m = re.match(r"(\d{4})(?:-M?(\d{1,2})|-Q(\d))?", period)
    if not m:
        return None
    year = int(m[1])
    month = int(m[2]) if m[2] else (int(m[3]) * 3 if m[3] else 12)
    return (today.year - year) * 12 + today.month - month
