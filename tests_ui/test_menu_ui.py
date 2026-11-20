"""Menu trái (#71): mục con của Danh mục chỉ mở ở trang /danh-muc/*, Sổ lệnh chỉ hiện với admin khi bật đặt lệnh."""
from __future__ import annotations

from playwright.sync_api import Page, expect

SUB_MENU = "Mục con Danh mục"


def test_trang_khac_chi_con_muc_danh_muc(page: Page) -> None:
    page.goto("/")
    nav = page.get_by_role("navigation", name="Trang")
    expect(nav.get_by_role("link", name="Danh mục")).to_be_visible()
    expect(nav.get_by_role("group", name=SUB_MENU)).to_have_count(0)
    expect(nav.get_by_role("link", name="Nắm giữ")).to_have_count(0)


def test_trang_danh_muc_mo_muc_con(page: Page) -> None:
    page.goto("/danh-muc/theo-doi")
    group = page.get_by_role("navigation", name="Trang").get_by_role("group", name=SUB_MENU)
    expect(group.get_by_role("link")).to_have_text(["Nắm giữ", "Theo dõi", "Giả lập mua bán"])   # không phải admin: không có Sổ lệnh
    expect(group.get_by_role("link", name="Theo dõi")).to_have_attribute("aria-current", "page")
    group.get_by_role("link", name="Giả lập mua bán").click()
    page.wait_for_url("**/danh-muc/kiem-tra-quy-tac-ban")
    expect(group.get_by_role("link", name="Giả lập mua bán")).to_have_attribute("aria-current", "page")


def test_man_hep_dung_hang_tab(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/danh-muc")
    expect(page.get_by_role("navigation", name="Trang").get_by_role("group", name=SUB_MENU)).to_be_hidden()
    tabs = page.get_by_role("navigation", name="Danh mục")
    expect(tabs.get_by_role("link", name="Theo dõi")).to_be_visible()
    expect(tabs.get_by_role("link", name="Sổ lệnh")).to_have_count(0)
