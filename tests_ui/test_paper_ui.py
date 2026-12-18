"""Đầu tư giả lập (#85) trên tài khoản thử: trang cũ chuyển hướng, đặt lệnh mua DEMO rồi hủy, quy tắc bán ở form Bán."""
from __future__ import annotations

import re
from decimal import Decimal

from playwright.sync_api import Page, expect

PATH = "/dau-tu-gia-lap"


def _vnd(n: int) -> str:
    """Tiền đủ đồng như `fmtMoney`: 91467220 -> "91.467.220 đ"."""
    return f"{n:,} đ".replace(",", ".")


def test_trang_gia_lap_mua_ban_cu_chuyen_sang_dau_tu_gia_lap(page: Page) -> None:
    page.goto("/danh-muc/kiem-tra-quy-tac-ban")
    page.wait_for_url(f"**{PATH}")
    expect(page.get_by_role("heading", name="Đầu tư giả lập", level=1)).to_be_visible()
    expect(page.get_by_text("So với vốn 0 đ", exact=False)).to_be_visible()      # tài khoản ảo mới: NAV bằng vốn
    expect(page.get_by_text("100.000.000 đ").first).to_be_visible()
    # Tab con dưới tiêu đề Đặt lệnh: Khớp lệnh chỉ hiện khi máy chủ bật realtime (#70), nên bỏ qua tab đó
    tabs = page.get_by_role("tablist", name=re.compile(r"^Biểu đồ"))
    expect(tabs.get_by_role("tab").first).to_be_visible()
    names = [n for n in tabs.get_by_role("tab").all_inner_texts() if n != "Khớp lệnh"]
    assert names == ["Biểu đồ", "Sổ lệnh", "Quy tắc bán", "Thông tin"]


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
    form.get_by_role("button", name="Đặt lệnh Mua").click()            # kiểm tra rồi mở hộp xác nhận
    dialog = page.get_by_role("dialog", name="Xác nhận lệnh giả lập")
    expect(dialog.get_by_role("button", name="Xác nhận đặt lệnh")).to_be_enabled()
    expect(dialog.get_by_role("list", name="Tiêu chí không đạt")).to_have_count(0)      # đạt hết: không có khung đỏ
    dialog.get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text("Đã nhận lệnh mua 100 DEMO")
    today = page.get_by_role("region", name="Danh mục và lệnh trong ngày")
    today.get_by_role("tab", name="Lệnh chờ khớp").click()
    row = today.get_by_role("row").filter(has_text="DEMO")
    expect(row).to_contain_text("Chờ khớp")
    # Tiền khả dụng trừ phần phong tỏa: giá × 100 cp + phí 0,15% làm tròn tới đồng (config/paper.yaml)
    value = round(float(ref.replace(",", ".")) * 1000) * 100
    lock = value + int(Decimal(value) * Decimal("0.15") / 100 + Decimal("0.5"))
    expect(page.get_by_text(_vnd(100_000_000 - lock)).first).to_be_visible()
    row.get_by_role("button", name="Hủy").click()                      # mở hộp xác nhận hủy (CancelOrder), chưa đổi gì
    page.get_by_role("dialog", name=re.compile(r"^Xác nhận hủy lệnh mua DEMO")).get_by_role("button", name="Xác nhận hủy").click()
    expect(row.get_by_role("button", name="Hủy")).to_have_count(0)        # hủy ngay, hoặc chờ hủy sau phiên nếu đang trong phiên


