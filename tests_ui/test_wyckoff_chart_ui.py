"""Trang Phương pháp Wyckoff (`/co-phieu/<mã>`, mockup Wyckoff Pro V4): biểu đồ dựng một lần, kịch bản vẽ và ẩn được, điểm
hỗ trợ cùng căn cứ, công cụ vẽ, danh sách ở cột trái, các hộp thoại; nét vẽ lưu theo tài khoản, cảnh báo giá chỉ lưu ở trình duyệt; không tràn ngang
(docs/handoff-dashboard.md#trang-phương-pháp-wyckoff)."""
from __future__ import annotations

import re

import pytest
from playwright.sync_api import Page, expect

# Số điểm có màu (nến xanh, đỏ) trên canvas chính của vùng giá: 0 là vùng nến trống
INK = """() => {
  const c = document.querySelector('[data-chart-box] tr td:nth-child(2) canvas');
  const s = document.createElement('canvas'); s.width = 300; s.height = 120;
  const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 300, 120);
  const p = x.getImageData(0, 0, 300, 120).data; let n = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.max(p[i], p[i+1], p[i+2]) - Math.min(p[i], p[i+1], p[i+2]) > 45) n++;
  return n;
}"""
SAME = "() => document.querySelector('[data-chart-box] .tv-lightweight-charts') === window.__chart"
DAY = re.compile(r"\d{2}/\d{2}/\d{4}")


def _open(page: Page, width: int = 1440, height: int = 900, path: str = "/co-phieu/DEMO") -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto(path)
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    page.wait_for_function(f"() => ({INK})() > 100")
    page.evaluate("() => { window.__chart = document.querySelector('[data-chart-box] .tv-lightweight-charts'); }")


def _show_cases(page: Page) -> None:
    """Hai thẻ kịch bản và hai đường mặc định ẩn: bấm nút ở chân biểu đồ để hiện."""
    page.get_by_role("button", name="Hiện hai kịch bản").click()
    expect(page.get_by_role("group", name="Kịch bản giá")).to_be_visible()


def _case(page: Page, which: str):
    """Thẻ kịch bản `down` hoặc `up`; tên thẻ đổi theo vị trí giá so với vùng giao dịch nên tìm theo mã."""
    return page.get_by_role("group", name="Kịch bản giá").locator(f'[data-id="{which}"][data-on]')


def _line(page: Page, which: str):
    """Phần trên của thẻ kịch bản: bấm để vẽ hoặc ẩn đường minh họa."""
    return _case(page, which).locator("button[aria-pressed]").first


def _alert_button(page: Page, label: str | re.Pattern[str]):
    return page.get_by_role("region", name="Giá DEMO").get_by_role("button", name=label)


def _draw(page: Page, tool: str, *points: tuple[float, float]) -> None:
    """Chọn công cụ rồi bấm các điểm, tọa độ theo tỷ lệ của khung vẽ."""
    page.get_by_role("group", name="Công cụ vẽ", exact=True).get_by_role("button", name=tool).click()
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    for x, y in points:
        page.mouse.click(box["x"] + box["width"] * x, box["y"] + box["height"] * y)


DRAWN = "async () => (await (await fetch('/api/analysis/DEMO/drawings?tf=1D')).json()).drawings"


def _drawn(page: Page, ok) -> list[dict]:
    """Nét vẽ đã lưu ở tài khoản, chờ tới khi `ok` (`wait_for_function` coi hàm async là đạt ngay nên không dùng được)."""
    for _ in range(50):
        items = page.evaluate(DRAWN)
        if ok(items):
            return items
        page.wait_for_timeout(100)
    raise AssertionError(f"nét vẽ đã lưu không như mong đợi: {items}")


@pytest.fixture(autouse=True)
def _clean(page: Page, web_url: str):
    """Nét vẽ lưu theo tài khoản: xóa nét của test trước."""
    page.goto("/co-phieu/DEMO")
    page.evaluate(f"""async () => {{ const all = await ({DRAWN})();
      if (all.length) await fetch('/api/analysis/DEMO/drawings', {{ method: 'POST', headers: {{ 'Content-Type': 'application/json' }}, body: JSON.stringify({{ tf: '1D', remove: all.map((x) => x.id) }}) }}); }}""")


