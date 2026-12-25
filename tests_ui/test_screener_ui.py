"""Lọc cổ phiếu `/loc-co-phieu` (docs/screener.md): phễu (kéo, gõ, phím), thêm điều kiện, bộ có sẵn, hoàn tác, bộ lọc đã lưu kiểu cũ,
link chia sẻ, bộ cột, hết mã khớp, điện thoại. Lượt quét là 40 dòng tổng hợp ghi thẳng vào database của phiên test."""
from __future__ import annotations

import re
from typing import Iterator

import pytest
from playwright.sync_api import Browser, Page, expect

PATH = "/loc-co-phieu"
AS_OF = "2026-12-24"
STAGES = ("Markup", "Accumulation", "Distribution", "Markdown")


def _row(i: int) -> dict:
    """Mã M00 tới M39: GTGD 1 tới 40 tỷ, RS60 từ -20 tới 19, giai đoạn xoay vòng bốn loại; mã chẵn có Spring cách đây i phiên."""
    stage = STAGES[i % 4]
    return {"symbol": f"M{i:02d}", "as_of": AS_OF, "close": 10.0 + i, "day_pct": (i % 5) - 2.0, "stage": stage, "stage_group": stage,
            "stage_status": "confirmed", "phase": "E", "phase_title": "Pha E", "phase_since": "2026-12-01", "phase_age": i,
            "confidence": "trung bình", "confidence_rank": 2, "confirm_pct": None, "invalidate_pct": -5.0, "invalidate_breached": False,
            "events": [{"kind": "Spring", "date": AS_OF, "status": "confirmed", "ago": i}] if i % 2 == 0 else [],
            "range_pos": 50.0, "target_pct": None, "sma_fast_pct": i - 20.0, "sma_slow_pct": i - 20.0, "ema_up": True, "value20": i + 1.0,
            "vol20": 1e6, "vol_ratio": 1.0, "ret20": 1.0, "ret60": 2.0, "rs20": 0.0, "rs60": i - 20.0, "high52_pct": -10.0}


@pytest.fixture(autouse=True)
def scan(server_env: dict[str, str], accounts) -> Iterator[dict[str, int]]:
    from scripts.seed_demo import PAID_EMAIL
    from wyckoff.db import open_database
    from wyckoff.scanner import ScanStore

    store = ScanStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), PAID_EMAIL, "admin")
    store.save_scan([_row(i) for i in range(40)], [], started=f"{AS_OF}T15:15:00", finished=f"{AS_OF}T15:16:00", universe=40)
    # Bộ lọc lưu bằng bản trước (mỗi nhóm một trường, điều kiện số một phía)
    old = store.add_filter("Bộ cũ", {"stages": ["Markup"], "statuses": [], "phases": [], "minConfidence": 0, "event": None, "eventWithin": 10,
                                     "phaseChangedWithin": None, "num": {"value20": {"op": ">=", "value": 10}}, "excludeHeld": False})
    yield {"old": old.id}
    for f in store.filters():
        store.delete_filter(f.id)
    with store._connect(write=True) as c:
        c.execute("DELETE FROM scan_rows WHERE as_of = ?", (AS_OF,))
        c.execute("DELETE FROM scans WHERE as_of = ?", (AS_OF,))


def _open(page: Page, query: str = "?dk=value20:11..") -> None:
    page.goto(PATH + query)
    expect(page.locator("#results-title")).to_be_visible()


def _count(page: Page, n: int) -> None:
    expect(page.locator("#results-title")).to_have_text(re.compile(rf"^{n}mã khớp"))


def _card(page: Page, cond: str):
    return page.locator(f'[data-cond="{cond}"]:visible')


def test_khoang_so_keo_go_phim_va_hoan_tac(page: Page) -> None:
    _open(page)
    _count(page, 30)
    card, low = _card(page, "value20"), page.get_by_role("slider", name=re.compile("^Từ, Giá trị giao dịch"))
    expect(card).to_contain_text("còn 30 mã")
    expect(card).to_contain_text("loại 10")

    # Kéo: cả lần kéo là một bước hoàn tác
    box = low.bounding_box()
    y = box["y"] + 20
    page.mouse.move(box["x"] + box["width"] / 2, y)
    page.mouse.down()
    for dx in (4, 9, 15):
        page.mouse.move(box["x"] + box["width"] / 2 + dx, y)
    page.mouse.up()
    expect(card).not_to_contain_text("còn 30 mã")
    expect(low).to_be_focused()
    page.keyboard.press("Control+z")
    _count(page, 30)
    expect(page.get_by_role("button", name="Hoàn tác")).to_be_disabled()

    page.keyboard.press("ArrowRight")
    expect(low).not_to_have_attribute("aria-valuenow", "11")
    expect(low).to_be_focused()
    page.keyboard.press("End")                              # tới đầu kia, không phải bỏ giới hạn
    expect(low).to_have_attribute("aria-valuenow", "1000")
    page.keyboard.press("Home")
    expect(low).to_have_attribute("aria-valuetext", "không giới hạn")

    text = page.get_by_role("textbox", name=re.compile("^Từ, Giá trị giao dịch"))
    text.fill("20,5")
    _count(page, 20)
    text.fill("abc")                                        # sai: báo ở ô, giữ kết quả cũ
    expect(text).to_have_attribute("aria-invalid", "true")
    _count(page, 20)
    text.fill("")
    _count(page, 40)
    page.get_by_role("textbox", name=re.compile("^Đến, Giá trị giao dịch")).fill("5")
    _count(page, 5)
    text.fill("9")
    expect(card).to_contain_text("lớn hơn ô Đến")
    _count(page, 0)


