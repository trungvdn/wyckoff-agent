"""Kho số liệu vĩ mô (#83, wyckoff/macro.py): ngày công bố, số bị sửa, đọc tại một ngày không look-ahead."""
from __future__ import annotations

import pytest

from wyckoff.macro import MacroStore, Observation


def cpi(period: str, value: float, published: str | None = None) -> Observation:
    return Observation("vn_cpi_yoy", period, value, "nso", published=published)


def test_ky_moi_lay_ngay_lay_ve_lam_ngay_cong_bo(db):
    s = MacroStore(db)
    rep = s.save([cpi("2026-10-31", 5.09)], fetched="2026-11-06")
    assert (rep.new, rep.revised, rep.unchanged) == (1, 0, 0)
    assert s.latest("vn_cpi_yoy", "2026-11-06") == ("2026-10-31", 5.09, "2026-11-06")
    assert s.latest("vn_cpi_yoy", "2026-11-05") is None      # trước ngày công bố: chưa có


def test_cung_so_khong_ghi_them(db):
    s = MacroStore(db)
    s.save([cpi("2026-10-31", 5.09)], fetched="2026-11-06")
    rep = s.save([cpi("2026-10-31", 5.09)], fetched="2026-11-07")
    assert (rep.new, rep.revised, rep.unchanged) == (0, 0, 1)
    assert s.counts()["vn_cpi_yoy"] == (1, "2026-10-31")


def test_so_bi_sua_them_dong_moi_va_doc_lai_qua_khu_khong_doi(db):
    s = MacroStore(db)
    s.save([Observation("vn_gdp_yoy", "2026-03-31", 7.5, "nso")], fetched="2026-04-06")
    rep = s.save([Observation("vn_gdp_yoy", "2026-03-31", 7.94, "nso")], fetched="2026-07-06")
    assert rep.revised == 1
    assert s.series_as_of("vn_gdp_yoy", "2026-05-01") == [("2026-03-31", 7.5)]   # số tại thời điểm đó
    assert s.series_as_of("vn_gdp_yoy", "2026-07-06") == [("2026-03-31", 7.94)]


def test_sua_cung_ngay_khong_ghi_de_dong_da_co(db):
    s = MacroStore(db)
    s.save([cpi("2026-10-31", 5.0)], fetched="2026-11-06")
    s.save([cpi("2026-10-31", 5.09)], fetched="2026-11-06")
    assert s.series_as_of("vn_cpi_yoy", "2026-11-06") == [("2026-10-31", 5.0)]
    assert s.series_as_of("vn_cpi_yoy", "2026-11-07") == [("2026-10-31", 5.09)]


def test_dung_lich_su_uoc_tinh_ngay_cong_bo_va_khong_ghi_de(db):
    s = MacroStore(db)
    s.save([cpi("2026-10-31", 5.09)], fetched="2026-11-06")
    rep = s.save([cpi("2026-09-30", 4.9), cpi("2026-10-31", 5.2)], fetched="2026-11-20", backfill=True)
    assert (rep.new, rep.unchanged) == (1, 1)
    # cuối kỳ 30/09 + độ trễ 6 ngày của chuỗi
    assert s.series_as_of("vn_cpi_yoy", "2026-10-05") == []
    assert s.series_as_of("vn_cpi_yoy", "2026-10-06") == [("2026-09-30", 4.9)]
    assert s.latest("vn_cpi_yoy", "2026-11-20")[:2] == ("2026-10-31", 5.09)


def test_ngay_cong_bo_cua_nguon_duoc_giu(db):
    s = MacroStore(db)
    s.save([Observation("vn_central_rate", "2026-11-20", 25659, "sbv", published="2026-11-20")], fetched="2026-11-21")
    assert s.latest("vn_central_rate", "2026-11-20") == ("2026-11-20", 25659.0, "2026-11-20")


def test_series_as_of_loc_tu_ngay(db):
    s = MacroStore(db)
    s.save([cpi(p, v, "2026-11-01") for p, v in (("2026-07-31", 1.0), ("2026-08-31", 2.0), ("2026-09-30", 3.0))],
           fetched="2026-11-01")
    assert s.series_as_of("vn_cpi_yoy", "2026-11-01", start="2026-08-01") == [("2026-08-31", 2.0), ("2026-09-30", 3.0)]


def test_chuoi_la_bi_tu_choi(db):
    with pytest.raises(ValueError):
        MacroStore(db).save([Observation("khong_co", "2026-01-31", 1, "x")], fetched="2026-02-01")


