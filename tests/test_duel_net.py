"""Luật lưới đỡ của Đấu Trường Nến Mù (#103, docs/games.md#đấu-trường-nến-mù): cắt lỗ, kéo lưới, ba đai, bot và hệ thống không
nhìn trước, thưởng, bộ số đối chiếu với bản chép ở trình duyệt (`web/lib/games/duelNet.ts`).

Đổi luật thì sinh lại bộ số: `python -m tests.test_duel_net`, rồi chạy `npm run test:unit` trong `web/`.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

import pytest

from wyckoff import duel_net as dn
from wyckoff.duel import LEAD_BARS, LOT, TOTAL_BARS, DuelRules, OrderError, synthetic_scenarios, to_vnd
from wyckoff.paper.rules import pct_of

RULES = DuelRules()
FIXTURE = Path(__file__).resolve().parents[1] / "web" / "lib" / "fixtures" / "duel-net.json"


def _walk(seed: int, drift: float) -> list[dict]:
    """Đường giá ngẫu nhiên, giá lẻ 3 chữ số như giá đã điều chỉnh."""
    g, c, out = random.Random(seed), 23.417, []
    for _ in range(TOTAL_BARS):
        o = c * (1 + g.gauss(0, 0.006))
        c = max(1.0, c * (1 + g.gauss(drift, 0.02)))
        out.append({"o": round(o, 3), "h": round(max(o, c) * (1 + abs(g.gauss(0, 0.008))), 3),
                    "l": round(min(o, c) * (1 - abs(g.gauss(0, 0.008))), 3), "c": round(c, 3),
                    "v": int(g.uniform(0.5, 1.8) * 1_000_000)})
    return out


def _random_picks(bars: list[dict], seed: int) -> str:
    g = random.Random(seed)
    return dn._result(dn._run(bars, RULES, lambda k, f, r: g.choice(dn.IN_PICKS if k.qty else dn.OUT_PICKS)))["picks"]


def _scenarios() -> list[tuple[str, list[dict]]]:
    return [(s["id"], s["bars"]) for s in synthetic_scenarios()] + [
        (f"walk-{k}", _walk(k, d)) for k, d in enumerate((0.004, 0.0, -0.004, 0.008))]


def make_fixture() -> dict:
    cases = []
    for sid, bars in _scenarios():
        runs = [dn.run_bot(b, bars, RULES, 7) for b in dn.BOTS] + [dn.run_system(bars, RULES)]
        runs += [dn.play(bars, RULES, _random_picks(bars, k)) for k in range(5)]
        cases.append({"id": sid, "bars": bars, "runs": [
            {"picks": r["picks"], "nav": r["finalNavVnd"], "belts": r["belts"],
             "nets": [x["net"] for x in r["log"]], "falls": [x["fall"] and x["fall"]["i"] for x in r["log"]]} for r in runs]})
    return {"rules": dn.rules_dict(RULES), "cases": cases}


def _flat(price: float = 20.0) -> list[dict]:
    """80 nến đứng quanh một giá, độ rung đúng 1.000 đồng."""
    return [{"o": price, "h": price + 0.5, "l": price - 0.5, "c": price, "v": 1_000_000} for _ in range(TOTAL_BARS)]


def test_bo_so_doi_chieu_voi_trinh_duyet_con_dung():
    assert json.loads(FIXTURE.read_text(encoding="utf-8")) == json.loads(json.dumps(make_fixture())), \
        "Luật đã đổi: chạy python -m tests.test_duel_net rồi sửa web/lib/games/duelNet.ts cho khớp"


def test_cham_luoi_mat_co_2_phan_tram():
    bars = _flat()
    bars[LEAD_BARS + 2].update(l=10.0)                      # thủng mọi lưới trong hiệp 1
    for pick, dist in (("N", 1200), ("F", 2500)):
        r = dn.play(bars, RULES, pick + "O" * 9)
        assert r["log"][0]["net"] == 20_000 - dist
        assert r["log"][0]["fall"] == {"i": LEAD_BARS + 2, "price": 20_000 - dist, "won": False}
        assert -2.6 < r["roiPct"] < -1.9, (pick, r["roiPct"])       # 2% theo lưới, cộng phí và thuế
        assert isinstance(r["finalNavVnd"], int)


def test_luoi_gan_mua_nhieu_hon_luoi_xa_va_khong_qua_tien_mat():
    f = dn.feats(_flat(), LEAD_BARS - 1)
    near, far = dn.NetBook(RULES), dn.NetBook(RULES)
    near.act("N", f)
    far.act("F", f)
    assert near.qty > far.qty > 0 and near.qty % LOT == far.qty % LOT == 0
    calm = dn.Feats(close=20_000, atr=50.0, pos=0.6, vol=1, slope=1, mom=0)       # rung rất ít: bị chặn bởi tiền mặt
    k = dn.NetBook(RULES)
    k.act("N", calm)
    spent = 20_000 * k.qty
    assert k.cash == RULES.capital_vnd - spent - pct_of(spent, RULES.fee_pct) >= 0


def test_mo_cua_duoi_luoi_thi_ban_o_gia_mo_cua():
    bars = _flat()
    bars[LEAD_BARS].update(o=17.0, h=17.5, l=16.5, c=17.0)
    assert dn.play(bars, RULES, "N" + "O" * 9)["log"][0]["fall"]["price"] == 17_000


def test_keo_luoi_khong_bao_gio_ha_xuong():
    bars = _flat()
    r = dn.play(bars, RULES, "NU" + "H" * 8)
    assert r["log"][1]["net"] == r["log"][0]["net"]         # giá không lên: lưới kéo (2 độ rung) thấp hơn lưới gần
    up = [dict(b) for b in bars]
    for i in range(LEAD_BARS, TOTAL_BARS):
        up[i] = {"o": 24.0, "h": 24.5, "l": 23.5, "c": 24.0, "v": 1_000_000}
    r = dn.play(up, RULES, "NU" + "H" * 8)
    assert r["log"][1]["net"] > to_vnd(20)


@pytest.mark.parametrize("picks", ["", "O" * 9, "O" * 11, "H" + "O" * 9, "NN" + "H" * 8, "Z" + "O" * 9, None, 5, ["O"] * 10])
def test_lua_chon_sai_bi_tu_choi(picks):
    with pytest.raises(OrderError):
        dn.play(_flat(), RULES, picks)


def test_ba_dai():
    bars = _flat()
    assert dn.play(bars, RULES, "O" * 10)["belts"] == []                      # không vào sân thì không có đai
    assert dn.play(bars, RULES, "N" + "H" * 9)["belts"] == list(dn.BELTS)
    fall = [dict(b) for b in bars]
    fall[LEAD_BARS + 1].update(l=15.0)
    assert dn.REENTRY not in dn.play(fall, RULES, "NN" + "H" * 8)["belts"]    # ngã rồi vào lại ngay
    rest = dn.play(fall, RULES, "NO" + "O" * 8)
    assert dn.REENTRY in rest["belts"] and rest["log"][0]["fall"]
    k = dn.NetBook(RULES)
    down = dn.Feats(close=20_000, atr=1000.0, pos=0.2, vol=1, slope=-1.0, mom=-1)
    assert k.fault("N", down) == dn.KNIFE and k.fault("O", down) is None
    k.act("N", dn.Feats(close=20_000, atr=1000.0, pos=0.8, vol=1, slope=1.0, mom=1))
    at = lambda c: dn.Feats(close=c, atr=1000.0, pos=0.8, vol=1, slope=1.0, mom=1)  # noqa: E731
    assert k.fault("X", at(21_000)) == dn.EARLY
    assert k.fault("X", at(19_500)) is None and k.fault("X", at(23_000)) is None   # cắt lỗ, chốt khi lãi dày: không lỗi


@pytest.mark.parametrize("sid, bars", _scenarios(), ids=lambda x: x if isinstance(x, str) else "")
def test_khong_nhin_truoc(sid, bars):
    """Cắt dữ liệu ngay trước hiệp r: lựa chọn của bot và hệ thống tới hiệp r giống hệt khi có đủ 80 nến."""
    full = {b: dn.run_bot(b, bars, RULES, 7) for b in dn.BOTS}
    sys_full = dn.run_system(bars, RULES)
    for r in range(dn.ROUNDS):
        cut = bars[:LEAD_BARS + r * dn.ROUND_BARS]
        for b in dn.BOTS:
            assert dn.run_bot(b, cut, RULES, 7)["picks"] == full[b]["picks"][:r + 1]
        part = dn.run_system(cut, RULES)
        assert part["picks"] == sys_full["picks"][:r + 1] and part["why"] == sys_full["why"][:r + 1]


def test_khong_vao_san_thi_khong_thang():
    assert dn.net_outcome(0, -5, False) == "lose"
    assert dn.net_outcome(-3, 0, True, False) == "win" and dn.net_outcome(0, 0, False, False) == "draw"
    assert dn.net_outcome(1, 0, True) == "win" and dn.net_outcome(0.05, 0, True) == "draw"
    s = synthetic_scenarios()[0]
    assert dn.judge(s, "novice", RULES, "O" * 10) == ("lose", 0)


def test_thuong_toi_da_20():
    assert dn.seeds_of("win", list(dn.BELTS)) == 20 and dn.seeds_of("lose", []) == 0
    assert dn.seeds_of("draw", [dn.KNIFE]) == 8 and dn.seeds_of(None, [dn.KNIFE]) == 4


def test_kich_ban_kem_bot_va_he_thong():
    for s in synthetic_scenarios():
        x = dn.with_bots(s, RULES)
        assert set(x["bots"]) == set(dn.BOTS) and all(len(p) == dn.ROUNDS for p in x["bots"].values())
        assert len(x["system"]["picks"]) == len(x["system"]["why"]) == dn.ROUNDS and x["rules"]["version"] == dn.RULES
        assert dn.with_bots(s, RULES) == x                                      # tất định
        for p in [*x["bots"].values(), x["system"]["picks"]]:
            dn.play(s["bars"], RULES, p)                                        # lựa chọn nào cũng hợp lệ


if __name__ == "__main__":
    FIXTURE.write_text(json.dumps(make_fixture(), separators=(",", ":")), encoding="utf-8", newline="\n")
    print("Đã ghi", FIXTURE)
