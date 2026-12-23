"""Trang Hành trình /hanh-trinh (#95): việc tiếp theo, bậc thang, chi tiết chặng, nhận thưởng, nhịp học, điện thoại.

Đặt WYCKOFF_UI_SHOTS=<thư mục> để lưu ảnh từng trạng thái."""
from __future__ import annotations

import os
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from playwright.sync_api import Page, expect

ME = "free@example.test"
TABLES = ("course_progress", "quiz_attempts", "practice_attempts", "paper_fills", "paper_orders", "paper_rules", "paper_accounts",
          "user_watchlist", "journey_claims")


def shot(page: Page, name: str) -> None:
    folder = os.environ.get("WYCKOFF_UI_SHOTS")
    if folder:
        page.wait_for_timeout(900)                      # chờ các ô dâng xong
        Path(folder).mkdir(parents=True, exist_ok=True)
        page.evaluate("window.scrollTo({top: 0, behavior: 'instant'})")
        page.mouse.move(0, 0)
        page.screenshot(path=f"{folder}/{name}.png", full_page=True)


@pytest.fixture
def journey(server_env: dict[str, str], accounts) -> Iterator[Callable[[int], None]]:
    """Dựng dữ liệu cho tài khoản miễn phí: 0 người mới, 1 đang làm chặng 2, 2 xong chặng 2 chờ nhận thưởng, 5 xong hết."""
    from tests import test_journey as tj
    from wyckoff.db import open_database
    from wyckoff.journey import STAGES, JourneyStore
    from wyckoff.paper.calendar import TZ

    db = open_database(server_env["WYCKOFF_DATABASE_URL"])
    today = datetime.now(TZ).date()

    def clean() -> None:
        tj.store(db, ME)
        with db.connect(write=True) as c:
            for t in TABLES:
                c.execute(f"DELETE FROM {t} WHERE user_key = ?", (ME,))

    def make(level: int) -> None:
        clean()
        if level == 0:
            return
        tj.finish_stage_1(db, ME)
        tj.order(db, ME, reason="breakout", fills=1)
        with db.connect(write=True) as c:               # ngày học rải trong 9 tuần, 4 ngày gần nhất liền nhau
            for i, back in enumerate([0, 1, 1, 2, 3, *range(6, 64, 3), *range(8, 60, 7)]):
                c.execute("INSERT INTO quiz_attempts (user_key, course, lesson, answers, score, total, created_at) "
                          "VALUES (?, 'nhap-mon', 'nhap-mon-0', '[]', ?, 5, ?)",
                          (ME, i % 5, f"{today - timedelta(days=back)}T09:00:00"))
            for s in ("FPT", "VNM"):
                c.execute("INSERT INTO user_watchlist (user_key, symbol, added) VALUES (?, ?, '2026-11-01')", (ME, s))
        tj.lessons(db, ME, "co-ban", 1)
        if level >= 2:
            tj.order(db, ME, "FPT", fills=1, day="2026-11-03")
            tj.order(db, ME, "FPT", fills=1, day="2026-11-04")
        store = JourneyStore(db, lambda: datetime.now(TZ)).for_user(ME)
        store.claim("hoc-nen-tang")
        if level == 5:                                  # chặng đã nhận thưởng giữ trạng thái xong
            with db.connect(write=True) as c:
                for s in STAGES[1:]:
                    c.execute("INSERT INTO journey_claims (user_key, stage, xp, gems, claimed_at) VALUES (?, ?, ?, ?, ?)",
                              (ME, s.id, s.xp, s.gems, today.isoformat()))
                c.execute("INSERT INTO journey_claims (user_key, stage, xp, gems, claimed_at) VALUES (?, 'ruong-giua', 0, 50, ?)",
                          (ME, today.isoformat()))

    yield make
    clean()


def no_overflow(page: Page) -> None:
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")


def test_nguoi_moi(free_page: Page, journey) -> None:
    journey(0)
    free_page.goto("/hanh-trinh")
    expect(free_page.get_by_role("heading", level=1, name="Hành trình")).to_be_visible()
    hero = free_page.get_by_role("region", name="Học xong 3 bài khóa Nhập môn chứng khoán")
    expect(hero.get_by_text("Bắt đầu từ đây, chặng 1")).to_be_visible()
    expect(hero.get_by_role("link", name="Vào khóa Nhập môn")).to_have_attribute("href", "/khoa-hoc/nhap-mon")
    expect(free_page.get_by_text("Chưa có ngày học nào")).to_be_visible()
    expect(free_page.get_by_role("heading", name="Cấp 1: Nền Tảng Tài Chính Vững Vàng")).to_be_visible()
    no_overflow(free_page)
    shot(free_page, "moi-1366")


