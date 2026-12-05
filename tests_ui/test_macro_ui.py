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
            page.get_by_role("group", name="Chọn chỉ số để thêm").get_by_role("button", name="VIX").click()
        groups = page.locator("[role=group][aria-label^='Sửa thẻ ']")
        expect(groups).to_have_count(9)
        expect(groups.nth(8)).to_have_attribute("aria-label", "Sửa thẻ VIX")
        # sửa ngay trong danh sách một cột: chỉ số thứ 9 nằm cuối danh sách, thẳng hàng với dòng đầu
        first, ninth = groups.nth(0).bounding_box(), groups.nth(8).bounding_box()
        assert ninth["y"] > first["y"] + first["height"] and abs(ninth["x"] - first["x"]) < 2

        with _saved(page):
            page.get_by_role("button", name="Đưa VIX lên trước").click()
        expect(groups.nth(7)).to_have_attribute("aria-label", "Sửa thẻ VIX")
        page.reload()                                          # lưu theo tài khoản
        page.get_by_role("button", name="Tùy chỉnh").click()
        expect(groups).to_have_count(9)
        expect(groups.nth(7)).to_have_attribute("aria-label", "Sửa thẻ VIX")

        with _saved(page):
            page.get_by_role("button", name="Bỏ thẻ Dầu WTI").click()
        expect(groups).to_have_count(8)
        expect(page.get_by_role("group", name="Sửa thẻ Dầu WTI")).to_have_count(0)
    finally:
        restore = page.get_by_role("button", name="Khôi phục mặc định")
        if restore.is_enabled():
            with _saved(page):
                restore.click()
    expect(page.get_by_role("button", name="Khôi phục mặc định")).to_be_disabled()
    expect(page.get_by_role("group", name="Sửa thẻ VIX")).to_have_count(0)
    expect(page.get_by_role("group", name="Sửa thẻ Dầu WTI")).to_be_visible()
    page.get_by_role("button", name="Xong").click()
    expect(page.get_by_role("button", name="Tùy chỉnh")).to_be_visible()
