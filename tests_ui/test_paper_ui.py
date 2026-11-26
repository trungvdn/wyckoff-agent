"""Đầu tư giả lập (#85) trên tài khoản thử: trang cũ chuyển hướng, đặt lệnh mua DEMO rồi hủy, quy tắc bán ở form Bán."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"


def test_trang_gia_lap_mua_ban_cu_chuyen_sang_dau_tu_gia_lap(page: Page) -> None:
    page.goto("/danh-muc/kiem-tra-quy-tac-ban")
    page.wait_for_url(f"**{PATH}")
    expect(page.get_by_role("heading", name="Đầu tư giả lập", level=1)).to_be_visible()
    expect(page.get_by_text("Vốn 100.000.000 đ")).to_be_visible()
    tabs = page.get_by_role("navigation", name="Đầu tư giả lập")
    expect(tabs.get_by_role("link")).to_have_text(["Tổng quan", "Sổ lệnh", "Lịch sử"])


def test_dat_lenh_mua_demo_roi_huy(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_label("Mã").fill("DEMO")
    form.get_by_label("Mã").press("Enter")
    expect(form).to_contain_text("HOSE")
    ref = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd").inner_text()
    form.get_by_label("Giá (nghìn đồng)").fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    form.get_by_role("button", name="Kiểm tra lệnh").click()
    expect(form.get_by_role("list", name="Kết quả kiểm tra lệnh")).not_to_contain_text("Không đạt")
    form.get_by_role("button", name="Đặt lệnh", exact=True).click()
    page.get_by_role("dialog", name="Xác nhận lệnh giả lập").get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(form.get_by_role("status")).to_contain_text("Đã nhận lệnh mua 100 DEMO")
    today = page.get_by_role("region", name="Lệnh trong ngày")
    row = today.get_by_role("row").filter(has_text="DEMO")
    expect(row).to_contain_text("Chờ khớp")
    expect(page.get_by_text(re.compile(r"Phong tỏa [1-9]")).first).to_be_visible()
    row.get_by_role("button", name="Hủy").click()
    expect(row.get_by_role("button", name="Hủy")).to_have_count(0)        # hủy ngay, hoặc chờ hủy sau phiên nếu đang trong phiên


def test_them_va_xoa_quy_tac_ban_o_form_ban(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_label("Mã").fill("DEMO")
    form.get_by_label("Mã").press("Enter")
    form.get_by_role("button", name="Bán", exact=True).click()
    rules = page.get_by_role("region", name="Quy tắc bán của DEMO")
    expect(rules).to_contain_text("Chưa đặt quy tắc bán")
    rules.get_by_role("button", name="Thêm quy tắc").click()
    dialog = page.get_by_role("dialog", name="Thêm quy tắc bán")
    dialog.get_by_label("Mức lỗ (%)").fill("7")
    dialog.get_by_role("button", name="Lưu").click()
    expect(rules).to_contain_text("Lỗ quá 7%")
    expect(rules).to_contain_text("Chưa đạt")
    rules.get_by_role("button", name="Xóa quy tắc Lỗ quá 7%").click()
    expect(rules).to_contain_text("Chưa đặt quy tắc bán")
