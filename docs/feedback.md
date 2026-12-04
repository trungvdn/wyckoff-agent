# Hỗ trợ và góp ý

Roadmap #99. Nút tròn có hình Cáo Mầm ở góc dưới bên phải mọi trang có menu (ẩn ở đăng nhập, đồng ý điều khoản, văn bản pháp lý, Bắt đầu, thẻ chia sẻ: `isBarePage`). Bấm mở hộp **Mamola Lắng Nghe** để gửi câu hỏi, đề xuất tính năng hoặc báo lỗi. Trong hộp có nút **Ẩn nút này**; bật lại ở Cài đặt, mục Hỗ trợ (lưu ở `localStorage` khóa `wyckoff_support_hidden`, `web/lib/support.ts`, `<html data-support="hidden">`).

## Giao diện

- Component `web/components/common/SupportWidget.tsx`, gắn một lần trong `web/app/layout.tsx`. Loại góp ý, gợi ý nhập, thang cảm xúc ở `web/lib/feedback.ts`.
- Nút `fixed` `z-40`: hộp thoại và bottom sheet (`z-50`) che lên nút. Khi có thông báo nổi cùng góc (phần tử có `data-floating-bottom`: `Toast`, lỗi của `PaperRuleDialog`) thì nút và hộp dịch lên trên bằng CSS `body:has(...)`. Phần tử nổi mới ở góc dưới bên phải cũng gắn thuộc tính này.
- Hộp thoại luôn nền tối (`brand-bg`, như trang Hành trình), rộng 360px, tối đa bề rộng màn hình trừ 2rem.
- Ba loại (chọn một): Hỏi đáp kiến thức / Sử dụng, Đề xuất tính năng mới, Báo lỗi giao diện / Dữ liệu. Gợi ý trong ô nội dung đổi theo loại.
- Nội dung bắt buộc, 5–2.000 ký tự. Điểm trải nghiệm 1–5 (tùy chọn, bấm lại để bỏ). Email nhận phản hồi tùy chọn, điền sẵn email của tài khoản khi mở hộp lần đầu (`/api/auth/session`); chơi thử và admin trong `.env` không có email nên để trống.
- Gửi kèm trang đang mở (chỉ đường dẫn, không tham số), cỡ cửa sổ và giao diện; máy chủ tự lấy User-Agent. Hộp ghi rõ điều này cho người dùng.
- Gửi xong hiện Cáo Mầm và lời cảm ơn, tự đóng sau 3 giây, xóa nội dung và điểm. Esc hoặc nút X đóng hộp, con trỏ về lại nút.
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

Bảng `feedback` (`wyckoff/feedback.py`, khu migration `feedback`): `id`, `user_key`, `category`, `message`, `rating`, `contact`, `page`, `client` (User-Agent và cỡ cửa sổ), `created_at` (giờ Việt Nam). Chỉ thêm dòng. Nội dung và email là dữ liệu riêng của người gửi, chưa có trang xem: admin đọc bằng `psql` hoặc `FeedbackStore.recent()`.

```sql
SELECT id, created_at, category, rating, page, left(message, 80) FROM feedback ORDER BY id DESC LIMIT 20;
```

## Báo cho admin

Đặt `WYCKOFF_FEEDBACK_WEBHOOK_URL` (đọc như khóa: biến môi trường, `/run/wyckoff/secrets` trên VM, hoặc `.env`). Bỏ trống thì chỉ lưu vào database. Chỉ nhận địa chỉ `https`.

- Telegram: `https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat>` (gửi `{"text": ...}`). Dùng bot và chat riêng của admin.
- Discord, Slack hay dịch vụ khác nhận webhook: gửi `{"content": ..., "text": ...}`.

Tin báo gồm số góp ý, loại, điểm, trang, nguồn (tài khoản hay chơi thử) và tối đa 600 ký tự nội dung. Không có email, tên đăng nhập hay User-Agent: tra theo số `#id` trong database. Webhook chạy sau khi đã trả phản hồi; lỗi chỉ ghi log (không kèm URL vì URL chứa token), góp ý vẫn được lưu.

## Test

`tests/test_feedback.py`: lưu và kiểm tra đầu vào, tin báo không lộ email, dạng payload theo dịch vụ, gửi khi đã đăng nhập, giới hạn tần suất, chơi thử gửi được. Webhook trong test là bản giả (`app.state.feedback_notifier`).
