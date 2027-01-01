"""Số liệu trang Phương pháp Wyckoff (wyckoff/web/wyckoff_pro.py, docs/handoff-dashboard.md#trang-phương-pháp-wyckoff)."""
from __future__ import annotations

import copy
from datetime import date
from typing import Any

import pytest

from tests.test_accounts import new_user
from tests.test_symbol_views import SYMBOLS, site  # noqa: F401 - fixture
from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation
from wyckoff.web import wyckoff_pro as wp
from wyckoff.web.viewmodel import build_view

RNG = {"i0": 0, "support": 20.0, "resistance": 22.1}


def bar(t: str, o: float, h: float, low: float, c: float, v: int = 100) -> dict[str, Any]:
    return {"t": t, "o": o, "h": h, "l": low, "c": c, "v": v, "vr": 1.0}


def closes(*cs: float) -> list[dict[str, Any]]:
    return [bar(f"2026-01-{i + 1:02d}", c, c, c, c) for i, c in enumerate(cs)]


@pytest.fixture(scope="module")
def demo() -> dict[str, Any]:
    result = analyze(make_wyckoff_accumulation(), load_config("config/v3.yaml"))
    return {"result": result, "view": build_view(result, build_payload(result, "DEMO", None), "DEMO", "1D")}


def test_du_so_lieu_va_khong_sua_view(demo):
    view = demo["view"]
    before = copy.deepcopy(view)
    pro = wp.build_pro(view)
    assert view == before                                                    # lớp chỉ ghi nhận
    last, prev = view["bars"][-1], view["bars"][-2]
    assert pro["quote"]["price"] == last["c"] and pro["quote"]["change"] == round(last["c"] - prev["c"], 2)
    assert pro["quote"]["date"] == view["as_of"] == last["t"]
    assert pro["phase"] in ("A", "B", "C", "D", "E", None) and pro["phase_title"] and pro["stage"] == view["stage"]["title"]
    assert [t["key"] for t in pro["topics"]] == ["phase", "volume", "scenario"] and all(t["title"] and t["text"] for t in pro["topics"])
    assert [s["id"] for s in pro["scenarios"]] == ["down", "up"] and sum(s["score"] for s in pro["scenarios"]) == 100
    assert pro["scenarios"][0]["score"] == wp.SCORE_BASE + sum(f["down"] for f in pro["factors"])
    assert pro["lead"]["score"] == max(s["score"] for s in pro["scenarios"]) and set(pro["kinds"]) >= {e["kind"] for e in pro["events"]}
    assert pro["down_share"] + pro["up_share"] <= 101
    for level in pro["levels"]:
        assert level["pct"] == round((level["price"] / last["c"] - 1) * 100, 2)


def test_su_kien_bo_nhan_bac_bo_moi_nhat_truoc(demo):
    view = copy.deepcopy(demo["view"])
    shown = wp.build_pro(view)["events"]
    assert shown and [e["date"] for e in shown] == sorted((e["date"] for e in shown), reverse=True)
    for e in view["chart_events"]:
        e["status"] = "rejected"
    assert wp.build_pro(view)["events"] == []
    view["chart_events"] = [{"kind": "SC", "t": view["bars"][-1]["t"], "i": len(view["bars"]) - 1, "price": 10.0, "above": False, "current": False, "status": "potential"}]
    e = wp.build_pro(view)["events"][0]
    assert (e["label"], e["name"], e["note"]) == ("SC?", "Cao trào bán", "Chờ xác nhận")
    assert "vẫn cần xác nhận" in wp.build_pro(view)["summary"]


def test_phien_thoat_cua_khung_dang_ve():
    from tests.test_range_anchor import FAIL, RETEST, V3, _frame

    result = analyze(_frame(RETEST + FAIL), V3)
    view = build_view(result, build_payload(result, "AAA"), "AAA", "1D")
    rng = next(r for r in view["ranges"] if r["drawn"])
    out = wp.box_exit(result, view)
    assert out is not None and out["direction"] == "down" and out["date"] == view["bars"][out["i"]]["t"]
    assert view["bars"][out["i"]]["c"] < rng["support"] and rng["i0"] < out["i"] < len(view["bars"])
    # Cắt ngay trước phiên xác nhận thoát: khung còn hiệu lực, chưa có phiên thoát
    known = next(r.end_confirmed_idx for r in result.ranges if r.range_id == rng["id"])
    before = analyze(_frame(RETEST + FAIL).iloc[:known], V3)
    assert wp.box_exit(before, build_view(before, build_payload(before, "AAA"), "AAA", "1D")) is None


