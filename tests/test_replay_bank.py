"""Ngân hàng kịch bản biểu đồ thật của Bắt Nhịp Sóng Wyckoff (#103, wyckoff/replay_bank.py, docs/games.md)."""
from __future__ import annotations

import random

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff.config import Config
from wyckoff.pipeline import analyze
from wyckoff.replay_bank import (FAMILIES, FUTURE_BARS, LEAD_BARS, MOVE_PCT, ReplayBank, action_for, build_bank,
                                 outcome_of, pick_round, read_bank, save_bank, scenarios_of)
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution


def test_dap_an_theo_dien_bien_that():
    assert action_for(MOVE_PCT) == "BUY" and action_for(12.3) == "BUY"
    assert action_for(-MOVE_PCT) == "SELL" and action_for(-20) == "SELL"
    assert action_for(4.9) == action_for(-4.9) == action_for(0) == "HOLD"
    assert outcome_of("spring", 8) == "success" and outcome_of("spring", -8) == "failed"
    assert outcome_of("sos", 2) == "flat"
    assert outcome_of("utad", -6) == "success" and outcome_of("lpsy", 7) == "failed"
    assert outcome_of("phase-b", 1) == "success" and outcome_of("phase-b", -9) == "failed"


@pytest.fixture(scope="module")
def demo_results():
    return {"acc": make_wyckoff_accumulation(), "dist": make_wyckoff_distribution()}


def _scenarios(frames):
    out = []
    for name, df in frames.items():
        result = analyze(df, Config())
        out += [(df, x) for x in scenarios_of(result, name.upper())]
    return out


def test_kich_ban_tu_du_lieu_demo(demo_results):
    items = _scenarios(demo_results)
    assert items, "dữ liệu DEMO phải sinh được kịch bản"
    families = {x["family"] for _, x in items}
    assert families & {"spring", "sos"} and families <= set(FAMILIES)
    for df, x in items:
        assert len(x["initialCandles"]) == LEAD_BARS and len(x["futureCandles"]) == FUTURE_BARS
        i = df.index.get_loc(pd.Timestamp(pd.to_datetime(x["decisionDate"], format="%d/%m/%Y")))
        c0, c1 = df["close"].iloc[i], df["close"].iloc[i + FUTURE_BARS]
        assert x["priceChangePct"] == round((c1 / c0 - 1) * 100, 1)
        assert x["correctAction"] == action_for(x["priceChangePct"])
        assert x["initialCandles"][-1]["c"] == round(float(c0), 3)
        assert x["support"] < x["resistance"]
        assert x["patternName"] in x["explanation"] or x["family"] == "phase-b"
        assert "Engine" in x["explanation"] or "pha B" in x["explanation"]


def test_khong_look_ahead(demo_results):
    """Chạy lại engine trên dữ liệu cắt tại phiên quyết định: sự kiện đã được xác nhận, biên range và pha giống hệt, nến
    người chơi nhìn thấy không có phiên nào sau phiên quyết định."""
    items = _scenarios(demo_results)
    for df, x in items:
        i = df.index.get_loc(pd.Timestamp(pd.to_datetime(x["decisionDate"], format="%d/%m/%Y")))
        part = analyze(df.iloc[:i + 1], Config())
        assert [b["c"] for b in x["initialCandles"]] == [round(float(v), 3) for v in df["close"].iloc[i - LEAD_BARS + 1:i + 1]]
        rngs = [(r.support, r.resistance) for r in part.ranges]
        assert (x["support"], x["resistance"]) in [(round(s, 3), round(r, 3)) for s, r in rngs]
        if x["family"] == "phase-b":
            assert part.phases.series["phase"].iloc[i] == "B"
            continue
        kinds = {"spring": "Spring", "sos": "SOS", "utad": "UTAD", "lpsy": "LPSY"}
        known = [e for e in part.events + part.distribution if e.kind.value == kinds[x["family"]] and e.confirmed_idx == i]
        assert known, f"{x['family']} phải được xác nhận ở phiên quyết định khi chỉ có dữ liệu tới đó"


def test_hai_kich_ban_cung_ma_cach_xa(demo_results):
    for name, df in demo_results.items():
        xs = scenarios_of(analyze(df, Config()), name)
        days = sorted(df.index.get_loc(pd.Timestamp(pd.to_datetime(x["decisionDate"], format="%d/%m/%Y"))) for x in xs)
        assert all(b - a >= 20 for a, b in zip(days, days[1:]))


