"""La Bàn Dòng Tiền (#103, wyckoff/compass_game.py): tin nóng, cách chấm, cân bằng, không lộ đáp án, thưởng, quyền theo người dùng."""
from __future__ import annotations

import json
import random
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import pytest

from wyckoff import compass_game as cp
from wyckoff.arcade import DEW_COMPASS_TIER, GAMES, ArcadeStore
from wyckoff.paper.calendar import TZ


def _coins(*pairs: tuple[int, int]) -> list[int]:
    out = [0] * len(cp.GROUPS)
    for i, n in pairs:
        out[i] += n
    return out


def _best(returns: list[int]) -> list[int]:
    a, b = cp.leaders(returns)
    return _coins((a, 5), (b, 5))


def test_bo_tin_nong():
    assert len(cp.PHASES) == cp.ROUNDS == 4 and len(cp.HOTS) == len(cp.HOT_BY_ID) == 32
    for p in cp.PHASES:
        hots = cp.HOTS_OF[p.id]
        assert len(hots) == 8 and len(p.base) == len(cp.GROUPS)
        same = 0
        for h in hots:
            r = cp.returns_of(h)
            top = cp.leaders(r)
            order = sorted(r, reverse=True)
            # nhiễu mỗi nhóm tối đa ±1 điểm % nên không đổi được hai nhóm dẫn dắt
            assert order[1] - order[2] > 2 * cp.NOISE, h.id
            # và nhóm dẫn dắt phải hơn chỉ số chung, không thì 50 điểm đầu không ai lấy được
            assert 50 * (order[0] + order[1]) > sum(w * x for w, x in zip(cp.INDEX, r)), h.id
            same += {cp.GROUPS[i] for i in top} == set(p.usual)
        # thuộc lòng "pha nào nhóm nấy" chỉ đúng ở một phần nhỏ số tin
        assert 1 <= same <= 3, p.id


def test_boc_van_tranh_tin_vua_gap():
    seen: set[str] = set()
    for seed in range(200):
        plan = cp.draw_plan(random.Random(seed))
        assert [cp.HOT_BY_ID[q["hot"]].phase for q in plan] == [p.id for p in cp.PHASES]
        for q in plan:
            h = cp.HOT_BY_ID[q["hot"]]
            assert all(abs(a - b) <= cp.NOISE for a, b in zip(q["returns"], cp.returns_of(h)))
            assert cp.leaders(q["returns"]) and set(cp.leaders(q["returns"])) == set(cp.leaders(cp.returns_of(h)))
            seen.add(h.id)
    assert seen == set(cp.HOT_BY_ID)
    recent = {h.id for p in cp.PHASES for h in cp.HOTS_OF[p.id][:7]}
    assert [q["hot"] for q in cp.draw_plan(random.Random(1), recent)] == [cp.HOTS_OF[p.id][7].id for p in cp.PHASES]
    assert len(cp.draw_plan(random.Random(1), set(cp.HOT_BY_ID))) == 4      # gặp hết rồi thì bốc lại từ đầu


def test_cham_mot_pha():
    r = [90, -200, -140, -100, 0, 50]                       # suy thoái, lãi suất vừa hạ: chứng khoán +9,0%, tiền +5,0%
    j = cp.judge(_coins((0, 5), (5, 5)), r)
    assert j == {"top": [0, 5], "fund": 7_000, "index": 40 * 90 + 20 * -200 + 15 * -140 + 15 * -100, "alpha": 50, "hit": 30, "keep": 20, "score": 100}
    # chỉ số chung -4,0%, hai nhóm mạnh nhất trung bình +7,0%: quỹ +1,5% đi được nửa quãng
    j = cp.judge(_coins((0, 5), (3, 3), (4, 2)), r)
    assert (j["fund"], j["index"]) == (1_500, -4_000)
    assert j["alpha"] == 25 and j["hit"] == 15 and j["keep"] == 20 - 4 * 3       # nhóm giảm đúng 10% cũng tính là lỗ sâu
    j = cp.judge(_coins((1, 5), (2, 5)), r)
    assert (j["alpha"], j["hit"], j["keep"], j["score"]) == (0, 0, 0, 0)
    for seed in range(300):
        rng = random.Random(seed)
        plan = cp.draw_plan(rng)
        for q in plan:
            coins = [0] * 6
            while sum(coins) < cp.COINS:
                i = rng.randrange(6)
                coins[i] += coins[i] < cp.CAP
            x = cp.judge(coins, q["returns"])
            assert 0 <= x["alpha"] <= 50 and 0 <= x["hit"] <= 30 and 0 <= x["keep"] <= 20
            assert cp.judge(_best(q["returns"]), q["returns"])["score"] == 100


