"""Trang Vĩ mô Thế giới V1.0 (#83): mô hình thống nhất, Bức tranh, Heatmap, so sánh (wyckoff/macro_world.py),
lịch theo giờ Việt Nam (wyckoff/macro_calendar.py) và route /api/macro/world/series. Không gọi mạng."""
from __future__ import annotations

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from wyckoff import macro_calendar as mc
from wyckoff import macro_view as mv
from wyckoff import macro_world as mw
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app


def daily(series: str, start: str, values: list[float], published: str = "2026-12-18") -> list[Observation]:
    """Mỗi giá trị một ngày làm việc (bỏ thứ Bảy, Chủ nhật) từ `start`."""
    out, d, i = [], date.fromisoformat(start), 0
    while i < len(values):
        if d.weekday() < 5:
            out.append(Observation(series, d.isoformat(), values[i], "fred", published=published))
            i += 1
        d += timedelta(days=1)
    return out


def monthly(series: str, values: list[float], year: int = 2025, month: int = 1, published: str = "2026-12-18"):
    out = []
    for i, v in enumerate(values):
        y, m = year + (month - 1 + i) // 12, (month - 1 + i) % 12 + 1
        out.append(Observation(series, period_end(y, m), v, "fred", published=published))
    return out


@pytest.fixture
def store(db) -> MacroStore:
    return MacroStore(db)


def test_khoang_so_sanh_chuoi_ngay_va_bps(store):
    # lãi suất giữ 4,00 rồi tăng 25 bps: phiên cuối không đổi so phiên trước, nhưng tăng trong 1 tuần, 1 tháng
    vals = [4.0] * 60 + [4.25] * 3
    store.save(daily("us_fed_rate", "2026-09-01", vals), fetched="2026-12-18")
    rows = mv._rows(store, mv.INDICATORS["us_fed_rate"], "2026-12-18")
    h = mw.horizons(rows, "us_fed_rate")
    assert h["1d"]["change"] == 0.0
    assert h["1w"]["change"] == 0.25 and h["1m"]["change"] == 0.25
    assert h["1y"] is None                      # chưa có số một năm trước: không lấy số gần nhất xa hơn
    m = mw.metric(store, mv.card(store, "us_fed_rate", "2026-12-18"), "2026-12-18")
    assert m["latest_value"] == 4.25 and m["change"] == 0.0 and m["change_basis"] == "phiên liền trước"
    assert m["rate"] is True                    # giao diện viết bps: 0,25 điểm % = 25 bps
    assert m["trend"]["basis"] == "bình quân tháng"   # xu hướng ghi rõ cơ sở, khác thay đổi theo phiên


def test_ky_chua_hoan_tat_khong_vao_xu_huong(store):
    # tháng 12 chưa hết: bình quân tháng 12 tạm tính, xu hướng chỉ xét tháng đã kết thúc
    store.save(daily("us_10y", "2026-09-01", [4.0] * 22 + [4.2] * 21 + [4.4] * 20 + [3.0] * 5), fetched="2026-12-18")
    rows = mv._rows(store, mv.INDICATORS["us_10y"], "2026-12-18")
    assert mw.partial_month("us_10y", rows, "2026-12-18") is True
    t = mw.trend(rows, "us_10y", "2026-12-18")
    assert t["through"] == "2026-11-30" and t["dir"] == "up"


def test_chuoi_thang_khong_co_bien_dong_ngay_va_thieu_ky(store):
    store.save(monthly("us_unrate", [4.0, 4.1, 4.2, 4.3]), fetched="2026-12-18")
    rows = mv._rows(store, mv.INDICATORS["us_unrate"], "2026-12-18")
    h = mw.horizons(rows, "us_unrate")
    assert h["1d"] is None and h["1w"] is None
    assert h["1m"]["change"] == 0.1 and h["3m"]["change"] == 0.3
    # tháng liền trước thiếu số: không so với tháng gần nhất có số, không coi là 0
    gap = mw.horizons([rows[0], rows[2]], "us_unrate")
    assert gap["1m"] is None


def test_phan_tram_thay_doi_va_chia_cho_0():
    assert mv.change(100.0, 102.5, "pct") == 2.5
    assert mv.change(0.0, 1.0, "pct") is None


