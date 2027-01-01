"""Nút Viết chữ trên biểu đồ Phương pháp Wyckoff (#106, docs/handoff-dashboard.md#công-cụ-vẽ): gõ tại chỗ, kéo, đổi kiểu, sửa, xóa, bàn phím, điện thoại."""
from __future__ import annotations

import pytest
from playwright.sync_api import Browser, Page, expect

from tests_ui.test_chart_drawings_ui import _clean, _open, _post, _saved, _until, _wait  # noqa: F401  _clean là fixture tự chạy


def _start(page: Page, x: float = 0.4, y: float = 0.35) -> None:
    page.get_by_role("button", name="Viết chữ", exact=True).click()
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    page.mouse.click(box["x"] + box["width"] * x, box["y"] + box["height"] * y)


def _write(page: Page, text: str, **at: float) -> dict:
    _start(page, **at)
    page.get_by_label("Nội dung chữ trên biểu đồ").fill(text)
    page.keyboard.press("Enter")
    return _until(page, lambda v: [x for x in v if x.get("text") == text])[-1]


def _chu(page: Page, text: str):
    return page.get_by_role("button", name=f"Chữ bạn viết: {text}")


def test_go_keo_va_nho_cho(page: Page) -> None:
    _open(page)
    first = _write(page, "Spring?")
    chu, tools = _chu(page, "Spring?"), page.get_by_role("group", name="Chữ đang chọn").first
    expect(chu).to_be_focused()                                                  # viết xong là chọn luôn để chỉnh tiếp
    expect(tools).to_be_visible()
    box = chu.bounding_box()
    page.mouse.move(box["x"] + 10, box["y"] + 8)
    page.mouse.down()
    page.mouse.move(box["x"] + 130, box["y"] + 68, steps=6)
    page.mouse.up()
    moved = _until(page, lambda v: v[0]["a"]["price"] < first["a"]["price"])[0]
    assert moved["id"] == first["id"] and moved["a"]["t"] > first["a"]["t"] and moved["a"]["ref"]
    after = chu.bounding_box()
    assert abs(after["x"] - box["x"] - 120) < 2 and abs(after["y"] - box["y"] - 60) < 2
    page.evaluate("() => localStorage.clear()")
    _open(page)
    again = chu.bounding_box()
    assert abs(again["x"] - after["x"]) < 2 and abs(again["y"] - after["y"]) < 2
    # Lăn chuột trên chữ vẫn phóng biểu đồ bên dưới
    page.mouse.move(again["x"] + 10, again["y"] + 8)
    page.mouse.wheel(0, 300)
    expect(page.get_by_role("button", name="Về khung nhìn ban đầu")).to_be_visible()   # chỉ hiện khi khung nhìn đã đổi
    page.get_by_role("button", name="Về khung nhìn ban đầu").click()
    page.wait_for_timeout(300)
    # Kéo biểu đồ thì chữ đi theo nến
    chart = page.locator("[data-chart-box]").bounding_box()
    page.mouse.move(chart["x"] + 200, chart["y"] + 300)
    page.mouse.down()
    page.mouse.move(chart["x"] + 280, chart["y"] + 300, steps=5)
    page.mouse.up()
    page.wait_for_timeout(300)
    assert 20 < chu.bounding_box()["x"] - again["x"] <= 84                       # DEMO ít nến nên kéo chưa hết 80px đã chạm mép


