"""Danh sách mã ở cột trái trang Phương pháp Wyckoff (wyckoff/watch_lists.py): lấy từ lượt quét, khóa như Theo dõi, chỉ của người đang đăng nhập."""
from __future__ import annotations

from tests.test_accounts import give_plan, make, new_user
from wyckoff.market_breadth import Sector
from wyckoff.paper.lists import ListStore, PaperList
from wyckoff.paper.settings import VN30
from wyckoff.scanner import ScanStore
from wyckoff.watch_lists import ListItems, list_groups, list_view

SCAN = {
    "as_of": "2026-12-11",
    "rows": [
        {"symbol": "HPG", "as_of": "2026-12-11", "close": 25.45, "day_pct": 1.2, "stage": "Markup", "phase_title": "Pha D",
         "events": [{"kind": "SOS", "date": "2026-12-09", "status": "confirmed", "ago": 2},
                    {"kind": "Spring", "date": "2026-11-20", "status": "confirmed", "ago": 15}]},
        {"symbol": "FPT", "as_of": "2026-12-11", "close": 120.0, "day_pct": -0.5, "stage": "Accumulation", "phase_title": "Pha C"},
    ],
}


def test_du_30_ma_theo_thu_tu_roi():
    view = list_view(SCAN, None, VN30)
    assert [r["symbol"] for r in view["rows"]] == list(VN30) and view["count"] == 30
    assert view["as_of"] == "2026-12-11"


def test_ma_co_trong_luot_quet_co_pha_gia_va_phan_tram():
    row = next(r for r in list_view(SCAN, None, VN30)["rows"] if r["symbol"] == "HPG")
    assert row["error"] is None and row["locked"] is False
    assert (row["price"], row["day_pct"], row["stage"], row["phase"]) == (25.45, 1.2, "Markup", "Pha D")


def test_ma_thieu_bao_loi_khong_co_gia():
    row = next(r for r in list_view(SCAN, None, VN30)["rows"] if r["symbol"] == "VNM")
    assert row["error"] == "Chưa có trong lượt quét gần nhất" and row["phase"] is None and "price" not in row


def test_chua_co_luot_quet_nao():
    view = list_view(None, None, VN30)
    assert view["as_of"] is None and view["count"] == 30
    assert all(r["error"] == "Chưa có lượt quét nào" for r in view["rows"])


def test_gioi_han_analysis_max_khoa_pha_giu_gia():
    row = next(r for r in list_view(SCAN, {"FPT"}, VN30)["rows"] if r["symbol"] == "HPG")
    assert row["locked"] is True and row["stage"] is None and row["phase"] is None
    assert row["price"] == 25.45 and row["day_pct"] == 1.2
    fpt = next(r for r in list_view(SCAN, {"FPT"}, VN30)["rows"] if r["symbol"] == "FPT")
    assert fpt["locked"] is False and fpt["phase"] == "Pha C"


def test_route_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/watchlist/lists/vn30").status_code == 401


