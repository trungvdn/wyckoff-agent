"""Tách số liệu vĩ mô từ từng nguồn (#83, wyckoff/macro_sources.py). Không gọi mạng: `get` là hàm giả."""
from __future__ import annotations

import json
import urllib.error
from datetime import date

import pytest

from wyckoff import macro_sources as ms
from wyckoff.macro import SERIES
from wyckoff.macro_view import CATALOG, INDICATORS


def fake_get(pages: dict[str, bytes]):
    def get(url: str, accept: str) -> bytes:
        for prefix, body in pages.items():
            if url.startswith(prefix):
                return body
        raise AssertionError(f"không được gọi {url}")
    return get


def test_so_kieu_viet_nam():
    assert ms.vn_number("25.659") == 25659
    assert ms.vn_number("26.891,00") == 26891.0
    assert ms.vn_number("5,09") == 5.09


SBV_PAGE = """<div><p>Ngân hàng Nhà nước Việt Nam công bố tỷ giá trung tâm của Đồng Việt Nam với Đô la Mỹ,
áp dụng cho ngày 20/11/2026 như sau:</p><td>Tỷ giá</td><td>1 Đô la Mỹ = 25.659 VND</td>
<script>var x = "1 Đô la Mỹ = 1 VND";</script></div>"""


# Rút gọn từ sbv.gov.vn/lãi-suất1 ngày 20/11/2026 (hai bảng, giữ nguyên chữ)
SBV_POLICY_PAGE = """<h3>Lãi suất Ngân hàng Nhà nước quy định</h3><table><tr><th>Loại lãi suất</th><th>Giá trị</th>
<th>Văn bản quyết định</th><th>Ngày áp dụng</th></tr>
<tr><td>Lãi suất tái chiết khấu</td><td>3,000%</td><td>1123/QĐ-NHNN ngày 16/06/2023</td><td>19/03/2023</td></tr>
<tr><td>Lãi suất tái cấp vốn</td><td>4,500%</td><td>1123/QĐ-NHNN ngày 16/06/2023</td><td>19/03/2023</td></tr></table>
<h3><a href="/x">Lãi suất thị trường liên ngân hàng</a></h3><div>Ngày áp dụng: <strong>19/11/2026</strong></div>
<table><tr><th>Thời hạn</th><th>Lãi suất BQ liên Ngân hàng (% năm)</th><th>Doanh số (Tỷ đồng)</th></tr>
<tr><td>Qua đêm</td><td>4,68</td><td>876.147,0</td></tr><tr><td>1 Tuần</td><td>4,8</td><td>15.911,0</td></tr>
<tr><td>3 Tháng</td><td>7,85</td><td>14.268,0</td></tr></table><p>Ghi chú: null</p>"""


def test_ty_gia_trung_tam_lay_ngay_ap_dung_lam_ngay_cong_bo():
    assert ms.parse_sbv_central_rate(SBV_PAGE) == ("2026-11-20", 25659.0)
    obs = ms.fetch_sbv(fake_get({ms.SBV_RATE_URL: SBV_PAGE.encode(), ms.SBV_POLICY_URL: SBV_POLICY_PAGE.encode()}))
    assert (obs[0].series, obs[0].period, obs[0].value, obs[0].published) == ("vn_central_rate", "2026-11-20", 25659.0, "2026-11-20")


def test_lai_suat_nhnn_va_lien_ngan_hang():
    assert ms.parse_sbv_policy_rates(SBV_POLICY_PAGE) == {"tái chiết khấu": (3.0, "2023-06-16", "2023-03-19"),
                                                          "tái cấp vốn": (4.5, "2023-06-16", "2023-03-19")}
    day, tenors = ms.parse_sbv_interbank(SBV_POLICY_PAGE)
    assert day == "2026-11-19" and tenors == {"Qua đêm": (4.68, 876147.0), "1 Tuần": (4.8, 15911.0), "3 Tháng": (7.85, 14268.0)}
    obs = {o.series: o for o in ms.fetch_sbv(fake_get({ms.SBV_RATE_URL: SBV_PAGE.encode(),
                                                       ms.SBV_POLICY_URL: SBV_POLICY_PAGE.encode()}))}
    # trang ghi áp dụng 19/03/2023, trước ngày ký 16/06/2023: lấy ngày áp dụng theo bảng quyết định; công bố là ngày ký
    refi = obs["vn_refi_rate"]
    assert (refi.period, refi.value, refi.published) == ("2023-06-19", 4.5, "2023-06-16")
    assert obs["vn_rediscount_rate"].period == "2023-06-19"
    ib = obs["vn_interbank_on"]
    assert (ib.period, ib.value, ib.published) == ("2026-11-19", 4.68, "2026-11-19")
    assert (obs["vn_rediscount_rate"].value, obs["vn_interbank_1w"].value) == (3.0, 4.8)
    assert "vn_interbank_1m" not in obs                      # bảng ngày đó không có kỳ hạn 1 tháng: bỏ qua


