"""Hành trình đầu tư (#95): tiến độ từ dữ liệu sẵn có, mở chặng theo thứ tự, nhận thưởng một lần, tách người dùng."""
from __future__ import annotations

from datetime import datetime

import pytest

from tests.test_accounts import make, new_user
from wyckoff.journey import CHESTS, STAGES, JourneyStore, StageLocked

NOW = datetime(2026, 11, 30, 10, 0)


def store(db, user: str = "a") -> JourneyStore:
    return JourneyStore(db, lambda: NOW).for_user(user)


def lessons(db, user: str, course: str, n: int) -> None:
    store(db)                                           # tạo bảng của khóa học, Theo dõi, Đầu tư giả lập
    with db.connect(write=True) as c:
        for i in range(n):
            c.execute("INSERT INTO course_progress (user_key, course, lesson, finished_at) VALUES (?, ?, ?, ?)",
                      (user, course, f"{course}-{i}", "2026-11-01"))


def quiz(db, user: str, lesson: str, score: int, total: int = 5) -> None:
    store(db)
    with db.connect(write=True) as c:
        c.execute("INSERT INTO quiz_attempts (user_key, course, lesson, answers, score, total, created_at) "
                  "VALUES (?, 'nhap-mon', ?, '[]', ?, ?, '2026-11-01')", (user, lesson, score, total))


def order(db, user: str, symbol: str = "HPG", side: str = "buy", reason: str | None = None,
          fills: int = 0, day: str = "2026-11-02") -> None:
    store(db)
    with db.connect(write=True) as c:
        oid = c.insert("INSERT INTO paper_orders (account_id, user_key, symbol, exchange, side, kind, price, quantity, "
                       "status, ref_price, floor_price, ceiling_price, session_date, not_before, placed_at, reason_tag) "
                       "VALUES (1, ?, ?, 'HOSE', ?, 'LO', 25.0, 100, 'filled', 25.0, 23.25, 26.75, ?, ?, ?, ?)",
                       (user, symbol, side, day, day, day, reason))
        for _ in range(fills):
            c.execute("INSERT INTO paper_fills (order_id, account_id, user_key, symbol, side, quantity, price, value, fee, "
                      "tax, filled_at, session_date, available_at) VALUES (?, 1, ?, ?, ?, 100, 25.0, 2500000, 3750, 0, ?, ?, ?)",
                      (oid, user, symbol, side, day, day, day))


def rule(db, user: str, symbol: str, side: str = "loss") -> None:
    store(db)
    with db.connect(write=True) as c:
        c.execute("INSERT INTO paper_rules (account_id, user_key, symbol, kind, value, side, created) "
                  "VALUES (1, ?, ?, 'pct', 5, ?, '2026-11-01')", (user, symbol, side))


def paper_account(db, user: str) -> None:
    store(db)
    with db.connect(write=True) as c:
        c.execute("INSERT INTO paper_accounts (user_key, capital, created) VALUES (?, 100000000, '2026-11-01')", (user,))


def finish_stage_1(db, user: str = "a") -> None:
    lessons(db, user, "nhap-mon", 3)
    quiz(db, user, "nhap-mon-0", 4)
    paper_account(db, user)


def test_moi_bat_dau(db):
    v = store(db).view()
    assert (v["xp"], v["gems"]) == (0, 0)
    assert v["xp_total"] == sum(s.xp for s in STAGES) and len(v["stages"]) == 5
    assert v["gems_total"] == sum(s.gems for s in STAGES) + sum(ch.gems for ch in CHESTS)
    assert v["streak"] == 0
    assert v["chests"] == [{"id": "ruong-giua", "title": "Thưởng giữa đường", "after": "thuc-hanh-gia-lap", "xp": 0,
                            "gems": 50, "status": "locked", "claimed": False, "claimable": False, "claimed_at": None}]
    assert [s["status"] for s in v["stages"]] == ["current", "locked", "locked", "locked", "locked"]
    first = v["stages"][0]
    assert [m["id"] for m in first["missions"]] == ["intro-lessons", "quiz-pass", "paper-account"]
    assert first["missions"][0] == {"id": "intro-lessons", "title": "Học xong 3 bài khóa Nhập môn chứng khoán",
                                     "target": 3, "count": 0, "done": False, "href": "/khoa-hoc/nhap-mon",
                                     "action": "Vào khóa Nhập môn", "why": STAGES[0].missions[0].why}
    assert all(m["why"] for s in v["stages"] for m in s["missions"])
    assert v["rhythm"]["active_days"] == 0 and v["rhythm"]["best_streak"] == 0


