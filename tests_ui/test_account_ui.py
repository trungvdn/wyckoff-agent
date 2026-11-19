"""Cài đặt thông báo (#44, #50) và phân quyền theo gói (#36)."""
from __future__ import annotations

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
    expect(free_page.get_by_role("link", name="Lọc cổ phiếu (cần gói dịch vụ)")).to_be_visible()


def test_chua_dang_nhap_thi_ve_trang_dang_nhap(anon_page: Page) -> None:
    anon_page.goto("/danh-muc")
    anon_page.wait_for_url("**/dang-nhap**")
    expect(anon_page.get_by_role("button", name="Đăng nhập")).to_be_visible()
