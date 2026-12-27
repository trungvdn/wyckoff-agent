"""Cổ tức hay gửi tiết kiệm `/co-tuc-tiet-kiem` (docs/dividend-deposit.md): đổi mã, vốn, thời gian, lãi suất, tái đầu tư, thuế; số trên các
khối khớp nhau; lỗi mạng, đợt chia chưa nhập, menu, điện thoại. Giá giả dựng từ bảng cổ tức, ghi tạm vào cache của máy chủ test."""
from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Iterator

import pandas as pd
import pytest
from playwright.sync_api import Page, expect

from tests.dividend_cache import write_cache

PATH = "/co-tuc-tiet-kiem"


@pytest.fixture(autouse=True)
def prices(server_env: dict[str, str]) -> Iterator[None]:
    files = write_cache(Path(server_env["WYCKOFF_CACHE_DIR"]), ["VNM", "REE", "FPT", "TPB", "FTS", "VCB"])       # các mã khác: chưa có giá
    vcb = pd.read_csv(files[-1])
    vcb.loc[vcb["date"] < "2026-12-01", ["open", "high", "low", "close"]] *= 0.98                    # vừa có đợt chia mà bảng chưa có
    vcb.to_csv(files[-1], index=False)
    yield
    for f in files:                      # Windows: máy chủ có thể đang đọc file, thử lại vài lần
        for _ in range(50):
            try:
                f.unlink(missing_ok=True)
                break
            except PermissionError:
                time.sleep(0.1)


def _open(page: Page, query: str = "") -> None:
    page.goto(f"{PATH}{query}")
    expect(page.get_by_role("heading", level=1)).to_have_text("Cổ tức hay gửi tiết kiệm?")
    expect(page.get_by_role("slider", name="Giá trị tài sản theo ngày")).to_be_visible()


def _card(page: Page, name: str):
    return page.get_by_role("region", name=name, exact=True).first


def _vnd(text: str) -> list[int]:
    return [int(t.replace(".", "")) for t in re.findall(r"[+-]?\d[\d.]*(?=\s*đ)", text.replace("−", "-"))]


def _idle(page: Page) -> None:
    expect(page.locator("[aria-busy=true]")).to_have_count(0)


def test_cac_so_tren_trang_khop_nhau(page: Page) -> None:
    _open(page)
    for query in ("", "?ma=REE&nam=10&tai-dau-tu=0", "?ma=FPT&nam=3&thue=0&lai-suat=6"):
        _open(page, query)
        total, bank, diff = _vnd(_card(page, "Giá trị tài sản").locator("dl").inner_text())
        price, income, pnl = _vnd(page.locator("section", has=page.get_by_role("heading", name=re.compile("^Lãi, lỗ từ"))).locator("dl").inner_text())
        assert total - bank == diff and price + income == pnl and total - 100_000_000 == pnl, query
        rows = [_vnd(r) for r in page.locator("tbody tr").all_inner_texts()]
        assert all(d - i == g for d, i, g in rows)
        flows = _vnd(page.locator("section", has=page.get_by_role("heading", name="Dòng tiền tích lũy")).inner_text())
        assert [sum(col) for col in zip(*rows)] == _vnd(page.locator("tfoot tr").inner_text()) and [sum(r[0] for r in rows), sum(r[1] for r in rows)] == flows[3:5]
        assert abs(bank - 100_000_000 - flows[4]) <= 1


