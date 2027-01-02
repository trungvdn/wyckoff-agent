"""RSI, MACD ở trang Phương pháp Wyckoff (#112, docs/handoff-dashboard.md#động-lượng-rsi-macd): hai làn mặc định tắt, bật tắt độc lập với
khối lượng, điện thoại mỗi lúc một làn, mục Động lượng khớp API."""
from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Iterator

import pytest
from playwright.sync_api import Page, Route, expect

from wyckoff.synthetic import make_wyckoff_accumulation


def _open(page: Page, width: int = 1440, height: int = 900, symbol: str = "DEMO") -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto(f"/co-phieu/{symbol}")
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()


def _layer(page: Page, name: str):
    return page.get_by_role("button", name=name, exact=True)


def _panes(page: Page) -> list[int]:
    """Chiều cao từng pane, từ trên xuống, không tính trục ngày và vạch ngăn."""
    page.wait_for_timeout(200)
    rows = page.evaluate("() => [...document.querySelectorAll('[data-chart-box] table tr')].map((r) => r.getBoundingClientRect().height)")
    return [round(h) for h in rows[:-1] if h > 5]


def test_mac_dinh_tat_va_bat_tung_lan(page: Page) -> None:
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    _open(page)
    for name in ("RSI", "MACD"):
        expect(_layer(page, name)).to_have_attribute("aria-pressed", "false")
    before = _panes(page)
    assert len(before) == 2
    _layer(page, "MACD").click()
    assert len(_panes(page)) == 3
    _layer(page, "RSI").click()
    both = _panes(page)
    assert len(both) == 4 and both[0] >= sum(both[1:]) * 0.85 and max(both[1:]) - min(both[1:]) <= 2
    # Tắt rồi bật khối lượng: không để lại pane trống, không gộp pane
    _layer(page, "Khối lượng").click()
    assert len(_panes(page)) == 3
    _layer(page, "Khối lượng").click()
    assert len(_panes(page)) == 4
    for name in ("RSI", "MACD"):
        _layer(page, name).click()
    assert _panes(page) == before
    assert errors == []


@pytest.mark.parametrize("width", [1920, 1440, 1366, 1280, 1100, 900, 390, 360])
def test_hang_nut_khong_tran(page: Page, width: int) -> None:
    _open(page, width)
    expect(_layer(page, "MACD")).to_be_visible()
    # Phóng to để nút Về khung nhìn ban đầu cũng hiện: hàng nút ở lúc dài nhất
    page.locator("[data-chart-box]").focus()
    page.keyboard.press("+")
    expect(page.get_by_role("button", name="Về khung nhìn ban đầu")).to_be_visible()
    out = page.evaluate("""() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'MACD').parentElement, r = b.getBoundingClientRect();
        return { over: b.scrollWidth - b.clientWidth, last: Math.max(...[...b.children].map((x) => x.getBoundingClientRect().right)) - r.right,
                 rows: new Set([...b.children].filter((x) => x.getAttribute('aria-pressed') && x.textContent).map((x) => Math.round(x.getBoundingClientRect().top))).size }; }""")
    assert out["over"] <= 1 and out["last"] <= 1 and out["rows"] == (1 if width > 700 else 2), out


def test_dien_thoai_moi_luc_mot_lan(page: Page) -> None:
    _open(page, 390, 844)
    _layer(page, "RSI").click()
    _layer(page, "MACD").click()
    expect(_layer(page, "MACD")).to_have_attribute("aria-pressed", "true")
    expect(_layer(page, "RSI")).to_have_attribute("aria-pressed", "false")
    assert len(_panes(page)) == 3
    _layer(page, "MACD").click()
    assert len(_panes(page)) == 2


