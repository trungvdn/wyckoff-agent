"""Đường đua của giải nhóm ở /giai-dau/nhom/<mã> (#102): tua, Cả nhóm, Đối đầu, so sánh điểm, thể thức Lợi nhuận, nhóm 2 người và
50 người, đã kết thúc, chưa xếp hạng, sảnh chờ, điện thoại."""
from __future__ import annotations

import json
import math
import re
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta

import pytest
from playwright.sync_api import Page, expect

ME = "demo@example.test"
CODE = "nhom-duongdua"
TOTAL = 20


def roi(i: int, s: int) -> float:
    """ROI tất định của người thứ i ở phiên s; người 0 là mình"""
    return round((2.6 - (i % 8) * 0.8) * s / 6 + 1.1 * math.sin(i * 1.7 + s * 0.6), 4)


@pytest.fixture
def league(server_env: dict[str, str]) -> Iterator[Callable[..., str]]:
    """Dựng một giải nhóm `done`/20 phiên đã xếp hạng, ghi thẳng bảng đã lưu; trả đường dẫn trang giải."""
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.db import open_database
    from wyckoff.leagues import LeagueSettings, score_parts
    from wyckoff.paper.calendar import TZ, is_trading_day, load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    db, hol = open_database(server_env["WYCKOFF_DATABASE_URL"]), load_holidays()
    store = ContestStore(db, PaperStore(db, "job", load_paper_config(), hol), load_contest_config(), hol)
    today = datetime.now(TZ).date()

    def walk(n: int):
        d, out = today + timedelta(days=0 if n < 0 else 1), []
        while len(out) < abs(n):
            if is_trading_day(d, hol):
                out.append(d)
            d += timedelta(days=-1 if n < 0 else 1)
        return sorted(out)

    def clean() -> None:
        with store._connect(write=True) as c:
            for t in ("league_reactions", "contest_standings", "contest_entries", "contests", "contest_profiles"):
                c.execute(f"DELETE FROM {t}")

    def make(done: int, n: int = 8, fmt: str = "score", *, ranked: bool = True, closed: bool = False) -> str:
        clean()
        days = walk(-done) + (walk(TOTAL - done) if done < TOTAL else [])
        now = datetime.now(TZ).isoformat(timespec="seconds")
        users = [ME] + [f"n{i}@example.test" for i in range(1, n)]
        st = LeagueSettings(format=fmt)
        with store._connect(write=True) as c:
            c.execute("INSERT INTO contests (code, name, open_day, start_day, end_day, capital, kind, owner_key, invite_code, "
                      "format, settings, closed_at, created) VALUES (?, ?, ?, ?, ?, ?, 'league', ?, 'ABC234', ?, ?, ?, ?)",
                      (CODE, "Hội cà phê sáng", (days[0] - timedelta(days=3)).isoformat(), days[0].isoformat(),
                       days[-1].isoformat(), 100_000_000, users[-1], fmt, json.dumps(st.__dict__), now if closed else None, now))
            cid = c.execute("SELECT id FROM contests WHERE code = ?", (CODE,)).fetchone()[0]
            for i, u in enumerate(users):
                c.execute("INSERT INTO contest_profiles (user_key, nickname, nickname_key, created, updated) VALUES (?, ?, ?, ?, ?)",
                          (u, "Minh_Long" if i == 0 else f"Nguoi_{i:02d}", f"thu_{i}", now, now))
                c.execute("INSERT INTO contest_entries (contest_id, user_key, account_id, joined_at, rules_version) VALUES (?, ?, ?, ?, 1)",
                          (cid, u, 910_000 + i, now))
            rows = []
            for s, d in enumerate(days[:done] if ranked else [], start=1):
                idx = round(0.12 * s, 4)
                parts = [score_parts(roi(i, s), idx, 1 + (i % 5) * 0.12 * s, (i + 1) % 2, 1 if s > 4 else 0, st) for i in range(n)]
                order = sorted(range(n), key=lambda i: (-(parts[i]["total"] if fmt == "score" else roi(i, s)), i))
                for rank, i in enumerate(order, start=1):
                    rows.append((cid, d.isoformat(), users[i], 0, roi(i, s), 0, round(1 + (i % 5) * 0.12 * s, 4), min(s, 7), rank, 1,
                                 n, now, parts[i]["total"] if fmt == "score" else None,
                                 json.dumps(parts[i]) if fmt == "score" else None, idx,
                                 json.dumps(["composite_man"] if rank == 1 else ["steel_shield"] if i == 5 else [])))
            if rows:
                c.executemany("INSERT INTO contest_standings (contest_id, day, user_key, total_vnd, roi_pct, peak_vnd, "
                              "max_drawdown_pct, active_sessions, rank, top_pct, entrants, created, score, score_parts, "
                              f"index_roi_pct, badges) VALUES ({', '.join('?' * 16)})", rows)
        return f"/giai-dau/nhom/{CODE}"

    yield make
    clean()


