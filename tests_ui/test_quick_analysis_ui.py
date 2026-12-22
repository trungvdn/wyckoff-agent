"""Phân tích nhanh trên biểu đồ Đặt lệnh (docs/paper-trading.md#phân-tích-nhanh): hai nút, hai popup, đóng mở, khóa theo gói,
chơi thử, điện thoại."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"
FUND, WYCK = "Phân tích cơ bản", "Phân tích Wyckoff"


def _open_demo(page: Page) -> None:
    page.goto(f"{PATH}?ma=DEMO")


def _button(page: Page, name: str):
    return page.get_by_role("group", name="Phân tích nhanh").get_by_role("button", name=f"{name} nhanh")


def test_hai_popup_mo_doi_va_dong(page: Page) -> None:
    _open_demo(page)
    _button(page, FUND).click()
    box = page.get_by_role("dialog", name=f"{FUND} DEMO")
    expect(box).to_contain_text("100 đồng vốn lãi")
    expect(box).to_contain_text("Không phải khuyến nghị mua bán")
    expect(box.get_by_role("link", name="Xem phân tích cơ bản chi tiết")).to_have_attribute("href", "/co-phieu/DEMO/co-ban")
    frame, ticket = box.bounding_box(), page.get_by_role("form", name="Đặt lệnh giả lập").bounding_box()
    assert frame["x"] + frame["width"] <= ticket["x"] and frame["y"] + frame["height"] <= 900     # không che phiếu lệnh, vừa màn hình
    assert box.evaluate("e => e.scrollWidth <= e.clientWidth")

    _button(page, WYCK).click()                                            # nút kia đổi nội dung, vẫn một popup
    box = page.get_by_role("dialog", name=f"{WYCK} DEMO")
    expect(box).to_contain_text("Bối cảnh")
    expect(page.get_by_role("dialog")).to_have_count(1)
    expect(_button(page, WYCK)).to_have_attribute("aria-expanded", "true")
    expect(box.get_by_role("link", name="Xem phân tích Wyckoff chi tiết")).to_have_attribute("href", "/co-phieu/DEMO/ho-so")
    # Popup không chặn phiếu lệnh
    page.get_by_label("Khối lượng (cổ phiếu)").fill("300")
    expect(box).to_be_visible()

    box.get_by_role("button", name="Đóng").focus()
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
    expect(_button(page, WYCK)).to_be_focused()
    expect(page.get_by_label("Khối lượng (cổ phiếu)")).to_have_value("300")


def test_loi_mang_co_nut_thu_lai(page: Page) -> None:
    _open_demo(page)
    page.route("**/financials/quick", lambda r: r.abort())
    _button(page, FUND).click()
    box = page.get_by_role("dialog", name=f"{FUND} DEMO")
    expect(box.get_by_role("alert")).to_contain_text("Không tải được phân tích")
    page.unroute("**/financials/quick")
    box.get_by_role("button", name="Thử lại").click()
    expect(box).to_contain_text("Sinh lời")


def test_goi_mien_phi_bi_khoa_va_het_luot(free_page: Page, api_url: str) -> None:
    page = free_page
    _open_demo(page)

    def locked(route) -> None:
        r = route.fetch(url=f"{api_url}/api/analysis/DEMO/quick")   # bản build ghi sẵn cổng 8000
        d = r.json()
        route.fulfill(response=r, json={**d, "locked": True, "meter": [], "next": None, "rows": d["rows"][:1]})

    page.route("**/api/analysis/DEMO/quick", locked)
    _button(page, WYCK).click()
    box = page.get_by_role("dialog", name=f"{WYCK} DEMO")
    expect(box).to_contain_text("có trong gói dịch vụ")
    expect(box.get_by_role("link", name="Xem các gói")).to_be_visible()
    expect(box).not_to_contain_text("Composite ManCầu")
    box.get_by_role("button", name="Đóng").click()
    page.reload()
    page.unroute("**/api/analysis/DEMO/quick")
    # Hạng giới hạn số mã: đổi mã thì popup đóng, không tự gọi API trừ lượt của mã mới
    calls: list[str] = []
    page.on("request", lambda r: calls.append(r.url) if r.url.endswith("/quick") else None)
    _button(page, WYCK).click()
    expect(page.get_by_role("dialog")).to_contain_text("Bối cảnh")
    symbol = page.get_by_role("form", name="Đặt lệnh giả lập").get_by_role("textbox", name="Mã", exact=True)
    symbol.fill("HPG")
    symbol.press("Enter")
    expect(page.get_by_role("dialog", name=re.compile(f"^{WYCK}"))).to_have_count(0)
    assert len(calls) == 1 and "/DEMO/" in calls[0]
    _open_demo(page)
    page.route("**/api/analysis/*/quick", lambda r: r.fulfill(status=403, json={"detail": "Hôm nay bạn đã xem đủ 5 mã.", "code": "view_limit"}))
    _button(page, WYCK).click()
    expect(page.get_by_role("dialog")).to_contain_text("Hôm nay bạn đã xem đủ 5 mã.")


def test_choi_thu_duoc_moi_dang_ky_khong_goi_api(anon_page: Page) -> None:
    page = anon_page
    page.goto("/bat-dau")
    page.get_by_label("Bạn tên là gì?").fill("Lan")
    page.get_by_role("button", name="Bắt đầu").click()
    page.wait_for_url("**/dau-tu-gia-lap/bang-gia")
    calls: list[str] = []
    page.on("request", lambda r: calls.append(r.url) if r.url.endswith("/quick") else None)
    _open_demo(page)
    _button(page, WYCK).click()
    box = page.get_by_role("dialog", name=re.compile(f"^{WYCK}"))
    expect(box.get_by_role("link", name="Đăng ký miễn phí")).to_have_attribute("href", "/dang-ky")
    assert calls == []


def test_dien_thoai_la_bang_truot_tu_day(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    _open_demo(page)
    _button(page, WYCK).click()
    box = page.get_by_role("dialog", name=re.compile(f"^{WYCK}"))
    expect(box).to_contain_text("Bối cảnh")
    page.wait_for_timeout(300)                                             # hết hiệu ứng trượt
    b = box.bounding_box()
    assert b["x"] == 0 and b["width"] >= 374 and abs(b["y"] + b["height"] - 844) < 1
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
