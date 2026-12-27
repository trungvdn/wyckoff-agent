"""Tab Quy tắc bán ở khay dưới của trang Đặt lệnh (#85): lọc, danh sách mã, chi tiết, thêm, xóa, lỗi tải, màn hẹp.

Danh sách nhiều mã dùng phản hồi `/api/paper/rules` giả (số liệu của mockup); thêm, sửa, xóa chạy với API thật trên mã DEMO.
"""
from __future__ import annotations

import json
import os
import re
from collections.abc import Iterator
from datetime import date, datetime
from typing import Any

import pytest
from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"
OFF = {"ready": False, "near": False}


def _rule(i: int, kind: str, value: float, side: str, label: str, threshold: float, close: float, **kw: Any) -> dict[str, Any]:
    met = close >= threshold if kind == "profit_pct" else close <= threshold if kind == "loss_pct" else close < threshold
    gap = None if met else round((threshold / close - 1) * 100, 2)
    return {"id": i, "symbol": "", "kind": kind, "value": value, "side": side, "sufficient": False, "vol_min": 0, "min_sessions": 1,
            "period": 0, "near": gap is not None and abs(gap) <= 2, "label": label, "now": close, "now_type": "price",
            "threshold": threshold, "trigger": threshold, "trigger_mode": "up" if kind == "profit_pct" else "down",
            "threshold_text": None, "reference": None, "reference_date": None, "detail": None, "met": met, "fresh": False,
            "since": "2026-12-24" if met else None, "sessions": 2 if met else None, "gap_pct": gap, "note": None, "error": None,
            "set_id": None, "set_name": None, "key": f"p{i}", "in_ready": met, **kw}


def _pos(symbol: str, name: str, cost: float, close: float, qty: int, available: int, rules: list[dict[str, Any]]) -> dict[str, Any]:
    pnl = round((close - cost) * 1000 * qty)
    return {"symbol": symbol, "name": name, "quantity": qty, "available": available, "avg_cost": cost, "close": close,
            "opened": "2026-11-23", "pnl_vnd": pnl, "pnl_pct": round((close / cost - 1) * 100, 2), "rules": rules,
            "exit": {"profit": OFF, "loss": OFF}, "as_of": "2026-12-25" if rules else None, "held": True}


def _loss(i: int, pct: int, cost: float, close: float) -> dict[str, Any]:
    return _rule(i, "loss_pct", pct, "loss", f"Lỗ quá {pct}%", round(cost * (1 - pct / 100), 2), close)


def _gain(i: int, pct: int, cost: float, close: float) -> dict[str, Any]:
    return _rule(i, "profit_pct", pct, "profit", f"Lãi đạt {pct}%", round(cost * (1 + pct / 100), 2), close)


OVERVIEW: dict[str, Any] = {
    "positions": [
        _pos("ACB", "Á Châu", 20, 21.75, 700, 500, [_loss(1, 5, 20, 21.75), _gain(2, 10, 20, 21.75)]),
        _pos("HPG", "Hòa Phát", 25, 23.6, 800, 600, [
            _loss(3, 4, 25, 23.6),
            _rule(4, "below_sma_fast", -3, "loss", "Đóng cửa dưới SMA50 3%", 24.4, 23.6, reference=25.2),
            _gain(5, 8, 25, 23.6), _gain(6, 14, 25, 23.6)]),
        _pos("MWG", "Thế Giới Di Động", 80, 82.5, 200, 200, [_loss(7, 5, 80, 82.5), _gain(8, 10, 80, 82.5)]),
        _pos("SSI", "Chứng khoán SSI", 30, 29.5, 600, 0, []),
        _pos("VCB", "Vietcombank", 60, 66.9, 400, 400, [_loss(9, 6, 60, 66.9), _gain(10, 10, 60, 66.9)]),
        _pos("VNM", "Vinamilk", 65, 66, 300, 300, []),
    ],
    "pending": [], "max": 10, "near_pct": 2.0, "closed": False,
    "catalog": [{"group": "Theo đường trung bình", "kinds": [
        {"kind": "below_sma_fast", "label": "Đóng cửa dưới SMA50", "line": "SMA50", "value_label": "Dưới đường bao nhiêu (%)"}]}],
}


def _open(page: Page) -> Any:
    phone = (page.viewport_size or {"width": 1366})["width"] < 1081
    page.goto(PATH)
    if phone:
        page.get_by_role("tablist", name="Khu vực").get_by_role("tab").last.click()
    page.get_by_role("tab", name="Quy tắc bán", exact=True).click()
    region = page.get_by_role("region", name="Quy tắc bán", exact=True)
    expect(region).to_be_visible()
    return region


