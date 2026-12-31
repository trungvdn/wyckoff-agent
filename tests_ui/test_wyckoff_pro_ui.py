"""Trang Phương pháp Wyckoff, bản V4.1: năm nút một hàng ở mọi cỡ màn, phần quan trọng nằm trọn màn đầu của laptop, ẩn hiện từng cột, chế độ tập
trung, bốn phần của màn hẹp, và các trạng thái rỗng, lỗi, chậm của các hộp thoại (docs/handoff-dashboard.md#trang-phương-pháp-wyckoff).
Trạng thái hiếm được giả ở trình duyệt bằng `page.route`, không đưa dữ liệu giả vào máy chủ."""
from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, Route, expect

VIEWPORTS = [(1920, 940), (1536, 864), (1440, 900), (1366, 768), (1280, 720), (1024, 768), (820, 900), (390, 844), (360, 800), (844, 390),
             (1093, 614)]                      # 1093x614: màn 1366x768 phóng 125%
LAPTOPS = [v for v in VIEWPORTS if v[0] >= 1000]
ALERT = re.compile("^(Tạo cảnh báo|Cảnh báo|Đã thỏa)")
LONG_NAME = "Tổng Công ty Cổ phần Vận tải Dầu khí và Dịch vụ Hàng hải Thái Bình Dương Việt Nam"


def _open(page: Page, width: int = 1366, height: int = 768, path: str = "/co-phieu/DEMO") -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto(path)
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()


def _json(route: Route, body: dict, status: int = 200) -> None:
    route.fulfill(status=status, content_type="application/json", body=json.dumps(body))


def _pro(page: Page) -> dict:
    return page.evaluate("async () => (await (await fetch('/api/analysis/DEMO')).json()).pro")


def _show_cases(page: Page) -> None:
    """Hai thẻ kịch bản và hai đường mặc định ẩn: bấm nút ở chân biểu đồ để hiện."""
    page.get_by_role("button", name="Hiện hai kịch bản").click()
    expect(page.get_by_role("group", name="Kịch bản giá")).to_be_visible()


def _case(page: Page, which: str):
    return page.get_by_role("group", name="Kịch bản giá").locator(f'[data-id="{which}"][data-on]')


def _view(page: Page, name: str) -> None:
    page.get_by_role("group", name="Phần đang xem").get_by_role("button", name=name, exact=True).click()


def _chart_width(page: Page) -> float:
    box = page.locator("[data-chart-box]").bounding_box()
    assert box
    return box["width"]


def _five_buttons(page: Page) -> None:
    group = page.get_by_role("group", name="Công cụ Wyckoff")
    buttons = group.get_by_role("button")
    expect(buttons).to_have_count(5)
    names = [b.get_attribute("aria-label") or b.inner_text().strip() for b in buttons.all()]
    assert names[:4] == ["Đa khung", "Backtest", "Scanner", "Ghi chú"] and ALERT.match(names[4]), names
    boxes = [b.bounding_box() for b in buttons.all()]
    centres = [b["y"] + b["height"] / 2 for b in boxes]
    size = page.viewport_size
    assert max(centres) - min(centres) <= 2, (size, centres)
    assert all(a["x"] + a["width"] <= b["x"] + 0.5 for a, b in zip(boxes, boxes[1:])), (size, boxes)
    assert boxes[0]["x"] >= 0 and boxes[-1]["x"] + boxes[-1]["width"] <= size["width"], (size, boxes)
    for b in buttons.all():                      # chữ không bị xén trong nút
        assert b.evaluate("(e) => e.scrollWidth <= e.clientWidth + 1"), (size, b.inner_text())


@pytest.mark.parametrize("extra", ["thường", "đủ nút Mua Bán, tên dài, cảnh báo đã thỏa"])
def test_nam_nut_mot_hang_o_moi_co_man(page: Page, as_admin, extra: str) -> None:
    if extra != "thường":
        as_admin(page)
        page.route("**/api/broker/dnse/trading", lambda r: _json(r, {"enabled": True, "sandbox": True, "connected": True, "account_no": "0001", "token_expires": None}))
        page.route("**/api/symbols", lambda r: _json(r, {"symbols": [{"symbol": "DEMO", "exchange": "UPCOM", "name": LONG_NAME, "alias": None}]}))
    _open(page)
    if extra != "thường":
        page.get_by_role("button", name=ALERT).first.click()
        page.get_by_role("button", name="Lưu cảnh báo", exact=True).click()
        page.keyboard.press("Escape")
        who = page.evaluate("async () => (await (await fetch('/api/auth/session')).json()).username")
        keys = page.evaluate("() => Object.keys(localStorage)")
        assert who and not any(who in k for k in keys), keys                       # khóa lưu không lộ tên đăng nhập trên máy dùng chung
        key = next(k for k in keys if k.endswith(":rules:DEMO"))
        page.evaluate("([key]) => localStorage.setItem(key, JSON.stringify([{side: 'down', price: 9999}, {side: 'up', price: 9999}, {side: 'up', price: 8888}]))", [key])
        page.reload()
        expect(page.get_by_role("button", name="Đã thỏa · 1")).to_be_visible()
        expect(page.get_by_role("button", name="Mua DEMO")).to_be_visible()
    for width, height in VIEWPORTS:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(150)
        _five_buttons(page)
        assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0, (width, height)


