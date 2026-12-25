"""Phần mô tả ghép vào dòng quét của trang Lọc cổ phiếu (wyckoff/scan_listing.py)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from wyckoff.fundamentals import Fundamental
from wyckoff.market_breadth import Sector
from wyckoff.scan_listing import describe_rows, price_shape, sector_options
from wyckoff.symbols import SymbolInfo

SECTORS = [Sector("bank", "Ngân hàng", ("AAA",)), Sector("steel", "Thép", ("HPG",))]


def _write(path: Path, closes: np.ndarray) -> pd.DatetimeIndex:
    idx = pd.bdate_range(end="2026-12-24", periods=len(closes), name="date")
    pd.DataFrame({"open": closes, "high": closes + 1, "low": closes - 1, "close": closes, "volume": 1e6}, index=idx).to_csv(path)
    return idx


def test_price_shape_no_lookahead(tmp_path: Path) -> None:
    """Xem lại lượt quét cũ: chỉ dùng nến tới phiên đó, giá về sau không lộ ra."""
    closes = np.concatenate([np.linspace(10, 20, 300), [500.0, 600.0]])
    path = tmp_path / "AAA_1D.csv"
    idx = _write(path, closes)
    old = price_shape(path, idx[299].date().isoformat())
    assert old["high52"] == 21 and old["low52"] == pytest.approx(closes[50] - 1, abs=0.01)     # đúng 250 phiên
    assert len(old["spark"]) == 60 and old["spark"][0] == 0 and old["spark"][-1] == 100
    assert price_shape(path, idx[-1].date().isoformat())["high52"] == 601


def test_price_shape_missing_and_flat(tmp_path: Path) -> None:
    empty = {"low52": None, "high52": None, "spark": []}
    assert price_shape(tmp_path / "XXX_1D.csv", "2026-12-24") == empty
    path = tmp_path / "AAA_1D.csv"
    _write(path, np.full(5, 10.0))
    assert price_shape(path, "2026-12-24")["spark"] == [50] * 5
    assert price_shape(path, "2020-01-01") == empty


def test_describe_rows(tmp_path: Path) -> None:
    _write(tmp_path / "AAA_1D.csv", np.linspace(10, 20, 80))
    rows = [{"symbol": s, "as_of": "2026-12-24", "close": 20.0, "value20": 50.0} for s in ("AAA", "ZZZ")]
    names = {"AAA": SymbolInfo("AAA", "HOSE", "Ngân hàng A", "")}
    funds = {"AAA": Fundamental("AAA", 500_000_000, "", None, "", "")}
    a, z = describe_rows(rows, tmp_path, names, SECTORS, funds)
    assert (a["name"], a["exchange"], a["sector"], a["cap"], a["turnover_pct"]) == ("Ngân hàng A", "HOSE", "bank", 10_000, 0.5)
    assert (z["name"], z["exchange"], z["sector"], z["cap"], z["turnover_pct"], z["spark"]) == (None, None, "other", None, None, [])
    assert "name" not in rows[0]                                             # không sửa dòng gốc của lượt quét
    assert [s["id"] for s in sector_options([a, z], SECTORS)] == ["bank", "other"]
