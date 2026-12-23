"""Vòng Quay Khủng Hoảng (#103, wyckoff/cycle_game.py): chuỗi sự kiện, cú sốc, tính NAV bằng đồng, danh hiệu, sổ Hạt Mầm."""
from __future__ import annotations

import json
import random
from datetime import datetime, timedelta

import pytest

from wyckoff import cycle_game as cg
from wyckoff.arcade import ArcadeStore
from wyckoff.paper.calendar import TZ

EQUAL = {"growth": 25, "defensive": 25, "haven": 25, "cash": 25}
SAFE = {"growth": 0, "defensive": 0, "haven": 50, "cash": 50}
MIX = {"growth": 50, "defensive": 20, "haven": 10, "cash": 20}


def test_chuoi_su_kien_theo_thu_tu_pha():
    for seed in range(200):
        plan = cg.draw_plan(random.Random(seed))
        assert len(plan) == cg.QUARTERS
        ids = [q["event"] for q in plan]
        assert len(set(ids)) == len(ids)
        order = [cg.PHASES.index(cg.EVENT_BY_ID[i].phase) for i in ids]
        assert order == sorted(order) and set(order) == set(range(len(cg.PHASES)))
        shocks = [i + 1 for i, q in enumerate(plan) if q["shock"]]
        assert len(shocks) == 2 and shocks[0] in (2, 3) and shocks[1] in (5, 6)
        for q in plan:
            e, r = cg.EVENT_BY_ID[q["event"]], q["returns"]
            base = cg.REVERSED[e.phase in cg.DOWN_PHASES]["growth"] if q["reversed"] else e.growth
            if q["shock"]:
                base += cg.SHOCK_REAL_PCT if q["shock"]["real"] else cg.SHOCK_RUMOR_PCT
            assert abs(r["growth"] - base) <= cg.NOISE["growth"] + 0.11
            assert r["cash"] == round(e.deposit_rate / 4, 2)


def test_ty_le_di_nguoc_va_manh_moi():
    quarters = [q for seed in range(600) for q in cg.draw_plan(random.Random(seed))]
    assert 0.27 < sum(q["reversed"] for q in quarters) / len(quarters) < 0.37
    honest = sum(q["tip"] == cg.TIPS[(cg.EVENT_BY_ID[q["event"]].phase in cg.DOWN_PHASES, q["reversed"])] for q in quarters)
    assert 0.76 < honest / len(quarters) < 0.84


def test_ba_su_kien_cua_de_bai():
    e = cg.EVENT_BY_ID
    assert (e["ha-lai-suat"].growth, e["ha-lai-suat"].defensive, e["ha-lai-suat"].haven) == (22, 8, 2)
    assert (e["lam-phat-dinh"].growth, e["lam-phat-dinh"].haven) == (-12, 16)
    assert (e["soc-thanh-khoan"].growth, e["soc-thanh-khoan"].defensive, e["soc-thanh-khoan"].haven) == (-25, -6, 10)
    assert len(cg.EVENTS) == 12


def test_tinh_quy_bang_dong():
    amounts, pnl, nav = cg.apply_quarter(1_000_000_003, {"growth": 35, "defensive": 0, "haven": 40, "cash": 25},
                                         {"growth": -12.3, "defensive": 4.0, "haven": 15.7, "cash": 1.5})
    assert sum(amounts.values()) == 1_000_000_003 and amounts["defensive"] == 0
    assert all(isinstance(v, int) for v in [*amounts.values(), *pnl.values(), nav])
    assert pnl["growth"] == -43_050_000 and nav == 1_000_000_003 + sum(pnl.values())


def test_phi_doi_ty_trong():
    assert cg.turnover(EQUAL, EQUAL) == 0
    assert cg.turnover(SAFE, {"growth": 100, "defensive": 0, "haven": 0, "cash": 0}) == 100
    assert cg.fee_of(1_000_000_000, 100) == 3_000_000 and cg.fee_of(1_000_000_000, 25) == 750_000
    plan = cg.draw_plan(random.Random(1))
    allocs = [{"weights": w, "guess": None, "choice": "hold" if plan[i]["shock"] else None} for i, w in enumerate((SAFE, MIX))]
    history, navs, _ = cg.play(plan, allocs)
    assert history[0]["fee"] == 0                                       # quý 1 lập danh mục không tính phí
    assert history[1]["fee"] == cg.fee_of(navs[1], cg.turnover(SAFE, MIX)) > 0
    assert history[1]["nav"] == navs[1] - history[1]["fee"] + sum(history[1]["pnl"].values())


