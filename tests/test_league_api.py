"""API Giải nhóm (#102 bước 3): tạo giải, trang mời, vào giải, sảnh chờ, sửa luật, mời ra, hủy, tài khoản giải nhóm qua
/api/paper?account=, người ngoài nhận 404, bảng không lộ tài khoản hay tổng tài sản."""
from __future__ import annotations

from datetime import date, datetime, time

from fastapi.testclient import TestClient

from tests.test_accounts import make, new_user
from wyckoff.paper.calendar import TZ

T = {"now": datetime.combine(date(2026, 11, 25), time(9, 0), TZ)}


def at(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def client(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    c.app.state.paper_clock = lambda: T["now"]
    c.app.state.paper_secdef = lambda s: None
    T["now"] = at(date(2026, 11, 25), 9)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.put("/api/contests/profile", json={"nickname": "Lan_A"}).status_code == 200
    return c, mailer


def other(c, mailer, email: str, nick: str | None):
    o = TestClient(c.app)
    new_user(o, mailer, email)
    if nick:
        assert o.put("/api/contests/profile", json={"nickname": nick}).status_code == 200
    return o


def create(c, **kw):
    r = c.post("/api/leagues", json={"name": "Nhóm Wyckoff", "duration": "week", **kw})
    assert r.status_code == 201, r.text
    return r.json()


def test_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    for url in ("/api/leagues", "/api/leagues/nhom-abc", "/api/leagues/invite/MML-ABCDEF"):
        assert c.get(url).status_code == 401


def test_tao_giai_va_danh_sach(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    body = c.get("/api/leagues").json()
    assert body["leagues"] == [] and body["nickname"] == "Lan_A"
    assert body["options"]["start_days"][0] == "2026-11-26" and body["options"]["capitals"][0] == 100_000_000
    # Lịch khớp với giải tạo thật bên dưới: giải tuần 5 phiên, vào muộn hết phiên 1; giải tháng tới hết phiên 5
    plan = body["options"]["schedule"]["2026-11-26"]
    assert plan["week"] == {"end": "2026-12-02", "late": "2026-11-26"} and plan["month"]["late"] == "2026-12-02"
    assert sorted(body["options"]["schedule"]) == body["options"]["start_days"] and body["options"]["blocked"] is None
    lg = create(c, max_weight_pct=20)
    assert (lg["status"], lg["start_day"], lg["end_day"], lg["is_owner"], lg["agreed"]) == \
        ("upcoming", "2026-11-26", "2026-12-02", True, True)
    assert lg["invite_code"].startswith("MML-") and lg["member_list"] == [
        {"nickname": "Lan_A", "owner": True, "you": True, "agreed": True}]
    mine = c.get("/api/leagues").json()["leagues"]
    assert [x["code"] for x in mine] == [lg["code"]] and mine[0]["invite_code"] == lg["invite_code"]
    r = c.post("/api/leagues", json={"name": "ab"})
    assert r.status_code == 422 and "Tên giải" in r.json()["detail"]
    r = c.post("/api/leagues", json={"name": "Nhóm khác", "max_weight_pct": 40})
    assert r.status_code == 422 and "Tỷ trọng" in r.json()["detail"]


def test_moi_vao_giai_sua_luat_va_dong_y_lai(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    lg = create(c)
    code, invite = lg["code"], lg["invite_code"]
    minh = other(c, mailer, "minh@vidu.vn", "Minh_B")
    assert minh.get(f"/api/leagues/{code}").status_code == 404                # chưa vào: như mã sai
    assert minh.get("/api/leagues/invite/MML-ZZZZZZ").status_code == 404
    pv = minh.get(f"/api/leagues/invite/{invite.lower()}").json()            # gõ chữ thường vẫn nhận
    assert (pv["name"], pv["owner"], pv["members"], pv["joined"], pv["can_join"]) == \
        ("Nhóm Wyckoff", "Lan_A", 1, False, True)
    assert "invite_code" not in pv
    assert minh.post(f"/api/leagues/invite/{invite}/join", json={"rules_version": 1}).status_code == 422
    assert minh.post(f"/api/leagues/invite/{invite}/join",
                     json={"accept_rules": True, "rules_version": 9}).status_code == 409
    got = minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1}).json()
    assert got["code"] == code and not got["is_owner"] and "invite_code" not in got
    assert [m["nickname"] for m in got["member_list"]] == ["Lan_A", "Minh_B"]
    # chủ giải đổi luật: thành viên phải đồng ý lại; người khác không sửa được
    assert minh.patch(f"/api/leagues/{code}", json={"name": "Nhóm của Minh"}).status_code == 403
    upd = c.patch(f"/api/leagues/{code}", json={"format": "roi", "description": "Luyện tập"}).json()
    assert (upd["format"], upd["rules_version"], upd["description"]) == ("roi", 2, "Luyện tập")
    assert [m["agreed"] for m in upd["member_list"]] == [True, False]
    assert minh.get(f"/api/leagues/{code}").json()["agreed"] is False
    assert minh.post(f"/api/leagues/{code}/rules", json={"accept_rules": True, "rules_version": 2}).json()["agreed"]
    # huy hiệu nhóm chỉ để hiển thị: đổi thì không phải đồng ý lại
    assert upd["crest"] is None
    upd = c.patch(f"/api/leagues/{code}", json={"crest": 4}).json()
    assert (upd["crest"], upd["rules_version"]) == (4, 2) and [m["agreed"] for m in upd["member_list"]] == [True, True]
    assert c.patch(f"/api/leagues/{code}", json={"crest": 8}).status_code == 422
    assert minh.get("/api/leagues").json()["leagues"][0]["crest"] == 4
    # mã mời mới: mã cũ hết hiệu lực
    new = c.post(f"/api/leagues/{code}/invite-code", json={"confirm": True}).json()["invite_code"]
    assert new != invite and minh.get(f"/api/leagues/invite/{invite}").status_code == 404


def test_tai_khoan_giai_nhom_ty_trong_moi_ra_va_nguoi_ngoai(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    lg = create(c, max_weight_pct=20)
    code, invite = lg["code"], lg["invite_code"]
    minh = other(c, mailer, "minh@vidu.vn", "Minh_B")
    ha = other(c, mailer, "ha@vidu.vn", "Ha_C")
    minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1})
    accs = minh.get("/api/paper/accounts").json()["accounts"]
    assert [(a["code"], a["kind"], a["status"]) for a in accs] == [(code, "league", "upcoming")]
    assert ha.get(f"/api/paper?account={code}").status_code == 404           # người ngoài: không lộ giải
    T["now"] = at(date(2026, 11, 26), 8, 30)
    ref = minh.get("/api/paper/quote/DEMO").json()["ref"]
    big = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref,
           "quantity": int(25_000_000 / (ref * 1000)) // 100 * 100 + 100}   # trên 25 triệu đồng
    check = minh.post(f"/api/paper/orders/check?account={code}", json=big).json()
    weight = next(x for x in check["checks"] if x["name"] == "weight")
    assert weight["status"] == "fail" and "giới hạn 20%" in weight["detail"]
    small = {**big, "quantity": 100}
    assert minh.post(f"/api/paper/orders?account={code}", json=small).status_code == 201
    # chủ giải mời Minh ra: lệnh chờ hết hạn, tài khoản chỉ còn xem, không vào lại được
    assert c.post(f"/api/leagues/{code}/kick", json={"nickname": "Minh_B"}).status_code == 422   # thiếu confirm
    out = c.post(f"/api/leagues/{code}/kick", json={"confirm": True, "nickname": "minh_b"}).json()
    assert [m["nickname"] for m in out["member_list"]] == ["Lan_A"]
    assert minh.get(f"/api/leagues/{code}").status_code == 404
    orders = minh.get(f"/api/paper/orders?account={code}").json()["orders"]
    assert [(o["status"], o["reason"]) for o in orders] == [("expired", "contest_left")]
    r = minh.post(f"/api/paper/orders?account={code}", json=small)
    assert r.status_code == 409 and "chỉ còn xem" in r.json()["detail"]
    assert minh.get("/api/paper/accounts").json()["accounts"] == []
    pv = minh.get(f"/api/leagues/invite/{invite}").json()
    assert pv["can_join"] is False
    r = minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1})
    assert r.status_code == 409 and "mời bạn ra" in r.json()["detail"]


