"""Danh sách theo dõi (#43): thêm, xóa, trùng, mã không có dữ liệu, giới hạn theo hạng, tách người dùng."""
from __future__ import annotations

from datetime import timedelta

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree, login
from wyckoff.watchlist import DuplicateWatch, WatchlistFull, WatchlistStore

HOLDING = {"symbol": "DEMO", "quantity": 100, "cost": 10, "bought_on": "2026-01-02"}


def store(c, user: str) -> WatchlistStore:
    return WatchlistStore(c.app.state.billing.db, user)


def fill(c, user: str, n: int) -> None:
    """Thêm thẳng vào database n mã không có dữ liệu (test không gọi mạng nên chỉ DEMO tải được)."""
    s = store(c, user)
    for i in range(n):
        s.add(f"M{i:03d}", "2026-01-01")


def no_fetch(monkeypatch):
    import wyckoff.service as service

    def boom(*a, **k):
        raise RuntimeError("không có dữ liệu")

    monkeypatch.setattr(service, "get_ohlcv", boom)


def test_store_trung_va_gioi_han(db):
    s = WatchlistStore(db, "a")
    s.add("HPG", "2026-01-02", limit=2)
    with pytest.raises(DuplicateWatch):
        s.add("HPG", "2026-01-03", limit=2)
    s.add("FPT", "2026-01-03", limit=2)
    with pytest.raises(WatchlistFull):
        s.add("VNM", "2026-01-04", limit=2)
    assert [w.symbol for w in s.list()] == ["FPT", "HPG"]           # mới thêm trước
    assert s.for_user("b").list() == []
    assert s.delete("HPG") and not s.delete("HPG")


def test_them_xem_xoa(tmp_path, db_url, monkeypatch):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")                                 # bản miễn phí dùng được Theo dõi
    r = c.post("/api/watchlist", json={"symbol": "demo"})
    assert r.status_code == 201 and r.json()["symbol"] == "DEMO"
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code == 409
    assert c.get("/api/watchlist/symbols").json() == {"symbols": ["DEMO"], "limit": 10}
    body = c.get("/api/watchlist").json()
    assert (body["count"], body["limit"]) == (1, 10)
    row = body["rows"][0]
    assert row["symbol"] == "DEMO" and row["error"] is None and row["held"] is False
    assert row["price"] > 0 and row["stage"] and row["phase"]
    assert "quantity" not in row and "cost" not in row
    give_plan(c, "lan@vidu.vn", "month")                               # Nắm giữ cần gói từ 29/11/2026
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.get("/api/watchlist").json()["rows"][0]["held"] is True  # nhãn Đang giữ
    assert c.delete("/api/watchlist/DEMO").status_code == 204
    assert c.delete("/api/watchlist/DEMO").status_code == 404
    assert c.get("/api/watchlist").json()["rows"] == []

    no_fetch(monkeypatch)                                              # mã không có dữ liệu: báo lỗi, không lưu
    assert c.post("/api/watchlist", json={"symbol": "ZZZZ"}).status_code in (404, 502)
    assert c.get("/api/watchlist").json()["rows"] == []


def test_ma_loi_du_lieu_van_hien_de_xoa(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    fill(c, "lan@vidu.vn", 1)
    row = c.get("/api/watchlist").json()["rows"][0]
    assert row["symbol"] == "M000" and row["error"]
    assert c.delete("/api/watchlist/M000").status_code == 204


def test_gioi_han_theo_hang(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    fill(c, "lan@vidu.vn", 10)
    r = c.post("/api/watchlist", json={"symbol": "DEMO"})
    assert r.status_code == 409 and r.json()["code"] == "watchlist_full"
    assert r.json()["detail"].startswith("Bản miễn phí cho tối đa 10 mã ở Theo dõi.")
    give_plan(c, "lan@vidu.vn", "day")                                 # gói ngày: 30 mã
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code == 201
    assert c.get("/api/watchlist").json()["limit"] == 30


def test_het_han_van_xem_khong_them(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="day")
    fill(c, "lan@vidu.vn", 20)
    billing = c.app.state.billing
    real_now = billing.now
    billing.now = lambda: real_now() + timedelta(days=3)               # về bản miễn phí, 20 > 10
    body = c.get("/api/watchlist").json()
    assert (body["count"], body["limit"]) == (20, 10)
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).json()["code"] == "watchlist_full"
    assert c.delete("/api/watchlist/M000").status_code == 204


def test_moi_nguoi_chi_thay_danh_sach_cua_minh(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code == 201
    new_user(c, mailer, "minh@vidu.vn")                                # cookie giờ là của người thứ hai
    assert c.get("/api/watchlist").json()["rows"] == []
    assert c.delete("/api/watchlist/DEMO").status_code == 404
    assert [w.symbol for w in store(c, "lan@vidu.vn").list()] == ["DEMO"]


def test_admin_khong_gioi_han(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    from tests.test_accounts import USER
    fill(c, USER, 120)
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code == 201
    assert c.get("/api/watchlist").json()["limit"] is None


def test_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/watchlist").status_code == 401


def test_watch_row_co_su_kien_gan_nhat_va_vi_tri_trong_range():
    from tests.test_scanner import _view
    from wyckoff.watchlist import Watch, locked_watch_row, watch_row
    row = watch_row(Watch("AAA", "2026-12-01"), _view([10.0] * 30 + [10.5]), None)
    assert row["last_event"] == {"kind": "Spring", "ago": 3}       # SOS bị bác bỏ thì bỏ qua
    assert row["range_pos"] == 75.0                                   # (10,5 − 9) / (11 − 9)
    bare = watch_row(Watch("AAA", "2026-12-01"), _view([10.0] * 30, events=[], phase={"title": "Chưa có cấu trúc"}), None)
    assert bare["last_event"] is None and bare["range_pos"] is None
    locked = locked_watch_row(row)
    assert locked["last_event"] is None and locked["range_pos"] is None and locked["price"] == 10.5