def _readout(page: Page):
    """Dòng OHLC trên biểu đồ: ngày của nến dưới con trỏ, của sự kiện đang tô sáng, hoặc nến cuối."""
    return page.locator("section", has=page.locator("[data-chart-box]")).get_by_text(re.compile(r"DEMO · \d{2}/\d{2}/\d{4}"))


def test_bieu_do_khong_dung_lai(page: Page) -> None:
    _open(page)
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    for i in range(12):
        page.mouse.move(box["x"] + 40 + i * 40, box["y"] + 80 + i * 15)
    assert page.evaluate(SAME) and page.evaluate(INK) > 100
    for tab in ("3 quy luật", "Mức giá", "Sự kiện"):
        page.get_by_role("tab", name=tab, exact=True).click()
        assert page.evaluate(SAME) and page.evaluate(INK) > 100, tab
    for name in ("Vùng giá", "Sự kiện", "Khối lượng", "Pha"):
        layer = page.get_by_role("button", name=name, exact=True)
        for pressed in ("false", "true"):
            layer.click()
            expect(layer).to_have_attribute("aria-pressed", pressed)
            page.wait_for_timeout(80)
            assert page.evaluate(SAME) and page.evaluate(INK) > 100, name
    page.get_by_role("button", name="Tập trung vào biểu đồ").click()
    page.wait_for_timeout(200)
    big = page.locator("[data-chart-box]").bounding_box()
    assert big and big["width"] > box["width"] * 1.3 and page.evaluate(SAME) and page.evaluate(INK) > 100
    page.keyboard.press("Escape")
    expect(page.get_by_role("button", name="Tập trung vào biểu đồ")).to_be_visible()
    page.wait_for_timeout(200)
    assert page.evaluate(SAME) and page.evaluate(INK) > 100


def test_ve_lai_khi_canvas_bi_xoa(page: Page) -> None:
    _open(page)
    # Giả lập trình duyệt thu hồi rồi trả lại bộ nhớ canvas: nội dung mất, sau đó có sự kiện khôi phục
    # Xóa rồi đo trong cùng một lượt chạy, để biểu đồ không kịp tự vẽ lại ở giữa (nét vẽ vừa tải xong từ máy chủ)
    assert page.evaluate(f"""() => {{
      const c = document.querySelector('[data-chart-box] tr td:nth-child(2) canvas');
      c.width = c.width;
      window.__c = c;
      return ({INK})();
    }}""") == 0
    page.evaluate("() => { window.__c.dispatchEvent(new Event('contextrestored')); }")
    page.wait_for_function(f"() => ({INK})() > 100", timeout=3_000)


def test_ba_cot_bang_nhau_va_nam_gon_trong_man_hinh(page: Page) -> None:
    _open(page)
    edges = """() => {
      const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; };
      return { ds: r(document.querySelector('aside[aria-label="Danh sách mã"]')), giua: r(document.querySelector('main main, main')),
               pt: r(document.querySelector('[role=tab]').closest('aside, section')) };
    }"""
    e = page.evaluate(edges)
    assert abs(e["ds"][0] - e["pt"][0]) <= 1 and abs(e["ds"][1] - e["pt"][1]) <= 1, e
    assert abs(e["giua"][0] - e["ds"][0]) <= 1 and abs(e["giua"][1] - e["ds"][1]) <= 1, e
    assert e["ds"][1] <= 900, e


@pytest.mark.parametrize("width", [360, 390, 640, 768, 1024, 1100, 1440])
def test_khong_tran_ngang(page: Page, width: int) -> None:
    _open(page, width, 844)
    assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0


@pytest.mark.parametrize("width", [360, 700])
def test_re_chuot_khong_lam_bieu_do_nhay(page: Page, width: int) -> None:
    """Dòng OHLC đổi nội dung (nến, vùng Dự đoán) mà mép trên của biểu đồ đứng yên."""
    _open(page, width, 844)
    page.get_by_role("button", name="Hiện hai kịch bản").click()
    chart = page.locator("[data-chart-box]")
    chart.scroll_into_view_if_needed()
    before = chart.bounding_box()
    assert before
    for x in (0.2, 0.45, 0.7):
        page.mouse.move(before["x"] + before["width"] * x, before["y"] + 100)
        if x == 0.7:
            expect(page.get_by_text("Dự đoán minh họa · Không có dữ liệu giao dịch")).to_be_visible()
        assert chart.bounding_box() == before, x


