"""Kiểm tra nguồn số liệu vĩ mô (#83, bước 1): mỗi chuỗi lấy được không, kỳ mới nhất, giá trị, độ trễ.

    python scripts/check_macro.py
    python scripts/check_macro.py --source nso imf
    python scripts/check_macro.py --json output/macro_check.json

Chỉ đọc, không ghi database hay cache. Gọi mạng thật nên không chạy trong test; test chỉ kiểm tra phần tách số liệu.
FRED cần khóa miễn phí `WYCKOFF_FRED_API_KEY` (biến môi trường hoặc `.env`); script không in giá trị khóa. Thiếu khóa
thì các chuỗi FRED báo "thiếu khóa", không tính là lỗi.

Nguồn (chi tiết và kết luận ở docs/macro.md#kiểm-tra-nguồn):
- `sbv`: tỷ giá trung tâm trên sbv.gov.vn; lãi suất điều hành, liên ngân hàng và tín dụng trên dttktt.sbv.gov.vn.
- `vcb`: tỷ giá USD của Vietcombank (XML, nguồn chỉ cho phép một lần mỗi 5 phút).
- `nso`: Cục Thống kê, CPI so cùng kỳ từ file Excel đính kèm bài công bố tháng; xuất nhập khẩu, báo cáo kinh tế xã hội.
- `imf`: IMF SDMX API, CPI, tỷ giá, xuất nhập khẩu của Việt Nam (chậm 2–4 tháng, dùng để dựng lịch sử).
- `wb`: World Bank, GDP theo năm.
- `fred`: lãi suất Fed, lợi suất trái phiếu Mỹ, CPI Mỹ, dầu Brent, chỉ số USD.

Thoát mã 1 khi có chuỗi lỗi (không tính thiếu khóa).
"""
from __future__ import annotations

import argparse
import html
import io
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass
from datetime import date
from pathlib import Path
from typing import Callable

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / ".env"
FRED_KEY_ENV = "WYCKOFF_FRED_API_KEY"
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) wyckoff-macro-check"
TIMEOUT = 40

SBV_RATE_URL = "https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1"
SBV_DTTKTT = "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu"
SBV_PAGES = {
    "Lãi suất NHNN quy định": f"{SBV_DTTKTT}/rm/ls/bls",
    "Lãi suất liên ngân hàng": f"{SBV_DTTKTT}/rm/ls/lsttlnh",
    "Dư nợ tín dụng": f"{SBV_DTTKTT}/trangchu/tk/dntddvnkt",
}
VCB_URL = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
NSO = "https://www.nso.gov.vn"
NSO_REPORTS = f"{NSO}/bao-cao-tinh-hinh-kinh-te-xa-hoi-hang-thang/"
NSO_REPORT_SHEETS = {"xuất khẩu": r"\bXK\b", "nhập khẩu": r"\bNK\b", "CPI": r"CPI", "GDP": r"GDP|tổng sản phẩm",
                     "bán lẻ": r"Tongmuc|bán lẻ", "FDI": r"FDI", "IIP": r"IIP"}
IMF = "https://api.imf.org/external/sdmx/2.1/data"
IMF_SERIES = {
    "CPI (chỉ số)": "IMF.STA,CPI/VNM.CPI._T.IX.M",
    "USD/VND bình quân tháng": "IMF.STA,ER/VNM.XDC_USD.PA_RT.M",
    "Xuất khẩu (USD)": "IMF.STA,ITG/VNM.XG.FOB_USD.M",
    "Nhập khẩu (USD)": "IMF.STA,ITG/VNM.MG.CIF_USD.M",
}
WB_URL = "https://api.worldbank.org/v2/country/VN/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=5"
FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
FRED_SERIES = {
    "DFF": "Lãi suất Fed (ngày)",
    "DGS2": "Lợi suất TP Mỹ 2 năm",
    "DGS10": "Lợi suất TP Mỹ 10 năm",
    "CPIAUCSL": "CPI Mỹ (chỉ số)",
    "DCOILBRENTEU": "Dầu Brent",
    "DTWEXBGS": "Chỉ số USD (rộng)",
}


@dataclass
class Check:
    source: str
    series: str
    status: str            # ok, loi, thieu-khoa
    period: str = ""       # kỳ mới nhất, dạng YYYY-MM-DD, YYYY-MM, YYYY-Qn hoặc YYYY
    value: str = ""
    note: str = ""

    @property
    def failed(self) -> bool:
        return self.status == "loi"