def _fake(family: str, n: int) -> dict:
    return {"id": f"{family}-{n}", "family": family}


def test_chon_luot_khong_lap_lai():
    bank = [_fake(f, n) for f in FAMILIES for n in range(3)]
    rand = random.Random(1)
    seen: set[str] = set()
    for _ in range(3):   # 3 lượt dùng hết 15 kịch bản, không lặp
        picks = pick_round(bank, seen, rand)
        assert len(picks) == 5 and {p["family"] for p in picks} == set(FAMILIES)
        assert not seen & {p["id"] for p in picks}
        seen |= {p["id"] for p in picks}
    assert len(seen) == 15
    again = pick_round(bank, seen, rand)   # hết thì chơi lại, vẫn đủ 5 mẫu hình
    assert len(again) == 5 and {p["family"] for p in again} == set(FAMILIES)


def test_chon_luot_bu_mau_hinh_thieu():
    bank = [_fake("spring", n) for n in range(6)] + [_fake("sos", n) for n in range(2)]
    picks = pick_round(bank, {"spring-0"}, random.Random(2))
    assert len(picks) == 5 and len({p["id"] for p in picks}) == 5 and "spring-0" not in {p["id"] for p in picks}


def test_doc_ghi_file(tmp_path):
    p = tmp_path / "replay_bank.json"
    store = ReplayBank(p)
    assert store.round([]) == {"source": "none", "scenarios": [], "total": 0, "unseen": 0}
    save_bank(p, [_fake(f, 0) for f in FAMILIES] + [{"id": "x", "family": "khac"}], {"built_at": "t"})
    assert len(read_bank(p)) == 5
    r = store.round(["spring-0"])
    assert r["source"] == "real" and r["total"] == 5 and r["unseen"] == 4 and len(r["scenarios"]) == 5
    p.write_text('{"version": 99, "scenarios": []}', encoding="utf-8")
    assert read_bank(p) == []


def test_build_bank_gioi_han_va_bo_ma_loi(demo_results):
    results = {k.upper(): analyze(v, Config()) for k, v in demo_results.items()}

    def run(sym):
        if sym == "LOI":
            raise ValueError("hỏng")
        return results[sym]

    errors = []
    bank = build_bank(["ACC", "LOI", "DIST"], run, limit=1, on_symbol=lambda s, xs, e: e and errors.append(s))
    assert errors == ["LOI"]
    assert all(sum(x["family"] == f for x in bank) <= 1 for f in FAMILIES) and bank


def test_api_luot_choi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.post("/api/games/replay/round", json={"seen": []}).status_code == 401   # chưa đăng nhập
    new_user(c, mailer, "lan@example.com")
    c.app.state.replay_bank.path = tmp_path / "bank.json"
    assert c.post("/api/games/replay/round", json={"seen": []}).json()["source"] == "none"
    save_bank(tmp_path / "bank.json", [_fake(f, n) for f in FAMILIES for n in range(2)], {})
    r = c.post("/api/games/replay/round", json={"seen": ["spring-0", "sos-0"]}).json()
    assert r["source"] == "real" and r["total"] == 10 and r["unseen"] == 8
    ids = {x["id"] for x in r["scenarios"]}
    assert len(ids) == 5 and not ids & {"spring-0", "sos-0"}
    assert c.post("/api/games/replay/round", json={"seen": ["x"] * 3001}).status_code == 422


def test_pha_b_khong_co_range_khong_treo():
    """Lỗi 05/12/2026: đoạn pha B có range_id thiếu (NaN, NaN != NaN) làm vòng lặp tìm pha B không tiến."""
    from types import SimpleNamespace

    from wyckoff.replay_bank import _phase_b_candidates

    n = 40
    series = pd.DataFrame({"phase": ["A"] * 5 + ["B"] * 30 + ["C"] * 5, "range_id": [float("nan")] * n})
    result = SimpleNamespace(phases=SimpleNamespace(series=series), events=[], distribution=[], ranges=[])
    assert list(_phase_b_candidates(result)) == []


def test_loi_giai_thich_khong_co_dau_tru_kep():
    from wyckoff.replay_bank import _outcome_text

    assert "giảm 8,5%" in _outcome_text("sos", -8.5) and "-8,5" not in _outcome_text("sos", -8.5)
    assert "tăng 6,2%" in _outcome_text("utad", 6.2) and "thất bại" in _outcome_text("utad", 6.2)
    assert "giảm 12,0%" in _outcome_text("phase-b", -12)
