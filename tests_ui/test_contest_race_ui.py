"""Giải tháng ở /giai-dau (#86): bục, dải số, Đường đua (Cả nhóm, Đối đầu), phát lại, chọn đối thủ, thể lệ, đóng băng, trang chi tiết, điện thoại."""
from __future__ import annotations

import math
import re
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from playwright.sync_api import Page, expect

ME = "demo@example.test"
N = 14          # số người trong giải thử
TOTAL = 20      # số phiên của giải


def roi(i: int, s: int) -> float:
    """ROI tất định của người thứ i ở phiên s; người 0 (mình) đi từ cuối lên giữa bảng"""
    if i == 0:
        return round(-2.5 + 0.35 * s, 4)
    return round((7 - i) * 0.09 * s + 1.4 * math.sin(i * 1.7 + s * 0.55), 4)


@pytest.fixture
def contest(server_env: dict[str, str]) -> Iterator[Callable[..., str]]:
    """Dựng một giải tháng `done`/20 phiên đã xếp hạng quanh ngày hôm nay, ghi thẳng bảng đã lưu; trả mã giải."""
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import TZ, is_trading_day, load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    db, hol = open_database(server_env["WYCKOFF_DATABASE_URL"]), load_holidays()
    store = ContestStore(db, PaperStore(db, "job", load_paper_config(), hol), load_contest_config(), hol)
    index = Path(server_env["WYCKOFF_CACHE_DIR"]) / "VNINDEX_1D.csv"
    today = datetime.now(TZ).date()

    def walk(n: int):
        """n phiên giao dịch: lùi tới hôm nay (n âm) hoặc từ ngày mai"""
        d, out = today + timedelta(days=0 if n < 0 else 1), []
        while len(out) < abs(n):
            if is_trading_day(d, hol):
                out.append(d)
            d += timedelta(days=-1 if n < 0 else 1)
        return sorted(out)

    def clean() -> None:
        with store._connect(write=True) as c:
            for t in ("contest_standings", "contest_entries", "contests", "contest_profiles"):
                c.execute(f"DELETE FROM {t}")
        index.unlink(missing_ok=True)

    def make(done: int, ranked: bool = True) -> str:
        clean()
        days = walk(-done) + walk(TOTAL - done) if done else walk(TOTAL)
        now = datetime.now(TZ).isoformat(timespec="seconds")
        users = [ME] + [f"u{i}@example.test" for i in range(1, N)]
        with store._connect(write=True) as c:
            c.execute("INSERT INTO contests (code, name, open_day, start_day, end_day, capital, kind, created) "
                      "VALUES (?, ?, ?, ?, ?, ?, 'monthly', ?)",
                      ("2030-01", "Giải tháng thử", (min(days[0], today) - timedelta(days=7)).isoformat(),
                       days[0].isoformat(), days[-1].isoformat(), 100_000_000, now))
            cid = c.execute("SELECT id FROM contests WHERE code = '2030-01'").fetchone()[0]
            for i, u in enumerate(users):
                c.execute("INSERT INTO contest_profiles (user_key, nickname, nickname_key, created, updated) VALUES (?, ?, ?, ?, ?)",
                          (u, "Minh_Long" if i == 0 else f"Nguoi_{i:02d}", f"thu_{i}", now, now))
                c.execute("INSERT INTO contest_entries (contest_id, user_key, account_id, joined_at) VALUES (?, ?, ?, ?)",
                          (cid, u, 900_000 + i, now))
            for s, d in enumerate(days[:done] if ranked else [], start=1):
                order = sorted(range(N), key=lambda i: (-roi(i, s), i))
                for rank, i in enumerate(order, start=1):
                    c.execute("INSERT INTO contest_standings (contest_id, day, user_key, total_vnd, roi_pct, peak_vnd, "
                              "max_drawdown_pct, active_sessions, rank, top_pct, entrants, created) "
                              "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                              (cid, d.isoformat(), users[i], 0, roi(i, s), 0, 0.5 + i * 0.3, min(s, 2 if i == 9 else 8),
                               rank, 1, N, now))
        closes = [(days[0] - timedelta(days=1), 1700.0)] + [(d, 1700.0 * (1 + 0.002 * math.sin(k))) for k, d in enumerate(days[:done], 1)]
        index.write_text("date,open,high,low,close,volume\n" + "".join(f"{d},{k},{k},{k},{k},1000\n" for d, k in closes), encoding="utf-8")
        return "2030-01"

    yield make
    clean()


