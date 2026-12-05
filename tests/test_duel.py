"""Đấu Trường Nến Mù (#103): luật khớp lệnh, bot không look-ahead, ngân hàng kịch bản, API (docs/games.md)."""
from __future__ import annotations

import random

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff.config import Config
from wyckoff.duel import (BOTS, LEAD_BARS, LOT, MAX_BUYS, MAX_SELLS, TOTAL_BARS, Book, DuelRules, bot_seed, run_bot,
                          synthetic_scenarios, to_vnd, with_bots)
from wyckoff.duel_bank import FAMILIES, DuelBank, pick_one, read_bank, save_bank, scenarios_of
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution

RULES = DuelRules(capital_vnd=100_000_000, fee_pct=0.15, sell_tax_pct=0.1)


def test_mua_tat_tay_ban_het_tien_nguyen_dong():
    b = Book(RULES)
    f = b.buy_all(20, 24.55)
    # 100.000.000 / (24.550 × 1,0015) = 4.067,1 cổ -> 40 lô
    assert f["qty"] == 4000 and f["qty"] % LOT == 0
    assert f["value"] == 24_550 * 4000 and f["fee"] == 147_300
    assert b.cash == 100_000_000 - 98_200_000 - 147_300
    assert b.buy_all(21, 20) is None                       # đang giữ thì không mua thêm
    s = b.sell_all(30, 28.2)
    assert s["value"] == 112_800_000 and s["fee"] == 169_200 and s["tax"] == 112_800
    assert b.cash == 100_000_000 - 98_347_300 + 112_800_000 - 282_000 and b.qty == 0
    assert all(isinstance(x, int) for x in (s["value"], s["fee"], s["tax"], s["cash"]))
    assert b.nav(99) == b.cash


def test_gioi_han_luot_va_tat_toan():
    b = Book(RULES)
    for k in range(MAX_BUYS):
        assert b.buy_all(20 + 2 * k, 10)
        assert b.sell_all(21 + 2 * k, 10)
    assert b.buy_all(30, 10) is None and b.buys == MAX_BUYS and b.sells == MAX_SELLS
    b2 = Book(RULES)
    b2.buy_all(20, 10)
    b2.sells = MAX_SELLS
    assert b2.sell_all(40, 11) is None
    f = b2.sell_all(79, 11, settle=True)                    # tất toán cuối trận không tính lượt
    assert f["side"] == "SETTLE" and b2.qty == 0 and b2.sells == MAX_SELLS


def test_khong_du_mot_lo():
    assert Book(DuelRules(capital_vnd=1_000_000)).buy_all(20, 50) is None   # 100 cổ × 50.000 đ > 1 triệu


@pytest.mark.parametrize("scenario", synthetic_scenarios(), ids=lambda s: s["id"])
def test_bot_khong_look_ahead(scenario):
    """Cắt dữ liệu tại phiên i: lệnh của bot tới phiên i giống hệt khi có đủ 80 nến."""
    bars = scenario["bars"]
    for bot in BOTS:
        seed = bot_seed(scenario["id"], bot)
        full = [f for f in run_bot(bot, bars, RULES, seed)["fills"] if f["side"] != "SETTLE"]
        for cut in range(LEAD_BARS, TOTAL_BARS - 1, 7):
            part = run_bot(bot, bars[:cut + 1], RULES, seed)["fills"]
            assert part == [f for f in full if f["i"] <= cut], (bot, cut)


@pytest.mark.parametrize("scenario", synthetic_scenarios(), ids=lambda s: s["id"])
def test_bot_dung_luat(scenario):
    x = with_bots(scenario, RULES)
    assert x["rules"]["capitalVnd"] == RULES.capital_vnd and len(x["bars"]) == TOTAL_BARS
    for bot, run in x["bots"].items():
        fills = run["fills"]
        assert sum(f["side"] == "BUY" for f in fills) <= MAX_BUYS and sum(f["side"] == "SELL" for f in fills) <= MAX_SELLS
        assert all(LEAD_BARS <= f["i"] < TOTAL_BARS for f in fills)
        sides = [f["side"] for f in fills]
        assert all(a != b for a, b in zip(sides, sides[1:]))          # mua, bán xen kẽ (tất tay, bán hết)
        assert all(f["price"] == x["bars"][f["i"]]["c"] for f in fills)  # khớp giá đóng cửa
        if fills:
            assert fills[-1]["side"] != "BUY" and run["finalNavVnd"] == fills[-1]["cash"]
        else:
            assert run["finalNavVnd"] == RULES.capital_vnd
        assert with_bots(scenario, RULES)["bots"][bot] == run          # tất định: tái đấu ra cùng lệnh