def test_tap_trung_giu_focus_trong_bieu_do(page: Page) -> None:
    _open(page)
    _show_cases(page)
    page.get_by_role("button", name="Tập trung vào biểu đồ").click()
    exit_ = page.get_by_role("button", name="Thoát chế độ tập trung")
    expect(exit_).to_be_focused()
    for _ in range(25):
        page.keyboard.press("Tab")
        assert page.evaluate("() => document.activeElement === document.body || !!document.activeElement.closest('main main, main')?.querySelector('[data-chart-box]')")
    _case(page, "down").get_by_role("button", name="Căn cứ").click()          # hộp thoại vẫn dùng được
    page.get_by_role("dialog").get_by_role("button", name="Đóng", exact=True).click()
    page.keyboard.press("Escape")
    page.get_by_role("tab", name="Mức giá", exact=True).click()                # thoát thì phần còn lại bấm được
    expect(page.get_by_role("tab", name="Mức giá", exact=True)).to_have_attribute("aria-selected", "true")


def test_kich_ban_ve_roi_an(page: Page) -> None:
    _open(page)
    down, up = _line(page, "down"), _line(page, "up")
    cards, forecast = page.get_by_role("group", name="Kịch bản giá"), page.get_by_text("Dự đoán minh họa", exact=True)
    chart = page.locator("[data-chart-box]")
    expect(cards).to_be_hidden()                                                        # mở trang: cả thẻ và đường đều ẩn
    expect(forecast).to_have_count(0)
    tall = chart.bounding_box()["height"]
    _show_cases(page)
    expect(page.get_by_role("button", name="Ẩn tất cả")).to_be_focused()
    expect(down).to_have_attribute("aria-pressed", "true")
    expect(up).to_have_attribute("aria-pressed", "true")
    expect(forecast).to_be_visible()
    page.get_by_role("button", name="Ẩn tất cả").click()
    expect(cards).to_be_hidden()
    expect(forecast).to_have_count(0)
    page.wait_for_function("(h) => Math.abs(document.querySelector('[data-chart-box]').getBoundingClientRect().height - h) <= 1", arg=tall)
    assert page.evaluate(SAME) and page.evaluate(INK) > 100
    _show_cases(page)
    down.click()                                                                        # tắt từng đường: thẻ vẫn còn
    expect(down).to_have_attribute("aria-pressed", "false")
    expect(up).to_have_attribute("aria-pressed", "true")
    up.click()
    expect(forecast).to_have_count(0)
    expect(cards).to_be_visible()
    page.get_by_role("button", name="Ẩn hai kịch bản").click()
    expect(cards).to_be_hidden()
    page.reload()
    expect(page.get_by_role("button", name="Hiện hai kịch bản")).to_be_visible()
    expect(cards).to_be_hidden()


def test_diem_ho_tro_khop_giua_the_va_hop_danh_gia(page: Page) -> None:
    _open(page)
    _show_cases(page)
    api = page.evaluate("async () => (await (await fetch('/api/analysis/DEMO')).json()).pro")
    score = {s["id"]: s["score"] for s in api["scenarios"]}
    assert score["down"] + score["up"] == 100
    for which in ("down", "up"):
        expect(_case(page, which)).to_contain_text(f"{score[which]}/100")
    _case(page, "up").get_by_role("button", name=re.compile("Căn cứ")).click()
    box = page.get_by_role("dialog", name="Đánh giá kịch bản")
    expect(box.get_by_text(f"{score['up']}/100", exact=True)).to_be_visible()
    # Điểm cộng, trừ của từng căn cứ bắt đầu từ 50 phải ra đúng điểm hiện ở thẻ
    points = [int(m) for m in re.findall(r"([+-]?\d+) điểm(?!\w)", box.get_by_role("list").first.inner_text())]
    assert len(points) == len(api["factors"]) and 50 + sum(points) == score["up"], points
    expect(box.get_by_text("không phải xác suất", exact=False).first).to_be_visible()
    box.get_by_role("button", name="Đặt ngưỡng giá").click()
    form = page.get_by_role("dialog", name="Tạo cảnh báo giá")
    expect(form.get_by_role("button", name="Đóng cửa trên")).to_have_attribute("aria-pressed", "true")


