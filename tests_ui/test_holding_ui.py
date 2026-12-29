"""Thử nắm giữ `/thu-nam-giu` (docs/holding-test.md): đổi mã, thời gian giữ, số tiền, mức lỗ chịu được, chọn ngày mua, mã chưa đủ
dữ liệu, lỗi mạng, điện thoại. Giá tổng hợp ghi tạm vào cache của máy chủ test, xong thì gỡ."""
from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Iterator

import numpy as np
import pandas as pd
import pytest
from playwright.sync_api import Locator, Page, expect

PATH = "/thu-nam-giu"


@pytest.fixture(autouse=True)
def prices(server_env: dict[str, str]) -> Iterator[None]:
    cache, files = Path(server_env["WYCKOFF_CACHE_DIR"]), []
    for symbol, seed, n in (("AAA", 1, 900), ("HPG", 5, 900), ("BBB", 2, 700), ("MOI", 3, 100), ("VNINDEX", 4, 900)):
        c = 20 * np.exp(np.cumsum(np.random.default_rng(seed).normal(0.0002, 0.02, n)))
        df = pd.DataFrame({"open": c, "high": c, "low": c, "close": c, "volume": 1e6}, index=pd.bdate_range(end="2026-12-23", periods=n, name="date"))
        files.append(cache / f"{symbol}_1D.csv")
        df.to_csv(files[-1])
    yield
    for f in files:                      # Windows: máy chủ có thể đang đọc file, thử lại vài lần
        for _ in range(50):
            try:
                f.unlink(missing_ok=True)
                break
            except PermissionError:
                time.sleep(0.1)


def _open(page: Page, symbol: str = "AAA") -> None:
    page.goto(f"{PATH}?ma={symbol}")
    expect(_kicker(page)).to_contain_text(symbol)


def _kicker(page: Page) -> Locator:
    """Dòng đầu khung kết quả: mã / thời gian giữ"""
    return page.get_by_role("region", name="Kết quả chính").get_by_text(re.compile("Lỗ sâu nhất"))


def _facts(page: Page) -> str:
    return page.locator("dl").inner_text()


def test_doi_tien_muc_lo_va_ngay_mua(page: Page) -> None:
    _open(page)
    cover, days = page.get_by_role("region", name="Kết quả chính"), page.get_by_role("slider", name="Ngày mua")
    expect(_kicker(page)).to_contain_text("Giữ 6 tháng")
    before = cover.inner_text()
    money = page.get_by_label("Vốn giả định, đồng")
    money.fill("100000000")
    expect(money).to_have_value("100.000.000")
    expect(cover).not_to_have_text(before)
    money.fill("5")                                                        # chưa đủ mức tối thiểu: báo, rời ô thì về số cũ
    expect(page.get_by_text("Từ 1.000.000")).to_be_visible()
    money.blur()
    expect(money).to_have_value("100.000.000")

    risk = page.get_by_role("region", name="Ngưỡng lỗ chịu được")
    risk.get_by_role("slider", name="Ngưỡng lỗ").fill("30")
    expect(risk).to_contain_text(re.compile(r"30%30\.000\.000"))
    expect(page.locator("dl")).to_contain_text("Chạm ngưỡng 30%")

    facts, quick = _facts(page), page.get_by_role("group", name="Chọn nhanh lần mua")
    expect(quick.get_by_role("button", name="Gần nhất")).to_have_attribute("aria-pressed", "true")
    quick.get_by_role("button", name="Tệ nhất").click()
    expect(page.locator("dl")).not_to_have_text(facts)
    at = int(days.get_attribute("aria-valuenow"))
    days.focus()
    page.keyboard.press("ArrowRight")
    expect(days).to_have_attribute("aria-valuenow", str(at + 1))
    # Rê chuột chỉ hiện số, bấm mới chọn ngày mua
    days.scroll_into_view_if_needed()
    box = days.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + 80)
    expect(days.get_by_text("Cuối kỳ")).to_be_visible()
    expect(days).to_have_attribute("aria-valuenow", str(at + 1))
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + 80)
    expect(days).not_to_have_attribute("aria-valuenow", str(at + 1))
    # Con số ở danh sách khớp với ngày đang chọn trên biểu đồ
    pct = re.search(r"kết quả ([+-]?[\d,]+)%", days.get_attribute("aria-valuetext")).group(1)
    assert f"{pct}%" in _facts(page)


def test_doi_ma_va_thoi_gian_giu(page: Page) -> None:
    _open(page)
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="1 năm").click()
    expect(_kicker(page)).to_contain_text(re.compile("AAA.*Giữ 1 năm"))
    expect(page).to_have_url(re.compile(r"ma=AAA&phien=250"))
    page.get_by_role("table").get_by_role("button", name="1 tháng").click()
    expect(_kicker(page)).to_contain_text("Giữ 1 tháng")
    page.get_by_role("combobox").fill("BBB")
    page.get_by_role("option", name=re.compile("BBB")).click()
    expect(_kicker(page)).to_contain_text(re.compile("BBB.*Giữ 1 tháng"))
    page.reload()
    expect(_kicker(page)).to_contain_text(re.compile("BBB.*Giữ 1 tháng"))


