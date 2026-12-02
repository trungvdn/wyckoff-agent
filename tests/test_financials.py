"""Báo cáo tài chính cho trang Phân tích cơ bản (docs/financials.md): đọc bảng vnstock, lưu Postgres, số đo, route."""
from __future__ import annotations

from dataclasses import replace
from datetime import datetime

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from wyckoff.data.fhsc_financials import read_report, sync
from wyckoff.data.fhsc_fundamentals import Caller, FatalSourceError
from wyckoff.financials import (
    DEMO_SYMBOL, FinancialStore, Item, Report, balance_insight, book_value, cash_pattern, conversion_level, demo_items, demo_report, financial_view,
    income_insight, leverage_level, liquidity_level, parse_frame, parse_period, period_label,
)
from wyckoff.web.app import Settings, create_app

NOW = datetime(2026, 12, 2, 9, 0)


def frame(statement: str, rows: list[tuple[str, str, float | None]], template: str = "DN") -> pd.DataFrame:
    """Bảng dạng long hồ sơ v5 như vnstock 6 trả về."""
    df = pd.DataFrame([{"period": p, "id": i, "name": i.title(), "order": n, "level": 1, "unit": "VNĐ", "value": v,
                        "line_code": ""} for n, (p, i, v) in enumerate(rows)])
    df.attrs.update(template=template, statement=statement, taxonomy={"variant": "reduced"})
    return df


def test_ky_bao_cao():
    assert parse_period("2026-Q3") == (2026, 3) and parse_period("2025") == (2025, 0)
    assert parse_period("2026-Q5") is None and parse_period("Q3/2026") is None
    assert period_label("2026-Q3") == "Q3/2026" and period_label("2025") == "2025"


def test_doc_bang_vnstock_v5_v6():
    df = frame("income_statement", [("2026-Q3", "IS_NET_REVENUE", 1.5e12), ("2026-Q3", "IS_GROSS_PROFIT", None),
                                    ("bad", "IS_NET_REVENUE", 1.0)])
    items = parse_frame(df, "income_statement")
    assert [(i.period, i.item_id, i.value) for i in items] == [("2026-Q3", "IS_NET_REVENUE", 1_500_000_000_000),
                                                               ("2026-Q3", "IS_GROSS_PROFIT", None)]
    v6 = df.rename(columns={"period": "report_period", "id": "item_id", "name": "item_name", "order": "item_order",
                            "level": "item_level", "value": "item_value"})
    assert parse_frame(v6, "income_statement") == items
    template, taxonomy, _ = read_report({"income_statement": df})
    assert (template, taxonomy) == ("DN", "reduced")


def test_demo_khop_dang_thuc_ke_toan():
    vals = {(i.statement, i.period, i.item_id): i.value for i in demo_items()}
    periods = {p for (_, p, _) in vals}
    for p in periods:
        g = lambda k: vals[("balance_sheet" if k.startswith("BS") else "cash_flow" if k.startswith("CF") else "income_statement", p, k)]
        assert g("BS_TOTAL_ASSETS") == g("BS_TOTAL_LIABILITIES") + g("BS_EQUITY") == g("BS_TOTAL_LIABILITIES_AND_EQUITY")
        assert g("BS_TOTAL_ASSETS") == g("BS_SHORT_TERM_ASSETS") + g("BS_LONG_TERM_ASSETS")
        assert g("IS_GROSS_PROFIT") == g("IS_NET_REVENUE") + g("IS_COST_OF_GOODS_SOLD")
        assert g("CF_CASH_AND_CASH_EQUIVALENTS_AT_END_OF_PERIOD") == g("CF_CASH_AND_CASH_EQUIVALENTS_AT_BEGINNING_OF_PERIOD") \
            + g("CF_NET_CASH_FLOWS_DURING_THE_PERIOD")


