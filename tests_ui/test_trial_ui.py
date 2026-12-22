"""Chơi thử không cần đăng ký (#88): trang Bắt đầu, nhập tên, vào Đầu tư giả lập, đặt lệnh DEMO; menu chỉ có
Đầu tư giả lập, mục khác chuyển tới Đăng ký không cần mã mời."""
from __future__ import annotations

import re

from urllib.parse import urlparse

from playwright.sync_api import Page, expect


def test_choi_thu_tu_trang_bat_dau(anon_page: Page) -> None:
    page = anon_page
    page.goto("/")
    page.wait_for_url("**/gioi-thieu")                       # khách mở trang chủ: trang giới thiệu trước
    page.get_by_role("main").get_by_role("link", name="Giao dịch vốn ảo ngay").first.click()
    page.wait_for_url("**/bat-dau")
    expect(page.get_by_role("heading", name="Tập đầu tư chứng khoán với 100 triệu tiền ảo")).to_be_visible()
    page.get_by_label("Bạn tên là gì?").fill("Lan")
    page.get_by_role("button", name="Bắt đầu").click()
    page.wait_for_url("**/dau-tu-gia-lap/bang-gia")
    expect(page.get_by_role("region", name="Chơi thử")).to_contain_text("Chào Lan!")
    nav = page.get_by_role("navigation", name="Trang")
    for name in ("Thị trường", "Hôm nay", "Danh mục", "Lọc cổ phiếu", "Cổ phiếu", "Khóa học"):
        expect(nav.get_by_role("link", name=name, exact=True)).to_have_count(0)
    expect(page.get_by_role("link", name="Đăng ký").first).to_be_visible()

    page.goto("/dau-tu-gia-lap")                             # chơi thử mở Bảng giá, thẻ Đặt lệnh ở trang này
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form).to_contain_text("HOSE")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")   # giá của DEMO đã về, hết số cũ mờ
    ref_dd = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref_dd).to_have_text(re.compile(r"\d"))                    # giá đã về (trước đó là "—")
    ref = ref_dd.inner_text()
    form.get_by_label("Giá (nghìn đồng)").fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    form.get_by_role("button", name="Đặt lệnh Mua").click()            # kiểm tra rồi sang bước xem lại
    review = page.get_by_role("region", name="Xác nhận lệnh giả lập")
    expect(review.get_by_role("button", name="Xác nhận đặt lệnh")).to_be_enabled()
    expect(review.get_by_role("list", name="Tiêu chí không đạt")).to_have_count(0)      # đạt hết: không có khung đỏ
    review.get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text("Đã nhận lệnh mua 100 DEMO")

    page.goto("/thi-truong")                                 # Thị trường cũng cần tài khoản
    page.wait_for_url("**/dang-ky")

    page.goto("/danh-muc")                                   # mục cần tài khoản: mời đăng ký
    page.wait_for_url("**/dang-ky")
    expect(page.get_by_role("heading", name="Tạo tài khoản mới")).to_be_visible()
    expect(page.get_by_label("Mã mời")).to_have_count(0)
    page.get_by_role("link", name="Quay lại chơi thử").click()
    page.wait_for_url("**/dau-tu-gia-lap/bang-gia")


def test_da_dang_nhap_mo_bat_dau_thi_ve_trang_mac_dinh(page: Page) -> None:
    """Tài khoản thật mở /bat-dau thì về trang mặc định (Đầu tư giả lập, tab Bảng giá), không vào trang chơi thử."""
    page.goto("/bat-dau")
    page.wait_for_url(lambda u: urlparse(u).path == "/dau-tu-gia-lap/bang-gia")
