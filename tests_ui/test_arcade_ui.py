"""Sảnh Gieo Hạt (#103): ruộng bậc thang 3D theo số Hạt Mầm thật, tưới, nhận thưởng, lọc trò, máy không có WebGL."""
from __future__ import annotations

import json
import re
from contextlib import contextmanager
from typing import Iterator

import pytest
from playwright.sync_api import Page, Playwright, expect

from conftest import _new_context

SIZES = pytest.mark.parametrize("size,scheme", [((1440, 900), "dark"), ((1042, 720), "light"), ((390, 844), "light")],
                                ids=["may-tinh-toi", "khung-hep-sang", "dien-thoai"])


@pytest.fixture(scope="module")
def gl_browser(playwright: Playwright):
    """Chromium có WebGL bằng phần mềm: máy chạy test không cần card đồ họa."""
    b = playwright.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    yield b
    b.close()


@contextmanager
def _lobby(browser, web_url, api_url, state, size=(1440, 900), scheme="dark", edit=None) -> Iterator[Page]:
    """Mở Sảnh; `edit` sửa dữ liệu `/api/games/lobby` trước khi trang nhận. Lỗi JavaScript làm hỏng test."""
    ctx = _new_context(browser, web_url, api_url, storage_state=state, reduced_motion="reduce")
    ctx.add_cookies([{"name": "wyckoff_theme", "value": scheme, "url": web_url}])
    page = ctx.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    if edit:
        def patch(route):
            data = route.fetch(url=f"{api_url}/api/games/lobby").json()
            edit(data)
            route.fulfill(status=200, content_type="application/json", body=json.dumps(data))
        page.route("**/api/games/lobby", patch)
    try:
        page.goto("/tro-choi")
        yield page
        assert not errors
    finally:
        page.unroute_all(behavior="ignoreErrors")
        ctx.close()


def _field(page: Page):
    return page.get_by_role("img", name="Ruộng bậc thang có")


def _no_overflow(page: Page) -> None:
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0


@SIZES
def test_ruong_va_bo_loc(gl_browser, web_url, api_url, free_state, size, scheme):
    with _lobby(gl_browser, web_url, api_url, free_state, size, scheme) as page:
        expect(_field(page)).to_have_attribute("aria-busy", "false", timeout=60_000)
        expect(page.locator("canvas")).to_have_count(1)
        expect(page.get_by_role("list", name="Năm cấp bậc").locator("[aria-current=step]")).to_contain_text("Bạn đang ở cấp 1")
        # Nhãn mốc hiện tại nằm trọn trong khung và không đè khối chữ
        mark, hero = page.locator("[aria-current=step]").bounding_box(), page.locator("section[aria-labelledby=arcade-field]").bounding_box()
        assert mark["x"] >= 0 and mark["x"] + mark["width"] <= size[0] and mark["y"] + mark["height"] <= hero["y"] + hero["height"]
        _no_overflow(page)
        big, small = page.get_by_role("list", name="Thử thách có Giọt Sương"), page.get_by_role("list", name="Luyện nhanh")
        expect(big.get_by_role("listitem")).to_have_count(3)
        expect(small.get_by_role("listitem")).to_have_count(6)
        page.get_by_role("button", name="4–5 phút").click()
        expect(big).to_have_count(0)
        expect(small.get_by_role("link")).to_have_text(["Thám Tử Báo Cáo Tài Chính", "Cân Định Giá: Đắt Hay Rẻ?", "Thống Đốc Ngân Hàng", "Tín Hiệu Vĩ Mô"])
        # Đổi tab rồi quay lại: cảnh vẫn còn, không dựng lại
        page.get_by_role("tab", name="Đổi quà").click()
        expect(page).to_have_url(re.compile("muc=doi-qua"))
        _no_overflow(page)
        page.get_by_role("tab", name="Sảnh chơi").click()
        expect(_field(page)).to_be_visible()


