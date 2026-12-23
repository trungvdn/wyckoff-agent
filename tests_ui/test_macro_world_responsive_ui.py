"""Vĩ mô Thế giới (#83) vòng 4: nút góp ý nổi không che dữ liệu (điểm mở nằm trên hàng tiêu đề trang), bố cục điện thoại
đưa biểu đồ lên sớm, Bản đồ nhiệt vừa khung và đọc được bằng chạm hoặc thanh kéo, Tác động thành danh sách ngành.
Kiểm tra theo hành vi và vị trí tương đối, không theo từng pixel. Dữ liệu ghi thẳng vào database của phiên test."""
from __future__ import annotations

import re
from datetime import date, timedelta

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
    page.goto("/thi-truong")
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
    chart = page.get_by_role("slider", name=re.compile("^Diễn biến "))
    expect(chart).to_be_visible()
    rb, cb = page.get_by_role("group", name="Khoảng thời gian").bounding_box(), chart.bounding_box()
    assert rb and cb
    assert rb["height"] < 48, "khoảng thời gian phải nằm trên một hàng"
    assert cb["y"] < PHONE["height"] * 0.85, f"vùng biểu đồ bắt đầu quá thấp: {cb['y']}"
    page.get_by_role("combobox", name="Chỉ số").select_option(label="Dầu Brent")       # danh sách thành ô chọn
    expect(page.get_by_role("heading", name="Dầu Brent", exact=True)).to_be_visible()


def test_dien_thoai_ban_do_nhiet_vua_khung_va_doc_duoc(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=ban-do-nhiet")
    panel = page.locator("#macro-world-panel-ban-do-nhiet")
    strip = panel.get_by_role("img", name=re.compile("^Lãi suất Fed, "))
    expect(strip).to_be_visible()
    b = strip.bounding_box()
    assert b and b["x"] >= 0 and b["x"] + b["width"] <= PHONE["width"]
    page.mouse.click(b["x"] + b["width"] - 2, b["y"] + b["height"] / 2)              # ô cuối: tháng 11/2026
    expect(panel).to_contain_text("Lãi suất Fed, T11/2026: ")
    panel.get_by_role("slider", name="Kéo tới tháng").press("ArrowLeft")
    expect(panel).to_contain_text("T10/2026: ")
    panel.get_by_role("button", name="Dầu Brent", exact=True).click()                 # tên mở biểu đồ
    expect(page.get_by_role("heading", name="Dầu Brent", exact=True)).to_be_visible()


def test_dien_thoai_tac_dong_mo_nganh_tai_cho(page: Page, world_data) -> None:
    page.set_viewport_size(PHONE)
    page.goto("/thi-truong/the-gioi?muc=tac-dong")
    panel = page.locator("#macro-world-panel-tac-dong")
    bank = panel.get_by_role("button", name=re.compile("^Ngân hàng"))
    expect(bank).to_have_attribute("aria-expanded", "false")
    expect(panel.locator("table")).to_be_hidden()
    place = "el => el.getBoundingClientRect().top + window.scrollY"
    before = bank.evaluate(place)
    bank.click()
    assert abs(bank.evaluate(place) - before) < 1, "mở ngành không được làm danh sách nhảy"
    expect(bank).to_have_attribute("aria-expanded", "true")
    expect(panel.get_by_role("listitem").filter(has_text="Ngân hàng").last).to_contain_text("Lãi suất Fed")
    panel.get_by_role("combobox", name="Yếu tố").select_option(value="oil")
    expect(panel.get_by_role("region", name="Chuỗi tác động")).to_contain_text("Vận tải, logistics")


@pytest.mark.parametrize("muc", ["tong-quan", "chi-so", "ban-do-nhiet", "tac-dong", "lich"])
def test_khong_tran_ngang_375(page: Page, world_data, muc: str) -> None:
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto(f"/thi-truong/the-gioi?muc={muc}")
    expect(page.locator(f"#macro-world-panel-{muc}")).to_be_visible()
    page.wait_for_load_state("networkidle")
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0


def test_dien_thoai_cham_dung_cham_tren_ban_do_vi_tri(page: Page, server_env: dict[str, str]) -> None:
    """Hai chấm sát nhau trong một hàng: chạm giữa chấm nào thì mở đúng chỉ số đó."""
    end = date(2026, 11, 16)
    days = [(end - timedelta(days=k)).isoformat() for k in range(5 * 365, -1, -1)]
    n = len(days)
    obs = [Observation("brent", d, 40 + i * 0.02, "fred", published=d) for i, d in enumerate(days)]
    # WTI cuối kỳ thấp hơn đỉnh 4% số quan sát: hai chấm cách nhau khoảng 12px trên điện thoại
    obs += [Observation("wti", d, 40 + (i if i < n - 1 else n * 0.96) * 0.02, "fred", published=d) for i, d in enumerate(days)]
    MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"])).save(obs, fetched="2026-11-16")
    page.set_viewport_size(PHONE)
    for name, key in (("Dầu WTI", "wti"), ("Dầu Brent", "brent")):
        page.goto("/thi-truong/the-gioi")
        dot = page.get_by_role("group", name="Vị trí của từng chỉ số trong 5 năm").get_by_role("button", name=name)
        dot.scroll_into_view_if_needed()
        box = dot.locator("circle").last.bounding_box()
        assert box
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.wait_for_url(f"**chi-so={key}*")
