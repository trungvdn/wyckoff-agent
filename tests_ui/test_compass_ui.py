"""La Bàn Dòng Tiền (#103): chơi trọn bốn pha trên la bàn ở bản build, chơi tiếp ván dở, thưởng vào ví, lỗi mạng thì chốt lại được.

Đặt `WYCKOFF_UI_SHOTS=<thư mục>` thì chụp ảnh từng màn vào đó để xem bằng mắt.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from playwright.sync_api import Page, expect

from conftest import _new_context

GAME = "/tro-choi/la-ban-dong-tien"
PHASES = ["Phục hồi", "Tăng trưởng", "Tạo đỉnh", "Suy thoái"]
GROUPS = ["fin_sec", "real_estate", "materials", "retail", "defensive", "cash_gold"]
SHOTS = os.environ.get("WYCKOFF_UI_SHOTS", "")
SIZES = pytest.mark.parametrize("size,scheme,label", [((1440, 900), "dark", "desktop"), ((1280, 720), "light", "laptop-sang"),
                                                      ((390, 844), "dark", "mobile"), ((390, 844), "light", "mobile-sang"), ((820, 1180), "light", "tablet")],
                                ids=["may-tinh-toi", "laptop-sang", "dien-thoai-toi", "dien-thoai-sang", "may-tinh-bang"])


def _no_overflow(page: Page) -> None:
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0


def _shot(page: Page, state: str, label: str, full: bool = False) -> None:
    if SHOTS:
        page.wait_for_timeout(700)              # hiệu ứng vào màn, xu rơi, người đi bộ đứng yên
        page.screenshot(path=str(Path(SHOTS) / f"la-ban-dong-tien-{state}-{label}.png"), full_page=full)


def _board_ok(page: Page) -> None:
    """Mặt la bàn hiện đủ cỡ; đĩa và hàng nút của các nhóm không đè lên nhau."""
    face, hits = page.evaluate("""() => {
      const board = document.querySelector('section[aria-label="Mặt la bàn"]'), box = (e) => e.getBoundingClientRect();
      const face = box(board.querySelectorAll(':scope > svg')[1]).width;
      const groups = [...board.querySelectorAll(':scope > div')].map((g) => [...g.children].map(box));
      const cross = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const hits = [];
      groups.forEach((g, i) => groups.slice(i + 1).forEach((h, k) => { if (g.some((a) => h.some((b) => cross(a, b)))) hits.push([i + 1, i + k + 2]); }));
      return [face, hits];
    }""")
    assert face > 130, face
    assert not hits, hits


def _open(page: Page) -> None:
    """Vào ván mới, có ván dở thì bỏ (nút hỏi lại một lần)."""
    page.goto(GAME)
    expect(page.get_by_role("heading", name="La Bàn Dòng Tiền")).to_be_visible()
    fresh, again = page.get_by_role("button", name="Xoay la bàn", exact=True), page.get_by_role("button", name="Ván mới")
    expect(fresh.or_(again)).to_be_enabled()
    if again.count():
        again.click()
        page.get_by_role("button", name="Bỏ ván dở, chơi ván mới").click()
    else:
        fresh.click()
    expect(page.get_by_role("button", name="Còn 10 xu chưa đặt")).to_be_visible()


@SIZES
def test_choi_tron_mot_van(browser, web_url, api_url, free_state, size, scheme, label):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    ctx.add_cookies([{"name": "wyckoff_theme", "value": scheme, "url": web_url}])
    page = ctx.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    last: dict = {}

    def keep(r):
        if "/api/games/compass/" in r.url and r.request.method == "POST" and r.ok:
            last.update(r.json())

    page.on("response", keep)
    try:
        page.goto(GAME)
        expect(page.locator("html")).to_have_attribute("data-theme", scheme)
        expect(page.get_by_text("ván có thưởng").first).to_be_visible()
        _no_overflow(page)
        _shot(page, "briefing", label)
        _open(page)
        _no_overflow(page)
        lock = page.get_by_role("button", name="Chốt", exact=True)

        # Pha 1: chạm đĩa và nút +/−, tối đa 5 xu một nhóm; chưa đủ 10 xu thì chưa chốt được
        _board_ok(page)
        disc = page.get_by_role("button", name="Đặt thêm một xu vào Chứng khoán và ngân hàng")
        disc.scroll_into_view_if_needed()
        at, y = disc.bounding_box(), page.evaluate("scrollY")
        for _ in range(6):
            page.mouse.click(at["x"] + at["width"] / 2, at["y"] + at["height"] / 2)
        assert page.evaluate("scrollY") == y                  # đặt xu không làm trang tự cuộn
        expect(page.get_by_role("button", name="Còn 5 xu chưa đặt")).to_be_disabled()
        page.get_by_role("button", name="Lấy lại một xu từ Chứng khoán", exact=True).click()
        for _ in range(4):
            page.get_by_role("button", name="Thêm một xu vào Nhà đất", exact=True).click()
        page.get_by_role("button", name="Thêm một xu vào Tiền và vàng", exact=True).click()
        expect(page.get_by_role("button", name="Còn 1 xu chưa đặt")).to_be_visible()
        if SHOTS and size[0] >= 860:
            page.evaluate("scrollTo(0, 0)")
        _shot(page, "arena", label)
        page.get_by_role("button", name="Thêm một xu vào Bán lẻ", exact=True).click()
        lock.click()

        for i, name in enumerate(PHASES):
            nxt = page.get_by_role("button", name="Xem tổng kết" if i == 3 else f"Sang {PHASES[i + 1]}")
            expect(nxt).to_be_visible(timeout=10_000)
            row = last["history"][i]
            expect(page.get_by_role("heading", name=f"{row['score']} điểm pha {name}")).to_be_visible()
            expect(page.locator("li[aria-current=step]")).to_contain_text(name)
            _no_overflow(page)
            if i == 0:
                page.wait_for_timeout(600)                    # cuộn êm tới la bàn
                _board_ok(page)
                assert nxt.evaluate("(e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }")
                _shot(page, "ket-qua-pha", label, full=size[0] < 860)
            nxt.click()
            if i == 0:
                # Tải lại trang: chơi tiếp đúng pha đang dở, xu nằm nguyên chỗ cũ
                expect(page.get_by_role("heading", name=PHASES[1])).to_be_attached()
                page.reload()
                page.get_by_role("button", name=f"Chơi tiếp pha {PHASES[1]}").click()
                expect(page.get_by_text("Đủ", exact=True)).to_be_visible()
            if i < 3:
                expect(page.locator("li[aria-current=step]")).to_contain_text(PHASES[i + 1])
                # Các pha sau dùng bàn phím: Shift+số lấy lại, số để đặt, Enter để chốt
                page.get_by_role("button", name="Thu hết xu").click()
                page.locator("body").click(position={"x": 2, "y": 2})
                a, b = (GROUPS.index(g) + 1 for g in last["news"]["usual"])
                for key in [str(a)] * 5 + [str(b)] * 5 + [f"Shift+Digit{b}", str(b)]:
                    page.keyboard.press(key)
                expect(lock).to_be_enabled()
                page.keyboard.press("Enter")

        f = last["finished"]
        expect(page.get_by_role("heading", name=f["title"])).to_be_visible()
        assert abs(f["score"] * 4 - sum(r["score"] for r in last["history"])) <= 2      # điểm ván là trung bình bốn pha
        expect(page.get_by_text(f"+{f['seeds']}", exact=True).first).to_be_visible()
        _no_overflow(page)
        _shot(page, "debriefing", label)
        if size[0] < 860:
            _shot(page, "debriefing-ca-trang", label, full=True)

        page.get_by_role("link", name="Về Sảnh Gieo Hạt").last.click()
        page.wait_for_url("**/tro-choi")
        card = page.get_by_role("list", name="Thử thách có Giọt Sương").get_by_role("listitem").filter(has_text="La Bàn Dòng Tiền")
        expect(card.get_by_text("Chơi ngay")).to_be_visible()
        if SHOTS:
            card.scroll_into_view_if_needed()
            _shot(page, "sanh", label)
            for tab in ("bang-xep-hang", "doi-qua"):
                page.goto(f"/tro-choi?muc={tab}")
                spot = page.get_by_role("heading", name="La Bàn Dòng Tiền") if tab == "doi-qua" else page.get_by_text("La Bàn Dòng Tiền").locator("visible=true").first
                spot.scroll_into_view_if_needed()
                _shot(page, tab, label)
        assert not errors, json.dumps(errors, ensure_ascii=False)
    finally:
        ctx.close()


def test_loi_mang_thi_chot_lai_duoc(browser, web_url, api_url, free_state):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    page = ctx.new_page()
    try:
        _open(page)
        for key in "1111122222":
            page.keyboard.press(key)
        page.route("**/api/games/compass/*/place", lambda r: r.abort())
        lock = page.get_by_role("button", name="Chốt", exact=True)
        lock.click()
        expect(page.get_by_text("Bấm Chốt để thử lại.")).to_be_visible()
        page.unroute("**/api/games/compass/*/place")
        lock.click()
        expect(page.get_by_role("button", name="Sang Tăng trưởng")).to_be_visible(timeout=10_000)
    finally:
        ctx.close()


def test_pha_da_chot_o_tab_khac(browser, web_url, api_url, free_state):
    """Hai tab cùng ván: tab cũ chốt lại pha đã chốt thì được đưa sang pha đang dở, có câu báo."""
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    old, new = ctx.new_page(), ctx.new_page()
    try:
        _open(old)
        new.goto(GAME)
        new.get_by_role("button", name="Chơi tiếp pha Phục hồi").click()
        for page in (new, old):
            expect(page.get_by_role("button", name="Còn 10 xu chưa đặt")).to_be_visible()
            for key in "1111122222":
                page.keyboard.press(key)
            page.keyboard.press("Enter")
            if page is new:
                expect(new.get_by_role("button", name="Sang Tăng trưởng")).to_be_visible(timeout=10_000)
        expect(old.get_by_role("alert").filter(has_text="ván đã được tải lại")).to_be_visible()
        expect(old.locator("li[aria-current=step]")).to_contain_text("Tăng trưởng")
    finally:
        ctx.close()


def test_sanh_loi_thi_thu_lai(browser, web_url, api_url, free_state):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    page = ctx.new_page()
    try:
        page.route("**/api/games/compass", lambda r: r.fulfill(status=500, json={"detail": "Máy chủ đang bận"}))
        page.goto(GAME)
        expect(page.get_by_role("alert").filter(has_text="Thử lại")).to_be_visible()
        page.unroute("**/api/games/compass")
        page.get_by_role("button", name="Thử lại").click()
        expect(page.get_by_text("ván có thưởng").first).to_be_visible()
    finally:
        ctx.close()