def test_phan_vi_lich_su():
    assert mw.percentile([1, 2, 3, 4], 4) == 87.5
    assert mw.percentile([2, 2, 2, 2], 2) == 50.0
    rows = [{"period": (date(2022, 1, 3) + timedelta(days=i)).isoformat(), "value": float(i)} for i in range(400)]
    p = mw.pct5y(rows, "us_10y")
    assert p["n"] == 400 and p["pct"] > 99
    assert mw.pct5y(rows[:100], "us_10y") is None      # dưới 250 phiên: chưa đủ để nói vị trí lịch sử


def test_chenh_lech_loi_suat_chi_tinh_ngay_cung_co_so(store):
    store.save(daily("us_10y", "2026-12-01", [4.5, 4.6, 4.7]) + daily("us_2y", "2026-12-02", [4.0, 4.1]),
               fetched="2026-12-18")
    c = mv.card(store, "us_10y2y", "2026-12-18")
    assert c["latest"]["period"] == "2026-12-03" and c["latest"]["value"] == 0.6
    assert c["prev"]["value"] == 0.6     # 02/12: 4,6 − 4,0; ngày 01/12 thiếu US2Y nên không có điểm


def test_do_moi_chuoi_ngay(store):
    store.save(daily("usd_broad", "2026-11-02", [20.0, 21.0], published="2026-11-03"), fetched="2026-11-03")
    c = mv.card(store, "usd_broad", "2026-12-18")
    assert c["freshness"]["state"] == "stale"


def test_gop_theo_tuan_thang_va_ky_dang_chay():
    rows = [{"period": f"2026-12-{d:02d}", "value": float(d)} for d in (1, 2, 3, 4, 7, 8, 15)]
    week = mw.resample(rows, "usd_broad", "week", "2026-12-16")
    assert [p["period"] for p in week] == ["2026-12-06", "2026-12-13", "2026-12-20"]
    assert week[0]["value"] == 4.0 and week[-1].get("partial") is True
    month = mw.resample(rows, "us_10y", "month", "2026-12-16")    # lợi suất: bình quân tháng
    assert month[0]["value"] == round(sum(r["value"] for r in rows) / len(rows), 4) and month[0]["partial"]
    # chuỗi tháng xem theo ngày không tạo điểm ngày
    m = [{"period": "2026-10-31", "value": 4.0}, {"period": "2026-11-30", "value": 4.1}]
    assert mw.resample(m, "us_unrate", "day", "2026-12-16") == m


def test_so_sanh_base100_va_ngay_quan_sat_that(store):
    store.save(daily("brent", "2026-12-01", [80.0, 84.0, 88.0]) + monthly("us_unrate", [4.0, 4.1], 2026, 10),
               fetched="2026-12-18")
    out = mw.series(store, ["brent", "us_unrate"], "2026-12-18", start="2026-11-01", base100=True)
    brent, unrate = out["series"]
    assert [p["period"] for p in unrate["points"]] == ["2026-11-30"]    # không kéo về ngày của chuỗi kia
    assert unrate["base_invalid"] is True and "idx" not in unrate["points"][0]   # tỷ lệ %: không đưa về 100
    assert brent["points"][0]["idx"] == 100.0 and brent["points"][-1]["idx"] == 110.0
    assert brent["stats"]["max"]["value"] == 88.0 and brent["stats"]["median"] == 84.0


def test_buc_tranh_can_du_nhom_moi_ket_luan():
    def card(key, value, h):
        return {"key": key, "name": key, "unit": "%", "change_kind": "pt", "freq": "D", "latest": {"value": value,
                "period": "2026-12-16"}, "freshness": {"state": "current"},
                "world": {"horizons": h}}
    cards = {"us_10y": card("us_10y", 4.9, {"1m": {"change": 0.3}})}
    p = mw.pulse(cards, [], "2026-12-18", None)
    assert p["overall"] is None and p["groups"][0]["state"] == "pressure"
    assert "15 bps" in p["groups"][0]["basis"]