def test_ve_hoan_tac_va_nho_net_ve(page: Page) -> None:
    _open(page)
    _draw(page, "Kẻ đường ngang", (0.3, 0.45))
    _draw(page, "Vẽ đường xu hướng", (0.15, 0.25), (0.5, 0.5))                          # hai lần bấm liền nhau không bị gộp thành bấm đúp
    _draw(page, "Đo biến động", (0.2, 0.6), (0.4, 0.35))
    assert [x["kind"] for x in _drawn(page, lambda v: len(v) == 3)] == ["hline", "slope", "ruler"]
    assert page.evaluate(SAME) and page.evaluate(INK) > 100
    page.reload()
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    undo = page.get_by_role("button", name="Hoàn tác nét vẽ")
    for left in (2, 1, 0):
        undo.click()
        _drawn(page, lambda v: len(v) == left)
    expect(undo).to_be_disabled()


def _range(page: Page) -> dict:
    """Khung Trading Range đã lưu: đúng một nét, góc đầu là phiên trái và giá cao, góc sau là phiên phải và giá thấp."""
    item = _drawn(page, lambda v: [x["kind"] for x in v] == ["range"])[0]
    assert item["a"]["t"] < item["b"]["t"] and item["a"]["price"] > item["b"]["price"], item
    return item


def test_ve_chinh_xoa_khung_trading_range(page: Page) -> None:
    _open(page)
    chart, remove = page.locator("[data-chart-box]"), page.get_by_role("button", name="Xóa khung Trading Range")
    cursor = page.get_by_role("button", name="Con trỏ", exact=True)
    _draw(page, "Vẽ Trading Range", (0.55, 0.55), (0.3, 0.3))                           # góc nào trước cũng được
    first = _range(page)
    expect(cursor).to_have_attribute("aria-pressed", "true")                            # vẽ xong về con trỏ, khung đang được chọn
    expect(remove).to_be_visible()
    expect(chart).to_have_attribute("aria-label", re.compile(r"1 khung Trading Range bạn vẽ: [\d.,]+ đến [\d.,]+, từ \d\d/\d\d/\d{4}"))
    box = chart.bounding_box()
    assert box
    at = lambda x, y: (box["x"] + box["width"] * x, box["y"] + box["height"] * y)       # noqa: E731
    # Kéo góc trên bên phải: chỉ hai cạnh đó đổi, biểu đồ đứng yên
    page.mouse.move(*at(0.55, 0.3))
    page.mouse.down()
    page.mouse.move(*at(0.65, 0.2), steps=5)
    page.mouse.up()
    _drawn(page, lambda v: v[0]["b"]["t"] > first["b"]["t"])
    wide = _range(page)
    assert wide["a"]["t"] == first["a"]["t"] and wide["b"]["price"] == first["b"]["price"] and wide["a"]["price"] > first["a"]["price"], (first, wide)
    expect(page.get_by_role("button", name="Về khung nhìn ban đầu")).to_have_count(0)
    # Esc giữa lúc kéo cạnh: khung về chỗ cũ, nhả tay không lưu gì
    page.mouse.move(*at(0.65, 0.35))
    page.mouse.down()
    page.mouse.move(*at(0.8, 0.35), steps=5)
    page.keyboard.press("Escape")
    page.mouse.move(*at(0.85, 0.35), steps=3)
    page.mouse.up()
    expect(remove).to_have_count(0)
    assert _range(page) == wide
    expect(page.get_by_role("button", name="Về khung nhìn ban đầu")).to_have_count(0)    # biểu đồ không trôi theo
    page.reload()
    expect(chart.locator("canvas").first).to_be_visible()
    page.wait_for_function(f"() => ({INK})() > 100")
    assert _range(page) == wide
    chart.click(position={"x": box["width"] * 0.32, "y": box["height"] * 0.53})          # bấm vào khung để chọn lại
    expect(remove).to_be_visible()
    remove.click()
    _drawn(page, lambda v: not v)
    expect(remove).to_have_count(0)
    expect(chart).to_be_focused()
    # Kéo thả một lần cũng ra khung; phím Delete xóa khung đang chọn
    page.get_by_role("button", name="Vẽ Trading Range", exact=True).click()
    page.mouse.move(*at(0.2, 0.3))
    page.mouse.down()
    page.mouse.move(*at(0.45, 0.5), steps=5)
    page.mouse.up()
    _range(page)
    chart.focus()
    page.keyboard.press("Delete")
    _drawn(page, lambda v: not v)
    assert page.evaluate(INK) > 100