def test_doi_kieu_sua_xoa(page: Page) -> None:
    _open(page)
    _write(page, "Vùng cung")
    chu, tools = _chu(page, "Vùng cung"), page.get_by_role("group", name="Chữ đang chọn").first
    before = chu.bounding_box()["height"]
    tools.get_by_role("button", name="Cỡ chữ vừa").click()
    _until(page, lambda v: v[0].get("size") == "l")
    assert chu.bounding_box()["height"] > before
    tools.get_by_role("button", name="Màu chữ").click()
    tools.get_by_role("button", name="Màu đỏ").click()
    tools.get_by_role("button", name="Khung nền của chữ").click()
    _until(page, lambda v: v[0].get("color") == "red" and v[0].get("box") is True)
    second = _write(page, "chữ sau", x=0.6, y=0.5)                               # chữ sau theo kiểu chữ trước
    assert (second["size"], second["color"], second["box"]) == ("l", "red", True)
    chu.dblclick()
    field = page.get_by_label("Nội dung chữ trên biểu đồ")
    expect(field).to_have_value("Vùng cung")
    field.fill("Dòng một")
    field.press("End")
    field.press("Shift+Enter")
    field.type("dòng hai")
    page.locator("[data-chart-box]").click(position={"x": 30, "y": 300})           # bấm ra ngoài là lưu
    assert _until(page, lambda v: "\n" in v[0]["text"])[0]["text"] == "Dòng một\ndòng hai"
    edge = _write(page, "chữ dài đặt sát mép phải của biểu đồ", x=0.88, y=0.2)
    chart, long = page.locator("[data-chart-box]").bounding_box(), _chu(page, edge["text"]).bounding_box()
    assert long["x"] + long["width"] < chart["x"] + chart["width"] - 40           # lùi vào, không chui dưới trục giá
    page.keyboard.press("Delete")
    _wait(page, 2)
    _chu(page, "Dòng một").click()
    tools.get_by_role("button", name="Xóa chữ").click()
    _wait(page, 1)
    page.get_by_role("button", name="Hoàn tác nét vẽ").click()
    _wait(page, 0)


def test_esc_bo_va_ban_phim(page: Page) -> None:
    _open(page)
    _start(page)
    field = page.get_by_label("Nội dung chữ trên biểu đồ")
    field.fill("bỏ đi")
    field.press("Escape")
    expect(field).to_have_count(0)
    _start(page)
    page.keyboard.press("Enter")                                                 # không gõ gì thì không để lại chữ trống
    expect(field).to_have_count(0)
    assert _saved(page) == []
    first = _write(page, "bàn phím")
    for _ in range(3):
        page.keyboard.press("Shift+ArrowUp")
    _until(page, lambda v: v[0]["a"]["price"] > first["a"]["price"])
    page.keyboard.press("Enter")
    expect(field).to_be_focused()
    field.press("Escape")
    expect(_chu(page, "bàn phím")).to_be_focused()
    page.keyboard.press("Delete")
    _wait(page, 0)
    expect(page.locator("[data-chart-box]")).to_be_focused()


@pytest.mark.parametrize("size", [(390, 844), (844, 390)])
def test_dien_thoai_cham_go_keo(page: Page, browser: Browser, web_url: str, api_url: str, size: tuple[int, int]) -> None:
    ctx = browser.new_context(base_url=web_url, storage_state=page.context.storage_state(), viewport={"width": size[0], "height": size[1]}, has_touch=True, is_mobile=True)
    ctx.route(f"{web_url}/api/**", lambda route: route.continue_(url=api_url + route.request.url[len(web_url):]))
    try:
        m = ctx.new_page()
        _open(m)
        if m.get_by_role("button", name="Mở thanh vẽ").count():                   # màn ngang mở sẵn thanh vẽ
            m.get_by_role("button", name="Mở thanh vẽ").tap()
        m.get_by_role("button", name="Viết chữ", exact=True).tap()
        m.locator("[data-chart-box]").scroll_into_view_if_needed()
        box = m.locator("[data-chart-box]").bounding_box()
        m.touchscreen.tap(box["x"] + box["width"] * 0.3, box["y"] + 70)
        field = m.get_by_label("Nội dung chữ trên biểu đồ")
        m.wait_for_timeout(600)
        expect(field).to_be_focused()
        field.fill("vol cạn")
        field.press("Enter")
        first = _wait(m, 1)[0]
        tools = m.locator("[data-text-tools]:visible").get_by_role("button", name="Xóa chữ")
        expect(tools).to_have_count(1)
        chu = _chu(m, "vol cạn").bounding_box()
        cdp, x, y = ctx.new_cdp_session(m), chu["x"] + 15, chu["y"] + 10
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for k in range(1, 7):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + 10 * k, "y": y + 4 * k}]})
            m.wait_for_timeout(16)
        m.wait_for_timeout(120)                                                  # ngón tay dừng rồi mới nhấc; nhấc ngay thì Chromium coi là vuốt ném và bỏ cú chạm sau
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        _until(m, lambda v: v[0]["a"]["t"] > first["a"]["t"] and v[0]["a"]["price"] < first["a"]["price"])
        assert m.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
        tools.tap()
        _wait(m, 0)
    finally:
        ctx.close()
