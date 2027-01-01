"""Số liệu toàn thị trường của trang VN-Index (wyckoff/market_breadth.py) và phần nối nến DNSE (service.extend_index).
Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd
import pytest

from wyckoff.market_breadth import (SECTORS_PATH, Sector, breadth_view, day_state, distribution_days, drop_partial, load_panel, load_sectors,
                                    price_state, read_rows)
from wyckoff.service import extend_index


def _frames(n: int = 260):
    idx = pd.bdate_range("2025-01-01", periods=n)
    rng = np.random.default_rng(3)
    cols = {"AAA": 10.0, "BBB": 20.0, "CCC": 50.0, "DDD": 30.0}
    close = pd.DataFrame({s: p * np.cumprod(1 + rng.normal(0, 0.01, n)) for s, p in cols.items()}, index=idx).round(2)
    # Phiên cuối: AAA tăng trần, BBB đứng giá, CCC giảm, DDD (UPCOM) tăng
    close.iloc[-1] = [round(close["AAA"].iloc[-2] * 1.069, 2), close["BBB"].iloc[-2],
                      round(close["CCC"].iloc[-2] * 0.98, 2), round(close["DDD"].iloc[-2] * 1.01, 2)]
    volume = pd.DataFrame(1_000_000.0, index=idx, columns=close.columns)
    index = pd.DataFrame({"close": np.linspace(1000, 1100, n), "volume": 5e8}, index=idx)
    return close, volume, index


def test_price_state_uses_band():
    assert price_state(10.7, 10.0, "HOSE") == "ceiling"
    assert price_state(9.3, 10.0, "HOSE") == "floor"
    assert price_state(10.1, 10.0, "HOSE") == "up"
    assert price_state(10.0, 10.0, "HNX") == "unchanged"
    assert price_state(9.9, 10.0, None) == "down"


def test_day_state_tinh_nguoc_tu_phan_tram():
    """Chỉ có giá và % làm tròn vẫn ra đúng trần, sàn; gần sàn chưa phải sàn."""
    assert [day_state(*x, "HOSE") for x in ((8.0, -6.98), (54.9, -6.95), (17.05, 6.9), (55.0, -6.78), (21.5, -1.83), (22.3, 0.0))] \
        == ["floor", "floor", "ceiling", "down", "down", "unchanged"]
    assert day_state(9.0, -10.0, "HNX") == "floor" and day_state(9.3, -7.0, "HNX") == "down" and day_state(8.0, -6.98, None) == "down"
    assert day_state(None, -1.0, "HOSE") is None and day_state(8.0, None, "HOSE") is None


def test_breadth_view_counts_and_contribution():
    close, volume, index = _frames()
    ex = {"AAA": "HOSE", "BBB": "HOSE", "CCC": "HOSE", "DDD": "UPCOM"}
    shares = {"AAA": 1_000_000, "BBB": 2_000_000, "CCC": 500_000, "DDD": None}
    sectors = (Sector("bank", "Ngân hàng", ("AAA", "BBB")),)
    v = breadth_view(close, volume, ex, {}, shares, ["AAA"], index, sectors)
    assert v["session_day"] == f"{close.index[-1]:%Y-%m-%d}"
    hose = v["scopes"]["HOSE"]
    assert (hose["ceiling"], hose["unchanged"], hose["down"], hose["total"]) == (1, 1, 1, 3)
    assert v["scopes"]["UPCOM"]["up"] == 1 and v["scopes"]["VN30"]["total"] == 1
    # Đóng góp chỉ tính HOSE có số cổ phiếu; tổng = VNI_ref × Δvốn hóa / vốn hóa tham chiếu
    s = {x["s"]: x for x in v["stocks"]}
    assert s["DDD"]["ctb"] is None
    ref_idx = float(index["close"].iloc[-2])
    base = sum(shares[k] * s[k]["r"] for k in ("AAA", "BBB", "CCC"))
    expect = ref_idx * shares["AAA"] * (s["AAA"]["c"] - s["AAA"]["r"]) / base
    assert s["AAA"]["ctb"] == pytest.approx(expect, abs=1e-3)
    assert v["contribution"]["gainers"] == ["AAA"] and v["contribution"]["losers"] == ["CCC"]
    # Giá trị giao dịch là số nguyên đồng
    assert all(isinstance(x["val"], int) for x in v["stocks"])
    # Ngành: mã chưa phân ngành vào "Khác"
    ids = {r["id"] for r in v["sectors"]}
    assert ids == {"bank", "other"}
    assert len(v["history"]) == 60 and v["health"]["above_ma"]["200"]["n"] == 3
    assert v["brief"] and v["brief"]["title"] and all("text" in b for b in v["brief"]["items"])
    # Thêm cho trang VN-Index V3: đường giá nhỏ, khối lượng tương đối, GTGD lịch sử, sức mạnh tương đối của ngành
    assert len(s["AAA"]["k"]) == 20 and s["AAA"]["k"][-1] == s["AAA"]["c"]
    assert all(isinstance(r["value"], int) for r in v["history"])
    last = v["history"][-1]
    # GTGD so TB20 của phiên cuối khớp với health.value_ratio (cùng công thức); tỷ lệ mã tăng là %
    assert last["value_ratio"] == v["health"]["value_ratio"]
    n = last["up"] + last["down"] + last["unchanged"]
    assert last["up_pct"] == round(last["up"] / n * 100, 1)
    bank = next(r for r in v["sectors"] if r["id"] == "bank")
    assert bank["rs"]["1d"] == pytest.approx(bank["change"]["1d"] - v["index_change"]["1d"], abs=0.02)


def test_hieu_suat_cung_ky_cua_ma_nganh_chi_so():
    """P1-9: 1, 20, 60 phiên của mã, ngành, VN-Index cùng ngày đầu, ngày cuối và cùng công thức."""
    close, volume, index = _frames()
    ex = {"AAA": "HOSE", "BBB": "HOSE", "CCC": "HOSE", "DDD": "UPCOM"}
    shares = {"AAA": 1_000_000, "BBB": 2_000_000, "CCC": 500_000, "DDD": None}
    v = breadth_view(close, volume, ex, {}, shares, [], index, (Sector("bank", "Ngân hàng", ("AAA", "BBB")),))
    w = v["perf"]["windows"]
    assert w["20"] == {"sessions": 20, "from": f"{close.index[-21]:%Y-%m-%d}"} and v["perf"]["to"] == v["session_day"]
    aaa = next(x for x in v["stocks"] if x["s"] == "AAA")
    for k, n in (("1", 1), ("20", 20), ("60", 60)):
        assert aaa["pf"][k] == pytest.approx((close["AAA"].iloc[-1] / close["AAA"].iloc[-1 - n] - 1) * 100, abs=0.01)
        assert v["perf"]["index"][k] == pytest.approx((index["close"].iloc[-1] / index["close"].iloc[-1 - n] - 1) * 100, abs=0.01)
    bank = next(r for r in v["sectors"] if r["id"] == "bank")
    base = 1_000_000 * close["AAA"].iloc[-21] + 2_000_000 * close["BBB"].iloc[-21]
    cur = 1_000_000 * close["AAA"].iloc[-1] + 2_000_000 * close["BBB"].iloc[-1]
    assert bank["perf"]["20"] == pytest.approx((cur / base - 1) * 100, abs=0.01)
    # Cửa sổ 1 phiên trùng số đổi giá của ngày
    assert aaa["pf"]["1"] == aaa["p"]


def test_breadth_view_empty():
    v = breadth_view(pd.DataFrame(), pd.DataFrame(), {}, {}, {}, [], None)
    assert v["session_day"] is None and v["stocks"] == []


def test_distribution_days_rule():
    idx = pd.bdate_range("2026-01-01", periods=30)
    close = pd.Series(100.0, index=idx)
    vol = pd.Series(100.0, index=idx)
    close.iloc[-3], vol.iloc[-3] = 99.7, 150.0     # -0,3% và khối lượng tăng: phiên phân phối
    close.iloc[-2], vol.iloc[-2] = 99.6, 100.0     # giảm ít, khối lượng giảm: không tính
    out = distribution_days(pd.DataFrame({"close": close, "volume": vol}))
    assert out == [f"{idx[-3]:%Y-%m-%d}"]


def test_load_panel_reads_tail(tmp_path):
    rows = ["date,open,high,low,close,volume"] + [f"2026-01-{d:02d},1,1,1,{d},{d * 100}" for d in range(1, 21)]
    (tmp_path / "AAA_1D.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")
    assert read_rows(tmp_path / "AAA_1D.csv", 3)[-1] == (date(2026, 1, 20), 20.0, 2000.0)
    close, volume = load_panel(tmp_path, ["AAA", "ZZZ"])
    assert list(close.columns) == ["AAA"] and close["AAA"].iloc[-1] == 20.0 and volume["AAA"].iloc[-1] == 2000.0


def test_sector_file_has_no_duplicates():
    sectors = load_sectors(SECTORS_PATH)
    assert sectors
    syms = [s for sec in sectors for s in sec.symbols]
    assert len(syms) == len(set(syms))


def test_extend_index_appends_and_scales_volume():
    idx = pd.DataFrame({"open": 1.0, "high": 1.0, "low": 1.0, "close": [10.0] * 6, "volume": [920.0] * 6},
                       index=pd.bdate_range("2026-12-01", periods=6))
    rows = [{"day": d.date(), "open": 1.0, "high": 1.0, "low": 1.0, "close": 10.0, "volume": 1000} for d in idx.index]
    rows.append({"day": date(2026, 12, 9), "open": 11.0, "high": 12.0, "low": 10.0, "close": 11.5, "volume": 2000})
    out, added = extend_index(idx, rows)
    assert added == ["2026-12-09"]
    assert out["close"].iloc[-1] == 11.5 and out["volume"].iloc[-1] == pytest.approx(1840)
    same, none = extend_index(idx, rows[:-1])
    assert none == [] and len(same) == 6


def test_day_ohlc_merges_rest_and_stream():
    from datetime import date as _date, datetime, timezone
    from types import SimpleNamespace

    from wyckoff.market_indices import _day_ohlc
    from wyckoff.paper.matching import MinuteBar

    day = _date(2026, 12, 18)
    bars = [MinuteBar(datetime(2026, 12, 18, 2, m, tzinfo=timezone.utc), 1650.0 + m, 1652.0 + m, 1649.0, 1651.0, 10)
            for m in range(3)]
    # Chỉ có luồng realtime: mở cửa là nến phút đầu, cao thấp lấy rộng nhất của nến phút và ảnh chụp
    got = _day_ohlc(None, day, SimpleNamespace(high=1660.0, low=1648.5), bars)
    assert got == {"open": 1650.0, "high": 1660.0, "low": 1648.5}
    # Chưa có số nào của phiên: không lấy số phiên khác
    assert _day_ohlc(None, day) is None


def test_partial_last_session_is_dropped():
    """Đồng bộ giá đang chạy: phiên mới có dưới 80% số mã thì vẫn dùng phiên trước, đủ mã thì chuyển sang phiên mới."""
    days = pd.bdate_range("2026-12-21", periods=3)
    close = pd.DataFrame({f"S{i:02d}": [10.0, 11.0, 12.0] for i in range(10)}, index=days)
    part = close.copy()
    part.iloc[-1, 7:] = float("nan")
    assert drop_partial(part, part)[0].index[-1] == days[1]
    part.iloc[-1, 7] = 12.0
    assert drop_partial(part, part)[0].index[-1] == days[2]