@pytest.mark.parametrize("annual", [False, True])
def test_so_do_cong_dung(annual):
    v = financial_view(demo_report(), annual=annual)
    assert v["available"] and v["supported"] and v["mode"] == ("year" if annual else "quarter")
    assert len(v["periods"]) == (3 if annual else 8)
    steps = v["income"]["waterfall"]
    assert steps[0]["key"] == "revenue" and steps[0]["per100"] == 100.0 and steps[-1]["key"] == "net"
    by = {s["key"]: s["value"] for s in steps}
    assert by["revenue"] + by["cogs"] == by["gross"]
    assert by["gross"] + sum(s["value"] for s in steps if s["kind"] == "step" and s["key"] != "cogs") == by["net"]
    bal = v["balance"]
    assert sum(a["value"] for a in bal["assets"]) == bal["total"] == sum(s["value"] for s in bal["sources"])
    bridge = v["cashflow"]["bridge"]
    assert bridge[0]["value"] + sum(b["value"] for b in bridge[1:-1]) == bridge[-1]["value"]
    assert {s["status"] for s in v["signals"]} <= {"ok", "flag", "na"}
    assert len(v["tables"]["income_statement"][0]["values"]) == len(v["periods"])
    # Tiền là số nguyên đồng
    assert all(isinstance(s["value"], int) for s in steps)


def test_dau_hieu_bien_gop_giam_va_tinh_ttm():
    v = financial_view(demo_report())
    signals = {s["key"]: s for s in v["signals"]}
    assert signals["margin_down"]["status"] == "flag"      # DEMO cho biên gộp giảm ở các quý gần nhất
    assert signals["loss"]["status"] == "ok"
    rev = [s["revenue"] for s in v["income"]["series"]]
    assert v["income"]["kpis"]["revenue_yoy"] == round((rev[-1] - rev[-5]) / rev[-5] * 100, 2)
    assert v["ratios"][-1]["roe"] is not None


def test_buc_tranh_nhanh_tong_quan():
    v = financial_view(demo_report())
    o = v["overview"]
    assert o["period"] == v["periods"][-1]["period"] and o["label"] == "Q3/2026"
    rev = [s["revenue"] for s in v["income"]["series"]]
    assert o["revenue_ttm"] == sum(rev[-4:])                                     # 12 tháng = 4 quý gần nhất
    assert o["roe"] == v["ratios"][-1]["roe"] and o["roa"] == v["ratios"][-1]["roa"]
    assert o["flagged"] == [s["label"] for s in v["signals"] if s["status"] == "flag"] and o["flagged"]
    assert [x["period"] for x in o["spark"]] == [p["period"] for p in v["periods"]]
    assert [x["revenue"] for x in o["spark"]] == rev
    assert o["liabilities_to_equity"] > 0 and o["current_ratio"] > 0
    year = financial_view(demo_report(), annual=True)["overview"]
    assert year["label"] == "2025" and year["revenue_ttm"] == financial_view(demo_report(), annual=True)["income"]["series"][-1]["revenue"]


def test_chi_so_cung_ky_va_nhan_xet_nhanh_demo():
    k = financial_view(demo_report())["income"]["kpis"]
    assert k["revenue_yoy"] == round((k["revenue"] - k["revenue_year_ago"]) / k["revenue_year_ago"] * 100, 2)
    assert k["net_margin_year_ago"] == round(k["net_profit_year_ago"] / k["revenue_year_ago"] * 100, 2)
    ins = financial_view(demo_report())["income"]["insight"]
    assert ins["text"] == ("Doanh thu tăng +14,75% so với cùng kỳ nhưng lợi nhuận sau thuế giảm -1,21%; "
                           "biên lợi nhuận gộp thu hẹp từ 19,00% xuống 17,40%.")
    assert ins["lesson"] == "2-2"


