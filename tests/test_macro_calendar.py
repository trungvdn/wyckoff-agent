"""Lịch công bố vĩ mô (#83, wyckoff/macro_calendar.py, docs/macro.md#lịch-công-bố): quy tắc ngày, lịch FRED đã lưu,
họp FOMC, phần vừa công bố, nguồn `lich` của sync_macro.py và route /api/macro. Không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_calendar as mc
from wyckoff import macro_sources as ms
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app

ROOT = Path(__file__).resolve().parents[1]


def months(series: str, values: list[float], year: int, month: int, source: str = "nso"):
    """Các tháng liên tiếp từ (year, month); mỗi kỳ công bố ngày 06 tháng sau."""
    out = []
    for i, v in enumerate(values):
        y, m = year + (month - 1 + i) // 12, (month - 1 + i) % 12 + 1
        end = period_end(y, m)
        out.append(Observation(series, end, v, source, published=mc.nso_release_day(end)))
    return out


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


def by_item(entries: list[dict]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {}
    for e in entries:
        out.setdefault(e["item"], []).append(e)
    return out


def test_quy_tac_ngay_cong_bo():
    assert mc.nso_release_day("2026-10-31") == "2026-11-06"
    assert mc.next_period("2026-09-30", "Q") == "2026-12-31"
    assert mc.nso_release_day("2026-12-31") == "2027-01-06"
    assert mc.next_period("2026-12-31", "M") == "2027-01-31"
    assert mc.release_period("2026-12-10") == "2026-11-30"          # CPI Mỹ phát hành 10/12 là số tháng 11
    assert mc.release_period("2027-01-13") == "2026-12-31"


def test_moi_dong_lich_tro_toi_chi_so_co_that():
    from wyckoff.macro_view import INDICATORS
    assert all(i.card is None or i.card in INDICATORS for i in mc.ITEMS.values())
    assert set(mc.FRED_RELEASES.values()) <= set(mc.ITEMS)
    days = [d for d, _ in mc.FOMC_MEETINGS]
    assert days == sorted(days) and len(set(days)) == len(days)


def test_lich_viet_nam_theo_quy_tac_uoc_tinh(store):
    store.save(months("vn_cpi_yoy", [3.1, 3.3], 2026, 9), fetched="2026-11-06")
    store.save(months("vn_exports", [40000, 42000], 2026, 9) + months("vn_imports", [39000, 40500], 2026, 9),
               fetched="2026-11-06")
    store.save([Observation("vn_pmi", "2026-10-31", 52.3, "spglobal", published="2026-11-02")], fetched="2026-11-02")
    store.save([Observation("vn_gdp_yoy", "2026-09-30", 9.95, "nso", published="2026-10-06")], fetched="2026-10-06")

    cal = mc.calendar(store, "vn", "2026-11-22")
    up = by_item(cal["upcoming"])
    assert [(e["date"], e["period"], e["estimated"]) for e in up["vn_cpi_yoy"]] == [("2026-12-06", "2026-11-30", True),
                                                                                 ("2027-01-06", "2026-12-31", True)]
    assert up["vn_trade"][0]["card"] == "vn_trade_balance" and up["vn_trade"][0]["date"] == "2026-12-06"
    assert up["vn_pmi"][0]["date"] == "2026-12-01"                    # ngày làm việc đầu tiên của tháng 12
    assert up["vn_pmi"][0]["days"] == 9
    assert [(e["date"], e["period"]) for e in up["vn_gdp_yoy"]] == [("2027-01-06", "2026-12-31")]
    assert [e["date"] for e in cal["upcoming"]] == sorted(e["date"] for e in cal["upcoming"])

    recent = by_item(cal["recent"])
    cpi = recent["vn_cpi_yoy"][0]
    assert (cpi["status"], cpi["date"], cpi["period"], cpi["value"], cpi["change"]) == (
        "published", "2026-11-06", "2026-10-31", 3.3, 0.2)
    assert recent["vn_trade"][0]["value"] == 1500.0                   # cán cân tháng 10, triệu USD
    assert recent["vn_pmi"][0]["date"] == "2026-11-02"
    assert "vn_gdp_yoy" not in recent                                 # công bố 06/10, ngoài 30 ngày qua
    assert [e["date"] for e in cal["recent"]] == sorted((e["date"] for e in cal["recent"]), reverse=True)


def test_qua_ngay_uoc_tinh_ma_chua_co_so(store):
    """CPI tháng 10 lẽ ra có quanh 06/11: chưa có số thì ghi vào phần vừa công bố là chưa có số, kỳ sau vẫn dự kiến."""
    store.save(months("vn_cpi_yoy", [3.1], 2026, 9), fetched="2026-10-06")
    cal = mc.calendar(store, "vn", "2026-11-22")
    missing = [e for e in cal["recent"] if e["item"] == "vn_cpi_yoy"]
    assert [(e["status"], e["period"], e["date"]) for e in missing] == [("missing", "2026-10-31", "2026-11-06")]
    assert [e["period"] for e in cal["upcoming"] if e["item"] == "vn_cpi_yoy"][0] == "2026-11-30"


def test_khong_dung_so_cong_bo_sau_ngay_xem(store):
    store.save(months("vn_cpi_yoy", [3.1, 3.3], 2026, 9), fetched="2026-11-06")
    cal = mc.calendar(store, "vn", "2026-11-05")                      # trước ngày công bố số tháng 10
    up = [e for e in cal["upcoming"] if e["item"] == "vn_cpi_yoy"]
    assert up[0]["period"] == "2026-10-31" and up[0]["date"] == "2026-11-06"
    assert [e["period"] for e in cal["recent"] if e["item"] == "vn_cpi_yoy"] == ["2026-09-30"]   # số tháng 10 chưa lộ


def test_lai_suat_dieu_hanh_chi_o_phan_vua_cong_bo(store):
    store.save([Observation("vn_refi_rate", "2026-11-15", 4.0, "sbv", published="2026-11-14"),
                Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16")], fetched="2026-11-14")
    cal = mc.calendar(store, "vn", "2026-11-22")
    assert not [e for e in cal["upcoming"] if e["item"] == "vn_refi_rate"]
    refi = [e for e in cal["recent"] if e["item"] == "vn_refi_rate"][0]
    assert (refi["date"], refi["value"], refi["change"]) == ("2026-11-14", 4.0, -0.5)


def test_lich_fred_luu_va_thay_khi_doi_ngay(store):
    assert store.save_calendar("us_cpi_yoy", ["2026-10-15", "2026-11-10", "2026-12-10"], source="fred",
                               start="2026-10-23", fetched="2026-11-20") == (2, 0)
    # FRED dời ngày 10/12 sang 11/12: ngày cũ bị bỏ; ngày trước `start` không đụng tới
    assert store.save_calendar("us_cpi_yoy", ["2026-11-10", "2026-12-11"], source="fred", start="2026-10-23",
                               fetched="2026-11-21") == (1, 1)
    rows = store.calendar_rows("2026-11-21", "2026-01-01", "2027-12-31")
    assert [r["release_date"] for r in rows] == ["2026-11-10", "2026-12-11"]
    assert store.calendar_rows("2026-11-19", "2026-01-01", "2027-12-31") == []     # lấy về sau ngày xem


def test_lich_the_gioi_fred_va_fomc(store):
    cpi = [Observation("us_cpi_index", period_end(2025 + (i // 12), i % 12 + 1), 300 + i, "fred",
                       published="2026-11-10") for i in range(22)]            # 01/2025 - 10/2026
    store.save(cpi, fetched="2026-11-10")
    store.save_calendar("us_cpi_yoy", ["2026-11-10", "2026-12-10", "2027-01-13"], source="fred", start="2026-10-01",
                        fetched="2026-11-20")
    store.save_calendar("us_unrate", ["2026-12-04"], source="fred", start="2026-10-01", fetched="2026-11-20")

    cal = mc.calendar(store, "world", "2026-11-22")
    up = by_item(cal["upcoming"])
    assert [(e["date"], e["period"], e["estimated"]) for e in up["us_cpi_yoy"]] == [
        ("2026-12-10", "2026-11-30", False), ("2027-01-13", "2026-12-31", False)]
    assert up["us_unrate"][0]["period"] == "2026-11-30"
    fomc = up["fomc"][0]
    assert (fomc["date"], fomc["estimated"], fomc["card"]) == ("2026-12-09", False, "us_fed_rate")
    assert "SEP" in fomc["note"]
    recent = by_item(cal["recent"])
    assert recent["fomc"][0]["date"] == "2026-10-28" and recent["fomc"][0]["status"] == "held"
    assert recent["us_cpi_yoy"][0]["period"] == "2026-10-31"           # số tháng 10 công bố 10/11
    assert recent["us_cpi_yoy"][0]["status"] == "published" and len(recent["us_cpi_yoy"]) == 1
    # thất nghiệp: ngày phát hành 06/11 đã qua mà kho chưa có số tháng 10
    store.save_calendar("us_unrate", ["2026-11-06", "2026-12-04"], source="fred", start="2026-10-01",
                        fetched="2026-11-20")
    miss = by_item(mc.calendar(store, "world", "2026-11-22")["recent"])["us_unrate"]
    assert [(e["status"], e["period"]) for e in miss] == [("missing", "2026-10-31")]

    # 2027: ngày họp tạm định tới khi cuộc họp liền trước diễn ra
    later = mc.calendar(store, "world", "2026-12-01")
    jan = [e for e in later["upcoming"] if e["item"] == "fomc" and e["date"] == "2027-01-27"][0]
    assert jan["estimated"] is True and "tạm định" in jan["note"]


def test_tach_lich_phat_hanh_fred():
    data = {"release_dates": [{"release_id": 10, "date": "2026-12-10"}, {"release_id": 10, "date": "2026-11-10"},
                              {"release_id": 10, "date": "2026-11-10"}]}
    assert ms.parse_fred_release_dates(data) == ["2026-11-10", "2026-12-10"]
    calls = []

    def get(url: str, accept: str) -> bytes:
        calls.append(url)
        return b'{"release_dates": [{"release_id": 50, "date": "2026-12-04"}]}'
    out = ms.fetch_fred_calendar("khoa", "2026-10-23", {50: "us_unrate"}, get)
    assert out == {"us_unrate": ["2026-12-04"]}
    assert "release_id=50" in calls[0] and "include_release_dates_with_no_data=true" in calls[0]


@pytest.fixture(scope="module")
def sync():
    spec = importlib.util.spec_from_file_location("sync_macro_lich", ROOT / "scripts" / "sync_macro.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_nguon_lich_cua_sync_macro(sync, db, pg_env, monkeypatch, capsys):
    monkeypatch.setenv("WYCKOFF_NO_LLM", "1")
    monkeypatch.setattr(sync, "fetch_calendar",
                        lambda start: {"us_cpi_yoy": ["2026-12-10"], "us_unrate": ["2026-12-04", "2027-01-08"]})
    assert sync.main(["--source", "lich", "--dry-run"]) == 0
    assert "chưa ghi (--dry-run)" in capsys.readouterr().out
    assert MacroStore(db).calendar_rows("9999-12-31", "2000-01-01", "9999-12-31") == []

    assert sync.main(["--source", "lich", "--no-summary"]) == 0
    assert "Báo cáo việc làm Mỹ (NFP, thất nghiệp): 2 ngày" in capsys.readouterr().out
    rows = MacroStore(db).calendar_rows("9999-12-31", "2000-01-01", "9999-12-31")
    assert sorted((r["item"], r["release_date"]) for r in rows) == [
        ("us_cpi_yoy", "2026-12-10"), ("us_unrate", "2026-12-04"), ("us_unrate", "2027-01-08")]

    def fail(start):
        raise ValueError("thiếu WYCKOFF_FRED_API_KEY")
    monkeypatch.setattr(sync, "fetch_calendar", fail)
    assert sync.main(["--source", "lich", "--no-summary"]) == 1
    assert "lich: LỖI" in capsys.readouterr().out


def test_api_vi_mo_co_lich_cong_bo(pg_env, db):
    client = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    body = client.get("/api/macro?region=world").json()
    cal = body["calendar"]
    assert set(cal) == {"upcoming", "recent", "ahead", "back"} and cal["ahead"] == mc.WORLD_AHEAD
    assert all(e["item"] in mc.ITEMS for e in cal["upcoming"] + cal["recent"])
    saved = client.put("/api/macro/layout", json={"region": "world", "cards": ["us_fed_rate"]}).json()
    assert "calendar" in saved
