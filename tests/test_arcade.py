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


def _redflag_detail(kinds_ok: int, **extra):
    """Chi tiết ván Thám Tử như trình duyệt gửi."""
    return {"solved": kinds_ok, **extra}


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
    # Ván của luật cũ (điểm Combo) vẫn được tính lượt nhưng không vào kỷ lục, bảng xếp hạng
    s.report("an", "signal", "cu", score=1450, won=True, seeds=0, detail={"hits": 5, "streak": 5})
    assert not s.game_board("an", "signal")["rows"]
    r = s.report("an", "signal", "s1", score=38, won=True, seeds=999, detail={"rules": ar.SIGNAL_RULES, "stages": 5, "lives": 3})
    assert r["seeds"] == ar.PLAY_MAX["signal"] == 45 and r["wallet"]["balance"] == 95
    with db.connect() as c:
        st = s.stats(c, "an")["signal"]
    assert st["plays"] == 2 and st["best"] == 38.0 and st["wins"] == 2
    assert s.game_board("an", "signal")["rows"][0]["best"] == 38.0


def test_composite_man_cong_vao_vi_chung(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    r = s.report("an", "composite", "m1", score=34, won=True, seeds=34, detail={"rules": 1, "hits": 16})
    assert r["seeds"] == 34 and r["wallet"]["balance"] == 84 and r["dew"] == 0      # không cho Giọt Sương
    assert s.report("an", "composite", "m2", score=50, won=True, seeds=999, detail={"rules": 1, "hits": 20})["seeds"] == ar.PLAY_MAX["composite"] == 50
    with db.connect() as c:
        st = s.stats(c, "an")["composite"]
    assert st["plays"] == 2 and st["best"] == 50.0 and st["wins"] == 2
    assert s.game_board("an", "composite")["rows"][0]["best"] == 50.0
    # Trò đã ra mắt: mã trong danh sách chờ còn dùng được để nhắc người đã bấm Nhắc tôi
    assert "composite-man" in ar.SOON_GAMES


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
    assert s.worn("title", ["an", "binh"]) == {}            # mới đổi thì chưa trang bị
    s.equip("an", "founder_badge", True)
    assert s.worn("title", ["an", "binh"]) == {"an": "founder_badge"}
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "founder_badge")
    w = s.wallet("an")
    assert w["total"] == w["balance"] == 70                # Hạt Mầm chỉ tăng: đổi quà không trừ
    assert w["dew_total"] == 16 and w["dew"] == 4


def test_khung_avatar_bo_tot_hien_tren_bang_vang(db):
    """Khung Avatar đổi một lần bằng 12 Giọt Sương, trang bị thì mã khung ở `frame` trên Bảng Vàng và bảng từng trò; món mới khác sắp có."""
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    for item in ("streak_freeze", "double_seeds", "whale_radar"):
        with pytest.raises(ar.ArcadeConflict):
            s.buy("an", item)                              # sắp có
    s.report("an", "duel", "a", score=1, won=True, seeds=20, detail={"rules": 2})
    s.report("binh", "duel", "b", score=2, won=True, seeds=10, detail={"rules": 2})
    _give_dew(db, "an", 11)
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "bull_frame")                          # thiếu 1 Giọt Sương
    _give_dew(db, "an", 1, "more")
    assert s.buy("an", "bull_frame")["wallet"]["dew"] == 0
    with pytest.raises(ar.ArcadeConflict):
        s.buy("an", "bull_frame")                          # chỉ đổi một lần
    s.equip("an", "bull_frame", True)
    assert s.worn("frame", ["an", "binh"]) == {"an": "bull_frame"}
    rows = s.lobby("an")["board"]["rows"]
    assert sorted((r["me"], r["frame"]) for r in rows) == [(False, None), (True, "bull_frame")]
    assert [r["frame"] for r in s.game_board("binh", "duel")["rows"] if not r["me"]] == ["bull_frame"]


