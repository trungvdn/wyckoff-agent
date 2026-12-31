"""Đầu tư giả lập (#85) trên tài khoản thử: trang cũ chuyển hướng, đặt lệnh mua DEMO rồi hủy, quy tắc bán ở form Bán."""
from __future__ import annotations

import json
import re
from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"


def _vnd(n: int) -> str:
    """Tiền đủ đồng như `fmtMoney`: 91467220 -> "91.467.220 đ"."""
    return f"{n:,} đ".replace(",", ".")


def test_trang_gia_lap_mua_ban_cu_chuyen_sang_dau_tu_gia_lap(page: Page) -> None:
    page.goto("/danh-muc/kiem-tra-quy-tac-ban")
    page.wait_for_url(f"**{PATH}")
    expect(page.get_by_role("heading", name="Đầu tư giả lập", level=1)).to_be_visible()
    strip = page.get_by_role("region", name="Tài khoản giả lập")
    nav = strip.locator("dt", has_text="Tài sản ròng").locator("xpath=following-sibling::dd")
    expect(nav).to_contain_text("100.000.000 đ")                                  # tài khoản ảo mới: NAV bằng vốn
    expect(nav).to_contain_text("0,00%")
    tabs = page.get_by_role("tablist", name="Danh mục và lệnh").get_by_role("tab")
    expect(tabs).to_have_count(4)
    names = [re.sub(r"\s*\d+$", "", n) for n in tabs.all_inner_texts()]             # bỏ số đếm cuối nhãn
    assert names == ["Nắm giữ", "Chờ khớp", "Đã khớp hôm nay", "Quy tắc bán"]


def test_dat_lenh_mua_demo_roi_huy(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form).to_contain_text("HOSE")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")   # giá của mã mới đã về, hết số cũ mờ
    ref_dd = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref_dd).to_have_text(re.compile(r"\d"))                    # giá đã về (trước đó là "—")
    ref = ref_dd.inner_text()
    form.get_by_label("Giá (nghìn đồng)").fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    form.get_by_role("button", name="Đặt lệnh Mua").click()            # kiểm tra rồi sang bước xem lại
    review = page.get_by_role("region", name="Xác nhận lệnh giả lập")
    expect(review.get_by_role("button", name="Xác nhận đặt lệnh")).to_be_enabled()
    expect(review.get_by_role("list", name="Tiêu chí không đạt")).to_have_count(0)      # đạt hết: không có khung đỏ
    review.get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text("Đã nhận lệnh mua 100 DEMO")
    today = page.get_by_role("region", name="Danh mục và lệnh trong ngày")
    today.get_by_role("tab", name="Chờ khớp").click()
    row = today.get_by_role("row").filter(has_text="DEMO")
    expect(row).to_contain_text("Chờ khớp")
    # Tiền khả dụng trừ phần phong tỏa: giá × 100 cp + phí 0,15% làm tròn tới đồng (config/paper.yaml)
    value = round(float(ref.replace(",", ".")) * 1000) * 100
    lock = value + int(Decimal(value) * Decimal("0.15") / 100 + Decimal("0.5"))
    expect(page.get_by_text(_vnd(100_000_000 - lock)).first).to_be_visible()
    row.get_by_role("button", name="Hủy").click()                      # mở hộp xác nhận hủy (CancelOrder), chưa đổi gì
    page.get_by_role("dialog", name=re.compile(r"^Xác nhận hủy lệnh mua DEMO")).get_by_role("button", name="Xác nhận hủy").click()
    expect(row.get_by_role("button", name="Hủy")).to_have_count(0)        # hủy ngay, hoặc chờ hủy sau phiên nếu đang trong phiên


