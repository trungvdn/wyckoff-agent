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


def test_bang_gia_va_so_lenh_minh_hoa(anon_page: Page) -> None:
    page = anon_page
    page.set_viewport_size({"width": 375, "height": 812})
    page.goto("/gioi-thieu")
    demo = page.get_by_role("region", name="Bảng giá và đặt lệnh vốn ảo (minh họa)")
    chart = demo.get_by_role("slider")
    chart.press("Home")
    expect(chart).to_have_attribute("aria-valuenow", "1")
    chart.press("ArrowRight")
    expect(chart).to_have_attribute("aria-valuenow", "2")
    height = demo.evaluate("e => e.offsetHeight")
    demo.get_by_role("button", name="Đặt lệnh thử").click()
    demo.get_by_role("button", name="Đặt lệnh Mua thử HPG").click()
    demo.get_by_role("button", name="Sổ lệnh (1)").click()
    expect(demo.get_by_role("region", name="Sổ lệnh minh họa")).to_contain_text("Mua 500 HPG")
    assert demo.evaluate("e => e.offsetHeight") == height
    demo.get_by_role("button", name="Đặt lại demo").click()
    expect(demo.get_by_role("button", name="Sổ lệnh (1)")).to_have_count(0)


def test_chi_thanh_chon_phan_he_cuon_ngang(anon_page: Page) -> None:
    page = anon_page
    page.goto("/gioi-thieu")
    section = page.locator("#thu-thach")
    choices = section.get_by_role("group", name="Chọn phân hệ").get_by_role("button")
    expect(choices).to_have_count(6)
    for width in (320, 375, 768, 1280):
        page.set_viewport_size({"width": width, "height": 812})
        for choice in choices.all():
            choice.click()
            expect(choice).to_have_attribute("aria-pressed", "true")
            assert section.evaluate("e => e.scrollWidth <= e.clientWidth")
            assert section.locator("article").evaluate("e => e.scrollWidth <= e.clientWidth")


def test_mobile_doi_ma_va_doc_nen_khong_nhay_khung(anon_page: Page) -> None:
    page = anon_page
    page.set_viewport_size({"width": 320, "height": 740})
    page.goto("/gioi-thieu")
    demo = page.get_by_role("region", name="Bảng giá và đặt lệnh vốn ảo (minh họa)")
    quotes = demo.get_by_role("group", name="Bảng giá minh họa")
    expect(quotes.get_by_role("button")).to_have_count(4)
    height = demo.evaluate("e => e.offsetHeight")
    for symbol in ("FPT", "MWG", "VCB", "HPG"):
        quotes.get_by_role("button", name=symbol).click()
        chart = demo.get_by_role("slider", name=f"Nến giá và khối lượng {symbol}")
        chart.press("Home")
        expect(chart).to_have_attribute("aria-valuenow", "1")
        assert demo.evaluate("e => e.offsetHeight") == height
        chart.press("Escape")
        assert demo.evaluate("e => e.offsetHeight") == height
    demo.get_by_role("button", name="Đặt lệnh thử").click()
    demo.get_by_role("button", name="Bán", exact=True).click()
    demo.get_by_role("button", name="Đặt lệnh Bán thử HPG").click()
    demo.get_by_role("button", name="Sổ lệnh (1)").click()
    expect(demo.get_by_role("region", name="Sổ lệnh minh họa")).to_contain_text("Phí, thuế")
    assert demo.evaluate("e => e.offsetHeight") == height


def test_bang_gia_nen_sang_va_khoi_phuc_nen_toi(anon_page: Page) -> None:
    page = anon_page
    page.set_viewport_size({"width": 1280, "height": 900})
    page.goto("/gioi-thieu")
    root = page.locator("html")
    if root.get_attribute("data-theme") == "light":
        page.get_by_role("button", name="Bật nền tối").click()
    hero = page.get_by_role("region", name="Bảng giá và đặt lệnh vốn ảo (minh họa)")
    dark = hero.evaluate("e => getComputedStyle(e).backgroundColor")
    page.get_by_role("button", name="Bật nền sáng").click()
    expect(root).to_have_attribute("data-theme", "light")
    expect(hero).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(hero.locator("table")).to_be_visible()
    page.set_viewport_size({"width": 360, "height": 800})
    expect(hero.get_by_role("group", name="Bảng giá minh họa")).to_be_visible()
    assert hero.evaluate("e => e.scrollWidth <= e.clientWidth")
    page.get_by_label("Mở menu mục trên trang").click()
    page.get_by_role("button", name="Bật nền tối").click()
    expect(root).to_have_attribute("data-theme", "dark")
    expect(hero).to_have_css("background-color", dark)
