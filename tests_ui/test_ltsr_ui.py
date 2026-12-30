"""Mẫu hình LTSR ở trang Phương pháp Wyckoff và trang Lọc cổ phiếu (docs/ltsr.md): link `?mau-hinh=1` mở tab và lớp vẽ, lớp tắt được,
trạng thái trống, khung tuần, màn hình hẹp. Nến của mã LTX là chuỗi dựng tay của `tests/test_ltsr.py`, ghi vào thư mục cache tạm."""
from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Iterator

import pytest
from playwright.sync_api import Page, expect

SYMBOL = "LTX"


@pytest.fixture(autouse=True, scope="module")
def candles(server_env: dict[str, str]) -> Iterator[None]:
    from tests.test_ltsr import PREFIX, P0, QUICK, T0, bar, frame, t1
    from wyckoff.data.cache import cache_path

    # 200 phiên đi ngang phía trước cho đủ lịch sử, rồi đúng chuỗi V-Reversal của test engine
    lead = [bar(56.0 + 0.3 * (k % 3), v=1_000_000) for k in range(200)]
    df = frame([*lead, *PREFIX, T0, t1(), QUICK, bar(P0 + 0.6, v=900_000)], start="2025-10-01")
    f = Path(cache_path(server_env["WYCKOFF_CACHE_DIR"], SYMBOL))
    f.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(f)
    yield
    for _ in range(40):                                    # Windows: server có thể còn đang đọc file
        try:
            f.unlink()
            break
        except PermissionError:
            time.sleep(.1)


def _open(page: Page, path: str, width: int = 1440, height: int = 900) -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto(path)
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()


def _layer(page: Page):
    return page.get_by_role("button", name="Mẫu hình", exact=True)


def test_link_mo_san_tab_va_lop_ve(page: Page) -> None:
    _open(page, f"/co-phieu/{SYMBOL}?mau-hinh=1")
    expect(page.get_by_role("tab", name="Mẫu hình", exact=True)).to_have_attribute("aria-selected", "true")
    panel = page.get_by_role("tabpanel")
    expect(panel.get_by_role("heading", name="Đã xác nhận")).to_be_visible()
    expect(panel).to_contain_text("Không có ở mẫu hình này: Kiểm tra lại vùng đáy")
    expect(panel).to_contain_text("không phải mẫu hình Wyckoff kinh điển")
    legend = panel.get_by_label("Ký hiệu trên biểu đồ")
    assert legend.locator("dt").all_inner_texts() == ["T", "SO", "R", "ST", "C"]
    expect(panel).to_contain_text("Kiểm thử chưa cho thấy mẫu hình này có lợi thế")
    expect(_layer(page)).to_have_attribute("aria-pressed", "true")
    panel.get_by_text("Chi tiết kỹ thuật").click()
    expect(panel.get_by_text("Cách chấm điểm")).to_be_visible()
    # Người dùng tắt lớp vẽ thì đổi tab không tự bật lại
    _layer(page).click()
    expect(_layer(page)).to_have_attribute("aria-pressed", "false")
    page.get_by_role("tab", name="Tổng quan", exact=True).click()
    page.get_by_role("tab", name="Mẫu hình", exact=True).click()
    expect(_layer(page)).to_have_attribute("aria-pressed", "false")


def test_mac_dinh_khong_ve_mau_hinh(page: Page) -> None:
    _open(page, f"/co-phieu/{SYMBOL}")
    expect(page.get_by_role("tab", name="Tổng quan", exact=True)).to_have_attribute("aria-selected", "true")
    expect(_layer(page)).to_have_attribute("aria-pressed", "false")
    _layer(page).click()
    expect(_layer(page)).to_have_attribute("aria-pressed", "true")


def test_ma_khong_co_mau_hinh(page: Page) -> None:
    _open(page, "/co-phieu/DEMO?mau-hinh=1")
    expect(page.get_by_role("tabpanel")).to_contain_text(re.compile(r"DEMO chưa có mẫu hình LTSR ở phiên \d{2}/\d{2}/\d{4}"))
    expect(_layer(page)).to_be_disabled()


@pytest.mark.parametrize("width", [1440, 1280, 390])
def test_nam_tab_khong_tran(page: Page, width: int) -> None:
    _open(page, f"/co-phieu/{SYMBOL}?mau-hinh=1", width, 844)
    if width < 700:
        page.locator("[data-view-id=analysis]").click()
    tab = page.get_by_role("tab", name="Mẫu hình", exact=True)
    expect(tab).to_be_visible()
    assert page.evaluate("() => { const t = document.querySelector('[role=tab]').parentElement; return t.scrollWidth <= t.clientWidth + 1; }")
    assert page.evaluate("() => document.documentElement.scrollWidth <= document.documentElement.clientWidth")