def test_duong_ema_bat_tat_tung_cap(page: Page) -> None:
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    _open(page)
    button = page.get_by_role("button", name="EMA", exact=True)
    button.click()
    menu = page.get_by_role("group", name="Đường EMA")
    menu.get_by_role("button", name="EMA 10/20").click()
    chart = page.locator("[data-ema-key]")
    expect(chart).to_contain_text("EMA10")
    expect(chart).to_contain_text("EMA20")
    expect(chart).not_to_contain_text("EMA50")
    menu.get_by_role("button", name="EMA 20/50").click()
    menu.get_by_role("button", name="EMA 10/20").click()
    expect(chart).to_contain_text("EMA50")
    expect(chart).not_to_contain_text("EMA10")
    page.keyboard.press("Escape")
    expect(menu).to_be_hidden()
    assert len(_panes(page)) == 2 and errors == []


def test_muc_dong_luong_khop_api(page: Page) -> None:
    _open(page)
    m = page.evaluate("async () => (await (await fetch('/api/analysis/DEMO')).json()).momentum")
    page.get_by_role("tab", name="3 quy luật", exact=True).click()
    panel = page.get_by_role("tabpanel")
    expect(panel.get_by_role("heading", name="Động lượng")).to_be_visible()
    for text in ("Chỉ để đối chiếu", m["rsi_text"], m["macd_text"], "Không tính vào pha, sự kiện hay điểm hỗ trợ."):
        expect(panel).to_contain_text(text)


def test_khong_tinh_duoc_thi_noi_ro(page: Page) -> None:
    """Trang do server dựng nên API giả ở trình duyệt không tới được: sửa thẳng phần dữ liệu trang nhận về sau khi phân tích lại."""
    hits: list[int] = []

    def broken(route: Route) -> None:
        r = route.fetch()
        body, n = re.subn(r'"momentum":\{.*?"macd_text":"[^"]*"\}', '"momentum":null', r.body().decode("utf-8"))
        hits.append(n)
        route.fulfill(response=r, body=body)
    _open(page)
    page.route(re.compile(r"/co-phieu/DEMO\?.*_rsc="), broken)
    page.get_by_role("button", name="Phân tích lại", exact=True).click()
    for name in ("RSI", "MACD"):
        expect(_layer(page, name)).to_be_disabled()
    assert sum(hits) >= 1
    page.get_by_role("tab", name="3 quy luật", exact=True).click()
    expect(page.get_by_role("tabpanel")).to_contain_text("Chưa tính được RSI, MACD của mã này")


@pytest.fixture
def lan(server_env: dict[str, str]) -> Iterator[None]:
    """DEMO không có giá trực tiếp: chép nến tổng hợp thành mã LAN trong cache riêng của phiên test, xong thì xóa."""
    file = Path(server_env["WYCKOFF_CACHE_DIR"]) / "LAN_1D.csv"
    file.parent.mkdir(parents=True, exist_ok=True)
    make_wyckoff_accumulation().to_csv(file, index_label="date")
    yield
    for _ in range(40):                                    # Windows: server có thể còn đang đọc file
        try:
            file.unlink()
            break
        except PermissionError:
            time.sleep(.1)


@pytest.mark.parametrize("width", [390, 360])
def test_dien_thoai_thanh_nut_khong_cao_them(page: Page, width: int, lan: None) -> None:
    """Có nút Giá trực tiếp, rồi phóng biểu đồ để hiện nút Về khung nhìn ban đầu: thanh vẫn hai hàng, biểu đồ đứng yên."""
    page.route("**/api/realtime", lambda r: r.fulfill(json={"enabled": True, "market_open": False}))
    _open(page, width, 844, "LAN")
    expect(page.get_by_role("button", name="Giá trực tiếp")).to_be_visible()
    chart = page.locator("[data-chart-box]")
    before = chart.bounding_box()
    tops = """() => { const q = [...document.querySelectorAll('button')].find((x) => x.textContent === 'MACD').parentElement, b = q.getBoundingClientRect();
        const r = [...q.querySelectorAll('button')].map((x) => x.getBoundingClientRect()).filter((x) => x.width);
        return { rows: new Set(r.map((x) => Math.round(x.top))).size, over: Math.max(...r.map((x) => x.right)) - b.right, small: r.filter((x) => x.width < 43.5).length }; }"""
    first = page.evaluate(tops)
    assert first["rows"] == 2 and first["over"] <= 0.5 and first["small"] == 0, first
    chart.focus()
    page.keyboard.press("+")
    expect(page.get_by_role("button", name="Về khung nhìn ban đầu")).to_be_visible()
    after = page.evaluate(tops)
    assert after["rows"] == 2 and after["over"] <= 0.5 and after["small"] == 0, after
    assert chart.bounding_box() == before


