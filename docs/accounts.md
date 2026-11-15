# Tài khoản người dùng

Roadmap #34, phần 1: đăng ký bằng email, xác minh email, quên mật khẩu, tách dữ liệu theo người dùng. Đăng nhập bằng Google làm ở PR sau.

## Tóm tắt

- **Admin** là tài khoản đặt trong `.env` (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`, tạo bằng `scripts/set_password.py`) như trước. Chưa đặt thì không bật đăng nhập: máy chủ chỉ chạy trên `127.0.0.1`, không có đăng ký, mọi dữ liệu thuộc người dùng `local`.
- **Người dùng khác** tự đăng ký bằng email. Mặc định cần mã mời (`WYCKOFF_SIGNUP=invite`): người dùng xin mã ở trang đăng ký và admin duyệt ở trang quản trị (#59), hoặc admin tạo bằng `scripts/invite.py`. Tài khoản đăng ký bằng mã mời được gói Khách mời 7 ngày.
- **Tách theo người dùng:** danh mục, quy tắc bán, trạng thái và nhật ký cảnh báo, bộ lọc. Gói đăng ký và đồng ý điều khoản vốn đã ghi theo tài khoản. Kết quả quét thị trường dùng chung.
- **Dữ liệu một người dùng có từ trước #34** được gán cho admin, hoặc cho `local` khi chưa bật đăng nhập.

## Luồng

| Bước | Trang | API | Ghi chú |
|---|---|---|---|
| Xin mã mời | `/dang-ky` → "Xin mã mời qua email" | `POST /api/auth/invite-request` `{email, confirm: true}` | Chỉ ở chế độ `invite`. Luôn trả `{sent: true}`; ghi yêu cầu chờ admin duyệt ([Mã mời qua email](#mã-mời-qua-email)) |
| Đăng ký | `/dang-ky` | `POST /api/auth/signup` `{email, password, invite, versions, confirm: true}` | Mật khẩu từ 10 ký tự. Ghi đồng ý điều khoản (#40) ngay lúc đăng ký. Email đã có tài khoản thì vẫn trả `{sent: true}` và gửi thư báo "đã có tài khoản", không tạo mới, không dùng mã mời |
| Xác minh | `/xac-minh-email?token=` | `POST /api/auth/verify` `{token}` | Link có hạn 24 giờ, dùng một lần. Xác minh xong thì đăng nhập luôn |
| Gửi lại link | màn hình "Kiểm tra email", trang đăng nhập | `POST /api/auth/resend` `{email}` | Luôn trả `{sent: true}`. Link mới làm link cũ hết hiệu lực |
| Đăng nhập | `/dang-nhap` | `POST /api/auth/login` `{username, password}` | `username` là email, hoặc tên của admin. Chưa xác minh mà đúng mật khẩu thì trả 403 `email_unverified` |
| Quên mật khẩu | `/quen-mat-khau` | `POST /api/auth/forgot` `{email}` | Luôn trả `{sent: true}`. Không gửi cho email không có tài khoản. Admin đổi mật khẩu bằng script, không qua email |
| Đặt lại | `/dat-lai-mat-khau?token=` | `POST /api/auth/reset/info`, `POST /api/auth/reset` | Link có hạn 1 giờ, dùng một lần. Đặt xong thì đăng xuất mọi phiên cũ của tài khoản rồi đăng nhập phiên mới |

Khi đã đăng nhập, trang **Tài khoản** (`/tai-khoan`, #50) có đổi mật khẩu và đăng xuất thiết bị khác ([Trang tài khoản](#trang-tài-khoản)).

`/api/auth/session` trả thêm `email`, `role` (`admin` hoặc `user`) và `signup` (`invite`, `open` hoặc `off`).

Token trong link chỉ lưu bản băm SHA-256 trong bảng `auth_tokens`. Trang xác minh và đặt lại xóa token khỏi thanh địa chỉ ngay khi mở.

## Bảo vệ

Giới hạn tần suất trong bộ nhớ (`wyckoff/web/ratelimit.py`), khóa theo IP lấy từ `X-Forwarded-For` mà Next.js gửi:

| Route | Giới hạn |
|---|---|
| Đăng nhập | 5 lần sai cho một email trong 60 giây (rồi khóa tạm), 30 lần mỗi IP trong 5 phút |
| Đăng ký | 5 lần mỗi IP trong 1 giờ, tính cả lần sai |
| Xin mã mời | 5 lần mỗi IP trong 1 giờ; tối đa 500 yêu cầu chờ duyệt (quá thì không ghi thêm, vẫn trả như thường) |
| Gửi lại link, quên mật khẩu | 10 lần mỗi IP trong 1 giờ; tối đa 3 email cho một địa chỉ trong 15 phút |
| Xác minh, đặt lại | 20 lần mỗi IP trong 15 phút |
| Đổi mật khẩu khi đang đăng nhập | 5 lần sai mật khẩu hiện tại cho một tài khoản trong 5 phút (rồi khóa tạm) |
| Đăng xuất thiết bị khác | 10 lần mỗi tài khoản trong 1 giờ |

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

Mã tạo bằng script mặc định cũng kèm gói Khách mời (số ngày theo mục `guest` của `config/plans.yaml`); `--guest-days 0` để tắt, `--guest-days 14` để đổi số ngày. `--list` liệt kê thêm các yêu cầu mã mời.

## Mã mời qua email

Roadmap #59. Người dùng tự xin mã, admin duyệt rồi hệ thống gửi mã qua email.

1. **Xin mã.** Trang `/dang-ky` có link "Xin mã mời qua email": nhập email, gửi `POST /api/auth/invite-request`. API luôn trả `{sent: true}`, không lộ email nào đã có tài khoản hay đã bị từ chối. Email đã có tài khoản thì nhận thư "đã có tài khoản" như khi đăng ký; email khác chưa nhận gì cho tới khi admin duyệt.
2. **Duyệt.** Khối "Yêu cầu mã mời" ở trang quản trị ([admin.md](admin.md)) liệt kê yêu cầu chờ duyệt. Duyệt thì tạo mã gắn email đó, dùng 1 lần, hạn 48 giờ, và gửi email có mã kèm link `/dang-ky?invite=<mã>` (ô Mã mời điền sẵn). Từ chối thì không gửi gì. Cả hai ghi vào nhật ký quản trị.
3. **Đăng ký.** Như cũ; mã gắn email chỉ dùng được với đúng email đó (sai thì báo chung "Mã mời không đúng…").
4. **Gói Khách mời.** Xác minh email xong (hoặc mở link đặt lại mật khẩu, cũng là kích hoạt) thì cộng gói Khách mời một lần cho tài khoản, theo số ngày ghi trong mã ([subscription.md](subscription.md#gói-khách-mời)).

| Trường hợp xin lại | Kết quả |
|---|---|
| Đang chờ duyệt | Vẫn một yêu cầu, cập nhật thời điểm xin |
| Đã duyệt, mã còn hạn và chưa dùng | Không làm gì (mã đã gửi vẫn dùng được) |
| Đã duyệt, mã hết hạn hoặc đã dùng mà chưa có tài khoản | Thành yêu cầu chờ duyệt lại |
| Đã từ chối | Không làm gì; admin chưa có nút duyệt lại |

API không trả mã mời cho admin: mã chỉ đi qua email của người xin (chưa cấu hình SMTP thì ghi vào log của API như các email khác).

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

Bảng mới, trong phần dữ liệu `auth` (Postgres):

- `accounts`: `login` (email chữ thường, hoặc tên admin), `email`, `password_hash`, `role`, `status` (`pending`, `active`, `locked`), `verified_at`, `created`, `last_login` (#42).
- `invites`, `auth_tokens`. Bảng `sessions` có thêm cột `account_id`.
- #59: `invites` thêm `email` (mã chỉ dùng cho email này) và `guest_days` (mặc định 0, mã cũ không kèm gói Khách mời); `accounts` thêm `invite_code` (mã đã dùng khi đăng ký) và `guest_granted` (thời điểm đã cộng gói Khách mời, để chỉ cộng một lần); bảng mới `invite_requests` (`email`, `status` là `pending`, `approved` hoặc `rejected`, `requested`, `decided`, `actor`, `code`).

Tách dữ liệu theo người dùng bằng bảng mới có `user_key` (là `login` của tài khoản): `user_holdings`, `user_rules`, `user_alert_state`, `user_alert_log` (danh mục) và `user_filters` (quét).

- Migration chép dữ liệu từ các bảng một người dùng cũ sang bảng mới, giữ id quy tắc và bộ lọc, gán cho chủ dữ liệu cũ.
- Bảng cũ giữ nguyên, không xóa, để quay lại được.
- Mọi truy vấn của store lọc theo người dùng của phiên (`PortfolioStore.for_user`, `ScanStore.for_user`). Có test chéo: người này không đọc, sửa hay xóa được dữ liệu của người kia.

## Trang tài khoản

Roadmap #50. Giao diện ở [handoff-dashboard.md](handoff-dashboard.md#trang-tài-khoản-50).

| Thao tác | API | Ghi chú |
|---|---|---|
| Xem thông tin | `GET /api/account` | Chỉ của phiên đang dùng: email, vai trò, trạng thái, ngày xác minh, ngày tạo, số phiên còn hiệu lực và hạn phiên này, số mã Nắm giữ và Theo dõi. Không trả chuỗi băm, token hay thông tin thiết bị |
| Đổi mật khẩu | `POST /api/account/password` `{current, password}` | Cần mật khẩu hiện tại; mật khẩu mới theo quy tắc đăng ký (từ 10 ký tự). Phiên gắn với mật khẩu (`Auth._cred`) nên mọi phiên cũ hết hiệu lực; thiết bị đang dùng nhận phiên mới. Admin trong `.env` trả 403 `admin_env_password`: đổi bằng `scripts/set_password.py` |
| Đăng xuất thiết bị khác | `POST /api/account/logout-others` `{confirm: true}` | Xóa mọi phiên khác của tài khoản, giữ phiên đang dùng; trả `{closed, sessions}` |

Bộ đếm phiên đọc bảng `sessions` (cột `account_id`, có từ migration 3), không thêm cột hay bảng mới.

## Còn lại

- Đăng nhập bằng Google (#34, PR sau).
- Khóa, mở khóa tài khoản bằng tay ở trang quản trị ([admin.md](admin.md)); phân quyền theo gói ở [subscription.md](subscription.md#phân-quyền).
- Tự đổi email, xóa tài khoản theo yêu cầu (đổi mật khẩu khi đang đăng nhập đã có ở #50).