def test_tuoi_ruong(gl_browser, web_url, api_url, free_state):
    with _lobby(gl_browser, web_url, api_url, free_state) as page:
        expect(_field(page)).to_have_attribute("aria-label", re.compile("có 50 trên 7.000 cây"))
        page.get_by_role("button", name="Tưới ruộng, +5 cây").click()
        expect(_field(page)).to_have_attribute("aria-label", re.compile("có 55 trên 7.000 cây"))
        expect(page.get_by_text("Đã tưới hôm nay")).to_be_visible()
        page.reload()
        expect(_field(page)).to_have_attribute("aria-label", re.compile("có 55 trên"))
        expect(page.get_by_role("button", name="Tưới ruộng")).to_have_count(0)


def test_nhan_thuong(gl_browser, web_url, api_url, free_state):
    """Nhiệm vụ xong thì có nút Nhận thưởng; bấm thì gọi đúng mã nhiệm vụ, lỗi của server hiện thành câu và bấm lại được."""
    def done(data):
        data["quests"][0]["done"] = True

    with _lobby(gl_browser, web_url, api_url, free_state, edit=done) as page:
        section = page.locator("section[aria-labelledby=arcade-quests]")
        expect(section.get_by_role("link", name="Làm ngay")).to_have_count(2)
        # Server thật từ chối vì tài khoản này chưa làm nhiệm vụ
        with page.expect_response(re.compile(r"/api/games/quests/[^/]+/claim")) as r:
            section.get_by_role("button", name="Nhận thưởng").click()
        assert r.value.status == 409
        expect(section.get_by_role("status")).not_to_be_empty()
        # Server nhận thì ví cộng thưởng, ô chuyển sang đã nhận
        wallet = page.evaluate("fetch('/api/games/wallet').then(r => r.json())")
        wallet.update(total=wallet["total"] + 10, balance=wallet["balance"] + 10)
        page.route("**/api/games/quests/*/claim", lambda x: x.fulfill(status=200, content_type="application/json", body=json.dumps({"seeds": 10, "wallet": wallet})))
        section.get_by_role("button", name="Nhận thưởng").click()
        expect(section.get_by_text("Đã nhận 10 hạt")).to_be_visible()


def test_khong_co_webgl(browser, web_url, api_url, free_state):
    """Máy không chạy được WebGL: ảnh ruộng chụp sẵn, đủ chữ và nút, không lỗi trang."""
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    ctx.add_init_script("HTMLCanvasElement.prototype.getContext = () => null")
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        page.goto("/tro-choi")
        still = page.locator(".field-still")
        expect(still).to_be_visible()
        url = still.evaluate("e => getComputedStyle(e).backgroundImage.slice(5, -2)")
        assert page.request.get(url).ok
        expect(page.get_by_text("Bạn đang ở cấp 1")).to_be_visible()
        assert not errors
    finally:
        ctx.close()


def test_sanh_tai_loi(gl_browser, web_url, api_url, free_state):
    """API lỗi: có câu báo và nút Thử lại, bấm thì trang tải được."""
    ctx = _new_context(gl_browser, web_url, api_url, storage_state=free_state, reduced_motion="reduce")
    page = ctx.new_page()
    try:
        page.route("**/api/games/lobby", lambda r: r.fulfill(status=500, content_type="application/json", body='{"detail": "Máy chủ bận"}'))
        page.goto("/tro-choi")
        alert = page.get_by_role("alert").filter(has=page.get_by_role("button", name="Thử lại"))
        expect(alert).to_be_visible()
        expect(page.get_by_text("Chưa tải được việc hôm nay.")).to_be_visible()
        expect(page.get_by_text("Chưa tải được bảng tuần này.")).to_be_visible()
        page.unroute("**/api/games/lobby")
        alert.get_by_role("button", name="Thử lại").click()
        expect(alert).to_have_count(0)
        expect(page.get_by_role("link", name="Làm ngay").first).to_be_visible()
    finally:
        ctx.close()


def test_dien_thoai_thay_tab_dang_chon(gl_browser, web_url, api_url, free_state):
    """Mở thẳng tab cuối ở điện thoại: hàng tab tự cuộn tới tab đó."""
    with _lobby(gl_browser, web_url, api_url, free_state, (390, 844), "light") as page:
        page.goto("/tro-choi?muc=tui-do")
        expect(page.get_by_role("tab", name="Túi đồ")).to_be_in_viewport(ratio=1)
        _no_overflow(page)