def test_xu_ly_cu_soc():
    assert cg.after_shock(MIX, "hold") == MIX
    assert cg.after_shock(MIX, "cut") == {"growth": 25, "defensive": 20, "haven": 10, "cash": 45}
    assert cg.after_shock(MIX, "buy") == {"growth": 70, "defensive": 20, "haven": 10, "cash": 0}
    assert cg.after_shock({**EQUAL}, "cut")["growth"] == 10             # nửa của 25 làm tròn lên bước 5
    assert cg.after_shock({"growth": 90, "defensive": 0, "haven": 0, "cash": 10}, "buy")["growth"] == 100
    for w in (MIX, EQUAL, SAFE):
        for choice in cg.CHOICES:
            assert cg.check_weights(cg.after_shock(w, choice))


def test_drawdown_va_danh_hieu():
    assert cg.max_drawdown([100, 120, 90, 130, 117]) == 25.0
    assert cg.max_drawdown([100, 110, 120]) == 0.0
    assert cg.title_of(25, 45, 5, 50)[0] == "master"
    assert cg.title_of(25, 45, 5, 65)[0] == "manager"       # dồn quá 60% vào một lớp
    assert cg.title_of(25, 45, 8, 50)[0] == "manager"
    assert cg.title_of(8, 20, 15, 100)[0] == "manager"
    assert cg.title_of(8, 20, 16, 50)[0] == "survivor"
    assert cg.title_of(-3, 0, 0, 25)[0] == "survivor"
    assert cg.title_of(-3.01, 9, 0, 25)[0] == "lesson"
    assert cg.title_of(2, -0.01, 2, 25)[0] == "lesson"


def _rate(pick, title, n=300):
    """Tỷ lệ ván đạt danh hiệu `title` của một cách chơi, giữ nguyên khi có cú sốc."""
    hits = 0
    for seed in range(n):
        plan = cg.draw_plan(random.Random(seed))
        h, navs, eq = cg.play(plan, [{"weights": pick(q), "guess": None, "choice": q["shock"] and "hold"} for q in plan])
        r = cg.pct(navs[-1], cg.CAPITAL_VND)
        hits += cg.title_of(r - cg.pct(eq[-1], cg.CAPITAL_VND), r, cg.max_drawdown(navs), max(x["top_weight"] for x in h))[0] in title
    return hits / n


def test_can_bang_cach_choi():
    """Bản luật cũ: dồn 100% theo nhãn pha luôn đạt hạng cao nhất, để yên tiền mặt luôn đạt hạng nhì."""
    def all_in(q):
        k = "haven" if cg.EVENT_BY_ID[q["event"]].phase in cg.DOWN_PHASES else "growth"
        return {a: 100 if a == k else 0 for a in cg.ASSETS}

    def careful(q):
        down = cg.EVENT_BY_ID[q["event"]].phase in cg.DOWN_PHASES
        turning = q["tip"] == cg.TIPS[(down, True)]
        w = ((35, 35, 5, 25) if turning else (5, 25, 50, 20)) if down else ((15, 35, 35, 15) if turning else (55, 25, 10, 10))
        return dict(zip(cg.ASSETS, w))

    assert _rate(all_in, {"master"}) == 0
    assert _rate(careful, {"master"}) > 0.45
    assert _rate(careful, {"master", "manager"}) > 0.8
    for k in cg.ASSETS:
        assert _rate(lambda q: {a: 100 if a == k else 0 for a in cg.ASSETS}, {"master", "manager"}) < 0.45, k
    assert _rate(lambda q: EQUAL, {"master", "manager"}) == 0