def test_doi_khung_nhin_dat_lai_truc_lan(page: Page) -> None:
    """Kéo trục phải của làn RSI rồi bấm Về khung nhìn ban đầu: tỷ lệ làn trở lại như lúc đầu."""
    _open(page)
    _layer(page, "RSI").click()
    page.wait_for_timeout(300)
    rows = page.locator("[data-chart-box] table tr")
    box = [b for b in (rows.nth(i).bounding_box() for i in range(rows.count())) if b and b["height"] > 5][2]
    clip = {"x": box["x"], "y": box["y"] + 24, "width": box["width"] - 90, "height": box["height"] - 26}
    first = page.screenshot(clip=clip)
    x, y = box["x"] + box["width"] - 20, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y + 30, steps=5)
    page.mouse.up()
    page.mouse.move(5, 5)
    page.wait_for_timeout(200)
    assert page.screenshot(clip=clip) != first
    page.locator("[data-chart-box]").focus()
    page.keyboard.press("+")
    page.get_by_role("button", name="Về khung nhìn ban đầu").click()
    page.mouse.move(5, 5)
    page.wait_for_timeout(400)
    assert page.screenshot(clip=clip) == first


def _drag(page: Page, name: str, dy: int) -> None:
    b = page.get_by_role("separator", name=f"Chiều cao làn {name}").bounding_box()
    assert b
    x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y + dy, steps=6)
    page.mouse.up()


def test_keo_mep_lan_de_doi_chieu_cao(page: Page) -> None:
    _open(page)
    expect(page.get_by_role("separator", name=re.compile("^Chiều cao làn"))).to_have_count(0)
    for name in ("RSI", "MACD"):
        _layer(page, name).click()
    price, vol, rsi, macd = _panes(page)
    _drag(page, "RSI", -60)                                       # kéo lên: RSI cao thêm, chỗ lấy của vùng nến
    a = _panes(page)
    assert abs(a[2] - rsi - 60) <= 2 and abs(a[0] - price + 60) <= 2 and abs(a[1] - vol) <= 2 and abs(a[3] - macd) <= 2, a
    _drag(page, "MACD", 20)                                       # kéo xuống: MACD thấp đi
    b = _panes(page)
    assert abs(b[3] - macd + 20) <= 2 and abs(b[2] - a[2]) <= 2, b
    _drag(page, "MACD", -900)                                     # kéo quá tay: vùng nến vẫn còn chỗ
    assert _panes(page)[0] >= 105
    _drag(page, "MACD", 900)
    assert 42 <= _panes(page)[3] <= 46
    edge = page.get_by_role("separator", name="Chiều cao làn MACD")
    edge.focus()
    page.keyboard.press("ArrowUp")
    c = _panes(page)
    assert 54 <= c[3] <= 58
    # Mép kéo nằm đúng ranh giới làn; tải lại trang vẫn nhớ
    top = page.evaluate("() => [...document.querySelectorAll('[data-chart-box] table tr')].filter((r) => r.getBoundingClientRect().height > 5)[3].getBoundingClientRect().top")
    box = edge.bounding_box()
    assert box and abs(box["y"] + box["height"] / 2 - top) <= 3, (box, top)
    page.reload()
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    for name in ("RSI", "MACD"):
        _layer(page, name).click()
    assert all(abs(x - y) <= 2 for x, y in zip(_panes(page), c))
    expect(edge).to_have_attribute("aria-valuenow", str(round(c[3] / sum(c) * 100)))