def test_roi_giai_huy_giai_va_bang(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    lg = create(c)
    code, invite = lg["code"], lg["invite_code"]
    minh = other(c, mailer, "minh@vidu.vn", "Minh_B")
    minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1})
    assert c.post(f"/api/leagues/{code}/leave", json={"confirm": True}).status_code == 422   # chủ giải không rời
    assert minh.post(f"/api/leagues/{code}/leave", json={"confirm": True}).json() == {"code": code, "joined": False}
    assert minh.get(f"/api/leagues/{code}/race").status_code == 404       # đã rời: không còn xem Đường đua
    # rời (không bị mời ra) thì vào lại được, cùng tài khoản
    again = minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1})
    assert again.status_code == 200 and again.json()["members"] == 2
    board = minh.get(f"/api/leagues/{code}/board").json()
    assert board == {"day": None, "format": "score", "index_roi_pct": None, "rows": []}
    race = minh.get(f"/api/leagues/{code}/race").json()                  # chưa xếp phiên nào
    assert (race["runners"], race["frames"], race["mine"], race["last"], len(race["sessions"])) == ([], [], [], 0, 5)
    ha = other(c, mailer, "ha@vidu.vn", "Ha_C")
    assert ha.get(f"/api/leagues/{code}/race").status_code == 404         # người ngoài giải
    assert minh.post(f"/api/leagues/{code}/cancel", json={"confirm": True}).status_code == 403
    assert c.post(f"/api/leagues/{code}/cancel", json={"confirm": True}).json()["status"] == "canceled"
    assert c.get("/api/leagues").json()["leagues"][0]["status"] == "canceled"
    assert minh.get("/api/paper/accounts").json()["accounts"] == []
    assert minh.get(f"/api/leagues/invite/{invite}").status_code == 404