@pytest.mark.parametrize("w", [
    {"growth": 50, "defensive": 50, "haven": 0},
    {"growth": 52, "defensive": 48, "haven": 0, "cash": 0},
    {"growth": 50, "defensive": 40, "haven": 0, "cash": 0},
    {"growth": 110, "defensive": -10, "haven": 0, "cash": 0},
])
def test_ty_trong_sai(w):
    with pytest.raises(cg.CycleError):
        cg.check_weights(w)


def test_noi_dung_khong_khuyen_nghi():
    texts = [x for e in cg.EVENTS for x in (e.title, e.note)] + [*cg.TIPS.values(), *cg.SHOCKS[True], *cg.SHOCKS[False]]
    for s in texts:
        for word in ("nên mua", "nên bán", "khuyến nghị"):
            assert word not in s.lower()


def _store(db, now):
    return cg.CycleStore(db, lambda: now[0], rng=lambda: random.Random(7))


def _step(store, user, run, weights, choice="hold", guess=None):
    q = run["news"]["quarter"]
    run = store.allocate(user, run["id"], q, weights, guess)
    return store.resolve(user, run["id"], q, choice) if run["shock"] else run


def _play(store, user, weights):
    run = store.start(user)
    while run["news"]:
        run = _step(store, user, run, weights, guess="recovery")
    return run


