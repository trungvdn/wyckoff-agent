"""Ghi chú trên biểu đồ Phương pháp Wyckoff (#113, docs/handoff-dashboard.md#ghi-chú-trên-biểu-đồ): viết ngay trên nến, kéo tới đâu cũng được và
nhớ chỗ, tab mục lục, xóa có hoàn tác, chuyển ghi chú cũ của trình duyệt, điện thoại."""
from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, Route, expect

API = "/api/analysis/DEMO/notes"


@pytest.fixture(autouse=True)
def _clean(page: Page, web_url: str):
    """Dữ liệu seed không có ghi chú: xóa ghi chú của test trước."""
    page.goto("/co-phieu/DEMO")
    page.evaluate(f"""async () => {{ const {{ notes }} = await (await fetch('{API}')).json();
      for (const n of notes) await fetch('{API}/' + n.id, {{ method: 'DELETE' }}); }}""")


def _open(page: Page, width: int = 1440, height: int = 900, path: str = "/co-phieu/DEMO") -> None:
    page.set_viewport_size({"width": width, "height": height})
    page.goto(path)
    expect(page.locator("[data-chart-box] canvas").first).to_be_visible()
    page.wait_for_timeout(400)


def _seed(page: Page, *notes: dict) -> list[dict]:
    return page.evaluate(f"""async (all) => {{ const out = []; for (const n of all) out.push(await (await fetch('{API}',
      {{ method: 'POST', headers: {{ 'Content-Type': 'application/json' }}, body: JSON.stringify(n) }})).json()); return out; }}""", list(notes))


def _saved(page: Page) -> list[dict]:
    return page.evaluate(f"async () => (await (await fetch('{API}')).json()).notes")


def _show(page: Page) -> None:
    """Ghi chú ẩn sẵn mỗi lần vào trang."""
    page.get_by_role("button", name=re.compile("^Hiện ghi chú,")).click()
    page.get_by_role("group", name="Hiện ghi chú").get_by_role("button", name="Hiện ghi chú").click()


def _write(page: Page, text: str) -> None:
    page.get_by_label("Nội dung ghi chú DEMO").fill(text)
    page.get_by_role("form", name=re.compile("ghi chú")).get_by_role("button", name="Lưu", exact=True).click()


def _box(target) -> dict:
    box = target.bounding_box()
    assert box
    return box


