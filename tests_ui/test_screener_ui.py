"""Lọc cổ phiếu `/loc-co-phieu` (docs/screener.md): phễu (kéo, gõ, phím), thêm điều kiện, bộ có sẵn, hoàn tác, bộ lọc đã lưu kiểu cũ,
link chia sẻ, bộ cột, hết mã khớp, điện thoại; lịch sử bộ lọc, xem phiên cũ, xem nhanh, bản đồ, lưới biểu đồ; báo ở chuông, xuất CSV. Ba lượt quét, mỗi lượt 40
dòng tổng hợp, ghi thẳng vào database của phiên test; nến của ba mã ghi vào thư mục cache tạm."""
from __future__ import annotations

import re
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Iterator

import pytest
from playwright.sync_api import Browser, Page, expect

PATH = "/loc-co-phieu"
AS_OF = "2026-12-24"
BEFORE, OLD_RULES = "2026-12-23", "2026-12-22"      # phiên trước cùng bộ quy tắc, phiên trước nữa quét bằng bộ quy tắc cũ
CANDLES = ("M39", "M38", "M37")
STAGES = ("Markup", "Accumulation", "Distribution", "Markdown")


def _row(i: int, as_of: str = AS_OF, **changed) -> dict:
    """Mã M00 tới M39: GTGD 1 tới 40 tỷ, RS60 từ -20 tới 19, giai đoạn xoay vòng bốn loại; mã chẵn có Spring cách đây i phiên."""
    stage = STAGES[i % 4]
    return {"symbol": f"M{i:02d}", "as_of": as_of, "close": 10.0 + i, "day_pct": (i % 5) - 2.0, "stage": stage, "stage_group": stage,
            "stage_status": "confirmed", "phase": "E", "phase_title": "Pha E", "phase_since": "2026-12-01", "phase_age": i,
            "confidence": "trung bình", "confidence_rank": 2, "confirm_pct": None, "invalidate_pct": -5.0, "invalidate_breached": False,
            "events": [{"kind": "Spring", "date": AS_OF, "status": "confirmed", "ago": i}] if i % 2 == 0 else [],
            "range_pos": 50.0, "target_pct": None, "sma_fast_pct": i - 20.0, "sma_slow_pct": i - 20.0, "ema_up": True, "value20": i + 1.0,
            "vol20": 1e6, "vol_ratio": 1.0, "ret20": 1.0, "ret60": 2.0, "rs20": 0.0, "rs60": i - 20.0, "high52_pct": -10.0, **changed}


@pytest.fixture(autouse=True)
def scan(server_env: dict[str, str], accounts) -> Iterator[dict[str, int]]:
    from scripts.seed_demo import PAID_EMAIL
    from wyckoff.data.cache import cache_path
    from wyckoff.db import open_database
    from wyckoff.scanner import ScanStore

    store = ScanStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), PAID_EMAIL, "admin")
    # Phiên trước: M09 giao dịch 15 tỷ, M10 5 tỷ. Phiên sau M09 còn 10 tỷ, M10 lên 11 tỷ nên GTGD từ 11 tỷ có M10 mới khớp, M09 không còn.
    moved = {9: 15.0, 10: 5.0}
    days = {OLD_RULES: ([_row(i, OLD_RULES) for i in range(35)], "cu"), BEFORE: ([_row(i, BEFORE, value20=moved.get(i, i + 1.0)) for i in range(40)], "moi"),
            AS_OF: ([_row(i) for i in range(40)], "moi")}
    for day, (rows, engine) in days.items():
        store.save_scan(rows, [], started=f"{day}T15:15:00", finished=f"{day}T15:16:00", universe=40, engine=engine)
    files = [Path(cache_path(server_env["WYCKOFF_CACHE_DIR"], sym)) for sym in CANDLES]
    for f in files:
        f.write_text("date,open,high,low,close,volume\n" + "".join(
            f"{date.fromisoformat(AS_OF) - timedelta(days=n)},{40 - n * .1:.2f},{41 - n * .1:.2f},{39 - n * .1:.2f},{40.5 - n * .1:.2f},{1000 + n}\n" for n in range(30, -1, -1)), encoding="utf-8")
    # Bộ lọc lưu bằng bản trước (mỗi nhóm một trường, điều kiện số một phía)
    old = store.add_filter("Bộ cũ", {"stages": ["Markup"], "statuses": [], "phases": [], "minConfidence": 0, "event": None, "eventWithin": 10,
                                     "phaseChangedWithin": None, "num": {"value20": {"op": ">=", "value": 10}}, "excludeHeld": False})
    yield {"old": old.id}
    for f in store.filters():
        store.delete_filter(f.id)
    with store._connect(write=True) as c:
        for day in days:
            c.execute("DELETE FROM scan_rows WHERE as_of = ?", (day,))
            c.execute("DELETE FROM scans WHERE as_of = ?", (day,))
    for f in files:                                         # Windows: server có thể còn đang đọc file của lần gọi cuối
        for _ in range(40):
            try:
                f.unlink()
                break
            except PermissionError:
                time.sleep(.1)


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
    expect(page.locator("#results-order")).to_have_text("Xếp theo Giá, cao trước")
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


