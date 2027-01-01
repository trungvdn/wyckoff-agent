"""Nét vẽ trên biểu đồ Phương pháp Wyckoff lưu theo tài khoản (#106, docs/handoff-dashboard.md#công-cụ-vẽ): mở ở trình duyệt khác vẫn thấy, riêng
từng khung thời gian, mất mạng thì giữ lại và gửi sau, chuyển nét cũ của trình duyệt, dời theo giá điều chỉnh."""
from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, expect

API = "/api/analysis/DEMO/drawings"
UNDO = "Hoàn tác nét vẽ"


def _saved(page: Page, tf: str = "1D") -> list[dict]:
    return page.evaluate(f"async () => (await (await fetch('{API}?tf={tf}')).json()).drawings")


def _post(page: Page, body: dict) -> int:
    return page.evaluate(f"""async (b) => (await fetch('{API}', {{ method: 'POST', headers: {{ 'Content-Type': 'application/json' }}, body: JSON.stringify(b) }})).status""", body)


def _until(page: Page, ok, tf: str = "1D") -> list[dict]:
    """Chờ máy chủ lưu xong (`wait_for_function` coi hàm async là đạt ngay nên không dùng được)."""
    for _ in range(50):
        items = _saved(page, tf)
        if ok(items):
            return items
        page.wait_for_timeout(100)
    raise AssertionError(f"nét vẽ đã lưu không như mong đợi: {items}")


def _wait(page: Page, count: int, tf: str = "1D") -> list[dict]:
    return _until(page, lambda v: len(v) == count, tf)


@pytest.fixture(autouse=True)
def _clean(page: Page, web_url: str):
    page.goto("/co-phieu/DEMO")
    for tf in ("1D", "1W"):
        _post(page, {"tf": tf, "remove": [x["id"] for x in _saved(page, tf)]})
    page.set_viewport_size({"width": 1440, "height": 900})


def _open(page: Page, path: str = "/co-phieu/DEMO") -> None:
    page.goto(path)
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    page.wait_for_timeout(400)


def _line(page: Page, y: float = 0.45) -> None:
    page.get_by_role("button", name="Kẻ đường ngang").click()
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    page.mouse.click(box["x"] + box["width"] * 0.4, box["y"] + box["height"] * y)


def test_xoa_du_lieu_trinh_duyet_van_con_va_rieng_tung_khung(page: Page) -> None:
    _open(page)
    undo = page.get_by_role("button", name=UNDO)
    expect(undo).to_be_disabled()
    _line(page)
    item = _wait(page, 1)[0]
    assert item["kind"] == "hline" and item["a"]["ref"]["c"] > 0
    page.wait_for_function("() => !Object.keys(localStorage).some((k) => k.includes(':draw:'))")
    page.evaluate("() => localStorage.clear()")                                  # như mở ở máy khác
    assert _post(page, {"tf": "1W", "put": [{"id": "ngang-tuan", "kind": "hline", "a": {"t": "2023-09-01", "price": 21}}]}) == 204   # DEMO không đủ nến tuần để mở
    _open(page)
    expect(undo).to_be_enabled()
    undo.click()
    _wait(page, 0)
    expect(undo).to_be_disabled()                                                # nét của khung tuần không hiện ở khung ngày
    assert len(_saved(page, "1W")) == 1


