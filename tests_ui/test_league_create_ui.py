"""Trang Tạo giải nhóm /giai-dau/nhom/tao (#102): ba câu hỏi, luật gập sẵn, lỗi tại ô, hỏi biệt danh, hết lượt tạo."""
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


def test_dat_ten_la_tao_duoc_va_het_luot(page: Page, clean: None) -> None:
    page.goto(URL)
    rules = page.get_by_role("button", name=re.compile("Luật chơi"))
    expect(rules).to_contain_text("Wyckoff & Kỷ luật · vốn 100 triệu đ · tối đa 30% một mã · tối đa 50 người · cho vào muộn")
    expect(page.get_by_text("Cách xếp hạng")).to_be_hidden()

    # Thiếu tên, thiếu biệt danh: lỗi ngay dưới ô và con trỏ về ô đó
    submit(page).click()
    expect(page.get_by_label("Tên giải")).to_be_focused()
    expect(page.locator("form").get_by_role("alert")).to_have_text("Đặt tên từ 3 tới 40 ký tự.")
    page.get_by_label("Tên giải").fill("Hội cà phê sáng")
    expect(page.locator("form").get_by_role("alert")).to_have_count(0)
    submit(page).click()
    expect(page.get_by_label("Biệt danh của bạn")).to_be_focused()
    page.get_by_label("Biệt danh của bạn").fill("Minh_Long")

    # Đổi thời lượng thì ngày kết thúc đổi theo; giải tuần nhắc T+2
    end = page.get_by_text(re.compile("Kết thúc sau phiên"))
    month = end.inner_text()
    pick(page, re.compile("1 tuần"))
    expect(end).to_contain_text("T+2")
    assert end.inner_text()[:35] != month[:35]

    # Mở luật, đổi vài mục: dòng tóm tắt đổi theo
    rules.click()
    pick(page, "Lợi nhuận")
    pick(page, "Không giới hạn")
    page.get_by_label("Số người tối đa").select_option("10")
    page.locator("label", has_text="Cho vào muộn").click()
    expect(page.get_by_role("switch", name=re.compile("Cho vào muộn"))).not_to_be_checked()
    expect(rules).to_contain_text("Lợi nhuận · vốn 100 triệu đ · không giới hạn tỷ trọng · tối đa 10 người · không vào muộn")

    submit(page).click()
    page.wait_for_url(re.compile(r"/giai-dau/nhom/nhom-"))
    expect(page.get_by_role("heading", name="Hội cà phê sáng")).to_be_visible()
    expect(page.get_by_text(re.compile("MML-")).first).to_be_visible()

    # Giải thứ hai là hết lượt: trang báo từ đầu, nút khóa
    page.goto(URL)
    page.get_by_label("Tên giải").fill("Giải thứ hai")
    submit(page).click()
    page.wait_for_url(re.compile(r"/giai-dau/nhom/nhom-"))
    page.goto(URL)
    expect(page.get_by_text("Bạn đang có 2 giải tự tạo chưa kết thúc, là mức tối đa.")).to_be_visible()
    expect(submit(page)).to_be_disabled()


def test_dien_thoai_khong_tran_ngang(page: Page, clean: None) -> None:
    page.set_viewport_size({"width": 360, "height": 780})
    page.goto(URL)
    page.get_by_role("button", name=re.compile("Luật chơi")).click()
    expect(page.get_by_text("Cách xếp hạng")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0


def test_sua_luat_dung_chung_form(page: Page, clean: None) -> None:
    page.goto(URL)
    page.get_by_label("Biệt danh của bạn").fill("Minh_Long")
    page.get_by_label("Tên giải").fill("Hội cà phê sáng")
    submit(page).click()
    page.wait_for_url(re.compile(r"/giai-dau/nhom/nhom-"))
    page.get_by_role("button", name="Sửa luật").click()
    expect(page.get_by_label("Tên giải")).to_have_value("Hội cà phê sáng")
    pick(page, "50%")
    page.get_by_role("button", name="Lưu luật").click()
    expect(page.get_by_role("button", name="Lưu luật")).to_have_count(0)
    expect(page.get_by_text(re.compile("50% tổng tài sản")).first).to_be_visible()