def _view(page: Page, name: str) -> None:
    page.get_by_role("group", name="Cách xem").get_by_role("button", name=name).click()


def test_lich_su_ma_moi_khop_va_xem_phien_cu(page: Page) -> None:
    _open(page)
    bars = page.get_by_role("group", name=re.compile("^Số mã khớp bộ lọc qua")).get_by_role("button")
    expect(bars).to_have_count(3)
    expect(bars.nth(0)).to_have_accessible_name("Phiên 22/12/2026: 25 mã")                       # điều kiện giá: khác bộ quy tắc vẫn so được
    expect(bars.nth(1)).to_have_accessible_name("Phiên 23/12/2026: 30 mã")
    expect(bars.nth(2)).to_have_attribute("aria-pressed", "true")
    entered, left = (page.get_by_role("list", name=f"Mã {label} so với phiên trước") for label in ("mới khớp", "không còn khớp"))
    expect(entered).to_have_text("M10")
    expect(left).to_have_text("M09")
    page.locator("#screener-table").evaluate("e => e.scrollTo(0, 1e6)")
    expect(page.locator('#screener-table [data-symbol="M10"]')).to_contain_text("mới")

    # Mã không còn khớp vẫn xem được, ghi rõ điều kiện nào không đạt
    chip = left.get_by_role("button", name="M09")
    chip.focus()
    page.keyboard.press("Enter")
    quick = page.locator("#quick-view")
    expect(quick).to_contain_text("Không đạt:")
    expect(page.locator("#quick-title")).to_be_focused()
    page.keyboard.press("ArrowDown")                        # mã ngoài danh sách: không nhảy sang mã đầu
    expect(page.locator("#quick-title")).to_contain_text("M09")
    page.keyboard.press("Escape")
    expect(quick).to_have_count(0)
    expect(chip).to_be_focused()

    # Phiên cũ: danh sách, số mã, giá trị đều của phiên đó
    bars.nth(1).click()
    expect(page.get_by_text("Đang xem danh sách của phiên 23/12/2026.")).to_be_visible()
    _count(page, 30)
    expect(page.locator('#screener-table [data-symbol="M10"]')).to_have_count(0)
    expect(page.locator('#screener-table [data-symbol="M09"]')).to_have_count(1)
    bars.nth(0).click()
    _count(page, 25)
    expect(page.get_by_text("Chưa có phiên quét trước đó để so mã mới khớp.")).to_be_visible()
    page.get_by_role("button", name="Về phiên mới nhất").click()
    _count(page, 30)

    # Điều kiện Wyckoff: không so qua hai bộ quy tắc, cột cũ ghi rõ
    _open(page, "?dk=stage_group:Markup")
    expect(bars.nth(0)).to_have_accessible_name(re.compile("quy tắc Wyckoff cũ$"))
    expect(bars.nth(1)).not_to_have_accessible_name(re.compile("quy tắc"))
    bars.nth(1).click()
    expect(page.get_by_text("quét bằng hai bộ quy tắc Wyckoff khác nhau")).to_be_visible()