def _mock(page: Page, body: dict[str, Any] = OVERVIEW) -> None:
    page.route(re.compile(r"/api/paper/rules(\?.*)?$"), lambda r: r.fulfill(
        status=200, content_type="application/json", body=json.dumps(body)) if r.request.method == "GET" else r.fallback())


def _shot(page: Page, name: str) -> None:
    """Ảnh để xem bằng mắt khi đặt WYCKOFF_UI_SHOTS (thư mục); chạy thường thì bỏ qua."""
    if out := os.environ.get("WYCKOFF_UI_SHOTS"):
        page.screenshot(path=f"{out}/{name}.png")


def test_loc_va_xem_tung_ma(page: Page) -> None:
    _mock(page)
    region = _open(page)
    expect(region).to_contain_text("Theo giá đóng cửa ngày 25/12/2026 · Chỉ cảnh báo, không tự bán")
    filters = region.get_by_role("group", name="Lọc theo trạng thái mã")
    for name in ("Tất cả 6", "Đã đạt 2", "Gần đạt 1", "Đang theo dõi 1", "Chưa thiết lập 2"):
        expect(filters.get_by_role("button", name=name)).to_be_visible()
    rows = region.get_by_role("group", name="Mã đang nắm giữ").get_by_role("button")
    assert [t.split()[0] for t in rows.all_inner_texts()] == ["HPG", "VCB", "ACB", "MWG", "SSI", "VNM"]

    rows.filter(has_text="HPG").click()
    detail = region.get_by_role("article", name="HPG")
    expect(detail).to_contain_text("Hòa Phát")
    expect(detail).to_contain_text("600 / 800")
    expect(detail).to_contain_text(re.compile(r"-1\.120\.000\sđ"))
    expect(detail).to_contain_text("2 / 4 quy tắc đã đạt.")
    lines = detail.get_by_role("list", name="Quy tắc bán của HPG").get_by_role("listitem")
    expect(lines).to_have_count(4)
    expect(lines.nth(0)).to_contain_text("Chốt lỗ -4%")
    expect(lines.nth(0)).to_contain_text("Đã đạt")
    expect(lines.nth(0)).to_contain_text("≤ 24.00")
    expect(lines.nth(0)).to_contain_text("Thấp hơn 0.40")
    expect(lines.nth(0)).to_contain_text(re.compile(r"-800\.000\sđ"))
    expect(lines.nth(1)).to_contain_text("SMA50 25.20")
    expect(lines.nth(2)).to_contain_text("Còn 14,41%")
    expect(page.get_by_role("textbox", name="Mã", exact=True)).to_have_value("HPG")      # bàn giao dịch theo mã vừa chọn
    _shot(page, "rong")
    lines.nth(3).scroll_into_view_if_needed()
    _shot(page, "rong-duoi")
    assert region.evaluate("e => e.scrollWidth <= e.clientWidth")

    region.get_by_role("button", name="Mở rộng").click()
    expect(region.get_by_role("searchbox", name="Tìm mã")).to_be_hidden()
    _shot(page, "mo-rong")
    region.get_by_role("button", name="Danh sách mã").click()

    filters.get_by_role("button", name="Chưa thiết lập 2").click()
    expect(rows).to_have_count(2)
    detail = region.get_by_role("article", name="SSI")
    expect(detail).to_contain_text("Chưa thiết lập quy tắc cho SSI")
    expect(detail.get_by_role("button", name="Mở phiếu bán SSI")).to_be_disabled()        # chưa có cổ phiếu khả dụng
    region.get_by_role("searchbox", name="Tìm mã").fill("zzz")
    expect(region).to_contain_text("Không có mã phù hợp")
    region.get_by_role("button", name="Xem tất cả").click()
    expect(rows).to_have_count(6)


def test_man_hep_khong_tran_ngang(page: Page) -> None:
    _mock(page)
    page.set_viewport_size({"width": 390, "height": 844})
    region = _open(page)
    region.get_by_role("group", name="Mã đang nắm giữ").get_by_role("button").filter(has_text="HPG").click()
    expect(region.get_by_role("article", name="HPG")).to_be_visible()
    expect(region.get_by_role("button", name="Mở rộng")).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    region.get_by_role("article", name="HPG").evaluate("e => e.scrollIntoView()")
    _shot(page, "hep")


