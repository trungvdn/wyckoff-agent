# Hành trình đầu tư

Roadmap #95. Trang `/hanh-trinh` (mục menu **Hành trình**, icon la bàn): bản đồ kho báu 5 chặng gắn với các tính năng sẵn có, để người mới biết nên làm gì tiếp theo. Kế hoạch và mockup duyệt ngày 30/11/2026.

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
| 5 | Nhà đầu tư kỷ luật | +200 XP, +150 Ngọc | Lệnh khớp ở 10 phiên khác nhau; quy tắc bán cho 3 mã; đạt quiz ở 5 bài khác nhau |

Dữ liệu Đầu tư giả lập đếm trên mọi tài khoản ảo của người đó, kể cả tài khoản giải đấu.

## Trạng thái

- **Đã hoàn thành** (dấu tích xanh ngọc): đủ mọi nhiệm vụ, hoặc đã nhận thưởng. Chặng đã nhận thưởng giữ trạng thái này kể cả khi dữ liệu về sau giảm (bỏ mã khỏi Theo dõi, đặt lại vốn).
- **Đang thực hiện** (nút Play vàng, nhãn "Đang thực hiện" phía trên, hào quang nhấp nháy nhẹ `animate-journey-halo`, tắt khi người dùng giảm chuyển động): chặng đầu tiên chưa xong. Tối đa một chặng.
- **Đang khóa** (ổ khóa, làm mờ): chặng trước chưa xong. Bấm vào chỉ hiện lời nhắc "Hoàn thành chặng trước để mở khóa chặng này".

## Giao diện

- Từ 768px: khung 16:9, nền là ảnh bản đồ kho báu `web/public/images/investment-roadmap-bg.webp` (1365×768, chuyển từ ảnh gốc không chữ, `object-cover`; cùng tỷ lệ với khung nên không bị cắt). Vị trí 5 thẻ chặng theo % khung ở `STATIONS` trong `web/components/journey/JourneyView.tsx`, khớp 5 đảo: cuốn sách, máy tính, bệ tên lửa, khiên và cán cân, rương kho báu. Đổi ảnh thì chỉnh lại `STATIONS`. Ảnh gốc có dấu ✦ nhỏ ở góc dưới phải; từ 1024px panel nhiệm vụ nằm đè lên góc đó.
- Từ 1024px trang vừa một màn hình, không cuộn: `useFitViewport` đo chiều cao còn lại (cao cửa sổ trừ menu hàng trên nếu có, lề khung `#content`, footer chung) vào biến CSS `--journey-h`, trang `overflow-hidden`. Bản đồ giữ đúng 16:9 để thẻ chặng theo % vẫn nằm trên đảo, cỡ lớn nhất vừa cả bề ngang lẫn chiều cao còn lại (`min(100cqw, 100cqh × 16/9)`), nằm giữa. Chiều cao tối thiểu 420px: màn hình thấp hơn thì cuộn. Dưới 1024px trang cuộn bình thường.
- Dưới 768px: danh sách dọc 5 chặng nối bằng nét đứt.
- Góc trái: logo, tiêu đề "Hành trình đầu tư — Xây nền tảng vững chắc", dòng phụ "Học – Thực hành – Phân tích – Quản trị – Kỷ luật". Góc phải: tiến độ "Hoàn thành: n/5 chặng" kèm thanh nhỏ, XP đã nhận, Ngọc đã nhận là nút tới `/cua-hang`.
- Thẻ chặng: chữ `text-sm`, từ 1081px `text-base`, đậm; chặng đang làm nằm trên các thẻ khác.
- Panel nhiệm vụ mở sẵn (kính mờ): chặng xong chưa nhận thưởng, nếu không thì chặng đang làm; các nhiệm vụ và nút **Bắt đầu ngay →** (chưa làm nhiệm vụ nào), **Tiếp tục nhiệm vụ →** hoặc **Nhận thưởng**; link Chi tiết mở ngăn kéo. Từ 1024px nổi ở góc dưới phải bản đồ (`bottom-5 right-6`, cao tối đa 340px, nhiệm vụ chữ nhỏ, danh sách cuộn trong panel khi thiếu chỗ, nút hành động luôn hiện trọn), hẹp hơn thì nằm dưới bản đồ.
- Bấm một chặng đã mở: ngăn kéo bên phải (kính mờ, Escape để đóng) có mục tiêu, phần thưởng, nhiệm vụ con kèm tiến độ và link tới tính năng, cùng nút như panel.
- `/cua-hang`: trang "Sắp ra mắt". Ngọc chưa đổi được; mở cửa hàng thật là tính năng riêng cần duyệt, đi qua `BillingStore.grant` và có thể lệ.
- Bản đồ luôn tối, cả giao diện Sáng. Token màu `journey-done`, `journey-gold`, `brand-bg` trong `web/app/globals.css`.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/journey` | `xp`, `gems` đã nhận, `xp_total`, `gems_total`, `stages` (mỗi chặng: `status`, `claimed`, `claimable`, `missions` với `count`, `target`, `href`) |
| POST | `/api/journey/{chặng}/claim` | Nhận thưởng chặng đã xong; 409 khi chưa xong hoặc đang khóa, 404 khi không có chặng; nhận lại không cộng thêm |

Nhận thưởng chỉ ghi vào database của chính người dùng, không ra ngoài, nên không cần `{confirm: true}`.

## Dữ liệu

- Module `wyckoff/journey.py`: `STAGES` khai báo trong code, `JourneyStore.for_user` tính tiến độ tất định từ các bảng sẵn có.
- Bảng mới duy nhất `journey_claims` (`user_key`, `stage`, `xp`, `gems`, `claimed_at`), khóa chính (`user_key`, `stage`). Đổi phần thưởng trong `STAGES` không đổi số đã nhận.
- Test: `tests/test_journey.py`.
