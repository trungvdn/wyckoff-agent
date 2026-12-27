"""Studio nhân vật ở /giai-dau/nhan-vat (#86): ba tab, sân khấu, lưu, bỏ thay đổi, đổi biệt danh hỏi lại, máy không có WebGL."""
from __future__ import annotations

import re
from collections.abc import Iterator

import pytest
from playwright.sync_api import Page, Playwright, expect

from conftest import _close, _new_context

HREF = "/giai-dau/nhan-vat"


@pytest.fixture(scope="module")
def gl_browser(playwright: Playwright):
    """Chromium có WebGL bằng phần mềm: máy chạy test không cần card đồ họa."""
    b = playwright.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    yield b
    b.close()


@pytest.fixture
def studio(gl_browser, web_url, api_url, paid_state, server_env) -> Iterator[Page]:
    """Trang studio của tài khoản chưa có biệt danh, chưa lưu nhân vật. Lỗi JavaScript làm hỏng test."""
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    db, hol = open_database(server_env["WYCKOFF_DATABASE_URL"]), load_holidays()
    store = ContestStore(db, PaperStore(db, "job", load_paper_config(), hol), load_contest_config(), hol)

    def clean() -> None:
        with store._connect(write=True) as c:
            for t in ("contest_profiles", "contest_avatars"):
                c.execute(f"DELETE FROM {t}")

    clean()
    ctx = _new_context(gl_browser, web_url, api_url, storage_state=paid_state, reduced_motion="reduce")
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(HREF)
    expect(page.get_by_text("Đang dựng nhân vật…")).to_have_count(0, timeout=30_000)
    yield page
    _close(ctx)
    clean()
    assert errors == []


def _pixels(page: Page) -> bytes:
    page.wait_for_timeout(200)
    return page.locator("canvas").screenshot()


def test_chinh_luu_va_bo_thay_doi(studio: Page) -> None:
    page = studio
    save, discard = page.get_by_role("button", name="Lưu nhân vật"), page.get_by_role("button", name="Bỏ thay đổi")
    expect(page.get_by_text("Chưa lưu nhân vật", exact=True)).to_be_visible()     # nhân vật mặc định chưa có trên server
    expect(discard).to_be_disabled()
    panel = page.get_by_role("tabpanel")
    expect(panel.locator("img")).to_have_count(5, timeout=30_000)                  # ảnh nhỏ vẽ từ mô hình
    before = _pixels(page)
    panel.get_by_role("button", name="Màu da: Nâu").click()
    panel.get_by_role("button", name="Dài", exact=True).click()
    expect(panel.get_by_role("button", name="Dài", exact=True)).to_have_attribute("aria-pressed", "true")
    assert _pixels(page) != before
    page.get_by_role("tab", name="Diện mạo").press("ArrowRight")
    expect(page.get_by_role("tab", name="Trang phục")).to_be_focused()
    expect(panel.locator("img")).to_have_count(4, timeout=30_000)
    panel.get_by_role("button", name="Vest").click()
    page.get_by_role("tab", name="Phụ kiện").click()
    panel.get_by_role("button", name="Kính").click()
    save.click()
    expect(page.get_by_role("status").filter(has_text="Đã lưu nhân vật.")).to_be_visible()
    expect(save).to_be_disabled()
    # Đổi rồi bỏ: về bản đã lưu; huy chương đeo thử không tính là thay đổi cần lưu
    panel.get_by_label("Xem thử huy chương vàng").check()
    expect(save).to_be_disabled()
    panel.get_by_role("button", name="Vương miện").click()
    expect(page.get_by_text("Chưa lưu thay đổi")).to_be_visible()
    discard.click()
    expect(panel.get_by_role("button", name="Kính")).to_have_attribute("aria-pressed", "true")
    expect(panel.get_by_label("Xem thử huy chương vàng")).not_to_be_checked()
    page.reload()
    expect(page.get_by_role("tabpanel").get_by_role("button", name="Dài", exact=True)).to_have_attribute("aria-pressed", "true")
    page.get_by_role("tab", name="Trang phục").click()
    expect(page.get_by_role("tabpanel").get_by_role("button", name="Vest")).to_have_attribute("aria-pressed", "true")


def test_biet_danh_dat_lan_dau_va_doi(studio: Page) -> None:
    page = studio
    nick, save = page.get_by_label("Biệt danh giải đấu"), page.get_by_role("button", name="Lưu nhân vật")
    nick.fill("a b")
    expect(page.get_by_text("3/20")).to_be_visible()
    save.click()
    expect(page.get_by_text("Dùng 3 – 20 ký tự gồm chữ, số hoặc dấu gạch dưới.")).to_be_visible()
    expect(nick).to_be_focused()
    nick.fill("Lua_mua")
    expect(page.locator("[data-stage-name]")).to_have_text("Lua_mua")             # bảng tên đổi ngay khi gõ
    save.click()                                                                   # đặt lần đầu: không hỏi lại
    expect(page.get_by_role("status").filter(has_text="Đã lưu biệt danh và nhân vật.")).to_be_visible()
    nick.fill("Lua_chin")
    save.click()
    dialog = page.get_by_role("dialog", name="Đổi biệt danh giải đấu?")
    expect(dialog).to_contain_text("Lua_mua")
    dialog.get_by_role("button", name="Hủy").click()
    expect(dialog).to_have_count(0)
    expect(page.get_by_text("Chưa lưu thay đổi")).to_be_visible()
    save.click()
    dialog.get_by_role("button", name="Xác nhận lưu").click()
    expect(page.get_by_role("status").filter(has_text="Đã lưu biệt danh.")).to_be_visible()


def test_san_khau_xoay_thu_phong_dong_tac(studio: Page) -> None:
    page = studio
    first = _pixels(page)
    page.locator("canvas").press("ArrowRight")
    turned = _pixels(page)
    assert turned != first
    page.get_by_role("button", name="Phóng to", exact=True).click()
    expect(page.locator("[data-stage-name]")).to_have_count(0)                     # phóng to thì bảng tên không che đầu
    page.get_by_role("button", name="Nhìn thẳng").click()
    expect(page.locator("[data-stage-name]")).to_be_visible()
    wave = page.get_by_role("button", name="Vẫy tay")
    wave.click()
    expect(wave).to_have_attribute("aria-pressed", "true")
    expect(wave).to_have_attribute("aria-pressed", "false", timeout=10_000)        # diễn xong tự tắt
    page.get_by_role("button", name="Phóng to sân khấu").click()
    box = page.locator(".av-stage").bounding_box()
    assert box and box["width"] > 1000
    page.keyboard.press("Escape")
    expect(page.get_by_role("button", name="Phóng to sân khấu")).to_be_visible()


def test_khong_co_webgl_van_chon_duoc(browser, web_url, api_url, paid_state) -> None:
    ctx = _new_context(browser, web_url, api_url, storage_state=paid_state)
    ctx.add_init_script("HTMLCanvasElement.prototype.getContext = () => null;")
    page = ctx.new_page()
    page.set_viewport_size({"width": 320, "height": 720})
    page.goto(HREF)
    expect(page.get_by_text(re.compile("Trình duyệt này không hiện được 3D"))).to_be_visible(timeout=30_000)
    page.get_by_role("tabpanel").get_by_role("button", name="Búi").click()
    expect(page.get_by_role("tabpanel").get_by_role("button", name="Búi")).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")     # 320 px không tràn ngang
    _close(ctx)