def test_khong_co_khung_thi_khong_co_phien_thoat(demo):
    view = {**demo["view"], "ranges": [{**r, "drawn": False} for r in demo["view"]["ranges"]]}
    assert wp.box_exit(demo["result"], view) is None


def test_ten_su_kien_noi_bo():
    assert wp.event_name("SOW nội bộ") == ("Dấu hiệu suy yếu trong vùng", "supply") and wp.event_name("SOW")[0] == "Dấu hiệu suy yếu"


@pytest.mark.parametrize("close, place, titles, levels", [
    (18.0, "below", ("Tiếp diễn giảm", "Phục hồi"), (17.5, 20.0)),
    (21.0, "inside", ("Kịch bản giảm", "Kịch bản tăng"), (20.0, 22.1)),
    (23.0, "above", ("Quay lại vùng", "Tiếp diễn tăng"), (22.1, 23.5)),
])
def test_kich_ban_theo_vi_tri_gia(close, place, titles, levels):
    assert wp.place_of(close, RNG) == place
    down, up = wp.build_scenarios(close, place, RNG, 17.5, 23.5, "phiên")
    assert (down["title"], up["title"]) == titles and (down["level"], up["level"]) == levels
    for s in (down, up):
        assert len(s["path"]) == 8 and s["path"][0] == close                  # đường minh họa bắt đầu từ giá đóng cửa
    assert down["path"][-1] < down["level"] and up["path"][-1] > up["level"]  # đi qua mốc rồi kiểm định lại
    assert down["reject"] == f"Giá {up['confirm'][0].lower()}{up['confirm'][1:]}" and up["reject"].startswith("Giá đóng cửa")
    text = f"{down['confirm']} {up['confirm']} {down['volume']} {up['volume']}".lower()
    assert "mua" not in text and "bán" not in text and "xác suất" not in text


def test_kich_ban_khi_chua_co_vung_va_khong_ra_gia_am():
    assert wp.place_of(5.0, None) is None
    down, up = wp.build_scenarios(5.0, None, None, 1.0, 40.0, "tuần")
    assert (down["level"], up["level"]) == (1.0, 40.0) and "20 tuần" in down["confirm"]
    assert min(down["path"]) > 0


def factors_of(bars, ratio, shares, **over):
    place = wp.place_of(bars[-1]["c"], RNG)
    opts = {"unit": "phiên", "avg_label": "TB20", "unfinished": False, **over}
    return place, wp.score_factors(bars, place, RNG, ratio, shares, **opts)


def test_diem_ho_tro_bon_tin_hieu():
    bars = [*closes(19.5, 19.4, 19.2, 19.0, 18.8), bar("2026-01-06", 18.7, 18.8, 17.7, 17.8)]        # mã rời biên dưới, nến giảm
    place, factors = factors_of(bars, 1.12, (53, 47))
    assert [(f["label"], f["value"], f["down"]) for f in factors] == [
        ("Vị trí giá", "17,80 dưới biên 20,00", 12), ("Xu hướng 5 phiên", "-8,72%", 8),
        ("Khối lượng phiên", "1,12× TB20 · nến giảm", 6), ("Tỷ trọng KL nến giảm", "53% trong 6 phiên", 4)]
    scenarios = wp.build_scenarios(17.8, place, RNG, 17.7, 19.5, "phiên")
    lead = wp.add_scores(scenarios, factors, "Giá đóng cửa dưới biên 20,00.", place)
    assert [(s["score"], s["rank"]) for s in scenarios] == [(80, "Ưu tiên"), (20, "Thay thế")]
    assert (lead["id"], lead["score"], lead["trend"]) == ("down", 80, "Nghiêng về giảm")
    assert lead["text"] == "Giá đóng cửa dưới biên 20,00. Chờ đóng cửa dưới 17,70 với khối lượng vượt trung bình 20 phiên."