def _drag(page: Page, target, dx: float, dy: float) -> None:
    b = _box(target)
    x, y = b["x"] + 12, b["y"] + b["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx / 2, y + dy / 2, steps=4)
    page.mouse.move(x + dx, y + dy, steps=4)
    page.mouse.up()


def test_viet_tren_nen_keo_di_va_nho_cho(page: Page) -> None:
    _open(page)
    page.get_by_role("button", name="Ghi chú vào nến").click()
    area = _box(page.locator("[data-chart-box]"))
    page.mouse.click(area["x"] + area["width"] * 0.45, area["y"] + area["height"] * 0.3)
    field = page.get_by_label("Nội dung ghi chú DEMO")
    expect(field).to_be_focused()                                                # gõ được ngay, không phải bấm thêm
    page.keyboard.type("Khối lượng cạn dần, chờ Test ở hỗ trợ")
    page.keyboard.press("Control+Enter")
    card = page.get_by_role("article", name=re.compile("^Ghi chú"))
    expect(card.get_by_text("Khối lượng cạn dần, chờ Test ở hỗ trợ")).to_be_visible()
    start, day = _box(card), _saved(page)[0]["day"]
    canvas = "() => document.querySelector('[data-chart-box] canvas').toDataURL().length"
    before = page.evaluate(canvas)
    assert before > 1000

    grip = card.get_by_role("button", name=re.compile("^Di chuyển"))
    _drag(page, grip, -160, 90)
    moved = _box(card)
    assert abs(moved["x"] - start["x"] + 160) <= 2 and abs(moved["y"] - start["y"] - 90) <= 2, (start, moved)
    grip.focus()
    page.keyboard.press("Shift+ArrowRight")
    keyed = _box(card)
    assert abs(keyed["x"] - moved["x"] - 40) <= 2
    page.wait_for_timeout(300)
    page.reload()
    _show(page)
    expect(card).to_be_visible()
    page.wait_for_timeout(500)
    again = _box(card)
    assert abs(again["x"] - keyed["x"]) <= 2 and abs(again["y"] - keyed["y"]) <= 2, (keyed, again)
    assert _saved(page)[0]["day"] == day                                         # kéo không đổi phiên
    assert not page.get_by_role("button", name="Về khung nhìn ban đầu").count()   # kéo ghi chú không làm biểu đồ trượt


def test_ghi_chu_di_theo_nen_khi_keo_bieu_do(page: Page) -> None:
    _open(page)
    n = _seed(page, {"day": "2023-08-01", "text": "theo nến"})[0]
    page.reload()
    _show(page)
    card = page.locator(f'[data-note="{n["id"]}"]')
    expect(card).to_be_visible()
    page.wait_for_timeout(400)
    x = _box(card)["x"]
    area = _box(page.locator("[data-chart-box]"))
    page.mouse.move(area["x"] + 40, area["y"] + area["height"] * 0.5)
    page.mouse.down()
    page.mouse.move(area["x"] + 100, area["y"] + area["height"] * 0.5, steps=5)
    page.mouse.up()
    page.wait_for_timeout(700)
    assert _box(card)["x"] > x + 30


def test_thu_gon_mo_lai_an_hien(page: Page) -> None:
    _open(page)
    _seed(page, {"day": "2023-08-01", "text": "một"}, {"day": "2023-09-01", "text": "hai"})
    page.reload()
    cards = page.get_by_role("article", name=re.compile("^Ghi chú"))
    expect(page.get_by_role("button", name="Hiện ghi chú, 2")).to_be_visible()
    expect(cards).to_have_count(0)                                               # ẩn sẵn
    _show(page)
    expect(cards).to_have_count(2)
    page.get_by_role("button", name="Thu gọn ghi chú 01/08/2023").click()
    expect(cards).to_have_count(1)
    page.wait_for_timeout(300)
    page.reload()
    _show(page)
    dot = page.get_by_role("button", name="Mở ghi chú 01/08/2023")
    expect(dot).to_be_visible()
    _drag(page, dot, 30, -30)
    expect(cards).to_have_count(1)                                               # kéo chấm thì không mở
    dot.click()
    expect(cards).to_have_count(2)
    menu = page.get_by_role("button", name=re.compile("^Hiện ghi chú"))
    menu.click()
    page.get_by_role("button", name="Thu gọn hết").click()
    expect(cards).to_have_count(0)
    menu.click()
    page.get_by_role("button", name="Ẩn hết").click()
    expect(page.get_by_role("button", name=re.compile("^Mở ghi chú"))).to_have_count(0)
    menu.click()
    page.get_by_role("button", name="Mở hết").click()
    expect(cards).to_have_count(2)
    page.wait_for_timeout(500)                                                   # màn hình đổi trước, máy chủ lưu sau
    assert not any(n["collapsed"] for n in _saved(page))


def test_muc_luc_tim_dinh_vi_sua_xoa_hoan_tac(page: Page) -> None:
    _open(page)
    _seed(page, *({"day": d, "text": t} for d, t in (("2023-01-10", "Đáy đầu năm"), ("2023-08-01", "hai"), ("2023-09-01", "ba"), ("2023-10-02", "bốn"))))
    page.reload()
    page.get_by_role("tab", name="Ghi chú").click()
    panel = page.get_by_role("tabpanel")
    expect(panel.get_by_role("heading", name="Ghi chú DEMO (4)")).to_be_visible()
    panel.get_by_label("Tìm trong ghi chú").fill("day dau")
    expect(panel.get_by_role("listitem")).to_have_count(1)
    panel.get_by_role("button", name="Định vị ghi chú 10/01/2023").click()
    card = page.get_by_role("article", name="Ghi chú 10/01/2023")
    expect(card).to_be_visible()
    panel.get_by_role("button", name="Sửa ghi chú 10/01/2023").click()
    _write(page, "Đáy đầu năm, đã kiểm tra lại")
    expect(card.get_by_text("Đáy đầu năm, đã kiểm tra lại")).to_be_visible()
    old = next(n for n in _saved(page) if n["day"] == "2023-01-10")
    panel.get_by_role("button", name="Xóa ghi chú 10/01/2023").click()
    expect(card).to_have_count(0)
    page.get_by_role("button", name="Hoàn tác", exact=True).click()
    expect(card).to_be_visible()
    back = next(n for n in _saved(page) if n["day"] == "2023-01-10")
    assert (back["text"], back["created"]) == (old["text"], old["created"])
    panel.get_by_label("Tìm trong ghi chú").fill("zzz")
    expect(panel.get_by_text("Không có ghi chú nào khớp")).to_be_visible()


def test_luu_loi_giu_noi_dung_va_khong_mat_ban_dang_viet(page: Page) -> None:
    _open(page)
    broken = lambda r: r.fulfill(status=500, content_type="application/json", body="{}") if r.request.method == "POST" else r.fallback()  # noqa: E731
    page.route(f"**{API}", broken)
    opener = page.get_by_role("group", name="Công cụ Wyckoff").get_by_role("button", name="Ghi chú")
    opener.click()
    field = page.get_by_label("Nội dung ghi chú DEMO")
    _write(page, "đừng mất")
    form = page.get_by_role("form", name="Viết ghi chú")
    expect(form.get_by_role("alert")).to_be_visible()
    expect(field).to_have_value("đừng mất")
    field.press("Escape")
    expect(form.get_by_role("alert")).to_contain_text("Chưa lưu")
    expect(field).to_have_value("đừng mất")
    page.unroute(f"**{API}", broken)
    form.get_by_role("button", name="Lưu", exact=True).click()
    expect(form).to_have_count(0)
    expect(page.get_by_role("article").get_by_text("đừng mất")).to_be_visible()
    expect(opener).to_be_focused()
    opener.click()
    expect(field).to_have_value("")
    field.press("Escape")
    expect(form).to_have_count(0)


def test_trong_dang_tai_va_loi(page: Page) -> None:
    _open(page)
    page.get_by_role("tab", name="Ghi chú").click()
    panel = page.get_by_role("tabpanel")
    expect(panel.get_by_text("Chưa có ghi chú nào về DEMO")).to_be_visible()
    held: list[Route] = []
    page.route(f"**{API}", lambda r: held.append(r))
    page.reload()
    page.get_by_role("tab", name="Ghi chú").click()
    expect(panel.get_by_role("status", name="Đang tải ghi chú")).to_be_visible()
    held[0].fulfill(status=500, content_type="application/json", body=json.dumps({"detail": "Lỗi thử"}))
    expect(panel.get_by_role("alert")).to_be_visible()
    expect(page.get_by_role("button", name="Hiện ghi chú, chưa tải được")).to_be_visible()      # không ghi "0 ghi chú"
    page.unroute(f"**{API}")
    panel.get_by_role("button", name="Thử lại").click()
    expect(panel.get_by_text("Chưa có ghi chú nào về DEMO")).to_be_visible()


def test_chuyen_ghi_chu_cu_cua_trinh_duyet(page: Page) -> None:
    _open(page)
    # Khóa cảnh báo giá có cùng mã tài khoản nên lấy từ đó
    page.get_by_role("button", name="Tạo cảnh báo", exact=True).first.click()
    page.get_by_role("button", name="Lưu cảnh báo", exact=True).click()
    page.keyboard.press("Escape")
    who = page.evaluate("() => Object.keys(localStorage).find((k) => k.endsWith(':rules:DEMO')).split(':')[2]")
    key = f"wyckoff:pro:{who}:note:DEMO:2023-09-01"
    page.evaluate("([k]) => { localStorage.setItem(k, 'ghi từ bản cũ'); localStorage.setItem(k.replace(/pro:[^:]+/, 'pro:nguoikhac'), 'của người khác'); }", [key])
    page.reload()
    _show(page)
    expect(page.get_by_role("group", name="Thông báo ghi chú").get_by_text("Đã chuyển 1 ghi chú cũ")).to_be_visible()
    expect(page.get_by_role("article").get_by_text("ghi từ bản cũ")).to_be_visible()
    assert page.evaluate("(k) => localStorage.getItem(k)", key) is None
    assert [n["text"] for n in _saved(page)] == ["ghi từ bản cũ"]
    assert page.evaluate("(k) => localStorage.getItem(k)", re.sub("pro:[^:]+", "pro:nguoikhac", key)) == "của người khác"


def test_che_do_tap_trung(page: Page) -> None:
    _open(page)
    _seed(page, {"day": "2023-09-05", "text": "giữa tuần"})
    page.reload()
    _show(page)
    card = page.get_by_role("article", name="Ghi chú 05/09/2023")
    expect(card).to_be_visible()
    page.get_by_role("button", name="Tập trung vào biểu đồ").click()
    expect(card).to_be_visible()
    card.get_by_role("button", name=re.compile("^Sửa")).click()
    page.get_by_label("Nội dung ghi chú DEMO").press("Escape")
    expect(page.get_by_role("button", name="Thoát chế độ tập trung")).to_be_visible()   # Esc chỉ đóng ô viết
    expect(card).to_be_visible()


@pytest.mark.parametrize("size", [(390, 844), (360, 800), (844, 390)])
def test_dien_thoai_thu_gon_san_cham_de_mo(page: Page, size: tuple[int, int]) -> None:
    _open(page)
    _seed(page, {"day": "2023-10-02", "text": "trên điện thoại"})
    _open(page, *size)
    _show(page)
    page.get_by_role("button", name="Mở ghi chú 02/10/2023").click()
    card = page.get_by_role("article", name="Ghi chú 02/10/2023")
    expect(card).to_be_visible()
    page.get_by_role("group", name="Phần đang xem").get_by_role("button", name="Phân tích").click()
    page.get_by_role("tab", name="Ghi chú").click()
    page.get_by_role("tabpanel").get_by_role("button", name="Viết ghi chú").click()       # đưa về phần Biểu đồ
    form = page.get_by_role("form", name="Viết ghi chú")
    expect(form).to_be_visible()
    chart = _box(page.locator("[data-chart-box]"))
    page.wait_for_timeout(300)
    f = _box(form)
    save = _box(form.get_by_role("button", name="Lưu", exact=True))
    assert f["x"] >= chart["x"] and f["x"] + f["width"] <= chart["x"] + chart["width"] and save["y"] + save["height"] <= chart["y"] + chart["height"], (f, chart)
    assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
    _write(page, "mới")
    expect(page.get_by_role("article").get_by_text("mới")).to_be_visible()


def test_ghi_chu_moi_khong_de_len_ghi_chu_cu_va_giu_cho(page: Page) -> None:
    _open(page)
    for text in ("một", "hai"):
        page.get_by_role("group", name="Công cụ Wyckoff").get_by_role("button", name="Ghi chú").click()
        _write(page, text)
        expect(page.get_by_role("article").get_by_text(text, exact=True)).to_be_visible()
    a, b = (_box(x) for x in page.get_by_role("article", name=re.compile("^Ghi chú")).all())
    assert a["y"] + a["height"] <= b["y"] + 1 or b["y"] + b["height"] <= a["y"] + 1 or a["x"] + a["width"] <= b["x"] + 1 or b["x"] + b["width"] <= a["x"] + 1, (a, b)
    assert all(n["pos"].get("1D") for n in _saved(page))


def test_bam_ghi_chu_lan_nua_khong_mat_chu_dang_viet(page: Page) -> None:
    _open(page)
    opener = page.get_by_role("group", name="Công cụ Wyckoff").get_by_role("button", name="Ghi chú")
    opener.click()
    field = page.get_by_label("Nội dung ghi chú DEMO")
    field.fill("đang viết dở")
    opener.click()
    expect(field).to_have_value("đang viết dở")
    expect(field).to_be_focused()
    day = page.get_by_label("Phiên của ghi chú")
    last = day.input_value()
    page.get_by_role("button", name="Ghi chú vào nến").click()
    area = _box(page.locator("[data-chart-box]"))
    page.mouse.click(area["x"] + 60, area["y"] + area["height"] * 0.25)
    expect(field).to_have_value("đang viết dở")
    assert day.input_value() < last                                              # chuyển sang nến vừa bấm


def test_sua_ghi_chu_cu_hon_du_lieu_va_ban_phim(page: Page) -> None:
    _open(page)
    _seed(page, {"day": "2022-06-01", "text": "rất cũ"}, {"day": "2023-09-01", "text": "mới hơn"})
    page.reload()
    page.get_by_role("tab", name="Ghi chú").click()
    panel = page.get_by_role("tabpanel")
    panel.get_by_role("button", name="Sửa ghi chú 01/06/2022").click()
    _write(page, "rất cũ, đã sửa")
    expect(panel.get_by_text("rất cũ, đã sửa")).to_be_visible()
    card = page.get_by_role("article", name="Ghi chú 01/09/2023")
    pen = card.get_by_role("button", name=re.compile("^Sửa"))
    pen.focus()
    page.keyboard.press("Enter")
    expect(page.get_by_label("Nội dung ghi chú DEMO")).to_be_focused()
    page.get_by_label("Nội dung ghi chú DEMO").fill("đang sửa")
    panel.get_by_role("button", name="Xóa ghi chú 01/09/2023").click()
    expect(page.get_by_role("form", name="Sửa ghi chú").get_by_role("alert")).to_contain_text("trước khi xóa")
    page.get_by_role("button", name="Hủy", exact=True).click()
    expect(card).to_be_visible()
    card.get_by_role("button", name=re.compile("^Xóa")).focus()
    page.keyboard.press("Enter")
    undo = page.get_by_role("button", name="Hoàn tác", exact=True)
    expect(undo).to_be_focused()
    page.keyboard.press("Enter")
    expect(card).to_be_visible()


@pytest.mark.parametrize("width", [1366, 1440, 1920])
def test_sau_tab_vua_mot_hang(page: Page, width: int) -> None:
    _open(page, width, 900)
    tabs = page.get_by_role("tab", name="Ghi chú").locator("xpath=..")
    assert tabs.evaluate("(x) => x.scrollWidth - x.clientWidth") <= 0
