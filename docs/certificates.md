# Chứng nhận năng lực đầu tư (#104)

Trang **Chứng nhận & Lộ trình thực chiến** ở `/hanh-trinh/chung-nhan` (nút Chứng nhận trên trang Hành trình). Ba cấp, mỗi cấp gồm tiêu chí luyện tập do server tính từ dữ liệu sẵn có và một bài thi tổng hợp do server chấm; đạt bài thi thì cấp chứng nhận kèm mã `MMA-YYYY-NNNNN`. Kế hoạch và mockup duyệt ngày 06/12/2026, nhánh `feat/104-giay-chung-nhan`.

Chứng nhận ghi nhận việc học và luyện tập trên tài khoản giả lập. Không phải chứng chỉ hành nghề của Ủy ban Chứng khoán Nhà nước, không phải lời khuyên mua bán; trang, tấm bằng và trang xác minh đều ghi rõ điều này.

## Ba cấp

| Cấp | Tên | Tiêu chí luyện tập | Bài thi |
|---|---|---|---|
| 1 | Nền Tảng Tài Chính Vững Vàng (Foundation Investor) | Mọi kiểm tra cuối chương khóa Phân tích cơ bản đạt từ 80%; 8 bài thực hành trên số liệu thật; Thám Tử Báo Cáo Tài Chính 5 lượt tìm đủ 3 dấu hiệu; Cân Định Giá 3 lượt đúng từ 4 câu | 35 câu từ quiz khóa Cơ bản, 45 phút, đạt từ 80/100 |
| 2 | Thực Hành Sóng Wyckoff (Wyckoff Practitioner) | Có chứng nhận Cấp 1; mọi kiểm tra cuối chương khóa Wyckoff đạt từ 80%; 10 bài tập đánh dấu sự kiện; Bắt Nhịp Sóng trung bình 5 lượt gần nhất từ 60%; Đấu Trường Nến Mù thắng 5 trận và từ 60% trong 10 trận gần nhất | 35 câu từ quiz khóa Wyckoff, 50 phút, đạt từ 80/100 |
| 3 | Nhà Đầu Tư Sẵn Sàng Thực Chiến (Market-Ready Investor) | Ba nhóm: **Điều kiện nền** (Cấp 2, 40 phiên có tài khoản Tập luyện, 1.000 Hạt Mầm), **Đặt lệnh hiệu quả** (40 lệnh khớp, tỷ lệ khớp từ 70%, ghi lý do vào lệnh, mua ở giá trần tối đa 5% lệnh mua), **Quản trị danh mục và rủi ro** (sụt giảm lớn nhất dưới 10%, tỷ trọng một mã tối đa 25%, mọi mã đang giữ có quy tắc Chốt lỗ, bán đúng hạn từ 90% lần quy tắc Chốt lỗ đạt, chưa từng bị bán giải chấp) | 20 câu từ ba khóa và 4 tình huống quản trị rủi ro (`config/cert_scenarios.json`), 60 phút, đạt từ 85/100 |

Ngưỡng là hằng số đầu `wyckoff/certificates.py`. Tiêu chí Đầu tư giả lập chỉ tính tài khoản Tập luyện hiện tại (không tính tài khoản giải). "Bán đúng hạn" là có lệnh bán khớp từ phiên quy tắc Chốt lỗ đạt tới hết phiên giao dịch kế tiếp; lần đạt được ghi ở bảng `paper_rule_hits` (`wyckoff/paper/store.py`, migration 11) lúc chấm quy tắc. Tiêu chí Call margin trong mockup đổi thành "chưa từng bị bán giải chấp" vì tin Call margin bị dọn sau 90 ngày.

## Bài thi