def test_quiz_duoi_70_khong_tinh(db):
    lessons(db, "a", "nhap-mon", 7)
    quiz(db, "a", "nhap-mon-0", 3)                     # 60%
    s = store(db).view()["stages"][0]
    paper_account(db, "a")
    assert s["missions"][0]["count"] == 3               # chặn ở mục tiêu
    assert s["missions"][1]["done"] is False and s["status"] == "current"
    quiz(db, "a", "nhap-mon-0", 4)                      # 80%
    assert store(db).view()["stages"][0]["status"] == "done"


def test_mo_chang_theo_thu_tu_va_nhan_thuong_mot_lan(db):
    s = store(db)
    with pytest.raises(StageLocked):
        s.claim("hoc-nen-tang")
    finish_stage_1(db)
    # Chặng 3 đủ dữ liệu nhưng chặng 2 chưa xong: vẫn khóa, không nhận được
    lessons(db, "a", "co-ban", 3)
    lessons(db, "a", "wyckoff", 3)
    with pytest.raises(StageLocked):
        s.claim("doc-thi-truong")
    v = s.claim("hoc-nen-tang")
    assert (v["xp"], v["gems"]) == (100, 50)
    assert v["stages"][0]["claimed"] and v["stages"][0]["claimed_at"] == "2026-11-30T10:00:00"
    assert v["stages"][1]["status"] == "current" and v["stages"][2]["status"] == "locked"
    assert s.claim("hoc-nen-tang")["xp"] == 100        # nhận lại không cộng thêm
    with pytest.raises(KeyError):
        s.claim("khong-co")


def test_dem_tu_dau_tu_gia_lap(db):
    finish_stage_1(db)
    order(db, "a", reason="breakout", fills=1)
    order(db, "a", "FPT", fills=1, day="2026-11-03")
    order(db, "a", "VNM", fills=1, day="2026-11-04")
    order(db, "a", "HPG", side="sell", fills=1, day="2026-11-05")
    rule(db, "a", "HPG")
    rule(db, "a", "FPT", side="profit")
    v = store(db).view()
    counts = {m["id"]: m["count"] for st in v["stages"] for m in st["missions"]}
    assert counts["first-order"] == 1 and counts["fills"] == 3 and counts["reason"] == 1
    assert counts["diversify"] == 3 and counts["sell"] == 1 and counts["loss-rule"] == 1
    assert counts["sessions"] == 4 and counts["rules-symbols"] == 2
    assert v["stages"][1]["status"] == "done" and v["stages"][1]["claimable"]


def test_chang_da_nhan_giu_trang_thai_xong(db):
    finish_stage_1(db)
    store(db).claim("hoc-nen-tang")
    with db.connect(write=True) as c:
        c.execute("DELETE FROM course_progress WHERE user_key = 'a'")
    st = store(db).view()["stages"]
    assert st[0]["status"] == "done" and st[0]["done_count"] == 3 and st[1]["status"] == "current"


def test_moi_nguoi_chi_thay_hanh_trinh_cua_minh(db):
    finish_stage_1(db, "a")
    store(db, "a").claim("hoc-nen-tang")
    v = store(db, "b").view()
    assert v["xp"] == 0 and v["stages"][0]["status"] == "current"
    assert v["stages"][0]["missions"][0]["count"] == 0


