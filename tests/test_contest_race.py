"""Đường đua giải tháng (#86): ba áo, khoảng cách, diễn biến, đóng băng không lộ hạng và ROI của người khác."""
from __future__ import annotations

import json
from datetime import date, timedelta

from tests.test_contests import CFG, D1, D2, HOL, _two_players, at, contests, dec  # noqa: F401
from tests.test_contest_api import client, join
from wyckoff.contest_race import Mark, build_race, events_of, histogram, jerseys, named_users
from wyckoff.contests import session_days

DAYS = session_days(D1, date(2026, 12, 31), HOL)


def m(user: str, rank: int, roi: float, dd: float = 1.0, active: int = 3) -> Mark:
    return Mark(user, rank, roi, dd, active)


def race(boards, visible, me="lan", **kw):
    people = {x.user_key: {"nickname": f"N_{x.user_key}", "avatar": None} for rows in boards.values() for x in rows}
    return build_race(sessions=DAYS, boards=boards, visible=visible, me=me, people=people,
                      index={d: 1.0 for d in boards}, top_n=kw.pop("top_n", 100), min_active=3)


def test_ba_ao():
    past = [m("a", 1, 5), m("b", 2, 4), m("c", 3, 1), m("d", 4, -1)]
    day = [m("a", 1, 6, 4.0), m("d", 2, 5, 0.2, active=1), m("c", 3, 3, 0.5), m("b", 4, -2, 0.1)]
    j = jerseys(day, past, 3)
    assert j["lead"]["user"] == "a"
    assert j["steady"] == {"user": "c", "roi_pct": 3, "max_drawdown_pct": 0.5}   # d thiếu phiên, b đang lỗ
    assert j["climb"] == {"user": "d", "places": 2}
    assert jerseys(day, None, 3)["climb"] is None and jerseys([], None, 3)["lead"] is None
    assert jerseys([m("a", 1, -1)], None, 3)["steady"] is None


def test_phan_bo_dem_du_nguoi_va_can_moc_0():
    assert histogram([m("a", 1, 1)] * 9, "a") is None
    rows = [m(f"u{i}", i, 9.7 - i) for i in range(1, 21)]
    h = histogram(rows, "u1")
    assert sum(h["bins"]) == 20 and len(h["bins"]) <= 16
    assert (h["from_pct"] / h["step_pct"]).is_integer() and h["mine"] == len(h["bins"]) - 1
    flat = histogram([m(f"u{i}", i, 0.0) for i in range(12)], None)
    assert flat["bins"] == [12] and flat["mine"] is None
    wild = histogram([m("x", 1, 5000.0)] + [m(f"u{i}", i, 0.0) for i in range(2, 12)], None)
    assert sum(wild["bins"]) == 11


def test_dien_bien():
    prev = [m("a", 1, 5), m("b", 2, 4), m("c", 3, 1), m("lan", 4, 0)]
    day = [m("c", 1, 6), m("a", 2, 5), m("lan", 3, 4), m("b", 4, 1)]
    assert events_of(day, prev, "lan") == [
        {"kind": "lead", "user": "c", "from": "a"}, {"kind": "climb", "user": "c", "places": 2, "rank": 1},
        {"kind": "climb", "user": "lan", "places": 1, "rank": 3}]
    assert events_of(day, [], "lan") == []


def test_khoang_cach_va_bac_thay_doi():
    r = race({D1: [m("a", 1, 5), m("b", 2, 3), m("lan", 3, 1)], D2: [m("a", 1, 5), m("lan", 2, 4), m("b", 3, 3.5)]}, D2)
    last = r["mine"][-1]
    assert (last["rank"], last["moved"], last["vs_index_pct"]) == (2, 1, 3.0)
    assert (last["above"]["nickname"], last["above"]["gap_pct"]) == ("N_a", 1)
    assert (last["below"]["nickname"], last["below"]["gap_pct"], last["below"]["rank"]) == ("N_b", 0.5, 3)
    assert r["runners"][1]["you"] and [p["s"] for p in r["runners"][1]["points"]] == [1, 2]
    assert r["public_to"] == r["last"] == 2 and len(r["sessions"]) == 23


def test_ngoai_top_van_co_duong_cua_minh():
    r = race({D1: [m("a", 1, 5), m("b", 2, 3), m("lan", 3, 1)]}, D1, top_n=1)
    assert [x["nickname"] for x in r["runners"]] == ["N_a", "N_lan"]
    assert r["mine"][0]["above"]["runner"] is None                    # có tên nhưng không có đường


def test_nguoi_roi_giai_khong_con_duong():
    r = race({D1: [m("a", 1, 5), m("lan", 2, 1)], D2: [m("lan", 1, 1)]}, D2)
    assert "N_a" not in json.dumps(r)


def test_dong_bang_khong_lo_phien_moi_cua_nguoi_khac():
    """Người dẫn đầu mới trong khoảng đóng băng không xuất hiện ở bất kỳ phần nào; mình chỉ có ROI, không có hạng."""
    r = race({D1: [m("a", 1, 5), m("lan", 2, 1)], D2: [m("lan", 1, 77.5), m("a", 2, 66.25), m("moi", 3, 55.125)]}, D1)
    text = json.dumps(r)
    assert "66.25" not in text and "N_moi" not in text
    assert [f["s"] for f in r["frames"]] == [1] and r["public_to"] == 1 and r["last"] == 2
    assert all(p["s"] == 1 for x in r["runners"] for p in x["points"])      # kể cả đường của mình trong `runners`
    tail = r["mine"][-1]
    assert (tail["roi_pct"], tail["rank"], tail["moved"], tail["above"], tail["below"]) == (77.5, None, None, None, None)
    outside = race({D1: [m("a", 1, 5)], D2: [m("a", 1, 66.25)]}, D1, me="khach")
    assert outside["mine"] == [] and outside["last"] == 1 and [x["s"] for x in outside["index"]] == [1]