# ---------- tách số liệu (không gọi mạng, có test) ----------

def vn_number(text: str) -> float:
    """`25.659` -> 25659; `26.891,00` -> 26891.0; `5,09` -> 5.09."""
    return float(text.strip().replace(".", "").replace(",", "."))


def html_text(page: str) -> str:
    page = re.sub(r"<script.*?</script>|<style.*?</style>", " ", page, flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page))).strip()


def parse_sbv_central_rate(page: str) -> tuple[str, float]:
    """(ngày áp dụng YYYY-MM-DD, tỷ giá trung tâm USD/VND) từ trang tỷ giá của NHNN."""
    text = html_text(page)
    rate = re.search(r"1 Đô la Mỹ\s*=\s*([\d.]+)\s*VND", text)
    day = re.search(r"áp dụng cho ngày (\d{2})/(\d{2})/(\d{4})", text)
    if not rate or not day:
        raise ValueError("không thấy tỷ giá trung tâm trong trang")
    return f"{day[3]}-{day[2]}-{day[1]}", vn_number(rate[1])


def parse_vcb_usd(xml: str) -> tuple[str, float, float]:
    """(thời điểm như nguồn ghi, giá mua chuyển khoản, giá bán) của USD từ XML Vietcombank."""
    stamp = re.search(r"<DateTime>([^<]+)</DateTime>", xml)
    usd = re.search(r'CurrencyCode="USD"[^>]*Transfer="([\d.,]+)"[^>]*Sell="([\d.,]+)"', xml)
    if not stamp or not usd:
        raise ValueError("không thấy USD trong XML")
    return stamp[1].strip(), float(usd[1].replace(",", "")), float(usd[2].replace(",", ""))


def nso_links(page: str, pattern: str) -> list[str]:
    """Các link trong trang Cục Thống kê khớp `pattern`, theo thứ tự xuất hiện, không trùng."""
    seen: list[str] = []
    for href in re.findall(r'href="([^"]+)"', page):
        if re.search(pattern, href) and href not in seen:
            seen.append(href)
    return seen


def parse_nso_cpi_table(rows: list[list[object]]) -> tuple[str, float]:
    """(kỳ YYYY-MM, CPI so cùng kỳ %) từ sheet "Cả nước" của file Excel CPI tháng.

    Tiêu đề có "Tháng M năm Y"; hàng tiêu đề cột có "Tháng M năm Y-1" là cột so cùng kỳ (chỉ số, cùng kỳ = 100).
    """
    cells = [[("" if c is None else str(c)) for c in row] for row in rows]
    title = next((m for row in cells[:8] for c in row if (m := re.search(r"Tháng (\d{1,2}) năm (\d{4})", c))), None)
    if not title:
        raise ValueError("không thấy kỳ trong tiêu đề")
    month, year = int(title[1]), int(title[2])
    prev = re.compile(rf"Tháng {month}\s*năm {year - 1}")
    for i, row in enumerate(cells):
        col = next((j for j, c in enumerate(row) if prev.search(re.sub(r"\s+", " ", c))), None)
        if col is None:
            continue
        for data in cells[i + 1:]:
            if data and data[0].strip().upper().startswith("CHỈ SỐ GIÁ TIÊU DÙNG"):
                return f"{year}-{month:02d}", round(float(data[col]) - 100, 2)
        break
    raise ValueError("không thấy cột so cùng kỳ hoặc hàng CPI")


def parse_imf(data: dict) -> tuple[str, float]:
    """(kỳ IMF như `2026-M09`, giá trị) của quan sát mới nhất trong phản hồi SDMX-JSON."""
    body = data.get("data", data)
    series = body["dataSets"][0]["series"]
    if not series:
        raise ValueError("IMF trả chuỗi rỗng")
    obs = next(iter(series.values())).get("observations") or {}
    if not obs:
        raise ValueError("IMF trả chuỗi không có quan sát")
    periods = body["structure"]["dimensions"]["observation"][0]["values"]
    last = max(obs, key=int)
    return periods[int(last)]["id"], float(obs[last][0])


