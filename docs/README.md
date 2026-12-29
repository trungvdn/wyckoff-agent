# Mục lục tài liệu theo giai đoạn

Dùng file này để biết đang ở đâu và đọc gì tiếp. Giai đoạn theo [launch-roadmap.md](launch-roadmap.md) (4 giai đoạn ra mắt): **hiện tại là giai đoạn 1, mục 1.3 Beta kín**. Phần cuối là tài liệu tra cứu theo tính năng, dùng ở mọi giai đoạn. Tên sản phẩm là **Paper2Pro** (nhiều tài liệu cũ còn chữ Mamola, chưa đổi hàng loạt).

## Bắt đầu từ đâu

| Muốn biết | Đọc |
|---|---|
| Kế hoạch ra mắt, cổng từng giai đoạn, chi phí, doanh thu | [launch-roadmap.md](launch-roadmap.md) |
| Danh sách tính năng, mã `#nn`, cái đã xong và đang làm | [roadmap.md](roadmap.md) |
| Quy tắc làm việc, kiến trúc, lệnh thường dùng | [CLAUDE.md](../CLAUDE.md) |
| Đưa thay đổi lên server | [release.md](release.md), [deploy.md](deploy.md) |
| Sự cố đang xảy ra | [runbook.md](runbook.md) |
| Việc cần làm mỗi ngày (có nhắc 07:00 trên lịch) | [viec-hang-ngay.md](viec-hang-ngay.md) |

## Giai đoạn 1: Tiền ra mắt (beta kín) · đang làm

Mục tiêu: hệ thống ổn, 200–300 người được mời dùng thử thật. Cổng sang giai đoạn 2: không còn lỗi nghiêm trọng 2 tuần liền, D7 retention ≥ 30%.

### 1.1 Niềm tin tối thiểu · xong

| Tài liệu | Nội dung |
|---|---|
| [legal.md](legal.md) | Điều khoản, quyền riêng tư, miễn trừ; ghi đồng ý theo phiên bản (văn bản ở `config/legal/`) |
| [subscription.md](subscription.md) | Gói đăng ký, phân quyền theo hạng gói, cổng thanh toán giả lập |
| [accounts.md](accounts.md) | Đăng ký, mã mời, kích hoạt, xác thực hai lớp |
| [trial.md](trial.md) | Chơi thử không cần đăng ký |

### 1.2 Bảo mật và vận hành · gần xong (còn sao lưu, diễn tập khôi phục)

| Tài liệu | Nội dung |
|---|---|
| [security-review.md](security-review.md) | Rà soát bảo mật ứng dụng, lỗi đã sửa |
| [runbook.md](runbook.md) | Xử lý sự cố, kiểm tra cấu hình VM |
| [backup.md](backup.md) | Sao lưu và khôi phục Postgres (cần diễn tập một lần) |
| [loadtest.md](loadtest.md) | Kiểm thử chịu tải 300 người |
| [database.md](database.md) | Postgres, migration, đổi khóa dữ liệu |

### 1.3 Beta kín · đang soạn xong, chờ chạy với người thật

Đọc theo thứ tự này:

| Bước | Tài liệu | Việc |
|---|---|---|
| 1. Kênh góp ý | [feedback.md](feedback.md), [admin.md](admin.md) | Nút góp ý, thẻ Góp ý ở quản trị, phản hồi trong 24 giờ, báo Telegram |
| 2. Khớp lệnh đúng | [paper-trading.md](paper-trading.md#đối-chiếu-độ-đúng) | Bộ mẫu tính tay, bản tính độc lập, `paper_verify.py` (chạy trên VM, ghi kết quả vào bảng) |
| 3. Kịch bản thử | [beta-test-script.md](beta-test-script.md) | Hành trình 5 bước gửi người thử, đo phễu |
| 4. Khảo sát (thay phỏng vấn) | [beta-survey.md](beta-survey.md), [beta-interview-guide.md](beta-interview-guide.md) | Form 17 câu trên Cognito, hướng dẫn phỏng vấn nếu gọi riêng vài người |
| 5. NPS và giải đấu thử | [beta-contest-rehearsal.md](beta-contest-rehearsal.md), [contests.md](contests.md), [private-league.md](private-league.md) | Ba lớp thử: hội trường, giải nhóm, giải tháng và lễ |

### 1.4 Dashboard hệ thống và hành vi · xong

| Tài liệu | Nội dung |
|---|---|
| [monitoring.md](monitoring.md) | Azure Monitor, sự kiện nghiệp vụ, phễu, cohort, cảnh báo job trễ |
| [llm-usage.md](llm-usage.md) | Chi phí LLM, hạn mức hỏi Agent, trần chi phí ngày |

## Giai đoạn 2: Ra mắt mềm · chưa bắt đầu

Mục tiêu: chiếm ngách sinh viên, nhân viên văn phòng mới học đầu tư. Cổng: 3.000 người dùng hoạt động tuần, ≥ 3% trả phí, D30 ≥ 20%.

| Mục | Tài liệu nên đọc trước |
|---|---|
| 2.0 Pháp lý | [legal.md](legal.md) (bản nháp cần luật sư rà), [subscription.md](subscription.md), [referral.md](referral.md), thể lệ ở [contests.md](contests.md) |
| 2.1 Định vị, thông điệp | [launch-roadmap.md](launch-roadmap.md#giai-đoạn-2--ra-mắt-mềm-soft-launch-đánh-chiếm-thị-trường-ngách), [course.md](course.md) |
| 2.3 Nội dung miễn phí | [course.md](course.md) (khóa học, video), [games.md](games.md) |
| 2.5 Người dùng mời người dùng | [referral.md](referral.md), [private-league.md](private-league.md), thẻ chia sẻ trong [contests.md](contests.md) |
| Đo | [monitoring.md](monitoring.md) (phễu, cohort), [journey.md](journey.md) |

## Giai đoạn 3: Bùng nổ · chưa bắt đầu

| Mục | Tài liệu |
|---|---|
| 3.1 Giải đấu mùa 1 | [contests.md](contests.md), [private-league.md](private-league.md), [certificates.md](certificates.md), [games.md](games.md) |
| 3.4 Sẵn sàng hệ thống | [loadtest.md](loadtest.md), [backup.md](backup.md), [runbook.md](runbook.md), [monitoring.md](monitoring.md), [deploy.md](deploy.md) |

## Giai đoạn 4: Sau ra mắt · chưa bắt đầu

| Mục | Tài liệu |
|---|---|
| 4.1 Giữ chân | [journey.md](journey.md), [notifications.md](notifications.md), [alerts.md](alerts.md), [games.md](games.md) |
| 4.2 Doanh thu | [subscription.md](subscription.md), [referral.md](referral.md), [llm-usage.md](llm-usage.md) |
| 4.3 Sản phẩm, vận hành | [monitoring.md](monitoring.md), [ui-tests.md](ui-tests.md), [paper-ui-review.md](paper-ui-review.md) |

## Tra cứu theo tính năng (mọi giai đoạn)

### Phân tích Wyckoff (engine)

| Tài liệu | Nội dung |
|---|---|
| [event-definitions.md](event-definitions.md), [stage-definitions.md](stage-definitions.md), [revision-rules.md](revision-rules.md) | Định nghĩa sự kiện, giai đoạn, đánh giá lại nhãn |
| [h4](h4-preregistration.md), [h5](h5-preregistration.md), [h6](h6-preregistration.md), [h7](h7-preregistration.md), [h8](h8-preregistration.md), [h9](h9-preregistration.md), [h10](h10-preregistration.md) `-preregistration.md`, [h8-investigation.md](h8-investigation.md) | Giả thuyết đăng ký trước và kết quả kiểm định (không đổi sau khi chốt) |
| [exit-backtest.md](exit-backtest.md) | Kiểm thử quy tắc bán |
| [score-evaluation.md](score-evaluation.md) | Đo điểm hỗ trợ của trang Phương pháp Wyckoff so với mức nền và placebo |
| [data-source.md](data-source.md), [chart-data-flow.md](chart-data-flow.md) | Nguồn giá DNSE, cache, luồng dữ liệu biểu đồ |
| [macro.md](macro.md), [financials.md](financials.md), [screener.md](screener.md) | Vĩ mô, báo cáo tài chính, lọc cổ phiếu |

### Giao dịch giả lập và giải đấu

| Tài liệu | Nội dung |
|---|---|
| [paper-trading.md](paper-trading.md) | Đầu tư giả lập: khớp lệnh, Bước giá, Margin, tài sản |
| [contests.md](contests.md), [private-league.md](private-league.md) | Giải tháng, lễ trao giải, giải nhóm |
| [forward-test.md](forward-test.md), [watchlist.md](watchlist.md) | Giả lập mua bán, danh sách theo dõi |
| [broker-dnse.md](broker-dnse.md) | Kết nối DNSE, đặt lệnh thật (chỉ admin), nến realtime |

### Học tập và gắn kết

| Tài liệu | Nội dung |
|---|---|
| [course.md](course.md) | Khóa học, slide, quiz, video; nội dung bài ở `wyckoff/`, `intro/`, `fundamental/` |
| [journey.md](journey.md), [certificates.md](certificates.md), [games.md](games.md) | Hành trình đầu tư, chứng nhận năng lực, trò chơi |
| [alerts.md](alerts.md), [notifications.md](notifications.md) | Cảnh báo Telegram, email, chuông thông báo |

### Giao diện và kiểm thử

| Tài liệu | Nội dung |
|---|---|
| [handoff-dashboard.md](handoff-dashboard.md) | Đặc tả giao diện, bảng API, design token |
| [ui-tests.md](ui-tests.md), [paper-ui-review.md](paper-ui-review.md) | Test giao diện, rà soát giao diện Đầu tư giả lập |
| `flows/`, `diagrams/` | Sơ đồ luồng (HTML) |

## Quy ước giữ mục lục đúng

- Thêm tài liệu mới thì thêm một dòng vào đúng giai đoạn hoặc mục tra cứu ở đây, và dòng tương ứng ở [launch-roadmap.md](launch-roadmap.md).
- Giai đoạn, ngày hoàn thành ghi ở cột **Xong** của launch-roadmap; mục lục này chỉ ghi trạng thái ngắn (đang làm, xong, chưa bắt đầu), cập nhật khi chuyển giai đoạn.
