"""Thám tử Composite Man (#103): chơi trọn một ván trên bản build, bàn chơi không nhảy, Hạt Mầm cộng vào ví đúng luật, hết giờ."""
from __future__ import annotations

import json
import re
import subprocess

import pytest
from playwright.sync_api import Page, expect

from conftest import ROOT, _new_context

URL = "/tro-choi/tham-tu-composite-man"
NEXT = re.compile("^(Tìm |Vụ tiếp theo|Xem tổng kết)")


def _run(rand: float) -> list[list[int]]:
    """Vị trí đáp án (0, 1, 2) từng vụ, từng bước khi Math.random luôn trả `rand`, đọc từ chính module luật."""
    js = (f"import('./lib/games/compositeCases.ts').then(m => console.log(JSON.stringify(m.pickRun(() => {rand})"
          ".map(x => m.makeCase(x.id, x.seed).steps.map(s => s.at.indexOf(s.truth))))))")
    out = subprocess.run(["node", "-e", js], cwd=ROOT / "web", capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(out.stdout)


def _start(page: Page, rand: float) -> None:
    page.goto(URL)
    start = page.get_by_role("button", name="Lần theo dấu")
    expect(start).to_be_visible()
    # Ván chọn ngẫu nhiên đúng lúc bấm: cố định trong khoảnh khắc đó để biết trước đáp án
    page.evaluate("r => { window.__random = Math.random; Math.random = () => r; }", rand)
    start.click()
    expect(page.get_by_role("group", name="Ba lựa chọn")).to_be_attached()
    page.evaluate("() => { Math.random = window.__random; }")


def _ready(page: Page) -> None:
    """Chờ nến chạy xong, ba lựa chọn mở khóa."""
    expect(page.get_by_role("group", name="Ba lựa chọn").get_by_role("button").first).to_be_enabled(timeout=20_000)


@pytest.mark.parametrize("size,motion,rand", [((1366, 900), "reduce", 0.42), ((390, 844), "no-preference", 0.7)], ids=["may-tinh", "dien-thoai"])
def test_choi_tron_mot_van(browser, web_url, api_url, free_state, size, motion, rand):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state, reduced_motion=motion)
    page = ctx.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    answers = _run(rand)
    board = page.get_by_role("region", name="Bàn điều tra")
    heights: set[int] = set()
    try:
        _start(page, rand)
        for i, case in enumerate(answers):
            for s, right in enumerate(case):
                _ready(page)
                heights.add(round(board.bounding_box()["height"]))
                verdict = board.get_by_role("status")
                if (i, s) == (1, 0):
                    # Vụ 2 chọn sai SC bằng cách chạm nến trên biểu đồ, vẫn đi tiếp
                    page.locator(f"[data-suspect='{(right + 1) % 3 + 1}'] text").click()
                    expect(verdict).to_contain_text(f"Lỡ dấu, SC là nến {right + 1}")
                elif i % 2:
                    page.get_by_role("group", name="Ba lựa chọn").get_by_role("button").nth(right).click()
                    expect(verdict).to_contain_text("Đúng, ")
                else:
                    page.keyboard.press(str(right + 1))
                    expect(verdict).to_contain_text("Đúng, ")
                heights.add(round(board.bounding_box()["height"]))
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "tràn ngang"
                expect(board.get_by_role("button", name=NEXT)).to_be_focused()
                page.keyboard.press("Enter")
        assert len(heights) == 1, f"bàn chơi đổi chiều cao: {heights}"

        # 19 dấu đúng: bốn vụ đủ 10, vụ hai được 6
        expect(page.get_by_role("heading", level=1)).to_have_text("Cái bóng của Composite Man")
        expect(page.get_by_role("heading", level=1)).to_be_focused()
        expect(page.get_by_text("Tìm đúng 19 trên 20 dấu, trọn vẹn 4 vụ.")).to_be_visible()
        expect(page.get_by_text("Đã cộng +46 vào ví")).to_be_visible()
        # Mở sẵn vụ còn lỡ dấu
        expect(page.get_by_role("group", name="Chọn vụ").get_by_role("button", pressed=True)).to_contain_text("Vụ 2")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "tràn ngang"

        page.get_by_role("link", name="Về Sảnh Gieo Hạt").click()
        expect(page).to_have_url(re.compile("/tro-choi$"))
        card = page.get_by_role("list", name="Luyện nhanh").get_by_role("listitem").filter(has_text="Thám tử Composite Man")
        expect(card).to_contain_text("46 Hạt Mầm", timeout=30_000)   # Sảnh dựng cảnh 3D bằng phần mềm khi test
        assert errors == []
    finally:
        ctx.close()


def test_phong_rong_hon_ban_choi_khong_nhay(browser, web_url, api_url, free_state):
    """Cùng phông nhưng Linux, điện thoại vẽ chữ rộng hơn Windows chút ít: câu gợi ý dài xuống dòng mà bàn chơi vẫn một chiều cao."""
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state, reduced_motion="reduce")
    page = ctx.new_page()
    page.set_viewport_size({"width": 390, "height": 844})
    board = page.get_by_role("region", name="Bàn điều tra")
    heights: set[int] = set()
    try:
        _start(page, 0.7)
        page.add_style_tag(content="section[aria-label='Bàn điều tra'] * { letter-spacing: 0.1px }")
        for _ in range(4):
            _ready(page)
            heights.add(round(board.bounding_box()["height"]))
            page.keyboard.press("1")
            expect(board.get_by_role("button", name=NEXT)).to_be_focused()
            heights.add(round(board.bounding_box()["height"]))
            page.keyboard.press("Enter")
        assert len(heights) == 1, f"bàn chơi đổi chiều cao: {heights}"
    finally:
        ctx.close()


def test_het_gio(browser, web_url, api_url, free_state):
    """Hết giờ: các bước chưa tìm tính lỡ, hiện đáp án; đọc lời giải hay mở hộp Góp ý thì đồng hồ đứng lại."""
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state, reduced_motion="reduce")
    page = ctx.new_page()
    page.clock.install()
    answers = _run(0.42)
    try:
        _start(page, 0.42)
        _ready(page)
        page.keyboard.press(str(answers[0][0] + 1))
        go = page.get_by_role("button", name="Tìm AR")
        expect(go).to_be_visible()
        before = page.get_by_role("timer").get_attribute("aria-label")
        page.clock.run_for(60_000)
        expect(page.get_by_role("timer")).to_have_attribute("aria-label", before)
        go.click()
        _ready(page)
        # Mở hộp Góp ý: đồng hồ đứng, phím 1 trong hộp không chọn nến
        page.get_by_role("button", name="Góp ý & Hỏi đáp").click()
        box = page.get_by_role("dialog")
        expect(box).to_be_visible()
        paused = page.get_by_role("timer").get_attribute("aria-label")
        page.clock.run_for(60_000)
        box.get_by_role("button").first.focus()
        page.keyboard.press("1")
        expect(page.get_by_role("timer")).to_have_attribute("aria-label", paused)
        expect(page.get_by_role("heading", name="Nến nào là AR?")).to_be_visible()
        page.keyboard.press("Escape")
        expect(box).to_have_count(0)
        page.clock.run_for(46_000)
        expect(page.get_by_role("status").filter(has_text="Hết giờ")).to_contain_text("đúng 1 trên 4 dấu")
        page.get_by_role("button", name="Vụ tiếp theo").click()
        _ready(page)
        expect(page.get_by_role("timer")).to_have_attribute("aria-label", "Còn 45 giây")
    finally:
        ctx.close()