def test_laptop_thay_du_nut_ma_khong_cuon(page: Page) -> None:
    _open(page)
    _show_cases(page)
    for width, height in LAPTOPS:
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        for which in ("down", "up"):
            for name in ("Căn cứ", re.compile("^(Vẽ|Ẩn) đường"), "Đặt cảnh báo"):
                b = _case(page, which).get_by_role("button", name=name).last.bounding_box()
                assert b and b["y"] >= 0 and b["y"] + b["height"] <= height, (width, height, which, name, b)
        ai = page.get_by_role("button", name="Hỏi Wyckoff AI", exact=True).bounding_box()
        assert ai and ai["y"] + ai["height"] <= height, (width, height, ai)


def test_an_hien_tung_cot_va_nho_lua_chon(page: Page) -> None:
    _open(page)
    side, chart = page.get_by_role("complementary", name="Danh sách mã"), _chart_width(page)
    page.get_by_role("button", name="Ẩn Watchlist", exact=True).click()
    expect(side).to_be_hidden()
    wider = _chart_width(page)
    assert wider > chart * 1.2
    expect(page.get_by_role("tab", name="Tổng quan", exact=True)).to_be_visible()                  # hai cột độc lập
    page.get_by_role("button", name="Ẩn cột phân tích", exact=True).click()
    expect(page.get_by_role("tab", name="Tổng quan", exact=True)).to_be_hidden()
    assert _chart_width(page) > wider * 1.2
    page.reload()
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    expect(side).to_be_hidden()                                                                      # nhớ trên máy tính
    page.get_by_role("button", name="Hiện Watchlist", exact=True).click()
    page.get_by_role("button", name="Hiện cột phân tích", exact=True).click()
    expect(side).to_be_visible()
    assert abs(_chart_width(page) - chart) <= 1


def test_tap_trung_bang_phim_roi_ve_dung_bo_cuc(page: Page) -> None:
    _open(page)
    _show_cases(page)
    page.get_by_role("button", name="Ẩn Watchlist", exact=True).click()
    before = _chart_width(page)
    search = page.get_by_role("tab", name="Tổng quan", exact=True)
    search.focus()
    page.keyboard.press("f")
    leave = page.get_by_role("button", name="Thoát chế độ tập trung")
    expect(leave).to_be_visible()
    assert _chart_width(page) > before
    cover = page.locator("main").filter(has=page.locator("[data-chart-box]")).last.bounding_box()
    assert cover and cover["x"] == 0 and cover["width"] == page.evaluate("document.body.getBoundingClientRect().width"), cover   # không lộ trang ở hai mép
    _case(page, "down").get_by_role("button", name="Căn cứ").click()
    page.keyboard.press("Escape")                                                                    # Esc lần đầu chỉ đóng hộp đang mở
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(leave).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("button", name="Tập trung vào biểu đồ")).to_be_visible()
    expect(page.get_by_role("complementary", name="Danh sách mã")).to_be_hidden()                    # về đúng bố cục trước đó
    assert abs(_chart_width(page) - before) <= 1
    page.get_by_role("button", name="Hiện Watchlist", exact=True).click()
    page.get_by_role("complementary", name="Danh sách mã").get_by_role("searchbox").press_sequentially("ff")   # đang gõ thì F là chữ
    expect(page.get_by_role("button", name="Tập trung vào biểu đồ")).to_be_visible()