def test_khong_lo_dap_an_truoc_khi_chot(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = store.start("an")
    plan = cg.draw_plan(random.Random(7))
    while run["news"]:
        i = run["quarter"]
        assert set(run["news"]) == {"quarter", "title", "rate", "price", "mood", "tip"}
        assert len(run["history"]) == i and run["shock"] is None
        later = json.dumps({k: v for k, v in run.items() if k != "history"}, ensure_ascii=False)
        assert plan[i]["event"] not in later and cg.PHASE_LABEL[cg.EVENT_BY_ID[plan[i]["event"]].phase] not in later
        step = store.allocate("an", run["id"], i + 1, EQUAL)
        assert bool(step["shock"]) == bool(plan[i]["shock"])
        if step["shock"]:
            assert set(step["shock"]) == {"title", "guess", "seconds", "left"} and len(step["history"]) == i
            step = store.resolve("an", run["id"], i + 1, "hold")
        run = step


def test_cu_soc_tinh_gio_o_server(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)

    def to_shock(user):
        run = store.start(user)
        while not run["shock"]:
            run = store.allocate(user, run["id"], run["news"]["quarter"], MIX, "boom")
        return run

    run = to_shock("an")
    q = run["news"]["quarter"]
    assert run["shock"]["left"] == cg.SHOCK_SECONDS and run["weights"] == MIX
    with pytest.raises(cg.CycleConflict):
        store.allocate("an", run["id"], q, SAFE)                        # đã chốt, đang chờ chọn
    with pytest.raises(cg.CycleError):
        store.resolve("an", run["id"], q, "all-in")
    now[0] += timedelta(seconds=4)
    assert store.home("an")["active"]["shock"]["left"] == 6             # tải lại trang không được thêm giờ
    done = store.resolve("an", run["id"], q, "cut")["history"][-1]
    assert done["shock"]["choice"] == "cut" and done["weights"]["growth"] == 25 and done["guess"] == "boom"
    with pytest.raises(cg.CycleConflict):
        store.resolve("an", run["id"], q, "cut")

    run = to_shock("binh")
    now[0] += timedelta(seconds=cg.SHOCK_SECONDS + cg.SHOCK_GRACE + 1)
    assert store.home("binh")["active"]["shock"]["left"] == 0
    late = store.resolve("binh", run["id"], run["news"]["quarter"], "cut")["history"][-1]
    assert late["shock"]["choice"] == "hold" and late["weights"] == MIX


def test_ca_van_va_thuong_toi_da_ba_lan_mot_ngay(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = _play(store, "an", SAFE)
    f = run["finished"]
    assert run["news"] is None and len(run["history"]) == 8 and len(run["series"]["nav_pct"]) == 9
    assert f["rewarded"] and f["seeds"] > 0 and run["seeds_total"] == f["seeds"]
    assert f["guessed"] == sum(h["phase"] == "recovery" for h in run["history"]) > 0
    nav = cg.CAPITAL_VND
    for h in run["history"]:
        assert h["nav_before"] == nav and h["nav"] == nav - h["fee"] + sum(h["pnl"].values())
        nav = h["nav"]
    assert run["nav"] == nav
    with pytest.raises(cg.CycleConflict):
        store.allocate("an", run["id"], 8, SAFE)
    for _ in range(2):
        assert _play(store, "an", EQUAL)["finished"]["rewarded"]
    fourth = _play(store, "an", EQUAL)
    assert fourth["finished"]["seeds"] == 0 and not fourth["finished"]["rewarded"]
    assert store.home("an")["rewards_left"] == 0
    now[0] = datetime(2026, 12, 7, 9, 0, tzinfo=TZ)
    assert store.home("an")["rewards_left"] == 3
    assert store.home("binh")["seeds"] == 0


def test_quy_gui_lai_va_van_nguoi_khac(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = store.start("an")
    store.allocate("an", run["id"], 1, EQUAL)
    with pytest.raises(cg.CycleConflict):
        store.allocate("an", run["id"], 1, EQUAL)
    with pytest.raises(cg.CycleError):
        store.allocate("binh", run["id"], 2, EQUAL)
    with pytest.raises(cg.CycleError):
        store.allocate("an", run["id"], 2, EQUAL, "mat-trang")
    assert store.home("an")["active"]["quarter"] == 1
    store.start("an")                       # ván dở bị bỏ, không thưởng
    assert store.home("an")["active"]["quarter"] == 0


def test_van_luat_cu_khong_vao_ky_luc(db):
    """Ván, lượt chơi của bản luật cũ còn nguyên trong database nhưng không chơi tiếp, không vào kỷ lục và bảng xếp hạng."""
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    cg.ensure(db)
    with db.connect() as c:
        c.execute("INSERT INTO cycle_runs (id, user_key, plan, return_pct, created, updated, finished) "
                  "VALUES ('cu-1', 'an', '[]', 154, '2026-12-05', '2026-12-05', '2026-12-05'), "
                  "('cu-2', 'an', '[]', NULL, '2026-12-05', '2026-12-05', NULL)")
        c.execute("INSERT INTO game_plays (user_key, game, ref, score, won, seeds, detail, created) "
                  "VALUES ('an', 'cycle', 'cycle:cu-1', 154, 1, 25, '{\"title\": \"master\"}', '2026-12-05')")
    arcade = ArcadeStore(db, lambda: now[0], names=lambda users: {u: u for u in users})
    assert store.home("an")["best_pct"] is None and store.home("an")["active"] is None
    assert arcade.game_board("an", "cycle")["rows"] == []
    run = _play(store, "an", EQUAL)
    assert store.home("an")["best_pct"] == run["return_pct"]
    assert [r["best"] for r in arcade.game_board("an", "cycle")["rows"]] == [run["return_pct"]]
    with db.connect() as c:
        stats = arcade.stats(c, "an")["cycle"]
    assert stats["best"] == run["return_pct"] and stats["plays"] == 2


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    home = c.get("/api/games/cycle").json()
    assert home["active"] is None and home["rewards_left"] == 3
    run = c.post("/api/games/cycle/start").json()
    assert "returns" not in run["news"] and "phase" not in run["news"]
    url = f"/api/games/cycle/{run['id']}/allocate"
    assert c.post(url, json={"quarter": 1, "weights": {**EQUAL, "cash": 30}}).status_code == 422
    r = c.post(url, json={"quarter": 1, "weights": EQUAL, "guess": "recovery"})
    assert r.status_code == 200 and r.json()["history"][0]["returns"] and r.json()["history"][0]["guess_ok"] is True
    assert c.post(url, json={"quarter": 1, "weights": EQUAL}).status_code == 409
    shock = f"/api/games/cycle/{run['id']}/shock"
    assert c.post(shock, json={"quarter": 2, "choice": "cut"}).status_code == 409      # quý 2 chưa chốt nên chưa có cú sốc
    assert c.post("/api/games/cycle/khong-co/allocate", json={"quarter": 1, "weights": EQUAL}).status_code == 422
