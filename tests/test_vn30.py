"""Danh sách VN30 cho Wyckoff Workspace (wyckoff/vn30.py): 30 mã theo thứ tự rổ, lấy từ lượt quét, khóa như Watchlist."""
from __future__ import annotations

from tests.test_accounts import make, new_user
from wyckoff.paper.settings import VN30
from wyckoff.scanner import ScanStore
from wyckoff.vn30 import vn30_view

SCAN = {
    "as_of": "2026-12-11",
    "rows": [
        {"symbol": "HPG", "as_of": "2026-12-11", "close": 25.45, "day_pct": 1.2, "stage": "Markup", "phase_title": "Pha D",
         "events": [{"kind": "SOS", "date": "2026-12-09", "status": "confirmed", "ago": 2},
                    {"kind": "Spring", "date": "2026-11-20", "status": "confirmed", "ago": 15}], "range_pos": 112.5},
        {"symbol": "FPT", "as_of": "2026-12-11", "close": 120.0, "day_pct": -0.5, "stage": "Accumulation", "phase_title": "Pha C"},
    ],
}


def test_du_30_ma_theo_thu_tu_roi():
    view = vn30_view(SCAN, None)
    assert [r["symbol"] for r in view["rows"]] == list(VN30) and view["count"] == 30
    assert view["as_of"] == "2026-12-11"


def test_ma_co_trong_luot_quet_co_pha_gia_va_phan_tram():
    row = next(r for r in vn30_view(SCAN, None)["rows"] if r["symbol"] == "HPG")
    assert row["error"] is None and row["locked"] is False
    assert (row["price"], row["day_pct"], row["stage"], row["phase"]) == (25.45, 1.2, "Markup", "Pha D")


def test_ma_thieu_bao_loi_khong_co_gia():
    row = next(r for r in vn30_view(SCAN, None)["rows"] if r["symbol"] == "VNM")
    assert row["error"] == "Chưa có trong lượt quét gần nhất" and row["phase"] is None and "price" not in row


def test_chua_co_luot_quet_nao():
    view = vn30_view(None, None)
    assert view["as_of"] is None and view["count"] == 30
    assert all(r["error"] == "Chưa có lượt quét nào" for r in view["rows"])


def test_gioi_han_analysis_max_khoa_pha_giu_gia():
    row = next(r for r in vn30_view(SCAN, {"FPT"})["rows"] if r["symbol"] == "HPG")
    assert row["locked"] is True and row["stage"] is None and row["phase"] is None
    assert row["price"] == 25.45 and row["day_pct"] == 1.2
    fpt = next(r for r in vn30_view(SCAN, {"FPT"})["rows"] if r["symbol"] == "FPT")
    assert fpt["locked"] is False and fpt["phase"] == "Pha C"


def test_route_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/watchlist/vn30").status_code == 401


def test_route_khoa_theo_hang_va_doc_luot_quet(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")                              # bản miễn phí: analysis_max có giới hạn
    body = c.get("/api/watchlist/vn30").json()
    assert body["count"] == 30 and body["as_of"] is None            # chưa có lượt quét trong database mới
    ScanStore(c.app.state.billing.db, "chung").save_scan(
        SCAN["rows"], [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=30)
    body = c.get("/api/watchlist/vn30").json()
    hpg = next(r for r in body["rows"] if r["symbol"] == "HPG")
    assert body["as_of"] == "2026-12-11" and hpg["price"] == 25.45
    assert hpg["locked"] is True and hpg["phase"] is None           # chưa xem phân tích hôm nay


def test_su_kien_gan_nhat_va_vi_tri_trong_range():
    rows = {r["symbol"]: r for r in vn30_view(SCAN, None)["rows"]}
    assert rows["HPG"]["last_event"] == {"kind": "SOS", "ago": 2} and rows["HPG"]["range_pos"] == 112.5
    assert rows["FPT"]["last_event"] is None and rows["FPT"]["range_pos"] is None   # dòng quét cũ không có hai trường
    locked = next(r for r in vn30_view(SCAN, {"FPT"})["rows"] if r["symbol"] == "HPG")
    assert locked["last_event"] is None and locked["range_pos"] is None
