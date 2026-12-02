"""Trang Phân tích cơ bản nối với khóa Cơ bản (#100 giai đoạn 2): nhãn bài trên hình mở ngăn bên, Back đóng ngăn;
nút "Xem trên mã thật" trong bài mở đúng tab, viền sáng hình của bài và có thanh quay lại bài. Mã DEMO, tài liệu khóa ở
docs/fundamental (commit trong repo)."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect


def test_nhan_bai_tren_hinh_mo_ngan_ben(page: Page) -> None:
    page.goto("/co-phieu/DEMO/co-ban?muc=ket-qua-kinh-doanh")
    card = page.locator("section[aria-labelledby=fin-income-waterfall]")
    card.get_by_role("button", name=re.compile(r"^Mở Bài 2\.3 ")).click()
    expect(page).to_have_url(re.compile(r"[?&]bai=2-3"))
    drawer = page.get_by_role("dialog", name=re.compile(r"Bài 2\.3 Chi phí và lợi nhuận ròng"))
    expect(drawer).to_be_visible()
    expect(drawer.get_by_role("link", name="Mở trang bài học →")).to_have_attribute("href", "/khoa-hoc/co-ban/2-3")
    page.go_back()                                             # Back đóng ngăn, giữ tab đang xem
    expect(drawer).to_have_count(0)
    expect(page).to_have_url(re.compile(r"\?muc=ket-qua-kinh-doanh$"))

    page.goto("/co-phieu/DEMO/co-ban?bai=6-2")                 # mở thẳng từ link: Esc đóng bằng thay URL
    expect(page.get_by_role("dialog", name=re.compile(r"Bài 6\.2"))).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page).not_to_have_url(re.compile("bai="))


def test_xem_tren_ma_that_tu_bai_hoc(page: Page) -> None:
    page.goto("/khoa-hoc/co-ban/3-4")
    link = page.get_by_role("link", name=re.compile(r"^Xem trên mã thật: "))
    expect(link).to_have_attribute("href", re.compile(r"\?muc=can-doi-ke-toan&hinh=fin-balance-short&tu-bai=3-4$"))
    link.click()
    card = page.locator("section[aria-labelledby=fin-balance-short]")
    expect(card).to_have_class(re.compile(r"\bring-pos\b"))
    expect(page).not_to_have_url(re.compile("hinh="))         # bỏ `hinh` để đổi tab không cuộn lại
    expect(page.get_by_text(re.compile(r"Đang thực hành Bài 3\.4"))).to_be_visible()
    page.get_by_role("link", name="← Quay lại bài").click()
    expect(page).to_have_url(re.compile(r"/khoa-hoc/co-ban/3-4$"))

    page.goto("/khoa-hoc/co-ban/1-1")                         # bài không có hình: không có nút
    expect(page.get_by_role("heading", name=re.compile("Mô hình kinh doanh"))).to_be_visible()
    expect(page.get_by_role("link", name=re.compile("Xem trên mã thật"))).to_have_count(0)
