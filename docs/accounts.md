# Tài khoản người dùng

Roadmap #34, phần 1: đăng ký bằng email, xác minh email, quên mật khẩu, tách dữ liệu theo người dùng. Đăng nhập bằng Google làm ở PR sau.

## Tóm tắt

- **Admin** là tài khoản đặt trong `.env` (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`, tạo bằng `scripts/set_password.py`) như trước. Chưa đặt thì không bật đăng nhập: máy chủ chỉ chạy trên `127.0.0.1`, không có đăng ký, mọi dữ liệu thuộc người dùng `local`.
- **Người dùng khác** tự đăng ký bằng email hoặc Google. Mặc định ở chế độ mã mời (`WYCKOFF_SIGNUP=invite`): từ #98, đăng ký xong mã mời tự gửi tới email, nhập đúng ở `/kich-hoat` là xác minh email và vào được hệ thống, tối đa `WYCKOFF_INVITE_CAP` (100) tài khoản ([Kích hoạt bằng mã mời](#kích-hoạt-bằng-mã-mời)). Tài khoản kích hoạt bằng mã mời được gói Khách mời 7 ngày và xem được dữ liệu realtime.
- **Tách theo người dùng:** danh mục, quy tắc bán, trạng thái và nhật ký cảnh báo, bộ lọc. Gói đăng ký và đồng ý điều khoản vốn đã ghi theo tài khoản. Kết quả quét thị trường dùng chung.
- **Chơi thử không cần đăng ký** (#88, `WYCKOFF_TRIAL=1`): nhập tên ở `/bat-dau` để dùng Đầu tư giả lập tới 23:59 hôm đó. Từ #98 đăng ký từ phiên chơi thử cũng qua bước mã mời; kích hoạt xong thì nhận lệnh đã đặt ([trial.md](trial.md)).
- **Dữ liệu một người dùng có từ trước #34** được gán cho admin, hoặc cho `local` khi chưa bật đăng nhập.

## Luồng

| Bước | Trang | API | Ghi chú |
|---|---|---|---|
| Đăng ký | `/dang-ky` | `POST /api/auth/signup` `{email, password, versions, confirm: true}` | Từ #98 không nhập mã mời. Mật khẩu từ 10 ký tự. Ghi đồng ý điều khoản (#40) ngay lúc đăng ký. Email đã có tài khoản thì vẫn trả `{sent: true}` và gửi thư báo "đã có tài khoản", không tạo mới, không dùng mã mời |
| Xác minh | `/xac-minh-email?token=` | `POST /api/auth/verify` `{token}` | Chỉ chế độ `open`, đăng ký bằng Facebook không kèm email và tài khoản `pending` cũ (từ 26/12/2026 chế độ `invite` không gửi link). Link có hạn 24 giờ, dùng một lần. Chế độ `open`: đăng nhập luôn; `invite`: gửi mã mời, sang `/kich-hoat` |
| Kích hoạt | `/kich-hoat` | `POST /api/auth/activate` `{code}` | #98: bước ngay sau Đăng ký ở chế độ `invite`; nhập mã tự gửi tới email, đúng là xác minh email luôn ([Kích hoạt bằng mã mời](#kích-hoạt-bằng-mã-mời)) |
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
python scripts/invite.py --count 20 --dry-run            # #98: in kế hoạch tạo 20 mã, không ghi
python scripts/invite.py --count 20 --note "nhóm thử"    # 20 mã, mỗi dòng một mã, mỗi mã dùng 1 lần
python scripts/invite.py --list                          # mã mời và tài khoản
python scripts/invite.py --revoke WYK-ABCD-EFGH
```

Mã có dạng `WYK-XXXX-XXXX`, không có ký tự dễ nhầm (0, 1, I, O); nhập chữ thường hay có dấu gạch đều được. Mã chỉ bị tính một lần dùng khi tạo được tài khoản mới. Trên VPS chạy qua Docker: `docker compose run --rm api python scripts/invite.py`.

Từ #98 người dùng dán mã ở `/kich-hoat` sau khi xác minh email; mỗi lần kích hoạt vẫn tính vào `WYCKOFF_INVITE_CAP` dù có mã (`--list` in số đã kích hoạt `x/100`). Mã tạo bằng script mặc định cũng kèm gói Khách mời (số ngày theo mục `guest` của `config/plans.yaml`); `--guest-days 0` để tắt, `--guest-days 14` để đổi số ngày. `--list` liệt kê thêm các yêu cầu mã mời.

## Mã mời qua email

Roadmap #59. Người dùng tự xin mã, admin duyệt rồi hệ thống gửi mã qua email. **Từ #98 thay bằng mã tự gửi ngay
khi đăng ký** ([Kích hoạt bằng mã mời](#kích-hoạt-bằng-mã-mời)); trang đăng ký không còn nút xin mã, mã đã duyệt dán ở
`/kich-hoat`.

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
| `WYCKOFF_PUBLIC_URL` | Địa chỉ giao diện dùng trong link, ví dụ `https://wyckoff.vidu.vn`; service `web` cũng đọc để làm link tuyệt đối cho ảnh xem trước thẻ chia sẻ giải đấu (#86) |
| `WYCKOFF_SIGNUP` | `invite` (mặc định), `open` hoặc `off` |

Đọc từ biến môi trường hoặc `.env`. Gửi lỗi thì API ghi một dòng log (không có mật khẩu SMTP) và người dùng vẫn thấy thông báo chung; họ có thể bấm gửi lại.

### Vào Hộp thư đến thay vì Spam

Đã cấu hình và gửi thử được ngày 26/12/2026: gửi qua **Resend** bằng tên miền `paper2pro.com`, DNS ở Cloudflare. Gmail xét thư theo
tên miền ở dòng From nên SPF, DKIM, DMARC là phần quyết định, nội dung thư chỉ là phần phụ. Gói Resend miễn phí cho 3.000 email mỗi
tháng, **tối đa 100 email mỗi ngày**, tính chung mã mời, đặt lại mật khẩu và email cảnh báo.

**1. Tên miền ở Resend.** Domains > Add Domain, nhập `paper2pro.com`, tắt Open tracking và Click tracking (link bị viết lại dễ bị nghi là
spam). Bấm **Sign in to Cloudflare** để Resend tự thêm bản ghi, hoặc chép tay các bản ghi Resend hiện ra, rồi bấm Verify (thường vài
phút, tối đa 72 giờ). Bản ghi đang có:

| Tên | Loại | Việc |
|---|---|---|
| `send` | CNAME sang máy chủ của Resend (có dự án được cấp MX và TXT riêng thay cho CNAME); chế độ **DNS only** | SPF và nhận thư trả lại |
| `resend._domainkey` | TXT `p=...` | DKIM |
| `_dmarc` | TXT `v=DMARC1; p=none; rua=mailto:<email nhận báo cáo>;` | DMARC, tự thêm tay |

Email nhận báo cáo DMARC là hộp thư bất kỳ có thật, không cần thuộc tên miền, nhưng ai tra DNS cũng thấy. Bỏ phần `rua` thì vẫn hợp lệ,
chỉ là không có báo cáo.

```powershell
Resolve-DnsName send.paper2pro.com -Type TXT -Server 1.1.1.1
Resolve-DnsName resend._domainkey.paper2pro.com -Type TXT -Server 1.1.1.1
Resolve-DnsName _dmarc.paper2pro.com -Type TXT -Server 1.1.1.1
```

**2. API key.** Resend, API Keys > Create API Key, rồi đặt vào khóa `wyckoff-smtp-password` của Key Vault
([deploy.md](deploy.md#đổi-giá-trị-một-khóa)), không ghi vào `.env`.

**3. SMTP trên VM** (sau khi Resend báo Verified), trong `/opt/wyckoff-agent/.env`. User là đúng chữ `resend`; địa chỉ From phải thuộc tên
miền đã xác minh:

```
WYCKOFF_SMTP_HOST=smtp.resend.com
WYCKOFF_SMTP_PORT=587
WYCKOFF_SMTP_SECURITY=starttls
WYCKOFF_SMTP_USER=resend
WYCKOFF_SMTP_FROM=no-reply@paper2pro.com
```

```bash
sudo systemctl restart wyckoff-secrets
docker compose -f docker-compose.azure.yml up -d --force-recreate api   # đổi .env thì restart không đủ
```

**4. Gửi thử.** Mở `/quen-mat-khau`, nhập một Gmail đã có tài khoản, mở thư, chọn Hiện thư gốc (Show original): SPF, DKIM, DMARC đều phải
`PASS`.

| Hiện tượng | Cách xử lý |
|---|---|
| Không có thư | Trang Emails của Resend, và `docker compose -f docker-compose.azure.yml logs --since 15m api \| grep -i email` |
| Log báo `SMTPAuthenticationError` | API key sai, hoặc user không phải `resend` |
| Log báo `SMTPDataError`, `SMTPSenderRefused` | Tên miền chưa Verified, sai địa chỉ From, hoặc hết 100 email trong ngày |
| SPF, DKIM không `PASS` | So lại bản ghi ở Cloudflare với Resend |

**5. Giữ uy tín tên miền.** Những thư đầu vẫn có thể vào Spam dù cả ba đều đạt; không ai bảo đảm được 100%. Sau 2 đến 4 tuần báo cáo
DMARC đều đạt thì nâng `p=none` lên `p=quarantine`. Giữ tỷ lệ bị báo spam dưới 0,1% (theo dõi bằng Google Postmaster Tools). Không gửi thư
quảng cáo cùng địa chỉ với mã mời.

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

Bố cục (28/12/2026): khung Cài đặt (`web/components/settings/SettingsShell.tsx`) dùng chung cho `/tai-khoan/*` và
`/goi-dang-ky`, thay thanh menu và chân trang của ứng dụng (`isSettingsPage` ở `web/lib/market.ts`). Cột menu trái có Quay lại
ứng dụng (về trang vừa xem, `web/lib/settingsReturn.ts`), nhóm Cài đặt (Tài khoản `/tai-khoan`, Bảo mật `/tai-khoan/bao-mat`,
Thông báo, Giao diện `/tai-khoan/cai-dat`), nhóm Dịch vụ (Kết nối DNSE, Gói dịch vụ khi được mở), dòng tên và gói ở cuối mở
popup hồ sơ. Cột menu cố định ở mép trái, rộng 252px (210px khi màn dưới 901px); nội dung một cột tối đa 754px căn giữa phần còn
lại. Dưới 768px menu là ngăn kéo mở bằng nút ☰, popup hồ sơ mở từ ảnh tròn ở góc phải. Bộ màu xám trung tính riêng ở
`[data-frame="settings"]` trong `web/app/globals.css`.

Popup hồ sơ (`web/components/account/AccountMenu.tsx`) dùng chung cho thanh trên cùng của ứng dụng và khung Cài đặt: email, vai
trò, gói và ngày hết hạn (khi đã mở bán hoặc là admin), ví Hạt Mầm và Giọt Sương, Tài khoản, Gói dịch vụ và hóa đơn, Thông báo,
Cài đặt, Quản trị (chỉ admin), Đăng xuất. Là popover của trình duyệt nên Esc hoặc bấm ra ngoài thì đóng; màu theo bộ xám của khung
Cài đặt qua `data-set-scope`.

Xác thực hai lớp, mật khẩu, Google, phiên và điều khoản đã đồng ý nằm ở `/tai-khoan/bao-mat`;
`/tai-khoan?hai-lop=1` và `/tai-khoan?google=...` (FastAPI chuyển về sau liên kết Google) tự chuyển sang trang đó. Tên thiết bị
ở Phiên đăng nhập đọc từ trình duyệt (`web/lib/device.ts`), không gửi đi.

### Hồ sơ hiển thị

Tên hiển thị và ảnh đại diện, lưu ở bảng `user_settings` (migration 4 của `wyckoff/user_settings.py`); thanh trên cùng đọc
qua `profile` của `/api/auth/session` và đổi ngay khi lưu (sự kiện `PROFILE_CHANGED_EVENT`, `web/lib/profile.ts`).

| Thao tác | API | Ghi chú |
|---|---|---|
| Xem | `GET /api/account/profile` | `display_name`, `avatar` (`kind`: `initials`, `preset`, `image`; `preset`; `url`), `presets`, `name_max` |
| Đổi tên | `PUT /api/account/profile` `{display_name}` | Gộp khoảng trắng, bỏ ký tự điều khiển, tối đa 40 ký tự; rỗng là về tên đăng nhập |
| Đổi ảnh | `PUT /api/account/avatar` `{preset}` hoặc `{image}` | `preset`: một trong 8 huy hiệu khiên của giải nhóm (`AVATAR_PRESETS`, `web/lib/crests.ts`); bộ cũ (`AVATAR_PRESETS_OLD`) không chọn mới được, ai đang dùng vẫn giữ, `null` là chữ viết tắt. `image`: base64 của ảnh đã cắt vuông, thu nhỏ 160px ở trình duyệt; chỉ PNG, JPEG, WebP nhận theo chữ ký file, tối đa 96 KB; 30 lần mỗi giờ |
| Ảnh tải lên | `GET /api/account/avatar?v=` | Chỉ ảnh của chính tài khoản; `v` đổi mỗi lần đổi ảnh nên lưu đệm lâu được |

Hồ sơ là dữ liệu riêng như cài đặt khác: không gửi cho LLM, không hiện cho người khác (giải đấu dùng biệt danh riêng của #86).

## Xác thực hai lớp

Roadmap #78. Mã 6 số theo TOTP (RFC 6238, 30 giây, HMAC-SHA1) từ ứng dụng xác thực như Google Authenticator hay
Microsoft Authenticator, kèm 10 mã khôi phục. Code ở `wyckoff/mfa.py` (tính mã, QR bằng `segno`) và `wyckoff/web/auth.py`
(lưu trạng thái); test ở `tests/test_mfa.py` và `tests_ui/test_mfa_ui.py`.

**Đăng nhập hai bước.** Tài khoản đã bật mà nhập đúng mật khẩu thì `POST /api/auth/login` trả `{mfa_required: true}`,
chưa tạo phiên. Máy chủ đặt cookie `wyckoff_mfa` (chỉ gửi kèm `/api/auth/*`, có hạn 5 phút, dùng một lần; bản băm nằm
trong `auth_tokens` với `kind = 'mfa'`). `POST /api/auth/login/mfa {code}` nhận mã 6 số hoặc một mã khôi phục rồi tạo
phiên. Link đặt lại mật khẩu qua email không thay được bước này: đặt xong trả `{mfa_login: true}` và người dùng đăng
nhập lại kèm mã.

**Cài đặt** (trang Tài khoản, thẻ Bảo mật):

| Thao tác | API | Ghi chú |
|---|---|---|
| Trạng thái | `GET /api/account/mfa` | `{available, enabled, enabled_at, recovery_left, required, enforced}`. `required`: tài khoản không được tắt (admin hoặc đang kết nối DNSE, khi máy chủ bắt buộc) |
| Tạo khóa | `POST /api/account/mfa/setup` `{confirm: true}` | Trả `{secret, uri, qr_svg}`. Đây là lần duy nhất khóa rời máy chủ; khóa lưu tạm (`totp_pending`) tới khi xác nhận. Cần xác nhận lại |
| Bật | `POST /api/account/mfa/enable` `{code}` | Mã đúng thì bật, trả `recovery_codes` đúng một lần, đăng xuất mọi thiết bị khác. Sai trả 400 `mfa_code_invalid` |
| Tạo lại mã khôi phục | `POST /api/account/mfa/recovery` `{confirm: true}` | 10 mã mới, mã cũ hết hiệu lực. Cần xác nhận lại |
| Tắt | `POST /api/account/mfa/disable` `{confirm: true}` | Cần xác nhận lại. 409 `mfa_required` với tài khoản bắt buộc |

**Xác nhận lại** (`POST /api/auth/reauth`): đã bật hai lớp thì gửi `{code}`, chưa bật thì `{password}`. Có hiệu lực
10 phút; vừa đăng nhập cũng tính. Hết hạn thì route nhạy cảm trả 403 `reauth_required` để giao diện hỏi lại. Áp dụng
cho: kết nối và ngắt DNSE, lấy trading token (#20), tạo khóa, tạo lại mã khôi phục, tắt hai lớp, đổi mật khẩu khi đã
bật hai lớp (chưa bật thì mật khẩu hiện tại trong thân yêu cầu là đủ). Đặt, sửa, hủy lệnh không hỏi lại vì đã cần
trading token lấy bằng OTP của DNSE. Chưa có route đổi email.

**Bắt buộc** mặc định bật. `WYCKOFF_MFA_ENFORCE=0` chỉ dùng cho test (`tests/`, `tests_ui/`); máy chủ thật không
đặt biến này. Lần đầu chạy bản có #78 (máy cá nhân và VM), admin đăng nhập xong được chuyển thẳng tới thẻ Bảo mật để
bật hai lớp trước khi dùng trang khác.

- Admin chưa bật hai lớp: mọi `/api/*` trả 403 `mfa_setup_required`, trừ đăng nhập, đăng xuất, điều khoản, `/api/account`,
  `/api/account/settings`, các route cài hai lớp và `/api/auth/reauth`.
- Mọi tài khoản: `/api/broker/*` (kết nối, đồng bộ, đặt lệnh DNSE) trả 403 `mfa_setup_required` tới khi bật. Dữ liệu
  Nắm giữ không bị đụng.
- Nến realtime (#70) cần phiên đã qua bước hai.
- Người dùng khác: tùy chọn.

**Bảo vệ.**

- Khóa TOTP mã hóa AES-GCM bằng `WYCKOFF_DATA_KEY` (`SecretStore`, kind `totp`). Chưa đặt khóa dữ liệu thì tạo khóa
  trả 503 `data_key_missing`.
- Mỗi bước 30 giây chỉ dùng được một lần (`accounts.mfa_last_step`, cập nhật bằng một câu lệnh nên hai yêu cầu cùng
  mã chỉ một yêu cầu qua). Nhận lệch một bước mỗi phía.
- Mã khôi phục chỉ lưu SHA-256, mỗi mã dùng một lần, không phân biệt hoa thường và dấu gạch.
- Sai 5 lần trong 5 phút (bước hai, xác nhận lại, bật) thì khóa tạm theo tài khoản; bước hai còn giới hạn 30 lần mỗi IP
  trong 5 phút.
- Phiên tạo trước khi bật hai lớp không còn hiệu lực (`sessions.mfa_at` trống).

**Giao diện.**

- Đăng nhập (`/dang-nhap`): đúng mật khẩu mà tài khoản đã bật thì sang bước "Xác thực hai lớp": ô Mã xác thực, link
  "Dùng mã khôi phục" và "Đăng nhập lại". Bước hai hết hạn (5 phút) thì về lại ô mật khẩu kèm lời báo.
- Trang Tài khoản, thẻ Bảo mật (`MfaPanel`): trạng thái và số mã khôi phục còn lại; nút "Bật xác thực hai lớp" mở mã QR
  (nền trắng, quét được ở giao diện tối), khóa nhập tay và ô Mã 6 số. Bật xong hiện 10 mã khôi phục đúng một lần, có
  "Tải về (.txt)", "Sao chép"; phải đánh dấu "Tôi đã lưu các mã này ở nơi an toàn" mới bấm được Xong. Đã bật thì có
  "Tạo mã khôi phục mới" và "Tắt xác thực hai lớp" (bấm xác nhận; không hiện với tài khoản bắt buộc).
- Hộp thoại "Xác nhận lại" (`ReauthDialog`, gắn ở `app/layout.tsx`): API trả 403 `reauth_required` thì `lib/api.ts`
  mở hộp thoại, nhập mã (hoặc mật khẩu khi chưa bật), đúng thì gửi lại yêu cầu cũ đúng một lần; Hủy thì báo lỗi như cũ.
- Bị chặn vì chưa bật: `proxy.ts` chuyển admin tới `/tai-khoan?hai-lop=1#bao-mat` (theo `mfa_setup_required` trong
  `/api/auth/session`); `/api/broker/*` trả 403 `mfa_setup_required` thì `lib/api.ts` chuyển tới cùng trang. Ở đó thẻ
  Bảo mật có lời nhắc lý do. Ngoại lệ: lời hỏi trạng thái đặt lệnh để ẩn, hiện tab Sổ lệnh và nút Mua, Bán ở trang cổ
  phiếu, Danh mục (`probeDnseTrading`, `lib/dnseTrading.ts`) không chuyển trang, bị chặn thì coi như chưa bật đặt lệnh
  (trước 29/11/2026 người dùng chưa bật hai lớp bị đẩy khỏi các trang này).

**Mất điện thoại và mất cả mã khôi phục.** Chỉ người quản trị máy chủ đặt lại được, sau khi xác minh chủ tài khoản qua
kênh khác:

```bash
python scripts/reset_mfa.py                        # tài khoản đã bật hai lớp
python scripts/reset_mfa.py lan@vidu.vn --dry-run
python scripts/reset_mfa.py lan@vidu.vn            # tắt hai lớp, xóa khóa và mã khôi phục, đăng xuất mọi phiên
```

Trên VM: `docker compose -f docker-compose.azure.yml exec api python scripts/reset_mfa.py <login>`.

**Dữ liệu** (migration 10–14 của phần `auth`): `accounts.mfa_enabled_at`, `accounts.mfa_last_step`, `sessions.mfa_at`,
`sessions.reauth_at`, bảng `auth_recovery_codes` (`account_id`, `code_hash`, `created`, `used_at`).

## Kích hoạt bằng mã mời

Roadmap #98, làm ngày 01/12/2026. DNSE cho phép hiển thị dữ liệu realtime bảng giá cho một nhóm người (#48), nên ở chế
độ `WYCKOFF_SIGNUP=invite` mọi tài khoản mới phải kích hoạt bằng mã mời trước khi vào hệ thống. Mã **tự gửi** tới email
đã xác minh, không cần admin duyệt. Tài khoản đã kích hoạt thuộc nhóm thử nghiệm: xem được nến realtime và Bước giá
([broker-dnse.md](broker-dnse.md#nến-realtime-70)).

**Luồng:**

1. Người dùng bấm Đăng ký ngay (email, mật khẩu), đăng ký bằng Google, hoặc mở link đặt lại mật khẩu. Tài khoản ở trạng
   thái `awaiting_invite`, chưa có phiên đăng nhập. Đăng ký bằng email (từ 26/12/2026) không còn link xác minh riêng:
   `verified_at` để trống cho tới khi nhập đúng mã gửi tới chính email đó.
2. Hệ thống tạo mã gắn email đó (dùng 1 lần, hạn 24 giờ, kèm gói Khách mời) và gửi email; đặt cookie `wyckoff_activate`
   (HttpOnly, 24 giờ, chỉ gửi kèm `/api/auth/activate*`, token loại `activate` trong `auth_tokens`, chỉ lưu bản băm).
   Giao diện chuyển tới `/kich-hoat`.
3. Ở `/kich-hoat` người dùng dán mã. Tài khoản tạo thẳng từ Google chưa đồng ý điều khoản thì đánh dấu đồng ý ngay trên
   trang này (`consent` của `GET`, gửi `versions` cùng mã; thiếu thì 409 `consent_required`). Đúng thì tài khoản
   `active`, ghi `accounts.activated_at`, cộng gói Khách mời, nhận dữ liệu chơi thử (#88) nếu có, đăng nhập luôn và
   chuyển tới Đầu tư giả lập `/dau-tu-gia-lap/bang-gia?huong-dan=1`: hộp Hướng dẫn sử dụng tự mở (dù trình duyệt đã ghi đã xem),
   tham số bị bỏ khỏi URL ngay để tải lại không mở lại.
4. Đăng nhập lần sau (Google hoặc mật khẩu) khi chưa nhập mã: gửi mã mới (mã cũ chưa dùng bị thu hồi), về `/kich-hoat`.

**Email chưa được chứng minh** (đăng ký bằng email, Facebook): chỉ nhận mã gắn đúng email đó; mã `scripts/invite.py` không gắn
email chỉ dùng được với tài khoản đã xác minh (Google, link đặt lại mật khẩu). Đăng ký lại một email chưa ai chứng minh thì
mật khẩu mới thay mật khẩu cũ, gỡ liên kết Facebook, phiên, link và cookie kích hoạt của lần trước (`Auth.signup`,
`Account.unproven`), nên người đăng ký trước bằng email của người khác không giữ được đường vào.

**Không lộ email đã có tài khoản:** đăng ký bằng email đã có tài khoản cũng sang `/kich-hoat` với cookie `activate_decoy`; mọi
route trả lời như email mới, không mã nào đúng, còn thư gửi đi là "đã có tài khoản" kèm link đăng nhập
(`test_email_da_co_tai_khoan_tra_ket_qua_giong_nhau`). Ô mã mời ở trang đăng ký và nút "Xin mã mời qua
email" đã bỏ; route xin mã và duyệt của #59 vẫn chạy cho yêu cầu cũ.

**Giới hạn:** `WYCKOFF_INVITE_CAP` (mặc định 100, `0` là không giới hạn) là số tài khoản đã kích hoạt, không tính admin,
tính cả tài khoản bị khóa. Đủ chỗ thì không tạo mã, `/kich-hoat` báo "Số lượng đăng ký đã đạt giới hạn do quy định về
phạm vi sử dụng dữ liệu…" và ghi email vào `invite_requests` với trạng thái `waitlist` (thẻ Yêu cầu mã mời ở trang quản
trị hiện "Chờ chỗ" và số đã kích hoạt `x/100`). Lúc nhập mã còn kiểm tra lại giới hạn trong cùng giao dịch có khóa bảng,
nên mã đã gửi trước không làm vượt giới hạn. Nâng giới hạn: đổi `WYCKOFF_INVITE_CAP` rồi khởi động lại API; người chờ
đăng nhập lại là nhận mã.

**Tài khoản có từ trước #98:** migration bước 17 của phần `auth` ghi `activated_at` cho mọi người dùng đang hoạt động
hoặc bị khóa (giữ quyền, tính vào giới hạn). Mở khóa tài khoản chưa kích hoạt thì về `awaiting_invite`, không vượt được
bước mã.

| Route | Việc | Giới hạn |
|---|---|---|
| `GET /api/auth/activate` | Email che bớt (`l***@vidu.vn`), `full`, `hours`, `consent` (cần đồng ý điều khoản ở trang này); không có cookie thì 401 `activation_expired` | 30 lần mỗi IP trong 15 phút |
| `POST /api/auth/activate` `{code, versions?, share?}` | Kích hoạt; sai mã 400 `invite_invalid`, hết chỗ 409 `invite_cap_full`, chưa đồng ý điều khoản 409 `consent_required` | 5 lần sai cho một tài khoản trong 15 phút, 30 lần mỗi IP |
| `POST /api/auth/activate/resend` `{confirm: true}` | Gửi mã mới; `{sent, full}` | 1 email mỗi phút, 5 email mỗi giờ cho một tài khoản; 10 lần mỗi IP trong 1 giờ |

Đăng ký trả `{sent, activation_required: true, full}`. Đăng nhập, xác minh, đặt lại mật khẩu, đăng ký bằng Google trả `{activation_required: true, full, authenticated: false}`
khi còn bước mã mời.

**Email:** mọi email tài khoản (mã mời, xác minh, đặt lại mật khẩu, đã có tài khoản) gửi hai phần chữ thường và HTML
theo mẫu ở `wyckoff/email_templates.py`: đầu thư Paper2Pro, mã trong ô lớn, nút bấm kèm link chép được, hạn dùng, chân thư
"email tự động", link điều khoản và quyền riêng tư; CSS inline, không ảnh ngoài, mọi chữ đưa vào đều escape. Tiêu đề email
mã mời có sẵn mã (`WYK-XXXX-XXXX là mã mời kích hoạt tài khoản Paper2Pro`); thư này không có nút, chỉ có mã và địa chỉ đăng nhập.

## Báo admin khi có người dùng mới

Đặt `WYCKOFF_SIGNUP_WEBHOOK_URL` thì admin nhận một tin Telegram mỗi khi có người dùng mới **đã xác minh email**. Bỏ trống thì không gửi. Mã ở `wyckoff/signup_notice.py`, `announce_signup` trong `wyckoff/web/app.py`.

```
[Paper2Pro] Người dùng mới đăng ký
Email: lan@vidu.vn
Thời gian đăng ký: 31/12/2026 14:05 (giờ Việt Nam)
Cách đăng ký: Google · từ chơi thử
Trạng thái: đã xác minh email, chờ nhập mã mời
```

- **Khi nào báo:** lần đầu email được chứng minh, mỗi tài khoản một lần: nhập đúng mã mời gửi tới email, bấm link xác minh, mở link đặt lại mật khẩu, hoặc đăng ký, đăng nhập bằng Google. Người đăng ký dở, chưa xác minh email thì không báo. Đăng ký bằng Google được Google xác minh ngay nên báo cả khi chưa nhập mã mời.
- **Thời gian** trong tin là lúc đăng ký, không phải lúc xác minh. Hệ thống không thu thập họ tên nên tin chỉ có email.
- Gửi ở nền sau khi đã trả phản hồi. Lỗi gửi không ảnh hưởng đăng ký, không thử lại, chỉ ghi log (không có email hay URL).
- Tin có email của người dùng nên trỏ tới **chat riêng của admin**, không dùng nhóm góp ý. Việc gửi này được nêu ở mục 3 Chính sách quyền riêng tư (từ phiên bản 5).

**Bật:** ghép URL `https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat>` theo cách ở [feedback.md](feedback.md#báo-cho-admin) (chat riêng: nhắn cho bot một tin rồi lấy `chat_id`). Trên máy này ghi vào `.env`. Trên VM Azure đặt vào Key Vault với tên `wyckoff-signup-webhook-url` ([deploy.md](deploy.md#khóa-trong-key-vault)), rồi trên VM:

```bash
sudo systemctl restart wyckoff-secrets
docker compose -f docker-compose.azure.yml restart api
```

URL chứa token của bot: không dán vào chat, log hay commit.

## Đăng nhập bằng Google

Roadmap #34 (phần 2). Mã nguồn `wyckoff/google_oauth.py` (OpenID Connect, Authorization Code có PKCE), route trong `wyckoff/web/app.py`, bảng `account_identities` trong migration của phần `auth`.

**Bật:** tạo OAuth client loại Web application trên Google Cloud, địa chỉ callback `<WYCKOFF_PUBLIC_URL>/api/auth/google/callback`, rồi đặt `WYCKOFF_GOOGLE_CLIENT_ID` (`.env`) và `WYCKOFF_GOOGLE_CLIENT_SECRET` (`.env`, trên VM là khóa `wyckoff-google-client-secret` trong Key Vault, [deploy.md](deploy.md#khóa-trong-key-vault)). Thiếu một trong hai thì ẩn nút Google, route trả 404. Chỉ xin danh tính (`openid email`), không đọc dữ liệu Google, không lưu token của Google.

| Route | Việc |
|---|---|
| `GET /api/auth/google/start?intent=login\|link\|reauth&next=` | Điều hướng sang Google. `state`, `nonce`, mã PKCE nằm trong cookie ký `wyckoff_google` (10 phút, chỉ gửi kèm `/api/auth/google`) |
| `GET /api/auth/google/callback` | Kiểm `state`, `iss`, `aud`, `exp`, `nonce`, `email_verified`; xong trả 302 về giao diện, lỗi kèm `?google=<mã>` |
| `GET /api/auth/google/pending`, `POST /api/auth/google/signup` | Bước đăng ký của người dùng mới (`/dang-ky/google`): hiện email Google, đồng ý điều khoản, tạo tài khoản |
| `POST /api/account/google/unlink` `{confirm: true}` | Hủy liên kết; chỉ khi tài khoản đã có mật khẩu |

**Quy tắc ghép tài khoản:**

- Định danh là `sub` của Google (bảng `account_identities`: `provider`, `subject`, `email`, `linked_at`, `last_used`), không phải email. Một `sub` chỉ gắn một tài khoản, một tài khoản một Google.
- Đăng nhập: `sub` đã liên kết thì vào luôn. Chưa có mà email Google trùng tài khoản đã xác minh thì tự liên kết (Google đã xác minh email). Trùng tài khoản đăng ký chờ xác minh thì liên kết, kích hoạt tài khoản và vô hiệu hóa mật khẩu cũ (người đăng ký chưa chứng minh sở hữu email).
- Email chưa có tài khoản, chế độ `invite` (#98): tạo ngay tài khoản chờ mã mời, mã tự gửi tới email Google, chuyển thẳng tới `/kich-hoat`; đồng ý điều khoản và dán mã ở đó ([Kích hoạt bằng mã mời](#kích-hoạt-bằng-mã-mời)). Chế độ `open`: sang `/dang-ky/google` đồng ý điều khoản rồi vào luôn. `WYCKOFF_SIGNUP=off` thì đóng đường này.
- Tài khoản chưa xác minh trùng email Google, hoặc tài khoản chờ mã mời: đăng nhập bằng Google cũng chuyển sang bước mã mời.
- Tài khoản khóa không đăng nhập được. Đã bật hai lớp (#78) thì đăng nhập bằng Google vẫn phải qua bước nhập mã; `intent=reauth` không thay được mã nên trả `can-ma`.
- Admin trong `.env` không liên kết Google.
- Tài khoản chỉ có Google (chưa đặt mật khẩu) đặt mật khẩu ở trang tài khoản trước khi hủy liên kết; xác nhận lại (`reauth`) bằng Google.

Mã lỗi `?google=`: `huy`, `het-han`, `loi`, `khong-ket-noi`, `chua-xac-minh`, `khoa`, `dong`, `can-ma`, `khac-tai-khoan`; thành công ở trang tài khoản: `da-lien-ket`, `da-xac-nhan`. Giới hạn 30 lượt mỗi 5 phút theo IP. Không ghi `code`, `id_token`, secret hay `state` ra log.

## Đăng nhập bằng Facebook

**Đang tạm tắt (12/12/2026):** Meta đòi xác minh doanh nghiệp mới cho Publish app. Code và test còn nguyên; không đặt `WYCKOFF_FACEBOOK_APP_ID` và `WYCKOFF_FACEBOOK_APP_SECRET` thì giao diện không hiện gì về Facebook và các route trả 404. Muốn bật lại chỉ cần đặt hai biến này.

Mã nguồn `wyckoff/facebook_oauth.py` (OAuth 2.0 Authorization Code có PKCE trên Graph API, bản `GRAPH_VERSION`), route trong `wyckoff/web/app.py`, dùng chung bảng `account_identities` và `oauth_pending` với Google.

**Bật:** trên Meta for Developers tạo app loại Consumer, thêm sản phẩm Facebook Login, đặt địa chỉ callback `<WYCKOFF_PUBLIC_URL>/api/auth/facebook/callback` (Valid OAuth Redirect URIs), điền URL chính sách quyền riêng tư (`/quyen-rieng-tu`) và URL gọi lại xóa dữ liệu `<WYCKOFF_PUBLIC_URL>/api/auth/facebook/deletion`, rồi chuyển app sang chế độ Live. Đặt `WYCKOFF_FACEBOOK_APP_ID` (`.env`) và `WYCKOFF_FACEBOOK_APP_SECRET` (`.env`, trên VM là khóa `wyckoff-facebook-app-secret` trong Key Vault, [deploy.md](deploy.md#khóa-trong-key-vault)). Thiếu một trong hai thì ẩn nút Facebook, route trả 404. Chỉ xin `public_profile` và `email` (quyền `email` không cần App Review), chỉ đọc mã người dùng và email, không lưu token của Facebook. Kiểm tra `GRAPH_VERSION` mỗi năm: Meta ngừng bản cũ sau khoảng 2 năm.

| Route | Việc |
|---|---|
| `GET /api/auth/facebook/start?intent=login\|link&next=` | Điều hướng sang Facebook. `state`, mã PKCE nằm trong cookie `wyckoff_facebook` (10 phút, chỉ gửi kèm `/api/auth/facebook`). Không có `reauth` |
| `GET /api/auth/facebook/callback` | Kiểm `state`, đổi mã lấy token, đọc `id` và `email`; xong trả 302, lỗi kèm `?facebook=<mã>` |
| `GET /api/auth/facebook/pending`, `POST /api/auth/facebook/signup` | Bước đăng ký của người dùng mới (`/dang-ky/facebook`): nhập email, đồng ý điều khoản, gửi link xác nhận |
| `POST /api/auth/facebook/deletion` | Lệnh xóa dữ liệu do Facebook gọi (`signed_request` ký HMAC-SHA256 bằng App Secret): gỡ liên kết Facebook của người đó, không xóa tài khoản |
| `POST /api/account/facebook/unlink` `{confirm: true}` | Hủy liên kết; chỉ khi tài khoản đã có mật khẩu |

**Khác Google, vì Facebook không cho biết email đã xác minh hay chưa:**

- Định danh là `id` Facebook (`account_identities.provider = 'facebook'`), không phải email. `id` đã liên kết thì vào luôn; đã bật hai lớp (#78) thì vẫn qua bước nhập mã.
- **Không tự gắn theo email.** Ai có tài khoản Facebook với email của người khác cũng không vào được tài khoản đó.
- Chưa liên kết, chế độ `invite`, Facebook có trả email và email chưa có tài khoản: tạo ngay tài khoản chờ mã mời, gửi mã tới email đó và chuyển sang `/kich-hoat`, không có link xác nhận riêng. Tài khoản này chưa có `verified_at`; chỉ mã mời **gắn đúng email đó** kích hoạt được (mã tạo tay không gắn email bị từ chối), và lúc đó email mới tính là đã xác minh. Chủ email chứng minh mình trước (đặt lại mật khẩu, đăng nhập Google) thì mọi liên kết Facebook, phiên và cookie kích hoạt của người tạo bị gỡ (`Auth._after_verify`).
- Còn lại (Facebook không trả email, email đã có tài khoản, hoặc chế độ `open`) sang `/dang-ky/facebook`: người dùng nhập email, đồng ý điều khoản, rồi nhận link xác nhận (hiệu lực 24 giờ). Phản hồi của bước này giống nhau dù email đã có tài khoản hay chưa; email đã có tài khoản thì gửi thư "đã có tài khoản" như đăng ký thường. Tài khoản chờ xác minh chưa có mật khẩu và chưa gắn Facebook.
- Ở đường link xác nhận, Facebook chỉ được gắn khi chủ email bấm **đúng link do bước này gửi** (`oauth_pending` giữ băm của token xác minh, `Auth._bind_verified_identity`). Link xác minh phát từ đăng ký bằng mật khẩu, gửi lại, hay Google không bao giờ mang danh tính Facebook. Sau đó theo chế độ `WYCKOFF_SIGNUP` như đăng ký bằng email.
- Người đã có tài khoản muốn dùng Facebook: đăng nhập, rồi **Liên kết Facebook** ở trang Tài khoản (`intent=link`).
- Admin trong `.env` không liên kết Facebook. Tài khoản chỉ có Facebook đặt mật khẩu qua Quên mật khẩu trước khi hủy liên kết. Hộp Xác nhận lại (`reauth`) chỉ thay được bằng Google; tài khoản chỉ có Facebook đặt mật khẩu trước khi dùng các thao tác cần xác nhận lại.

Mã lỗi `?facebook=`: `huy`, `het-han`, `loi`, `khong-ket-noi`, `khoa`, `dong`, `admin`, `other`, `taken`; thành công ở trang tài khoản: `da-lien-ket`. Giới hạn 30 lượt mỗi 5 phút theo IP. Không ghi `code`, access token, App Secret hay `state` ra log.

## Còn lại

- Khóa, mở khóa tài khoản bằng tay ở trang quản trị ([admin.md](admin.md)); phân quyền theo gói ở [subscription.md](subscription.md#phân-quyền).
- Tự đổi email, xóa tài khoản theo yêu cầu (đổi mật khẩu khi đang đăng nhập đã có ở #50).
