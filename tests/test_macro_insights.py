"""Vĩ mô Việt Nam bản nâng cấp 12/2026: số so cùng kỳ, khoảng 12 tháng, dữ liệu chậm cập nhật, độ phủ khoảng thời gian,
chuỗi so sánh, Bức tranh vĩ mô và Điểm nhấn (wyckoff/macro_view.py, macro_calendar.py, macro_insights.py). Không gọi mạng."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_calendar as mc
from wyckoff import macro_insights as mi
from wyckoff import macro_view as mv
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app


def monthly(series: str, values: list[float], year: int = 2024, month: int = 1, published: str = "2025-06-01"):
    out = []
    for i, v in enumerate(values):
        y, m = year + (month - 1 + i) // 12, (month - 1 + i) % 12 + 1
        out.append(Observation(series, period_end(y, m), v, "nso", published=published))
    return out


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


def test_so_cung_ky_va_khoang_mot_nam(store):
    store.save(monthly("vn_cpi_yoy", [float(i) for i in range(1, 15)]), fetched="2025-06-01")   # 01/2024 .. 02/2025
    c = mv.card(store, "vn_cpi_yoy", "2025-06-01")
    assert c["yoy"] == {"period": "2024-02-29", "value": 2.0, "change": 12.0}
    assert c["range12"] == {"min": 3.0, "max": 14.0, "avg": 8.5, "n": 12}
    assert c["spark_periods"][-1] == "2025-02-28" and len(c["spark_periods"]) == len(c["spark"])
    assert c["age_days"] == 0 and c["stale"] is False


def test_chuoi_ngay_cham_cap_nhat_va_lai_suat_dieu_hanh_khong(store):
    store.save([Observation("vn_central_rate", "2025-05-02", 25000, "sbv", published="2025-05-02"),
                Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16")], fetched="2025-05-02")
    assert mv.card(store, "vn_central_rate", "2025-05-08")["stale"] is False
    assert mv.card(store, "vn_central_rate", "2025-05-12")["stale"] is True
    refi = mv.card(store, "vn_refi_rate", "2025-05-12")
    assert refi["stale"] is False and refi["yoy"] is None


def test_ty_gia_so_cung_ky_dung_so_cuoi_thang_nam_truoc(store):
    store.save([Observation("vn_central_rate", d, v, "sbv", published=d) for d, v in
                (("2024-11-30", 25000), ("2025-10-31", 25400), ("2025-11-20", 25500))], fetched="2025-11-20")
    c = mv.card(store, "vn_central_rate", "2025-11-20")
    assert c["yoy"]["period"] == "2024-11-30" and c["yoy"]["change"] == 2.0


def test_khoang_dai_hon_lich_su_thi_bao(store):
    store.save(monthly("vn_pmi", [51.0, 52.0, 49.0], year=2024, month=11), fetched="2025-06-01")
    s = mv.series(store, "vn_pmi", "2025-06-01", start="2020-02", end="2025-01")
    assert s["shown"] == {"first": "2024-11", "last": "2025-01", "truncated": True}
    assert s["stats"]["avg"] == pytest.approx(50.6667) and s["stats"]["n"] == 3
    assert mv.series(store, "vn_pmi", "2025-06-01")["shown"]["truncated"] is False
    assert s["points"][0]["published"] == "2025-06-01"


def test_chuoi_so_sanh_va_base_100(store):
    store.save(monthly("vn_exports", [2.0, 4.0, 3.0]) + monthly("vn_cpi_yoy", [2.0, 4.0, 3.0]), fetched="2025-06-01")
    vni = mv.monthly_close([("2023-12-29", 900.0), ("2024-01-30", 1000.0), ("2024-01-31", 1100.0), ("2024-02-28", 1210.0)])
    assert vni == [{"period": "2023-12-31", "value": 900.0}, {"period": "2024-01-31", "value": 1100.0},
                   {"period": "2024-02-29", "value": 1210.0}]
    over = {"key": "vnindex", "name": "VN-Index", "unit": "điểm", "points": vni, "rebase": True}
    s = mv.series(store, "vn_exports", "2025-06-01", start="2024-01", overlay=over, base100=True)
    assert [p["period"] for p in s["overlay"]["points"]] == ["2024-01-31", "2024-02-29"]
    assert s["overlay"]["overlap"] == 2
    assert s["overlay"]["base"] == "2024-01"
    assert [p["idx"] for p in s["points"]] == [100.0, 200.0, 150.0]
    assert [p["idx"] for p in s["overlay"]["points"]] == [100.0, 110.0]
    # CPI là tỷ lệ %: không đưa về Base 100 dù được yêu cầu
    cpi = mv.series(store, "vn_cpi_yoy", "2025-06-01", start="2024-01", overlay=over, base100=True)
    assert cpi["rebase"] is False and cpi["overlay"]["base"] is None and "idx" not in cpi["points"][0]
    # theo năm không vẽ chuỗi so sánh
    assert mv.series(store, "vn_cpi_yoy", "2025-06-01", mode="year", overlay={"key": "x", "name": "x", "unit": "", "points": vni})["overlay"] is None


def test_ky_qua_ngay_du_kien_danh_dau_cham(store):
    store.save(monthly("vn_exports", [100.0], published="2024-02-06") + monthly("vn_imports", [90.0], published="2024-02-06"), fetched="2024-02-06")
    cal = mc.calendar(store, "vn", "2024-03-10")
    cards = [mv.card(store, k, "2024-03-10") for k in ("vn_trade_balance", "vn_exports", "vn_imports", "vn_cpi_yoy")]
    mc.mark_late(cards, cal)
    late = {c["key"]: c["late"] for c in cards}
    assert late["vn_exports"]["period"] == "2024-02-29" and late["vn_trade_balance"] and late["vn_imports"]
    assert late["vn_cpi_yoy"] is None
    missing = next(e for e in cal["recent"] if e["item"] == "vn_trade")
    assert missing["previous"] == {"period": "2024-01-31", "value": 10.0}      # kỳ trước của 02/2024: cán cân 01/2024
    assert missing["unit"] == "triệu USD"
    # kỳ 03/2024 sắp công bố: kỳ trước của nó (02/2024) chưa có số nên không kèm số của 01/2024
    up = next(e for e in cal["upcoming"] if e["item"] == "vn_trade")
    assert up["period"] == "2024-03-31" and "previous" not in up


def _cards(store, day, keys):
    return {k: mv.card(store, k, day) for k in keys}


def test_buc_tranh_vi_mo_tu_so_the(store):
    store.save(monthly("vn_pmi", [49.0, 51.0, 52.0]) + monthly("vn_cpi_yoy", [3.0, 3.2, 3.5]), fetched="2025-06-01")
    store.save([Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16"),
                Observation("vn_refi_rate", "2023-05-25", 5.0, "sbv", published="2023-05-24")], fetched="2023-06-16")
    cards = _cards(store, "2025-06-01", ["vn_pmi", "vn_cpi_yoy", "vn_refi_rate"])
    ps = {p["key"]: p for p in mi.pillars(cards, "2025-06-01")}
    assert ps["growth"]["lead"] == "vn_pmi" and ps["growth"]["state"]["label"] == "Mở rộng"
    assert ps["growth"]["sentence"].startswith("Trên ngưỡng 50 2 tháng liên tiếp")   # không nhắc lại số chính của thẻ
    assert ps["inflation"]["state"]["label"] == "Tăng 2 tháng" and "3,50%" not in ps["inflation"]["sentence"]
    assert ps["inflation"]["sentence"].startswith("Cao hơn tháng trước 0,30 điểm %") and "3,50%" in ps["inflation"]["detail"]
    assert ps["monetary"]["state"] == {"label": "Lãi suất điều hành giữ nguyên 24 tháng", "dir": "flat",
                                       "basis": ps["monetary"]["state"]["basis"]}
    assert ps["monetary"]["sentence"].startswith("Giữ nguyên từ 19/06/2023")
    assert "Không phản ánh lãi suất thị trường" in ps["monetary"]["state"]["basis"]
    assert "fx" not in ps                                 # chưa có tỷ giá, cán cân thì không có trụ cột
    assert all(p["summary"] is None for p in ps.values())


def test_diem_nhan_vuot_nguong_va_gioi_han(store):
    store.save(monthly("vn_pmi", [49.0, 48.0, 51.0], published="2024-04-02"), fetched="2024-04-02")
    cards = list(_cards(store, "2024-04-03", ["vn_pmi"]).values())
    hs = mi.highlights(cards, "2024-04-03")
    assert hs[0]["key"] == "vn_pmi" and hs[0]["kind"] == "threshold" and hs[0]["title"] == "PMI vượt lên ngưỡng 50"
    # chuỗi chậm cập nhật không lên điểm nhấn
    cards[0]["stale"] = True
    assert mi.highlights(cards, "2024-04-03") == []


def test_diem_nhan_dao_chieu():
    c = {"key": "vn_cpi_yoy", "name": "CPI", "unit": "%", "freq": "M", "change_kind": "pt", "step": False,
         "latest": {"period": "2025-05-31", "value": 3.0, "published": "2025-01-01", "published_est": False},
         "prev": {"period": "2025-04-30", "value": 3.4}, "change": -0.4, "extreme": None, "fresh": False,
         "spark": [3.0, 3.1, 3.2, 3.4, 3.0]}
    h = mi._highlight(c, "2025-06-30")
    assert h["kind"] == "reversal" and h["basis"] == "Sau 3 tháng tăng liên tiếp"


def test_api_vi_mo_co_buc_tranh_va_chi_so_con_lai(pg_env, db):
    MacroStore(db).save(monthly("vn_cpi_yoy", [3.0, 3.2]), fetched="2025-06-01")
    client = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    body = client.get("/api/macro?region=vn").json()
    assert {c["key"] for c in body["extra"]} == set(mv.CATALOG["vn"]) - set(mv.DEFAULTS["vn"])
    assert body["insights"]["pillars"][0]["key"] == "inflation"
    assert all("late" in c for c in body["indicators"])
    assert client.get("/api/macro?region=world").json()["insights"] is None
    assert client.get("/api/macro/series/vn_cpi_yoy?overlay=khong-co").status_code == 422
    # Base 100 cho chuỗi tỷ lệ %: từ chối thay vì trả số vô nghĩa
    assert client.get("/api/macro/series/vn_cpi_yoy?overlay=vnindex&base100=true").status_code == 422
    MacroStore(db).save(monthly("vn_exports", [100.0, 120.0]) + monthly("vn_imports", [80.0, 100.0]), fetched="2025-06-01")
    s = client.get("/api/macro/series/vn_exports?overlay=vn_imports&base100=true").json()
    assert s["overlay"]["key"] == "vn_imports" and s["points"][0]["idx"] == 100.0 and s["overlay"]["points"][1]["idx"] == 125.0


def test_do_moi_theo_tan_suat(store):
    """Chuỗi tháng quá ngày công bố thường lệ của kỳ sau: late; vừa công bố: new; lãi suất điều hành: effective; chưa
    có số: empty. Thẻ có lịch sử (kỳ đầu, số kỳ) để khóa khoảng dài hơn lịch sử."""
    store.save(monthly("vn_exports", [100.0, 110.0], published="2024-02-06"), fetched="2024-02-06")
    late = mv.card(store, "vn_exports", "2024-04-20")
    assert late["freshness"]["state"] == "late" and late["freshness"]["next_period"] == "2024-03-31"
    assert mv.card(store, "vn_exports", "2024-02-10")["freshness"]["state"] == "new"
    assert late["history"] == {"first": "2024-01", "n": 2} and late["rebase"] is True
    assert mv.card(store, "vn_deposit_12m", "2024-04-20")["freshness"]["state"] == "empty"
    store.save([Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", "2023-06-16")], fetched="2023-06-16")
    assert mv.card(store, "vn_refi_rate", "2026-12-18")["freshness"]["state"] == "effective"


def test_thong_ke_co_binh_quan_khi_co_so(store):
    """Hồi quy: ô Bình quân không được trống khi khoảng có số; tính trên đúng khoảng đã chọn."""
    store.save(monthly("vn_pmi", [48.0, 50.0, 52.0, 54.0]), fetched="2025-06-01")
    s = mv.series(store, "vn_pmi", "2025-06-01", start="2024-02", end="2024-03")
    assert s["stats"]["avg"] == 51.0 and s["stats"]["n"] == 2
    assert s["stats"]["min"]["value"] == 50.0 and s["stats"]["max"]["value"] == 52.0 and s["stats"]["change"] == 2.0


def test_diem_nhan_khong_trong_khi_it_tin_hieu(store):
    """Không có tín hiệu đặc biệt: vẫn có tới 3 dòng thay đổi gần nhất của chỉ số còn mới; chỉ số chậm cập nhật vào
    `waiting`, không lên điểm nhấn."""
    store.save(monthly("vn_cpi_yoy", [3.0, 3.1, 3.0, 3.1], published="2024-05-01")
               + monthly("vn_pmi", [51.0, 51.5, 51.2, 51.4], published="2024-05-01")
               + monthly("vn_exports", [100.0, 101.0, 100.5, 101.2], published="2024-05-01"), fetched="2024-05-01")
    day = "2024-05-12"
    cards = [mv.card(store, k, day) for k in ("vn_cpi_yoy", "vn_pmi", "vn_exports")]
    cards[0]["freshness"] = {"state": "late", "expected": "2024-05-06", "next_period": "2024-05-31"}
    hl = mi.highlights(cards, day)
    assert 1 <= len(hl) <= 3 and all(h["key"] != "vn_cpi_yoy" for h in hl)
    assert any(h["kind"] == "latest" and "+" not in h["title"] for h in hl)
    assert [w["key"] for w in mi.waiting(cards)] == ["vn_cpi_yoy"]


def test_dat_so_theo_thang_cong_bo(store):
    """align=published: số tháng 1 công bố 06/02 nằm ở tháng 2; không số nào đứng trước ngày công bố của nó."""
    obs = [Observation("vn_cpi_yoy", period_end(2024, m), 3.0 + m / 10, "nso", published=f"2024-{m + 1:02d}-06")
           for m in (1, 2, 3)]
    store.save(obs, fetched="2024-05-01")
    s = mv.series(store, "vn_cpi_yoy", "2024-05-01", align="published")
    assert s["align"] == "published"
    assert [(p["period"], p["data_period"]) for p in s["points"]] == [
        ("2024-02-29", "2024-01-31"), ("2024-03-31", "2024-02-29"), ("2024-04-30", "2024-03-31")]
    assert all(p["published"][:7] == p["period"][:7] for p in s["points"])
    assert mv.series(store, "vn_cpi_yoy", "2024-05-01")["align"] == "period"


def test_diem_nhan_bo_ky_du_lieu_cu(store):
    """USD/VND bình quân tháng 8 (IMF trễ hơn 2 tháng) cao nhất 24 tháng nhưng tới tháng 12 đã là số cũ: không lên điểm
    nhấn dù thẻ chưa bị coi là chậm cập nhật."""
    months = [(2024 + (8 + i) // 12, (8 + i) % 12 + 1) for i in range(24)]     # 09/2024 ... 08/2026
    store.save([Observation("vn_usd_avg", period_end(y, m), 24000.0 + i * 10, "imf", published="2026-11-14")
                for i, (y, m) in enumerate(months)], fetched="2026-11-14")
    c = mv.card(store, "vn_usd_avg", "2026-12-18")
    assert c["latest"]["period"] == "2026-08-31" and c["extreme"] and c["freshness"]["state"] != "late"
    assert mi.highlights([c], "2026-12-18") == []
    # cùng số, xem ngày 15/10 (kỳ tháng 8 còn trong 62 ngày) thì vẫn là điểm nhấn
    assert mi.highlights([c], "2026-10-15")[0]["kind"] == "extreme"


def test_xep_hang_uu_tien_chi_so_quan_trong_va_moi():
    def card(key, name, published, extreme=True):
        return {"key": key, "name": name, "unit": "%", "freq": "M", "change_kind": "pt", "step": False,
                "latest": {"period": "2026-11-30", "value": 3.0, "published": published, "published_est": False},
                "prev": {"period": "2026-10-31", "value": 2.9}, "change": 0.1, "fresh": False, "streak": None,
                "extreme": {"kind": "max", "n": 24} if extreme else None, "spark": [2.0 + i / 20 for i in range(24)],
                "freshness": {"state": "current"}}
    hs = mi.highlights([card("vn_deposit_12m", "Huy động", "2026-12-16"), card("vn_cpi_yoy", "CPI", "2026-12-06")],
                       "2026-12-18")
    assert [h["key"] for h in hs] == ["vn_cpi_yoy", "vn_deposit_12m"]
    assert hs[0]["title"] == "CPI lên cao nhất 24 tháng" and hs[0]["period"] == "2026-11-30"


def test_tien_te_khong_ket_luan_khi_lien_ngan_hang_cu(store):
    store.save([Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16"),
                Observation("vn_interbank_on", "2026-11-19", 4.68, "sbv", published="2026-11-19")], fetched="2026-11-19")
    cards = _cards(store, "2026-12-18", ["vn_refi_rate", "vn_interbank_on"])
    m = {p["key"]: p for p in mi.pillars(cards, "2026-12-18")}["monetary"]
    assert "chưa cập nhật" in m["sentence"] and "chi phí vốn thực tế" in m["detail"]
    imp = mi.impact([m], cards)[0]
    assert imp["kind"] == "mechanism" and imp["watch"] and imp["risk"]
    assert {e["key"]: e["outdated"] for e in imp["evidence"]} == {"vn_refi_rate": False, "vn_interbank_on": True}


def test_so_sanh_bao_khoang_thieu_va_base100_bo_qua_ky_goc_bang_0(store):
    """Chuỗi so sánh thiếu tháng 9, 10: `gaps` ghi đoạn thiếu. Base 100 lấy tháng đầu cả hai chuỗi cùng có số dương;
    không có tháng nào như vậy thì không có `idx`."""
    obs = [Observation("vn_exports", period_end(2026, m), 100.0 + m, "nso", published=f"2026-{m:02d}-28") for m in range(6, 12)]
    obs += [Observation("vn_imports", period_end(2026, m), v, "nso", published=f"2026-{m:02d}-28")
            for m, v in ((6, 0.0), (7, 90.0), (8, 95.0), (11, 99.0))]
    store.save(obs, fetched="2026-12-01")
    o = mv.series(store, "vn_imports", "2026-12-01")
    over = {"key": "vn_imports", "name": o["name"], "unit": o["unit"], "points": o["points"], "rebase": True, "freq": "M"}
    s = mv.series(store, "vn_exports", "2026-12-01", overlay=over, base100=True)
    assert s["overlay"]["gaps"] == [{"from": "2026-09", "to": "2026-10"}] and s["gaps"] == []
    assert s["overlay"]["base"] == "2026-07"                     # tháng 6 nhập khẩu bằng 0: không làm kỳ gốc
    assert s["points"][1]["idx"] == 100.0 and s["overlay"]["points"][1]["idx"] == 100.0
    zero = {**over, "points": [{"period": "2026-06-30", "value": 0.0}]}
    s0 = mv.series(store, "vn_exports", "2026-12-01", overlay=zero, base100=True)
    assert s0["overlay"]["base"] is None and all("idx" not in p for p in s0["points"])


def test_gdp_theo_quy_khong_tao_so_thang(store):
    store.save([Observation("vn_gdp_yoy", period_end(2026, m), 7.0 + m / 10, "nso", published=f"2026-{m + 1:02d}-06")
                for m in (3, 6, 9)], fetched="2026-12-01")
    s = mv.series(store, "vn_gdp_yoy", "2026-12-01")
    assert [p["period"] for p in s["points"]] == ["2026-03-31", "2026-06-30", "2026-09-30"] and s["gaps"] == []


def test_phep_bien_doi_va_mua_vu(store):
    obs = [Observation("vn_exports", period_end(y, m), 100.0 * (y - 2020) + m, "nso", published=f"{y}-{m:02d}-28")
           for y in range(2021, 2027) for m in range(1, 13) if (y, m) <= (2026, 11)]
    store.save(obs, fetched="2026-12-18")
    yoy = mv.series(store, "vn_exports", "2026-12-18", start="2026-01", end="2026-11", transform="yoy")
    assert yoy["unit"] == "%" and yoy["transform"]["label"] == "So cùng kỳ" and len(yoy["points"]) == 11
    assert yoy["points"][0]["value"] == round((601 / 501 - 1) * 100, 4)          # 01/2026 so với 01/2025
    ytd = mv.series(store, "vn_exports", "2026-12-18", start="2026-03", end="2026-03", transform="ytd")
    assert ytd["points"][0]["value"] == 601 + 602 + 603                         # lũy kế tính cả tháng trước khoảng
    s = mv.series(store, "vn_exports", "2026-12-18", transform="season")
    labels = [line["label"] for line in s["season"]["lines"]]
    assert labels == ["Năm 2026", "Năm 2025", "Bình quân 3 năm 2023–2025", "Bình quân 5 năm 2021–2025"]
    assert s["season"]["lines"][0]["values"][11] is None                          # tháng 12/2026 chưa có số
    with pytest.raises(ValueError):
        mv.series(store, "vn_refi_rate", "2026-12-18", transform="yoy")          # mức điều hành: không biến đổi


def test_heatmap_quy_khong_tao_so_thang_va_khong_nhin_tuong_lai(store):
    store.save([Observation("vn_gdp_yoy", period_end(2026, m), 7.0, "nso", published=f"2026-{m + 1:02d}-06")
                for m in (3, 6, 9)]
               + [Observation("vn_cpi_yoy", period_end(2026, m), float(m), "nso", published=f"2026-{m + 1:02d}-06")
                  for m in range(1, 12)], fetched="2026-12-18")
    hm = mv.heatmap(store, "2026-12-18", months=12)
    assert hm["months"][-1] == "2026-11"
    gdp = next(r for r in hm["rows"] if r["key"] == "vn_gdp_yoy")
    cells = {c["period"]: c for c in gdp["cells"]}
    assert cells["2026-08"] == {"period": "2026-08", "na": True} and cells["2026-09"]["value"] == 7.0
    cpi = {c["period"]: c for c in next(r for r in hm["rows"] if r["key"] == "vn_cpi_yoy")["cells"]}
    assert cpi["2026-03"]["tone"] is None                     # dưới 6 kỳ: chưa đủ để nói cao, thấp
    # màu tháng 6 chỉ dùng số tới tháng 6: thêm số tháng sau không đổi màu tháng 6
    tone6 = cpi["2026-06"]["tone"]
    store.save([Observation("vn_cpi_yoy", period_end(2026, 11), 100.0, "nso", published="2026-12-19")], fetched="2026-12-19")
    later = {c["period"]: c for c in next(r for r in mv.heatmap(store, "2026-12-20", months=12)["rows"]
                                          if r["key"] == "vn_cpi_yoy")["cells"]}
    assert later["2026-06"]["tone"] == tone6
    # ba cách xem cũng không nhìn tương lai; chưa đủ 12 kỳ thì không có bách phân vị
    assert later["2026-06"]["tone_change"] == cpi["2026-06"]["tone_change"]
    assert cpi["2026-11"]["pct"] is None and cpi["2026-11"]["tone_pct"] is None
    assert cpi["2026-11"]["tone_change"] == 1 and cpi["2026-02"]["tone_change"] is None   # tăng 1 đều: bằng trung vị
    assert gdp["group"] == "growth" and next(r for r in hm["rows"] if r["key"] == "vn_cpi_yoy")["group"] == "inflation"


def test_ty_gia_cu_khong_ket_luan_chieu(store):
    store.save([Observation("vn_central_rate", f"2026-{m:02d}-15", 25000.0 + m * 50, "sbv", published=f"2026-{m:02d}-15")
                for m in range(1, 12)] + [Observation("vn_central_rate", "2025-11-15", 24500.0, "sbv", published="2025-11-15"),
                                          Observation("vn_central_rate", "2026-11-20", 25600.0, "sbv", published="2026-11-20")],
               fetched="2026-11-20")
    fx = {p["key"]: p for p in mi.pillars(_cards(store, "2026-12-18", ["vn_central_rate"]), "2026-12-18")}["fx"]
    assert fx["state"]["label"] == "Chờ cập nhật" and "tăng" not in fx["sentence"]
    assert "20/11/2026" in fx["sentence"] and "không phải hiện tại" in fx["detail"]
    fresh = {p["key"]: p for p in mi.pillars(_cards(store, "2026-11-21", ["vn_central_rate"]), "2026-11-21")}["fx"]
    assert fresh["state"]["label"] == "Tỷ giá tăng" and "25.600" not in fresh["sentence"]


def test_diem_nhan_gop_xuat_nhap_khau_cung_ky():
    def card(key, name, value, prev, extreme=None):
        return {"key": key, "name": name, "unit": "triệu USD", "freq": "M", "change_kind": "pct", "step": False,
                "latest": {"period": "2026-11-30", "value": value, "published": "2026-12-06", "published_est": False},
                "prev": {"period": "2026-10-31", "value": prev}, "change": (value / prev - 1) * 100 if prev else None,
                "fresh": True, "streak": None, "extreme": extreme, "spark": [prev] * 23 + [value],
                "freshness": {"state": "current"}}
    cards = [card("vn_exports", "Xuất khẩu", 65320, 61000, {"kind": "max", "n": 24}),
             card("vn_imports", "Nhập khẩu", 61080, 55500, {"kind": "max", "n": 24}),
             card("vn_trade_balance", "Cán cân thương mại", 4240, 5500)]
    cards[2]["change_kind"] = "abs"
    hs = mi.highlights(cards, "2026-12-08")
    trade = [h for h in hs if h["theme"] == "trade"]
    assert len(trade) == 1 and trade[0]["kind"] == "group"
    assert trade[0]["title"] == ("Xuất khẩu và nhập khẩu cùng lên cao nhất 24 tháng, nhưng xuất siêu thu hẹp do nhập "
                                 "khẩu tăng nhiều hơn xuất khẩu")
    assert set(trade[0]["keys"]) == {"vn_exports", "vn_imports", "vn_trade_balance"}
    assert "65,32 tỷ USD" in trade[0]["basis"] and "thặng dư 4,24 tỷ USD" in trade[0]["basis"]
