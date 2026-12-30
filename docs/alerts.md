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

Sau đó mở Task Scheduler, vào tab Settings của tác vụ và bật **Run task as soon as possible after a scheduled start is missed** để chạy bù khi máy bật lại. Nhật ký nằm ở `output/alerts.log` (hoặc `$WYCKOFF_OUT_DIR/alerts.log`).

## Trên VM Azure

Một bot chỉ chạy ở một nơi. Máy chủ đọc tin của bot bằng `getUpdates`, và Telegram xóa tin đã đọc: máy cá nhân và VM cùng dùng một token thì máy này lấy mất mã liên kết của máy kia, còn chủ hệ thống nhận tin hai lần. Khi bật bot trên VM, gỡ tác vụ trên máy cá nhân. Nếu cần bot để thử trên máy cá nhân, tạo bot khác bằng BotFather.

Token nằm trong Key Vault (`telegram-bot-token`), không nằm trong `.env` của VM. VM không có nguồn dữ liệu, nên job chạy với `--no-update` trên giá do máy cá nhân đẩy lên lúc 15:45 ([deploy.md](deploy.md#đồng-bộ-hằng-ngày)). Systemd timer [deploy/wyckoff-alerts.timer](../deploy/wyckoff-alerts.timer) chạy lúc 16:25 giờ Việt Nam từ thứ Hai đến thứ Sáu, sau lượt quét 16:15. Job chạy trong container `api` đang chạy, dùng chung secrets và database.

Cài một lần (`dc` là alias trong [release.md](release.md)). Cần image có `scripts/send_alerts.py`:

1. Trên máy cá nhân, đặt token vào vault. Token cũ từng nằm trong `.env` của máy cá nhân, nên có thể lấy token mới bằng `/revoke` với BotFather trước:

   ```bash
   read -rs V && az keyvault secret set --vault-name <tên-vault> -n telegram-bot-token --value "$V" -o none; unset V
   ```

2. Trên VM, lấy file khóa rồi tạo lại container để mount file mới (`up -d`, không dùng `restart`):

   ```bash
   cd /opt/wyckoff-agent && git pull
   sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py --dry-run   # TELEGRAM_BOT_TOKEN: có
   sudo systemctl restart wyckoff-secrets
   dc pull && dc up -d
   ```

3. Chat của chủ hệ thống (admin trong `.env`): nhắn một tin cho bot, lấy chat ID, thêm `TELEGRAM_CHAT_ID=...` vào `.env` của VM, chạy `dc up -d` rồi gửi thử. Bỏ qua bước này nếu admin tự liên kết ở trang Thông báo như mọi tài khoản.

   ```bash
   dc exec -T api python scripts/send_alerts.py --chat-id
   dc exec -T api python scripts/send_alerts.py --test
   ```

4. Xem trước rồi cài lịch:

   ```bash
   dc exec -T api python scripts/send_alerts.py --dry-run --no-update
   sudo cp deploy/wyckoff-alerts.service deploy/wyckoff-alerts.timer /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-alerts.timer
   systemctl list-timers wyckoff-alerts.timer
   ```

5. Trên máy cá nhân, gỡ tác vụ và xóa token khỏi `.env` để máy này không đọc tin của bot nữa:

   ```bash
   schtasks /Delete /TN "Wyckoff Alerts" /F
   ```

- **Nhật ký:** `journalctl -u wyckoff-alerts` và `dc exec api tail /data/output/alerts.log` (volume `llm_output`).
- **Chạy tay:** `sudo systemctl start wyckoff-alerts`. **Gỡ:** `sudo systemctl disable --now wyckoff-alerts.timer`.
- **Chưa có ai có kênh nhận:** job thoát với mã 2, unit vẫn coi là thành công.
- **Đồng bộ giá trễ:** job chạy trên phiên cũ thì không có phiên mới nên không báo gì. Chạy tay sau khi đồng bộ xong.
- **Database riêng:** liên kết Telegram, trạng thái đã báo và danh mục nằm trong Postgres của VM, không chung với máy cá nhân. Người dùng liên kết lại ở trang Thông báo trên web của VM.

## Khi nào có tin nhắn

Mẫu hình LTSR có R, ST hoặc C ở mã Theo dõi, Nắm giữ thì có một tin Telegram riêng, không gửi email; các trạng thái khác chỉ báo ở chuông ([ltsr.md](ltsr.md#báo-ở-telegram)).

| Sự kiện | Báo khi |
|---|---|
| Đủ điều kiện chốt lãi, chốt lỗ | Mã chuyển sang đủ điều kiện |
| Gần đạt | Mã chuyển sang "Gần chốt lãi", "Gần chốt lỗ" |
| Đổi giai đoạn, pha | Khác với lần báo trước |
| Cần kiểm tra | Không cập nhật được giá, mã lỗi, hoặc dữ liệu của mã chậm hơn các mã khác |
| Vị thế giả định đạt quy tắc (#64) | Vị thế đang giữ ở trang Giả lập mua bán đạt quy tắc chốt lãi hoặc chốt lỗ lần đầu |
| Vị thế Đầu tư giả lập đạt quy tắc (#85) | Mã đang giữ trong tài khoản ảo có quy tắc bán đạt lần đầu trong lần nắm giữ đó |
| Kế hoạch của bạn ở trang Phương pháp Wyckoff đổi trạng thái (#106) | Đóng cửa trên mốc xác nhận, dưới mức cắt lỗ, hoặc giai đoạn, pha đổi, theo công tắc của từng kế hoạch ([chi tiết](wyckoff-reading.md#lưu-và-báo-tin)) |

- **Không báo lặp:** mã đang đủ điều kiện chỉ báo một lần. Thoát rồi quay lại thì báo lại.
- **Chạy bù:** so với trạng thái đã lưu, nên máy tắt vài ngày không bỏ sót.
- **Không có phiên mới:** cuối tuần, ngày nghỉ, chạy lại trong ngày đều không xét thay đổi. Lỗi dữ liệu vẫn được báo.
- **Không có gì mới:** không gửi gì. Lần chạy đầu luôn có một tin tóm tắt để biết job đã hoạt động.
- **Nhiều tài khoản:** giá được tải một lần cho mọi mã; tài khoản chưa có kênh nhận bị bỏ qua; lỗi gửi của một tài khoản không dừng các tài khoản khác (job thoát với mã 1).
- **Gửi lỗi:** không lưu trạng thái, lần chạy sau báo lại. Xem lỗi trong `output/alerts.log` vì lúc đó không nhắn được cho bạn.

`TELEGRAM_CHAT_ID` là cuộc trò chuyện của chủ hệ thống (admin trong `.env`, hoặc `local` khi chưa bật đăng nhập). Chat này không bao giờ nhận tin của tài khoản khác. Chỉ cần `TELEGRAM_BOT_TOKEN` là mọi tài khoản tự liên kết được.

`WYCKOFF_ALERT_NEAR=0` trong `.env` tắt báo gần đạt cho những tài khoản chưa tự chọn; mỗi tài khoản đổi được trong Cài đặt thông báo.

### Vị thế giả định (#64)

Mỗi lần chạy, job chấm các vị thế đang giữ của trang Giả lập mua bán ([forward-test.md](forward-test.md)) như khi mở trang,
rồi thêm mục cuối tin cho tín hiệu chưa báo:

```text
🧪 GIẢ LẬP MUA BÁN
🔴 FPT  đạt quy tắc chốt lỗ: Lỗ quá 5% · đóng cửa 18/11/2026
```

- Mỗi vị thế báo một lần (cột `signal_alerted` của `ft_positions`), chỉ đánh dấu sau khi gửi được; `--dry-run` không đánh dấu.
  Tín hiệu có trước bản này được coi là đã báo. Vị thế đã chốt không báo. Không có mục gần đạt cho vị thế giả định.
- Giả lập mua bán mở cho mọi gói nên tài khoản không có gói mở cảnh báo danh mục vẫn nhận mục này (không có phần Nắm giữ).
- Chỉ có mã, tên quy tắc và ngày: không số lượng, giá mua hay lãi lỗ.
- Nút Gửi thông báo trên trang Danh mục chỉ gửi phần Nắm giữ.

### Đầu tư giả lập (#85)

Cùng công tắc với vị thế giả định. Job chấm quy tắc bán của các mã đang giữ trong tài khoản ảo ([paper-trading.md](paper-trading.md#quy-tắc-bán)) ở phiên mới nhất, thêm mục:

```text
🎯 ĐẦU TƯ GIẢ LẬP
🔴 HPG  đạt quy tắc chốt lỗ: Lỗ quá 7% · đóng cửa 23/11/2026
```

- Mỗi quy tắc báo một lần cho mỗi lần nắm giữ (bảng `paper_rule_alerts`, khóa quy tắc và phiên mua đầu); bán hết rồi mua lại thì báo lại được. Chỉ đánh dấu sau khi gửi được; `--dry-run` không đánh dấu. Sửa thông số quy tắc (tab Quy tắc bán) thì mốc của quy tắc đó bị bỏ, đạt theo thông số mới thì báo lại. Gần đạt chỉ có ở chuông thông báo ([notifications.md](notifications.md#quy-tắc-và-rủi-ro)).
- Chỉ người đã mở tài khoản ảo; mọi gói. Chỉ có mã, tên quy tắc và ngày: không số lượng, giá vốn hay lãi lỗ.

## Lệnh DNSE khớp

#75. Tin riêng, gửi ngay trong phiên, không đi cùng tin sau phiên. Code: `wyckoff/fill_notices.py`,
`scripts/notify_fills.py`.

```text
🔔 LỆNH DNSE
HPG  Mua · Khớp hết · 10:32
FPT  Bán · Khớp một phần · 10:34
VNM  Mua · Bị từ chối · 10:35
```

- **Ai nhận:** tài khoản bật "Báo lệnh DNSE khớp" ở trang Thông báo, gói có tính năng `broker` và đã kết nối DNSE
  ([broker-dnse.md](broker-dnse.md)). Mặc định tắt. Chưa kết nối thì công tắc bị khóa, API trả 422.
- **Cách lấy:** script hỏi sổ lệnh trong ngày (`GET /accounts/{tiểu khoản}/orders`) bằng key của chính tài khoản đó. Đây
  là lệnh đọc, không cần OTP hay trading token. Lệnh đặt trong app DNSE cũng được báo.
- **Loại tin:** khớp một phần (`PartiallyFilled`, hoặc đã khớp một phần rồi hủy, hết hạn), khớp hết (`Filled`), bị từ
  chối (`Rejected`). Mỗi lệnh báo tối đa một lần cho mỗi loại (bảng `user_order_notices`). Khớp thêm không báo lại.
  Lệnh đã báo khớp hết thì không báo khớp một phần.
- **Không gửi dồn khi vừa bật:** lúc bật lưu ở cột `fills_since` của `user_alert_channels`. Chỉ báo lệnh có giờ cập nhật
  trên DNSE từ lúc đó. Tắt rồi bật lại thì tính từ lần bật mới.
- **Gửi lỗi:** không đánh dấu, lượt sau báo lại. Lỗi DNSE hay kênh gửi của một tài khoản không dừng tài khoản khác.
- **Dữ liệu gửi đi:** mã, chiều, loại và giờ cập nhật của lệnh. Không có số lượng, giá đặt, giá khớp hay giá vốn.
- **Kênh:** Telegram đã liên kết và email nếu bật, như tin sau phiên. Chat `TELEGRAM_CHAT_ID` chỉ dùng cho chủ hệ thống.

Chạy:

```bash
python scripts/notify_fills.py --dry-run             # in tin của từng tài khoản, không gửi, không đánh dấu
python scripts/notify_fills.py --dry-run --any-time  # như trên, cả ngoài giờ giao dịch (thử trên Sandbox)
python scripts/notify_fills.py                       # một lượt
```

Ngoài 09:00–15:05 thứ Hai đến thứ Sáu, script thoát ngay, không gọi DNSE (`--any-time` bỏ điều kiện này). Nhật ký ghi
chung `output/alerts.log`.

**Trên VM Azure:** [deploy/wyckoff-fills.timer](../deploy/wyckoff-fills.timer) chạy
[deploy/wyckoff-fills.service](../deploy/wyckoff-fills.service) 2 phút một lần, 09:00–15:04 giờ Việt Nam, trong
container `api` (dùng chung `WYCKOFF_DATA_KEY` để giải mã key DNSE). Không chạy bù khi VM tắt.

```bash
sudo cp deploy/wyckoff-fills.service deploy/wyckoff-fills.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-fills.timer
systemctl list-timers wyckoff-fills.timer
journalctl -u wyckoff-fills -n 50
```

**Trên Windows:** Task Scheduler, trigger hằng ngày lúc 09:00 thứ Hai đến thứ Sáu, lặp lại 2 phút một lần trong 6 giờ 6
phút, chạy `python scripts\notify_fills.py` từ thư mục dự án. Máy và VM không nên cùng chạy: hai lượt gần nhau có thể
gửi trùng một tin.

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
| Vị thế giả định đạt quy tắc | Mặc định bật (#64); tắt thì tin sau phiên không có mục Giả lập mua bán và mục Đầu tư giả lập (#85) |

Máy chủ đọc tin của bot bằng `getUpdates` khi người dùng bấm "Kiểm tra" và mỗi lần job chạy, nên không cần địa chỉ công khai. Bot đã đặt webhook thì `getUpdates` báo lỗi; chuyển sang webhook là việc khi lên VPS.

Tài khoản bật cả hai kênh: trạng thái được lưu khi ít nhất một kênh gửi được, kênh lỗi ghi vào `output/alerts.log`. Cả hai cùng lỗi thì lần chạy sau báo lại.

## Trên trang Danh mục

- **Nút chuông ở từng mã:** tắt thì lịch tự động và nút gửi đều bỏ qua mã đó, kể cả lỗi dữ liệu của mã. Mã mới mặc định bật. Bật lại thì từ phiên tiếp theo được coi như mã mới: báo trạng thái lúc đó nếu đang đủ điều kiện hoặc gần đạt, không báo những gì đã đổi trong lúc tắt.
- **Nút Gửi thông báo:** xem trước rồi mới gửi tình trạng hiện tại của các mã đang bật tới các kênh của chính người đang đăng nhập, ngay cả khi đã báo rồi. Chưa có kênh nào thì nút Gửi bị khóa. Gửi tay không đổi trạng thái đã lưu nên không ảnh hưởng lịch tự động. Dùng dữ liệu đang có, không tải giá mới.

## Lễ trao giải

Lời nhắc lễ trao giải giải đấu (#86 bước 7c) do `python scripts/contest.py remind` gửi, không thuộc job cảnh báo sau phiên: một tin trong 60 phút trước giờ lễ cho người bấm Nhắc tôi và người nhận giải, qua email đã xác minh và chat Telegram đã liên kết (khi công tắc Telegram bật). Tin chỉ có tên giải, giờ lễ, link trang lễ; không có ROI, hạng, mã hay số tiền ([contests.md](contests.md#lịch-lễ)).

## Dữ liệu gửi đi

Tin nhắn có mã, tên quy tắc, % và ngưỡng giá. **Không có** số lượng, giá vốn hay số tiền. Tin nhắn với bot Telegram không mã hóa đầu cuối; ngưỡng của quy tắc theo giá vốn (ví dụ "Lỗ quá 7%", "Lãi dưới 5%") vẫn cho phép suy ra giá vốn.

Các kiểu quy tắc của #38 ghi thêm con số kèm theo sau dấu `·` hoặc dấu hai chấm (`detail` trong `portfolio.py`): đỉnh và ngày đỉnh của quy tắc giảm từ đỉnh, "18/20 phiên" của quy tắc số phiên nắm giữ, ngày và số lần khối lượng trung bình của quy tắc khối lượng, ngày gap, RS 60 phiên và vị trí so với đường trung bình của RS, số phiên đã nằm dưới mức. Ví dụ:

```text
🔴 ĐỦ ĐIỀU KIỆN CHỐT LỖ
HPG  Giảm 10% từ đỉnh kể từ lúc mua: 24,10 (ngưỡng 24,30) · Đỉnh 27,00 ngày 05/11/2026
HPG  Nắm giữ đủ 20 phiên: đã nắm giữ 21 phiên

⚠️ GẦN ĐẠT
🔴 FPT  Gần chốt lỗ: Đóng cửa dưới SMA50 · 3 phiên: Dưới mức 2/3 phiên
```

Quy tắc thuộc một bộ quy tắc (#38) có tên bộ trong ngoặc vuông ở đầu, cả ở dòng đủ điều kiện và gần đạt. Chỉ quy tắc của nhóm làm mã đủ điều kiện mới được liệt kê:

```text
🔴 ĐỦ ĐIỀU KIỆN CHỐT LỖ
AAA  [Phá vỡ hỗ trợ] Đóng cửa dưới 95,00: 94,00 (ngưỡng 95,00)
```

Email đi qua máy chủ SMTP đã cấu hình và có cùng nội dung với tin Telegram.

Trạng thái, lịch sử tin đã gửi, chat ID và các công tắc (bảng `user_alert_channels`, `user_telegram_links`) nằm trong Postgres (`WYCKOFF_DATABASE_URL`), cùng chỗ với danh mục.