def test_them_dieu_kien_va_bo_cot(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Thêm điều kiện").click()
    dialog = page.get_by_role("dialog", name="Thêm điều kiện")
    expect(dialog.get_by_role("button", name=re.compile("^Giá trị giao dịch"))).to_be_disabled()     # đang dùng
    expect(dialog.get_by_role("textbox")).to_be_focused()
    dialog.get_by_role("textbox").fill("giai doan")
    dialog.get_by_role("button", name=re.compile("^Giai đoạn")).click()
    expect(dialog).to_be_hidden()
    card = _card(page, "stage_group")
    expect(card).to_contain_text("chưa chọn gì")
    _count(page, 30)
    card.get_by_role("button", name=re.compile("^Markup")).click()
    expect(card.get_by_role("button", name=re.compile("^Markup"))).to_have_text("Markup7")
    _count(page, 7)
    card.get_by_role("button", name=re.compile("^Markdown")).click()
    _count(page, 15)
    card.get_by_role("button", name="Bỏ điều kiện Giai đoạn").click()
    _count(page, 30)
    expect(page.get_by_role("button", name="Bỏ điều kiện Giá trị giao dịch")).to_be_focused()

    page.get_by_role("button", name="Thêm điều kiện").click()
    dialog.get_by_role("textbox").fill("sự kiện")
    dialog.get_by_role("textbox").press("Enter")
    events = _card(page, "event")
    events.get_by_role("button", name=re.compile("^Spring")).click()
    events.get_by_label("Số phiên gần nhất có sự kiện").fill("14")
    _count(page, 3)                                                                                    # M10, M12, M14
    page.get_by_role("button", name="Hoàn tác").click()                                                # lần gõ số phiên là một bước
    _count(page, 1)
    events.get_by_label("Số phiên gần nhất có sự kiện").fill("14")
    _count(page, 3)

    # Bộ cột nhớ qua lần tải lại; bấm tiêu đề cột để xếp
    sets = page.get_by_role("group", name="Bộ cột")
    sets.get_by_role("button", name="Wyckoff").click()
    table = page.locator("#screener-table")
    expect(table.get_by_role("columnheader", name=re.compile("^Trong vùng giá"))).to_be_visible()
    table.get_by_role("button", name=re.compile("^Giá")).click()
    expect(table.locator("tbody tr").first).to_contain_text("M14")
    expect(table.locator("tbody tr").first.locator("td").last).to_have_text("5,0%")                    # cách vô hiệu cùng dấu với bộ lọc
    expect(page.locator("#results-title")).to_contain_text("xếp theo Giá, cao trước")
    page.reload()
    expect(sets.get_by_role("button", name="Wyckoff")).to_have_attribute("aria-pressed", "true")


def test_bo_co_san_link_chia_se_va_het_ma(page: Page) -> None:
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    _open(page)
    presets = page.get_by_role("group", name="Bộ lọc có sẵn")
    pick = presets.get_by_role("button", name=re.compile("^Phân phối hoặc tái phân phối"))
    expect(pick).to_contain_text("9 mã")                                                             # GTGD từ 5 tỷ: M06, M10... M38
    pick.click()
    _count(page, 9)
    expect(pick).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Sao chép link").click()
    expect(page.get_by_text("Đã sao chép link")).to_be_attached()
    link = page.evaluate("navigator.clipboard.readText()")
    page.goto(link)
    _count(page, 9)
    expect(pick).to_have_attribute("aria-pressed", "true")

    # Hết mã khớp: gợi ý bỏ điều kiện nào thì thêm bao nhiêu mã
    _open(page, "?dk=value20:35..;rs60:..-10")
    expect(page.get_by_text("Không có mã nào khớp cả 2 điều kiện")).to_be_visible()
    page.get_by_role("list", name="Gợi ý bỏ điều kiện").get_by_role("button", name=re.compile("GTGD TB20.*thêm 11 mã")).click()
    _count(page, 11)


def test_bo_loc_da_luu_kieu_cu_cap_nhat_va_luu_moi(page: Page, scan: dict[str, int]) -> None:
    _open(page, f"?bo-loc={scan['old']}")
    picker = page.get_by_label("Bộ lọc đã lưu")
    expect(picker.locator("option:checked")).to_have_text("Bộ cũ")
    _count(page, 7)                                                                                    # Markup, GTGD từ 10 tỷ
    update = page.get_by_role("button", name="Cập nhật")
    expect(update).to_be_disabled()
    expect(page.get_by_text("Đã sửa")).to_be_hidden()

    page.get_by_role("textbox", name=re.compile("^Từ, Giá trị giao dịch")).fill("30")
    _count(page, 2)
    expect(page.get_by_text("Đã sửa")).to_be_visible()
    update.click()
    dialog = page.get_by_role("dialog", name="Cập nhật bộ lọc")
    expect(dialog).to_contain_text("GTGD TB20 từ 30 tỷ")
    dialog.get_by_role("button", name="Cập nhật").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_text("Đã sửa")).to_be_hidden()
    page.reload()
    _count(page, 2)

    # Đổi bộ lọc rồi hoàn tác: về đúng bộ đang mở
    page.get_by_role("group", name="Bộ lọc có sẵn").get_by_role("button", name=re.compile("^Khối lượng")).click()
    _count(page, 0)
    page.get_by_role("button", name="Hoàn tác").click()
    expect(picker.locator("option:checked")).to_have_text("Bộ cũ")
    _count(page, 2)

    page.get_by_role("group", name="Bộ lọc có sẵn").get_by_role("button", name=re.compile("^Phân phối")).click()
    page.get_by_role("button", name="Lưu bộ lọc").click()
    dialog = page.get_by_role("dialog", name="Lưu bộ lọc mới")
    expect(dialog.get_by_label("Tên bộ lọc")).to_have_value("Phân phối hoặc tái phân phối")
    dialog.get_by_role("button", name="Lưu mới").click()
    expect(picker.locator("option:checked")).to_have_text("Phân phối hoặc tái phân phối")