def test_ngan_cach_tinh_tung_nam(page: Page) -> None:
    """Bấm một dòng thì mở ngăn bên phải: số cổ phiếu nhân cổ tức mỗi cổ phiếu, trừ thuế, cộng lại đúng bằng số ở bảng."""
    _open(page, "?ma=VNM&nam=5")
    rows, drawer = page.locator("tbody tr"), page.get_by_role("dialog")
    expect(drawer).to_have_count(0)
    for n in range(5):
        cash, interest, gap = _vnd(rows.nth(n).inner_text())
        rows.nth(n).locator("td").first.click()
        expect(drawer).to_contain_text(f"VNM, kỳ kết thúc {rows.nth(n).locator('th').inner_text().strip()}")
        assert _vnd(drawer.locator("dl").first.inner_text()) == [cash, interest, gap]
        block = drawer.locator("section", has=page.get_by_role("heading", name="Cổ tức tiền mặt", exact=True))
        found = re.findall(r"([\d.,]+)\s*cp × ([\d.]+)\s*đ/cp.*?([\d.]+)\s*đ\s*Thuế cổ tức 5%\s*-([\d.]+)\s*đ\s*(?:Thực|Sẽ) nhận\s*([\d.]+)\s*đ", block.inner_text(), re.S)
        assert found, block.inner_text()
        number = lambda t: float(t.replace(".", "").replace(",", "."))
        for held, per_share, gross, tax, net in found:
            assert abs(number(held) * number(per_share) - number(gross)) <= 0.005 * number(per_share) + 1 and number(gross) - number(tax) == number(net)
        assert sum(number(f[4]) for f in found) == cash
        page.keyboard.press("Escape")
        expect(drawer).to_have_count(0)
        expect(rows.nth(n).get_by_role("button")).to_be_focused()
    # bàn phím: Enter mở, mũi tên chuyển năm; quyền mua có dòng riêng
    _open(page, "?ma=FTS&nam=5")
    rows.first.get_by_role("button").press("Enter")
    expect(drawer).to_contain_text("FTS, kỳ kết thúc 25/12/2022")
    expect(drawer).to_contain_text("Bán quyền mua, mua lại cổ phiếu 25/07/2022")
    paid, price, got = re.search(r"([\d.]+)\s*đ ÷ \(giá ([\d.]+)\s*đ \+ phí mua 0,15%\)\s*([\d.,]+)\s*cp", drawer.inner_text()).groups()      # bấm máy tính ra đúng số cổ phiếu
    assert abs(number(paid) / (number(price) * 1.0015) - number(got)) <= 0.006
    page.set_viewport_size({"width": 1280, "height": 600})
    page.keyboard.press("Tab")
    expect(drawer.get_by_role("group", name="Các phép tính")).to_be_focused()
    page.keyboard.press("End")
    expect(drawer.get_by_text("Mô phỏng cho mua cổ phiếu lẻ.")).to_be_in_viewport()
    page.keyboard.press("ArrowDown")
    expect(drawer).to_contain_text("FTS, kỳ kết thúc 25/12/2023")
    expect(drawer).to_contain_text("Đầu kỳ")


def test_doi_lua_chon(page: Page) -> None:
    _open(page)
    wealth = _card(page, "Giá trị tài sản")
    expect(page.locator("tbody tr")).to_have_count(5)
    page.get_by_role("group", name="Thời gian nắm giữ").get_by_role("button", name="10 năm").click()
    expect(page.locator("tbody tr")).to_have_count(10)
    expect(page.get_by_text("* Chưa tìm được lãi suất cuối năm 2017")).to_be_visible()
    page.get_by_label("Cổ phiếu", exact=True).select_option("REE")
    expect(wealth).to_contain_text("REE và cổ tức")
    table = page.get_by_role("region", name="Dòng tiền từng năm")
    expect(table).to_contain_text("Đang bật Tái đầu tư: cổ tức về thì mua thêm cổ phiếu")
    page.get_by_label("Tái đầu tư").uncheck()
    expect(page.get_by_text("Tiền rút ra vẫn tính vào tổng tài sản.")).to_be_visible()
    expect(table).to_contain_text("Cổ phiếu được chia thêm vẫn giữ và nhận cổ tức các đợt sau.")
    expect(table).not_to_contain_text("Đang bật Tái đầu tư")
    before = wealth.locator("dl").inner_text()
    page.get_by_label("Trừ thuế cổ tức 5%").uncheck()
    expect(wealth.locator("dl")).not_to_have_text(before)
    expect(page).to_have_url(re.compile(r"\?ma=REE&nam=10&tai-dau-tu=0&thue=0$"))
    page.reload()                                                          # địa chỉ giữ đủ lựa chọn
    expect(page.get_by_label("Tái đầu tư")).not_to_be_checked()
    expect(page.get_by_label("Trừ thuế cổ tức 5%")).not_to_be_checked()
    expect(wealth).to_contain_text("REE và cổ tức")
    page.get_by_role("button", name="Đặt lại").click()
    expect(wealth).to_contain_text("VNM và cổ tức")
    expect(page.locator("tbody tr")).to_have_count(5)
    expect(page.get_by_label("Tái đầu tư")).to_be_checked()