def test_co_cau_chi_phi_sau_loi_nhuan_gop():
    v = financial_view(demo_report())
    c = v["income"]["costs"]
    vals = {i.item_id: i.value for i in demo_items() if i.statement == "income_statement" and i.period == c["period"]}
    rev = vals["IS_NET_REVENUE"]
    assert c["period"] == v["income"]["period"] and [p["key"] for p in c["parts"]] == ["selling", "admin", "financial", "tax"]
    by = {p["key"]: p for p in c["parts"]}
    assert by["financial"]["value"] == -vals["IS_FINANCIAL_EXPENSES"]       # chỉ phần chi, không trừ doanh thu tài chính
    assert by["tax"]["value"] == -vals["IS_CORPORATE_INCOME_TAX_EXPENSES"]
    assert all(isinstance(p["value"], int) and p["value"] > 0 for p in c["parts"])
    assert c["total"] == sum(p["value"] for p in c["parts"])
    assert c["total_pct_revenue"] == round(c["total"] / rev * 100, 2)
    assert by["selling"]["pct_revenue"] == round(by["selling"]["value"] / rev * 100, 2)
    # Khoản dương (hoàn nhập) bị bỏ; thiếu doanh thu thì không có cơ cấu
    items = [i if i.item_id != "IS_CORPORATE_INCOME_TAX_EXPENSES" else replace(i, value=5) for i in demo_items()]
    r = demo_report()
    no_tax = financial_view(Report(r.symbol, r.template, r.taxonomy, r.fetched_at, tuple(items)))["income"]["costs"]
    assert "tax" not in {p["key"] for p in no_tax["parts"]}
    no_rev = [i for i in demo_items() if i.item_id not in ("IS_NET_REVENUE", "IS_REVENUE")]
    assert financial_view(Report(r.symbol, r.template, r.taxonomy, r.fetched_at, tuple(no_rev)))["income"]["costs"] is None


def _with(change: dict[tuple[str, str], int]):
    """View của DEMO sau khi thay giá trị một số khoản mục (kỳ, mã dòng) -> giá trị."""
    r = demo_report()
    items = [replace(i, value=change[(i.period, i.item_id)]) if (i.period, i.item_id) in change else i for i in demo_items()]
    return financial_view(Report(r.symbol, r.template, r.taxonomy, r.fetched_at, tuple(items)))


def test_dau_hieu_phai_thu_ton_kho_doc_dung_khoan_muc():
    """Phải thu đọc khoản phải thu ngắn hạn, tồn kho đọc hàng tồn kho: đổi một khoản thì chỉ số đó đổi, hai số kia giữ."""
    def metrics(v):
        sig = {s["key"]: s for s in v["signals"]}
        return (sig["receivables_vs_revenue"]["metrics"][0]["value"], sig["inventory_vs_revenue"]["metrics"][0]["value"],
                sig["receivables_vs_revenue"]["metrics"][1]["value"])
    base = metrics(financial_view(demo_report()))
    assert len(set(base)) == 3                     # DEMO: phải thu, tồn kho, doanh thu tăng khác nhau
    ago = {i.item_id: i.value for i in demo_items() if i.period == "2025-Q3"}
    rec = metrics(_with({("2026-Q3", "BS_SHORT_TERM_RECEIVABLES"): ago["BS_SHORT_TERM_RECEIVABLES"] * 2}))
    assert rec[0] == 100.0 and rec[1:] == base[1:]
    inv = metrics(_with({("2026-Q3", "BS_INVENTORIES"): ago["BS_INVENTORIES"]}))
    assert inv[1] == 0.0 and (inv[0], inv[2]) == (base[0], base[2])


def test_dau_hieu_co_giai_thich_va_bai_hoc():
    for s in financial_view(demo_report())["signals"]:
        assert s["meaning"] and s["check"] and s["lesson_label"].startswith(f"Bài {s['lesson'].replace('-', '.')} ")
    sig = {s["key"]: s["status"] for s in financial_view(demo_report())["signals"]}
    assert sig["receivables_vs_revenue"] == "flag" and sig["inventory_vs_revenue"] == "ok"


def test_he_so_thanh_toan_hien_hanh_va_nhanh():
    v = financial_view(demo_report())
    last = v["ratios"][-1]
    bs = {i.item_id: i.value for i in demo_items() if i.period == last["period"]}
    liab = bs["BS_SHORT_TERM_LIABILITIES"]
    assert last["current_ratio"] == round(bs["BS_SHORT_TERM_ASSETS"] / liab, 2) == v["overview"]["current_ratio"]
    assert last["quick_ratio"] == round((bs["BS_SHORT_TERM_ASSETS"] - bs["BS_INVENTORIES"]) / liab, 2)
    assert last["quick_ratio"] < last["current_ratio"]
    # Thiếu hàng tồn kho thì hệ số nhanh bằng hệ số hiện hành; thiếu nợ ngắn hạn thì không tính
    r = demo_report()
    no_inv = [i for i in demo_items() if i.item_id != "BS_INVENTORIES"]
    q = financial_view(Report(r.symbol, r.template, r.taxonomy, r.fetched_at, tuple(no_inv)))["ratios"][-1]
    assert q["quick_ratio"] == q["current_ratio"]
    no_liab = [i for i in demo_items() if i.item_id != "BS_SHORT_TERM_LIABILITIES"]
    q = financial_view(Report(r.symbol, r.template, r.taxonomy, r.fetched_at, tuple(no_liab)))["ratios"][-1]
    assert q["quick_ratio"] is None and q["current_ratio"] is None


