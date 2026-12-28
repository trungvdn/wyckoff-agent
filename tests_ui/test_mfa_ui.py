"""Xác thực hai lớp (#78): bật ở trang Tài khoản, xem mã khôi phục, đăng nhập bước hai, tắt (có hộp thoại xác nhận lại).

Dùng tài khoản không gói. Bật hai lớp đăng xuất các phiên khác, nên bật bằng chính phiên của `free_state` (phiên này được
giữ) và tắt lại ở cuối để các test khác không bị ảnh hưởng."""
from __future__ import annotations

import time

from playwright.sync_api import Page, expect

from wyckoff.mfa import totp


def _turn_off(page: Page, recovery: str) -> None:
    page.goto("/tai-khoan/bao-mat")
    off = page.get_by_role("button", name="Tắt xác thực hai lớp")
    if not off.is_visible():
        return
    off.click()
    page.get_by_role("button", name="Tắt", exact=True).click()
    dialog = page.get_by_role("dialog", name="Xác nhận lại")
    try:
        dialog.wait_for(timeout=3_000)
    except Exception:
        pass
    if dialog.is_visible():
        dialog.get_by_label("Mã xác thực").fill(recovery)
        dialog.get_by_role("button", name="Xác nhận").click()
    expect(page.get_by_role("button", name="Bật xác thực hai lớp")).to_be_visible()


def _reauth(page: Page, password: str) -> None:
    """Xác nhận lại phiên đang dùng. `free_state` đăng nhập một lần ở đầu lượt chạy, tới test này có thể đã quá 10 phút
    (`REAUTH_SECONDS`) và bấm Bật sẽ hiện hộp Xác nhận lại. Không đăng nhập phiên mới: bật hai lớp sẽ đăng xuất phiên chung."""
    status = page.evaluate("""password => fetch('/api/auth/reauth', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({password})}).then(r => r.status)""", password)
    assert status == 200


def test_bat_dang_nhap_hai_buoc_roi_tat(free_page: Page, anon_page: Page, accounts) -> None:
    page = free_page
    page.goto("/tai-khoan/bao-mat")
    _reauth(page, accounts["free"]["password"])
    page.get_by_role("button", name="Bật xác thực hai lớp").click()
    secret = page.locator("code[aria-labelledby=mfa-secret-label]").inner_text().replace(" ", "")
    assert len(secret) >= 16
    page.get_by_label("Mã 6 số").fill(totp(secret, time.time()))
    page.get_by_role("button", name="Bật xác thực hai lớp").click()

    codes_list = page.get_by_role("list", name="Mã khôi phục")
    expect(codes_list.get_by_role("listitem")).to_have_count(10)
    codes = codes_list.get_by_role("listitem").all_inner_texts()
    done = page.get_by_role("button", name="Xong")
    expect(done).to_be_disabled()
    page.get_by_label("Tôi đã lưu các mã này ở nơi an toàn").check()
    done.click()
    try:
        expect(page.get_by_text("còn 10 mã khôi phục", exact=False)).to_be_visible()

        # Thiết bị khác: mật khẩu rồi mã của bước sau (mã của bước vừa dùng để bật bị chặn dùng lại)
        other = anon_page
        other.goto("/dang-nhap")
        other.get_by_label("Email", exact=True).fill(accounts["free"]["email"])
        other.get_by_label("Mật khẩu", exact=True).fill(accounts["free"]["password"])
        other.get_by_role("button", name="Đăng nhập").click()
        expect(other.get_by_role("heading", name="Xác thực hai lớp")).to_be_visible()
        other.get_by_label("Mã xác thực").fill(totp(secret, time.time() + 30))
        other.get_by_role("button", name="Xác nhận").click()
        other.wait_for_url(lambda u: "/dang-nhap" not in u)
    finally:
        _turn_off(page, codes[0])


def test_trang_thai_dat_lenh_khong_day_sang_bat_hai_lop(free_page: Page, as_admin) -> None:
    """Máy chủ bắt buộc hai lớp (mặc định) trả 403 `mfa_setup_required` cho mọi `/api/broker/*` của tài khoản chưa bật.
    Trang cổ phiếu và Danh mục chỉ hỏi trạng thái đặt lệnh DNSE để ẩn hoặc hiện nút, nên không được đẩy người dùng sang
    trang Tài khoản (máy chủ test tắt bắt buộc, nên giả câu trả lời 403)."""
    page = free_page

    # Bắt buộc hai lớp chỉ áp cho admin, và giao diện chỉ hỏi trạng thái đặt lệnh khi phiên không phải `role` user
    as_admin(page)
    page.route("**/api/broker/dnse/trading", lambda route: route.fulfill(
        status=403, content_type="application/json",
        body='{"detail": "Cần bật xác thực hai lớp ở trang Tài khoản trước.", "code": "mfa_setup_required"}'))
    for path in ("/danh-muc/theo-doi", "/co-phieu/DEMO"):
        with page.expect_request("**/api/broker/dnse/trading"):
            page.goto(path)
        page.wait_for_timeout(1_500)
        assert path in page.url and "/tai-khoan" not in page.url, page.url
