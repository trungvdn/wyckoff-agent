"""Popup Thông tin mã trên biểu đồ Đặt lệnh (docs/paper-trading.md#tab-thông-tin): đủ số liệu, giá trực tiếp, thiếu số liệu,
lỗi tải, thu gọn, giải thích, điện thoại. Mã FPT là phản hồi API giả lập vì dữ liệu test chỉ có DEMO.

Đặt `WYCKOFF_UI_SHOTS=<thư mục>` để lưu ảnh chụp."""
from __future__ import annotations

import os
import re

import pytest
from playwright.sync_api import Locator, Page, expect

PATH = "/dau-tu-gia-lap"
SUMMARY = {
    "symbol": "FPT", "name": "Công ty Cổ phần FPT", "exchange": "HOSE", "industry": None, "shares": 1885727600, "market_cap": 88817770000000,
    "eps_ttm": None, "eps_period": None, "pe": None, "fundamentals_updated": None, "price": 47.10, "as_of": "2026-12-25", "prev_close": 46.8,
    "last_volume": 8400000, "last_value": 395640000000, "low_52w": 43.06, "high_52w": 95.28, "avg_vol_20d": 10600000, "atr": 1.49, "atr_pct": 3.17,
    "perf_1m": 8.28, "perf_3m": -24.36, "margin_ratio_pct": 50.0, "foreign_room": 425400000, "foreign_room_pct": 22.56, "foreign_room_day": "2026-12-25",
    "change": 0.3, "change_pct": 0.64, "book_value_per_share": None, "pb": None,
}
DEPTH = {
    "status": "live", "updated": "2026-12-25T10:30:00+07:00", "exchange": "HOSE", "ref": 46.8, "ceiling": 50.0, "floor": 43.55,
    "bid": [{"price": 47.05, "qty": 1000}], "offer": [{"price": 47.10, "qty": 1200}], "total_bid": 1000, "total_offer": 1200, "totals_from_levels": True,
    "trade": {"price": 47.10, "qty": 100, "open": 46.9, "high": 47.4, "low": 46.8, "avg": 47.0, "volume": 8400000, "value": 393520000000, "side": "buy"},
    "foreign": {"buy": 2700000, "sell": 709340, "room": 425400000}, "trades": [], "price_levels": [], "active": None,
    "since": "2026-12-25T09:00:00+07:00", "count": 0, "coverage": [{"from": "2026-12-25T09:00:00+07:00", "to": "2026-12-25T10:30:00+07:00"}],
    "session_day": "2026-12-25",
}


def _shot(page: Page, name: str) -> None:
    if out := os.environ.get("WYCKOFF_UI_SHOTS"):
        page.wait_for_timeout(300)
        page.screenshot(path=f"{out}/{name}.png")


def _fake_fpt(page: Page, api_url: str, depth: dict = DEPTH, summary: dict = SUMMARY) -> None:
    def chart(route) -> None:
        r = route.fetch(url=f"{api_url}/api/paper/chart/DEMO")   # bản build ghi sẵn cổng 8000
        route.fulfill(response=r, json={**r.json(), "symbol": "FPT"})

    page.route("**/api/paper/chart/FPT", chart)
    page.route("**/api/stocks/FPT/summary", lambda r: r.fulfill(json=summary))
    page.route("**/api/realtime", lambda r: r.fulfill(json={"enabled": True, "market_open": True}))
    page.route("**/api/realtime/FPT/depth", lambda r: r.fulfill(json=depth))


def _settled(box: Locator) -> None:
    """Chờ hết hiệu ứng mở (`quick-pop`, 150 ms). Bấm nút trong popup khi nút còn di chuyển thì Playwright tự cuộn trang 73px để bấm;
    bấm chuột thật hay phím Esc không làm trang cuộn."""
    box.evaluate("e => Promise.all(e.getAnimations().map((a) => a.finished)).then(() => null)")


def _open(page: Page, symbol: str) -> Locator:
    page.goto(f"{PATH}?ma={symbol}")
    page.get_by_role("button", name="Thông tin mã").click()
    box = page.get_by_role("dialog", name=f"Thông tin mã {symbol}")
    expect(box).to_be_visible()
    _settled(box)
    return box