def test_khien_bao_ve_chuoi_giu_mot_ngay_lo(db):
    """Lỡ một ngày, còn khiên: lần mở ví sau tự trừ khiên, chuỗi giữ nguyên; lỡ hai ngày thì khiên không cứu, không bị trừ."""
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    _give_dew(db, "an", 6)
    s.buy("an", "streak_freeze")
    s.buy("an", "streak_freeze")
    s.report("an", "replay", "d6", score=1, won=True, seeds=10, detail={})
    now[0] = datetime(2026, 12, 8, 9, 0, tzinfo=TZ)              # lỡ 07/12
    w = s.wallet("an")
    assert w["streak"] == 2 and w["items"]["streak_freeze"] == 1
    assert s.wallet("an")["items"]["streak_freeze"] == 1         # mở lại ví không trừ thêm
    bag = {b["id"]: b for b in s.lobby("an")["inventory"]}
    assert bag["streak_freeze"]["kind"] == "passive" and bag["streak_freeze"]["used"] == 1
    assert bag["streak_freeze"]["status"] == "ready"
    now[0] = datetime(2026, 12, 11, 9, 0, tzinfo=TZ)             # lỡ 08, 09, 10/12
    w = s.wallet("an")
    assert w["streak"] == 0 and w["items"]["streak_freeze"] == 1


def test_the_nhan_doi_hat_mam(db):
    """Kích hoạt 24 giờ: Hạt Mầm từ trò chơi, nhiệm vụ nhân đôi, phần thêm không vào Bảng Vàng tuần; hết hạn thì thôi."""
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    with pytest.raises(ar.ArcadeConflict):
        s.activate("an", "double_seeds")                         # chưa có thẻ
    with pytest.raises(ar.ArcadeError):
        s.activate("an", "magnifier")
    _give_dew(db, "an", 6)
    s.buy("an", "double_seeds")
    r = s.activate("an", "double_seeds")
    assert r["active_until"] == "2026-12-10T10:00:00+07:00"
    assert [(b["id"], b["status"], b["owned"]) for b in r["inventory"]] == [("double_seeds", "active", 0)]
    p = s.report("an", "replay", "x1", score=1, won=True, seeds=20, detail={})
    assert p["seeds"] == 20 and p["bonus"] == 20 and p["wallet"]["total"] == 50 + 40
    q = s.claim("an", "replay")
    assert q["bonus"] == 15
    assert s.lobby("an")["board"]["rows"][0]["seeds"] == 35     # Bảng Vàng chỉ tính số gốc
    now[0] = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    assert s.report("an", "replay", "x2", score=1, won=True, seeds=10, detail={})["bonus"] == 0
    assert [b["status"] for b in s.lobby("an")["inventory"]] == ["depleted"]


def test_trang_bi_khung_avatar(db):
    """Tháo khung thì không hiện trên bảng xếp hạng, gắn lại thì hiện; chỉ món trang bị được mới đổi được."""
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    _give_dew(db, "an", 12)
    with pytest.raises(ar.ArcadeConflict):
        s.equip("an", "bull_frame", False)
    s.buy("an", "bull_frame")
    with db.connect() as c:                                      # khung đổi trước 24/12/2026: không có dòng trang bị, vẫn đang hiện
        c.execute("DELETE FROM game_equips")
    assert s.worn("frame", ["an"]) == {"an": "bull_frame"}
    r = s.equip("an", "bull_frame", False)
    assert r["inventory"][0]["status"] == "ready" and r["inventory"][0]["equipped"] is False
    assert s.worn("frame", ["an"]) == {}
    assert s.equip("an", "bull_frame", True)["inventory"][0]["status"] == "active"
    assert s.worn("frame", ["an"]) == {"an": "bull_frame"}
    with pytest.raises(ar.ArcadeError):
        s.equip("an", "magnifier", True)


