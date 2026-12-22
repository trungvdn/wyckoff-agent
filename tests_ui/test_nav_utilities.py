import json
import re

import pytest
from playwright.sync_api import Page, Route, expect

WIDTHS = [320, 390, 768, 1280, 1440, 1920]


def _header(page: Page):
    return page.locator("header").filter(has=page.get_by_role("button", name=re.compile("^Tài khoản giả lập")))


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_tien_ich_thanh_tren(page: Page, web_url: str, theme: str) -> None:
    page.context.add_cookies([{"name": "wyckoff_theme", "value": theme, "url": web_url}])
    page.goto("/dau-tu-gia-lap/tai-san")
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    header = _header(page)
    chip = header.get_by_role("button", name=re.compile("^Tài khoản giả lập"))
    search = header.get_by_role("button", name="Tìm mã cổ phiếu")
    expect(chip).to_contain_text("100.000.000 đ")
    for width in WIDTHS:
        page.set_viewport_size({"width": width, "height": 900})
        expect(chip).to_be_visible()
        assert header.evaluate("el => el.scrollWidth <= el.clientWidth"), width
        expect(search).to_be_visible(visible=width >= 768)   # điện thoại: ô tìm ở đầu ngăn kéo
    page.keyboard.press("Control+k")
    dialog = page.get_by_role("dialog", name="Tìm mã cổ phiếu")
    box = dialog.get_by_role("combobox")
    expect(box).to_be_focused()
    box.fill("DEMO")
    expect(dialog.get_by_role("option").first).to_be_visible()
    page.keyboard.press("Escape")
    expect(search).to_be_focused()
    for width in [1920, 390]:
        page.set_viewport_size({"width": width, "height": 900})
        header.get_by_role("button", name="Thông báo").click()
        panel = page.get_by_role("dialog", name="Thông báo")
        unread = panel.get_by_role("button", name="Chưa đọc")
        unread.click()
        expect(unread).to_have_attribute("aria-pressed", "true")
        expect(panel.get_by_role("listitem").filter(has_not=page.locator("time"))).to_have_count(0)
        if width < 768:
            panel.get_by_role("button", name="Đóng bảng thông báo").click()
        else:
            page.keyboard.press("Escape")
        header.get_by_role("button", name="Tài khoản:").click()
        account = header.get_by_role("dialog", name="Tài khoản", exact=True)
        expect(account).to_be_visible()
        expect(account.get_by_role("link", name="Hạt Mầm")).to_be_visible()   # ví nằm trong bảng tài khoản
        if width < 768:
            account.get_by_role("button", name="Đóng bảng tài khoản").click()
        else:
            page.keyboard.press("Escape")
        expect(account).to_be_hidden()


def test_bang_tai_khoan_gia_lap(page: Page) -> None:
    """Ô số dư mở bảng tài khoản; ẩn số tiền được nhớ sau khi tải lại; người dùng thường chưa có tab Thật (#96)."""
    page.goto("/thi-truong")
    header = _header(page)
    chip = header.get_by_role("button", name=re.compile("^Tài khoản giả lập"))
    chip.click()
    panel = header.get_by_role("dialog", name="Tài khoản giả lập")
    expect(panel).to_contain_text("Sức mua")
    expect(panel.get_by_role("button", name="Thật", exact=True)).to_have_count(0)
    panel.get_by_role("button", name="Ẩn số tiền").click()
    expect(chip).not_to_contain_text("đ")
    expect(panel).not_to_contain_text("100.000.000")
    page.reload()
    expect(chip).to_contain_text("••••••")
    chip.click()
    panel.get_by_role("button", name="Ẩn số tiền").click()
    expect(chip).to_contain_text("100.000.000 đ")
    panel.get_by_role("link", name="Xem tài sản").click()
    expect(page).to_have_url(re.compile("/dau-tu-gia-lap/tai-san$"))
    expect(panel).to_be_hidden()


def test_tai_khoan_gia_lap_loi_mang(page: Page) -> None:
    """Không tải được số dư: báo lỗi và Thử lại, không hiện số 0."""
    broken = {"on": True}

    def handle(route: Route) -> None:
        if broken["on"]:
            route.fulfill(status=500, content_type="application/json", body=json.dumps({"detail": "lỗi"}))
        else:
            route.fallback()

    page.route(re.compile(r"/api/paper$"), handle)
    page.goto("/thi-truong")
    header = _header(page)
    chip = header.get_by_role("button", name=re.compile("^Tài khoản giả lập"))
    expect(chip).to_contain_text("Chưa tải được")
    chip.click()
    panel = header.get_by_role("dialog", name="Tài khoản giả lập")
    broken["on"] = False
    panel.get_by_role("button", name="Thử lại").click()
    expect(chip).to_contain_text("100.000.000 đ")


def test_tim_ma_trong_ngan_keo(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/thi-truong")
    page.get_by_role("button", name="Mở menu").click()
    page.get_by_role("dialog", name="Menu").get_by_role("button", name="Tìm mã cổ phiếu").click()
    expect(page.get_by_role("dialog", name="Tìm mã cổ phiếu").get_by_role("combobox")).to_be_focused()
    expect(page.get_by_role("dialog", name="Menu")).to_be_hidden()


def test_nut_mo_tai_khoan_quan_tri(admin_page: Page) -> None:
    """Admin (link giới thiệu mở): tab Thật của ô tài khoản mở hộp Chuyển sang tài khoản thật."""
    page = admin_page
    page.goto("/dau-tu-gia-lap/tai-san")
    header = _header(page)
    for width in [1920, 768, 390]:
        page.set_viewport_size({"width": width, "height": 900})
        assert header.evaluate("el => el.scrollWidth <= el.clientWidth")
        header.get_by_role("button", name=re.compile("^Tài khoản giả lập")).click()
        panel = header.get_by_role("dialog", name="Tài khoản giả lập")
        panel.get_by_role("button", name="Thật", exact=True).click()
        panel.get_by_role("button", name="Mở tài khoản thật").click()
        modal = page.get_by_role("dialog", name="Chuyển sang tài khoản thật")
        expect(modal).to_be_visible()
        page.keyboard.press("Escape")
        expect(modal).to_have_count(0)
