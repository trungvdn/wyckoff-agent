"""Khung Quản trị (#42): 9 trang có menu trái riêng, không tràn ngang; đổi trạng thái góp ý, gia hạn, khóa và mở khóa một tài
khoản tạo riêng cho test (không đụng hai tài khoản seed mà các test khác dùng)."""
import re

import pytest
from playwright.sync_api import Page, expect

from conftest import seed

EMAIL = "quan-tri-ui@example.test"
PAGES = {
    "Tổng quan": "/quan-tri", "Nhật ký": "/quan-tri/nhat-ky", "Người dùng": "/quan-tri/nguoi-dung", "Mã mời": "/quan-tri/ma-moi",
    "Góp ý": "/quan-tri/gop-y", "Doanh thu": "/quan-tri/doanh-thu", "Chi phí Agent": "/quan-tri/chi-phi-agent",
    "Đầu tư giả lập": "/quan-tri/dau-tu-gia-lap", "Giải đấu": "/quan-tri/giai-dau",
}


@pytest.fixture(scope="module")
def member(server_env: dict[str, str], accounts) -> str:
    from wyckoff.db import open_database
    from wyckoff.web.auth import Auth

    auth = Auth(server_env["WYCKOFF_AUTH_USER"], server_env["WYCKOFF_AUTH_PASSWORD_HASH"], open_database(server_env["WYCKOFF_DATABASE_URL"]))
    seed.ensure_account(auth, EMAIL, seed.new_password())
    return EMAIL


@pytest.mark.parametrize("width", [1440, 390])
def test_chin_trang_co_menu_rieng(admin_page: Page, width: int) -> None:
    page = admin_page
    page.set_viewport_size({"width": width, "height": 900})
    page.goto("/thi-truong")
    page.wait_for_function("sessionStorage.getItem('wyckoff_settings_return') === '/thi-truong'")   # chờ trang ghi nhớ xong
    page.goto("/quan-tri")
    menu = page.get_by_role("navigation", name="Menu quản trị")
    for label, href in PAGES.items():
        menu.get_by_role("link", name=re.compile(f"^{label}")).click()
        page.wait_for_url(lambda u, h=href: u.endswith(h))
        expect(page.get_by_role("heading", level=1)).to_have_text(label)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (label, width)
    expect(page.get_by_role("button", name=re.compile("^Tài khoản giả lập"))).to_have_count(0)   # thanh điều hướng của ứng dụng ẩn
    menu.get_by_role("link", name="Về ứng dụng").click()
    page.wait_for_url(lambda u: u.endswith("/thi-truong"))


def test_gop_y_doi_trang_thai(admin_page: Page, api_url: str) -> None:
    page = admin_page
    text = "Góp ý thử của test giao diện quản trị"
    r = page.request.post(f"{api_url}/api/feedback", data={"category": "bug", "message": text, "confirm": True})
    assert r.ok, r.text()
    page.goto("/quan-tri/gop-y")
    page.get_by_role("button", name=re.compile(text)).click()
    detail = page.get_by_role("article")
    expect(detail).to_contain_text(text)
    detail.get_by_role("button", name="Đã nhận").click()
    expect(page.get_by_role("button", name=re.compile(text))).to_have_count(0)
    page.get_by_role("link", name="Nhật ký").click()
    expect(page.get_by_role("table", name="Nhật ký quản trị")).to_contain_text(re.compile(r"Đổi trạng thái góp ý #\d+: Đã nhận"))


def test_gia_han_khoa_mo_khoa(admin_page: Page, member: str) -> None:
    page = admin_page
    page.goto("/quan-tri")
    page.get_by_role("searchbox", name="Tìm tài khoản theo email").fill(member)
    page.wait_for_url(lambda u: u.endswith("/quan-tri/nguoi-dung"))   # email không vào đường dẫn
    page.get_by_role("table", name="Tài khoản").get_by_role("button", name=member).click()
    drawer = page.get_by_role("dialog", name=member)
    drawer.get_by_role("button", name="Gia hạn", exact=True).click()
    days = drawer.get_by_label("Số ngày (1 đến 3.650)")
    days.fill("0")
    expect(drawer.get_by_role("button", name="Xác nhận cộng")).to_be_disabled()
    days.fill("45")
    preview = drawer.get_by_text(re.compile(r"^Hạn mới: "))
    end = re.search(r"\d{2}/\d{2}/\d{4}", preview.inner_text())[0]
    drawer.get_by_role("button", name="Xác nhận cộng 45 ngày").click()
    expect(drawer.get_by_role("status").filter(has_text="Đã gia hạn")).to_have_text(f"Đã gia hạn tới {end}.")   # xem trước khớp server

    drawer.get_by_role("button", name="Khóa tài khoản").click()
    ask = page.get_by_role("alertdialog")
    ask.get_by_role("button", name="Hủy").click()
    expect(ask).to_have_count(0)
    drawer.get_by_role("button", name="Khóa tài khoản").click()
    page.get_by_role("alertdialog").get_by_role("button", name="Khóa tài khoản").click()
    expect(drawer.get_by_text("Bị khóa", exact=True)).to_be_visible()
    drawer.get_by_role("button", name="Mở khóa").click()
    page.get_by_role("alertdialog").get_by_role("button", name="Mở khóa").click()
    expect(drawer.get_by_text("Đang dùng", exact=True)).to_be_visible()


def test_nguoi_dung_thuong_bi_chan(page: Page) -> None:
    page.goto("/quan-tri/nguoi-dung")
    expect(page.get_by_text("Trang này chỉ dành cho admin")).to_be_visible()
    expect(page.get_by_role("navigation", name="Menu quản trị")).to_have_count(0)


def test_cham_cot_bieu_do_hien_so(admin_page: Page) -> None:
    """Màn cảm ứng không có rê chuột: bấm một cột thì số của cột đó giữ lại, bấm lần nữa thì ẩn."""
    page = admin_page
    page.goto("/quan-tri")
    chart = page.get_by_role("region", name="Chỉ số chính")
    tip = chart.locator("b", has_text=re.compile(r"tài khoản mới$")).last
    column = tip.locator("xpath=../..")
    column.dispatch_event("click")
    expect(tip).to_be_visible()
    column.dispatch_event("click")
    expect(tip).to_be_hidden()