def test_moi_o_chi_trang_bi_mot_mon(db):
    """Một khung, một danh hiệu, một nền thẻ một lúc: trang bị món mới thì món cùng ô được tháo, ô khác giữ nguyên."""
    now = [datetime(2026, 12, 24, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    _give_dew(db, "an", 40)
    for item in ("lotus_frame", "drum_frame", "title_spring", "night_card"):
        assert all(not b["equipped"] for b in s.buy("an", item)["inventory"] if b["id"] == item)
    s.equip("an", "title_spring", True)
    s.equip("an", "lotus_frame", True)
    bag = {b["id"]: b["equipped"] for b in s.equip("an", "drum_frame", True)["inventory"]}
    assert bag == {"lotus_frame": False, "drum_frame": True, "title_spring": True, "night_card": False}
    assert [s.worn(slot, ["an", "binh"]) for slot in ("frame", "title", "card")] == [{"an": "drum_frame"}, {"an": "title_spring"}, {}]


def test_qua_tet_chi_doi_trong_mua(db):
    """Quà Tết đổi được tới hết 21/02/2027; sau đó người chưa có không thấy, người đã có vẫn dùng được."""
    now = [datetime(2027, 2, 21, 23, 59, tzinfo=TZ)]
    s = _store(db, now)
    _give_dew(db, "an", 20)
    _give_dew(db, "binh", 20)
    s.buy("an", "peach_frame")
    s.set_goal("binh", "peach_frame")
    now[0] = datetime(2027, 2, 22, 0, 1, tzinfo=TZ)
    for call in (s.buy, s.set_goal):
        with pytest.raises(ar.ArcadeConflict, match="21/02/2027"):
            call("binh", "peach_frame")
    tet = {u: [(g["id"], g["ended"]) for g in s.lobby(u)["store"] if g["group"] == "tet"] for u in ("an", "binh")}
    assert tet == {"an": [("peach_frame", True)], "binh": []}
    assert s.lobby("binh")["goal"] is None
    assert s.equip("an", "peach_frame", True)["equipped"]


def test_muc_tieu(db):
    now = [datetime(2026, 12, 24, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    assert s.set_goal("an", "bull_frame") == {"goal": "bull_frame"} and s.set_goal("an", "lotus_frame") == {"goal": "lotus_frame"}
    assert s.lobby("an")["goal"] == "lotus_frame" and s.lobby("binh")["goal"] is None
    with pytest.raises(ar.ArcadeConflict):
        s.set_goal("an", "case_study")                           # sắp mở
    with pytest.raises(ar.ArcadeError):
        s.set_goal("an", "khong-co")
    _give_dew(db, "an", 10)
    s.buy("an", "lotus_frame")
    assert s.lobby("an")["goal"] is None                         # đổi xong thì hết mục tiêu
    with pytest.raises(ar.ArcadeConflict):
        s.set_goal("an", "lotus_frame")
    s.set_goal("an", "magnifier")
    s.buy("an", "magnifier")
    s.set_goal("an", "magnifier")                                # món đổi nhiều lần thì đặt lại được
    assert s.set_goal("an", None) == {"goal": None} and s.lobby("an")["goal"] is None


def test_mon_tren_ruong_va_ao_dai(db):
    """Mười hai món trên ruộng mỗi món một ô nên bày cùng lúc được; áo dài ở ô `outfit`; mới đổi thì chưa bày."""
    s = _store(db, [datetime(2026, 12, 24, 10, 0, tzinfo=TZ)])
    land = ["neu", *(g.id for g in ar.STORE if g.group == "land")]
    assert len(land) == 12
    _give_dew(db, "an", sum(ar.STORE_BY_ID[i].price for i in (*land, "ao_dai")))
    for item in (*land, "ao_dai"):
        s.buy("an", item)
        assert not next(x for x in s.lobby("an")["inventory"] if x["id"] == item)["equipped"]
        s.equip("an", item, True)
    assert s.wallet("an")["dew"] == 0
    assert {x["id"] for x in s.lobby("an")["inventory"] if x["equipped"]} == {*land, "ao_dai"}
    s.equip("an", "bridge", False)
    assert {x["id"] for x in s.lobby("an")["inventory"] if not x["equipped"]} == {"bridge"}
    assert s.worn("outfit", ["an", "binh"]) == {"an": "ao_dai"}


def test_gia_bay_mon_lang_que():
    """Giá bảy món thêm ngày 27/12/2026 và ô riêng của từng món."""
    price = {"watch_hut": 6, "water_wheel": 7, "scarecrow": 3, "haystack": 4, "ban_flower": 5, "float_lanterns": 6, "windmill": 8}
    assert {i: ar.STORE_BY_ID[i].price for i in price} == price
    slots = [g.slot for g in ar.STORE if g.group == "land"]
    assert len(slots) == len(set(slots)) and None not in slots


def test_so_giot_suong(db):
    """Sổ có mọi lần nhận, đổi, kèm số còn lại sau từng dòng; mới nhất trước, chỉ của chính mình."""
    now = [datetime(2026, 12, 23, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    ar.ensure(db)
    with db.connect() as c:
        ar.record_play(c, "an", "cycle", "cycle:r1", score=9, won=True, seeds=0, detail={"title": "manager"}, now=now[0].isoformat())
        ar.grant_dew(c, "an", "cycle", "cycle:r1", 2, now=now[0])
        ar.grant_dew(c, "binh", "cycle", "cycle:r2", 3, now=now[0])
    now[0] = datetime(2026, 12, 24, 10, 0, tzinfo=TZ)
    with db.connect() as c:
        ar.record_play(c, "an", "order", "order:o1", score=9, won=True, seeds=0, detail={"passed": 3}, now=now[0].isoformat())
        ar.grant_dew(c, "an", "order", "order:o1", 3, now=now[0])
    now[0] = datetime(2026, 12, 24, 11, 0, tzinfo=TZ)
    s.buy("an", "lotus_frame")
    lobby = s.lobby("an")
    assert [(r["day"], r["text"], r["amount"], r["left"]) for r in lobby["dew_book"]["rows"]] == [
        ("2026-12-24", "Đổi Khung Sen Hồng", -4, 1), ("2026-12-24", "Bản Lĩnh Vào Lệnh, đạt cả ba phiên", 3, 5),
        ("2026-12-23", "Vòng Quay, Nhà Quản Lý Quỹ Bản Lĩnh", 2, 2)]
    assert lobby["dew_book"]["count"] == 3 and lobby["wallet"]["dew"] == 1
    assert lobby["dew_games_today"] == {"order": 3}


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
    s.report("an", "valuation", "a1", score=30, won=True, seeds=30, detail={})
    s.report("an", "valuation", "a2", score=10, won=False, seeds=10, detail={})
    s.report("binh", "valuation", "b1", score=45, won=True, seeds=45, detail={})
    s.report("an", "duel", "d1", score=-2.5, won=False, seeds=0, detail={"rules": 2})
    s.report("an", "duel", "cu", score=40, won=True, seeds=0, detail={})          # luật 1 không so với luật 2
    s.report("an", "redflag", "t1", score=75, won=True, seeds=0, detail={"solved": 5})              # luật 1: chọn 1 trong 4
    s.report("an", "redflag", "t2", score=27, won=True, seeds=0, detail={"rules": ar.REDFLAG_RULES, "solved": 2, "proofs": 1})
    names = {b["game"]: b for b in s.lobby("an")["game_boards"]}
    assert names["valuation"]["players"] == 2 and names["duel"]["players"] == 1 and names["cycle"]["players"] == 0
    b = s.game_board("an", "valuation")
    assert [(r["rank"], r["best"], r["plays"]) for r in b["rows"]] == [(1, 45.0, 1), (2, 30.0, 2)]
    assert b["rows"][1]["me"] and b["players"] == 2 and b["unit"] == "điểm"
    assert s.game_board("an", "duel")["rows"][0]["best"] == -2.5
    assert s.game_board("an", "cycle")["rows"] == []
    red = s.game_board("an", "redflag")["rows"]
    assert [(r["best"], r["plays"]) for r in red] == [(27.0, 1)] and s.lobby("an")["stats"]["redflag"]["best"] == 27.0
    with pytest.raises(ar.ArcadeError):
        s.game_board("an", "khong-co")
    # ngoài top: thêm dòng của mình với hạng thật
    for i in range(ar.BOARD_SIZE):
        s.report(f"u{i:02d}", "valuation", f"x{i}", score=100 + i, won=True, seeds=0, detail={})
    rows = s.game_board("an", "valuation")["rows"]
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
    assert lobby["wallet"]["balance"] == 50 and len(lobby["quests"]) == 3 and len(lobby["store"]) == 29
    assert lobby["goal"] is None and lobby["dew_book"] == {"count": 0, "rows": []} and lobby["dew_games_today"] == {}
    r = c.post("/api/games/plays", json={"game": "replay", "ref": "abc", "score": 20, "won": True, "seeds": 20})
    assert r.status_code == 200 and r.json()["seeds"] == 20
    assert c.post("/api/games/quests/replay/claim").json()["seeds"] == 15
    assert c.post("/api/games/quests/replay/claim").status_code == 409
    assert c.post("/api/games/store/buy", json={"item": "magnifier"}).status_code == 400
    assert c.post("/api/games/store/buy", json={"item": "magnifier", "confirm": True}).status_code == 409   # chưa có Giọt Sương
    assert c.post("/api/games/items/magnifier/use").status_code == 409
    assert c.get("/api/games/wallet").json()["dew"] == 0
    assert c.post("/api/games/plays", json={"game": "x", "ref": "a", "seeds": 1}).status_code == 422
    for game in ("cycle", "order", "compass"):                    # trò do server chấm: không tự báo điểm được
        assert c.post("/api/games/plays", json={"game": game, "ref": "a", "score": 100, "won": True, "seeds": 1}).status_code == 422
    c.post("/api/games/plays", json={"game": "governor", "ref": "g", "score": 20, "seeds": 0})
    board = c.get("/api/games/boards/governor").json()
    assert board["players"] == 1 and board["rows"][0]["me"] and board["rows"][0]["best"] == 20
    assert [r["machine"] for r in board["rows"]] == [False] + [True] * 9                 # mặc định bật người chơi máy
    assert c.get("/api/games/boards/khong-co").status_code == 422
    assert c.get("/api/games/wallet").json()["balance"] == 50 + 20 + 15
    assert c.post("/api/games/soon/doc-vi-dong-tien/remind", json={"on": True}).json()["reminders"] == ["doc-vi-dong-tien"]
    assert c.get("/api/games/lobby").json()["reminders"] == ["doc-vi-dong-tien"]
    assert c.post("/api/games/soon/doc-vi-dong-tien/remind", json={"on": False}).json()["reminders"] == []
    assert c.post("/api/games/soon/khong-co/remind", json={"on": True}).status_code == 422
    assert c.post("/api/games/items/double_seeds/activate", json={}).status_code == 400
    assert c.post("/api/games/items/double_seeds/activate", json={"confirm": True}).status_code == 409   # chưa có thẻ
    assert c.post("/api/games/items/magnifier/equip", json={"on": True}).status_code == 422
    assert c.get("/api/games/lobby").json()["inventory"] == []
    assert c.post("/api/games/goal", json={"item": "drum_frame"}).json() == {"goal": "drum_frame"}
    assert c.get("/api/games/lobby").json()["goal"] == "drum_frame"
    assert c.post("/api/games/goal", json={"item": "case_study"}).status_code == 409
    assert c.post("/api/games/goal", json={"item": None}).json() == {"goal": None}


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


def test_tham_tu_khong_co_giot_suong(db):
    """Thám Tử chỉ thưởng Hạt Mầm, phá đủ 5 vụ cũng không có Giọt Sương (người dùng chốt 09/12/2026)."""
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    assert "redflag" not in ar.DEW_GAMES
    r = s.report("an", "redflag", "a", score=75, won=True, seeds=75, detail=_redflag_detail(5))
    assert r["dew"] == 0 and r["dew_note"] is None and r["seeds"] == 75
    assert s.wallet("an")["dew"] == 0


def test_tran_giot_suong_moi_ngay(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now)
    ar.ensure(db)
    with db.connect() as c:
        assert ar.grant_dew(c, "an", "order", "order:a", 3, now=now[0]) == (3, None)                 # +3: đủ trần ngày
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (0, "day_cap")
    now[0] = datetime(2026, 12, 8, 10, 0, tzinfo=TZ)
    with db.connect() as c:
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (2, None)
        assert ar.grant_dew(c, "an", "cycle", "cycle:x", 2, now=now[0]) == (0, "duplicate")
        assert ar.grant_dew(c, "an", "duel", "duel:y", 3, now=now[0]) == (1, "day_cap")             # chỉ còn 1 tới trần
        assert ar.grant_dew(c, "an", "replay", "replay:z", 3, now=now[0]) == (0, None)              # trò luyện tập: không có
    assert s.wallet("an")["dew_today"] == 3


def test_dau_truong_cham_lai_tran_o_server(db):
    """Trận với bot theo luật 2: thắng thua, Hạt Mầm, Giọt Sương chấm từ 10 lựa chọn, không tin số trình duyệt gửi."""
    from wyckoff.duel import DuelRules, synthetic_scenarios
    from wyckoff.duel_bank import DuelBank
    from wyckoff.duel_net import judge
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]
    s = _store(db, now, duel_bank=DuelBank("khong-co.json", DuelRules), duel_rules=DuelRules)
    tries = [(x, "O" * k + p + "H" * (9 - k)) for x in synthetic_scenarios() for k in range(9) for p in "NF"]
    done = {}
    for x, picks in tries:
        try:
            out, seeds = judge(x, "novice", DuelRules(), picks)
        except ValueError:                                                        # ngã giữa chừng thì "giữ" không hợp lệ
            continue
        done.setdefault(out, (x["id"], picks, seeds))
    sid, picks, seeds = done["win"]
    d = {"rules": 2, "scenarioId": sid, "bot": "novice", "picks": picks}
    r = s.report("an", "duel", "d1", score=99, won=False, seeds=0, detail=d)
    assert r["dew"] == ar.DEW_BOT_TIER["novice"] == 1 and r["seeds"] == seeds >= 8
    now[0] = datetime(2026, 12, 8, 10, 0, tzinfo=TZ)
    for k, bad in enumerate(({**d, "picks": "Z" * 10}, {**d, "picks": "O" * 10}, {**d, "bot": "khong-co"}, {**d, "scenarioId": "x"},
                             {**d, "picks": 5})):
        r = s.report("an", "duel", f"bad{k}", score=99, won=True, seeds=20, detail=bad)
        assert (r["seeds"], r["dew"]) == (0, 0), bad
    assert s.report("an", "duel", "d3", score=99, won=True, seeds=20, detail={"won": True})["dew"] == 0   # trận với bạn bè
    no_bank = _store(db, now)
    assert no_bank.report("binh", "duel", "d4", score=99, won=True, seeds=20, detail=d)["dew"] == 0       # không có ngân hàng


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


def test_api_giot_suong(tmp_path, db_url):
    """Đường API: ván Thám Tử không có Giọt Sương; đổi quà trừ Giọt Sương, Hạt Mầm giữ nguyên."""
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    w = c.get("/api/games/wallet").json()
    assert w["dew"] == 0 and w["dew_cap"] == ar.DEW_DAILY_CAP and w["balance"] == w["total"]
    body = {"game": "redflag", "ref": "r1", "score": 75, "won": True, "seeds": 75, "detail": _redflag_detail(5)}
    r = c.post("/api/games/plays", json=body).json()
    assert r["dew"] == 0 and r["wallet"]["dew"] == 0 and r["dew_note"] is None and r["seeds"] > 0
    from wyckoff.db import open_database
    db = open_database(db_url)
    with db.connect() as conn:
        user = conn.execute("SELECT DISTINCT user_key FROM game_plays").fetchone()[0]
    _give_dew(db, user, 3)                                                             # như thắng một Thử thách
    before = c.get("/api/games/wallet").json()["balance"]
    bought = c.post("/api/games/store/buy", json={"item": "magnifier", "confirm": True}).json()["wallet"]
    assert bought["dew"] == 1 and bought["items"]["magnifier"] == 5 and bought["balance"] == before
    assert c.post("/api/games/store/buy", json={"item": "founder_badge", "confirm": True}).status_code == 409


def test_nguoi_choi_may_lap_cho_trong(db):
    now = [datetime(2026, 12, 7, 10, 0, tzinfo=TZ)]                 # thứ Hai
    s = _store(db, now, machines=True)
    monday = s.lobby("an")["board"]["rows"]
    assert len(monday) == ar.WEEK_SIZE and all(r["machine"] and r["rank"] is None and not r["me"] for r in monday)
    assert min(r["seeds"] for r in monday) > 0 and s.lobby("an")["board"]["rows"] == monday     # gọi lại không đổi
    now[0] = datetime(2026, 12, 13, 10, 0, tzinfo=TZ)
    assert s.lobby("an")["board"]["rows"][0]["seeds"] > monday[0]["seeds"]
    # người thật có hạng riêng và đứng trước mọi dòng máy dù ít điểm hơn
    s.report("an", "governor", "g", score=1, won=False, seeds=1, detail={})
    rows = s.lobby("an")["board"]["rows"]
    assert rows[0]["me"] and rows[0]["rank"] == 1 and [r["machine"] for r in rows] == [False] + [True] * 4
    b = s.game_board("an", "governor")
    assert b["players"] == 1 and len(b["rows"]) == 10 and b["rows"][0]["me"] and len({r["name"] for r in b["rows"][1:]}) == 9
    for i in range(9):                                             # đủ người thật thì máy rút hết
        s.report(f"u{i}", "governor", "g", score=5, won=False, seeds=5, detail={})
    assert not any(r["machine"] for r in s.lobby("an")["board"]["rows"] + s.game_board("an", "governor")["rows"])


def test_nguoi_choi_may_khong_ghi_database(db):
    s = _store(db, [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)], machines=True)
    lobby = s.lobby("an")
    assert all(g["players"] == 0 for g in lobby["game_boards"])
    for g, _, _ in ar.BOARD_GAMES:
        rows = s.game_board("an", g)["rows"]
        assert len(rows) == 10 and [r["best"] for r in rows] == sorted((r["best"] for r in rows), reverse=True)
        assert rows[0]["best"] <= ar.PLAY_MAX.get(g, 100) or g == "replay"
    with db.connect() as c:
        users = {r[0] for t in ("game_seeds", "game_plays") for r in c.execute(f"SELECT DISTINCT user_key FROM {t}").fetchall()}
    assert users == {"an"}