def test_lenh_da_sua_hien_phan_khop_o_lenh_truoc(page: Page, server_env: dict[str, str]) -> None:
    """Lệnh 1.000 khớp 400, sửa giá, lệnh mới khớp thêm 200: Đã khớp là 600 kèm "400 ở lệnh trước", cộng Còn lại 400 đủ khối
    lượng đặt. Khớp và sửa ghi thẳng vào store nên test không phụ thuộc giờ chạy."""
    from scripts.seed_demo import PAID_EMAIL
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.matching import Fill
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    paper = PaperStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), "admin", load_paper_config(),
                       load_holidays()).for_user(PAID_EMAIL)
    now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    old = paper.place("DEMO", "HOSE", "buy", "LO", 85.0, 1_000, ref_k=85.2, now=now)
    paper.apply_live(old.id, [Fill(now, 85.0, 400)], now)
    new = paper.modify(old.id, 85.1, 1_000, now, live=True)
    paper.apply_live(new.id, [Fill(now, 85.1, 200)], now)

    page.goto(f"{PATH}/so-lenh")
    row = page.get_by_role("row", name=re.compile(rf"^Lệnh #{new.id} "))
    expect(row.get_by_role("cell").nth(6)).to_have_text("600400 ở lệnh trước")
    before = page.get_by_role("row", name=re.compile(rf"^Lệnh #{old.id} "))
    expect(before.get_by_role("cell").nth(6)).to_have_text("400")                      # lệnh cũ: phần của chính nó

    def value(box, label: str):
        return box.locator("dt", has_text=re.compile(rf"^{label}$")).locator("xpath=following-sibling::dd")

    row.get_by_role("cell").first.click()
    detail = page.get_by_role("dialog", name=re.compile(rf"^Lệnh #{new.id}"))
    expect(value(detail, "Khối lượng đặt")).to_have_text("1.000")
    expect(value(detail, "Đã khớp")).to_have_text("600400 ở lệnh trước")
    expect(value(detail, "Còn lại")).to_have_text("400")
    expect(detail.get_by_role("heading", name="Khớp ở lệnh này")).to_be_visible()
    detail.get_by_role("button", name="Hủy lệnh").click()
    cancel = page.get_by_role("dialog", name="Xác nhận hủy lệnh mua DEMO")
    expect(value(cancel, "Đã khớp")).to_have_text("600400 ở lệnh trước")
    expect(value(cancel, "Khối lượng hủy")).to_have_text("400")
    cancel.get_by_role("button", name="Giữ lệnh").click()
    detail.get_by_role("button", name="Đóng").click()

    row.get_by_role("button", name=re.compile("^Sửa lệnh")).click()
    edit = page.get_by_role("dialog", name="Sửa lệnh mua DEMO")
    expect(value(edit, "Đã khớp")).to_have_text("600400 ở lệnh trước")
    qty, less, save = edit.get_by_label("Khối lượng mới (cp)"), edit.get_by_role("button", name="Giảm một lô"), \
        edit.get_by_role("button", name="Xác nhận sửa")
    height = edit.evaluate("e => e.offsetHeight")          # không lệch theo hiệu ứng phóng to lúc mở
    qty.fill("600")                                                                      # không hơn phần đã khớp: server từ chối
    expect(edit.get_by_role("alert")).to_have_text("Khối lượng mới là tổng, phải lớn hơn 600 cổ phiếu đã khớp. "
                                                   "Không muốn mua thêm thì hủy lệnh.")
    expect(save).to_be_disabled()
    expect(less).to_be_disabled()
    assert edit.evaluate("e => e.offsetHeight") == height    # câu lỗi hai dòng không làm khung giật
    qty.fill("800")
    expect(save).to_be_enabled()
    less.click()
    expect(qty).to_have_value("700")
    expect(less).to_be_disabled()                                                       # lô nhỏ nhất còn sửa được


