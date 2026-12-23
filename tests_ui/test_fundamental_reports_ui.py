"""Bốn tab báo cáo của trang Phân tích cơ bản (#100, docs/financials.md#bốn-tab-báo-cáo)."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

URL = "/co-phieu/DEMO/co-ban?muc="
TABS = ["ket-qua-kinh-doanh", "can-doi-ke-toan", "luu-chuyen-tien-te", "suc-khoe"]
FIGURES = {"ket-qua-kinh-doanh": "fin-income-waterfall", "can-doi-ke-toan": "fin-balance", "luu-chuyen-tien-te": "fin-cash-bridge"}


def _stepper(page: Page):
    return page.get_by_role("group", name="Kỳ đang xem").locator("visible=true")


def test_chon_ky_doi_ca_bon_tab(page: Page) -> None:
    page.goto(URL + "ket-qua-kinh-doanh")
    step = _stepper(page)
    expect(step.get_by_role("status")).to_have_text("Q3/2026")
    expect(step.get_by_role("button", name="Kỳ sau")).to_be_disabled()
    title = page.locator("#fin-panel h2").first
    before = title.inner_text()
    step.get_by_role("button", name="Kỳ trước").click()
    expect(step.get_by_role("status")).to_have_text("Q2/2026")
    expect(title).not_to_have_text(before)
    page.get_by_role("tab", name="Sức khỏe tài chính").click()          # sang tab khác vẫn giữ kỳ
    expect(step.get_by_role("status")).to_have_text("Q2/2026")
    page.get_by_role("tab", name="Cân đối kế toán").click()
    page.locator("section[aria-labelledby=fin-balance-series] table").get_by_role("button", name="Q4/2025").click()   # đầu cột của bảng cũng chọn kỳ
    expect(step.get_by_role("status")).to_have_text("Q4/2025")


@pytest.mark.parametrize("tab", list(FIGURES))
def test_hinh_3d_tung_buoc_va_hinh_phang(page: Page, tab: str) -> None:
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.emulate_media(reduced_motion="reduce")                         # tắt chuyển động: không tự chạy, hiện hình cuối
    page.goto(URL + tab)
    card = page.locator(f"section[aria-labelledby={FIGURES[tab]}]")
    flat = card.get_by_role("button", name="Phẳng")
    expect(card.locator("h2")).to_be_visible()
    # Máy không có WebGL thì tự sang hình phẳng và không còn nút chuyển
    page.wait_for_function("id => { const s = document.querySelector(`section[aria-labelledby=${id}]`); return s.querySelector('canvas') || !s.querySelector('[aria-label=\"Kiểu hình\"]'); }", arg=FIGURES[tab])
    if flat.count():
        expect(card.get_by_role("button", name="Xem lại")).to_be_visible()
        card.get_by_role("button", name=re.compile("^Bước 1:")).click()
        expect(card.get_by_text("1/5", exact=True)).to_be_visible()
        flat.click()
    expect(card.locator("canvas")).to_have_count(0)
    expect(card).to_contain_text(re.compile("tỷ đồng", re.I))
    assert errors == []


def test_suc_khoe_doc_dau_hieu(page: Page) -> None:
    page.goto(URL + "suc-khoe")
    expect(page.locator("#fin-panel h2").first).to_contain_text("dấu hiệu")
    page.get_by_role("button", name="Biên lợi nhuận gộp giảm liên tiếp, Q3/2026").click()
    expect(page.locator("#fin-panel h3").first).to_have_text("Biên lợi nhuận gộp giảm liên tiếp")


@pytest.mark.parametrize("width", [360, 390, 820, 1280, 1440])
def test_khong_tran_ngang(page: Page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 900})
    for tab in TABS:
        page.goto(URL + tab)
        expect(page.locator("#fin-panel h2").first).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), tab
        page.mouse.wheel(0, 900)                                          # thanh ghim hiện thêm mã, giá: nút Theo năm không bị cắt
        year = page.get_by_role("radio", name="Theo năm").locator("visible=true")
        expect(year).to_be_in_viewport(ratio=1)
        assert year.evaluate("b => b.scrollHeight <= b.clientHeight + 1"), tab
        out = page.evaluate("""() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('#fin-panel button')]
            .filter(b => !b.closest('.overflow-x-auto') && b.getBoundingClientRect().right > w).map(b => b.innerText) }""")
        assert out == [], tab
