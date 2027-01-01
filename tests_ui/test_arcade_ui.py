"""Sảnh Gieo Hạt (#103): ruộng bậc thang 3D theo số Hạt Mầm thật, tưới, nhận thưởng, lọc trò, máy không có WebGL."""
from __future__ import annotations

import json
import os
import re
from contextlib import contextmanager
from pathlib import Path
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
def _lobby(browser, web_url, api_url, state, size=(1440, 900), scheme="dark", edit=None, motion="reduce", init=None) -> Iterator[Page]:
    """Mở Sảnh; `edit` sửa dữ liệu `/api/games/lobby` trước khi trang nhận, `init` là script chạy trước trang. Lỗi JavaScript làm hỏng test."""
    ctx = _new_context(browser, web_url, api_url, storage_state=state, reduced_motion=motion)
    if init:
        ctx.add_init_script(init)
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
        expect(big.get_by_role("listitem")).to_have_count(4)
        expect(small.get_by_role("listitem")).to_have_count(7)
        page.get_by_role("button", name="4–5 phút").click()
        expect(big).to_have_count(0)
        expect(small.get_by_role("link")).to_have_text(["Thám Tử Báo Cáo Tài Chính", "Cân Định Giá: Đắt Hay Rẻ?", "Thống Đốc Ngân Hàng", "Tín Hiệu Vĩ Mô", "Thám tử Composite Man"])
        # Đổi tab rồi quay lại: cảnh vẫn còn, không dựng lại
        page.get_by_role("tab", name="Đổi quà").click()
        expect(page).to_have_url(re.compile("muc=doi-qua"))
        _no_overflow(page)
        page.get_by_role("tab", name="Sảnh chơi").click()
        expect(_field(page)).to_be_visible()