def test_so_lenh_loc_va_xem_tren_dien_thoai(page: Page, server_env: dict[str, str]) -> None:
    """Kiểm tra bộ lọc kết hợp và thao tác trên cùng bảng khi thu hẹp màn hình."""
    from scripts.seed_demo import PAID_EMAIL
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.matching import Fill
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    paper = PaperStore(open_database(server_env["WYCKOFF_DATABASE_URL"]), "admin", load_paper_config(),
                       load_holidays()).for_user(PAID_EMAIL)
    now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    first = paper.place("DEMO", "HOSE", "buy", "LO", 25.0, 100, ref_k=25.2, now=now)
    paper.apply_live(first.id, [Fill(now, 25.0, 100)], now)
    paper.place("FPT", "HOSE", "buy", "LO", 25.0, 100, ref_k=25.2, now=now)
    page.goto(f"{PATH}/so-lenh")
    rows = page.get_by_role("row", name=re.compile(r"^Lệnh #"))
    expect(rows.first).to_contain_text("FPT")
    page.get_by_role("button", name="Thời gian đặt").click()
    expect(rows.first).to_contain_text("DEMO")
    page.set_viewport_size({"width": 320, "height": 740})
    table = page.get_by_role("table", name="Lệnh giả lập", exact=False)
    expect(table).to_be_visible()
    assert table.evaluate("t => t.scrollWidth <= t.parentElement.clientWidth")
    states = page.get_by_role("group", name="Lọc theo trạng thái")
    states.get_by_role("button", name="Đã khớp").click()
    expect(rows).to_have_count(1)
    page.get_by_role("searchbox", name="Lọc theo mã").fill("fpt")
    expect(page.get_by_text("Không có lệnh khớp bộ lọc")).to_be_visible()
    states.get_by_role("button", name="Chờ khớp").click()
    expect(rows.first).to_contain_text("FPT")
    page.get_by_label("Từ phiên").fill("2099-01-01")
    expect(rows).to_have_count(0)
    page.get_by_role("button", name="Bỏ lọc").first.click()
    expect(rows).to_have_count(2)
    rows.first.press("Enter")
    expect(page.get_by_role("dialog", name=re.compile(rf"^Lệnh #{first.id} "))).to_be_visible()

    # Đổi tài khoản tại chỗ như bộ chọn trên thanh tiêu đề, không giữ ngăn chi tiết của tài khoản cũ.
    page.route("**/api/paper/orders?status=all&account=TEST", lambda route: route.fulfill(json={"orders": []}))
    page.evaluate("history.pushState(null, '', '?tai-khoan=TEST')")
    expect(page.get_by_text("Chưa có lệnh giả lập nào")).to_be_visible()
    expect(page.get_by_role("dialog", name=re.compile(r"^Lệnh #"))).to_have_count(0)
    page.evaluate("history.back()")
    expect(rows).to_have_count(2)


def test_lenh_mtl_khoa_o_gia_va_bao_gio_nhan_lenh_khong_xo_nut(page: Page, web_url: str, api_url: str) -> None:
    """Lệnh thị trường MTL: ô Giá khóa, tiền tính theo giá trần; ngoài giờ nhận lệnh thì báo ở chân phiếu, nút Đặt lệnh
    không dịch chỗ. `kind_issue` của báo giá được đặt cố định nên test không phụ thuộc giờ chạy."""
    issue = "HOSE chỉ nhận lệnh MTL lúc 9:15–11:30 và 13:00–14:30. Đặt lại trong giờ này hoặc chọn LO."
    state: dict[str, str | None] = {"issue": None}

    def quote(route) -> None:
        res = route.fetch(url=api_url + route.request.url[len(web_url):])      # route.fetch không qua bước chuyển cổng của context
        assert res.ok
        route.fulfill(response=res, json={**res.json(), "kind_issue": state["issue"]})

    page.route(re.compile(r"/api/paper/quote/DEMO\?.*kind=MTL"), quote)
    page.clock.install()
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    kinds = form.get_by_role("radiogroup", name="Loại lệnh")
    expect(kinds.get_by_role("radio")).to_have_text(["LO", "MTL", "ATO", "ATC"])
    expect(kinds.get_by_role("radio", name="MTL")).to_be_enabled()
    submit = form.get_by_role("button", name="Đặt lệnh Mua")
    before = submit.bounding_box()

    kinds.get_by_role("radio", name="MTL").click()
    price = form.get_by_label("Giá (nghìn đồng)")
    expect(price).to_be_disabled()
    expect(price).to_have_attribute("placeholder", "Thị trường")
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    expect(form).to_contain_text("theo giá trần")
    expect(form).to_contain_text("khớp xong trả lại phần thừa")
    assert submit.bounding_box() == before

    state["issue"] = issue                                    # hết giờ nhận trong lúc phiếu đang mở: tự báo, rồi tự bỏ
    page.clock.run_for(21_000)
    expect(form).to_contain_text(issue)
    expect(form.get_by_label("Khối lượng (cổ phiếu)")).to_have_value("100")       # chỉ lời báo đổi, ô đã nhập giữ nguyên
    assert submit.bounding_box() == before
    state["issue"] = None
    page.clock.run_for(21_000)
    expect(form).not_to_contain_text(issue)
    assert submit.bounding_box() == before
    submit.click()                                            # server kiểm tra theo giờ thật, ở đây chỉ xem cách ghi giá
    expect(page.get_by_role("region", name="Xác nhận lệnh giả lập")).to_contain_text("Theo giá thị trường (MTL)")
    expect(page.get_by_role("region", name="Xác nhận lệnh giả lập")).to_contain_text("theo giá trần")