def test_chua_xep_phien_nao():
    r = race({}, None)
    assert r["runners"] == r["frames"] == r["mine"] == [] and r["last"] == 0


def test_kho_giai_dong_bang_that(contests, dec):      # noqa: F811
    _two_players(contests)
    closes = {"HPG": [(D1, 27.5)]}
    contests.rank("2026-12", D1, lambda s: closes[s], at(D1, 16, 45), synced_through=D1)
    index = [(D1 - timedelta(days=1), 1000.0), (D1, 1010.0)]
    r = contests.race("2026-12", "minh", index)
    assert [x["nickname"] for x in r["runners"]] == ["Lua_mua", "Minh_A"] and r["index"] == [{"s": 1, "roi_pct": 1.0}]
    assert r["mine"][0]["vs_index_pct"] == -1.0
    late = DAYS[-CFG.freeze_sessions]
    closes["HPG"].append((late, 40.0))
    contests.rank("2026-12", late, lambda s: closes[s], at(late, 16, 45), synced_through=late)
    r = contests.race("2026-12", "minh", index)
    assert r["public_to"] == 1 and r["last"] == len(DAYS) - CFG.freeze_sessions + 1
    contests.reveal("2026-12", at(late, 18))
    assert contests.race("2026-12", "minh", index)["public_to"] == r["last"]


def test_api_khong_lo_tai_khoan_va_giai_la(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert join(c, "Lua_mua").status_code == 200
    body = c.get("/api/contests/2026-12/race")
    assert body.status_code == 200 and body.json()["runners"] == []
    c.app.state.contests.rank("2026-12", D1, lambda s: [], at(D1, 16, 45), synced_through=D1)
    r = c.get("/api/contests/2026-12/race")
    assert r.json()["runners"][0]["nickname"] == "Lua_mua"
    assert not any(x in r.text for x in ("vidu.vn", "user_key", "total_vnd", '"user"'))
    assert c.get("/api/contests/2099-01/race").status_code == 404
    c.cookies.clear()
    assert c.get("/api/contests/2026-12/race").status_code == 401


def test_sut_giam_ao_lam_chi_gui_cho_chinh_chu():
    """Thể lệ: bảng chỉ hiện biệt danh, hạng, ROI, số phiên có lệnh; sụt giảm của người khác không ra khỏi server"""
    boards = {D1: [m("a", 1, 5, dd=2.0), m("b", 2, 3, dd=0.5), m("lan", 3, 1)]}
    other = race(boards, D1)["frames"][0]["jerseys"]["steady"]
    assert other["nickname"] == "N_b" and "max_drawdown_pct" not in other
    assert race(boards, D1, me="b")["frames"][0]["jerseys"]["steady"]["max_drawdown_pct"] == 0.5


def test_ao_va_dien_bien_chi_neu_nguoi_trong_top():
    """Người ngoài top bảng vượt nhiều bậc nhất, sụt giảm ít nhất: không lên áo, diễn biến; chỉ tên người được nêu bị lấy"""
    b1 = [m("a", 1, 9), m("b", 2, 8), m("c", 3, 3), m("d", 4, 2), m("e", 5, 1), m("lan", 6, 0.5)]
    b2 = [m("a", 1, 9), m("b", 2, 8), m("e", 3, 4, dd=0.1), m("c", 4, 3), m("lan", 5, 2.5), m("d", 6, 1)]
    boards = {D1: b1, D2: b2}
    f = race(boards, D2, top_n=2)["frames"][-1]
    assert f["jerseys"]["climb"] is None and f["jerseys"]["steady"]["nickname"] in ("N_a", "N_b")
    assert [(e["kind"], e["you"]) for e in f["events"]] == [("climb", True)]
    assert f["entrants"] == 6                                        # số đếm chung vẫn tính cả đoàn
    assert named_users(boards, D2, "lan", 2) == {"a", "b", "lan", "e", "c", "d"}
    assert named_users(boards, D2, "a", 2) == {"a", "b"}


def test_giai_nhom_khong_co_duong_dua(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert join(c, "Lua_mua").status_code == 200
    r = c.post("/api/leagues", json={"name": "Nhóm Wyckoff", "duration": "week"})
    assert r.status_code in (200, 201), r.text
    assert c.get(f"/api/contests/{r.json()['code']}/race").status_code == 404


def test_nguoi_tung_dan_dau_van_co_duong():
    """Ngoài top bảng hiện tại nhưng từng ở nhóm đầu một phiên cũ: bảng của phiên đó không thủng hạng"""
    r = race({D1: [m("a", 1, 9), m("b", 2, 8), m("lan", 3, 1)], D2: [m("b", 1, 9), m("lan", 2, 2), m("a", 3, 1)]}, D2, top_n=1)
    assert {x["nickname"] for x in r["runners"]} == {"N_a", "N_b", "N_lan"}
    assert r["frames"][0]["jerseys"]["lead"]["runner"] is not None
