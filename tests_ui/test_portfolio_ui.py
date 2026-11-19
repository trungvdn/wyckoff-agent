"""Nắm giữ và hộp thoại chốt (#12, #61, #63, #66) trên tài khoản thử có gói (scripts/seed_demo.py)."""
from __future__ import annotations

from playwright.sync_api import Page, expect


def demo_row(page: Page):
    return page.get_by_role("row").filter(has=page.get_by_role("rowheader", name="DEMO"))


def test_dang_giu_hien_ma_demo_va_quy_tac_dat(page: Page) -> None:
    page.goto("/danh-muc")
    expect(page.get_by_role("heading", name="Danh mục nắm giữ")).to_be_visible()
    expect(page.get_by_role("tab", name="Đang giữ 1")).to_be_visible()
    row = demo_row(page)
    expect(row).to_contain_text("Đủ điều kiện chốt lãi")
    expect(row).to_contain_text("1.000")
    expect(row).to_contain_text("+21,71%")
    expect(page.get_by_role("button", name="Xem quy tắc bán của DEMO: 1/2 đạt, đủ điều kiện chốt lãi")).to_be_visible()


def test_xoa_roi_them_lai_ma(page: Page) -> None:
    page.goto("/danh-muc")
    page.get_by_role("button", name="Thao tác với DEMO").click()
    page.get_by_role("menuitem", name="Sửa hoặc xóa").click()
    dialog = page.get_by_role("dialog", name="Sửa DEMO")
    dialog.get_by_role("button", name="Xóa mã").click()
    expect(dialog).to_contain_text("Xóa DEMO khỏi danh mục?")
    dialog.get_by_role("button", name="Xóa", exact=True).click()
    expect(page.get_by_role("heading", name="Chưa có mã nào trong danh mục")).to_be_visible()

    page.get_by_role("button", name="Thêm mã đầu tiên").click()
    dialog = page.get_by_role("dialog", name="Thêm mã vào danh mục")
    dialog.get_by_label("Mã cổ phiếu").fill("DEMO")
    dialog.get_by_label("Số lượng (cổ phiếu)").fill("200")
    dialog.get_by_label("Giá vốn (nghìn đồng)").fill("80")
    dialog.get_by_label("Ngày mua").fill("2023-09-01")
    dialog.get_by_role("button", name="Lưu").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_role("tab", name="Đang giữ 1")).to_be_visible()
    expect(demo_row(page)).to_contain_text("200")
    expect(demo_row(page)).to_contain_text("80,00")


def test_chot_mot_phan_co_ghi_chu_roi_bo_lenh_chot(page: Page) -> None:
    page.goto("/danh-muc")
    page.get_by_role("button", name="Chốt lãi DEMO").click()
    dialog = page.get_by_role("dialog", name="Chốt lãi DEMO")
    dialog.get_by_role("button", name="Một nửa").click()
    expect(dialog.get_by_label("Số lượng bán (cp)")).to_have_value("500")
    dialog.get_by_label("Ghi chú lý do chốt", exact=False).fill("Chốt một nửa theo quy tắc lãi 10%")
    dialog.get_by_role("button", name="Lưu lệnh chốt lãi").click()
    expect(dialog).to_be_hidden()

    # Bán một phần: mã ở lại với số còn lại
    expect(page.get_by_role("tab", name="Đang giữ 1")).to_be_visible()
    expect(demo_row(page)).to_contain_text("500")
    page.get_by_role("tab", name="Đã chốt 1").click()
    closed = page.get_by_role("tabpanel", name="Đã chốt")
    expect(closed).to_contain_text("Một phần")
    expect(closed).to_contain_text("Chốt một nửa theo quy tắc lãi 10%")

    closed.get_by_role("button", name="Bỏ lệnh chốt").click()
    expect(page.get_by_role("tab", name="Đã chốt 0")).to_be_visible()
    page.get_by_role("tab", name="Đang giữ 1").click()
    expect(demo_row(page)).to_contain_text("1.000")


def test_chot_toan_bo_ma_roi_nam_giu(page: Page) -> None:
    page.goto("/danh-muc")
    page.get_by_role("button", name="Chốt lỗ DEMO").click()
    dialog = page.get_by_role("dialog", name="Chốt lỗ DEMO")
    dialog.get_by_role("button", name="Toàn bộ").click()
    dialog.get_by_role("button", name="Lưu lệnh chốt lỗ").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_role("tab", name="Đang giữ 0")).to_be_visible()
    page.get_by_role("tab", name="Đã chốt 1").click()
    expect(page.get_by_role("tabpanel", name="Đã chốt")).to_contain_text("DEMO")
