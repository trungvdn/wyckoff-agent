# Hành trình đầu tư

Roadmap #95. Trang `/hanh-trinh` (menu **Kiến thức**, mục **Hành trình**): 5 chặng gắn với các tính năng sẵn có, để người mới biết nên làm gì tiếp theo. Kế hoạch duyệt ngày 30/11/2026. Giao diện việc tiếp theo và bậc thang nhiệm vụ duyệt mockup ngày 23/12/2026, nhánh `improve/95-hanh-trinh-bac-thang`, thay đường mòn nút tròn 3D.

## Nguyên tắc

- Thưởng theo quá trình học, thực hành và kỷ luật; **không thưởng theo lãi lỗ hay ROI**, số lệnh chỉ có ngưỡng nhỏ để không khuyến khích giao dịch nhiều.
- Không hứa "tự do tài chính": chặng cuối là **Nhà đầu tư kỷ luật**. Không khuyến nghị mua bán (bất biến 6).
- Sao kinh nghiệm (XP) và Ngọc **chỉ để hiển thị**: không đổi ra gói, tiền hay quyền gì. Đổi Ngọc lấy hạn dùng sau này là việc riêng, phải đi qua `BillingStore.grant` và có thể lệ.
- Mọi tài khoản đã đăng nhập, mọi gói; nhiệm vụ chỉ dùng tính năng mà bản miễn phí cũng có. Phiên chơi thử (#88) không thấy trang này (API trả 401 `trial_limited`).

## Các chặng

| # | Chặng | Thưởng | Nhiệm vụ (nguồn dữ liệu) |
|---|---|---|---|
| 1 | Học nền tảng | +100 XP, +50 Ngọc | Học xong 3 bài Nhập môn (`course_progress`, `nhap-mon`); quiz đầu tiên đúng từ 70% (`quiz_attempts`); mở tài khoản Đầu tư giả lập (`paper_accounts`, tạo khi vào trang lần đầu) |
| 2 | Thực hành giả lập | +100 XP, +50 Ngọc | Đặt lệnh đầu tiên (`paper_orders`); 3 lệnh được khớp (`paper_fills`, đếm theo lệnh); ghi lý do vào lệnh (`paper_orders.reason_tag`) |
| 3 | Đọc thị trường | +150 XP, +100 Ngọc | Học xong 3 bài Phân tích cơ bản doanh nghiệp (`co-ban`); 3 bài khóa Wyckoff (`wyckoff`, chương 1 mở cho bản miễn phí); 3 mã trong Theo dõi (`user_watchlist`) |
| 4 | Quản trị danh mục và rủi ro | +150 XP, +100 Ngọc | Một quy tắc Chốt lỗ (`paper_rules.side = 'loss'`); mua 3 mã khác nhau; bán chốt một vị thế (`paper_fills`) |
| 5 | Nhà đầu tư kỷ luật | +200 XP, +150 Ngọc | Lệnh khớp ở 10 phiên khác nhau; quy tắc bán cho 3 mã; đạt quiz ở 5 bài khác nhau; làm đạt thực hành trên số liệu thật ở 3 bài Phân tích cơ bản (`practice_attempts.passed`, thêm ngày 02/12/2026, [financials.md](financials.md#thực-hành-trên-số-liệu-thật)) |

Dữ liệu Đầu tư giả lập đếm trên mọi tài khoản ảo của người đó, kể cả tài khoản giải đấu.

## Trạng thái

- **Đã hoàn thành** (`done`): đủ mọi nhiệm vụ, hoặc đã nhận thưởng. Chặng đã nhận thưởng giữ trạng thái này kể cả khi dữ liệu về sau giảm (bỏ mã khỏi Theo dõi, đặt lại vốn). Xong mà chưa nhận thì hiện **Chờ nhận thưởng**.
- **Đang làm** (`current`): chặng đầu tiên chưa xong. Tối đa một chặng.
- **Chưa tới** (`locked`): chặng trước chưa xong. Vẫn xem được nhiệm vụ và làm trước được, tiến độ vẫn được tính.

## Phần thưởng

- Mỗi chặng có XP và Ngọc, nhận bằng nút **Nhận thưởng**.
- **Thưởng giữa đường** (`CHESTS` trong `wyckoff/journey.py`, +50 Ngọc sau chặng 2) nhận cùng lúc với chặng 2; `gems` của chặng đã gồm phần này, `bonus_gems` ghi riêng để giao diện nói rõ. Lượt nhận vẫn là một dòng riêng trong `journey_claims`.
- Trước 23/12/2026 phần này là rương mở tách khỏi chặng. Ai đã mở rương trước thì chặng 2 chỉ còn phần của chính nó; ai đã nhận chặng 2 mà chưa mở rương thì trang vẫn hiện phần thưởng để nhận riêng.

## Nhịp học

- **Chuỗi hiện tại** (`streak`): số ngày liền nhau có học xong bài (`course_progress`), làm quiz (`quiz_attempts`, kể cả chưa đạt) hoặc thực hành (`practice_attempts`), tính tới hôm nay; hôm nay chưa học thì tính tới hôm qua (chuỗi chưa đứt). Chỉ hiển thị, không thưởng.
- **Chuỗi dài nhất** (`rhythm.best_streak`): tính trên toàn bộ dữ liệu.
- **Lịch 16 tuần** (`RHYTHM_WEEKS`): số hoạt động từng ngày từ thứ Hai của 16 tuần (gồm tuần này) tới hôm nay; **Có học** là số ngày có ít nhất một hoạt động trong khoảng đó.

## Giao diện

`web/components/journey/`, theo giao diện Sáng, Tối của app, cùng bố cục với trang Khóa học.

- **Hàng đầu trang** (`JourneyView`): tiêu đề, số nhiệm vụ đã xong, XP, Ngọc. `PageTitle` không vẽ tiêu đề ở trang này.
- **Việc tiếp theo** (`NextStep`): một việc duy nhất, theo thứ tự: nhận thưởng đang chờ, nhiệm vụ chưa xong đầu tiên của chặng đang làm (kèm câu lý do `why`, tiến độ, nút tới tính năng, hai việc sau đó), xong hết thì sang Chứng nhận.
- **Bậc thang** (`Staircase`): mỗi chặng một bậc, mỗi ô một nhiệm vụ; mặt bậc cao theo XP cộng dồn, ô dâng theo tiến độ nhiệm vụ. Ô viền xanh là nhiệm vụ kế tiếp, vạch dưới chân là chặng đang xem. Bấm bậc để xem chi tiết. Dưới 640px nhãn chỉ còn số chặng và XP.
- **Chi tiết chặng** (`StageDetail`): mục tiêu, phần thưởng, từng nhiệm vụ kèm lý do, tiến độ và link.
- **Nhịp học** (`StudyRhythm`) và **Chứng nhận năng lực** (`CertificatePath`: số tiêu chí đạt của ba cấp, đọc `/api/certificates` trong `Suspense` riêng; lỗi thì chỉ phần này báo).
- **Hộp nhận thưởng** (`RewardDialog`): chỗ duy nhất Cáo Mầm xuất hiện trong nội dung trang. Đóng hộp thì focus về tiêu đề việc tiếp theo.
- Trạng thái tải ở `app/hanh-trinh/(lo-trinh)/loading.tsx` (`JourneySkeleton`); nhóm `(lo-trinh)` để khung này không áp cho `/hanh-trinh/chung-nhan`.
- `/cua-hang`: trang "Sắp ra mắt", trang Hành trình không còn dẫn tới. Mở cửa hàng thật là tính năng riêng cần duyệt, đi qua `BillingStore.grant` và có thể lệ.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/journey` | `xp`, `gems` đã nhận, `xp_total`, `gems_total`, `streak`, `rhythm` (`start` thứ Hai đầu lịch, `counts` theo ngày tới hôm nay, `active_days`, `best_streak`), `stages` (mỗi chặng: `status`, `claimed`, `claimable`, `xp`, `gems` gồm thưởng giữa đường, `bonus_gems`, `missions` với `count`, `target`, `href`, `action`, `why`), `chests` (thưởng giữa đường: `after`, `xp`, `gems`, `status` `done`/`locked`, `claimed`, `claimable`) |
| POST | `/api/journey/{mã}/claim` | Nhận thưởng chặng đã xong kèm thưởng giữa đường ngay sau nó, hoặc riêng thưởng giữa đường (mã chặng hay mã rương); 409 khi chưa xong hoặc đang khóa, 404 khi không có mã; nhận lại không cộng thêm |

Nhận thưởng chỉ ghi vào database của chính người dùng, không ra ngoài, nên không cần `{confirm: true}`.

## Dữ liệu

- Module `wyckoff/journey.py`: `STAGES`, `CHESTS` khai báo trong code, `JourneyStore.for_user` tính tiến độ tất định từ các bảng sẵn có.
- Bảng mới duy nhất `journey_claims` (`user_key`, `stage` là mã chặng hoặc mã rương, `xp`, `gems`, `claimed_at`), khóa chính (`user_key`, `stage`). Đổi phần thưởng trong `STAGES` không đổi số đã nhận.
- Test: `tests/test_journey.py`; giao diện `tests_ui/test_journey_ui.py`.
