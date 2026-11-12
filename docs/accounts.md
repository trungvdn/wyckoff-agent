# Tài khoản người dùng

Roadmap #34, phần 1: đăng ký bằng email, xác minh email, quên mật khẩu, tách dữ liệu theo người dùng. Đăng nhập bằng Google làm ở PR sau.

## Tóm tắt

- **Admin** là tài khoản đặt trong `.env` (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`, tạo bằng `scripts/set_password.py`) như trước. Chưa đặt thì không bật đăng nhập: máy chủ chỉ chạy trên `127.0.0.1`, không có đăng ký, mọi dữ liệu thuộc người dùng `local`.
- **Người dùng khác** tự đăng ký bằng email. Mặc định cần mã mời (`WYCKOFF_SIGNUP=invite`), do admin tạo bằng `scripts/invite.py`.
- **Tách theo người dùng:** danh mục, quy tắc bán, trạng thái và nhật ký cảnh báo, bộ lọc. Gói đăng ký và đồng ý điều khoản vốn đã ghi theo tài khoản. Kết quả quét thị trường dùng chung.
- **Dữ liệu một người dùng có từ trước #34** được gán cho admin, hoặc cho `local` khi chưa bật đăng nhập.

## Luồng

| Bước | Trang | API | Ghi chú |
|---|---|---|---|
| Đăng ký | `/dang-ky` | `POST /api/auth/signup` `{email, password, invite, versions, confirm: true}` | Mật khẩu từ 10 ký tự. Ghi đồng ý điều khoản (#40) ngay lúc đăng ký. Email đã có tài khoản thì vẫn trả `{sent: true}` và gửi thư báo "đã có tài khoản", không tạo mới, không dùng mã mời |
| Xác minh | `/xac-minh-email?token=` | `POST /api/auth/verify` `{token}` | Link có hạn 24 giờ, dùng một lần. Xác minh xong thì đăng nhập luôn |
| Gửi lại link | màn hình "Kiểm tra email", trang đăng nhập | `POST /api/auth/resend` `{email}` | Luôn trả `{sent: true}`. Link mới làm link cũ hết hiệu lực |
| Đăng nhập | `/dang-nhap` | `POST /api/auth/login` `{username, password}` | `username` là email, hoặc tên của admin. Chưa xác minh mà đúng mật khẩu thì trả 403 `email_unverified` |
| Quên mật khẩu | `/quen-mat-khau` | `POST /api/auth/forgot` `{email}` | Luôn trả `{sent: true}`. Không gửi cho email không có tài khoản. Admin đổi mật khẩu bằng script, không qua email |
| Đặt lại | `/dat-lai-mat-khau?token=` | `POST /api/auth/reset/info`, `POST /api/auth/reset` | Link có hạn 1 giờ, dùng một lần. Đặt xong thì đăng xuất mọi phiên cũ của tài khoản rồi đăng nhập phiên mới |

`/api/auth/session` trả thêm `email`, `role` (`admin` hoặc `user`) và `signup` (`invite`, `open` hoặc `off`).

Token trong link chỉ lưu bản băm SHA-256 trong bảng `auth_tokens`. Trang xác minh và đặt lại xóa token khỏi thanh địa chỉ ngay khi mở.

## Bảo vệ

Giới hạn tần suất trong bộ nhớ (`wyckoff/web/ratelimit.py`), khóa theo IP lấy từ `X-Forwarded-For` mà Next.js gửi:

| Route | Giới hạn |
|---|---|
| Đăng nhập | 5 lần sai cho một email trong 60 giây (rồi khóa tạm), 30 lần mỗi IP trong 5 phút |
| Đăng ký | 5 lần mỗi IP trong 1 giờ, tính cả lần sai |
| Gửi lại link, quên mật khẩu | 10 lần mỗi IP trong 1 giờ; tối đa 3 email cho một địa chỉ trong 15 phút |
| Xác minh, đặt lại | 20 lần mỗi IP trong 15 phút |

- Không lộ email nào đã đăng ký: đăng ký, gửi lại và quên mật khẩu đều trả cùng một kết quả. Email gửi ở nền nên thời gian phản hồi như nhau. Đăng nhập sai tên hay sai mật khẩu đều băm mật khẩu và báo cùng một câu.
- Bộ đếm mất khi khởi động lại máy chủ và chỉ đúng với một tiến trình API. Giới hạn chung cho `/api/ask` và CSP vẫn thuộc #23.

## Mã mời

```bash
python scripts/invite.py                                 # 1 mã, dùng 1 lần, hạn 14 ngày
python scripts/invite.py --uses 5 --days 30 --note "nhóm thử"
python scripts/invite.py --list                          # mã mời và tài khoản
python scripts/invite.py --revoke WYK-ABCD-EFGH
```

Mã có dạng `WYK-XXXX-XXXX`, không có ký tự dễ nhầm (0, 1, I, O); nhập chữ thường hay có dấu gạch đều được. Mã chỉ bị tính một lần dùng khi tạo được tài khoản mới. Trên VPS chạy qua Docker: `docker compose run --rm api python scripts/invite.py`.

## Gửi email

| Biến | Ý nghĩa |
|---|---|
| `WYCKOFF_SMTP_HOST`, `WYCKOFF_SMTP_PORT` (mặc định 587) | Máy chủ SMTP. Để trống host thì email (kèm link) được ghi vào log của API, chỉ dùng khi phát triển |
| `WYCKOFF_SMTP_USER`, `WYCKOFF_SMTP_PASSWORD` | Tài khoản SMTP, ví dụ Gmail với mật khẩu ứng dụng, Resend, Brevo, Amazon SES |
| `WYCKOFF_SMTP_FROM` | Địa chỉ gửi (mặc định bằng `WYCKOFF_SMTP_USER`) |
| `WYCKOFF_SMTP_SECURITY` | `starttls` (mặc định, cổng 587), `ssl` (cổng 465) hoặc `none` |
| `WYCKOFF_PUBLIC_URL` | Địa chỉ giao diện dùng trong link, ví dụ `https://wyckoff.vidu.vn` |
| `WYCKOFF_SIGNUP` | `invite` (mặc định), `open` hoặc `off` |

Đọc từ biến môi trường hoặc `.env`. Gửi lỗi thì API ghi một dòng log (không có mật khẩu SMTP) và người dùng vẫn thấy thông báo chung; họ có thể bấm gửi lại.

## Dữ liệu

Bảng mới, trong phần dữ liệu `auth` (`data/auth.db` hoặc Postgres):

- `accounts`: `login` (email chữ thường, hoặc tên admin), `email`, `password_hash`, `role`, `status` (`pending`, `active`, `locked`), `verified_at`, `created`.
- `invites`, `auth_tokens`. Bảng `sessions` có thêm cột `account_id`.

Tách dữ liệu theo người dùng bằng bảng mới có `user_key` (là `login` của tài khoản): `user_holdings`, `user_rules`, `user_alert_state`, `user_alert_log` (danh mục) và `user_filters` (quét).

- Migration chép dữ liệu từ các bảng một người dùng cũ sang bảng mới, giữ id quy tắc và bộ lọc, gán cho chủ dữ liệu cũ.
- Bảng cũ giữ nguyên, không xóa, để quay lại được.
- Mọi truy vấn của store lọc theo người dùng của phiên (`PortfolioStore.for_user`, `ScanStore.for_user`). Có test chéo: người này không đọc, sửa hay xóa được dữ liệu của người kia.

## Còn lại

- Đăng nhập bằng Google (#34, PR sau).
- Mỗi người tự liên kết Telegram (#44). Hiện `scripts/send_alerts.py` chỉ gửi cảnh báo danh mục của admin.
- Phân quyền theo gói (#36), trang quản trị và khóa tài khoản bằng tay (#42).
- Tự đổi email, đổi mật khẩu khi đang đăng nhập, xóa tài khoản theo yêu cầu.