def test_composite_mua_o_spring_va_sos():
    by_id = {s["id"]: with_bots(s, RULES) for s in synthetic_scenarios()}
    first = {k: v["bots"]["composite"]["fills"][0]["reason"] for k, v in by_id.items() if v["bots"]["composite"]["fills"]}
    assert first["syn-spring-1"].startswith("Spring")
    assert first["syn-sos-1"].startswith("SOS")
    assert by_id["syn-downtrend-1"]["bots"]["disciplined"]["fills"] == []   # không có đỉnh mới thì đứng ngoài


def test_kich_ban_tong_hop_tat_dinh():
    a, b = synthetic_scenarios(), synthetic_scenarios()
    assert a == b and len({s["id"] for s in a}) == 6
    for s in a:
        assert len(s["bars"]) == TOTAL_BARS and s["symbol"] is None
        assert all(x["l"] <= min(x["o"], x["c"]) and x["h"] >= max(x["o"], x["c"]) and x["v"] > 0 for x in s["bars"])
        assert all(to_vnd(x["c"]) % 50 == 0 for x in s["bars"])


# ------------------------------------------------------------------------------------------ ngân hàng thật

@pytest.fixture(scope="module")
def demo_results():
    return {"ACC": analyze(make_wyckoff_accumulation(), Config()), "DIST": analyze(make_wyckoff_distribution(), Config())}


def test_kich_ban_tu_du_lieu_demo(demo_results):
    items = [(r, x) for name, r in demo_results.items() for x in scenarios_of(r, name)]
    assert items and {x["family"] for _, x in items} <= set(FAMILIES)
    for r, x in items:
        assert len(x["bars"]) == TOTAL_BARS and x["symbol"] in demo_results
        start = r.df.index.get_loc(pd.Timestamp(pd.to_datetime(x["startDate"], format="%d/%m/%Y")))
        assert [b["c"] for b in x["bars"]] == [round(float(v), 3) for v in r.df["close"].iloc[start:start + TOTAL_BARS]]
        assert all(0 <= e["i"] < TOTAL_BARS for e in x["events"])
        if x["family"] != "quiet":
            kind = {"spring": "Spring", "sos": "SOS", "utad": "UTAD", "sow": "SOW"}[x["family"]]
            assert any(e["kind"] == kind and LEAD_BARS + 10 <= e["i"] <= LEAD_BARS + 40 for e in x["events"])
        else:
            assert not any(e["i"] >= LEAD_BARS for e in x["events"])


def _fake(family: str, n: int) -> dict:
    s = synthetic_scenarios()[0]
    return {**s, "id": f"{family}-{n}", "family": family, "source": "real"}


def test_chon_tran_khong_lap_lai():
    bank = [_fake(f, n) for f in FAMILIES for n in range(2)]
    rand, seen = random.Random(3), set()
    for _ in range(len(bank)):
        x = pick_one(bank, seen, rand)
        assert x["id"] not in seen
        seen.add(x["id"])
    assert pick_one(bank, seen, rand)["id"] in seen       # chơi hết thì chơi lại


def test_doc_ghi_file_va_du_phong(tmp_path):
    p = tmp_path / "duel_bank.json"
    store = DuelBank(p, lambda: RULES)
    r = store.round([])
    assert r["source"] == "synthetic" and r["total"] == 6 and set(r["scenario"]["bots"]) == set(BOTS)
    save_bank(p, [_fake("spring", 0), {"id": "x", "family": "spring", "bars": []}], {})
    assert len(read_bank(p)) == 1
    r = store.round(["spring-0"])
    assert r["source"] == "real" and r["total"] == 1 and r["unseen"] == 0 and r["scenario"]["id"] == "spring-0"


def test_api_tran_dau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.post("/api/games/duel/round", json={"seen": []}).status_code == 401
    new_user(c, mailer, "an@example.com")
    c.app.state.duel_bank.path = tmp_path / "duel.json"
    r = c.post("/api/games/duel/round", json={"seen": []}).json()
    assert r["source"] == "synthetic" and len(r["scenario"]["bars"]) == TOTAL_BARS
    assert r["scenario"]["rules"]["maxBuys"] == MAX_BUYS and set(r["scenario"]["bots"]) == set(BOTS)
