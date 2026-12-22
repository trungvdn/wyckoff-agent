"""Hồ sơ Wyckoff sáu bước (wyckoff/web/reading.py, docs/wyckoff-reading.md)."""
from __future__ import annotations

import json
from typing import Any

import pytest

from tests.test_accounts import give_plan, new_user
from tests.test_symbol_views import site  # noqa: F401 - fixture
from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation
from wyckoff.web import reading as rd
from wyckoff.web.viewmodel import build_view


def bar(i: int, o: float, h: float, low: float, c: float, v: int = 1000, vr: float = 1.0) -> dict[str, Any]:
    return {"t": f"2026-{i // 28 + 1:02d}-{i % 28 + 1:02d}", "o": o, "h": h, "l": low, "c": c, "v": v, "vr": vr, "vma": 1000, "rs": None, "rs_sma": None}


def flat(n: int, c: float = 10.2) -> list[dict[str, Any]]:
    return [bar(i, c, c + 0.1, c - 0.1, c) for i in range(n)]


RNG = {"i0": 0, "i1": 40, "support": 10.0, "resistance": 11.0, "current": True, "context": "sau nhịp giảm"}


@pytest.mark.parametrize("last, code", [
    (bar(30, 10.2, 10.3, 10.1, 10.22, vr=2.0), "effort"),
    (bar(30, 10.1, 10.2, 9.8, 10.05, vr=1.0), "recover"),
    (bar(30, 10.2, 10.8, 10.2, 10.8, vr=2.0), "wide_up"),
    (bar(30, 10.2, 10.2, 9.5, 9.6, vr=2.0), "wide_down"),
    (bar(30, 10.2, 10.6, 10.2, 10.6, vr=0.5), "thin_up"),
    (bar(30, 10.2, 10.25, 10.15, 10.2, vr=0.5), "dry"),
    (bar(30, 10.2, 10.35, 10.1, 10.3, vr=1.0), "normal"),
])
def test_doc_mot_phien(last, code):
    s = rd.session([*flat(30), last], 30, RNG)
    assert s["code"] == code and s["after"] is None        # phiên cuối chưa có phiên sau


def test_phien_sau_chi_nam_o_after():
    bars = [*flat(30), bar(30, 10.1, 10.2, 9.8, 10.05)]
    now = rd.session(bars, 30, RNG)
    later = rd.session([*bars, bar(31, 10, 10, 9.0, 9.1)], 30, RNG)
    assert later["after"] == {"n": 1, "pct": -9.5, "low": 9.0}
    assert {**later, "after": None} == now                 # phần đọc phiên không dùng nến về sau


def test_song_va_dot_thung_ho_tro():
    closes = [10, 9.5, 9, 9.6, 10.2, 10.6, 10.3, 9.9, 9.4, 9.5]
    bars = [bar(i, c, c, c, c, v=100) for i, c in enumerate(closes)]
    waves = rd.zigzag(bars, 0, 0.9)
    assert [(w["a"], w["b"], w["live"]) for w in waves] == [(0, 2, False), (2, 5, False), (5, 8, False), (8, 9, True)]
    assert [w["vol"] for w in waves] == [200, 300, 300, 100]
    visits = rd.support_visits(bars, 0, 9.55)
    assert [(v["a"], v["b"], v["n"], v["low"]) for v in visits] == [(1, 2, 2, 9), (8, 9, 2, 9.4)]


@pytest.fixture(scope="module")
def frames():
    cfg = load_config("config/v3.yaml")
    df = make_wyckoff_accumulation()
    return cfg, df


def reading_at(cfg, df):
    res = analyze(df, cfg)
    payload = build_payload(res, "AAA", None)
    return rd.build_reading(build_view(res, payload, "AAA", "1D"), payload)