def test_can_doi_thu_tu_khuc_va_so_cung_ky():
    v = financial_view(demo_report())
    bal = v["balance"]
    keys = [a["key"] for a in bal["assets"]]
    short = {"cash", "investments", "receivables", "inventory", "other_short"}
    # Ngắn hạn liền nhau ở đầu, "khác" cuối mỗi nhóm
    assert all(k in short for k in keys[:keys.index("other_short") + 1]) and keys.index("fixed") > keys.index("other_short")
    assert keys[-1] in ("other_long", "other")
    k = bal["kpis"]
    s = bal["series"]
    assert k["total_assets"] == s[-1]["total_assets"] and k["total_assets_year_ago"] == s[-5]["total_assets"]
    assert k["total_assets_yoy"] == round((s[-1]["total_assets"] - s[-5]["total_assets"]) / s[-5]["total_assets"] * 100, 2)
    assert k["equity_yoy"] == round((s[-1]["equity"] - s[-5]["equity"]) / s[-5]["equity"] * 100, 2)
    assert k["leverage"]["level"] == "low" and k["liquidity"]["level"] == "covered"
    year = financial_view(demo_report(), annual=True)["balance"]["kpis"]
    ys = financial_view(demo_report(), annual=True)["balance"]["series"]
    assert year["total_assets_year_ago"] == ys[-2]["total_assets"]


def test_can_doi_thay_doi_so_cung_ky_va_chuoi_ngan_han():
    bal = financial_view(demo_report())["balance"]
    ch = bal["changes"]
    assert ch["label"] == "Q3/2026" and ch["base_label"] == "Q3/2025"
    old = {a["key"]: a["value"] for a in next(h for h in bal["history"] if h["period"] == ch["base_period"])["assets"]}
    for a in ch["assets"]:
        assert a["change"] == a["value"] - a["base"] and a["base"] == old.get(a["key"], 0)
    # Tài sản tăng bao nhiêu thì nguồn vốn tăng bấy nhiêu
    assert sum(a["change"] for a in ch["assets"]) == sum(s["change"] for s in ch["sources"]) == ch["total_change"]
    last = bal["series"][-1]
    assert last["current_ratio"] == round(last["short_assets"] / last["short_liabilities"], 2)


def test_dong_tien_kpi_mau_hinh_va_nhan_xet():
    c = financial_view(demo_report())["cashflow"]
    k, s = c["kpis"], c["series"]
    assert k["cfo_ttm"] == sum(x["operating"] for x in s[-4:])                    # 12 tháng = 4 quý
    assert k["investing_ttm"] == sum(x["investing"] for x in s[-4:])
    assert k["after_investing_ttm"] == k["cfo_ttm"] + k["investing_ttm"]
    assert k["cfo_ttm_yoy"] == round((k["cfo_ttm"] - k["cfo_ttm_year_ago"]) / k["cfo_ttm_year_ago"] * 100, 2)
    assert s[-1]["cfo_to_profit_ttm"] == k["cfo_to_profit"] == c["cfo_to_profit"]
    p = c["pattern"]
    assert p["code"] == "".join("+" if f["value"] >= 0 else "-" for f in p["flows"]) and p["lesson"] == "4-1"
    ins = c["insight"]
    assert ins["text"].startswith("12 tháng gần nhất, tiền thu từ kinh doanh dương 1.204,0 tỷ đồng, bằng 0,92 lần")
    assert ins["lesson"] == "4-2" and ins["lesson_label"] == "Bài 4.2 Lợi nhuận so với dòng tiền"


