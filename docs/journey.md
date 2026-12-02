# Hành trình đầu tư

Roadmap #95. Trang `/hanh-trinh` (mục menu **Hành trình**, icon la bàn): đường mòn 5 chặng gắn với các tính năng sẵn có, để người mới biết nên làm gì tiếp theo. Kế hoạch và mockup duyệt ngày 30/11/2026; giao diện đường mòn nút tròn 3D (kiểu Duolingo) thay bản đồ ảnh theo yêu cầu cùng ngày, nhánh `improve/95-hanh-trinh-duong-mon`.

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

- **Đã hoàn thành** (nút xanh ngọc có dấu tích): đủ mọi nhiệm vụ, hoặc đã nhận thưởng. Chặng đã nhận thưởng giữ trạng thái này kể cả khi dữ liệu về sau giảm (bỏ mã khỏi Theo dõi, đặt lại vốn). Xong mà chưa nhận thưởng thì nút vàng có hộp quà, bong bóng **Nhận thưởng**.
- **Đang thực hiện** (nút xanh ngọc, vòng tiến độ nhiệm vụ quanh nút, bong bóng **Bắt đầu** khi chưa làm nhiệm vụ nào, **Tiếp tục** khi đã làm): chặng đầu tiên chưa xong. Tối đa một chặng.
- **Đang khóa** (nút xám, biểu tượng chặng và ổ khóa nhỏ): chặng trước chưa xong. Bấm vẫn xem được nhiệm vụ, nút cuối thẻ là **Hoàn thành chặng trước để mở** (không bấm được).

## Rương kho báu và chuỗi ngày học

- **Rương giữa đường** (giữa chặng 2 và 3, `CHESTS` trong `wyckoff/journey.py`): mở được khi chặng 2 xong, không cần nhận thưởng chặng 2 trước; +50 Ngọc. Đã tới thì rương vàng lắc nhẹ (`animate-journey-wiggle`), đã mở thì nắp mở, mờ đi. Lượt mở ghi vào `journey_claims` với mã rương.
- **Rương đích** (cuối chặng 5): là phần thưởng của chính chặng 5 (+200 XP, +150 Ngọc), không phải rương riêng; luôn vàng, tỏa hào quang (`animate-journey-glow`) tới khi mở. Mở rương đích hay bấm Nhận thưởng ở chặng 5 là một.
- **Chuỗi ngày học** (🔥 ở thanh chỉ số): số ngày liền nhau có học xong bài (`course_progress`), làm quiz (`quiz_attempts`, kể cả chưa đạt) hoặc thực hành (`practice_attempts`), tính tới hôm nay; hôm nay chưa học thì tính tới hôm qua (chuỗi chưa đứt). Chỉ hiển thị, không thưởng.

## Giao diện

- `web/components/journey/JourneyView.tsx`, luôn tối (nền `brand-bg`, lưới chấm `journey-dot`), cả giao diện Sáng.
- Từ 1024px: hai cột 60/40 vừa một màn hình, không cuộn trang (`useFitViewport` đo chiều cao còn lại: cao cửa sổ trừ menu hàng trên nếu có, lề khung `#content`, footer chung, vào biến CSS `--journey-h`).
  - Cột trái cuộn riêng (`no-scrollbar`, cuộn sẵn tới mục đang chọn khi mở trang): banner **Chương 1: Khởi đầu vững chắc** dính trên cùng với thanh tiến độ "n/5 chặng", rồi đường mòn.
  - Cột phải cố định: chuỗi ngày học, XP, nút Ngọc dẫn tới `/cua-hang`; thẻ chi tiết mục đang chọn (cấp độ, tên, mô tả, phần thưởng, checklist nhiệm vụ đánh số kèm tiến độ và link tới tính năng); nút CTA 3D ở đáy thẻ luôn hiện trọn: **Tiếp tục nhiệm vụ →** (tới nhiệm vụ chưa xong đầu tiên), **Nhận thưởng**, **Mở rương**, hoặc nút khóa.
- Đường mòn: 7 mục (5 chặng, rương giữa, rương đích) xếp dọc cách nhau 150px, lệch ngang theo `OFFSETS` thành hình chữ S, nối bằng đường cong Bézier SVG; đoạn đã đi (tới mục xa nhất đã tới) xanh ngọc liền, đoạn chưa đi nét đứt `journey-path`. Rộng tối đa 400px, trên điện thoại co theo khung (tọa độ ngang theo %, nét SVG giữ độ dày bằng `vector-effect`).
- Nút chặng 3D: đế dày `border-b-[6px]`, bấm thì lún xuống (`active:translate-y-[4px] active:border-b-[2px]`). Biểu tượng: sách, biểu đồ nến, kính lúp, khiên, vương miện. Mục được chọn có viền sáng.
- Dưới 1024px: đường mòn ở giữa, trang cuộn bình thường; bấm một nút thì bottom sheet hiện thẻ chi tiết (Escape hoặc bấm nền để đóng, trả focus về nút).
- Chuyển động (bong bóng nhún, rương lắc, hào quang) tắt khi người dùng giảm chuyển động (`motion-safe`).
- `/cua-hang`: trang "Sắp ra mắt". Ngọc chưa đổi được; mở cửa hàng thật là tính năng riêng cần duyệt, đi qua `BillingStore.grant` và có thể lệ.
- Token màu `journey-done`, `journey-done-deep`, `journey-gold`, `journey-gold-deep`, `journey-path`, `journey-locked`, `journey-locked-deep`, `journey-locked-fg`, `journey-dot` trong `web/app/globals.css`.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/journey` | `xp`, `gems` đã nhận, `xp_total`, `gems_total` (gồm rương), `streak`, `stages` (mỗi chặng: `status`, `claimed`, `claimable`, `missions` với `count`, `target`, `href`), `chests` (mỗi rương: `after`, `xp`, `gems`, `status` `done`/`locked`, `claimed`, `claimable`) |
| POST | `/api/journey/{mã}/claim` | Nhận thưởng chặng đã xong hoặc mở rương đã tới (mã chặng hay mã rương); 409 khi chưa xong hoặc đang khóa, 404 khi không có mã; nhận lại không cộng thêm |

Nhận thưởng chỉ ghi vào database của chính người dùng, không ra ngoài, nên không cần `{confirm: true}`.

## Dữ liệu

- Module `wyckoff/journey.py`: `STAGES`, `CHESTS` khai báo trong code, `JourneyStore.for_user` tính tiến độ tất định từ các bảng sẵn có.
- Bảng mới duy nhất `journey_claims` (`user_key`, `stage` là mã chặng hoặc mã rương, `xp`, `gems`, `claimed_at`), khóa chính (`user_key`, `stage`). Đổi phần thưởng trong `STAGES` không đổi số đã nhận.
- Test: `tests/test_journey.py`.
