"""Đặt lệnh ở trang Cổ phiếu (#72): nút Mua, Bán chỉ hiện khi đặt lệnh DNSE bật và đã kết nối; hộp đặt lệnh khóa mã,
không điền sẵn giá; Kiểm tra lệnh -> Xác nhận -> (OTP) -> Gửi. Test không có mật khẩu admin nên trạng thái đặt lệnh và
các route lệnh được giả ở trình duyệt (`page.route`), không gọi DNSE."""
from __future__ import annotations

import json
import re

from playwright.sync_api import Page, Route, expect

STATUS = {"enabled": True, "sandbox": True, "connected": True, "account_no": "0001", "token_expires": None}
STATUS_TOKEN = {**STATUS, "token_expires": "2026-11-20T18:00:00+07:00"}


def _check(side: str, price: float, quantity: int) -> dict:
    return {"symbol": "DEMO", "side": side, "price": price, "quantity": quantity, "value": price * quantity,
            "checks": [{"name": "lot", "label": "Lô", "status": "ok", "detail": "Bội số của 100"}],
            "blocked": False, "exchange": "HOSE", "reference": None, "ceiling": None, "floor": None,
            "loan_package": {"id": 1, "name": "Tiền mặt"}, "account_no": "0001", "sandbox": True}


def _json(route: Route, body: dict, status: int = 200) -> None:
    route.fulfill(status=status, content_type="application/json", body=json.dumps(body))



def _watch(page: Page):
    # Nút Theo dõi ở thanh trên (title "Theo dõi DEMO" / "Bỏ theo dõi DEMO"); từ #316 rổ Wyckoff Watchlist cũng có tab "Theo dõi"
    return page.get_by_role("button").and_(page.get_by_title(re.compile(r"theo dõi DEMO$", re.I)))


def test_nut_an_khi_chua_bat_dat_lenh(page: Page) -> None:
    # Tài khoản thường: từ #87 chưa gói nào có tính năng `broker` (route trả 403 `plan_required`), nên giao diện không hỏi
    # trạng thái đặt lệnh, không có dòng 403 ở console (21/12/2026)
    asked: list[str] = []
    page.on("request", lambda r: asked.append(r.url) if "/api/broker/" in r.url else None)
    page.goto("/co-phieu/DEMO")
    expect(_watch(page)).to_be_visible()
    page.wait_for_timeout(1_500)
    assert asked == []
    expect(page.get_by_role("button", name="Mua DEMO")).to_have_count(0)
    expect(page.get_by_role("button", name="Bán DEMO")).to_have_count(0)


def test_nut_an_khi_chua_ket_noi(page: Page, as_admin) -> None:
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda r: _json(r, {**STATUS, "connected": False, "account_no": None}))
    with page.expect_response("**/api/broker/dnse/trading"):
        page.goto("/co-phieu/DEMO")
    expect(_watch(page)).to_be_visible()
    expect(page.get_by_role("button", name="Mua DEMO")).to_have_count(0)


