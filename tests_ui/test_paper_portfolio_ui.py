"""Tab Danh mục của Đầu tư giả lập (#85): trạng thái trống, quy tắc bán, ẩn số tiền, cân tỷ trọng, kịch bản, tải lỗi."""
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


def test_dat_sua_xoa_quy_tac_roi_sang_dat_lenh(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    detail = page.get_by_role("region", name="Chi tiết vị thế DEMO")      # mã tỷ trọng lớn nhất mở sẵn
    expect(detail).to_contain_text("200 cp")
    expect(detail).to_contain_text("Chưa đặt quy tắc bán.")
    expect(page.get_by_text("-0%", exact=True)).to_have_count(0)
    detail.get_by_role("button", name="Thêm quy tắc bán cho DEMO").click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    status = page.evaluate("""body => fetch('/api/paper/rules', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body)}).then(r => r.status)""", {"symbol": "DEMO", "kind": "loss_pct", "value": 90, "side": "loss"})
    assert status == 201
    page.reload()
    detail.get_by_role("button", name="Sửa quy tắc Chốt lỗ -90% của DEMO, theo dõi").click()
    dialog.get_by_role("button", name="Xóa quy tắc").click()
    dialog.get_by_role("button", name="Xóa", exact=True).click()
    expect(dialog).to_have_count(0)
    expect(detail).to_contain_text("Chưa đặt quy tắc bán.")
    detail.get_by_role("button", name="Bán", exact=True).click()
    page.wait_for_url(re.compile(rf"{PATH}(\?|$)"))
    expect(page.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()


def test_dong_mo_chi_tiet_doi_so_phien_va_sap_xep(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    table = page.get_by_role("table", name="Cổ phiếu đang giữ")
    row = table.get_by_role("button", name="Chi tiết DEMO")
    detail = page.get_by_role("region", name="Chi tiết vị thế DEMO")
    expect(row).to_have_attribute("aria-expanded", "true")
    detail.get_by_role("button", name="90 phiên").click()
    expect(detail.get_by_role("img", name=re.compile("^Giá đóng cửa và khối lượng 90 phiên của DEMO"))).to_be_visible()
    row.click()
    expect(detail).to_have_count(0)
    page.get_by_role("region", name="Phân bổ tài sản").get_by_role("button", name=re.compile("^DEMO ")).click()
    expect(detail).to_be_visible()
    table.get_by_role("cell", name=re.compile(r"^200$")).click()      # bấm đâu trên dòng cũng đóng, mở được
    expect(detail).to_have_count(0)
    head = table.get_by_role("columnheader", name="Sắp xếp theo Tỷ trọng")
    expect(head).to_have_attribute("aria-sort", "descending")
    page.get_by_role("button", name="Chuyển sang tăng dần").click()
    expect(head).to_have_attribute("aria-sort", "ascending")
    page.get_by_role("combobox", name="Sắp xếp theo").select_option(label="Mã cổ phiếu")
    expect(table.get_by_role("columnheader", name="Sắp xếp theo Mã cổ phiếu")).to_have_attribute("aria-sort", "ascending")


def test_an_so_tien_va_thu_gon_nho_qua_tai_lai(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    amount = page.get_by_role("region", name="Tổng tài sản ròng").get_by_text(re.compile(r"^[\d.]+\sđ$")).first
    expect(amount).to_have_css("filter", "none")
    page.get_by_role("button", name="Ẩn số tiền ở trang Danh mục").click()
    expect(amount).to_have_css("filter", "blur(8px)")
    page.get_by_role("button", name="Thu gọn").click()
    expect(amount).to_be_hidden()
    expect(page.get_by_role("table", name="Cổ phiếu đang giữ")).to_be_visible()
    page.reload()
    expect(page.get_by_role("button", name="Tổng quan")).to_be_visible()
    page.get_by_role("button", name="Tổng quan").click()
    expect(amount).to_have_css("filter", "blur(8px)")


def test_lua_chon_da_luu_ap_dung_truoc_khi_ve(holding: Page) -> None:
    """Chặn JavaScript của app: chỉ còn HTML server dựng và script trong <head>, số tiền vẫn phải mờ, tổng quan vẫn thu gọn."""
    page = holding
    page.route(re.compile(r"/_next/static/.*\.js"), lambda r: r.abort())
    page.goto(f"{PATH}/danh-muc")
    expect(page.get_by_role("region", name="Tổng tài sản ròng")).to_be_visible()
    page.evaluate("localStorage.setItem('paper-portfolio-masked', '1'); localStorage.setItem('paper-portfolio-collapsed', '1')")
    page.reload()
    expect(page.locator("#danh-muc-tong-quan")).to_be_hidden()
    expect(page.get_by_role("region", name="Chi tiết vị thế DEMO").get_by_text("200 cp")).to_have_css("filter", "blur(8px)")


def test_phan_bo_mo_tien_kha_dung(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    page.get_by_role("region", name="Phân bổ tài sản").get_by_role("button", name=re.compile("^Tiền ")).click()
    dialog = page.get_by_role("dialog", name="Tiền khả dụng")
    expect(dialog).to_contain_text("Không có tiền bị phong tỏa")
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)


def test_tai_loi_giu_so_cu_va_thu_lai(holding: Page) -> None:
    page = holding
    page.goto(f"{PATH}/danh-muc")
    group = page.get_by_role("region", name="Chi tiết vị thế DEMO")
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
    page.get_by_role("button", name="Cân tỷ trọng").click()
    card = page.get_by_role("region", name="Tỷ trọng mục tiêu")
    side = page.get_by_role("region", name="Kiểm tra phương án")
    review = side.get_by_role("button", name="Xem lại")
    expect(card).to_contain_text("Giữ nguyên")
    expect(review).to_be_disabled()
    box = card.get_by_role("textbox", name="Tỷ trọng mục tiêu của DEMO, phần trăm")
    box.fill("0")
    box.press("Enter")
    expect(card).to_contain_text("Bán 200")
    expect(side).to_contain_text("1 thay đổi dự kiến")
    card.get_by_role("button", name="Đặt lại").click()
    expect(review).to_be_disabled()
    box.fill("0")
    box.press("Enter")
    expect(review).to_be_enabled()
    review.click()
    dialog = page.get_by_role("dialog", name="Phương án dự kiến")
    expect(dialog).to_contain_text("Bán 200 cp")
    dialog.get_by_role("button", name="Mở phiếu bán DEMO").click()
    page.wait_for_url(re.compile(rf"{PATH}\?.*ma=DEMO"))
    expect(page.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()
    expect(page.get_by_role("textbox", name="Khối lượng (cổ phiếu)")).to_have_value("200")
    page.goto(f"{PATH}/danh-muc")                                            # tỷ trọng đã lưu lúc mở phiếu, chưa có lệnh nào được đặt
    page.get_by_role("button", name="Cân tỷ trọng").click()
    expect(box).to_have_value("0")
    expect(card).to_contain_text("Bán 200")


def test_thu_kich_ban_keo_muc_va_tai_loi(holding: Page) -> None:
    page = holding
    page.route("**/api/paper/scenario*", lambda r: r.abort())
    page.goto(f"{PATH}/danh-muc")
    page.get_by_role("button", name="Thử kịch bản").click()
    alert = page.get_by_role("alert").filter(has_text="Không tính được kịch bản")
    expect(alert).to_be_visible()
    page.unroute("**/api/paper/scenario*")
    alert.get_by_role("button", name="Thử lại").click()
    card = page.get_by_role("region", name="Nếu VN-Index thay đổi")
    expect(card).to_be_visible()
    expect(page.get_by_role("region", name="Các mã biến động cùng nhau?")).to_contain_text("Cần giữ từ hai mã")
    table = page.get_by_role("table", name="Cổ phiếu đang giữ")
    expect(table).to_be_hidden()
    page.get_by_role("button", name="Về bảng vị thế").click()
    expect(table).to_be_visible()
    expect(card).to_be_hidden()