def test_man_hep_moi_phan_mot_nut(page: Page) -> None:
    _open(page, 390, 844)
    group = page.get_by_role("group", name="Phần đang xem")
    chart = page.locator("[data-chart-box]")
    _view(page, "Kịch bản")
    expect(chart).to_be_hidden()
    _case(page, "down").get_by_role("button", name=re.compile("^Vẽ đường")).click()
    expect(chart).to_be_visible()                                                                    # vẽ xong thì về biểu đồ để thấy đường
    _view(page, "Kịch bản")
    _case(page, "down").get_by_role("button", name=re.compile("^Ẩn đường")).click()
    expect(group.get_by_role("button", name="Kịch bản")).to_have_attribute("aria-pressed", "true")
    _view(page, "Phân tích")
    expect(page.get_by_role("tab", name="Tổng quan", exact=True)).to_be_visible()
    _view(page, "Watchlist")
    expect(page.get_by_role("complementary", name="Danh sách mã")).to_be_visible()


@pytest.mark.parametrize("name", ["Đa khung", "Tạo cảnh báo", "Backtest", "Scanner"])
def test_hop_thoai_tren_dien_thoai_khi_ban_phim_mo(page: Page, name: str) -> None:
    """Bàn phím ảo che nửa dưới (giả bằng `visualViewport`): cả hộp, nút Đóng và nút chính nằm trong phần còn thấy."""
    page.add_init_script("""Object.defineProperty(window, 'visualViewport', { value: Object.assign(new EventTarget(),
      { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 }) });""")
    _open(page, 390, 844)
    page.get_by_role("group", name="Công cụ Wyckoff").get_by_role("button", name=ALERT if name == "Tạo cảnh báo" else name).click()
    box = page.get_by_role("dialog")
    expect(box).to_be_visible()
    page.evaluate("() => { visualViewport.height = 480; visualViewport.dispatchEvent(new Event('resize')); }")
    page.wait_for_timeout(200)
    b = box.bounding_box()
    assert b and b["y"] >= 0 and b["y"] + b["height"] <= 481, b
    main = {"Đa khung": "Kiểm chứng lịch sử", "Tạo cảnh báo": "Lưu cảnh báo"}.get(name)
    for button in [box.get_by_role("button", name="Đóng", exact=True).first] + ([box.get_by_role("button", name=main)] if main else []):
        r = button.bounding_box()
        assert r and r["y"] >= b["y"] and r["y"] + r["height"] <= 481, (name, r)


def test_dieu_kien_con_thieu_khop_api_o_ba_noi(page: Page) -> None:
    _open(page)
    _show_cases(page)
    pro = _pro(page)
    for s in pro["scenarios"]:
        expect(_case(page, s["id"])).to_contain_text(s["status"])
    lead = pro["lead"]["id"]
    shown = [c for s in pro["scenarios"] if lead in (None, s["id"]) for c in s["checks"][:None if lead else 1]]
    panel = page.get_by_role("tabpanel").first
    for c in shown:
        expect(panel).to_contain_text(c["need"])
        expect(panel).to_contain_text(c["now"])
    expect(panel).to_contain_text("không phải mua bán chủ động")
    up = pro["scenarios"][1]
    _case(page, "up").get_by_role("button", name="Căn cứ").click()
    waiting = page.get_by_role("dialog", name="Đánh giá kịch bản").get_by_role("region", name="Còn phải chờ")
    for c in up["checks"]:
        expect(waiting).to_contain_text(c["need"])
        expect(waiting).to_contain_text(c["now"])
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Hỏi Wyckoff AI", exact=True).click()
    box = page.get_by_role("dialog", name="Phân tích Wyckoff AI")
    height = box.bounding_box()["height"]
    for tab in ("Nhận định", "Bằng chứng", "Tín hiệu cần theo dõi"):
        box.get_by_role("tab", name=tab).click()
        assert box.bounding_box()["height"] == height, tab                                            # đổi phần hộp không nhảy
    for c in up["checks"]:
        expect(box.get_by_role("tabpanel")).to_contain_text(c["need"])


