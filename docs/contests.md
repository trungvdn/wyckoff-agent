# Giải đấu đầu tư giả lập

Roadmap #86. Giải đấu theo tháng trên Đầu tư giả lập (#85): mỗi người tham gia được cấp một tài khoản 100.000.000 đồng tiền ảo riêng cho mỗi giải tháng, xếp hạng theo tỷ suất sinh lời (ROI) sau tháng, người đứng đầu nhận gói dịch vụ. Mục tiêu là giữ người dùng quay lại (tự mua bán một mình dễ chán) và tạo lan truyền qua thẻ chia sẻ thành tích.

Kế hoạch trình và người dùng chốt ngày 22/11/2026 ([Quyết định](#quyết-định)). Mockup bốn màn hình (Giải đấu, chi tiết giải, ô chọn tài khoản, thẻ chia sẻ) duyệt ngày 24/11/2026. Bước 2 – 4 (quyền, lõi giải, script), bước 5 (API, giao diện), bước 6 (thẻ chia sẻ), bước 7a (trao thưởng phía admin) và 7b (nhân vật) xong ngày 24/11/2026. Chưa có lịch lễ, hội trường 3D (7c, 7d), lịch chạy, nên giải chưa mở cho người dùng.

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

**Điều kiện nhận giải:**

| Điều kiện | Mức |
|---|---|
| Số phiên có lệnh khớp | Ít nhất 5 phiên trong giải |
| Tài khoản | Email đã xác minh, một người một tài khoản; tài khoản bị khóa thì loại |
| Kiểm tra trước khi trao | Admin xem lịch sử lệnh của người thắng ở trang quản trị; nghi ngờ nhiều tài khoản hay lợi dụng lỗi khớp thì loại, ghi lý do |

Người chưa đủ điều kiện vẫn có hạng trên bảng, kèm ghi chú "Chưa đủ điều kiện nhận giải"; giải chuyển cho người kế tiếp đủ điều kiện.

**Giới hạn tỷ trọng một mã:** tùy chọn trong config (`max_symbol_weight`), mặc định tắt. Bật thì OMS từ chối lệnh mua làm một mã vượt tỷ lệ này của tổng tài sản. Chưa làm (bước 5 để lại): OMS cần giá đóng cửa để tính tổng tài sản; làm khi cần trước lúc mở giải.

**Mã tăng trần, giảm sàn:** phiên mà giá cao nhất bằng giá thấp nhất bằng giá trần (không còn người bán) thì lệnh mua ở giá trần không khớp; đối xứng với giá sàn cho lệnh bán. Quy tắc này thêm vào bộ khớp của #85 (khớp một phần khi giá chạm đúng giá đặt) để không lợi dụng được.

## Giải thưởng giai đoạn A

Gói dịch vụ, cộng bằng `BillingStore.grant` (`source="contest"`), không tạo đơn hay phiếu thu, không vướng thanh toán. Mức trong `config/contests.yaml`:

| Giải | Thưởng |
|---|---|
| Hạng 1 | Gói năm (365 ngày) |
| Hạng 2 – 3 | 90 ngày gói tháng |
| Hạng 4 – 10 | 30 ngày gói tháng |
| Giải Ổn định | 30 ngày gói tháng: người có ROI dương và mức sụt giảm lớn nhất thấp nhất, trong số người đủ điều kiện và chưa nhận giải hạng |

- Sau phiên cuối, giải ở trạng thái Chờ duyệt. Admin xem danh sách người thắng ở trang quản trị (#42), bấm Trao thưởng (cần `{confirm: true}`, ghi `admin_log`); người thắng nhận email.

**Đã làm (bước 7a, 24/11/2026):** `wyckoff/contest_awards.py` (`ContestAwards`), thẻ Giải đấu ở `/quan-tri` (`web/components/admin/ContestsAdmin.tsx`).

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
- Link tuyệt đối của ảnh xem trước lấy từ `WYCKOFF_PUBLIC_URL` (đã thêm vào service `web` của `docker-compose*.yml`), không có thì theo host của yêu cầu. Trang đặt `noindex`.

## Dữ liệu và quyền riêng tư

- Bảng mới: `contests`, `contest_entries` (người tham gia, tài khoản giải, lúc vào, trạng thái đủ điều kiện, lý do loại), `contest_standings`, `contest_prizes`, `contest_profiles` (biệt danh), `share_cards`.
- Lệnh, danh mục trong tài khoản giải là dữ liệu riêng như #85 (`for_user`); chỉ hạng, ROI, biệt danh là công khai trong giải. Không gửi LLM.
- Admin xem được lịch sử lệnh của người thắng để kiểm tra, mỗi lần xem ghi `admin_log`.

## Giao diện

| Trang | Đường dẫn | Nội dung |
|---|---|---|
| Giải đấu | `/giai-dau` | Mục menu riêng: giải đang diễn ra, sắp mở, đã qua; nút Tham gia |
| Chi tiết giải | `/giai-dau/<mã giải>` | Bảng xếp hạng top 100, dòng của mình, ROI theo phiên của mình, giải thưởng, thể lệ, nút Tạo thẻ chia sẻ |
| Thể lệ | `/giai-dau/the-le` | Văn bản `config/legal/the-le-giai-dau.md` (bản nháp, có phiên bản) |
| Thẻ chia sẻ | `/chia-se/<token>` | Trang công khai: thẻ thành tích, nút "Tham gia giải tháng sau" dẫn tới đăng ký |

**Mục menu riêng, đặt lệnh vẫn ở Đầu tư giả lập:**

- "Giải đấu" là mục menu ngang hàng Đầu tư giả lập, đặt ngay sau nó. Trang Giải đấu chỉ để xem: bảng xếp hạng, giải thưởng, thể lệ, thẻ chia sẻ, và sau này logo nhà tài trợ (giai đoạn C). Tách khỏi trang tập luyện để người mới không bị bảng xếp hạng đẩy sang tâm lý đua ROI, và để người đến từ link chia sẻ thấy ngay giải.
- Không có form lệnh hay sổ lệnh riêng cho giải. Các trang Tổng quan, Sổ lệnh, Lịch sử của #85 có ô chọn tài khoản (Tập luyện / giải đang tham gia). Nút "Giao dịch trong giải" ở trang Giải đấu mở `/dau-tu-gia-lap?tai-khoan=<mã giải>`, chọn sẵn tài khoản giải.
- Mục menu chỉ hiện khi có giải Sắp mở hoặc Đang diễn ra, hoặc khi người dùng đã từng tham gia một giải; không thì ẩn, để không có trang trống trong lúc chưa đủ điều kiện mở giải. Cùng cách mục Sổ lệnh chỉ hiện khi bật đặt lệnh (#71). Khi hiện, menu có 8 mục (màn hẹp hai hàng bốn tab, từ 640px một hàng tám cột); người chơi thử không có mục này.

**Đã làm (bước 5, 24/11/2026):**

- `/giai-dau` (`web/components/contests/ContestsView.tsx`): thẻ từng giải Sắp mở, Đang diễn ra với hạng, ROI, số phiên có lệnh của mình (đã tham gia) hoặc câu giải thưởng và nút Tham gia; giải đã qua thành bảng; dòng "Tiền ảo, không phải lợi nhuận thực".
- Hộp Tham gia (`JoinContest.tsx`): ô biệt danh khi chưa có, hộp tích đồng ý thể lệ kèm link và phiên bản; thể lệ vừa đổi thì API trả 409 và người dùng đọc lại.
- `/giai-dau/<mã giải>` (`ContestDetailView.tsx`): bảng Hạng, Biệt danh, ROI, Phiên có lệnh (nhãn Chưa đủ ĐK), dòng của mình tô nền, ngoài top 100 thì thêm dòng "…" rồi dòng của mình kèm phân vị; đường ROI theo phiên và sụt giảm lớn nhất của mình; bảng giải thưởng; Rời giải qua hộp xác nhận.
- Ô chọn tài khoản (`web/components/paper/PaperAccount.tsx`) trên hàng tab của `/dau-tu-gia-lap`: Tập luyện và các giải đã tham gia, tài khoản nằm trên URL `?tai-khoan=<mã giải>` và đi theo tab. Tài khoản giải ẩn nút Đặt lại vốn; giải đã kết thúc thay form lệnh bằng dòng "chỉ còn xem".

## API

Route ở `wyckoff/web/contest_routes.py`; mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử nhận 401 `trial_limited`.

| Route | Việc |
|---|---|
| `GET /api/contests` | Danh sách giải (trạng thái, thời gian, số người, đã tham gia, dòng của mình), `menu` (hiện mục Giải đấu), biệt danh, giải thưởng, `rules_version` |
| `GET /api/contests/rules` | Thể lệ: `title`, `version`, `updated`, `body` (Markdown) |
| `GET /api/contests/{mã}` | Thông tin giải, top 100 (`rows`: hạng, biệt danh, ROI, số phiên có lệnh, đủ điều kiện), dòng của mình (`me`, có sụt giảm lớn nhất), ROI theo phiên của mình (`history`); 404 không có giải |
| `POST /api/contests/{mã}/join` | `{accept_rules: true, rules_version}`; 409 thể lệ đã đổi, 422 chưa có biệt danh, ngoài thời gian đăng ký, tài khoản chưa đủ điều kiện |
| `POST /api/contests/{mã}/leave` | `{confirm: true}`: rời giải, giữ tài khoản và lệnh |
| `PUT /api/contests/profile` | Đặt, đổi biệt danh (422 kèm lý do) |
| `GET /api/contests/avatar`, `PUT /api/contests/avatar` | Nhân vật của mình (`avatar` null là chưa tạo, kèm `profile`); lưu `{skin, hair, cloth, style, outfit, acc}`, 422 lựa chọn sai. `GET /api/contests` cũng có `avatar` |
| `GET /api/paper/accounts` | Tài khoản giải của mình cho ô chọn tài khoản |
| `/api/paper*?account=<mã>` | Mọi route Đầu tư giả lập nhận `account`: tài khoản của giải đó; 404 chưa tham gia, 409 đặt lại vốn hoặc đặt lệnh ngoài thời gian giải |
| `POST /api/contests/{mã}/share` | Tạo thẻ chia sẻ `{confirm: true}` (201); 422 chưa có hạng, chưa có biệt danh, đã rời hoặc bị loại, quá 20 thẻ. `GET /api/contests/{mã}` có `shares` (thẻ của mình, kèm `views`, `signups`) |
| `DELETE /api/contests/shares/{token}` | Thu hồi thẻ của mình (204); 404 không có hoặc của người khác |
| `GET /api/share/{token}` | Công khai: số liệu đã chụp của thẻ (biệt danh, giải, ngày, ROI, hạng, số người, phân vị, số phiên); 404 đã thu hồi |
| `POST /api/share/{token}/open` | Công khai: đếm một lượt mở (204) |
| `GET /api/admin/contests` | Admin: mọi giải kèm số người thắng, số đã cộng gói |
| `GET /api/admin/contests/{mã}` | Admin: bảng phiên cuối (`rows`: hạng, biệt danh, tài khoản, ROI, sụt giảm, phiên có lệnh, `disqualified`, `issue`, `prize`), `can_award`, `award_blocker` |
| `GET /api/admin/contests/{mã}/orders?login=` | Admin: lệnh, lệnh khớp trong tài khoản giải của một người; ghi `admin_log`; 404 không tham gia |
| `POST /api/admin/contests/{mã}/disqualify` | Admin: `{confirm: true, login, reason}`, `reason` rỗng là bỏ loại; trả người thắng thêm, bớt và bảng mới; 409 đã cộng gói |
| `POST /api/admin/contests/{mã}/prizes` | Admin: trao thưởng `{confirm: true}` → `granted`, `emailed`, `review`; 409 đã trao, chưa kết thúc, người thắng có vấn đề tài khoản |

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Tài liệu | File này, dòng #86 trong roadmap. Ngày 22/11/2026 |
| 2. Xử lý quyền cho tài khoản ảo | Dữ liệu sự kiện quyền, cộng tiền, cổ phiếu vào tài khoản #85; làm cùng hoặc ngay sau #85. Xong ngày 24/11/2026: không có nguồn sự kiện quyền nên bù tiền theo giá đã điều chỉnh của `cache/` (`wyckoff/paper/rights.py`, bảng `paper_marks`, `paper_rights`), chạy trong `scripts/paper_match.py`; `tests/test_paper_rights.py` |
| 3. Lõi giải | `wyckoff/contests.py`: migration, tạo giải, tham gia, xếp hạng (ROI, sụt giảm, phân vị), điều kiện nhận giải, chọn người thắng; test với dữ liệu DEMO, test xếp hạng tái lập được. Xong ngày 24/11/2026: `config/contests.yaml`, `ContestStore` (biệt danh, tham gia, rời, loại, `rank`, `board`, `history`, `close`), điều kiện tài khoản `account_issue_from`; `tests/test_contests.py` |
| 4. Script và lịch | `scripts/contest.py create|rank|close [--dry-run]`, lịch sau job khớp lệnh của #85 trên máy và VM. Script xong ngày 24/11/2026 ([Script](#script)); lịch bật khi mở giải |
| 5. API và giao diện | Mục menu Giải đấu (ẩn khi không có giải), trang `/giai-dau`, trang chi tiết, ô chọn tài khoản ở Đầu tư giả lập, biệt danh, thể lệ; [handoff-dashboard.md](handoff-dashboard.md), test giao diện. Xong ngày 24/11/2026 ([Giao diện](#giao-diện), [API](#api)): thể lệ bản nháp `config/legal/the-le-giai-dau.md`, phiên bản đồng ý lưu ở `contest_entries.rules_version`; `tests/test_contest_api.py`. Chưa có test Playwright, chưa làm `max_symbol_weight` |
| 6. Thẻ chia sẻ | `share_cards`, route công khai, `next/og`, ảnh dọc, đếm lượt mở. Xong ngày 24/11/2026 ([Thẻ chia sẻ](#thẻ-chia-sẻ)); test trong `tests/test_contest_api.py`, `tests/test_auth.py` |
| 7a. Trao thưởng phía admin | Trang quản trị, `BillingStore.grant(source="contest")`, email người thắng. Xong ngày 24/11/2026 ([Giải thưởng](#giải-thưởng-giai-đoạn-a)); `tests/test_contest_awards.py` |
| 7b. Nhân vật | Trang tạo nhân vật (màu da, kiểu và màu tóc, trang phục, màu áo, phụ kiện; lưu dạng chỉ số), mockup duyệt ngày 24/11/2026. Xong ngày 24/11/2026 ([Nhân vật](#nhân-vật)); test trong `tests/test_contests.py`, `tests/test_contest_api.py` |
| 7c. Lịch lễ | Lịch và đếm ngược, nhắc lịch, đóng băng bảng xếp hạng công khai 5 phiên cuối |
| 7d. Hội trường 3D | Kịch bản theo thời gian, người có mặt, vỗ tay, xem lại |

## Script

`scripts/contest.py` (lõi ở `wyckoff/contests.py`):

```bash
python scripts/contest.py list                        # các giải, trạng thái, số người tham gia
python scripts/contest.py create --month 2026-12 --dry-run   # mặc định tháng sau; đã có thì không tạo lại
python scripts/contest.py rank --dry-run              # xếp các phiên chưa xếp, tới phiên mới nhất cache đã có giá
python scripts/contest.py close --code 2026-12 --dry-run      # sau khi đã xếp phiên cuối
```

- `rank` chạy sau khi đồng bộ giá và sau `scripts/paper_match.py` (khớp lệnh, điều chỉnh quyền). Gặp phiên còn lệnh chờ thì dừng, lần chạy sau thử lại. Phiên đã xếp không tính lại. `--dry-run` chỉ tính phiên đầu tiên chưa xếp, vì phiên sau cần đỉnh và sụt giảm đã lưu của phiên trước.
- `close`: lệnh chờ còn lại hết hạn (`contest_end`), tài khoản giải chỉ còn xem, người thắng ghi vào `contest_prizes`. Gói chưa được cộng, chờ trang quản trị ở bước 7. Điều kiện tài khoản: có trong bảng `accounts`, không phải admin, đã xác minh email, không bị khóa.
- Chạy thử ngày 24/11/2026 trên database máy phát triển: `create --month 2026-12 --dry-run` in "Giải tháng 12/2026 (2026-12) sẽ tạo (thử, không ghi): đăng ký từ 24/11/2026, phiên 01/12/2026 – 31/12/2026".
- Chưa có lịch, thêm timer khi mở giải: `create` chạy trước ngày mở đăng ký của tháng sau (khoảng ngày 20), `rank` chạy sau lần khớp 16:40.

## Lễ trao giải

Người dùng duyệt ngày 24/11/2026 (mockup hội trường bản 2, mockup tạo nhân vật). Nhân vật xong (7b, [Nhân vật](#nhân-vật)); lịch lễ và hội trường chưa làm (7c, 7d).

- Buổi lễ trực tuyến có lịch và đếm ngược, ai đăng nhập cũng vào được. Mỗi người có nhân vật 3D riêng (phong cách hoạt hình tươi sáng, làm mới, không chép tài sản của trang khác), bảng tên là biệt danh giải đấu, ngồi ở hội trường nhìn lên sân khấu.
- Không gian nhà hát: màn nhung, ban công, sân khấu tròn, bậc cầu vồng, cúp lớn, màn LED có viền đèn chạy, đèn rọi. Tông màu mặc định Tím – hồng; admin chọn tông (Tím – hồng, Đỏ – vàng, Xanh công nghệ), tên chương trình (mặc định "ĐÊM VINH DANH") và dòng phụ khi tạo lịch lễ.
- Người dẫn công bố từng giải; người thắng đi lên sân khấu nhận cúp, có pháo giấy, pháo hoa nhẹ, khán giả vỗ tay. Người vắng mặt thì nhân vật vẫn tự lên nhận. Sau phần trao giải mới công bố bảng xếp hạng chung cuộc.
- Kịch bản tự chạy theo giờ, admin có nút tạm dừng và chạy tiếp.
- Bảng xếp hạng công khai và hạng của chính mình đóng băng 5 phiên cuối (vẫn thấy ROI của mình), để buổi lễ còn bất ngờ.
- Gói được cộng ngay lúc admin duyệt (7a), không chờ lễ. Màn LED luôn có dòng tiền ảo và không khuyến nghị mua bán.

### Nhân vật

Xong ngày 24/11/2026 (bước 7b). Trang `/giai-dau/nhan-vat` (nút "Tạo nhân vật" hoặc "Nhân vật của bạn" ở đầu trang Giải đấu), mọi người dùng đã đăng nhập, không cần tham gia giải; phiên chơi thử (#88) không vào được.

- Lựa chọn: màu da (4), kiểu tóc (ngắn, búi, dài, đuôi ngựa, dựng), màu tóc (6), trang phục (áo thun, vest, áo dài, hoodie), màu trang phục (8), phụ kiện (không, kính, nơ, mũ phớt, vương miện nhỏ). Nút Ngẫu nhiên, thử động tác Vẫy tay, Vỗ tay, Nâng cúp; kéo để xoay.
- Chỉ lưu lựa chọn (chỉ số màu, tên kiểu) ở bảng `contest_avatars` (`user_key`, `data` JSON, `updated`; migration `contests` bước 4), không ảnh hay thông tin cá nhân. Server kiểm tra đủ và đúng khóa (`avatar_error` trong `wyckoff/contests.py`); bảng màu và nhãn ở `web/lib/avatar.ts`, thêm lựa chọn thì sửa cả hai nơi.
- Chưa tạo thì trang hiện nhân vật mặc định chọn theo biệt danh (hoặc tài khoản), không phụ kiện; hội trường (7d) cũng dùng nhân vật mặc định này cho người chưa tạo.
- Bảng tên là biệt danh giải đấu (biệt danh bị ẩn thì "Nhà đầu tư #<số>"), chưa có thì "Bạn".
- Cảnh 3D dựng bằng three.js (gói `three` 0.170, nạp bằng `import()` chỉ ở trang có 3D): `web/components/avatar/buildAvatar.ts` (`buildAvatar`, `applyPose`, `nameTag`, dùng lại ở hội trường) và `AvatarStage.tsx` (xem trước). Người dùng chọn giảm chuyển động thì nhân vật không tự xoay, không nhún. Máy không có WebGL thì hiện thông báo, lựa chọn vẫn lưu được.
- Khóa sửa nhân vật trong lúc lễ đang diễn ra để ở bước 7c (khi có lịch lễ).

## Quyết định

Người dùng chốt ngày 22/11/2026:

| Câu hỏi | Quyết định |
|---|---|
| Cách xếp hạng | ROI là hạng chính; điều kiện nhận giải (ít nhất 5 phiên có lệnh, một người một tài khoản, admin kiểm tra); thêm giải Ổn định theo mức sụt giảm; giới hạn tỷ trọng một mã có sẵn trong config, mặc định tắt |
| Chu kỳ | Bắt đầu với giải tháng; giải quý để sau |
| Giải thưởng giai đoạn A | Gói dịch vụ |
| Vốn mỗi giải | 100.000.000 đồng mỗi tháng, cấp một lần khi tham gia (sửa ngày 22/11/2026, trước là 500.000.000 đồng). Tài khoản tập luyện của #85 cũng 100.000.000 đồng |
| Tên hiện trên bảng xếp hạng | Biệt danh người dùng tự đặt |
| Lễ trao giải (24/11/2026) | Đóng băng bảng xếp hạng và hạng của mình 5 phiên cuối; kịch bản tự chạy theo giờ, admin tạm dừng được; người thắng vắng mặt thì nhân vật vẫn tự lên nhận; làm trao thưởng phía admin (7a) trước |
| Vị trí trên giao diện | Mục menu Giải đấu riêng (`/giai-dau`) chỉ để xem giải; đặt lệnh trong giải ở Đầu tư giả lập qua ô chọn tài khoản; mục menu ẩn khi không có giải |
