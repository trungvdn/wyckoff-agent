"""Trang Tạo giải nhóm /giai-dau/nhom/tao (#102): thẻ mời xem trước đổi theo form, huy hiệu, hộp luật, xác nhận rồi hiện mã
mời, lỗi tại ô, hỏi biệt danh, hết lượt tạo."""
from __future__ import annotations

import re
from collections.abc import Iterator

import pytest
from playwright.sync_api import Page, expect

URL = "/giai-dau/nhom/tao"


@pytest.fixture
def clean(server_env: dict[str, str]) -> Iterator[None]:
    """Không có giải hay biệt danh nào trước và sau test."""
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    db, hol = open_database(server_env["WYCKOFF_DATABASE_URL"]), load_holidays()
    store = ContestStore(db, PaperStore(db, "job", load_paper_config(), hol), load_contest_config(), hol)

    def wipe() -> None:
        with store._connect(write=True) as c:
            for t in ("contest_standings", "contest_entries", "contests", "contest_profiles"):
                c.execute(f"DELETE FROM {t}")
    wipe()
    yield
    wipe()


def submit(page: Page):
    return page.get_by_role("button", name="Tạo giải và lấy mã mời")


def pick(page: Page, name: str | re.Pattern[str]) -> None:
    """Bấm ô chọn như người dùng (radio thật ẩn trong nhãn)."""
    radio = page.get_by_role("radio", name=name)
    page.locator("label").filter(has=radio).click()
    expect(radio).to_be_checked()


def leagues(page: Page) -> list[dict]:
    return page.evaluate("fetch('/api/leagues').then((r) => r.json())")["leagues"]


def confirm(page: Page) -> None:
    """Xác nhận tạo, chờ mã mời rồi vào sảnh chờ."""
    page.get_by_role("dialog", name="Xác nhận tạo giải nhóm").get_by_role("button", name="Xác nhận tạo giải").click()
    done = page.get_by_role("dialog", name="Thẻ mời của nhóm")
    expect(done.get_by_text(re.compile(r"^MML-[A-Z0-9]{6}$"))).to_be_visible()
    done.get_by_role("button", name="Vào sảnh chờ").click()
    page.wait_for_url(re.compile(r"/giai-dau/nhom/nhom-"))


