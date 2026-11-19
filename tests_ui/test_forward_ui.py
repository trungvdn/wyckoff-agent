"""Giả lập mua bán (#60, #66) trên tài khoản thử có gói."""
from __future__ import annotations

from playwright.sync_api import Page, expect

PATH = "/danh-muc/kiem-tra-quy-tac-ban"


def test_vi_the_seed_dat_quy_tac_chot_lai(page: Page) -> None:
    page.goto(PATH)
    expect(page.get_by_text("1/50 vị thế")).to_be_visible()
    card = page.get_by_role("article").filter(has_text="DEMO")
    expect(card).to_contain_text("Lãi đạt 15% · đã đạt")
    expect(card).to_contain_text("+18,33%")


def test_them_vi_the_gia_dinh_co_quy_tac(page: Page) -> None:
    page.goto(PATH)
    page.get_by_role("button", name="Thêm vị thế giả định").click()
    dialog = page.get_by_role("dialog", name="Thêm vị thế giả định")
    dialog.get_by_label("Mã cổ phiếu").fill("DEMO")
    dialog.get_by_label("Số lượng (cổ phiếu)").fill("100")
    dialog.get_by_label("Giá mua (nghìn đồng)").fill("84")
    dialog.get_by_label("Ngày mua").fill("2023-10-02")
    dialog.get_by_label("Mức lỗ (%)").fill("5")
    dialog.get_by_role("button", name="Thêm quy tắc").click()
    dialog.get_by_role("button", name="Lưu").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_text("2/50 vị thế")).to_be_visible()
    expect(page.get_by_role("tab", name="Đang giữ 2", exact=False)).to_be_visible()


def test_chot_vi_the_co_ghi_chu(page: Page) -> None:
    page.goto(PATH)
    card = page.get_by_role("article").filter(has_text="DEMO")
    card.get_by_role("button", name="Chốt lãi", exact=True).click()   # mở biểu mẫu chốt ngay trong thẻ
    card.get_by_label("Ghi chú lý do chốt", exact=False).fill("Đủ mục tiêu")
    card.get_by_role("button", name="Lưu lệnh chốt lãi").click()
    page.get_by_role("tab", name="Đã chốt 1", exact=False).click()
    expect(page.get_by_role("tabpanel", name="Đã chốt")).to_contain_text("Đủ mục tiêu")
