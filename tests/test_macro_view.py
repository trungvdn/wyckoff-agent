"""Trang Vĩ mô (#83): view model (wyckoff/macro_view.py) và route /api/macro*. Không gọi mạng."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_view as mv
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app


def monthly(series: str, values: list[float], year: int = 2024, month: int = 1, published: str = "2025-06-01"):
    out = []
    for i, v in enumerate(values):
        y, m = year + (month - 1 + i) // 12, (month - 1 + i) % 12 + 1
        out.append(Observation(series, period_end(y, m), v, "nso", published=published))
    return out


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


def test_chuoi_lien_tiep_va_cao_nhat():
    assert mv.streak([1, 2, 3, 4]) == {"dir": "up", "n": 3}
    assert mv.streak([5, 4, 4, 4]) == {"dir": "flat", "n": 2}
    assert mv.streak([1]) is None
    assert mv.extreme(list(range(24))) == {"kind": "max", "n": 24}
    assert mv.extreme(list(range(24, 0, -1))) == {"kind": "min", "n": 24}
    assert mv.extreme(list(range(10))) is None            # chưa đủ 24 kỳ
    assert mv.extreme([1, 3, 2] * 8) is None


def test_thay_doi_theo_loai():
    assert mv.change(5.0, 5.35, "pt") == 0.35
    assert mv.change(25000, 25250, "pct") == 1.0
    assert mv.change(-1.0, 2.0, "abs") == 3.0
    assert mv.change(None, 1.0, "pt") is None


def test_the_chi_so_dung_so_da_cong_bo_toi_ngay_hoi(store):
    store.save(monthly("vn_cpi_yoy", [3.0, 3.2, 3.5]), fetched="2025-06-01")
    store.save([Observation("vn_cpi_yoy", "2024-04-30", 3.9, "nso", published="2025-07-01")], fetched="2025-07-01")
    before = mv.card(store, "vn_cpi_yoy", "2025-06-30")
    assert before["latest"]["period"] == "2024-03-31" and before["latest"]["value"] == 3.5
    assert before["change"] == 0.3 and before["streak"] == {"dir": "up", "n": 2}
    after = mv.card(store, "vn_cpi_yoy", "2025-07-01")
    assert after["latest"]["value"] == 3.9 and after["source"] == "Cục Thống kê"
    assert after["spark"] == [3.0, 3.2, 3.5, 3.9]


def test_the_chua_co_so(store):
    c = mv.card(store, "vn_gdp_yoy", "2025-06-01")
    assert c["latest"] is None and c["spark"] == []


def test_can_can_thuong_mai_tinh_tu_xuat_nhap_khau(store):
    store.save(monthly("vn_exports", [100, 120]) + monthly("vn_imports", [90, 130]), fetched="2025-06-01")
    c = mv.card(store, "vn_trade_balance", "2025-06-01")
    assert c["latest"]["value"] == -10 and c["prev"]["value"] == 10 and c["change"] == -20


def test_so_theo_ngay_gop_thanh_thang(store):
    days = [("2025-01-02", 4.0), ("2025-01-03", 4.2), ("2025-02-03", 4.5)]
    store.save([Observation("us_10y", d, v, "fred", published=d) for d, v in days], fetched="2025-03-01")
    s = mv.series(store, "us_10y", "2025-03-01")
    assert [(p["period"], p["value"], p["count"]) for p in s["points"]] == [("2025-01-31", 4.1, 2), ("2025-02-28", 4.5, 1)]
    # tỷ giá trung tâm gộp tháng bằng ngày cuối tháng
    store.save([Observation("vn_central_rate", d, v, "sbv", published=d) for d, v in
                (("2025-01-02", 24000), ("2025-01-31", 24100))], fetched="2025-02-01")
    assert mv.series(store, "vn_central_rate", "2025-02-01")["points"][0]["value"] == 24100


def test_xem_theo_nam_va_nam_thieu_ky(store):
    store.save(monthly("vn_exports", [10.0] * 14), fetched="2025-06-01")    # 01/2024 .. 02/2025
    s = mv.series(store, "vn_exports", "2025-06-01", mode="year")
    assert [(p["period"], p["value"], p["partial"]) for p in s["points"]] == [("2024", 120.0, False), ("2025", 20.0, True)]
    cpi = mv.series(store, "vn_exports", "2025-06-01", mode="year", start="2024-07", end="2024-12")
    assert cpi["points"] == [{"period": "2024", "value": 60.0, "count": 6, "partial": True, "change": None}]
    # số đo bỏ năm thiếu kỳ: 2025 chỉ có hai tháng
    assert s["stats"]["last"]["period"] == "2024" and s["stats"]["min"]["value"] == 120.0
    assert s["stats"]["partial_excluded"] is True and cpi["stats"]["partial_excluded"] is False


def test_khoang_thoi_gian_va_so_do(store):
    store.save(monthly("vn_cpi_yoy", [3.0, 4.0, 2.0, 3.5]), fetched="2025-06-01")
    s = mv.series(store, "vn_cpi_yoy", "2025-06-01", start="2024-04", end="2024-02")   # đảo ngược thì tự đổi
    assert (s["start"], s["end"]) == ("2024-02", "2024-04")
    assert [p["value"] for p in s["points"]] == [4.0, 2.0, 3.5]
    st = s["stats"]
    assert (st["max"]["period"], st["min"]["value"], st["change"]) == ("2024-02-29", 2.0, -0.5)
    assert s["available"] == {"first": "2024-01", "last": "2024-04"}


@pytest.fixture
def client(pg_env) -> TestClient:
    return TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))


def test_api_vi_mo(client, db):
    MacroStore(db).save(monthly("vn_cpi_yoy", [3.0, 3.2]), fetched="2025-06-01")
    r = client.get("/api/macro?region=vn")
    assert r.status_code == 200
    body = r.json()
    assert body["region"] == "vn" and [c["key"] for c in body["indicators"]] == mv.DEFAULTS["vn"]
    cpi = next(c for c in body["indicators"] if c["key"] == "vn_cpi_yoy")
    assert cpi["latest"]["value"] == 3.2
    assert client.get("/api/macro?region=world").json()["indicators"][0]["key"] == "us_fed_rate"


def test_api_vi_mo_tham_so_sai(client):
    assert client.get("/api/macro?region=eu").status_code == 422
    assert client.get("/api/macro/series/khong-co").status_code == 404
    assert client.get("/api/macro/series/vn_cpi_yoy?mode=week").status_code == 422
    assert client.get("/api/macro/series/vn_cpi_yoy?start=2024-13").status_code == 422


def test_api_chuoi(client, db):
    MacroStore(db).save(monthly("vn_cpi_yoy", [3.0, 3.2, 3.4]), fetched="2025-06-01")
    s = client.get("/api/macro/series/vn_cpi_yoy?start=2024-02").json()
    assert [p["value"] for p in s["points"]] == [3.2, 3.4] and s["mode"] == "month"


def test_lai_suat_dieu_hanh_giu_muc_toi_ngay_xem(store):
    """Tái cấp vốn chỉ lưu lần đổi: mỗi tháng tới ngày xem lấy mức đang áp dụng, mức công bố sau ngày xem không dùng."""
    store.save([Observation("vn_refi_rate", "2025-01-10", 4.5, "sbv", published="2025-01-10"),
                Observation("vn_refi_rate", "2025-04-15", 4.0, "sbv", published="2025-04-20")], fetched="2025-04-20")
    s = mv.series(store, "vn_refi_rate", "2025-04-18")       # trước ngày công bố mức 4,0
    assert [(p["period"], p["value"]) for p in s["points"]] == [
        ("2025-01-31", 4.5), ("2025-02-28", 4.5), ("2025-03-31", 4.5), ("2025-04-30", 4.5)]
    c = mv.card(store, "vn_refi_rate", "2025-06-05")
    assert c["step"] is True and c["latest"]["period"] == "2025-04-15" and c["change"] == -0.5
    assert [p["value"] for p in mv.series(store, "vn_refi_rate", "2025-06-05")["points"]][-3:] == [4.0, 4.0, 4.0]
    assert c["streak"] == {"dir": "flat", "n": 2} and c["extreme"] is None


def test_di_ngang_ca_khoang_khong_phai_cao_nhat():
    assert mv.extreme([4.5] * 24) is None


def test_danh_muc_va_kiem_tra_bo_cuc(store):
    assert len(mv.DEFAULTS["vn"]) == 8 and len(mv.DEFAULTS["world"]) == 8   # Việt Nam 8 thẻ từ 18/12/2026
    for region in mv.REGIONS:
        assert set(mv.DEFAULTS[region]) <= set(mv.CATALOG[region]) and all(k in mv.INDICATORS for k in mv.CATALOG[region])
    assert mv.valid_cards("vn", ["vn_imports", "vn_cpi_yoy"]) == ["vn_imports", "vn_cpi_yoy"]
    for bad in ([], ["vn_cpi_yoy", "vn_cpi_yoy"], ["vix"]):
        with pytest.raises(ValueError):
            mv.valid_cards("vn", bad)
    # mã đã bỏ khỏi danh mục trong bố cục cũ thì bỏ qua; không còn mã nào thì về mặc định
    o = mv.overview(store, "vn", "2025-06-01", ["da_bo", "vn_imports"])
    assert o["layout"]["cards"] == ["vn_imports"] and o["layout"]["custom"] is True
    assert mv.overview(store, "vn", "2025-06-01", ["da_bo"])["layout"]["cards"] == mv.DEFAULTS["vn"]


def test_the_pmi_trong_danh_muc_viet_nam():
    assert "vn_pmi" in mv.DEFAULTS["vn"] and "vn_imports" in mv.DEFAULTS["vn"]   # 8 thẻ mặc định từ 18/12/2026
    ind = mv.INDICATORS["vn_pmi"]
    assert (ind.unit, ind.change, ind.freq) == ("điểm", "abs", "M") and "50" in ind.desc


def test_the_lai_suat_huy_dong_trong_danh_muc_viet_nam(store):
    assert "vn_deposit_12m" in mv.CATALOG["vn"] and "vn_deposit_12m" not in mv.DEFAULTS["vn"]
    ind = mv.INDICATORS["vn_deposit_12m"]
    assert (ind.unit, ind.change, ind.freq) == ("%", "pt", "M") and "12 tháng" in ind.desc
    # chưa có số: thẻ hiện "chưa có số liệu", không lỗi
    o = mv.overview(store, "vn", "2026-11-21", ["vn_deposit_12m"])
    assert o["indicators"][0]["latest"] is None
    store.save([Observation("vn_deposit_12m", "2026-10-31", 4.7, "banks", published="2026-11-03"),
                Observation("vn_deposit_12m", "2026-11-30", 4.6, "banks", published="2026-12-03")], fetched="2026-12-03")
    card = mv.overview(store, "vn", "2026-11-21", ["vn_deposit_12m"])["indicators"][0]
    assert card["latest"]["value"] == 4.7 and card["source"] == "Biểu lãi suất ngân hàng"   # tháng 11 chưa công bố tới ngày xem

def test_gdp_theo_nam_dung_so_ca_nam(store):
    q = [Observation("vn_gdp_yoy", period_end(y, m), v, "nso", published="2026-10-03")
         for y, m, v in ((2025, 3, 7.0), (2025, 6, 8.0), (2025, 9, 8.0), (2025, 12, 9.0), (2026, 3, 8.0), (2026, 6, 9.0))]
    a = [Observation("vn_gdp_annual", f"{y}-12-31", v, "worldbank", published=p)
         for y, v, p in ((2015, 6.99, "2016-07-01"), (2025, 8.02, "2026-11-01"))]
    store.save(q + a, fetched="2026-10-03")
    s = mv.series(store, "vn_gdp_yoy", "2026-11-21", mode="year")
    assert [(p["period"], p["value"], p["partial"], p.get("annual", False)) for p in s["points"]] == [
        ("2015", 6.99, False, True), ("2025", 8.02, False, True), ("2026", 8.5, True, False)]
    assert s["available"]["first"] == "2015-01"
    # trước ngày World Bank có số 2025: gộp bốn quý
    early = mv.series(store, "vn_gdp_yoy", "2026-10-05", mode="year", start="2025-01")
    assert early["points"][0] == {"period": "2025", "value": 8.0, "count": 4, "partial": False, "bar": None, "change": None}
    # khoảng cắt giữa năm: gộp các quý trong khoảng, không lấy số cả năm
    half = mv.series(store, "vn_gdp_yoy", "2026-11-21", mode="year", start="2025-07", end="2025-12")
    assert half["points"] == [{"period": "2025", "value": 8.5, "count": 2, "partial": True, "change": None, "bar": None}]
    # theo tháng không có số cả năm
    month = mv.series(store, "vn_gdp_yoy", "2026-11-21")
    assert [p["period"] for p in month["points"]][0] == "2025-03-31" and month["available"]["first"] == "2025-03"


def test_ty_gia_trung_tam_noi_lich_su_cuoi_thang(store):
    store.save([Observation("vn_central_rate", "2026-07-31", 25500.0, "imf", published="2026-10-15"),
                Observation("vn_central_rate", "2026-08-31", 25610.0, "imf", published="2026-11-14"),
                Observation("vn_central_rate", "2026-11-20", 25659.0, "sbv", published="2026-11-20"),
                Observation("vn_central_rate", "2026-11-21", 25661.0, "sbv", published="2026-11-21")],
               fetched="2026-11-21")
    s = mv.series(store, "vn_central_rate", "2026-11-21")
    assert [(p["period"], p["value"]) for p in s["points"]] == [
        ("2026-07-31", 25500.0), ("2026-08-31", 25610.0), ("2026-11-30", 25661.0)]
    y = mv.series(store, "vn_central_rate", "2026-11-21", mode="year")
    assert y["points"] == [{"period": "2026", "value": 25661.0, "count": 3, "partial": True, "change": None}]
    c = mv.card(store, "vn_central_rate", "2026-11-21")
    assert c["source"] == "NHNN" and c["spark"] == [25500.0, 25610.0, 25661.0]


def test_gdp_theo_nam_co_cot_ty_usd(store):
    store.save([Observation("vn_gdp_yoy", period_end(2025, m), 8.0, "nso", published="2026-01-05") for m in (3, 6, 9, 12)]
               + [Observation("vn_gdp_annual", "2025-12-31", 8.02, "nso", published="2026-01-05"),
                  Observation("vn_gdp_usd", "2024-12-31", 476.3, "worldbank", published="2025-07-01"),
                  Observation("vn_gdp_usd", "2025-12-31", 514.7, "worldbank", published="2026-07-01")],
               fetched="2026-07-01")
    y = mv.series(store, "vn_gdp_yoy", "2026-11-21", mode="year")
    assert y["bar"] == {"key": "vn_gdp_usd", "name": "Quy mô GDP", "unit": "tỷ USD"}
    assert [(p["period"], p["value"], p["bar"]) for p in y["points"]] == [("2025", 8.02, 514.7)]
    # trước ngày World Bank công bố năm 2025: chưa có cột
    assert mv.series(store, "vn_gdp_yoy", "2026-06-30", mode="year")["points"][0]["bar"] is None
    # theo tháng và chỉ số khác không có cột
    assert mv.series(store, "vn_gdp_yoy", "2026-11-21")["bar"] is None
    assert "bar" not in mv.series(store, "vn_gdp_yoy", "2026-11-21")["points"][0]
    assert mv.series(store, "vn_cpi_yoy", "2026-11-21", mode="year")["bar"] is None


def test_nhan_moi_trong_muoi_ngay_ke_tu_ngay_cong_bo(store):
    store.save([Observation("vn_cpi_yoy", "2026-10-31", 3.6, "nso", published="2026-11-06")], fetched="2026-11-06")
    fresh = lambda day: mv.card(store, "vn_cpi_yoy", day)["fresh"]       # noqa: E731
    assert fresh("2026-11-06") and fresh("2026-11-15")                    # ngày công bố và 9 ngày sau
    assert not fresh("2026-11-16") and not fresh("2026-12-20")            # ngày thứ 11 trở đi hết nhãn


def test_chuoi_theo_ngay_khong_gan_nhan_moi(store):
    store.save([Observation("us_10y", "2026-11-20", 5.0, "fred", published="2026-11-20")], fetched="2026-11-20")
    assert mv.card(store, "us_10y", "2026-11-20")["fresh"] is False       # đổi mỗi ngày: nhãn luôn bật thì vô nghĩa
    assert mv.card(store, "vn_cpi_yoy", "2026-11-20")["fresh"] is False   # chưa có số liệu


def test_so_bi_sua_thi_the_co_nhan_moi_lai(store):
    store.save([Observation("vn_cpi_yoy", "2026-10-31", 3.6, "nso", published="2026-11-06")], fetched="2026-11-06")
    store.save([Observation("vn_cpi_yoy", "2026-10-31", 3.7, "nso", published="2026-12-01")], fetched="2026-12-01")
    assert mv.card(store, "vn_cpi_yoy", "2026-11-30")["fresh"] is False
    assert mv.card(store, "vn_cpi_yoy", "2026-12-03")["fresh"] is True    # số mới nhất là bản sửa công bố 01/12


def test_so_ky_truoc_dung_ky_lien_truoc_khi_thieu_ky(store):
    """V5.1: tỷ giá trung tâm có T7, T8, thiếu T9, T10, có T11. So kỳ trước của T11 phải là T10 (thiếu) nên không có
    thay đổi, không lấy T8 thay vào; ở thẻ, Heatmap, bảng số liệu (điểm của chuỗi) như nhau."""
    store.save([Observation("vn_central_rate", "2026-07-31", 25500.0, "imf", published="2026-10-15"),
                Observation("vn_central_rate", "2026-08-31", 25610.0, "imf", published="2026-11-14"),
                Observation("vn_central_rate", "2026-11-20", 25659.0, "sbv", published="2026-11-20")],
               fetched="2026-11-21")
    s = mv.series(store, "vn_central_rate", "2026-11-21")
    assert [(p["period"][:7], p["change"]) for p in s["points"]] == [
        ("2026-07", None), ("2026-08", mv.change(25500.0, 25610.0, "pct")), ("2026-11", None)]
    h = mv.heatmap(store, "2026-11-21", months=5)
    row = next(r for r in h["rows"] if r["key"] == "vn_central_rate")
    cells = {c["period"]: c for c in row["cells"]}
    assert cells["2026-11"]["change"] is None and cells["2026-11"]["ref"] is None
    assert cells["2026-08"]["change"] is not None and cells["2026-08"]["ref"] == "2026-07"
    assert cells["2026-09"]["value"] is None and cells["2026-10"]["value"] is None
    c = mv.card(store, "vn_central_rate", "2026-11-21")     # chuỗi ngày: phiên trước cách 81 ngày thì không so
    assert c["prev"] is None and c["change"] is None


def test_the_thang_thieu_ky_truoc_ghi_ky_thieu(store):
    """Chuỗi tháng: T11 có số, T10 thiếu, T9 có. Thẻ không so với T9 mà ghi `prev_missing` = T10; chuỗi tăng giảm
    liên tiếp không nối qua kỳ thiếu."""
    store.save(monthly("vn_exports", [40.0, 41.0, 42.0], year=2026, month=7, published="2026-10-06")
               + [Observation("vn_exports", "2026-11-30", 45.0, "nso", published="2026-12-06")], fetched="2026-12-06")
    c = mv.card(store, "vn_exports", "2026-12-10")
    assert c["prev"] is None and c["change"] is None and c["prev_missing"] == "2026-10-31"
    assert c["streak"] is None              # đoạn cuối liền kỳ chỉ có T11
    store.save([Observation("vn_exports", "2026-10-31", 43.0, "nso", published="2026-11-06")], fetched="2026-12-06")
    c = mv.card(store, "vn_exports", "2026-12-10")
    assert c["prev"]["period"] == "2026-10-31" and c["change"] == mv.change(43.0, 45.0, "pct") and c["prev_missing"] is None
    assert c["streak"] == {"dir": "up", "n": 4}


def test_so_quy_truoc_va_nam_truoc_khi_thieu(store):
    """Chuỗi quý: thiếu Q2 thì Q3 không so quý trước. Theo năm: năm trước thiếu kỳ (partial) thì không so."""
    store.save([Observation("vn_gdp_yoy", "2026-03-31", 6.9, "nso", published="2026-04-06"),
                Observation("vn_gdp_yoy", "2026-09-30", 8.2, "nso", published="2026-10-06")], fetched="2026-10-06")
    s = mv.series(store, "vn_gdp_yoy", "2026-10-10")
    assert [p["change"] for p in s["points"]] == [None, None]
    assert mv.card(store, "vn_gdp_yoy", "2026-10-10")["prev_missing"] == "2026-06-30"


def test_bach_phan_vi_so_bang_nhau_va_cua_so_36_ky(store):
    """Mức không đổi cho P50 (không phải P100); cửa sổ 36 kỳ chỉ có khi đủ 36 kỳ; không dùng số sau ô."""
    assert mv._percentile([4.5] * 20) == 50.0
    store.save(monthly("vn_exports", [float(v) for v in range(1, 41)], year=2023, month=1, published="2026-06-01"),
               fetched="2026-06-01")
    h = mv.heatmap(store, "2026-06-10", months=12)
    row = next(r for r in h["rows"] if r["key"] == "vn_exports")
    first = row["cells"][0]                 # 2025-05: kỳ thứ 29, chưa đủ 36
    assert first["pct36"] is None and first["pct"] is not None and first["n"] == 29
    last = row["cells"][-1]                 # kỳ thứ 40: cao nhất từ trước tới nay
    assert last["pct36"] == round(35.5 / 36 * 100, 1) and last["pct"] == round(39.5 / 40 * 100, 1)


def test_theo_thang_cong_bo_dat_ky_o_lan_cong_bo_dau_khong_dung_so_sua(store):
    # T4 công bố 06/05 (3,0), sửa ngày 22/11 (3,4): vẫn nằm ở tháng 5 với số 3,0, không bị dời sang tháng 11 rồi mất
    store.save([Observation("vn_cpi_yoy", "2026-04-30", 3.0, "imf", published="2026-05-06"),
                Observation("vn_cpi_yoy", "2026-05-31", 3.1, "imf", published="2026-06-06"),
                Observation("vn_cpi_yoy", "2026-10-31", 3.6, "nso", published="2026-11-06")], fetched="2026-11-06")
    store.save([Observation("vn_cpi_yoy", "2026-04-30", 3.4, "nso", published="2026-11-22")], fetched="2026-11-22")
    pts = {p["period"][:7]: p for p in mv.series(store, "vn_cpi_yoy", "2026-12-01", align="published")["points"]}
    assert pts["2026-05"]["data_period"] == "2026-04-30" and pts["2026-05"]["value"] == 3.0
    assert pts["2026-05"]["published"] == "2026-05-06"
    assert pts["2026-11"]["data_period"] == "2026-10-31"
    # theo kỳ dữ liệu vẫn dùng số đã sửa
    by_period = {p["period"][:7]: p["value"] for p in mv.series(store, "vn_cpi_yoy", "2026-12-01")["points"]}
    assert by_period["2026-04"] == 3.4
