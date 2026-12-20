"""Lịch công bố trang Vĩ mô Việt Nam (#83): kỳ sắp công bố theo quy tắc ước tính, số vừa công bố ở tab Lịch công bố, bấm dòng
để sang tab Chỉ số xem biểu đồ của chỉ số đó."""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from playwright.sync_api import Page, expect

from wyckoff.db import open_database
from wyckoff.macro import MacroStore, Observation, period_end


@pytest.fixture(scope="module")
def cpi_data(server_env: dict[str, str]) -> None:
    """CPI hai tháng gần nhất, số mới nhất công bố hôm qua (theo ngày của máy chủ test, không gọi mạng). Thêm một mức lãi
    suất tái cấp vốn công bố từ 2023 (ngoài mục Vừa công bố 30 ngày): dòng chỉ số không có số liệu bị khóa (#234), test
    cần một dòng khác CPI bấm được."""
    today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
    last = today.replace(day=1) - timedelta(days=1)             # cuối tháng trước
    prev = last.replace(day=1) - timedelta(days=1)
    yesterday = (today - timedelta(days=1)).isoformat()
    obs = [Observation("vn_cpi_yoy", period_end(prev.year, prev.month), 3.1, "nso", published=yesterday),
           Observation("vn_cpi_yoy", period_end(last.year, last.month), 3.3, "nso", published=yesterday),
           Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-19")]
    MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"])).save(obs, fetched=yesterday)


def test_lich_cong_bo_va_bam_dong_xem_bieu_do(page: Page, cpi_data) -> None:
    page.goto("/thi-truong/vi-mo")
    chi_so = page.get_by_role("tab", name="Chỉ số")
    chi_so.click()
    cards = page.locator("button[aria-pressed][aria-controls]")                               # dòng chỉ số ở tab Chỉ số
    cards.filter(has_text="Lãi suất tái cấp vốn").click()                      # đổi sang chỉ số khác trước
    cpi = cards.filter(has_text="CPI so cùng kỳ")
    expect(cpi).to_have_attribute("aria-pressed", "false")

    page.get_by_role("tab", name="Lịch công bố").click()
    expect(page).to_have_url(re.compile(r"\?muc=lich&chi-so=vn_refi_rate$"))
    block = page.get_by_role("region", name="Lịch công bố")
    expect(block).to_be_visible()
    upcoming = block.locator("tbody").filter(has_text="Sắp công bố")
    recent = block.locator("tbody").filter(has_text="Đã công bố")
    expect(upcoming.get_by_text("Ngày ước tính", exact=True).first).to_be_visible()
    expect(recent.get_by_text("3,30%", exact=True)).to_be_visible()

    # Lịch V3 mở chi tiết trước khi chuyển sang biểu đồ của kỳ công bố.
    recent.get_by_role("row").filter(has_text="3,30%").get_by_role("button", name="CPI").click()
    page.get_by_role("dialog").get_by_role("button", name="Xem phân tích CPI so cùng kỳ").click()
    expect(chi_so).to_have_attribute("aria-selected", "true")
    expect(cpi).to_have_attribute("aria-pressed", "true")
