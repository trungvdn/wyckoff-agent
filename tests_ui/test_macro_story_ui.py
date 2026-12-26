"""Vĩ mô 2.0 (#83, docs/macro.md#vĩ-mô-20): khung chung của Việt Nam và Thế giới, bảng chỉ số kèm biểu đồ, thanh tua quý, bản
đồ nhiệt trong tab Chỉ số, và ba trạng thái đang tải, lỗi, chưa có số. Dữ liệu ghi thẳng vào database của phiên test."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, Route, expect

from wyckoff.db import open_database
from wyckoff.macro import MacroStore, Observation

TABS = ["Tổng quan", "Chỉ số", "Bản đồ nhiệt", "Tác động", "Lịch"]
QUARTERS = [f"{y}-{m:02d}-01" for y in (2023, 2024, 2025) for m in (1, 4, 7, 10)]
MONTHS = [f"{y}-{m:02d}-01" for y in (2023, 2024, 2025) for m in range(1, 13)]
DAYS = ("2026-10-01", "2026-10-02", "2026-11-02", "2026-11-03")


@pytest.fixture(scope="module")
def story_data(server_env: dict[str, str]) -> None:
    obs = [Observation("vn_gdp_yoy", q, 5 + i * 0.2, "nso", published=q[:8] + "28") for i, q in enumerate(QUARTERS)]
    obs += [Observation("vn_cpi_yoy", m, 3 + (i % 5) * 0.3, "nso", published=m[:8] + "28") for i, m in enumerate(MONTHS)]
    obs += [Observation(key, d, 4 + i * 0.1 + j, "fred", published=d)
            for j, key in enumerate(("us_fed_rate", "us_10y", "brent")) for i, d in enumerate(DAYS)]
    store = MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"]))
    store.save(obs, fetched="2026-11-03")
    store.record_sync("bls", "2026-11-03T16:40+07:00", "ok")


@pytest.mark.parametrize("path", ["vi-mo", "the-gioi"])
def test_hai_trang_cung_bon_tab(page: Page, story_data, path: str) -> None:
    page.goto(f"/thi-truong/{path}")
    expect(page.get_by_role("tab")).to_have_text(TABS)
    expect(page.get_by_role("region", name="Các chỉ số chính")).to_be_visible()


NOTICES = (
    "This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.",
    "The Effective Federal Funds Rate (EFFR) is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for "
    "publication of the EFFR by Paper2Pro, does not sanction or endorse any particular republication, and has no liability for your use.",
    "BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.")


@pytest.mark.parametrize("path", ["vi-mo", "the-gioi"])
def test_thong_bao_nguon_o_moi_tab(page: Page, story_data, path: str) -> None:
    """FRED, Fed New York và BLS bắt buộc hiện nguyên văn câu của mình (docs/macro.md#bản-quyền, #84)."""
    page.goto(f"/thi-truong/{path}")
    notice = page.get_by_role("complementary", name="Thông báo về nguồn số liệu")
    for tab in TABS:
        page.get_by_role("tab", name=tab, exact=True).click()
        for text in NOTICES:
            expect(notice).to_contain_text(text)
    expect(notice).to_contain_text("BLS (lấy ngày 03/11/2026)")
    expect(notice.get_by_role("link")).to_have_text(["Điều khoản FRED API", "Điều khoản Fed New York", "Điều khoản BLS"])


def test_bang_nguon_du_lieu_ghi_dung_co_quan_cong_bo(page: Page, story_data) -> None:
    page.goto("/thi-truong/the-gioi")
    page.get_by_role("button", name="Nguồn dữ liệu và phương pháp").click()
    table = page.get_by_role("dialog", name="Nguồn dữ liệu và phương pháp").get_by_role("table")
    expect(table.get_by_role("row", name=re.compile("^Lợi suất TP Mỹ 10 năm"))).to_contain_text("Bộ Tài chính Mỹ")
    expect(table.get_by_role("row", name=re.compile("^CPI Mỹ so cùng kỳ"))).to_contain_text("BLSCUSR0000SA0")
    expect(table.get_by_role("row", name=re.compile("^Dầu Brent"))).to_contain_text("FREDDCOILBRENTEU")


def test_dau_trang_ke_ky_sap_cong_bo_va_ghim_cong_tac(page: Page, story_data) -> None:
    page.goto("/thi-truong/vi-mo")
    expect(page.get_by_role("heading", level=1)).to_have_text("Vĩ mô Việt Nam")
    page.get_by_role("button", name=re.compile("^Sắp công bố: ")).click()
    expect(page.get_by_role("tab", name="Lịch", exact=True)).to_have_attribute("aria-selected", "true")
    page.get_by_role("tab", name="Tổng quan", exact=True).click()
    page.mouse.move(700, 500)
    page.mouse.wheel(0, 900)
    expect(page.get_by_role("heading", level=1)).not_to_be_in_viewport()
    page.get_by_role("link", name="Thế giới", exact=True).click()        # công tắc ghim: đổi khu vực không cần cuộn lên
    expect(page).to_have_url(re.compile("/thi-truong/the-gioi$"))


def test_chon_dong_doi_bieu_do_va_tua_quy(page: Page, story_data) -> None:
    page.goto("/thi-truong/vi-mo")
    table = page.get_by_role("region", name="Các chỉ số chính")
    table.get_by_role("button", name=re.compile("^GDP so cùng kỳ")).click()
    detail = page.get_by_role("complementary", name="Diễn biến GDP so cùng kỳ")
    expect(detail).to_be_visible()
    slider = page.locator("#macro-vn-quarter")
    before = page.locator("output").first.inner_text()
    slider.focus()
    page.keyboard.press("ArrowLeft")
    expect(page.locator("output").first).not_to_have_text(before)
    detail.get_by_role("button", name="Mở biểu đồ đầy đủ").click()
    expect(page).to_have_url(re.compile(r"muc=chi-so&chi-so=vn_gdp_yoy"))


@pytest.mark.parametrize("path", ["vi-mo", "the-gioi"])
def test_back_ve_tab_truoc(page: Page, story_data, path: str) -> None:
    page.goto(f"/thi-truong/{path}")
    tab = lambda name: page.get_by_role("tab", name=name, exact=True)  # noqa: E731
    tab("Tác động").click()
    tab("Chỉ số").click()
    tab("Bản đồ nhiệt").click()
    page.go_back()
    expect(tab("Chỉ số")).to_have_attribute("aria-selected", "true")
    page.go_back()
    expect(tab("Tác động")).to_have_attribute("aria-selected", "true")
    page.go_back()
    expect(tab("Tổng quan")).to_have_attribute("aria-selected", "true")


@pytest.mark.parametrize("path", ["vi-mo?muc=ban-do-nhiet", "the-gioi?muc=chi-so&xem=ban-do-nhiet"])   # sau: đường dẫn cũ
def test_ban_do_nhiet_la_mot_tab(page: Page, story_data, path: str) -> None:
    page.goto(f"/thi-truong/{path}")
    heat = page.get_by_role("tab", name="Bản đồ nhiệt", exact=True)
    expect(heat).to_have_attribute("aria-selected", "true")
    expect(page.get_by_role("tabpanel", name="Bản đồ nhiệt")).to_be_visible()
    page.get_by_role("tab", name="Chỉ số", exact=True).click()
    expect(heat).to_have_attribute("aria-selected", "false")
    expect(page).not_to_have_url(re.compile("ban-do-nhiet"))


def test_dang_tai_loi_va_thu_lai(page: Page, story_data) -> None:
    held: list[Route] = []
    fail = {"status": 503, "json": {"detail": "Tạm thời chưa đọc được số liệu."}}
    down = {"now": False}                                                # False: giữ yêu cầu lại, True: trả lỗi ngay
    page.route(re.compile(r"/api/macro\?region=world"), lambda r: r.fulfill(**fail) if down["now"] else held.append(r))
    page.goto("/thi-truong/vi-mo")
    expect(page.get_by_role("tab")).to_have_count(len(TABS))                     # trang đã dựng xong: bấm sang là đổi tab, không tải lại
    page.wait_for_load_state("load")
    page.get_by_role("link", name="Thế giới", exact=True).click()
    expect(page.locator("main[aria-busy=true]").locator("visible=true").last).to_be_visible()   # khung chờ có đầu trang thật
    expect(page.get_by_role("heading", name=re.compile("Vĩ mô")).locator("visible=true").first).to_be_visible()
    down["now"] = True
    for r in held:
        r.fulfill(**fail)
    retry = page.get_by_role("button", name="Thử lại")
    expect(retry).to_be_visible()
    page.unroute(re.compile(r"/api/macro\?region=world"))
    retry.click()
    expect(page.get_by_role("region", name="Các chỉ số chính").locator("visible=true").first).to_be_visible()


@pytest.mark.parametrize("path", ["vi-mo", "the-gioi"])
def test_chua_co_so_lieu(page: Page, story_data, server_env: dict[str, str], path: str) -> None:
    """Chưa đồng bộ lần nào: trang nói rõ chưa có số, không vỡ. Xóa số liệu nên đặt cuối file; module sau tự ghi lại."""
    with open_database(server_env["WYCKOFF_DATABASE_URL"]).connect(write=True) as conn:
        conn.execute("DELETE FROM macro_observations")
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"/thi-truong/{path}")
    expect(page.get_by_role("tab")).to_have_text(TABS)
    expect(page.locator("main:not([aria-busy])")).to_contain_text(re.compile("[Cc]hưa có"))
    for name in ("Chỉ số", "Tác động", "Lịch"):
        page.get_by_role("tab", name=name, exact=True).click()
        page.wait_for_timeout(200)
    assert not errors