def test_diem_ho_tro_trung_tinh_va_thieu_du_lieu():
    place, factors = factors_of(closes(21, 21), None, None)                      # trong vùng, chưa đủ 5 phiên, chưa có trung bình
    assert [f["down"] for f in factors] == [0, 0, 0, 0] and factors[1]["value"] == "Chưa đủ dữ liệu"
    scenarios = wp.build_scenarios(21, place, RNG, 20.5, 21.5, "phiên")
    lead = wp.add_scores(scenarios, factors, "Giá đang trong vùng.", place)
    assert [(s["score"], s["rank"]) for s in scenarios] == [(50, "Cân bằng")] * 2
    assert lead["id"] is None and lead["title"] == "Hai hướng cân bằng" and lead["text"].endswith("Chờ giá phá biên.")
    up = [*closes(22, 22, 22, 22, 22), bar("2026-01-06", 22, 23.2, 22, 23)]
    assert [f["down"] for f in factors_of(up, 1.5, (20, 80))[1]] == [-12, -8, -6, -4]
    assert factors_of(up, 1.0, (50, 50))[1][2]["down"] == 0 and factors_of(up, 1.0, (50, 50))[1][3]["down"] == 0
    assert factors_of(up, 1.5, (50, 40), unfinished=True, unit="tuần")[1][2] == {
        "key": "volume", "label": "Khối lượng tuần", "value": "Chờ hết tuần", "brief": "Chờ hết tuần", "down": 0}
    assert wp.score_factors(closes(5, 6), None, None, 1.0, None, unit="phiên", avg_label="TB20", unfinished=False)[0]["down"] == 0


def test_giai_thich_moi_loai_su_kien():
    assert set(wp.EVENT_TEXT) == set(wp.EVENT_NAMES)
    kinds = wp.event_kinds({"chart_events": [{"kind": "SOW"}, {"kind": "SOW nội bộ"}]})
    assert kinds["SOW"]["text"] == wp.EVENT_TEXT["SOW"] and kinds["SOW nội bộ"]["text"] == wp.INNER_TEXT


def test_gop_tuan_thang():
    days = [bar("2026-12-24", 10, 12, 9, 11, 1), bar("2026-12-25", 11, 13, 10, 12, 2), bar("2026-12-28", 12, 12.5, 8, 9, 4), bar("2027-01-04", 9, 10, 9, 10, 8)]
    weeks = wp.resample(days, "1W")
    assert [(w["t"], w["end"], w["o"], w["h"], w["l"], w["c"], w["v"]) for w in weeks] == [
        ("2026-12-24", "2026-12-25", 10, 13, 9, 12, 3), ("2026-12-28", "2026-12-28", 12, 12.5, 8, 9, 4), ("2027-01-04", "2027-01-04", 9, 10, 9, 10, 8)]
    assert [(m["t"], m["v"]) for m in wp.resample(days, "1M")] == [("2026-12-24", 7), ("2027-01-04", 8)]
    assert wp.resample(days, "1D") == [{**{k: d[k] for k in "tohlcv"}, "end": d["t"]} for d in days]


def test_da_khung(demo):
    out = wp.build_frames(demo["view"])
    assert [f["tf"] for f in out["frames"]] == ["1D", "1W", "1M"]
    last = demo["view"]["bars"][-1]
    for f in out["frames"]:
        assert f["bars"][-1]["c"] == last["c"] and f["to"] == last["t"] and len(f["bars"]) <= wp.FRAME_BARS
        assert f["open"] == wp.period_open(last["t"], f["tf"])


def test_kiem_chung_do_tu_phien_ghi_nhan():
    bars = closes(10, 10, 20, 22, 24, 12)
    out = wp.after_events([("AAA", bars, [("SOS", 1, 2), ("SOS", 3, 4), ("SC", 0, 1)])], kind="SOS", sessions=1)
    assert [(r["date"], r["noted"], r["from"], r["to"], r["pct"]) for r in out["rows"]] == [
        ("2026-01-04", "2026-01-05", 24, 12, -50.0), ("2026-01-02", "2026-01-03", 20, 22, 10.0)]
    assert out["stats"] == {"n": 2, "avg": -20.0, "up_pct": 50, "small": True} and out["pending"] == 0
    assert out["baseline"]["n"] == 4                                          # mọi phiên từ lần ghi nhận đầu tiên của mã
    late = wp.after_events([("AAA", bars, [("SOS", 1, 2), ("SOS", 3, 4)])], kind="SOS", sessions=5)
    assert late["rows"] == [] and late["pending"] == 2 and late["stats"] == {"n": 0, "avg": None, "up_pct": None, "small": False}