def test_xoa_ky(db):
    s = MacroStore(db)
    s.save([cpi("2024-01-31", 3.0, "2024-02-05")], fetched="2024-02-05")
    s.save([cpi("2024-01-31", 3.1)], fetched="2024-03-01")                  # thêm dòng sửa số
    s.save([cpi("2024-02-29", 3.2, "2024-03-05")], fetched="2024-03-05")
    assert s.delete("vn_cpi_yoy", "2024-01-31") == 2
    assert s.delete("vn_cpi_yoy", "2024-01-31") == 0
    assert [p for p, _ in s.series_as_of("vn_cpi_yoy", "2024-12-31")] == ["2024-02-29"]


def test_so_sua_lay_ngay_cong_bo_cua_nguon(db):
    from wyckoff.macro import MacroStore, Observation
    store = MacroStore(db)
    store.save([Observation("vn_gdp_yoy", "2026-03-31", 7.83, "nso", published="2026-04-04")], fetched="2026-04-04")
    rep = store.save([Observation("vn_gdp_yoy", "2026-03-31", 8.15, "nso", published="2026-10-03")], fetched="2026-11-21")
    assert rep.revised == 1
    assert [(r["value"], r["published"]) for r in store.history("vn_gdp_yoy", "2026-11-21")] == [(8.15, "2026-10-03")]
    assert store.history("vn_gdp_yoy", "2026-10-02")[0]["value"] == 7.83


def test_so_tu_bai_cu_khong_sua_so_da_luu_tu_bai_moi_hon(db):
    """GDP quý II/2026: báo cáo quý III (10/2026) sửa 8,39 thành 8,81; đọc lại báo cáo quý II (07/2026) không được đưa
    số lần công bố đầu trở lại. Báo cáo mới hơn vẫn sửa được."""
    store = MacroStore(db)
    q2 = "2026-06-30"
    store.save([Observation("vn_gdp_yoy", q2, 8.39, "nso", published="2026-07-06")], fetched="2026-07-06")
    store.save([Observation("vn_gdp_yoy", q2, 8.81, "nso", published="2026-10-03")], fetched="2026-11-21")
    rep = store.save([Observation("vn_gdp_yoy", q2, 8.812, "nso", reported="2026-10-01"),    # cùng báo cáo quý III
                      Observation("vn_gdp_yoy", q2, 8.39, "nso", reported="2026-07-01")],    # báo cáo quý II
                     fetched="2026-11-22")
    assert (rep.revised, rep.unchanged) == (0, 2)
    assert store.latest("vn_gdp_yoy", "2026-11-22")[1] == 8.81
    # bảng nhập tay có ngày công bố cũ hơn dòng đã lưu: không sửa
    assert store.save([Observation("vn_gdp_yoy", q2, 8.5, "nso", published="2026-08-01")], fetched="2026-11-22").revised == 0
    # báo cáo quý IV (01/2027) sửa tiếp: dòng mới ngày lấy về
    rep = store.save([Observation("vn_gdp_yoy", q2, 8.9, "nso", reported="2027-01-01")], fetched="2027-01-06")
    assert rep.revised == 1 and store.latest("vn_gdp_yoy", "2027-01-06")[1:] == (8.9, "2027-01-06")
    # kỳ mới từ bài cũ (bài quý III bị lỡ): ghi với ngày lấy về, không lùi ngày
    rep = store.save([Observation("vn_exports", "2026-09-30", 59477.4, "nso", reported="2026-10-01")], fetched="2026-11-22")
    assert rep.new == 1 and store.latest("vn_exports", "2026-11-22")[2] == "2026-11-22"


def test_trang_thai_dong_bo_giu_lan_thanh_cong_cuoi(db):
    store = MacroStore(db)
    store.record_sync("nso", "2026-12-17T08:00+07:00", "ok")
    store.record_sync("nso", "2026-12-18T08:00+07:00", "failed", "HTTPError: 404")
    st = store.sync_status()["nso"]
    assert st == {"last_run": "2026-12-18T08:00+07:00", "last_ok": "2026-12-17T08:00+07:00", "status": "failed",
                  "error": "HTTPError: 404"}
    store.record_sync("nso", "2026-12-19T08:00+07:00", "partial", "phần GDP lỗi")
    assert store.sync_status()["nso"]["last_ok"] == "2026-12-19T08:00+07:00"
    with pytest.raises(ValueError):
        store.record_sync("nso", "2026-12-19T08:00+07:00", "lạ")