@pytest.mark.parametrize("width", [390, 768])
def test_man_hep_pheu_mo_dang_hop(browser: Browser, page: Page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 844})
    _open(page)
    _count(page, 30)
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    page.get_by_role("button", name=re.compile("^Điều kiện 1")).click()
    sheet = page.get_by_role("dialog", name="Điều kiện")
    expect(sheet.get_by_role("button", name="Đóng")).to_be_focused()
    bars = sheet.locator("svg rect").first
    expect(bars).to_be_visible()
    sheet.get_by_role("textbox", name=re.compile("^Từ, Giá trị giao dịch")).fill("36")
    sheet.get_by_role("button", name="Thêm điều kiện").click()
    page.get_by_role("dialog", name="Thêm điều kiện").get_by_role("button", name=re.compile("^Bỏ mã đang giữ")).click()
    expect(sheet).to_be_visible()                                                                      # đóng hộp thêm, hộp điều kiện còn mở
    sheet.get_by_role("button", name="Xem 5 mã").click()
    expect(sheet).to_be_hidden()
    _count(page, 5)
    page.get_by_role("list", name="Điều kiện đang dùng").get_by_role("button", name=re.compile("Bỏ mã đang giữ")).click()
    expect(page.get_by_role("list", name="Điều kiện đang dùng").get_by_role("listitem")).to_have_count(1)


def test_vuot_doc_tren_bieu_do_khong_doi_bo_loc(browser: Browser, web_url: str, api_url: str, paid_state: dict, page: Page) -> None:
    """Điện thoại: vuốt dọc bắt đầu trên biểu đồ phân bố thì cuộn, chỉ kéo ngang hoặc chạm mới đổi khoảng."""
    ctx = browser.new_context(base_url=web_url, viewport={"width": 390, "height": 700}, has_touch=True, is_mobile=True, storage_state=paid_state)
    ctx.route(f"{web_url}/api/**", lambda route: route.continue_(url=api_url + route.request.url[len(web_url):]))
    phone = ctx.new_page()
    _open(phone, "?dk=value20:11..;rs60:-5..;sma_fast_pct:-10..")
    phone.get_by_role("button", name=re.compile("^Điều kiện 3")).tap()
    sheet = phone.get_by_role("dialog", name="Điều kiện")
    low = sheet.get_by_role("slider", name=re.compile("^Từ, So với VN-Index"))
    box = sheet.locator('[data-cond="rs60"] svg').last.bounding_box()
    x, y = box["x"] + box["width"] * 0.7, box["y"] + 25
    cdp = ctx.new_cdp_session(phone)

    def swipe(dx: float, dy: float) -> None:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for k in range(1, 9):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * k / 8, "y": y + dy * k / 8}]})
        phone.wait_for_timeout(120)                         # giữ ngón tay rồi mới nhấc: khung không trôi tiếp theo quán tính
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx, "y": y + dy}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    scroller = sheet.locator(".scroll-thin").first
    swipe(0, -150)
    phone.wait_for_function("e => e.scrollTop > 40", arg=scroller.element_handle())
    expect(low).to_have_attribute("aria-valuenow", "-5")
    # Về đầu và đứng yên 20 khung hình liền, rồi mới vuốt ngang
    scroller.evaluate("""e => new Promise(done => {
        let still = 0;
        const step = () => { if (e.scrollTop) { e.scrollTop = 0; still = 0 } else still += 1; still > 20 ? done() : requestAnimationFrame(step) };
        step();
    })""")
    swipe(-40, 0)
    expect(sheet.locator('[data-cond="rs60"]')).not_to_contain_text("còn 25 mã")
    ctx.close()
