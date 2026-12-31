# Trang quản trị

Roadmap #42. Trang `/quan-tri` cho admin: xem người dùng, gói, hạn dùng, doanh thu, lượt dùng và chi phí Agent; khóa, mở khóa hoặc gia hạn tài khoản bằng tay. Mọi thao tác ghi vào nhật ký.

## Ai vào được

- Admin trong `.env` (`WYCKOFF_AUTH_USER`), tài khoản có `role = admin`, hoặc máy chủ chưa bật đăng nhập (chạy trên `127.0.0.1`).
- Người khác: API trả 403 `{detail, code: "admin_required"}`, trang hiện "Trang này chỉ dành cho admin". Mục Quản trị trong bảng tài khoản ở thanh trên cùng chỉ hiện cho admin.

## Trang

Từ 31/12/2026 khu quản trị có khung riêng (`web/components/admin/AdminShell.tsx`): menu trái chia bốn nhóm thay thanh điều hướng của ứng dụng, cuối menu là Về ứng dụng (quay lại trang đang xem trước đó). Màn hẹp hơn 820px menu thành hàng ngang cuộn được. Đầu trang có tên mục, nhãn cổng giả lập, nút đổi Sáng / Tối (lưu như ở Cài đặt) và ô tìm tài khoản theo email (gõ thì mở trang Người dùng; từ khóa không vào đường dẫn). Số trên nền vàng ở menu là số việc chờ.

