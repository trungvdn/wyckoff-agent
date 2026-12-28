"""Cấu trúc phía sau VN-Index (wyckoff/market_structure.py): trung vị, bỏ mã lớn nhất, đóng góp, ngành, đợt giảm.
Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from wyckoff.market_breadth import Sector
from wyckoff.market_structure import LOOKBACK, PATH_POINTS, TRAIL, drawdowns, structure_view

SHARES = {"BIG": 10_000_000, "AAA": 1_000_000, "BBB": 2_000_000, "CCC": 500_000, "HNX1": 1_000_000}
EX = {"BIG": "HOSE", "AAA": "HOSE", "BBB": "HOSE", "CCC": "HOSE", "HNX1": "HNX"}
SECTORS = (Sector("bank", "Ngân hàng", ("AAA", "BBB")), Sector("prop", "Bất động sản", ("BIG",)))


def _frames(n: int = 280):
    idx = pd.bdate_range("2025-11-03", periods=n)
    rng = np.random.default_rng(7)
    drift = {"BIG": 0.002, "AAA": -0.002, "BBB": -0.001, "CCC": -0.003, "HNX1": 0.001}
    close = pd.DataFrame({s: 20 * np.cumprod(1 + rng.normal(d, 0.01, n)) for s, d in drift.items()}, index=idx).round(2)
    # Chỉ số dựng đúng bằng vốn hóa HOSE nên tổng đóng góp ước tính phải khớp thay đổi thật
    hose = [s for s in EX if EX[s] == "HOSE"]
    cap = (close[hose] * pd.Series(SHARES)[hose]).sum(axis=1)
    index = pd.DataFrame({"close": 1000 * cap / cap.iloc[0], "volume": 1.0}, index=idx)
    return close, index


def test_trung_vi_va_bo_ma_lon_nhat_khop_tinh_tay():
    close, index = _frames()
    v = structure_view(close, SHARES, EX, index, SECTORS)
    assert v["session_day"] == f"{close.index[-1]:%Y-%m-%d}"
    assert v["largest"]["s"] == "BIG"
    ids = [w["id"] for w in v["windows"]]
    assert ids[0] == "ytd" and "year" in ids
    for w in v["windows"]:
        a, z = close.loc[w["from"]], close.iloc[-1]
        chg = (z / a - 1) * 100
        hose = chg[["BIG", "AAA", "BBB", "CCC"]]              # HNX không vào trung vị
        assert w["n"] == 4 and w["median"][-1] == pytest.approx(hose.median(), abs=0.01)
        rest = ["AAA", "BBB", "CCC"]
        cap = a[rest] * pd.Series(SHARES)[rest]
        assert w["without_largest"][-1] == pytest.approx((chg[rest] * cap).sum() / cap.sum(), abs=0.01)
        assert w["index"][0] == w["median"][0] == w["without_largest"][0] == 0
        assert len(w["t"]) == len(w["index"]) == len(w["median"]) == len(w["without_largest"])
        assert w["estimated"] == pytest.approx(w["actual"], abs=0.2)
        assert w["down_pct"] == pytest.approx((hose < 0).mean() * 100, abs=0.1)
        assert all(x["points"] > 0 for x in w["up"]) and all(x["points"] < 0 for x in w["down"])
        for x in w["up"] + w["down"]:                         # đường giá nhỏ: từ phiên gốc tới phiên cuối
            assert x["path"][0] == 0 and x["path"][-1] == x["pct"]
            assert len(x["path"]) == min(len(w["t"]), PATH_POINTS)
    ytd = v["windows"][0]
    assert ytd["from"] == "2025-12-31"


def test_phan_bo_theo_ky():
    close, index = _frames()
    close.loc[close.index[-1], "BBB"] = close["BBB"].iloc[-2]           # đứng giá
    d = structure_view(close, SHARES, EX, index, SECTORS)["distribution"]
    assert set(d) == {"1", "20", "60"}
    assert d["1"]["unchanged"] == 1
    for x in d.values():
        assert x["up"] + x["down"] + x["unchanged"] == x["n"] == 4


def test_nganh_so_voi_chi_so():
    close, index = _frames()
    rows = {r["id"]: r for r in structure_view(close, SHARES, EX, index, SECTORS)["rotation"]}
    prop = rows["prop"]
    ic = index["close"]
    for key, n in (("long", 60), ("short", 20)):
        expect = (close["BIG"].iloc[-1] / close["BIG"].iloc[-1 - n] - ic.iloc[-1] / ic.iloc[-1 - n]) * 100
        assert prop[key] == pytest.approx(expect, abs=0.01)
    assert len(prop["trail"]) == len(TRAIL) and prop["trail"][-1] == [prop["long"], prop["short"]]


def test_khong_dung_du_lieu_sau_phien_cuoi():
    """Cắt dữ liệu tới một phiên cho cùng kết quả với chỉ số còn phiên sau đó: phiên cuối theo giá cổ phiếu."""
    close, index = _frames()
    cut = close.iloc[:-10]
    assert structure_view(cut, SHARES, EX, index, SECTORS) == structure_view(cut, SHARES, EX, index.iloc[:-10], SECTORS)


def test_dot_giam_tu_dinh_den_khi_vuot_lai():
    c = [100, 95, 88, 92, 100, 104, 99, 104, 110, 90, 80, 85]
    s = pd.Series(c, index=pd.bdate_range("2026-01-05", periods=len(c)), dtype=float)
    d = drawdowns(s)
    assert [(x["value"], x["depth_pct"], x["to_low"], x["to_recover"]) for x in d] == [(100, -12.0, 2, 2), (110, -27.27, 2, None)]
    assert d[0]["path"][0] == 0 and d[0]["path"][-1] == 0 and d[0]["current_pct"] is None
    assert d[1]["recovered"] is None and d[1]["sessions"] == 3 and d[1]["current_pct"] == pytest.approx(-22.73)
    assert drawdowns(s.iloc[:1]) == [] and drawdowns(pd.Series(dtype=float)) == []


def test_day_vua_lap_thi_bo_moc_qua_ngan():
    close, index = _frames()
    index.iloc[-1, 0] = index["close"].min() * 0.9
    ids = [w["id"] for w in structure_view(close, SHARES, EX, index, SECTORS)["windows"]]
    assert "trough" not in ids


def test_thieu_du_lieu():
    close, index = _frames(40)
    assert structure_view(pd.DataFrame(), SHARES, EX, index)["session_day"] is None
    assert structure_view(close, SHARES, EX, None)["windows"] == []
    v = structure_view(close, {}, EX, index, SECTORS)                   # chưa có số cổ phiếu lưu hành
    assert v["largest"] is None and v["windows"] == [] and v["rotation"] == []
    short = structure_view(close, SHARES, EX, index, SECTORS)
    assert len(close) < LOOKBACK and "year" not in [w["id"] for w in short["windows"]] and "60" not in short["distribution"]


def test_route_doc_cache_va_dem(pg_env, tmp_path):
    """`/api/market/structure` đọc nến trong cache_dir, không gọi mạng; file nến đổi thì tính lại."""
    import os

    from fastapi.testclient import TestClient

    from wyckoff.data.cache import cache_path
    from wyckoff.web.app import Settings, create_app

    _, index = _frames()
    path = cache_path(tmp_path, "VNINDEX")

    def write(symbol: str, closes: pd.Series) -> None:
        pd.DataFrame({"date": closes.index, "open": closes, "high": closes, "low": closes, "close": closes, "volume": 1000.0}).to_csv(
            cache_path(tmp_path, symbol), index=False)

    write("VNINDEX", index["close"])
    write("HPG", 20 * index["close"] / 1000)
    c = TestClient(create_app(Settings(no_llm=True, cache_dir=str(tmp_path), out_dir=str(tmp_path / "out"))))
    r = c.get("/api/market/structure")
    assert r.status_code == 200 and r.json()["session_day"] == f"{index.index[-1]:%Y-%m-%d}"
    write("VNINDEX", index["close"].iloc[:-1])
    os.utime(path, (1, 1))
    assert c.get("/api/market/structure").json()["session_day"] == f"{index.index[-2]:%Y-%m-%d}"