def region(page: Page, name: str):
    return page.get_by_role("region", name=name, exact=True)


def test_tua_ca_nhom_va_doi_dau(page: Page, league) -> None:
    page.goto(league(13))
    track, board = region(page, "Đường đua"), region(page, "Bảng xếp hạng")
    expect(track).to_contain_text("Phiên 13/20")
    expect(track.get_by_role("button", name="Cả nhóm")).to_have_attribute("aria-pressed", "true")
    expect(track.get_by_role("img", name=re.compile("^Điểm của cả nhóm"))).to_be_visible()     # thể thức Kỷ luật mở ở Điểm
    expect(track.get_by_role("list", name="Ba hạng đầu").get_by_role("listitem")).to_have_count(3)
    expect(track.get_by_role("list", name="Người trong đường đua").get_by_role("listitem")).to_have_count(8)
    expect(board.get_by_role("listitem")).to_have_count(8)
    expect(board).to_contain_text("Composite Man")
    before = board.inner_text()
    track.get_by_role("slider", name="Chọn phiên").fill("3")
    expect(track).to_contain_text("Phiên 3/20")
    assert board.inner_text() != before
    expect(board.get_by_role("img", name=re.compile("Kỷ luật 10,00$"))).to_have_count(8)       # chưa có lần quy tắc đạt
    # Bấm một người ở bảng: đối đầu với mình, bảng tô hai dòng
    board.get_by_role("button", name=re.compile("Nguoi_03")).click()
    expect(track.get_by_role("button", name="Đối đầu", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(track.get_by_role("group", name="Minh_Long đối đầu Nguoi_03")).to_contain_text("điểm")
    expect(board.locator("button[aria-pressed=true]")).to_have_count(2)
    board.get_by_role("button", name="So sánh điểm").click()
    dialog = page.get_by_role("dialog", name="So sánh điểm")
    for part in ("Hiệu suất", "Rủi ro", "Kỷ luật", "Tổng điểm"):
        expect(dialog).to_contain_text(part)
    dialog.get_by_role("button", name="Đóng").click()
    # Chọn đúng người đang ở bên kia thì hai bên đổi chỗ
    track.get_by_label("Người thứ nhất").select_option(label="Nguoi_03")
    expect(track.get_by_role("group", name="Nguoi_03 đối đầu Minh_Long")).to_be_visible()
    track.get_by_role("button", name="Phát lại cuộc đua").click()
    expect(track).to_contain_text("Phiên 5/20")
    track.get_by_role("button", name="Tạm dừng").click()


def test_the_thuc_loi_nhuan_khong_co_diem(page: Page, league) -> None:
    page.goto(league(9, fmt="roi"))
    track, board = region(page, "Đường đua"), region(page, "Bảng xếp hạng")
    expect(track.get_by_role("button", name="ROI")).to_have_attribute("aria-pressed", "true")
    expect(track.get_by_role("button", name="Điểm", exact=True)).to_have_count(0)
    expect(board.get_by_text("Cơ cấu điểm")).to_have_count(0)
    board.get_by_role("button", name="Chọn cặp đối đầu").click()
    expect(track.get_by_role("group", name=re.compile("đối đầu"))).to_contain_text("điểm %")


@pytest.mark.parametrize("n", [1, 2, 50])
def test_nhom_nho_nhat_va_dong_nhat(page: Page, league, n: int) -> None:
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    url = league(6, n=n)
    for size in ({"width": 1440, "height": 900}, {"width": 390, "height": 844}):
        page.set_viewport_size(size)
        page.goto(url)
        track, board = region(page, "Đường đua"), region(page, "Bảng xếp hạng")
        duel = track.get_by_role("button", name="Đối đầu", exact=True)
        expect(duel).to_have_attribute("aria-pressed", "true" if n == 2 else "false")          # hai người thì mở thẳng Đối đầu
        expect(duel).to_be_disabled() if n == 1 else expect(duel).to_be_enabled()
        expect(board.get_by_role("listitem")).to_have_count(n)
        assert page.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0
        # khung cuộn không đẩy dài trang: chân trang là phần tử cuối
        assert page.evaluate("document.documentElement.scrollHeight - scrollY - document.querySelector('footer').getBoundingClientRect().bottom") <= 120
    if n == 50:
        expect(region(page, "Đường đua")).to_contain_text("42 người khác là các đường mờ")
        # Cuộn tới cuối bảng: dòng của mình vẫn nằm trong khung
        assert board.get_by_role("group", name="Danh sách cuộn được").evaluate(
            """el => { el.scrollTop = el.scrollHeight; const b = el.getBoundingClientRect();
                const r = [...el.querySelectorAll('li')].find(x => x.textContent.includes('Minh_Long')).getBoundingClientRect();
                return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 }""")
    assert errors == []


def test_ket_thuc_va_chua_xep_hang(page: Page, league) -> None:
    page.goto(league(20, closed=True))
    expect(region(page, "Bảng chung cuộc")).to_be_visible()
    expect(region(page, "Tổng kết giải")).to_be_visible()
    expect(page.get_by_role("button", name="Rời giải")).to_have_count(0)
    region(page, "Đường đua").get_by_role("slider", name="Chọn phiên").fill("4")
    expect(region(page, "Bảng xếp hạng")).to_be_visible()
    page.goto(league(1, n=3, ranked=False))
    wait = region(page, "Chờ kết quả xếp hạng đầu tiên")
    expect(wait.get_by_role("group", name="Minh_Long đối đầu Nguoi_02")).to_contain_text("Chờ xếp hạng")      # Nguoi_02 là chủ phòng
    expect(region(page, "Thành viên đã gia nhập").get_by_role("listitem")).to_have_count(3)
    expect(region(page, "Bản tin nhóm")).to_be_visible()


def test_chu_phong_moi_ban_va_moi_ra(page: Page, league) -> None:
    """Sảnh chờ có đếm ngược, mã mời, Sửa luật, Hủy giải; lúc đang đua thì mã mời, thành viên nằm trong hộp thoại"""
    page.goto(league(0, n=1))
    expect(page.get_by_role("timer")).to_be_visible()
    expect(page.get_by_label("Mã mời MML-ABC234")).to_be_visible()
    expect(page.get_by_role("button", name="Hủy giải")).to_be_visible()
    region(page, "Luật giải").get_by_role("button", name="Sửa luật").click()
    expect(page.get_by_role("timer")).to_have_count(0)
    page.goto(league(6, n=1))
    page.get_by_role("button", name="Mời bạn").click()
    dialog = page.get_by_role("dialog", name="Thành viên 1/50")
    expect(dialog.get_by_label("Mã mời MML-ABC234")).to_be_visible()
    expect(dialog).to_contain_text("Chủ phòng")
    dialog.get_by_role("button", name="Đóng").click()
    page.get_by_role("button", name="Kết thúc sớm").click()
    expect(page.get_by_role("dialog", name="Kết thúc giải sớm?")).to_be_visible()


def test_loi_tai_duong_dua_van_con_trang(page: Page, league, server_env: dict[str, str]) -> None:
    """Dữ liệu một phiên hỏng: trang báo lỗi ở khối Đường đua, phần còn lại vẫn dùng được"""
    from wyckoff.db import open_database

    url = league(3)
    with open_database(server_env["WYCKOFF_DATABASE_URL"]).connect(write=True) as c:
        c.execute("UPDATE contest_standings SET score_parts = '{' WHERE rank = 1")
    page.goto(url)
    expect(page.get_by_text("Chưa tải được Đường đua")).to_be_visible()
    expect(page.get_by_role("button", name="Thử lại")).to_be_visible()


def test_dien_thoai_mot_cot_va_ban_tin(page: Page, league) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(league(13))
    tops = [region(page, name).bounding_box()["y"] for name in ("Đường đua", "Bảng xếp hạng", "Bản tin nhóm", "Luật giải")]
    assert tops == sorted(tops)
    feed = region(page, "Bản tin nhóm")
    item = feed.get_by_role("list", name="Các tin").locator(":scope > li").first
    item.get_by_role("button", name=re.compile("^Lửa, 0")).click()
    expect(item.get_by_role("button", name=re.compile("^Lửa, 1"))).to_have_attribute("aria-pressed", "true")
    item.get_by_role("button", name="Trả lời").click()
    item.get_by_role("button", name="Chúc mừng!").click()
    expect(item.get_by_role("listitem")).to_contain_text("Chúc mừng!")
    region(page, "Luật giải").get_by_role("button", name="Cách tính điểm").click()
    expect(page.get_by_role("dialog", name="Cách tính điểm")).to_contain_text("VN-Index từ đầu giải")


@pytest.fixture
def wear(server_env: dict[str, str]) -> Iterator[Callable[[str, str], None]]:
    """Cho một người đang trang bị món quà của Sảnh Gieo Hạt (khung, danh hiệu, nền thẻ)."""
    from wyckoff.db import open_database

    db, worn = open_database(server_env["WYCKOFF_DATABASE_URL"]), set()

    def put(user: str, item: str) -> None:
        worn.add(user)
        with db.connect(write=True) as c:
            c.execute("INSERT INTO game_items (user_key, item, qty, ref, created) VALUES (?, ?, 1, 'ui-test', '2026-12-20')", (user, item))
            c.execute("INSERT INTO game_equips (user_key, item, equipped, updated) VALUES (?, ?, 1, '2026-12-20') "
                      "ON CONFLICT (user_key, item) DO UPDATE SET equipped = 1", (user, item))

    yield put
    with db.connect(write=True) as c:
        for user in worn:
            c.execute("DELETE FROM game_items WHERE user_key = ?", (user,))
            c.execute("DELETE FROM game_equips WHERE user_key = ?", (user,))


def test_khung_danh_hieu_va_nen_the(page: Page, league, wear, api_url: str) -> None:
    """Món trang bị hiện ở bảng giải nhóm; nền thẻ hiện ở trang chia sẻ và ảnh PNG vẫn dựng được."""
    url = league(9, n=8)
    wear(ME, "peach_frame"), wear(ME, "title_helm"), wear(ME, "lixi_card"), wear("n3@example.test", "founder_badge")
    page.goto(url)
    board = region(page, "Bảng xếp hạng")
    expect(board.get_by_text("Khung Hoa Đào")).to_have_count(1)
    expect(board.get_by_text("Tay Lái Vững")).to_be_visible()
    expect(board.get_by_text("Nhà Tạo Lập")).to_be_visible()
    card = page.evaluate("""code => fetch(`/api/leagues/${code}/share`, {method: 'POST', headers: {'content-type': 'application/json'},
        body: JSON.stringify({confirm: true})}).then(r => r.json())""", CODE)
    assert card["background"] == "lixi_card"
    page.goto(f"/chia-se/{card['token']}")
    expect(page.locator("main img[src^='data:image/svg']")).to_be_visible()
    for path in ("opengraph-image", "anh-doc"):
        r = page.request.get(f"/chia-se/{card['token']}/{path}")
        assert r.ok and len(r.body()) > 20_000