def test_gio_cong_bo_doi_sang_gio_viet_nam_theo_dst():
    winter = mc.release_time(mc.ITEMS["us_unrate"], "2027-01-08")
    summer = mc.release_time(mc.ITEMS["us_unrate"], "2027-07-02")
    assert winter["local_time"] == "20:30" and summer["local_time"] == "19:30"
    fomc = mc.release_time(mc.ITEMS["fomc"], "2027-03-17")      # sau khi Mỹ đổi giờ mùa hè (14/03/2027)
    assert fomc["local_date"] == "2027-03-18" and fomc["local_time"] == "01:00"
    assert mc.release_time(mc.ITEMS["vn_cpi_yoy"], "2027-01-06") == {}   # chỉ biết ngày: không tự tạo giờ


@pytest.fixture
def client(pg_env) -> TestClient:
    return TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))


def test_api_the_gioi(client, db):
    MacroStore(db).save(daily("us_fed_rate", "2026-09-01", [4.0] * 63), fetched="2026-12-18")
    body = client.get("/api/macro?region=world").json()
    assert body["world"]["pulse"]["groups"][0]["key"] == "monetary"
    fed = next(c for c in body["indicators"] if c["key"] == "us_fed_rate")
    assert fed["world"]["latest_value"] == 4.0
    r = client.get("/api/macro/world/series", params={"keys": "us_fed_rate,us_10y", "res": "week"})
    assert r.status_code == 200 and r.json()["series"][0]["points"]
    assert client.get("/api/macro/world/series", params={"keys": "khong_co"}).status_code == 404
    assert client.get("/api/macro/world/series", params={"keys": "brent", "start": "2026-13-01"}).status_code == 422
    assert client.get("/api/macro/world/series", params={"keys": "brent", "res": "phut"}).status_code == 422
    vn = client.get("/api/macro?region=vn").json()
    assert vn["world"] is None          # trang Việt Nam không đổi


# ---------------------------------------------------------------- V1.1: lỗi dữ liệu P0

def _card(key, value, period, unit, h=None, freq="M", kind="pct", step=False):
    return {"key": key, "name": key, "unit": unit, "change_kind": kind, "freq": freq, "step": step,
            "latest": {"value": value, "period": period}, "freshness": {"state": "current"},
            "world": {"horizons": h or {}, "rate": False}}


def test_nhom_gia_dau_theo_nguong_brent():
    def group(change):
        cards = {"brent": _card("brent", 80.0, "2026-12-16", "USD/thùng", {"1m": {"change": change}}, freq="D")}
        return mw.pulse(cards, [], "2026-12-18", None)["groups"][0]
    up, down, flat = group(12.0), group(-12.0), group(2.0)
    assert (up["key"], up["label"], up["lead"], up["drivers"]) == ("commodities", "Giá dầu", "brent", ["brent"])
    assert [g["state"] for g in (up, down, flat)] == ["pressure", "support", "neutral"]
    assert up["headline"].startswith("Dầu Brent tăng 12") and flat["headline"] == "Giá dầu ít biến động"
    assert mw.pulse({"wti": _card("wti", 75.0, "2026-12-16", "USD/thùng")}, [], "2026-12-18", None)["groups"] == []


def test_tac_dong_kinh_te_tach_khoi_chieu_so_hoc():
    # USD tăng là chiều số học "up" nhưng tác động tới Việt Nam là gây áp lực; dưới ngưỡng thì trung tính
    up = mw.impact({"usd_broad": _card("usd_broad", 125.2, "2026-12-11", "chỉ số", {"1m": {"change": 2.5}}, "D")}, {})[0]
    assert up["direction"] == "up" and up["effect"] == "pressure" and up["flow"][0] == "USD mạnh lên"
    calm = mw.impact({"usd_broad": _card("usd_broad", 125.2, "2026-12-11", "chỉ số", {"1m": {"change": 0.3}}, "D")}, {})[0]
    assert calm["effect"] == "neutral" and calm["level"] == 1


