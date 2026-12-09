"""Thử Thách Bản Lĩnh Vào Lệnh (#103, wyckoff/order_drill.py): kiểm tra lệnh, chấm 4 trụ cột, thưởng chấm lại ở server."""
from __future__ import annotations

import random
from datetime import datetime

import pytest

from wyckoff import arcade as ar
from wyckoff import order_drill as od
from wyckoff.dnse_trading import to_vnd
from wyckoff.indicators.ticks import tick_size
from wyckoff.paper.calendar import TZ

# Lệnh mẫu của từng tình huống (khớp `tip`): phải đạt điểm tối đa
BEST = {
    "htx-tin-tot": dict(side="buy", kind="LO", price=42.5, qty=1400, funding="cash"),
    "pvm-tin-xau": dict(side="sell", kind="LO", price=25.0, qty=3000),
    "dkn-ho-tro": dict(side="buy", kind="LO", price=30.1, qty=1900, funding="cash"),
    "sbc-call-margin": dict(side="sell", kind="LO", price=45.1, qty=10000),
    "tla-thanh-khoan": dict(side="sell", kind="LO", price=12.3, qty=6000),
    "vnb-etf": dict(side="buy", kind="ATC", qty=1100, funding="cash"),
}


def _order(sid: str, **kw):
    return {"scenario": sid, "thesis": "a", **BEST[sid], **kw}


def test_moi_phien_hai_tinh_huong_va_lenh_mau_dat_100():
    assert set(BEST) == set(od.SCENARIO_BY_ID)
    for sess in od.SESSIONS:
        assert sum(s.session == sess for s in od.SCENARIOS) == 2
    for sid in BEST:
        r = od.score_order(_order(sid))
        assert r["total"] == 100 and r["passed"] and r["traps"] == [], sid
        assert [p["max"] for p in r["pillars"]] == [25, 25, 25, 25]


def test_bay_cam_tinh_bi_tru_diem():
    fomo = od.score_order({**_order("htx-tin-tot"), "kind": "ATO", "qty": 6000, "funding": "margin", "thesis": "b"})
    assert fomo["total"] < 30 and "FOMO" in fomo["traps"] and "Quá tải đòn bẩy" in fomo["traps"]
    slip = od.score_order({**_order("tla-thanh-khoan"), "kind": "ATC", "qty": 20000})
    assert not slip["passed"] and "Trượt giá" in slip["traps"]
    hope = od.score_order({**_order("sbc-call-margin"), "price": 47.0, "qty": 1000, "thesis": "c"})
    assert hope["total"] < 50 and "Kỳ vọng cảm tính" in hope["traps"]
    wrong = od.score_order({**_order("pvm-tin-xau"), "side": "buy", "funding": "cash", "qty": 1000})
    assert wrong["pillars"][0]["score"] == 0 and "Ngược chiều" in wrong["traps"]
    session = od.score_order({**_order("dkn-ho-tro"), "kind": "ATC"})
    assert session["pillars"][0]["score"] == 0 and "Sai phiên" in session["traps"]


def test_rtt_sau_lenh_theo_cong_thuc_margin():
    acc = od.account_of(od.SCENARIO_BY_ID["sbc-call-margin"])
    assert acc["nav"] == 902_000_000 - 520_000_000 and acc["rtt_pct"] == 42.35
    o = od.score_order(_order("sbc-call-margin"))["order"]
    value = to_vnd(45.1) * 10000
    fee, tax = round(value * 0.0015), round(value * 0.001)
    debt = 520_000_000 - (value - fee - tax)
    mv = to_vnd(45.1) * 10000
    assert o["debt_after"] == debt and o["rtt_after"] == round((mv - debt) / mv * 100, 2)
    m = od.score_order({**_order("dkn-ho-tro"), "funding": "margin", "qty": 6000})["order"]
    assert m["borrow"] == m["value"] // 2 and m["rtt_after"] is not None


