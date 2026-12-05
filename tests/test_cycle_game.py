"""Vòng Quay Khủng Hoảng (#103, wyckoff/cycle_game.py): chuỗi sự kiện, tính NAV bằng đồng, danh hiệu, sổ Hạt Mầm."""
from __future__ import annotations

import random
from datetime import datetime

import pytest

from wyckoff import cycle_game as cg
from wyckoff.paper.calendar import TZ

EQUAL = {"growth": 25, "defensive": 25, "haven": 25, "cash": 25}
SAFE = {"growth": 0, "defensive": 0, "haven": 50, "cash": 50}


def test_chuoi_su_kien_theo_thu_tu_pha():
    for seed in range(200):
        plan = cg.draw_plan(random.Random(seed))
        assert len(plan) == cg.QUARTERS
        ids = [q["event"] for q in plan]
        assert len(set(ids)) == len(ids)
        order = [cg.PHASES.index(cg.EVENT_BY_ID[i].phase) for i in ids]
        assert order == sorted(order) and set(order) == set(range(len(cg.PHASES)))
        for q in plan:
            e = cg.EVENT_BY_ID[q["event"]]
            r = q["returns"]
            assert abs(r["growth"] - e.growth) <= cg.NOISE["growth"] + 0.05
            assert abs(r["defensive"] - cg.DIVIDEND_PCT - e.defensive) <= cg.NOISE["defensive"] + 0.1
            assert r["cash"] == round(e.deposit_rate / 4, 2)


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


def test_drawdown_va_danh_hieu():
    assert cg.max_drawdown([100, 120, 90, 130, 117]) == 25.0
    assert cg.max_drawdown([100, 110, 120]) == 0.0
    assert cg.title_of(45, 8)[0] == "master"
    assert cg.title_of(45, 12)[0] == "manager"
    assert cg.title_of(10, 30)[0] == "manager"
    assert cg.title_of(0, 0)[0] == "survivor"
    assert cg.title_of(-0.01, 2)[0] == "lesson"


@pytest.mark.parametrize("w", [
    {"growth": 50, "defensive": 50, "haven": 0},
    {"growth": 52, "defensive": 48, "haven": 0, "cash": 0},
    {"growth": 50, "defensive": 40, "haven": 0, "cash": 0},
    {"growth": 110, "defensive": -10, "haven": 0, "cash": 0},
])
def test_ty_trong_sai(w):
    with pytest.raises(cg.CycleError):
        cg.check_weights(w)


def test_nhan_xet_khong_khuyen_nghi():
    s = cg.advisor({"growth": 10, "defensive": 20, "haven": 40, "cash": 30},
                   {"growth": -24.6, "defensive": -4.5, "haven": 10.0, "cash": 2.5}, 0, 0)
    assert "-24,6%" in s and "70%" in s
    for word in ("nên mua", "nên bán", "khuyến nghị"):
        assert word not in s


def _store(db, now):
    return cg.CycleStore(db, lambda: now[0], rng=lambda: random.Random(7))


def _play(store, user, weights):
    run = store.start(user)
    assert run["news"]["quarter"] == 1 and "returns" not in run["news"]
    for q in range(1, cg.QUARTERS + 1):
        run = store.allocate(user, run["id"], q, weights)
    return run


def test_ca_van_va_thuong_toi_da_ba_lan_mot_ngay(db):
    now = [datetime(2026, 12, 6, 10, 0, tzinfo=TZ)]
    store = _store(db, now)
    run = _play(store, "an", SAFE)
    f = run["finished"]
    assert run["news"] is None and len(run["history"]) == 8 and len(run["series"]["nav"]) == 9
    assert run["series"]["savings"][-1] > cg.CAPITAL_VND and f["rewarded"] and f["seeds"] > 0
    assert run["seeds_total"] == f["seeds"]
    nav = cg.CAPITAL_VND
    for h in run["history"]:
        assert h["nav_before"] == nav and h["nav"] == nav + sum(h["pnl"].values())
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
    assert store.home("an")["active"]["quarter"] == 1
    store.start("an")                       # ván dở bị bỏ, không thưởng
    assert store.home("an")["active"]["quarter"] == 0


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    home = c.get("/api/games/cycle").json()
    assert home["active"] is None and home["rewards_left"] == 3
    run = c.post("/api/games/cycle/start").json()
    assert "returns" not in run["news"]
    url = f"/api/games/cycle/{run['id']}/allocate"
    assert c.post(url, json={"quarter": 1, "weights": {**EQUAL, "cash": 30}}).status_code == 422
    r = c.post(url, json={"quarter": 1, "weights": EQUAL})
    assert r.status_code == 200 and r.json()["history"][0]["returns"]
    assert c.post(url, json={"quarter": 1, "weights": EQUAL}).status_code == 409
    assert c.post("/api/games/cycle/khong-co/allocate", json={"quarter": 1, "weights": EQUAL}).status_code == 422