def test_them_va_xoa_quy_tac_ban_o_form_ban(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    form.get_by_role("group", name="Chiều lệnh").get_by_role("button", name="Bán", exact=True).click()
    rules = page.get_by_role("region", name="Quy tắc bán của DEMO")
    expect(rules).to_contain_text("Chưa đặt quy tắc")
    expect(form.get_by_role("button", name="Đặt lệnh Bán")).to_be_disabled()     # chưa có cổ phiếu khả dụng
    expect(form.get_by_role("button", name=re.compile("Điền khối lượng tối đa"))).to_be_disabled()
    rules.get_by_role("button", name="Thêm quy tắc").click()
    dialog = page.get_by_role("dialog", name="Thêm quy tắc bán")
    preview = dialog.get_by_role("status", name="Xem trước")
    # Dưới đường: gõ -4 cũng hiểu là dưới đường 4%; khung xem trước có mức giá và tên đường
    dialog.get_by_label("Loại quy tắc").select_option("below_sma_fast")
    dialog.get_by_label("Dưới đường bao nhiêu (%)").fill("-4")
    expect(preview).to_contain_text("Giá kích hoạt")
    expect(preview).to_contain_text("SMA")
    dialog.get_by_label("Loại quy tắc").select_option("loss_pct")
    dialog.get_by_label("Mức lỗ (%)").fill("7")
    expect(preview).to_contain_text("Giả sử mua ở")                       # chưa giữ DEMO: như mua ở giá đóng cửa
    expect(preview).to_contain_text("Chưa đạt")
    dialog.get_by_role("button", name="Lưu quy tắc").click()
    expect(rules).to_contain_text("Lỗ quá 7%")
    expect(rules).to_contain_text("Chưa đạt")
    rules.get_by_role("button", name="Xóa quy tắc Lỗ quá 7%").click()
    expect(rules).to_contain_text("Chưa đặt quy tắc")


def test_thiet_lap_san_quy_tac_ban_khi_dat_lenh_mua(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")
    ref_dd = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref_dd).to_have_text(re.compile(r"\d"))                    # giá đã về (trước đó là "—")
    ref = ref_dd.inner_text()
    form.get_by_label("Giá (nghìn đồng)").fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    presets = form.get_by_role("region", name="Quy tắc bán kèm lệnh")
    expect(presets.locator("[aria-pressed='true']")).to_have_count(0)              # không chọn sẵn mức nào
    toggle = presets.get_by_role("button", name="Quy tắc bán kèm lệnh (tùy chọn)", exact=True)
    expect(toggle).to_have_attribute("aria-expanded", "false")            # mặc định thu gọn
    expect(presets.get_by_role("group", name="Chốt lỗ")).to_be_hidden()
    toggle.click()
    presets.get_by_role("group", name="Chốt lỗ").get_by_role("button", name="-7%").click()
    presets.get_by_role("group", name="Chốt lãi").get_by_role("button", name="+15%").click()
    summary = form.get_by_label("Tổng tiền dự kiến")
    loss = summary.locator("dt", has_text="Lỗ nếu chốt -7%").locator("xpath=following-sibling::dd")
    expect(loss).to_have_text(re.compile(r"^-[\d.]+\sđ \("))                         # số do server tính (orders/check)
    form.get_by_role("button", name="Đặt lệnh Mua").click()
    review = page.get_by_role("region", name="Xác nhận lệnh giả lập")
    expect(review).to_contain_text("Chốt lỗ 7%, Chốt lãi 15%")
    review.get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text("Quy tắc bán: Chốt lỗ 7%, Chốt lãi 15%")

    form.get_by_role("group", name="Chiều lệnh").get_by_role("button", name="Bán", exact=True).click()
    rules = page.get_by_role("region", name="Quy tắc bán của DEMO")
    expect(rules).to_contain_text("Quy tắc bán (2)")
    rules.get_by_role("button", name="Quy tắc bán (2)").click()
    for label in ("Lỗ quá 7%", "Lãi đạt 15%"):
        rules.get_by_role("button", name=f"Xóa quy tắc {label}").click()
    expect(rules).to_contain_text("Chưa đặt quy tắc")
    today = page.get_by_role("region", name="Danh mục và lệnh trong ngày")
    today.get_by_role("tab", name="Chờ khớp").click()
    row = today.get_by_role("row").filter(has_text="DEMO")
    row.get_by_role("button", name="Hủy").first.click()


def test_khoi_luong_le_lo_khoa_nut_va_goi_y_lo_gan_nhat(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")   # chờ giá DEMO về, không lấy giá mã cũ đang giữ
    ref_dd = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref_dd).to_have_text(re.compile(r"\d"))
    form.get_by_label("Giá (nghìn đồng)").fill(ref_dd.inner_text())
    form.get_by_label("Khối lượng (cổ phiếu)").fill("150")               # không phải bội số 100: khóa nút ngay ở ô nhập
    expect(form.get_by_text("Khối lượng phải là bội số của 100.")).to_be_visible()
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_disabled()
    form.get_by_role("button", name="Đặt 100 cp").click()                 # nút điền lô hợp lệ gần nhất
    expect(form.get_by_label("Khối lượng (cổ phiếu)")).to_have_value("100")
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_enabled()


def test_vuot_suc_mua_khoa_nut_dat_lenh(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form.locator("dl[aria-busy='false']").first).to_contain_text("Tham chiếu")   # chờ giá DEMO về, không lấy giá mã cũ đang giữ
    ref_dd = form.locator("dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref_dd).to_have_text(re.compile(r"\d"))
    expect(form.get_by_role("group", name="Chiều lệnh")).to_be_visible()
    need = form.get_by_label("Tổng tiền dự kiến").locator("dt", has_text="Tiền mặt cần có").locator("xpath=following-sibling::dd")
    expect(need).to_have_text("—")                                       # chưa nhập giá, khối lượng
    height = form.bounding_box()["height"]
    top = form.get_by_role("button", name="Đặt lệnh Mua").bounding_box()["y"]
    form.get_by_label("Giá (nghìn đồng)").fill(ref_dd.inner_text())
    form.get_by_label("Khối lượng (cổ phiếu)").fill("10000000")                  # vượt sức mua
    expect(form.get_by_text("Vượt sức mua: thiếu")).to_be_visible()
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_disabled()
    # Cảnh báo và số tiền hiện ra không đẩy nút Đặt lệnh
    assert abs(form.bounding_box()["height"] - height) < 1
    assert abs(form.get_by_role("button", name="Đặt lệnh Mua").bounding_box()["y"] - top) < 1


def _demo_ready(page: Page):
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    ref = form.locator("dl[aria-busy='false'] dt", has_text="Tham chiếu").locator("xpath=following-sibling::dd")
    expect(ref).to_have_text(re.compile(r"\d"))
    return form, ref.inner_text()


def test_nut_dat_lenh_luon_nam_trong_man_hinh(page: Page) -> None:
    for width, height in ((1440, 900), (1366, 768), (1200, 800)):
        page.set_viewport_size({"width": width, "height": height})
        form, _ = _demo_ready(page)
        box = form.get_by_role("button", name="Đặt lệnh Mua").bounding_box()
        assert box["y"] > 0 and box["y"] + box["height"] <= height, (width, height, box)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_keo_duong_lenh_tren_bieu_do_doi_gia_dat(page: Page) -> None:
    form, ref = _demo_ready(page)
    price = form.get_by_label("Giá (nghìn đồng)")
    price.fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    handle = page.get_by_role("slider", name=re.compile(r"^Đường giá đặt mua DEMO"))
    expect(handle).to_be_visible()
    page.wait_for_timeout(500)                                             # khung giá giãn xong
    box = handle.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y + 25, steps=6)
    page.mouse.up()
    expect(price).not_to_have_value(ref)
    low = float(price.input_value())
    assert low < float(ref)
    # Giá thả ra là giá hợp lệ: không có báo lệch bước giá hay ngoài sàn, nút vẫn bấm được
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_enabled()
    handle.press("ArrowUp")
    expect(price).not_to_have_value(f"{low:.2f}")
    assert float(price.input_value()) > low


def test_xem_lai_roi_quay_ve_tra_con_tro_cho_nut_dat_lenh(page: Page) -> None:
    form, ref = _demo_ready(page)
    form.get_by_label("Giá (nghìn đồng)").fill(ref)
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    form.get_by_role("button", name="Đặt lệnh Mua").click()
    review = page.get_by_role("region", name="Xác nhận lệnh giả lập")
    expect(review).to_be_focused()
    page.keyboard.press("Escape")
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_focused()
    expect(form.get_by_label("Khối lượng (cổ phiếu)")).to_have_value("100")   # quay lại không mất số đã nhập


def test_phim_tat_doi_chieu_lenh_va_tim_ma(page: Page) -> None:
    form, _ = _demo_ready(page)
    page.get_by_role("tab", name="Nắm giữ").focus()
    page.keyboard.press("b")
    expect(form.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()
    page.keyboard.press("m")
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_visible()
    page.keyboard.press("/")
    expect(page.locator("[data-desk-search] input:focus")).to_have_count(1)
    page.keyboard.type("b")                                                # đang gõ thì phím tắt không chạy
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_visible()


def test_dien_thoai_phieu_lenh_truot_tu_day(page: Page) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(f"{PATH}?ma=DEMO")
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    expect(form).to_be_hidden()
    page.get_by_role("button", name="Mua DEMO").click()
    expect(form).to_be_visible()
    page.wait_for_timeout(400)                                             # hết hiệu ứng trượt
    box = form.get_by_role("button", name="Đặt lệnh Mua").bounding_box()
    assert box["y"] + box["height"] <= 844
    page.keyboard.press("Escape")
    expect(form).to_be_hidden()
    expect(page.get_by_role("button", name="Mua DEMO")).to_be_focused()
    page.get_by_role("button", name="Bán DEMO").click()
    expect(form.get_by_role("button", name="Đặt lệnh Bán")).to_be_visible()
    form.get_by_role("button", name="Đóng phiếu lệnh").click()
    page.get_by_role("tab", name="Danh mục").click()
    expect(page.get_by_role("region", name="Danh mục và lệnh trong ngày")).to_be_visible()


def test_lich_su_chua_co_thuong_vu(page: Page) -> None:
    """Tab Lịch sử khi chưa có lệnh khớp: nói rõ chưa có gì và dẫn sang Đặt lệnh, không hiện số 0 giả."""
    page.goto(f"{PATH}/lich-su")
    expect(page.get_by_text("Chưa có thương vụ nào để xem lại")).to_be_visible()
    expect(page.get_by_text("Lãi lỗ đã chốt")).to_have_count(0)
    page.get_by_role("link", name="Đặt lệnh đầu tiên").click()
    page.wait_for_url(f"**{PATH}")


def test_lich_su_xem_lai_thuong_vu_va_luu_ghi_chu(page: Page, server_env: dict[str, str]) -> None:
    """Thương vụ mở được bằng bàn phím, các khoản tiền cộng đúng, ghi chú còn nguyên sau khi tải lại trang."""
    from wyckoff.db import open_database
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore

    db = open_database(server_env["WYCKOFF_DATABASE_URL"])
    store = PaperStore(db, "demo@example.test", load_paper_config(), load_holidays())
    acc = store.reset(datetime(2026, 11, 20, 9, 0, tzinfo=TZ))
    try:
        for day, side, price in ((23, "buy", 27.0), (27, "sell", 29.0)):
            store.place("DEMO", "HOSE", side, "LO", price, 100, ref_k=28.0, now=datetime(2026, 11, day, 8, 30, tzinfo=TZ))
            bar = MinuteBar(datetime(2026, 11, day, 9, 15, tzinfo=TZ), price, price, price, price, 50_000)
            store.settle_session(date(2026, 11, day), "DEMO", [bar], now=datetime(2026, 11, day, 15, 30, tzinfo=TZ))
        with db.connect(write=True) as c:
            c.execute("UPDATE paper_accounts SET created = ? WHERE id = ?", ("2026-11-20T09:00:00+07:00", acc.id))
        page.goto(f"{PATH}/lich-su")
        # Bán 2.900.000 − phí 4.350 − thuế 2.900; vốn 2.700.000 + phí 4.050
        expect(page.get_by_role("region", name="Lãi lỗ đã chốt")).to_contain_text("+188.700 đ")
        row = page.get_by_role("row", name=re.compile("^Thương vụ DEMO mua 23.11.2026"))
        row.focus()
        page.keyboard.press("Enter")
        drawer = page.get_by_role("dialog", name=re.compile("^Thương vụ DEMO"))
        expect(drawer).to_contain_text("+188.700 đ (+6,98%)")
        drawer.get_by_label("Ghi chú của bạn").fill("Bán theo kế hoạch")
        drawer.get_by_role("button", name="Lưu ghi chú").click()
        expect(drawer.get_by_text("Đã lưu ghi chú.")).to_be_visible()
        page.reload()
        expect(row).to_contain_text("Có ghi chú")
        page.get_by_role("button", name="Sổ cái tiền").click()
        expect(page.get_by_role("table", name="Sổ cái tiền theo ngày")).to_contain_text("Vốn ban đầu")
    finally:
        store.reset(datetime.now(TZ))              # test khác dùng tài khoản mới, chưa có lệnh


def test_cot_ma_theo_gia_trong_phien(page: Page, web_url: str, api_url: str) -> None:
    """Cột mã trang Đặt lệnh: mã đang xem cùng số với đầu biểu đồ, mã khác theo giá trong phiên chung, mã thiếu giữ số Bảng giá."""
    def send(r, data) -> None:
        r.fulfill(status=200, content_type="application/json", body=json.dumps(data))

    def row(s: str, price: float, pct: float) -> dict:
        return {"symbol": s, "name": s, "exchange": "HOSE", "session": "2026-12-30", "stale": False, "price": price, "change_pct": pct,
                "volume": 1000, "price_state": "down", "live": False}

    def chart(r) -> None:
        got = r.fetch(url=api_url + r.request.url[len(web_url):].replace("VCB", "DEMO")).json()
        send(r, {**got, "symbol": "VCB"})

    asked: list[str] = []
    page.route(re.compile(r"/api/paper/board\?"), lambda r: send(r, {
        "group": "vn30", "session_day": "2026-12-30", "counts": {"held": 0}, "as_of": "2026-12-31T10:00:00+07:00",
        "rows": [row("VCB", 44.35, -0.34), row("ACB", 18.95, -0.26), row("ABC", 8.6, -1.15)]}))
    page.route(re.compile(r"/api/realtime$"), lambda r: send(r, {"enabled": True, "market_open": True}))
    page.route(re.compile(r"/api/realtime/market/stocks"), lambda r: (asked.append(r.request.url), send(r, {
        "status": "live", "session_day": "2026-12-31", "updated": "2026-12-31T10:00:00+07:00", "loaded": 2, "total": 2,
        "stocks": {"VCB": [45.5, 2.59, "up"], "ACB": [19.0, 0.26, "up"]}, "distribution": None})))
    page.route(re.compile(r"/api/realtime/VCB\?"), lambda r: send(r, {
        "status": "live", "updated": "2026-12-31T10:00:00+07:00", "note": None,
        "bar": {"t": "2026-12-31", "o": 44.35, "h": 45.75, "l": 44.35, "c": 45.75, "v": 4200000},
        "quote": {"price": 45.75, "ref": 44.35, "ceiling": 47.45, "floor": 41.25, "change": 1.4, "change_pct": 3.16, "qty": 200,
                  "side": "buy", "volume": 4200000, "value": None, "updated": "2026-12-31T10:00:00+07:00"}}))
    page.route(re.compile(r"/api/paper/chart.*VCB"), chart)
    page.set_viewport_size({"width": 1600, "height": 900})
    page.goto("/dau-tu-gia-lap?ma=VCB")
    side = page.get_by_role("region", name="Danh mục", exact=True)
    line = lambda s: side.get_by_role("button", name=re.compile(f"^{s}"))   # noqa: E731
    expect(page.get_by_role("group", name="Giá VCB")).to_contain_text("45.75")
    expect(line("VCB")).to_contain_text("45.75+3,16%")
    expect(line("ACB")).to_contain_text("19.00+0,26%")
    expect(line("ABC")).to_contain_text("8.60-1,15%")
    assert asked[-1].endswith("?ds=vn30"), asked