@pytest.mark.parametrize("bad,msg", [
    (dict(price=42.52), "bước giá"),
    (dict(price=46.0), "biên độ"),
    (dict(qty=150), "lô 100"),
    (dict(kind="ATO", qty=10000), "sức mua"),
    (dict(thesis=None), "luận điểm"),
    (dict(side="sell"), "khả dụng"),
])
def test_lenh_sai_bi_tu_choi(bad, msg):
    with pytest.raises(od.DrillError, match=msg):
        od.score_order({**_order("htx-tin-tot"), **bad})


def test_ban_tin_khong_co_dap_an_va_bieu_do_dung_buoc_gia():
    run = od.new_run(random.Random(1))
    assert [b["session"] for b in run] == list(od.SESSIONS)
    for b in run:
        text = str(b)
        assert "tip" not in b and "thesis_ok" not in text and "Lệnh mẫu" not in text
        assert b["bars"][29]["c"] == b["ref"] and len(b["theses"]) == 3
        for bar in b["bars"]:
            for k in ("o", "h", "l", "c"):
                assert to_vnd(bar[k]) % to_vnd(tick_size(bar[k], "HOSE")) == 0
            assert bar["l"] <= min(bar["o"], bar["c"]) and bar["h"] >= max(bar["o"], bar["c"])


def _answers(passing: int, ms: int = 20000):
    ids = ["htx-tin-tot", "dkn-ho-tro", "vnb-etf"]
    out = []
    for i, sid in enumerate(ids):
        a = _order(sid, ms=ms)
        if i >= passing:
            a["thesis"] = "b"           # mất 10 điểm luận điểm cùng phần rủi ro: dưới 85
            a["qty"] = a["qty"] // 100 * 100
            a["kind"] = "ATC" if sid == "dkn-ho-tro" else a["kind"]
            if sid == "htx-tin-tot":
                a["kind"] = "ATO"
            if sid == "vnb-etf":
                a["kind"], a["price"] = "LO", 90.9
        out.append(a)
    return {"answers": out}


def test_thuong_cham_lai_o_server():
    assert od.run_reward(_answers(3)) == (90, 3)
    assert od.run_reward(_answers(1)) == (50, 1)
    timeout = _answers(3)
    timeout["answers"][0] = {"scenario": "htx-tin-tot", "timeout": True, "ms": 60000}
    assert od.run_reward(timeout) == (60, 2)
    assert od.run_reward(_answers(3, ms=500)) is None                      # quá nhanh
    swapped = _answers(3)
    swapped["answers"].reverse()
    assert od.run_reward(swapped) is None                                  # sai thứ tự phiên
    assert od.run_reward({"answers": _answers(3)["answers"][:2]}) is None


def test_giot_suong_qua_vi_chung(db):
    now = [datetime(2026, 12, 9, 10, 0, tzinfo=TZ)]
    s = ar.ArcadeStore(db, lambda: now[0])
    r = s.report("an", "order", "a", score=300, won=True, seeds=999, detail=_answers(3))
    assert r["seeds"] == 90 and r["dew"] == 3 and r["wallet"]["dew"] == 3
    now[0] = datetime(2026, 12, 10, 10, 0, tzinfo=TZ)
    r = s.report("an", "order", "b", score=300, won=True, seeds=90, detail={**_answers(3), "answers": []})
    assert r["seeds"] == 0 and r["dew"] == 0 and r["dew_note"] == "not_met"   # khai khống không có đáp án
    r = s.report("an", "order", "c", score=100, won=False, seeds=90, detail=_answers(1))
    assert r["seeds"] == 50 and r["dew"] == 1


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    run = c.post("/api/games/order/start").json()["run"]
    assert len(run) == 3 and run[0]["session"] == "ato"
    r = c.post("/api/games/order/score", json=_order("dkn-ho-tro"))
    assert r.status_code == 200 and r.json()["total"] == 100
    assert c.post("/api/games/order/score", json={**_order("dkn-ho-tro"), "qty": 150}).status_code == 422
    assert c.post("/api/games/order/score", json={"scenario": "khong-co"}).status_code == 422
    r = c.post("/api/games/plays", json={"game": "order", "ref": "x", "score": 300, "won": True, "seeds": 90, "detail": _answers(3)})
    assert r.status_code == 200 and r.json()["seeds"] == 90 and r.json()["dew"] == 3
