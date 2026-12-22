"""Cài đặt giao diện (#73): Tối mặc định, Sáng áp ngay và giữ sau khi tải lại, Theo hệ thống theo máy, biểu đồ đổi màu."""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect

LIGHT_BG = "rgb(244, 246, 248)"   # --color-bg của bộ Sáng
DARK_BG = "rgb(14, 15, 18)"       # --color-bg của bộ Tối (#0E0F12, menu ngang kiểu IBKR)


def _choose(page: Page, label: str) -> None:
    with page.expect_response(lambda r: r.url.endswith("/api/account/settings") and r.request.method == "PUT"):
        page.locator("label").filter(has_text=re.compile(rf"^{label}")).click()


def _system_scheme(page: Page, scheme: str) -> None:
    """Đổi cách hệ thống (prefers-color-scheme) rồi chờ giao diện theo. Sự kiện đổi có thể tới trước khi trang kịp lắng nghe
    (vừa chọn Theo hệ thống) và bị mất, nên nếu chưa theo thì đảo chiều rồi đặt lại để có sự kiện mới."""
    other = "light" if scheme == "dark" else "dark"
    html = page.locator("html")
    for _ in range(4):
        page.emulate_media(color_scheme=scheme)
        try:
            expect(html).to_have_attribute("data-theme", scheme, timeout=1500)
            return
        except AssertionError:
            page.emulate_media(color_scheme=other)
    page.emulate_media(color_scheme=scheme)
    expect(html).to_have_attribute("data-theme", scheme)


def _radio(page: Page, label: str):
    return page.get_by_role("radio", name=re.compile(rf"^{label}"))


def _body_bg(page: Page) -> str:
    return page.evaluate("getComputedStyle(document.body).backgroundColor")


def test_chon_giao_dien_sang_va_theo_he_thong(page: Page) -> None:
    html = page.locator("html")
    page.goto("/tai-khoan")
    page.get_by_role("navigation", name="Tài khoản").get_by_role("link", name="Giao diện & Hiển thị").click()
    page.wait_for_url("**/tai-khoan/cai-dat")
    expect(_radio(page, "Tối")).to_be_checked()
    expect(html).to_have_attribute("data-theme", "dark")
    try:
        _choose(page, "Sáng")
        expect(html).to_have_attribute("data-theme", "light")
        assert _body_bg(page) == LIGHT_BG
        page.reload()                                         # cookie: server đặt bộ Sáng ngay từ đầu
        expect(_radio(page, "Sáng")).to_be_checked()
        assert page.evaluate("document.documentElement.dataset.theme") == "light"

        _choose(page, "Theo hệ thống")
        _system_scheme(page, "dark")
        _system_scheme(page, "light")
        page.reload()
        expect(html).to_have_attribute("data-theme-choice", "system")
        expect(html).to_have_attribute("data-theme", "light")
    finally:
        page.emulate_media(color_scheme="dark")
        if not _radio(page, "Tối").is_checked():
            _choose(page, "Tối")                              # trả về như cũ cho lần chạy sau
    expect(html).to_have_attribute("data-theme", "dark")
    assert _body_bg(page) == DARK_BG


def test_bieu_do_doi_mau_khi_doi_giao_dien(page: Page) -> None:
    """Biểu đồ canvas đọc màu từ biến CSS: đổi giao diện thì vẽ lại bằng màu mới trên chính biểu đồ đang có (không gỡ canvas
    cũ, tránh chớp trống), không cần tải trang."""
    corner = """() => {
      const c = document.querySelector('[data-chart-box] tr td:nth-child(2) canvas');
      const s = document.createElement('canvas'); s.width = s.height = 1;
      const x = s.getContext('2d'); x.drawImage(c, 2, 2, 1, 1, 0, 0, 1, 1);
      const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data;
      return a === 255 ? (r + g + b) / 3 : null;
    }"""
    page.goto("/co-phieu/DEMO")
    chart = page.get_by_role("img", name=re.compile("^Biểu đồ nến DEMO"))
    expect(chart.locator("canvas").first).to_be_attached()
    page.wait_for_function(f"() => {{ const v = ({corner})(); return v !== null && v < 80; }}")
    chart.evaluate("el => { window.__oldCanvas = el.querySelector('canvas'); }")
    page.evaluate("document.documentElement.setAttribute('data-theme-choice', 'light'); window.__applyTheme()")
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.wait_for_function(f"() => {{ const v = ({corner})(); return v !== null && v > 200; }}")
    assert page.evaluate("document.contains(window.__oldCanvas)")