def _contrast(a: str, b: str) -> float:
    """Tỷ lệ tương phản WCAG của hai màu rgb(...) mà trình duyệt trả về."""
    def light(c):
        v = [int(x) / 255 for x in re.findall(r"\d+", c)[:3]]
        return sum(k * (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for k, x in zip((0.2126, 0.7152, 0.0722), v))
    hi, lo = sorted((light(a), light(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


@pytest.mark.parametrize("size,scheme,row", [((1440, 900), "dark", 4), ((1280, 800), "light", 4), ((768, 1024), "dark", 2), ((390, 844), "light", 1)],
                         ids=["may-tinh-toi", "laptop-sang", "may-tinh-bang", "dien-thoai"])
def test_the_tro_choi(browser, web_url, api_url, free_state, size, scheme, row):
    """Thẻ lớn cùng hàng bằng nhau từng tầng, dòng Giọt Sương một dòng có tooltip đủ điều kiện; thẻ nhỏ ba tầng, không cụt chữ."""
    def played(data):
        data["stats"]["duel"] = {"plays": 6, "best": 20, "wins": 5, "seeds": 60}
        data["stats"]["redflag"] = {"plays": 7, "best": 10, "wins": 0, "seeds": 70}
        data["stats"].pop("order", None)

    with _lobby(browser, web_url, api_url, free_state, size, scheme, edit=played) as page:
        big, small = page.get_by_role("list", name="Thử thách có Giọt Sương"), page.get_by_role("list", name="Luyện nhanh")
        order, duel = (big.get_by_role("listitem").filter(has_text=t) for t in ("Bản Lĩnh Vào Lệnh", "Đấu Trường Nến Mù"))
        expect(order.get_by_text("Chưa chơi")).to_be_visible(timeout=30_000)
        expect(duel.get_by_text("Thắng 5/6 trận")).to_be_visible()
        for text in ("3 phút", "Độ khó Vừa", "Hạt Mầm Tối đa 90"):
            expect(order).to_contain_text(text)
        # Từng tầng của các thẻ cùng hàng: mép trên thông số, dòng Giọt Sương, thanh chân; nút cùng cỡ; dòng Giọt Sương không cụt
        tiers = big.evaluate("""(ul) => [...ul.children].map((li) => { const y = (e) => Math.round(e.getBoundingClientRect().top * 2) / 2, foot = li.lastElementChild, dew = li.querySelector('.line-clamp-1'), cta = foot.lastElementChild;
          return [li.offsetHeight, y(dew.closest('div').previousElementSibling), y(dew), y(foot), cta.offsetWidth, cta.offsetHeight, dew.offsetHeight, dew.scrollWidth <= dew.clientWidth, foot.scrollWidth <= foot.clientWidth]; })""")
        assert len(tiers) == 4 and all(t[6] == 20 and t[7] and t[8] for t in tiers), tiers
        assert len({(t[4], t[5]) for t in tiers}) == 1, tiers
        # Nút là phím đặc màu của từng trò, chữ đủ tương phản 4,5:1 ở cả hai bộ màu; icon vẽ riêng, không còn icon nét của lucide
        keys = big.evaluate("(ul) => [...ul.children].map((li) => { const s = getComputedStyle(li.lastElementChild.lastElementChild); return [s.backgroundColor, s.color, s.boxShadow.includes('inset')]; })")
        assert len({k[0] for k in keys}) == 4 and all(k[2] and _contrast(k[0], k[1]) >= 4.5 for k in keys), keys
        expect(big.locator("svg.lucide")).to_have_count(0)
        for k in range(0, 4, row):
            assert len({tuple(t[:4]) for t in tiers[k:k + row]}) == 1, tiers
        # Tooltip đủ câu, đứng cạnh dòng Giọt Sương, bấm vào không rời trang; Escape đóng
        tip = order.get_by_role("button", name="Giải thích: 1–3 Giọt Sương · Đạt mốc phiên")
        tip.scroll_into_view_if_needed()
        tip.hover()
        note = page.get_by_role("tooltip")
        expect(note).to_contain_text("khi đạt một, hai hoặc cả ba phiên")
        a, b = tip.bounding_box(), note.bounding_box()
        assert b["x"] >= 0 and b["x"] + b["width"] <= size[0] and min(abs(b["y"] - a["y"] - a["height"]), abs(a["y"] - b["y"] - b["height"])) <= 10, (a, b)
        tip.click()
        expect(note).to_be_visible()
        page.keyboard.press("Escape")
        expect(note).to_have_count(0)
        assert page.url.endswith("/tro-choi")
        # Thẻ nhỏ: cao bằng nhau, tên và mô tả một dòng mà không cụt
        expect(small.get_by_role("listitem").filter(has_text="Thám Tử Báo Cáo Tài Chính")).to_contain_text("Kỷ lục 10 điểm · 7 lượt")
        expect(small.get_by_role("listitem").filter(has_text="Dự Đoán Phiên Mai")).to_contain_text(re.compile(r"(Đang mở|Đã gieo) · Chốt sau (\d+ ngày )?\d\d:\d\d:\d\d|Mở phiếu sau \d"))
        cards = small.evaluate("""(ul) => [...ul.children].map((li) => { const c = [...li.querySelectorAll('.line-clamp-1')].map((e) => e.scrollHeight <= e.clientHeight + 1), s = li.lastElementChild.children[2];
          return [li.offsetHeight, c[0], c[1], s.offsetHeight, li.querySelector('h3').textContent]; })""")
        assert len(cards) == 7 and len({(c[0], c[3]) for c in cards}) == 1 and all(c[1] and c[2] for c in cards), cards
        _no_overflow(page)


@pytest.mark.parametrize("motion", ["reduce", "no-preference"])
def test_bam_the_vao_tro(browser, web_url, api_url, free_state, motion):
    """Rê vào rồi bấm bất kỳ chỗ nào trên thẻ, kể cả nút ở chân thẻ, đều tới link của trò (trừ dòng Giọt Sương có tooltip)."""
    with _lobby(browser, web_url, api_url, free_state, motion=motion) as page:
        cards = page.locator("section[aria-labelledby=arcade-games] li")
        expect(cards).to_have_count(11, timeout=30_000)
        for k in range(11):
            card = cards.nth(k)
            card.evaluate("(li) => window.scrollTo(0, li.getBoundingClientRect().top + scrollY - 220)")
            card.hover(position={"x": 30, "y": 30})
            page.wait_for_timeout(260)      # hiệu ứng rê chạy xong
            stuck = card.evaluate("""(li) => { const r = li.getBoundingClientRect(), a = li.querySelector('h3 a'), tip = li.querySelector('button')?.closest('div').getBoundingClientRect(), bad = [];
              for (let x = r.left + 6; x < r.right - 4; x += 12) for (let y = r.top + 6; y < r.bottom - 2; y += 8) {
                if (tip && x > tip.left - 8 && x < tip.right + 8 && y > tip.top - 8 && y < tip.bottom + 8) continue;
                if (Math.min(x - r.left, r.right - x) < 14 && Math.min(y - r.top, r.bottom - y) < 14) continue;   // góc bo của link
                const e = document.elementFromPoint(x, y); if (e !== a) bad.push([e?.tagName, e?.textContent?.slice(0, 20), Math.round(x - r.left), Math.round(y - r.top)].join(' ')); }
              return [...new Set(bad)]; }""")
            assert not stuck, (card.locator("h3").inner_text(), stuck)
        big = page.get_by_role("list", name="Thử thách có Giọt Sương")
        for label in ("Ra chợ", "Tìm đối thủ", "Vào chu kỳ", "Chơi ngay"):
            cta = big.get_by_text(label, exact=True)
            href = cta.evaluate("(e) => e.closest('li').querySelector('h3 a').getAttribute('href')")
            cta.evaluate("(e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })")      # không khuất dưới thanh đầu trang
            b = cta.bounding_box()
            at = (b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
            page.mouse.move(*at)
            page.wait_for_timeout(260)
            assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).getAttribute('href')", at) == href, label
            page.mouse.click(*at)
            page.wait_for_url(f"**{href}", timeout=20_000)
            page.go_back()
            expect(big).to_be_visible(timeout=30_000)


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
        cell = section.get_by_role("listitem").first
        box = cell.bounding_box()
        section.get_by_role("button", name="Nhận thưởng").click()
        expect(cell.get_by_text("Đã nhận", exact=True)).to_be_visible()
        expect(cell).to_contain_text("+10 hạt")
        expect(cell.get_by_role("button")).to_have_count(0)      # nhãn tĩnh, không bấm nhầm
        assert cell.bounding_box() == box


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


@pytest.fixture
def gift_user(server_env, accounts):
    """Đưa tài khoản miễn phí về chưa đổi món nào, có đúng số giọt cho trước."""
    from wyckoff.db import open_database

    db = open_database(server_env["WYCKOFF_DATABASE_URL"])
    key = accounts["free"]["email"]

    def give(dew: int) -> None:
        with db.connect() as c:
            for table in ("game_dew", "game_items", "game_equips", "game_goals"):
                c.execute(f"DELETE FROM {table} WHERE user_key = ?", (key,))
            if dew:
                c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, 'duel', 'ui-test', ?, '2026-12-20T09:00:00+07:00')", (key, dew))

    yield give
    give(0)


@SIZES
def test_doi_qua(browser, web_url, api_url, free_state, gift_user, size, scheme):
    """Đặt mục tiêu, xem thử, đổi, trang bị, tháo: đi hết trên server thật."""
    gift_user(9)
    with _lobby(browser, web_url, api_url, free_state, size, scheme) as page:
        page.goto("/tro-choi?muc=doi-qua")
        panel = page.get_by_role("tabpanel", name="Đổi quà")
        expect(panel.get_by_text("9 Giọt Sương khả dụng")).to_be_attached(timeout=30_000)
        _no_overflow(page)
        # Món sắp mở chỉ để xem, không có nút
        soon = panel.locator("section[aria-labelledby=gift-soon]")
        expect(soon.get_by_role("listitem")).to_have_count(3)
        expect(soon.get_by_role("button")).to_have_count(0)
        # Chưa đủ giọt: đặt mục tiêu
        panel.get_by_role("button", name="Đặt mục tiêu: Khung Bò Tót Phố Wall").click()
        expect(panel.get_by_text("Mục tiêu:")).to_contain_text("sớm nhất là")
        # Lọc món đổi được ngay
        panel.get_by_role("button", name=re.compile("^Đổi được ngay")).click()
        ready = panel.get_by_role("button", name=re.compile("^Đổi quà:"))
        assert ready.count() >= 3
        panel.get_by_role("button", name="Đổi quà: Bộ Câu Cổ Vũ Nhà Nông").click()
        dialog = page.get_by_role("dialog", name="Bộ Câu Cổ Vũ Nhà Nông")
        expect(dialog.get_by_text("Gieo gì gặt nấy")).to_be_visible()
        dialog.get_by_role("button", name="Hiện tại").click()
        expect(dialog.get_by_text("Gieo gì gặt nấy")).to_have_count(0)
        box = dialog.bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= size[0] and box["y"] >= 0 and box["y"] + box["height"] <= size[1]
        dialog.get_by_role("button", name=re.compile(r"^Đổi \d+ giọt")).click()
        expect(dialog.get_by_text("Đã đổi xong")).to_be_visible()
        dialog.get_by_role("button", name="Trang bị ngay").click()
        bag = page.get_by_role("tabpanel", name="Túi đồ")
        row = bag.get_by_role("listitem").filter(has_text="Câu Cổ Vũ Nhà Nông")
        expect(row).to_contain_text("Đang trang bị")
        _no_overflow(page)
        row.get_by_role("button", name=re.compile("^Tháo ra")).click()
        expect(row).to_contain_text("Chưa trang bị")
        # Sổ giọt có đủ hai dòng, dòng đổi quà trừ đúng
        page.get_by_role("tab", name="Đổi quà").click()
        book = panel.locator("section[aria-labelledby=dew-book]").get_by_role("listitem")
        expect(book).to_have_count(2)
        expect(book.first).to_contain_text("Câu Cổ Vũ Nhà Nông")


@SIZES
def test_trang_tri_ruong(gl_browser, web_url, api_url, free_state, gift_user, size, scheme):
    """Xem thử món chưa có, về toàn cảnh, đổi thì bày luôn, cất rồi bày lại; tải lại trang vẫn giữ."""
    gift_user(9)
    with _lobby(gl_browser, web_url, api_url, free_state, size, scheme) as page:
        expect(_field(page)).to_have_attribute("aria-busy", "false", timeout=60_000)
        decor = page.locator("section[aria-labelledby=arcade-decor]")
        expect(decor.get_by_role("listitem")).to_have_count(12)
        _no_overflow(page)
        hero, levels = page.locator("#arcade-hero"), page.get_by_role("list", name="Năm cấp bậc")
        # Trâu 8 giọt: xem thử rồi thoát bằng Escape, không mất giọt, con trỏ về đúng nút
        see = decor.get_by_role("button", name="Xem thử: Trâu Về Đồng")
        see.click()
        expect(hero.get_by_role("heading", name="Trâu Về Đồng")).to_be_focused()
        expect(hero.get_by_text("Đang xem thử: Trâu Về Đồng")).to_be_visible()
        expect(hero.get_by_role("status").filter(has_text="Đổi xong")).to_contain_text("còn 1 giọt")
        expect(levels).to_be_hidden()
        page.keyboard.press("Escape")
        expect(levels).to_be_visible()
        expect(see).to_be_focused()
        # Đèn lồng 3 giọt: đổi xong bày luôn
        decor.get_by_role("button", name="Xem thử: Dây Đèn Lồng").click()
        hero.get_by_role("button", name="Đổi 3 giọt").click()
        expect(hero.get_by_text("Đang bày trên ruộng của bạn.")).to_be_visible()
        expect(hero.get_by_role("button", name="Tắt xem thử")).to_have_count(0)      # đã có món thì hết xem thử
        # Còn 6 giọt: trâu thiếu 2
        hero.get_by_role("button", name="Về toàn cảnh").click()
        see.click()
        expect(hero.get_by_text("còn thiếu 2")).to_be_visible()
        expect(hero.get_by_role("button", name=re.compile("^Đổi"))).to_have_count(0)
        hero.get_by_role("button", name="Tắt xem thử").click()
        expect(levels).to_be_visible()
        sw = decor.get_by_role("switch", name="Bày Dây Đèn Lồng")
        expect(sw).to_have_attribute("aria-checked", "true")
        with page.expect_response("**/api/games/items/lantern/equip"):
            sw.click()
        expect(sw).to_have_attribute("aria-checked", "false")
        page.reload()
        expect(sw).to_have_attribute("aria-checked", "false", timeout=30_000)


VILLAGE = {"Chòi Canh Ruộng": 6, "Guồng Nước Tre": 7, "Bù Nhìn Rơm": 3, "Đống Rơm Vàng": 4, "Khóm Hoa Ban Trắng": 5, "Đèn Lồng Hoa Đăng": 6, "Cối Xay Gió Tre": 8}


@pytest.mark.parametrize("size,scheme,full", [((1440, 900), "dark", 5), ((1042, 720), "light", 3), ((390, 844), "light", 1)],
                         ids=["may-tinh-toi", "khung-hep-sang", "dien-thoai"])
def test_thanh_truot_trang_tri(browser, web_url, api_url, free_state, gift_user, size, scheme, full):
    """Mười hai món trên một hàng; hai nút cuộn từng cụm và mờ đi ở hai đầu; trang không cuộn ngang."""
    gift_user(9)
    with _lobby(browser, web_url, api_url, free_state, size, scheme) as page:
        decor = page.locator("section[aria-labelledby=arcade-decor]")
        expect(decor.get_by_role("heading", level=3)).to_have_count(12, timeout=30_000)
        back, ahead = decor.get_by_role("button", name="Xem các món phía trước"), decor.get_by_role("button", name="Xem các món tiếp theo")
        seen = """() => { const u = document.getElementById('arcade-decor-row').getBoundingClientRect();
          return [...document.querySelectorAll('#arcade-decor-row > li')].map((l) => l.getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.width), r.left >= u.left - 1 && r.right <= u.right + 1]); }"""
        cards = page.evaluate(seen)
        assert len({(top, w) for top, w, _ in cards}) == 1            # một hàng, thẻ rộng bằng nhau
        # Hai nút ở hai mép hàng, ngang giữa tranh, không ra ngoài màn hình
        row, art = page.locator("#arcade-decor-row > li").first.bounding_box(), page.locator("#arcade-decor-row .game-art").first.bounding_box()
        wide = decor.bounding_box()
        for button, edge in ((back, row["x"]), (ahead, wide["x"] + wide["width"])):
            b = button.bounding_box()
            assert abs(b["x"] + b["width"] / 2 - edge) <= 11 and abs(b["y"] + b["height"] / 2 - art["y"] - art["height"] / 2) <= 1
            assert b["x"] >= 0 and b["x"] + b["width"] <= size[0]
        shown = [k for k, c in enumerate(cards) if c[2]]
        assert shown[0] == 0 and len(shown) >= full
        expect(back).to_have_attribute("aria-disabled", "true")
        expect(ahead).to_have_attribute("aria-disabled", "false")
        ahead.click()
        expect(back).to_have_attribute("aria-disabled", "false")
        assert [k for k, c in enumerate(page.evaluate(seen)) if c[2]][0] == min(3, len(shown))
        for _ in range(12):
            if ahead.get_attribute("aria-disabled") == "true":
                break
            ahead.click()
            page.wait_for_timeout(100)
        expect(ahead).to_have_attribute("aria-disabled", "true")
        assert page.evaluate(seen)[11][2]
        for title, price in VILLAGE.items():
            expect(decor.get_by_role("listitem").filter(has_text=title)).to_contain_text(f"{price} giọt")
        _no_overflow(page)


@pytest.mark.parametrize("size,scheme", [((1440, 900), "dark"), ((390, 844), "light")], ids=["may-tinh-toi", "dien-thoai"])
def test_xem_thu_mon_lang_que(gl_browser, web_url, api_url, free_state, gift_user, size, scheme):
    """Bảy món mới đều dựng được trên ruộng, có nhãn Đang xem thử; nhãn không đè lên khối chữ và nút Đổi."""
    gift_user(9)
    with _lobby(gl_browser, web_url, api_url, free_state, size, scheme) as page:
        expect(_field(page)).to_have_attribute("aria-busy", "false", timeout=60_000)
        decor, hero = page.locator("section[aria-labelledby=arcade-decor]"), page.locator("#arcade-hero")
        for title, price in VILLAGE.items():
            decor.get_by_role("button", name=f"Xem thử: {title}").click()
            badge = hero.get_by_text(f"Đang xem thử: {title}")
            expect(badge).to_be_visible()
            expect(decor.get_by_role("button", name=f"Đang thử: {title}, bấm để tắt")).to_have_count(1)
            swap = hero.get_by_role("button", name=f"Đổi {price} giọt")
            a, b = badge.locator("..").bounding_box(), swap.bounding_box()
            h = hero.get_by_role("heading", name=title).bounding_box()
            assert a["x"] >= 0 and a["x"] + a["width"] <= size[0]
            for q in (b, h):
                assert a["y"] >= q["y"] + q["height"] or a["y"] + a["height"] <= q["y"] or a["x"] >= q["x"] + q["width"]
            hero.get_by_role("button", name="Tắt xem thử").click()
            expect(badge).to_have_count(0)


@pytest.mark.parametrize("size,scheme", [((1440, 900), "dark"), ((390, 844), "light")], ids=["may-tinh-toi", "dien-thoai"])
def test_nut_the_mon_va_viec(browser, web_url, api_url, free_state, gift_user, size, scheme):
    """Giá và nút, thưởng và nút nằm giữa hàng; nút Xem thử đổi sang Đang thử rồi bấm lần nữa để tắt; rê chuột, đổi trạng thái không xê dịch."""
    gift_user(9)

    def own(data: dict) -> None:      # có sẵn một món: thẻ đó có công tắc thay cho giá
        g = next(g for g in data["store"] if g["id"] == "lantern")
        g["owned"] = 1
        data["inventory"] = [{"id": g["id"], "title": g["title"], "body": g["body"], "kind": "equip", "slot": g["slot"], "owned": 1, "used": 0,
                              "status": "active", "equipped": True, "active_until": None, "hours": None}]

    with _lobby(browser, web_url, api_url, free_state, size, scheme, edit=own) as page:
        middle = "(e) => { const a = [...e.children].map((c) => c.getBoundingClientRect()); return [Math.max(...a.map((r) => r.y + r.height / 2)) - Math.min(...a.map((r) => r.y + r.height / 2)), a[1].left - a[0].right]; }"
        area = "(e) => { const b = getComputedStyle(e, '::before'), r = e.getBoundingClientRect(); return r.height - parseFloat(b.top) - parseFloat(b.bottom); }"
        quests, decor = page.locator("section[aria-labelledby=arcade-quests]"), page.locator("section[aria-labelledby=arcade-decor]")
        go = quests.get_by_role("link", name="Làm ngay").first
        expect(go).to_be_visible(timeout=30_000)
        card = decor.get_by_role("listitem").filter(has_text="Cầu Tre")
        see, off = card.get_by_role("button", name="Xem thử: Cầu Tre", exact=True), card.get_by_role("button", name=re.compile("bấm để tắt"))
        for button, cell in ((go, quests.get_by_role("listitem").first), (see, card)):
            apart, gap = button.locator("..").evaluate(middle)
            assert apart <= 0.5 and gap >= 8
            assert button.evaluate(area) >= 43                    # vùng chạm
            box = cell.bounding_box()
            button.hover()
            page.wait_for_timeout(250)
            after = cell.bounding_box()
            assert (after["width"], after["height"]) == (box["width"], box["height"])
        page.mouse.move(0, 0)
        page.wait_for_timeout(250)
        expect(decor.get_by_role("switch", name="Bày Dây Đèn Lồng")).to_be_visible()
        level = page.evaluate("[...document.querySelectorAll('#arcade-decor-row [id^=decor-]')].map((b) => { const r = b.getBoundingClientRect(); return Math.round(r.y * 2) + ':' + r.height + ':' + r.width; })")
        assert len(level) == 12 and len(set(level)) == 1, level     # hàng nút của mọi thẻ thẳng nhau
        size_of = "(e) => [e.offsetWidth, e.offsetHeight, e.offsetLeft]"
        before = see.evaluate(size_of)
        see.click()
        expect(off).to_be_visible()
        expect(see).to_have_count(0)
        assert off.evaluate(size_of) == before
        off.click()
        expect(see).to_be_focused()
        expect(off).to_have_count(0)
        _no_overflow(page)


def test_bay_du_mon_khi_co_chuyen_dong(gl_browser, web_url, api_url, free_state):
    """Bày đủ mười hai món, bật chuyển động, khung hình đầu mang mốc giờ sớm hơn lúc dựng cảnh: đồng hồ cảnh không chạy lùi, trang không sập."""
    def equip(data: dict) -> None:
        data["inventory"] = [{"id": g["id"], "title": g["title"], "body": g["body"], "kind": "equip", "slot": g["slot"], "owned": 1, "used": 0,
                              "status": "active", "equipped": True, "active_until": None, "hours": None} for g in data["store"] if g["group"] == "land" or g["id"] == "neu"]
        assert len(data["inventory"]) == 12

    early = "const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf((now) => f(now - 5000));"
    # Khung nhỏ: bộ vẽ bằng phần mềm vẽ kịp cảnh có chuyển động
    with _lobby(gl_browser, web_url, api_url, free_state, (640, 720), edit=equip, motion="no-preference", init=early) as page:
        expect(_field(page)).to_have_attribute("aria-busy", "false", timeout=60_000)
        page.wait_for_timeout(1500)
        expect(page.get_by_role("heading", name="Trang trí ruộng")).to_be_visible()


def test_xem_tren_ruong_tu_hop_doi(gl_browser, web_url, api_url, free_state, gift_user):
    """Hộp đổi của món trên ruộng dẫn sang xem thử ở Sảnh chơi; áo dài thì đổi rồi mặc ở Túi đồ."""
    gift_user(9)
    with _lobby(gl_browser, web_url, api_url, free_state) as page:
        page.goto("/tro-choi?muc=doi-qua")
        panel = page.get_by_role("tabpanel", name="Đổi quà")
        panel.get_by_role("button", name="Đổi quà: Cầu Tre").click(timeout=30_000)
        page.get_by_role("dialog").get_by_role("button", name="Xem trên ruộng của bạn").click()
        expect(page.locator("#arcade-hero").get_by_role("heading", name="Cầu Tre")).to_be_visible()
        page.get_by_role("tab", name="Đổi quà").click()   # xem lại đúng món đó vẫn đưa về ruộng
        panel.get_by_role("button", name="Đổi quà: Cầu Tre").click()
        page.get_by_role("dialog").get_by_role("button", name="Xem trên ruộng của bạn").click()
        expect(page.locator("#arcade-hero").get_by_role("heading", name="Cầu Tre")).to_be_focused()
        page.get_by_role("tab", name="Đổi quà").click()
        panel.get_by_role("button", name="Đổi quà: Áo Dài Trao Giải").click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_role("button", name="Đổi 7 giọt").click()
        dialog.get_by_role("button", name="Mặc ngay").click()
        expect(page.get_by_role("tabpanel", name="Túi đồ").get_by_role("listitem").filter(has_text="Áo Dài Trao Giải")).to_contain_text("Đang mặc")
        page.goto("/giai-dau/nhan-vat")
        page.get_by_role("tab", name="Trang phục").click(timeout=30_000)
        expect(page.get_by_role("button", name="Áo Dài Trao Giải")).to_have_attribute("aria-pressed", "true", timeout=30_000)
        page.get_by_role("button", name="Hoodie").click()
        expect(page.get_by_role("button", name="Trang phục thường")).to_have_attribute("aria-pressed", "true")


@pytest.mark.parametrize("size", [(390, 844), (820, 1180)])
def test_nhan_cap_5_khong_de_chu(gl_browser, web_url, api_url, free_state, size):
    """Cấp cao nhất: cây ở bậc trên cùng nên nhãn dễ đè khối chữ và nút Tưới ruộng; nhãn nào còn hiện thì không chạm vào chữ."""
    def top(data):
        lv = data["wallet"]["levels"][-1]
        data["wallet"].update(total=7000, level=5, title=lv["title"], next_title=None, missing=0, watered_today=False)
    with _lobby(gl_browser, web_url, api_url, free_state, size, edit=top) as page:
        expect(_field(page)).to_have_attribute("aria-busy", "false", timeout=60_000)
        hit = page.evaluate("""() => {
          const boxes = [...document.querySelectorAll('[data-field-say] p, [data-field-say] button')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
          return [...document.querySelectorAll('ol[aria-label="Năm cấp bậc"] > li')].filter((l) => l.offsetWidth && getComputedStyle(l).visibility === 'visible').filter((l) => {
            const a = l.getBoundingClientRect();
            return boxes.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
          }).map((l) => l.innerText);
        }""")
        assert hit == []


def test_doi_qua_loi_va_tui_trong(browser, web_url, api_url, free_state, gift_user):
    """Server từ chối thì câu lỗi hiện trong hộp và bấm lại được; túi trống chỉ đường sang Đổi quà."""
    gift_user(9)
    with _lobby(browser, web_url, api_url, free_state) as page:
        page.goto("/tro-choi?muc=doi-qua")
        panel = page.get_by_role("tabpanel", name="Đổi quà")
        panel.get_by_role("button", name="Đổi quà: Bộ Câu Cổ Vũ Nhà Nông").click(timeout=30_000)
        gift_user(0)   # giọt đã dùng ở máy khác
        dialog = page.get_by_role("dialog")
        buy = dialog.get_by_role("button", name=re.compile(r"^Đổi \d+ giọt"))
        buy.click()
        expect(dialog.get_by_role("alert")).not_to_be_empty()
        expect(buy).to_be_enabled()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        page.get_by_role("tab", name="Túi đồ").click()
        page.get_by_role("button", name="Xem quà").click()
        expect(page).to_have_url(re.compile("muc=doi-qua"))


def _shot(page: Page, name: str) -> None:
    """Chụp màn hình khi đặt `WYCKOFF_UI_SHOTS=<thư mục>`."""
    if out := os.environ.get("WYCKOFF_UI_SHOTS"):
        page.wait_for_timeout(500)
        page.screenshot(path=str(Path(out) / f"{name}.png"), full_page=True)


@SIZES
def test_nguoi_choi_may_co_nhan(browser, web_url, api_url, free_state, size, scheme):
    """Người chơi máy luôn có nhãn Máy, không hạng, không tính vào số người chơi (docs/games.md#người-chơi-máy)."""
    def one_person(data):
        rows = data["board"]["rows"]
        me = {**rows[-1], "rank": 1, "machine": False, "me": True, "name": "Biệt danh rất dài của người chơi thật", "seeds": 5, "title": "Hạt Giống Mới Gieo"}
        data["board"]["rows"] = [me, *[r for r in rows if r["machine"]][:4]]
    with _lobby(browser, web_url, api_url, free_state, size, scheme, edit=one_person) as page:
        week = page.locator("section[aria-labelledby=arcade-week]")
        expect(week.get_by_text("Máy", exact=True)).to_have_count(4)
        expect(week.locator("li").first).to_contain_text("(bạn)")
        week.scroll_into_view_if_needed()
        _shot(page, f"may-sanh-{size[0]}")
        _no_overflow(page)
        page.get_by_role("button", name="Xem mọi bảng").click()
        boards = page.locator("section[aria-labelledby=arcade-boards]")
        expect(boards.get_by_text("Máy", exact=True)).to_have_count(4)
        expect(boards.get_by_role("button", name=re.compile("Bảng Vàng Gieo Hạt tuần này"))).to_contain_text("1 người chơi")
        _shot(page, f"may-bang-{size[0]}")
        boards.get_by_role("button", name=re.compile("Cân Định Giá")).click()
        expect(boards.get_by_role("heading", name="Cân Định Giá")).to_be_visible()
        expect(boards.get_by_text("Máy", exact=True)).to_have_count(10)
        expect(boards.get_by_text("Hạng 1")).to_have_count(0)
        _shot(page, f"may-tro-{size[0]}")
        _no_overflow(page)
