"""Vĩ mô Thế giới (#83): bảng chỉ số ghi rõ kỳ so sánh và vị trí trong 5 năm, tab Tác động đi từ yếu tố tới ngành và ngược
lại, sự kiện không có số thì nói rõ, không tràn ngang trên điện thoại.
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


def test_bang_chi_so_ghi_ky_so_sanh_va_vi_tri(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi")
    table = page.get_by_role("region", name="Các chỉ số chính").get_by_role("table")
    for head in ("Mới nhất", "So kỳ trước", "So cùng kỳ", "Vị trí trong 5 năm"):
        expect(table.get_by_role("columnheader", name=head)).to_be_visible()
    row = table.get_by_role("row").filter(has=page.get_by_role("button", name=re.compile("^Lãi suất Fed")))
    expect(row).to_be_visible()
    last = row.get_by_role("cell").last.inner_text().strip()             # có số thì 0 tới 100, thiếu thì nói là chưa đủ
    assert re.fullmatch(r"\d{1,3}|Chưa đủ.*|Đứng yên", last), last


def test_tac_dong_tu_yeu_to_toi_nganh_va_nguoc_lai(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=tac-dong")
    chain, table = page.get_by_role("region", name="Chuỗi tác động"), page.get_by_role("table")
    table.get_by_role("button", name=re.compile("^Lãi suất Fed")).click()
    for step in ("Điều đã xảy ra", "Truyền qua", "Dẫn tới", "Chạm tới ngành"):
        expect(chain.get_by_role("heading", name=step)).to_be_visible()
    expect(chain).to_contain_text("Đánh giá đổi khi")
    table.get_by_role("button", name="Ngân hàng", exact=True).click()
    expect(chain.get_by_role("heading", name="Ngân hàng: các yếu tố đang liên quan")).to_be_visible()
    table.get_by_role("button", name=re.compile("^Chứng khoán, Lãi suất Fed: ")).click()      # ô: yếu tố của cột
    expect(chain).to_contain_text("Chứng khoán")
    expect(page.locator("#macro-world-panel-tac-dong")).to_contain_text("không phải kết quả thống kê hay khuyến nghị mua bán")


def test_su_kien_khong_co_so_noi_ro_khong_hien_so_0(page: Page, world_data) -> None:
    page.goto("/thi-truong/the-gioi?muc=lich")
    recent = page.get_by_role("region", name="Vừa công bố")
    expect(recent).to_be_visible()
    for row in recent.get_by_role("listitem").filter(has_text="FOMC").all():
        expect(row).to_contain_text("Đã họp")                             # không lấy lãi suất hiệu dụng thay cho quyết định
        assert "%" not in row.inner_text()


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