def test_them_va_xoa_quy_tac_ban_o_form_ban(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    form.get_by_role("button", name="Bán", exact=True).click()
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
    form.get_by_role("button", name="Đặt lệnh Mua").click()
    dialog = page.get_by_role("dialog", name="Xác nhận lệnh giả lập")
    presets = dialog.get_by_role("region", name="Thiết lập sẵn quy tắc bán")
    presets.get_by_role("button", name=re.compile("Thiết lập sẵn quy tắc bán")).click()     # mặc định đóng, không chọn sẵn
    expect(presets.locator("[aria-pressed='true']")).to_have_count(0)
    presets.get_by_role("group", name="Cắt lỗ").get_by_role("button", name=re.compile(r"^-7%")).click()
    presets.get_by_role("group", name="Chốt lãi").get_by_role("button", name=re.compile(r"^\+15%")).click()
    expect(presets).to_contain_text("Cắt lỗ 7%, Chốt lãi 15%")
    dialog.get_by_role("button", name="Xác nhận đặt lệnh").click()
    expect(page.get_by_role("status").filter(has_text="Đã nhận lệnh")).to_contain_text("Quy tắc bán: Cắt lỗ 7%, Chốt lãi 15%")

    form.get_by_role("button", name="Bán", exact=True).click()
    rules = page.get_by_role("region", name="Quy tắc bán của DEMO")
    expect(rules).to_contain_text("Quy tắc bán (2)")
    rules.get_by_role("button", name="Quy tắc bán (2)").click()
    for label in ("Lỗ quá 7%", "Lãi đạt 15%"):
        rules.get_by_role("button", name=f"Xóa quy tắc {label}").click()
    expect(rules).to_contain_text("Chưa đặt quy tắc")
    today = page.get_by_role("region", name="Danh mục và lệnh trong ngày")
    today.get_by_role("tab", name="Lệnh chờ khớp").click()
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
    expect(form.get_by_label("Tổng tiền dự kiến")).to_have_count(0)   # chưa nhập giá, khối lượng
    form.get_by_label("Giá (nghìn đồng)").fill(ref_dd.inner_text())
    form.get_by_label("Khối lượng (cổ phiếu)").fill("10000000")                  # vượt sức mua
    expect(form.get_by_text("Vượt sức mua: thiếu")).to_be_visible()
    expect(form.get_by_role("button", name="Đặt lệnh Mua")).to_be_disabled()


def test_tab_thong_tin_cua_ma_dang_chon(page: Page) -> None:
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    form.get_by_role("textbox", name="Mã", exact=True).fill("DEMO")
    form.get_by_role("textbox", name="Mã", exact=True).press("Enter")
    expect(form).to_contain_text("HOSE")
    # Tab con dưới tiêu đề (05/12/2026): Thông tin thay chỗ biểu đồ ở cột giữa, khung Mua / Bán vẫn ở bên phải, không
    # đổi chiều cao khi chuyển tab
    tabs = page.get_by_role("tablist", name=re.compile(r"^Biểu đồ"))
    height = form.bounding_box()["height"]
    tabs.get_by_role("tab", name="Thông tin").click()
    expect(form).to_be_visible()
    metrics = page.get_by_label("Chỉ số DEMO")
    expect(metrics).to_contain_text("KLTB 20 phiên")
    for label in ("Đóng cửa", "KL phiên", "GT phiên"):                    # không có realtime: số cuối phiên từ nến ngày
        expect(metrics.locator("dt", has_text=label)).to_have_count(1)
    expect(metrics.locator("dt", has_text="P/E").locator("xpath=following-sibling::dd")).to_have_text(re.compile(r"^\d+,\d{2}$"))   # DEMO có EPS tổng hợp
    expect(metrics.locator("dt", has_text="Hiệu suất").locator("xpath=following-sibling::dd")).to_contain_text("%")
    expect(page.get_by_role("region", name="Biên độ giá 52 tuần").get_by_role("img", name=re.compile(r"Giá hiện tại \d"))).to_be_visible()
    atr = metrics.locator("dt", has_text="Biên độ phiên").locator("xpath=following-sibling::dd")
    expect(atr).to_have_text(re.compile(r"^\d+,\d{2}%±\d+\.\d{2} / phiên$"))   # % và giá tuyệt đối mỗi phiên
    tabs.get_by_role("tab", name="Biểu đồ").click()
    expect(metrics).to_have_count(0)
    expect(page.get_by_role("tabpanel", name=re.compile(r"^Biểu đồ"))).to_be_visible()
    assert abs(form.bounding_box()["height"] - height) < 1


def test_khoa_gui_khi_thieu_bao_gia_va_giu_nut_trong_man_hinh(page: Page) -> None:
    page.set_viewport_size({"width": 1366, "height": 768})
    page.route("**/api/paper/quote/HPG*", lambda route: route.fulfill(
        status=422, json={"detail": "Chưa có giá đóng cửa của HPG."}))
    page.goto(PATH)
    form = page.get_by_role("form", name="Đặt lệnh giả lập")
    symbol = form.get_by_role("textbox", name="Mã", exact=True)
    symbol.fill("HPG")
    symbol.press("Enter")
    expect(form.get_by_text("Chưa có giá đóng cửa của HPG.")).to_be_visible()
    form.get_by_label("Giá (nghìn đồng)").fill("19.80")
    form.get_by_label("Khối lượng (cổ phiếu)").fill("100")
    submit = form.get_by_role("button", name="Đặt lệnh Mua")
    expect(submit).to_be_disabled()
    expect(submit).to_be_in_viewport(ratio=1)