def test_lai_suat_co_dinh_nhan_ca_dau_cham_va_phay(page: Page) -> None:
    _open(page)
    page.get_by_label("Lãi suất 12 tháng").select_option("fixed")
    rate = page.get_by_label("Lãi suất (%/năm)")
    expect(rate).to_have_value("5,5")
    expect(page.locator("tbody tr").first).to_contain_text("5,500%")
    rate.fill("6.5")
    expect(page.locator("tbody tr").first).to_contain_text("6,500%")         # không thành 65%
    rate.blur()
    expect(rate).to_have_value("6,5")
    rate.fill("55")
    expect(page.get_by_text("Từ 0 tới 20%. Đang tính theo 6,5.")).to_be_visible()
    expect(page.locator("tbody tr").first).to_contain_text("6,500%")
    rate.fill("5,525")
    rate.blur()
    expect(rate).to_have_value("5,525")                                      # ô ghi đúng số đang tính, không làm tròn thành 5,53
    expect(page).to_have_url(re.compile(r"lai-suat=5\.525$"))
    page.get_by_label("Lãi suất 12 tháng").select_option("big4")
    expect(rate).to_have_count(0)
    expect(page.locator("tbody tr").nth(1)).to_contain_text("7,400%")


def test_von_nhap_nhieu_kieu_va_khong_gui_len_may_chu(page: Page) -> None:
    urls: list[str] = []
    page.on("request", lambda r: urls.append(r.url + (r.post_data or "")))
    _open(page)
    capital, dl = page.get_by_label("Vốn ban đầu (đ)"), _card(page, "Giá trị tài sản").locator("dl")
    small = _vnd(dl.inner_text())
    capital.fill("1 tỷ")
    capital.press("Enter")
    expect(capital).to_have_value("1.000.000.000")
    big = _vnd(dl.inner_text())
    assert all(abs(b - 10 * s) <= 10 for s, b in zip(small, big))
    capital.fill("123456789")
    capital.blur()
    expect(capital).to_have_value("123.456.789")
    capital.fill("500")
    expect(page.get_by_text("Đang tính theo 123.456.789.")).to_be_visible()
    page.get_by_role("group", name="Thời gian nắm giữ").get_by_role("button", name="3 năm").click()
    expect(page.locator("tbody tr")).to_have_count(3)
    assert any("dividends-vs-deposit?years=3" in u for u in urls) and not any("123456789" in u for u in urls)


def test_ket_luan_cung_chieu_voi_tong_tai_san(page: Page) -> None:
    for query in ("?ma=VNM&nam=5", "?ma=FPT&nam=10", "?ma=REE&nam=1", "?ma=VNM&nam=10&tai-dau-tu=0"):
        _open(page, query)
        total, bank, _ = _vnd(_card(page, "Giá trị tài sản").locator("dl").inner_text())
        side = page.locator("section", has=page.get_by_role("heading", name=re.compile("^Lãi, lỗ từ")))
        expect(side).to_contain_text(re.compile(f"{'cao' if total > bank else 'thấp'} hơn gửi tiết kiệm"))


def test_thanh_chon_khong_nhay(page: Page) -> None:
    """Chọn lãi suất cố định hay đang gõ dở số vốn thì khối bên dưới đứng yên; nút vừa bấm lúc ô đang sai vẫn ăn."""
    top = "() => document.querySelector('#wealth-h').getBoundingClientRect().top + scrollY"
    for width in (1440, 1280, 1100, 1024, 820, 700, 390):
        page.set_viewport_size({"width": width, "height": 900})
        _open(page)
        before = page.evaluate(top)
        page.get_by_label("Lãi suất 12 tháng").select_option("fixed")
        expect(page.get_by_label("Lãi suất (%/năm)")).to_be_visible()
        capital = page.get_by_label("Vốn ban đầu (đ)")
        capital.fill("")
        capital.press_sequentially("500tr", delay=30)
        assert page.evaluate(top) == before, width
        expect(page.get_by_text("Đang tính theo")).to_have_count(0)
    capital.fill("5")
    page.get_by_role("group", name="Thời gian nắm giữ").get_by_role("button", name="3 năm").click()
    expect(page.locator("tbody tr")).to_have_count(3)
    expect(page.get_by_text("Đang tính theo 500.000.000.")).to_be_visible()


