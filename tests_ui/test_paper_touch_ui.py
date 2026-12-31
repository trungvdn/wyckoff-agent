"""Đầu tư giả lập (#85) trên điện thoại và iPad: nút Hủy lệnh, cột Lãi lỗ trong tầm nhìn, ô nhập không làm iOS phóng to trang."""
from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterator
from datetime import date, datetime

import pytest
from playwright.sync_api import Browser, Page, expect

PATH = "/dau-tu-gia-lap"
PHONE = {"width": 390, "height": 844}
TABLET = {"width": 820, "height": 1180}


@pytest.fixture
def touch(page: Page, browser: Browser, web_url: str, api_url: str, paid_state: dict, server_env: dict[str, str],
          request: pytest.FixtureRequest) -> Iterator[Callable[[dict], Page]]:
    """Tài khoản thử: đã mua 200, bán 100 DEMO, một lệnh mua đang chờ. Mở trang bằng màn cảm ứng theo khổ yêu cầu."""
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    store = PaperStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), "demo@example.test", load_paper_config(), load_holidays())
    store.reset(datetime(2026, 11, 20, 9, 0, tzinfo=TZ))
    for day, side, qty in ((23, "buy", 200), (27, "sell", 100)):
        store.place("DEMO", "HOSE", side, "LO", 27.0, qty, ref_k=28.0, now=datetime(2026, 11, day, 8, 30, tzinfo=TZ))
        bar = MinuteBar(datetime(2026, 11, day, 9, 15, tzinfo=TZ), 27.0, 27.0, 27.0, 27.0, 50_000)
        store.settle_session(date(2026, 11, day), "DEMO", [bar], now=datetime(2026, 11, day, 15, 30, tzinfo=TZ))
    store.place("DEMO", "HOSE", "buy", "LO", 27.0, 100, ref_k=28.0, now=datetime.now(TZ))
    conf = next(m for m in request.config.pluginmanager.get_plugins() if hasattr(m, "_new_context") and hasattr(m, "_login"))
    opened = []

    def open_page(size: dict) -> Page:
        ctx = conf._new_context(browser, web_url, api_url, storage_state=paid_state, has_touch=True, is_mobile=True)
        opened.append(ctx)
        pg = ctx.new_page()
        pg.set_viewport_size(size)
        return pg

    yield open_page
    for ctx in opened:
        conf._close(ctx)
    store.reset(datetime.now(TZ))


def test_dien_thoai_huy_lenh_cho_khong_phai_cuon_ngang(touch: Callable[[dict], Page]) -> None:
    page = touch(PHONE)
    page.goto(f"{PATH}?ma=DEMO")
    page.get_by_role("tab", name="Danh mục", exact=True).tap()
    page.get_by_role("tab", name=re.compile("^Chờ khớp")).tap()
    cancel = page.get_by_role("button", name=re.compile("^Hủy lệnh mua DEMO"))
    expect(cancel).to_have_count(1)
    expect(cancel).to_be_in_viewport(ratio=1)
    cancel.tap()
    expect(page.get_by_role("dialog").filter(has_text="DEMO")).to_be_visible()


def test_ipad_doc_thay_cot_lai_lo_o_lich_su(touch: Callable[[dict], Page]) -> None:
    page = touch(TABLET)
    page.goto(f"{PATH}/lich-su")
    row = page.get_by_role("row", name=re.compile("^Thương vụ DEMO"))
    row.scroll_into_view_if_needed()
    expect(row.get_by_role("cell").last).to_be_in_viewport(ratio=1)


def test_o_nhap_du_16px_tren_man_cam_ung(touch: Callable[[dict], Page]) -> None:
    page = touch(PHONE)
    page.goto(f"{PATH}/bang-gia")
    expect(page.get_by_role("searchbox", name="Tìm mã hoặc tên công ty")).to_have_css("font-size", "16px")
    page.goto(f"{PATH}/lich-su")
    expect(page.get_by_role("combobox", name="Lọc theo mã")).to_have_css("font-size", "16px")


def test_nut_phut_ngay_nam_trong_the_chi_so(touch: Callable[[dict], Page], api_url: str, web_url: str) -> None:
    page = touch(PHONE)

    def stale(route) -> None:
        body = route.fetch(url=api_url + route.request.url[len(web_url):]).json()
        for c in body["indices"]:
            c.update(stale=True, total_value=25_865_000_000_000, value_estimated=True, breadth_session="2026-12-30",
                     breadth={"advances": 143, "declines": 150, "unchanged": 60, "ceilings": 2, "floors": 1})
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))

    page.route("**/api/market/indices-intraday*", stale)
    page.goto(f"{PATH}/bang-gia")
    card = page.get_by_role("article", name="VNINDEX")
    expect(card).to_contain_text("Chưa cập nhật")
    box, button = card.bounding_box(), card.get_by_role("button", name="Ngày").bounding_box()
    assert box and button and button["x"] + button["width"] <= box["x"] + box["width"]