@pytest.mark.parametrize("size", [(1920, 1080), (1440, 900), (1366, 650), (1280, 720), (1000, 768)])
def test_ca_trang_vua_mot_khung_man_hinh(page: Page, size: tuple[int, int]) -> None:
    _open(page, *size)
    fits = "document.documentElement.scrollHeight - innerHeight"
    for name in ("RSI", "MACD"):
        _layer(page, name).click()
    page.wait_for_timeout(300)
    assert page.evaluate(fits) <= 0
    page.get_by_role("button", name="Hiện hai kịch bản").click()
    page.wait_for_timeout(300)
    assert page.evaluate(fits) <= 0
    legal = page.get_by_role("navigation", name="Văn bản pháp lý")      # chân trang chung ẩn đi thì link pháp lý vẫn thấy
    expect(legal).to_have_count(1)
    for label in ("Điều khoản sử dụng", "Quyền riêng tư", "Miễn trừ trách nhiệm"):
        r = legal.get_by_role("link", name=label).bounding_box()
        assert r and r["y"] + r["height"] <= size[1], (label, r)


@pytest.mark.parametrize("size", [(900, 900), (768, 1024), (430, 932), (390, 844), (390, 664), (360, 800), (360, 640)])
def test_man_hep_bon_phan_deu_vua_mot_khung(page: Page, size: tuple[int, int]) -> None:
    """Điện thoại, máy tính bảng: phần nào cũng vừa khung màn hình, trang không cuộn; link pháp lý vẫn mở được."""
    _open(page, *size)
    for view in ("chart", "cases", "analysis", "list"):
        page.locator(f"[data-view-id={view}]").click()
        page.wait_for_timeout(150)
        assert page.evaluate("document.documentElement.scrollHeight - innerHeight") <= 0, view
        bar = page.get_by_role("group", name="Phần đang xem").bounding_box()
        assert bar and bar["y"] + bar["height"] <= size[1], (view, bar)
        if view == "cases":
            cards = page.get_by_role("group", name="Kịch bản giá").locator("[data-on]")
            assert cards.count() == 2 and all(c.evaluate("(e) => e.scrollWidth <= e.clientWidth + 1") for c in cards.all())
        if view == "analysis":
            legal = page.get_by_role("navigation", name="Văn bản pháp lý")
            expect(legal).to_have_count(1)
            for label in ("Điều khoản sử dụng", "Quyền riêng tư", "Miễn trừ trách nhiệm"):
                r = legal.get_by_role("link", name=label).bounding_box()
                assert r and r["x"] >= 0 and r["x"] + r["width"] <= size[0] and r["y"] + r["height"] <= size[1], (label, r)
    page.locator("[data-view-id=chart]").click()
    chart = page.locator("[data-chart-box]").bounding_box()
    assert chart and chart["height"] >= 150, chart


@pytest.mark.parametrize("width", [1920, 1440, 1366, 1280, 1100])
def test_hang_nut_khong_tran_khi_co_gia_truc_tiep(page: Page, width: int, lan: None) -> None:
    page.route("**/api/realtime", lambda r: r.fulfill(json={"enabled": True, "market_open": False}))
    _open(page, width, 900, "LAN")
    expect(page.get_by_role("button", name="Giá trực tiếp")).to_be_visible()
    bar = _layer(page, "MACD").locator("xpath=..")
    assert bar.evaluate("(b) => b.scrollWidth - b.clientWidth") <= 0


def test_dien_thoai_giu_chan_trang_chung(page: Page) -> None:
    _open(page, 390, 844)
    expect(page.locator("footer")).to_be_visible()
    expect(page.get_by_role("navigation", name="Văn bản pháp lý")).to_have_count(1)
