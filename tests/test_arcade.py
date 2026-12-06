"""Sảnh Gieo Hạt (#103, wyckoff/arcade.py): ví, cấp bậc, chuỗi ngày, lượt chơi có trần, nhiệm vụ, cửa hàng, Bảng Vàng."""
from __future__ import annotations

from datetime import date, datetime

import pytest

from wyckoff import arcade as ar
from wyckoff.paper.calendar import TZ
from wyckoff.pulse import ensure as pulse_ensure


def _store(db, now):
    return ar.ArcadeStore(db, lambda: now[0], names=lambda users: {u: f"Biệt danh {u}" for u in users if u != "binh"})


def test_cap_bac():
    assert ar.level_of(0)["level"] == 1 and ar.level_of(0)["missing"] == 100
    assert ar.level_of(99)["title"] == "Hạt Giống Mới Gieo"
    lv = ar.level_of(150)
    assert lv["level"] == 2 and lv["next_title"] == "Cây Non Vững Vàng" and lv["missing"] == 150 and lv["progress_pct"] == 25.0
    assert ar.level_of(1499)["level"] == 4
    top = ar.level_of(1500)
    assert top["level"] == 5 and top["next"] is None and top["progress_pct"] == 100.0


def test_chuoi_ngay():
    d = date(2026, 12, 6)
    days = {date(2026, 12, 3), date(2026, 12, 4), date(2026, 12, 5)}
    assert ar.streak_of(days, d) == 3                      # hôm nay chưa chơi: tính tới hôm qua
    assert ar.streak_of(days | {d}, d) == 4
    assert ar.streak_of({date(2026, 12, 1)}, d) == 0


def test_vi_qua_khoi_nghiep_va_luot_choi(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    w = s.wallet("an")
    assert w["balance"] == 50 and w["total"] == 50 and w["streak"] == 0
    assert s.wallet("an")["balance"] == 50                 # quà một lần
    r = s.report("an", "replay", "v1", score=30, won=True, seeds=999, detail={"wins": 3})
    assert r["seeds"] == 50 and r["wallet"]["balance"] == 100 and r["wallet"]["streak"] == 1
    assert s.report("an", "replay", "v1", score=30, won=True, seeds=30, detail={})["duplicate"]
    assert s.wallet("an")["balance"] == 100
    with pytest.raises(ar.ArcadeError):
        s.report("an", "cycle", "x", score=1, won=False, seeds=1, detail={})


def test_can_dinh_gia_cong_vao_vi_chung(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    r = s.report("an", "valuation", "c1", score=40, won=True, seeds=999, detail={"correct": 4})
    assert r["seeds"] == ar.PLAY_MAX["valuation"] == 60 and r["wallet"]["balance"] == 110
    with db.connect() as c:
        st = s.stats(c, "an")["valuation"]
    assert st["plays"] == 1 and st["best"] == 40.0 and st["wins"] == 1


def test_tran_van_co_thuong_moi_ngay(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    for i in range(ar.DAILY_PLAYS["redflag"]):
        assert s.report("an", "redflag", f"r{i}", score=15, won=True, seeds=15, detail={})["seeds"] == 15
    r = s.report("an", "redflag", "het", score=15, won=True, seeds=15, detail={})
    assert r["seeds"] == 0 and r["capped"]
    now[0] = datetime(2026, 12, 7, 9, 0, tzinfo=TZ)
    assert s.report("an", "redflag", "mai", score=15, won=True, seeds=15, detail={})["seeds"] == 15


def test_nhiem_vu(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    with pytest.raises(ar.ArcadeConflict):
        s.claim("an", "replay")
    s.report("an", "replay", "v1", score=0, won=False, seeds=0, detail={})
    s.report("an", "redflag", "f1", score=0, won=False, seeds=0, detail={})     # không phá được vụ nào
    lobby = s.lobby("an")
    q = {x["id"]: x for x in lobby["quests"]}
    assert q["replay"]["done"] and not q["redflag"]["done"] and not q["pulse"]["done"]
    assert s.claim("an", "replay")["wallet"]["balance"] == 50 + 15
    with pytest.raises(ar.ArcadeConflict):
        s.claim("an", "replay")
    pulse_ensure(db)
    with db.connect() as c:
        c.execute("INSERT INTO pulse_votes (user_key, day, index_pick, sector_pick, volume_pick, created, updated) "
                  "VALUES ('an', '2026-12-07', 'up', 'bank', 'up', ?, ?)", (now[0].isoformat(), now[0].isoformat()))
    assert s.claim("an", "pulse")["seeds"] == 10
    now[0] = datetime(2026, 12, 7, 9, 0, tzinfo=TZ)
    assert not {x["id"]: x for x in s.lobby("an")["quests"]}["replay"]["claimed"]


def test_cua_hang_va_kinh_lup(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    with pytest.raises(ar.ArcadeConflict):
        s.use_magnifier("an")
    w = s.buy("an", "magnifier")["wallet"]
    assert w["balance"] == 35 and w["items"]["magnifier"] == 5
    assert s.use_magnifier("an")["magnifier"] == 4
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "founder_badge")                       # chưa đủ 120
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "vip_ticket")                          # sắp có
    with pytest.raises(ar.ArcadeError):
        s.buy("an", "khong-co")
    s.report("an", "duel", "d1", score=5, won=True, seeds=20, detail={})
    with db.connect() as c:
        c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES ('an', 'cycle', 'cycle:x', 100, ?)",
                  (now[0].isoformat(),))
    s.buy("an", "founder_badge")
    assert s.founders(["an", "binh"]) == {"an"}
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "founder_badge")
    assert s.wallet("an")["total"] == 170                  # đổi quà không trừ tổng tích lũy


def test_bang_vang_tuan(db):
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]          # thứ Tư
    s = _store(db, now)
    s.report("an", "duel", "a", score=1, won=True, seeds=20, detail={})
    s.report("binh", "replay", "b", score=1, won=True, seeds=40, detail={})
    s.wallet("cuong")                                      # chỉ có quà khởi nghiệp: không lên bảng
    rows = s.lobby("an")["board"]["rows"]
    assert [r["name"] for r in rows] == ["Nhà đầu tư", "Biệt danh an"]
    assert rows[0]["seeds"] == 40 and rows[1]["me"] and rows[1]["streak"] == 1