def test_dong_lay_qua_fred_doi_nhan_khi_trung_so_nguon_goc(db):
    """#84: số giống hệt thì chỉ đổi nhãn nguồn, giữ ngày công bố; số khác vẫn theo quy tắc sửa số."""
    store = MacroStore(db)
    store.save([Observation("us_10y", "2026-12-15", 4.84, "fred"), Observation("us_10y", "2026-12-16", 4.90, "fred")], fetched="2026-12-18")
    rep = store.save([Observation("us_10y", "2026-12-15", 4.84, "treasury"), Observation("us_10y", "2026-12-16", 4.91, "treasury"),
                      Observation("us_10y", "2026-12-17", 4.99, "treasury")], fetched="2026-12-19")
    assert (rep.new, rep.revised, rep.unchanged, rep.resourced) == (1, 1, 1, 1)
    rows = [(r["period"], r["value"], r["published"], r["source"]) for r in store.history("us_10y", "2026-12-19")]
    assert rows == [("2026-12-15", 4.84, "2026-12-18", "treasury"), ("2026-12-16", 4.91, "2026-12-19", "treasury"),
                    ("2026-12-17", 4.99, "2026-12-19", "treasury")]
    assert store.series_as_of("us_10y", "2026-12-18") == [("2026-12-15", 4.84), ("2026-12-16", 4.90)]   # quá khứ không đổi
    again = store.save([Observation("us_10y", "2026-12-15", 4.84, "treasury")], fetched="2026-12-20")
    assert (again.unchanged, again.resourced) == (1, 0)
    # nguồn không phải cơ quan công bố thì không đổi nhãn
    store.save([Observation("brent", "2026-12-15", 83.33, "fred")], fetched="2026-12-18")
    assert store.save([Observation("brent", "2026-12-15", 83.33, "imf")], fetched="2026-12-19").resourced == 0


def test_dem_va_xoa_so_cu_cua_fred(db):
    store = MacroStore(db)
    store.save([Observation("us_fed_rate", "2026-12-12", 4.14, "fred"), Observation("us_fed_rate", "2026-12-14", 4.14, "nyfed"),
                Observation("brent", "2026-12-15", 83.33, "fred")], fetched="2026-12-18")
    assert store.fred_leftovers(["brent"]) == {"us_fed_rate": 1}
    assert len(store.history("us_fed_rate", "2026-12-18")) == 2                 # chỉ đếm thì không xóa
    assert store.fred_leftovers(["brent"], delete=True) == {"us_fed_rate": 1}
    assert [r["period"] for r in store.history("us_fed_rate", "2026-12-18")] == ["2026-12-14"]
    assert store.fred_leftovers(["brent"]) == {} and len(store.history("brent", "2026-12-18")) == 1


def test_mot_me_co_hai_so_cung_ky(db):
    """Cùng một kỳ xuất hiện hai lần trong một lần ghi: số sau so với số vừa ghi, không so với kho lúc đầu."""
    store = MacroStore(db)
    rep = store.save([Observation("brent", "2026-12-15", 83.0, "fred", published="2026-12-16"),
                      Observation("brent", "2026-12-15", 83.0, "fred", published="2026-12-16"),
                      Observation("brent", "2026-12-15", 84.0, "fred", published="2026-12-17")], fetched="2026-12-18")
    assert (rep.new, rep.revised, rep.unchanged) == (1, 1, 1)
    assert store.series_as_of("brent", "2026-12-16") == [("2026-12-15", 83.0)]
    assert store.series_as_of("brent", "2026-12-17") == [("2026-12-15", 84.0)]


def test_khong_xoa_so_fred_khi_nguon_goc_chua_du_lich_su(db):
    """Mới đồng bộ hằng ngày (từ năm trước) mà xóa số FRED thì mất lịch sử cũ: phải từ chối, không xóa dòng nào."""
    store = MacroStore(db)
    store.save([Observation("us_10y", "2015-06-01", 2.19, "fred"), Observation("us_10y", "2026-12-15", 4.84, "fred"),
                Observation("us_10y", "2026-12-16", 4.90, "treasury")], fetched="2026-12-18")
    with pytest.raises(ValueError, match="Lợi suất TP Mỹ 10 năm"):
        store.fred_leftovers(["brent"], delete=True)
    assert store.fred_leftovers(["brent"]) == {"us_10y": 2}
    store.save([Observation("us_10y", "2015-06-02", 2.27, "treasury")], fetched="2026-12-18", backfill=True)
    assert store.fred_leftovers(["brent"], delete=True) == {"us_10y": 2}
