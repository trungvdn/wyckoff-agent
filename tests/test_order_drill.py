"""Thử Thách Bản Lĩnh Vào Lệnh (#103, wyckoff/order_drill.py): khớp trên cầu thang giá, hệ thống, chấm, thưởng ở server."""
from __future__ import annotations

import copy
import random
from datetime import datetime

import pytest

from wyckoff import arcade as ar
from wyckoff import order_drill as od
from wyckoff.paper.calendar import TZ

DONG, VANG, GAP = od.MISSIONS
AT = datetime(2026, 12, 9, 10, 0, tzinfo=TZ)


def _beat(**kw):
    return {"a": 0, "q": [2, 3] + [2] * 10, "mine": 2, "them": 2, "mv": 0, "low": -1, "flow": 3, **kw}


def test_khop_ngay_va_dung_cho():
    b = _beat()
    r = od.fill_beat(b, 8, 1)
    assert r["fills"] == [[0, 2], [1, 3], [1, 3]] and (r["now"], r["wait"], r["rem"]) == (5, 3, 0)
    assert od.fill_beat(b, 8, -1)["fills"] == [[-1, 2]]                 # vừa chạm: một nửa, làm tròn lên
    assert od.fill_beat(b, 8, -2) == {"fills": [], "now": 0, "wait": 0, "rem": 8}
    assert od.fill_beat(b, 1, 1)["fills"] == [[0, 1]]                   # không khớp quá số thùng còn lại


def test_du_thung_va_mp_khop_het():
    rng = random.Random(1)
    for seed in range(300):
        for m, day in zip(od.MISSIONS, od.draw_plan(random.Random(seed))):
            assert len(day["beats"]) == m.beats
            for picks in ([None], [b["a"] + rng.randint(od.STEP_MIN, od.STEP_MAX) for b in day["beats"]]):
                p = od.play_day(m, day, picks)
                assert p["done"] and sum(n for _, n in p["fills"]) == od.CRATES
            assert od.play_day(m, day, [None])["rem"] == 0


def test_chuong_reo_con_nhieu_hang_thi_gia_xau():
    day = {"close": 0.0, "beats": []}
    assert od.bell(DONG, day, 0) is None
    assert od.bell(VANG, day, 8)[0] > od.bell(VANG, day, 2)[0]
    assert od.bell(GAP, day, 2)[0] >= GAP.late                          # bán giải chấp
    assert od.price_vnd(GAP, 4) == 31_800 and od.price_vnd(DONG, 4) == 24_200


def test_he_thong_khong_nhin_truoc():
    """Đổi phần giữ kín của nhịp thì lựa chọn của hệ thống không đổi."""
    for seed in range(200):
        for m, day in zip(od.MISSIONS, od.draw_plan(random.Random(seed))):
            for i, b in enumerate(day["beats"]):
                for rem in (1, 4, 8):
                    hidden = {**b, "mv": 9, "low": -9, "flow": 9}
                    left = len(day["beats"]) - i
                    assert od.system_pick(m, b, left, rem) == od.system_pick(m, hidden, left, rem)


def test_choi_giong_he_thong_thi_dat():
    for seed in range(200):
        for m, day in zip(od.MISSIONS, od.draw_plan(random.Random(seed))):
            r = od.review(m, day, od.play_system(m, day))
            assert r["ok"] and r["avg_vnd"] == r["system_avg_vnd"] and all(b["same"] for b in r["beats"])


def _rate(m, pick, n=1500):
    ok = 0
    for seed in range(n):
        rng = random.Random(seed)
        day = od.draw_day(m, rng)
        ok += od.review(m, day, od.play_day(m, day, [pick(b, rng) for b in day["beats"]]))["ok"]
    return ok / n


def test_khong_co_cach_choi_luoi():
    """Cân bằng: MP ngay, chọn bừa, luôn chờ hay luôn lấy bậc đầu đều không đạt đều cả ba phiên."""
    for m in od.MISSIONS:
        assert _rate(m, lambda b, _: None) < 0.3
        assert _rate(m, lambda b, r: b["a"] + r.randint(-2, 1)) < 0.5
    assert _rate(DONG, lambda b, _: b["a"]) < 0.6 and _rate(VANG, lambda b, _: b["a"]) < 0.65
    assert _rate(GAP, lambda b, _: b["a"] - 1) < 0.2