def test_loi_tai_lich_su_va_phien_cu_co_thu_lai(page: Page) -> None:
    broken = {"on": True}
    page.route(re.compile(r"/api/scan(/history|\?as_of=.*)$"), lambda route: route.fulfill(status=500, json={}) if broken["on"] else route.fallback())
    _open(page)
    _count(page, 30)
    expect(page.get_by_text("Không tải được số mã khớp của các phiên trước.")).to_be_visible()
    broken["on"] = False
    page.get_by_role("button", name="Thử lại").click()
    bars = page.get_by_role("group", name=re.compile("^Số mã khớp bộ lọc qua")).get_by_role("button")
    expect(bars).to_have_count(3)
    broken["on"] = True
    bars.nth(0).click()
    expect(page.get_by_text("Không tải được danh sách phiên 22/12/2026.")).to_be_visible()
    _count(page, 30)                                                                                   # giữ danh sách đang xem
    broken["on"] = False
    page.get_by_role("button", name="Thử lại").click()
    _count(page, 25)


def test_xem_nhanh_chuot_va_phim(page: Page) -> None:
    _open(page)
    table, quick, title = page.locator("#screener-table"), page.locator("#quick-view"), page.locator("#quick-title")
    table.locator("tbody tr").nth(0).click(position={"x": 420, "y": 20})
    expect(title).to_contain_text("M39")
    expect(quick.get_by_role("img", name="Nến ngày M39, 31 phiên tới 24/12/2026")).to_be_visible()
    page.keyboard.press("ArrowDown")
    expect(title).to_contain_text("M38")
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")                          # đang ở mã đầu
    expect(title).to_contain_text("M39")
    page.keyboard.press("Escape")
    expect(quick).to_have_count(0)

    # Bàn phím: Enter ở tên mã đưa focus vào khung, đóng thì focus về hàng của mã đang xem
    table.get_by_role("link", name=re.compile("^M38")).focus()
    page.keyboard.press("Enter")
    expect(title).to_be_focused()
    page.keyboard.press("ArrowDown")
    expect(title).to_contain_text("M37")
    page.keyboard.press("Escape")
    expect(table.get_by_role("link", name=re.compile("^M37"))).to_be_focused()
    table.get_by_role("link", name=re.compile("^M37")).click()
    quick.get_by_role("link", name="Phương pháp Wyckoff").click()
    page.wait_for_url(re.compile("/co-phieu/M37$"))


