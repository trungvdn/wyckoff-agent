"""Toàn cảnh Wyckoff (wyckoff/cycle_map.py, docs/wyckoff-overview.md)."""
from __future__ import annotations

from dataclasses import replace

import pandas as pd
import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_symbol_views import site  # noqa: F401 - fixture
from wyckoff.config import Config
from wyckoff.cycle_map import ZONES, index_view, overview, zone_of
from wyckoff.scanner import ScanStore, engine_id


def row(symbol: str, group: str = "Accumulation", phase: str | None = "C", status: str | None = "developing", value: float = 20.0,
        as_of: str = "2026-12-22") -> dict:
    return {"symbol": symbol, "as_of": as_of, "stage": group, "stage_group": group, "stage_status": status, "phase": phase,
            "phase_title": f"Pha {phase}", "close": 10.0, "day_pct": 1.0, "value20": value, "rs60": 2.0, "confirm_pct": None, "invalidate_pct": None,
            "events": []}


def scan(rows: list[dict], as_of: str = "2026-12-22", engine: str = "e1") -> dict:
    return {"as_of": as_of, "engine": engine, "rows": rows}


def see(cur, prev=None, viewed=None):
    return overview(cur, prev, None, viewed, lambda s: f"Công ty {s}")


@pytest.mark.parametrize(("group", "phase", "status", "zone"), [
    ("Accumulation", "B", "developing", "acc_b"), ("Accumulation", None, "confirmed", "acc"), ("Accumulation", "invalid", "confirmed", "acc"),
    ("Accumulation", "potential", "developing", "acc"), ("Re-accumulation", "E", "confirmed", "acc_e"), ("Re-accumulation", "C", "developing", "reacc"),
    ("Markup", "E", "potential", "markup"), ("Distribution", "D", "developing", "dist"), ("Re-distribution", "D", "developing", "redist"),
    ("Markdown", "E", "potential", "markdown"), ("Markdown", "E", "confirmed", "markdown_ok"), ("unclear", "C", None, "unclear"),
])
def test_vung_cua_ma(group, phase, status, zone):
    assert zone_of(row("AAA", group, phase, status)) == zone
    assert zone in {z[0] for z in ZONES}


def test_dem_theo_vung_va_thanh_khoan():
    d = see(scan([row("AAA"), row("BBB", value=2.0), row("CCC", "Markdown", "E", "potential", 50.0), row("DDD", "unclear", "B", None)]))
    count = {z["id"]: z["count"] for z in d["zones"]}
    assert count["acc_c"] == {"liquid": 1, "all": 2} and count["markdown"] == {"liquid": 1, "all": 1} and count["unclear"]["all"] == 1
    assert sum(c["all"] for c in count.values()) == 4 == d["totals"]["scanned"]["all"]
    assert d["totals"]["down"]["all"] == 1 and d["totals"]["basing"] == {"liquid": 1, "all": 2}
    assert [r["symbol"] for r in d["rows"]] == ["CCC", "AAA", "DDD", "BBB"] and d["rows"][0]["name"] == "Công ty CCC"


def test_kem_trang_thai_tran_san_de_to_mau():
    cur, prev = scan([row("AAA")]), scan([row("AAA", phase="B")], "2026-12-21")
    d = overview(cur, prev, None, None, lambda s: None, lambda *x: "floor" if x == ("AAA", 10.0, 1.0, "2026-12-22") else None)
    assert d["rows"][0]["day_state"] == d["changes"]["rows"][0]["day_state"] == "floor"


def test_doi_trang_thai_chi_khi_cung_bo_quy_tac():
    prev = scan([row("AAA", phase="B"), row("BBB"), row("CCC", "Markup", "E"), row("OLD", phase="B")], "2026-12-21")
    cur = scan([row("AAA"), row("BBB"), row("CCC", "Distribution", "B", value=90.0), row("NEW"), row("OLD", as_of="2026-12-18")])
    d = see(cur, prev)["changes"]
    # mã mới, mã không có phiên mới, mã giữ nguyên: không tính
    assert [(c["symbol"], c["from"], c["to"]) for c in d["rows"]] == [("CCC", "Markup, pha E", "Distribution, pha B"), ("AAA", "Accumulation, pha B", "Accumulation, pha C")]
    assert d["since"] == "2026-12-21" and d["count"]["all"] == 2 and d["reason"] is None
    for other in ({**prev, "engine": "e2"}, {**prev, "engine": ""}):
        x = see(cur, other)["changes"]
        assert x["rows"] == [] and x["count"] == {"liquid": 0, "all": 0} and "21/12/2026" in x["reason"]
    assert see({**cur, "engine": ""}, {**prev, "engine": ""})["changes"]["reason"]      # lượt quét cũ chưa ghi bộ quy tắc
    assert "chưa có lượt trước" in see(cur)["changes"]["reason"]


