"""scripts/sync_macro.py (#83): nguồn `qd` (bảng quyết định lãi suất điều hành NHNN) nạp lịch sử, xóa kỳ sai do trang
NHNN ghi ngày áp dụng trước ngày ký. Không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

from wyckoff import macro_view as mv
from wyckoff.macro import MacroStore, Observation

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(autouse=True)
def _no_llm(monkeypatch):
    """sync_macro viết Tóm tắt kỳ này sau khi ghi số: không gọi API Claude trong test (bản theo mẫu)."""
    monkeypatch.setenv("WYCKOFF_NO_LLM", "1")


@pytest.fixture(scope="module")
def sync():
    spec = importlib.util.spec_from_file_location("sync_macro", ROOT / "scripts" / "sync_macro.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_nguon_qd_nap_lich_su_va_xoa_ky_sai(sync, db, pg_env, capsys):
    store = MacroStore(db)
    # kho cũ: dòng sai từ trang NHNN trước khi sửa ngày áp dụng
    store.save([Observation("vn_refi_rate", "2023-03-19", 4.5, "sbv", published="2023-06-16"),
                Observation("vn_rediscount_rate", "2023-03-19", 3.0, "sbv", published="2023-06-16"),
                Observation("vn_cpi_yoy", "2023-03-31", 3.4, "nso", published="2023-04-01")], fetched="2026-11-20")

    assert sync.main(["--source", "qd"]) == 0
    assert "xóa 1 dòng kỳ sai" in capsys.readouterr().out
    rows = store.history("vn_refi_rate", "2026-11-20")
    assert "2023-03-19" not in [r["period"] for r in rows] and len(rows) == 11
    assert store.history("vn_cpi_yoy", "2026-11-20")[0]["value"] == 3.4          # chuỗi khác không đụng tới

    # chạy lại: không có gì mới, không xóa gì
    assert sync.main(["--source", "qd"]) == 0
    out = capsys.readouterr().out
    assert "xóa" not in out and "mới 0" in out

    # thẻ: mức hiện hành từ 19/06/2023, so với mức trước 5,0; biểu đồ bậc thang từ 2014
    c = mv.card(store, "vn_refi_rate", "2026-11-20")
    assert (c["latest"]["period"], c["latest"]["value"], c["change"]) == ("2023-06-19", 4.5, -0.5)
    s = mv.series(store, "vn_refi_rate", "2026-11-20", start="2020-01", end="2020-12")
    assert [p["value"] for p in s["points"]][:6] == [6.0, 6.0, 5.0, 5.0, 4.5, 4.5]


def test_nguon_qd_dry_run_khong_ghi(sync, capsys):
    assert sync.main(["--source", "qd", "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert "sẽ xóa kỳ sai" in out and "chưa ghi (--dry-run)" in out


def test_nguon_pmi_va_nhap_tay_thang_moi(sync, db, pg_env, capsys):
    store = MacroStore(db)
    assert sync.main(["--source", "pmi"]) == 0
    assert len(store.history("vn_pmi", "2026-11-20")) == 24
    assert store.history("vn_pmi", "2026-10-31")[-1]["period"] == "2026-09-30"   # tháng 10 công bố 02/11
    assert store.history("vn_pmi", "2026-12-01")[-1]["value"] == 52.1            # tháng 11 công bố 01/12

    assert sync.main(["--manual", "vn_pmi", "2026-12", "52,0", "--published", "2027-01-04"]) == 0
    capsys.readouterr()
    c = mv.card(store, "vn_pmi", "2027-01-04")
    assert (c["latest"]["value"], c["change"], c["source"]) == (52.0, -0.1, "S&P Global")
    assert c["latest"]["published_est"] is False
    assert sync.main(["--manual", "vn_cpi_yoy", "2026-11", "3,1"]) == 2              # chuỗi không nhập tay được


def test_nguon_gdp_va_nhap_tay_quy_moi(sync, db, pg_env, capsys):
    store = MacroStore(db)
    assert sync.main(["--source", "gdp"]) == 0
    rows = store.history("vn_gdp_yoy", "2026-11-21")
    assert len(rows) == 43 and rows[-1]["period"] == "2026-09-30" and rows[-1]["value"] == 9.95
    assert len(store.history("vn_gdp_annual", "2026-11-21")) == 10
    assert sync.main(["--source", "gdp"]) == 0
    assert "không đổi 53" in capsys.readouterr().out                                  # chạy lại không ghi thêm
    y = mv.series(store, "vn_gdp_yoy", "2026-11-21", mode="year")
    assert [(p["period"], p["value"], p.get("annual", False)) for p in y["points"]][-3:] == [
        ("2024", 7.09, True), ("2025", 8.02, True), ("2026", 8.97, False)]
    assert sync.main(["--manual", "vn_gdp_yoy", "2026-12", "9,1", "--published", "2027-01-05"]) == 0
    assert store.history("vn_gdp_yoy", "2027-01-05")[-1]["period"] == "2026-12-31"
    assert sync.main(["--manual", "vn_gdp_yoy", "2026-11", "9,1"]) == 2              # không phải tháng cuối quý


def test_imf_hang_ngay_chi_lap_ky_trong(sync, db, pg_env, monkeypatch, capsys):
    """Nguồn imf chạy hằng ngày (không --backfill) không ghi đè số Cục Thống kê, chỉ thêm kỳ còn trống."""
    store = MacroStore(db)
    store.save([Observation("vn_exports", "2026-08-31", 54794.8, "nso", published="2026-09-06"),
                Observation("vn_exports", "2026-10-31", 64670.4, "nso", published="2026-11-06")], fetched="2026-11-06")
    monkeypatch.setattr(sync.ms, "fetch_imf", lambda start: [
        Observation("vn_exports", "2026-08-31", 54800.0, "imf"),          # số IMF khác số Cục Thống kê
        Observation("vn_exports", "2026-09-30", 59477.4, "imf")])         # kỳ còn trống
    assert sync.main(["--source", "imf", "--no-summary"]) == 0
    assert "mới 1, sửa 0, không đổi 1" in capsys.readouterr().out
    rows = {r["period"]: r for r in store.history("vn_exports", "2026-11-22")}
    assert rows["2026-08-31"]["value"] == 54794.8 and rows["2026-08-31"]["source"] == "nso"
    assert rows["2026-09-30"]["value"] == 59477.4 and rows["2026-09-30"]["published_est"] is True
    assert "imf" in sync.DAILY and "imf" in sync.FILL_ONLY


def test_ghi_trang_thai_dong_bo_tung_nguon(sync, db, pg_env, monkeypatch, capsys):
    """Nguồn lỗi ghi `failed` kèm lý do, nguồn lấy được số ghi `ok`: mục Tình trạng dữ liệu phân biệt hai trường hợp."""
    def blocked():
        raise ValueError("không thấy tỷ giá trung tâm trong trang")
    monkeypatch.setattr(sync, "fetchers", lambda start, reports: {
        "sbv": blocked, "nso": lambda: [Observation("vn_exports", "2026-11-30", 65320.0, "nso")]})
    assert sync.main(["--source", "sbv", "nso", "--no-summary"]) == 1
    st = MacroStore(db).sync_status()
    assert st["sbv"]["status"] == "failed" and "tỷ giá trung tâm" in st["sbv"]["error"] and st["sbv"]["last_ok"] is None
    assert st["nso"]["status"] == "ok" and st["nso"]["error"] is None


def test_nguon_goc_my_doi_nhan_va_don_so_fred(sync, db, pg_env, monkeypatch, capsys):
    store = MacroStore(db)
    store.save([Observation("us_10y", "2026-12-15", 4.84, "fred"), Observation("us_fed_rate", "2026-12-12", 4.14, "fred")],
               fetched="2026-12-18")
    monkeypatch.setattr(sync.ms, "fetch_treasury", lambda a, b: [Observation("us_10y", "2026-12-15", 4.84, "treasury")])
    assert sync.main(["--source", "treasury", "--no-summary"]) == 0
    assert "đổi nhãn nguồn từ FRED 1" in capsys.readouterr().out
    assert store.sync_status()["treasury"]["status"] == "ok"

    assert sync.main(["--purge-fred", "--dry-run"]) == 0
    assert "Sẽ xóa 1 dòng" in capsys.readouterr().out
    assert len(store.history("us_fed_rate", "2026-12-18")) == 1
    # chưa có số của Fed New York: xóa là mất lịch sử nên lệnh dừng
    assert sync.main(["--purge-fred"]) == 1
    assert "Không xóa gì" in capsys.readouterr().err
    assert len(store.history("us_fed_rate", "2026-12-18")) == 1

    store.save([Observation("us_fed_rate", "2026-12-11", 4.14, "nyfed")], fetched="2026-12-19")
    assert sync.main(["--purge-fred"]) == 0
    assert "Đã xóa 1 dòng" in capsys.readouterr().out
    assert [r["period"] for r in store.history("us_fed_rate", "2026-12-19")] == ["2026-12-11"]
    assert len(store.history("us_10y", "2026-12-18")) == 1


def test_nguon_my_chay_hang_ngay_va_khi_dung_lich_su(sync):
    for order in (sync.DAILY, sync.BACKFILL):
        assert {"treasury", "nyfed", "fed", "fred"} <= set(order)
        assert "bls" not in order      # BLS chặn VM Azure: chạy hằng ngày thì job báo lỗi mỗi ngày
    assert set(sync.fetchers(2026, 3)) >= {*sync.DAILY, "bls"} - {"lich"}


def test_don_so_fred_giu_cpi_va_viec_lam(sync, db, pg_env, capsys):
    """CPI, việc làm đang lấy qua FRED: lệnh dọn không đụng tới, chỉ xóa chuỗi đã bỏ và ngày nghỉ."""
    store = MacroStore(db)
    kept = ("us_cpi_index", "us_core_cpi_index", "us_unrate", "us_payrolls", "brent")
    store.save([Observation(k, "2026-11-30", 100.0, "fred") for k in kept]
               + [Observation("us_fed_rate", "2026-12-12", 4.14, "fred"), Observation("us_fed_rate", "2026-12-11", 4.14, "nyfed")],
               fetched="2026-12-18")
    assert sync.main(["--purge-fred"]) == 0
    assert "Đã xóa 1 dòng" in capsys.readouterr().out
    assert all(len(store.history(k, "2026-12-18")) == 1 for k in kept)
