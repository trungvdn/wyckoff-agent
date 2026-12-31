# Hỗ trợ và góp ý

Roadmap #99. Nút robot Pip mang logo Paper2Pro ở góc dưới bên phải mọi trang có menu (ẩn ở đăng nhập, đồng ý điều khoản, văn bản pháp lý, Bắt đầu, thẻ chia sẻ: `isBarePage`). Bấm mở hộp **Mamola Lắng Nghe** để gửi câu hỏi, đề xuất tính năng hoặc báo lỗi. Trong hộp có nút **Ẩn nút này**; bật lại ở Cài đặt, mục Hỗ trợ (lưu ở `localStorage` khóa `wyckoff_support_hidden`, `web/lib/support.ts`, `<html data-support="hidden">`).

## Giao diện

- Component `web/components/common/SupportWidget.tsx`, gắn một lần trong `web/app/layout.tsx`. Loại góp ý, gợi ý nhập, thang cảm xúc ở `web/lib/feedback.ts`.
- Linh vật Pip: `web/components/common/PipMascot.tsx`, SVG inline chép nguyên từ mockup đã duyệt 28/12/2026, nền trong suốt, không khung tròn. Màu nét vẽ và chuyển động (lơ lửng, chớp mắt, nghiêng đầu, vẫy tay, cười khi rê chuột) ở `.pip` trong `globals.css`; tắt khi máy chọn giảm chuyển động. Pip rộng 96px, từ 760px trở xuống 72px (token `--spacing-support`). Trang có thanh dính đáy chừa bên phải bằng `pr-support`. Hộp đang mở thì Pip cười và vẫy tay (`happy`). Cáo Mầm (`MamMascot.tsx`) vẫn dùng ở các tính năng khác.
- Nút `fixed` `z-40`: hộp thoại và bottom sheet (`z-50`) che lên nút. Khi có thông báo nổi cùng góc (phần tử có `data-floating-bottom`: `Toast`, lỗi của `PaperRuleDialog`) thì nút và hộp dịch lên trên bằng CSS `body:has(...)`. Phần tử nổi mới ở góc dưới bên phải cũng gắn thuộc tính này.
- Trang phân tích mật độ cao gắn điểm mở `web/components/common/SupportEntry.tsx` vào hàng tiện ích của trang thay cho nút
  nổi (hiện chỉ Vĩ mô Thế giới, cạnh chip trạng thái dữ liệu): phần tử có `data-support-docked` thì nút nổi ẩn bằng CSS
  `body:has(...)`, bấm điểm mở gửi sự kiện `openSupport()` (`web/lib/support.ts`) để mở đúng hộp; đóng hộp thì con trỏ về
  điểm mở. Người dùng đã ẩn nút ở Cài đặt thì điểm mở cũng ẩn (`.support-entry`). Trang khác giữ nút nổi.
- Hộp thoại luôn nền tối (`brand-bg`, như trang Hành trình), rộng 360px, tối đa bề rộng màn hình trừ 2rem.
- Ba loại (chọn một): Hỏi đáp kiến thức / Sử dụng, Đề xuất tính năng mới, Báo lỗi giao diện / Dữ liệu. Gợi ý trong ô nội dung đổi theo loại.
- Nội dung bắt buộc, 5–2.000 ký tự. Điểm trải nghiệm 1–5 (tùy chọn, bấm lại để bỏ). Email nhận phản hồi tùy chọn, điền sẵn email của tài khoản khi mở hộp lần đầu (`/api/auth/session`); chơi thử và admin trong `.env` không có email nên để trống.
- Gửi kèm trang đang mở (chỉ đường dẫn, không tham số), cỡ cửa sổ và giao diện; máy chủ tự lấy User-Agent. Hộp ghi rõ điều này cho người dùng.
- Gửi xong hiện Pip và lời cảm ơn, tự đóng sau 3 giây, xóa nội dung và điểm. Esc hoặc nút X đóng hộp, con trỏ về lại nút.
- Không cộng XP cho góp ý: XP của Hành trình chỉ tính từ nhiệm vụ học và thực hành (`docs/journey.md`), cộng theo số lần gửi sẽ khuyến khích gửi cho có.

## API

`POST /api/feedback`, thân JSON:

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `category` | `question`, `idea`, `bug` | Bắt buộc |
| `message` | chuỗi | 5–2.000 ký tự sau khi bỏ khoảng trắng và ký tự điều khiển |
| `rating` | 1–5 hoặc `null` | |
| `contact` | chuỗi hoặc `null` | Tối đa 200 ký tự |
| `page` | chuỗi | Đường dẫn trang, tối đa 300 ký tự |
| `screen` | chuỗi | Cỡ cửa sổ và giao diện, tối đa 60 ký tự |
| `confirm` | `true` | Bắt buộc: báo admin qua webhook là thao tác ra ngoài |

