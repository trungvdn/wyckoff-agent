import pytest
from playwright.sync_api import Page, expect


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_tien_ich_thanh_tren(page: Page, web_url: str, theme: str) -> None:
    page.context.add_cookies([{"name": "wyckoff_theme", "value": theme, "url": web_url}])
    page.goto("/dau-tu-gia-lap/tai-san")
    expect(page.locator("html")).to_have_attribute("data-theme", theme)
    header = page.locator("header").filter(has=page.get_by_label("Tìm mã cổ phiếu", exact=True))
    search = header.get_by_role("button", name="Tìm mã cổ phiếu")
    expect(search).to_be_visible()
    for width in [320, 390, 768, 1280, 1440, 1920]:
        page.set_viewport_size({"width": width, "height": 900})
        expect(search).to_be_visible()
        assert header.evaluate("el => el.scrollWidth <= el.clientWidth")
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
        account = header.get_by_role("dialog", name="Tài khoản")
        expect(account).to_be_visible()
        if width < 768:
            account.get_by_role("button", name="Đóng bảng tài khoản").click()
        else:
            page.keyboard.press("Escape")
        expect(account).to_be_hidden()


def test_nut_mo_tai_khoan_quan_tri(admin_page: Page) -> None:
    page = admin_page
    page.goto("/dau-tu-gia-lap/tai-san")
    header = page.locator("header").filter(has=page.get_by_label("Tìm mã cổ phiếu", exact=True))
    for width in [1920, 1440, 1280, 768]:
        page.set_viewport_size({"width": width, "height": 900})
        expect(header.get_by_role("button", name="Mở tài khoản thật")).to_be_visible()
        assert header.evaluate("el => el.scrollWidth <= el.clientWidth")
