"""Bốn tab báo cáo theo từng kỳ (wyckoff/fin_periods.py, docs/financials.md#bốn-tab-báo-cáo)."""
from __future__ import annotations

import json
import re
from collections.abc import Callable
from dataclasses import replace
from datetime import datetime
from typing import Any

import pytest

from wyckoff.fin_periods import balance_title, build_detail, cash_title, income_title
from wyckoff.financials import BS, CF, IS, Report, demo_report, financial_view

NOW = datetime(2026, 12, 23, 9, 0)
TY = 1_000_000_000
LAST = "2026-Q3"
Change = Callable[[str, str, int], "int | None"]


def report(change: Change | None = None, drop: tuple[str, ...] = ()) -> Report:
    """DEMO với vài dòng đổi số: `change(kỳ, mã dòng, số cũ)`; `drop` bỏ hẳn các mã dòng."""
    r = demo_report()
    items = [i for i in r.items if i.item_id not in drop]
    if change:
        items = [i if i.value is None else replace(i, value=change(i.period, i.item_id, i.value)) for i in items]
    return replace(r, items=tuple(items))


def detail(r: Report, annual: bool = False) -> dict[str, Any]:
    d = build_detail(r, financial_view(r, annual=annual))
    assert d is not None
    return d


def strings(x: Any) -> list[str]:
    if isinstance(x, str):
        return [x]
    if isinstance(x, dict):
        return [s for v in x.values() for s in strings(v)]
    return [s for v in x for s in strings(v)] if isinstance(x, list) else []


def loss(p: str, k: str, v: int) -> int:
    """Quý cuối giá vốn vượt doanh thu: lỗ gộp, lỗ sau thuế, tiền kinh doanh âm."""
    if p != LAST:
        return v
    return {"IS_COST_OF_GOODS_SOLD": v - 900 * TY, "IS_GROSS_PROFIT": v - 900 * TY, "IS_NET_PROFIT_AFTER_TAX": v - 900 * TY,
            "CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES": v - 900 * TY,
            "CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD": v - 900 * TY}.get(k, v)


@pytest.mark.parametrize("annual", [False, True])
@pytest.mark.parametrize("change", [None, loss])
def test_cac_khoan_cong_dung(annual: bool, change: Change | None):
    d = detail(report(change), annual)
    assert len(d["periods"]) == (3 if annual else 8)
    for x in d["periods"]:
        inc, bal, cash = x["income"], x["balance"], x["cash"]
        assert sum(c["value"] for c in inc["costs"]) == inc["revenue"]            # 100 đồng chia hết, gồm cả phần giữ lại
        if inc["bridge"]:
            b = inc["bridge"]
            assert b["base"] + sum(s["value"] for s in b["steps"]) == b["now"] and b["up"] - b["down"] == b["delta"]
        assert sum(a["value"] for a in bal["assets"]) == bal["total"] == sum(s["value"] for s in bal["sources"])
        assert bal["coverage"]["steps"][-1]["value"] == bal["short_assets"]
        if bal["funds"]:
            assert sum(u["value"] for u in bal["funds"]["uses"]) == bal["funds"]["total"]
        for w in (cash["year"], cash["single"]):
            if w:
                assert w["begin"] + sum(f["value"] for f in w["flows"]) + w["other"] == w["end"]
                assert sum(f["value"] for f in w["inflows"]) == sum(f["value"] for f in w["outflows"])
                assert len(w["captions"]) == 5


def test_chu_khop_mockup_da_duyet():
    x = detail(demo_report())["periods"][-1]
    assert x["income"]["title"] == "Lợi nhuận giảm 3,9 tỷ dù doanh thu tăng 516,9 tỷ"
    assert x["income"]["mix_title"] == "Bán 100 đồng, giữ lại 7,9 đồng"
    assert x["balance"]["title"] == "Tài sản tăng 2.304,9 tỷ, 60% số đó đến từ nợ phải trả"
    assert x["balance"]["coverage"]["title"] == "Phải bán được hàng tồn kho mới đủ trả nợ ngắn hạn"
    assert x["cash"]["title"] == "Tiền tự kiếm đủ trả cho đầu tư, còn dư 425,2 tỷ"
    assert [f["value"] for f in x["cash"]["facts"]] == ["1.204,0 tỷ", "0,92 lần", "425,2 tỷ", "1.765 tỷ"]


def test_khong_nhin_truoc():
    """Bỏ các quý sau thì số của quý đang xem không đổi (trừ dấu hiệu, chuỗi vẽ theo kỳ hiển thị)."""
    full, cut = demo_report(), report()
    cut = replace(cut, items=tuple(i for i in cut.items if "Q" not in i.period or i.period <= "2025-Q4"))
    a = {x["period"]: x for x in detail(full)["periods"]}
    b = {x["period"]: x for x in detail(cut)["periods"]}
    assert a["2025-Q4"] == b["2025-Q4"]
    cell = lambda d: {s["key"]: next(c for c in s["cells"] if c["period"] == "2025-Q4") for s in d["signals"]}   # noqa: E731
    assert cell(detail(full)) == cell(detail(cut))


