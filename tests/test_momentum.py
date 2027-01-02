"""RSI, MACD để đối chiếu ở trang Phương pháp Wyckoff (wyckoff/momentum.py, #112). Không gọi mạng."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff.momentum import build_momentum, macd_pct, macd_text, rsi_text
from wyckoff.scanner import _ENGINE_FILES
from wyckoff.web.store import momentum_view


def walk(n: int = 320, seed: int = 5) -> pd.Series:
    return pd.Series(20 * np.exp(np.cumsum(np.random.default_rng(seed).normal(0, 0.02, n))))


def test_khong_look_ahead():
    close = walk()
    full = build_momentum(close)
    for t in (30, 90, 200, 319):
        cut = build_momentum(close.iloc[:t + 1])
        for k in ("rsi", "macd", "signal", "hist"):
            assert cut[k] == full[k][:t + 1]


def test_dung_cong_thuc():
    close = walk()
    ema = lambda s, n: s.ewm(span=n, adjust=False).mean()  # noqa: E731
    want = (ema(close, 12) - ema(close, 26)) / ema(close, 26) * 100
    macd, _ = macd_pct(close)
    assert macd.iloc[:25].isna().all() and macd.iloc[-1] == pytest.approx(want.iloc[-1])
    # Wilder: trung bình cộng 14 phiên đầu rồi làm mượt; từ phiên thứ 250 hai cách khởi đầu cho cùng kết quả
    d = np.diff(close)
    gain, loss = np.clip(d, 0, None), np.clip(-d, 0, None)
    a, b = gain[:14].mean(), loss[:14].mean()
    for g, x in zip(gain[14:], loss[14:]):
        a, b = (a * 13 + g) / 14, (b * 13 + x) / 14
    assert build_momentum(close)["rsi"][-1] == pytest.approx(100 - 100 / (1 + a / b), abs=0.02)


def test_macd_khong_phu_thuoc_muc_gia():
    close = walk()
    assert build_momentum(close)["macd"] == build_momentum(close * 10)["macd"]


def test_cau_rsi():
    s = lambda *x: pd.Series([np.nan, *x], dtype=float)  # noqa: E731
    assert rsi_text(s(45, 29, 28.6), "phiên").startswith("Dưới 30 trong 2 phiên liên tiếp.")
    assert rsi_text(s(29, 71), "tuần").startswith("Trên 70 trong 1 tuần liên tiếp.")
    assert rsi_text(s(29.98), "phiên").startswith("Dưới mốc 50 nhưng chưa xuống dưới 30")      # hiện 30,0
    assert rsi_text(s(50.02), "phiên").startswith("Ở mốc 50")
    assert rsi_text(s(61.9), "phiên").startswith("Trên mốc 50 nhưng chưa vượt 70")
    assert rsi_text(s(), "phiên") == "Chưa đủ 15 phiên để tính."


def test_cau_macd():
    t = lambda m, g: macd_text(pd.Series(m, dtype=float), pd.Series(g, dtype=float), "phiên")  # noqa: E731
    assert t([1, -1, -3], [0, 0, -1]) == "Dưới mốc 0, dưới đường tín hiệu 2 phiên. Khoảng cách tới đường tín hiệu đang rộng ra."
    assert t([-1, 2], [0, 1]) == "Trên mốc 0, trên đường tín hiệu 1 phiên."                      # vừa cắt: chưa có khoảng cách để so
    assert t([3, 2], [1, 1]).endswith("đang hẹp lại.")
    assert t([0, 0], [0, 0]) == "Ở mốc 0, trùng đường tín hiệu."
    assert t([np.nan], [np.nan]) == "Chưa đủ 34 phiên để tính."


def test_du_lieu_ngan_va_dung_gia():
    m = build_momentum(pd.Series([10.0] * 10))
    assert m["rsi"] == [None] * 10 and m["hist"] == [None] * 10 and "Chưa đủ" in m["rsi_text"]
    assert build_momentum(pd.Series([10.0] * 60))["macd_text"] == "Ở mốc 0, trùng đường tín hiệu."


def test_khung_tuan_goi_la_tuan():
    m = build_momentum(walk(), "1W")
    assert m["unit"] == "tuần" and "phiên" not in m["rsi_text"] + m["macd_text"]


def test_khong_nam_trong_bo_quy_tac_engine():
    assert not any("momentum" in p for p in _ENGINE_FILES)


def test_loi_khong_lam_hong_phan_tich():
    class Broken:
        df = {}
    assert momentum_view(Broken(), "HPG", "1D") is None


def test_api_co_khoi_dong_luong(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    new_user(c, mailer, "lan@vidu.vn")
    d = c.get("/api/analysis/DEMO").json()
    m = d["momentum"]
    assert m["unit"] == "phiên" and all(len(m[k]) == len(d["bars"]) for k in ("rsi", "macd", "signal", "hist"))
    assert m["rsi"][-1] is not None and m["rsi_text"]
    # Chỉ báo người dùng chọn: cùng số nến, mã sai thì 422
    r = c.get("/api/analysis/DEMO/indicators?ids=ema-10-20,rsi-14").json()
    assert r["count"] == len(d["bars"]) == len(r["series"]["ema-10-20"]["fast"]) and r["last"] == d["bars"][-1]["t"]
    assert r["series"]["rsi-14"]["values"] == m["rsi"]
    assert c.get("/api/analysis/DEMO/indicators?ids=ema-20-10").status_code == 422
    # Không lọt vào điểm hỗ trợ
    assert {f["key"] for f in d["pro"]["factors"]} == {"place", "trend", "volume", "share"}
