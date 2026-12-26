"""Tỷ lệ giai đoạn qua 250 phiên và giai đoạn theo ngành (wyckoff/stage_breadth.py, docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn)."""
from __future__ import annotations

import importlib.util
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import pandas as pd
import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_cycle_map import row, scan
from tests.test_market_structure import EX, SECTORS, SHARES, _frames
from tests.test_symbol_views import site  # noqa: F401 - fixture
from wyckoff import stage_breadth
from wyckoff.market_breadth import Sector
from wyckoff.market_structure import sector_rs, structure_view
from wyckoff.pipeline import analyze
from wyckoff.scanner import ScanProgress, ScanStore
from wyckoff.stage_breadth import RecordingScanStore, StageHistoryStore, StageTally, breadth_view, sector_rows, symbol_days
from wyckoff.synthetic import make_wyckoff_accumulation
from wyckoff.web.store import Settings, load_app_config, scan_runner

DAYS = pd.to_datetime(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"])


def result(stages: list[str | None], days=DAYS, volume: float = 2e6) -> SimpleNamespace:
    """Kết quả phân tích rút gọn; giá 10 nghìn đồng, 2 triệu cổ phiếu = 20 tỷ đồng mỗi phiên."""
    df = pd.DataFrame({"close": 10.0, "volume": volume}, index=days)
    return SimpleNamespace(df=df, stages=SimpleNamespace(series=pd.DataFrame({"stage": pd.Series(stages, index=days, dtype=object)})))


def history(n: int = 2) -> list[dict]:
    return [{"day": f"{d:%Y-%m-%d}", "liquid": [1, 2, 3], "all": [4, 5, 6]} for d in DAYS[-n:]]


def test_dem_ma_theo_phien():
    tally = StageTally()
    tally.add("AAA", result(["Markup", "Markup", None, "Markdown"]))
    tally.add("BBB", result(["Markdown", "Markdown"], DAYS[[1, 3]], volume=1e5))      # niêm yết ngày 22, không giao dịch ngày 23
    assert tally.days() == [
        {"day": "2026-12-21", "liquid": [1, 0, 0], "all": [1, 0, 0]},
        {"day": "2026-12-22", "liquid": [1, 0, 0], "all": [1, 0, 1]},
        {"day": "2026-12-23", "liquid": [0, 1, 0], "all": [0, 1, 1]},
        {"day": "2026-12-24", "liquid": [0, 0, 1], "all": [0, 0, 2]},
    ]
    assert [d["day"] for d in tally.days(2)] == ["2026-12-23", "2026-12-24"] and tally.days(1)[0]["all"] == [0, 0, 2]
    tally.clear()
    assert tally.days() == []


def test_ma_ngung_giao_dich_lau_van_giu_nhan_cuoi():
    tally = StageTally()
    tally.add("AAA", result(["Markup"] * 4))
    tally.add("OLD", result(["Markdown"], pd.to_datetime(["2025-01-10"])))
    assert tally.days(2) == [{"day": d, "liquid": [1, 0, 1], "all": [1, 0, 1]} for d in ("2026-12-23", "2026-12-24")]


@pytest.mark.parametrize("cutoff", [160, 220, 260])
def test_khong_nhin_truoc(cutoff):
    df = make_wyckoff_accumulation()
    full, part = analyze(df), analyze(df.iloc[:cutoff])
    a = symbol_days(full.stages.series["stage"], full.df["close"], full.df["volume"], len(df))
    b = symbol_days(part.stages.series["stage"], part.df["close"], part.df["volume"], len(df))
    pd.testing.assert_frame_equal(a.iloc[:cutoff], b)


def test_luu_thay_toan_bo(db):
    store = StageHistoryStore(db)
    assert store.days() == []
    store.replace(history(3), "e1")
    store.replace(history(2), "e2")
    assert store.days() == history(2)
    store.replace([], "e3")                                     # lượt quét không gom được gì: giữ bản cũ
    assert store.days() == history(2)


def test_hai_luot_quet_ghi_cung_luc(db):
    store = StageHistoryStore(db)
    store.replace(history(4), "e0")
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda i: store.replace(history(4), f"e{i}"), range(12)))     # lỗi trùng khóa thì ném ra ở đây
    assert store.days() == history(4)


