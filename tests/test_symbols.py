"""Danh sách mã kèm tên công ty cho ô tìm cổ phiếu (#90): đọc, ghép file niêm yết, script, route `/api/symbols`."""
from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path

import pytest
from openpyxl import Workbook

from tests.test_accounts import make, new_user
from wyckoff.symbols import (SymbolInfo, load_symbols, merge_listing, move_exchanges, read_listing, symbol_rows,
                             write_symbols)
from wyckoff.web.app import trial_allows

ROOT = Path(__file__).resolve().parents[1]


def listing_file(path: Path, rows: list[tuple[str, str]]) -> Path:
    wb = Workbook()
    ws = wb.active
    ws.append(["Mã CK", "Mã Isin", "Tên DN niêm yết", "KL lưu hành"])
    for sym, name in rows:
        ws.append([sym, f"VN000000{sym}0", name, 100])
    wb.save(path)
    return path


def test_doc_file_niem_yet_bo_dong_trong_va_gop_khoang_trang(tmp_path):
    f = listing_file(tmp_path / "hose.xlsx", [("hpg", "Công ty Cổ phần  Tập đoàn Hòa Phát"), ("", "Không mã")])
    assert read_listing(f) == {"HPG": "Công ty Cổ phần Tập đoàn Hòa Phát"}


def test_ghep_giu_ten_thuong_goi_va_ma_san_khac():
    current = {"VNM": SymbolInfo("VNM", "HOSE", "Công ty Cổ phần Sữa VN", "Vinamilk"),
               "OLD": SymbolInfo("OLD", "HOSE", "Công ty đã hủy niêm yết"),
               "PVS": SymbolInfo("PVS", "HNX", "Tên HNX nhập tay")}
    r = merge_listing(current, {"VNM": "Công ty Cổ phần Sữa Việt Nam", "HPG": "Tập đoàn Hòa Phát"}, "HOSE")
    rows = {x.symbol: x for x in r.rows}
    assert rows["VNM"] == SymbolInfo("VNM", "HOSE", "Công ty Cổ phần Sữa Việt Nam", "Vinamilk")
    assert rows["PVS"].name == "Tên HNX nhập tay" and "OLD" not in rows
    assert (r.added, r.removed) == (["HPG"], ["OLD"])
    assert r.renamed == [("VNM", "Công ty Cổ phần Sữa VN", "Công ty Cổ phần Sữa Việt Nam")]


def test_ma_chuyen_san_giu_ten_va_nho_san_cu():
    """28/12/2026 cổ phiếu HNX sang HOSE: đổi sàn, giữ tên và tên thường gọi; phiên cũ vẫn tính theo HNX."""
    current = {"PVS": SymbolInfo("PVS", "HNX", "Dịch vụ Kỹ thuật Dầu khí", "PTSC"), "BNA": SymbolInfo("BNA", "HNX", "Bảo Ngọc"),
               "HPG": SymbolInfo("HPG", "HOSE", "Hòa Phát")}
    r = move_exchanges(current, {"PVS": "HOSE", "HPG": "HOSE", "NEW": "HOSE"}, "2026-12-28")
    rows = {x.symbol: x for x in r.rows}
    assert r.moved == [("PVS", "HNX", "HOSE")] and set(rows) == set(current)
    pvs = rows["PVS"]
    assert pvs == SymbolInfo("PVS", "HOSE", "Dịch vụ Kỹ thuật Dầu khí", "PTSC", "HNX", "2026-12-28")
    assert (pvs.exchange_on("2026-12-23"), pvs.exchange_on(date(2026, 12, 28)), pvs.exchange_on(None)) == ("HNX", "HOSE", "HOSE")
    assert rows["BNA"] == current["BNA"] and rows["HPG"].exchange_on("2020-01-02") == "HOSE"


def test_ghep_file_co_ma_dang_o_san_khac_thi_chuyen_san():
    current = {"PVS": SymbolInfo("PVS", "HNX", "PVS", "PTSC")}
    r = merge_listing(current, {"PVS": "Dịch vụ Kỹ thuật Dầu khí"}, "HOSE", "2026-12-28")
    assert r.rows == [SymbolInfo("PVS", "HOSE", "Dịch vụ Kỹ thuật Dầu khí", "PTSC", "HNX", "2026-12-28")]
    assert r.moved == [("PVS", "HNX", "HOSE")] and r.removed == []


def test_danh_sach_rong_thi_khong_xoa_ca_san():
    with pytest.raises(ValueError, match="HNX rỗng"):
        merge_listing({"PVS": SymbolInfo("PVS", "HNX", "PVS")}, {}, "HNX")