def test_tao_giai_theo_the_moi_va_het_luot(page: Page, clean: None) -> None:
    page.goto(URL)
    rules, card = page.get_by_role("list", name="Luật đang chọn"), page.get_by_role("complementary", name="Xem trước thẻ mời")
    expect(rules.get_by_role("listitem")).to_have_text(["Wyckoff & Kỷ luật", "100 triệu đ", "30%/mã", "50 người", "Cho vào muộn"])
    expect(card.get_by_role("heading")).to_have_text("Hội cà phê sáng")   # tên mẫu khi chưa nhập

    # Thiếu tên, thiếu biệt danh: lỗi ngay dưới ô và con trỏ về ô đó
    submit(page).click()
    expect(page.get_by_label("Tên giải")).to_be_focused()
    expect(page.locator("form").get_by_role("alert")).to_have_text("Nhập tên giải từ 3 đến 40 ký tự.")
    page.get_by_label("Tên giải").fill("Hội Nến Xanh")
    expect(page.locator("form").get_by_role("alert")).to_have_count(0)
    submit(page).click()
    expect(page.get_by_label("Biệt danh của bạn")).to_be_focused()
    page.get_by_label("Biệt danh của bạn").fill("Minh_Long")
    expect(card.get_by_role("heading")).to_have_text("Hội Nến Xanh")
    expect(card).to_contain_text("Chủ phòng Minh_Long")

    # Huy hiệu, lời nhắn
    page.get_by_role("button", name="Cáo").click()
    expect(page.get_by_role("button", name="Cáo")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Thêm lời nhắn cho bạn bè").click()
    page.get_by_label("Lời nhắn cho bạn bè").fill("Hẹn gặp ở phiên đầu")
    expect(card).to_contain_text("Hẹn gặp ở phiên đầu")

    # Đổi thời lượng thì ngày kết thúc đổi theo ở cả form và thẻ; giải tuần nhắc T+2
    end = page.get_by_test_id("lf-end")
    month = end.inner_text()
    pick(page, re.compile("1 tuần"))
    expect(end).not_to_have_text(month)
    expect(card).to_contain_text(end.inner_text())
    expect(card).to_contain_text("5 phiên")
    expect(page.get_by_text(re.compile("Với T\\+2"))).to_be_visible()

    # Hộp luật: Hủy thì giữ nguyên, Áp dụng thì đổi dòng luật và thẻ
    box = page.get_by_role("dialog", name="Chỉnh sửa luật chơi")
    page.get_by_role("button", name="Chỉnh sửa").click()
    pick(page, "Lợi nhuận")
    box.get_by_role("button", name="Hủy").click()
    expect(rules).to_contain_text("Wyckoff & Kỷ luật")
    page.get_by_role("button", name="Chỉnh sửa").click()
    pick(page, "Lợi nhuận")
    pick(page, "500 triệu đ")
    pick(page, "Không giới hạn")
    page.get_by_label("Số thành viên tối đa").select_option("10")
    page.get_by_role("switch", name="Cho phép tham gia muộn").click()
    box.get_by_role("button", name="Áp dụng").click()
    expect(rules.get_by_role("listitem")).to_have_text(["Lợi nhuận", "500 triệu đ", "Không giới hạn", "10 người", "Không vào muộn"])
    for text in ("Tối đa 10 người", "500.000.000 đ", "Trước khai mạc"):
        expect(card).to_contain_text(text)

    # Xác nhận: quay lại sửa được, đồng ý mới tạo; giải giữ huy hiệu đã chọn
    submit(page).click()
    page.get_by_role("dialog", name="Xác nhận tạo giải nhóm").get_by_role("button", name="Chỉnh sửa").click()
    assert leagues(page) == []
    submit(page).click()
    confirm(page)
    expect(page.get_by_role("heading", name="Hội Nến Xanh")).to_be_visible()
    lg = leagues(page)[0]
    assert (lg["crest"], lg["format"], lg["capital"], lg["max_weight_pct"], lg["max_members"], lg["late_join_sessions"], lg["description"]) == \
        (4, "roi", 500_000_000, None, 10, 0, "Hẹn gặp ở phiên đầu")

    # Giải thứ hai là hết lượt: trang báo từ đầu, nút khóa
    page.goto(URL)
    page.get_by_label("Tên giải").fill("Giải thứ hai")
    submit(page).click()
    confirm(page)
    page.goto(URL)
    expect(page.get_by_text("Bạn đang có 2 giải tự tạo chưa kết thúc, là mức tối đa.")).to_be_visible()
    expect(submit(page)).to_be_disabled()


def test_loi_may_chu_bao_trong_hop_xac_nhan(page: Page, clean: None) -> None:
    page.goto(URL)
    page.get_by_label("Biệt danh của bạn").fill("Minh_Long")
    page.get_by_label("Tên giải").fill("Hội DM chứng khoán")
    submit(page).click()
    box = page.get_by_role("dialog", name="Xác nhận tạo giải nhóm")
    box.get_by_role("button", name="Xác nhận tạo giải").click()
    expect(box.get_by_role("alert")).to_have_text("Tên hoặc mô tả có từ ngữ không phù hợp.")
    expect(box.get_by_role("button", name="Xác nhận tạo giải")).to_be_enabled()


@pytest.mark.parametrize("width", [320, 390, 900])
def test_khong_tran_ngang(page: Page, clean: None, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 780})
    page.goto(URL)
    expect(page.get_by_role("complementary", name="Xem trước thẻ mời")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0
    page.get_by_role("button", name="Chỉnh sửa").click()
    box = page.get_by_role("dialog", name="Chỉnh sửa luật chơi")
    expect(box.get_by_text("Cách xếp hạng")).to_be_visible()
    assert box.evaluate("e => e.scrollWidth - e.clientWidth") <= 0


def test_sua_luat_dung_chung_form(page: Page, clean: None) -> None:
    page.goto(URL)
    page.get_by_label("Biệt danh của bạn").fill("Minh_Long")
    page.get_by_label("Tên giải").fill("Hội cà phê sáng")
    submit(page).click()
    confirm(page)
    page.get_by_role("button", name="Sửa luật").click()
    expect(page.get_by_label("Tên giải")).to_have_value("Hội cà phê sáng")
    page.get_by_role("button", name="Chỉnh sửa").click()
    pick(page, "50%")
    page.get_by_role("button", name="Áp dụng").click()
    page.get_by_role("button", name="Lưu luật").click()
    expect(page.get_by_role("button", name="Lưu luật")).to_have_count(0)
    expect(page.get_by_text(re.compile("50% tổng tài sản")).first).to_be_visible()
