# Giải đấu đầu tư giả lập

Roadmap #86. Giải đấu theo tháng trên Đầu tư giả lập (#85): mỗi người tham gia được cấp một tài khoản 100.000.000 đồng tiền ảo riêng cho mỗi giải tháng, xếp hạng theo tỷ suất sinh lời (ROI) sau tháng, người đứng đầu nhận gói dịch vụ. Mục tiêu là giữ người dùng quay lại (tự mua bán một mình dễ chán) và tạo lan truyền qua thẻ chia sẻ thành tích.

Kế hoạch trình và người dùng chốt ngày 22/11/2026 ([Quyết định](#quyết-định)). Mockup bốn màn hình (Giải đấu, chi tiết giải, ô chọn tài khoản, thẻ chia sẻ) duyệt ngày 24/11/2026. Bước 2 – 4 (quyền, lõi giải, script), bước 5 (API, giao diện), bước 6 (thẻ chia sẻ), bước 7a (trao thưởng phía admin), 7b (nhân vật) 7c (lịch lễ, đóng băng bảng xếp hạng) và 7d (hội trường 3D) xong ngày 24/11/2026. Chưa có lịch chạy, nên giải chưa mở cho người dùng.

Giải đấu chỉ xếp hạng **người**, không xếp hạng **mã**. Bảng xếp hạng không hiện mã, lệnh hay danh mục của bất kỳ ai, kể cả sau khi giải kết thúc: nếu hiện, người xem sẽ mua theo người đứng đầu, thành khuyến nghị mua bán trá hình (mục Nguyên tắc của [roadmap](roadmap.md#nguyên-tắc)).

## Điều kiện trước khi mở giải

| Việc | Vì sao |
|---|---|
| #85 xong bước 2 – 5 | Giải dùng chung OMS, khớp lệnh, sổ cái, T+2, giao diện của Đầu tư giả lập |
| Xử lý quyền (cổ tức tiền, cổ phiếu thưởng, chia tách) cho tài khoản ảo | Xong ngày 24/11/2026: bù tiền theo giá đã điều chỉnh ([paper-trading.md](paper-trading.md#hạch-toán-và-thanh-toán-t2)). Không có thì người giữ mã qua ngày giao dịch không hưởng quyền thấy giá giảm mà không nhận quyền, ROI sai. Thể lệ phải ghi rõ mọi quyền đều quy ra tiền |
| Mở đăng ký rộng | Hiện chỉ đăng ký bằng mã mời; điều kiện chuyển giai đoạn ở [roadmap](roadmap.md#giai-đoạn-dự-án), các mục bảo mật #23, #78 – #82 |
| Thể lệ giải (văn bản ở `config/legal/`) và đồng ý thể lệ khi tham gia | Cùng cơ chế đồng ý theo phiên bản của `wyckoff/legal.py` |

## Giai đoạn

| Giai đoạn | Nội dung | Điều kiện |
|---|---|---|
| A | Giải tháng, bảng xếp hạng, thẻ chia sẻ; thưởng bằng gói dịch vụ | Các điều kiện ở trên |
| B | Thưởng tiền mặt, voucher, sách: thể lệ chính thức, xác minh danh tính người thắng (CCCD), khấu trừ thuế thu nhập 10% với phần thưởng trên 10.000.000 đồng, admin duyệt trả thưởng | Kết luận pháp lý (#48): thi có thưởng có phải đăng ký như khuyến mại không, dữ liệu cá nhân theo Nghị định 13/2023 |
| C | Nhà tài trợ (công ty chứng khoán): logo trên trang giải và thẻ chia sẻ; người dùng tự chọn "Nhận ưu đãi từ nhà tài trợ", không tự động chuyển dữ liệu cho nhà tài trợ | Khoảng 1.000 – 2.000 người tham gia một giải, hợp đồng tài trợ, #48 |

Tài liệu này mô tả chi tiết giai đoạn A.

## Lịch giải

- Một giải mỗi tháng dương lịch, từ phiên giao dịch đầu tới phiên cuối của tháng. Tên giải: "Giải tháng 12/2026".
- Đăng ký mở 7 ngày trước phiên đầu. Vào muộn được tới hết phiên thứ 5; ROI tính từ lúc vào giải, vẫn so với vốn ban đầu.
- Giải tạo tự động bằng `scripts/contest.py create` (chạy trước ngày mở đăng ký, khoảng ngày 20 tháng trước), lịch nghỉ lễ lấy từ `config/holidays.yaml` của #85.
- Trạng thái: Sắp mở, Đang diễn ra, Chờ duyệt (sau phiên cuối), Đã trao thưởng.

## Tài khoản giải

- Cần biệt danh trước khi tham gia. Phiên chơi thử (#88) không tham gia được.
- Tham gia thì hệ thống tạo một tài khoản ảo 100.000.000 đồng riêng cho giải (`contests.capital` trong `config/contests.yaml`; mỗi tháng chỉ cấp một lần, không nạp thêm): bảng `paper_accounts` thêm cột `contest_id` (trống là tài khoản tập luyện của #85). Tài khoản tập luyện không đổi.
- Không đặt lại vốn được trong giải. Rời giải thì không xóa dữ liệu, chỉ bỏ khỏi bảng xếp hạng. Vào lại thì dùng lại tài khoản cũ, không cấp vốn mới.
- Code: `PaperStore.in_contest(id, phiên cuối, phiên đầu)` dùng chung đặt, hủy, khớp, số dư của #85. Lệnh thuộc phiên trước phiên đầu hoặc sau phiên cuối bị từ chối (`AccountClosed`, API trả 409); nút Kiểm tra lệnh báo trước bằng dòng Thời gian giải.
- Cùng quy tắc đặt lệnh, khớp lệnh, phí, thuế, T+2 với #85. Trên giao diện có ô chọn tài khoản: Tập luyện / Giải tháng 12/2026.
- Hết giải: lệnh chờ hết hạn, tài khoản giải chỉ còn xem (không đặt lệnh), cổ phiếu chưa bán tính theo giá đóng cửa phiên cuối.

## Xếp hạng

**ROI** = (tổng tài sản theo giá đóng cửa thật của phiên − 100.000.000) / 100.000.000. Tổng tài sản là tiền mặt cộng giá trị cổ phiếu (cả phần chờ về), đã trừ phí và thuế của các lệnh đã khớp.

- Tính sau mỗi phiên, sau job khớp lệnh (`scripts/contest.py rank`). Không xếp hạng phiên còn lệnh chờ khớp, hoặc phiên cache chưa có giá (theo `cache/VNINDEX_1D.csv`). Tài sản tính từ sổ cái có mốc tới hết ngày và lệnh khớp tới phiên đó, nên tính lại vẫn ra cùng số. Mỗi phiên lưu một bản trong `contest_standings` (tài sản, ROI, mức sụt giảm lớn nhất, hạng, phân vị), không sửa bản cũ: kết quả tái lập được khi có thắc mắc.
- **Mức sụt giảm lớn nhất:** sụt giảm lớn nhất của tổng tài sản từ đỉnh, tính theo giá đóng cửa từng phiên trong giải.
- **Bằng ROI:** mức sụt giảm lớn nhất thấp hơn đứng trên; vẫn bằng thì người vào giải trước đứng trên.
- Bảng hiện top 100 (hạng, biệt danh, ROI, số phiên có lệnh) và dòng của chính mình kèm phân vị. Không hiện tài sản tuyệt đối, mã, lệnh.
- **Đóng băng 5 phiên cuối** (`freeze_sessions` trong `config/contests.yaml`, 0 là tắt): xem [Lịch lễ](#lịch-lễ).

**Điều kiện nhận giải:**

| Điều kiện | Mức |
|---|---|
| Số phiên có lệnh khớp | Ít nhất 3 phiên trong giải (`min_active_sessions`; 27/11/2026, thể lệ phiên bản 3, trước đó 5) |
| Tài khoản | Email đã xác minh, một người một tài khoản; tài khoản bị khóa thì loại |
| Kiểm tra trước khi trao | Admin xem lịch sử lệnh của người thắng ở trang quản trị; nghi ngờ nhiều tài khoản hay lợi dụng lỗi khớp thì loại, ghi lý do |

Người chưa đủ điều kiện vẫn có hạng trên bảng, kèm ghi chú "Chưa đủ điều kiện nhận giải"; giải chuyển cho người kế tiếp đủ điều kiện.

**Giới hạn tỷ trọng một mã:** đã làm ở OMS cho Giải nhóm (#102, `PaperStore(max_weight_pct=...)`, [chi tiết](private-league.md#đã-làm-bước-1)); giải tháng chưa bật. Thiết kế ban đầu: tùy chọn trong config (`max_symbol_weight`), mặc định tắt. Bật thì OMS từ chối lệnh mua làm một mã vượt tỷ lệ này của tổng tài sản. Chưa làm (bước 5 để lại): OMS cần giá đóng cửa để tính tổng tài sản; làm khi cần trước lúc mở giải.

**Mã tăng trần, giảm sàn:** phiên mà giá cao nhất bằng giá thấp nhất bằng giá trần (không còn người bán) thì lệnh mua ở giá trần không khớp; đối xứng với giá sàn cho lệnh bán. Quy tắc này thêm vào bộ khớp của #85 (khớp một phần khi giá chạm đúng giá đặt) để không lợi dụng được.

## Giải thưởng giai đoạn A

Gói dịch vụ, cộng bằng `BillingStore.grant` (`source="contest"`), không tạo đơn hay phiếu thu, không vướng thanh toán. Mức trong `config/contests.yaml`:

| Giải | Thưởng |
|---|---|
| Hạng 1 | Gói năm (365 ngày) |
| Hạng 2 – 3 | 90 ngày gói tháng |
| Hạng 4 – 5 | 30 ngày gói tháng |
| Giải Ổn định | 30 ngày gói tháng: người có ROI dương và mức sụt giảm lớn nhất thấp nhất, trong số người đủ điều kiện và chưa nhận giải hạng |

**Nhắc thiếu phiên có lệnh** (`ContestStore.session_warning`, `warning` trong `GET /api/contests` và tài khoản giải của `GET /api/paper`): chỉ khi giải Đang diễn ra còn không quá 5 phiên đặt lệnh (`WARN_SESSIONS_LEFT`, tính cả hôm nay nếu chưa qua 15:00) mà người tham gia chưa đủ số phiên có lệnh tối thiểu (theo phiên mới nhất đã xếp hạng). Giao diện hiện thanh vàng cam kèm tiến độ X/3 phiên (`SessionWarning` ở `contestUi.tsx`) trên hàng KPI của tài khoản giải ở `/dau-tu-gia-lap`; ở `/giai-dau` số phiên còn thiếu nằm trong ô Phiên có lệnh khớp. Đủ phiên thì không nhắc. Không còn kịp đủ thì câu nhắc nói rõ vẫn có hạng nhưng chưa nhận giải.

Cơ cấu Top 5 áp dụng từ 27/11/2026 (thể lệ phiên bản 2; trước đó Hạng 4 – 10). Giải đã ghi người thắng giữ nguyên `contest_prizes` và gói đã cộng, nhưng bảng xếp hạng hiện cột Giải thưởng theo Top 5; giải Chờ duyệt chọn lại người thắng (`refresh_prizes`) sẽ theo cơ cấu mới.

- Sau phiên cuối, giải ở trạng thái Chờ duyệt. Admin xem danh sách người thắng ở trang quản trị (#42), bấm Trao thưởng (cần `{confirm: true}`, ghi `admin_log`); người thắng nhận email.

**Đã làm (bước 7a, 24/11/2026):** `wyckoff/contest_awards.py` (`ContestAwards`), trang Giải đấu của khung Quản trị `/quan-tri/giai-dau` (`web/components/admin/ContestsPage.tsx`).

- `scripts/contest.py close` ghi người thắng vào `contest_prizes`. Thẻ Giải đấu liệt kê mọi giải; bấm Duyệt mở bảng phiên cuối: 20 dòng đầu và người thắng ở dưới (hạng, biệt danh, tài khoản đăng nhập, ROI, sụt giảm, phiên có lệnh, giải hoặc lý do không nhận giải). Có tài khoản đăng nhập nên chỉ admin xem.
- Tên giải "Hạng 1", "Hạng 2"... đếm trong số người nhận giải hạng, nên có thể khác hạng trên bảng khi người đứng trên không đủ điều kiện.
- Nút Lệnh: lệnh trong tài khoản giải của một người (tối đa 500 lệnh gần nhất). Đây là dữ liệu riêng nên mỗi lần xem ghi `admin_log` (`contest_orders`).
- Nút Loại (lý do bắt buộc, người chơi không thấy) và Bỏ loại: ghi `contest_entries.disqualified_reason` và `admin_log` (`contest_disqualify`, `contest_reinstate`); giải đã kết thúc thì người thắng chọn lại theo bảng phiên cuối. Đã cộng gói cho ai thì không loại được nữa.
- Trao thưởng bị chặn khi người thắng chưa nhận có vấn đề tài khoản (bị khóa, chưa xác minh): admin loại người đó hoặc sửa tài khoản trước. Gói trong `contest_prizes` phải có trong `config/plans.yaml`.
- Trao thưởng: mỗi người thắng được đánh dấu `granted_at` trước rồi mới `BillingStore.grant(source="contest")`, nên bấm lại hay hai admin cùng bấm không cộng hai lần; cộng lỗi thì bỏ đánh dấu, người đã cộng vẫn giữ, bấm lại chỉ cộng phần còn thiếu. Mỗi người một dòng `admin_log` (`contest_award`). Cộng đủ thì giải chuyển sang Đã trao thưởng (`contests.awarded_at`).
- Email báo giải gửi ở nền cho người có email (`contest_prizes.notified_at`, migration `contests` bước 3): tên giải, hạng, ROI, số phiên, gói, số ngày, ngày hết hạn mới, link trang giải, dòng tiền ảo và không khuyến nghị. Không có mã, lệnh hay tổng tài sản. Chưa cấu hình SMTP thì email ghi ra log.
- Kỳ hạn nguồn `contest` hiện là "Giải đấu" ở hộp chi tiết người dùng.
- Giải "Kỷ luật" (bán đúng lúc quy tắc đạt, như [Kỷ luật bán](forward-test.md#kỷ-luật-bán)) để sau.

## Biệt danh

- Người dùng tự đặt trước khi tham gia giải đầu tiên; bảng xếp hạng và thẻ chia sẻ chỉ hiện biệt danh, không hiện email hay tên đăng nhập.
- 3 – 20 ký tự: chữ (có dấu), số, dấu gạch dưới; không trùng (không phân biệt hoa thường).
- Chặn: từ ngữ thô tục (`nickname_banned` trong `config/contests.yaml`), tên giống tài khoản hệ thống ("admin", "wyckoff"), tên công ty chứng khoán, ngân hàng (`nickname_reserved`). So sau khi bỏ dấu, đổi chữ thường, tách theo số và dấu gạch dưới.
- Đổi tối đa một lần mỗi giải. Admin ẩn được biệt danh vi phạm (thay bằng "Nhà đầu tư #<số>"), ghi `admin_log`.

## Thẻ chia sẻ

- Người dùng bấm "Tạo thẻ chia sẻ" ở trang giải thì mới có link công khai `/chia-se/<token>` (token ngẫu nhiên). Thẻ chụp lại số liệu lúc tạo, không đổi theo hạng về sau. Thu hồi được.
- **Nền thẻ** (`background`): nền chủ thẻ đang trang bị ở Sảnh Gieo Hạt lúc người khác mở (`lixi_card`, `night_card`; `docs/games.md#đổi-quà`), không lưu theo thẻ. Màu và hình của từng nền ở `shareLook` (`web/lib/share.ts`), dùng chung cho trang công khai, ảnh PNG và cửa sổ tải ảnh.
- Nội dung: biệt danh, tên giải, ngày tính, ROI, hạng hoặc phân vị, dòng "Tiền ảo, không phải lợi nhuận thực". Không có mã, số lượng, giá vốn, tổng tài sản (bất biến 4).
- Câu chữ ví dụ: "Top 5% Giải tháng 12/2026 · ROI +18,5% sau 15 phiên". Không dùng "nhà đầu tư xuất sắc" hay lời mời mua bán. Phân vị chỉ hiện khi giải có từ 50 người trở lên; ít hơn thì hiện hạng ("Hạng 3/42").
- Ảnh xem trước cho Facebook, Threads, Zalo tạo bằng `next/og` (`ImageResponse`), kích thước 1200 × 630; thêm nút tải ảnh dọc 1080 × 1920 cho TikTok, story.
- Trang và ảnh của link chia sẻ là route công khai: tiền tố `/api/share/` (`PUBLIC_PREFIXES`, `is_public_path` trong `wyckoff/web/app.py`) không cần đăng nhập; trang `/chia-se/*` của Next không qua bước chuyển về đăng nhập (`proxy.ts`).
- Đếm lượt mở link và lượt đăng ký đến từ link (cột `views`, `signups` của `share_cards`, không lưu IP), để đo hiệu quả lan truyền. Chỉ người tạo thấy hai số này.

**Đã làm (bước 6, 24/11/2026):**

- Lõi `wyckoff/share_cards.py` (`ShareStore`, bảng `share_cards`): `create` chụp hạng, ROI, phân vị, số phiên của phiên mới nhất đã xếp; cùng phiên đã có thẻ chưa thu hồi thì trả thẻ đó; tối đa 20 thẻ chưa thu hồi một giải. Chỉ người đang tham gia, chưa bị loại, đã có biệt danh và đã có hạng mới tạo được. Token `secrets.token_urlsafe(16)` lưu nguyên (là địa chỉ công khai, không phải mật khẩu).
- Biệt danh bị admin ẩn sau khi tạo thì thẻ hiện "Nhà đầu tư #<số>" (đọc lại `contest_profiles.hidden` mỗi lần xem).
- Tạo thẻ là thao tác ra ngoài nên cần `{confirm: true}` và hộp xác nhận ở giao diện; thu hồi thì trang trả 404, ảnh hiện "Thẻ không còn" (ảnh mạng xã hội đã lưu tạm có thể còn một lúc).
- Lượt mở do trang gọi `POST /api/share/{token}/open` từ trình duyệt (máy thu thập link của mạng xã hội thường không chạy JavaScript), mỗi phiên trình duyệt một lần, giới hạn 30 lần một giờ mỗi IP. `GET /api/share/{token}` không giới hạn theo IP vì trang và ảnh gọi từ server Next (cùng một IP); tra theo khóa chính.
- Lượt đăng ký: nút "Tham gia giải tháng sau" mở `/dang-ky?chia-se=<token>`, trang đăng ký gửi kèm `share` trong `/api/auth/signup`, chỉ tài khoản mới mới được đếm. Ở chế độ đăng ký bằng mã mời, người đến từ link vẫn cần mã mời (hoặc đăng ký từ phiên chơi thử #88).
- Ảnh: `web/components/share/ShareImage.tsx` (next/og) dùng IBM Plex Sans bộ latin và tiếng Việt ở `web/public/fonts/ibm-plex-sans/` (giấy phép OFL, đọc bằng `fs` lúc chạy, bản Docker có thư mục `public`); màu chép từ token bản tối (`SHARE_COLORS` trong `web/lib/share.ts`). Ảnh xem trước ở `/chia-se/<token>/opengraph-image`, ảnh dọc tải về ở `/chia-se/<token>/anh-doc`.
- Popup Chia sẻ thành tích (03/12/2026): ở trang chi tiết giải, nút "Tải ảnh" hoặc bấm vào thẻ xem trước mở popup (`web/components/contests/SharePreview.tsx`). Chọn tỷ lệ Vuông (1:1, Facebook, Zalo) hoặc Story dọc (9:16, Story, TikTok, Reels); ảnh PNG chụp đúng tấm thẻ đang xem bằng `html-to-image` ở trình duyệt, rộng 1.080 px (1.080 × 1.080 hoặc 1.080 × 1.920), tên file `thanh-tich-giai-dau-1-1.png`, `thanh-tich-giai-dau-9-16.png`. Thẻ dùng màu bản tối `SHARE_COLORS` nên ảnh như nhau ở mọi giao diện; nội dung như ảnh next/og (biệt danh, giải, hạng, ROI, số phiên, ngày tính, dòng miễn trừ) và câu "Luyện tập đầu tư chứng khoán không rủi ro".
- Link tuyệt đối của ảnh xem trước lấy từ `WYCKOFF_PUBLIC_URL` (đã thêm vào service `web` của `docker-compose*.yml`), không có thì theo host của yêu cầu. Trang đặt `noindex`.
- Giải nhóm (#102 bước 5, 05/12/2026): cùng bảng với cột `kind` (`league`), tạo ở trang giải nhóm (`ShareStore.create_league`, `POST /api/leagues/{mã}/share`), không phân vị, không huy chương; tên giải hiện "Giải nhóm <tên>" ([chi tiết](private-league.md#đã-làm-bước-5)).

## Dữ liệu và quyền riêng tư

- Bảng mới: `contests`, `contest_entries` (người tham gia, tài khoản giải, lúc vào, trạng thái đủ điều kiện, lý do loại), `contest_standings`, `contest_prizes`, `contest_profiles` (biệt danh), `share_cards`.
- Lệnh, danh mục trong tài khoản giải là dữ liệu riêng như #85 (`for_user`); chỉ hạng, ROI, biệt danh là công khai trong giải. Không gửi LLM.
- Admin xem được lịch sử lệnh của người thắng để kiểm tra, mỗi lần xem ghi `admin_log`.

## Hướng dẫn sử dụng

Thêm ngày 01/12/2026 (#86): mục thứ 7 **Giải đấu** trong hộp Hướng dẫn sử dụng của Đầu tư giả lập (`web/components/paper/PaperGuide.tsx`, nút Hướng dẫn ở thanh tab; [mô tả hộp](paper-trading.md#hướng-dẫn-sử-dụng)), có link Mở Giải đấu. Sáu bước: Lịch giải, Tham gia, Tài khoản giải, Xếp hạng, Điều kiện nhận giải, Rời giải, lễ trao giải và chia sẻ.

- Số trong mục (vốn tài khoản giải, số phiên vào muộn, số phiên đóng băng, số phiên có lệnh tối thiểu) lấy từ `GET /api/contests` (`capital_vnd`, `late_join_sessions`, `freeze_sessions`, `min_active_sessions`, đều từ `config/contests.yaml`), không chép vào giao diện. Chưa tải được (phiên chơi thử không gọi được `/api/contests`) thì hiện `—`.
- Đổi quy tắc giải thì sửa lời ở `buildSections` cùng lúc.

## Giao diện

| Trang | Đường dẫn | Nội dung |
|---|---|---|
| Giải đấu | `/giai-dau` | Mục menu riêng: giải đang diễn ra ([Đường đua](#đường-đua)), sắp mở, đã qua; nút Tham gia |
| Chi tiết giải | `/giai-dau/<mã giải>` | Bảng xếp hạng top 100, dòng của mình, ROI theo phiên của mình, giải thưởng, thể lệ, nút Tạo thẻ chia sẻ |
| Thể lệ | `/giai-dau/the-le` | Văn bản `config/legal/the-le-giai-dau.md` (bản nháp, có phiên bản) |
| Thẻ chia sẻ | `/chia-se/<token>` | Trang công khai: thẻ thành tích, nút "Tham gia giải tháng sau" dẫn tới đăng ký |

**Mục menu riêng, đặt lệnh vẫn ở Đầu tư giả lập:**

- "Giải đấu" là mục menu ngang hàng Đầu tư giả lập, đặt ngay sau nó. Trang Giải đấu chỉ để xem: bảng xếp hạng, giải thưởng, thể lệ, thẻ chia sẻ, và sau này logo nhà tài trợ (giai đoạn C). Tách khỏi trang tập luyện để người mới không bị bảng xếp hạng đẩy sang tâm lý đua ROI, và để người đến từ link chia sẻ thấy ngay giải.
- Không có form lệnh hay sổ lệnh riêng cho giải. Các trang Tổng quan, Sổ lệnh, Lịch sử của #85 có ô chọn tài khoản (Tập luyện / giải đang tham gia). Nút "Giao dịch trong giải" ở trang Giải đấu mở `/dau-tu-gia-lap?tai-khoan=<mã giải>`, chọn sẵn tài khoản giải.
- Mục menu chỉ hiện khi có giải Sắp mở hoặc Đang diễn ra, hoặc khi người dùng đã từng tham gia một giải; không thì ẩn, để không có trang trống trong lúc chưa đủ điều kiện mở giải. Cùng cách mục Sổ lệnh chỉ hiện khi bật đặt lệnh (#71). Khi hiện, menu có 8 mục (màn hẹp hai hàng bốn tab, từ 640px một hàng tám cột); người chơi thử không có mục này.

### Đường đua

Làm ngày 23/12/2026, dựng lại theo mockup ngày 27/12/2026: trang `/giai-dau` chỉ còn các khối dưới đây; ba chiếc áo, phân bố ROI và khối diễn biến không còn trên trang. Bục, dải bốn số, Đường đua và bảng xếp hạng cùng đi theo một phiên đang xem (`month/MonthRace.tsx`, số theo phiên ở `web/lib/contestMonth.ts`): kéo thanh phiên hoặc phát lại thì cả trang đổi theo. Cách xếp hạng, giải thưởng, thể lệ không đổi.

| Khối | Nội dung |
|---|---|
| Hàng mục (`ContestsView.tsx`) | Đấu trí bảng điện, Giải tháng, Giải nhóm; bên phải là Nhân vật, Lịch sử giải (hộp các mùa đã qua: quán quân, hạng và ROI của mình, xem lại lễ) |
| Banner (`month/MonthBanner.tsx`) | Trạng thái, phiên đang xem, tên giải, thời gian, số người, số phiên còn lại, nút Giao dịch trong giải hoặc Tham gia, Thể lệ; bên phải là bục ba hạng đầu (`month/Podium.tsx`, kiểu dáng ở `web/app/contest.css`), bấm một người để đối đầu với mình. Giải Sắp mở hoặc chưa xếp hạng thì bục trống |
| Dải bốn số (`month/MonthRibbon.tsx`) | Hạng và số bậc đổi, ROI, khoảng cách tới Top 3 (đang trong Top 3 thì khoảng cách hơn hạng 4), số phiên có lệnh khớp; chỉ có khi đã tham gia. Đóng băng: hạng của phiên công khai cuối, khoảng cách ghi "Chờ công bố" |
| Đường đua, Cả nhóm (`month/MonthTrack.tsx`) | Chế độ mở đầu. ROI hoặc thứ hạng của 8 người có màu và tên (các hạng đầu của bảng mới nhất, luôn có mình), người còn lại là đường mờ; rê chuột vào một tên thì chỉ đường đó sáng, bấm thì vào Đối đầu. Một câu diễn biến: hạng của mình đổi thế nào, ai dẫn đầu. Thanh phát lại dùng chung hai chế độ |
| Đường đua, Đối đầu | Hai người bất kỳ, chọn ở hai ô; chọn trùng người bên kia thì hai người đổi chỗ (`pairWith`). Mặc định mình với người liền trên (đang dẫn đầu thì hạng 2), chưa tham gia thì hạng 1 với hạng 2. Hiện chênh lệch điểm % hoặc số bậc; khi đóng băng, cặp có mình ghi "Chờ công bố" |
| Bảng xếp hạng (`month/MonthBoard.tsx`) | 10 hạng đầu và dòng của mình ở phiên đang xem, số bậc đổi, đường xu hướng ROI; bấm một người để đối đầu với mình, bấm mình để so với người liền hạng; link Bảng đầy đủ |
| Thưởng gói dịch vụ, Lịch thi đấu (`month/MonthFoot.tsx`) | Số ngày sử dụng theo hạng, Điều kiện nhận giải mở hộp thể lệ tóm tắt; phiên đã qua, còn lại và khoảng khóa bảng |

Huy hiệu hình khiên (`month/Crest.tsx`, `crestOf`) thay avatar 2D ở trang này: hình và màu suy từ biệt danh nên không đổi giữa các phiên, ba hạng đầu của bảng mới nhất mang màu huy chương, của mình luôn là chim xanh ngọc.

Biểu đồ và thanh phát lại (`race/LineChart.tsx`), hàng mục (`ContestBar.tsx`) dùng chung với trang một [giải nhóm](private-league.md#đường-đua). Trang chi tiết giải dùng biểu đồ nhiều người `race/RaceTrack.tsx`. API vẫn trả `frames` (áo, diễn biến, phân bố ROI) dù trang Giải tháng không hiện.

- Mọi số do server tính ở `wyckoff/contest_race.py` (`build_race`, hàm thuần trên các bản `contest_standings` đã lưu), gọi qua `ContestStore.race`. Giao diện chỉ nội suy vị trí giữa hai phiên (`web/lib/race.ts`).
- **Riêng tư:** bảng của phiên cũ đã công khai khi phiên đó được xếp, nên ROI và hạng của người khác qua từng phiên hiện được. Không có mã, lệnh, tổng tài sản. Thể lệ (mục Xếp hạng, khoản 3) chỉ cho hiện biệt danh, hạng, ROI, số phiên có lệnh nên mức sụt giảm của người giữ Áo lam chỉ gửi cho chính người đó; muốn hiện cho mọi người thì sửa thể lệ và tăng phiên bản trước.
- **Đóng băng:** mọi dữ liệu của người khác dừng ở `visible_day`; chỉ ROI của mình và VN-Index đi tiếp.
- Bấm phát: khoảng 0,6 giây một phiên. Người dùng chọn giảm chuyển động thì mỗi lần bấm sang một phiên.
- Giải Sắp mở: đếm ngược tới 09:00 phiên đầu, mỗi người ghi danh một làn (6 làn đầu rồi "Xem tất cả"), số phiên có lệnh tối thiểu.
- Trang chi tiết có thêm Đường đua; bục Top 3 chỉ còn ở giải đã kết thúc và bảng đã công bố.
- Test: `tests/test_contest_race.py`, `web/lib/race.test.mjs`, `tests_ui/test_contest_race_ui.py`.

**Đã làm (bước 5, 24/11/2026):**

- `/giai-dau` (`web/components/contests/ContestsView.tsx`, thiết kế lại 27/11/2026; bố cục hiện tại ở mục [Đường đua](#đường-đua), mô tả sau đây là bản cũ): nút Nhân vật ở góc trên có avatar 2D (`AvatarBadge.tsx`, màu da, tóc, áo của nhân vật; chưa tạo thì "Tạo nhân vật") và biệt danh. Mỗi giải Sắp mở, Đang diễn ra là một thẻ chính (`ContestHero.tsx`): nền chuyển màu `pos`, cúp mờ, ô Vốn cấp, Thời lượng, Đã ghi danh và đếm ngược tới 09:00 phiên đầu (Đang diễn ra thì số phiên đã qua), hạng, ROI, số phiên có lệnh của mình, nút Thể lệ mở hộp tóm tắt (cách tính ROI, lệnh hợp lệ, điều kiện nhận giải và Quán quân, giải thưởng; số lấy từ API, link sang bản đầy đủ). Ngay dưới: giải Sắp mở hiện danh sách ghi danh (thẻ "Sẵn sàng", lưới 1/2/3 cột, 9 thẻ đầu rồi nút "Xem tất cả (N người)"); giải Đang diễn ra hiện Top 3 và bảng ROI rút gọn 10 dòng kèm dòng của mình, cùng quy tắc đóng băng với trang chi tiết. Các mùa đã qua: bảng có Quán quân, ROI cao nhất, dòng của mình, nhãn Chờ duyệt / Đã trao thưởng; bấm cả dòng mở trang chi tiết (bảng phiên cuối). Dòng "Tiền ảo, không phải lợi nhuận thực".
- `/giai-dau/<mã>` (`ContestDetailView.tsx`, thiết kế lại 27/11/2026): bục vinh danh Top 3 (Hạng 1 ở giữa nhô cao, viền và nền vàng, vương miện; Hạng 2 viền bạc bên trái, Hạng 3 viền đồng bên phải; avatar, biệt danh, ROI, số phiên có lệnh, nhãn Quán quân / Dẫn đầu, Á quân, Hạng ba hoặc Chưa đủ ĐK). Bảng xếp hạng có thanh mờ sau số ROI theo tỷ lệ |ROI| lớn nhất và cột Giải thưởng; quy tắc đồng hạng, đủ điều kiện ở tooltip (?) cạnh tiêu đề. Thẻ Giải thưởng: mỗi hạng mục một thẻ nhỏ có huy chương vàng, bạc, đồng, xanh ngọc. Màu huy chương là token `medal-gold`, `medal-silver`, `medal-bronze` (`app/globals.css`). Người đã tham gia có thanh "Vị trí của bạn" phía trên bảng (hạng, ROI, số phiên có lệnh, giải thưởng); dòng của mình trên bảng có nền `pos/10`, viền trái `pos`, chữ đậm và nhãn "Bạn". Giải Đã trao thưởng: mở trang thì một đợt pháo hoa bắn thẳng lên từ tâm thẻ Quán quân ở bục vinh danh, bung gọn phía trên thẻ, một lần mỗi lượt vào trang (`ContestConfetti.tsx`, thư viện `canvas-confetti`; màu token `confetti-*`; tắt khi người dùng chọn giảm chuyển động).
- Hộp Tham gia (`JoinContest.tsx`): ô biệt danh khi chưa có, hộp tích đồng ý thể lệ kèm link và phiên bản; thể lệ vừa đổi thì API trả 409 và người dùng đọc lại.
- `/giai-dau/<mã giải>` (`ContestDetailView.tsx`): bảng Hạng, Biệt danh, ROI, Phiên có lệnh (nhãn Chưa đủ ĐK), dòng của mình tô nền, ngoài top 100 thì thêm dòng "…" rồi dòng của mình kèm phân vị; đường ROI theo phiên và sụt giảm lớn nhất của mình; bảng giải thưởng; Rời giải qua hộp xác nhận.
- Ô chọn tài khoản (`web/components/paper/PaperAccount.tsx`) trên hàng tab của `/dau-tu-gia-lap`: Tập luyện và các giải đã tham gia, tài khoản nằm trên URL `?tai-khoan=<mã giải>` và đi theo tab. Tài khoản giải ẩn nút Đặt lại vốn; giải đã kết thúc thay form lệnh bằng dòng "chỉ còn xem".

## API

Route ở `wyckoff/web/contest_routes.py`; mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử nhận 401 `trial_limited`.

| Route | Việc |
|---|---|
| `GET /api/contests` | Danh sách giải (trạng thái, thời gian, số người, đã tham gia, dòng của mình), `menu` (hiện mục Giải đấu), biệt danh, giải thưởng, `rules_version`, `ceremonies` (lễ sắp hoặc đang diễn ra). Theo trạng thái: Sắp mở có `roster` (tối đa `ROSTER_MAX` = 60 người chưa rời: tên công khai, `you`, `avatar` chỉ gồm `skin`, `hair`, `cloth` hoặc null); Đang diễn ra có `board` (`rows` top `BOARD_PREVIEW` = 10, `me`, `as_of`, `frozen`, như trang chi tiết); đã qua có `champion` (`nickname`, `roi_pct` của người nhận giải Hạng 1, null khi chưa có; `top_nickname`, `top_roi_pct` của phiên cuối), null khi bảng còn đóng băng hoặc chưa xếp phiên cuối |
| `GET /api/contests/rules` | Thể lệ: `title`, `version`, `updated`, `body` (Markdown) |
| `GET /api/contests/{mã}` | Thông tin giải, top 100 (`rows`: hạng, biệt danh, ROI, số phiên có lệnh, đủ điều kiện), dòng của mình (`me`, có sụt giảm lớn nhất, `rank_frozen`), ROI theo phiên của mình (`history`), `as_of` (phiên của bảng), `frozen`, `ceremony`; 404 không có giải. Mỗi dòng `rows`, `me` có thêm `avatar` (chỉ `skin`, `hair`, `cloth`, null là chưa tạo) và `prize` (`kind`, `label`, `plan`, `days`, `medal`, `projected`; null là không có giải): tính theo cơ cấu hiện hành bằng `pick_winners` (`ContestStore.row_prizes`): người chưa đủ phiên có lệnh thì giải đôn xuống; bảng phiên cuối đã công khai của giải đã kết thúc (`projected` false) bỏ thêm người bị admin loại, bảng khác là dự kiến; không xét điều kiện tài khoản. Chỉ để hiển thị: giải đã trao theo cơ cấu cũ (Hạng 4 – 10) cũng hiện theo Top 5 (người dùng chọn 27/11/2026), còn `contest_prizes`, gói đã cộng và huy chương ở lễ giữ nguyên |
| `GET /api/contests/{mã}/race` | [Đường đua](#đường-đua): `sessions`, `public_to`, `last`, `freeze_from`, `runners` (biệt danh, màu nhân vật, `points` theo phiên), `frames` (áo, diễn biến, phân bố ROI theo phiên), `mine`, `index` (VN-Index từ vạch xuất phát); 404 không có giải |
| `GET /api/contests/{mã}/ceremony` | Trang lễ: `contest`, `ceremony` (null là chưa có lịch; có `ends_at`, `paused`, `duration_s`, `music`), `show` (kịch bản: `timeline`, `elapsed_s`, `paused`, `duration_s`, `replay`, `music`; null khi lễ chưa diễn ra), `hall` (`present`, `seats` kèm `reaction`, `reaction_ms`, `others`, `claps`), `avatar`, `profile`, `is_admin`, `speech` (lời phát biểu của mình, null khi không thuộc 3 hạng đầu), `reactions` |
| `POST /api/contests/{mã}/ceremony/presence` | Tín hiệu đang xem `{clap, reaction}` → `ceremony`, `show`, `hall`; 409 lễ không diễn ra, 422 icon không hợp lệ |
| `PUT /api/contests/{mã}/ceremony/speech` | Lời phát biểu `{text}` (3 hạng đầu, trước giờ lễ; chuỗi rỗng là xóa) → `speech`; 422 kèm lý do; 20 lần mỗi giờ |
| `GET /api/contests/{mã}/ceremony/audio/{khóa}.mp3` | File thuyết minh của một câu (khóa có trong kịch bản đã gửi); 404 chưa dựng |
| `GET /api/contests/ceremony/music/{tên}` | File nhạc trong thư mục nhạc của lễ; 404 không có |
| `PUT /api/contests/{mã}/ceremony/rsvp` | Nhắc tôi `{on}`; 409 lễ chưa có lịch hoặc đã bắt đầu |
| `POST /api/contests/{mã}/join` | `{accept_rules: true, rules_version}`; 409 thể lệ đã đổi, 422 chưa có biệt danh, ngoài thời gian đăng ký, tài khoản chưa đủ điều kiện |
| `POST /api/contests/{mã}/leave` | `{confirm: true}`: rời giải, giữ tài khoản và lệnh |
| `PUT /api/contests/profile` | Đặt, đổi biệt danh (422 kèm lý do) |
| `GET /api/contests/avatar`, `PUT /api/contests/avatar` | Nhân vật của mình (`avatar` null là chưa tạo, kèm `profile`, `medals`, `gown`); lưu `{skin, hair, cloth, style, outfit, acc, medal?}` (`medal`: mã giải mình nhận giải), 422 lựa chọn sai hoặc không có huy chương đó, 409 lễ đang diễn ra (`locked`). `GET /api/contests` cũng có `avatar` |
| `GET /api/paper/accounts` | Tài khoản giải của mình cho ô chọn tài khoản |
| `/api/paper*?account=<mã>` | Mọi route Đầu tư giả lập nhận `account`: tài khoản của giải đó; 404 chưa tham gia, 409 đặt lại vốn hoặc đặt lệnh ngoài thời gian giải |
| `POST /api/contests/{mã}/share` | Tạo thẻ chia sẻ `{confirm: true}` (201); 422 chưa có hạng, chưa có biệt danh, đã rời hoặc bị loại, quá 20 thẻ. `GET /api/contests/{mã}` có `shares` (thẻ của mình, kèm `views`, `signups`) |
| `DELETE /api/contests/shares/{token}` | Thu hồi thẻ của mình (204); 404 không có hoặc của người khác |
| `GET /api/share/{token}` | Công khai: số liệu đã chụp của thẻ (biệt danh, giải, ngày, ROI, hạng, số người, phân vị, số phiên) và `medal` (huy chương nhận ở giải, tính lúc xem); 404 đã thu hồi |
| `POST /api/share/{token}/open` | Công khai: đếm một lượt mở (204) |
| `GET /api/admin/contests` | Admin: mọi giải kèm số người thắng, số đã cộng gói |
| `GET /api/admin/contests/{mã}` | Admin: bảng phiên cuối (`rows`: hạng, biệt danh, tài khoản, ROI, sụt giảm, phiên có lệnh, `disqualified`, `issue`, `prize`), `can_award`, `award_blocker` |
| `GET /api/admin/contests/{mã}/orders?login=` | Admin: lệnh, lệnh khớp trong tài khoản giải của một người; ghi `admin_log`; 404 không tham gia |
| `POST /api/admin/contests/{mã}/disqualify` | Admin: `{confirm: true, login, reason}`, `reason` rỗng là bỏ loại; trả người thắng thêm, bớt và bảng mới; 409 đã cộng gói |
| `POST /api/admin/contests/{mã}/prizes` | Admin: trao thưởng `{confirm: true}` → `granted`, `emailed`, `review`; 409 đã trao, chưa kết thúc, người thắng có vấn đề tài khoản |
| `PUT /api/admin/contests/{mã}/ceremony` | Admin: đặt, đổi lịch lễ `{confirm: true, starts_at, palette, title, subtitle, music_bg, music_award}` (giờ Việt Nam `2026-12-05T20:00`; nhạc là tên file trong thư mục nhạc, rỗng là không có) → bảng mới có `ceremony` (kèm `reminded`), `frozen`, `board_revealed_at`, `palettes`, `music_files`, `speeches`; 422 kèm lý do; ghi `contest_ceremony` |
| `POST /api/admin/contests/{mã}/ceremony/speech` | Admin: duyệt hoặc ẩn lời phát biểu `{confirm: true, login, status: approved|hidden}`; 404 không có; ghi `contest_speech` |
| `POST /api/admin/contests/{mã}/ceremony/cancel` | Admin: hủy lễ chưa diễn ra `{confirm: true}`; 409 không có lễ sắp diễn ra; ghi `contest_ceremony_cancel` |
| `POST /api/admin/contests/{mã}/ceremony/pause`, `.../resume` | Admin: tạm dừng, chạy tiếp kịch bản `{confirm: true}`; 409 lễ không diễn ra hoặc đã ở trạng thái đó; ghi `contest_ceremony_pause`, `contest_ceremony_resume` |
| `POST /api/admin/contests/{mã}/reveal` | Admin: công bố bảng đang đóng băng `{confirm: true}`; 409 giải chưa kết thúc hoặc đã công bố; ghi `contest_reveal` |

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Tài liệu | File này, dòng #86 trong roadmap. Ngày 22/11/2026 |
| 2. Xử lý quyền cho tài khoản ảo | Dữ liệu sự kiện quyền, cộng tiền, cổ phiếu vào tài khoản #85; làm cùng hoặc ngay sau #85. Xong ngày 24/11/2026: không có nguồn sự kiện quyền nên bù tiền theo giá đã điều chỉnh của `cache/` (`wyckoff/paper/rights.py`, bảng `paper_marks`, `paper_rights`), chạy trong `scripts/paper_match.py`; `tests/test_paper_rights.py` |
| 3. Lõi giải | `wyckoff/contests.py`: migration, tạo giải, tham gia, xếp hạng (ROI, sụt giảm, phân vị), điều kiện nhận giải, chọn người thắng; test với dữ liệu DEMO, test xếp hạng tái lập được. Xong ngày 24/11/2026: `config/contests.yaml`, `ContestStore` (biệt danh, tham gia, rời, loại, `rank`, `board`, `history`, `close`), điều kiện tài khoản `account_issue_from`; `tests/test_contests.py` |
| 4. Script và lịch | `scripts/contest.py create|rank|close [--dry-run]`, lịch sau job khớp lệnh của #85 trên máy và VM. Script xong ngày 24/11/2026 ([Script](#script)); timer trên VM xong ngày 27/11/2026 ([Lịch trên VM](#lịch-trên-vm), [#158](https://github.com/trungvdn/wyckoff-agent/pull/158)) |
| 5. API và giao diện | Mục menu Giải đấu (ẩn khi không có giải), trang `/giai-dau`, trang chi tiết, ô chọn tài khoản ở Đầu tư giả lập, biệt danh, thể lệ; [handoff-dashboard.md](handoff-dashboard.md), test giao diện. Xong ngày 24/11/2026 ([Giao diện](#giao-diện), [API](#api)): thể lệ bản nháp `config/legal/the-le-giai-dau.md`, phiên bản đồng ý lưu ở `contest_entries.rules_version`; `tests/test_contest_api.py`. Chưa có test Playwright, chưa làm `max_symbol_weight` |
| 6. Thẻ chia sẻ | `share_cards`, route công khai, `next/og`, ảnh dọc, đếm lượt mở. Xong ngày 24/11/2026 ([Thẻ chia sẻ](#thẻ-chia-sẻ)); test trong `tests/test_contest_api.py`, `tests/test_auth.py` |
| 7a. Trao thưởng phía admin | Trang quản trị, `BillingStore.grant(source="contest")`, email người thắng. Xong ngày 24/11/2026 ([Giải thưởng](#giải-thưởng-giai-đoạn-a)); `tests/test_contest_awards.py` |
| 7b. Nhân vật | Trang tạo nhân vật (màu da, kiểu và màu tóc, trang phục, màu áo, phụ kiện; lưu dạng chỉ số), mockup duyệt ngày 24/11/2026. Xong ngày 24/11/2026 ([Nhân vật](#nhân-vật)); test trong `tests/test_contests.py`, `tests/test_contest_api.py` |
| 7c. Lịch lễ | Lịch và đếm ngược, nhắc lịch, đóng băng bảng xếp hạng công khai 5 phiên cuối. Xong ngày 24/11/2026 ([Lịch lễ](#lịch-lễ)); `tests/test_ceremonies.py` |
| 7d. Hội trường 3D | Kịch bản theo thời gian, người có mặt, vỗ tay, xem lại. Xong ngày 24/11/2026 ([Hội trường](#hội-trường)); `tests/test_ceremony_show.py` |
| 7e. Điều chỉnh lễ | Kịch bản tối đa 10 phút, phát biểu của 3 hạng đầu, thuyết minh tiếng Việt, nhạc admin chọn, vỗ tay từ file mẫu, icon cảm xúc, huy chương và người trao giải, script lễ thử. Người dùng duyệt kế hoạch ngày 24/11/2026; xong ngày 24/11/2026 ([Hội trường](#hội-trường), [Lễ thử](#lễ-thử)) |

## Script

`scripts/contest.py` (lõi ở `wyckoff/contests.py`). Có trong image `api` từ 27/11/2026 (`Dockerfile`, `.dockerignore`); trên VM chạy bằng `docker compose -f docker-compose.azure.yml exec api python scripts/contest.py ...`:

```bash
python scripts/contest.py list                        # các giải, trạng thái, số người tham gia
python scripts/contest.py create --month 2026-12 --dry-run   # mặc định tháng sau; đã có thì không tạo lại
python scripts/contest.py rank --dry-run              # xếp các phiên chưa xếp, tới phiên mới nhất cache đã có giá
python scripts/contest.py close --code 2026-12 --dry-run      # sau khi đã xếp phiên cuối
python scripts/contest.py remind --dry-run            # lời nhắc lễ đến hạn, chỉ in; chạy thật còn công bố bảng khi hết lễ
python scripts/contest.py narrate --code 2026-12 --dry-run   # câu thuyết minh của lễ sẽ dựng; bỏ --dry-run để dựng (Azure, --tts edge)
```

- `rank` chạy sau khi đồng bộ giá và sau `scripts/paper_match.py` (khớp lệnh, điều chỉnh quyền). Gặp phiên còn lệnh chờ thì dừng, lần chạy sau thử lại. Phiên đã xếp không tính lại. `--dry-run` chỉ tính phiên đầu tiên chưa xếp, vì phiên sau cần đỉnh và sụt giảm đã lưu của phiên trước.
- `close`: lệnh chờ còn lại hết hạn (`contest_end`), tài khoản giải chỉ còn xem, người thắng ghi vào `contest_prizes`. Gói chưa được cộng, chờ trang quản trị ở bước 7. Điều kiện tài khoản: có trong bảng `accounts`, không phải admin, đã xác minh email, không bị khóa.
- Chạy thử ngày 24/11/2026 trên database máy phát triển: `create --month 2026-12 --dry-run` in "Giải tháng 12/2026 (2026-12) sẽ tạo (thử, không ghi): đăng ký từ 24/11/2026, phiên 01/12/2026 – 31/12/2026".
- Giải nhóm (#102): không có `--code` thì `rank`, `close` xử lý cả giải nhóm (`--code nhom-...` cho một giải), kèm Mamola Score và huy hiệu; đóng giải không có người thắng ([chi tiết](private-league.md#đã-làm-bước-2)).
- `remind`: xem [Lịch lễ](#lịch-lễ).
- Lịch trên VM: xem [Lịch trên VM](#lịch-trên-vm).

### Lịch trên VM

Thêm ngày 27/11/2026. Ba timer trong `deploy/`, chạy `contest.py` trong container `api` (giờ Việt Nam):

| Timer | Lịch | Lệnh | Chạy bù khi VM tắt |
|---|---|---|---|
| `wyckoff-contest-create` | 09:00 ngày 20 hằng tháng | `create` (giải tháng sau; đã có thì thôi) | Có |
| `wyckoff-contest-rank` | 17:00 thứ Hai – thứ Sáu, sau lần khớp 16:40 | `rank` rồi `close` (giải đã xếp phiên cuối) | Có |
| `wyckoff-contest-remind` | 5 phút một lần, mọi ngày | `remind` (nhắc lễ, công bố bảng khi hết lễ) | Không |

- `rank` xếp tới phiên mới nhất có trong `cache/` (theo VNINDEX): giá đẩy lên muộn thì phiên đó xếp ở lần chạy sau. Gặp lệnh chờ thì dừng, không coi là lỗi.
- `close` chạy sau `rank`; giải hết phiên cuối mà chưa xếp được phiên cuối thì thoát mã 1 (unit báo lỗi trong `journalctl`), lần sau thử lại. Người thắng vẫn chờ admin trao thưởng.

```bash
cd /opt/wyckoff-agent && git pull
sudo cp deploy/wyckoff-contest-*.service deploy/wyckoff-contest-*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now wyckoff-contest-create.timer wyckoff-contest-rank.timer wyckoff-contest-remind.timer
systemctl list-timers 'wyckoff-contest-*'
journalctl -u wyckoff-contest-rank -n 50
```

## Lễ trao giải

Người dùng duyệt ngày 24/11/2026 (mockup hội trường bản 2, mockup tạo nhân vật). Nhân vật (7b, [Nhân vật](#nhân-vật)), lịch lễ (7c, [Lịch lễ](#lịch-lễ)) và hội trường (7d, [Hội trường](#hội-trường)) xong.

- Buổi lễ trực tuyến có lịch và đếm ngược, ai đăng nhập cũng vào được. Mỗi người có nhân vật 3D riêng (phong cách hoạt hình tươi sáng, làm mới, không chép tài sản của trang khác), bảng tên là biệt danh giải đấu, ngồi ở hội trường nhìn lên sân khấu.
- Không gian nhà hát: màn nhung, ban công, sân khấu tròn, bậc cầu vồng, cúp lớn, màn LED có viền đèn chạy, đèn rọi. Tông màu mặc định Tím – hồng; admin chọn tông (Tím – hồng, Đỏ – vàng, Xanh công nghệ), tên chương trình (mặc định "ĐÊM VINH DANH") và dòng phụ khi tạo lịch lễ.
- Người dẫn công bố từng giải; người thắng đi lên sân khấu, người trao giải đeo huy chương (Hạng 1 nhận thêm cúp), có pháo giấy, pháo hoa nhẹ, khán giả vỗ tay. Người vắng mặt thì nhân vật vẫn tự lên nhận. Sau phần trao giải mới công bố bảng xếp hạng chung cuộc.
- Kịch bản tự chạy theo giờ, admin có nút tạm dừng và chạy tiếp.
- Bảng xếp hạng công khai và hạng của chính mình đóng băng 5 phiên cuối (vẫn thấy ROI của mình), để buổi lễ còn bất ngờ.
- Gói được cộng ngay lúc admin duyệt (7a), không chờ lễ. Màn LED luôn có dòng tiền ảo và không khuyến nghị mua bán.

### Nhân vật

Xong ngày 24/11/2026 (bước 7b). Trang `/giai-dau/nhan-vat` (nút "Tạo nhân vật" hoặc "Nhân vật của bạn" ở đầu trang Giải đấu), mọi người dùng đã đăng nhập, không cần tham gia giải; phiên chơi thử (#88) không vào được.

- Bố cục theo mockup ngày 27/12/2026 (`web/components/contests/AvatarEditor.tsx`): bên trái là sân khấu 3D với bảng tên, nút phóng to sân khấu, thu phóng, nhìn thẳng và ba động tác Vẫy tay, Vỗ tay, Nâng cúp; bên phải là biệt danh, ba tab và thanh lưu. Từ 1024 px trở xuống thì xếp dọc.
- Tab Diện mạo: màu da (4), kiểu tóc (ngắn, búi, dài, đuôi ngựa, dựng), màu tóc (6). Tab Trang phục: trang phục (áo thun, vest, áo dài, hoodie), màu trang phục (8). Tab Phụ kiện: phụ kiện (không, kính, nơ, mũ phớt, vương miện) và huy chương. Ảnh nhỏ của từng lựa chọn vẽ từ chính mô hình 3D theo màu đang chọn (`useThumbs.ts`, `ThumbPainter`).
- Chưa có huy chương thì có ô "Xem thử huy chương vàng": chỉ đeo trên sân khấu, không lưu. Nút Ngẫu nhiên giữ nguyên huy chương đang đeo.
- Chỉ lưu lựa chọn (chỉ số màu, tên kiểu) ở bảng `contest_avatars` (`user_key`, `data` JSON, `updated`; migration `contests` bước 4), không ảnh hay thông tin cá nhân. Server kiểm tra đủ và đúng khóa (`avatar_error` trong `wyckoff/contests.py`); bảng màu và nhãn ở `web/lib/avatar.ts`, thêm lựa chọn thì sửa cả hai nơi.
- Chưa tạo thì trang hiện nhân vật mặc định chọn theo biệt danh (hoặc tài khoản), không phụ kiện; hội trường (7d) cũng dùng nhân vật mặc định này cho người chưa tạo.
- Bảng tên là biệt danh giải đấu (biệt danh bị ẩn thì "Nhà đầu tư #<số>"), chưa có thì "Bạn". Ô "Biệt danh giải đấu" ở đầu cột tùy chỉnh (27/11/2026): bảng tên đổi ngay khi gõ, nút Lưu nhân vật lưu biệt danh (đã có biệt danh thì hỏi lại trước khi đổi; đặt lần đầu thì không) (`PUT /api/contests/profile`, trùng hay sai luật thì báo lỗi và chưa lưu ngoại hình) rồi ngoại hình. Đã đổi biệt danh trong giải hiện hành thì ô chỉ xem (`nickname_locked` của `GET /api/contests/avatar`, `ContestStore.nickname_locked`). Nút Lưu chỉ bật khi biệt danh hoặc ngoại hình khác bản đã lưu (chưa lưu nhân vật lần nào thì luôn bật). Sân khấu tối ở cả hai giao diện (token `studio-1` tới `studio-3`, `.av-stage` trong `web/app/contest.css`).
- Cảnh 3D dựng bằng three.js (gói `three` 0.170, nạp bằng `import()` chỉ ở trang có 3D): `web/components/avatar/buildAvatar.ts` (`buildAvatar`, `applyPose`, `nameTag`, dùng lại ở hội trường; `low` giảm mặt lưới cho hàng ghế), `StudioStage.tsx` và `studioScene.ts` (sân khấu studio, chỉ vẽ lại khi có thay đổi), `AvatarStage.tsx` (xem trước ở trang lễ). Mô hình nhân vật dựng lại theo mockup nên hội trường và trang lễ cũng đổi dáng theo. Người dùng chọn giảm chuyển động thì nhân vật ở trang lễ không tự xoay, không nhún; ở studio nhân vật luôn đứng yên, chỉ động khi bấm thử động tác. Máy không có WebGL thì hiện thông báo, lựa chọn vẫn lưu được.
- **Áo Dài Trao Giải** (đổi ở Sảnh Gieo Hạt, `docs/games.md#đổi-quà`; 24/12/2026): đang mặc thì áo gấm đỏ, quần lụa, khăn đóng thay trang phục, mũ, nơ
  ở trang nhân vật, hàng ghế và trên sân khấu, kể cả người chưa tạo nhân vật; tóc búi, tóc dựng nằm trong khăn. Không lưu vào `contest_avatars`: server
  trả cờ `gown` riêng (`ContestStore.gowns`, đọc `ArcadeStore.worn("outfit", ...)`), dựng ở `web/components/avatar/aoDai.ts`. Mặc, cởi ở Túi đồ, kể cả
  lúc lễ đang diễn ra.
- Trong lúc có lễ đang diễn ra thì không lưu được nhân vật (409, trang hiện lý do), xem [Lịch lễ](#lịch-lễ).

### Lịch lễ

Xong ngày 24/11/2026 (bước 7c). Lõi ở `wyckoff/ceremonies.py` (`CeremonyStore`, phần dữ liệu `ceremonies`), đóng băng ở `ContestStore` (`freeze_from`, `visible_day`, `frozen`, `reveal`).

**Đóng băng bảng xếp hạng:**

- Từ phiên đầu của 5 phiên cuối giải (`freeze_sessions`), bảng công khai dừng ở phiên cuối trước khoảng đó (`as_of`); chưa có phiên nào trước đó thì bảng trống, ghi "công bố ở lễ trao giải". Bắt đầu đóng băng khi phiên đầu tiên trong khoảng được xếp hạng.
- Dòng của mình: hạng, phân vị giữ ở phiên trước đóng băng (chưa có thì "Chờ công bố"), ROI, sụt giảm, số phiên có lệnh vẫn của phiên mới nhất (`rank_frozen`). ROI theo phiên vẫn đủ, hạng các phiên đóng băng để trống. Trang chi tiết có dòng giải thích đóng băng.
- Thẻ chia sẻ tạo trong lúc đóng băng chụp phiên trước đóng băng; chưa có phiên đó thì không tạo được.
- `contest_standings` vẫn xếp mỗi phiên như cũ; admin vẫn thấy bảng phiên cuối để trao thưởng (7a không đổi).
- Công bố (`contests.board_revealed_at`, migration `contests` bước 5): tự động khi kịch bản lễ tới đoạn bảng chung cuộc hoặc hết lễ (lần chạy `remind` kế tiếp, hoặc lần đầu có người mở trang giải), hoặc admin bấm "Công bố bảng" (khi không tổ chức lễ, hay cần công bố sớm). Giải chưa kết thúc thì không công bố được. Không đóng băng lại.

**Lịch lễ (admin):**

- Trang `/quan-tri/giai-dau` có mục Lễ trao giải (`web/components/admin/CeremonyAdmin.tsx`): giờ lễ (giờ Việt Nam), bảng màu (Tím – hồng, Đỏ – vàng, Xanh công nghệ), chữ chính trên màn LED (mặc định "ĐÊM VINH DANH", tối đa 30 ký tự), dòng phụ (mặc định tên giải, tối đa 80). Đặt, đổi, hủy lịch và Công bố bảng đều qua hộp xác nhận, gửi `{confirm: true}`, ghi `admin_log`.
- Chỉ đặt sau khi giải kết thúc; giờ lễ sau lúc đặt ít nhất 30 phút, trong 60 ngày tới. Lễ dài bằng kịch bản (tối đa 10 phút, [Hội trường](#hội-trường)). Lễ đã bắt đầu thì không đổi, không hủy được. Hủy rồi đặt lại thì người đã bấm Nhắc tôi vẫn được nhắc.
- Bảng `contest_ceremonies` (một lễ mỗi giải: giờ, bảng màu, chữ, `canceled_at`). Trạng thái tính theo giờ: Sắp diễn ra, Đang diễn ra, Đã kết thúc, Đã hủy.

**Người dùng:**

- Băng rôn lễ ở đầu trang Giải đấu (mọi lễ sắp hoặc đang diễn ra) và trang chi tiết giải: chữ chính, giờ lễ có thứ, đếm ngược, số người sẽ được nhắc, nút Nhắc tôi / Bỏ nhắc, link Xem lễ (đang diễn ra: Vào hội trường) (`web/components/contests/CeremonyBanner.tsx`).
- Trang `/giai-dau/<mã giải>/le-trao-giai` (`CeremonyView.tsx`): màn LED theo bảng màu (`web/lib/ceremony.ts`, mã màu của cảnh lễ), đếm ngược, Nhắc tôi, nhân vật của mình (hoặc nhân vật mặc định) và link sửa. Từ giờ lễ trang thành hội trường 3D, hết lễ thì xem lại ([Hội trường](#hội-trường)).
- Người thắng luôn được nhắc, không cần bấm. Bấm Nhắc tôi ghi vào `contest_ceremony_rsvps` (không lưu gì khác).

**Lời nhắc:** `python scripts/contest.py remind [--dry-run]` (`send_reminders` trong `wyckoff/ceremonies.py`).

- Gửi một lần cho mỗi người (người bấm Nhắc tôi và người thắng) trong 60 phút trước giờ lễ: email tới địa chỉ đã xác minh (tài khoản đang hoạt động) và Telegram tới chat đã liên kết khi công tắc Telegram bật ([alerts.md](alerts.md#lễ-trao-giải)). Không phụ thuộc công tắc email cảnh báo, vì người dùng đã tự bấm Nhắc tôi hoặc là người nhận giải.
- Nội dung: tên giải, giờ có thứ, link trang lễ, dòng "nhân vật của bạn sẽ lên sân khấu" cho người thắng, dòng tiền ảo và không khuyến nghị. Không có ROI, hạng, mã hay số tiền.
- Ghi `contest_ceremony_reminders` (theo giờ lễ, kênh đã gửi) khi có kênh gửi được, hoặc khi người đó không có kênh nào; mọi kênh lỗi thì lần chạy sau thử lại. Đổi giờ lễ thì nhắc lại theo giờ mới. SMTP chưa cấu hình thì bỏ kênh email.
- Chạy thật còn công bố bảng của các lễ đã tới đoạn bảng chung cuộc. Chưa có lịch: bật cùng lịch giải, 5 – 10 phút một lần.

### Hội trường

Xong ngày 24/11/2026 (bước 7d). Kịch bản ở `wyckoff/ceremony_show.py`, người có mặt và tạm dừng ở `wyckoff/ceremonies.py`, cảnh 3D ở `web/components/hall/`.

**Kịch bản tất định:** dựng từ người thắng của giải (`contest_prizes`, kể cả người đã thay khi có người bị loại), không gọi LLM, mọi người xem cùng thấy một đoạn tại cùng một giây. Cả lễ tối đa 10 phút (`MAX_S`); độ dài theo số người nhận giải (`duration_s`), giờ kết thúc, khóa nhân vật, mốc công bố bảng và lời nhắc đều theo độ dài này.

| Đoạn | Thời lượng | Nội dung |
|---|---|---|
| Mở màn | 40 giây | Chữ chính, dòng phụ, lời người dẫn, nhạc nền |
| Từng giải | 20 giây mỗi giải | Giải Ổn định trước, rồi từ hạng thấp lên, Hạng 1 cuối. 7 giây đầu người dẫn công bố, không nhạc, màn LED hiện tên từ giây thứ 3; rồi nhạc lên nhận giải, người thắng đi từ ghế (có mặt) hoặc từ cánh gà (vắng mặt) lên sân khấu, người trao giải mang huy chương ra đeo cho người thắng (Hạng 1 nhận thêm cúp và nâng cúp); pháo giấy, pháo hoa nhẹ (giải cao nhất), khán giả vỗ tay. Màn LED: nhãn giải, biệt danh, ROI, phần thưởng |
| Phát biểu | 25 giây, sau giải của mỗi người trong 3 hạng đầu | Không nhạc. Người dẫn mời, rồi đọc lời phát biểu đã duyệt (giọng thứ hai), màn LED hiện lời; không có lời đã duyệt thì người dẫn nói lời cảm ơn mặc định |
| Vinh danh (gộp) | 20 giây | Chỉ khi lễ sẽ quá 10 phút: các giải thấp nhất gộp một đoạn, màn LED hiện danh sách, người nhận đi ra từ cánh gà đeo huy chương Vinh danh |
| Bảng chung cuộc | 45 giây | Top 10 trên màn LED, số người tham gia, nhạc nền |
| Bế mạc | 20 giây | Người nhận giải ra hàng trước vẫy tay, lời cảm ơn |

- Bảng xếp hạng được công bố khi kịch bản tới đoạn bảng chung cuộc (lần tải trang hay lần chạy `remind` đầu tiên sau mốc đó), không chờ hết lễ.
- Trong lúc lễ diễn ra, API không gửi nội dung của đoạn bắt đầu sau hơn 8 giây nữa (`data: null`), nên không xem trước được người thắng. Hết lễ thì gửi đủ.
- Tạm dừng (admin, ô Điều khiển trên trang lễ, qua hộp xác nhận): kịch bản đứng yên với mọi người xem, khán giả thấy dòng "Người vận hành đang tạm dừng"; thời gian dừng cộng vào giờ kết thúc (`paused_at`, `paused_total_s`). Ghi `contest_ceremony_pause` / `contest_ceremony_resume` kèm giây đang ở.

**Người có mặt, vỗ tay, cảm xúc:**

- Trang lễ gửi tín hiệu 5 giây một lần trong lúc lễ diễn ra (tab ẩn thì nghỉ); người có tín hiệu trong 15 giây gần nhất là đang xem. Bảng `contest_ceremony_presence` (giải, tài khoản, lần đầu, lần cuối, lần vỗ tay cuối, số lần vỗ tay, icon cuối và lúc gửi; migration `ceremonies` bước 6, 7), không lưu gì khác.
- Tối đa 48 ghế (6 hàng × 8), xếp theo người vào trước; người sau thành "+N người ngoài khán phòng". Mỗi ghế là nhân vật của người đó (chưa tạo thì nhân vật mặc định) với bảng tên là biệt danh giải đấu, chưa có thì "Khách".
- Nút Vỗ tay cách nhau ít nhất 1 giây; nhân vật của người vừa vỗ tay vỗ tay trên ghế trong 6 giây. Lễ không diễn ra thì 409.
- Icon cảm xúc 👏 ❤️ 🎉 😮 😂 🔥 (`REACTIONS`, nhãn ở `web/lib/ceremony.ts`): bay lên trên ghế người gửi rồi mờ dần (server giữ 4 giây), mỗi người tối đa một icon mỗi giây, gửi kèm tín hiệu đang xem.
- Không có tài khoản, email trong dữ liệu gửi cho trình duyệt: ghế và người thắng nhận diện bằng `seat_id` (băm của giải và tài khoản).

**Xem lại:** hết lễ, trang lễ chạy lại kịch bản theo đồng hồ trình duyệt: Phát, Dừng, nút nhảy tới từng đoạn (Mở màn, từng giải, Bảng xếp hạng chung cuộc), âm thanh chạy theo. Hội trường không có khán giả. Đường vào (27/11/2026, `web/components/contests/CeremonyReplay.tsx`): trang chi tiết giải hiện thẻ "Lễ trao giải đã diễn ra" (giờ lễ, thời lượng, nút Xem lại lễ trao giải) thay chỗ banner lễ; bảng Các mùa giải đã qua ở `/giai-dau` có nút phát cạnh trạng thái khi `ceremony_replay` (`GET /api/contests`, lễ đã kết thúc, không hủy).

**Phát biểu:**

- 3 hạng đầu viết lời phát biểu ở trang lễ trước giờ lễ (khung Lời phát biểu của bạn), tối đa 200 ký tự, không có đường link (`clean_speech`); chuỗi rỗng là xóa. Lễ bắt đầu thì không sửa được.
- Bảng `contest_ceremony_speeches` (giải, tài khoản, chữ, trạng thái `pending` / `approved` / `hidden`, lúc sửa, lúc duyệt; migration `ceremonies` bước 5). Sửa lại thì về chờ duyệt.
- Admin duyệt hoặc ẩn ở mục Lễ trao giải của hộp Duyệt (qua hộp xác nhận, ghi `contest_speech`). Chỉ lời đã duyệt vào kịch bản.

**Huy chương:**

- Theo nhãn giải (`MEDALS` trong `wyckoff/ceremony_show.py`): Hạng 1 cúp vô địch (huy chương vàng, cầm cúp trên sân khấu), Hạng 2 bạc, Hạng 3 đồng, các giải còn lại và giải Ổn định Vinh danh. Tính từ `contest_prizes`, không có bảng riêng; người bị loại sau đó mất huy chương.
- Đeo trên nhân vật: trang Nhân vật có ô chọn huy chương mình có (`medal` trong `contest_avatars.data` là mã giải, server kiểm tra quyền; `GET /api/contests/avatar` trả `medals`, nhân vật trả kèm `medal_kind`). Hiện ở hội trường, trang Nhân vật và trang công khai của thẻ chia sẻ (`medal`, tính lúc xem).
- Màu kim loại và dải đeo ở `MEDAL_STYLE` (`web/lib/ceremony.ts`), mô hình ở `buildMedal` (`buildAvatar.ts`).

**Âm thanh:** mặc định tắt, nút Bật âm thanh (`web/components/hall/hallAudio.ts`).

- Vỗ tay: cắt từ file mẫu `web/public/sounds/applause.mp3` (tiếng vỗ tay khán phòng nhỏ, nguồn Pixabay, giấy phép Pixabay Content License) theo bốn mức (của mình, nhẹ, vừa, mạnh): đoạn ngẫu nhiên, tốc độ và vị trí trái phải khác nhau, nhiều lớp chồng lên. Chưa tải xong thì dùng tiếng tổng hợp.
- Nhạc: admin chọn nhạc nền buổi lễ và nhạc lúc lên nhận giải khi đặt lịch (`music_bg`, `music_award`; migration `ceremonies` bước 8, 9), từ các file `.mp3` trong thư mục nhạc của lễ (`data/ceremony/music/`, biến `WYCKOFF_CEREMONY_DIR`, không commit). Nhạc nền ở mở màn, bảng chung cuộc, bế mạc; nhạc nhận giải sau phần công bố; tắt khi công bố và phát biểu; nhỏ hẳn khi người dẫn nói. Không có nhạc nhận giải thì tiếng kèn tổng hợp. Chỉ dùng nhạc có quyền sử dụng (tự sáng tác, mua giấy phép, nhạc miễn phí bản quyền); repo không kèm nhạc, nhạc phim hay bài hát có bản quyền không dùng được.
- Thuyết minh: câu người dẫn có sẵn trong kịch bản (`host`: `t` giây trong đoạn, chữ, giọng `host` / `guest`), giọng Azure `vi-VN-HoaiMyNeural` (người dẫn), `vi-VN-NamMinhNeural` (lời phát biểu), dựng trước giờ lễ bằng `python scripts/contest.py narrate --code <mã>` (dùng lại `AzureSpeaker` / `EdgeSpeaker` của `wyckoff/course_video.py`, khóa `AZURE_SPEECH_KEY`). File `data/ceremony/<mã giải>/<khóa>.mp3`, khóa là băm của giọng và chữ nên câu đổi thì dựng câu mới; đã có thì bỏ qua (`--force` dựng lại). Câu chưa có file chỉ hiện chữ. Đổi người thắng, lời phát biểu hay chữ lễ thì chạy lại `narrate`. Trên server, container đọc `/data/ceremony` (mount chỉ đọc từ `data/ceremony` trên VM, `docker-compose.azure.yml`): dựng ở máy phát triển rồi chép `data/ceremony/music/` và `data/ceremony/<mã giải>/` lên `/opt/wyckoff-agent/data/ceremony/` (ví dụ `scp -r`). Thư mục chưa có thì lễ chạy không nhạc, chỉ hiện chữ.

**Trợ năng:**

- Người dùng chọn giảm chuyển động: người thắng và huy chương hiện thẳng trên sân khấu, không người trao giải đi ra, không pháo giấy, máy quay không lia.
- Khung Đang diễn ra (`aria-live`) có chữ của đoạn hiện tại (lời người dẫn, câu đang đọc in đậm, lời phát biểu, người thắng, huy chương, bảng chung cuộc) và khung Đã trao, nên theo dõi được không cần cảnh 3D. Máy không có WebGL thì hiện thông báo, các khung chữ vẫn đủ.
- Màn LED luôn có dòng "Tiền ảo · Không phải khuyến nghị mua bán".

**Code:** `buildHall.ts` (sân khấu, ghế, LED vẽ bằng canvas có danh sách và lời phát biểu xuống dòng, đèn, pháo giấy, icon cảm xúc), `HallStage.tsx` (vòng vẽ theo giây của kịch bản, người trao giải, huy chương, máy quay theo đoạn, kéo để xoay), `CeremonyHall.tsx` (đồng bộ đồng hồ với server, tín hiệu, Vỗ tay, cảm xúc, xem lại, điều khiển admin, khung chữ), `hallAudio.ts`. Kiểm tra trên trình duyệt ngày 24/11/2026 với database thử: lễ đang diễn ra, vỗ tay, tạm dừng và chạy tiếp, xem lại, màn hẹp 375px; bản 7e kiểm tra bằng [lễ thử](#lễ-thử).

### Lễ thử

`scripts/ceremony_demo.py` dựng một giải thử đã kết thúc để xem cả buổi lễ trên máy, chỉ với Postgres trên máy này (`localhost`):

```bash
python scripts/ceremony_demo.py --people 30 --at "2026-11-25T20:00" --dry-run   # in, không ghi
python scripts/ceremony_demo.py --people 30 --thuyet-minh azure --mo-phong     # lễ sau 1 phút, có thuyết minh, khán giả ảo
python scripts/ceremony_demo.py --xoa                                            # xóa mọi giải thử và tài khoản thử
```

- Giải mang mã tháng trống đầu tiên từ `2000-01`, tên "Giải thử lễ trao giải MM/YYYY"; tài khoản `thu-<tháng>-<số>@vidu.vn` (không đăng nhập được), biệt danh, ROI, nhân vật ngẫu nhiên (`--seed` để tạo lại đúng bộ cũ). Người thắng đeo huy chương, 3 hạng đầu có lời phát biểu đã duyệt.
- `--khan-gia` số người ngồi sẵn trong hội trường (mặc định 20); `--mo-phong` cho khán giả ảo vỗ tay, gửi icon tới hết lễ; `--music-bg`, `--music-award` tên file trong thư mục nhạc; `--palette`, `--title`.
- In link trang lễ ở cổng 3000; API phải chạy code của nhánh này.

## Quyết định

Người dùng chốt ngày 22/11/2026:

| Câu hỏi | Quyết định |
|---|---|
| Cách xếp hạng | ROI là hạng chính; điều kiện nhận giải (ít nhất 3 phiên có lệnh, một người một tài khoản, admin kiểm tra); thêm giải Ổn định theo mức sụt giảm; giới hạn tỷ trọng một mã có sẵn trong config, mặc định tắt |
| Chu kỳ | Bắt đầu với giải tháng; giải quý để sau |
| Giải thưởng giai đoạn A | Gói dịch vụ |
| Vốn mỗi giải | 100.000.000 đồng mỗi tháng, cấp một lần khi tham gia (sửa ngày 22/11/2026, trước là 500.000.000 đồng). Tài khoản tập luyện của #85 cũng 100.000.000 đồng |
| Tên hiện trên bảng xếp hạng | Biệt danh người dùng tự đặt |
| Lễ trao giải (24/11/2026) | Đóng băng bảng xếp hạng và hạng của mình 5 phiên cuối; kịch bản tự chạy theo giờ, admin tạm dừng được; người thắng vắng mặt thì nhân vật vẫn tự lên nhận; làm trao thưởng phía admin (7a) trước |
| Vị trí trên giao diện | Mục menu Giải đấu riêng (`/giai-dau`) chỉ để xem giải; đặt lệnh trong giải ở Đầu tư giả lập qua ô chọn tài khoản; mục menu ẩn khi không có giải |
