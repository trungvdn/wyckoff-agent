"""Đăng ký ở chế độ mã mời (#98): bấm Đăng ký ngay thì sang thẳng trang nhập mã, nhập đúng mã gửi tới email thì vào
Đầu tư giả lập. Máy chủ test không có SMTP nên mã đọc từ bảng `invites`."""
from __future__ import annotations

from playwright.sync_api import Page, expect

from wyckoff.db import open_database

EMAIL = "dang-ky-moi@vidu.vn"


def _code(url: str) -> str:
    with open_database(url).connect() as c:
        return c.execute("SELECT code FROM invites WHERE email = ? AND revoked = 0 AND used = 0", (EMAIL,)).fetchone()[0]


def test_dang_ky_sang_trang_nhap_ma_roi_vao_he_thong(anon_page: Page, server_env: dict[str, str]) -> None:
    page = anon_page
    page.goto("/dang-ky")
    page.locator("input[name=email]").fill(EMAIL)
    page.locator("input[name=password]").fill("mat-khau-thu-nghiem")
    page.locator("input[name=password-confirm]").fill("mat-khau-thu-nghiem")
    page.get_by_role("checkbox").check()
    page.get_by_role("button", name="Đăng ký ngay").click()
    page.wait_for_url("**/kich-hoat")
    expect(page.get_by_role("heading", name="Nhập mã mời")).to_be_visible()
    expect(page.get_by_text("d***@vidu.vn")).to_be_visible()
    code = page.locator("input[name=code]")
    code.fill("WYK-SAI2-2222")
    page.get_by_role("button", name="Kích hoạt tài khoản").click()
    expect(page.get_by_role("alert").filter(has_text="Mã mời không đúng")).to_be_visible()
    code.fill(_code(server_env["WYCKOFF_DATABASE_URL"]))
    page.get_by_role("button", name="Kích hoạt tài khoản").click()
    page.wait_for_url("**/dau-tu-gia-lap/bang-gia*")