def test_mat_mang_giu_net_va_gui_lai(page: Page) -> None:
    _open(page)
    page.route("**/api/**", lambda r: r.abort())                                  # mất mạng hẳn, không hỏi được cả phiên đăng nhập
    _line(page)
    toast = page.get_by_role("group", name="Thông báo ghi chú và nét vẽ")
    expect(toast.get_by_text("Chưa lưu được nét vẽ")).to_be_visible()
    expect(page.get_by_role("button", name=UNDO)).to_be_enabled()
    page.unroute("**/api/**")
    toast.get_by_role("button", name="Thử lại").click()
    expect(toast).to_have_count(0)
    _wait(page, 1)
    page.wait_for_function("() => !Object.keys(localStorage).some((k) => k.includes(':draw:'))")
    # Tải lại trang khi vẫn chưa gửi được: nét nằm tạm trong trình duyệt, lần mở sau tự gửi
    page.route("**/api/**", lambda r: r.abort())                                  # mất mạng hẳn, không hỏi được cả phiên đăng nhập
    _line(page, 0.3)
    page.wait_for_function("() => Object.keys(localStorage).some((k) => k.includes(':draw:'))")
    page.unroute("**/api/**")
    page.reload()
    _wait(page, 2)
    page.wait_for_function("() => !Object.keys(localStorage).some((k) => k.includes(':draw:'))")
    # Xóa lúc mất mạng cũng được nhớ
    expect(page.get_by_role("button", name=UNDO)).to_be_enabled()
    page.route("**/api/**", lambda r: r.abort())
    page.get_by_role("button", name=UNDO).click()
    expect(toast.get_by_text("Chưa lưu được nét vẽ")).to_be_visible()
    page.unroute("**/api/**")
    page.reload()
    _wait(page, 1)
    page.wait_for_function("() => !Object.keys(localStorage).some((k) => k.includes(':draw:'))")


def test_chuyen_net_cu_cua_trinh_duyet(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Tạo cảnh báo", exact=True).first.click()    # khóa cảnh báo giá có cùng mã tài khoản
    page.get_by_role("button", name="Lưu cảnh báo", exact=True).click()
    page.keyboard.press("Escape")
    who = page.evaluate("() => Object.keys(localStorage).find((k) => k.endsWith(':rules:DEMO')).split(':')[2]")
    key, day = f"wyckoff:pro:{who}:draw:DEMO:1D", "2023-09-01"
    other = re.sub("pro:[^:]+", "pro:nguoikhac", key)
    old = json.dumps([{"kind": "hline", "a": {"t": day, "price": 21}}, {"kind": "range", "a": {"t": day, "price": 22}, "b": {"t": "2023-10-02", "price": 19}, "plain": True}])
    page.evaluate("([k, o, v]) => { localStorage.setItem(k, v); localStorage.setItem(o, v); }", [key, other, old])
    page.reload()
    items = _wait(page, 2)
    assert [x["kind"] for x in items] == ["hline", "range"] and items[1]["plain"] is True
    _until(page, lambda v: all("ref" in x["a"] for x in v))                      # bổ sung giá tham chiếu
    assert page.evaluate("(k) => localStorage.getItem(k)", key) is None and page.evaluate("(k) => localStorage.getItem(k)", other) == old


def test_gia_cu_bi_dieu_chinh_thi_khung_doi_theo(page: Page) -> None:
    bars = page.evaluate("async () => (await (await fetch('/api/analysis/DEMO?tf=1D')).json()).bars")
    a, b = bars[-60], bars[-20]
    ref = bars[-90]
    point = lambda bar, price: {"t": bar["t"], "price": price, "ref": {"t": ref["t"], "c": ref["c"] * 2}}     # noqa: E731  lúc vẽ giá cao gấp đôi
    assert _post(page, {"tf": "1D", "put": [{"id": "khung-cu", "kind": "range", "a": point(a, 50), "b": point(b, 40)}]}) == 204
    _open(page)
    expect(page.locator("[data-chart-box]")).to_have_attribute("aria-label", re.compile("1 khung Trading Range bạn vẽ: 20,00 đến 25,00"))


def test_doi_tai_khoan_o_tab_khac_khong_gui_nham(page: Page, api_url: str) -> None:
    _open(page)
    session = page.request.get(f"{api_url}/api/auth/session").json()              # `route.fetch()` không qua bước chuyển cổng của conftest
    page.route("**/api/auth/session", lambda r: r.fulfill(json={**session, "username": "nguoi-khac"}))
    sent: list[str] = []
    page.on("request", lambda r: sent.append(r.url) if r.method == "POST" and API in r.url else None)
    _line(page)
    toast = page.get_by_role("group", name="Thông báo ghi chú và nét vẽ")
    expect(toast.get_by_text("đã đổi tài khoản")).to_be_visible()
    assert sent == [] and _saved(page) == []
    page.unroute("**/api/auth/session")
    toast.get_by_role("button", name="Tải lại trang").click()                    # chủ cũ đăng nhập lại: nét vẫn còn và tự lưu
    _wait(page, 1)