def test_trang_lai_suat_thieu_bang_thi_bao_loi():
    with pytest.raises(ValueError):
        ms.parse_sbv_policy_rates("<p>Lãi suất tái chiết khấu 3,000% 1/QĐ-NHNN ngày 01/01/2023 01/01/2023</p>")
    with pytest.raises(ValueError):
        ms.parse_sbv_interbank("<p>Trang bảo trì</p>")


def test_trang_nhnn_khong_co_ty_gia_thi_bao_loi():
    with pytest.raises(ValueError):
        ms.parse_sbv_central_rate("<p>Trang bảo trì</p>")


def test_ty_gia_vietcombank():
    xml = """<ExrateList><DateTime>11/20/2026 8:44:23 PM</DateTime>
    <Exrate CurrencyCode="AUD" Buy="16,743.86" Transfer="16,912.99" Sell="17,455.16" />
    <Exrate CurrencyCode="USD" Buy="25,570.00" Transfer="25,600.00" Sell="25,980.00" /></ExrateList>"""
    assert ms.parse_vcb_usd(xml) == ("11/20/2026 8:44:23 PM", 25600.0, 25980.0)


def test_link_giu_thu_tu_va_bo_trung():
    page = '<a href="https://x/a.xlsx">1</a><a href="https://x/b.pdf">2</a><a href="https://x/a.xlsx">3</a>'
    assert ms.links(page, r"\.(xlsx?|pdf)$") == ["https://x/a.xlsx", "https://x/b.pdf"]


# Rút gọn từ file Excel của Cục Thống kê (CPI tháng 10/2026, báo cáo tháng 10/2026, báo cáo quý II/2026)
CPI_ROWS = [
    ["Biểu 1", None, None, None, None, None],
    ["Tháng 10 năm 2026", None, None, None, None, None],
    [None, "CHỈ SỐ GIÁ THÁNG 10 NĂM 2026 SO VỚI:", None, None, None, "Bình quân 10 tháng"],
    [None, "Kỳ gốc\nnăm 2024", "Tháng 10\nnăm 2025", "Tháng 12\nnăm 2025", "Tháng 9\nnăm 2026", None],
    ["CHỈ SỐ GIÁ TIÊU DÙNG", 108.878355, 105.085098, 104.410323, 100.204, 104.574565],
]
XK_ROWS = [
    ["14. Hàng hóa xuất khẩu", None, None, None, None, None, None],
    [None, None, "Sơ bộ", None, None, None, None],
    [None, None, "Tháng 10", None, None, "10 tháng ", None],
    [None, None, "năm 2026", None, None, "năm 2026", None],
    [None, None, "Lượng", "Trị giá", None, "Lượng", "Trị giá"],
    [None, None, None, None, None, None, None],
    ["TỔNG TRỊ GIÁ", None, None, 64670.426411, None, None, 499234.889004],
]
GDP_ROWS = [
    ["2. Tổng sản phẩm trong nước", None, None, None, None, None, None],
    [None, None, "Sơ bộ", "Ước tính", "Cộng dồn ", "So với cùng kỳ", None],
    [None, None, "quý I", "quý II", "6 tháng", "năm trước (%)", None],
    [None, None, "năm", "năm", "năm", "Quý I", "Quý II"],
    [None, None, "2026", "2026", "2026", "năm", "năm"],
    [None, None, None, None, None, "2026", "2026"],
    ["TỔNG SỐ", None, 2592640.17, 2854515.46, 5447155, 107.93956305388595, 108.39239041393938],
]


def test_cpi_so_cung_ky_tu_excel():
    assert ms.parse_nso_cpi_table(CPI_ROWS) == ("2026-10", 5.0851)


def test_cpi_thieu_cot_so_cung_ky_thi_bao_loi():
    with pytest.raises(ValueError):
        ms.parse_nso_cpi_table([["Tháng 10 năm 2026"], [None, "Tháng 9\nnăm 2026"], ["CHỈ SỐ GIÁ TIÊU DÙNG", 100.2]])


def test_xuat_khau_lay_cot_thang_khong_lay_luy_ke():
    assert ms.parse_nso_trade_sheet(XK_ROWS) == (2026, 10, 64670.426411)


def test_xuat_khau_khong_thay_cot_thang_thi_bao_loi():
    rows = [r[:2] for r in XK_ROWS]
    with pytest.raises(ValueError):
        ms.parse_nso_trade_sheet(rows)


def test_gdp_so_cung_ky_theo_quy():
    assert ms.parse_nso_gdp_sheet(GDP_ROWS) == [(2026, 1, 7.9396), (2026, 2, 8.3924)]


def test_gdp_khong_lay_cot_gia_tri_tuyet_doi():
    rows = [r[:5] for r in GDP_ROWS]   # bỏ khối so cùng kỳ
    with pytest.raises(ValueError):
        ms.parse_nso_gdp_sheet(rows)


def imf_body(periods: list[str], values: list[str]) -> dict:
    return {"dataSets": [{"series": {"0:0:0": {"observations": {str(i): [v] for i, v in enumerate(values)}}}}],
            "structure": {"dimensions": {"observation": [{"values": [{"id": p} for p in periods]}]}}}


