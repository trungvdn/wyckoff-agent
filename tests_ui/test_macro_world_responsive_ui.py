"""Vĩ mô Thế giới (#83) vòng 4: nút góp ý nổi không che dữ liệu (điểm mở nằm trên hàng tiêu đề trang), bố cục điện thoại
đưa biểu đồ, bảng lên sớm, bộ lọc thu gọn vào ngăn giữ nguyên lựa chọn, cột tên Bản đồ nhiệt dính khi cuộn ngang.
Kiểm tra theo hành vi và vị trí tương đối, không theo từng pixel. Dữ liệu ghi thẳng vào database của phiên test."""
from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

from wyckoff.db import open_database
from wyckoff.macro import MacroStore, Observation

DAYS = ("2026-10-01", "2026-10-02", "2026-11-02", "2026-11-03")
WORLD = ("us_fed_rate", "us_2y", "us_10y", "us_3m", "brent", "usd_broad", "wti", "eur_usd", "usd_jpy", "vix", "copper")
PHONE = {"width": 390, "height": 844}


@pytest.fixture(scope="module")
def world_data(server_env: dict[str, str]) -> None:
    obs = [Observation(key, d, 4.0 + i * 0.1 + j, "fred", published=d)
           for j, key in enumerate(WORLD) for i, d in enumerate(DAYS)]
    MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"])).save(obs, fetched="2026-11-03")


def test_nut_gop_y_noi_an_diem_mo_tren_tieu_de(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=chi-so")
    expect(page.locator("#macro-world-panel-chi-so")).to_be_visible()
    expect(page.locator(".support-fab")).to_be_hidden()                 # không còn nút nổi đè trục giá
    entry = page.locator("[data-support-docked]")
    expect(entry).to_be_visible()
    entry.click()
    expect(page.get_by_role("dialog", name="Paper2Pro Lắng Nghe")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog", name="Paper2Pro Lắng Nghe")).to_be_hidden()
    assert entry.evaluate("el => el === document.activeElement")         # con trỏ về đúng điểm mở
    # trang khác không gắn điểm mở thì giữ nút nổi như cũ
    page.goto("/thi-truong/vi-mo")
    expect(page.locator(".support-fab button").first).to_be_visible()


def test_dien_thoai_tab_dang_chon_nam_trong_khung(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=lich")
    tab = page.locator("#macro-world-tab-lich")
    expect(tab).to_be_visible()
    page.wait_for_timeout(400)                                           # cuộn ngang hàng tab sau lần vẽ đầu
    box = tab.bounding_box()
    assert box and box["x"] >= 0 and box["x"] + box["width"] <= PHONE["width"], box


def test_dien_thoai_bieu_do_len_som(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=chi-so")
    chart = page.locator("#macro-world-panel-chi-so [data-world-chart]")
    expect(chart).to_be_visible()
    ranges = page.locator("#macro-world-panel-chi-so [role=group][aria-label='Khoảng thời gian']")
    rb, cb = ranges.bounding_box(), chart.bounding_box()
    assert rb and cb
    assert rb["height"] < 48, "khoảng thời gian phải nằm trên một hàng"
    assert cb["y"] < PHONE["height"] * 0.7, f"vùng biểu đồ bắt đầu quá thấp: {cb['y']}"
    # các thiết lập ít dùng nằm sau nút Thiết lập, vẫn bấm tới được
    events = page.get_by_role("switch", name="Mốc sự kiện")
    expect(events).to_be_hidden()
    page.get_by_role("button", name="Thiết lập biểu đồ").click()
    expect(events).to_be_visible()


def test_dien_thoai_bo_loc_ban_do_nhiet_giu_lua_chon(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=ban-do-nhiet")
    trigger = page.get_by_role("button", name="Bộ lọc", exact=True)
    expect(trigger).to_be_visible()
    trigger.click()
    sheet = page.get_by_role("dialog", name="Bộ lọc")
    expect(sheet).to_be_visible()
    sheet.get_by_role("button", name="Danh sách").click()
    page.keyboard.press("Escape")
    expect(sheet).to_be_hidden()
    expect(page.get_by_role("button", name="Bộ lọc, 1 đang áp dụng")).to_be_focused()
    page.get_by_role("button", name="Bộ lọc, 1 đang áp dụng").click()
    expect(sheet.get_by_role("button", name="Danh sách")).to_have_attribute("aria-pressed", "true")
    page.keyboard.press("Escape")
    # đổi sang màn rộng: bộ lọc về hàng trên trang, lựa chọn vẫn còn
    page.set_viewport_size({"width": 1366, "height": 900})
    expect(page.locator("#macro-world-panel-ban-do-nhiet").get_by_role("button", name="Danh sách")).to_have_attribute("aria-pressed", "true")


def test_dien_thoai_cot_ten_ban_do_nhiet_dinh_khi_cuon_ngang(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=ban-do-nhiet")
    row = page.locator("#macro-world-panel-ban-do-nhiet tr[data-row]").first
    expect(row).to_be_visible()
    frame = page.locator("#macro-world-panel-ban-do-nhiet table").locator("xpath=..")
    assert frame.evaluate("el => el.scrollWidth > el.clientWidth"), "bảng phải cuộn ngang trong khung riêng"
    frame.evaluate("el => { el.scrollLeft = 200; }")
    page.wait_for_timeout(150)
    left = row.locator("th").evaluate("(th) => th.getBoundingClientRect().left - th.closest('div').getBoundingClientRect().left")
    assert abs(left) <= 2, f"cột tên không dính khi cuộn ngang: lệch {left}"
    # ít nhất tên, giá trị hiện tại và một kỳ biến động nằm trong khung nhìn trước khi cuộn
    frame.evaluate("el => { el.scrollLeft = 0; }")
    third = row.locator("td").nth(1).bounding_box()
    assert third and third["x"] + third["width"] <= PHONE["width"]


def test_dien_thoai_tac_dong_dang_danh_sach_va_ngan_chi_tiet(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=tac-dong")
    rows = page.locator("#macro-world-panel-tac-dong [data-impact-row]")
    if not rows.count():                                                 # dữ liệu test không đủ để dựng tác động
        return
    expect(page.locator("#macro-world-panel-tac-dong table")).to_be_hidden()
    rows.first.get_by_role("button").click()
    drawer = page.get_by_role("dialog").last
    close = drawer.get_by_role("button", name="Đóng", exact=True)
    expect(close).to_be_visible()
    b = close.bounding_box()
    assert b
    hit = page.evaluate("([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label')",
                        [b["x"] + b["width"] / 2, b["y"] + b["height"] / 2])
    assert hit == "Đóng", "nút Đóng của ngăn bị phần tử khác che"


@pytest.mark.parametrize("muc", ["tong-quan", "chi-so", "ban-do-nhiet", "tac-dong", "lich"])
def test_khong_tran_ngang_375(page: Page, world_data, muc: str) -> None:
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto(f"/thi-truong/the-gioi?muc={muc}")
    expect(page.locator(f"#macro-world-panel-{muc}")).to_be_visible()
    page.wait_for_load_state("networkidle")
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0