def test_bat_tat_nhan_khung_trading_range(page: Page) -> None:
    _open(page)
    label, chart = page.get_by_role("button", name="Nhãn số liệu của khung"), page.locator("[data-chart-box]")
    _draw(page, "Vẽ Trading Range", (0.3, 0.3), (0.55, 0.55))
    expect(label).to_have_attribute("aria-pressed", "true")
    shown = chart.screenshot()
    label.click()
    expect(label).to_have_attribute("aria-pressed", "false")
    _drawn(page, lambda v: v[0].get("plain") is True)
    assert chart.screenshot() != shown
    box = chart.bounding_box()
    assert box
    at = lambda x, y: (box["x"] + box["width"] * x, box["y"] + box["height"] * y)       # noqa: E731
    page.mouse.move(*at(0.55, 0.42))                                                     # kéo cạnh không bật lại nhãn
    page.mouse.down()
    page.mouse.move(*at(0.62, 0.42), steps=5)
    page.mouse.up()
    assert _range(page)["plain"] is True
    _draw(page, "Vẽ Trading Range", (0.7, 0.2), (0.85, 0.4))                             # khung sau theo khung gần nhất
    _drawn(page, lambda v: [x.get("plain") for x in v][1:] == [True])
    label.click()
    expect(label).to_have_attribute("aria-pressed", "true")
    _drawn(page, lambda v: [x.get("plain") for x in v] == [True, None])


def test_khung_trading_range_bang_ban_phim(page: Page) -> None:
    _open(page)
    chart = page.locator("[data-chart-box]")
    page.get_by_role("button", name="Vẽ Trading Range", exact=True).click()
    expect(page.get_by_text("Chọn một góc", exact=False)).to_be_visible()
    chart.focus()
    for key in ("PageUp", "Enter"):
        page.keyboard.press(key)
    expect(page.get_by_text("Chọn góc đối diện", exact=False)).to_be_visible()
    for key in ("PageUp", "ArrowLeft", "Enter"):
        page.keyboard.press(key)
    _range(page)
    page.keyboard.press("Escape")
    expect(page.get_by_role("button", name="Xóa khung Trading Range")).to_have_count(0)
    page.keyboard.press("Enter")                                                        # nến đang chọn nằm trong khung: chọn lại
    expect(page.get_by_role("button", name="Xóa khung Trading Range")).to_be_visible()


def test_gia_san_gia_tran_mau_bang_dien_va_ngoi_sao_canh_san(page: Page, web_url: str, api_url: str) -> None:
    """Giảm sàn là xanh lơ, tăng trần là tím, không phải đỏ, xanh lá (.claude/rules/money.md)."""
    def rows(route) -> None:
        body = route.fetch(url=route.request.url.replace(web_url, api_url)).json()
        for r, (pct, state) in zip(body["rows"], ((-6.98, "floor"), (6.9, "ceiling"), (-1.83, "down"))):
            r.update(error=None, price=8.0, day_pct=pct, day_state=state)
        route.fulfill(json=body)

    page.route(re.compile(r"/api/watchlist/lists/vn30"), rows)
    _open(page)
    color = "(e) => getComputedStyle(e).color"
    token = lambda name: page.evaluate("(n) => { const e = document.createElement('i'); e.style.color = `var(--color-${n})`; document.querySelector('[data-chart-box]').append(e); const c = getComputedStyle(e).color; e.remove(); return c; }", name)  # noqa: E731
    head = page.get_by_role("region", name="Giá DEMO")
    side = page.get_by_role("complementary", name="Danh sách mã")
    side.get_by_label("Chọn danh sách").select_option(label="VN30")
    for text, name in (("-6,98%", "floor"), ("+6,90%", "ceiling"), ("-1,83%", "neg")):
        cell = side.get_by_text(text, exact=True)
        expect(cell).to_be_visible()
        assert cell.evaluate(color) == token(name), text
    star, title = head.get_by_role("button", name=re.compile("heo dõi DEMO")).bounding_box(), head.get_by_role("heading", name="DEMO").bounding_box()
    assert star and title and star["x"] > title["x"] + title["width"]
    assert abs(star["y"] + star["height"] / 2 - title["y"] - title["height"] / 2) < 3     # cùng hàng với mã và sàn


