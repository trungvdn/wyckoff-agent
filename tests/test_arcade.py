"""Sảnh Gieo Hạt (#103, wyckoff/arcade.py): ví, cấp bậc, chuỗi ngày, lượt chơi có trần, nhiệm vụ, cửa hàng, Bảng Vàng."""
from __future__ import annotations

from datetime import date, datetime

import pytest

from wyckoff import arcade as ar
from wyckoff.paper.calendar import TZ
from wyckoff.pulse import ensure as pulse_ensure


def _store(db, now, **kw):
    return ar.ArcadeStore(db, lambda: now[0], names=lambda users: {u: f"Biệt danh {u}" for u in users if u != "binh"}, **kw)


def _give_dew(db, user, n, ref="test"):
    """Cho người dùng Giọt Sương thẳng vào sổ (test cửa hàng, không đi qua thử thách)."""
    ar.ensure(db)
    with db.connect() as c:
        c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, 'test', ?, ?, '2026-12-06T10:00:00')",
                  (user, ref, n))


def _redflag_detail(kinds_ok: int, ms: int = 12000, **extra):
    """Chi tiết ván Thám Tử: 5 hồ sơ khác nhau, `kinds_ok` vụ chọn đúng dạng rủi ro."""
    from wyckoff.redflag_answers import CASE_KINDS
    ids = list(CASE_KINDS)[:5]
    answers = [{"c": c, "o": CASE_KINDS[c] if i < kinds_ok else "sga", "ms": ms} for i, c in enumerate(ids)]
    return {"answers": answers, "solved": kinds_ok, **extra}


def test_cap_bac():
    assert ar.level_of(0)["level"] == 1 and ar.level_of(0)["missing"] == 400
    assert ar.level_of(399)["title"] == "Hạt Giống Mới Gieo"
    lv = ar.level_of(600)
    assert lv["level"] == 2 and lv["next_title"] == "Cây Non Vững Vàng" and lv["missing"] == 600 and lv["progress_pct"] == 25.0
    assert ar.level_of(6999)["level"] == 4
    top = ar.level_of(7000)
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


