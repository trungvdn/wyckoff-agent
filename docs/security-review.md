# Rà soát bảo mật ứng dụng (lộ trình 1.2)

Ngày rà: 02/12/2026. Phạm vi: API FastAPI, giao diện Next.js, phụ thuộc, token người dùng. Không phải kiểm thử xâm nhập bởi bên thứ ba (mục đó làm riêng, xem [launch-roadmap.md](launch-roadmap.md)).

## Kết quả ngắn

Không còn lỗi mức cao. Hai điểm đã sửa trong đợt này, ba điểm chấp nhận có lý do.

| # | Mức | Phát hiện | Trạng thái |
|---|---|---|---|
| 1 | Trung bình | Giới hạn tần suất theo IP tin phần đầu của `X-Forwarded-For`, do người gọi tự điền, nên đổi giá trị mỗi lần là né được giới hạn đăng nhập, đăng ký, gửi email | Đã sửa |
| 2 | Thấp | `cryptography` 48.0.0 có 4 khuyến cáo (OpenSSL đóng gói kèm, X.509, PKCS7) | Đã sửa, nâng lên 50.0.0 |
| 3 | Thấp | Trang web chưa có `Strict-Transport-Security`, `Permissions-Policy` | Đã sửa trong `web/next.config.ts` |
| 4 | Thấp | Trang web chưa có `Content-Security-Policy` (API đã có `default-src 'none'`) | Chấp nhận, xem bên dưới |
| 5 | Thấp | Bộ giới hạn tần suất nằm trong RAM, mất khi khởi động lại và chỉ đúng với một tiến trình | Chấp nhận, xem bên dưới |

## Cách rà và bằng chứng

### Phân quyền theo route

[tests/test_route_security.py](../tests/test_route_security.py) dựng app thật rồi **quét mọi route `/api/*`** (không viết tay từng đường dẫn):

- Chưa đăng nhập: mọi route không nằm trong danh sách công khai phải trả 401. Danh sách công khai chốt cứng trong test; thêm route công khai mới mà quên sửa test thì test đỏ.
- Người dùng thường (đã đăng nhập, đã đồng ý điều khoản): mọi route `/api/admin/*` phải trả 403 (hoặc 422 khi thân yêu cầu sai, lúc đó handler chưa chạy).
- Người dùng thường không gửi được lệnh DNSE thật.

Route mới được tự động quét, không cần nhớ thêm test.

### Tách dữ liệu giữa người dùng (`for_user`)

Mỗi kho dữ liệu riêng (danh mục, theo dõi, đầu tư giả lập, kết nối DNSE, khóa bí mật, cài đặt) lấy người dùng từ phiên đăng nhập qua `for_user`, không nhận mã người dùng từ client. Test tách người dùng nằm trong từng file test của tính năng (ví dụ `test_watchlist.py`, `test_contest_api.py`, `test_sealed.py`). Đợt này không thêm test chéo mới ngoài phần quét route.

### Mã hóa token người dùng

Token DNSE, khóa TOTP: AES-256-GCM bằng `WYCKOFF_DATA_KEY` (`wyckoff/sealed.py`, `docs/database.md#khóa-bí-mật-của-người-dùng`). `SecretValue` không in được giá trị, không route nào trả giá trị gốc. `tests/test_sealed.py` đạt với `cryptography` 50.0.0. Khóa nằm ở Key Vault, kiểm bằng `scripts/check_prod_config.py`.

### Giới hạn tần suất

Có giới hạn cho: đăng nhập (theo IP và theo tài khoản, khóa tạm khi sai nhiều), đăng ký, xác minh, quên mật khẩu, mã mời, Google, chơi thử, gửi email, bật hai lớp, mọi route DNSE và nến realtime, bước giá. Phát hiện #1 là lỗ hổng ở cách lấy IP, không phải thiếu giới hạn.

**Cách sửa #1:** toàn bộ lưu lượng vào VM đi qua Cloudflare Tunnel rồi Next.js, không service nào mở cổng ra ngoài (`docker-compose.azure.yml`). Cloudflare luôn ghi đè `CF-Connecting-IP` bằng địa chỉ thật, nên `client_ip` ưu tiên header này; chỉ khi không có (máy phát triển) mới dùng `X-Forwarded-For`. Có test chứng minh đổi `X-Forwarded-For` không né được giới hạn. **Điều kiện:** nếu sau này mở cổng web ra Internet không qua Cloudflare, phải bỏ tin `CF-Connecting-IP`.

### Phụ thuộc

- Python: `pip-audit -r requirements-prod.txt` ngày 02/12/2026 báo 7 dòng, đều của `cryptography` 48.0.0. Mã chỉ dùng `AESGCM`, không dùng X.509 hay PKCS7 nên 3 khuyến cáo đó không chạm tới được; khuyến cáo OpenSSL đóng gói kèm thì có. Nâng lên 50.0.0 xóa hết. Chạy lại: `pip install pip-audit` rồi `pip-audit -r requirements-prod.txt`.
- Web: `npm audit --omit=dev` trong `web/` báo 0 lỗ hổng.

### Header bảo mật

- API: `X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy: default-src 'none'` (trừ `/api/docs`).
- Web: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, và (mới) `Strict-Transport-Security` 6 tháng, `Permissions-Policy` tắt camera, micro, định vị, thanh toán.

## Điểm chấp nhận

**CSP cho trang web.** Next.js sinh script nội tuyến; CSP chặt cần nonce theo từng yêu cầu và làm mất bộ nhớ đệm trang tĩnh, dễ làm hỏng cảnh three.js và Remotion. Rủi ro thấp: trang không hiển thị HTML do người dùng nhập tự do (biệt danh, lời phát biểu được hiển thị dạng chữ, lời phát biểu cần admin duyệt), cookie phiên là `HttpOnly`, `SameSite=Lax`. Xem lại khi có nội dung người dùng nhập hiển thị cho người khác ở quy mô lớn.

**Bộ giới hạn trong RAM.** VM chạy một tiến trình API nên đúng. Mất bộ đếm khi khởi động lại chỉ cho kẻ tấn công thêm một đợt thử, còn khóa tạm theo tài khoản nằm trong database. Phải chuyển sang Postgres hoặc Redis nếu chạy nhiều tiến trình.

**Test chéo người dùng chưa gom một chỗ.** Mỗi tính năng tự có test tách người dùng; chưa có test quét tự động vì cần dữ liệu riêng từng route. Việc của kiểm thử xâm nhập bên thứ ba.

## Chạy lại

```bash
pytest -q tests/test_route_security.py
pip-audit -r requirements-prod.txt
cd web && npm audit --omit=dev
```