@pytest.mark.parametrize("cfo,cfi,cff,code", [(5, -3, -1, "+--"), (-1, -2, 4, "--+"), (0, 0, 0, "+++"), (-1, -1, -1, "---")])
def test_mau_hinh_dau_ba_dong_tien(cfo, cfi, cff, code):
    p = cash_pattern(cfo, cfi, cff)
    assert p["code"] == code and p["title"] and [f["value"] for f in p["flows"]] == [cfo, cfi, cff]
    assert cash_pattern(None, 1, 1) is None


@pytest.mark.parametrize("ratio,profit,level", [(1.0, 10, "cash"), (0.99, 10, "partial"), (0.5, 10, "partial"),
                                                (0.49, 10, "low"), (2.0, -10, None), (None, 10, None)])
def test_nhan_tien_kinh_doanh_tren_loi_nhuan(ratio, profit, level):
    assert (conversion_level(ratio, profit) or {}).get("level") == level


@pytest.mark.parametrize("ratio,equity,level", [
    (0.99, 1, "low"), (1.0, 1, "mid"), (2.0, 1, "mid"), (2.01, 1, "high"), (None, 1, None), (0.5, 0, None), (-0.5, -10, None),
])
def test_nhan_muc_no_tren_von_chu(ratio, equity, level):
    got = leverage_level(ratio, equity)
    assert (got or {}).get("level") == level
    if level == "mid":
        assert got["text"] == "Trung bình • Nợ 1–2 lần vốn chủ"


def test_nhan_thanh_toan_hien_hanh():
    assert liquidity_level(1.0)["level"] == "covered" and liquidity_level(0.99)["level"] == "short"
    assert liquidity_level(None) is None


def kp(rev_g, np_, np_ago, gm=20.0, gm_ago=20.0):
    np_g = round((np_ - np_ago) / np_ago * 100, 2) if np_ago > 0 else None
    return {"revenue_yoy": rev_g, "net_profit": np_, "net_profit_year_ago": np_ago, "profit_yoy": np_g,
            "gross_margin": gm, "gross_margin_year_ago": gm_ago}


@pytest.mark.parametrize("k, lesson, has", [
    (kp(10.0, 120, 100), "2-4", "lợi nhuận sau thuế tăng +20,00% (nhanh hơn doanh thu); biên lợi nhuận gộp gần như giữ nguyên"),
    (kp(10.0, 105, 100, gm=22.0), "2-4", "(chậm hơn doanh thu); biên lợi nhuận gộp mở rộng từ 20,00% lên 22,00%"),
    (kp(10.0, 90, 100), "2-3", "Xem các bước chi phí"),               # ngược chiều nhưng biên gộp không đổi: chênh ở chi phí
    (kp(-5.0, 110, 100, gm=23.0), "2-2", "Doanh thu giảm -5,00% so với cùng kỳ nhưng lợi nhuận sau thuế tăng"),
    (kp(3.0, -10, 100), "2-3", "kỳ này lỗ sau thuế trong khi cùng kỳ có lãi"),
    (kp(3.0, 10, -100), "2-3", "kỳ này có lãi sau thuế trong khi cùng kỳ lỗ"),
    (kp(3.0, -10, -100), "2-3", "âm ở cả kỳ này và cùng kỳ"),
])
def test_nhan_xet_nhanh_theo_mau(k, lesson, has):
    ins = income_insight(k)
    assert ins["lesson"] == lesson and has in ins["text"]
    assert not any(w in ins["text"].lower() for w in ("nên mua", "nên bán", "tốt", "xấu", "khuyến nghị"))


def test_nhan_xet_nhanh_thieu_so_thi_khong_co():
    assert income_insight(kp(None, 10, 5)) is None
    assert income_insight({"revenue_yoy": 5.0, "net_profit": None, "net_profit_year_ago": 3}) is None


def _changes(assets, debt, own):
    rows = [{"key": key, "label": label, "change": c} for key, label, c in assets]
    return {"assets": rows, "sources": [{"key": "short_liab", "change": debt}, {"key": "equity", "change": own}],
            "total_change": debt + own}