def test_canh_bao_lech_ngay_quan_sat():
    usd = _card("usd_broad", 125.2, "2026-12-11", "chỉ số", {"1m": {"change": 2.5}}, "D")
    vn = _card("vn_central_rate", 25100.0, "2026-11-20", "VND", freq="D")
    vn["name"] = "Tỷ giá trung tâm"
    rows = [{"period": "2026-11-19", "value": 123.0}, {"period": "2026-11-20", "value": 123.6},
            {"period": "2026-12-11", "value": 125.2}]
    r = mw.impact({"usd_broad": usd}, {"vn_central_rate": vn}, lambda k: rows)[0]
    assert r["vn"]["sync"]["warn"] is True and r["vn"]["sync"]["gap_days"] == 21
    assert r["vn"]["world_at_vn"] == {"period": "2026-11-20", "value": 123.6}   # số thế giới tại ngày của số Việt Nam
    # lãi suất điều hành giữ nguyên tới lần đổi sau: ngày áp dụng không phải ngày quan sát, không cảnh báo lệch
    fed = _card("us_fed_rate", 4.14, "2026-12-16", "%", {"3m": {"change": 0.51}}, "D", "pt")
    refi = _card("vn_refi_rate", 4.5, "2023-06-19", "%", freq="D", kind="pt", step=True)
    r = mw.impact({"us_fed_rate": fed}, {"vn_refi_rate": refi})[0]
    assert r["vn"]["sync"]["warn"] is False and r["vn"]["sync"]["kind"] == "effective"


def test_fomc_cung_mot_moc_gio_viet_nam(store):
    # 14:00 ngày 27/01/2027 giờ New York là 02:00 ngày 28/01 giờ Việt Nam: số ngày còn lại, câu ở Bức tranh và đồng hồ
    # đếm ngược cùng dùng mốc giờ Việt Nam; không đổi múi giờ hai lần
    cal = mc.calendar(store, "world", "2026-12-18", ahead=mc.WORLD_AHEAD, back=mc.WORLD_BACK)
    fomc = next(e for e in cal["upcoming"] if e["item"] == "fomc")
    assert fomc["date"] == "2027-01-27" and fomc["local_date"] == "2027-01-28" and fomc["local_time"] == "02:00"
    assert fomc["days"] == 41
    assert fomc["at_local"] == "2027-01-28T02:00:00+07:00"
    assert mw.fomc_when(fomc) == "02:00 ngày 28/01/2027 giờ Việt Nam (14:00 ngày 27/01/2027 giờ New York)"


def test_moi_chi_so_cua_lan_cong_bo_co_so_rieng(store):
    # báo cáo việc làm: NFP là thay đổi số việc làm, thất nghiệp là tỷ lệ; không dùng một số cho cả báo cáo
    store.save(monthly("us_payrolls", [159000, 159144, 159138], 2026, 9) +
               monthly("us_unrate", [4.2, 4.1, 4.0], 2026, 9), fetched="2026-12-18")
    m = {x["key"]: x for x in mw.release_metrics(store, "us_unrate", "2026-11-30", "2026-12-18")}
    assert m["us_nfp"]["value"] == -6.0 and m["us_nfp"]["unit"] == "nghìn việc làm"
    assert m["us_nfp"]["prev"] == {"period": "2026-10-31", "value": 144.0}
    assert m["us_unrate"]["value"] == 4.0 and m["us_unrate"]["prev"]["value"] == 4.1
    # kỳ chưa công bố: chưa có số, không lấy số kỳ khác thay vào
    later = {x["key"]: x for x in mw.release_metrics(store, "us_unrate", "2026-12-31", "2026-12-18")}
    assert later["us_unrate"]["value"] is None and later["us_unrate"]["prev"]["period"] == "2026-11-30"
    # số sửa sau lần công bố đầu
    store.save([Observation("us_unrate", "2026-11-30", 4.1, "fred", published="2026-12-20")], fetched="2026-12-20")
    m = {x["key"]: x for x in mw.release_metrics(store, "us_unrate", "2026-11-30", "2026-12-21")}
    assert m["us_unrate"]["revised"] is True and m["us_unrate"]["value"] == 4.1


def test_nhan_trang_thai_chung_va_tieu_de():
    assert [mw.regime(s, p)["label"] for s, p in ((0, 4), (1, 3), (3, 1), (2, 3), (0, 1))] == \
        ["Áp lực cao", "Thận trọng", "Thuận lợi", "Phân hóa", "Trung tính"]
    assert mw.headline(["USD mạnh lên", "Fed tăng lãi suất"]) == "USD mạnh lên, Fed tăng lãi suất"
