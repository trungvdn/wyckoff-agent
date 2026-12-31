# Kịch bản thử beta kín

Mỗi người thử đi hết hành trình chính một lần, trong 1–2 phiên giao dịch. Mục 1.3 của [launch-roadmap.md](launch-roadmap.md). Gửi nguyên văn mục "Gửi cho người thử" cho nhóm beta; phần còn lại dành cho người điều phối.

## Gửi cho người thử

Chào bạn, cảm ơn bạn đã thử Paper2Pro. Bạn cần khoảng 30 phút, chia làm hai lần (một lần trước giờ giao dịch, một lần sau 15:30). Gặp lỗi hay thấy khó hiểu ở bất kỳ bước nào, bấm nút góp ý nổi ở góc màn hình (hoặc nhắn vào nhóm beta) và cho biết bạn đang ở bước mấy. Không cần chụp màn hình, nhưng có thì tốt. Chúng tôi trả lời trong 24 giờ.

| Bước | Bạn làm | Bạn sẽ thấy | Gặp vấn đề thì |
|---|---|---|---|
| 1. Đăng ký | Vào trang đăng ký, nhập email, mật khẩu, mở email xác minh, bấm link; nhập mã mời nếu được hỏi | Vào được trang Hôm nay | Ghi: không nhận được email sau 5 phút, link báo hết hạn, mã mời bị từ chối |
| 2. Bài học đầu | Vào Kiến thức, mở bài đầu của khóa Nhập môn, xem hết các slide, làm quiz nếu có | Bài hiện đã học, tiến độ khóa tăng | Ghi: chỗ nào khó hiểu, slide lỗi, video không chạy |
| 3. Đặt lệnh giả lập | Vào Đầu tư giả lập, chọn một mã bạn biết, đặt một lệnh mua LO, giá gần giá hiện tại, 100 cổ phiếu, trước hoặc trong phiên | Lệnh hiện ở Sổ lệnh, trạng thái chờ khớp | Ghi: form báo lỗi khó hiểu, số tiền khác bạn tính |
| 4. Xem kết quả khớp | Sau 15:30 cùng ngày (hoặc sáng hôm sau), mở Sổ lệnh và chuông thông báo | Lệnh đã khớp (hoặc hết hạn nếu giá không chạm), có tin trong chuông | Ghi: lệnh nghĩ rằng phải khớp mà không khớp; giá, phí, khối lượng khác kỳ vọng |
| 5. Nhận cảnh báo | Vào Tài khoản, Cài đặt thông báo, liên kết Telegram (hoặc bật email), thêm một mã vào Theo dõi hoặc đặt quy tắc bán cho vị thế vừa mua | Tin cảnh báo sau phiên tới kênh bạn chọn | Ghi: liên kết Telegram không được, không nhận được tin |

Cuối cùng cho biết: bước nào làm bạn muốn bỏ cuộc, và điều gì bạn không hiểu dù đã đọc hết.

## Cho người điều phối

**Đo mức hoàn thành.** Workbook "Mamola - Hành vi người dùng", bảng Phễu kích hoạt theo tuần đăng ký, có đủ 5 bước (đăng ký, bài học đầu, lệnh giả lập, có lệnh khớp, nhận cảnh báo). Sự kiện mới `paper_fill`, `alert_received`: [monitoring.md](monitoring.md#sự-kiện-nghiệp-vụ). Mục tiêu "đi hết ít nhất một lần" cho mỗi người: cột `% cảnh báo` bằng cột `Đăng ký` ở tuần beta. Ai dừng ở bước nào thì thấy từ chênh lệch giữa hai cột liền nhau; hỏi riêng người đó trong nhóm beta.

**Giới hạn.** `paper_fill` chỉ ghi khi lệnh đóng có khớp, nên lệnh hết hạn không tính, và nó cho biết có kết quả khớp chứ chưa chắc người thử đã mở xem. `alert_received` chỉ ghi khi `send_alerts.py` gửi được (tài khoản chưa có kênh nhận thì không có). Cả hai không chứa mã, giá, khối lượng.

**Mỗi ngày trong tuần beta.**
1. Đọc trang Góp ý `/quan-tri/gop-y`, trả lời trong 24 giờ ([feedback.md](feedback.md)).
2. Chạy `python scripts/paper_verify.py --days 1` trên VM sau phiên, ghi lệch (nếu có) vào [paper-trading.md](paper-trading.md#đối-chiếu-độ-đúng).
3. Xem phễu, nhắn người đang kẹt.

**Trước khi mời đợt đầu.** `WYCKOFF_INVITE_CAP`, `WYCKOFF_FEEDBACK_WEBHOOK_URL` đã đặt; `wyckoff-feedback.timer` đã bật; `WYCKOFF_PAPER_LIVE=1` thì chỉ một tiến trình api chạy khớp (có `LeaderLock`), `scripts/send_alerts.py` có lịch.