def _value(box: Locator, term: str) -> Locator:
    return box.get_by_role("button", name=f"Giải thích: {term}", exact=True).locator("xpath=ancestor::dt/following-sibling::dd")


def test_nut_thong_tin_mo_popup_khong_che_phieu_lenh(page: Page) -> None:
    page.goto(f"{PATH}?ma=DEMO")
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    expect(form).to_contain_text("HOSE")
    tools = page.get_by_role("group", name="Thông tin và phân tích nhanh").get_by_role("button")
    expect(tools).to_have_text(["Thông tin", "Cơ bản", "Wyckoff"])
    before = form.bounding_box()
    tools.first.click()
    box = page.get_by_role("dialog", name="Thông tin mã DEMO")
    expect(box).to_be_visible()
    _settled(box)
    # DEMO không có giá trực tiếp: số cuối phiên từ nến ngày, ghi rõ phiên
    expect(box).to_contain_text("Giá đóng cửa")
    expect(box.get_by_role("heading", name="Giao dịch phiên gần nhất")).to_be_visible()
    expect(box).to_contain_text(re.compile(r"Phiên \d{2}/\d{2}/\d{4}"))
    expect(_value(box, "P/E")).to_have_text(re.compile(r"^\d+,\d{2}$"))        # DEMO có EPS tổng hợp
    expect(_value(box, "ATR 14 phiên")).to_have_text(re.compile(r"^\d+,\d{2}%$"))
    expect(box).to_contain_text("Chưa có dữ liệu khối ngoại")
    expect(box).to_contain_text("Ngành: Công nghiệp")
    frame, bar = box.bounding_box(), tools.nth(2).bounding_box()
    assert frame["x"] + frame["width"] <= before["x"] and frame["y"] + frame["height"] <= page.viewport_size["height"]
    assert bar["y"] + bar["height"] <= frame["y"] + 1                      # không đè hàng nút, đổi sang Wyckoff được ngay
    assert box.evaluate("e => e.scrollWidth <= e.clientWidth")
    box.get_by_role("button", name="Đóng", exact=True).click()
    expect(box).to_have_count(0)
    expect(tools.first).to_be_focused()
    assert form.bounding_box() == before


@pytest.mark.parametrize("width,height", [(1440, 900), (1366, 768), (1920, 1080), (1100, 800)])
def test_gia_truc_tiep_vua_man_hinh_khong_phai_cuon(page: Page, api_url: str, width: int, height: int) -> None:
    page.set_viewport_size({"width": width, "height": height})
    _fake_fpt(page, api_url)
    box = _open(page, "FPT")
    expect(box).to_contain_text("Giá khớp47.10")
    expect(box).to_contain_text("Lệnh khớp từ 09:00")
    for term, text in (("Khối lượng", "8,4 triệu cp"), ("Giá trị", "393,52 tỷ đ"), ("KLTB 20 phiên", "10,6 triệu cp"), ("1 tháng", "+8,28%"),
                       ("3 tháng", "-24,36%"), ("ATR 14 phiên", "3,17%"), ("Mua", "2,7 triệu cp"), ("Bán", "709.340 cp"), ("Room còn lại", "22,56%"),
                       ("Vốn hóa", "88.817,77 tỷ đ"), ("P/E", "—"), ("EPS", "—")):
        expect(_value(box, term)).to_have_text(text)
    expect(box).to_contain_text("±1.49 / phiên")
    expect(box).to_contain_text("425,4 triệu cp")
    expect(box).to_contain_text("Chưa có dữ liệu ngành, P/E và EPS.")
    expect(box.get_by_role("img", name="Đóng cửa 47.10, thấp nhất 43.06, cao nhất 95.28")).to_be_visible()
    _shot(page, f"info-{width}")
    assert box.evaluate("e => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth")