def test_imf_tang_dan_theo_ky_va_boc_data():
    body = imf_body(["2026-M08", "2026-M07", "2026-M09"], ["107.99", "107.5", "108.66"])
    assert ms.parse_imf(body) == [("2026-M07", 107.5), ("2026-M08", 107.99), ("2026-M09", 108.66)]
    assert ms.parse_imf({"data": body}) == ms.parse_imf(body)
    with pytest.raises(ValueError):
        ms.parse_imf({"dataSets": [{"series": {}}], "structure": {}})


def test_imf_doi_ky_va_tinh_cpi_so_cung_ky():
    months = [f"{y}-M{m:02d}" for y in (2025, 2026) for m in range(1, 13)][:21]       # 01/2025 .. 09/2026
    cpi = [str(100 + i) for i in range(21)]
    pages = {f"{ms.IMF}/{ms.IMF_KEYS['cpi_index']}": json.dumps(imf_body(months, cpi)).encode()}
    for key in ("vn_usd_avg", "vn_central_rate", "vn_exports", "vn_imports"):
        pages[f"{ms.IMF}/{ms.IMF_KEYS[key]}"] = json.dumps(imf_body(["2026-M07"], ["53095000000"])).encode()
    obs = ms.fetch_imf(2026, fake_get(pages))
    cpi_yoy = [(o.period, o.value) for o in obs if o.series == "vn_cpi_yoy"]
    assert cpi_yoy[0] == ("2026-01-31", 12.0)            # 112 / 100 - 1
    assert cpi_yoy[-1] == ("2026-09-30", round((120 / 108 - 1) * 100, 4))
    assert all(o.published is None for o in obs)          # IMF không ghi ngày công bố
    [exp] = [o for o in obs if o.series == "vn_exports"]
    assert (exp.period, exp.value) == ("2026-07-31", 53095.0)   # triệu USD


def test_fred_bo_ngay_khong_co_so_va_doi_ve_cuoi_ky():
    monthly = {"PCEPILFE": "131.48", "CPIAUCSL": "337.2", "CPILFESL": "340.1", "UNRATE": "4.6", "PAYEMS": "159000"}

    def page(sid: str) -> bytes:
        rows = {**{s: [{"date": "2026-10-01", "value": v}] for s, v in monthly.items()}, "A191RL1Q225SBEA": [{"date": "2026-07-01", "value": "4.3"}]}
        return json.dumps({"observations": rows.get(sid, [{"date": "2026-11-17", "value": "84.10"},
                                                          {"date": "2026-11-18", "value": "."}])}).encode()

    def get(url: str, accept: str) -> bytes:
        assert "api_key=K" in url
        return page(url.split("series_id=")[1].split("&")[0])

    obs = ms.fetch_fred("K", "2026-01-01", get)
    assert {(o.series, o.period, o.value) for o in obs} == {
        ("brent", "2026-11-17", 84.10), ("wti", "2026-11-17", 84.10), ("us_core_pce_index", "2026-10-31", 131.48),
        ("us_cpi_index", "2026-10-31", 337.2), ("us_core_cpi_index", "2026-10-31", 340.1), ("us_unrate", "2026-10-31", 4.6),
        ("us_payrolls", "2026-10-31", 159000.0),
        ("us_gdp_qoq", "2026-09-30", 4.3)}


TREASURY_CSV = '''Date,"1 Mo","1.5 Month","3 Mo","2 Yr","10 Yr","30 Yr"
12/24/2026,4.35,4.44,4.46,4.85,5.04,5.43
12/23/2026,4.35,4.42,,4.86,5.03,5.42
'''


def test_loi_suat_bo_tai_chinh_my():
    assert ms.parse_treasury("\ufeff" + TREASURY_CSV) == [
        ("us_3m", "2026-12-24", 4.46), ("us_2y", "2026-12-24", 4.85), ("us_10y", "2026-12-24", 5.04),
        ("us_2y", "2026-12-23", 4.86), ("us_10y", "2026-12-23", 5.03)]          # ô trống bỏ qua, không thành 0
    with pytest.raises(ValueError, match="thiếu cột 10 Yr"):
        ms.parse_treasury(TREASURY_CSV.replace("10 Yr", "Ten"))
    with pytest.raises(ValueError, match="thiếu cột"):
        ms.parse_treasury("<html><body>Access denied</body></html>")


def test_loi_suat_dau_nam_chua_co_file_nam_moi():
    def get(url: str, accept: str) -> bytes:
        if "/2027/" in url:
            raise urllib.error.HTTPError(url, 404, "Not Found", None, None)
        return TREASURY_CSV.encode()

    assert {o.period for o in ms.fetch_treasury(2026, 2027, get)} == {"2026-12-23", "2026-12-24"}
    with pytest.raises(urllib.error.HTTPError):      # năm trước cũng không có: đường dẫn đã đổi, phải báo lỗi
        ms.fetch_treasury(2027, 2028, get)