def test_von_nho_nhat_van_doc_duoc(page: Page) -> None:
    _open(page)
    page.get_by_label("Vốn ban đầu (đ)").fill("1tr")
    side = page.locator("section", has=page.get_by_role("heading", name=re.compile("^Lãi, lỗ từ")))
    expect(side).to_contain_text(re.compile(r"hơn gửi tiết kiệm [\d.]+\sđồng"))
    for label in page.locator("svg text[text-anchor=end]").all():            # nhãn trục không bị cắt mép trái
        assert label.evaluate("e => e.getBoundingClientRect().left >= e.ownerSVGElement.getBoundingClientRect().left"), label.text_content()


def test_cot_co_tuc_co_phieu(page: Page) -> None:
    _open(page, "?ma=REE")                                                 # năm nào cũng chia 15% bằng cổ phiếu
    expect(page.locator("thead th")).to_have_text(["Kỳ kết thúc", "Cổ tức tiền mặt", "Cổ tức cổ phiếu", "Số cổ phiếu cuối kỳ", "Lãi tiết kiệm", "Cổ tức trừ lãi", "Lãi suất sổ"])
    expect(page.locator("tbody tr td:nth-of-type(2)")).to_have_text(["+15%"] * 5)
    page.get_by_role("group", name="Đơn vị của bảng").get_by_role("button", name="Tỷ lệ trên vốn").click()
    expect(page.locator("tbody tr td:nth-of-type(2)")).to_have_text(["+15%"] * 5)      # % số cổ phiếu, không theo đơn vị của bảng
    _open(page)                                                            # VNM 5 năm gần đây chỉ trả tiền mặt
    expect(page.locator("tbody tr td:nth-of-type(2)")).to_have_text(["0%"] * 5)


def test_so_co_phieu_cuoi_ky_va_dong_tong(page: Page) -> None:
    """Số cổ phiếu ở bảng khớp ngăn Cách tính; dòng Tổng ghi số đang giữ ở kỳ cuối, không đổi theo đơn vị của bảng."""
    _open(page, "?ma=REE")
    shares, foot = page.locator("tbody tr td:nth-of-type(3)"), page.locator("tfoot tr")
    held = [float(t.replace(".", "").replace(",", ".")) for t in shares.all_inner_texts()]
    assert len(held) == 5 and held == sorted(held) and held[0] > 0
    expect(foot.locator("th")).to_have_text("Tổng 5 năm")
    expect(foot.locator("td").nth(1)).to_have_text("+101,14%")              # 1,15 mũ 5
    expect(foot.locator("td").nth(2)).to_have_text(shares.last.inner_text())
    page.get_by_role("group", name="Đơn vị của bảng").get_by_role("button", name="Tỷ lệ trên vốn").click()
    expect(foot.locator("td").nth(2)).to_have_text(shares.last.inner_text())
    expect(foot.locator("td").first).to_have_text(re.compile(r"^[\d,]+%$"))
    page.locator("tbody tr").last.locator("td").first.click()
    end = page.get_by_role("dialog").locator("dl > div", has_text="Cuối kỳ").locator("dd").inner_text()
    assert float(end.split()[0].replace(".", "").replace(",", ".")) == held[-1]