def test_api(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.get("/api/journey").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")                  # bản miễn phí dùng được
    body = c.get("/api/journey").json()
    assert body["xp"] == 0 and body["stages"][0]["status"] == "current"
    assert c.post("/api/journey/hoc-nen-tang/claim").status_code == 409
    assert c.post("/api/journey/khong-co/claim").status_code == 404
    assert c.post("/api/journey/ruong-giua/claim").status_code == 409
    db = c.app.state.billing.db
    finish_stage_1(db, "lan@vidu.vn")
    r = c.post("/api/journey/hoc-nen-tang/claim")
    assert r.status_code == 200 and (r.json()["xp"], r.json()["gems"]) == (100, 50)


def test_ruong_giua_mo_sau_chang_2(db):
    s = store(db)
    with pytest.raises(StageLocked):
        s.claim("ruong-giua")
    finish_stage_1(db)
    for i, day in enumerate(("2026-11-02", "2026-11-03", "2026-11-04")):
        order(db, "a", reason="breakout" if i == 0 else None, fills=1, day=day)
    chest = s.view()["chests"][0]
    assert chest["status"] == "done" and chest["claimable"]
    v = s.claim("ruong-giua")                           # không cần nhận thưởng chặng 2 trước
    assert (v["xp"], v["gems"]) == (0, 50) and v["chests"][0]["claimed"]
    assert s.claim("ruong-giua")["gems"] == 50          # mở lại không cộng thêm


def test_chuoi_ngay_hoc(db):
    store(db)
    with db.connect(write=True) as c:
        for i, day in enumerate(("2026-11-27", "2026-11-28", "2026-11-29", "2026-11-25")):
            c.execute("INSERT INTO course_progress (user_key, course, lesson, finished_at) VALUES ('a', 'nhap-mon', ?, ?)",
                      (f"bai-{i}", f"{day}T20:00:00"))
    assert store(db).view()["streak"] == 3              # hôm nay (30/11) chưa học: tính tới hôm qua
    with db.connect(write=True) as c:
        c.execute("INSERT INTO quiz_attempts (user_key, course, lesson, answers, score, total, created_at) "
                  "VALUES ('a', 'nhap-mon', 'bai-1', '[]', 0, 5, '2026-11-30T08:00:00')")
    assert store(db).view()["streak"] == 4              # làm quiz hôm nay, kể cả chưa đạt
    assert store(db, "b").view()["streak"] == 0


def finish_stage_2(db, user: str = "a") -> None:
    for i, day in enumerate(("2026-11-02", "2026-11-03", "2026-11-04")):
        order(db, user, reason="breakout" if i == 0 else None, fills=1, day=day)


def test_nhan_chang_2_kem_thuong_giua_duong(db):
    finish_stage_1(db)
    finish_stage_2(db)
    s = store(db)
    s.claim("hoc-nen-tang")
    st = s.view()["stages"][1]
    assert (st["xp"], st["gems"], st["bonus_gems"], st["claimable"]) == (100, 100, 50, True)
    assert s.notify() == 1                              # chặng 2 và thưởng giữa đường chung một tin
    v = s.claim("thuc-hanh-gia-lap")
    assert (v["xp"], v["gems"]) == (200, 150) and v["chests"][0]["claimed"]
    assert v["stages"][1]["gems"] == 100 and s.notify() == 0
    assert s.claim("ruong-giua")["gems"] == s.claim("thuc-hanh-gia-lap")["gems"] == 150


def test_du_lieu_cu_nhan_rieng_tung_phan(db):
    finish_stage_1(db)
    finish_stage_2(db)
    s = store(db)
    # Mở rương trước (luật cũ): chặng 2 chỉ còn phần của chính nó
    s.claim("ruong-giua")
    assert (s.view()["stages"][1]["gems"], s.view()["stages"][1]["bonus_gems"]) == (50, 0)
    assert s.claim("thuc-hanh-gia-lap")["gems"] == 100
    # Nhận chặng 2 mà chưa mở rương (luật cũ): rương vẫn chờ nhận, có tin riêng
    with db.connect(write=True) as c:
        c.execute("DELETE FROM journey_claims WHERE stage = 'ruong-giua'")
    v = s.view()
    assert v["stages"][1]["claimed"] and v["stages"][1]["gems"] == 50 and v["chests"][0]["claimable"]
    assert s.claim("ruong-giua")["gems"] == 100


def test_nhip_hoc(db):
    store(db)
    with db.connect(write=True) as c:
        for i, at in enumerate(("2026-11-30T08:00:00", "2026-11-30T09:00:00", "2026-11-20T08:00:00", "2026-01-05T08:00:00",
                                "2026-01-06T08:00:00", "2026-01-07T08:00:00")):
            c.execute("INSERT INTO course_progress (user_key, course, lesson, finished_at) VALUES ('a', 'nhap-mon', ?, ?)",
                      (f"bai-{i}", at))
    r = store(db).view()["rhythm"]
    assert r["start"] == "2026-08-17"                   # thứ Hai, 15 tuần trước tuần của thứ Hai 30/11/2026
    assert len(r["counts"]) == 15 * 7 + 1 and r["counts"][-1] == 2 and r["active_days"] == 2
    assert r["best_streak"] == 3                        # tính cả ngày ngoài 16 tuần
    assert store(db, "b").view()["rhythm"]["best_streak"] == 0
