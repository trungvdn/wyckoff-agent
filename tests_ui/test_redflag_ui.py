"""Thám Tử Báo Cáo Tài Chính (#103): chơi trọn một lượt trên bản build, điểm và Hạt Mầm cộng vào ví đúng luật."""
from __future__ import annotations

import json
import re
import subprocess

import pytest
from playwright.sync_api import Page, expect

from conftest import ROOT, _new_context

LABEL = {"fake-profit": "Lãi chưa thu được tiền", "inventory": "Hàng ế trong kho",
         "short-funding": "Vay ngắn hạn nuôi tài sản dài hạn", "one-off": "Lãi nhờ bán tài sản", "clean": "Hồ sơ sạch, không có án"}


@pytest.fixture(scope="module")
def cases() -> dict[str, dict]:
    """Đáp án theo tên công ty, đọc từ chính module luật."""
    js = ("import('./lib/games/redflagCases.ts').then(m => console.log(JSON.stringify("
          "m.CASES.map(c => ({name: c.name, kind: c.kind, pair: c.proofs[0]})))))")
    out = subprocess.run(["node", "-e", js], cwd=ROOT / "web", capture_output=True, text=True, encoding="utf-8", check=True)
    return {c["name"]: c for c in json.loads(out.stdout)}


def _case(page: Page, cases: dict[str, dict]) -> dict:
    return cases[page.locator("section[aria-label^='Hồ sơ số'] h2").inner_text()]


def _pin(page: Page, *rows: str) -> None:
    for r in rows:
        page.locator(f"button[data-row={r}]").click()


def _wrong(kind: str) -> str:
    return LABEL["clean" if kind != "clean" else "inventory"]


@pytest.mark.parametrize("size", [(1366, 900), (390, 844)], ids=["may-tinh", "dien-thoai"])
def test_choi_tron_mot_luot(browser, web_url, api_url, free_state, cases, size):
    ctx = _new_context(browser, web_url, api_url, storage_state=free_state)
    page = ctx.new_page()
    page.set_viewport_size({"width": size[0], "height": size[1]})
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        page.goto("/tro-choi/tham-tu-bctc")
        page.get_by_role("button", name="Mở hồ sơ").click()

        # Vụ 1: đúng cả hai, +15. Chưa đủ hai ghim thì chưa kết luận được
        c = _case(page, cases)
        verdict = page.get_by_role("group", name="Kết luận").get_by_role("button", name=LABEL[c["kind"]])
        expect(verdict).to_be_disabled()
        _pin(page, *c["pair"])
        verdict.click()
        expect(page.get_by_text("PHÁ ÁN")).to_contain_text("+15")
        page.get_by_role("button", name="Vụ tiếp theo").click()

        # Vụ 2: đúng kết luận, có kính lúp trừ 3, +12
        c = _case(page, cases)
        page.get_by_role("button", name=re.compile("^Kính lúp")).click()
        _pin(page, *c["pair"])
        page.get_by_role("group", name="Kết luận").get_by_role("button", name=LABEL[c["kind"]]).click()
        expect(page.get_by_text("PHÁ ÁN")).to_contain_text("+12")
        page.get_by_role("button", name="Vụ tiếp theo").click()

        # Vụ 3: kết luận sai, +0, xem được cặp nên ghim
        c = _case(page, cases)
        _pin(page, "gp", "ld")
        page.get_by_role("group", name="Kết luận").get_by_role("button", name=_wrong(c["kind"])).click()
        expect(page.get_by_text("BỎ LỌT")).to_contain_text("+0")
        page.get_by_role("button", name="Xem cặp này").click()
        for r in c["pair"]:
            expect(page.locator(f"button[data-row={r}]")).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Vụ tiếp theo").click()

        # Vụ 4, 5: sai, xong lượt được 27
        for name in ("Vụ tiếp theo", "Xem tổng kết"):
            c = _case(page, cases)
            _pin(page, "gp", "ld")
            page.get_by_role("group", name="Kết luận").get_by_role("button", name=_wrong(c["kind"])).click()
            page.get_by_role("button", name=name).click()
        expect(page.get_by_role("heading", level=1)).to_have_text("Tập sự")
        expect(page.get_by_text("2/5 kết luận đúng, 2/5 bằng chứng đúng")).to_be_visible()
        expect(page.get_by_text("Đã cộng +27 vào ví")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "tràn ngang"
        assert errors == []
    finally:
        ctx.close()