def test_moi_thoi_diem_deu_dung_duoc(frames):
    cfg, df = frames
    in_range = 0
    for end in range(130, len(df) + 1, 25):
        r = reading_at(cfg, df.iloc[:end])
        json.dumps(r, allow_nan=False)
        assert [s["id"] for s in r["steps"]] == ["context", "structure", "supply", "effort", "composite", "decision"]
        assert all(s["lean"] in (-1, 0, 1) and s["answer"] and s["conclusion"] for s in r["steps"])
        assert len(r["sessions"]) == len(r["bars"]) and all(0 <= i < len(r["bars"]) for i in r["notable"])
        assert r["plans"]["items"] or r["plans"]["reason"]
        for p in r["plans"]["items"]:
            assert 0 < p["stop"] < p["from"] <= p["to"] and p["conditions"] and p["proof"]
        in_range += r["range"] is not None
    assert in_range > 0


def plan_view(met_acc: int, met_dist: int, **kw: Any) -> dict[str, Any]:
    cond = lambda n: {"conditions": [{"key": str(i), "met": i < n, "label": "", "detail": ""} for i in range(8)]}   # noqa: E731
    bars = [*flat(40), bar(40, 13.8, 13.9, 13.7, 13.8)]
    bars[30] = bar(30, 13.6, 13.65, 13.45, 13.65, vr=1.18)
    view = {"timeframe": "1D", "bars": bars, "levels": [], "stage": {"accumulation": cond(met_acc), "distribution": cond(met_dist)},
            "chart_events": [{"kind": "Spring", "i": 30, "t": "2026-12-18", "status": "confirmed", "above": False}]}
    return {**view, **kw}


HAG = {"i0": 0, "i1": 40, "support": 13.7, "resistance": 14.85, "current": True, "context": None}


def test_vung_mua_cat_lo_theo_buoc_gia():
    p = rd.build_plans(plan_view(4, 4), HAG, 0.23, "downtrend", "HOSE")
    spring, lps = p["items"]
    assert (spring["from"], spring["to"], spring["stop"], spring["status"]) == (13.7, 13.9, 13.3, "in")
    assert [c["met"] for c in spring["conditions"]] == [True, True, False, False]
    assert (lps["from"], lps["to"], lps["stop"], lps["status"]) == (14.75, 14.95, 14.6, "wait")


def test_khong_dua_vung_mua_khi_nghieng_ve_cung_hoac_khong_co_nen():
    assert rd.build_plans(plan_view(3, 5), HAG, 0.23, None, "HOSE")["items"] == []
    assert rd.build_plans(plan_view(5, 3), None, 0.23, None, "HOSE")["items"] == []
    assert rd.build_plans(plan_view(5, 3, timeframe="1W"), HAG, 0.23, None, "HOSE")["items"] == []


def test_khong_dua_vung_mua_khi_gia_thuyet_bi_bac_bo():
    v = plan_view(8, 0)
    v["stage"]["accumulation"] |= {"level": "rejected", "reason": "SOS bị bác bỏ"}
    p = rd.build_plans(v, HAG, 0.23, None, "HOSE")
    assert p["items"] == [] and "bác bỏ" in p["reason"]


def test_muc_doi_nhan_dinh_chi_la_muc_dong_cua():
    v = {"levels": [{"type": "confirm", "label": "Spring -> pha C", "price": 29.89}, {"type": "confirm", "label": "SOS -> pha D", "price": 35.51},
                    {"type": "invalidate", "label": "Range thoát xuống", "price": 29.46}]}
    assert {k: x["price"] for k, x in rd.key_levels(v).items()} == {"confirm": 35.51, "invalidate": 29.46}


def test_test_truoc_spring_va_chi_so_khong_tinh():
    v = plan_view(4, 2)
    p = rd.build_plans(v, HAG, 0.23, None, "HOSE", index=True)
    assert p["items"] == [] and "chỉ số" in p["reason"]


def test_chu_engine_thanh_chu_de_hieu():
    assert rd._plain("phiên giảm volume 1,06x, spread 0,81 ATR; phiên tăng 1,17x, 0,79 ATR") == \
        "phiên giảm khối lượng 1,06 lần, biên độ 0,81 lần thường ngày; phiên tăng 1,17 lần, biên độ 0,79 lần thường ngày"
    assert rd._plain("0 phiên volume lớn giá không giảm tương ứng, SC") == "Ghi nhận qua sự kiện SC"
    assert rd._plain("đóng cửa 31,80 < đáy Spring 32,15 - 0,5 ATR") == "đóng cửa 31,80 dưới đáy Spring 32,15 trừ nửa biên độ thường ngày"


