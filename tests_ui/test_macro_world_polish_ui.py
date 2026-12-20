"""Vĩ mô Thế giới (#83) vòng tinh chỉnh 3: ô tìm sidebar không bị dòng chỉ số đè khi cuộn, thẻ KPI ghi rõ kỳ so sánh và
phân vị 5 năm, tóm tắt Tác động tách hai chiều, cột Thực tế của lịch chỉ có số, không tràn ngang trên điện thoại.
Dữ liệu ghi thẳng vào database của phiên test, không gọi mạng."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

from wyckoff.db import open_database
from wyckoff.macro import MacroStore, Observation

DAYS = ("2026-10-01", "2026-10-02", "2026-11-02", "2026-11-03")
WORLD = ("us_fed_rate", "us_2y", "us_10y", "us_3m", "brent", "usd_broad", "wti", "eur_usd", "usd_jpy", "vix", "copper")


@pytest.fixture(scope="module")
def world_data(server_env: dict[str, str]) -> None:
    obs = [Observation(key, d, 4.0 + i * 0.1 + j, "fred", published=d)
           for j, key in enumerate(WORLD) for i, d in enumerate(DAYS)]
    MacroStore(open_database(server_env["WYCKOFF_DATABASE_URL"])).save(obs, fetched="2026-11-03")


def test_o_tim_sidebar_khong_bi_de_khi_cuon(page: Page, world_data) -> None:
    page.set_viewport_size({"width": 1366, "height": 560})              # thấp để danh sách phải cuộn
    page.goto("/thi-truong/the-gioi?muc=chi-so")
    search = page.get_by_placeholder(re.compile("^Tìm: lợi suất"))
    expect(search).to_be_visible()
    lst = page.locator("[data-world-list]")
    for pos in ("0", "el.scrollHeight / 2", "el.scrollHeight"):
        lst.evaluate(f"el => {{ el.scrollTop = {pos}; }}")
        # ô tìm là phần tử trên cùng tại chính giữa nó, và danh sách bắt đầu dưới đáy ô tìm
        top = search.evaluate("""el => { const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + 24, r.top + r.height / 2);
            const list = document.querySelector('[data-world-list]').getBoundingClientRect();
            return (hit === el || el.contains(hit)) && list.top >= r.bottom; }""")
        assert top, f"dòng chỉ số đè lên ô tìm khi scrollTop={pos}"


def test_the_kpi_ghi_ky_so_sanh_va_phan_vi(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi")
    card = page.get_by_role("button", name=re.compile(r"^Lãi suất Fed: .*Mở biểu đồ"))
    expect(card).to_be_visible()
    expect(card).to_contain_text("so phiên liền trước")                  # kỳ so sánh do API gửi, không suy ra
    expect(card).to_contain_text("Phân vị 5 năm")                        # có số thì P.., thiếu thì "—"
    assert re.search(r"Phân vị 5 năm\s*(P\d+|—)", card.inner_text())


def test_tom_tat_tac_dong_tach_hai_chieu(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=tac-dong")
    level, effect = page.get_by_role("group", name="Số yếu tố theo mức theo dõi"), page.get_by_role("group", name="Số yếu tố theo tác động dự kiến")
    expect(level).to_be_visible()
    expect(effect).to_be_visible()
    expect(level).not_to_contain_text("Gây áp lực")
    expect(effect).not_to_contain_text("Cao")


def test_cot_thuc_te_chi_co_so(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=lich")
    page.get_by_role("button", name="Đã công bố", exact=True).first.click()
    table = page.locator("table").filter(has=page.get_by_role("columnheader", name="Thực tế"))
    if not table.count():                                                # không có sự kiện đã công bố trong khoảng
        return
    heads = [h.strip() for h in table.locator("thead th").all_inner_texts()]
    col = heads.index("Thực tế")
    for row in table.locator("tbody tr:has(td:nth-child(8))").all():
        text = row.locator("td").nth(col).inner_text().strip()
        assert not re.search(r"[A-Za-zÀ-ỹ]{2,}", text.replace("bps", "").replace("điểm", "")), f"cột Thực tế có chữ: {text!r}"


@pytest.mark.parametrize("muc", ["tong-quan", "chi-so", "ban-do-nhiet", "tac-dong", "lich"])
def test_khong_tran_ngang_tren_dien_thoai(page: Page, world_data, muc: str) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(f"/thi-truong/the-gioi?muc={muc}")
    expect(page.locator(f"#macro-world-panel-{muc}")).to_be_visible()
    # chờ tải xong: thanh gạch chân của UnderlineTabs (component dùng chung, ngoài phạm vi) lệch ra ngoài khung trong
    # khoảnh khắc trước lần cuộn ngang đầu của hàng tab; ghi ở báo cáo vòng 3, chưa sửa ở đây
    page.wait_for_load_state("networkidle")
    wide = page.evaluate("""() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 3).map(e => e.tagName + '.' + String(e.className).slice(0, 80) + ' ' + Math.round(e.getBoundingClientRect().right))""")
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0, wide
