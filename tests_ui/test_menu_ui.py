"""Menu ngang kiểu IBKR (05/12/2026, trước là menu trái #71): mục con của Đầu tư giả lập (#85), Kiến thức xổ xuống khi rê chuột
hoặc focus vào mục; Danh mục, Lọc cổ phiếu, Hôm nay đang ẩn."""
from __future__ import annotations

from playwright.sync_api import Page, expect

SUB_MENU = "Mục con Danh mục"


def test_menu_an_muc_chua_hoan_thien(page: Page) -> None:
    """Hôm nay, Danh mục, Lọc cổ phiếu chưa hoàn thiện nên ẩn khỏi menu với mọi tài khoản (HIDE_UNFINISHED ở navItems.ts);
    Khóa học và Hành trình gộp thành mục Kiến thức với hai mục con."""
    page.goto("/dau-tu-gia-lap/tai-san")
    nav = page.get_by_role("navigation", name="Trang")
    for name in ("Hôm nay", "Danh mục", "Lọc cổ phiếu"):
        expect(nav.get_by_role("link", name=name)).to_have_count(0)
    expect(nav.get_by_role("link", name="Thị trường")).to_be_visible()
    nav.get_by_role("link", name="Kiến thức", exact=True).hover()
    group = nav.get_by_role("group", name="Mục con Kiến thức và Hành trình")
    expect(group.get_by_role("link")).to_have_text(["Khóa học", "Hành trình"])


def test_dau_tu_gia_lap_la_muc_rieng(page: Page) -> None:
    """#85: menu riêng ngang hàng Danh mục; Sổ lệnh là tab con của Đặt lệnh nên không còn trong menu (05/12/2026)."""
    page.goto("/dau-tu-gia-lap/tai-san")
    nav = page.get_by_role("navigation", name="Trang")
    nav.get_by_role("link", name="Đầu tư giả lập").focus()                    # bàn phím: focus vào mục cũng mở menu con
    expect(nav.get_by_role("group", name=SUB_MENU)).to_have_count(0)
    group = nav.get_by_role("group", name="Mục con Đầu tư giả lập")
    expect(group.get_by_role("link")).to_have_text(["Bảng giá", "Đặt lệnh", "Danh mục", "Tài sản", "Lịch sử"])
    expect(group.get_by_role("link", name="Tài sản")).to_have_attribute("aria-current", "page")
    page.keyboard.press("Escape")                                            # Esc đóng menu con
    expect(group).to_have_count(0)


def test_man_hep_dung_hang_tab(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/danh-muc")
    expect(page.get_by_role("navigation", name="Trang").get_by_role("group", name=SUB_MENU)).to_be_hidden()
    tabs = page.get_by_role("navigation", name="Danh mục")
    expect(tabs.get_by_role("link", name="Theo dõi")).to_be_visible()
    expect(tabs.get_by_role("link", name="Sổ lệnh")).to_have_count(0)


def test_menu_luon_o_hang_tren_cung(page: Page) -> None:
    """Từ 05/12/2026 không còn thanh bên trái: menu luôn là hàng trên cùng, không có nút đổi chỗ; nút Đặt lệnh trên thanh
    menu chỉ ở Bảng giá."""
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/")
    expect(page.locator("html")).to_have_attribute("data-dock", "top")
    expect(page.get_by_role("navigation", name="Trang").get_by_role("link", name="Thị trường")).to_be_visible()
    expect(page.get_by_role("button", name="Chuyển menu sang thanh bên trái")).to_have_count(0)
    banner = page.get_by_role("banner").first
    expect(banner.get_by_role("link", name="Đặt lệnh", exact=True)).to_have_count(0)
    page.goto("/dau-tu-gia-lap/bang-gia")
    expect(page.get_by_role("banner").first.get_by_role("link", name="Đặt lệnh", exact=True)).to_be_visible()
