"""API Giải đấu (#86 bước 5): danh sách giải, biệt danh, thể lệ, tham gia, tài khoản giải qua /api/paper?account=,
bảng xếp hạng không lộ tổng tài sản hay mã, tách người dùng."""
from __future__ import annotations

from datetime import date, datetime, time

from fastapi.testclient import TestClient

from tests.test_accounts import make, new_user
from wyckoff.paper.calendar import TZ

T = {"now": datetime.combine(date(2026, 11, 25), time(9, 0), TZ)}     # trong thời gian đăng ký Giải tháng 12/2026


def at(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def client(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    c.app.state.paper_clock = lambda: T["now"]
    c.app.state.paper_secdef = lambda s: None
    T["now"] = at(date(2026, 11, 25), 9)
    c.app.state.contests.create_month(2026, 12, at(date(2026, 11, 20), 8))
    new_user(c, mailer, "lan@vidu.vn")
    return c, mailer


def join(c, nick: str):
    assert c.put("/api/contests/profile", json={"nickname": nick}).status_code == 200
    version = c.get("/api/contests").json()["rules_version"]
    return c.post("/api/contests/2026-12/join", json={"accept_rules": True, "rules_version": version})


def test_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    for url in ("/api/contests", "/api/contests/2026-12", "/api/contests/rules", "/api/paper/accounts"):
        assert c.get(url).status_code == 401


def test_danh_sach_giai_va_muc_menu(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    body = c.get("/api/contests").json()
    ct = body["contests"][0]
    assert (ct["code"], ct["status"], ct["status_label"], ct["registration_open"], ct["joined"]) == \
        ("2026-12", "upcoming", "Sắp mở", True, False)
    assert ct["sessions"] == 23 and body["menu"] and body["profile"] is None
    assert body["prizes"][0] == {"label": "Hạng 1", "plan": "year", "days": 365}
    rules = c.get("/api/contests/rules").json()
    assert rules["version"] == body["rules_version"] and "quy ra tiền" in rules["body"]


def test_bieu_danh_sai_va_the_le_cu(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    r = c.put("/api/contests/profile", json={"nickname": "admin"})
    assert r.status_code == 422 and "hệ thống" in r.json()["detail"]
    r = c.post("/api/contests/2026-12/join", json={"accept_rules": True, "rules_version": 1})
    assert r.status_code == 422 and "biệt danh" in r.json()["detail"]
    c.put("/api/contests/profile", json={"nickname": "Lua_mua"})
    assert c.post("/api/contests/2026-12/join", json={"accept_rules": True, "rules_version": 99}).status_code == 409
    assert c.post("/api/contests/2026-12/join", json={"rules_version": 1}).status_code == 422   # chưa đồng ý
    assert c.get("/api/contests/2099-01").status_code == 404


def test_tham_gia_va_dat_lenh_trong_tai_khoan_giai(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert c.get("/api/paper/accounts").json() == {"accounts": []}
    r = join(c, "Lua_mua")
    assert r.status_code == 200 and r.json()["joined"]
    accs = c.get("/api/paper/accounts").json()["accounts"]
    assert [(a["code"], a["name"], a["closed"]) for a in accs] == [("2026-12", "Giải tháng 12/2026", False)]
    order = {"symbol": "DEMO", "side": "buy", "kind": "LO", "quantity": 100}
    ref = c.get("/api/paper/quote/DEMO").json()["ref"]
    r = c.post("/api/paper/orders?account=2026-12", json={**order, "price": ref})
    assert r.status_code == 409 and "01/12/2026" in r.json()["detail"]          # giải chưa bắt đầu
    check = c.post("/api/paper/orders/check?account=2026-12", json={**order, "price": ref}).json()
    assert check["checks"][0]["name"] == "contest" and not check["ok"]          # form lệnh báo trước khi gửi
    assert all(x["name"] != "contest" for x in c.post("/api/paper/orders/check", json={**order, "price": ref}).json()["checks"])
    T["now"] = at(date(2026, 12, 1), 8, 30)
    assert c.post("/api/paper/orders?account=2026-12", json={**order, "price": ref}).status_code == 201
    contest = c.get("/api/paper?account=2026-12").json()
    practice = c.get("/api/paper").json()
    assert contest["locked"] > 0 and practice["locked"] == 0                    # hai tài khoản riêng
    assert contest["contest"]["code"] == "2026-12" and practice["contest"] is None
    assert len(c.get("/api/paper/orders?account=2026-12").json()["orders"]) == 1
    assert c.get("/api/paper/orders").json()["orders"] == []
    assert c.get("/api/paper/history?account=2026-12").json()["account"]["contest_id"] is not None
    assert c.post("/api/paper/reset", json={"confirm": True}).status_code == 200   # chỉ đặt lại tập luyện
    assert c.get("/api/paper?account=2026-12").json()["locked"] > 0
    assert c.get("/api/paper?account=2099-01").status_code == 404


def test_nguoi_khac_khong_xem_duoc_tai_khoan_giai_va_bang_khong_lo_tai_san(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    join(c, "Lua_mua")
    other = TestClient(c.app)
    new_user(other, mailer, "minh@vidu.vn")
    r = other.get("/api/paper?account=2026-12")
    assert r.status_code == 409 and "Chưa tham gia" in r.json()["detail"]
    join(other, "Minh_A")
    store = c.app.state.contests
    T["now"] = at(date(2026, 12, 1), 16, 45)
    store.rank("2026-12", date(2026, 12, 1), lambda s: [], T["now"], synced_through=date(2026, 12, 1))
    detail = other.get("/api/contests/2026-12").json()
    assert detail["status"] == "running" and detail["as_of"] == "2026-12-01" and detail["entrants"] == 2
    assert [row["nickname"] for row in detail["rows"]] == ["Lua_mua", "Minh_A"]        # bằng ROI: vào trước
    assert detail["me"]["nickname"] == "Minh_A" and detail["me"]["rank"] == 2
    for row in detail["rows"]:
        assert set(row) == {"rank", "nickname", "roi_pct", "active_sessions", "eligible_sessions", "top_pct"}
    assert [h["rank"] for h in detail["history"]] == [2]
    assert other.post("/api/contests/2026-12/leave", json={"confirm": True}).json() == {"code": "2026-12",
                                                                                       "joined": False}
    assert other.get("/api/paper/accounts").json()["accounts"] == []
