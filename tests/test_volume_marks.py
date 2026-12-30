"""Ký hiệu trên cột khối lượng (wyckoff/volume_marks.py): năm loại, thứ tự ưu tiên, nến khóa trần, không look-ahead, không đổi engine."""
from __future__ import annotations

from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff.indicators.core import add_indicators
from wyckoff.scanner import _ENGINE_FILES
from wyckoff.volume_marks import KINDS, build_volume_marks, classify
from wyckoff.web.store import volume_marks_view

Bar = tuple[float, float, float, float, float]


def frame(bars: list[Bar]) -> pd.DataFrame:
    return add_indicators(pd.DataFrame(bars, columns=["open", "high", "low", "close", "volume"], index=pd.bdate_range("2024-01-01", periods=len(bars), name="date"), dtype=float))


def drift(step: float, n: int = 40, start: float = 50.0) -> list[Bar]:
    """Biên độ 1, khối lượng 1 triệu; `step` là mức đổi giá mỗi nến."""
    return [(start + step * (k - 1), start + step * k + 0.5, start + step * k - 0.5, start + step * k, 1_000_000) for k in range(n)]


def last(step: float, o: float, h: float, lo: float, c: float, v: float = 2_000_000) -> str:
    """Loại của nến cuối; giá ghi theo chênh lệch với đóng cửa nến trước."""
    before = drift(step)
    p = before[-1][3]
    return classify(frame([*before, (p + o, p + h, p + lo, p + c, v)])).iloc[-1]


@pytest.mark.parametrize("kind,args", [
    ("surge", (0.0, 0.0, 1.6, -0.1, 1.5)),
    ("selloff", (0.0, 0.0, 0.1, -1.6, -1.5)),
    ("buying_climax", (0.3, 0.8, 1.0, -0.6, -0.5)),
    ("selling_climax", (-0.3, -0.8, 0.6, -1.0, 0.4)),
    ("effort", (0.0, 0.0, 0.2, -0.2, 0.1)),
])
def test_nam_loai_va_can_khoi_luong_lon(kind: str, args: tuple[float, ...]) -> None:
    assert last(*args) == kind
    assert last(*args, v=1_400_000) == ""


def test_cung_nen_khong_co_dot_gia_truoc_thi_khong_la_cao_trao() -> None:
    assert last(0.0, 0.8, 1.0, -0.6, -0.5) == ""                 # quay đầu nhưng trước đó giá đi ngang
    assert last(0.3, -0.2, -0.1, -1.6, -1.5) == "selloff"        # giảm mạnh, không chạm vùng đỉnh
    assert last(-0.3, 0.0, 1.6, -0.6, 1.5) == "selling_climax"   # bật mạnh ở vùng đáy: ghi cao trào bán, không ghi đột biến


def test_khoa_tran_san_theo_chieu_gia() -> None:
    """Cao bằng thấp: khoảng trống giá vẫn là mức đi lớn nên không phải "giá ít đi"."""
    assert last(0.0, 2.0, 2.0, 2.0, 2.0) == "surge"
    assert last(0.0, -2.0, -2.0, -2.0, -2.0) == "selloff"


def market(n: int = 400, seed: int = 3) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    c = 40 * np.exp(np.cumsum(rng.normal(0, 0.02, n)))
    o = np.r_[c[0], c[:-1]] * (1 + rng.normal(0, 0.004, n))
    h, lo = np.maximum(o, c) * (1 + rng.uniform(0, 0.012, n)), np.minimum(o, c) * (1 - rng.uniform(0, 0.012, n))
    return pd.DataFrame({"open": o, "high": h, "low": lo, "close": c, "volume": rng.lognormal(14, 0.6, n)}, index=pd.bdate_range("2022-01-03", periods=n, name="date"))


def test_khong_look_ahead() -> None:
    raw = market()
    full = classify(add_indicators(raw))
    assert set(full) - {""} == set(KINDS)
    for cut in (60, 150, 233, 399):
        pd.testing.assert_series_equal(classify(add_indicators(raw.iloc[:cut])), full.iloc[:cut])


def test_view_theo_khung_va_khong_co_nen_thieu_du_lieu() -> None:
    df = add_indicators(market())
    day, week = build_volume_marks(df), build_volume_marks(df, "1W")
    assert set(day["kinds"]) == set(KINDS) and [m["i"] for m in day["marks"]] == sorted({m["i"] for m in day["marks"]})
    assert min(m["i"] for m in day["marks"]) >= 20 and all("nan" not in m["facts"] for m in day["marks"])
    assert "20 phiên trước" in day["marks"][0]["facts"] and "20 tuần trước" in week["marks"][0]["facts"]
    assert "gần đáy tuần" in week["kinds"]["selloff"]["text"] and not any("{" in k["text"] for k in day["kinds"].values())
    assert build_volume_marks(add_indicators(market(5)))["marks"] == []


def test_api_co_ky_hieu(tmp_path, db_url) -> None:  # noqa: ANN001
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    new_user(c, mailer, "lan@vidu.vn")
    d = c.get("/api/analysis/DEMO").json()
    v = d["volume_marks"]
    assert v["marks"] and all(0 <= m["i"] < len(d["bars"]) and m["kind"] in v["kinds"] for m in v["marks"])


def test_khong_doi_engine_id_va_loi_khong_lam_hong_phan_tich() -> None:
    assert "volume_marks.py" not in _ENGINE_FILES
    assert volume_marks_view(SimpleNamespace(df=pd.DataFrame()), "AAA", "1D") is None