def test_backtest_du_so_lieu_va_bao_khi_it_mau(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Backtest", exact=True).click()
    box = page.get_by_role("dialog", name="Kiểm chứng lịch sử")
    expect(box.get_by_text("Trung vị", exact=True)).to_be_visible()
    expect(box.get_by_text("Giảm sâu nhất trong kỳ", exact=True)).to_be_visible()
    expect(box.get_by_text(re.compile("^Cần từ 10 mẫu để xem phân phối"))).to_be_visible()             # DEMO chỉ có vài sự kiện mỗi loại
    page.keyboard.press("Escape")

    def many(route: Route) -> None:
        one = {"median": 0.4, "q1": -1.2, "q3": 2.8, "min": -9.1, "max": 12.3, "mae": -2.1, "mae_worst": -14.0}
        edges = [(None, -8), (-8, -4), (-4, 0), (0, 4), (4, 8), (8, None)]
        _json(route, {"kind": "SOS", "sessions": 10, "scope": "symbol", "symbols": 1, "failed": [], "pending": 1, "can_watchlist": True, "horizons": [1, 5, 10, 20],
                      "kinds": [{"kind": "SOS", "name": "Dấu hiệu sức mạnh", "count": 250}], "stats": {"n": 240, "avg": 0.9, "up_pct": 55, "small": False},
                      "baseline": {"n": 2000, "avg": 0.5, "up_pct": 51}, "spread": {"events": one, "baseline": one, "min_n": 10,
                      "bins": [{"from": a, "to": b, "n": 40, "pct": p, "base_pct": q} for (a, b), p, q in zip(edges, (5, 10, 30, 30, 15, 10), (8, 11, 30, 26, 14, 11))]},
                      "rows": [{"symbol": "DEMO", "date": "2026-01-05", "noted": "2026-01-06", "from": 10.0, "to": 10.4, "end": "2026-01-20", "pct": 4.0, "mae": -1.5}]})

    page.route("**/api/analysis/DEMO/after-events*", many)
    page.get_by_role("button", name="Backtest", exact=True).click()
    table = box.get_by_role("region", name="Phân phối biến động").get_by_role("row")
    expect(table).to_have_count(7)
    expect(box.get_by_role("row", name=re.compile("0% tới \\+4%.*30%.*26%"))).to_be_visible()
    expect(box.get_by_text("Bảng hiện 1 lần mới nhất; các số ở trên tính đủ 240 mẫu.")).to_be_visible()


def test_da_khung_ghi_ky_chua_ket_thuc_va_khung_dang_xem(page: Page) -> None:
    _open(page)
    frames = page.evaluate("async () => (await (await fetch('/api/analysis/DEMO/frames')).json()).frames")
    page.get_by_role("button", name="Đa khung", exact=True).click()
    box = page.get_by_role("dialog", name=re.compile("^Đa khung thời gian"))
    expect(box.get_by_text("Kỳ chưa kết thúc", exact=True)).to_have_count(sum(f["open"] for f in frames))
    expect(box.get_by_text("Kỳ đã đóng", exact=True)).to_have_count(sum(not f["open"] for f in frames))
    expect(box.get_by_text("Khung đang phân tích", exact=True)).to_have_count(1)
    expect(box.get_by_text("Kiểm chứng lịch sử luôn tính trên khung ngày.")).to_be_visible()


def test_scanner_rong_loi_cham_va_khong_khop(page: Page) -> None:
    _open(page)
    opener = page.get_by_role("button", name="Scanner", exact=True)
    box = page.get_by_role("dialog", name="Quét tín hiệu")
    row = {"symbol": "DEMO", "close": 20.0, "day_pct": 1.0, "phase": "C", "phase_title": "Pha C", "vol_ratio": 1.2, "events": []}
    replies = [(lambda r: _json(r, {"as_of": None, "rows": []}), "Máy chủ chưa có lượt quét nào."),
               (lambda r: _json(r, {"detail": "Máy chủ bận"}, 503), "Chưa tải được lượt quét: Máy chủ bận"),
               (lambda r: None, "Vẫn đang tải lượt quét")]
    for reply, text in replies:
        page.route("**/api/scan", reply)
        opener.click()
        expect(box.get_by_text(text)).to_be_visible()
        page.keyboard.press("Escape")
        expect(box).to_have_count(0)                                              # hộp cũ đóng hẳn rồi mới mở lại
        page.unroute("**/api/scan")
    page.route("**/api/scan", lambda r: _json(r, {"as_of": "2026-12-28", "rows": [row]}))
    opener.click()
    expect(box.get_by_role("link", name="DEMO", exact=True)).to_be_visible()
    box.get_by_label("Tìm mã").fill("QQQ")
    expect(box.get_by_text("Không có mã phù hợp.")).to_be_visible()
    box.get_by_role("button", name="Xóa bộ lọc").click()
    expect(box.get_by_role("link", name="DEMO", exact=True)).to_be_visible()


def test_watchlist_trong_loi_va_khong_khop(page: Page) -> None:
    page.route(re.compile(r"/api/watchlist$"), lambda r: _json(r, {"rows": [], "count": 0, "as_of": None}) if r.request.method == "GET" else r.fallback())
    page.route("**/api/watchlist/lists/held", lambda r: _json(r, {"detail": "Lỗi máy chủ"}, 500))
    _open(page)
    side = page.get_by_role("complementary", name="Danh sách mã")
    pick = side.get_by_label("Chọn danh sách")
    pick.select_option(label="Theo dõi")
    expect(side.get_by_text("Chưa theo dõi mã nào.")).to_be_visible()
    side.get_by_role("button", name="Xem VN30").click()                                              # trống thì có việc để làm tiếp
    expect(pick).to_have_value("vn30")
    expect(pick).to_be_focused()
    side.get_by_role("searchbox").fill("QQQ")
    expect(side.get_by_text('Không có mã phù hợp với "QQQ".')).to_be_visible()
    side.get_by_role("button", name="Xóa bộ lọc").click()
    expect(side.get_by_role("link", name=re.compile("^HPG"))).to_be_visible()
    pick.select_option(label="Nắm giữ")
    expect(side.get_by_text("Lỗi máy chủ")).to_be_visible(timeout=10_000)
    expect(side.get_by_role("button", name="Thử lại")).to_be_visible()


def test_watchlist_theo_gia_trong_phien(page: Page) -> None:
    """Trong phiên: mã có giá trực tiếp hiện giá, % trong phiên, mã thiếu giữ giá đóng cửa; tắt Trực tiếp thì về giá đóng cửa. Dòng của
    mã đang xem cùng số với thanh mã: web/lib/livePrice.test.mjs (mã DEMO không có giá trực tiếp)."""
    def row(s: str, price: float, pct: float) -> dict:
        return {"symbol": s, "as_of": "2026-12-30", "error": None, "price": price, "day_pct": pct, "stage": None, "phase": "Pha E",
                "last_event": None, "locked": False, "changes": []}

    asked: list[str] = []

    def stocks(route: Route) -> None:
        asked.append(route.request.url)
        _json(route, {"status": "live", "session_day": "2026-12-31", "updated": "2026-12-31T09:39:50+07:00", "loaded": 1, "total": 1,
                      "stocks": {"PC1": [16.2, 1.57, "up"]}, "distribution": None})

    page.route(re.compile(r"/api/realtime$"), lambda r: _json(r, {"enabled": True, "market_open": True}))
    page.route("**/api/realtime/market/stocks*", stocks)
    page.route(re.compile(r"/api/watchlist$"), lambda r: _json(r, {
        "rows": [row("PC1", 15.95, -1.85), row("ABC", 8.6, -1.15)], "count": 2, "as_of": "2026-12-30"}))
    _open(page, 1440, 900)
    side = page.get_by_role("complementary", name="Danh sách mã")
    side.get_by_label("Chọn danh sách").select_option(label="Theo dõi")
    line = lambda s: side.get_by_role("link", name=re.compile(f"^{s}"))   # noqa: E731
    expect(line("PC1")).to_contain_text("16,20+1,57%")
    expect(line("ABC")).to_contain_text("8,60-1,15%")
    expect(side.get_by_text("Giá trong phiên lúc 09:39:50.")).to_be_visible()
    assert asked[-1].endswith("?ds=watch"), asked
    page.evaluate("localStorage.setItem('wyckoff_realtime', '0')")
    page.reload()
    expect(line("PC1")).to_contain_text("15,95-1,85%")
    expect(side.get_by_text("Giá đóng cửa, mới nhất 30/12/2026.")).to_be_visible()


def test_ai_phan_biet_nguon_cho_loi_va_het_luot(page: Page) -> None:
    text = "Bản diễn giải thử của AI."
    llm = {"source": "llm", "model": "x", "summary": text, "phase_assessment": "", "context_assessment": "", "market_assessment": "",
           "confirmation_scenarios": [], "invalidation_scenarios": [], "risks": [], "confidence_explanation": "", "errors": []}
    state = {"reply": lambda r: _json(r, {"detail": "AI bận"}, 503)}
    page.route("**/api/explanation/**", lambda r: state["reply"](r))
    page.route("**/api/ask", lambda r: _json(r, {"detail": "AI đang bận"}, 503))
    _open(page)
    opener = page.get_by_role("button", name="Hỏi Wyckoff AI", exact=True)
    box = page.get_by_role("dialog", name="Phân tích Wyckoff AI")
    opener.click()
    expect(box.get_by_text("Chưa lấy được nhận định của AI, đang hiện bản theo quy tắc.")).to_be_visible()
    expect(box.get_by_text("Theo quy tắc", exact=True)).to_be_visible()
    state["reply"] = lambda r: _json(r, llm)
    box.get_by_role("button", name="Thử lại").click()
    expect(box.get_by_text(text)).to_be_visible()
    expect(box.get_by_text("AI", exact=True)).to_be_visible()
    box.get_by_role("tab", name="Bằng chứng").click()
    expect(box.get_by_text("Theo quy tắc", exact=True)).to_be_visible()                               # chỉ câu Nhận định do AI viết
    ask = box.get_by_label("Hỏi về DEMO")
    ask.fill("Pha hiện tại là gì?")
    ask.press("Enter")
    expect(box.get_by_text("Không trả lời được: AI đang bận")).to_be_visible()
    expect(box.get_by_role("button", name="Hỏi lại")).to_be_visible()
    expect(box.get_by_text("AI", exact=True)).to_have_count(0)                                        # chưa có câu trả lời thì không ghi AI
    page.keyboard.press("Escape")
    page.route("**/api/usage", lambda r: _json(r, {"unlimited": False, "day": {"used": 50, "limit": 50, "remaining": 0, "resets": "2026-12-30"},
                                                    "month": {"used": 60, "limit": 500, "remaining": 440, "resets": "2027-01-01"}}))
    opener.click()
    expect(box.get_by_text("Đã hết 50 lượt hỏi hôm nay. Đặt lại lúc 00:00 ngày 30/12/2026.")).to_be_visible()


def _tip_inside(page: Page) -> None:
    tip = page.locator("[data-chart-box] + [role=status]")
    expect(tip).to_be_visible()
    t, c = tip.bounding_box(), page.locator("[data-chart-box]").bounding_box()
    assert t and c and t["x"] >= c["x"] - 1 and t["x"] + t["width"] <= c["x"] + c["width"] + 1, (t, c)
    assert t["y"] >= c["y"] - 1 and t["y"] + t["height"] <= c["y"] + c["height"] + 1, (t, c)


@pytest.mark.parametrize("size", [(1366, 768), (390, 844), (844, 390)])
def test_thong_tin_su_kien_nam_tron_trong_bieu_do(page: Page, size: tuple[int, int]) -> None:
    """Đi qua từng sự kiện bằng phím (Shift + mũi tên), kể cả sự kiện sát mép hoặc ngoài khung nhìn: ô thông tin luôn hiện và nằm trọn
    trong biểu đồ. Lỗi cũ (29/12/2026): biểu đồ cuộn tới sự kiện ngoài khung nhìn thì ô thông tin không hiện."""
    _open(page, *size)
    page.get_by_role("img", name=re.compile("^Biểu đồ nến DEMO")).focus()
    for _ in range(12):
        page.keyboard.press("Shift+ArrowLeft")
        page.wait_for_timeout(120)
        _tip_inside(page)


# Các điểm chuyên gia giao diện nêu ở vòng kiểm duyệt V4.1

def test_diem_ho_tro_ghi_ro_la_diem_theo_quy_tac(page: Page) -> None:
    _open(page)
    _show_cases(page)
    for which in ("down", "up"):
        expect(_case(page, which).get_by_text("Điểm hỗ trợ theo quy tắc", exact=True)).to_be_visible()      # chữ thấy được, không chỉ title
    expect(page.get_by_role("tabpanel", name="Tổng quan").get_by_text("Điểm hỗ trợ", exact=True)).to_be_visible()


def test_phim_tab_toi_nam_nut_truoc_watchlist(page: Page) -> None:
    _open(page)
    order = page.evaluate("""() => {
      const at = (el) => [...document.querySelectorAll('button, a, input, select, [tabindex="0"]')].indexOf(el);
      const first = (root) => at(root.querySelector('button, a, input, select'));
      return [first(document.querySelector('[aria-label="Công cụ Wyckoff"]')), at(document.querySelector('[data-chart-box]')) , first(document.querySelector('[aria-label="Danh sách mã"]'))];
    }""")
    assert order[0] < order[2] and order[1] < order[2], order


SMALL = """() => [...document.querySelectorAll('.wy-pro :is(button, a, select, input), dialog[open] :is(button, a, select, input, textarea)')]
  .filter((e) => e.checkVisibility() && !e.closest('.sr-only') && (!document.querySelector('dialog[open]') || e.closest('dialog')))
  .map((e) => { const r = e.getBoundingClientRect(); return [(e.getAttribute('aria-label') || e.innerText || e.tagName).trim().slice(0, 40), Math.round(r.width), Math.round(r.height)]; })
  .filter(([name, w, h]) => w > 1 && !name.startsWith('Góp ý') && (w < 44 || h < 44))"""


def test_vung_cham_tren_dien_thoai_tu_44px(page: Page) -> None:
    _open(page, 390, 844)
    assert page.evaluate(SMALL) == []
    page.get_by_role("button", name="Mở thanh vẽ", exact=True).click()
    assert page.evaluate(SMALL) == []
    for name in ("Kịch bản", "Phân tích", "Watchlist"):
        _view(page, name)
        assert page.evaluate(SMALL) == [], name
    for name in ("Đa khung", "Backtest", "Scanner", "Tạo cảnh báo"):
        page.get_by_role("group", name="Công cụ Wyckoff").get_by_role("button", name=name).click()
        expect(page.get_by_role("dialog")).to_be_visible()
        page.wait_for_timeout(300)
        assert page.evaluate(SMALL) == [], name
        page.keyboard.press("Escape")


def test_xoay_ngang_thay_nen_ngay_man_dau(page: Page) -> None:
    _open(page, 844, 390)
    chart, bar = page.locator("[data-chart-box]").bounding_box(), page.get_by_role("group", name="Phần đang xem").bounding_box()
    assert chart and bar
    assert bar["y"] - chart["y"] >= 120, (chart, bar)


def test_backtest_dang_tai_va_loi_khong_noi_chua_co_su_kien(page: Page) -> None:
    held: list[Route] = []
    page.route("**/api/analysis/DEMO/after-events*", lambda r: held.append(r))
    _open(page)
    page.get_by_role("button", name="Backtest", exact=True).click()
    box = page.get_by_role("dialog", name="Kiểm chứng lịch sử")
    expect(box.locator("option", has_text="Đang tải…")).to_have_count(1)
    expect(box.get_by_text("Chưa có sự kiện", exact=True)).to_have_count(0)
    for r in held:
        _json(r, {"detail": "Máy chủ đang bận."}, 503)
    expect(box.locator("option", has_text="Loại sự kiện")).to_have_count(1)
    expect(box.locator("option", has_text="Chưa có sự kiện")).to_have_count(0)


def test_man_720_bieu_do_khong_doi_chieu_cao_theo_ma(page: Page, api_url: str) -> None:
    """Dòng điều kiện giá có mã một dòng, có mã hai dòng: hai thẻ vẫn cao như nhau nên biểu đồ đứng yên."""
    heights = []
    for level, gap in ((9.5, 0), (10.0, -1.1), (1234.56, -123.45)):
        def changed(route: Route, level: float = level, gap: float = gap) -> None:
            body = route.fetch(url=f"{api_url}/api/analysis/DEMO?tf=1D").json()      # bản build ghi sẵn cổng 8000
            for s in body["pro"]["scenarios"]:
                s["level"] = level
                s["checks"][0]["gap_pct"] = gap
            _json(route, body)

        page.unroute("**/api/analysis/DEMO?*")
        page.route("**/api/analysis/DEMO?*", changed)
        _open(page, 1280, 720)
        _show_cases(page)
        page.wait_for_timeout(300)
        heights.append(page.locator("[data-chart-box]").bounding_box()["height"])
    assert max(heights) - min(heights) <= 1, heights


def _plan(page: Page):
    return page.get_by_role("dialog", name="Kế hoạch của bạn")


def test_ke_hoach_tinh_luu_mo_lai_va_xoa(page: Page) -> None:
    _open(page)
    opener = page.get_by_role("button", name="Kế hoạch của bạn", exact=True)
    opener.click()
    box = _plan(page)
    entry, stop = box.get_by_label("Giá vào"), box.get_by_label("Cắt lỗ", exact=True)
    expect(entry).not_to_have_value("")                                          # điền sẵn giá đóng cửa
    expect(box).to_contain_text("Nhập mức cắt lỗ để tính số cổ phiếu.")
    save = box.get_by_role("button", name="Lưu kế hoạch", exact=True)
    expect(save).to_have_attribute("aria-disabled", "true")
    entry.fill("60")
    stop.fill("61")
    expect(box).to_contain_text("Mức cắt lỗ phải thấp hơn giá vào.")
    expect(stop).to_have_attribute("aria-invalid", "true")
    stop.fill("50,5")
    expect(stop).not_to_have_attribute("aria-invalid", "true")
    box.get_by_label("Vốn").fill("1000000")                                       # chưa đủ một lô: lỗ bằng 0, không có dấu trừ
    expect(box).to_contain_text("0 cổ phiếu")
    expect(box).to_contain_text("chưa đủ cho một lô 100 cổ phiếu")
    assert "-0" not in box.inner_text()
    box.get_by_label("Vốn").fill("100000000")
    expect(box).to_contain_text("Đã gồm phí")
    at = entry.bounding_box()
    expect(box.get_by_text(re.compile(r"^[\d.]+ cổ phiếu$"))).to_be_visible()
    save.click()
    expect(box.get_by_role("status").filter(has_text="Đã lưu kế hoạch")).to_be_visible()
    expect(box.get_by_role("button", name="Đã lưu", exact=True)).to_be_focused()
    assert entry.bounding_box() == at                                             # lưu xong các ô đứng yên
    expect(box).to_contain_text("vào 60,00, cắt lỗ 50,50")
    expect(box.get_by_role("button", name="Đã lưu", exact=True)).to_have_attribute("aria-disabled", "true")
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
    expect(opener).to_be_focused()

    # Link từ Toàn cảnh và chuông mở sẵn hộp; đóng hộp thì bỏ tham số, tải lại không mở nữa
    page.goto("/toan-canh-wyckoff")
    link = page.get_by_role("region", name="Kế hoạch của bạn").get_by_role("link", name="DEMO")
    expect(link).to_have_attribute("href", "/co-phieu/DEMO?ke-hoach=1")
    link.click()
    expect(box.get_by_label("Cắt lỗ", exact=True)).to_have_value("50,50")
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
    expect(page).to_have_url(re.compile("/co-phieu/DEMO$"))
    page.reload()
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    expect(box).to_have_count(0)

    page.get_by_role("button", name="Kế hoạch của bạn", exact=True).click()
    box.get_by_role("button", name="Xóa", exact=True).click()
    expect(box.get_by_role("button", name="Giữ lại")).to_be_focused()
    box.get_by_role("button", name="Giữ lại").click()
    box.get_by_role("button", name="Xóa", exact=True).click()
    box.get_by_role("button", name="Xóa kế hoạch này").click()
    expect(box.get_by_role("status").filter(has_text="Đã xóa kế hoạch")).to_be_focused()
    expect(box).to_contain_text("Các số dưới đây chưa lưu.")
    assert page.evaluate("async () => (await (await fetch('/api/analysis/DEMO/plan')).json()).my_plan") is None


def test_ke_hoach_loi_khoa_va_chi_so(page: Page) -> None:
    reply = {"body": {"detail": "Máy chủ đang bận."}, "status": 503}
    page.route("**/api/analysis/DEMO/plan", lambda r: _json(r, reply["body"], reply["status"]))
    _open(page, path="/co-phieu/DEMO?ke-hoach=1")
    box = _plan(page)
    expect(box.get_by_role("alert")).to_contain_text("Máy chủ đang bận.")
    reply.update(body={"symbol": "DEMO", "status": "locked"}, status=200)
    box.get_by_role("button", name="Thử lại").click()
    expect(box).to_contain_text("Tính số cổ phiếu theo mức lỗ bạn chịu được")
    expect(box.get_by_label("Giá vào")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(box).to_have_count(0)
    reply.update(body={"symbol": "DEMO", "status": "index"})
    page.get_by_role("button", name="Kế hoạch của bạn", exact=True).click()
    expect(box).to_contain_text("DEMO là chỉ số")


@pytest.mark.parametrize("size", [(1366, 768), (390, 844), (360, 640), (844, 390)])
def test_ke_hoach_vua_man_hinh(page: Page, size: tuple[int, int]) -> None:
    _open(page, *size, path="/co-phieu/DEMO?ke-hoach=1")
    box = _plan(page)
    box.get_by_label("Cắt lỗ", exact=True).fill("50")
    expect(box.get_by_text(re.compile(r"^[\d.]+ cổ phiếu$"))).to_be_visible()
    frame = box.bounding_box()
    assert frame and frame["x"] >= 0 and frame["x"] + frame["width"] <= size[0] and frame["y"] >= 0 and frame["y"] + frame["height"] <= size[1] + 0.5, frame
    assert box.evaluate("e => [...e.children].every((x) => x.scrollWidth <= x.clientWidth + 1)")
    save = box.get_by_role("button", name="Lưu kế hoạch", exact=True).bounding_box()
    assert save and save["y"] + save["height"] <= size[1]                          # nút lưu luôn thấy, không phải cuộn


def test_link_ho_so_cu_ve_trang_moi(page: Page) -> None:
    page.goto("/co-phieu/DEMO/ho-so?tf=1W")
    expect(page).to_have_url(re.compile(r"/co-phieu/DEMO\?tf=1W$"))
    page.goto("/bat-dau")
    page.goto("/co-phieu/DEMO/ho-so")
    expect(page).to_have_url(re.compile("/co-phieu/DEMO$"))
    menu = page.locator("a", has_text="Phương pháp Wyckoff").first
    assert menu.get_attribute("href") == "/co-phieu/DEMO"