def test_thong_doc_cong_vao_vi_chung(db):
    now = [datetime(2026, 12, 8, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    r = s.report("an", "governor", "g1", score=50, won=True, seeds=999, detail={"safe": 6, "mode": "2008"})
    assert r["seeds"] == ar.PLAY_MAX["governor"] == 50 and r["wallet"]["balance"] == 100
    with db.connect() as c:
        st = s.stats(c, "an")["governor"]
    assert st["plays"] == 1 and st["best"] == 50.0 and st["wins"] == 1
    assert s.game_board("an", "governor")["rows"][0]["best"] == 50.0


def test_tin_hieu_vi_mo_cong_vao_vi_chung(db):
    now = [datetime(2026, 12, 8, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    r = s.report("an", "signal", "s1", score=1450, won=True, seeds=999, detail={"hits": 5, "streak": 5})
    assert r["seeds"] == ar.PLAY_MAX["signal"] == 45 and r["wallet"]["balance"] == 95
    with db.connect() as c:
        st = s.stats(c, "an")["signal"]
    assert st["plays"] == 1 and st["best"] == 1450.0 and st["wins"] == 1
    assert s.game_board("an", "signal")["rows"][0]["best"] == 1450.0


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


def test_ruong_qua_mo_khi_nhan_het_nhiem_vu(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    pulse_ensure(db)
    s.report("an", "replay", "v1", score=0, won=False, seeds=0, detail={})
    s.report("an", "redflag", "f1", score=0, won=True, seeds=0, detail={})
    with db.connect() as c:
        c.execute("INSERT INTO pulse_votes (user_key, day, index_pick, sector_pick, volume_pick, created, updated) "
                  "VALUES ('an', '2026-12-06', 'up', 'bank', 'up', ?, ?)", (now[0].isoformat(), now[0].isoformat()))
    assert s.lobby("an")["chest"] == {"seeds": ar.CHEST_SEEDS, "ready": False, "claimed": False}
    with pytest.raises(ar.ArcadeConflict):
        s.claim("an", "chest")                                   # chưa nhận hết thưởng nhiệm vụ
    s.claim("an", "replay"), s.claim("an", "pulse")
    assert not s.lobby("an")["chest"]["ready"]                   # còn thiếu một nhiệm vụ
    s.claim("an", "redflag")
    assert s.lobby("an")["chest"]["ready"]
    before = s.wallet("an")["balance"]
    r = s.claim("an", "chest")
    assert r["seeds"] == ar.CHEST_SEEDS and r["wallet"]["balance"] == before + ar.CHEST_SEEDS
    assert s.lobby("an")["chest"] == {"seeds": ar.CHEST_SEEDS, "ready": False, "claimed": True}
    with pytest.raises(ar.ArcadeConflict):
        s.claim("an", "chest")                                   # một lần mỗi ngày
    now[0] = datetime(2026, 12, 7, 9, 0, tzinfo=TZ)
    assert s.lobby("an")["chest"] == {"seeds": ar.CHEST_SEEDS, "ready": False, "claimed": False}   # ngày mới


def test_cua_hang_va_kinh_lup(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    with pytest.raises(ar.ArcadeConflict):
        s.use_magnifier("an")
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "magnifier")                           # chưa có Giọt Sương
    _give_dew(db, "an", 11)
    w = s.buy("an", "magnifier")["wallet"]
    assert w["dew"] == 9 and w["balance"] == 50 and w["items"]["magnifier"] == 5      # Hạt Mầm không bị trừ
    assert s.use_magnifier("an")["magnifier"] == 4
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "founder_badge")                       # chưa đủ 10 Giọt Sương
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "vip_ticket")                          # sắp có
    with pytest.raises(ar.ArcadeError):
        s.buy("an", "khong-co")
    s.report("an", "duel", "d1", score=5, won=True, seeds=20, detail={})
    _give_dew(db, "an", 5, "more")
    assert s.buy("an", "founder_badge")["wallet"]["dew"] == 4
    assert s.founders(["an", "binh"]) == {"an"}
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "founder_badge")
    w = s.wallet("an")
    assert w["total"] == w["balance"] == 70                # Hạt Mầm chỉ tăng: đổi quà không trừ
    assert w["dew_total"] == 16 and w["dew"] == 4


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


def test_tuoi_cay_moi_ngay(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    assert not s.wallet("an")["watered_today"]
    r = s.water("an")
    assert r["seeds"] == ar.WATER_SEEDS and r["wallet"]["balance"] == 50 + ar.WATER_SEEDS and r["wallet"]["watered_today"]
    with pytest.raises(ar.ArcadeConflict):
        s.water("an")
    assert r["wallet"]["streak"] == 0                                 # tưới không tính chuỗi ngày chơi
    assert s.lobby("an")["board"]["rows"] == []                        # không tính Bảng Vàng tuần
    now[0] = datetime(2026, 12, 8, 9, 0, tzinfo=TZ)
    assert s.water("an")["wallet"]["total"] == 50 + 2 * ar.WATER_SEEDS


def test_nhac_toi_khi_ra_mat(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    assert s.lobby("an")["reminders"] == []
    assert s.remind("an", "composite-man", True)["reminders"] == ["composite-man"]
    assert s.remind("an", "composite-man", True)["reminders"] == ["composite-man"]      # bấm lại không nhân đôi
    s.remind("binh", "composite-man", True)
    s.remind("binh", "giu-vung-tay-cheo", True)
    assert s.remind("binh", "giu-vung-tay-cheo", False)["reminders"] == ["composite-man"]
    with pytest.raises(ar.ArcadeError):
        s.remind("an", "khong-co", True)
    assert s.waitlist_counts() == {"composite-man": 2}
    assert s.notify_launch("composite-man", "/tro-choi/x", dry_run=True) == 2
    assert s.lobby("an")["reminders"] == ["composite-man"]                            # thử thì không ghi
    with pytest.raises(ar.ArcadeError):
        s.notify_launch("composite-man", "https://x")
    assert s.notify_launch("composite-man", "/tro-choi/x") == 2
    assert s.notify_launch("composite-man", "/tro-choi/x") == 0                        # mỗi người nhắc một lần
    assert s.lobby("an")["reminders"] == []
    with db.connect() as c:
        rows = c.execute("SELECT user_key, kind, link FROM user_notifications ORDER BY user_key").fetchall()
    assert [tuple(r) for r in rows] == [("an", "game_launch", "/tro-choi/x"), ("binh", "game_launch", "/tro-choi/x")]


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
    assert c.post("/api/games/store/buy", json={"item": "magnifier", "confirm": True}).status_code == 409   # chưa có Giọt Sương
    assert c.post("/api/games/items/magnifier/use").status_code == 409
    assert c.get("/api/games/wallet").json()["dew"] == 0
    assert c.post("/api/games/plays", json={"game": "x", "ref": "a", "seeds": 1}).status_code == 422
    board = c.get("/api/games/boards/replay").json()
    assert board["players"] == 1 and board["rows"][0]["me"] and board["rows"][0]["best"] == 20
    assert c.get("/api/games/boards/khong-co").status_code == 422
    assert c.get("/api/games/wallet").json()["balance"] == 50 + 20 + 15
    assert c.post("/api/games/soon/doc-vi-dong-tien/remind", json={"on": True}).json()["reminders"] == ["doc-vi-dong-tien"]
    assert c.get("/api/games/lobby").json()["reminders"] == ["doc-vi-dong-tien"]
    assert c.post("/api/games/soon/doc-vi-dong-tien/remind", json={"on": False}).json()["reminders"] == []
    assert c.post("/api/games/soon/khong-co/remind", json={"on": True}).status_code == 422


def test_chi_thu_thach_moi_cho_giot_suong(db):
    """Tưới cây, nhiệm vụ, Rương Quà, quà khởi nghiệp, trò luyện tập chỉ cho Hạt Mầm."""
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    s.water("an")
    r = s.report("an", "replay", "v1", score=30, won=True, seeds=30, detail={})
    assert r["dew"] == 0 and r["dew_note"] is None
    s.claim("an", "replay")
    r = s.report("an", "valuation", "v2", score=30, won=True, seeds=30, detail={})
    assert r["dew"] == 0
    w = s.wallet("an")
    assert w["dew"] == 0 and w["dew_total"] == 0 and w["balance"] > 50


def test_tham_tu_cham_lai_o_server(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    # khai khống số vụ: server tính lại từ đáp án, 2 vụ đúng chưa đủ bậc
    r = s.report("an", "redflag", "a", score=75, won=True, seeds=75, detail={**_redflag_detail(2), "solved": 5})
    assert r["dew"] == 0 and r["dew_note"] == "not_met" and r["seeds"] > 0
    r = s.report("an", "redflag", "b", score=45, won=True, seeds=45, detail=_redflag_detail(3))
    assert r["dew"] == 1 and r["wallet"]["dew"] == 1
    r = s.report("an", "redflag", "c", score=75, won=True, seeds=75, detail=_redflag_detail(5))
    assert r["dew"] == 0 and r["dew_note"] == "game_done"          # mỗi trò một lần có thưởng mỗi ngày
    now[0] = datetime(2026, 12, 8, 10, 0, tzinfo=TZ)
    assert s.report("an", "redflag", "d", score=60, won=True, seeds=60, detail=_redflag_detail(4))["dew"] == 2
    now[0] = datetime(2026, 12, 9, 10, 0, tzinfo=TZ)
    assert s.report("an", "redflag", "e", score=75, won=True, seeds=75, detail=_redflag_detail(5))["dew"] == 3
    assert s.wallet("an")["dew"] == 6


def test_tham_tu_chan_ket_qua_bat_thuong(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    assert s.report("an", "redflag", "a", score=75, won=True, seeds=75, detail=_redflag_detail(5, ms=500))["dew"] == 0   # quá nhanh
    assert s.report("an", "redflag", "b", score=75, won=True, seeds=75, detail=_redflag_detail(5, practice=True))["dew"] == 0
    bad = _redflag_detail(5)
    bad["answers"][1]["c"] = bad["answers"][0]["c"]                                                                      # trùng hồ sơ
    assert s.report("an", "redflag", "c", score=75, won=True, seeds=75, detail=bad)["dew"] == 0
    bad = _redflag_detail(5)
    bad["answers"][0]["c"] = "khong-co"
    assert s.report("an", "redflag", "d", score=75, won=True, seeds=75, detail=bad)["dew"] == 0
    assert s.report("an", "redflag", "e", score=75, won=True, seeds=75, detail={"solved": 5})["dew"] == 0               # không có đáp án
    assert s.wallet("an")["dew"] == 0


def test_tran_giot_suong_moi_ngay(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    s.report("an", "redflag", "a", score=75, won=True, seeds=75, detail=_redflag_detail(5))       # +3: đủ trần ngày
    with db.connect() as c:
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (0, "day_cap")
    now[0] = datetime(2026, 12, 8, 10, 0, tzinfo=TZ)
    with db.connect() as c:
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (2, None)
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (0, "duplicate")
        assert ar.grant_dew(c, "an", "duel", "duel:y", 3, now=now[0]) == (1, "day_cap")             # chỉ còn 1 tới trần
        assert ar.grant_dew(c, "an", "replay", "replay:z", 3, now=now[0]) == (0, None)              # trò luyện tập: không có
    assert s.wallet("an")["dew_today"] == 3


def test_dau_truong_cham_lai_tran_o_server(db):
    from wyckoff.duel import DuelRules, OrderError, bot_seed, outcome_of, run_bot, score_orders, synthetic_scenarios
    from wyckoff.duel_bank import DuelBank
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    bank = DuelBank("khong-co.json", DuelRules)
    s = _store(db, now, duel_bank=bank, duel_rules=DuelRules)
    rules = DuelRules()
    found = None
    for sc in synthetic_scenarios():
        foe = run_bot("novice", sc["bars"], rules, bot_seed(sc["id"], "novice"))
        foe_pct = (foe["finalNavVnd"] / rules.capital_vnd - 1) * 100
        for i in range(20, 78, 3):
            for j in range(i + 1, 79, 3):
                orders = [{"i": i, "side": "BUY"}, {"i": j, "side": "SELL"}]
                try:
                    me = score_orders(sc["bars"], rules, orders)
                except OrderError:
                    continue
                if outcome_of(me["roiPct"], foe_pct) == "win":
                    found = (sc["id"], orders)
                    break
            if found:
                break
        if found:
            break
    assert found, "không tìm được lệnh thắng bot tập sự trên kịch bản tổng hợp"
    sid, orders = found
    # lệnh hợp lệ nhưng tự báo thắng ở bot khác bậc: bậc theo bot server chấm
    r = s.report("an", "duel", "d1", score=99, won=True, seeds=20, detail={"scenarioId": sid, "bot": "novice", "orders": orders})
    assert r["dew"] == ar.DEW_BOT_TIER["novice"] == 1
    now[0] = datetime(2026, 12, 8, 10, 0, tzinfo=TZ)
    forged = [{"i": 3, "side": "BUY"}]                                           # phiên không hợp lệ
    assert s.report("an", "duel", "d2", score=99, won=True, seeds=20, detail={"scenarioId": sid, "bot": "composite", "orders": forged})["dew"] == 0
    assert s.report("an", "duel", "d3", score=99, won=True, seeds=20, detail={"won": True})["dew"] == 0   # thiếu nhật ký lệnh
    no_bank = _store(db, now)
    assert no_bank.report("binh", "duel", "d4", score=99, won=True, seeds=20,
                          detail={"scenarioId": sid, "bot": "novice", "orders": orders})["dew"] == 0     # không có ngân hàng kịch bản


def test_qua_chuyen_doi_cho_nguoi_choi_cu(db):
    """Migration 3: người đã có Hạt Mầm ngoài quà khởi nghiệp nhận LEGACY_DEW một lần; dòng âm đổi quà cũ bị bỏ qua."""
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    pulse_ensure(db)
    with db.connect() as c:
        for u, src, ref, amt in (("an", "replay", "play:replay:a", 130), ("an", "store", "store:old", -100),
                                 ("binh", "welcome", "welcome", 50)):
            c.execute("INSERT INTO game_seeds (user_key, source, ref, amount, created) VALUES (?, ?, ?, ?, '2026-12-01T10:00:00')",
                      (u, src, ref, amt))
    s = _store(db, now)
    wa, wb = s.wallet("an"), s.wallet("binh")
    assert wa["dew"] == ar.LEGACY_DEW and wa["balance"] == wa["total"] == 130 + 50   # -100 cũ không làm giảm Hạt Mầm
    assert wb["dew"] == 0
    assert wa["dew_today"] == 0                                                       # quà chuyển đổi không tính trần ngày


def test_dap_an_tham_tu_khop_ho_so_o_trinh_duyet():
    """`wyckoff/redflag_answers.py` chép từ `web/lib/games/redflagCases.ts`: hai bên phải khớp."""
    import re
    from pathlib import Path
    from wyckoff.redflag_answers import CASE_KINDS
    ts = (Path(__file__).resolve().parents[1] / "web" / "lib" / "games" / "redflagCases.ts").read_text(encoding="utf-8")
    assert dict(re.findall(r'id: "([a-z-]+)", no: \d+, kind: "([a-z-]+)"', ts)) == CASE_KINDS


def test_api_giot_suong(tmp_path, db_url):
    """Đường API: ván Thám Tử có đáp án thì nhận Giọt Sương, đổi quà trừ Giọt Sương, Hạt Mầm giữ nguyên."""
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    w = c.get("/api/games/wallet").json()
    assert w["dew"] == 0 and w["dew_cap"] == ar.DEW_DAILY_CAP and w["balance"] == w["total"]
    body = {"game": "redflag", "ref": "r1", "score": 75, "won": True, "seeds": 75, "detail": _redflag_detail(5)}
    r = c.post("/api/games/plays", json=body).json()
    assert r["dew"] == 3 and r["wallet"]["dew"] == 3 and r["dew_note"] is None
    again = c.post("/api/games/plays", json={**body, "ref": "r2"}).json()
    assert again["dew"] == 0 and again["dew_note"] in ("game_done", "day_cap")
    before = c.get("/api/games/wallet").json()["balance"]
    bought = c.post("/api/games/store/buy", json={"item": "magnifier", "confirm": True}).json()["wallet"]
    assert bought["dew"] == 1 and bought["items"]["magnifier"] == 5 and bought["balance"] == before
    assert c.post("/api/games/store/buy", json={"item": "founder_badge", "confirm": True}).status_code == 409
