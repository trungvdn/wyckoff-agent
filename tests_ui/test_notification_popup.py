"""Popup thông báo của chuông (docs/notifications.md#giao-diện): danh sách theo giờ, tab, bộ lọc, chi tiết, đọc hết, hoàn tác."""
from __future__ import annotations

import re
from datetime import datetime, timedelta

import pytest
from playwright.sync_api import Locator, Page, expect

from wyckoff.db import open_database
from wyckoff.notifications import TZ, NotificationStore

SELL = "Bán 300 FPT giá 47.35: khớp 300, giá TB 47.35. Lãi lỗ đã chốt +93.402 đ (+0,66%)"


@pytest.fixture
def tins(server_env, accounts) -> datetime:
    """Tám tin của tài khoản có gói, ba nhóm có tin chưa đọc; tin cũ ghi sau để kiểm tra thứ tự theo giờ."""
    db = open_database(server_env["WYCKOFF_DATABASE_URL"])
    store = NotificationStore(db, accounts["paid"]["email"])
    store.summary()                       # tạo bảng nếu chưa có
    with db.connect(write=True) as c:
        c.execute("DELETE FROM user_notifications WHERE user_key = ?", (store.user,))
    now = datetime.now(TZ).replace(second=0, microsecond=0)
    old = now - timedelta(days=3)
    fpt = {"symbol": "FPT"}
    rows = [("trade", "canceled", "Lệnh đã hủy", "Bán 100 FPT giá 48.00", fpt, old - timedelta(days=1), "a"),
            ("account", "plan_granted", "Gói tháng: dùng tới 27/01/2027", "Cộng 30 ngày.", {}, old - timedelta(hours=2), "b"),
            ("trade", "filled", "Khớp toàn bộ", SELL, fpt, now, None),
            ("risk", "rule_profit", "Đạt quy tắc Chốt lãi", "VRE: Lãi đạt 2%. Hệ thống không tự bán.", {"symbol": "VRE"}, now - timedelta(seconds=1), None),
            ("trade", "placed", "Lệnh đã đặt", "Mua 100 VCB giá 85.20", {"symbol": "VCB"}, old - timedelta(hours=3), "c"),
            ("contest", "pulse_result", "Kết quả Dự Đoán Phiên Mai", "Đúng 1/3 câu, nhận 5 Hạt Mầm.", {}, old, None),
            ("journey", "stage_done", "Hoàn thành chặng 3", "Nhận thưởng ở Hành trình.", {}, old - timedelta(hours=1), "d")]
    for i, (cat, kind, title, body, data, at, read) in enumerate(rows):
        store.add(cat, kind, title, body, key=f"ui{i}", data=data, at=at, link="/dau-tu-gia-lap/so-lenh")
        if read:
            store.mark_read(store.list(limit=1)["items"][0]["id"])
    yield now
    with db.connect(write=True) as c:
        c.execute("DELETE FROM user_notifications WHERE user_key = ?", (store.user,))


def _open(page: Page) -> tuple[Locator, Locator]:
    bell = page.locator("header").get_by_role("button", name=re.compile("^Thông báo"))
    bell.click()
    panel = page.get_by_role("dialog", name="Thông báo", exact=True)
    expect(panel.get_by_role("listitem").first).to_be_visible()
    return bell, panel


def test_danh_sach_tab_bo_loc(page: Page, tins: datetime) -> None:
    page.goto("/thi-truong")
    bell, panel = _open(page)
    rows = panel.get_by_role("listitem")
    expect(rows).to_have_count(7)
    expect(rows.nth(0)).to_contain_text("FPT · Khớp toàn bộ")
    expect(rows.nth(0)).to_contain_text("Lãi lỗ đã chốt +93.402 đ (+0,66%)")
    expect(rows.nth(6)).to_contain_text("Lệnh đã hủy")
    times = rows.locator("time").all_text_contents()
    assert times[0] == tins.strftime("%H:%M") and times[2] == (tins - timedelta(days=3)).strftime("%d/%m")
    assert "Hôm nay" not in panel.inner_text() and "Hôm qua" not in panel.inner_text()
    panel.get_by_role("button", name="Bộ lọc").click()
    menu = panel.get_by_role("group", name="Lọc theo nhóm")
    expect(menu.get_by_role("button")).to_have_count(6)
    page.keyboard.press("Escape")            # Esc chỉ đóng bảng lọc
    expect(menu).to_be_hidden()
    expect(panel).to_be_visible()
    panel.get_by_role("button", name="Bộ lọc").click()
    menu.get_by_role("button", name="Giao dịch giả lập").click()
    expect(rows).to_have_count(3)
    panel.get_by_role("button", name="Chưa đọc", exact=True).click()
    expect(rows).to_have_count(1)
    # Nhóm trống: popup thấp vẫn chứa trọn bảng lọc, kể cả điện thoại xoay ngang
    panel.get_by_role("button", name="Bộ lọc").click()
    menu.get_by_role("button", name="Tài khoản").click()
    expect(panel).to_contain_text("Bạn đã đọc hết thông báo trong mục này.")
    for width, height in [(1366, 900), (390, 844), (740, 360)]:
        page.set_viewport_size({"width": width, "height": height})
        panel.get_by_role("button", name="Bộ lọc").click()
        a, b = panel.bounding_box(), menu.bounding_box()
        assert a and b and b["y"] + b["height"] <= a["y"] + a["height"], (width, a, b)
        expect(panel.get_by_role("link", name="Xem tất cả thông báo")).to_be_in_viewport(ratio=1)
        page.keyboard.press("Escape")
    page.set_viewport_size({"width": 1366, "height": 900})
    page.mouse.click(300, 500)
    expect(panel).to_be_hidden()
    expect(bell).to_have_attribute("aria-expanded", "false")


