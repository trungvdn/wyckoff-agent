"""Thử nắm giữ (wyckoff/holding_test.py, docs/holding-test.md)."""
from __future__ import annotations

import statistics

import numpy as np
import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff.holding_test import HORIZONS, LOSSES, MIN_ENTRIES, holding_view

COST = {"fee_pct": 0.15, "sell_tax_pct": 0.1, "liquidity_pct": 10.0}
M = 100_000_000


def bars(close, volume=1_000_000.0, start="2020-01-01") -> pd.DataFrame:
    c = np.asarray(close, dtype=float)
    return pd.DataFrame({"open": c, "high": c, "low": c, "close": c, "volume": volume}, index=pd.bdate_range(start, periods=len(c)))


def walk(n: int, seed: int, start: float = 20.0) -> np.ndarray:
    return start * np.exp(np.cumsum(np.random.default_rng(seed).normal(0.0002, 0.02, n)))


def view(df, index=None, sessions=20, **kw):
    return holding_view("AAA", df, index, sessions, **{"exchange": "HOSE", **COST, **kw})


def after_cost(buy: float, sell: float) -> float:
    """Tính như ngoài đời: bỏ M đồng gồm cả phí mua, bán ra trừ phí và thuế; % so với tiền bỏ ra."""
    shares = M / (buy * (1 + COST["fee_pct"] / 100))
    return (shares * sell * (1 - (COST["fee_pct"] + COST["sell_tax_pct"]) / 100) / M - 1) * 100


@pytest.mark.parametrize("n", [20, 120])
def test_khop_ban_tinh_bang_vong_lap(n):
    c, i = walk(700, 1).tolist(), walk(700, 2, 1000).tolist()
    d = view(bars(c), bars(i), n)["data"]
    m = len(c) - n
    ret = [after_cost(c[k], c[k + n]) for k in range(m)]
    low = [after_cost(c[k], min(c[k:k + n + 1])) for k in range(m)]
    vs = [after_cost(i[k], i[k + n]) for k in range(m)]
    assert d["ret"] == pytest.approx(ret, abs=6e-5) and d["low"] == pytest.approx(low, abs=6e-5) and d["vs"] == pytest.approx(vs, abs=6e-5)
    assert all(c[k + d["low_at"][k]] == min(c[k:k + n + 1]) for k in range(m))
    s = next(h["stats"] for h in view(bars(c), bars(i), n)["horizons"] if h["sessions"] == n)
    assert s["entries"] == m and s["win_pct"] == pytest.approx(sum(r > 0 for r in ret) / m * 100, abs=0.006)
    assert s["median"] == pytest.approx(statistics.median(ret), abs=0.006) and s["low_median"] == pytest.approx(statistics.median(low), abs=0.006)
    assert s["beat_pct"] == pytest.approx(sum(a > b for a, b in zip(ret, vs)) / m * 100, abs=0.006)
    for t in d["tolerance"]:
        hit = [k for k in range(m) if low[k] <= -t["loss"]]
        assert t["hits"] == len(hit) and t["hit_pct"] == pytest.approx(len(hit) / m * 100, abs=0.006)
        if hit:
            assert t["recovered_pct"] == pytest.approx(sum(ret[k] > 0 for k in hit) / len(hit) * 100, abs=0.006)
            assert t["deeper_pct"] == pytest.approx(sum(ret[k] <= -t["loss"] for k in hit) / len(hit) * 100, abs=0.006)
        else:
            assert t["recovered_pct"] is None and t["deeper_pct"] is None
    assert [t["loss"] for t in d["tolerance"]] == list(LOSSES)


def test_gia_dung_yen_thi_lo_dung_bang_phi_thue():
    d = view(bars([10.0] * 400))["data"]
    assert set(d["ret"]) == set(d["low"]) == {-0.3994} and set(d["low_at"]) == {0}


def test_lan_mua_chon_san_va_vung_ve():
    v = view(bars(walk(600, 3)), sessions=120)
    d, s = v["data"], next(h["stats"] for h in v["horizons"] if h["sessions"] == 120)
    assert d["ret"][d["picks"]["worst"]] == min(d["ret"]) and d["ret"][d["picks"]["best"]] == max(d["ret"])
    assert d["ret"][d["picks"]["middle"]] == pytest.approx(s["median"], abs=0.5)
    first, last = d["band"][0], d["band"][-1]
    assert first == [0, -0.4, -0.4] and last == [120, s["p10"], s["p90"]]
    assert d["windows"] == 5 and len(d["days"]) == len(d["close"]) == 600 and len(d["ret"]) == 480


def test_chua_du_du_lieu():
    v = view(bars(walk(MIN_ENTRIES + 60, 4)), sessions=120)
    assert not v["available"] and v["data"] is None and v["history"] == MIN_ENTRIES + 60
    assert [h["stats"] is not None for h in v["horizons"]] == [True, True, False, False, False]
    assert not view(bars(walk(MIN_ENTRIES + 19, 4)))["available"] and view(bars(walk(MIN_ENTRIES + 20, 4)))["available"]
    empty = view(bars([]))
    assert empty["as_of"] is None and not empty["available"]