def parse_fred(data: dict) -> tuple[str, float]:
    """(ngày, giá trị) của quan sát có số mới nhất; FRED ghi "." cho ngày không có số."""
    for row in reversed(data.get("observations") or []):
        if row.get("value") not in (None, "", "."):
            return row["date"], float(row["value"])
    raise ValueError("FRED không có quan sát")


def months_behind(period: str, today: date) -> int | None:
    """Số tháng từ kỳ tới tháng hiện tại: `2026-M09`, `2026-09`, `2026-09-30`, `2026-Q2`, `2025`."""
    m = re.match(r"(\d{4})(?:-M?(\d{1,2})|-Q(\d))?", period)
    if not m:
        return None
    year = int(m[1])
    month = int(m[2]) if m[2] else (int(m[3]) * 3 if m[3] else 12)
    return (today.year - year) * 12 + today.month - month


# ---------- gọi nguồn ----------

def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            key, _, value = line.strip().partition("=")
            if key.strip() == name:
                return value.strip().strip("'\"")
    return ""


def fetch(url: str, accept: str = "*/*", timeout: int = TIMEOUT) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 - chỉ URL cố định ở trên
        return resp.read()


def safe(source: str, series: str, fn: Callable[[], Check]) -> Check:
    try:
        return fn()
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        reason = getattr(e, "reason", e)
        return Check(source, series, "loi", note=f"không kết nối được: {reason}")
    except (ValueError, KeyError, IndexError) as e:
        return Check(source, series, "loi", note=f"không tách được số liệu: {e}")


def check_sbv() -> list[Check]:
    def rate() -> Check:
        day, value = parse_sbv_central_rate(fetch(SBV_RATE_URL).decode("utf-8", "replace"))
        return Check("sbv", "Tỷ giá trung tâm USD/VND", "ok", day, f"{value:,.0f}".replace(",", "."), "HTML, cập nhật mỗi ngày")

    out = [safe("sbv", "Tỷ giá trung tâm USD/VND", rate)]
    for name, url in SBV_PAGES.items():
        def page(url: str = url, name: str = name) -> Check:
            text = html_text(fetch(url, timeout=25).decode("utf-8", "replace"))
            return Check("sbv", name, "ok", note=f"tải được ({len(text)} ký tự), chưa viết bộ tách số")
        out.append(safe("sbv", name, page))
    return out


def check_vcb() -> list[Check]:
    def usd() -> Check:
        stamp, buy, sell = parse_vcb_usd(fetch(VCB_URL).decode("utf-8", "replace"))
        return Check("vcb", "USD/VND Vietcombank", "ok", stamp, f"mua CK {buy:,.0f} / bán {sell:,.0f}".replace(",", "."),
                     "XML ghi 'For reference only', tối đa một lần mỗi 5 phút")
    return [safe("vcb", "USD/VND Vietcombank", usd)]


def check_nso() -> list[Check]:
    def cpi() -> Check:
        listing = fetch(f"{NSO}/cpi-vi/").decode("utf-8", "replace")
        articles = nso_links(listing, r"/du-lieu-va-so-lieu-thong-ke/.*chi-so-gia-tieu-dung")
        if not articles:
            raise ValueError("không thấy bài công bố CPI")
        article = fetch(articles[0]).decode("utf-8", "replace")
        xlsx = nso_links(article, r"\.xlsx?$")
        if not xlsx:
            raise ValueError("bài công bố CPI không có file Excel")
        try:
            from openpyxl import load_workbook
        except ImportError:
            return Check("nso", "CPI so cùng kỳ", "ok", note=f"có file Excel nhưng thiếu openpyxl để đọc: {xlsx[0]}")
        book = load_workbook(io.BytesIO(fetch(xlsx[0])), read_only=True, data_only=True)
        sheet = book["Cả nước"] if "Cả nước" in book.sheetnames else book.worksheets[0]
        period, value = parse_nso_cpi_table([list(r) for r in sheet.iter_rows(values_only=True)])
        return Check("nso", "CPI so cùng kỳ", "ok", period, f"{value:.2f}%".replace(".", ","), "Excel đính kèm bài công bố tháng")

    def report(quarterly: bool) -> Check:
        listing = fetch(NSO_REPORTS).decode("utf-8", "replace")
        pattern = r"/bai-top/20\d\d/.*bao-cao-tinh-hinh-kinh-te-xa-hoi-" + (r"quy-" if quarterly else "")
        articles = nso_links(listing, pattern)
        if not articles:
            raise ValueError("không thấy báo cáo trong trang danh sách")
        xlsx = nso_links(fetch(articles[0]).decode("utf-8", "replace"), r"\.xlsx?$")
        if not xlsx:
            raise ValueError(f"báo cáo không có file Excel: {articles[0]}")
        from openpyxl import load_workbook
        sheets = load_workbook(io.BytesIO(fetch(xlsx[0])), read_only=True).sheetnames
        found = [label for label, pat in NSO_REPORT_SHEETS.items() if any(re.search(pat, s, re.I) for s in sheets)]
        return Check("nso", "Báo cáo quý (Excel)" if quarterly else "Báo cáo tháng (Excel)", "ok",
                     note=f"{len(sheets)} sheet, có: {', '.join(found) or 'không thấy sheet cần'} ({articles[0]})")

    return [safe("nso", "CPI so cùng kỳ", cpi),
            safe("nso", "Báo cáo tháng (Excel)", lambda: report(False)),
            safe("nso", "Báo cáo quý (Excel)", lambda: report(True))]