def test_lai_suat_fed_tu_fed_new_york():
    data = {"refRates": [{"effectiveDate": "2026-12-23", "type": "EFFR", "percentRate": 4.14},
                         {"effectiveDate": "2026-12-22", "type": "EFFR", "percentRate": 4.13},
                         {"effectiveDate": "2026-12-21", "type": "EFFR"},
                         {"effectiveDate": "2026-12-23", "type": "OBFR", "percentRate": 4.10}]}
    assert ms.parse_nyfed_effr(data) == [("2026-12-22", 4.13), ("2026-12-23", 4.14)]
    with pytest.raises(ValueError, match="Fed New York"):
        ms.fetch_nyfed("2026-12-01", "2026-12-26", lambda u, a: b'{"refRates": []}')


def test_ty_gia_va_chi_so_usd_h10():
    row = '<tr><th id="r1" headers="a1"> {} </th> <td headers="a2 a1 r1">      {}      </td></tr>'
    page = "<h1>Data as of 21-DEC-26</h1><table>" + "".join(row.format(*r) for r in (
        ("31-DEC-99", "9.9"), ("3-JAN-00", "1.0155"), ("25-DEC-26", "ND"), ("18-DEC-26", "1.0693"))) + "</table>"
    assert ms.parse_h10(page) == [("1999-12-31", 9.9), ("2000-01-03", 1.0155), ("2026-12-18", 1.0693)]
    obs = ms.fetch_h10("2026-01-01", lambda u, a: page.encode())
    assert {(o.series, o.period, o.value, o.source) for o in obs} == {
        (k, "2026-12-18", 1.0693, "fed") for k in ("eur_usd", "usd_cny", "usd_jpy", "usd_broad")}
    with pytest.raises(ValueError, match="H.10"):
        ms.parse_h10("<html>Page not found</html>")


def test_bls_bo_so_ca_nam_va_thang_khong_cong_bo():
    asked = []

    def post(url: str, body: dict) -> bytes:
        asked.append((body["startyear"], body["endyear"]))
        assert body["seriesid"] == list(ms.BLS_SERIES)
        rows = [{"year": body["endyear"], "period": "M11", "value": "337.196"}, {"year": body["endyear"], "period": "M10", "value": "-"},
                {"year": body["endyear"], "period": "M13", "value": "321.943"}]
        return json.dumps({"status": "REQUEST_SUCCEEDED", "message": [],
                           "Results": {"series": [{"seriesID": s, "data": rows} for s in body["seriesid"]]}}).encode()

    obs = ms.fetch_bls(2015, 2026, post)
    assert asked == [("2015", "2024"), ("2025", "2026")]                 # tối đa 10 năm một lượt
    assert {(o.period, o.value) for o in obs} == {("2024-11-30", 337.196), ("2026-11-30", 337.196)}
    assert {o.series for o in obs} == set(ms.BLS_SERIES.values())
    with pytest.raises(ValueError, match="daily threshold"):
        ms.parse_bls({"status": "REQUEST_NOT_PROCESSED", "message": ["daily threshold reached"], "Results": {}})


def test_moi_chuoi_the_gioi_mot_nguon():
    world = {k: s.sources for k, s in SERIES.items() if s.region == "world"}
    assert world == {k: (src,) for k, (src, _) in ms.ORIGIN_IDS.items()}
    assert set(ms.FRED_SERIES.values()) == {"brent", "wti", "us_core_pce_index", "us_gdp_qoq", *ms.BLS_SERIES.values()}


def test_khong_dung_chuoi_fred_co_ban_quyen():
    """Bốn chuỗi mà ghi chú trên FRED có chữ Copyright (docs/macro.md#bản-quyền, #84): không tải, không có trong danh mục."""
    assert not {"VIXCLS", "ECBDFR", "PCOPPUSDM", "PIORECRUSDM"} & set(ms.FRED_SERIES)
    gone = {"vix", "ecb_rate", "copper", "iron_ore"}
    assert not gone & set(SERIES) and not gone & set(INDICATORS)
    assert {b for k in CATALOG["world"] for b in INDICATORS[k].base} <= set(ms.ORIGIN_IDS)


def test_so_thang_cham():
    today = date(2026, 11, 20)
    assert ms.months_behind("2026-M09", today) == 2
    assert ms.months_behind("2026-08-31", today) == 3
    assert ms.months_behind("2026-Q2", today) == 5
    assert ms.months_behind("2025", today) == 11
    assert ms.months_behind("không rõ", today) is None


def test_ngay_ap_dung_truoc_ngay_ky():
    assert ms.policy_applied("2023-06-16", "2023-03-19") == "2023-06-19"     # có trong bảng quyết định
    assert ms.policy_applied("2027-01-05", "2026-12-01") == "2027-01-05"     # chưa có: lấy ngày ký
    assert ms.policy_applied("2027-01-05", "2027-01-06") == "2027-01-06"