def test_bang_theo_tung_tro_choi(db):
    """Bảng một trò: điểm cao nhất mỗi người, hòa thì nhiều ván hơn; người ngoài top vẫn thấy dòng của mình kèm hạng thật."""
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    s.report("an", "replay", "a1", score=30, won=True, seeds=30, detail={})
    s.report("an", "replay", "a2", score=10, won=False, seeds=10, detail={})
    s.report("binh", "replay", "b1", score=45, won=True, seeds=45, detail={})
    s.report("an", "duel", "d1", score=-2.5, won=False, seeds=0, detail={})
    names = {b["game"]: b for b in s.lobby("an")["game_boards"]}
    assert names["replay"]["players"] == 2 and names["duel"]["players"] == 1 and names["cycle"]["players"] == 0
    b = s.game_board("an", "replay")
    assert [(r["rank"], r["best"], r["plays"]) for r in b["rows"]] == [(1, 45.0, 1), (2, 30.0, 2)]
    assert b["rows"][1]["me"] and b["players"] == 2 and b["unit"] == "điểm"
    assert s.game_board("an", "duel")["rows"][0]["best"] == -2.5
    assert s.game_board("an", "cycle")["rows"] == []
    with pytest.raises(ar.ArcadeError):
        s.game_board("an", "khong-co")
    # ngoài top: thêm dòng của mình với hạng thật
    for i in range(ar.BOARD_SIZE):
        s.report(f"u{i:02d}", "replay", f"x{i}", score=100 + i, won=True, seeds=0, detail={})
    rows = s.game_board("an", "replay")["rows"]
    assert len(rows) == ar.BOARD_SIZE + 1 and rows[-1]["me"] and rows[-1]["rank"] == ar.BOARD_SIZE + 2


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    lobby = c.get("/api/games/lobby").json()
    assert lobby["wallet"]["balance"] == 50 and len(lobby["quests"]) == 3 and len(lobby["store"]) == 4
    r = c.post("/api/games/plays", json={"game": "replay", "ref": "abc", "score": 20, "won": True, "seeds": 20})
    assert r.status_code == 200 and r.json()["seeds"] == 20
    assert c.post("/api/games/quests/replay/claim").json()["seeds"] == 15
    assert c.post("/api/games/quests/replay/claim").status_code == 409
    assert c.post("/api/games/store/buy", json={"item": "magnifier"}).status_code == 400
    assert c.post("/api/games/store/buy", json={"item": "magnifier", "confirm": True}).json()["wallet"]["items"]["magnifier"] == 5
    assert c.post("/api/games/items/magnifier/use").json()["magnifier"] == 4
    assert c.post("/api/games/plays", json={"game": "x", "ref": "a", "seeds": 1}).status_code == 422
    board = c.get("/api/games/boards/replay").json()
    assert board["players"] == 1 and board["rows"][0]["me"] and board["rows"][0]["best"] == 20
    assert c.get("/api/games/boards/khong-co").status_code == 422
    assert c.get("/api/games/wallet").json()["balance"] == 50 + 20 + 15 - 15
