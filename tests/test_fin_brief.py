"""Bản đọc nhanh và Định giá ngược ở trang Phân tích cơ bản (wyckoff/fin_brief.py, wyckoff/implied_growth.py, docs/financials.md)."""
from __future__ import annotations

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from wyckoff.fin_brief import build_brief, headline, roe_title
from wyckoff.financials import demo_report, financial_view
from wyckoff.implied_growth import growth_view, implied_growth, pe_grid
from wyckoff.web.app import Settings, create_app


@pytest.mark.parametrize(("args", "text"), [
    ((14.75, 4.72, 5, 4), "Doanh thu tăng 14,8%, nhưng lợi nhuận chỉ tăng 4,7%"),
    ((10.0, 25.0, 5, 4), "Doanh thu tăng 10,0%, lợi nhuận tăng nhanh hơn: 25,0%"),
    ((10.0, 11.0, 5, 4), "Doanh thu và lợi nhuận cùng tăng: 10,0% và 11,0%"),
    ((10.0, -8.0, 5, 6), "Doanh thu tăng 10,0%, nhưng lợi nhuận giảm 8,0%"),
    ((-10.0, 8.0, 6, 5), "Doanh thu giảm 10,0%, nhưng lợi nhuận vẫn tăng 8,0%"),
    ((-10.0, -30.0, 4, 6), "Doanh thu giảm 10,0%, lợi nhuận giảm mạnh hơn: 30,0%"),
    ((-10.0, -3.0, 4, 5), "Doanh thu giảm 10,0%, lợi nhuận giảm ít hơn: 3,0%"),
    ((0.4, -0.2, 5, 5), "Doanh thu và lợi nhuận gần như đi ngang"),
    ((0.4, 20.0, 6, 5), "Doanh thu gần như đi ngang, lợi nhuận tăng 20,0%"),
    ((5.0, None, -2_000_000_000, 5), "Doanh thu tăng 5,0%, 12 tháng qua lỗ 2,0 tỷ đồng"),
    ((5.0, None, 3_000_000_000, -1), "Doanh thu tăng 5,0%, lợi nhuận chuyển từ lỗ sang lãi 3,0 tỷ đồng"),
])
def test_tieu_de(args, text):
    assert headline(*args) == text


def test_tieu_de_thieu_so():
    assert headline(None, 5.0, 5, 4) is None and headline(5.0, 5.0, None, 4) is None


def test_demo():
    rep = demo_report()
    v = financial_view(rep)
    b = build_brief(rep, v)
    assert b["story"]["title"] == "Doanh thu tăng 14,8%, nhưng lợi nhuận chỉ tăng 4,7%"
    assert [f["value"] for f in b["story"]["facts"]] == ["17,40%", "-7,4%", "57 ngày"]
    d = b["dupont"]
    assert d["now"]["roe"] == v["overview"]["roe"]                     # cùng một ROE ở mọi tab
    for x in (d["now"], d["year_ago"]):
        assert x["net_margin"] * x["turnover"] * x["leverage"] == pytest.approx(x["roe"], rel=0.02)   # các phần đã làm tròn
    assert "chủ yếu do biên ròng, đòn bẩy bù lại một phần" in d["title"]
    q = b["quality"]
    assert q["title"] == "Lãi 100 đồng thì thu về 92 đồng tiền thật"
    assert (q["receivable_days"], q["receivable_days_year_ago"], q["inventory_days"], q["inventory_days_year_ago"]) == (57, 51, 91, 94)
    assert build_brief(rep, financial_view(rep, annual=True)) is None and build_brief(None, financial_view(None)) is None


def test_thieu_chi_tieu_khong_loi():
    rep = demo_report()
    for drop in ("CF_", "BS_", "IS_GROSS", "BS_INVENTORIES"):
        part = replace(rep, items=tuple(i for i in rep.items if not i.item_id.startswith(drop)))
        assert build_brief(part, financial_view(part)) is not None
    short = replace(rep, items=tuple(i for i in rep.items if i.period in ("2026-Q3", "2026-Q2")))   # chưa đủ 12 tháng
    b = build_brief(short, financial_view(short))
    assert b["dupont"] is None and b["quality"]["receivable_days"] is None and b["story"]["title"] == "Số liệu 12 tháng đến Q3/2026"


def test_roe_tang_giam_va_am():
    base = {"roe": 10.0, "net_margin": 10.0, "turnover": 1.0, "leverage": 1.0}
    assert roe_title(base, None) == "ROE 12 tháng 10,00%"
    assert "giữ nguyên" in roe_title({**base, "roe": 10.1}, base)
    assert roe_title({**base, "roe": 20.0, "turnover": 2.0}, base) == "ROE tăng từ 10,00% lên 20,00%, chủ yếu do vòng quay tài sản"
    assert roe_title({**base, "roe": -5.0, "net_margin": -5.0}, base) == "ROE giảm từ 10,00% xuống -5,00%"


def test_dinh_gia_nguoc_giai_dung_phuong_trinh():
    assert implied_growth(85_200, 6_538, 20, 10, 5) == 26.5
    for r, m, n in ((12, 13, 5), (8, 20, 3), (24, 6, 10)):
        g = implied_growth(85_200, 6_538, r, m, n)
        assert 6_538 * (1 + g / 100) ** n * m == pytest.approx(85_200 * (1 + r / 100) ** n, rel=0.01)
    assert implied_growth(10_000, 1_000, 12, 10, 5) == 12.0            # P/E không đổi: lợi nhuận phải tăng đúng bằng mức lãi


@pytest.mark.parametrize("pe", [0.5, 3, 13.03, 35, 119, 900])
def test_luoi_pe(pe):
    g = pe_grid(pe)
    assert g == sorted(set(g)) and 5 <= len(g) <= 120 and min(g) >= 4


def test_dinh_gia_nguoc_thieu_so_va_lo():
    v = financial_view(demo_report())
    assert growth_view(85.2, None, None, None, v) == {"available": False, "reason": "missing"}
    assert growth_view(None, 100, None, None, v)["reason"] == "missing"
    assert growth_view(85.2, -5, None, None, v)["reason"] == "loss"
    d = growth_view(85.2, 6538, "Q3/2026", "2026-12-22", v)
    r, p = d["returns"].index(20), d["pes"].index(10.0)
    assert d["grid"]["5"][r][p] == 26.5 and d["past_growth"] == 4.7
    assert set(d["table_pes"]) <= set(d["pes"]) and set(d["table_returns"]) <= set(d["returns"]) and d["defaults"]["pe"] in d["pes"]


def test_route(pg_env):
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    assert c.get("/api/stocks/DEMO/financials").json()["brief"]["label"] == "Q3/2026"
    assert c.get("/api/stocks/DEMO/financials?period=year").json()["brief"] is None
    d = c.get("/api/stocks/DEMO/implied-growth").json()
    assert d["available"] and d["pe"] == c.get("/api/stocks/DEMO/summary").json()["pe"]
    assert c.get("/api/stocks/ZZZ/implied-growth").status_code == 404
