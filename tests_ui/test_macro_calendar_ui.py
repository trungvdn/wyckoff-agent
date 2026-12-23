"""Lịch công bố trang Vĩ mô Việt Nam (#83): kỳ sắp công bố theo quy tắc ước tính, số vừa công bố ở tab Lịch, bấm dòng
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
    cards = page.locator("button[data-item]")                                  # dòng chỉ số ở tab Chỉ số
    cards.filter(has_text="Lãi suất tái cấp vốn").click()                      # đổi sang chỉ số khác trước
    cpi = cards.filter(has_text="CPI so cùng kỳ")
    expect(cpi).to_have_attribute("aria-pressed", "false")

    page.get_by_role("tab", name="Lịch", exact=True).click()
    expect(page).to_have_url(re.compile(r"\?muc=lich&chi-so=vn_refi_rate$"))
    upcoming, recent = page.get_by_role("region", name="Sắp công bố"), page.get_by_role("region", name="Vừa công bố")
    row = upcoming.get_by_role("listitem").filter(has_text="CPI").first
    expect(row).to_contain_text("Ngày ước tính")
    row.get_by_role("button", expanded=False).click()                          # mở ngay tại chỗ: ý nghĩa và các kỳ gần nhất
    expect(row).to_contain_text("2 kỳ gần nhất, từ 3,10% tới 3,30%")
    star = row.get_by_role("button", name=re.compile("^Theo dõi CPI"))
    star.click()
    expect(row.get_by_role("button", name=re.compile("^Bỏ theo dõi CPI"))).to_have_attribute("aria-pressed", "true")

    done = recent.get_by_role("listitem").filter(has_text="3,30%")
    expect(done).to_contain_text("Kỳ trước 3,10%")
    done.get_by_role("button", name=re.compile("^CPI")).click()
    expect(chi_so).to_have_attribute("aria-selected", "true")
    expect(cpi).to_have_attribute("aria-pressed", "true")


def test_lich_kem_khu_vuc_kia_va_dong_thoi_gian(page: Page, cpi_data) -> None:
    page.goto("/thi-truong/vi-mo?muc=lich")
    upcoming = page.get_by_role("region", name="Sắp công bố")
    expect(upcoming.get_by_role("listitem").first).to_be_visible()
    expect(upcoming).not_to_contain_text("FOMC")
    # bấm một mốc của làn Mỹ: tự kèm lịch Mỹ và mở đúng dòng
    mark = page.get_by_role("group", name="Lịch Mỹ").get_by_role("button").last
    if mark.count():
        mark.click()
        expect(page.get_by_role("checkbox", name="Kèm lịch Mỹ")).to_be_checked()
    page.get_by_role("checkbox", name="Chỉ sự kiện lớn").check()
    expect(upcoming).not_to_contain_text("PMI")
