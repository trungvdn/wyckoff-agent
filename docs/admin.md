# Trang quản trị

Roadmap #42. Trang `/quan-tri` cho admin: xem người dùng, gói, hạn dùng, doanh thu, lượt dùng và chi phí Agent; khóa, mở khóa hoặc gia hạn tài khoản bằng tay. Mọi thao tác ghi vào nhật ký.

## Ai vào được

- Admin trong `.env` (`WYCKOFF_AUTH_USER`), tài khoản có `role = admin`, hoặc máy chủ chưa bật đăng nhập (chạy trên `127.0.0.1`).
- Người khác: API trả 403 `{detail, code: "admin_required"}`, trang hiện "Trang này chỉ dành cho admin". Menu trái chỉ hiện mục Quản trị cho admin (biểu tượng khiên; trên màn hình hẹp chỉ có biểu tượng, cạnh nút Đăng xuất).

## Trang

| Khối | Nội dung |
|---|---|
| Tổng quan | Bốn ô: số tài khoản (đang dùng, chưa xác minh, bị khóa); số người có gói còn hạn (sắp hết hạn trong 3 ngày); doanh thu tháng này so với tháng trước, kèm tiền thử của cổng giả lập; chi phí Agent tháng này và hôm nay (USD) |
| Yêu cầu mã mời | Yêu cầu chờ duyệt (xin sớm nhất trước) và 10 yêu cầu đã xử lý gần nhất: email, thời điểm xin, trạng thái, ai xử lý. Nút Duyệt, Từ chối (#59, [accounts.md](accounts.md#mã-mời-qua-email)) |
| Góp ý | Góp ý từ nút Cáo Mầm (#99): chưa phản hồi lên đầu, mỗi góp ý có mã `#id`, loại, điểm, trang, nguồn (tài khoản hay chơi thử), email liên hệ, trạng thái. Lọc Chưa phản hồi hoặc Tất cả gần đây (40 góp ý). Nút Đã nhận, Đã sửa, Không sửa, Mở lại; góp ý `new` quá 24 giờ viền đỏ, nhãn Quá hạn ([feedback.md](feedback.md#trạng-thái-và-hạn-phản-hồi)) |
| Người dùng | Bảng: tài khoản, trạng thái, ngày đăng ký, lần đăng nhập gần nhất, gói, hạn dùng, đã trả, lượt hỏi Agent hôm nay và tháng này, chi phí LLM 30 ngày. Tìm theo email, lọc theo trạng thái tài khoản hoặc gói. Nút Chi tiết mở hộp chi tiết |
| Chi tiết người dùng | Gói hiện tại, hạn mức hỏi Agent còn lại, chi phí 30 ngày; bảng kỳ hạn (nguồn Thanh toán hay Cộng tay) và bảng đơn; các thao tác bên dưới |
| Doanh thu | Theo tháng (12 tháng gần nhất) và theo gói: doanh thu, số đơn, cột "Thử" cho đơn qua cổng giả lập |
| Lượt dùng và chi phí Agent | 30 ngày gần nhất theo ngày và theo model: lượt hỏi, lần diễn giải, lần gọi API, token, chi phí (cùng số với `scripts/llm_usage.py`) |
| Nhật ký quản trị | 50 thao tác gần nhất: thời điểm, admin, thao tác, tài khoản, chi tiết |
| Giải đấu | Mọi giải (#86): thời gian, trạng thái, số người, số người thắng đã cộng gói. Nút Duyệt mở bảng phiên cuối, xem lệnh, loại, trao thưởng ([contests.md](contests.md#giải-thưởng-giai-đoạn-a)), đặt lịch lễ trao giải, công bố bảng xếp hạng đang đóng băng ([contests.md](contests.md#lịch-lễ)) |
| Đầu tư giả lập | 8 tuần gần nhất (#85, [paper-trading.md](paper-trading.md#đo-lường)): người mới, kích hoạt, hoạt động 30 ngày, quay lại sau 7 và 30 ngày, phiên chơi thử và số thành tài khoản (#88, [trial.md](trial.md#đo-lường)); tỷ lệ kích hoạt chung. Chỉ số đếm, không danh sách người dùng |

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
