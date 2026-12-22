"""Phân tích nhanh trên biểu đồ Đặt lệnh (wyckoff/web/quick.py, docs/paper-trading.md#phân-tích-nhanh)."""
from __future__ import annotations

import json

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_symbol_views import site  # noqa: F401 - fixture
from wyckoff.agent.payload import build_payload
from wyckoff.config import load_config
from wyckoff.financials import demo_report, financial_view
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution
from wyckoff.web import quick as q
from wyckoff.web.reading import build_reading, lock_reading
from wyckoff.web.viewmodel import build_view


@pytest.mark.parametrize("make_df", [make_wyckoff_accumulation, make_wyckoff_distribution])
def test_moi_thoi_diem_deu_dung_duoc(make_df):
    cfg, df = load_config("config/v3.yaml"), make_df()
    seen = set()
    for end in range(130, len(df) + 1, 20):
        res = analyze(df.iloc[:end], cfg)
        payload = build_payload(res, "AAA", None)
        view = build_view(res, payload, "AAA", "1D")
        reading = build_reading(view, payload)
        for r in (reading, lock_reading(reading)):
            x = q.wyckoff_quick(view, r)
            json.dumps(x, allow_nan=False)
            assert x["headline"].startswith("AAA ") and x["line"][-1][1] == view["bars"][-1]["c"]
            if x["band"]:
                assert 0 <= x["band"]["i0"] <= x["band"]["i1"] < len(x["line"])
            assert all(0 <= m["i"] < len(x["line"]) and x["line"][m["i"]][0] == m["date"][:10] for m in x["marks"])
            assert not {"plans", "stop"} & x.keys()                      # không có vùng mua, cắt lỗ
            if r["locked"]:
                assert x["meter"] == [] and x["next"] is None and [i["key"] for i in x["rows"]] == ["context"]
                assert "nghiêng" not in x["headline"] and "khả năng" not in x["headline"]
            else:
                assert len(x["rows"]) == 3 and x["next"]
                seen.add(reading["range"] is not None)
    assert seen == {True, False}                                          # đã qua cả hai: có nền và không có nền


HYP = {"side": "demand", "met": 5, "rejected": False, "conditions": [{}] * 8}


@pytest.mark.parametrize("hyps, lead, text", [
    ([HYP, {**HYP, "side": "supply", "met": 4}], "demand", "bằng chứng nghiêng về phía cầu"),
    ([HYP, {**HYP, "side": "supply", "met": 6}], "supply", "bằng chứng nghiêng về phía cung"),
    ([HYP, {**HYP, "side": "supply"}], None, "bằng chứng hai phía ngang nhau"),
    ([{**HYP, "side": "supply"}], "supply", "đang theo dõi khả năng phân phối"),
    ([{**HYP, "rejected": True}], None, "giả thuyết tích lũy đã bị bác bỏ"),
    ([], None, "chưa rõ nghiêng về phía nào"),
])
def test_ket_luan_theo_gia_thuyet_con_song(hyps, lead, text):
    got, meter = q._meter(hyps)
    assert got == lead and q._range_headline("VNM", 48, got, meter, hyps) == f"VNM đi ngang 48 phiên, {text}"


@pytest.mark.parametrize("close, kinds, lead, title", [
    (9.9, set(), "demand", "Đang dưới hỗ trợ 10.00."), (11.1, set(), "demand", "Đang trên kháng cự 11.00."),
    (10.5, set(), "demand", "Còn thiếu SOS:"), (10.5, set(), "supply", "Còn thiếu SOW:"),
    (10.5, {"SOS"}, "demand", "Giá còn trong nền 10.00–11.00."),
])
def test_dieu_can_cho(close, kinds, lead, title):
    assert q._next_in_range(close, {"support": 10.0, "resistance": 11.0}, kinds, lead)["title"] == title


def kpi(now, ago, rev, profit):
    return {"net_profit": now, "net_profit_year_ago": ago, "revenue_yoy": rev, "profit_yoy": profit}


@pytest.mark.parametrize("k, text", [
    (kpi(98, 100, 14.7, -1.2), "Bán được nhiều hơn nhưng lãi không tăng theo"),
    (kpi(80, 100, 14.7, -20.0), "Bán được nhiều hơn nhưng lãi giảm"),
    (kpi(-5, 100, 3.0, -105.0), "Quý này lỗ, cùng kỳ năm trước còn lãi"),
    (kpi(-5, -9, 3.0, None), "Vẫn lỗ, nhưng lỗ ít hơn cùng kỳ"),
    (kpi(5, -9, 3.0, None), "Có lãi trở lại sau khi lỗ ở cùng kỳ"),
    (kpi(5, None, None, None), "Chưa đủ số cùng kỳ để so sánh"),
])
def test_ket_luan_co_ban(k, text):
    assert q.fundamental_headline(k) == text


def test_rut_gon_bao_cao_demo():
    fin = financial_view(demo_report())
    x = q.fundamental_quick(fin, {"pe": 13.03, "eps_ttm": 6538})
    assert x["status"] == "ok" and x["period"] == "Q3/2026" and len(x["quarters"]) == 8
    assert {r["key"]: (r["text"], r["value"]) for r in x["rows"]} == {
        "roe": ("100 đồng vốn lãi 11 đồng", 11.12), "debt": ("Nợ ít hơn vốn chủ", 0.49),
        "cash": ("Một phần lãi chưa thu về", 0.92), "pe": ("Giá bằng 13 năm lãi", 13.03)}
    assert x["note"]["title"] == "2 điểm cần đọc kỹ:" and x["note"]["text"].startswith("phải thu tăng nhanh hơn doanh thu, biên")
    pe = {r["key"]: r for r in q.fundamental_quick(fin, {"eps_ttm": -10, "pe": None})["rows"]}["pe"]
    assert pe["value"] is None and pe["text"] == "Đang lỗ nên không tính P/E"
    assert q.fundamental_quick(fin, {})["rows"][3]["text"] == "Chưa có EPS để tính"
    assert q.fundamental_quick({"available": False}, {}) == {"status": "missing"}
    assert q.fundamental_quick({"available": True, "supported": False, "template": "TCTD"}, {}) == {"status": "unsupported", "template": "TCTD"}


def test_api_khoa_theo_goi_va_tinh_luot_xem(site):  # noqa: F811
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/analysis/AAA/quick").json()
    assert r["locked"] is True and r["metered"] is True and r["meter"] == [] and r["next"] is None and len(r["rows"]) == 1
    assert c.get("/api/analysis/DEMO/quick").json()["locked"] is False
    for sym in ("AAA", "BBB", "CCC", "DDD", "EEE"):                      # AAA xem lại không tính thêm
        assert c.get(f"/api/analysis/{sym}/quick").status_code == 200
    r = c.get("/api/analysis/FFF/quick")
    assert r.status_code == 403 and r.json()["code"] == "view_limit"
    give_plan(c, "lan@vidu.vn")
    r = c.get("/api/analysis/FFF/quick").json()
    assert r["locked"] is False and r["metered"] is False
    assert c.get("/api/stocks/AAA/financials/quick").json() == {"symbol": "AAA", "status": "missing"}
    assert c.get("/api/stocks/DEMO/financials/quick").json()["status"] == "ok"


def test_api_chi_mo_ma_demo(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.get("/api/analysis/DEMO/quick").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    for path in ("/api/analysis/HPG/quick", "/api/stocks/HPG/financials/quick"):
        r = c.get(path)
        assert r.status_code == 403 and r.json()["code"] == "demo_only"
