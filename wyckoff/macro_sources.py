"""Lấy và tách số liệu vĩ mô từ từng nguồn (roadmap #83, docs/macro.md#kiểm-tra-nguồn).

Hàm `parse_*` chỉ tách số từ nội dung đã tải (có test, không gọi mạng). Hàm `fetch_*` gọi mạng và trả danh sách
`Observation`; chỉ script (`scripts/sync_macro.py`, `scripts/check_macro.py`) gọi, server không gọi nguồn ngoài.

File Excel của Cục Thống kê đổi bố cục theo kỳ, nên bộ tách tìm theo chữ ở tiêu đề hàng và cột, không theo vị trí
ô, và báo `ValueError` khi không thấy thay vì đoán.
"""
from __future__ import annotations

import html
import io
import json
import re
import urllib.parse
import urllib.request
from datetime import date
from typing import Any, Callable

from wyckoff.macro import Observation, period_end, quarter_end

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) wyckoff-macro"
TIMEOUT = 40

SBV_RATE_URL = "https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1"
# Lãi suất NHNN quy định và lãi suất liên ngân hàng (sbv.gov.vn/lãi-suất1); trang chỉ có ngày gần nhất
SBV_POLICY_URL = "https://sbv.gov.vn/l%C3%A3i-su%E1%BA%A5t1"
VCB_URL = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
NSO = "https://www.nso.gov.vn"
NSO_CPI_LIST = f"{NSO}/cpi-vi/"
NSO_REPORTS = f"{NSO}/bao-cao-tinh-hinh-kinh-te-xa-hoi-hang-thang/"
IMF = "https://api.imf.org/external/sdmx/2.1/data"
IMF_KEYS = {
    "cpi_index": "IMF.STA,CPI/VNM.CPI._T.IX.M",
    "vn_usd_avg": "IMF.STA,ER/VNM.XDC_USD.PA_RT.M",
    "vn_exports": "IMF.STA,ITG/VNM.XG.FOB_USD.M",
    "vn_imports": "IMF.STA,ITG/VNM.MG.CIF_USD.M",
}
WB_GDP_URL = "https://api.worldbank.org/v2/country/VN/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=5"
FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
FRED_KEY_ENV = "WYCKOFF_FRED_API_KEY"
FRED_SERIES = {"DFF": "us_fed_rate", "DGS2": "us_2y", "DGS10": "us_10y", "CPIAUCSL": "us_cpi_index",
               "DCOILBRENTEU": "brent", "DTWEXBGS": "usd_broad"}
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4}

Fetch = Callable[[str, str], bytes]


def http_get(url: str, accept: str = "*/*") -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:  # noqa: S310 - chỉ URL cố định của module
        return resp.read()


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