@pytest.mark.parametrize("k, ch, lesson, has", [
    ({"total_assets_yoy": 8.2, "liabilities_to_equity": 0.5, "equity": 10, "current_ratio": 1.4},
     _changes([("fixed", "Tài sản cố định", 300 * 10**9), ("cash", "Tiền", -50 * 10**9)], 200 * 10**9, 50 * 10**9), "3-1",
     "Tổng tài sản tăng +8,20% so với cùng kỳ, tăng nhiều nhất ở tài sản cố định (+300,0 tỷ đồng); phần tăng thêm đến từ "
     "nợ phải trả +200,0 tỷ đồng và vốn chủ +50,0 tỷ đồng. Nợ phải trả bằng 0,50 lần vốn chủ, tài sản ngắn hạn đủ phủ nợ "
     "ngắn hạn (1,40 lần)."),
    ({"total_assets_yoy": 3.0, "liabilities_to_equity": 0.8, "equity": 10, "current_ratio": 1.2},
     _changes([("inventory", "Hàng tồn kho", 90 * 10**9)], 60 * 10**9, 30 * 10**9), "3-2", "tăng nhiều nhất ở hàng tồn kho"),
    ({"total_assets_yoy": -4.0, "liabilities_to_equity": 2.6, "equity": 10, "current_ratio": 1.1},
     _changes([("cash", "Tiền", -80 * 10**9)], -70 * 10**9, -10 * 10**9), "3-3", "giảm nhiều nhất ở tiền (-80,0 tỷ đồng); phần giảm đi"),
    ({"total_assets_yoy": 1.0, "liabilities_to_equity": 2.6, "equity": 10, "current_ratio": 0.8}, None, "3-4",
     "Nợ phải trả bằng 2,60 lần vốn chủ, tài sản ngắn hạn ít hơn nợ ngắn hạn (0,80 lần)."),
])
def test_nhan_xet_nhanh_can_doi(k, ch, lesson, has):
    """Nhận xét nhanh tab Cân đối kế toán: câu theo mẫu, bài theo thứ tự ưu tiên 3.4, 3.3, 3.2, 3.1; chỉ mô tả."""
    ins = balance_insight(k, ch)
    assert ins["lesson"] == lesson and has in ins["text"] and ins["lesson_label"].startswith(f"Bài {lesson.replace('-', '.')} ")
    assert not any(w in ins["text"].lower() for w in ("nên mua", "nên bán", "tốt", "xấu", "khuyến nghị"))
    assert balance_insight({"total_assets_yoy": None}, ch) is None


def test_nhan_xet_nhanh_can_doi_cua_demo():
    for annual in (False, True):
        ins = financial_view(demo_report(), annual=annual)["balance"]["insight"]
        assert ins["text"].startswith("Tổng tài sản tăng") and ins["lesson"] in ("3-1", "3-2", "3-3", "3-4")


def test_von_chu_cho_pb_lay_ky_gan_nhat():
    rep = demo_report()
    eq = financial_view(rep)["overview"]
    assert eq is not None
    q3 = [i for i in rep.items if i.period == "2026-Q3" and i.statement == "balance_sheet"]
    parent = next(i.value for i in q3 if i.item_id == "BS_EQUITY") - next((i.value for i in q3 if i.item_id == "BS_MINORITY_INTEREST"), 0)
    assert book_value(rep) == parent
    only_year = Report("AAA", "DN", "reduced", "", tuple(i for i in rep.items if i.period in ("2024", "2025")))
    assert book_value(only_year) == book_value(Report("AAA", "DN", "reduced", "", tuple(i for i in rep.items if i.period == "2025")))
    assert book_value(None) is None


def test_mau_bieu_chua_ho_tro_va_chua_co_bao_cao():
    bank = Report("VCB", "TCTD", "reduced", "2026-12-01T10:00:00", (Item("balance_sheet", "2026-Q3", "BS_TOTAL_ASSETS",
                                                                         "Tổng", 1, 1, 10),))
    v = financial_view(bank)
    assert v["available"] and not v["supported"] and "income" not in v
    assert financial_view(None) == {"available": False}