def test_chi_tiet_doc_het_hoan_tac(page: Page, tins: datetime) -> None:
    page.goto("/thi-truong")
    bell, panel = _open(page)
    expect(bell).to_have_accessible_name("Thông báo, 3 tin chưa đọc")
    panel.get_by_role("listitem").first.get_by_role("button").click()
    expect(panel.get_by_role("heading", name="Chi tiết thông báo")).to_be_visible()
    expect(panel).to_contain_text(tins.strftime("%H:%M · %d/%m/%Y"))
    expect(bell).to_have_accessible_name("Thông báo, 2 tin chưa đọc")
    assert page.url.endswith("/thi-truong")
    page.keyboard.press("Escape")            # về danh sách, focus dòng vừa xem
    expect(panel.get_by_role("listitem").first.get_by_role("button")).to_be_focused()
    panel.get_by_role("button", name="Đánh dấu tất cả đã đọc").click()
    expect(bell).to_have_accessible_name("Thông báo")
    panel.get_by_role("button", name="Chưa đọc", exact=True).click()
    expect(panel).to_contain_text("Bạn đã đọc hết thông báo trong mục này.")
    panel.get_by_role("button", name="Hoàn tác").click()
    expect(bell).to_have_accessible_name("Thông báo, 2 tin chưa đọc")
    expect(panel.get_by_role("listitem")).to_have_count(2)     # tin đã đọc trước đó giữ nguyên
    page.keyboard.press("Escape")
    expect(panel).to_be_hidden()
    expect(bell).to_be_focused()
    _open(page)
    panel.get_by_role("link", name="Xem tất cả thông báo").click()
    expect(page).to_have_url(re.compile("/thong-bao$"))
    expect(panel).to_be_hidden()
    _open(page)
    panel.get_by_role("link", name="Cài đặt thông báo").click()
    expect(page).to_have_url(re.compile("/tai-khoan/thong-bao$"))


def test_loi_tai_va_loi_doc_het(page: Page, tins: datetime) -> None:
    broken = {"on": True}
    page.route(re.compile(r"/api/notifications(\?.*)?$|/read-all$"),
               lambda r: r.fulfill(status=500, content_type="application/json", body="{}") if broken["on"] else r.fallback())
    page.goto("/thi-truong")
    page.locator("header").get_by_role("button", name=re.compile("^Thông báo")).click()
    panel = page.get_by_role("dialog", name="Thông báo", exact=True)
    expect(panel.get_by_role("alert")).to_contain_text("Chưa tải được thông báo.")
    panel.get_by_role("button", name="Đánh dấu tất cả đã đọc").click()
    expect(panel).to_contain_text("Chưa đánh dấu được. Thử lại sau.")
    broken["on"] = False
    panel.get_by_role("button", name="Thử lại").click()
    expect(panel.get_by_role("listitem")).to_have_count(7)


@pytest.mark.parametrize("theme", ["dark", "light"])
def test_vua_man_hinh(page: Page, web_url: str, tins: datetime, theme: str) -> None:
    page.context.add_cookies([{"name": "wyckoff_theme", "value": theme, "url": web_url}])
    page.goto("/thi-truong")
    for width, height in [(320, 600), (390, 844), (640, 800), (768, 1024), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        _, panel = _open(page)
        page.wait_for_timeout(200)           # hết hiệu ứng mở
        box = panel.bounding_box()
        assert box and box["x"] >= 0 and box["x"] + box["width"] <= width and box["y"] + box["height"] <= height, (width, box)
        assert panel.evaluate("el => el.scrollWidth <= el.clientWidth"), width
        page.keyboard.press("Escape")
        expect(panel).to_be_hidden()
