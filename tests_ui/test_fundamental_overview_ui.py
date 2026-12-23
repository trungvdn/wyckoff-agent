"""Trang Phân tích cơ bản: câu chuyện 12 tháng, ba hình chung trục quý, Định giá ngược, Luận điểm của bạn (#100). Mã DEMO."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

from wyckoff.financials import demo_report, financial_view
from wyckoff.implied_growth import implied_growth

URL = "/co-phieu/DEMO/co-ban"


def test_tong_quan_doc_thanh_cau_va_chon_quy(page: Page) -> None:
    page.goto(URL)
    expect(page.get_by_role("heading", name="Doanh thu tăng 14,8%, nhưng lợi nhuận chỉ tăng 4,7%")).to_be_visible()
    expect(page.get_by_role("heading", name=re.compile("^ROE giảm từ 11,50% xuống 11,12%"))).to_be_visible()
    chart = page.get_by_role("img", name=re.compile("^Doanh thu, biên lợi nhuận gộp"))
    label = page.locator("figure strong")
    expect(label).to_have_text("Q3/2026")
    chart.focus()
    page.keyboard.press("ArrowLeft")
    expect(label).to_have_text("Q2/2026")
    prev = financial_view(demo_report())["income"]["series"][-2]
    expect(chart).to_contain_text(f"{prev['gross_margin']:.2f}%".replace(".", ","))
    row = page.locator("details").filter(has_text="Phải thu tăng nhanh hơn doanh thu")
    row.locator("summary").click()
    expect(row.get_by_text("Đọc thêm ở thuyết minh:")).to_be_visible()


def test_dinh_gia_nguoc_doi_gia_dinh(page: Page) -> None:
    page.goto(URL)
    page.get_by_role("button", name="Thử giả định của bạn").click()
    expect(page).to_have_url(re.compile(r"\?muc=dinh-gia-nguoc$"))
    out = page.locator("output")
    expect(out).to_have_text(re.compile(r"^\+\d+,\d%$"))
    page.get_by_role("slider", name=re.compile("^Mức lãi bạn muốn")).fill("14")      # 6% + 14 = 20%
    page.get_by_role("button", name="3 năm").click()
    price, eps, pe = page.evaluate("fetch('/api/stocks/DEMO/implied-growth').then(r => r.json()).then(d => [d.price, d.eps_ttm, d.defaults.pe])")
    want = implied_growth(price * 1000, eps, 20, pe, 3)
    shown = float(out.inner_text().replace("%", "").replace(",", "."))
    assert abs(shown - want) <= 0.1                                                  # EPS API trả đã làm tròn đồng


def test_luan_diem_luu_doc_lai_xoa(page: Page) -> None:
    page.goto(f"{URL}?muc=luan-diem")
    page.get_by_label("Luận điểm", exact=True).fill("Doanh thu còn tăng")
    save = page.get_by_role("button", name="Lưu luận điểm")
    page.get_by_role("button", name="Thêm điều kiện").click()
    expect(save).to_be_disabled()                                                    # chưa nhập mốc
    page.get_by_label("Mốc của điều kiện 1").fill("17,395")                          # giữ đủ số lẻ khi đọc lại
    expect(page.get_by_role("heading", name="1 trong 1 điều kiện còn đúng")).to_be_visible()
    save.click()
    expect(page.get_by_text("Đã lưu luận điểm.")).to_be_visible()
    page.reload()
    expect(page.get_by_label("Luận điểm", exact=True)).to_have_value("Doanh thu còn tăng")
    expect(page.get_by_label("Mốc của điều kiện 1")).to_have_value("17,395")
    page.get_by_role("tab", name=re.compile("^Tổng quan")).click()
    expect(page.get_by_role("tab").filter(has_text="1/1")).to_be_visible()
    page.get_by_role("tab", name=re.compile("^Luận điểm")).click()
    page.get_by_role("button", name="Xóa luận điểm").click()
    page.get_by_role("button", name="Xóa hẳn").click()
    expect(page.get_by_text("Đã xóa luận điểm.")).to_be_visible()
    expect(page.get_by_label("Luận điểm", exact=True)).to_have_value("")


def test_luan_diem_moc_kieu_viet_va_giu_ban_nhap(page: Page) -> None:
    page.goto(f"{URL}?muc=luan-diem")
    note = page.get_by_label("Luận điểm", exact=True)
    note.fill("Bản chưa lưu")
    add = page.get_by_role("button", name="Thêm điều kiện")
    add.click()
    goal = page.get_by_label("Mốc của điều kiện 1")
    save = page.get_by_role("button", name="Lưu luận điểm")
    goal.fill("1.000,5")                                                             # nghìn kiểu Việt Nam, không đọc thành 1
    expect(page.get_by_text("▲ Không còn đúng")).to_be_visible()
    expect(save).to_be_enabled()
    goal.fill("20000")
    expect(page.get_by_text("Mốc chỉ nhận từ -10.000 đến 10.000.")).to_be_visible()
    expect(save).to_be_disabled()
    page.get_by_role("button", name="Xóa điều kiện 1").click()
    expect(add).to_be_focused()
    page.get_by_role("link", name="Wyckoff", exact=True).first.click()               # rời trang rồi quay lại, không tải lại
    page.wait_for_url(re.compile(r"/co-phieu/DEMO(?!/co-ban)"))
    page.go_back()
    expect(note).to_have_value("Bản chưa lưu")


@pytest.mark.parametrize("width", [360, 390, 768, 1100, 1440])
@pytest.mark.parametrize("tab", ["", "?muc=dinh-gia-nguoc", "?muc=luan-diem"])
def test_khong_tran_ngang(page: Page, width: int, tab: str) -> None:
    page.set_viewport_size({"width": width, "height": 860})
    page.goto(URL + tab)
    expect(page.locator("#fin-panel h2").first).to_be_visible()
    page.wait_for_load_state("networkidle")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