def test_them_phien_moi_khong_doi_lan_mua_cu():
    c = walk(600, 5)
    a, b = view(bars(c[:550]))["data"], view(bars(c))["data"]
    assert b["ret"][:len(a["ret"])] == a["ret"] and b["low"][:len(a["low"])] == a["low"]


def test_vn_index_thieu_phien_va_bat_dau_muon():
    df, ix = bars(walk(500, 6)), bars(walk(500, 7, 1000))
    d = view(df, ix.drop(ix.index[300]))["data"]
    assert len(d["days"]) == 500 and d["index"][300] == d["index"][299]          # giữ phiên của cổ phiếu, lấy chỉ số gần nhất trước đó
    late = view(df, ix.iloc[100:])["data"]
    assert late["days"][0] == ix.index[100].strftime("%Y-%m-%d") and len(late["ret"]) == 380
    none = view(df, None)
    assert none["data"]["vs"] is None and none["data"]["index"] is None and none["horizons"][0]["stats"]["beat_pct"] is None


def test_luc_muon_ban():
    c = [100.0] * 200
    for _ in range(4):
        c.append(c[-1] * 0.93)                      # bốn phiên sàn liền
    c += [c[-1]] * 200
    e = view(bars(c, volume=500_000.0))["data"]["exit"]
    days = view(bars(c))["data"]["days"]
    assert e["limit"] == {"pct": 6.5, "sessions": 4, "day": days[203], "change_pct": -25.19}
    assert e["settle"]["change_pct"] == -13.51 and e["settle"]["day"] == days[199]
    assert e["traded_vnd"] == round(c[-1] * 1000 * 500_000) and e["per_session_vnd"] == e["traded_vnd"] // 10
    upcom = view(bars(c), exchange="UPCOM")["data"]["exit"]["limit"]
    assert upcom["sessions"] == 0 and upcom["day"] is None and upcom["change_pct"] is None      # -7% chưa hết biên độ 15%


def test_bien_do_theo_san_cua_tung_phien():
    """Mã chuyển HNX sang HOSE: -7% ở thời HNX (biên độ 10%) chưa hết biên độ, sau khi chuyển thì có."""
    c = [100.0] * 200
    for _ in range(3):
        c.append(c[-1] * 0.93)
    c += [c[-1]] * 100
    c += [c[-1] * 0.93] * 100
    days = view(bars(c))["data"]["days"]
    on = lambda moved: lambda d: "HNX" if d < moved else "HOSE"   # noqa: E731
    got = view(bars(c), exchange_on=on(days[250]))["data"]["exit"]["limit"]
    assert (got["pct"], got["sessions"], got["day"]) == (6.5, 1, days[303])
    none = view(bars(c), exchange_on=on("2100-01-01"))["data"]["exit"]["limit"]
    assert (none["pct"], none["sessions"], none["day"]) == (9.3, 0, None)


def test_thoi_gian_giu_la_thi_bao_loi():
    with pytest.raises(ValueError):
        view(bars(walk(400, 8)), sessions=33)


@pytest.fixture
def site(tmp_path, db_url):
    cache = tmp_path / "gia"
    cache.mkdir()
    for s, seed, n in (("AAA", 1, 700), ("BBB", 2, 100), ("VNINDEX", 3, 700)):
        bars(walk(n, seed)).rename_axis("date").to_csv(cache / f"{s}_1D.csv")
    return lambda **kw: make(tmp_path, db_url, cache_dir=str(cache), **kw)


def test_route(site):
    c, mailer = site(analysis_demo_only=False)
    url = "/api/stocks/AAA/holding"
    assert c.get(url).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")                                    # bản miễn phí xem được
    d = c.get(url, params={"sessions": 60}).json()
    assert d["symbol"] == "AAA" and d["sessions"] == 60 and d["available"] and d["cost"] == {"fee_pct": 0.15, "sell_tax_pct": 0.1}
    assert [h["sessions"] for h in d["horizons"]] == list(HORIZONS)
    assert c.get(url).json()["sessions"] == 120
    assert not c.get("/api/stocks/BBB/holding").json()["available"]
    assert c.get(url, params={"sessions": 33}).status_code == 422
    assert c.get("/api/stocks/CCC/holding").status_code == c.get("/api/stocks/VNINDEX/holding").status_code == 404
    assert c.get("/api/stocks/DEMO/holding", params={"sessions": 20}).status_code == 200


def test_chi_mo_demo_va_choi_thu(site):
    c, mailer = site(trial_enabled=True, analysis_demo_only=True)
    assert c.post("/api/trial/start", json={"name": "Lan", "confirm": True}).status_code == 200
    r = c.get("/api/stocks/AAA/holding")
    assert r.status_code == 401 and r.json()["code"] == "trial_limited"
    c.cookies.clear()
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/stocks/AAA/holding")
    assert r.status_code == 403 and r.json()["code"] == "demo_only"
