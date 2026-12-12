"""Rà bảo mật theo route (lộ trình 1.2): quét MỌI route /api/* của app thật, không viết tay từng đường dẫn.

- Chưa đăng nhập: mọi route không công khai phải trả 401 (hoặc là route nằm trong danh sách công khai đã chốt).
- Người dùng thường: mọi route /api/admin/* phải trả 403, không route nào lọt.
Thêm route công khai mới thì phải sửa PUBLIC_EXPECTED ở đây (chủ ý, có người duyệt)."""
from __future__ import annotations

import re

import pytest
from fastapi.routing import APIRoute

from tests.test_accounts import make, new_user
from tests.test_auth import agree
from wyckoff.web.app import is_public_path

METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE")

# Route được phép gọi khi chưa đăng nhập. Mỗi dòng có lý do; ngoài danh sách này mà trả khác 401 là lỗi.
PUBLIC_EXPECTED = {
    "/api/health", "/api/status",                                    # theo dõi trạng thái
    "/api/auth/login", "/api/auth/login/mfa", "/api/auth/logout", "/api/auth/session",
    "/api/auth/signup", "/api/auth/verify", "/api/auth/resend", "/api/auth/forgot", "/api/auth/reset",
    "/api/auth/reset/info", "/api/auth/invite-request", "/api/auth/activate", "/api/auth/activate/resend",
    "/api/auth/google/start", "/api/auth/google/callback", "/api/auth/google/pending", "/api/auth/google/signup",
    "/api/auth/facebook/start", "/api/auth/facebook/callback", "/api/auth/facebook/pending", "/api/auth/facebook/signup",
    "/api/auth/facebook/deletion",
    "/api/trial/start",                                              # chơi thử (#88)
    "/api/telemetry",                                                # cấu hình SDK giám sát trình duyệt, không có dữ liệu người dùng
    "/api/legal", "/api/legal/dieu-khoan", "/api/legal/mien-tru", "/api/legal/quyen-rieng-tu",                               # văn bản pháp lý đọc công khai
    "/api/payments/webhook",                                         # cổng thanh toán gọi tới, có chữ ký
}
PUBLIC_PREFIXES = ("/api/share/",)                                   # thẻ chia sẻ có token ngẫu nhiên


def api_routes(app) -> list[tuple[str, str]]:
    """Danh sách (method, path mẫu) của mọi route /api/*."""
    out = []
    for r in app.routes:
        if isinstance(r, APIRoute) and r.path.startswith("/api/"):
            out += [(m, r.path) for m in sorted(r.methods or []) if m in METHODS]
    return sorted(set(out))


def concrete(path: str) -> str:
    """Điền tham số đường dẫn bằng giá trị giả: /api/x/{symbol}/y -> /api/x/zzz/y."""
    return re.sub(r"\{[^}]+\}", "zzz", path)


def call(c, method: str, path: str):
    kw = {} if method == "GET" else {"json": {}}
    return c.request(method, concrete(path), **kw)


@pytest.fixture
def anon(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    return c


def test_co_du_route_de_quet(anon):
    routes = api_routes(anon.app)
    assert len(routes) > 150, "quét ít route bất thường: có thể app dựng thiếu"


def test_chua_dang_nhap_moi_route_tra_401_tru_danh_sach_cong_khai(anon):
    leaked = []
    for method, path in api_routes(anon.app):
        public = path in PUBLIC_EXPECTED or path.startswith(PUBLIC_PREFIXES)
        r = call(anon, method, path)
        if public:
            assert r.status_code < 500, (method, path, r.status_code)
            continue
        if r.status_code != 401:
            leaked.append((method, path, r.status_code))
    assert not leaked, f"route không công khai mà không trả 401 khi chưa đăng nhập: {leaked}"


def test_danh_sach_cong_khai_khop_app(anon):
    """Route app coi là công khai (is_public_path) phải đúng bằng danh sách đã chốt ở đây, không hơn."""
    actual = {p for _, p in api_routes(anon.app) if is_public_path(concrete(p))}
    extra = actual - PUBLIC_EXPECTED - {p for p in actual if p.startswith(PUBLIC_PREFIXES)}
    assert not extra, f"route công khai chưa được duyệt trong test: {sorted(extra)}"


def test_nguoi_dung_thuong_khong_vao_duoc_route_admin(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    admin_routes = [(m, p) for m, p in api_routes(c.app) if p.startswith("/api/admin")]
    assert admin_routes, "không thấy route /api/admin"
    leaked = []
    for method, path in admin_routes:
        r = call(c, method, path)
        # 422: thân hoặc tham số sai nên handler chưa chạy, không lộ dữ liệu; chỉ 2xx/404/5xx mới là lỗ hổng
        if r.status_code not in (403, 422):
            leaked.append((method, path, r.status_code))
    assert not leaked, f"người dùng thường vào được route admin: {leaked}"


def test_nguoi_dung_thuong_khong_dat_lenh_that_qua_dnse(tmp_path, db_url):
    """Đặt lệnh DNSE chỉ admin (#20): người dùng thường không được gửi lệnh."""
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    routes = [(m, p) for m, p in api_routes(c.app) if p.startswith("/api/broker/dnse/orders") and m != "GET"]
    for method, path in routes:
        r = call(c, method, path)
        assert r.status_code in (403, 404, 409), (method, path, r.status_code)


def test_gioi_han_ip_khong_ne_duoc_bang_x_forwarded_for_gia(tmp_path, db_url):
    """Qua Cloudflare, IP lấy từ CF-Connecting-IP: đổi X-Forwarded-For mỗi lần không né được giới hạn đăng ký."""
    from tests.test_accounts import PW, VERSIONS
    body = {"email": "a@vidu.vn", "password": PW, "invite": "", "versions": VERSIONS, "confirm": True}
    c, _ = make(tmp_path, db_url)
    codes = []
    for i in range(7):
        r = c.post("/api/auth/signup", json=body, headers={"CF-Connecting-IP": "203.0.113.9", "X-Forwarded-For": f"10.0.0.{i}"})
        codes.append(r.status_code)
    assert 429 in codes, codes
    # IP thật khác thì không bị tính chung
    r = c.post("/api/auth/signup", json={**body, "email": "b@vidu.vn"}, headers={"CF-Connecting-IP": "203.0.113.10"})
    assert r.status_code != 429