def test_route_khoa_theo_hang_va_doc_luot_quet(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")                              # bản miễn phí: analysis_max có giới hạn
    body = c.get("/api/watchlist/lists/vn30").json()
    assert body["count"] == 30 and body["as_of"] is None            # chưa có lượt quét trong database mới
    ScanStore(c.app.state.billing.db, "chung").save_scan(
        SCAN["rows"], [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=30)
    body = c.get("/api/watchlist/lists/vn30").json()
    hpg = next(r for r in body["rows"] if r["symbol"] == "HPG")
    assert body["as_of"] == "2026-12-11" and hpg["price"] == 25.45
    assert hpg["locked"] is True and hpg["phase"] is None           # chưa xem phân tích hôm nay


def test_route_tra_trang_thai_tran_san(tmp_path, db_url):
    """Giao diện tô màu trần, sàn theo `day_state`, không theo dấu của % (.claude/rules/money.md)."""
    rows = [{"stage_group": "unclear", "value20": 20.0, **r, "close": c, "day_pct": p} for r, (c, p) in zip(SCAN["rows"], ((8.0, -6.98), (17.05, 6.9)))]
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    new_user(c, mailer, "lan@vidu.vn")
    ScanStore(c.app.state.billing.db, "chung").save_scan(rows, [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=30)
    got = {r["symbol"]: r["day_state"] for r in c.get("/api/watchlist/lists/vn30").json()["rows"]}
    assert (got["HPG"], got["FPT"], got["VNM"]) == ("floor", "ceiling", None)
    assert c.get("/api/analysis/DEMO").json()["pro"]["quote"]["state"] in ("ceiling", "up", "unchanged", "down", "floor")
    frames = c.get("/api/analysis/DEMO/frames").json()["frames"]
    assert frames[0]["state"] and frames[1]["state"] is None and frames[2]["state"] is None     # tuần, tháng không có biên độ
    give_plan(c, "lan@vidu.vn")
    over = {r["symbol"]: r["day_state"] for r in c.get("/api/wyckoff/overview").json()["rows"]}
    assert (over["HPG"], over["FPT"]) == ("floor", "ceiling")
    # Nắm giữ, Phân tích cơ bản, biểu đồ Đặt lệnh: cùng một trạng thái của phiên cuối
    assert c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 20, "bought_on": "2024-01-02"}).status_code == 201
    state = c.get("/api/portfolio").json()["rows"][0]["day_state"]
    assert state in ("ceiling", "up", "unchanged", "down", "floor")
    assert c.get("/api/stocks/DEMO/summary").json()["day_state"] == c.get("/api/paper/chart/DEMO").json()["day_state"] == state


def test_su_kien_gan_nhat():
    rows = {r["symbol"]: r for r in list_view(SCAN, None, VN30)["rows"]}
    assert rows["HPG"]["last_event"] == {"kind": "SOS", "ago": 2}
    assert rows["FPT"]["last_event"] is None                                       # dòng quét không có sự kiện
    locked = next(r for r in list_view(SCAN, {"FPT"}, VN30)["rows"] if r["symbol"] == "HPG")
    assert locked["last_event"] is None


def test_cac_nhom_danh_sach():
    items = ListItems(watch=["HPG"], held=["FPT", "FPT", "HPG"], paper=[], mine=[PaperList(7, "Thép", "2026-12-01", ("HPG", "HSG"))],
                      sectors=(Sector("bank", "Ngân hàng", ("ACB", "BID")),))
    groups = list_groups(items.mine, items.sectors)
    assert [(g["label"], [x["id"] for x in g["lists"]]) for g in groups] == [
        (None, ["watch", "vn30", "held", "paper"]), ("Danh mục tự tạo", ["my-7"]), ("Ngành", ["sector-bank"])]
    assert all(items.symbols(x["id"]) is not None for g in groups for x in g["lists"])
    assert items.symbols("held") == ("FPT", "HPG") and items.symbols("my-7") == ("HPG", "HSG") and items.symbols("my-8") is None
    assert [g["label"] for g in list_groups([], [])] == [None]
    assert [x["id"] for x in list_groups([], [], held=False)[0]["lists"]] == ["watch", "vn30", "paper"]
    assert ListItems(held=None).symbols("held") is None


def test_route_chi_thay_danh_sach_cua_minh(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    ScanStore(c.app.state.billing.db, "chung").save_scan(SCAN["rows"], [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=30)
    assert c.get("/api/watchlist/lists/held").status_code == 404             # bản miễn phí không có Danh mục
    assert "held" not in [x["id"] for x in c.get("/api/watchlist/lists").json()["groups"][0]["lists"]]
    give_plan(c, "lan@vidu.vn")
    assert "held" in [x["id"] for x in c.get("/api/watchlist/lists").json()["groups"][0]["lists"]]
    for lid in ("held", "paper"):
        assert c.get(f"/api/watchlist/lists/{lid}").json() == {"rows": [], "count": 0, "as_of": "2026-12-11"}
    assert c.get("/api/watchlist/lists/sector-bank").json()["count"] > 0
    db = c.app.state.billing.db
    with db.connect() as conn:                                      # mở trang không được tự tạo tài khoản giả lập
        assert conn.execute("SELECT COUNT(*) FROM paper_accounts").fetchone()[0] == 0
    lid = ListStore(db, "lan@vidu.vn").create("Của Lan", "2026-12-11").id
    other = ListStore(db, "nguoi-khac").create("Của người khác", "2026-12-11").id
    assert {"id": f"my-{lid}", "label": "Của Lan"} in c.get("/api/watchlist/lists").json()["groups"][1]["lists"]
    assert c.get(f"/api/watchlist/lists/my-{lid}").status_code == 200
    assert c.get(f"/api/watchlist/lists/my-{other}").status_code == 404
    assert c.get("/api/watchlist/lists/khong-co").status_code == 404


ROWS = [{**SCAN["rows"][0], "symbol": s} for s in ("DEMO", "VNINDEX", "HPG")]


def _shown(c, lid: str) -> dict[str, bool]:
    return {r["symbol"]: not r["locked"] for r in c.get(f"/api/watchlist/lists/{lid}").json()["rows"]}


def test_demo_va_chi_so_khong_bi_khoa_theo_luot_xem(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    new_user(c, mailer, "lan@vidu.vn")
    db = c.app.state.billing.db
    ScanStore(db, "chung").save_scan(ROWS, [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=3)
    lists = ListStore(db, "lan@vidu.vn")
    lid = lists.create("Của Lan", "2026-12-11").id
    for sym in ("DEMO", "VNINDEX", "HPG"):
        lists.add_symbol(lid, sym, "2026-12-11")
    assert _shown(c, f"my-{lid}") == {"DEMO": True, "VNINDEX": True, "HPG": False}


def test_chi_mo_ma_demo_thi_khoa_ma_khac_ca_khi_co_goi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)                               # analysis_demo_only mặc định bật
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn")
    ScanStore(c.app.state.billing.db, "chung").save_scan(SCAN["rows"], [], started="2026-12-11T15:15", finished="2026-12-11T15:20", universe=30)
    hpg = next(r for r in c.get("/api/watchlist/lists/vn30").json()["rows"] if r["symbol"] == "HPG")
    assert hpg["locked"] is True and hpg["stage"] is None and hpg["last_event"] is None and hpg["price"] == 25.45