- Chỉ thi khi đủ tiêu chí của cấp. Đề trộn câu và thứ tự đáp án ở server, đáp án không gửi cho trình duyệt; bảng `cert_exam_attempts` giữ đề, giờ bắt đầu, hạn nộp.
- Đồng hồ chạy theo giờ server, đóng trang vẫn chạy; hết giờ trình duyệt tự nộp, nộp trễ quá 2 phút thì tính hết giờ (không đạt).
- Trượt thì thi lại sau 24 giờ, tối đa 3 lần mỗi cấp trong 7 ngày.
- Câu đã chọn lưu tạm trong `sessionStorage` theo lượt thi để tải lại trang không mất bài.
- Kết quả: điểm, con dấu khi đạt (như Thám Tử Báo Cáo Tài Chính), xem lại từng câu kèm giải thích.

Ngân hàng câu là quiz khóa học (`data/course/quiz/`, `data/course/co-ban/quiz/`, `data/course/nhap-mon/quiz/`, không commit) nên phải đồng bộ lên server bằng `scripts/sync_course.py`. Ngân hàng ít hơn số câu của đề thì bắt đầu thi trả 409.

## Tấm bằng và xác minh

- Bảng `user_certificates` (mỗi người một dòng mỗi cấp): mã, ngày cấp, điểm thi, 3 số đo lúc cấp, họ tên in trên bằng (tối đa 40 ký tự), `show_name`.
- Hộp Xem & Tải Chứng Nhận: sửa họ tên, tải PNG (`html-to-image`), chia sẻ Facebook, LinkedIn bằng link xác minh. Chữ Be Vietnam Pro và Playfair Display (`web/lib/certFonts.ts`).
- Trang xác minh công khai `/chung-nhan/<mã>` (API `/api/share/cert/{code}`, không cần đăng nhập): cấp, mã, ngày cấp, điểm, số đo. Họ tên chỉ hiện khi người nhận bật "Hiện họ tên ở trang xác minh"; mã cấp tuần tự nên mặc định ẩn.
- Cấp chứng nhận thì có tin chuông nhóm Hành trình, loại `certificate`.
- Dưới chứng nhận Cấp 3 có khung chuẩn bị tiền thật: bốn việc (tiền nhàn rỗi, chia nhỏ vốn, đặt cắt lỗ, công ty chứng khoán là thành viên VSDC) và nút mở hộp Chuyển sang tài khoản thật (vị trí `certificate`, [referral.md](referral.md)), chỉ khi bật mở tài khoản thật.

## Xem trước cho admin

`WYCKOFF_CERT_DEV=1` và tài khoản admin: nút "[Test] Mở khóa toàn bộ chứng nhận" chuyển vòng trạng thái chưa đạt, đủ điều kiện thi, đã cấp (`?xem-truoc=ready|issued`); thi thử bằng `?xem-truoc=1` ở trang thi. Chế độ này không ghi chứng nhận, không gửi chuông.

## API

| Route | Việc |
|---|---|
| `GET /api/certificates?xem-truoc=` | Ba cấp, tiêu chí, trạng thái bài thi, chứng nhận |
| `POST /api/certificates/{cấp}/exam` | Bắt đầu hoặc tiếp tục lượt thi đang mở; thân `{preview}` |
| `GET /api/certificates/exams/{id}` | Đề của lượt đang mở hoặc kết quả |
| `POST /api/certificates/exams/{id}/submit` | Nộp `{answers}`, chấm, cấp chứng nhận khi đạt |
| `PATCH /api/certificates/{cấp}` | Sửa `print_name`, `show_name` |
| `GET /api/share/cert/{mã}` | Xác minh công khai |

## Kiểm thử

`tests/test_certificates.py`: người mới, chặn thi khi chưa đủ tiêu chí, đề không lộ đáp án, tiếp tục lượt đang mở, đạt thì cấp mã và chuông, trượt chờ 24 giờ và 3 lần mỗi tuần, nộp trễ, đáp án sai dạng, tách người dùng, ẩn họ tên ở trang xác minh, xem trước không ghi, đọc ngân hàng câu, ngân hàng thiếu câu, đường NAV và tỷ trọng, tiêu chí Cấp 3, bán đúng hạn.