def test_luu_va_doc_lai(db):
    store = FinancialStore(db)
    items = [i for i in demo_items() if i.period.startswith("2026")]
    n = store.replace("HPG", "DN", "reduced", items, "2026-12-01T10:00:00")
    assert n == len(items)
    rep = store.report("HPG")
    assert rep is not None and rep.template == "DN" and len(rep.items) == n
    assert set(rep.items) == set(items)
    store.replace("HPG", "DN", "full", items[:3], "2026-12-02T10:00:00")      # tải lại thay toàn bộ
    rep = store.report("HPG")
    assert rep.taxonomy == "full" and len(rep.items) == 3
    assert store.fetched() == {"HPG": "2026-12-02T10:00:00"}
    assert store.report("FPT") is None
    assert store.report(DEMO_SYMBOL).taxonomy == "demo"       # DEMO không cần database


class FakeClient:
    def __init__(self, fail: dict[str, Exception] | None = None) -> None:
        self.calls: list[tuple[str, str]] = []
        self.fail = fail or {}

    def statement(self, symbol: str, statement: str) -> pd.DataFrame:
        self.calls.append((symbol, statement))
        if symbol in self.fail:
            raise self.fail[symbol]
        prefix = {"income_statement": "IS", "balance_sheet": "BS", "cash_flow": "CF"}[statement]
        return frame(statement, [("2026-Q3", f"{prefix}_X", 1.0), ("2025", f"{prefix}_X", 2.0)])


def no_sleep() -> Caller:
    return Caller(min_interval=0, sleep=lambda s: None)


def test_dong_bo_bo_qua_ma_con_moi_va_loi_mot_ma(db):
    store = FinancialStore(db)
    store.replace("AAA", "DN", "reduced", [Item("income_statement", "2026-Q3", "IS_X", "X", 1, 1, 1)],
                  "2026-11-30T10:00:00")
    client = FakeClient({"BBB": ValueError("không có số liệu")})
    rep = sync(client, store, ["AAA", "BBB", "CCC"], caller=no_sleep(), now=lambda: NOW)
    assert (rep.fetched, rep.skipped_fresh, rep.failed) == (1, 1, ["BBB"])
    assert rep.templates == {"DN": 1} and rep.rows == 6
    assert len(store.report("CCC").items) == 6
    assert ("AAA", "income_statement") not in client.calls


def test_dong_bo_dry_run_khong_ghi_va_dung_khi_loi_khoa(db):
    store = FinancialStore(db)
    rep = sync(FakeClient(), store, ["AAA"], caller=no_sleep(), dry_run=True, now=lambda: NOW)
    assert rep.fetched == 1 and store.report("AAA") is None

    def fatal(label, fn):
        raise FatalSourceError("CredentialError: thiếu khóa")
    rep = sync(FakeClient(), store, ["AAA", "BBB"], caller=fatal, now=lambda: NOW)
    assert rep.aborted and rep.fetched == 0


@pytest.fixture
def client(pg_env) -> TestClient:
    return TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))


def test_route_bao_cao_tai_chinh(client):
    r = client.get("/api/stocks/demo/financials?period=year")
    assert r.status_code == 200 and r.json()["mode"] == "year" and r.json()["periods"]
    assert client.get("/api/stocks/DEMO/financials?period=month").status_code == 422
    assert client.get("/api/stocks/ZZZ/financials").json() == {"available": False}


def test_route_tom_tat_co_thay_doi_gia_va_pb(client):
    r = client.get("/api/stocks/DEMO/summary").json()
    assert r["change"] == pytest.approx(r["price"] - r["prev_close"], abs=0.01)
    assert {"change_pct", "pb", "book_value_per_share"} <= r.keys()


def test_ma_vi_du_thuc_hanh_chi_lay_mau_doanh_nghiep_thuong(db):
    """Nút "Xem trên mã thật" (#100 giai đoạn 2): chỉ mã ví dụ đã có báo cáo mẫu DN, xếp ABC; chưa có mã nào thì DEMO."""
    store = FinancialStore(db)
    assert store.practice_symbols(("VNM", "FPT", "VCB")) == ["DEMO"]
    item = [Item("income_statement", "2026-Q3", "IS_X", "X", 1, 1, 1)]
    for sym, template in (("VNM", "DN"), ("FPT", "DN"), ("VCB", "TCTD"), ("AAA", "DN")):
        store.replace(sym, template, "reduced", item, "2026-12-01T10:00:00")
    assert store.practice_symbols(("VNM", "FPT", "VCB")) == ["FPT", "VNM"]
