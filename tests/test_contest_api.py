"""API Giải đấu (#86 bước 5): danh sách giải, biệt danh, thể lệ, tham gia, tài khoản giải qua /api/paper?account=,
bảng xếp hạng không lộ tổng tài sản hay mã, tách người dùng."""
from __future__ import annotations

from datetime import date, datetime, time

from fastapi.testclient import TestClient

from tests.test_accounts import invite, make, new_user, signup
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
    version = c.get("/api/contests/rules").json()["version"]                  # bản hiện hành
    r = c.post("/api/contests/2026-12/join", json={"accept_rules": True, "rules_version": version})
    assert r.status_code == 422 and "biệt danh" in r.json()["detail"]
    c.put("/api/contests/profile", json={"nickname": "Lua_mua"})
    assert c.post("/api/contests/2026-12/join", json={"accept_rules": True, "rules_version": 99}).status_code == 409
    assert c.post("/api/contests/2026-12/join", json={"rules_version": version}).status_code == 422   # chưa đồng ý
    assert c.get("/api/contests/2099-01").status_code == 404


def test_tham_gia_va_dat_lenh_trong_tai_khoan_giai(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert c.get("/api/paper/accounts").json() == {"accounts": []}
    r = join(c, "Lua_mua")
    assert r.status_code == 200 and r.json()["joined"]
    accs = c.get("/api/paper/accounts").json()["accounts"]
    assert [(a["code"], a["name"], a["closed"]) for a in accs] == [("2026-12", "Giải tháng 12/2026", False)]
    assert (accs[0]["status"], accs[0]["start_day"], accs[0]["capital"]) == ("upcoming", "2026-12-01", 100_000_000)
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
    assert other.get("/api/paper/portfolio?account=2026-12").status_code == 409
    assert other.put("/api/paper/rebalance?account=2026-12", json={"targets": {}}).status_code == 409   # chưa tham gia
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
        # prize: giải thưởng (dự kiến) theo hạng; avatar: chỉ màu da, tóc, áo của nhân vật
        assert set(row) == {"rank", "nickname", "roi_pct", "active_sessions", "eligible_sessions", "top_pct",
                            "prize", "avatar"}
        assert row["avatar"] is None or set(row["avatar"]) == {"skin", "hair", "cloth"}
    assert [h["rank"] for h in detail["history"]] == [2]
    with store.db.connect(write=True) as conn:                                         # giải đóng: chỉ xem
        conn.execute("UPDATE paper_accounts SET closed_at = ? WHERE contest_id IS NOT NULL", (T["now"].isoformat(),))
    assert other.put("/api/paper/rebalance?account=2026-12", json={"targets": {}}).status_code == 409
    assert other.get("/api/paper/scenario?account=2026-12").status_code == 200
    assert other.post("/api/contests/2026-12/leave", json={"confirm": True}).json() == {"code": "2026-12",
                                                                                       "joined": False}
    assert other.get("/api/paper/accounts").json()["accounts"] == []


def test_the_chia_se_chup_so_lieu_cong_khai_va_thu_hoi(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    join(c, "Lua_mua")
    assert c.post("/api/contests/2026-12/share", json={"confirm": True}).status_code == 422      # chưa có hạng
    assert c.post("/api/contests/2026-12/share", json={}).status_code == 422                      # thiếu confirm
    store = c.app.state.contests
    T["now"] = at(date(2026, 12, 1), 16, 45)
    store.rank("2026-12", date(2026, 12, 1), lambda s: [], T["now"], synced_through=date(2026, 12, 1))
    r = c.post("/api/contests/2026-12/share", json={"confirm": True})
    assert r.status_code == 201
    card = r.json()
    token = card["token"]
    assert (card["rank"], card["entrants"], card["sessions"], card["top_pct"], card["views"]) == (1, 1, 1, None, 0)
    assert c.post("/api/contests/2026-12/share", json={"confirm": True}).json()["token"] == token  # cùng phiên: thẻ cũ
    assert [s["token"] for s in c.get("/api/contests/2026-12").json()["shares"]] == [token]

    anon = TestClient(c.app)                       # người xem không đăng nhập
    pub = anon.get(f"/api/share/{token}")
    assert pub.status_code == 200 and pub.json()["background"] is None and card["background"] is None
    shares_worn, seen = c.app.state.contest_shares.worn, []
    c.app.state.contest_shares.worn = lambda slot, users: seen.append(slot) or {u: "night_card" for u in users}
    assert anon.get(f"/api/share/{token}").json()["background"] == "night_card" and seen == ["card"]   # theo món đang trang bị
    c.app.state.contest_shares.worn = shares_worn
    assert set(pub.json()) == {"token", "nickname", "contest", "day", "roi_pct", "rank", "entrants", "top_pct",
                               "sessions", "created", "medal", "kind", "background"}                     # không người dùng, tiền, mã
    assert pub.json()["medal"] is None                                             # giải chưa trao
    assert pub.json()["nickname"] == "Lua_mua" and pub.json()["contest"] == "Giải tháng 12/2026"
    assert anon.post(f"/api/share/{token}/open").status_code == 204
    # Đăng ký từ link của thẻ: đếm một lượt
    assert signup(anon, "moi@vidu.vn", invite(c), share=token).status_code == 202
    mine = c.get("/api/contests/2026-12").json()["shares"][0]
    assert (mine["views"], mine["signups"]) == (1, 1)

    # Biệt danh bị ẩn sau khi tạo: thẻ cũng ẩn
    assert store.hide_nickname("lan@vidu.vn")
    assert anon.get(f"/api/share/{token}").json()["nickname"] == f"Nhà đầu tư #{store.profile('lan@vidu.vn')['id']}"
    other = TestClient(c.app)
    new_user(other, mailer, "minh@vidu.vn")
    assert other.delete(f"/api/contests/shares/{token}").status_code == 404           # không phải thẻ của mình
    assert c.delete(f"/api/contests/shares/{token}").status_code == 204
    assert anon.get(f"/api/share/{token}").status_code == 404
    assert c.get("/api/contests/2026-12").json()["shares"] == []


def test_nhan_vat_luu_lua_chon_rieng_tung_nguoi(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    assert c.get("/api/contests/avatar").json() == {"avatar": None, "gown": False, "profile": None, "medals": [], "locked": False,
                                                    "nickname_locked": False}
    av = {"skin": 1, "hair": 3, "cloth": 7, "style": "pony", "outfit": "aodai", "acc": "crown"}
    r = c.put("/api/contests/avatar", json=av)
    assert r.status_code == 200 and r.json()["avatar"] == av
    assert c.get("/api/contests").json()["avatar"] == av
    assert c.put("/api/contests/avatar", json={**av, "style": "mohawk"}).status_code == 422
    assert c.put("/api/contests/avatar", json={**av, "skin": 4}).status_code == 422
    assert c.put("/api/contests/avatar", json={**av, "hair": -1}).status_code == 422
    assert c.get("/api/contests/avatar").json()["avatar"] == av                    # lựa chọn sai không ghi đè
    assert c.put("/api/contests/avatar", json={**av, "acc": "none"}).json()["avatar"]["acc"] == "none"
    other = TestClient(c.app)
    new_user(other, mailer, "minh@vidu.vn")
    assert other.get("/api/contests/avatar").json()["avatar"] is None

