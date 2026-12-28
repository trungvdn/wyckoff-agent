"""Kết nối DNSE chỉ đọc (#19): kết nối ở trang Tài khoản, xem trước và đồng bộ ở Nắm giữ; phần chênh số lượng ghi
thành lệnh Mua thêm theo lịch sử lệnh (#69). Từ #87 tạm chỉ admin: luồng kết nối chạy bằng `admin_page`, tài khoản có gói
chỉ thấy lời giải thích. DNSE là máy chủ giả trên
127.0.0.1 (`dnse_url` trong conftest), không gọi mạng."""
from __future__ import annotations

from playwright.sync_api import Page, expect

DNSE_KEY = "ui-khoa-dnse-0001"        # khớp DNSE_KEY trong conftest
DNSE_SECRET = "ui-bi-mat-dnse-0001"


def test_tai_khoan_thuong_chi_thay_loi_giai_thich(page: Page) -> None:
    page.goto("/tai-khoan/ket-noi")
    expect(page.get_by_role("heading", name="Kết nối DNSE tạm chưa mở")).to_be_visible()
    expect(page.get_by_label("API key")).to_have_count(0)
    page.goto("/danh-muc")
    expect(page.get_by_role("rowheader", name="DEMO")).to_be_visible()
    expect(page.get_by_role("button", name="Đồng bộ DNSE")).to_have_count(0)


def test_ket_noi_roi_dong_bo_vao_nam_giu(admin_page: Page) -> None:
    page = admin_page
    page.goto("/tai-khoan/ket-noi")
    expect(page.get_by_role("heading", name="Kết nối DNSE", exact=True)).to_be_visible()
    page.get_by_label("API key").fill(DNSE_KEY)
    page.get_by_label("API secret").fill(DNSE_SECRET)
    page.get_by_role("button", name="Kết nối", exact=True).click()
    expect(page.get_by_role("heading", name="DNSE", exact=True)).to_be_visible()
    expect(page.get_by_text("…0001")).to_be_visible()
    expect(page.get_by_label("API secret")).to_have_count(0)                # key, secret không hiện lại

    try:
        page.goto("/danh-muc")
        page.get_by_role("button", name="Đồng bộ DNSE").click()
        dialog = page.get_by_role("dialog", name="Đồng bộ từ DNSE")
        expect(dialog).to_contain_text("tiểu khoản 0001")
        expect(dialog).to_contain_text("25,00 tr")
        expect(dialog.get_by_role("checkbox", name="Đồng bộ DEMO")).to_be_checked()
        expect(dialog).to_contain_text("Cập nhật")
        expect(dialog).to_contain_text("Theo lịch sử lệnh")
        expect(dialog).to_contain_text("Mua thêm 500 cp · 77,50 · 01/08/2023")
        dialog.get_by_role("button", name="Đồng bộ 1 mã").click()
        expect(dialog.get_by_role("list", name="Kết quả đồng bộ")).to_contain_text("DEMO: đã ghi theo lịch sử lệnh (1 lệnh)")
        dialog.get_by_role("button", name="Đóng").click()
        expect(dialog).to_be_hidden()
        row = page.get_by_role("row").filter(has=page.get_by_role("rowheader", name="DEMO"))
        expect(row).to_contain_text("1.500")
        expect(row).to_contain_text("72,50")                                  # giá vốn bình quân sau lệnh mua thêm
    finally:
        # Trả về như cũ cho test sau: ngắt kết nối (Nắm giữ được reset_demo đưa về seed)
        page.goto("/tai-khoan/ket-noi")
        page.get_by_role("button", name="Ngắt kết nối").click()
        page.get_by_role("dialog", name="Ngắt kết nối DNSE?").get_by_role("button", name="Ngắt kết nối").click()
        expect(page.get_by_role("button", name="Kết nối", exact=True)).to_be_visible()
