# Cảnh báo sau phiên qua Telegram và email

Mỗi ngày giao dịch, job cập nhật giá, kiểm tra quy tắc bán trong danh mục của từng tài khoản và báo cho người đó **khi có thay đổi**, qua Telegram hoặc email tùy họ bật. Tin nhắn chỉ mô tả theo quy tắc người dùng đặt, không phải khuyến nghị.

Job chạy trên máy có nguồn dữ liệu và file danh mục. Máy tắt thì cảnh báo đến muộn, gửi khi máy bật lại.

## Thiết lập bot (chủ hệ thống)

1. Trong Telegram, nhắn cho `@BotFather` lệnh `/newbot` và làm theo hướng dẫn để nhận token.
2. Mở bot vừa tạo và gửi cho nó một tin bất kỳ.
3. Tạo file `.env` ở thư mục gốc dự án nếu chưa có, điền token:

   ```
   TELEGRAM_BOT_TOKEN=token-của-bạn
   ```

4. Lấy chat ID rồi thêm vào `.env` dòng `TELEGRAM_CHAT_ID=...`:

   ```bash
   python scripts/send_alerts.py --chat-id
   ```

   Đừng dùng phần số đầu của token: đó là ID của bot, Telegram sẽ báo lỗi 403 "the bot can't send messages to the bot".

5. Gửi thử:

   ```bash
   python scripts/send_alerts.py --test
   ```

`.env` đã có trong `.gitignore`. Không chia sẻ token: ai có token đều gửi được tin qua bot của bạn.

## Xem trước

In tin nhắn của từng tài khoản có danh mục (kể cả tài khoản chưa có kênh nhận), không gửi và không lưu trạng thái:

```bash
python scripts/send_alerts.py --dry-run --no-update
```

Bỏ `--no-update` để tải giá mới trước khi xem.

## Chạy tự động trên Windows

Tạo tác vụ chạy 15:30 từ thứ Hai đến thứ Sáu (sửa đường dẫn `python.exe` nếu cần):

```bash
schtasks /Create /TN "Wyckoff Alerts" /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 15:30 /TR "python \"C:\Backend Engineer\wyckoff_agent\scripts\send_alerts.py\""
```

Sau đó mở Task Scheduler, vào tab Settings của tác vụ và bật **Run task as soon as possible after a scheduled start is missed** để chạy bù khi máy bật lại. Nhật ký nằm ở `output/alerts.log`.

## Khi nào có tin nhắn

| Sự kiện | Báo khi |
|---|---|
| Đủ điều kiện chốt lãi, chốt lỗ | Mã chuyển sang đủ điều kiện |
| Gần đạt | Mã chuyển sang "Gần chốt lãi", "Gần chốt lỗ" |
| Đổi giai đoạn, pha | Khác với lần báo trước |
| Cần kiểm tra | Không cập nhật được giá, mã lỗi, hoặc dữ liệu của mã chậm hơn các mã khác |

- **Không báo lặp:** mã đang đủ điều kiện chỉ báo một lần. Thoát rồi quay lại thì báo lại.
- **Chạy bù:** so với trạng thái đã lưu, nên máy tắt vài ngày không bỏ sót.
- **Không có phiên mới:** cuối tuần, ngày nghỉ, chạy lại trong ngày đều không xét thay đổi. Lỗi dữ liệu vẫn được báo.
- **Không có gì mới:** không gửi gì. Lần chạy đầu luôn có một tin tóm tắt để biết job đã hoạt động.
- **Nhiều tài khoản:** giá được tải một lần cho mọi mã; tài khoản chưa có kênh nhận bị bỏ qua; lỗi gửi của một tài khoản không dừng các tài khoản khác (job thoát với mã 1).
- **Gửi lỗi:** không lưu trạng thái, lần chạy sau báo lại. Xem lỗi trong `output/alerts.log` vì lúc đó không nhắn được cho bạn.