def test_ghi_roi_doc_lai_csv(tmp_path):
    rows = [SymbolInfo("HPG", "HOSE", "Tập đoàn Hòa Phát, chi nhánh \"A\""), SymbolInfo("AAA", "HOSE", "Nhựa", "An Phát"),
            SymbolInfo("SHS", "HOSE", "Chứng khoán SHS", "", "HNX", "2026-12-28")]
    write_symbols(rows, tmp_path / "s.csv")
    assert list(load_symbols(tmp_path / "s.csv").values()) == sorted(rows, key=lambda r: r.symbol)
    assert load_symbols(tmp_path / "khong-co.csv") == {}


def test_dong_cho_api_ca_ma_chua_co_ten():
    names = {"HPG": SymbolInfo("HPG", "HOSE", "Tập đoàn Hòa Phát")}
    assert symbol_rows(["PVS", "HPG"], names) == [
        {"symbol": "HPG", "exchange": "HOSE", "name": "Tập đoàn Hòa Phát", "alias": None},
        {"symbol": "PVS", "exchange": None, "name": None, "alias": None}]


def test_file_config_co_ten_cho_ma_hose():
    names = load_symbols()
    assert names["HPG"].exchange == "HOSE" and "Hòa Phát" in names["HPG"].name
    assert names["VNM"].alias == "Vinamilk"
    shs = names["SHS"]
    assert (shs.exchange, shs.old_exchange, shs.moved_at) == ("HOSE", "HNX", "2026-12-28")
    # BNA: chưa thấy nguồn nào xác nhận sàn mới, không có dữ liệu giá nên không hiện trong app
    assert [s for s, i in names.items() if i.exchange == "HNX"] == ["BNA"]


def load_script():
    spec = importlib.util.spec_from_file_location("sync_symbols", ROOT / "scripts" / "sync_symbols.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_script_dry_run_khong_ghi(tmp_path, capsys):
    f = listing_file(tmp_path / "hose.xlsx", [("HPG", "Tập đoàn Hòa Phát")])
    out = tmp_path / "symbols.csv"
    script = load_script()
    assert script.main(["--file", str(f), "--out", str(out), "--dry-run"]) == 0
    assert not out.exists() and "Mã mới (1): HPG" in capsys.readouterr().out
    assert script.main(["--file", str(f), "--out", str(out)]) == 0
    assert load_symbols(out)["HPG"].name == "Tập đoàn Hòa Phát"
    sys.modules.pop("sync_symbols", None)


def test_script_tu_dnse_chuyen_san_truoc_roi_moi_ghep(tmp_path, capsys, monkeypatch):
    """DNSE không còn mã HNX nào: mã đổi sàn được chuyển, không bị bỏ; hỏi riêng HNX thì dừng và không ghi."""
    from wyckoff.data import dnse_instruments
    monkeypatch.setattr(dnse_instruments, "fetch_stocks", lambda: {"PVS": ("HOSE", "Tên DNSE"), "A32": ("UPCOM", "CTCP 32")})
    out = tmp_path / "symbols.csv"
    write_symbols([SymbolInfo("PVS", "HNX", "Dịch vụ Kỹ thuật Dầu khí", "PTSC"), SymbolInfo("OLD", "UPCOM", "Đã rời sàn")], out)
    before = out.read_bytes()
    script = load_script()
    assert script.main(["--from-dnse", "--exchange", "HNX", "--out", str(out)]) == 2
    assert out.read_bytes() == before
    assert script.main(["--from-dnse", "--moved-at", "2026-12-28", "--out", str(out)]) == 0
    rows = load_symbols(out)
    assert rows["PVS"] == SymbolInfo("PVS", "HOSE", "Dịch vụ Kỹ thuật Dầu khí", "PTSC", "HNX", "2026-12-28")
    assert set(rows) == {"PVS", "A32"} and "Đổi sàn HNX -> HOSE (1): PVS" in capsys.readouterr().out
    sys.modules.pop("sync_symbols", None)


def test_api_tra_ma_co_du_lieu_gia_kem_ten(tmp_path, db_url):
    cache = tmp_path / "cache"
    cache.mkdir()
    for sym in ("HPG", "ZZZ", "VNINDEX"):
        (cache / f"{sym}_1D.csv").write_text("t,o,h,l,c,v\n", encoding="utf-8")
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    assert c.get("/api/symbols").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    rows = {r["symbol"]: r for r in c.get("/api/symbols").json()["symbols"]}
    assert set(rows) == {"DEMO", "HPG", "ZZZ"}                     # bỏ chỉ số, có mã DEMO
    assert rows["HPG"]["exchange"] == "HOSE" and "Hòa Phát" in rows["HPG"]["name"]
    assert rows["ZZZ"]["name"] is None


def test_phien_choi_thu_doc_duoc_danh_sach_ma():
    assert trial_allows("GET", "/api/symbols") and not trial_allows("POST", "/api/symbols")
