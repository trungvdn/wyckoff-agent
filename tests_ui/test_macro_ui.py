"""Tùy chỉnh thẻ trang Thế giới (#83), sửa ngay trong danh sách: thêm chỉ số thứ 9 vào cuối, đổi chỗ, bỏ thẻ, giữ sau khi tải lại, khôi phục."""
from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from wyckoff.db import open_database
from wyckoff.macro import MacroStore, Observation

DAYS = ("2026-10-01", "2026-10-02", "2026-11-02", "2026-11-03")
WORLD = ("us_fed_rate", "us_2y", "us_10y", "brent", "usd_broad", "wti", "eur_usd", "vix")


@pytest.fixture(scope="module")
def macro_data(server_env: dict[str, str]) -> None:
    """Vài số theo ngày cho các thẻ Thế giới (database của phiên test, không gọi FRED)."""
    obs = [Observation(key, d, 4.0 + i * 0.1 + j, "fred", published=d)
           for j, key in enumerate(WORLD) for i, d in enumerate(DAYS)]
    obs.append(Observation("vn_refi_rate", DAYS[0], 4.5, "sbv", published=DAYS[0]))
    MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"])).save(obs, fetched="2026-11-03")


def _saved(page: Page):
    return page.expect_response(lambda r: r.url.endswith("/api/macro/layout") and r.request.method == "PUT")


def test_them_doi_cho_bo_va_khoi_phuc_the(page: Page, macro_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=chi-so")                       # Tùy chỉnh nằm ở tab con Chỉ số
    page.get_by_role("button", name="Tùy chỉnh").click()
    expect(page.get_by_role("group", name="Sửa thẻ Lãi suất Fed")).to_be_visible()
    expect(page.locator("[role=group][aria-label^='Sửa thẻ ']")).to_have_count(8)
    try:
        page.get_by_role("button", name="Thêm chỉ số").click()
        with _saved(page):
            page.get_by_role("group", name="Chọn chỉ số để thêm").get_by_role("button", name="Dầu WTI").click()
        groups = page.locator("[role=group][aria-label^='Sửa thẻ ']")
        expect(groups).to_have_count(9)
        expect(groups.nth(8)).to_have_attribute("aria-label", "Sửa thẻ Dầu WTI")
        # sửa ngay trong danh sách một cột: chỉ số thứ 9 nằm cuối danh sách, thẳng hàng với dòng đầu
        first, ninth = groups.nth(0).bounding_box(), groups.nth(8).bounding_box()
        assert ninth["y"] > first["y"] + first["height"] and abs(ninth["x"] - first["x"]) < 2

        with _saved(page):
            page.get_by_role("button", name="Đưa Dầu WTI lên trước").click()
        expect(groups.nth(7)).to_have_attribute("aria-label", "Sửa thẻ Dầu WTI")
        page.reload()                                          # lưu theo tài khoản
        page.get_by_role("button", name="Tùy chỉnh").click()
        expect(groups).to_have_count(9)
        expect(groups.nth(7)).to_have_attribute("aria-label", "Sửa thẻ Dầu WTI")

        # Từ Tổng quan mở lại trình sửa chung, kể cả khi đã thu gọn danh sách.
        page.get_by_role("button", name="Xong", exact=True).click()
        page.get_by_role("button", name="Thu gọn danh sách chỉ số").click()
        page.get_by_role("tab", name="Tổng quan", exact=True).click()
        page.get_by_role("button", name="Tùy chỉnh", exact=True).click()
        expect(page.get_by_role("tab", name="Chỉ số", exact=True)).to_have_attribute("aria-selected", "true")
        expect(groups).to_have_count(9)
        expect(groups.nth(8)).to_have_attribute("aria-label", "Sửa thẻ VIX")

        with _saved(page):
            page.get_by_role("button", name="Bỏ thẻ VIX").click()
        expect(groups).to_have_count(8)
        expect(page.get_by_role("group", name="Sửa thẻ VIX")).to_have_count(0)
    finally:
        restore = page.get_by_role("button", name="Khôi phục mặc định")
        if restore.is_enabled():
            with _saved(page):
                restore.click()
    expect(page.get_by_role("button", name="Khôi phục mặc định")).to_be_disabled()
    expect(page.get_by_role("group", name="Sửa thẻ Dầu WTI")).to_have_count(0)
    expect(page.get_by_role("group", name="Sửa thẻ VIX")).to_be_visible()
    page.get_by_role("button", name="Xong").click()
    expect(page.get_by_role("button", name="Tùy chỉnh")).to_be_visible()


def test_so_sanh_lai_sau_khi_chon_chi_so_khac(page: Page, macro_data) -> None:
    """Sau khi chọn chỉ số không kèm so sánh, yêu cầu lặp lại vẫn phải được xử lý."""
    page.goto("/thi-truong/the-gioi?muc=tac-dong")
    for lan in range(2):
        if lan:
            page.get_by_role("tab", name="Tác động Việt Nam").click()
        page.get_by_role("row", name="Lãi suất Fed:").click()
        page.get_by_role("button", name="So sánh với Việt Nam").click()
        bo = page.get_by_role("button", name="Bỏ Lãi suất tái cấp vốn")
        expect(bo).to_be_visible()
        bo.click()
        expect(bo).to_have_count(0)
        if not lan:
            page.locator("button[data-item]").filter(has_text="Dầu Brent").first.click()