def test_ban_do_khoanh_vung_va_luoi(page: Page) -> None:
    _open(page)
    _view(page, "Bản đồ")
    chart = page.get_by_role("img", name=re.compile("^Bản đồ 30 mã khớp trên 40 mã"))
    expect(chart).to_be_visible()
    expect(page.locator("[data-dot]")).to_have_count(30)
    # Khoanh quanh M35 (RS60 15%) tới M39 (19%): lọc theo đúng hai trục, một bước hoàn tác
    a, b = (page.locator(f'[data-dot="M{n}"]').bounding_box() for n in (35, 39))
    page.mouse.move(a["x"] - 1, a["y"] + a["height"] + 1)
    page.mouse.down()
    page.mouse.move(b["x"], b["y"])
    page.mouse.move(b["x"] + b["width"] + 1, b["y"] - 1)
    page.mouse.up()
    region = page.get_by_role("group", name="Vùng đã khoanh")
    n = int(re.match(r"\d+", region.inner_text())[0])
    assert 4 <= n <= 7
    expect(region).to_contain_text(re.compile("RS 60 từ"))
    page.keyboard.press("Escape")
    expect(region).to_have_count(0)
    _count(page, 30)
    page.mouse.move(a["x"] - 1, a["y"] + a["height"] + 1)
    page.mouse.down()
    page.mouse.move(b["x"] + b["width"] + 1, b["y"] - 1)
    page.mouse.up()
    region.get_by_role("button", name="Lọc theo vùng này").click()
    _count(page, n)
    expect(_card(page, "rs60")).to_have_count(1)
    expect(_card(page, "sma_fast_pct")).to_have_count(1)
    page.get_by_role("button", name="Hoàn tác").click()
    _count(page, 30)
    dot = page.locator('[data-dot="M30"]').bounding_box()
    page.mouse.click(dot["x"] + dot["width"] / 2, dot["y"] + dot["height"] / 2)
    expect(page.locator("#quick-title")).to_contain_text("M30")
    page.keyboard.press("Escape")

    _view(page, "Biểu đồ")
    cells = page.locator("[data-results] [data-symbol]")
    expect(cells).to_have_count(30)
    expect(cells.first.locator("svg")).to_have_count(1)
    cells.nth(1).get_by_role("button").click()
    expect(page.locator("#quick-title")).to_contain_text("M38")
    page.reload()                                           # cách xem được nhớ
    expect(cells).to_have_count(30)


def test_dien_thoai_xem_nhanh_va_ba_cach_xem(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    _open(page)
    page.locator('li[data-symbol="M38"]').get_by_role("link").click()
    quick = page.get_by_role("dialog", name=re.compile("^M38"))
    expect(quick).to_be_visible()
    quick.get_by_role("button", name="Mã sau trong danh sách").click()
    page.get_by_role("dialog", name=re.compile("^M37")).get_by_role("button", name="Đóng xem nhanh").click()
    expect(page.locator("#quick-view")).to_have_count(0)
    for name in ("Bản đồ", "Biểu đồ", "Bảng"):
        _view(page, name)
        assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), name