def test_api_mien_phi_chi_nhan_hai_buoc_dau(site):  # noqa: F811
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/analysis/AAA/reading").json()
    assert r["locked"] is True and r["structure"]["events"] is not None
    assert all(r[k] is None for k in rd.LOCKED_KEYS)
    assert [s["answer"] is None for s in r["steps"]] == [False, False, True, True, True, True]
    assert r["hypotheses"] == [] and r["log"] == [] and "chứng" not in r["headline"] and r["plans_open"] is False
    assert {s["id"]: s["lesson"] for s in r["steps"] if s["answer"] is None} == rd.LOCKED_LESSONS and all(s["lean"] == 0 for s in r["steps"][2:])
    demo = c.get("/api/analysis/DEMO/reading").json()
    assert demo["locked"] is False and demo["sessions"] and demo["plans"] is None      # vùng mua chờ rà soát pháp lý
    give_plan(c, "lan@vidu.vn")
    paid = c.get("/api/analysis/AAA/reading").json()
    assert paid["locked"] is False and paid["supply"] and paid["plans"] is None


def test_api_tinh_luot_xem_nhu_phan_tich(site):  # noqa: F811
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    for sym in ("AAA", "BBB", "CCC", "DDD", "EEE"):
        assert c.get(f"/api/analysis/{sym}/reading").status_code == 200
    r = c.get("/api/analysis/FFF/reading")
    assert r.status_code == 403 and r.json()["code"] == "view_limit"


def test_khoi_luong_theo_muc_lo():
    from wyckoff.position_size import position_size

    r = position_size(13.8, 13.3, 100_000_000, 1, exchange="HOSE", fee_pct=0.15, sell_tax_pct=0.1)
    assert r["quantity"] == 1800 and r["value_vnd"] == 24_840_000
    assert r["loss_vnd"] == 997_110 <= r["budget_vnd"] == 1_000_000
    assert r["floor_price"] == 12.0 and r["floor_loss_vnd"] > r["loss_vnd"]
    more = position_size(13.8, 13.75, 10_000_000, 100, exchange="HOSE", fee_pct=0.15, sell_tax_pct=0.1)
    assert more["quantity"] == 700                                       # không vượt vốn dù mức lỗ cho phép nhiều hơn
    assert position_size(100, 50, 1_000_000, 1, exchange="HOSE", fee_pct=0.15, sell_tax_pct=0.1)["quantity"] == 0


def test_api_khoi_luong(site):  # noqa: F811
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    body = {"entry": 13.8, "stop": 13.3, "capital_vnd": 100_000_000, "risk_pct": 1}
    assert c.post("/api/analysis/AAA/position-size", json=body).json()["code"] == "plan_required"
    assert c.post("/api/analysis/DEMO/position-size", json=body).json()["quantity"] == 1800
    assert c.post("/api/analysis/DEMO/position-size", json={**body, "stop": 14}).status_code == 422
    for bad in ('"entry": NaN', '"stop": Infinity', '"capital_vnd": NaN', '"entry": 0.0001', '"capital_vnd": 0'):
        raw = '{"entry": 13.8, "stop": 13.3, "capital_vnd": 100000000, "risk_pct": 1, ' + bad + "}"
        assert c.post("/api/analysis/DEMO/position-size", content=raw, headers={"content-type": "application/json"}).status_code == 422, bad


def old_base(i0: int, i1: int, s: float, r: float, exit_: str | None, typ: str | None = None, dem: str | None = None, sup: str | None = None) -> dict[str, Any]:
    return {"i0": i0, "i1": i1, "support": s, "resistance": r, "exit": exit_, "current": False,
            "structure": {"type": typ, "status": "confirmed"} if typ else None,
            "lost_demand": {"type": "Accumulation", "reached": dem} if dem else None,
            "lost_supply": {"type": "Distribution", "reached": sup} if sup else None}