def check_imf(today: date) -> list[Check]:
    out = []
    for name, key in IMF_SERIES.items():
        def one(key: str = key, name: str = name) -> Check:
            start = today.year - 1
            period, value = parse_imf(json.loads(fetch(f"{IMF}/{key}?startPeriod={start}", "application/json")))
            lag = months_behind(period, today)
            return Check("imf", name, "ok", period, f"{value:,.2f}".replace(",", "_").replace(".", ",").replace("_", "."),
                         f"chậm {lag} tháng" if lag is not None else "")
        out.append(safe("imf", name, one))
    return out


def check_wb(today: date) -> list[Check]:
    def gdp() -> Check:
        data = json.loads(fetch(WB_URL, "application/json"))
        row = next(r for r in data[1] if r.get("value") is not None)
        return Check("wb", "GDP tăng trưởng (năm)", "ok", row["date"], f"{row['value']:.2f}%".replace(".", ","),
                     "chỉ có số năm")
    return [safe("wb", "GDP tăng trưởng (năm)", gdp)]


def check_fred(today: date) -> list[Check]:
    key = env_value(FRED_KEY_ENV)
    if not key:
        return [Check("fred", name, "thieu-khoa", note=f"đặt {FRED_KEY_ENV} trong .env (khóa miễn phí của FRED)")
                for name in FRED_SERIES.values()]
    out = []
    for sid, name in FRED_SERIES.items():
        def one(sid: str = sid, name: str = name) -> Check:
            query = urllib.parse.urlencode({"series_id": sid, "api_key": key, "file_type": "json",
                                            "observation_start": f"{today.year - 1}-01-01"})
            day, value = parse_fred(json.loads(fetch(f"{FRED_URL}?{query}", "application/json")))
            return Check("fred", name, "ok", day, f"{value:.2f}".replace(".", ","), sid)
        out.append(safe("fred", name, one))
    return out


SOURCES: dict[str, Callable[[date], list[Check]]] = {
    "sbv": lambda _t: check_sbv(),
    "vcb": lambda _t: check_vcb(),
    "nso": lambda _t: check_nso(),
    "imf": check_imf,
    "wb": check_wb,
    "fred": check_fred,
}

STATUS_LABEL = {"ok": "OK  ", "loi": "LỖI", "thieu-khoa": "KHÓA"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", nargs="+", choices=sorted(SOURCES), help="chỉ kiểm tra các nguồn này")
    ap.add_argument("--json", type=Path, help="ghi kết quả ra file JSON")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    today = date.today()
    results: list[Check] = []
    for name in args.source or list(SOURCES):
        print(f"=== {name} ===", flush=True)
        for c in SOURCES[name](today):
            results.append(c)
            print(f"  {STATUS_LABEL[c.status]} {c.series:<38} {c.period:<12} {c.value:<26} {c.note}", flush=True)

    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps([asdict(c) for c in results], ensure_ascii=False, indent=2), encoding="utf-8")
    failed = [c for c in results if c.failed]
    print(f"\n{len(results)} chuỗi: {len(results) - len(failed)} lấy được hoặc chờ khóa, {len(failed)} lỗi.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