`TELEGRAM_CHAT_ID` là cuộc trò chuyện của chủ hệ thống (admin trong `.env`, hoặc `local` khi chưa bật đăng nhập). Chat này không bao giờ nhận tin của tài khoản khác. Chỉ cần `TELEGRAM_BOT_TOKEN` là mọi tài khoản tự liên kết được.

`WYCKOFF_ALERT_NEAR=0` trong `.env` tắt báo gần đạt cho những tài khoản chưa tự chọn; mỗi tài khoản đổi được trong Cài đặt thông báo.

## Theo từng tài khoản

Mỗi tài khoản mở **Tài khoản > Thông báo** (`/tai-khoan/thong-bao`, từ thẻ tài khoản trên menu hoặc nút chuông cạnh nút Gửi thông báo trên trang Danh mục; trước #50 là hộp thoại ở trang Danh mục):

| Mục | Hành vi |
|---|---|
| Liên kết Telegram | Bấm "Tạo link liên kết", mở link `https://t.me/<bot>?start=<mã>` trong Telegram, bấm Start, quay lại bấm "Kiểm tra". Bot gửi một tin xác nhận vào cuộc trò chuyện đó |
| Mã liên kết | Dùng một lần, hết hạn sau 15 phút, database chỉ lưu bản băm. Tạo link mới thì link cũ hết hiệu lực. Tối đa 5 link trong 15 phút |
| Chỉ nhận chat riêng | Bấm Start trong nhóm không liên kết được, vì tin cảnh báo là thông tin riêng |
| Hủy liên kết | Xóa chat ID khỏi database. Chủ hệ thống hủy liên kết thì quay về chat trong `.env` nếu có |
| Email | Gửi tới email đã xác minh của tài khoản, mặc định tắt. Cần máy chủ đã cấu hình SMTP ([accounts.md](accounts.md)); admin trong `.env` không có email nên không bật được |
| Báo khi gần đạt | Tắt thì chỉ báo khi đủ điều kiện chốt và khi đổi giai đoạn, pha |

Máy chủ đọc tin của bot bằng `getUpdates` khi người dùng bấm "Kiểm tra" và mỗi lần job chạy, nên không cần địa chỉ công khai. Bot đã đặt webhook thì `getUpdates` báo lỗi; chuyển sang webhook là việc khi lên VPS.

Tài khoản bật cả hai kênh: trạng thái được lưu khi ít nhất một kênh gửi được, kênh lỗi ghi vào `output/alerts.log`. Cả hai cùng lỗi thì lần chạy sau báo lại.

## Trên trang Danh mục

- **Nút chuông ở từng mã:** tắt thì lịch tự động và nút gửi đều bỏ qua mã đó, kể cả lỗi dữ liệu của mã. Mã mới mặc định bật. Bật lại thì từ phiên tiếp theo được coi như mã mới: báo trạng thái lúc đó nếu đang đủ điều kiện hoặc gần đạt, không báo những gì đã đổi trong lúc tắt.
- **Nút Gửi thông báo:** xem trước rồi mới gửi tình trạng hiện tại của các mã đang bật tới các kênh của chính người đang đăng nhập, ngay cả khi đã báo rồi. Chưa có kênh nào thì nút Gửi bị khóa. Gửi tay không đổi trạng thái đã lưu nên không ảnh hưởng lịch tự động. Dùng dữ liệu đang có, không tải giá mới.

## Dữ liệu gửi đi

Tin nhắn có mã, tên quy tắc, % và ngưỡng giá. **Không có** số lượng, giá vốn hay số tiền. Tin nhắn với bot Telegram không mã hóa đầu cuối; ngưỡng của quy tắc theo giá vốn (ví dụ "Lỗ quá 7%") vẫn cho phép suy ra giá vốn.

Email đi qua máy chủ SMTP đã cấu hình và có cùng nội dung với tin Telegram.

Trạng thái, lịch sử tin đã gửi, chat ID và các công tắc (bảng `user_alert_channels`, `user_telegram_links`) nằm trong Postgres (`WYCKOFF_DATABASE_URL`), cùng chỗ với danh mục.