@pytest.mark.parametrize(("base", "name", "side"), [
    (old_base(0, 9, 1, 2, "down", "Re-distribution", dem="developing"), "Tái phân phối", -1),
    (old_base(0, 9, 1, 2, "up", "Re-accumulation"), "Tái tích lũy", 1),
    (old_base(0, 9, 1, 2, "down", dem="developing"), "Tích lũy thất bại", -1),
    (old_base(0, 9, 1, 2, "up", dem="confirmed"), "Tích lũy thất bại", -1),
    (old_base(0, 9, 1, 2, "up", sup="developing"), "Phân phối thất bại", 1),
    (old_base(0, 9, 1, 2, "down", dem="potential"), "Nền chưa rõ loại", 0),   # nền nào sau nhịp giảm cũng từng ở mức tiềm năng
    (old_base(0, 9, 1, 2, None), "Nền chưa rõ loại", 0),
])
def test_ten_nen_truoc_do(base, name, side):
    got = rd.base_name(base)
    assert (got[0], got[2]) == (name, side)


def stairs(levels: list[float], width: int = 30) -> dict[str, Any]:
    """Mỗi mức giá là một nền dài `width` phiên."""
    bars = [bar(i, c, c + 0.2, c - 0.2, c) for i, c in enumerate(x for lv in levels for x in [lv] * width)]
    ranges = [old_base(k * width, (k + 1) * width - 2, lv - 0.3, lv + 0.3, "down", "Re-distribution") for k, lv in enumerate(levels)]
    return {"bars": bars, "ranges": ranges, "timeframe": "1D", "stage_segments": []}


def test_markdown_keo_dai_qua_nhieu_nen():
    v = stairs([20, 17, 14, 11])
    v["bars"].append(bar(120, 9, 9.2, 8.8, 9))
    h = rd._history(v, None)
    assert h["trend"]["name"] == "Markdown kéo dài" and h["trend"]["way"] == -1
    assert "4 nền đi ngang, cả 4 đều thoát xuống" in h["trend"]["text"]      # đỉnh ở phiên đầu của nền thứ nhất
    assert [x["name"] for x in h["rows"] if x["kind"] == "base"] == ["Tái phân phối"] * 4


def test_tra_lai_qua_nua_dot_thi_tinh_dot_moi():
    v = stairs([10, 12])
    path = [12 + x for x in range(1, 19)] + [30 - 1.5 * x for x in range(1, 11)]        # lên 30 rồi về 15, vẫn trên nền cuối
    v["bars"] += [bar(60 + k, c, c + 0.2, c - 0.2, c) for k, c in enumerate(path)]
    h = rd._history(v, None)
    assert h["trend"]["way"] == -1 and h["trend"]["name"] == "Nhịp giảm" and h["trend"]["from"] == 30.2


def test_nhip_tach_doi_va_nen_hien_tai_khong_neu_ten():
    v = stairs([10, 10, 8])
    for k, c in enumerate([11, 12, 13, 12, 11, 10]):
        v["bars"][31 + k] = bar(31 + k, c, c + 0.1, c - 0.1, c)
    v["ranges"][1]["i0"] = 40
    rng = v["ranges"][2]
    h = rd._history(v, rng)
    assert [x["pct"] for x in h["rows"] if x["kind"] == "leg"][:2] == [30.0, -23.1]
    assert h["rows"][-1]["name"] == "Nền hiện tại" and "Tái phân phối" not in str(h["rows"][-1])
    assert rd._history({**v, "ranges": [rng]}, rng) is None       # chưa có nền nào trước đó


def test_dem_ca_nen_mo_dau_dung_phien_dinh():
    v = stairs([20, 17, 14])
    v["bars"][0]["h"] = 21.0            # đỉnh của đợt là phiên đầu tiên của nền đầu
    v["bars"].append(bar(90, 11, 11.2, 10.8, 11))
    h = rd._history(v, None)
    assert h["trend"]["i"] == 0 and "3 nền đi ngang, cả 3 đều thoát xuống" in h["trend"]["text"]


def test_nhat_ky_khong_lap_dong_giong_het():
    from wyckoff.web.reading import _unique
    a = {"date": "2026-10-05", "subject": "Test 29/07/2026", "status": "rejected", "reason": "x"}
    assert _unique([a, dict(a), {**a, "reason": "y"}]) == [a, {**a, "reason": "y"}]