def test_quy_lo():
    x = detail(report(loss))["periods"][-1]
    inc = x["income"]
    assert inc["title"].startswith("Chuyển từ lãi sang lỗ") and inc["mix_title"].startswith("Bán 100 đồng, lỗ")
    assert "lỗ gộp" in inc["captions"][1]["text"] and inc["captions"][3]["title"].startswith("Chi phí vượt doanh thu")
    assert x["cash"]["single"]["captions"][1]["title"].startswith("Kinh doanh tiêu mất")


def test_von_chu_am_va_von_luu_dong_am():
    def f(p: str, k: str, v: int) -> int:
        move = {"BS_TOTAL_LIABILITIES": 14_000 * TY, "BS_SHORT_TERM_LIABILITIES": 14_000 * TY, "BS_EQUITY": -14_000 * TY}
        return v + move.get(k, 0) if p == LAST else v
    d = detail(report(f))
    x = d["periods"][-1]["balance"]
    assert x["title"].startswith("Nợ phải trả lớn hơn tài sản") and "vốn chủ đang âm" in x["captions"][1]["text"]
    assert x["working_capital"] < 0 and x["captions"][4]["title"].startswith("Còn thiếu")
    assert x["coverage"]["title"] == "Tài sản ngắn hạn không đủ trả nợ ngắn hạn"
    assert next(r for r in d["ratios"] if r["key"] == "leverage")["values"][-1] is None


def test_dau_tu_ngan_han_la_mot_khoan_rieng():
    r = report()
    extra = [replace(i, item_id="BS_SHORT_TERM_INVESTMENTS", name="Đầu tư tài chính ngắn hạn", value=100 * TY)
             for i in r.items if i.item_id == "BS_INVENTORIES"]
    x = detail(replace(r, items=(*r.items, *extra)))["periods"][-1]["balance"]
    assert [a["key"] for a in x["assets"]][:2] == ["cash", "investments"]
    assert sum(a["value"] for a in x["assets"]) == x["total"]


def test_thieu_so():
    d = detail(report(drop=("BS_SHORT_TERM_ASSETS", "BS_LONG_TERM_ASSETS")))["periods"][-1]
    assert d["balance"]["coverage"] is None and [a["key"] for a in d["balance"]["assets"]] == ["other"] and len(d["balance"]["captions"]) == 2
    d = detail(report(drop=("CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD",)))["periods"][-1]
    assert d["cash"]["year"] is None and d["cash"]["single"] is None and d["cash"]["title"]
    d = detail(report(drop=("CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES",)))["periods"][-1]
    assert d["cash"] is None
    d = detail(report(drop=("IS_GROSS_PROFIT",)))["periods"][-1]
    assert d["income"]["title"] == "Lợi nhuận giảm 3,9 tỷ dù doanh thu tăng 516,9 tỷ"   # tính lại từ giá vốn
    d = detail(report(drop=("IS_GROSS_PROFIT", "IS_COST_OF_GOODS_SOLD")))["periods"][-1]
    assert d["income"] is None


def test_chua_co_cung_ky():
    r = demo_report()
    d = detail(replace(r, items=tuple(i for i in r.items if i.period == LAST)))
    x = d["periods"][-1]
    assert x["income"]["bridge"] is None and len(x["income"]["captions"]) == 4 and x["balance"]["funds"] is None
    assert x["cash"]["year"] is None and x["cash"]["single"] and x["cash"]["title"]


def test_mau_khac_va_chua_co_bao_cao():
    r = replace(demo_report(), template="NH")
    assert build_detail(r, financial_view(r)) is None
    assert build_detail(None, financial_view(None)) is None


def test_dau_hieu_dem_ky_lien_nhau():
    d = detail(demo_report())
    row = next(s for s in d["signals"] if s["key"] == "receivables_vs_revenue")
    assert [c["streak"] for c in row["cells"]] == [0, 0, 0, 1, 2, 3, 4, 5]
    last = {s["key"]: s["status"] for s in financial_view(demo_report())["signals"]}
    assert {s["key"]: s["cells"][-1]["status"] for s in d["signals"]} == last      # ô cuối khớp khối Dấu hiệu ở Tổng quan


def test_chi_so_va_vi_tri():
    d = detail(demo_report())
    assert [r["key"] for r in d["ratios"]] == ["roe", "roa", "net_margin", "current_ratio", "quick_ratio", "leverage", "receivable_days",
                                               "inventory_days", "cash_to_profit"]
    for r in d["ratios"]:
        known = [p for p in r["positions"] if p is not None]
        assert min(known) == 0 and max(known) == 100
        assert [v is None for v in r["values"]] == [p is None for p in r["positions"]]