def test_bao_o_chuong_khi_co_ma_moi_khop(page: Page, server_env: dict[str, str]) -> None:
    """Lưu bộ lọc kèm báo chuông, bật tắt ở thanh công cụ, job ghi tin, mở tin rồi mở lại đúng bộ lọc."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from scripts.seed_demo import PAID_EMAIL
    from wyckoff.db import open_database
    from wyckoff.filter_alerts import FilterAlertStore, check_filters, load_pair
    from wyckoff.scan_filter import FilterContext
    from wyckoff.scanner import ScanStore

    _open(page)
    page.get_by_role("button", name="Lưu bộ lọc").click()
    dialog = page.get_by_role("dialog", name="Lưu bộ lọc mới")
    dialog.get_by_label("Tên bộ lọc").fill("Từ 11 tỷ")
    expect(dialog.get_by_role("checkbox", name=re.compile("^Báo ở chuông"))).to_be_checked()
    dialog.get_by_role("button", name="Lưu mới").click()
    bell = page.get_by_role("button", name="Báo ở chuông khi có mã mới khớp")
    expect(bell).to_have_attribute("aria-pressed", "true")
    bell.click()
    expect(bell).to_have_attribute("aria-pressed", "false")
    page.goto(f"{PATH}?bo-loc={page.get_by_label('Bộ lọc đã lưu').input_value()}")
    _count(page, 30)
    expect(bell).to_have_attribute("aria-pressed", "false")
    bell.click()
    expect(bell).to_have_attribute("aria-pressed", "true")

    db = open_database(server_env["WYCKOFF_DATABASE_URL"])
    alerts = FilterAlertStore(ScanStore(db, PAID_EMAIL, "admin"))
    with alerts._connect(write=True) as c:                  # như bật từ phiên trước: phiên vừa thấy trên trang thì không báo
        c.execute("UPDATE user_filter_alerts SET since = ? WHERE user_key = ?", (BEFORE, PAID_EMAIL))
    pair = load_pair(alerts.scans, {}, [], {})
    assert len(check_filters(alerts, pair, FilterContext, datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")))) == 1

    try:
        page.goto("/thong-bao")
        page.get_by_text("“Từ 11 tỷ”: 1 mã mới khớp").first.click()
        detail = page.get_by_role("article", name="“Từ 11 tỷ”: 1 mã mới khớp")
        expect(detail).to_contain_text("Phiên 24/12/2026 so với phiên 23/12/2026: M10 mới khớp, 1 mã không còn khớp. Bộ lọc đang khớp 30 mã.")
        expect(detail.get_by_role("link", name="M10")).to_have_attribute("href", "/co-phieu/M10")
        expect(detail.get_by_role("link", name="M09")).to_be_visible()
        detail.get_by_role("link", name="Mở bộ lọc").click()
        expect(page.get_by_label("Bộ lọc đã lưu")).to_have_value(re.compile(r"\d+"))
        _count(page, 30)
    finally:
        with alerts._connect(write=True) as c:
            c.execute("DELETE FROM user_notifications WHERE user_key = ? AND kind = 'screener_match'", (PAID_EMAIL,))


def test_xuat_csv_moi_trang_theo_thu_tu_dang_xep(page: Page) -> None:
    _open(page, "?dk=value20:9..")
    _count(page, 32)
    page.get_by_role("button", name="Vốn hóa", exact=True).or_(page.get_by_role("group", name="Bộ cột").get_by_role("button").nth(1)).first.click()
    with page.expect_download() as d:
        page.get_by_role("button", name="Xuất CSV").click()
    assert d.value.suggested_filename == f"loc-co-phieu-{AS_OF}.csv"
    raw = Path(d.value.path()).read_bytes().decode("utf-8")
    lines = raw.split("\r\n")
    assert raw.startswith("\ufeffMã;Tên;Sàn;Ngành;Ngày giá;Giá (nghìn đồng);Trong phiên (%)") and len(lines) == 34 and lines[-1] == ""
    assert lines[1].startswith("M39;;;Khác;24/12/2026;49;2;1;2;Markdown;Đã xác nhận;Pha E;0;19;")
    assert [x.split(";")[0] for x in lines[1:33]] == [f"M{i:02d}" for i in range(39, 7, -1)]


def test_man_320_khong_tran_ngang(browser: Browser, web_url: str, api_url: str, paid_state: dict, page: Page, scan: dict[str, int]) -> None:
    """Màn nhỏ nhất: nút chuông, xuất CSV đủ 44px và không đẩy trang tràn ngang; hai nút lưu trong ngăn Điều kiện không bị cắt chữ."""
    ctx = browser.new_context(base_url=web_url, viewport={"width": 320, "height": 640}, has_touch=True, is_mobile=True, storage_state=paid_state)
    ctx.route(f"{web_url}/api/**", lambda route: route.continue_(url=api_url + route.request.url[len(web_url):]))
    phone = ctx.new_page()
    _open(phone, f"?bo-loc={scan['old']}")
    assert phone.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    for name in ("Xuất CSV", "Báo ở chuông khi có mã mới khớp"):
        box = phone.get_by_role("button", name=name).bounding_box()
        assert box["width"] >= 44 and box["height"] >= 44 and box["x"] + box["width"] <= 320, name
    phone.get_by_role("button", name=re.compile("^Điều kiện ")).tap()
    sheet = phone.get_by_role("dialog", name="Điều kiện")
    for name in ("Cập nhật", "Lưu mới"):
        assert sheet.get_by_role("button", name=name).evaluate("e => e.scrollWidth <= e.clientWidth"), name
    ctx.close()