def test_ca_trang_di_theo_phien_dang_xem(page: Page, contest) -> None:
    contest(12)
    page.goto("/giai-dau")
    duel = page.get_by_role("region", name="Đường đua")
    mine = page.get_by_role("list", name="Vị trí của bạn")
    board = page.get_by_role("region", name="Bảng xếp hạng")
    podium = page.get_by_role("list", name="Ba người đang dẫn đầu")
    slider = duel.get_by_role("slider", name="Chọn phiên")
    expect(mine.get_by_role("listitem")).to_have_count(4)
    expect(mine).to_contain_text("+1,70%")                 # -2,5 + 0,35 × 12
    expect(mine).to_contain_text("Đã đủ")
    expect(mine).to_contain_text("Đến Top 3")
    expect(page.get_by_text("Phiên 12 / 20")).to_be_visible()
    expect(podium.get_by_role("button")).to_have_count(3)
    first = lambda s: f"Nguoi_{min(range(1, N), key=lambda i: (-roi(i, s), i)):02d}"          # noqa: E731
    expect(podium.get_by_role("button", name=re.compile("^Hạng 1: "))).to_contain_text(first(12))
    slider.fill("2")
    expect(page.get_by_text("Xem lại phiên 2 / 20")).to_be_visible()
    for part in (mine, duel):
        expect(part).to_contain_text("-1,80%")
    expect(mine).to_contain_text("Thiếu 1 phiên")
    expect(podium.get_by_role("button", name=re.compile("^Hạng 1: "))).to_contain_text(first(2))
    expect(board.get_by_role("listitem").first).to_contain_text(first(2))
    expect(board).to_contain_text("Xem lại")
    duel.get_by_role("button", name="Thứ hạng").click()
    expect(duel.get_by_role("img", name=re.compile("^Thứ hạng của cả nhóm "))).to_be_visible()
    slider.fill("12")
    duel.get_by_role("button", name="Phát lại cuộc đua").click()
    expect(duel.get_by_role("button", name="Tạm dừng")).to_be_visible()
    duel.get_by_role("button", name="Tạm dừng").click()
    expect(duel.get_by_role("button", name="Phát lại cuộc đua")).to_be_visible()


def test_ca_nhom_va_doi_dau(page: Page, contest) -> None:
    contest(12)
    page.goto("/giai-dau")
    board = page.get_by_role("region", name="Bảng xếp hạng")
    race = page.get_by_role("region", name="Đường đua")
    order = sorted(range(N), key=lambda i: (-roi(i, 12), i))
    me, name = order.index(0), lambda i: "Minh_Long (Bạn)" if i == 0 else f"Nguoi_{i:02d}"

    # Mở ở Cả nhóm: 8 người có tên, còn lại là đường mờ; không dòng nào đang được chọn
    expect(race.get_by_role("button", name="Cả nhóm")).to_have_attribute("aria-pressed", "true")
    named = race.get_by_role("list", name="Người trong đường đua").get_by_role("button")
    expect(named).to_have_count(8)
    expect(named.nth(0)).to_contain_text(name(order[0]))
    expect(race).to_contain_text(f"{N - 8} người khác")
    expect(race).to_contain_text(f"{name(order[0])} dẫn đầu với ROI")
    expect(board.locator('[aria-pressed="true"]')).to_have_count(0)

    # Đối đầu: mặc định mình với người liền trên
    race.get_by_role("button", name="Đối đầu", exact=True).click()
    one, two = race.get_by_label("Người thứ nhất"), race.get_by_label("Người thứ hai")
    expect(one).to_have_value(str(one.locator("option", has_text="(Bạn)").get_attribute("value")))
    expect(two.locator("option:checked")).to_have_text(name(order[me - 1]))
    gap = f"{roi(order[me - 1], 12) - roi(0, 12):.2f}".replace(".", ",")
    expect(race).to_contain_text(f"ROI của {name(order[me - 1])} cao hơn bạn {gap} điểm %.")

    # Hai người bất kỳ; chọn trùng người bên kia thì đổi chỗ
    one.select_option(label=name(order[0]))
    two.select_option(label=name(order[2]))
    expect(race.get_by_role("img", name=re.compile(f"^ROI của {name(order[0])} và {name(order[2])} "))).to_be_visible()
    expect(board.locator('[aria-pressed="true"]')).to_have_count(2)
    race.get_by_role("button", name="Thứ hạng").click()
    expect(race).to_contain_text(f"{name(order[0])} xếp trên {name(order[2])} 2 bậc.")
    one.select_option(label=name(order[2]))
    expect(two.locator("option:checked")).to_have_text(name(order[0]))

    # Bấm ở bảng, bục, tên trong đường đua đều vào Đối đầu với mình
    rows = board.get_by_role("listitem")
    rows.nth(1).get_by_role("button").click()
    expect(one.locator("option:checked")).to_have_text(name(0))
    expect(two.locator("option:checked")).to_have_text(name(order[1]))
    board.get_by_role("button", name=re.compile("Minh_Long")).click()
    expect(two.locator("option:checked")).to_have_text(name(order[me - 1]))
    page.get_by_role("button", name=re.compile("^Hạng 3: ")).click()
    expect(two.locator("option:checked")).to_have_text(name(order[2]))
    race.get_by_role("button", name="Cả nhóm").click()
    named.nth(0).click()
    expect(two.locator("option:checked")).to_have_text(name(order[0]))


