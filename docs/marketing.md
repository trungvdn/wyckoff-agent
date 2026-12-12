# Marketing (#106)

Lập ngày 10/12/2026. Chốt cùng ngày: giai đoạn đầu người sáng lập **đăng tay hằng tuần**, chưa trả phí công cụ đăng bài. Sản phẩm: Paper2Pro.

## Mục tiêu

Tự viết, dựng và đăng nội dung giáo dục đầu tư lên Facebook, TikTok, YouTube; đo kết quả; rút kinh nghiệm để làm bài sau tốt hơn. Người sáng lập chỉ duyệt một lần mỗi tuần (khoảng 30 phút).

## Giới hạn đã kiểm tra

| Việc | Giới hạn | Cách xử lý |
|---|---|---|
| Tạo kênh | Cần số điện thoại, email, mật khẩu, chấp nhận điều khoản | Người sáng lập tự tạo; chuẩn bị sẵn tên, mô tả, ảnh đại diện, ảnh bìa, checklist |
| TikTok API | Công cụ chỉ đăng lên tài khoản của chính mình không được chấp nhận duyệt; chưa duyệt thì bài chỉ riêng tư; người dùng phải đồng ý trước khi gửi; không chèn logo, watermark, link quảng bá khi đăng qua API ([quy định](https://developers.tiktok.com/doc/content-sharing-guidelines)) | Không tự viết tích hợp. Đăng qua công cụ đã được duyệt (ví dụ Buffer), bản video TikTok không logo |
| YouTube API | Dự án API chưa qua kiểm toán: video bị khóa riêng tư ([tài liệu](https://developers.google.com/youtube/v3/docs/videos/insert)) | Đăng qua công cụ đã được duyệt; đọc số liệu bằng YouTube Analytics API |
| Facebook Page | Đăng lên Page của mình bằng app ở chế độ phát triển nhiều khả năng được, chưa xác nhận ([Pages API](https://developers.facebook.com/docs/pages-api)) | Giai đoạn đầu đăng chung qua một công cụ |

Việc còn phải xác nhận trước khi trả tiền: gói Buffer có API đăng đủ ba nền tảng, giá, và cách xử lý logo TikTok.

## Ràng buộc nội dung

- Không nêu mã nên mua, bán, giữ; không cam kết lợi nhuận (nguyên tắc ở [roadmap](roadmap.md)). UBCKNN đã xử phạt đơn vị đăng khuyến nghị khi chưa được cấp phép.
- Dự án đang là MVP nội bộ, chưa được hiển thị công khai dữ liệu thị trường (roadmap, mục Giai đoạn dự án): hình và video chỉ dùng mã `DEMO` hoặc biểu đồ vẽ minh họa.
- Nội dung do AI tạo (giọng đọc, hình) gắn nhãn theo quy định của nền tảng; luật Việt Nam cần luật sư xác nhận cùng #48.
- Không tự like, bình luận, theo dõi hàng loạt, không mua follower. Không đăng tự động vào nhóm Facebook.
- Không đưa dữ liệu người dùng vào nội dung.
- Link dẫn về đâu: chỉ gắn khi người lạ đăng ký hoặc chơi thử được. Hiện nếu chưa mở thì kênh chạy để gây dựng người theo dõi.

## Thiết kế

Chạy trên máy phát triển (đã có Remotion, Gemini; VM không đủ RAM để render). Bảng dưới là đích đến; giai đoạn 1 chỉ có phần Sản xuất và kiểm tra tuân thủ.

| Vai | Làm gì | KPI chịu trách nhiệm |
|---|---|---|
| Biên tập | Chọn chủ đề, viết kịch bản và caption từ tài liệu khóa học | Tỷ lệ bài được duyệt không phải sửa |
| Sản xuất | Dựng video 9:16 (dùng lại `scripts/dung_video.py`), ảnh bài viết | Giữ chân 3 giây đầu, xem hết |
| Phân tích | Thu số liệu sau 24 giờ và 7 ngày, ghi bài học, đề xuất thử nghiệm tuần sau | View, follower theo tháng |

Kiểm tra tuân thủ không dùng agent: code chặn từ khóa hô mua bán, cam kết lợi nhuận; cảnh báo mã cổ phiếu, nhắc tới app để người duyệt xem.

### Ghi nhớ và học

- Mỗi bài lưu: chủ đề, kiểu hook, định dạng, độ dài, giờ đăng, kịch bản, số liệu theo mốc.
- Sổ bài học: mỗi kết luận kèm số bài làm bằng chứng; dưới 5 bài thì chỉ là giả thuyết.
- Mỗi tuần: khoảng 70% theo công thức đang tốt, 30% thử mới, mỗi thử nghiệm đổi một yếu tố.
- So với trung vị của chính kênh, không so với một bài viral.

### Duyệt

Đăng tay nên bước duyệt chính là lúc xem thư mục gói tuần: sửa caption, bỏ bài, rồi hẹn giờ đăng. Bài bỏ ghi lý do vào cột `ghi_chu` của `so-lieu.csv`.

## KPI

Agent không bảo đảm được view hay follower; KPI dùng để điều chỉnh. 4 tuần đầu chỉ đo để lấy mốc, chưa đặt chỉ tiêu. Số dưới đây là giả định, sửa sau khi có mốc.

| Chỉ số mỗi tháng | Tháng 2 | Tháng 3 | Tháng 6 |
|---|---|---|---|
| Video ngắn đã đăng | 16 | 20 | 20 |
| Tổng view ba kênh | 10.000 | 30.000 | 150.000 |
| Follower mới ba kênh | 150 | 500 | 2.000 |
| Tỷ lệ tương tác trên view | 3% | 4% | 5% |

Chỉ số quyết định cuối cùng: số đăng ký và kích hoạt đến từ link của từng kênh (khi đã mở).

## Giai đoạn

| Giai đoạn | Nội dung | Xong khi |
|---|---|---|
| 0 (người sáng lập, 1 buổi) | Tạo ba kênh | Đăng tay được một video thử lên cả ba |
| 1 | Gói nội dung hằng tuần: video dọc, caption, kiểm tra tuân thủ, lịch đăng, bảng ghi số liệu | Một tuần duyệt và hẹn giờ đăng trong 30 phút |
| 2 | Đọc bảng số liệu, sổ bài học, báo cáo KPI tuần | Báo cáo đầu tiên nêu được giữ gì, bỏ gì |
| 3 | Viết nội dung mới bằng LLM; cân nhắc tự đăng qua công cụ đã được duyệt | Đăng tay tốn quá 30 phút mỗi tuần |

## Gói nội dung hằng tuần (giai đoạn 1)

```powershell
python scripts/marketing_week.py --render
```

- Lấy tiếp 4 bài chưa dùng trong danh sách `bai`; không gọi LLM, không đọc lại giọng. Mới có 5 bài đã dựng bản dọc (Phân tích cơ bản 1.1–1.4, Nhập môn 4.1): còn 19 bài khóa Nhập môn cần kiểm tra bố cục dọc rồi thêm vào.
- Video 9:16 cắt trước cảnh đáp án để người xem bình luận; đáp án nằm trong file để trả lời sau 24 giờ.
- Ra `output/marketing/<ngày thứ Hai>/`: video, `bai-dang.md` (caption, 2 bài câu hỏi cho Facebook, cảnh báo cần xem), `so-lieu.csv`.
- Cấu hình giờ đăng, hashtag, từ bị chặn: `config/marketing.yaml`. Giờ đăng là giả định ban đầu.
- Hẹn giờ bằng Meta Business Suite, TikTok Studio, YouTube Studio.
- Bài đã dùng ghi ở `data/marketing/history.json`. Chạy lại cùng tuần không lấy bài mới.

Nhịp đề xuất: 4–5 video ngắn và 2 bài viết mỗi tuần (khớp mục 2.3 của [lộ trình ra mắt](launch-roadmap.md)).

## Phong cách video Tranh kể chuyện

Phong cách thứ ba cho video dọc 9:16, độc lập với code của video bài học (`src/lib/lesson.tsx`) và Sổ tay giấy: mỗi ý một
tranh hoạt hình toàn khung, cắt cảnh theo từ được đọc, tranh zoom chậm, phụ đề từng cụm 2 chữ in hoa viền đen, tiêu đề đỏ
đầu video, nhãn logo Paper2Pro góc trên, thẻ follow ở tranh cuối.

| Phần | File |
|---|---|
| Dòng thời gian (âm thanh nối cảnh, tranh bắt đầu ở cụm từ `cue`) | `remotion/src/cartoon/timeline.ts` |
| Dựng video, phụ đề, logo, thẻ follow | `remotion/src/cartoon/CartoonVideo.tsx`, màu và font ở `look.ts` |
| Danh sách tranh của một bài (cảnh, cụm từ, mô tả) | `remotion/public/cartoon/<bài>/shots.json`, tranh ở `img/NN.png` (không commit) |
| Tạo tranh bằng Gemini API (cần dự án đã bật thanh toán) | `scripts/cartoon_images.py <bài> [--only 1 2] [--force]` |

Composition mẫu `Tranh-CoBan-1-1` dùng giọng đọc của bản mạng xã hội bài 1.1 (`public/co-ban/1-1-mxh/`). Tranh chưa có thì
khung đó hiện ô mô tả để xem nhịp cắt cảnh trước. Nhân vật là ba người Việt trẻ mô tả trong `style` của `shots.json`.

Kinh nghiệm khi tạo tranh bằng ứng dụng Gemini (tài khoản miễn phí, thử ngày 10/12/2026):

- Mở chat mới cho mỗi tranh; trong cùng một chat Gemini sửa lại tranh trước thay vì vẽ tranh mới.
- Lời nhắc ngắn (kiểu, nhân vật, cảnh); lời nhắc dài kèm cả bộ 47 tranh bị từ chối.
- Không vẽ tiền giấy, dùng tiền xu vàng: tranh có tiền giấy bị từ chối.
- Tài khoản miễn phí hết lượt sau khoảng 25 tranh, mở lại sau vài giờ.
- Ảnh tải về cỡ 756×1344; video tự phóng lên 1080×1920.
