"""Thử Thách Bản Lĩnh Vào Lệnh (#103): chơi trọn ba phiên trên cầu thang giá ở bản build, chơi tiếp ván dở, thưởng vào ví."""
from __future__ import annotations

import json

import pytest
from playwright.sync_api import Page, expect

from conftest import _new_context

SIZES = pytest.mark.parametrize("size,scheme", [((1440, 900), "dark"), ((1280, 720), "light"), ((390, 844), "light")],
                                ids=["may-tinh-toi", "laptop-sang", "dien-thoai"])


def _no_overflow(page: Page) -> None:
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0


@SIZES
def test_choi_tron_mot_van(browser, web_url, api_url, free_state, size, scheme):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    ctx.add_cookies([{"name": "wyckoff_theme", "value": scheme, "url": web_url}])
    page = ctx.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    last: dict = {}

    def keep(r):
        if "/api/games/order/" in r.url and r.request.method == "POST" and r.ok:
            last.update(r.json())

    page.on("response", keep)
    try:
        page.goto("/tro-choi/ban-linh-vao-lenh")
        expect(page.locator("html")).to_have_attribute("data-theme", scheme)
        _no_overflow(page)
        page.get_by_role("button", name="Ra chợ").or_(page.get_by_role("button", name="Ván mới")).click()
        lo, mp = page.get_by_role("button", name="Đặt LO"), page.get_by_role("button", name="MP:")
        expect(lo).to_be_enabled()
        _no_overflow(page)

        # Nhịp 1: chọn bậc có hàng, xem trước nói đúng số thùng server trả về là khớp ngay
        page.locator("g[data-step='0']").click(position={"x": 12, "y": 80})
        levels = last["beat"]["levels"]
        expect(page.get_by_text(f"Lấy ngay {levels[0]} thùng")).to_be_visible()
        page.keyboard.press("ArrowRight")
        expect(page.get_by_text(f"Lấy ngay {levels[0] + levels[1]} thùng, leo 2 bậc")).to_be_visible()
        page.keyboard.press("ArrowLeft")
        lo.click()
        expect(page.get_by_role("status").filter(has_text=f"Lấy {levels[0]} thùng")).to_be_visible()
        expect(lo).to_be_enabled(timeout=10_000)

        # Tải lại trang: chơi tiếp đúng nhịp đang dở
        page.reload()
        page.get_by_role("button", name="Chơi tiếp Chợ đông").click()
        expect(page.locator("li[aria-current=step]")).to_have_text("2")

        # Nhịp 2 dùng phím M (MP) để xong phiên, hai phiên sau cũng vậy
        page.keyboard.press("m")
        for i in range(3):
            nxt = page.get_by_role("button", name="Xem tổng kết" if i == 2 else "Phiên tiếp")
            expect(nxt).to_be_visible(timeout=10_000)
            expect(page.get_by_role("heading", name="Xem lại từng nhịp")).to_be_visible()
            _no_overflow(page)
            nxt.click()
            if i < 2:
                expect(mp).to_be_enabled()
                mp.click()

        f = last["finished"]
        expect(page.get_by_text(f"Đạt {f['passed']}/3 phiên.")).to_be_visible()
        assert f["seeds"] == f["passed"] * 30 + (3 - f["passed"]) * 10
        expect(page.get_by_text(f"+{f['seeds']}", exact=True)).to_be_visible()
        _no_overflow(page)
        assert not errors, json.dumps(errors, ensure_ascii=False)
    finally:
        ctx.close()


def test_loi_mang_thi_dat_lai_duoc(browser, web_url, api_url, free_state):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    page = ctx.new_page()
    try:
        page.goto("/tro-choi/ban-linh-vao-lenh")
        page.get_by_role("button", name="Ra chợ").or_(page.get_by_role("button", name="Ván mới")).click()
        lo = page.get_by_role("button", name="Đặt LO")
        expect(lo).to_be_enabled()
        page.route("**/api/games/order/*/place", lambda r: r.abort())
        lo.click()
        expect(page.get_by_text("Bấm đặt lệnh để thử lại.")).to_be_visible()
        page.unroute("**/api/games/order/*/place")
        lo.click()
        expect(page.get_by_text("Đứng chờ…")).to_be_visible()
    finally:
        ctx.close()