def test_the_le_va_lich_su(page: Page, contest) -> None:
    contest(12)
    page.goto("/giai-dau")
    page.get_by_role("button", name="Điều kiện nhận giải").click()
    rules = page.get_by_role("dialog", name=re.compile("Thể lệ tóm tắt"))
    expect(rules).to_contain_text("ROI = ")
    rules.get_by_role("button", name="Đóng").click()
    expect(rules).to_have_count(0)
    page.get_by_role("button", name="Lịch sử giải").click()
    expect(page.get_by_role("dialog", name="Lịch sử giải")).to_contain_text("Chưa có mùa giải nào kết thúc")


def test_dong_bang_khong_lo_hang_moi(page: Page, contest, api_url: str) -> None:
    code = contest(18)                                     # 5 phiên cuối: đóng băng từ phiên 16
    page.goto("/giai-dau")
    mine = page.get_by_role("list", name="Vị trí của bạn")
    expect(mine).to_contain_text("Hạng trước đóng băng")
    expect(mine).to_contain_text("Chờ công bố")
    expect(mine).to_contain_text("+3,80%")                 # ROI của mình vẫn tới phiên 18
    duel = page.get_by_role("region", name="Đường đua")
    expect(duel).to_contain_text("hạng chung cuộc công bố ở lễ trao giải")
    duel.get_by_role("button", name="Đối đầu", exact=True).click()
    expect(duel).to_contain_text("Chờ công bố")
    expect(page.get_by_role("region", name="Bảng xếp hạng")).to_contain_text("Đóng băng ở phiên")
    data = page.request.get(f"{api_url}/api/contests/{code}/race").json()
    assert data["public_to"] == 15 and data["last"] == 18 and data["freeze_from"] == 16
    assert all((f["jerseys"]["steady"] or {}).get("max_drawdown_pct") is None or f["jerseys"]["steady"]["you"] for f in data["frames"])
    assert max(p["s"] for r in data["runners"] for p in r["points"]) == 15


def test_chua_xep_hang_va_sap_mo(page: Page, contest) -> None:
    contest(1, ranked=False)
    page.goto("/giai-dau")
    expect(page.get_by_text("Cuộc đua hiện sau phiên đầu tiên được xếp hạng")).to_be_visible()
    contest(0)
    page.goto("/giai-dau")
    expect(page.get_by_role("list", name="Ba người đang dẫn đầu").get_by_role("button")).to_have_count(0)      # bục trống
    start = page.get_by_role("region", name="Xuất phát sau")
    expect(start.get_by_role("timer")).to_contain_text("ngày")
    expect(start.get_by_role("list", name="Người đã ghi danh").get_by_role("listitem")).to_have_count(6)
    start.get_by_role("button", name="Xem tất cả (14 người)").click()
    expect(start.get_by_role("listitem")).to_have_count(14)


def test_trang_chi_tiet_va_dien_thoai_khong_tran_ngang(page: Page, contest) -> None:
    code = contest(12)
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"/giai-dau/{code}")
    expect(page.get_by_role("region", name="Đường đua")).to_be_visible()
    expect(page.get_by_role("list", name="Top 3")).to_have_count(0)      # bục chỉ cho giải đã kết thúc
    page.set_viewport_size({"width": 390, "height": 844})
    for path, region in ((f"/giai-dau/{code}", "Đường đua"), ("/giai-dau", "Đường đua")):
        page.goto(path)
        expect(page.get_by_role("region", name=region)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0
    assert errors == []