def test_loi_giai_thich():
    b = _beat(mine=5, them=1)
    day = {"beats": [b, b, b, b], "close": 0.5}
    r = od.review(DONG, day, od.play_day(DONG, day, [-2, -2, -2, None]))
    assert r["beats"][0]["you"] == "Chờ 2 bậc" and "chạy xa" in r["beats"][0]["you_note"]
    assert r["beats"][3]["you"] == "MP hết" and "quét" in r["beats"][3]["you_note"]
    assert "đứng chờ" in od.habit([(day, od.play_day(DONG, day, [-2, -2, -2, None]))])


def _store(db, now, seed=3):
    return od.OrderStore(db, lambda: now[0], rng=lambda: random.Random(seed))


def _play(store, user, market=False):
    run = store.start(user)
    while run["finished"] is None:
        b, s = run["beat"], run["session"]
        m = od.MISSIONS[s - 1]
        beat = {"a": b["a"], "q": b["levels"] + [2] * 6, "mine": b["mine"], "them": b["them"]}
        step = None if market else min(od.STEP_MAX, od.system_pick(m, beat, m.beats - b["beat"] + 1, b["rem"])[0] - b["a"])
        run = store.place(user, run["id"], s, b["beat"], step)
    return run


def test_mot_van_va_thuong(db):
    now = [AT]
    store = _store(db, now)
    run = _play(store, "an")
    f = run["finished"]
    assert f["passed"] == 3 and f["seeds"] == 90 and run["dew"] == 3 and len(run["reviews"]) == 3
    s = ar.ArcadeStore(db, lambda: now[0], names=lambda users: {u: u for u in users})
    assert s.wallet("an")["dew"] == 3
    assert [r["best"] for r in s.game_board("an", "order")["rows"]] == [f["score"]]
    again = _play(store, "an")
    assert again["dew"] == 0 and again["dew_note"]                      # mỗi trò một lần có Giọt Sương mỗi ngày
    for _ in range(od.DAILY_REWARDS - 2):
        assert _play(store, "an")["finished"]["seeds"] > 0
    last = _play(store, "an")
    assert last["finished"]["seeds"] == 0 and last["capped"]


def test_khong_lo_dien_bien_va_gui_lai(db):
    store = _store(db, [AT])
    run = store.start("an")
    assert set(run["beat"]) == {"mission", "beat", "rem", "a", "levels", "mine", "them"} and run["reviews"] == []
    r = store.place("an", run["id"], 1, 1, -4)
    assert r["beat"]["beat"] == 2 and r["result"]["rem"] == od.CRATES
    with pytest.raises(od.OrderDrillConflict):
        store.place("an", run["id"], 1, 1, -4)
    with pytest.raises(od.OrderDrillError):
        store.place("an", run["id"], 1, 2, 4)
    with pytest.raises(od.OrderDrillError):
        store.place("binh", run["id"], 1, 2, 0)
    assert store.home("an")["active"]["beat"] == r["beat"]
    store.start("an")                                                   # ván dở bị bỏ, không thưởng
    with pytest.raises(od.OrderDrillConflict):
        store.place("an", run["id"], 1, 2, 0)


def test_luat_cu_khong_vao_ky_luc(db):
    store, s = _store(db, [AT]), ar.ArcadeStore(db, lambda: AT, names=lambda users: {u: u for u in users})
    od.ensure(db)
    with db.connect() as c:
        c.execute("INSERT INTO game_plays (user_key, game, ref, score, won, seeds, detail, created) "
                  "VALUES ('an', 'order', 'order:cu', 100, 1, 90, '{\"answers\": []}', '2026-12-08')")
    assert s.game_board("an", "order")["rows"] == []
    run = _play(store, "an")
    assert [r["best"] for r in s.game_board("an", "order")["rows"]] == [run["finished"]["score"]]
    with pytest.raises(ar.ArcadeError):                                 # không còn nhận kết quả tự báo
        s.report("an", "order", "x", score=100, won=True, seeds=90, detail={"rules": 2})


def test_dien_lai_khong_doi_phien():
    day = od.draw_day(DONG, random.Random(5))
    before = copy.deepcopy(day)
    od.review(DONG, day, od.play_system(DONG, day))
    assert day == before


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    assert c.get("/api/games/order").json()["active"] is None
    run = c.post("/api/games/order/start").json()
    url = f"/api/games/order/{run['id']}/place"
    assert c.post(url, json={"session": 1, "beat": 1, "step": 9}).status_code == 422
    r = c.post(url, json={"session": 1, "beat": 1})                     # MP: xong phiên 1
    assert r.status_code == 200 and r.json()["session"] == 2 and len(r.json()["reviews"]) == 1
    assert c.post(url, json={"session": 1, "beat": 1}).status_code == 409
    assert c.post("/api/games/order/khong-co/place", json={"session": 1, "beat": 1}).status_code == 422
