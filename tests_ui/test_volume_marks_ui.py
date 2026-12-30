"""Ký hiệu trên cột khối lượng ở trang Phương pháp Wyckoff (docs/handoff-dashboard.md#ký-hiệu-khối-lượng): trỏ, chạm, bàn phím mở ô giải thích
khớp API, ô nằm trọn trong biểu đồ, tắt lớp Khối lượng hoặc đang vẽ thì không mở."""
from __future__ import annotations

import pytest
from playwright.sync_api import Page, expect


def _open(page: Page, width: int = 1440, height: int = 900) -> dict:
    page.set_viewport_size({"width": width, "height": height})
    page.goto("/co-phieu/DEMO")
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    page.wait_for_timeout(400)
    d = page.evaluate("async () => { const d = await (await fetch('/api/analysis/DEMO')).json(); return { v: d.volume_marks, n: d.bars.length }; }")
    assert d["v"]["marks"]
    return d


def _tip(page: Page):
    return page.locator("[data-chart-box] ~ [role=status]")


def _inside(page: Page) -> None:
    t, c = _tip(page).bounding_box(), page.locator("[data-chart-box]").bounding_box()
    assert t and c and t["x"] >= c["x"] - 1 and t["x"] + t["width"] <= c["x"] + c["width"] + 1, (t, c)
    assert t["y"] >= c["y"] - 1 and t["y"] + t["height"] <= c["y"] + c["height"] + 1, (t, c)


def _volume_y(page: Page) -> float:
    """Sát đáy pane khối lượng, chỗ mọi cột đều có."""
    return page.evaluate("() => { const r = [...document.querySelectorAll('[data-chart-box] table tr')].filter((x) => x.getBoundingClientRect().height > 5); return r[1].getBoundingClientRect().bottom - 4; }")


def _find(page: Page) -> tuple[float, float]:
    """Rê ngang pane khối lượng tới khi ô giải thích mở."""
    box, y = page.locator("[data-chart-box]").bounding_box(), _volume_y(page)
    assert box
    for x in range(int(box["x"]) + 4, int(box["x"] + box["width"]) - 64, 2):
        page.mouse.move(x, y)
        page.wait_for_timeout(10)
        if _tip(page).count():
            return x, y
    raise AssertionError("Không ký hiệu nào mở ô giải thích")


def test_re_chuot_mo_o_giai_thich_khop_api(page: Page) -> None:
    v = _open(page)["v"]
    x, y = _find(page)
    text = _tip(page).inner_text()
    mark = next(m for m in v["marks"] if m["facts"] in text)
    kind = v["kinds"][mark["kind"]]
    # Cột trỏ vào và phiên trong ô là một: không lấn sang cột bên cạnh
    day = text.split(" · KL")[0].splitlines()[-1]
    expect(page.locator("[data-chart-box]").locator("xpath=../..").get_by_text(day).first).to_be_visible()
    assert kind["name"] in text and kind["text"] in text and v["note"] in text
    _inside(page)
    page.mouse.move(x, y - 400)
    expect(_tip(page)).to_have_count(0)


def test_dang_ve_hoac_tat_khoi_luong_thi_khong_mo(page: Page) -> None:
    _open(page)
    x, y = _find(page)
    page.mouse.move(x, y - 400)
    page.get_by_role("button", name="Khối lượng", exact=True).click()
    page.mouse.move(x, y)
    page.wait_for_timeout(150)
    expect(_tip(page)).to_have_count(0)
    page.get_by_role("button", name="Khối lượng", exact=True).click()
    page.mouse.move(x, y - 1)
    expect(_tip(page)).to_have_count(1)
    page.get_by_role("button", name="Đường xu hướng").first.click()
    page.mouse.move(x, y)
    page.wait_for_timeout(150)
    expect(_tip(page)).to_have_count(0)


@pytest.mark.parametrize("size", [(1366, 768), (390, 844), (844, 390)])
def test_ban_phim_mo_du_ky_hieu_va_o_nam_tron(page: Page, size: tuple[int, int]) -> None:
    d = _open(page, *size)
    page.locator("[data-chart-box]").focus()
    page.keyboard.press("End")
    at = d["n"] - 1
    for m in reversed(d["v"]["marks"]):
        for _ in range(at - m["i"]):
            page.keyboard.press("ArrowLeft")
        at = m["i"]
        page.wait_for_timeout(150)
        # Nến có cả sự kiện thì ô của sự kiện ghi kèm tên ký hiệu
        expect(_tip(page)).to_contain_text(d["v"]["kinds"][m["kind"]]["name"])
        _inside(page)


def test_cham_tren_dien_thoai(page: Page) -> None:
    _open(page, 390, 844)
    x, y = _find(page)
    page.mouse.move(x, y - 300)
    expect(_tip(page)).to_have_count(0)
    page.mouse.click(x, y)
    expect(_tip(page)).to_have_count(1)
    _inside(page)