def test_noi_bon_pha():
    assert cp.grow([10_000, 10_000]) == (21.0, 0.0)
    assert cp.grow([10_000, -20_000, 5_000]) == (-7.6, 20.0)
    assert cp.grow([-10_000]) == (-10.0, 10.0)              # lỗ ngay pha đầu cũng là sụt giảm từ vốn ban đầu


def test_danh_hieu_va_giot_suong():
    assert [cp.title_of(s)[0] for s in (100, 85, 84, 75, 74, 65, 64, 0)] == [
        "master", "master", "leader", "leader", "follower", "follower", "missed", "missed"]
    assert DEW_COMPASS_TIER == {"master": 3, "leader": 2, "follower": 1} and "compass" in GAMES


def _average(pick, n: int = 400) -> list[int]:
    out = []
    for seed in range(n):
        plan = cp.draw_plan(random.Random(seed))
        out.append(cp._half_up(sum(cp.judge(pick(cp.HOT_BY_ID[q["hot"]]), q["returns"])["score"] for q in plan), cp.ROUNDS))
    return out


def test_can_bang_cach_choi():
    """Đọc tin nóng mới tới hạng cao; thuộc lòng theo pha, giữ yên một chỗ hay chia đều thì không."""
    usual = {p.id: [cp.GROUPS.index(g) for g in p.usual] for p in cp.PHASES}
    share = lambda xs, at: sum(x >= at for x in xs) / len(xs)  # noqa: E731
    assert min(_average(lambda h: _best(cp.returns_of(h)))) == 100
    by_phase = _average(lambda h: _coins((usual[h.phase][0], 5), (usual[h.phase][1], 5)))
    assert share(by_phase, 85) < 0.1 and share(by_phase, 65) < 0.55
    for fixed in ([2, 2, 2, 2, 1, 1], [0, 0, 0, 0, 5, 5], [5, 5, 0, 0, 0, 0], [5, 0, 0, 0, 0, 5]):
        assert share(_average(lambda h, c=fixed: c), 75) < 0.05, fixed


@pytest.mark.parametrize("raw", [
    {"fin_sec": 6, "retail": 4},                            # quá 5 xu một nhóm
    {"fin_sec": 5, "retail": 4},                            # chưa đủ 10
    {"fin_sec": 5, "retail": 5, "materials": 1},            # dư
    {"fin_sec": 5, "retail": 5, "bitcoin": 0},              # nhóm lạ
    {"fin_sec": 5, "retail": -1, "materials": 5, "cash_gold": 1},
    {"fin_sec": 5, "retail": 5.0},
    {"fin_sec": 5, "retail": 4, "materials": True},
    [5, 5],
])
def test_dat_xu_sai(raw):
    with pytest.raises(cp.CompassError):
        cp.check_coins(raw)


def test_noi_dung_khong_khuyen_nghi():
    texts = [s for h in cp.HOTS for s in (h.title, h.body, h.lesson)] + [s for p in cp.PHASES for pair in p.signs for s in pair]
    texts += [s for t in cp.TITLES for s in (t[1], t[3])]
    for s in texts:
        for word in ("nên mua", "nên bán", "khuyến nghị", "chắc chắn"):
            assert word not in s.lower()


# ------------------------------------------------------------------ store


def _store(db, now, seed: int = 7):
    return cp.CompassStore(db, lambda: now[0], rng=lambda: random.Random(seed))


