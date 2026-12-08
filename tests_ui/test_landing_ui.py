"""Trang giới thiệu /gioi-thieu (docs/handoff-dashboard.md#trang-giới-thiệu): công khai, lộ trình bốn chặng, nút theo phiên,
nút chuyển nền Sáng / Tối lưu cookie giao diện, màn hẹp không tràn ngang."""
from __future__ import annotations

from playwright.sync_api import Page, expect


def test_khach_xem_trang_gioi_thieu(anon_page: Page) -> None:
    page = anon_page
    page.goto("/gioi-thieu")
    expect(page.get_by_role("heading", level=1)).to_have_text("Đừng bỏ vốn thật trước khi có kiến thức")
    road = page.get_by_role("list", name="Lộ trình Paper2Pro")
    for name in ("Học nền tảng", "Phương pháp Wyckoff", "Rèn tư duy qua trò chơi", "Thực hành vốn ảo", "Đầu tư thật"):
        expect(road).to_contain_text(name)
    expect(page.get_by_role("navigation", name="Trang", exact=True)).to_have_count(0)        # không có menu của ứng dụng
    main = page.get_by_role("main")
    expect(main.get_by_role("link", name="Bắt đầu học miễn phí").first).to_have_attribute("href", "/dang-ky")
    expect(page.get_by_role("list", name="Ba cấp chứng nhận")).to_contain_text("Nhà Đầu Tư Sẵn Sàng Thực Chiến")

    page.get_by_role("main").get_by_text("Đầu tư giả lập có dùng tiền thật không?").click()   # hỏi đáp mở bằng <details>
    expect(page.get_by_text("Không. Bạn dùng vốn ảo")).to_be_visible()


def test_chuyen_nen_toi_sang_va_nho_lua_chon(anon_page: Page) -> None:
    page = anon_page
    page.goto("/gioi-thieu")
    html = page.locator("html")
    start = html.get_attribute("data-theme")
    other = "light" if start == "dark" else "dark"
    page.get_by_role("button", name="Bật nền sáng" if start == "dark" else "Bật nền tối").click()
    expect(html).to_have_attribute("data-theme", other)
    page.reload()                                            # cookie wyckoff_theme: server vẽ đúng màu ngay lần sau
    expect(html).to_have_attribute("data-theme", other)


def test_da_dang_nhap_thay_nut_vao_ung_dung(page: Page) -> None:
    page.goto("/gioi-thieu")
    expect(page.get_by_role("banner").get_by_role("link", name="Vào ứng dụng")).to_have_attribute("href", "/hanh-trinh")
    expect(page.get_by_role("banner").get_by_role("link", name="Đăng nhập")).to_have_count(0)


def test_man_hep_khong_tran_ngang(anon_page: Page) -> None:
    page = anon_page
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto("/gioi-thieu")
    expect(page.get_by_role("banner").get_by_role("link", name="Bắt đầu")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
