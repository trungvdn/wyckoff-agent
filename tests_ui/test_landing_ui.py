"""Trang giới thiệu /gioi-thieu (docs/handoff-dashboard.md#trang-giới-thiệu): công khai, lộ trình ba chặng, bento 6 phân hệ,
khu trải nghiệm 3 tab không đổi chiều cao, nút theo phiên, nút chuyển nền Sáng / Tối lưu cookie giao diện, màn hẹp không
tràn ngang."""
from __future__ import annotations

from playwright.sync_api import Page, expect


def test_khach_xem_trang_gioi_thieu(anon_page: Page) -> None:
    page = anon_page
    page.goto("/gioi-thieu")
    expect(page.get_by_role("heading", level=1)).to_contain_text("Từ F0 đến nhà đầu tư bản lĩnh")
    road = page.get_by_role("list", name="Lộ trình ba chặng")
    for name in ("Học nền tảng", "Luyện bằng vốn ảo", "Tự theo dõi & đầu tư thật"):
        expect(road).to_contain_text(name)
    expect(page.get_by_role("navigation", name="Trang", exact=True)).to_have_count(0)        # không có menu của ứng dụng
    for anchor in ("lo-trinh", "tinh-nang", "dau-tu-gia-lap", "thu-thach"):
        expect(page.locator(f"#{anchor}")).to_have_count(1)
    main = page.get_by_role("main")
    expect(main.get_by_role("link", name="Khám phá khóa học nhập môn")).to_have_attribute("href", "/khoa-hoc/nhap-mon")


def test_khu_trai_nghiem_doi_tab_khong_doi_chieu_cao(anon_page: Page) -> None:
    page = anon_page
    page.goto("/gioi-thieu")
    section = page.locator("#dau-tu-gia-lap")
    height = section.evaluate("e => e.getBoundingClientRect().height")
    for name in ("Góc nhìn Phân tích", "Quy tắc Danh mục", "Đặt lệnh vốn ảo"):
        page.get_by_role("tab", name=name).click()
        expect(page.get_by_role("tab", name=name)).to_have_attribute("aria-selected", "true")
        assert section.evaluate("e => e.getBoundingClientRect().height") == height
    qty = page.get_by_label("Khối lượng mua")
    qty.fill("150")
    expect(section).to_contain_text("bội số của 100")
    qty.fill("100000")
    expect(section).to_contain_text("Vượt sức mua")
    assert section.evaluate("e => e.getBoundingClientRect().height") == height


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
    expect(page.get_by_role("main").get_by_role("link", name="Vào Đầu tư giả lập").first).to_have_attribute("href", "/dau-tu-gia-lap/bang-gia")


def test_man_hep_khong_tran_ngang(anon_page: Page) -> None:
    page = anon_page
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto("/gioi-thieu")
    expect(page.get_by_role("banner").get_by_role("link").last).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