def test_lich_su_lai_suat_dieu_hanh_chi_ghi_lan_doi():
    """Mỗi lần mức đổi một kỳ; 313/QĐ-NHNN (15/03/2023) chỉ đổi tái chiết khấu nên tái cấp vốn không có kỳ đó."""
    obs = ms.sbv_policy_history()
    refi = [(o.period, o.value, o.published) for o in obs if o.series == "vn_refi_rate"]
    assert refi[0] == ("2014-03-18", 6.5, "2014-03-17") and refi[-1] == ("2023-06-19", 4.5, "2023-06-16")
    assert len(refi) == 11 and "2023-03-15" not in [p for p, *_ in refi]
    redis = {o.period: o.value for o in obs if o.series == "vn_rediscount_rate"}
    assert redis["2023-03-15"] == 3.5 and "2023-04-03" not in redis and redis["2023-06-19"] == 3.0
    assert all(o.published <= o.period for o in obs)                     # ký trước hoặc cùng ngày áp dụng
    # bảng khớp với mức trang NHNN đang ghi
    now = ms.parse_sbv_policy_rates(SBV_POLICY_PAGE)
    assert (refi[-1][1], redis["2023-06-19"]) == (now["tái cấp vốn"][0], now["tái chiết khấu"][0])


def test_ngay_cong_bo_pmi_la_ngay_lam_viec_dau_thang_sau():
    assert ms.pmi_release_day("2025-11") == "2025-12-01"          # thứ Hai
    assert ms.pmi_release_day("2026-10") == "2026-11-02"          # 01/11 là Chủ nhật
    assert ms.pmi_release_day("2025-12") == "2026-01-02"          # bỏ ngày 01/01


def test_lich_su_pmi_24_thang_lien_tiep():
    obs = ms.pmi_history()
    periods = [o.period for o in obs]
    assert len(obs) == 25 and periods == sorted(periods) and len(set(periods)) == 25
    assert (periods[0], periods[-1]) == ("2024-11-30", "2026-11-30")
    assert all(o.series == "vn_pmi" and o.source == "spglobal" and o.published_est and o.published > o.period for o in obs)
    assert all(40 < o.value < 60 for o in obs)
    # bản tin tháng 11/2026: tháng thứ 17 liên tiếp trên 50 (từ 07/2025); S&P Global công bố một chữ số thập phân
    assert [o.value > 50 for o in obs][-17:] == [True] * 17 and obs[-18].value < 50
    assert obs[-1].value == 52.1 and obs[-1].published == "2026-12-01"


def test_nhap_tay_chi_chuoi_cho_phep():
    o = ms.manual_observation("vn_pmi", "2026-11", "52,0", "2026-12-01")
    assert (o.period, o.value, o.published, o.published_est) == ("2026-11-30", 52.0, "2026-12-01", False)
    for args in (("vn_cpi_yoy", "2026-11", "3,1", "2026-12-06"), ("vn_pmi", "2026-13", "52", "2027-01-04"),
                 ("vn_pmi", "2026-11", "52", "2026-11-15")):
        with pytest.raises(ValueError):
            ms.manual_observation(*args)


def test_nhap_tay_lai_suat_huy_dong():
    o = ms.manual_observation("vn_deposit_12m", "2026-10", "4,7", "2026-11-03")
    assert (o.series, o.period, o.value, o.source) == ("vn_deposit_12m", "2026-10-31", 4.7, "banks")

def test_ty_gia_trung_tam_cuoi_thang_tu_imf():
    pages = {f"{ms.IMF}/{ms.IMF_KEYS[k]}": json.dumps(imf_body(["2026-M07", "2026-M08"], ["25500", "25610"])).encode()
             for k in ("cpi_index", "vn_usd_avg", "vn_central_rate", "vn_exports", "vn_imports")}
    obs = [(o.period, o.value, o.source) for o in ms.fetch_imf(2026, fake_get(pages)) if o.series == "vn_central_rate"]
    assert obs == [("2026-07-31", 25500.0, "imf"), ("2026-08-31", 25610.0, "imf")]
    assert ms.IMF_KEYS["vn_central_rate"].endswith("XDC_USD.EOP_RT.M")       # cuối tháng, không phải bình quân
    # trước 2016 chưa có tỷ giá trung tâm: không lấy
    old = {f"{ms.IMF}/{ms.IMF_KEYS[k]}": json.dumps(imf_body(["2015-M12", "2016-M01"], ["21890", "22000"])).encode()
           for k in ("cpi_index", "vn_usd_avg", "vn_central_rate", "vn_exports", "vn_imports")}
    assert [o.period for o in ms.fetch_imf(2015, fake_get(old)) if o.series == "vn_central_rate"] == ["2016-01-31"]