def test_hang_co_gioi_han_khong_nhan_ten_ma_chua_xem():
    prev = scan([row("AAA", phase="B"), row("BBB", phase="B")], "2026-12-21")
    d = see(scan([row("AAA"), row("BBB")]), prev, viewed={"AAA"})
    assert d["locked"] and [r["symbol"] for r in d["rows"]] == ["AAA"]
    assert d["changes"]["rows"] == [] and d["changes"]["count"]["all"] == 2 and "BBB" not in str(d)
    assert next(z for z in d["zones"] if z["id"] == "acc_c")["count"]["all"] == 2


def test_chua_co_luot_quet():
    d = see(None)
    assert d["as_of"] is None and d["rows"] == [] and d["changes"] is None


def test_chi_so_khong_doc_phien_sau_luot_quet():
    idx = pd.bdate_range("2025-01-01", periods=260)
    bars = pd.DataFrame({"close": [100.0] * 259 + [999.0]}, index=idx)
    v = index_view(bars, idx[-2].date().isoformat())
    assert v == {"as_of": idx[-2].date().isoformat(), "close": 100.0, "sma_pct": 0.0, "ret_pct": 0.0}
    assert index_view(bars.iloc[:100], "2030-01-01") is None and index_view(None, "2026-01-01") is None


def test_dau_bo_quy_tac_doi_theo_nguong_khong_theo_nguon_du_lieu():
    cfg = Config()
    assert engine_id(cfg) == engine_id(replace(cfg, data=replace(cfg.data, offline=not cfg.data.offline)))
    assert engine_id(cfg) != engine_id(replace(cfg, market=replace(cfg.market, sma_fast=cfg.market.sma_fast + 1)))


def test_luu_bo_quy_tac_va_bang_cu(db):
    with db.connect(write=True) as c:      # bảng kiểu trước khi có cột engine
        c.execute("CREATE TABLE scans (as_of TEXT PRIMARY KEY, started TEXT NOT NULL, finished TEXT NOT NULL, universe INTEGER NOT NULL, failed TEXT NOT NULL)")
        c.execute("INSERT INTO scans VALUES ('2026-12-21', 'a', 'b', 1, '[]')")
    s = ScanStore(db)
    assert s.scan("2026-12-21")["engine"] == ""
    s.save_scan([row("AAA")], [], started="a", finished="b", universe=1, engine="e1")
    cur, prev = s.latest_two()
    assert (cur["as_of"], cur["engine"], prev["as_of"], prev["engine"]) == ("2026-12-22", "e1", "2026-12-21", "")


def test_route_theo_hang_goi(site):  # noqa: F811
    c, mailer = site
    store = c.app.state.scan_job.store
    store.save_scan([row("AAA", phase="B", as_of="2026-12-21")], [], started="a", finished="b", universe=1, engine="e")
    store.save_scan([row("AAA"), row("BBB")], [], started="a", finished="b", universe=2, engine="e")
    assert c.get("/api/wyckoff/overview").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    d = c.get("/api/wyckoff/overview").json()
    assert d["locked"] and d["rows"] == [] and d["changes"]["count"]["all"] == 1 and "AAA" not in str(d)
    give_plan(c, "lan@vidu.vn")
    d = c.get("/api/wyckoff/overview").json()
    assert not d["locked"] and {r["symbol"] for r in d["rows"]} == {"AAA", "BBB"} and d["changes"]["rows"][0]["symbol"] == "AAA"
    scan_ = c.get("/api/scan").json()
    assert "engine" not in scan_ and "engine" not in scan_["job"]


def test_choi_thu_va_chi_mo_demo_khong_xem_duoc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, trial_enabled=True, analysis_demo_only=True)
    assert c.post("/api/trial/start", json={"name": "Lan", "confirm": True}).status_code == 200
    r = c.get("/api/wyckoff/overview")
    assert r.status_code == 401 and r.json()["code"] == "trial_limited"
    c.cookies.clear()
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn")
    r = c.get("/api/wyckoff/overview")
    assert r.status_code == 403 and r.json()["code"] == "demo_only"