def test_kiem_chung_phan_phoi_va_muc_giam_sau_nhat():
    """Trung vị, phân phối, mức giảm sâu nhất: cùng mẫu với `stats`, đo từ giá thấp nhất trong kỳ, không phải từ giá cuối."""
    bars = [bar("2026-01-01", 10, 10, 10, 10), bar("2026-01-02", 10, 10.5, 9.0, 10.4), bar("2026-01-03", 10.4, 11, 10.2, 11), bar("2026-01-04", 11, 12, 11, 12)]
    out = wp.after_events([("AAA", bars, [("SOS", 0, 0), ("SOS", 1, 1)])], kind="SOS", sessions=1)
    assert {r["noted"]: (r["pct"], r["mae"]) for r in out["rows"]} == {"2026-01-01": (4.0, -10.0), "2026-01-02": (5.77, -1.92)}
    s = out["spread"]
    assert s["events"] == {"median": 4.88, "q1": 4.44, "q3": 5.33, "min": 4.0, "max": 5.77, "mae": -5.96, "mae_worst": -10.0}
    assert s["baseline"]["max"] == 9.09 and s["baseline"]["mae"] == -1.92     # giá không xuống dưới giá ban đầu thì mức giảm là 0
    assert s["bins"] is None                                                   # hai mẫu thì không vẽ phân phối
    assert wp.after_events([("AAA", bars, [("SOS", 3, 3)])], kind="SOS", sessions=1)["spread"] is None


def test_kiem_chung_nhom_loi_suat_cong_du_mau():
    bars = closes(*[100 * (1 + x / 100) ** 1 for x in (0, 3, 1, 1, -2, 4, 0, 9, 2, 5, 5, -7, 1, 0, 2)])
    log = [("SC", i, i) for i in range(len(bars))]
    out = wp.after_events([("AAA", bars, log)], kind="SC", sessions=1)
    bins = out["spread"]["bins"]
    assert [(b["from"], b["to"]) for b in bins] == [(None, -2.0), (-2.0, -1.0), (-1.0, 0.0), (0.0, 1.0), (1.0, 2.0), (2.0, None)]
    assert sum(b["n"] for b in bins) == out["stats"]["n"] == 14 and [b["pct"] for b in bins] == [b["base_pct"] for b in bins]
    up = sum(b["n"] for b in bins if b["from"] is not None and b["from"] >= 0)
    assert round(up / 14 * 100) == out["stats"]["up_pct"]                      # đứng giá nằm ở nhóm không tăng


def test_kiem_chung_thong_ke_tren_moi_mau_khong_theo_so_dong(monkeypatch):
    bars = closes(*[10 + (i % 7) for i in range(60)])
    log = [("SC", i, i) for i in range(50)]
    full = wp.after_events([("AAA", bars, log)], kind="SC", sessions=5)
    monkeypatch.setattr(wp, "OUTCOME_ROWS", 3)
    cut = wp.after_events([("AAA", bars, log)], kind="SC", sessions=5)
    assert len(cut["rows"]) == 3 and cut["stats"] == full["stats"] and cut["spread"] == full["spread"]


def test_dieu_kien_con_thieu_cua_kich_ban():
    scenarios = wp.build_scenarios(17.8, "below", RNG, 17.8, 19.5, "phiên")
    wp.add_checks(scenarios, 17.8, 1.12, unit="phiên", avg_label="TB20", unfinished=False)
    down, up = scenarios
    assert down["status"] == up["status"] == "Chờ xác nhận"
    assert [(c["need"], c["now"], c["met"]) for c in down["checks"]] == [
        ("Đóng cửa dưới 17,80", "Đóng cửa 17,80, đang ở đúng mốc", False), ("Vượt trung bình 20 phiên", "Phiên gần nhất 1,12× TB20", None)]
    assert up["checks"][0]["now"] == "Đóng cửa 17,80, mốc cách +12,36%" and up["checks"][0]["gap_pct"] == 12.36
    assert down["checks"][1]["note"] == "Xét ở phiên giá qua mốc" and up["checks"][1]["note"] == "Xét khi giá kiểm định lại mốc"
    wp.add_checks(scenarios, 17.8, None, unit="tuần", avg_label="TB20 tuần", unfinished=True)
    assert scenarios[0]["checks"][1]["now"] == "Chờ hết tuần"
    wp.add_checks(scenarios, 17.0, None, unit="phiên", avg_label="TB20", unfinished=False)
    assert scenarios[0]["status"] == "Đã qua mốc giá" and scenarios[0]["checks"][1]["now"] == "Chưa đủ dữ liệu"


