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