def test_bam_muc_menu_ve_ma_cua_dia_chi(page: Page) -> None:
    """Đổi mã trong trang rồi bấm mục menu (mang mã HPG): trang phải theo địa chỉ, số tiền đang nhập vẫn còn."""
    _open(page, "HPG")
    page.get_by_label("Vốn giả định, đồng").fill("70000000")
    page.get_by_role("combobox").fill("BBB")
    page.get_by_role("option", name=re.compile("BBB")).click()
    expect(_kicker(page)).to_contain_text("BBB")
    nav = page.get_by_role("navigation", name="Trang")
    nav.get_by_role("link", name="Công cụ", exact=True).hover()
    nav.get_by_role("link", name="Thử nắm giữ").click()
    expect(_kicker(page)).to_contain_text("HPG")
    expect(page.get_by_label("Vốn giả định, đồng")).to_have_value("70.000.000")


def test_quay_lai_dung_ma_vua_xem(page: Page) -> None:
    _open(page, "HPG")
    page.get_by_role("combobox").fill("BBB")
    page.get_by_role("option", name=re.compile("BBB")).click()
    expect(_kicker(page)).to_contain_text("BBB")
    page.get_by_role("navigation", name="Trang").get_by_role("link", name="Kiến thức", exact=True).click()
    page.wait_for_url(lambda url: PATH not in url)
    page.go_back()
    expect(page).to_have_url(re.compile("ma=BBB"))
    expect(_kicker(page)).to_contain_text("BBB")


def test_sua_chu_so_o_giua_giu_con_tro(page: Page) -> None:
    _open(page)
    money = page.get_by_label("Vốn giả định, đồng")
    money.focus()
    money.evaluate("e => e.setSelectionRange(1, 1)")                       # 5|0.000.000
    page.keyboard.type("12")
    expect(money).to_have_value("5.120.000.000")
    assert money.evaluate("e => e.selectionStart") == 4                    # 5.12|0.000.000


def test_gia_khong_xuong_duoi_gia_mua(page: Page) -> None:
    _open(page)
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="1 tháng").click()
    expect(_kicker(page)).to_contain_text("Giữ 1 tháng")
    page.get_by_role("button", name="Tốt nhất").click()
    expect(page.locator("dl")).not_to_contain_text("phiên 0")


def test_so_tien_khong_gui_len_may_chu(page: Page) -> None:
    urls: list[str] = []
    page.on("request", lambda r: urls.append(r.url + (r.post_data or "")))
    _open(page)
    page.get_by_label("Vốn giả định, đồng").fill("123456789")
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="3 tháng").click()
    expect(_kicker(page)).to_contain_text("Giữ 3 tháng")
    assert any("/holding?sessions=60" in u for u in urls) and not any("123456789" in u for u in urls)


def test_ma_moi_len_san_va_ma_khong_co(page: Page) -> None:
    page.goto(f"{PATH}?ma=MOI")
    expect(page.get_by_role("heading", level=2)).to_contain_text("MOI chưa đủ dữ liệu để thử giữ 6 tháng")
    expect(page.get_by_text("mới có 100 phiên giá, cần thêm ít nhất 270 phiên")).to_be_visible()
    expect(page.get_by_text("Chọn một mã khác.")).to_be_visible()
    expect(page.get_by_text("thời gian giữ ngắn hơn")).to_have_count(0)
    page.goto(f"{PATH}?ma=KHONG")
    expect(page.get_by_text("Chưa có dữ liệu giá của mã KHONG.")).to_be_visible()


def test_loi_mang_giu_so_cu_va_noi_ro(page: Page) -> None:
    _open(page)
    page.route("**/holding?sessions=250", lambda r: r.abort())
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="1 năm").click()
    alert = page.locator("main, body").get_by_role("alert").filter(has_text="Không tải được")
    expect(alert).to_contain_text("vẫn là của AAA, giữ 6 tháng")
    page.route("**/holding?sessions=500", lambda r: None)                  # treo: đang tải lượt mới thì không còn báo lỗi cũ
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="2 năm").click()
    expect(alert).to_have_count(0)
    expect(page.locator("[aria-busy=true]")).to_have_count(1)
    page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="1 năm").click()
    expect(alert).to_have_count(1)
    page.unroute("**/holding?sessions=250")
    alert.get_by_role("button", name="Thử lại").click()
    expect(_kicker(page)).to_contain_text("Giữ 1 năm")
    expect(alert).to_have_count(0)


def test_menu_va_dien_thoai(page: Page) -> None:
    _open(page)
    nav = page.get_by_role("navigation", name="Trang")
    nav.get_by_role("link", name="Công cụ", exact=True).hover()
    expect(nav.get_by_role("group", name="Mục con Công cụ").get_by_role("link", name="Thử nắm giữ")).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    page.reload()
    expect(page.get_by_role("slider", name="Ngày mua")).to_be_visible()
    for width in (390, 320):
        page.set_viewport_size({"width": width, "height": 844})
        page.wait_for_function("document.documentElement.scrollWidth <= innerWidth", timeout=3000)      # biểu đồ vẽ lại theo khung mới
    six = page.get_by_role("group", name="Thời gian giữ").get_by_role("button", name="6 tháng")
    assert six.evaluate("e => e.getClientRects().length === 1 && e.scrollHeight <= 44")          # nhãn không gãy dòng