Trả `{id, created_at}`. Chưa đăng nhập: 401. Phiên chơi thử (#88) gửi được (`TRIAL_WRITE` trong `wyckoff/web/app.py`), lưu với `user_key` `trial:...`. Giới hạn 10 lần mỗi giờ cho mỗi người dùng và 30 lần cho mỗi IP (429 kèm `Retry-After`).

## Lưu trữ

Bảng `feedback` (`wyckoff/feedback.py`, khu migration `feedback`): `id`, `user_key`, `category`, `message`, `rating`, `contact`, `page`, `client` (User-Agent và cỡ cửa sổ), `created_at` (giờ Việt Nam), và từ beta kín `status`, `answered_at`, `overdue_notified_at` (bước 2–4). Dòng chỉ được thêm; chỉ ba cột sau được cập nhật. Nội dung và email là dữ liệu riêng của người gửi: admin đọc ở trang Góp ý `/quan-tri/gop-y` ([admin.md](admin.md)), `psql` hoặc `FeedbackStore.recent()`.

```sql
SELECT id, created_at, category, rating, page, left(message, 80) FROM feedback ORDER BY id DESC LIMIT 20;
```

## Báo cho admin

Đặt `WYCKOFF_FEEDBACK_WEBHOOK_URL` (đọc như khóa: biến môi trường, `/run/wyckoff/secrets` trên VM, hoặc `.env`). Bỏ trống thì chỉ lưu vào database. Chỉ nhận địa chỉ `https`.

- Telegram (kênh nhận góp ý của beta kín, quyết định 09/12/2026): `https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat>` (gửi `{"text": ...}`). Dùng bot và chat riêng của admin.
- Thiết lập Telegram:
  1. Tạo bot với `@BotFather` (`/newbot`), lấy token. Tạo nhóm riêng của đội (không phải nhóm người thử), thêm bot vào nhóm và gửi một tin bất kỳ.
  2. Lấy `chat_id`: mở `https://api.telegram.org/bot<token>/getUpdates`, tìm `"chat":{"id":...}` (nhóm có số âm, ví dụ `-100...`).
  3. Ghép thành URL ở trên, ghi vào `WYCKOFF_FEEDBACK_WEBHOOK_URL` trong `.env` (máy này) hoặc Key Vault (VM, `wyckoff-feedback-webhook-url`, [deploy.md](deploy.md#khóa-trong-key-vault)). Trên VM chạy `sudo systemctl restart wyckoff-secrets`, rồi `docker compose -f docker-compose.azure.yml restart api`.
  4. Thử: gửi một góp ý từ nút Pip, nhóm nhận tin `[Paper2Pro] Góp ý #id ...`. Hoặc `python scripts/feedback_overdue.py --dry-run` chỉ in, không gửi.
  - URL chứa token: không dán vào chat, log hay commit. Nên dùng bot khác với bot cảnh báo cho người dùng (`TELEGRAM_BOT_TOKEN`) để đổi, thu hồi riêng.
- Discord, Slack hay dịch vụ khác nhận webhook: gửi `{"content": ..., "text": ...}`.

Kênh này cũng nhận tin người dùng mới đã xác minh email, **có email của họ** ([accounts.md](accounts.md#báo-admin-khi-có-người-dùng-mới)): chỉ để người quản trị trong nhóm.

Tin góp ý gồm số góp ý, loại, điểm, trang, nguồn (tài khoản hay chơi thử) và tối đa 600 ký tự nội dung. Không có email, tên đăng nhập hay User-Agent: tra theo số `#id` trong database. Webhook chạy sau khi đã trả phản hồi; lỗi chỉ ghi log (không kèm URL vì URL chứa token), góp ý vẫn được lưu.

## Trạng thái và hạn phản hồi

Dùng cho beta kín ([launch-roadmap.md](launch-roadmap.md) mục 1.3): mọi góp ý có mã theo dõi `#id` và phải có phản hồi trong 24 giờ (`SLA_HOURS`).

| Trạng thái | Nghĩa |
|---|---|
| `new` | Chưa ai xem (mặc định) |
| `ack` | Đã nhận, đang xử lý hoặc đã trả lời |
| `fixed` | Đã sửa |
| `wontfix` | Không sửa (kèm trả lời người gửi) |

- Đổi trạng thái ở trang Góp ý `/quan-tri/gop-y` (`POST /api/admin/feedback/{id}/status`, [admin.md](admin.md#api)), ghi vào nhật ký quản trị. Lần đầu rời `new` ghi `answered_at`, đó là mốc phản hồi; mở lại về `new` thì xóa mốc.
- Quá hạn: `new` và gửi quá 24 giờ. Thẻ Góp ý hiện số quá hạn, viền đỏ từng góp ý.
- Báo tự động: `scripts/feedback_overdue.py` gom góp ý quá hạn chưa báo, gửi một tin tới webhook admin (mã, loại, trang; không nội dung, email hay tên đăng nhập), rồi ghi `overdue_notified_at` để mỗi góp ý chỉ báo một lần. `--dry-run` chỉ in. Chưa đặt webhook thì không gửi và không ghi dấu.
- Lịch trên VM: `deploy/wyckoff-feedback.timer` (mỗi giờ 07:05–22:05 giờ Việt Nam) chạy `deploy/wyckoff-feedback.service` trong container `api`.

  ```bash
  sudo cp deploy/wyckoff-feedback.service deploy/wyckoff-feedback.timer /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-feedback.timer
  python scripts/feedback_overdue.py --dry-run
  ```

## Test

`tests/test_feedback.py`: migrate từ bảng cũ, đổi trạng thái, quá hạn và báo một lần, route admin; lưu và kiểm tra đầu vào, tin báo không lộ email, dạng payload theo dịch vụ, gửi khi đã đăng nhập, giới hạn tần suất, chơi thử gửi được. Webhook trong test là bản giả (`app.state.feedback_notifier`).
