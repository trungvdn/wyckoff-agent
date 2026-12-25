"""Lịch sử lượt quét và nến cho trang Lọc cổ phiếu (wyckoff/scan_history.py)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from wyckoff import scan_history
from wyckoff.fundamentals import Fundamental
from wyckoff.market_breadth import Sector
from wyckoff.scan_history import NUMBERS, TEXTS, HistoryCache, build_history, candles
from wyckoff.scan_listing import describe_rows
from wyckoff.scanner import ScanStore
from wyckoff.symbols import SymbolInfo
from wyckoff.web.app import create_app
from wyckoff.web.store import Settings

NAMES = {"AAA": SymbolInfo("AAA", "HOSE", "Công ty A", "")}
SECTORS = (Sector("bank", "Ngân hàng", ("AAA",)),)
FUNDS = {"AAA": Fundamental("AAA", 123_456_789, "", None, "", "")}


def _row(symbol: str, as_of: str = "2026-12-24", **kw) -> dict:
    return {"symbol": symbol, "as_of": as_of, "close": 12.35, "day_pct": 1.5, "value20": 7.123, "stage_group": "Markup", "stage_status": "confirmed",
            "phase": "E", "confidence_rank": 2, "rs60": 4.0, "events": [{"kind": "Spring", "date": as_of, "status": "confirmed", "ago": 3}], **kw}


def _save(store: ScanStore, day: str, rows: list[dict], engine: str = "e1", finished: str = "") -> None:
    store.save_scan(rows, [], started="a", finished=finished or f"{day}T15:20:00", universe=len(rows), engine=engine)


def _unpack(data: dict, day: str) -> dict[str, dict]:
    """Giải nén như trình duyệt làm (web/lib/screenerHistory.ts)."""
    s = next(x for x in data["sessions"] if x["as_of"] == day)
    out = {}
    for i, at in enumerate(s["at"]):
        r = {f: s["cols"][f][i] for f in (*NUMBERS, "cap", "turnover_pct")}
        r |= {f: None if s["cols"][f][i] is None else data["words"][s["cols"][f][i]] for f in TEXTS}
        r |= {"exchange": data["exchange"][at], "sector": data["sector"][at], "events": [(data["words"][k], ago, c) for k, ago, c in s["events"][i]]}
        out[data["symbols"][at]] = r
    return out


def test_lich_su_giong_danh_sach_cua_phien_do(tmp_path: Path) -> None:
    """Mọi trường dùng để lọc trong lịch sử phải bằng đúng số của `/api/scan` cùng phiên, nếu không số mã khớp sẽ lệch danh sách."""
    rows = [_row("AAA"), _row("ZZZ", stage_status=None, phase=None, rs60=None, events=[{"kind": "SOS", "date": "x", "status": "potential", "ago": 0}])]
    scans = [{"as_of": "2026-12-24", "engine": "e1", "rows": rows}, {"as_of": "2026-12-23", "engine": "e1", "rows": [_row("AAA", "2026-12-23", close=11.0)]}]
    data = build_history(scans, NAMES, SECTORS, FUNDS)
    assert [s["as_of"] for s in data["sessions"]] == ["2026-12-23", "2026-12-24"]          # cũ trước mới sau
    got = _unpack(data, "2026-12-24")
    for r in describe_rows(rows, tmp_path, NAMES, SECTORS, FUNDS):
        for f in (*NUMBERS, *TEXTS, "cap", "turnover_pct", "exchange", "sector"):
            assert got[r["symbol"]][f] == r.get(f), f
    assert got["AAA"]["events"] == [("Spring", 3, 1)] and got["ZZZ"]["events"] == [("SOS", 0, 0)]
    assert set(_unpack(data, "2026-12-23")) == {"AAA"}
    assert got["AAA"]["cap"] == round(123_456_789 * 12.35 / 1e6, 1)


def test_danh_so_bo_quy_tac() -> None:
    """Không lộ mã bộ quy tắc; lượt quét cũ không ghi bộ quy tắc thì không so được với phiên nào."""
    scans = [{"as_of": f"2026-12-{d}", "engine": e, "rows": [_row("AAA")]} for d, e in ((18, ""), (21, "x1"), (22, "x1"), (23, "x2"))]
    data = build_history(scans, NAMES, SECTORS, FUNDS)
    assert [s["rules"] for s in data["sessions"]] == [None, 1, 1, 2]
    assert "x1" not in str(data)


def test_dem_toi_khi_co_luot_quet_moi(db, monkeypatch) -> None:
    store = ScanStore(db)
    cache = HistoryCache(store, limit=2)
    built = []
    real = scan_history.build_history
    monkeypatch.setattr(scan_history, "build_history", lambda scans, *a: built.append(1) or real(scans, *a))
    assert b'"sessions":[]' in cache.json(NAMES, SECTORS, FUNDS)
    for day in ("2026-12-21", "2026-12-22", "2026-12-23"):
        _save(store, day, [_row("AAA", day)])
    first = cache.json(NAMES, SECTORS, FUNDS)
    assert b"2026-12-21" not in first and b"2026-12-22" in first                            # chỉ `limit` phiên gần nhất
    assert cache.json(NAMES, SECTORS, dict(FUNDS)) is first and len(built) == 2
    _save(store, "2026-12-23", [_row("AAA", "2026-12-23"), _row("BBB", "2026-12-23")], finished="2026-12-23T16:00:00")    # quét lại cùng phiên
    assert b"BBB" in cache.json(NAMES, SECTORS, FUNDS) and len(built) == 3


def test_nen_khong_look_ahead(tmp_path: Path) -> None:
    closes = np.concatenate([np.linspace(10, 20, 120), [500.0, 600.0]])
    idx = pd.bdate_range(end="2026-12-24", periods=len(closes), name="date")
    pd.DataFrame({"open": closes, "high": closes + 1, "low": closes - 1, "close": closes, "volume": 1e6}, index=idx).to_csv(tmp_path / "AAA_1D.csv")
    old = idx[119].date().isoformat()
    got = candles(tmp_path, ["AAA", "ZZZ"], old)
    assert len(got["AAA"]["t"]) == 90 and got["AAA"]["t"][-1] == old and max(got["AAA"]["h"]) == 21
    assert {len(x) for x in got["AAA"].values()} == {90}
    assert got["ZZZ"] == {k: [] for k in "tohlcv"}
    assert candles(tmp_path, ["AAA"], "2026-12-24", sessions=5)["AAA"]["c"][-2:] == [500.0, 600.0]


@pytest.fixture
def client(tmp_path: Path, db_url: str) -> TestClient:
    return TestClient(create_app(Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), cache_dir=str(tmp_path), database_url=db_url)))


def test_api(client: TestClient, tmp_path: Path) -> None:
    assert client.get("/api/scan/history").json()["sessions"] == []
    assert client.get("/api/scan/candles", params={"symbols": "AAA"}).json() == {"as_of": None, "candles": {}}
    store = client.app.state.scan_job.store
    _save(store, "2026-12-23", [_row("AAA", "2026-12-23")])
    _save(store, "2026-12-24", [_row("AAA")])
    idx = pd.bdate_range(end="2026-12-24", periods=30, name="date")
    pd.DataFrame({"open": 10.0, "high": 11.0, "low": 9.0, "close": 10.0, "volume": 1e6}, index=idx).to_csv(tmp_path / "AAA_1D.csv")
    assert [s["as_of"] for s in client.get("/api/scan/history").json()["sessions"]] == ["2026-12-23", "2026-12-24"]
    d = client.get("/api/scan/candles", params={"symbols": "aaa,AAA,"}).json()
    assert d["as_of"] == "2026-12-24" and list(d["candles"]) == ["AAA"] and len(d["candles"]["AAA"]["t"]) == 30
    assert client.get("/api/scan/candles", params={"symbols": "AAA", "as_of": "2026-12-23"}).json()["candles"]["AAA"]["t"][-1] == "2026-12-23"
    for bad in ("", "../x", ",".join(f"A{i:03d}" for i in range(101))):
        assert client.get("/api/scan/candles", params={"symbols": bad}).status_code == 422