def test_lich_su_gdp_theo_quy():
    everything = ms.gdp_history()
    obs = [o for o in everything if o.series == "vn_gdp_yoy"]
    annual = {o.period[:4]: o.value for o in everything if o.series == "vn_gdp_annual"}
    assert list(annual) == [str(y) for y in range(2016, 2026)] and ms.gdp_first_year() == 2016
    keys = [(o.period, o.published) for o in obs]
    assert len(keys) == len(set(keys)) == 43                                   # 2016 – quý III/2026
    assert all(o.series == "vn_gdp_yoy" and o.source == "nso" and not o.published_est for o in obs)
    # công bố cùng lúc với báo cáo quý cuối của năm (trước 2023 là cuối tháng 12, nên có thể trước ngày cuối quý)
    assert all(o.published[:4] in (o.period[:4], str(int(o.period[:4]) + 1)) for o in obs)
    by = {o.period: o.value for o in obs}
    assert by["2021-09-30"] == -6.02 and by["2022-09-30"] == 13.71 and by["2026-09-30"] == 9.95
    # trung bình bốn quý gần số cả năm của cùng báo cáo (số năm có trọng số theo quy mô quý, quý IV lớn hơn nên lệch
    # tới 0,18 điểm năm 2017): nhập nhầm năm hay nhầm số thì lệch xa hơn
    for year, whole in annual.items():
        quarters = [v for p, v in by.items() if p.startswith(year)]
        assert len(quarters) == 4 and abs(sum(quarters) / 4 - whole) < 0.25, year


def test_gdp_ca_nam_tu_world_bank():
    body = json.dumps([{"page": 1}, [{"date": "2025", "value": 8.0213}, {"date": "2024", "value": 7.04},
                                     {"date": "2026", "value": None}]]).encode()
    obs = ms.fetch_worldbank(2024, 2026, fake_get({"https://api.worldbank.org/": body}))
    assert [(o.series, o.period, o.value) for o in obs] == [("vn_gdp_annual", "2024-12-31", 7.04),
                                                             ("vn_gdp_annual", "2025-12-31", 8.0213)]
    with pytest.raises(ValueError):
        ms.fetch_worldbank(2024, 2026, fake_get({"https://api.worldbank.org/": b'[{"message": "x"}]'}))
    usd = json.dumps([{"page": 1}, [{"date": "2024", "value": 476_300_000_000.0}]]).encode()
    [o] = ms.fetch_worldbank(2024, 2026, fake_get({"https://api.worldbank.org/v2/country/VN/indicator/NY.GDP.MKTP.CD": usd}),
                             indicator="NY.GDP.MKTP.CD")
    assert (o.series, o.period, o.value, o.source) == ("vn_gdp_usd", "2024-12-31", 476.3, "worldbank")


def test_nhap_tay_gdp_theo_thang_cuoi_quy():
    o = ms.manual_observation("vn_gdp_yoy", "2026-12", "8,9", "2027-01-05")
    assert (o.series, o.period, o.value, o.source) == ("vn_gdp_yoy", "2026-12-31", 8.9, "nso")
    with pytest.raises(ValueError):
        ms.manual_observation("vn_gdp_yoy", "2026-11", "8,9", "2027-01-05")


SITEMAP_INDEX = """<?xml version="1.0"?><sitemapindex>
<sitemap><loc>https://www.nso.gov.vn/en/wp-sitemap-posts-post-1.xml</loc></sitemap>
<sitemap><loc>https://www.nso.gov.vn/wp-sitemap-posts-post-10.xml</loc></sitemap>
<sitemap><loc>https://www.nso.gov.vn/wp-sitemap-posts-post-2.xml</loc></sitemap>
<sitemap><loc>https://www.nso.gov.vn/wp-sitemap-posts-page-1.xml</loc></sitemap>
</sitemapindex>"""
SITEMAP_POSTS = """<urlset>
<url><loc>https://www.nso.gov.vn/bai-top/2026/09/bao-cao-tinh-hinh-kinh-te-xa-hoi-thang-tam-va-8-thang-nam-2026/</loc></url>
<url><loc>https://www.nso.gov.vn/tin-tuc-thong-ke/2026/10/bao-cao-tinh-hinh-kinh-te-xa-hoi-quy-iii-va-9-thang-nam-2026/</loc></url>
<url><loc>https://www.nso.gov.vn/tin-tuc-khac/2026/10/nhung-tin-hieu-tich-cuc-cua-thi-truong-lao-dong/</loc></url>
</urlset>"""
REPORT_LISTING = """<a href="https://www.nso.gov.vn/bai-top/2026/11/bao-cao-tinh-hinh-kinh-te-xa-hoi-thang-muoi-va-10-thang-nam-2026/">T10</a>
<a href="https://www.nso.gov.vn/bai-top/2026/09/bao-cao-tinh-hinh-kinh-te-xa-hoi-thang-tam-va-8-thang-nam-2026/">T8</a>"""


def test_sitemap_cuc_thong_ke():
    assert ms.parse_sitemap_index(SITEMAP_INDEX) == ["https://www.nso.gov.vn/wp-sitemap-posts-post-2.xml",
                                                    "https://www.nso.gov.vn/wp-sitemap-posts-post-10.xml"]
    assert [u.split("/")[4] + "/" + u.split("/")[5] for u in ms.report_articles(REPORT_LISTING, SITEMAP_POSTS)] == [
        "2026/11", "2026/10", "2026/09"]