def test_danh_sach_theo_doi_day_khong_day_trang_xuong(page: Page) -> None:
    def full(route) -> None:
        if route.request.method == "POST":
            route.fulfill(status=409, json={"code": "watchlist_full", "detail": "Danh sách theo dõi đã đủ số mã của gói."})
        else:
            route.fallback()

    page.route(re.compile(r"/api/watchlist$"), full)
    _open(page, 390, 844)
    head, chart = page.get_by_role("region", name="Giá DEMO"), page.locator("[data-chart-box]")
    before = chart.bounding_box()
    head.get_by_role("button", name="Theo dõi DEMO", exact=True).click()
    note = head.get_by_text("Danh sách theo dõi đã đủ số mã của gói.")
    expect(note).to_be_visible()
    assert chart.bounding_box() == before
    head.get_by_role("button", name="Đóng").click()
    expect(note).to_have_count(0)


def test_chon_danh_sach_o_cot_trai(page: Page) -> None:
    _open(page)
    side = page.get_by_role("complementary", name="Danh sách mã")
    pick = side.get_by_label("Chọn danh sách")
    names = pick.locator("option").all_inner_texts()
    assert {"Theo dõi", "VN30", "Nắm giữ", "Nắm giữ giả lập"} <= set(names), names
    pick.select_option(label="VN30")
    expect(side.get_by_role("link", name=re.compile("^HPG"))).to_be_visible()
    expect(side.locator("svg polyline")).to_have_count(0)                              # không còn biểu đồ 20 phiên
    page.reload()
    expect(side.get_by_label("Chọn danh sách")).to_have_value("vn30")                    # nhớ danh sách đã chọn
    pick.select_option(label="Nắm giữ")
    expect(side.get_by_text("Chưa có mã nào ở Nắm giữ").or_(side.get_by_role("link").first).first).to_be_visible()


def test_phim_mui_ten_doi_nen(page: Page) -> None:
    _open(page)
    chart = page.get_by_role("img", name=re.compile("^Biểu đồ nến DEMO"))
    last = _readout(page).text_content()
    chart.focus()
    page.keyboard.press("ArrowLeft")
    expect(_readout(page)).not_to_have_text(last or "")
    page.keyboard.press("End")
    expect(_readout(page)).to_have_text(last or "")


def test_dinh_vi_su_kien_tu_backtest(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Backtest", exact=True).click()
    box = page.get_by_role("dialog", name="Kiểm chứng lịch sử")
    expect(box.get_by_text("Số mẫu", exact=True)).to_be_visible()
    expect(box.get_by_text(re.compile("^Mọi phiên")).first).to_be_visible()             # mức nền luôn đi kèm
    row = box.get_by_role("row").nth(1)
    day = DAY.search(row.text_content() or "")
    assert day
    title = row.get_by_role("cell").nth(1).get_attribute("title")
    want = DAY.search(title).group() if title else day.group()                          # ngày sự kiện, khi khác phiên ghi nhận
    row.get_by_role("button", name=re.compile("Định vị")).click()
    expect(box).to_be_hidden()
    expect(_readout(page)).to_have_text(re.compile(re.escape(want)))
    assert page.evaluate(SAME) and page.evaluate(INK) > 100


def test_cac_hop_thoai_dong_bang_esc_va_tra_focus(page: Page) -> None:
    _open(page)
    for button, title in (("Đa khung", re.compile("^Đa khung thời gian")), ("Backtest", "Kiểm chứng lịch sử"), ("Scanner", "Quét tín hiệu"),
                          ("Hỏi Wyckoff AI", "Phân tích Wyckoff AI")):
        opener = page.get_by_role("button", name=button, exact=True)
        opener.click()
        expect(page.get_by_role("dialog", name=title)).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.get_by_role("dialog")).to_have_count(0)
        expect(opener).to_be_focused()


