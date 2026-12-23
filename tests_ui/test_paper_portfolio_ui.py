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


def test_the_can_xem_lai_an_khi_khong_con_viec(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    card = page.get_by_role("region", name="Cần xem lại")
    expect(card.get_by_role("button", name="Đặt cho DEMO")).to_be_visible()
    status = page.evaluate("""body => fetch('/api/paper/rules', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body)}).then(r => r.status)""", {"symbol": "DEMO", "kind": "loss_pct", "value": 90, "side": "loss"})
    assert status == 201
    page.reload()
    expect(page.get_by_role("button", name="DEMO", exact=True)).to_be_visible()
    expect(card).to_have_count(0)


def test_tai_loi_giu_so_cu_va_thu_lai(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    group = page.get_by_role("button", name="DEMO", exact=True)
    expect(group).to_be_visible()
    page.route("**/api/paper/portfolio*", lambda r: r.abort())
    menu = page.get_by_role("navigation", name="Trang")
    for tab, path in (("Lịch sử", "lich-su"), ("Danh mục", "danh-muc")):
        link = menu.get_by_role("group", name="Mục con Đầu tư giả lập").get_by_role("link", name=tab)
        for _ in range(10):      # trang chưa gắn xong sự kiện thì lần rê đầu không mở menu con: rê ra rồi rê lại
            page.mouse.move(700, 700)
            menu.get_by_role("link", name="Đầu tư giả lập").hover()
            page.wait_for_timeout(200)
            if link.is_visible():
                break
        link.click()
        page.wait_for_url(f"**{PATH}/{path}")
        expect(page).to_have_title(re.compile(tab))      # menu con tự đóng khi trang đổi xong, rê trước lúc đó thì bị đóng
    alert = page.get_by_role("alert").filter(has_text="Chưa cập nhật được danh mục")
    expect(alert).to_be_visible()
    expect(group).to_be_visible()
    page.unroute("**/api/paper/portfolio*")
    alert.get_by_role("button", name="Thử lại").click()
    expect(alert).to_have_count(0)


def test_can_ty_trong_mo_phieu_dien_san_va_luu(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    page.get_by_role("tab", name="Cân tỷ trọng").click()
    card = page.get_by_role("region", name="Đặt tỷ trọng bạn muốn")
    expect(card).to_contain_text("Giữ nguyên")
    expect(card.get_by_role("button", name="Xem lại lệnh")).to_be_disabled()
    box = card.get_by_role("textbox", name="Tỷ trọng muốn giữ của DEMO, phần trăm")
    box.fill("0")
    box.press("Enter")
    expect(card.get_by_role("button", name="Bán 200 cp DEMO")).to_be_enabled()
    card.get_by_role("button", name="Về như hiện tại").click()
    expect(card.get_by_role("button", name="Xem lại lệnh")).to_be_disabled()
    box.fill("0")
    box.press("Enter")
    card.get_by_role("button", name="Xem lại 1 lệnh").click()
    page.wait_for_url(re.compile(rf"{PATH}\?.*ma=DEMO"))
    expect(page.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()
    expect(page.get_by_role("textbox", name="Khối lượng (cổ phiếu)")).to_have_value("200")
    page.goto(f"{PATH}/danh-muc")                                            # tỷ trọng đã lưu lúc mở phiếu, chưa có lệnh nào được đặt
    page.get_by_role("tab", name="Cân tỷ trọng").click()
    expect(box).to_have_value("0")
    expect(card.get_by_role("button", name="Bán 200 cp DEMO")).to_be_visible()


def test_thu_kich_ban_keo_muc_va_tai_loi(holding: Page) -> None:
    page = holding
    page.route("**/api/paper/scenario*", lambda r: r.abort())
    page.goto(f"{PATH}/danh-muc")
    page.get_by_role("tab", name="Thử kịch bản").click()
    alert = page.get_by_role("alert").filter(has_text="Không tính được kịch bản")
    expect(alert).to_be_visible()
    page.unroute("**/api/paper/scenario*")
    alert.get_by_role("button", name="Thử lại").click()
    card = page.get_by_role("region", name="Nếu VN-Index thay đổi")
    expect(card).to_be_visible()
    expect(page.get_by_role("region", name="Các mã có đi cùng nhau không")).to_contain_text("Cần giữ từ hai mã")
