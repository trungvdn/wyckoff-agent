"""Khung Cài đặt của trang Tài khoản (#50), cài đặt thông báo (#44) và phân quyền theo gói (#36)."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect


def test_cong_tac_bao_gan_dat_luu_lai_sau_khi_tai_trang(page: Page) -> None:
    page.goto("/tai-khoan/thong-bao")
    switch = page.get_by_role("switch", name="Báo khi gần đạt", exact=False)
    expect(switch).to_be_checked()
    switch.click()
    expect(switch).not_to_be_checked()
    page.wait_for_load_state("networkidle")
    page.reload()
    switch = page.get_by_role("switch", name="Báo khi gần đạt", exact=False)
    expect(switch).not_to_be_checked()
    switch.click()   # trả về như cũ cho lần chạy sau
    expect(switch).to_be_checked()
    page.wait_for_load_state("networkidle")


def test_khong_co_goi_thi_loc_co_phieu_hien_the_can_goi(free_page: Page) -> None:
    free_page.goto("/loc-co-phieu")
    expect(free_page.get_by_text("Cần gói dịch vụ", exact=True)).to_be_visible()
    expect(free_page.get_by_role("link", name="Xem các gói")).to_be_visible()


def test_chua_dang_nhap_thi_ve_trang_dang_nhap(anon_page: Page) -> None:
    anon_page.goto("/danh-muc")
    anon_page.wait_for_url("**/dang-nhap**")
    expect(anon_page.get_by_role("button", name="Đăng nhập")).to_be_visible()


def test_menu_cai_dat_thay_menu_chinh_va_quay_lai_dung_trang(page: Page) -> None:
    page.goto("/danh-muc/theo-doi")
    expect(page.get_by_role("navigation", name="Trang")).to_be_visible()
    page.get_by_role("button", name=re.compile("^Tài khoản: ")).click()
    page.locator('a[href="/tai-khoan"]').click()
    expect(page.get_by_role("heading", name="Tài khoản", level=1)).to_be_visible()
    expect(page.get_by_role("navigation", name="Trang")).to_have_count(0)
    nav = page.get_by_role("navigation", name="Cài đặt")
    expect(nav.get_by_role("link", name="Tài khoản")).to_have_attribute("aria-current", "page")
    nav.get_by_role("link", name="Bảo mật").click()
    expect(page.get_by_role("heading", name="Phiên đăng nhập")).to_be_visible()
    page.get_by_role("link", name="Quay lại ứng dụng").click()
    page.wait_for_url("**/danh-muc/theo-doi")
    expect(page.get_by_role("navigation", name="Trang")).to_be_visible()


def test_sua_ten_hien_thi_huy_thi_khong_doi(page: Page) -> None:
    page.goto("/tai-khoan")
    heading = page.get_by_role("main").get_by_role("heading", level=3)
    before = heading.inner_text()
    dialog = page.get_by_role("dialog", name="Chỉnh sửa hồ sơ")
    page.get_by_role("button", name="Chỉnh sửa hồ sơ").click()
    dialog.get_by_label("Tên hiển thị").fill("Tên bỏ đi")
    dialog.get_by_role("button", name="Đại bàng").click()
    dialog.get_by_role("button", name="Hủy").click()
    expect(dialog).to_have_count(0)
    expect(heading).to_have_text(before)
    try:
        page.get_by_role("button", name="Chỉnh sửa hồ sơ").click()
        dialog.get_by_label("Tên hiển thị").fill("Nguyễn Minh Anh")
        dialog.get_by_role("button", name="Lưu").click()
        expect(dialog).to_have_count(0)
        expect(heading).to_have_text("Nguyễn Minh Anh")
        expect(page.get_by_role("complementary").get_by_text("Nguyễn Minh Anh")).to_be_visible()   # cuối menu trái
        page.reload()
        expect(heading).to_have_text("Nguyễn Minh Anh")
    finally:
        page.goto("/tai-khoan")
        page.get_by_role("button", name="Chỉnh sửa hồ sơ").click()
        dialog.get_by_label("Tên hiển thị").fill("")
        dialog.get_by_role("button", name="Lưu").click()
        expect(dialog).to_have_count(0)


def test_doi_mat_khau_hai_o_khac_nhau_thi_bao_ngay(page: Page) -> None:
    page.goto("/tai-khoan/bao-mat")
    page.get_by_role("button", name="Đổi mật khẩu").click()
    dialog = page.get_by_role("dialog", name="Đổi mật khẩu")
    dialog.get_by_label("Mật khẩu hiện tại").fill("mat-khau-cu-123")
    dialog.get_by_label("Mật khẩu mới", exact=True).fill("mat-khau-moi-123")
    dialog.get_by_label("Nhập lại mật khẩu mới").fill("mat-khau-khac-123")
    dialog.get_by_role("button", name="Lưu mật khẩu").click()
    expect(dialog.get_by_role("alert")).to_contain_text("không khớp")
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)


def test_goi_dich_vu_xac_nhan_roi_moi_tao_don(admin_page: Page) -> None:
    page = admin_page
    page.goto("/goi-dang-ky")
    expect(page.get_by_role("heading", name="Gói dịch vụ", level=1)).to_be_visible()
    page.get_by_role("button", name=re.compile("Gói năm$")).click()
    order = page.get_by_role("dialog", name=re.compile("Gói năm$"))
    expect(order).to_contain_text("Hạn mới")
    order.get_by_role("button", name="Hủy").click()
    expect(order).to_have_count(0)
    page.get_by_role("button", name="Xem lịch sử").click()
    expect(page.get_by_role("dialog", name="Lịch sử thanh toán")).to_contain_text("Chưa có đơn nào")


@pytest.mark.parametrize("path", ["/tai-khoan", "/tai-khoan/bao-mat", "/tai-khoan/thong-bao", "/tai-khoan/cai-dat", "/tai-khoan/ket-noi", "/goi-dang-ky"])
def test_dien_thoai_menu_ngan_keo_khong_tran_ngang(admin_page: Page, path: str) -> None:
    page = admin_page
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(path)
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    page.wait_for_load_state("networkidle")
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    nav = page.get_by_role("navigation", name="Cài đặt")
    expect(nav).to_have_count(0)
    page.get_by_role("button", name="Mở menu cài đặt").click()
    expect(nav.get_by_role("link", name="Thông báo")).to_be_visible()
    nav.get_by_role("link", name="Giao diện").click()
    page.wait_for_url("**/tai-khoan/cai-dat")
    expect(nav).to_have_count(0)


def test_dien_thoai_hop_quyen_loi_mo_tu_dau(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/goi-dang-ky")
    page.get_by_role("button", name="So sánh").click()
    hop = page.get_by_role("dialog", name="Quyền lợi từng gói")
    expect(hop).to_be_visible()
    assert hop.evaluate("d => [d.scrollHeight > d.clientHeight, d.scrollTop]") == [True, 0]


def _nut_ho_so(page: Page):
    return page.get_by_role("button", name=re.compile("^Tài khoản: "))


def test_popup_ho_so_o_menu_cai_dat(admin_page: Page) -> None:
    """Dòng tên ở cuối menu mở popup: vai trò, ví, đủ mục; Esc và bấm ra ngoài thì đóng; chọn mục thì sang trang."""
    page = admin_page
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/tai-khoan")
    popup = page.get_by_role("dialog", name="Tài khoản", exact=True)
    expect(popup).to_have_count(0)
    _nut_ho_so(page).click()
    expect(popup).to_contain_text("Quản trị viên")
    expect(popup.get_by_role("link", name=re.compile("^Hạt Mầm: "))).to_have_attribute("href", "/tro-choi")
    expect(popup.get_by_role("link", name=re.compile("^Giọt Sương: "))).to_be_visible()
    assert popup.get_by_role("link").all_inner_texts()[2:] == ["Tài khoản", "Gói dịch vụ và hóa đơn", "Thông báo", "Cài đặt", "Quản trị"]
    expect(popup.get_by_role("button", name="Đăng xuất")).to_be_visible()
    page.keyboard.press("Escape")
    expect(popup).to_have_count(0)
    expect(_nut_ho_so(page)).to_be_focused()
    _nut_ho_so(page).click()
    page.get_by_role("heading", level=1).click()
    expect(popup).to_have_count(0)
    _nut_ho_so(page).click()
    popup.get_by_role("link", name="Cài đặt").click()
    page.wait_for_url("**/tai-khoan/cai-dat")
    expect(popup).to_have_count(0)


def test_popup_ho_so_nguoi_dung_thuong_khong_co_quan_tri(page: Page) -> None:
    page.goto("/tai-khoan")
    _nut_ho_so(page).click()
    popup = page.get_by_role("dialog", name="Tài khoản", exact=True)
    expect(popup).to_contain_text("demo@example.test")
    expect(popup).to_contain_text("Thành viên")
    expect(popup.get_by_role("link", name="Quản trị")).to_have_count(0)


@pytest.mark.parametrize(("theme", "shadow"), [("dark", "0px 8px 30px"), ("light", "0px 6px 24px")])
def test_popup_ho_so_bong_theo_bo_mau(page: Page, web_url: str, theme: str, shadow: str) -> None:
    page.context.add_cookies([{"name": "wyckoff_theme", "value": theme, "url": web_url}])
    page.goto("/tai-khoan")
    _nut_ho_so(page).click()
    expect(page.get_by_role("dialog", name="Tài khoản", exact=True)).to_have_css("box-shadow", re.compile(shadow))


@pytest.mark.parametrize("width", [320, 390, 768, 1024, 1440])
def test_popup_ho_so_nam_gon_trong_man_hinh(page: Page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 640})
    for path in ["/tai-khoan", "/thi-truong"]:
        page.goto(path)
        _nut_ho_so(page).click()
        popup = page.get_by_role("dialog", name="Tài khoản", exact=True)
        expect(popup.get_by_role("button", name="Đăng xuất")).to_be_visible()
        box = popup.bounding_box()
        assert box and box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= width and box["y"] + box["height"] <= 640, (path, box)


def test_dien_thoai_popup_ho_so_mo_trong_ngan_keo(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/tai-khoan")
    page.get_by_role("button", name="Mở menu cài đặt").click()
    drawer = page.get_by_role("dialog", name="Menu cài đặt")
    drawer.get_by_role("button", name=re.compile("^Tài khoản: ")).click()
    popup = page.get_by_role("dialog", name="Tài khoản", exact=True)
    expect(popup).to_be_visible()
    page.keyboard.press("Escape")   # đóng popup trước, ngăn kéo còn mở
    expect(popup).to_have_count(0)
    expect(drawer).to_be_visible()
    drawer.get_by_role("button", name=re.compile("^Tài khoản: ")).click()
    popup.get_by_role("link", name="Thông báo").click()
    page.wait_for_url("**/tai-khoan/thong-bao")
    expect(drawer).to_have_count(0)


def test_menu_cai_dat_co_dinh_noi_dung_can_giua(page: Page) -> None:
    page.set_viewport_size({"width": 1440, "height": 700})
    page.goto("/tai-khoan")
    aside = page.get_by_role("complementary")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    box = aside.bounding_box()
    assert box == {"x": 0, "y": 0, "width": 252, "height": 700}
    column = page.get_by_role("heading", level=1).bounding_box()
    assert column and column["width"] == 754 and abs((column["x"] + 377) - (252 + (page.evaluate("document.body.clientWidth") - 252) / 2)) <= 1