def test_ky_chua_ket_thuc():
    assert wp.period_open("2026-12-28", "1W") and wp.period_open("2026-12-28", "1M") and not wp.period_open("2026-12-28", "1D")
    assert not wp.period_open("2026-12-25", "1W") and wp.period_open("2026-12-25", "1M")
    tet = [date(2026, 12, 31)]
    assert wp.period_open("2026-12-30", "1M") and not wp.period_open("2026-12-30", "1M", tet)     # phiên kế tiếp đã sang tháng sau


def test_kiem_chung_chon_loai_va_khong_co_su_kien():
    bars = closes(*range(10, 30))
    out = wp.after_events([("AAA", bars, [("SOS", 1, 1), ("SC", 2, 2), ("SC", 3, 3)])], kind="KHONG-CO", sessions=1)
    assert out["kind"] == "SC" and [(k["kind"], k["count"]) for k in out["kinds"]] == [("SC", 2), ("SOS", 1)]
    empty = wp.after_events([("AAA", bars, [])])
    assert empty["kind"] is None and empty["rows"] == [] and empty["baseline"]["avg"] is None


@pytest.mark.parametrize("cutoff", [170, 200])
def test_kiem_chung_khong_nhin_truoc(demo, cutoff):
    """Cắt dữ liệu: sự kiện đã ghi nhận tới phiên cắt giữ nguyên, kỳ đã đủ phiên cho đúng số cũ."""
    df, cfg = make_wyckoff_accumulation(), load_config("config/v3.yaml")
    part = analyze(df.iloc[:cutoff], cfg)
    full_log = [e for e in wp.event_log(demo["result"]) if e[2] < cutoff]
    assert wp.event_log(part) == full_log
    bars = demo["view"]["bars"]
    for kind in {e[0] for e in full_log}:
        a = wp.after_events([("DEMO", bars[:cutoff], full_log)], kind=kind, sessions=5)["rows"]
        b = wp.after_events([("DEMO", bars, full_log)], kind=kind, sessions=5)["rows"]
        assert a == [r for r in b if r["end"] <= bars[cutoff - 1]["t"]]


def test_api(site):  # noqa: F811 - fixture
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn", plan="month")
    body = c.get("/api/analysis/AAA").json()
    assert body["pro"]["quote"]["price"] == body["bars"][-1]["c"] and "box_exit" in body["pro"]
    assert [f["tf"] for f in c.get("/api/analysis/AAA/frames").json()["frames"]] == ["1D", "1W", "1M"]
    out = c.get("/api/analysis/AAA/after-events?sessions=5").json()
    assert out["scope"] == "symbol" and out["can_watchlist"] is True and out["sessions"] == 5
    assert c.get("/api/analysis/AAA/after-events?sessions=7").status_code == 422
    for sym in ("AAA", "BBB"):
        assert c.post("/api/watchlist", json={"symbol": sym}).status_code == 201
    out = c.get("/api/analysis/AAA/after-events?scope=watchlist").json()
    assert out["symbols"] == 2 and out["failed"] == []
    last = [c.get("/api/analysis/AAA/after-events?scope=watchlist").status_code for _ in range(30)]       # tính nhiều mã nên có giới hạn mỗi phút
    assert last[0] == 200 and last[-1] == 429 and c.get("/api/analysis/AAA/after-events").status_code == 200
    assert "spark" not in c.get("/api/watchlist").json()["rows"][0]


def test_api_hang_gioi_han_khong_thong_ke_ca_watchlist(site):  # noqa: F811 - fixture
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get("/api/analysis/AAA/after-events").json()["can_watchlist"] is False
    r = c.get("/api/analysis/AAA/after-events?scope=watchlist")
    assert r.status_code == 403 and r.json()["code"] == "plan_required"
    for sym in SYMBOLS[1:4]:
        assert c.get(f"/api/analysis/{sym}/frames").status_code == 200
    assert c.get("/api/subscription").json()["access"]["analysis_today"] == list(SYMBOLS[:4])     # đa khung, kiểm chứng cũng tính lượt xem