def test_ban_tu_trang_co_phieu_qua_otp(page: Page, as_admin) -> None:
    sent: list[dict] = []
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda r: _json(r, STATUS))
    page.route("**/api/broker/dnse/orders/check",
               lambda r: _json(r, _check(r.request.post_data_json["side"], r.request.post_data_json["price"],
                                         r.request.post_data_json["quantity"])))

    def place(route: Route) -> None:
        if not sent:                                  # lần đầu chưa có phiên đặt lệnh: server đòi OTP
            sent.append({})
            _json(route, {"detail": "Cần nhập OTP để đặt lệnh (phiên đặt lệnh hiệu lực 8 giờ).",
                          "code": "dnse_otp_required"}, 409)
            return
        sent.append(route.request.post_data_json)
        _json(route, {"order": None, "log": [], "status": STATUS_TOKEN})

    page.route("**/api/broker/dnse/orders", place)
    page.route("**/api/broker/dnse/trading-token", lambda r: _json(r, STATUS_TOKEN))

    page.goto("/co-phieu/DEMO")
    page.get_by_role("button", name="Bán DEMO").click()
    ticket = page.get_by_role("dialog", name="Đặt lệnh DEMO")
    expect(ticket).to_be_visible()
    expect(ticket.get_by_label("Mã", exact=True)).to_have_value("DEMO")
    expect(ticket.get_by_label("Mã", exact=True)).to_have_attribute("readonly", "")
    expect(ticket.get_by_role("button", name="Bán", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(ticket.get_by_label("Giá (nghìn đồng)")).to_have_value("")      # không điền giá từ tín hiệu
    expect(ticket.get_by_label("Khối lượng")).to_have_value("100")

    ticket.get_by_label("Giá (nghìn đồng)").fill("27,05")
    ticket.get_by_label("Khối lượng").fill("200")
    ticket.get_by_role("button", name="Kiểm tra lệnh").click()
    confirm = page.get_by_role("dialog", name="Xác nhận lệnh")
    expect(confirm).to_contain_text("Bán LO DEMO")
    expect(confirm).to_contain_text("27,05")
    confirm.get_by_role("button", name="Gửi lệnh bán").click()

    otp = page.get_by_role("dialog", name="Nhập OTP để đặt lệnh")
    expect(otp).to_be_visible()
    otp.get_by_label("Mã OTP").fill("666666")
    otp.get_by_role("button", name="Xác nhận OTP").click()
    confirm.get_by_role("button", name="Gửi lệnh bán").click()             # quay lại hộp xác nhận sau OTP

    expect(ticket.get_by_role("status")).to_contain_text("Đã gửi lệnh Bán LO DEMO 200 cổ phiếu giá 27,05")
    expect(ticket).to_contain_text("Phiên đặt lệnh đến")
    assert sent[-1] == {"symbol": "DEMO", "side": "sell", "price": 27.05, "quantity": 200, "confirm": True}
    expect(ticket.get_by_role("link", name="Sổ lệnh")).to_have_attribute("href", "/danh-muc/so-lenh")
    ticket.get_by_role("button", name="Đóng").click()
    expect(ticket).to_be_hidden()


def test_doi_ma_khong_nhan_doi_nut(page: Page, as_admin) -> None:
    """Đổi mã ở ô tìm của cột Watchlist (chuyển trang trong transition): vẫn chỉ một cặp Mua, Bán, theo mã mới."""
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda r: _json(r, STATUS))
    page.goto("/co-phieu/DEMO")
    expect(page.get_by_role("button", name="Mua DEMO")).to_be_visible()
    for code in ("ABC", "XYZ"):
        # Mã không có dữ liệu nên trang hiện bảng lỗi, hàng tiêu đề có ô mã hiện lại; lần đầu còn ở trang DEMO thì đi bằng link
        if code == "ABC":
            page.evaluate("(c) => window.next.router.push(`/co-phieu/${c}`)", code)
            page.wait_for_url(f"**/co-phieu/{code}")
            expect(page.get_by_role("button", name=f"Mua {code}")).to_be_visible()
            expect(page.get_by_role("button", name=re.compile("^Mua "))).to_have_count(1)
            continue
        ticker = page.get_by_role("textbox", name="Mã", exact=True)
        ticker.fill(code)
        ticker.press("Enter")
        page.wait_for_url(f"**/co-phieu/{code}")
        expect(page.get_by_role("button", name=f"Mua {code}")).to_be_visible()
        expect(page.get_by_role("button", name=re.compile("^Mua "))).to_have_count(1)
        expect(page.get_by_role("button", name=re.compile("^Bán "))).to_have_count(1)


def _rule(label: str, side: str, met: bool, near: bool, threshold: float, set_id: int | None, set_name: str | None) -> dict:
    return {"id": 1, "symbol": "DEMO", "kind": "loss_pct", "value": 7, "side": side, "sufficient": False, "vol_min": 0,
            "min_sessions": 1, "period": 0, "near": near, "label": label, "now": 25.0, "now_type": "price",
            "threshold": threshold, "threshold_text": None, "reference": None, "reference_date": None, "detail": None,
            "met": met, "fresh": False, "since": None, "sessions": None, "gap_pct": None, "note": None, "error": None,
            "set_id": set_id, "set_name": set_name, "key": f"{set_id}-{label}", "in_ready": met}


def _group(set_id, name, loss_ready: bool) -> dict:
    g = {"total": 1, "met": 0, "ready": False, "fresh": False, "near": False, "by_sufficient": False, "has_sufficient": False}
    return {"set_id": set_id, "name": name, "profit": g, "loss": {**g, "met": int(loss_ready), "ready": loss_ready}}


def test_form_ban_hien_trang_thai_quy_tac(page: Page, as_admin) -> None:
    """#77: chọn Bán thì form hiện quy tắc bán của mã (đạt, gần đạt, chưa đạt) theo nhóm; Mua thì không. Chỉ để xem."""
    rules = {"symbol": "DEMO", "held": True, "as_of": "2026-11-21",
             "rules": [_rule("Lỗ quá 7%", "loss", True, False, 25.1, None, None),
                       _rule("Lãi trên 15%", "profit", False, True, 31.0, 4, "Ngắn hạn")],
             "exit": {"profit": {"ready": False, "near": True}, "loss": {"ready": True, "near": False}},
             "exit_groups": [_group(None, None, True), _group(4, "Ngắn hạn", False)]}
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda r: _json(r, STATUS))
    page.route("**/api/portfolio/DEMO/rules", lambda r: _json(r, rules))
    page.goto("/co-phieu/DEMO")
    page.get_by_role("button", name="Mua DEMO").click()
    ticket = page.get_by_role("dialog", name="Đặt lệnh DEMO")
    expect(ticket.get_by_role("region", name="Quy tắc bán của DEMO")).to_have_count(0)
    ticket.get_by_role("button", name="Bán", exact=True).click()
    block = ticket.get_by_role("region", name="Quy tắc bán của DEMO")
    expect(block).to_be_visible()
    expect(block).to_contain_text("theo phiên 21/11/2026")
    expect(block).to_contain_text("Quy tắc riêng của mã")
    expect(block).to_contain_text('Bộ "Ngắn hạn"')
    expect(block).to_contain_text("Đạt chốt lỗ")
    expect(block).to_contain_text("Gần đạt")
    expect(block).to_contain_text("không phải khuyến nghị")
    expect(ticket.get_by_label("Giá (nghìn đồng)")).to_have_value("")      # không điền giá từ quy tắc
    ticket.get_by_role("button", name="Mua", exact=True).click()
    expect(block).to_have_count(0)


def test_form_ban_ma_chua_nam_giu(page: Page, as_admin) -> None:
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda r: _json(r, STATUS))
    page.route("**/api/portfolio/DEMO/rules", lambda r: _json(r, {"symbol": "DEMO", "held": False, "as_of": None, "rules": [],
                                                                  "exit": None, "exit_groups": []}))
    page.goto("/co-phieu/DEMO")
    page.get_by_role("button", name="Bán DEMO").click()
    expect(page.get_by_role("region", name="Quy tắc bán của DEMO")).to_contain_text("chưa có trong Nắm giữ")
