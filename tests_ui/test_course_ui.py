"""Trang danh sách khóa học và mục lục khóa (#37): tìm bài không cần gõ dấu, dải bài chọn bằng bàn phím, mở thẳng một
chương bằng `#chuong-N`. Dùng khóa Cơ bản vì tài liệu ở docs/fundamental có trong repo."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect


def test_tim_bai_khong_dau(page: Page) -> None:
    page.goto("/khoa-hoc")
    box = page.get_by_role("combobox", name=re.compile(r"^Tìm trong \d+ bài học$"))
    box.fill("von luu dong")
    options = page.get_by_role("listbox", name="Bài học khớp").get_by_role("option")
    expect(options.first).to_contain_text("Vốn lưu động")
    box.fill("bang can doi ke")                               # không có trong tên bài nào, là tên chương 3
    expect(options.first).to_contain_text("Bài 3.")
    box.fill("khong co bai nay")
    expect(page.get_by_text("Không có bài nào khớp")).to_be_visible()
    box.fill("3.4")
    expect(options.first).to_contain_text("Bài 3.4")
    box.press("Enter")
    expect(page).to_have_url(re.compile(r"/khoa-hoc/[a-z-]+/3-4$"))


def test_dai_bai_bang_ban_phim(page: Page) -> None:
    page.goto("/khoa-hoc")
    strip = page.get_by_role("slider", name=re.compile("^Dải bài học"))
    strip.focus()
    strip.press("Home")
    first = strip.get_attribute("aria-valuetext")
    strip.press("ArrowRight")
    expect(strip).not_to_have_attribute("aria-valuetext", first or "")
    strip.press("Enter")
    expect(page).to_have_url(re.compile(r"/khoa-hoc/[a-z-]+/\d+-\d+$"))


def test_muc_luc_mo_thang_chuong(page: Page) -> None:
    page.goto("/khoa-hoc/co-ban#chuong-3")
    chapters = page.get_by_role("navigation", name="Chương")
    expect(chapters.get_by_role("link").nth(2)).to_have_attribute("aria-current", re.compile("true|location|page"))
    expect(page.locator("#chuong-3").get_by_role("link", name=re.compile(r"3\.4"))).to_be_visible()
    chapters.get_by_role("link").nth(4).click()
    expect(page).to_have_url(re.compile(r"#chuong-5$"))
    expect(page.locator("#chuong-5")).to_be_visible()
    expect(page.locator("#chuong-3")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