def test_bang_so_du_ba_don_vi():
    v = financial_view(demo_report())
    rev = next(r for r in v["tables"][IS] if r["id"] == "IS_NET_REVENUE")
    assert set(rev["pct"]) == {100.0} and rev["yoy"][-1] == 14.75 and rev["core"] == 0
    cogs = next(r for r in v["tables"][IS] if r["id"] == "IS_COST_OF_GOODS_SOLD")
    assert cogs["yoy"][-1] > 0          # chi phí ghi số âm, chi nhiều hơn là tăng
    assert next(r for r in v["tables"][BS] if r["id"] == "BS_TOTAL_ASSETS")["pct"][-1] == 100
    cash = {r["id"]: r for r in v["tables"][CF]}
    begin, end = cash["CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD"], cash["CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD"]
    assert begin["ttm"][-1] + cash["CF_NET_CASH_FLOWS_DURING_THE_PERIOD"]["ttm"][-1] == end["ttm"][-1] == end["values"][-1]
    assert "ttm" not in financial_view(demo_report(), annual=True)["tables"][CF][0]


@pytest.mark.parametrize("change", [None, loss])
@pytest.mark.parametrize("annual", [False, True])
def test_cau_chu_sach(annual: bool, change: Change | None):
    """Không số kiểu Anh, không nan, không lời khuyên; chế độ năm không còn chữ "cùng kỳ"."""
    d = detail(report(change), annual)
    json.dumps(d, allow_nan=False)
    text = [s for k in ("periods", "margins", "cash_series", "ratios") for s in strings(d[k])]
    for s in text:
        assert not re.search(r"\d+\.\d{1,2}(?!\d)|\bnan\b|None|-0,0|  ", s), s
        assert not re.search(r"nên mua|nên bán|khuyến nghị|giá mục tiêu", s.lower()), s
        if annual:
            assert "ùng kỳ" not in s, s


def test_mau_tieu_de():
    def lines(rev: int, net: int) -> dict[str, int]:
        return {"revenue": rev * TY, "net": net * TY}
    assert income_title(lines(100, 5), lines(90, -3), "Q1/2026") == "Chuyển từ lỗ sang lãi 5,0 tỷ khi doanh thu tăng 10,0 tỷ"
    assert income_title(lines(100, -5), lines(90, -9), "Q1/2026") == "Vẫn lỗ 5,0 tỷ, ít hơn cùng kỳ 4,0 tỷ"
    assert income_title(lines(80, 6), lines(90, 5), "Q1/2026") == "Lợi nhuận tăng 1,0 tỷ dù doanh thu giảm 10,0 tỷ"
    assert income_title(lines(80, 4), lines(90, 5), "Q1/2026") == "Lợi nhuận giảm 1,0 tỷ khi doanh thu giảm 10,0 tỷ"
    assert income_title(lines(80, 4), None, "Q1/2026") == "Q1/2026 lãi 4,0 tỷ trên doanh thu 80,0 tỷ"

    def sheet(total: int, liab: int) -> dict[str, int]:
        return {"total": total * TY, "liab": liab * TY, "equity": (total - liab) * TY}
    assert balance_title(sheet(110, 40), sheet(100, 42)) == "Tài sản tăng 10,0 tỷ, toàn bộ nhờ vốn chủ"
    assert balance_title(sheet(110, 60), sheet(100, 42)) == "Tài sản tăng 10,0 tỷ, toàn bộ đến từ nợ phải trả"
    assert balance_title(sheet(90, 30), sheet(100, 42)) == "Tài sản giảm 10,0 tỷ, nợ phải trả giảm 12,0 tỷ"
    assert cash_title(-5 * TY, -5 * TY, "12 tháng") == "Kinh doanh đang tiêu tiền, 5,0 tỷ trong 12 tháng"
    assert cash_title(5 * TY, -9 * TY, "12 tháng") == "Tiền tự kiếm chưa đủ cho đầu tư, thiếu 4,0 tỷ"
    assert cash_title(5 * TY, 4 * TY, "12 tháng") == "Kinh doanh và đầu tư cùng mang tiền về, 9,0 tỷ"


def test_thieu_mot_quy_thi_dem_lai():
    r = demo_report()
    d = detail(replace(r, items=tuple(i for i in r.items if i.period != "2026-Q1")))
    row = next(s for s in d["signals"] if s["key"] == "receivables_vs_revenue")
    at = {c["period"]: c["streak"] for c in row["cells"]}
    assert at["2025-Q4"] >= 2 and at["2026-Q2"] <= 1


def test_so_nguon_lech_thi_khong_ket_luan_tra_no():
    d = detail(report(lambda p, k, v: v * 5 if p == LAST and k == "BS_INVENTORIES" else v))["periods"][-1]
    assert d["balance"]["coverage"] is None and len(d["balance"]["captions"]) == 2