def test_ma_chua_du_muoi_nam_va_quyen_mua(page: Page) -> None:
    """TPB có giá từ 19/04/2018: đang xem 10 năm mà đổi sang thì về 5 năm; bấm 10 năm thì nói lý do, không mời thử lại."""
    _open(page, "?ma=FPT&nam=10")
    page.get_by_label("Cổ phiếu", exact=True).select_option("TPB")
    expect(_card(page, "Giá trị tài sản")).to_contain_text("TPB và cổ tức")
    expect(page.locator("tbody tr")).to_have_count(5)
    years = page.get_by_role("group", name="Thời gian nắm giữ")
    expect(years.get_by_role("button", name="5 năm")).to_have_attribute("aria-pressed", "true")
    years.get_by_role("button", name="10 năm").click()
    alert = page.get_by_role("alert").filter(has_text="TPB: Giá mới có từ 19/04/2018, chưa đủ 10 năm.")
    expect(alert).to_be_visible()
    expect(alert.get_by_role("button")).to_have_count(0)
    page.get_by_label("Cổ phiếu", exact=True).select_option("FTS")
    note = page.get_by_text("FTS chốt quyền mua thêm cổ phiếu ngày 25/07/2022.")
    expect(note).to_be_visible()                                            # 5 năm: có đợt quyền mua trong kỳ
    expect(alert).to_have_count(0)
    years.get_by_role("button", name="3 năm").click()
    expect(page.locator("tbody tr")).to_have_count(3)
    expect(note).to_have_count(0)
    page.goto(f"{PATH}?ma=TPB&nam=10")
    expect(page.get_by_text("Chưa đủ 10 năm", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Thử lại")).to_have_count(0)
    page.get_by_role("link", name="Xem TPB 5 năm").click()
    expect(_card(page, "Giá trị tài sản")).to_contain_text("TPB và cổ tức")


def test_bieu_do_va_bang_doi_don_vi(page: Page) -> None:
    _open(page)
    chart = page.get_by_role("slider", name="Giá trị tài sản theo ngày")
    last = int(chart.get_attribute("aria-valuenow"))
    chart.focus()
    page.keyboard.press("ArrowLeft")
    expect(chart).to_have_attribute("aria-valuenow", str(last - 1))
    page.keyboard.press("Home")
    expect(chart).to_have_attribute("aria-valuetext", re.compile(r"tiết kiệm 100\.000\.000"))
    box = chart.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + 90)
    expect(chart).not_to_have_attribute("aria-valuenow", "0")
    page.get_by_role("group", name="Đơn vị của bảng").get_by_role("button", name="Tỷ lệ trên vốn").click()
    expect(page.locator("tbody tr").first.locator("td").nth(3)).to_have_text("5,53%")      # sổ đầu 5,525% trên vốn ban đầu
    page.get_by_text("Dữ liệu và cách tính").click()
    expect(page.get_by_text("Không phải khuyến nghị mua bán.")).to_be_visible()


def test_loi_mang_giu_so_cu_va_noi_ro(page: Page) -> None:
    _open(page)
    page.route("**/dividends-vs-deposit?years=10**", lambda r: r.abort())
    page.get_by_role("group", name="Thời gian nắm giữ").get_by_role("button", name="10 năm").click()
    alert = page.get_by_role("alert").filter(has_text="vẫn theo lựa chọn trước: VNM, 5 năm, lãi suất Big4, có tái đầu tư, có trừ thuế cổ tức.")
    expect(alert).to_be_visible()
    expect(alert).to_contain_text("Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.")
    page.unroute("**/dividends-vs-deposit?years=10**")
    alert.get_by_role("button", name="Thử lại").click()
    expect(page.locator("tbody tr")).to_have_count(10)
    expect(alert).to_have_count(0)
    page.get_by_label("Cổ phiếu", exact=True).select_option("VCB")
    expect(page.get_by_role("alert").filter(has_text="VCB vừa có đợt chia cổ tức chưa nhập")).to_be_visible()
    page.goto(f"{PATH}?ma=HPG")
    expect(page.get_by_text("Chưa có dữ liệu cổ tức của mã HPG.")).to_be_visible()
    page.get_by_role("link", name="Xem VNM").click()
    expect(_card(page, "Giá trị tài sản")).to_contain_text("VNM và cổ tức")


def test_menu_va_dien_thoai(page: Page) -> None:
    _open(page, "?ma=REE&nam=3")
    nav = page.get_by_role("navigation", name="Trang")
    nav.get_by_role("link", name="Công cụ", exact=True).hover()
    nav.get_by_role("group", name="Mục con Công cụ").get_by_role("link", name="Cổ tức hay tiết kiệm").click()
    expect(_card(page, "Giá trị tài sản")).to_contain_text("VNM và cổ tức")      # địa chỉ không ghi mã: về mặc định
    _idle(page)
    page.set_viewport_size({"width": 390, "height": 844})
    for query in ("?ma=FPT&nam=10", "?ma=REE&nam=5", "?nam=1"):                   # nam=10 theo Big4 có dấu * ở cột cuối, ngoài khung nhìn
        _open(page, query)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), query
    page.goto(f"{PATH}?nam=10&lai-suat=6")
    page.get_by_label("Vốn ban đầu (đ)").fill("100 tỷ")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for dd in page.locator("dl dd").all():                                       # số 12 chữ số không tràn khỏi thẻ
        assert dd.evaluate("e => e.scrollWidth <= e.clientWidth + 1"), dd.inner_text()