def test_nut_quet_lai_luu_kem_va_loi_lich_su_khong_mat_luot_quet(db, monkeypatch, caplog):
    tally = StageTally()
    scans = RecordingScanStore(db, "admin", "admin", tally)
    tally.add("AAA", result(["Markup"] * 4))
    kw = {"started": "a", "finished": "b", "universe": 1, "engine": "e1"}
    assert scans.save_scan([], [{"symbol": "AAA", "message": "x"}], **kw) is None and StageHistoryStore(db).days() == []
    tally.add("AAA", result(["Markup"] * 4))
    assert scans.save_scan([row("AAA")], [], **kw) == "2026-12-22" and len(StageHistoryStore(db).days()) == 4
    assert tally.days() == []

    def broken(*a, **k):
        raise RuntimeError("hỏng")
    monkeypatch.setattr(stage_breadth.StageHistoryStore, "replace", broken)
    assert scans.save_scan([row("AAA", as_of="2026-12-23")], [], **kw) == "2026-12-23"
    assert scans.sessions()[0] == "2026-12-23" and "lịch sử tỷ lệ giai đoạn" in caplog.text


def test_luot_quet_gom_nhat_ky(tmp_path):
    settings, tally = Settings(no_llm=True, no_market=True, cache_dir=str(tmp_path)), StageTally()
    tally.add("CU", result(["Markup"] * 4))
    _, analyze_one, _ = scan_runner(settings, load_app_config(settings), update_prices=False, symbols=["DEMO"], tally=tally)(ScanProgress())
    assert tally.days() == []                                    # lượt mới xóa số của lượt trước
    analyze_one("DEMO")
    days = tally.days()
    assert len(days) > 100 and all(sum(d["all"]) == 1 for d in days)


def test_loi_gom_nhat_ky_khong_mat_ma(tmp_path, monkeypatch, caplog):
    settings, tally = Settings(no_llm=True, no_market=True, cache_dir=str(tmp_path)), StageTally()

    def broken(*a, **k):
        raise RuntimeError("hỏng")
    monkeypatch.setattr(StageTally, "add", broken)
    _, analyze_one, _ = scan_runner(settings, load_app_config(settings), update_prices=False, symbols=["DEMO"], tally=tally)(ScanProgress())
    assert analyze_one("DEMO")["symbol"] == "DEMO" and "nhật ký giai đoạn của DEMO" in caplog.text


def test_so_ma_theo_nganh():
    sectors = (Sector("bank", "Ngân hàng", ("AAA", "BBB")), Sector("prop", "Bất động sản", ("CCC",)), Sector("oil", "Dầu khí", ("ZZZ",)))
    rows = [row("AAA", "Re-accumulation"), row("BBB", "Markdown", value=2.0), row("CCC", "Re-distribution"), row("DDD", "unclear"), row("EEE", "Markup")]
    out = sector_rows(rows, sectors, {"bank": (1.5, -2.0)})
    assert [(r["id"], r["label"]) for r in out] == [("bank", "Ngân hàng"), ("prop", "Bất động sản"), ("other", "Khác")]     # ngành không có mã thì bỏ
    assert out[0] == {"id": "bank", "label": "Ngân hàng", "count": {"liquid": 1, "all": 2},
                      "stages": {"liquid": [1, 0, 0, 0, 0], "all": [1, 0, 0, 1, 0]}, "rs60": 1.5, "rs20": -2.0}
    assert out[1]["stages"]["all"] == [0, 0, 1, 0, 0] and out[2]["stages"]["all"] == [0, 1, 0, 0, 1] and out[2]["rs60"] is None
    assert sum(r["count"]["all"] for r in out) == len(rows)


