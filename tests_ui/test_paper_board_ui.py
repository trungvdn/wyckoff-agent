"""Bảng giá Đầu tư giả lập (#85, docs/paper-trading.md#bảng-giá): bảng, bộ lọc, ngăn chi tiết, phím tắt, bảng trượt.
Bảng giá đọc `cache/` (trống trong phiên test) nên `/api/paper/board` và nến được thay bằng số mẫu cố định."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

URL = "/dau-tu-gia-lap/bang-gia"


def _row(symbol: str, price: float, ref: float, **kw) -> dict:
    state = "up" if price > ref else "down" if price < ref else "ref"
    level = lambda p: {"price": p, "qty": 1200, "state": state}  # noqa: E731
    return {"symbol": symbol, "name": f"Công ty Cổ phần {symbol}", "exchange": "HOSE", "session": "2026-12-22", "price": price,
            "change": round(price - ref, 2), "change_pct": round((price - ref) / ref * 100, 2), "ref": ref, "ceiling": round(ref * 1.07, 2),
            "floor": round(ref * 0.93, 2), "high": max(price, ref), "low": min(price, ref), "volume": 1_500_000, "stale": False,
            "price_state": state, "high_state": state, "low_state": state, "bid": [level(price)], "offer": [level(price + 0.05)],
            "foreign": {"buy": 5000, "sell": 2000, "room": 1_000_000}, "last_qty": 100, "live": True, "held": False, "vn30": True,
            "sector": "Thép", "volume_pct": 120, "value": 30_000_000_000, "bid_total": 1200, "offer_total": 1200, "foreign_net": 3000, **kw}


BOARD = {"group": "all", "list": None, "session_day": "2026-12-22", "counts": {"held": 0}, "as_of": "2026-12-22T10:00:00+07:00",
         "liquidity": {"groups": ["hnx", "upcom"], "min_value_bn": 0.5, "sessions": 20},
         "rows": [_row("AAA", 10.5, 10.0), _row("BBB", 19.0, 20.0),
                  _row("CCC", 31.0, 30.0, live=False, stale=True, session="2026-12-21", bid=[], offer=[], bid_total=None, offer_total=None)]}


@pytest.fixture
def board(page: Page) -> Page:
    """Mở Bảng giá rồi đổi nhóm để bảng nhận số mẫu (lần đầu do server dựng)."""
    page.route("**/api/paper/board*", lambda r: r.fulfill(json=BOARD))
    page.route("**/api/paper/candles/*", lambda r: r.fulfill(json={"symbol": "AAA", "candles": [
        {"t": f"2026-12-{d:02d}", "o": 10, "h": 11, "l": 9.5, "c": 10.5, "v": 1000 * d} for d in range(1, 21)]}))
    page.goto(URL)
    page.get_by_role("group", name="Lọc theo nhóm").get_by_role("button", name="HOSE").click()
    expect(page.locator("tr[data-row]")).to_have_count(3)
    return page


def test_loc_va_ma_con_gia_phien_truoc(board: Page) -> None:
    expect(board.get_by_text("1 mã còn giá phiên trước")).to_be_visible()
    board.get_by_role("group", name="Lọc nhanh").get_by_role("button", name=re.compile("^Tăng")).click()
    expect(board.locator("tr[data-row]")).to_have_count(1)          # CCC tăng nhưng là giá phiên trước: không tính
    expect(board.locator('tr[data-row="AAA"]')).to_be_visible()
    board.get_by_label("Tìm mã hoặc tên công ty").fill("zzz")
    board.get_by_role("button", name="Bỏ bộ lọc").click()
    expect(board.locator("tr[data-row]")).to_have_count(3)


def test_phim_tat_chon_ma_roi_mo_phieu_ban(board: Page) -> None:
    board.set_viewport_size({"width": 1440, "height": 900})
    aside = board.get_by_role("complementary", name="Chi tiết mã")
    board.locator('tr[data-row="AAA"]').get_by_role("button", name="AAA", exact=True).click()   # giữa dòng là ô giá: sang Đặt lệnh
    expect(aside.get_by_role("heading", name="AAA")).to_be_visible()
    assert "/bang-gia" in board.url                                  # bấm dòng chỉ chọn mã, không rời bảng
    board.keyboard.press("ArrowDown")
    expect(aside.get_by_role("heading", name="BBB")).to_be_visible()
    board.keyboard.press("b")
    board.wait_for_url(re.compile(r"/dau-tu-gia-lap\?.*ma=BBB"))


def test_ba_kieu_xem(board: Page) -> None:
    modes = board.get_by_role("group", name="Kiểu xem")
    modes.get_by_text("Bản đồ nhiệt").click()
    board.get_by_role("group", name="Bản đồ nhiệt theo ngành").get_by_role("button", name=re.compile("^BBB")).click()
    expect(board.get_by_role("complementary", name="Chi tiết mã").get_by_role("heading", name="BBB")).to_be_visible()
    modes.get_by_text("3 bước giá").click()
    expect(board.get_by_role("columnheader", name="Bên mua")).to_be_visible()


def test_dien_thoai_mo_bang_truot(board: Page) -> None:
    board.set_viewport_size({"width": 390, "height": 844})
    board.locator('tr[data-row="BBB"]').click()
    sheet = board.get_by_role("dialog", name="Chi tiết BBB")
    expect(sheet.get_by_role("button", name="Bán BBB")).to_be_visible()
    board.keyboard.press("Escape")
    expect(sheet).to_have_count(0)
    assert board.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_theo_doi_tai_loi_khong_bao_la_trong(board: Page) -> None:
    board.route("**/api/watchlist/symbols", lambda r: r.fulfill(status=500, json={"detail": "lỗi"}))
    board.reload()
    board.get_by_role("group", name="Lọc theo nhóm").get_by_role("button", name="Theo dõi").click()
    expect(board.get_by_text("Chưa tải được danh sách theo dõi.")).to_be_visible()
    board.route("**/api/watchlist/symbols", lambda r: r.fulfill(json={"symbols": ["BBB"]}))
    board.get_by_role("main").get_by_role("button", name="Thử lại").click()
    expect(board.locator("tr[data-row]")).to_have_count(1)
