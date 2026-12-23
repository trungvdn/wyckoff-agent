"""Trang Hôm nay (`/`): câu kết luận, bảng Mã của bạn, việc cần xem; tài khoản không gói vẫn xem được trang; một phần lỗi
thì các phần khác vẫn hiện; mất kết nối thì giữ số liệu cũ và báo."""
from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, Route, expect

ZONES = ("Cần bạn xem", "Sắp tới", "Thị trường", "Mã của bạn", "Toàn cảnh Wyckoff", "Học và luyện")


def test_ma_nam_giu_co_trong_bang(page: Page) -> None:
    page.goto("/")
    expect(page.get_by_role("heading", level=1)).to_contain_text("Hôm nay.")
    for name in ZONES:
        expect(page.get_by_role("heading", level=2, name=re.compile(f"^{name}"))).to_be_visible()
    row = page.get_by_role("region", name="Mã của bạn").get_by_role("row", name=re.compile("DEMO"))
    expect(row).to_have_count(1)
    row.get_by_role("link", name=re.compile("DEMO")).click()
    page.wait_for_url(re.compile(r"/dau-tu-gia-lap\?ma=DEMO"))


def test_tai_khoan_khong_goi_van_xem_duoc(free_page: Page) -> None:
    free_page.goto("/")
    for name in ZONES:
        expect(free_page.get_by_role("heading", level=2, name=re.compile(f"^{name}"))).to_be_visible()
    expect(free_page.get_by_role("region", name="Bạn so với VN-Index")).to_contain_text("100.000.000 đ")
    expect(free_page.get_by_role("region", name="Mã của bạn")).to_contain_text("Xem các gói")


@pytest.mark.parametrize("width", [390, 700, 1100, 1280])
def test_khong_tran_ngang(page: Page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 844})
    page.goto("/")
    expect(page.get_by_role("heading", level=2, name="Học và luyện")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.get_by_role("region", name="Thị trường").evaluate("e => e.scrollWidth <= e.clientWidth")


def test_mot_phan_loi_va_mat_ket_noi(page: Page, api_url: str) -> None:
    mode = {"now": "part"}

    def answer(route: Route) -> None:
        if mode["now"] == "down":
            route.fulfill(status=503, content_type="application/json", body='{"detail": "Máy chủ đang bận."}')
            return
        data = route.fetch(url=f"{api_url}/api/today").json()   # rewrite của bản build trỏ cổng 8000
        if mode["now"] == "part":
            data["cycle"] = {"ok": False, "detail": "Tạm thời chưa tải được phần này.", "code": None}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

    page.route("**/api/today", answer)
    page.clock.install()
    page.goto("/")
    page.wait_for_load_state("networkidle")
    page.clock.run_for(5 * 60_000 + 1000)                    # lần tự làm mới đầu tiên, kể cả ngoài phiên
    cycle = page.get_by_role("region", name="Toàn cảnh Wyckoff")
    expect(cycle.get_by_role("alert")).to_contain_text("Tạm thời chưa tải được phần này.")
    expect(page.get_by_role("region", name="Mã của bạn")).to_contain_text("DEMO")

    mode["now"] = "down"
    cycle.get_by_role("button", name="Tải lại").click()
    notice = page.get_by_role("alert").filter(has_text="Mất kết nối")
    expect(notice).to_be_visible()
    expect(page.get_by_role("region", name="Mã của bạn")).to_contain_text("DEMO")      # giữ số liệu cũ

    mode["now"] = "ok"
    notice.get_by_role("button", name="Tải lại").click()
    expect(notice).to_have_count(0)
    expect(cycle.get_by_role("alert")).to_have_count(0)
