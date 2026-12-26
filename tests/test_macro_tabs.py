"""Các tab Chỉ số, Bản đồ nhiệt, Tác động, Lịch của Vĩ mô 2.0 (wyckoff/macro_lab.py, macro_heat.py, macro_impact.py,
macro_agenda.py, #83): không dùng số về sau, số cũ không kết luận, bảng tác động đổi chiều đúng. Không gọi mạng."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_agenda as ag
from wyckoff import macro_heat as mh
from wyckoff import macro_impact as mi
from wyckoff import macro_lab as ml
from wyckoff import macro_view as mv
from wyckoff import macro_world as mw
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


@pytest.fixture
def client(pg_env) -> TestClient:
    return TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))


def obs(series: str, values: list[float], year: int, month: int, step: int = 1, source: str = "nso") -> list[Observation]:
    """Mỗi kỳ công bố ngày 06 tháng sau."""
    out = []
    for i, v in enumerate(values):
        n = month - 1 + i * step
        y, m = year + n // 12, n % 12 + 1
        out.append(Observation(series, period_end(y, m), v, source, published=f"{y + m // 12}-{m % 12 + 1:02d}-06"))
    return out


def put(store: MacroStore, rows: list[Observation]) -> None:
    store.save(rows, fetched="2026-12-23")


# --- Chỉ số ----------------------------------------------------------------------------------------------------------

def test_moi_chi_so_cua_danh_muc_nam_dung_mot_nhom():
    for region, groups in ml.GROUPS.items():
        keys = [k for _, ks in groups for k in ks]
        assert sorted(keys) == sorted(mv.CATALOG[region])


def test_cau_doc_so_moi_nhat(store):
    put(store, obs("vn_cpi_yoy", [5.09, 3.15], 2026, 10) + obs("vn_exports", [40000.0], 2026, 11)
               + [Observation("vn_refi_rate", "2023-04-03", 5.0, "sbv", published="2023-04-03"),
                  Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-19"),
                  Observation("vn_central_rate", "2026-11-19", 25600.0, "sbv", published="2026-11-19"),
                  Observation("vn_central_rate", "2026-11-20", 25659.0, "sbv", published="2026-11-20")])
    say = lambda k, day="2026-12-10": ml.say(mv.card(store, k, day))
    assert say("vn_cpi_yoy") == "T11/2026, giảm 1,94 điểm % so với tháng trước."
    assert say("vn_refi_rate") == "Áp dụng từ 19/06/2023 tới nay, sau lần giảm 50 bps."
    assert say("vn_exports") == "T11/2026. Chưa có số tháng trước để so."
    # số cũ: không nói tăng hay giảm
    assert say("vn_central_rate") == "Số mới nhất là ngày 20/11/2026, đang chờ nguồn cập nhật."
    assert say("vn_cpi_yoy", "2027-03-01") == "Số mới nhất là T11/2026, đang chậm so với lịch."
    assert say("vn_pmi") is None


def test_so_do_tung_khoang_chi_tinh_trong_khoang(store):
    put(store, obs("vn_cpi_yoy", [9.0] + [2.0] * 12 + [3.0, 1.0] + [2.0] * 9, 2025, 1))
    s = ml.series(store, "vn_cpi_yoy", "2027-01-10")        # một năm tính lùi từ 01/2027: bắt đầu từ 02/2026
    by = {w["years"]: w for w in s["windows"]}
    one = by[1]
    assert (one["n"], one["max"]["value"], one["min"]["value"]) == (11, 3.0, 1.0)     # 02/2026 tới 12/2026
    assert s["points"][one["start"]][0] == "2026-02-28"
    assert by[3]["max"] == {"period": "2025-01-31", "value": 9.0} and by[3]["n"] == 24
    assert 5 not in by and 0 not in by          # không có thêm kỳ nào ngoài 3 năm: không lặp khoảng
    assert len(s["recent"]) == 6 and s["recent"][0]["period"] == "2026-12-31" and s["recent"][0]["change"] == 0


def test_vi_tri_trong_khoang_va_khoang_di_ngang(store):
    pts = [{"period": period_end(2026, m), "value": float(v)} for m, v in zip(range(1, 6), (1, 2, 3, 5, 4))]
    assert ml.windows(pts, "2026-06-01")[0]["above"] == 75       # cao hơn 3 trong 4 kỳ còn lại
    assert ml.windows([{**p, "value": 2.0} for p in pts], "2026-06-01")[0]["above"] is None
    assert ml.windows(pts[:1], "2026-06-01") == []


def test_ky_gan_nhat_khong_so_qua_ky_thieu_va_muc_dieu_hanh_liet_ke_lan_doi(store):
    put(store, [o for o in obs("vn_pmi", [50.0, 51.0, 52.0, 53.0], 2026, 6) if o.period != "2026-08-31"]
               + [Observation("vn_refi_rate", d, v, "sbv", published=d) for d, v in (("2023-04-03", 5.5), ("2023-06-19", 4.5))])
    r = ml.series(store, "vn_pmi", "2026-10-10")["recent"]
    assert [(x["period"][:7], x["change"]) for x in r] == [("2026-09", None), ("2026-07", 1.0), ("2026-06", None)]
    s = ml.series(store, "vn_refi_rate", "2026-10-10")
    assert s["recent_kind"] == "decision" and [(x["period"], x["change"]) for x in s["recent"]] == [("2023-06-19", -1.0), ("2023-04-03", None)]


def test_chuoi_chi_so_khong_dung_so_chua_cong_bo(store):
    put(store, obs("vn_cpi_yoy", [3.0, 3.2, 9.9], 2026, 9))
    assert ml.series(store, "vn_cpi_yoy", "2026-12-05")["points"][-1] == ["2026-10-31", 3.2]


def test_danh_sach_so_sanh_chi_gom_chi_so_du_ky(store):
    put(store, obs("vn_cpi_yoy", [3.0] * 13, 2025, 1) + obs("vn_pmi", [50.0] * 5, 2025, 1) + obs("vn_exports", [1.0] * 20, 2025, 1)
        + [Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-19")])
    assert [c["key"] for c in ml.comparable(store)] == ["vn_cpi_yoy", "vn_refi_rate", "vn_exports"]     # cán cân cần cả hai chiều


# --- Bản đồ nhiệt ----------------------------------------------------------------------------------------------------

def test_ban_do_nhiet_o_cu_khong_doi_khi_co_so_moi(store):
    vals = [3.0, 3.5, 2.8, 4.0, 3.1, 3.3, 2.9, 3.6, 3.2, 3.8, 2.7, 3.4, 3.9, 2.6, 4.2, 3.0]
    put(store, obs("vn_cpi_yoy", vals, 2025, 1))
    before = {c[0]: c for c in mh.heat(store, "vn", "2026-05-10")["rows"][0]["cells"]}
    put(store, obs("vn_cpi_yoy", [50.0, -50.0], 2026, 5))
    after = {c[0]: c for c in mh.heat(store, "vn", "2026-07-10")["rows"][0]["cells"]}
    assert len(before) == 16 and all(after[m] == before[m] for m in before)
    assert after["2026-05"][2] == 3 and after["2026-05"][3] == 3 and after["2026-06"][2:4] == [-3, -3]


def test_ban_do_nhiet_thieu_ky_thi_khong_xep(store):
    put(store, obs("vn_cpi_yoy", [float(i) for i in range(12)], 2025, 1))
    row = mh.heat(store, "vn", "2026-01-10")["rows"][0]
    assert [c[2] for c in row["cells"][:11]] == [None] * 11 and row["cells"][11][2] == 3 and row["cells"][11][4] == 100
    assert row["cells"][0][5] is None                       # kỳ đầu không có kỳ trước để so
    put(store, [o for o in obs("vn_pmi", [50.0, 51.0, 52.0], 2025, 10) if o.period != "2025-11-30"])
    pmi = next(r for r in mh.heat(store, "vn", "2026-01-10")["rows"] if r["key"] == "vn_pmi")
    assert [c[0] for c in pmi["cells"]] == ["2025-10", "2025-12"] and pmi["cells"][1][5] is None     # không so qua kỳ thiếu


def test_ban_do_nhiet_cau_ket_luan_bo_chi_so_cham(store):
    put(store, obs("vn_cpi_yoy", [3.0] * 12 + [5.0], 2025, 11) + obs("vn_pmi", [50.0] * 12 + [55.0], 2024, 1))
    lead = mh.heat(store, "vn", "2026-12-10")["lead"]
    assert lead["title"] == "1 trong 1 chỉ số đang ở vùng cao của 5 năm"
    assert "CPI so cùng kỳ" in lead["text"] and "PMI" not in lead["text"] and "Không tính 1 chỉ số đang chậm" in lead["text"]
    empty = mh.heat(store, "world", "2026-12-10")
    assert empty["rows"] == [] and "Chưa đủ số" in empty["lead"]["title"]


# --- Tác động --------------------------------------------------------------------------------------------------------

def test_bang_tac_dong_doi_chieu_dung():
    """Yếu tố đảo chiều thì hỗ trợ thành gây áp lực và ngược lại; hai chiều thì vẫn hai chiều. Đủ cả hai chiều mỗi ô."""
    flip = {mi.SUPPORT: mi.PRESSURE, mi.PRESSURE: mi.SUPPORT, mi.MIXED: mi.MIXED}
    factors = {k for k, _, _ in mi.FACTORS}
    assert set(mi.LINKS) == {k for k, _ in mi.SECTORS}
    for sector, links in mi.LINKS.items():
        assert set(links) <= factors
        for factor, by in links.items():
            assert flip[by["up"][0]] == by["down"][0], (sector, factor)
            assert by["up"][1] != by["down"][1], (sector, factor)
            assert ("flat" in by) == (factor == "monetary")


def test_bang_tac_dong_khong_khuyen_nghi():
    text = " ".join(w for ls in mi.LINKS.values() for by in ls.values() for _, w in by.values()).lower()
    assert not any(x in text for x in ("nên mua", "nên bán", "khuyến nghị", "sẽ tăng", "sẽ giảm", "cơ hội"))


def fact(state: str, d: str) -> dict:
    return mi._fact(state, d, "", "", "", ("", ""), "")


def test_o_tac_dong_theo_trang_thai():
    assert mi.cell("export", "usd", fact("active", "up"))["effect"] == mi.SUPPORT
    assert mi.cell("export", "usd", fact("active", "down"))["effect"] == mi.PRESSURE
    assert mi.cell("export", "usd", fact("idle", "flat"))["effect"] == mi.WATCH
    assert mi.cell("export", "usd", fact("stale", "flat"))["effect"] == mi.UNKNOWN
    assert mi.cell("export", "oil", fact("active", "up")) is None
    assert mi.cell("bank", "monetary", fact("active", "flat"))["effect"] == mi.MIXED


def test_bang_tac_dong_tu_so_that(client, db):
    store = MacroStore(db)
    assert client.get("/api/macro/impact").json()["factors"][0]["state"] == "empty"
    put(store, [Observation("usd_broad", f"2020-{m:02d}-15", v, "fred", published=f"2020-{m:02d}-16") for m, v in ((1, 100.0), (2, 103.0))])
    r = client.get("/api/macro/impact").json()
    usd = next(f for f in r["factors"] if f["key"] == "usd")
    assert usd["state"] == "stale" and "15/02/2020" in usd["note"]                  # số từ 2020: không kết luận
    steel = next(s for s in r["sectors"] if s["key"] == "steel")
    assert steel["cells"]["usd"]["effect"] == "unknown" and "growth" not in steel["cells"]


def test_yeu_to_the_gioi_theo_nguong(store):
    put(store, [Observation("usd_broad", d, v, "fred", published=d) for d, v in (("2026-11-10", 100.0), ("2026-12-10", 102.5))]
               + [Observation("brent", d, v, "fred", published=d) for d, v in (("2026-11-10", 80.0), ("2026-12-10", 82.0))])
    cards = {k: mv.card(store, k, "2026-12-11") for k in ("usd_broad", "brent")}
    for c in cards.values():
        c["world"] = mw.metric(store, c, "2026-12-11")
    f = mi.external(mw.impact(cards, {}))
    assert (f["usd"]["state"], f["usd"]["dir"], f["usd"]["move"]) == ("active", "up", "+2,50%")
    assert f["usd"]["note"] == "Ngưỡng theo dõi 1%, đã vượt" and f["usd"]["flow"][0] == "Áp lực tỷ giá USD/VND"
    assert f["oil"]["state"] == "idle" and f["oil"]["move"] == "+2,50%" and f["oil"]["note"].endswith("chưa vượt")


# --- Lịch ------------------------------------------------------------------------------------------------------------

def test_lich_gop_hai_vung_va_cau_dan(store):
    put(store, obs("vn_cpi_yoy", [3.0, 3.2, 3.1], 2026, 9) + obs("vn_pmi", [51.0, 52.1], 2026, 10))
    a = ag.agenda(store, "2026-12-23")
    assert a["lead"]["vn"] == "Kế tiếp là PMI ngày 04/01, rồi CPI ngày 06/01"
    assert "họp FOMC ngày 28/01" in a["lead"]["world"]                     # 14:00 Washington là rạng sáng hôm sau
    assert {e["region"] for e in a["events"]} == {"vn", "world"}
    assert [e["date"] for e in a["events"]] == sorted(e["date"] for e in a["events"])
    cpi = next(e for e in a["events"] if e["item"] == "vn_cpi_yoy" and not e["past"])
    assert cpi["days"] == 14 and cpi["prev"]["value"] == 3.1 and cpi["estimated"] and len(cpi["spark"]) == 3 and cpi["meaning"]
    done = next(e for e in a["events"] if e["item"] == "vn_cpi_yoy" and e["past"])
    assert done["value"] == 3.1 and done["name"] == "CPI T11/2026"
    pmi = next(e for e in a["events"] if e["item"] == "vn_pmi")
    assert pmi["big"] is False and all(e["value"] is None for e in a["events"] if e["item"] == "fomc")


def test_api_cac_tab_moi(client, db):
    put(MacroStore(db), obs("vn_cpi_yoy", [3.0, 3.2], 2026, 9))
    lab = client.get("/api/macro?region=vn").json()["lab"]
    assert lab["groups"][0]["keys"][0] == "vn_gdp_yoy" and lab["say"]["vn_pmi"] is None
    assert client.get("/api/macro/lab/vn_cpi_yoy").json()["points"][0] == ["2026-09-30", 3.0]
    assert client.get("/api/macro/lab/vnindex").status_code == 200
    assert client.get("/api/macro/lab/khong-co").status_code == 404
    assert client.get("/api/macro/heat?region=eu").status_code == 422
    assert client.get("/api/macro/heat?region=vn").json()["rows"][0]["key"] == "vn_cpi_yoy"
    assert client.get("/api/macro/agenda").json()["ahead"] == 60