def test_mo_hop_tu_hop_khac_van_tra_focus(page: Page) -> None:
    _open(page)
    _show_cases(page)
    opener = _case(page, "down").get_by_role("button", name="Căn cứ")
    opener.click()
    page.get_by_role("dialog", name="Đánh giá kịch bản").get_by_role("button", name="Đặt ngưỡng giá").click()
    expect(page.get_by_role("dialog", name="Tạo cảnh báo giá")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(opener).to_be_focused()


@pytest.mark.parametrize("width", [1000, 1180, 1240])
def test_khung_hep_van_du_khoi_luong(page: Page, width: int) -> None:
    """DEMO có chữ trạng thái dài: chữ đó rút gọn, số của nến không bị xén."""
    _open(page, width, 850)
    volume = page.locator("section", has=page.locator("[data-chart-box]")).get_by_text(re.compile(r"^KL \d"))
    assert volume.evaluate("(e) => { const b = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return b.right <= p.right + 1; }")
    assert volume.evaluate("(e) => { const s = e.parentElement.nextElementSibling.getBoundingClientRect(); return e.getBoundingClientRect().right <= s.left && s.right <= e.parentElement.parentElement.getBoundingClientRect().right + 1; }")


def test_da_khung_du_ba_khung(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Đa khung", exact=True).click()
    box = page.get_by_role("dialog", name=re.compile("^Đa khung thời gian"))
    for name in ("Ngày · 1D", "Tuần · 1W", "Tháng · 1M"):
        expect(box.get_by_text(name, exact=True)).to_be_visible()


def test_ai_ve_kich_ban_va_tra_loi(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Hỏi Wyckoff AI", exact=True).click()
    box = page.get_by_role("dialog", name="Phân tích Wyckoff AI")
    expect(box.get_by_text("Theo quy tắc", exact=True)).to_be_visible()                 # máy chủ test không có LLM: không ghi "AI"
    ask = box.get_by_label("Hỏi về DEMO")
    ask.fill("Pha hiện tại là gì?")
    ask.press("Enter")
    expect(box.get_by_text("Trả lời theo mẫu", exact=False)).to_be_visible()
    expect(box.get_by_text("Theo quy tắc", exact=True)).to_be_visible()
    box.get_by_role("tab", name="Nhận định").click()
    box.get_by_role("button", name=re.compile("^Vẽ (phục hồi|hướng tăng)")).click()
    expect(box).to_be_hidden()
    expect(_line(page, "up")).to_have_attribute("aria-pressed", "true")


def test_canh_bao_gia_chi_luu_o_trinh_duyet(page: Page) -> None:
    writes: list[str] = []
    page.on("request", lambda r: writes.append(r.url) if r.method != "GET" and "/api/" in r.url else None)
    _open(page)
    _alert_button(page, "Tạo cảnh báo").click()
    box = page.get_by_role("dialog", name="Tạo cảnh báo giá")
    price, save = box.get_by_label("Ngưỡng giá"), box.get_by_role("button", name="Lưu cảnh báo")
    expect(price).to_have_value(re.compile(r"^\d+,\d\d$"))                 # điền sẵn kiểu Việt Nam, không phải 20.45
    price.fill("0")
    expect(save).to_be_disabled()
    box.get_by_role("button", name=re.compile("^Kháng cự|^Đỉnh 20 phiên")).first.click()    # mức có sẵn điền vào ô giá
    expect(price).not_to_have_value("0")
    box.get_by_role("button", name="Đóng cửa dưới").click()
    price.fill("9999")                                                                 # đóng cửa chắc chắn dưới mốc này
    at = save.bounding_box()
    save.click()
    expect(box.get_by_text("Đã lưu · 1")).to_be_visible()
    assert save.bounding_box() == at                                                   # hộp dài thêm xuống dưới, nút đứng yên
    expect(save).to_be_focused()
    box.get_by_role("button", name="Đóng cửa trên").click()
    save.click()
    expect(box.get_by_text("Đã lưu · 2")).to_be_visible()
    page.keyboard.press("Escape")
    expect(_alert_button(page, "Đã thỏa · 1")).to_be_visible()
    page.reload()
    expect(_alert_button(page, "Đã thỏa · 1")).to_be_visible()
    _alert_button(page, "Đã thỏa · 1").click()
    remove = page.get_by_role("dialog").get_by_role("button", name=re.compile("^Xóa"))
    remove.first.click()
    expect(remove).to_have_count(1)
    remove.first.click()
    page.keyboard.press("Escape")
    expect(_alert_button(page, "Tạo cảnh báo")).to_be_visible()
    assert not [u for u in writes if "alert" in u or "draw" in u], writes


def test_ma_loi_van_con_danh_sach_va_o_nhap_ma(page: Page) -> None:
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/co-phieu/ZZZ")
    expect(page.get_by_role("complementary", name="Danh sách mã")).to_be_visible()
    expect(page.get_by_role("textbox", name="Mã", exact=True)).to_be_visible()          # hàng tiêu đề hiện lại khi không có thanh mã
    expect(page.locator("[data-chart-box]")).to_have_count(0)
