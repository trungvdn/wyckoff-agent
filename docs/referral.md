# Mở tài khoản thật qua link giới thiệu

Roadmap #87. Màn hình **Chuyển sang tài khoản thật** trong Đầu tư giả lập (#85): người đã có tài khoản chứng khoán thì kết nối DNSE (#19); người chưa có thì mở tài khoản eKYC tại công ty chứng khoán (CTCK) đối tác qua link giới thiệu có mã của ứng dụng. Đây là nguồn thu: hoa hồng mở tài khoản trả qua mạng tiếp thị liên kết, sau đó qua hợp đồng trực tiếp với CTCK.

Kế hoạch trình và người dùng chốt ngày 22/11/2026 ([Quyết định](#quyết-định)). Mockup: chọn phương án A (hai nhánh cạnh nhau, đối tác dạng danh sách, công bố hoa hồng dưới danh sách) trong hai phương án vẽ trong phiên Claude Code, chưa đăng; phương án B (hành trình ba bước, thẻ "Bạn đã tập") không chọn.

## Nguyên tắc

- **Trung lập** (tạm tắt phần mô tả từ 28/11/2026: người dùng thử mô tả có ưu điểm như "Thị phần #1", "eKYC 3 phút", "Miễn phí giao dịch trọn đời" trong `config/partners.yaml`; thứ tự theo tên giữ nguyên; bật lại bằng cách đổi `description` về dòng trung lập): đối tác xếp theo tên, không có chữ "tốt nhất", "nên chọn". Không gắn lời mời mở tài khoản vào kết quả phân tích mã hay lãi lỗ giả lập (không có câu kiểu "Bạn lãi 18%, mở tài khoản thật ngay"). Cùng tinh thần bất biến 6: không khuyến nghị.
- **Công bố hoa hồng:** hộp có câu "Mamola nhận hoa hồng khi bạn mở tài khoản qua các link này" (dòng cuối hộp từ 28/11/2026).
- **Không gửi dữ liệu cá nhân:** mã theo dõi gắn vào link (sub ID) là token ngẫu nhiên, không phải email, tên đăng nhập hay `user_key`. Không đưa dữ liệu cá nhân vào tham số URL.
- **eKYC ở phía CTCK:** link mở trang eKYC của CTCK trong tab mới; chụp CCCD, nhận diện khuôn mặt diễn ra hoàn toàn ở đó. Server của ứng dụng không nhận ảnh CCCD hay dữ liệu sinh trắc học.
- **Chưa nhúng SDK eKYC:** nhúng SDK đưa dữ liệu sinh trắc học qua giao diện của ứng dụng, kéo theo trách nhiệm theo Nghị định 13/2023, cần hợp đồng trực tiếp và đánh giá bảo mật (#82). Chỉ cân nhắc khi đối tác ký trực tiếp yêu cầu và đã có kết luận pháp lý (#48).

## Tạm ẩn với người dùng thường

Từ 01/12/2026 (roadmap #96) nút Mở tài khoản thật ẩn với mọi người dùng trừ admin, cho tới khi đăng ký xong link tiếp thị liên kết với các đối tác (#97). Cờ `WYCKOFF_REFERRAL_OPEN` (mặc định tắt) bật lại cho cả người dùng thường. Khi tắt, `/api/partners` trả danh sách rỗng, `eligible` và `banner` đều `false` nên giao diện không vẽ menu trái, hàng đầu trang, banner hay dòng cuối trang Đầu tư giả lập; `/api/partners/go/{mã}` trả 404. Admin vẫn thấy đầy đủ để kiểm tra luồng.

## Pháp lý

Chưa có kết luận việc nhận hoa hồng giới thiệu khách mở tài khoản chứng khoán có bị xem là môi giới hay tư vấn đầu tư chứng khoán không có phép (Luật Chứng khoán 2019) hay không; câu hỏi gộp vào #48. Người dùng quyết định bật link thật ngay, không chờ kết luận (22/11/2026). Có kết luận bất lợi thì tắt bằng config (`enabled: false` cho từng đối tác hoặc `referral.enabled: false`), không cần deploy code.

Hoa hồng do mạng tiếp thị liên kết hoặc CTCK trả cho chủ hệ thống; đăng ký publisher, hóa đơn, thuế là việc của chủ hệ thống, không phải việc code.

## Màn hình Chuyển sang tài khoản thật

Đường dẫn `/dau-tu-gia-lap/tai-khoan-that`, mọi người dùng đã đăng nhập.

| Nhánh | Nội dung |
|---|---|
| Đã có tài khoản chứng khoán | Nút Kết nối DNSE (#19, `/tai-khoan/ket-noi`) để đồng bộ danh mục vào Nắm giữ. Ghi rõ hiện chỉ hỗ trợ DNSE |
| Chưa có tài khoản | Thẻ từng CTCK đối tác (xếp theo tên): tên, logo, một dòng mô tả do đối tác cung cấp, ghi chú "Đồng bộ danh mục được" với đối tác có API ứng dụng hỗ trợ (hiện chỉ DNSE), nút "Mở tài khoản tại …", dòng công bố hoa hồng |
| Trước khi đầu tư thật | Danh sách ngắn: T+2, phí và thuế, giá trần sàn, rủi ro mất vốn; mỗi dòng dẫn tới bài học liên quan trong khóa học |

**Chỉ hiện với người dùng đều đặn** (người dùng chốt 30/11/2026): người mới đăng ký không thấy lời mời ở bất kỳ chỗ nào dưới đây. Điều kiện (`referral.eligibility` trong `config/partners.yaml`, đọc lại khi file đổi): đủ **4 ngày khác nhau** mở trang Đầu tư giả lập trong **30 ngày** gần nhất (đếm từ `paper_events` loại `open`, mỗi ngày một dòng nên mở nhiều lần vẫn là 1) và ít nhất **1 lệnh khớp** ở tài khoản tập luyện (không tính giải đấu). Admin luôn thấy. API trả `eligible`; giao diện ẩn khi `eligible` false (`web/lib/referral.ts`). Route `/api/partners/go/*` không đổi.

**Chỗ dẫn tới màn hình:**

| Vị trí | Khi nào hiện |
|---|---|
| Dòng cuối trang Đầu tư giả lập | Luôn hiện, nút "Chuyển sang tài khoản thật" (thay nút Kết nối DNSE trong mockup #85) |
| Banner trên trang Đầu tư giả lập | Một lần sau khi tài khoản tập luyện có 20 lệnh khớp; đóng thì 30 ngày sau mới hiện lại |
| Trang giải đấu đã kết thúc (#86) | Dòng nhỏ dưới kết quả, cho người đã tham gia |

Không hiện banner cho người đã kết nối DNSE.

## Giao diện

Bước 2, 3 làm ngày 28/11/2026 (nhánh `feat/87-mo-tai-khoan-that`). Thay cho màn hình riêng là hộp **Chuyển sang tài khoản thật** (`web/components/referral/OpenRealAccountModal.tsx`) với bố cục của [màn hình](#màn-hình-chuyển-sang-tài-khoản-thật) (người dùng chốt giữ dạng hộp), mở từ bốn chỗ:

| Chỗ | `vi-tri` | Hình thức |
|---|---|---|
| Tab Thật trong ô tài khoản giả lập ở thanh trên cùng; đáy ngăn kéo điện thoại (từ 22/12/2026, trước là nút riêng trên thanh) | `sidebar` | Tab chỉ hiện khi link giới thiệu mở cho người dùng; bấm Mở tài khoản thật thì mở hộp |
| Hàng đầu trang Đầu tư giả lập, mép phải cùng | `paper_account` | Link chữ, mọi tab |
| Dòng cuối trang Đầu tư giả lập | `paper_footer` | "Chuyển sang tài khoản thật" |
| Banner dưới hàng đầu trang Đầu tư giả lập | `paper_banner` | Khi đủ 20 lệnh khớp; nút Xem mở hộp, × đóng 30 ngày |
| Khung chuẩn bị tiền thật dưới chứng nhận Cấp 3 (#104) | `certificate` | Nút trong danh sách bốn việc cần chuẩn bị ([certificates.md](certificates.md#tấm-bằng-và-xác-minh)) |

Hộp có hai cột Đã có tài khoản (Kết nối DNSE) và Chưa có tài khoản (đối tác theo tên, nút "Mở tài khoản" mở tab mới với `rel="noopener noreferrer"`, dòng công bố hoa hồng). Thẻ Trước khi đầu tư thật của thiết kế gốc bỏ theo quyết định của người dùng (28/11/2026). Không có con số quảng cáo kiểu "eKYC 3 phút".

Không hiện với người chơi thử, khi `referral.enabled: false` hoặc không còn đối tác bật, và khi người dùng đã kết nối DNSE.

**Phần kết nối chỉ admin thấy** (người dùng chốt 28/11/2026): người dùng khác chưa có OAuth với CTCK (#47, #91) và không muốn nhập API key, secret vì sợ lộ, nên hộp thay cột Đã có tài khoản (Kết nối DNSE) bằng cột Mở tài khoản bằng CCCD (eKYC) và ẩn nhãn Đồng bộ danh mục với họ (`can_connect` của `/api/partners`). Mở lại khi có đối tác cung cấp OAuth. Chi tiết giao diện: [handoff-dashboard.md](handoff-dashboard.md#mở-tài-khoản-thật-87).

Chưa làm: dòng ở trang giải đã kết thúc; logo chính thức của đối tác (đang dùng chữ cái đầu vẽ bằng SVG theo màu `brand`).

## Đối tác và giai đoạn

| Giai đoạn | Nguồn link | Ghi chú |
|---|---|---|
| 0: dưới khoảng 3.000 người dùng | Chiến dịch CTCK trên Accesstrade và Adpia | Dùng cả hai mạng; cùng một CTCK có ở cả hai mạng thì chọn một trong config |
| 1: từ khoảng 3.000 – 5.000 người dùng | Link đối tác ký trực tiếp với 1 – 2 CTCK | Chuyển toàn bộ nút sang link trực tiếp |

- Cấu hình ở `config/partners.yaml` (đường dẫn khác qua `WYCKOFF_PARTNERS`): mỗi đối tác có `code`, `name`, `description`, `network` (`accesstrade`, `adpia`, `direct`), `url` (bắt buộc `https://`, chỗ `{sub_id}` để gắn token), `enabled`, `syncs` (đồng bộ danh mục được), `legal_name` (tên pháp lý đầy đủ, hiện trong tooltip của tên ngắn), `brand` (màu biểu tượng: `bg`, `fg`, `border` dạng `#RRGGBB` hoặc `#RRGGBBAA`, sai dạng thì báo lỗi cấu hình). Chưa có logo chính thức. Server đọc lại khi file đổi, không cần khởi động lại; cấu hình sai thì route báo lỗi. Hiện có một mục DNSE với link tạm `https://dnse.com.vn` (chưa có mã đối tác).
- Chuyển giai đoạn bằng tay: admin sửa config sau khi ký hợp đồng, không tự đổi theo số người dùng. Trang quản trị (#42) hiện số người dùng hoạt động (định nghĩa ở [paper-trading.md](paper-trading.md#đo-lường)) để biết lúc tới mốc.
- Chủ hệ thống tự đăng ký publisher trên Accesstrade, Adpia và chọn chiến dịch CTCK đang chạy; danh sách chiến dịch xem trong trang quản lý của từng mạng, chưa kiểm tra ở đây.
- Đối tác giai đoạn 1 không phải DNSE thì người mở tài khoản ở đó chưa đồng bộ danh mục được; thẻ đối tác ghi rõ, ưu tiên đối tác có API mà ứng dụng hỗ trợ.

## Luồng bấm và đo lường

1. Người dùng bấm "Mở tài khoản tại …". Trình duyệt gọi `/api/partners/go/<mã đối tác>?vi-tri=<chỗ đặt nút>`.
2. Server tạo token ngẫu nhiên, ghi `referral_clicks`, chuyển hướng (302) tới link của đối tác với token làm sub ID. Link thật không nằm sẵn trong trang.
3. Mạng tiếp thị liên kết hoặc đối tác báo kết quả:
   - qua postback tới `/api/partners/postback/<mạng>` (route công khai, kiểm chữ ký hoặc khóa bí mật của mạng, giới hạn tần suất), hoặc
   - admin nhập file đối soát CSV tải từ trang quản lý của mạng.
4. Kết quả ghi vào `referral_conversions` theo token: chờ duyệt, đã duyệt, từ chối, số tiền hoa hồng.

| Bảng | Cột chính |
|---|---|
| `referral_clicks` | token, `user_key`, đối tác, mạng, vị trí nút, thời gian |
| `referral_conversions` | token, mạng, mã giao dịch của mạng, trạng thái, hoa hồng (đồng), lúc nhận, lúc cập nhật |
| `referral_banner` | `user_key`, lần đóng banner gần nhất (không nhắc lại trong 30 ngày) |

- Không lưu dữ liệu cá nhân do mạng hay CTCK gửi về (tên, số điện thoại, số tài khoản): bộ nhận postback bỏ các trường đó trước khi ghi.
- Trang quản trị: lượt bấm theo vị trí nút và đối tác, tỷ lệ chuyển đổi, hoa hồng theo tháng và đối tác. Chỉ admin.
- Chỉ số Chuyển đổi của #85 tách thành hai: bấm mở tài khoản, và chuyển đổi được mạng hoặc đối tác xác nhận.

## API

| Route | Việc |
|---|---|
| `GET /api/partners` | Đã làm: đối tác đang bật (`code`, `name`, `legal_name`, `description`, `syncs`, `brand`, không có link), xếp theo tên; `connected` (đã kết nối DNSE); `can_connect` (chỉ admin: hiện phần kết nối, đồng bộ); `eligible` (đạt [điều kiện dùng đều đặn](#màn-hình-chuyển-sang-tài-khoản-thật) hoặc là admin); `banner` (chỉ khi `eligible`; đủ 20 lệnh đã khớp ở các tài khoản tập luyện, không tính giải đấu; chưa kết nối DNSE; chưa đóng trong 30 ngày) |
| `GET /api/partners/go/{partner}?vi-tri=` | Đã làm: ghi lượt bấm, chuyển hướng 302 (`Cache-Control: no-store`) tới link đối tác có sub ID; đối tác tắt hoặc không có thì 404, `vi-tri` ngoài danh sách thì 422 |
| `POST /api/partners/banner/dismiss` | Đã làm: đóng banner (204), ghi `referral_banner` |
| `POST /api/partners/postback/{network}` | Công khai, có chữ ký: nhận kết quả chuyển đổi |
| `GET /api/admin/referrals`, `POST /api/admin/referrals/import` | Admin: số liệu, nhập CSV đối soát |

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Tài liệu | File này, dòng #87 trong roadmap. Ngày 22/11/2026 |
| 2. Đối tác và chuyển hướng (xong 28/11/2026) | `wyckoff/partners.py`: đọc `config/partners.yaml`, token, `referral_clicks`, `/api/partners*`; test không gọi mạng (token không chứa dữ liệu cá nhân, đối tác tắt thì 404) |
| 3. Giao diện (một phần 28/11/2026: hộp Mở tài khoản thật, ba chỗ mở, [Giao diện](#giao-diện)) | Màn hình Chuyển sang tài khoản thật, banner sau 20 lệnh khớp, nút cuối trang Đầu tư giả lập; [handoff-dashboard.md](handoff-dashboard.md), test giao diện. Cần #85 có tài khoản và lệnh khớp |
| 4. Đối soát | Postback Accesstrade, Adpia (theo tài liệu của từng mạng), nhập CSV, số liệu ở trang quản trị |

## Quyết định

Người dùng chốt ngày 22/11/2026:

| Câu hỏi | Quyết định |
|---|---|
| Mạng tiếp thị liên kết giai đoạn 0 | Cả Accesstrade và Adpia |
| Thứ tự đối tác | Theo tên |
| Khi nào nhắc | Banner sau 20 lệnh khớp ở tài khoản tập luyện |
| Ai thấy lời mời (30/11/2026) | Chỉ người dùng đều đặn: 4 ngày mở trang trong 30 ngày và có ít nhất 1 lệnh khớp ở tài khoản tập luyện; người mới đăng ký không thấy. Ngưỡng ở config |
| Bật link trước khi có kết luận pháp lý (#48) | Bật; tắt được bằng config nếu kết luận bất lợi |
| SDK eKYC | Chưa nhúng; chỉ dùng link mở trang eKYC của CTCK (theo kế hoạch, người dùng không đổi) |
| Đề xuất hộp Mở tài khoản thật, chỗ đặt nút (28/11/2026) | Duyệt bản gộp: giữ `config/partners.yaml` và chuyển hướng qua server thay cho biến `NEXT_PUBLIC_BROKER_REFERRAL_URL` và `POST /api/referrals/track`; hộp thay tạm màn hình riêng; mở từ menu trái (thẻ viền thường), hàng đầu và cuối trang Đầu tư giả lập; không đặt nút trong khóa học, không quảng cáo "eKYC 3 phút" |