def test_rs_nganh_khop_trang_thi_truong_va_dung_o_phien_quet():
    close, index = _frames()
    cut = 250
    as_of = f"{close.index[cut - 1]:%Y-%m-%d}"
    want = {r["id"]: (r["long"], r["short"]) for r in structure_view(close.iloc[:cut], SHARES, EX, index.iloc[:cut], SECTORS)["rotation"]}
    assert want and sector_rs(close, SHARES, index, SECTORS, as_of) == want
    assert sector_rs(close, SHARES, None, SECTORS, as_of) == {} and sector_rs(close.iloc[:0], SHARES, index, SECTORS, as_of) == {}


def test_view_ghep_vn_index_va_khoa_bang_nganh():
    index = pd.Series([1700.123, 1710.0], index=DAYS[[2, 3]])
    cur = scan([row("AAA")])
    d = breadth_view(cur, history(3), index, SECTORS, {}, locked=False)
    assert [h["index"] for h in d["history"]] == [None, 1700.12, 1710.0] and d["sectors"][0]["id"] == "bank" and d["compare_sessions"] == 20
    locked = breadth_view(cur, history(3), None, SECTORS, {}, locked=True)
    assert locked["sectors"] is None and len(locked["history"]) == 3
    empty = breadth_view(None, [], index, SECTORS, {}, locked=False)
    assert empty["as_of"] is None and empty["sectors"] is None and empty["history"] == []


def test_route_theo_hang_goi(site):  # noqa: F811
    c, mailer = site
    store = c.app.state.scan_job.store
    store.tally.add("AAA", result(["Markup"] * 4))
    store.save_scan([row("AAA"), row("BBB", "Markdown")], [], started="a", finished="b", universe=2, engine="e")
    assert c.get("/api/wyckoff/breadth").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    d = c.get("/api/wyckoff/breadth").json()
    assert d["locked"] and d["sectors"] is None and d["history"][-1]["all"] == [1, 0, 0]      # ngành ít mã làm lộ giai đoạn từng mã
    give_plan(c, "lan@vidu.vn")
    r = c.get("/api/wyckoff/breadth")
    d = r.json()
    assert not d["locked"] and sum(s["count"]["all"] for s in d["sectors"]) == 2 and "AAA" not in r.text


def test_choi_thu_va_chi_mo_demo_khong_xem_duoc(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, trial_enabled=True, analysis_demo_only=True)
    assert c.post("/api/trial/start", json={"name": "Lan", "confirm": True}).status_code == 200
    r = c.get("/api/wyckoff/breadth")
    assert r.status_code == 401 and r.json()["code"] == "trial_limited"
    c.cookies.clear()
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn")
    r = c.get("/api/wyckoff/breadth")
    assert r.status_code == 403 and r.json()["code"] == "demo_only"


@pytest.fixture
def script(tmp_path, monkeypatch, pg_env):
    spec = importlib.util.spec_from_file_location("scan_market", Path(__file__).resolve().parents[1] / "scripts" / "scan_market.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setenv("WYCKOFF_CACHE_DIR", str(tmp_path))
    monkeypatch.setenv("WYCKOFF_AUTH_USER", "")

    def runner(*a, tally, **k):
        tally.add("AAA", result(["Markup"] * 4))
        return lambda progress: (["AAA"], None, None)
    monkeypatch.setattr(module, "scan_runner", runner)
    monkeypatch.setattr(module, "run_scan", lambda *a, **k: ([row("AAA")], []))
    monkeypatch.setattr(module, "notify_filters", lambda *a, **k: 0)
    return module


def test_job_quet_du_ma_moi_ghi_lich_su(script, db, monkeypatch, capsys):
    assert script.run_once(script.parse_args(["--symbols", "AAA", "--no-update"])) == 0
    assert StageHistoryStore(db).days() == []                    # quét vài mã thì không đại diện cả thị trường
    assert script.run_once(script.parse_args(["--no-update"])) == 0
    assert [d["all"] for d in StageHistoryStore(db).days()] == [[1, 0, 0]] * 4

    def broken(*a, **k):
        raise RuntimeError("hỏng")
    monkeypatch.setattr(script.StageHistoryStore, "replace", broken)
    assert script.run_once(script.parse_args(["--no-update"])) == 1
    assert ScanStore(db).sessions() == ["2026-12-22"] and "không lưu được lịch sử tỷ lệ giai đoạn" in capsys.readouterr().err