| Trang | Đường dẫn | Nội dung |
|---|---|---|
| Tổng quan | `/quan-tri` | Bốn số: tài khoản, gói còn hạn, doanh thu tháng này (so với tháng trước, hoặc tiền thử khi dùng cổng giả lập), chi phí Agent tháng này. Bấm số nào thì biểu đồ bên dưới đổi theo: tài khoản mới 30 ngày, gói hết hạn 30 ngày tới, doanh thu 12 tháng, chi phí 30 ngày. Cần xử lý: 5 việc gấp nhất (góp ý quá hạn, giải chờ duyệt, yêu cầu mã mời xin sớm nhất trước, góp ý còn hạn). Thao tác gần đây: 5 dòng nhật ký mới nhất |
| Nhật ký | `/quan-tri/nhat-ky` | 50 thao tác gần nhất: thời điểm, admin, nhóm, thao tác; lọc theo nhóm Gói, Tài khoản, Mã mời, Góp ý, Giải đấu |
| Người dùng | `/quan-tri/nguoi-dung` | Bảng 10 dòng mỗi trang: tài khoản và ngày đăng ký, trạng thái, gói, hạn dùng, đã trả, lượt hỏi Agent tháng này, chi phí 30 ngày. Lọc Đang dùng, Sắp hết hạn, Chờ mã mời, Chưa xác minh, Bị khóa. Bấm một dòng mở ngăn chi tiết: gói, tiền đã trả và tiền thử, lần đăng nhập gần nhất, hạn mức hỏi Agent, kỳ hạn (nguồn Thanh toán, Cộng tay, Khách mời hay Giải đấu), đơn, nút Gia hạn (xem trước hạn mới) và Khóa / Mở khóa |
| Mã mời | `/quan-tri/ma-moi` | Số tài khoản đã kích hoạt trên trần `WYCKOFF_INVITE_CAP`; yêu cầu chờ duyệt (xin sớm nhất trước) và 10 yêu cầu đã xử lý gần nhất; nút Duyệt, Từ chối (#59, [accounts.md](accounts.md#mã-mời-qua-email)) |
| Góp ý | `/quan-tri/gop-y` | Góp ý từ nút Pip (#99): danh sách bên trái, nội dung bên phải. Chưa phản hồi thì ghi còn hoặc quá bao nhiêu giờ so với hạn 24 giờ. Lọc Chưa phản hồi hoặc Tất cả gần đây (40 góp ý). Nút Đã nhận, Đã sửa, Không sửa, Mở lại ([feedback.md](feedback.md#trạng-thái-và-hạn-phản-hồi)) |
| Doanh thu | `/quan-tri/doanh-thu` | Tháng này, tháng trước, 12 tháng, gói còn hạn; biểu đồ 12 tháng; bảng theo tháng và theo gói, cột Thử cho đơn qua cổng giả lập |
| Chi phí Agent | `/quan-tri/chi-phi-agent` | Chi phí tháng này, hôm nay, 30 ngày và lượt hỏi tháng này; biểu đồ 30 ngày; bảng theo model (lần gọi, token, chi phí, số lượt chưa có giá) và 5 tài khoản tốn nhất. Số từng ngày theo lượt hỏi, diễn giải, token xem bằng `scripts/llm_usage.py` |
| Đầu tư giả lập | `/quan-tri/dau-tu-gia-lap` | 8 tuần gần nhất (#85, [paper-trading.md](paper-trading.md#đo-lường)): người mới, kích hoạt, hoạt động 30 ngày, quay lại sau 7 và 30 ngày, phiên chơi thử và số thành tài khoản (#88, [trial.md](trial.md#đo-lường)). Chỉ số đếm, không danh sách người dùng |
| Giải đấu | `/quan-tri/giai-dau` | Mọi giải (#86), chọn một giải (mặc định giải chờ duyệt) để xem bảng phiên cuối, xem lệnh của một người, loại, trao thưởng ([contests.md](contests.md#giải-thưởng-giai-đoạn-a)), đặt lịch lễ trao giải, duyệt lời phát biểu, công bố bảng xếp hạng đang đóng băng ([contests.md](contests.md#lịch-lễ)) |

Số liệu tải một lần cho cả khung; đổi mục hoặc xong một thao tác thì tải lại phía sau.

Số và ngày theo kiểu Việt Nam; chi phí USD hiện 4 chữ số thập phân khi nhỏ hơn 1.

## Thao tác

Mỗi thao tác có bước xác nhận trên giao diện và API cần thân JSON `{confirm: true}`.

| Thao tác | Kết quả |
|---|---|
| Khóa | `status = locked`, xóa mọi phiên của tài khoản (đăng xuất ngay), không đăng nhập lại được. Không khóa được chính mình hay tài khoản admin |
| Mở khóa | Về `active` nếu đã xác minh email (hoặc là admin), ngược lại về `pending` |
| Duyệt yêu cầu mã mời | Tạo mã gắn email (dùng 1 lần, hạn 48 giờ, kèm gói Khách mời 7 ngày) và gửi email cho người xin. Admin không thấy mã |
| Từ chối yêu cầu mã mời | Không gửi gì; người đó xin lại cũng không tạo yêu cầu mới |
| Xem lệnh giải đấu | Lệnh trong tài khoản giải của một người; chỉ đọc nhưng là dữ liệu riêng nên ghi nhật ký, không cần xác nhận |
| Loại, bỏ loại khỏi giải | Lý do bắt buộc khi loại; người thắng chọn lại; không làm được sau khi đã cộng gói |
| Trao thưởng giải | Cộng gói (`source = contest`) cho người thắng chưa nhận, gửi email; giải chuyển sang Đã trao thưởng |
| Đổi trạng thái góp ý | `new`, `ack`, `fixed`, `wontfix`; lần đầu rời `new` ghi lúc phản hồi; ghi nhật ký (`feedback_status`, mục tiêu `#id`) |
| Gia hạn | Chọn gói và số ngày (để trống thì dùng số ngày của gói, 1 đến 3.650). Cộng theo cùng quy tắc nối tiếp hạn dùng như `scripts/grant_plan.py` (`BillingStore.grant`), nguồn `manual`, không tạo đơn hay phiếu thu |

Nhật ký (`admin_log`) ghi người làm, thao tác, tài khoản (email người xin với yêu cầu mã mời) và chi tiết (trạng thái mới; tên gói, số ngày, từ, đến; số ngày khách mời).

## Doanh thu

- Chỉ cộng đơn `paid`, theo tháng của ngày thanh toán (`paid_at`).
- Đơn qua cổng giả lập (`sandbox`) không tính vào doanh thu, đếm riêng ở cột "Thử".
- Cộng tay không có đơn nên không vào doanh thu.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/admin` | `today`, `auth_enabled`, `gateway`, `overview`, `users`, `revenue` (`months`, `plans`, `gateways`), `usage` (`days`, `models`, 30 ngày), `plans`, `log`, `invite_requests` (không có mã), `guest` (`name`, `days`, `code_hours`, hoặc `null`), `paper` (`weeks[]`, `opened`, `activated`, `activation_pct`, `conversion` luôn `null`), `feedback` (`items[]`, `waiting`, `overdue`, `sla_hours`) |
| GET | `/api/admin/users/{login}` | `subscription`, `periods` (mới nhất trước), `orders`, `quota` (như `/api/usage`), `usage` (30 ngày theo ngày); 404 khi không có tài khoản |
| POST | `/api/admin/users/{login}/lock`, `/unlock` | `{confirm: true}` → `{login, status}`; 422 khi tự khóa mình hoặc khóa admin |
| POST | `/api/admin/users/{login}/grant` | `{plan_id, days?, confirm: true}` → `{period, subscription}`; 422 khi gói không có |
| POST | `/api/admin/invite-requests/{id}/approve`, `/reject` | `{confirm: true}` → yêu cầu sau khi xử lý; 404 khi không có, 409 khi đã xử lý |
| POST | `/api/admin/feedback/{id}/status` | `{status, confirm: true}` → `{id, status, answered_at}`; 422 khi trạng thái lạ hoặc thiếu `confirm`, 404 khi không có góp ý |
| GET, PUT, POST | `/api/admin/contests*` | Giải đấu (#86): danh sách, bảng phiên cuối, lệnh, loại, trao thưởng, lịch lễ, công bố bảng ([contests.md](contests.md#api)) |

Mọi route trả 403 `admin_required` với người không phải admin.

## Dữ liệu

- `wyckoff/admin.py` (`AdminStore`) chỉ đọc bảng tài khoản (`auth`), đơn và kỳ hạn (`billing`), `llm_usage` (#41); thẻ Đầu tư giả lập đọc `paper_events` và ngày khớp đầu của từng người (`wyckoff/paper/metrics.py`); không đọc danh mục, quy tắc, bộ lọc hay cảnh báo của người dùng. API không trả mật khẩu băm.
- Bảng mới `admin_log` (phần dữ liệu `admin`): `created`, `actor`, `action` (`lock`, `unlock`, `grant`, `invite_approve`, `invite_reject`; giải đấu #86: `contest_orders`, `contest_disqualify`, `contest_reinstate`, `contest_award`, `contest_ceremony`, `contest_ceremony_cancel`, `contest_reveal`, `contest_ceremony_pause`, `contest_ceremony_resume`, `contest_speech` duyệt hoặc ẩn lời phát biểu ở lễ), `target`, `detail` (JSON).
- Bảng `accounts` thêm cột `last_login` (cập nhật mỗi lần tạo phiên; tài khoản chưa đăng nhập lại sau khi nâng cấp thì để trống).

## Còn lại

- Sửa email, đặt lại mật khẩu thay người dùng, xóa tài khoản, hoàn tiền.
- Tạo mã mời không gắn email trên giao diện (hiện dùng `scripts/invite.py`); duyệt lại yêu cầu đã từ chối.