def _plan(db, run_id: str) -> list[dict]:
    with db.connect() as c:
        return json.loads(c.execute("SELECT plan FROM compass_runs WHERE id = ?", (run_id,)).fetchone()[0])


def _named(coins: list[int]) -> dict[str, int]:
    return dict(zip(cp.GROUPS, coins))


def _play(db, store, user, pick=_best):
    run = store.start(user)
    plan = _plan(db, run["id"])
    while run["news"]:
        run = store.place(user, run["id"], run["round"] + 1, _named(pick(plan[run["round"]]["returns"])))
    return run


def test_khong_lo_dap_an_truoc_khi_chot(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = store.start("an")
    plan = _plan(db, run["id"])
    while run["news"]:
        i = run["round"]
        assert set(run["news"]) == {"round", "phase", "name", "usual", "hot", "signs"} and set(run["news"]["hot"]) == {"title", "body"}
        assert len(run["history"]) == i and run["finished"] is None
        unseen = json.dumps({k: v for k, v in run.items() if k != "history"}, ensure_ascii=False)
        for q in plan[i:]:
            h = cp.HOT_BY_ID[q["hot"]]
            assert f'"{h.id}"' not in unseen and h.lesson not in unseen and "returns" not in unseen and '"top"' not in unseen
        for q in plan[i + 1:]:
            assert cp.HOT_BY_ID[q["hot"]].title not in unseen
        assert sum(run["coins"].values()) == (cp.COINS if i else 0)
        run = store.place("an", run["id"], i + 1, _named([2, 2, 2, 2, 1, 1]))
        last = run["history"][-1]
        assert last["returns"] == {g: x / 10 for g, x in zip(cp.GROUPS, plan[i]["returns"])}
        assert last["top"] == [cp.GROUPS[k] for k in cp.leaders(plan[i]["returns"])] and last["lesson"]
        assert last["score"] == last["alpha"] + last["hit"] + last["keep"]
        assert last["deep"] == [g for g, x in last["returns"].items() if x <= -10] and not set(last["bottom"]) & set(last["top"])


def test_choi_tron_van_va_thuong(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = _play(db, store, "an")
    f = run["finished"]
    assert (f["score"], f["title_id"], f["seeds"], f["rewarded"]) == (100, "master", 100, True)
    assert run["dew"] == 3 and run["dew_note"] is None and run["bonus"] == 0 and len(run["history"]) == 4 and run["news"] is None
    assert f["fund_pct"] > f["index_pct"] and f["max_dd_pct"] == 0 and f["weakest"] == 1
    lobby = ArcadeStore(db, lambda: now[0]).lobby("an")
    assert lobby["stats"]["compass"]["best"] == 100.0 and lobby["wallet"]["dew"] == 3 and lobby["dew_games_today"] == {"compass": 3}
    assert lobby["dew_book"]["rows"][0]["text"] == "La Bàn Dòng Tiền, Bậc Thầy Luân Chuyển"
    assert ArcadeStore(db, lambda: now[0]).game_board("an", "compass")["rows"][0]["best"] == 100.0
    home = store.home("an")
    assert home["best"] == 100 and home["active"] is None and home["rewards_left"] == 2
    assert [t["dew"] for t in home["titles"]] == [3, 2, 1, 0]


def test_toi_da_ba_van_co_thuong_moi_ngay(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    runs = [_play(db, store, "an") for _ in range(4)]
    assert [r["finished"]["seeds"] for r in runs] == [100, 100, 100, 0] and not runs[3]["finished"]["rewarded"]
    assert [(r["dew"], r["dew_note"]) for r in runs] == [(3, None)] + [(0, "game_done")] * 3
    assert store.home("an")["rewards_left"] == 0 and store.home("binh")["rewards_left"] == cp.DAILY_REWARDS
    now[0] = datetime(2026, 12, 27, 0, 1, tzinfo=TZ)
    assert store.home("an")["rewards_left"] == cp.DAILY_REWARDS
    again = _play(db, store, "an")
    assert again["finished"]["rewarded"] and again["dew"] == 3
    with db.connect() as c:
        assert c.execute("SELECT SUM(amount) FROM game_seeds WHERE user_key = 'an' AND source = 'compass'").fetchone()[0] == 400


def test_van_moi_khong_lap_tin_cua_ba_van_gan_nhat(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    hots = []
    for minute in range(4):
        now[0] = datetime(2026, 12, 26, 10, minute, tzinfo=TZ)
        hots.append([q["hot"] for q in _plan(db, store.start("an")["id"])])
    for i in range(4):
        assert len({row[i] for row in hots}) == 4           # cùng hạt giống ngẫu nhiên, vẫn ra bốn tin khác nhau


def test_gui_lai_van_nguoi_khac_va_van_do(db):
    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    even = _named([2, 2, 2, 2, 1, 1])
    run = store.start("an")
    store.place("an", run["id"], 1, even)
    with pytest.raises(cp.CompassConflict):
        store.place("an", run["id"], 1, even)               # bấm hai lần
    with pytest.raises(cp.CompassConflict):
        store.place("an", run["id"], 3, even)               # nhảy pha
    with pytest.raises(cp.CompassError):
        store.place("binh", run["id"], 2, even)             # ván của người khác
    assert store.home("binh")["active"] is None and store.home("an")["active"]["round"] == 1
    assert store.home("an")["active"]["coins"] == even      # xu vẫn nằm ở chỗ cũ khi sang pha
    new = store.start("an")                                 # ván dở bị bỏ: không điểm, không thưởng
    assert store.home("an")["active"]["id"] == new["id"] and store.home("an")["best"] is None
    with pytest.raises(cp.CompassConflict):
        store.place("an", run["id"], 2, even)
    while new["news"]:
        new = store.place("an", new["id"], new["round"] + 1, even)
    with pytest.raises(cp.CompassConflict):
        store.place("an", new["id"], 4, even)
    assert store.home("an")["rewards_left"] == cp.DAILY_REWARDS - 1


def test_van_bi_bo_trong_luc_chot_thi_khong_cham(db):
    """Hai tab: tab này bấm Ván mới, tab kia chốt đúng lúc đó. Chốt phải chờ rồi thấy ván đã bị bỏ, không chấm, không thưởng."""
    store = _store(db, [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)])
    even = _named([2, 2, 2, 2, 1, 1])
    run = store.start("an")
    for i in range(1, 4):
        store.place("an", run["id"], i, even)
    with ThreadPoolExecutor(1) as pool:
        with db.connect() as c:
            c.lock("compass:an")
            late = pool.submit(store.place, "an", run["id"], 4, even)
            time.sleep(0.3)
            assert not late.done()
            c.execute("UPDATE compass_runs SET finished = 'x', seeds = 0 WHERE id = ?", (run["id"],))
        with pytest.raises(cp.CompassConflict):
            late.result(timeout=10)
    assert store.home("an")["rewards_left"] == cp.DAILY_REWARDS and store.home("an")["best"] is None


def test_route(db):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from wyckoff.web.compass_routes import compass_router

    now = [datetime(2026, 12, 26, 10, 0, tzinfo=TZ)]
    user = ["an"]
    app = FastAPI()
    app.include_router(compass_router(store=_store(db, now), current_user=lambda: user[0]))
    c = TestClient(app)
    assert c.get("/api/games/compass").json()["active"] is None
    run = c.post("/api/games/compass/start").json()
    url, even = f"/api/games/compass/{run['id']}/place", _named([2, 2, 2, 2, 1, 1])
    assert c.post(url, json={"round": 1, "coins": {**even, "retail": 5}}).status_code == 422
    assert c.post(url, json={"round": 5, "coins": even}).status_code == 422
    assert c.post(url, json={"round": 1, "coins": {**even, "defensive": True}}).status_code == 422     # chỉ nhận số nguyên
    ok = c.post(url, json={"round": 1, "coins": even})
    assert ok.status_code == 200 and ok.json()["round"] == 1 and ok.json()["dew"] == 0
    assert c.post(url, json={"round": 1, "coins": even}).status_code == 409
    user[0] = "binh"
    assert c.post(url, json={"round": 2, "coins": even}).status_code == 422