def test_chon_chang_tren_bac_thang(free_page: Page, journey) -> None:
    journey(1)
    errors: list[str] = []
    free_page.on("pageerror", lambda e: errors.append(str(e)))
    free_page.goto("/hanh-trinh")
    expect(free_page.get_by_role("region", name="Có 3 lệnh được khớp")).to_be_visible()
    stairs = free_page.get_by_role("group", name="Các chặng của hành trình")
    expect(stairs.get_by_role("button")).to_have_count(5)
    expect(stairs.get_by_role("button", name="Chặng 2")).to_have_attribute("aria-pressed", "true")
    stairs.get_by_role("button", name="Chặng 4").click()
    detail = free_page.get_by_role("region", name="Quản trị danh mục và rủi ro")
    expect(detail.get_by_text("mở khi xong chặng 3")).to_be_visible()
    expect(detail.get_by_text("Bạn có thể làm trước")).to_be_visible()
    detail.get_by_role("button", name="Chặng sau").click()
    last = free_page.get_by_role("region", name="Nhà đầu tư kỷ luật")
    expect(last.get_by_role("listitem")).to_have_count(4)
    end = last.get_by_role("button", name="Chặng sau")
    expect(end).to_have_attribute("aria-disabled", "true")
    expect(end).to_be_focused()                          # tới chặng cuối vẫn giữ focus
    free_page.get_by_role("button", name="Cả chặng 2").click()
    expect(free_page.get_by_role("region", name="Thực hành giả lập")).to_be_in_viewport()
    expect(free_page.get_by_role("heading", name="Thực hành giả lập")).to_be_focused()
    assert not errors
    for w, h in ((1440, 900), (720, 900), (390, 844)):
        free_page.set_viewport_size({"width": w, "height": h})
        no_overflow(free_page)
        shot(free_page, f"dang-hoc-{w}")
    free_page.evaluate("document.documentElement.dataset.theme = 'light'")
    shot(free_page, "dang-hoc-sang-390")
    free_page.set_viewport_size({"width": 1440, "height": 900})
    shot(free_page, "dang-hoc-sang-1440")


def test_nhan_thuong_chang_2(free_page: Page, journey) -> None:
    journey(2)
    free_page.goto("/hanh-trinh")
    hero = free_page.get_by_role("region", name="Bạn đã hoàn thành Thực hành giả lập")
    expect(hero.get_by_text("+100 Ngọc")).to_be_visible()
    expect(hero.get_by_text("gồm 50 Ngọc thưởng giữa đường")).to_be_visible()
    shot(free_page, "cho-nhan-1366")
    # Lỗi mạng: báo ngay cạnh nút, thử lại được
    free_page.route("**/api/journey/*/claim", lambda r: r.abort(), times=1)
    hero.get_by_role("button", name="Nhận thưởng").click()
    expect(hero.get_by_role("alert")).to_have_text("Chưa nhận được thưởng. Kiểm tra kết nối rồi thử lại.")
    expect(free_page.get_by_role("region", name="Thực hành giả lập", exact=True).get_by_role("alert")).to_have_count(0)
    free_page.set_viewport_size({"width": 390, "height": 844})
    free_page.evaluate("document.documentElement.dataset.theme = 'light'")
    shot(free_page, "cho-nhan-sang-390")
    hero.get_by_role("button", name="Nhận thưởng").click()
    dialog = free_page.get_by_role("dialog", name="Xong chặng 2: Thực hành giả lập")
    expect(dialog.get_by_text("+100 XP")).to_be_visible()
    expect(dialog.get_by_text("Chặng 3, Đọc thị trường, đã mở.")).to_be_visible()
    if os.environ.get("WYCKOFF_UI_SHOTS"):
        free_page.wait_for_timeout(400)
        free_page.screenshot(path=f"{os.environ['WYCKOFF_UI_SHOTS']}/nhan-thuong.png")
    dialog.get_by_role("button", name="Đi tiếp").click()
    expect(dialog).to_be_hidden()
    expect(free_page.get_by_role("heading", name="Học xong 3 bài Phân tích cơ bản doanh nghiệp", level=2)).to_be_focused()
    expect(free_page.locator("dl").first).to_contain_text("200/700 XP")
    expect(free_page.locator("dl").first).to_contain_text("150/500")


def test_xong_het(free_page: Page, journey) -> None:
    journey(5)
    free_page.goto("/hanh-trinh")
    hero = free_page.get_by_role("region", name="Bạn đã đi hết hành trình")
    expect(hero.get_by_role("link", name="Xem chứng nhận")).to_have_attribute("href", "/hanh-trinh/chung-nhan")
    expect(free_page.locator("dl").first).to_contain_text("16/16")
    shot(free_page, "xong-1366")
    hero.get_by_role("button", name="Xem lại các chặng").click()
    expect(free_page.get_by_role("region", name="Học nền tảng")).to_be_in_viewport()