def test_danh_sach_bao_cao_gop_sitemap_co_bao_cao_quy_thieu_tren_trang_danh_sach():
    """Báo cáo quý III/2026 không có trên trang danh sách (chỉ có trong sitemap): vẫn lấy được, đúng thứ tự."""
    get = fake_get({ms.NSO_SITEMAP: SITEMAP_INDEX.encode(), f"{ms.NSO}/wp-sitemap-posts-post-": SITEMAP_POSTS.encode()})
    out = ms.nso_report_list(get, REPORT_LISTING)
    assert len(out) == 3 and "quy-iii-va-9-thang-nam-2026" in out[1]


def test_danh_sach_bao_cao_sitemap_loi_thi_dung_trang_danh_sach():
    out = ms.nso_report_list(fake_get({}), REPORT_LISTING)            # mọi URL sitemap đều lỗi
    assert [u.split("/")[5] for u in out] == ["11", "09"]


# ---------- thử lại khi lỗi mạng tạm thời ----------

class _Body:
    def __init__(self, data: bytes) -> None:
        self.data = data

    def read(self) -> bytes:
        return self.data

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _http_get_voi(monkeypatch, outcomes):
    """Chạy `http_get` với lần gọi lần lượt trả hoặc ném theo `outcomes`; trả (kết quả, số lần gọi, số lần đợi)."""
    import urllib.error  # noqa: F401 - dùng ở nơi gọi tạo lỗi
    calls, waits = [], []

    def fake_urlopen(req, timeout):
        calls.append(1)
        out = outcomes[len(calls) - 1]
        if isinstance(out, Exception):
            raise out
        return _Body(out)

    monkeypatch.setattr(ms.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(ms.time, "sleep", waits.append)
    return calls, waits


def test_http_get_thu_lai_khi_dns_chap_chon(monkeypatch):
    import urllib.error
    calls, waits = _http_get_voi(monkeypatch, [urllib.error.URLError("No address associated with hostname"),
                                               TimeoutError("The read operation timed out"), b"ok"])
    assert ms.http_get("https://www.nso.gov.vn/x") == b"ok"
    assert len(calls) == 3 and waits == [3.0, 8.0]


def test_http_get_het_lan_thu_thi_nem_loi_cuoi(monkeypatch):
    import urllib.error
    calls, waits = _http_get_voi(monkeypatch, [urllib.error.URLError("dns")] * 3)
    with pytest.raises(urllib.error.URLError):
        ms.http_get("https://www.nso.gov.vn/x")
    assert len(calls) == 3 and len(waits) == 2          # 1 lần đầu + 2 lần thử lại


def test_http_get_loi_that_thi_khong_thu_lai(monkeypatch):
    import io
    import urllib.error
    err4 = urllib.error.HTTPError("u", 404, "Not Found", {}, io.BytesIO(b""))
    calls, waits = _http_get_voi(monkeypatch, [err4])
    with pytest.raises(urllib.error.HTTPError):
        ms.http_get("https://sbv.gov.vn/x")
    assert len(calls) == 1 and waits == []
    err5 = urllib.error.HTTPError("u", 503, "Unavailable", {}, io.BytesIO(b""))
    calls, waits = _http_get_voi(monkeypatch, [err5, b"ok"])
    assert ms.http_get("https://sbv.gov.vn/x") == b"ok" and len(calls) == 2    # 5xx thì thử lại


def test_bai_cpi_moi_o_chuyen_muc_khac_van_duoc_chon():
    """Bài CPI tháng 11/2026 ở /tin-tuc-thong-ke/: phải được chọn trước bài tháng 10 ở /du-lieu-va-so-lieu-thong-ke/."""
    listing = (
        '<a href="https://www.nso.gov.vn/du-lieu-va-so-lieu-thong-ke/2026/11/chi-so-gia-tieu-dung-thang-muoi/">T10</a>'
        '<a href="https://www.nso.gov.vn/tin-tuc-thong-ke/2026/12/chi-so-gia-tieu-dung-thang-muoi-mot/">T11</a>'
        '<a href="https://www.nso.gov.vn/tin-tuc-khac/2026/12/gia-vang/">khác</a>')
    assert ms.nso_cpi_articles(listing) == [
        "https://www.nso.gov.vn/tin-tuc-thong-ke/2026/12/chi-so-gia-tieu-dung-thang-muoi-mot/",
        "https://www.nso.gov.vn/du-lieu-va-so-lieu-thong-ke/2026/11/chi-so-gia-tieu-dung-thang-muoi/"]


CPI_ARTICLE = ("<h1>Chỉ số giá tiêu dùng tháng Mười Một và mười một tháng năm 2026</h1><p>Chỉ số giá tiêu dùng (CPI) tháng "
               "Mười Một giảm 1,41% so với tháng trước; tăng 2,94% so với tháng 12/2025 và tăng 3,14% so với cùng kỳ năm "
               "trước.</p>")


def test_cpi_doc_tu_cau_mo_dau_khi_file_excel_bi_go():
    """File Excel kèm bài CPI trả 404: lấy số so cùng kỳ ở câu mở đầu, kỳ là tháng liền trước tháng đăng."""
    art = "https://www.nso.gov.vn/tin-tuc-thong-ke/2026/12/chi-so-gia-tieu-dung-thang-muoi-mot/"
    assert ms.parse_nso_cpi_text(CPI_ARTICLE, art) == ("2026-11", 3.14)
    with pytest.raises(ValueError):   # tháng trong câu không khớp tháng đăng bài: không ghi sai kỳ
        ms.parse_nso_cpi_text(CPI_ARTICLE, art.replace("2026/12", "2027/01"))


def test_nso_mot_phan_loi_van_tra_phan_con_lai():
    """File Excel CPI và báo cáo tháng bị gỡ: CPI lấy từ câu mở đầu, phần xuất nhập khẩu lỗi không chặn CPI."""
    art = "https://www.nso.gov.vn/tin-tuc-thong-ke/2026/12/chi-so-gia-tieu-dung-thang-muoi-mot/"
    pages = {ms.NSO_CPI_LIST: f'<a href="{art}">T11</a>'.encode(),
             art: (CPI_ARTICLE + '<a href="https://www.nso.gov.vn/wp-content/uploads/x.xlsx">xlsx</a>').encode()}

    def get(url, accept):
        if url in pages:
            return pages[url]
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    obs = ms.fetch_nso(get)
    assert [(o.series, o.period, o.value) for o in obs] == [("vn_cpi_yoy", "2026-11-30", 3.14)]


def test_nso_ca_ba_phan_loi_thi_nem():
    def get(url, accept):
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    with pytest.raises(urllib.error.HTTPError):
        ms.fetch_nso(get)


TRADE_REPORT = ("<h1>Báo cáo tình hình kinh tế – xã hội tháng Mười Một và 11 tháng năm 2026</h1><p>Cán cân thương mại hàng "
                "hóa tháng Mười Một xuất siêu 4,24 tỷ USD. Kim ngạch xuất khẩu hàng hóa tháng Mười Một đạt 65,32 tỷ USD, "
                "tăng 1,0%. Kim ngạch nhập khẩu hàng hóa tháng Mười Một đạt 61,08 tỷ USD, tăng 6,5%.</p>"
                '<a href="https://www.nso.gov.vn/wp-content/uploads/2026/12/2.-Bieu-T11.xlsx">Biểu</a>')
REPORT_URL = "https://www.nso.gov.vn/bai-top/2026/12/bao-cao-tinh-hinh-kinh-te-xa-hoi-thang-muoi-mot-va-11-thang-nam-2026/"


def test_xuat_nhap_khau_doc_tu_van_ban_khi_file_bieu_bi_go():
    """Cục Thống kê gỡ file biểu tháng 11/2026 (404): số tháng lấy từ văn bản báo cáo, đơn vị triệu USD."""
    assert ms.parse_nso_trade_text(TRADE_REPORT, REPORT_URL) == (2026, 11, 65320.0, 61080.0)


def test_xuat_nhap_khau_lech_can_can_thi_bao_loi():
    bad = TRADE_REPORT.replace("xuất siêu 4,24", "xuất siêu 5,24")
    with pytest.raises(ValueError, match="không khớp cán cân"):
        ms.parse_nso_trade_text(bad, REPORT_URL)


def test_xuat_nhap_khau_sai_thang_thi_bao_loi():
    with pytest.raises(ValueError, match="kim ngạch"):
        ms.parse_nso_trade_text(TRADE_REPORT, REPORT_URL.replace("2026/12", "2027/01"))


def test_gdp_doc_tu_cau_mo_dau():
    page = "Tổng sản phẩm trong nước (GDP) quý III/2026 ước tính tăng 9,95% so với cùng kỳ năm trước, cao hơn."
    assert ms.parse_nso_gdp_text(page, "https://www.nso.gov.vn/a/2026/10/quy-iii/") == (2026, 3, 9.95)
    with pytest.raises(ValueError):
        ms.parse_nso_gdp_text(page, "https://www.nso.gov.vn/a/2027/04/quy-iii/")   # quý cũ trong bài mới: không ghi


def test_nso_bao_cao_thang_file_bieu_404_van_co_xuat_nhap_khau(monkeypatch):
    pages = {ms.NSO_REPORTS: f'<a href="{REPORT_URL}">T11</a>'.encode(), REPORT_URL: TRADE_REPORT.encode()}
    monkeypatch.setattr(ms, "nso_report_list", lambda get, listing, all_pages=False: [REPORT_URL])

    def get(url, accept):
        if url in pages:
            return pages[url]
        raise urllib.error.HTTPError(url, 404, "Not Found", None, None)

    obs = {(o.series, o.period): o.value for o in ms.fetch_nso(get)}
    assert obs == {("vn_exports", "2026-11-30"): 65320.0, ("vn_imports", "2026-11-30"): 61080.0}