def fetch_sbv(get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Tỷ giá trung tâm, lãi suất tái cấp vốn và liên ngân hàng qua đêm của NHNN (chỉ ngày gần nhất)."""
    day, value = parse_sbv_central_rate(get(SBV_RATE_URL, "*/*").decode("utf-8", "replace"))
    out = [Observation("vn_central_rate", day, value, "sbv", published=day)]
    page = get(SBV_POLICY_URL, "*/*").decode("utf-8", "replace")
    # Kỳ là ngày áp dụng; công bố không sớm hơn ngày ký quyết định (trang ghi quyết định 16/06/2023 áp dụng từ 19/03/2023)
    refi, decided, applied = parse_sbv_policy_rates(page)["tái cấp vốn"]
    out.append(Observation("vn_refi_rate", applied, refi, "sbv", published=max(decided, applied)))
    ib_day, tenors = parse_sbv_interbank(page)
    out.append(Observation("vn_interbank_on", ib_day, tenors["Qua đêm"][0], "sbv", published=ib_day))
    return out


def fetch_nso(get: Fetch = lambda u, a: http_get(u, a), *, reports: int = 1) -> list[Observation]:
    """CPI, xuất nhập khẩu theo tháng và GDP theo quý từ `reports` bài công bố mới nhất của mỗi loại.

    Đồng bộ hằng ngày lấy 1 bài; dựng lịch sử lấy mọi bài trên trang danh sách để lấp các tháng IMF chưa có.
    Bài mới nhất phải tách được (lỗi thì ném), bài cũ hơn tách lỗi thì bỏ qua vì bố cục cũ có thể khác.
    """
    out: list[Observation] = []

    def each(articles: list[str], parse: Callable[[str], list[Observation]]) -> None:
        for i, article in enumerate(articles[:reports]):
            try:
                out.extend(parse(article))
            except ValueError:
                if i == 0:
                    raise

    cpi_list = get(NSO_CPI_LIST, "*/*").decode("utf-8", "replace")
    cpi_articles = links(cpi_list, r"/du-lieu-va-so-lieu-thong-ke/.*chi-so-gia-tieu-dung")
    if not cpi_articles:
        raise ValueError("không thấy bài công bố CPI")

    def cpi(article: str) -> list[Observation]:
        period, value = parse_nso_cpi_table(_xlsx_rows(_first_xlsx(get, article), r"^Cả nước$"))
        return [Observation("vn_cpi_yoy", period_end(int(period[:4]), int(period[5:])), value, "nso")]

    each(cpi_articles, cpi)

    listing = get(NSO_REPORTS, "*/*").decode("utf-8", "replace")
    monthly = links(listing, r"/bai-top/20\d\d/.*bao-cao-tinh-hinh-kinh-te-xa-hoi-")
    if not monthly:
        raise ValueError("không thấy báo cáo kinh tế xã hội")

    def trade(article: str) -> list[Observation]:
        book = _first_xlsx(get, article)
        rows = []
        for key, pattern in (("vn_exports", r"\bXK\b"), ("vn_imports", r"\bNK\b")):
            year, month, value = parse_nso_trade_sheet(_xlsx_rows(book, pattern))
            rows.append(Observation(key, period_end(year, month), value, "nso"))
        return rows

    each(monthly, trade)

    def gdp(article: str) -> list[Observation]:
        return [Observation("vn_gdp_yoy", quarter_end(y, q), v, "nso")
                for y, q, v in parse_nso_gdp_sheet(_xlsx_rows(_first_xlsx(get, article), r"GDP-SS"))]

    each(links(listing, r"/bai-top/20\d\d/.*bao-cao-tinh-hinh-kinh-te-xa-hoi-quy-"), gdp)
    return out


def fetch_imf(start_year: int, get: Fetch = lambda u, a: http_get(u, a)) -> list[Observation]:
    """Lịch sử theo tháng từ IMF (chậm 2–4 tháng): tỷ giá bình quân, CPI so cùng kỳ, xuất nhập khẩu (triệu USD)."""
    def series(key: str, start: int) -> list[tuple[str, float]]:
        data = json.loads(get(f"{IMF}/{IMF_KEYS[key]}?startPeriod={start}", "application/json"))
        return [(imf_month_end(p), v) for p, v in parse_imf(data)]

    out = [Observation("vn_usd_avg", p, v, "imf") for p, v in series("vn_usd_avg", start_year)]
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
            if key == "us_cpi_index":   # FRED ghi ngày đầu tháng, kho lưu ngày cuối kỳ
                day = period_end(int(day[:4]), int(day[5:7]))
            out.append(Observation(key, day, value, "fred"))
    return out


def months_behind(period: str, today: date) -> int | None:
    """Số tháng từ kỳ tới tháng hiện tại: `2026-M09`, `2026-09`, `2026-09-30`, `2026-Q2`, `2025`."""
    m = re.match(r"(\d{4})(?:-M?(\d{1,2})|-Q(\d))?", period)
    if not m:
        return None
    year = int(m[1])
    month = int(m[2]) if m[2] else (int(m[3]) * 3 if m[3] else 12)
    return (today.year - year) * 12 + today.month - month
