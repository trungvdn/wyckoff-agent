"""Trang Phân tích cơ bản nối với khóa Cơ bản (#100 giai đoạn 2): nhãn bài trên hình mở ngăn bên, Back đóng ngăn;
nút "Xem trên mã thật" trong bài mở đúng tab, viền sáng hình của bài và có thanh quay lại bài; tab Thực hành (giai đoạn 3)
chấm câu hỏi sinh từ số liệu. Mã DEMO, tài liệu khóa ở docs/fundamental (commit trong repo)."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect

from wyckoff.fin_practice import build_exam
from wyckoff.financials import demo_report, financial_view


def test_nhan_bai_tren_hinh_mo_ngan_ben(page: Page) -> None:
    page.goto("/co-phieu/DEMO/co-ban?muc=ket-qua-kinh-doanh")
    card = page.locator("section[aria-labelledby=fin-income-waterfall]")
    card.get_by_role("button", name=re.compile(r"^Mở Bài 2\.3 ")).click()
    expect(page).to_have_url(re.compile(r"[?&]bai=2-3"))
    drawer = page.get_by_role("dialog", name=re.compile(r"Bài 2\.3 Chi phí, lợi nhuận hoạt động"))
    expect(drawer).to_be_visible()
    expect(drawer.get_by_role("link", name="Mở trang bài học →")).to_have_attribute("href", "/khoa-hoc/co-ban/2-3")
    page.go_back()                                             # Back đóng ngăn, giữ tab đang xem
    expect(drawer).to_have_count(0)
    expect(page).to_have_url(re.compile(r"\?muc=ket-qua-kinh-doanh$"))

    page.goto("/co-phieu/DEMO/co-ban?bai=6-2")                 # mở thẳng từ link: Esc đóng bằng thay URL
    drawer = page.get_by_role("dialog", name=re.compile(r"Bài 6\.2"))
    expect(drawer).to_be_visible()
    # Ngăn có sẵn trong HTML từ server: chờ nút đóng nhận focus (effect gắn phím Esc đã chạy) rồi mới bấm
    expect(drawer.get_by_role("button", name="Đóng bài học")).to_be_focused()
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


def test_thuc_hanh_tren_so_lieu_that(page: Page) -> None:
    exam = build_exam("2-2", financial_view(demo_report()))   # cùng đề server sinh cho DEMO, để biết đáp án
    page.goto("/khoa-hoc/co-ban/2-2")
    page.get_by_role("button", name="Làm 3 câu thực hành").click()
    expect(page.get_by_role("tab", name=re.compile("^Thực hành")).first).to_have_attribute("aria-selected", "true")
    expect(page.get_by_role("group", name="Chọn mã để thực hành").get_by_role("button", name="DEMO", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_text("Số liệu Q3/2026 của")).to_be_visible()
    expect(page.get_by_role("link", name=re.compile("^Xem trên hình")).first).to_have_attribute(
        "href", "/co-phieu/DEMO/co-ban?muc=ket-qua-kinh-doanh&hinh=fin-income-margins&tu-bai=2-2")
    first = exam["questions"][0]
    page.get_by_role("group", name=re.compile(r"^Câu 1")).get_by_label("7,92%").check()   # nhầm biên ròng
    for i, q in enumerate(exam["questions"][1:], start=2):
        page.get_by_role("group", name=re.compile(rf"^Câu {i}")).get_by_label(q["options"][q["answer"]]).check()
    page.get_by_role("button", name="Nộp bài").click()
    expect(page.get_by_role("heading", name=re.compile(r"Đúng 2.3 câu"))).to_be_visible()
    expect(page.get_by_text(re.compile("Phương án bạn chọn: Đây là biên lợi nhuận ròng"))).to_be_visible()
    page.get_by_role("button", name="Làm lại").click()
    for i, q in enumerate(exam["questions"], start=1):
        page.get_by_role("group", name=re.compile(rf"^Câu {i}")).get_by_label(q["options"][q["answer"]]).check()
    page.get_by_role("button", name="Nộp bài").click()
    expect(page.get_by_role("heading", name=re.compile(r"Đúng 3.3 câu.*Đạt"))).to_be_visible()
    expect(page.get_by_role("tab", name="Thực hành, đã đạt")).to_be_visible()
    assert first["options"][first["answer"]] == "17,40%"
