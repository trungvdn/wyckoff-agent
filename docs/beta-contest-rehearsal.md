# Giải đấu thử và NPS cho beta kín

Hai việc Nice-to-have cuối của mục 1.3 trong [launch-roadmap.md](launch-roadmap.md). Mục tiêu giải đấu thử: chạy toàn bộ luồng giải đấu và lễ trao giải với nhóm beta, lễ chạy trọn 10 phút không lỗi.

## NPS

Đã nằm trong khảo sát: câu 15 (thang 0–10) và câu 16 (lý do) của [beta-survey.md](beta-survey.md), công thức NPS ở mục Tổng hợp của tài liệu đó. Không làm biểu mẫu riêng. Gửi cùng đợt khảo sát cuối tuần beta thứ hai; nếu muốn đo NPS lần hai sau giải đấu thử, gửi lại đúng hai câu 15, 16 bằng một biểu mẫu sao chép và so hai lần.

## Ba lớp thử

| Lớp | Ở đâu | Kiểm tra gì | Trạng thái |
|---|---|---|---|
| A. Hội trường và kịch bản lễ | Máy phát triển, Postgres local | Dựng được giải thử, kịch bản lễ tạo ra, không lỗi dữ liệu | Backend chạy ngày 09/12/2026 (bên dưới); xem hội trường trên trình duyệt còn chờ |
| B. Giải nhóm với người thử beta | Production | Luồng người dùng thật: tạo giải, mời bằng mã, vào, đặt lệnh, xếp hạng sau phiên, kết thúc, tổng kết | Chờ nhóm beta |
| C. Giải tháng và lễ trao giải thật | Production | Cả vòng đời giải tháng: tạo, đăng ký, đóng băng bảng, kết thúc, admin trao thưởng, lịch lễ, nhắc lễ, lễ 10 phút | Chờ cuối tháng |

### A. Hội trường và kịch bản lễ (máy phát triển)

```bash
python scripts/ceremony_demo.py --people 30 --dry-run     # in sẽ tạo gì
python scripts/ceremony_demo.py --people 30               # tạo giải thử 2000-01, lễ sau 1 phút
python scripts/ceremony_demo.py --xoa                     # xóa mọi giải thử và tài khoản thử
```

Cần `python serve.py --no-llm` và `cd web && npm run dev`, mở link `http://localhost:3000/giai-dau/<mã>/le-trao-giai` ở cuối kết quả lệnh tạo. `--mo-phong` cho khán giả ảo vỗ tay và gửi cảm xúc, `--thuyet-minh azure` dựng giọng đọc thật ([contests.md](contests.md#lễ-thử)).

Ngày 09/12/2026 lệnh tạo chạy được với 30 người, 6 người nhận giải, 3 lời phát biểu đã duyệt, lễ 5 phút 0 giây. Lần chạy đầu gặp lỗi: biệt danh ngẫu nhiên bị bộ lọc từ ngữ chặn, đã sửa (`nicknames` bỏ tên bị `nickname_error` chặn, có test). Kịch bản tối đa 10 phút khi có đủ giải thưởng; giới hạn 600 giây có test ở `tests/test_ceremony_show.py`. Phần hội trường 3D và âm thanh trong trình duyệt chưa xem lại lần này.

### B. Giải nhóm với người thử (production)

Giải nhóm ([private-league.md](private-league.md)) không cần admin và chạy được ngay trong tuần beta; lễ trao giải chỉ có ở giải tháng. Người điều phối tạo một giải nhóm tên "Beta Paper2Pro", thể thức Lợi nhuận, và gửi mã mời `MML-XXXXXX` vào nhóm Telegram beta.

| Ngày | Việc | Kiểm tra |
|---|---|---|
| Ngày 1 | Tạo giải, gửi mã mời; mỗi người vào bằng mã, đồng ý luật, đặt biệt danh | Vào được, trang `/giai-dau/vao/<mã>` đúng; người ngoài nhập sai mã bị từ chối, giới hạn tần suất hoạt động |
| Ngày 1–5 | Đặt lệnh trong tài khoản giải | Lệnh khớp như Đầu tư giả lập; bảng tạm không lộ tài sản; thả cảm xúc, câu chọn sẵn ở bảng tin |
| Mỗi chiều | `scripts/contest.py rank` chạy (timer 17:00) | Bảng xếp hạng sau phiên có Paper2Pro Score, huy hiệu; thông báo chuông tới thành viên |
| Ngày cuối | Chủ giải kết thúc sớm hoặc hết phiên cuối; `close` | Không có người thắng (giải nhóm không giải thưởng); tổng kết `summary` hiện thương vụ tốt nhất, bài học nhóm; thẻ chia sẻ |
| Sau đó | Mời lại nhóm cũ (`rematch`) | Giải mới tạo được, mã mời mới |

Mục tiêu: 20+ người, ít nhất một giải chạy hết vòng đời không lỗi. Ghi lỗi nào gặp qua nút góp ý (có mã theo dõi, phản hồi trong 24 giờ).

### C. Giải tháng và lễ trao giải thật

Giải tháng tạo tự động ngày 20 hằng tháng (timer `wyckoff-contest-create`). Dùng giải tháng 12/2026 cho nhóm beta, cần trước khi kết thúc giải:

1. Admin đặt lịch lễ ở `/quan-tri`, Duyệt giải, mục Lễ trao giải (chỉ đặt được sau khi giải kết thúc, giờ lễ cách lúc đặt ít nhất 30 phút).
2. Duyệt lời phát biểu của 3 hạng đầu, chọn nhạc, chạy `python scripts/contest.py narrate --code 2026-12 --tts azure` (cần `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`).
3. Trao thưởng ở bảng phiên cuối (cộng gói, đánh dấu `granted_at`, email): với giải thử nội bộ, chỉ trao thưởng cho tài khoản thử hoặc nhóm nội bộ.
4. Mời nhóm beta xem lễ, bấm Nhắc tôi; kiểm tra email, Telegram nhắc lễ 60 phút trước (`wyckoff-contest-remind.timer`).
5. Chạy lễ đủ 10 phút với ít nhất 10 người có mặt: vỗ tay, cảm xúc, tạm dừng và chạy tiếp của admin, xem lại, màn điện thoại.

Tiêu chí đạt: lễ chạy từ đầu đến hết, không lỗi JavaScript (Application Insights, [monitoring.md](monitoring.md)), không giật âm thanh, bảng công bố đúng thời điểm, người thắng nhận đúng gói.

## Rủi ro cần để ý

- Gói thưởng giải tháng cộng ngày dùng thật; không trao cho tài khoản ngoài nhóm thử.
- Lễ phụ thuộc Azure Speech cho thuyết minh; không có khóa thì lễ chạy không giọng đọc, ghi nhận như lỗi cấu hình chứ không phải lỗi lễ.
- Kịch bản lễ chạy theo giờ máy chủ; nếu dùng `--mo-phong` ở máy local, không dùng cho production (script chỉ chạy với Postgres local).
