"""Bộ quy tắc dùng chung cho nhiều mã (#38): lưu theo người dùng, mỗi bộ là một nhóm điều kiện riêng của mã được gắn,
cảnh báo ghi tên bộ, API. Không gọi mạng."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from wyckoff import access, alerts
from wyckoff.portfolio import (MAX_RULE_SETS, MAX_SET_RULES, DuplicateRule, DuplicateRuleSet, Holding, PortfolioStore,
                               Rule, RuleSet, RuleSetsFull, UnknownRuleSet, holding_row, rule_catalog)
from wyckoff.web.app import Settings, create_app

CATALOG = rule_catalog((3, 5), (2, 3))
DATES = [f"2026-10-{d:02d}" for d in range(1, 21)]


def _view(closes):
    bars = [{"t": DATES[i], "c": c, "h": c, "l": c, "v": 1000, "vr": 1.0, "ema_fast": None, "ema_slow": None}
            for i, c in enumerate(closes)]
    return {"as_of": bars[-1]["t"], "bars": bars, "levels": [], "stage": {"title": "Markup"},
            "phase": {"title": "Pha E", "support": None, "resistance": None},
            "stage_segments": [{"kind": "up", "i0": 0, "i1": len(bars) - 1}]}


H = Holding("AAA", 100, 100.0, DATES[0])


def _row(closes, rules=(), sets=(), prev=None):
    return holding_row(H, _view(closes), prev, rules, CATALOG, (3, 5), sets)


# ------------------------------------------------------------------ cách tính theo nhóm

def test_set_is_its_own_group():
    """Quy tắc riêng chưa đủ, bộ đủ (toàn bộ quy tắc trong bộ đạt) -> mã đủ điều kiện chốt lỗ nhờ bộ."""
    own = [Rule(1, "AAA", "close_below", 50)]                                     # chưa đạt
    breakdown = RuleSet(7, "Phá vỡ hỗ trợ", (Rule(1, "", "close_below", 95), Rule(2, "", "loss_pct", 5)))
    row = _row([100, 94], own, [breakdown])
    assert row["exit"]["loss"]["ready"] and row["attention"] == "loss" and row["exit"]["loss"]["total"] == 3
    own_g, set_g = row["exit_groups"]
    assert own_g["set_id"] is None and not own_g["loss"]["ready"]
    assert set_g == {**set_g, "set_id": 7, "name": "Phá vỡ hỗ trợ"} and set_g["loss"]["ready"] and set_g["loss"]["met"] == 2
    by_key = {r["key"]: r for r in row["rules"]}
    assert set(by_key) == {"r1", "s7-1", "s7-2"}                                 # id quy tắc riêng và trong bộ không trùng
    assert by_key["s7-1"]["set_name"] == "Phá vỡ hỗ trợ" and by_key["s7-1"]["symbol"] == "AAA"
    assert [k for k, r in by_key.items() if r["in_ready"]] == ["s7-1", "s7-2"]


def test_set_rules_are_not_mixed_with_own_rules():
    """Quy tắc riêng đạt một nửa, bộ đạt một nửa: không nhóm nào đủ, dù cộng lại đạt nhiều quy tắc."""
    own = [Rule(1, "AAA", "close_below", 95), Rule(2, "AAA", "close_below", 50)]
    s = RuleSet(3, "Bộ", (Rule(1, "", "loss_pct", 5), Rule(2, "", "close_below", 40)))
    row = _row([100, 94], own, [s])
    assert not row["exit"]["loss"]["ready"] and row["exit"]["loss"]["met"] == 2 and not any(r["in_ready"] for r in row["rules"])


def test_sufficient_rule_only_acts_in_its_own_set():
    s = RuleSet(3, "Bộ", (Rule(1, "", "close_below", 95, sufficient=True), Rule(2, "", "close_below", 40)))
    row = _row([100, 94], [Rule(9, "AAA", "close_below", 30)], [s])
    assert row["exit"]["loss"]["ready"] and row["exit"]["loss"]["by_sufficient"]
    assert [r["key"] for r in row["rules"] if r["in_ready"]] == ["s3-1"]


def test_combined_fresh_only_when_no_group_was_ready_before():
    own = [Rule(1, "AAA", "close_below", 99)]                                      # đã đạt từ phiên 2
    s = RuleSet(3, "Bộ", (Rule(1, "", "close_below", 95),))                       # vừa đạt ở phiên cuối
    row = _row([100, 98, 94], own, [s])
    assert row["exit"]["loss"]["ready"] and not row["exit"]["loss"]["fresh"]
    assert _row([100, 94], [], [s])["exit"]["loss"]["fresh"]


def test_near_when_a_set_is_near():
    s = RuleSet(3, "Bộ", (Rule(1, "", "close_below", 95),))
    row = _row([100, 96], [], [s])
    assert not row["exit"]["loss"]["ready"] and row["exit"]["loss"]["near"] and row["attention"] == "near"


def test_attached_empty_set_still_has_a_group():
    row = _row([100, 96], [], [RuleSet(4, "Trống")])
    assert [g["set_id"] for g in row["exit_groups"]] == [None, 4] and row["exit_groups"][1]["loss"]["total"] == 0
    assert row["attention"] is None


def test_without_sets_matches_old_behaviour():
    rules = [Rule(1, "AAA", "close_below", 95), Rule(2, "AAA", "profit_pct", 50, "profit")]
    row = _row([100, 94], rules)
    assert row["exit"]["loss"] == {"total": 1, "met": 1, "ready": True, "fresh": True, "near": False,
                                   "by_sufficient": False, "has_sufficient": False}
    assert len(row["exit_groups"]) == 1


# ------------------------------------------------------------------ cảnh báo

def test_alert_lines_name_the_set():
    s = RuleSet(7, "Phá vỡ hỗ trợ", (Rule(1, "", "close_below", 95),))
    row = {**_row([100, 94], [], [s]), "symbol": "AAA", "stage": "Markup", "phase": "Pha E"}
    sec = alerts.build_sections([row], {})
    assert sec.ready_loss == ["AAA  [Phá vỡ hỗ trợ] Đóng cửa dưới 95,00: 94,00 (ngưỡng 95,00)"]
    near = {**_row([100, 96], [], [s]), "symbol": "AAA", "stage": "Markup", "phase": "Pha E"}
    assert alerts.build_sections([near], {}).near == ["🔴 AAA  Gần chốt lỗ: [Phá vỡ hỗ trợ] Đóng cửa dưới 95,00, giá còn cách -1,04%"]


# ------------------------------------------------------------------ lưu trữ

def test_store_rule_sets(db):
    store = PortfolioStore(db, "a")
    store.add(Holding("AAA", 10, 20.0, "2026-01-02"))
    s = store.add_rule_set("Phá vỡ hỗ trợ")
    with pytest.raises(DuplicateRuleSet):
        store.add_rule_set("Phá vỡ hỗ trợ")
    r1 = store.add_set_rule(s.id, "below_max_volume_down_low", None)
    r2 = store.add_set_rule(s.id, "below_sma_fast", -2, vol_min=1.4, min_sessions=2)
    with pytest.raises(DuplicateRule):
        store.add_set_rule(s.id, "below_sma_fast", -2)
    assert store.set_symbol_rule_sets("AAA", [s.id])
    got = store.rule_set(s.id)
    assert got == RuleSet(s.id, "Phá vỡ hỗ trợ", (r1, r2), ("AAA",)) and got.rules[1].vol_min == 1.4
    assert store.update_set_rule(s.id, r2.id, "below_sma_fast", -3) and store.rule_set(s.id).rules[1].value == -3
    assert store.rename_rule_set(s.id, "Hỗ trợ mạnh") and store.rule_set(s.id).name == "Hỗ trợ mạnh"
    assert store.delete_set_rule(s.id, r1.id) and len(store.rule_set(s.id).rules) == 1
    assert not store.set_symbol_rule_sets("ZZZ", [s.id])                         # mã không có trong danh mục
    store.delete("AAA")                                                           # bỏ mã thì bỏ luôn việc gắn bộ
    assert store.rule_set(s.id).symbols == ()
    assert store.delete_rule_set(s.id) and store.rule_sets() == []
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM user_rule_set_items").fetchone()[0] == 0


def test_store_limits(db):
    store = PortfolioStore(db, "a")
    sets = [store.add_rule_set(f"Bộ {i}") for i in range(MAX_RULE_SETS)]
    with pytest.raises(RuleSetsFull):
        store.add_rule_set("Thêm nữa")
    for i in range(MAX_SET_RULES):
        store.add_set_rule(sets[0].id, "close_below", 10 + i)
    with pytest.raises(RuleSetsFull):
        store.add_set_rule(sets[0].id, "close_below", 99)


def test_rule_sets_are_per_user(db):
    a, b = PortfolioStore(db, "a"), PortfolioStore(db, "b")
    b.add(Holding("BBB", 10, 20.0, "2026-01-02"))
    s = a.add_rule_set("Của A")
    a.add_set_rule(s.id, "close_below", 10)
    assert b.rule_sets() == [] and b.rule_set(s.id) is None
    b.add_rule_set("Của A")                                                        # trùng tên với người khác thì được
    with pytest.raises(UnknownRuleSet):
        b.add_set_rule(s.id, "close_below", 11)
    with pytest.raises(UnknownRuleSet):
        b.set_symbol_rule_sets("BBB", [s.id])
    assert not b.rename_rule_set(s.id, "x") and not b.delete_rule_set(s.id)
    assert not b.update_set_rule(s.id, a.rule_set(s.id).rules[0].id, "close_below", 12)
    assert not b.delete_set_rule(s.id, a.rule_set(s.id).rules[0].id)
    assert a.rule_set(s.id).name == "Của A" and len(a.rule_set(s.id).rules) == 1


# ------------------------------------------------------------------ API

def test_rule_sets_need_portfolio_feature():
    assert access.requirement("/api/rule-sets") == ("portfolio", None)
    assert access.requirement("/api/rule-sets/3/rules") == ("portfolio", None)


@pytest.fixture
def client(tmp_path, db_url) -> TestClient:
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=db_url)))
    assert c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 70.0, "bought_on": "2023-01-02"}).status_code == 201
    return c


def test_rule_sets_api_flow(client: TestClient):
    r = client.post("/api/rule-sets", json={"name": "  Phá vỡ   hỗ trợ "})
    assert r.status_code == 201 and r.json()["name"] == "Phá vỡ hỗ trợ"
    sid = r.json()["id"]
    assert client.post("/api/rule-sets", json={"name": "Phá vỡ hỗ trợ"}).status_code == 409
    assert client.post("/api/rule-sets", json={"name": "   "}).status_code == 422

    a = client.post(f"/api/rule-sets/{sid}/rules", json={"kind": "below_max_volume_down_low"})
    b = client.post(f"/api/rule-sets/{sid}/rules", json={"kind": "below_sma_fast", "value": -2, "vol_min": 1.4})
    assert a.status_code == b.status_code == 201 and b.json()["label"] == "Đóng cửa dưới SMA50 2% · khối lượng từ 1,4 lần"
    assert client.post(f"/api/rule-sets/{sid}/rules", json={"kind": "trailing_pct", "value": 100}).status_code == 422
    assert client.post("/api/rule-sets/999/rules", json={"kind": "loss_pct", "value": 5}).status_code == 404

    assert client.put("/api/portfolio/DEMO/rule-sets", json={"set_ids": [sid]}).json() == {"symbol": "DEMO", "set_ids": [sid]}
    assert client.put("/api/portfolio/DEMO/rule-sets", json={"set_ids": [999]}).status_code == 404
    assert client.put("/api/portfolio/FPT/rule-sets", json={"set_ids": [sid]}).status_code == 404

    p = client.get("/api/portfolio").json()
    row = p["rows"][0]
    assert p["rule_sets"] == [{"id": sid, "name": "Phá vỡ hỗ trợ", "count": 2}]
    assert [g["name"] for g in row["exit_groups"]] == [None, "Phá vỡ hỗ trợ"]
    assert {x["set_name"] for x in row["rules"]} == {"Phá vỡ hỗ trợ"} and p["summary"]["rules_total"] == 2

    listing = client.get("/api/rule-sets").json()
    assert listing["sets"][0]["symbols"] == ["DEMO"] and listing["symbols"] == ["DEMO"] and listing["limit"] == MAX_RULE_SETS
    rid = listing["sets"][0]["rules"][1]["id"]
    assert client.put(f"/api/rule-sets/{sid}/rules/{rid}", json={"kind": "below_sma_fast", "value": -3}).json()["value"] == -3
    assert client.put(f"/api/rule-sets/{sid}", json={"name": "Hỗ trợ mạnh"}).json()["name"] == "Hỗ trợ mạnh"
    assert client.delete(f"/api/rule-sets/{sid}/rules/{rid}").status_code == 204
    assert client.delete(f"/api/rule-sets/{sid}/rules/{rid}").status_code == 404
    assert client.delete(f"/api/rule-sets/{sid}").status_code == 204
    assert client.get("/api/portfolio").json()["rows"][0]["exit_groups"] == [client.get("/api/portfolio").json()["rows"][0]["exit_groups"][0]]
    assert client.delete(f"/api/rule-sets/{sid}").status_code == 404
