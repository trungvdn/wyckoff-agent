"""Nút Hỗ trợ và góp ý (#99, docs/feedback.md): robot Pip bằng SVG inline, không khung tròn, đúng cỡ và vị trí, có chuyển động;
mở, đóng, ẩn hộp như cũ. Cáo Mầm không còn trong nút và hộp góp ý."""
from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect

ANIM = "(s) => getComputedStyle(document.querySelector('.support-fab .pip ' + s)).animationName"


@pytest.mark.parametrize("width,height,size,gap", [(1440, 900, 96, 24), (390, 844, 72, 16)])
def test_pip_dung_co_vi_tri_va_mo_hop(page: Page, width: int, height: int, size: int, gap: int) -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto("/thi-truong")
    fab = page.get_by_role("button", name="Góp ý & Hỏi đáp")
    pip = fab.locator("svg.pip")
    expect(pip).to_be_visible()
    expect(page.locator(".support-fab img")).to_have_count(0)
    box = fab.bounding_box()
    assert box and (box["width"], box["height"]) == (size, size)
    # đọc right, bottom thay vì tính từ bề rộng cửa sổ: trang chừa sẵn cột thanh cuộn (scrollbar-gutter)
    expect(page.locator(".support-fab")).to_have_css("right", f"{gap}px")
    expect(page.locator(".support-fab")).to_have_css("bottom", f"{gap}px")
    style = fab.evaluate("el => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderTopWidth, s.boxShadow] }")
    assert style[:2] == ["rgba(0, 0, 0, 0)", "0px"], style

    fab.click()
    dialog = page.get_by_role("dialog", name="Paper2Pro Lắng Nghe")
    expect(dialog).to_be_visible()
    d = dialog.bounding_box()
    assert d and d["y"] >= 0 and d["x"] >= 0 and d["y"] + d["height"] <= box["y"], "hộp không đè lên Pip"
    expect(pip).to_have_class("pip pip-hi size-full")
    # id của gradient ở hai hình Pip không trùng nhau
    ids = page.eval_on_selector_all(".pip [id]", "els => els.map(e => e.id)")
    assert len(ids) == 10 and len(set(ids)) == 10
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    expect(fab).to_be_focused()
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0


def test_pip_chuyen_dong_va_phan_ung_khi_re_chuot(page: Page) -> None:
    page.goto("/thi-truong")
    expect(page.locator(".support-fab .pip")).to_be_visible()
    page.mouse.move(5, 5)
    names = {s: page.evaluate(ANIM, s) for s in (".pip-float", ".pip-eyes", ".pip-head", ".pip-arm")}
    assert names == {".pip-float": "pip-bob", ".pip-eyes": "pip-blink", ".pip-head": "pip-tilt", ".pip-arm": "pip-hello"}
    page.locator(".support-fab .pip").hover()
    assert page.evaluate(ANIM, ".pip-arm") == "pip-wave"
    expect(page.locator(".support-fab .pip-happy")).to_have_css("opacity", "1")
    page.emulate_media(reduced_motion="reduce")
    assert page.evaluate(ANIM, ".pip-float") == "none" and page.evaluate(ANIM, ".pip-arm") == "none"


def test_an_nut_van_giu_sau_khi_tai_lai(page: Page) -> None:
    page.goto("/thi-truong")
    page.locator(".support-fab .pip").hover()
    page.get_by_role("button", name="Ẩn nút Paper2Pro Lắng Nghe").click()
    expect(page.locator(".support-fab")).to_be_hidden()
    page.reload()
    expect(page.locator(".support-fab")).to_be_hidden()


def test_pip_khong_che_link_chan_trang_dien_thoai(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto("/thi-truong")
    left = page.get_by_role("button", name="Góp ý & Hỏi đáp").bounding_box()
    assert left
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    for link in page.get_by_role("navigation", name="Văn bản pháp lý").get_by_role("link").all():
        b = link.bounding_box()
        assert b and b["x"] + b["width"] <= left["x"], b