def test_thu_gon_giai_thich_va_cach_doc(page: Page, api_url: str) -> None:
    _fake_fpt(page, api_url)
    box = _open(page, "FPT")
    # Bấm tên chỉ số mở giải thích; Esc đóng giải thích trước, lần sau mới đóng popup
    box.get_by_role("button", name="Giải thích: ATR 14 phiên").click()
    expect(box.get_by_role("tooltip")).to_contain_text("không cho biết hướng đi")
    _shot(page, "info-tip")
    page.keyboard.press("Escape")
    expect(box.get_by_role("tooltip")).to_have_count(0)
    expect(box).to_be_visible()
    guide = box.get_by_role("button", name="Cách đọc số liệu")
    guide.click()
    expect(box.get_by_text("Hai mức này có thể khác nhau.")).to_be_in_viewport()
    _shot(page, "info-guide")
    box.get_by_role("button", name="Ẩn hướng dẫn").click()
    box.get_by_role("button", name="Thu gọn").click()
    expect(box.get_by_role("heading", name="Khối ngoại")).to_have_count(0)
    expect(box.get_by_role("heading", name="Giao dịch trong phiên")).to_be_visible()
    _shot(page, "info-fold")
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
    page.get_by_role("button", name="Thông tin mã").click()                # mở lại vẫn thu gọn
    box.get_by_role("button", name="Mở đầy đủ").click()
    expect(box.get_by_role("heading", name="Khối ngoại")).to_be_visible()


def test_loi_tai_co_nut_thu_lai(page: Page, api_url: str) -> None:
    _fake_fpt(page, api_url)
    page.route("**/api/stocks/FPT/summary", lambda r: r.fulfill(status=500, json={"detail": "Máy chủ đang bận"}))
    box = _open(page, "FPT")
    expect(box).to_contain_text("Máy chủ đang bận")
    _shot(page, "info-error")
    page.route("**/api/stocks/FPT/summary", lambda r: r.fulfill(json=SUMMARY))
    box.get_by_role("button", name="Thử lại").click()
    expect(_value(box, "Khối lượng")).to_have_text("8,4 triệu cp")


def test_doi_ma_giu_so_cu_toi_khi_du_so_moi(page: Page, api_url: str) -> None:
    _fake_fpt(page, api_url)
    box = _open(page, "FPT")
    expect(_value(box, "Khối lượng")).to_have_text("8,4 triệu cp")
    height = box.bounding_box()["height"]
    held = []
    page.route("**/api/stocks/DEMO/summary", lambda r: held.append(r))
    symbol = page.get_by_role("form", name="Đặt lệnh giả lập").get_by_role("textbox", name="Mã", exact=True)
    symbol.fill("DEMO")
    symbol.press("Enter")
    box = page.get_by_role("dialog", name="Thông tin mã DEMO")
    expect(box.locator("[aria-busy=true]")).to_contain_text("8,4 triệu cp")   # còn số của FPT, đang mờ
    assert box.bounding_box()["height"] == height
    held[0].fulfill(json={**SUMMARY, "symbol": "DEMO", "name": "DEMO", "last_volume": 1000000, "eps_ttm": -250, "eps_period": "Q3/2026", "industry": "Thép", "margin_ratio_pct": 0})
    expect(_value(box, "Khối lượng")).to_have_text("1 triệu cp")
    expect(box).to_contain_text("Ngành: Thép · EPS 4 quý đến Q3/2026 · EPS không dương nên không tính P/E.")
    expect(box).to_contain_text("Margin Không hỗ trợ")


@pytest.mark.parametrize("width", [390, 360])
def test_dien_thoai_la_bang_truot_tu_day(page: Page, api_url: str, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 844})
    _fake_fpt(page, api_url)
    box = _open(page, "FPT")
    expect(_value(box, "Vốn hóa")).to_have_text("88.817,77 tỷ đ")
    b = box.bounding_box()
    assert b["x"] == 0 and abs(b["y"] + b["height"] - 844) < 1
    assert box.evaluate("e => e.scrollWidth <= e.clientWidth") and page.evaluate("document.documentElement.scrollWidth") <= width
    _shot(page, f"info-{width}")