def test_loi_tai_co_thu_lai(page: Page) -> None:
    fail = {"on": True}
    page.route(re.compile(r"/api/paper/rules(\?.*)?$"), lambda r: r.fulfill(
        status=500 if fail["on"] else 200, content_type="application/json", body="{}" if fail["on"] else json.dumps(OVERVIEW)))
    region = _open(page)
    expect(region.get_by_role("alert")).to_be_visible()
    fail["on"] = False
    region.get_by_role("button", name="Thử lại").click()
    expect(region.get_by_role("article")).to_be_visible()
    expect(region.get_by_role("alert")).to_have_count(0)


@pytest.fixture
def holding(page: Page, server_env: dict[str, str]) -> Iterator[Page]:
    """Tài khoản thử đang giữ 200 DEMO, chưa có quy tắc bán."""
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    store = PaperStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), "demo@example.test", load_paper_config(), load_holidays())
    store.reset(datetime(2023, 3, 1, 9, 0, tzinfo=TZ))
    store.place("DEMO", "HOSE", "buy", "LO", 60.0, 200, ref_k=60.0, now=datetime(2023, 3, 1, 8, 30, tzinfo=TZ))
    bar = MinuteBar(datetime(2023, 3, 1, 9, 15, tzinfo=TZ), 60.0, 60.0, 60.0, 60.0, 50_000)
    store.settle_session(date(2023, 3, 1), "DEMO", [bar], now=datetime(2023, 3, 1, 15, 30, tzinfo=TZ))
    yield page
    store.reset(datetime.now(TZ))


def test_them_sua_xoa_va_mo_phieu_ban(holding: Page) -> None:
    page = holding
    region = _open(page)
    region.get_by_role("group", name="Lọc theo trạng thái mã").get_by_role("button", name="Chưa thiết lập 1").click()
    region.get_by_role("button", name="Thiết lập quy tắc").click()
    dialog = page.get_by_role("dialog", name="Thêm quy tắc bán · DEMO")
    dialog.get_by_label("Loại quy tắc").select_option("profit_pct")
    dialog.get_by_label("Mức lãi (%)").fill("10")
    expect(dialog.get_by_role("status", name="Xem trước")).to_contain_text("Đạt")
    _shot(page, "them")
    dialog.get_by_role("button", name="Lưu quy tắc").click()
    lines = region.get_by_role("list", name="Quy tắc bán của DEMO").get_by_role("listitem")
    expect(lines).to_have_count(1)                                   # mã rời nhóm Chưa thiết lập: bộ lọc về Tất cả
    expect(lines.first).to_contain_text("Chốt lãi +10%")
    expect(lines.first).to_contain_text("Đã đạt")
    expect(region.get_by_role("button", name="Tất cả 1")).to_have_attribute("aria-pressed", "true")

    region.get_by_role("button", name="Sửa quy tắc Lãi đạt 10% của DEMO").click()
    dialog = page.get_by_role("dialog", name="Sửa quy tắc bán · DEMO")
    dialog.get_by_label("Mức lãi (%)").fill("90")
    dialog.get_by_role("button", name="Lưu quy tắc").click()
    expect(lines.first).to_contain_text("Chốt lãi +90%")
    expect(lines.first).to_contain_text("Chưa đạt")

    region.get_by_role("button", name="Mở phiếu bán DEMO").click()
    expect(page.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()

    region.get_by_role("button", name="Xóa quy tắc Lãi đạt 90% của DEMO").click()
    dialog = page.get_by_role("dialog", name="Xóa quy tắc của DEMO?")
    _shot(page, "xoa")
    dialog.get_by_role("button", name="Hủy").click()
    expect(lines).to_have_count(1)
    region.get_by_role("button", name="Xóa quy tắc Lãi đạt 90% của DEMO").click()
    dialog.get_by_role("button", name="Xóa quy tắc").click()
    expect(region).to_contain_text("Chưa thiết lập quy tắc cho DEMO")
    expect(page.get_by_text("Đã xóa quy tắc · DEMO")).to_be_visible()


def test_tab_nang_khay_roi_tra_ve(page: Page) -> None:
    _mock(page)
    _open(page)
    grid = page.locator(".desk-grid")
    expect(grid).to_have_attribute("data-tray", "max")
    page.get_by_role("tab", name="Nắm giữ").click()
    expect(grid).to_have_attribute("data-tray", "mid")
