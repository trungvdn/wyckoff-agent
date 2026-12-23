"""Tab Danh mục của Đầu tư giả lập (#85): trạng thái trống, mở một mã, đặt quy tắc bán, sang Đặt lệnh, tải lỗi."""
from __future__ import annotations

import re
from collections.abc import Iterator
from datetime import date, datetime

import pytest
from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"


@pytest.fixture
def holding(page: Page, server_env: dict[str, str]) -> Iterator[Page]:
    """Tài khoản thử đang giữ 200 DEMO, chưa có quy tắc bán."""
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    store = PaperStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), "demo@example.test", load_paper_config(), load_holidays())
    store.reset(datetime(2026, 11, 20, 9, 0, tzinfo=TZ))
    day = date(2026, 11, 23)
    store.place("DEMO", "HOSE", "buy", "LO", 27.0, 200, ref_k=28.0, now=datetime(2026, 11, 23, 8, 30, tzinfo=TZ))
    bar = MinuteBar(datetime(2026, 11, 23, 9, 15, tzinfo=TZ), 27.0, 27.0, 27.0, 27.0, 50_000)
    store.settle_session(day, "DEMO", [bar], now=datetime(2026, 11, 23, 15, 30, tzinfo=TZ))
    yield page
    store.reset(datetime.now(TZ))


def test_chua_giu_ma_nao(page: Page) -> None:
    page.goto(f"{PATH}/danh-muc")
    expect(page.get_by_text("Bạn chưa giữ mã nào")).to_be_visible()
    page.get_by_role("link", name="Đặt lệnh mua").click()
    page.wait_for_url(f"**{PATH}")


def test_mo_ma_dat_quy_tac_roi_sang_dat_lenh(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    expect(page.get_by_role("region", name="Cần xem lại")).to_contain_text("DEMO chưa có quy tắc chốt lỗ")
    expect(page.get_by_text("-0%", exact=True)).to_have_count(0)
    page.get_by_role("button", name="DEMO", exact=True).click()
    detail = page.get_by_role("region", name="Chi tiết vị thế DEMO")
    expect(detail).to_contain_text("Bán được ngay")
    expect(detail).to_contain_text("200 cp")
    page.get_by_role("button", name="Đặt cho DEMO").click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    detail.get_by_role("button", name="Bán", exact=True).click()
    page.wait_for_url(re.compile(rf"{PATH}(\?|$)"))
    expect(page.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()


def test_tai_loi_giu_so_cu_va_thu_lai(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    group = page.get_by_role("button", name="DEMO", exact=True)
    expect(group).to_be_visible()
    page.route("**/api/paper/portfolio*", lambda r: r.abort())
    menu = page.get_by_role("navigation", name="Trang")
    for tab, path in (("Lịch sử", "lich-su"), ("Danh mục", "danh-muc")):
        menu.get_by_role("link", name="Đầu tư giả lập").hover()
        menu.get_by_role("group", name="Mục con Đầu tư giả lập").get_by_role("link", name=tab).click()
        page.wait_for_url(f"**{PATH}/{path}")
    alert = page.get_by_role("alert").filter(has_text="Chưa cập nhật được danh mục")
    expect(alert).to_be_visible()
    expect(group).to_be_visible()
    page.unroute("**/api/paper/portfolio*")
    alert.get_by_role("button", name="Thử lại").click()
    expect(alert).to_have_count(0)
