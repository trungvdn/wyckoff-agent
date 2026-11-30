"""Menu trái (#71): mục con của Danh mục chỉ mở ở trang /danh-muc/*, Sổ lệnh chỉ hiện với admin khi bật đặt lệnh;
Đầu tư giả lập (#85) là mục riêng."""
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
    expect(group.get_by_role("link")).to_have_text(["Nắm giữ", "Theo dõi"])   # không phải admin: không có Sổ lệnh
    expect(group.get_by_role("link", name="Theo dõi")).to_have_attribute("aria-current", "page")
    group.get_by_role("link", name="Nắm giữ").click()
    page.wait_for_url("**/danh-muc")
    expect(group.get_by_role("link", name="Nắm giữ")).to_have_attribute("aria-current", "page")


def test_dau_tu_gia_lap_la_muc_rieng(page: Page) -> None:
    """#85: menu riêng ngang hàng Danh mục, mục con chỉ mở ở trang /dau-tu-gia-lap/*."""
    page.goto("/dau-tu-gia-lap/so-lenh")
    nav = page.get_by_role("navigation", name="Trang")
    expect(nav.get_by_role("group", name=SUB_MENU)).to_have_count(0)
    group = nav.get_by_role("group", name="Mục con Đầu tư giả lập")
    expect(group.get_by_role("link")).to_have_text(["Bảng giá", "Đặt lệnh", "Sổ lệnh", "Tài sản", "Lịch sử"])
    expect(group.get_by_role("link", name="Sổ lệnh")).to_have_attribute("aria-current", "page")


def test_man_hep_dung_hang_tab(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/danh-muc")
    expect(page.get_by_role("navigation", name="Trang").get_by_role("group", name=SUB_MENU)).to_be_hidden()
    tabs = page.get_by_role("navigation", name="Danh mục")
    expect(tabs.get_by_role("link", name="Theo dõi")).to_be_visible()
    expect(tabs.get_by_role("link", name="Sổ lệnh")).to_have_count(0)


def test_doi_menu_len_hang_tren_cung(page: Page) -> None:
    """Từ 1280px: nút cạnh logo đổi menu thành hàng trên cùng, lưu ở localStorage nên tải lại vẫn giữ; bấm lại thì về
    thanh bên."""
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/")
    page.get_by_role("button", name="Chuyển menu lên hàng trên cùng").click()
    expect(page.locator("html")).to_have_attribute("data-dock", "top")
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-dock", "top")
    expect(page.get_by_role("navigation", name="Trang").get_by_role("link", name="Hôm nay")).to_be_visible()
    page.get_by_role("button", name="Chuyển menu sang thanh bên trái").click()
    expect(page.locator("html")).not_to_have_attribute("data-dock", "top")
    assert page.evaluate("localStorage.getItem('wyckoff_dock')") == "expanded"