def test_bang_tin_va_cam_xuc_qua_api(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    lg = create(c)
    code, invite = lg["code"], lg["invite_code"]
    minh = other(c, mailer, "minh@vidu.vn", "Minh_B")
    minh.post(f"/api/leagues/invite/{invite}/join", json={"accept_rules": True, "rules_version": 1})
    feed = minh.get(f"/api/leagues/{code}/feed").json()
    assert [x["text"] for x in feed["items"]] == ["Minh_B vừa vào giải", "Lan_A vừa vào giải"]
    assert set(feed["reactions"]) == {"clap", "fire", "laugh", "wow"}
    key = feed["items"][1]["key"]
    item = minh.post(f"/api/leagues/{code}/feed/react", json={"key": key, "kind": "p1"}).json()
    assert item["replies"] == [{"nickname": "Minh_B", "text": "Chúc mừng!", "kind": "p1", "you": True}]
    assert minh.post(f"/api/leagues/{code}/feed/react", json={"key": "join:0", "kind": "clap"}).status_code == 404
    assert minh.post(f"/api/leagues/{code}/feed/react", json={"key": key, "kind": "xx"}).status_code == 422
    ha = other(c, mailer, "ha@vidu.vn", "Ha_C")
    assert ha.get(f"/api/leagues/{code}/feed").status_code == 404
    notes = c.get("/api/notifications?category=contest").json()
    assert notes["items"][0]["kind"] == "league_joined" and notes["items"][0]["body"] == "Minh_B vừa vào Nhóm Wyckoff"


def test_tong_ket_cong_khai_danh_muc_va_the_chia_se_qua_api(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    lg = create(c)
    code = lg["code"]
    assert c.get(f"/api/leagues/{code}/summary").status_code == 409            # chưa kết thúc
    assert c.put(f"/api/leagues/{code}/me", json={"show_portfolio": True}).json() == {"show_portfolio": True}
    assert c.post(f"/api/leagues/{code}/share", json={}).status_code == 422     # cần {confirm: true}
    assert c.post(f"/api/leagues/{code}/share", json={"confirm": True}).status_code == 409   # chưa có hạng
    assert c.get(f"/api/leagues/{code}/shares").json() == {"shares": []}
    ha = other(c, mailer, "ha@vidu.vn", "Ha_C")
    for path in ("summary", "shares"):
        assert ha.get(f"/api/leagues/{code}/{path}").status_code == 404
    assert ha.put(f"/api/leagues/{code}/me", json={"show_portfolio": True}).status_code == 404
    assert c.post("/api/leagues", json={"name": "Mùa 2", "duration": "week", "rematch": code}).status_code == 422


def test_het_luot_tao_giai_bao_truoc(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    create(c, duration="month")
    create(c, name="Nhóm thứ hai")
    msg = c.get("/api/leagues").json()["options"]["blocked"]
    assert msg == "Bạn đang có 2 giải tự tạo chưa kết thúc, là mức tối đa. Giải sớm nhất kết thúc ngày 02/12/2026."
    r = c.post("/api/leagues", json={"name": "Nhóm thứ ba", "duration": "week"})
    assert r.status_code == 422 and r.json()["detail"] == msg
