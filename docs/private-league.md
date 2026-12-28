# Giải nhóm (Mamola Private League)

Roadmap #102. Bản nháp ngày 05/12/2026: review đề xuất ban đầu của người dùng, đối chiếu với Giải đấu tháng (#86), Đầu tư giả lập (#85) và các bất biến trong `CLAUDE.md`. Kế hoạch duyệt ngày 05/12/2026 ([Quyết định](#quyết-định)); chờ duyệt mockup trước khi code.

Mục tiêu: người dùng tự mở một giải nhỏ cho nhóm bạn (lớp học, phòng ban, nhóm Zalo), chơi cùng luật khớp lệnh của Đầu tư giả lập, để kéo bạn bè vào Mamola và giữ người dùng quay lại. Giải tháng (#86) là giải chung do hệ thống mở, có thưởng gói; Giải nhóm là giải do người dùng mở, **không có thưởng**.

## Tóm tắt review

| Đề xuất ban đầu | Đánh giá | Đề xuất chỉnh |
|---|---|---|
| Hai thể thức: Lợi nhuận và Wyckoff & Kỷ luật | Giữ | Thể thức 2 đổi công thức điểm (mục [Mamola Score](#mamola-score)) |
| Khớp lệnh realtime, HOSE, UPCoM (HNX tới 23/12/2026), phí 0,15%, thuế 0,1%, "T+2.5" | Giữ, sửa chữ | Dùng nguyên bộ khớp của #85: lệnh LO, MTL khớp trong phiên khi bật `WYCKOFF_PAPER_LIVE`, ATO/ATC sau phiên; HNX, UPCoM chỉ các mã đủ thanh khoản có trong `cache/`. Ghi "T+2, cổ phiếu và tiền về 13:00" như `config/paper.yaml`, không ghi T+2.5 |
| Phạt "gồng lỗ quá -10% không cắt lỗ" | Bỏ | Mâu thuẫn nguyên tắc "quyết định bán thuộc về người dùng" và kết quả #14 (cắt lỗ cố định chưa vượt giữ tiếp). Thay bằng tuân thủ **quy tắc bán do chính người chơi đặt** |
| Thưởng điểm khi gắn lý do vào lệnh (20%) | Đổi | Chọn nhãn cho mọi lệnh là lấy đủ điểm, không đo gì. Lý do vào lệnh hiện là dữ liệu riêng, "không vào bảng giải" (`wyckoff/paper/reasons.py`). Chuyển thành huy hiệu, không vào điểm |
| Phạt mua quá 30% vốn một mã | Giữ một cách | Chủ giải chọn: chặn cứng ở OMS (`max_symbol_weight`, #86 đã thiết kế, chưa làm) **hoặc** trừ điểm; không làm cả hai |
| Quyền riêng tư: Công khai / Riêng tư | Giai đoạn 1 chỉ Riêng tư | Giải công khai do người dùng tạo cần kiểm duyệt tên, mô tả, chống spam; để giai đoạn 2 |
| Mã mời `MML-892` | Đổi | 3 chữ số đoán được trong vài trăm lần thử. Dùng 6 ký tự không dễ nhầm (`MML-7KQ2XD`, bỏ 0/O, 1/I/L), giới hạn tần suất nhập mã |
| Bảng xếp hạng cập nhật liên tục | Đổi | Hạng chính thức chốt sau phiên (`contest_standings` chỉ thêm, tái lập được). Trong phiên hiện "Tạm tính" theo giá khớp gần nhất, giai đoạn 2 |
| Cột Tổng NAV | Bỏ | Vốn như nhau nên NAV không thêm thông tin so với ROI; giữ quy ước #86 không hiện tài sản tuyệt đối |
| Nút "Xem danh mục" nếu chủ phòng bật | Đổi | Chủ phòng không được quyết thay dữ liệu của người khác (bất biến 4). Mỗi thành viên tự bật, mặc định tắt, chỉ xem được **sau khi giải kết thúc** |
| Feed "Minh Anh vừa chốt lời +12,4% mã HPG" | Đổi | Có mã cổ phiếu và lãi là tín hiệu mua bán trá hình (bất biến 6, quy tắc của #86). Feed không có mã, không giá, không khối lượng |
| Khung chat nhóm | Bỏ giai đoạn 1 | Cần kiểm duyệt, báo cáo vi phạm, lưu trữ, nghĩa vụ với nội dung người dùng đăng. Nhóm đã có Zalo, Telegram: thay bằng thả cảm xúc và câu chọn sẵn |
| Huy hiệu "Liều ăn nhiều" (biến động NAV mạnh nhất) | Bỏ | Thưởng hành vi đánh bạc, ngược mục tiêu của thể thức 2 |
| "Thương vụ đỉnh nhất giải" kèm mã | Đổi | Xếp hạng mã gián tiếp. Hiện % lãi, số phiên giữ, lý do vào lệnh; mã chỉ hiện nếu người đó đã bật công khai danh mục |
| "Bài học đắt giá nhất" | Đổi | Nêu tên người lỗ nặng nhất trước cả nhóm dễ gây khó chịu. Thay bằng bài học tổng hợp không nêu tên |
| Tab chính "Đấu trường" | Đổi | Menu vừa gọn lại (#232, #233). Đặt trong mục Giải đấu sẵn có: tab con Giải tháng / Giải nhóm |

## Cơ chế

### Giải nhóm là một giải của #86

Không làm hệ thống mới. Bảng `contests` thêm cột:

| Cột | Ý nghĩa |
|---|---|
| `kind` | `monthly` (giải tháng, hiện có) hoặc `league` (giải nhóm) |
| `owner_key` | Người tạo; trống với giải tháng |
| `invite_code` | Mã mời 6 ký tự, duy nhất, chủ giải tạo lại được (mã cũ hết hiệu lực) |
| `format` | `roi` (Lợi nhuận) hoặc `score` (Wyckoff & Kỷ luật) |
| `settings` | JSON: vốn, giới hạn tỷ trọng, cho vào muộn, số thành viên tối đa, huy hiệu nhóm `crest` |

Dùng lại nguyên: tài khoản giải (`paper_accounts.contest_id`, `PaperStore.in_contest`), ô chọn tài khoản ở `/dau-tu-gia-lap?tai-khoan=<mã>`, xếp hạng sau phiên (`scripts/contest.py rank`), `contest_standings`, biệt danh, nhân vật, thẻ chia sẻ, chuông thông báo nhóm Giải đấu (#101). Không dùng: giải thưởng, trao thưởng, lễ trao giải 3D, đóng băng bảng xếp hạng.

### Luật chủ giải chọn

| Thông số | Lựa chọn | Mặc định |
|---|---|---|
| Tên, mô tả | Tên 3 – 40 ký tự, mô tả tối đa 200 ký tự; chặn từ thô tục như biệt danh | – |
| Thời lượng | 1 tuần (5 phiên), 1 tháng (20 phiên), 1 quý (60 phiên); bắt đầu từ phiên giao dịch kế tiếp hoặc ngày chọn trong 14 ngày tới | 1 tháng |
| Vốn | 100.000.000 / 500.000.000 / 1.000.000.000 đồng | 100.000.000 |
| Thể thức | Lợi nhuận / Wyckoff & Kỷ luật | Wyckoff & Kỷ luật |
| Tỷ trọng tối đa một mã | Tắt / 20% / 30% / 50% tổng tài sản, chặn ở OMS | 30% |
| Vào muộn | Không / tới hết 25% số phiên | Tới 25% |
| Số thành viên | 2 – 50 | 50 |

- Luật khóa lại lúc phiên đầu bắt đầu; trước đó chủ giải sửa được, thành viên đã vào nhận thông báo và phải bấm đồng ý lại.
- Giải 1 tuần: cổ phiếu mua phiên 1 về 13:00 phiên 3 (T+2). Hộp tạo giải ghi rõ để người chơi không bất ngờ.
- Chủ giải mời ra được (người bị mời ra giữ tài khoản ở chế độ chỉ xem), hủy giải trước phiên đầu, kết thúc sớm (cần `{confirm: true}`). Không sửa được kết quả.
- Kết thúc sớm giữa phiên: phiên cuối là phiên gần nhất đã đóng cửa (giải đang ở phiên đầu thì là phiên đầu). Lệnh chờ thuộc phiên sau phiên cuối hết hạn ngay (`PaperStore.expire_contest_after`, lý do `contest_end`, cùng giao dịch với việc dời phiên cuối), không chờ job đóng giải; lệnh đang gửi đúng lúc đó cũng bị từ chối. Lệnh đã khớp sau phiên cuối vẫn nằm trong tài khoản nhưng không tính vào bảng chung cuộc và tổng kết; hộp xác nhận nói rõ điều này.

### Giới hạn

| Giới hạn | Mức | Vì sao |
|---|---|---|
| Giải đang tham gia một lúc | 5 (cả giải tháng) | Mỗi giải là một tài khoản riêng, phải đặt lệnh riêng; nhiều quá thì bỏ dở |
| Giải tự tạo đang mở | 2 | Chống tạo rác |
| Phiên chơi thử (#88) | Không tạo, không vào | Như giải tháng |
| Phân quyền theo gói | Chưa chặn; khi mở bán (#96) có thể đưa số giải tự tạo vào `tiers` | Giai đoạn kéo bạn bè, không nên khóa |

Không có giải thưởng nên không cần điều kiện nhận giải, không cần admin duyệt, không lo một người nhiều tài khoản. Thể lệ chỉ cần một đoạn trong điều khoản: tiền ảo, không thưởng, chủ giải chịu trách nhiệm tên và mô tả.

## Mamola Score

Thang 100, chỉ dùng cho thể thức Wyckoff & Kỷ luật. Tính sau mỗi phiên từ sổ cái và `contest_standings`, tất định, tính lại ra cùng số. Công thức công khai trong hộp Thể lệ của giải.

| Phần | Trọng số | Cách tính |
|---|---|---|
| Hiệu suất | 50 | ROI so với VN-Index cùng kỳ: `50 × clamp(0,5 + (ROI − ROI VN-Index) / 20%, 0, 1)`. Bằng VN-Index được 25 điểm, hơn 10 điểm % được 50 |
| Rủi ro | 30 | Sụt giảm lớn nhất (MDD) của tổng tài sản: `30 × clamp(1 − MDD / 20%, 0, 1)`. Không sụt được 30, sụt 20% trở lên được 0 |
| Kỷ luật | 20 | Tỷ lệ lần quy tắc bán **do người chơi tự đặt** đạt mà người chơi bán trong 2 phiên. Chưa đặt quy tắc nào hoặc chưa có lần đạt nào: 10 điểm (trung tính) |

Lý do chọn như vậy:

- Hiệu suất so với VN-Index chứ không so với nhau, để điểm có nghĩa cả khi nhóm chỉ 3 người (thứ hạng phần trăm trong nhóm nhỏ quá thô).
- Rủi ro chỉ dùng MDD. Tỷ trọng một mã đã chặn bằng OMS nếu chủ giải bật; tắt thì MDD tự phạt danh mục dồn một mã.
- Kỷ luật đo người chơi có làm đúng kế hoạch của chính mình không, không áp quy tắc cắt lỗ của hệ thống. Dùng `paper_rules` và `paper/exits.py` sẵn có (ý tưởng giải "Kỷ luật" #86 để sau). Người không đặt quy tắc không bị phạt nặng.
- Nhãn lý do vào lệnh không vào điểm vì không đo được thật hay không.
- Hằng số 20% ở hai công thức là `league_return_span_pct`, `league_mdd_span_pct` của `ContestConfig` (ghi đè được trong `config/contests.yaml`), chụp vào `settings` của giải lúc tạo để đổi config không làm đổi điểm giải đang chạy.

Bằng điểm: MDD thấp hơn đứng trên, rồi vào giải trước.

## Huy hiệu

Tính sau phiên, chỉ ghi nhận, không cộng điểm. Mỗi huy hiệu dùng icon SVG theo token màu, không dùng emoji.

| Huy hiệu | Điều kiện |
|---|---|
| Composite Man | Hạng 1 sau phiên gần nhất |
| Lá chắn thép | MDD thấp nhất giải, trong số người có ít nhất 3 phiên có lệnh khớp |
| Nhà phân tích | Ghi lý do cho ít nhất 80% lệnh khớp, có ít nhất 5 lệnh |
| Đúng kế hoạch | Bán đúng mọi lần quy tắc của mình đạt, có ít nhất 2 lần |
| Kiên nhẫn | ROI dương với ít lệnh khớp nhất giải |

## Riêng tư

| Dữ liệu | Ai thấy |
|---|---|
| Biệt danh, nhân vật, hạng, ROI, điểm, MDD, số phiên có lệnh, huy hiệu | Thành viên giải |
| Mã, khối lượng, giá, lý do của từng lệnh | Chỉ chính người đó (như #85) |
| Danh mục cuối giải (mã và tỷ trọng %, không khối lượng, giá vốn) | Thành viên giải, **chỉ khi người đó tự bật** "Cho nhóm xem danh mục sau khi giải kết thúc"; tắt lại được |
| Email, tên đăng nhập | Không ai trong giải, kể cả chủ giải |

Không có gì của giải nhóm gửi LLM. Trang giải nhóm cần đăng nhập và là thành viên; người ngoài chỉ thấy trang mời (tên giải, chủ giải, số thành viên, thời gian, luật).

## Luồng

1. **Tạo giải** (`/giai-dau/nhom/tao`): một form một cột ([chi tiết](#trang-tạo-giải)). Chưa có biệt danh thì hỏi ngay trong form. Tạo xong chuyển tới Sảnh chờ.
2. **Mời** : thẻ mời (bản tối, logo Mamola, tên giải, mã `MML-7KQ2XD`, ngày bắt đầu) tải PNG như popup chia sẻ của #86 (`html-to-image`), kèm nút Sao chép link `/giai-dau/vao/MML-7KQ2XD`. Người chưa có tài khoản bấm link thì qua đăng ký rồi quay lại trang mời (vẫn theo luật mã mời tài khoản của #98).
3. **Sảnh chờ**: danh sách thành viên (thẻ "Sẵn sàng" như giải tháng), đếm ngược tới 09:00 phiên đầu, luật của giải, nút Rời.
4. **Đang diễn ra**: đặt lệnh ở Đầu tư giả lập, ô chọn tài khoản đã có tên giải nhóm. Trang giải có bảng xếp hạng và bảng tin.
5. **Kết thúc**: tổng kết giải (mục dưới), thẻ chia sẻ thành tích (dùng `share_cards`, thêm loại giải nhóm), nút "Tạo giải mới với nhóm này" mời lại cùng thành viên.

### Bảng tin

Sinh từ sự kiện, không có ô nhập chữ tự do:

- "Minh Anh vừa khớp một lệnh mua" (không mã, không giá), gộp theo phiên nếu nhiều lệnh.
- "Tuấn Kiệt lên hạng 2", "Hà đạt huy hiệu Lá chắn thép", "Nam vừa vào giải".
- Thách đấu 1v1 Đấu Trường Nến Mù (#103, nút **Thách đấu 1v1** cạnh Giao dịch): "Lan mở phòng thách đấu 1v1 DUEL-7KQ3M",
  "Lan đã đấu lượt chủ phòng ở phòng DUEL-7KQ3M", "Minh thắng Lan ở phòng DUEL-7KQ3M", có link Vào đấu; khóa `duel:<phòng>`, `duel:<phòng>:<tài khoản giải>`
  ([chi tiết](games.md#thách-đấu-bạn-bè)).
- Thả cảm xúc vào từng tin (vỗ tay, lửa, cười, ngạc nhiên) và 6 câu chọn sẵn ("Chúc mừng!", "Bình tĩnh nhé", "Phiên mai gỡ"...).
- Tin trong ngày lấy từ lệnh khớp trong phiên nếu bật khớp trong phiên; không thì hiện sau job khớp 15:10.

### Tổng kết giải

Code tính, tất định:

- Bục Top 3 (dùng lại bục vinh danh của `ContestDetailView`), huy hiệu cuối giải.
- **Thương vụ tốt nhất:** lệnh bán có % lãi cao nhất theo FIFO (`reasons.py`), hiện người, % lãi, số phiên giữ, lý do vào lệnh; mã chỉ hiện nếu người đó bật công khai danh mục.
- **Bài học của nhóm**, không nêu tên: so sánh tất định, ví dụ "Lệnh có ghi lý do: 62% có lãi, lệnh không ghi: 38%", "Người có MDD dưới 10%: ROI trung bình +4,2%", "3/8 người từng đặt hơn 50% tài sản vào một mã". Dưới 5 lệnh đã bán thì ghi "chưa đủ để kết luận".
- Không xếp hạng mã, không "mã tốt nhất giải".

## Giao diện

Trong mục Giải đấu sẵn có, thêm hàng tab con: **Giải tháng** (trang hiện tại) / **Giải nhóm**. Mục menu Giải đấu hiện cả khi không có giải tháng nếu người dùng có giải nhóm.

```
/giai-dau/nhom
┌───────────────────────────────────────────────────────────────────────┐
│ Giải tháng | Giải nhóm                                                │
│ [+ Tạo giải nhóm]   [ Nhập mã mời: MML-______ ] [Vào]                 │
│ Đang diễn ra (2) · Sắp tới (1) · Đã kết thúc (4)                      │
├───────────────────────────────────────────────────────────────────────┤
│ Hội Săn Spring K12      Wyckoff & Kỷ luật · 12 người · phiên 7/20     │
│   Bạn: hạng 3 · 71 điểm · ROI +5,24%                       [Mở →]     │
│ Team Văn Phòng Q7       Lợi nhuận · 6 người · bắt đầu 08/12/2026      │
│   Sảnh chờ · còn 2 ngày 14 giờ                             [Mở →]     │
└───────────────────────────────────────────────────────────────────────┘

/giai-dau/nhom/<mã>   (bản đầu, thay bằng Đường đua ngày 23/12/2026, mục bên dưới)
┌───────────────────────────────────────────────┬───────────────────────┐
│ Hội Săn Spring K12 · phiên 7/20 · [Giao dịch] │ Bảng tin              │
│ Vị trí của bạn: hạng 3 · 71 điểm · +5,24%     │ Nam lên hạng 2   👏 3 │
├───────────────────────────────────────────────┤ Hà vừa khớp 1 lệnh mua│
│ Hạng Biệt danh   Điểm  ROI     MDD   Huy hiệu │ Lan đạt Lá chắn thép  │
│  1   tuan_kiet    84  +9,80%  -3,1%  ♛        │ …                     │
│  2   nam.ng       77  +7,15%  -5,4%           │ [Chúc mừng!] [Phiên   │
│  3   Bạn          71  +5,24%  -2,0%  ⛨        │  mai gỡ] …            │
│  …                                            ├───────────────────────┤
│ VN-Index cùng kỳ: +1,92%                      │ Luật · Thành viên ·   │
│ Thể lệ (?) · Cập nhật sau phiên 05/12/2026    │ Mời bạn               │
└───────────────────────────────────────────────┴───────────────────────┘
```

- Số trong khung trên là số minh họa, không phải kết quả chạy.
- Cột Điểm chỉ có ở thể thức Wyckoff & Kỷ luật; thể thức Lợi nhuận xếp theo ROI như giải tháng.
- Dòng VN-Index cùng kỳ luôn hiện để người chơi thấy mốc so sánh.
- Số, phần trăm theo `lib/format.ts`; lãi lỗ dùng token `pos`/`neg`; bảng có chiều cao cố định khi tải để không giật layout.
- Ghi "Tiền ảo, không phải lợi nhuận thực" ở chân trang giải và thẻ mời.

### Trang tạo giải

`/giai-dau/nhom/tao` (`web/components/leagues/LeagueForm.tsx`), dựng ngày 27/12/2026 theo mockup `tao-giai-nhom.html`, thay form ba câu hỏi ngày 23/12/2026.

| Khối | Nội dung |
|---|---|
| Thông tin giải | Tên giải, huy hiệu nhóm (8 hình, `LEAGUE_CRESTS` ở `leagueUi.tsx`). Người chưa có biệt danh thì thêm một ô |
| Lịch thi đấu | Thời lượng, ngày khai mạc (chọn sẵn phiên kế tiếp), ngày kết thúc tự tính; giải 1 tuần nhắc T+2 |
| Luật chơi | Dòng luật đang chọn; Chỉnh sửa mở hộp (`LeagueRulesDialog.tsx`): cách xếp hạng, vốn, tỷ trọng, số người (5, 10, 20, 30, 50; API nhận 2 – 50), tham gia muộn. Áp dụng mới đổi form, Hủy thì giữ nguyên. Lời nhắn mở bằng một nút |
| Xem trước thẻ mời (`LeagueTicket.tsx`) | Đổi theo từng lựa chọn; phần hình luôn tối ở mọi giao diện. Dưới 861px nằm dưới form, có link Xem thẻ mời ở đầu trang |

- Bấm Tạo giải và lấy mã mời thì hiện hộp xác nhận; xác nhận xong mới gọi API, rồi hiện mã mời kèm nút sao chép và vào sảnh chờ.
- Huy hiệu lưu ở `settings.crest` (0 – 7), chỉ để hiển thị nên đổi không tăng `version`, thành viên không phải đồng ý lại. Giải cũ không có thì dùng khiên chữ cái đầu. Huy hiệu hiện ở trang giải, danh sách giải, trang mời và thẻ mời PNG.
- Lỗi tên và biệt danh hiện ngay dưới ô, con trỏ về ô đó; lỗi khác của server hiện trong hộp xác nhận. Hết lượt tạo thì báo từ đầu trang kèm ngày giải sớm nhất kết thúc và khóa nút.
- Sửa luật trước phiên đầu dùng cùng form, nút Lưu luật thay hộp xác nhận.
- `options` của `GET /api/leagues` có `schedule` (ngày kết thúc `end`, hạn vào muộn `late` theo ngày khai mạc và thời lượng) và `blocked` (lý do hết lượt, null khi còn tạo được). `POST /api/leagues` vẫn tự kiểm tra lại.
- Test: `tests_ui/test_league_create_ui.py`, huy hiệu ở `tests/test_league_api.py`.

### Đường đua

Trang của giải đang diễn ra và đã kết thúc, dựng ngày 27/12/2026 theo mockup `duong-dua-nhom.html`. Đường đua và bảng đi theo một phiên đang xem; kéo thanh phiên hoặc bấm Phát lại thì cả hai đổi theo.

| Khối | Nội dung |
|---|---|
| Đầu trang (`LeagueHeader.tsx`) | Tên, trạng thái, thể thức, phiên, số thành viên, chủ phòng; Thách đấu 1v1, Giao dịch; vạch dưới là số phiên đã qua. Bấm số thành viên mở hộp danh sách; chủ phòng có thêm Mời bạn (mã mời) và mời ra ở hộp này |
| Đường đua, Cả nhóm (`race/LeagueTrack.tsx`) | Ba hạng đầu, đường của tối đa 8 người có tên (luôn có mình), người còn lại vẽ mờ. Cách xem Điểm, ROI, Hạng; thể thức Lợi nhuận không có Điểm |
| Đường đua, Đối đầu (`race/LeagueVersus.tsx`) | Hai người bất kỳ: điểm (hoặc ROI), hạng, ai hơn bao nhiêu. Mặc định mình với người liền trên. Nhóm có đúng hai người thì mở thẳng chế độ này |
| Bảng xếp hạng (`race/LeagueRaceBoard.tsx`) | Mọi thành viên, thanh cơ cấu điểm trên thang 100, danh hiệu hoặc huy hiệu của phiên đang xem. Bấm một người để đối đầu; So sánh điểm mở bảng từng phần. Từ 13 người bảng cuộn trong khung, dòng của mình bám mép. Điện thoại còn Hạng, Thành viên, Điểm, ROI |
| Bản tin nhóm, Luật giải (`LeagueFeedCard.tsx`, `LeagueRulesCard.tsx`) | Hai cảm xúc Lửa, Vỗ tay hiện sẵn, cảm xúc khác nằm cùng câu chọn sẵn ở Trả lời; Cách tính điểm mở hộp giải thích ba phần và VN-Index từ đầu giải |

- Điểm hiện một số lẻ; chênh lệch là hiệu của hai số đang hiển thị (`duelGap`, `web/lib/leagueRace.ts`). Hộp So sánh điểm ghi hai số lẻ.
- Chưa có phiên nào xếp hạng: khung hai người với Chờ xếp hạng, ba phần điểm và danh sách thành viên. Sảnh chờ giữ đồng hồ đếm ngược, Mời bạn bè.
- Rời giải, Hủy giải, Kết thúc sớm ở chân trang, vẫn cần xác nhận.
- Dưới 1024px một cột theo thứ tự Đường đua, Bảng xếp hạng, Bản tin, Luật; không còn tab.
- Biểu đồ và thanh phát lại dùng chung với Giải tháng (`web/components/contests/race/LineChart.tsx`), huy hiệu hình khiên ở `contests/month/Crest.tsx`.
- `GET /api/leagues/{mã}/race` (`wyckoff/league_race.py`) chỉ đọc bản đã lưu ở `contest_standings`, không tính lại điểm hay hạng. Chỉ người còn trên bảng phiên mới nhất có đường; người đã rời không còn tên ở phiên cũ nên bảng phiên đó có thể cách hạng. Không có mã, lệnh, tổng tài sản, khóa tài khoản.
- Test: `tests/test_league_race.py`, `tests_ui/test_league_race_ui.py`, `web/lib/leagueRace.test.mjs`.

## API

| Route | Việc |
|---|---|
| `GET /api/leagues` | Giải nhóm của tôi theo trạng thái; `my_rank`, `ranked`: hạng của mình và số người trên bảng ở phiên đã xếp mới nhất (null khi chưa xếp), cho badge hạng trên thẻ giải |
| `POST /api/leagues` | Tạo giải |
| `PATCH /api/leagues/{mã}` | Sửa luật trước phiên đầu (chủ giải) |
| `GET /api/leagues/invite/{mã mời}` | Trang mời: thông tin công khai trong nhóm, cần đăng nhập; giới hạn 20 lần một giờ mỗi người |
| `POST /api/leagues/invite/{mã mời}/join` | Vào giải, cần đồng ý luật |
| `POST /api/leagues/{mã}/invite-code` | Tạo lại mã mời (chủ giải) |
| `POST /api/leagues/{mã}/kick`, `/end`, `/cancel` | Chủ giải, `{confirm: true}` |
| `GET /api/leagues/{mã}` | Trang giải, sảnh chờ: luật, thành viên, đã đồng ý luật hiện hành chưa; chủ giải thêm mã mời |
| `POST /api/leagues/{mã}/rules` | Đồng ý luật mới sau khi chủ giải sửa |
| `POST /api/leagues/{mã}/leave` | Rời giải (không phải chủ giải), `{confirm: true}` |
| `GET /api/leagues/{mã}/board` | Bảng phiên mới nhất: biệt danh, hạng, điểm, ROI, sụt giảm, huy hiệu |
| `GET /api/leagues/{mã}/race` | [Đường đua](#đường-đua): điểm, ROI, hạng, huy hiệu của mọi người qua từng phiên đã xếp; người ngoài giải nhận 404 |
| `GET /api/leagues/{mã}/feed` | Bảng tin: 50 tin mới nhất, cảm xúc, câu chọn sẵn của từng tin (bước 4) |
| `POST /api/leagues/{mã}/feed/react` | `{key, kind}`: bật, tắt cảm xúc hoặc chọn, bỏ câu chọn sẵn; trả tin sau khi đổi; 120 lần một giờ |
| `GET /api/leagues/{mã}/summary` | Tổng kết giải sau khi giải đóng (409 khi chưa), kèm thẻ chia sẻ của mình (bước 5) |
| `PUT /api/leagues/{mã}/me` | `{show_portfolio}`: bật, tắt cho nhóm xem danh mục cuối giải |
| `POST /api/leagues/{mã}/share`, `GET /api/leagues/{mã}/shares` | Thẻ chia sẻ giải nhóm `{confirm: true}`, thẻ của mình; thu hồi qua `DELETE /api/contests/shares/{token}` như giải tháng |
| `POST /api/leagues` có `rematch` | Tạo giải mới cho nhóm của giải đã kết thúc: thành viên cũ nhận thông báo kèm link mời |

Route ở `wyckoff/web/league_routes.py`; mọi truy vấn kiểm tra thành viên trước, giải không phải của mình trả 404 (không lộ giải tồn tại).

## Các bước

| Bước | Nội dung |
|---|---|
| 1 | Migration `contests` (cột `kind`, `owner_key`, `invite_code`, `format`, `description`, `settings`), `LeagueStore`; giới hạn tỷ trọng một mã ở OMS (#86 còn nợ). Xong 05/12/2026, xem [Đã làm bước 1](#đã-làm-bước-1) |
| 2 | Xếp hạng giải nhóm trong `scripts/contest.py rank`: ROI, MDD, Mamola Score, huy hiệu; test tất định và tính lại. Xong 05/12/2026, xem [Đã làm bước 2](#đã-làm-bước-2) |
| 3 | API, trang danh sách, tạo giải, sảnh chờ, trang mời. Xong 05/12/2026, xem [Đã làm bước 3](#đã-làm-bước-3) |
| 4 | Trang giải: bảng xếp hạng, bảng tin, cảm xúc; thông báo #101. Xong 05/12/2026, xem [Đã làm bước 4](#đã-làm-bước-4) |
| 5 | Tổng kết giải, thẻ chia sẻ, công khai danh mục sau giải. Xong 05/12/2026, xem [Đã làm bước 5](#đã-làm-bước-5) |
| 6 (giai đoạn 2) | Giải công khai có kiểm duyệt, hạng tạm tính trong phiên |

## Đã làm bước 1

Ngày 05/12/2026, nhánh `feat/102-giai-nhom`. Chưa có route, giao diện, xếp hạng.

- **Migration `contests` bước 6:** cột `kind` (`monthly` mặc định, `league`), `owner_key`, `invite_code` (chỉ mục duy nhất), `format` (`roi`, `score`), `description`, `settings` (JSON `LeagueSettings`: thời lượng, số phiên, thể thức, tỷ trọng tối đa, vào muộn, số thành viên, hằng số điểm, `version` của luật).
- **Tách khỏi giải tháng:** `ContestStore.get`, `contests()`, `_current_contest_id` chỉ trả giải tháng, nên route, job, lễ trao giải, thẻ chia sẻ, trao thưởng của #86 không thấy giải nhóm. `account_store` nhận mọi loại (`get(..., any_kind=True)`) và truyền tỷ trọng tối đa của giải nhóm vào `PaperStore.in_contest`.
- **`wyckoff/leagues.py` (`LeagueStore`):** `create` (cần biệt danh, không cho phiên chơi thử; mã giải `nhom-<10 hex>`; chủ giải vào ngay), `mine`, `get`, `view`, `preview` (trang mời theo mã), `join` (đúng phiên bản luật), `accept_rules`, `members` (biệt danh, chủ giải, đã đồng ý luật hiện hành chưa), `leave` (chủ giải không rời được), `kick` (theo biệt danh, không vào lại được bằng mã mời), `update` (trước phiên đầu; đổi luật thì `version` tăng, đổi vốn thì sửa vốn mọi tài khoản giải), `regenerate_code`, `cancel` (trước phiên đầu: đóng tài khoản giải, bỏ mã mời), `end_early` (phiên cuối thành phiên gần nhất đã đóng cửa).
- Người không phải thành viên, mã giải hay mã mời sai đều nhận `LeagueNotFound` cùng một câu, để không đoán được giải có tồn tại.
- Mã mời: 6 ký tự trong bảng 31 ký tự (bỏ 0, O, 1, I, L), `normalize_code` nhận chữ thường, khoảng trắng, có hoặc không `MML-`.
- Giới hạn mỗi người (`ContestConfig`): `league_max_joined` 5 giải đang tham gia (cả giải tháng), `league_max_owned` 2 giải tự tạo chưa kết thúc. Bắt đầu sớm nhất phiên giao dịch sau hôm nay, chọn được trong 14 ngày; vào muộn tới hết 25% số phiên (ít nhất 1 phiên).
- **Tỷ trọng một mã ở OMS:** `PaperStore(max_weight_pct=...)`, dòng kiểm tra `weight` ("Tỷ trọng một mã", `weight_check` ở `wyckoff/paper/rules.py`) cho lệnh mua và sửa lệnh mua. Giá trị mã sau lệnh = (đang giữ + lệnh này) × giá đặt (ATO, ATC: giá tham chiếu; MTL: giá trần, vì người đặt thấy trước giá thị trường) + từng lệnh mua chờ cùng mã × giá của chính lệnh đó (LO: giá đặt; MTL: giá trần, đã chuyển thành LO thì giá LO đó; ATO, ATC: giá tham chiếu), nên tổng giá trị đặt mua không vượt được giới hạn bằng cách đặt LO giá trần rồi thêm LO giá sàn; lệnh đã sửa chỉ tính phần còn khớp được (`Order.remaining`), phần đã khớp nằm trong cổ phiếu đang giữ; tổng tài sản = tiền mặt + cổ phiếu − dư nợ, mã khác tính theo giá đóng cửa gần nhất nếu store có `prices`, không thì giá vốn (bước 3 đã nối: giá đóng cửa gần nhất trong `cache/`). Giải tháng và tài khoản Tập luyện không giới hạn.
- Test: `tests/test_leagues.py` (25 test).

## Đã làm bước 2

Ngày 05/12/2026, cùng nhánh `feat/102-giai-nhom`.

- **Migration `contests` bước 7:** `contest_standings` thêm `score`, `score_parts` (JSON ba phần và tổng), `index_roi_pct`, `badges` (JSON); bảng `league_rule_hits` (giải, người, quy tắc, mã, phiên mở vị thế, phiên đạt) ghi lần đầu mỗi quy tắc đạt trong một lần nắm giữ.
- **`LeagueStore.rank`:** ROI, sụt giảm lớn nhất, số phiên có lệnh lấy từ `ContestStore.compute` (cùng cách tính giải tháng, cùng điều kiện không còn lệnh chờ, cache đã có giá). ROI VN-Index tính từ đóng cửa phiên trước phiên đầu tới phiên đang xếp; thiếu giá thì `NotReady`. Thể thức `score` xếp theo tổng điểm, bằng điểm thì sụt giảm thấp hơn, rồi vào giải trước; thể thức `roi` xếp như giải tháng, `score` để trống. Mỗi phiên một bản, phiên đã xếp không tính lại.
- **Điểm Kỷ luật:** cuối mỗi phiên, quy tắc bán của tài khoản giải (tạo tới hết phiên đó) chấm trên vị thế dựng lại tới phiên đó (`PaperStore.positions_at`, gồm điều chỉnh quyền) và nến cắt tới phiên đó, nên không look-ahead. Lần đạt bán trong 2 phiên sau (`SELL_WINDOW`, phiên đạt không tính) là bán đúng quy tắc; quá 2 phiên chưa bán là không đúng; còn trong cửa sổ thì chưa tính. Chưa có lần nào chốt kết quả: 10 điểm.
- **Huy hiệu** (`badges_of`, chỉ ghi nhận): Composite Man hạng 1; Lá chắn thép sụt giảm thấp nhất trong số người có từ 3 phiên có lệnh; Nhà phân tích từ 5 lệnh khớp và 80% có lý do (`PaperStore.tagged_orders` chỉ đếm, không đọc nội dung); Đúng kế hoạch từ 2 lần chốt kết quả và bán đúng cả; Kiên nhẫn ROI dương với ít lệnh khớp nhất. Mỗi huy hiệu một người trừ Nhà phân tích, Đúng kế hoạch; bằng nhau thì người hạng cao hơn.
- **`LeagueStore.close`:** sau khi đã xếp phiên cuối: lệnh chờ hết hạn, tài khoản giải chỉ còn xem; không có người thắng.
- **`scripts/contest.py`:** không có `--code` thì `rank`, `close` xử lý cả giải nhóm (`--code nhom-...` cho một giải). Quy tắc chấm bằng nến của `AnalysisStore.forward_tester` (chỉ đọc cache). Chưa gửi thông báo xếp hạng cho giải nhóm (bước 4). Chạy thử `rank --dry-run`, `close --dry-run` ngày 05/12/2026 trên database máy phát triển: các giải tháng in như trước, chưa có giải nhóm.
- `LeagueStore.standings` trả cả tài khoản đăng nhập, chỉ dùng cho job; bước 3 lọc trước khi trả cho thành viên.
- Test: `tests/test_leagues.py` thêm 6 test (31 test).

## Đã làm bước 3

Ngày 05/12/2026, cùng nhánh `feat/102-giai-nhom`.

- **Route** `wyckoff/web/league_routes.py` (bảng [API](#api)): lỗi của store đổi ra 404 (không thấy giải, không phải thành viên), 403 (không phải chủ giải), 409 (vào giải, đồng ý luật, hủy, kết thúc sớm không hợp lệ), 422 (dữ liệu sai). Giới hạn mỗi người một giờ: tạo giải 10, mở trang mời 20, vào giải 20, tạo mã mời mới 10. Phiên chơi thử không gọi được (middleware). `GET /api/leagues` kèm lựa chọn của form tạo giải (thời lượng, vốn, tỷ trọng, ngày bắt đầu là ngày giao dịch trong 14 ngày tới).
- **Bảng cho thành viên** (`LeagueStore.board`): biệt danh, hạng, ROI, sụt giảm, số phiên có lệnh, điểm và ba phần, huy hiệu, VN-Index cùng kỳ; không có tài khoản đăng nhập, tổng tài sản, mã hay lệnh.
- **Vào giải có khóa:** kiểm tra số thành viên, thời gian vào muộn, số giải đang tham gia lặp lại trong cùng giao dịch giữ khóa của giải, nên hai người vào cùng lúc không vượt số tối đa. Trang mời trả `join_issue` (lý do chưa vào được).
- **Rời giải, bị mời ra:** lệnh chờ của tài khoản giải hết hạn (lý do `contest_left`, "bạn đã rời giải"), tài khoản chỉ còn xem (`PaperStore.leave_contest`); đặt, sửa lệnh trả 409. Rời rồi vào lại thì mở lại tài khoản cũ (`rejoin_contest`), không cấp vốn mới. Người ngoài gọi `/api/paper?account=<mã giải nhóm>` nhận 404 như mã sai.
- **Tỷ trọng một mã:** mã khác trong tài khoản giải nhóm tính theo giá đóng cửa gần nhất đọc từ `cache/` (`ContestStore.last_close`, hai dòng cuối file như Bảng giá); không có file thì giá vốn. Tài khoản Tập luyện, giải tháng không đổi.
- **Ô chọn tài khoản** ở Đầu tư giả lập (`/api/paper/accounts`) có thêm tài khoản giải nhóm (`kind: "league"`, nhãn "Nhóm · <tên>"); giải đã hủy thì không có. Mục menu Giải đấu hiện khi người dùng ở một giải nhóm.
- **Giao diện:** hàng tab con Giải tháng / Giải nhóm (`web/components/contests/ContestBar.tsx`); `/giai-dau/nhom` (tạo giải, nhập mã mời, giải của bạn, đã kết thúc), `/giai-dau/nhom/tao` (form, hỏi biệt danh nếu chưa có; làm lại ngày 23/12/2026, [chi tiết](#trang-tạo-giải)), `/giai-dau/nhom/<mã>` (sảnh chờ đếm ngược tới 09:00 phiên đầu, bảng xếp hạng, thành viên Sẵn sàng / Chờ đồng ý luật, hộp Mời bạn với Chép mã, Chép link, Tạo mã mới, luật giải; chủ giải Sửa luật trước phiên đầu, mời ra, Hủy giải, Kết thúc sớm; thành viên Rời giải; các thao tác này hỏi xác nhận), `/giai-dau/vao/<mã mời>` (trang mời: luật, đặt biệt danh, đồng ý luật, vào giải). Component ở `web/components/leagues/`. Thông báo đầu trang riêng cho giải nhóm.
- Chưa có: thẻ mời PNG (bước 5 cùng thẻ chia sẻ), bảng tin, cảm xúc, thông báo xếp hạng (bước 4).
- Test: `tests/test_league_api.py` (5 test).

## Đã làm bước 4

Ngày 05/12/2026, cùng nhánh `feat/102-giai-nhom`.

- **Bảng tin** (`wyckoff/league_feed.py`, `LeagueFeed`): không có bảng tin riêng, tin sinh tất định mỗi lần đọc từ `contest_entries` (vào giải), `paper_fills` (khớp N lệnh mua / bán, gộp theo tài khoản, phiên, chiều), `contest_standings` (lên hạng so với phiên xếp trước, huy hiệu mới trừ Composite Man). Khóa tin dùng mã tài khoản giải, không dùng tài khoản đăng nhập; câu chữ không có mã, giá, khối lượng, số tiền. Chỉ thành viên đang ở giải đọc được; tin và cảm xúc của người đã rời, bị mời ra không hiện. Tối đa 50 tin mới nhất.
- **Cảm xúc, câu chọn sẵn:** bảng `league_reactions` (migration `contests` bước 8: giải, khóa tin, người, loại). Bốn cảm xúc (vỗ tay, lửa, cười, ngạc nhiên) bật tắt từng loại; sáu câu chọn sẵn mỗi người một câu cho mỗi tin, chọn câu khác thì thay, bấm lại thì bỏ. Loại lạ trả 422, tin không có trả 404. Người trang bị Bộ Câu Cổ Vũ Nhà Nông ở Sảnh Gieo Hạt có thêm sáu câu (`FARM_PHRASES`); mọi thành viên đọc được, tháo ra thì không chọn thêm được nhưng bỏ câu cũ vẫn được.
- **Khung và danh hiệu:** `board` và `race` trả `frame`, `honor` là mã món đang trang bị (`docs/games.md#đổi-quà`), không có thì `null`.
- **Thông báo #101** (`wyckoff/league_notices.py`, nhóm Giải đấu, link tới trang giải): `league_ranked` sau phiên xếp mới nhất (hạng, điểm với thể thức Wyckoff & Kỷ luật, ROI), `league_ended` khi đóng giải, cả hai do `scripts/contest.py rank`, `close`; `league_joined` (chủ giải, có người vào), `league_rules` (thành viên khác, chủ giải đổi luật), `league_kicked`, `league_canceled` ghi trong cùng giao dịch với thao tác của `LeagueStore` ([chi tiết](notifications.md#giải-nhóm)).
- **Giao diện:** thẻ Bảng tin (`web/components/leagues/LeagueFeedCard.tsx`: tải lại mỗi 30 giây khi tab đang mở, nút cảm xúc có số người, nút Câu chọn sẵn mở hàng câu), thẻ Vị trí của bạn (hạng, điểm, ba phần, ROI), giải thích điểm ở tiêu đề bảng xếp hạng. Dưới 1024px trang giải chia ba tab: Bảng xếp hạng, Bảng tin, Luật và thành viên. Chuông có icon cho các loại tin giải nhóm.
- Test: `tests/test_league_feed.py` (4 test), `tests/test_league_api.py` thêm 1 test.

## Đã làm bước 5

Ngày 05/12/2026, cùng nhánh `feat/102-giai-nhom`.

- **Tổng kết** (`wyckoff/league_summary.py`, `LeagueSummary`): chỉ khi giải đã đóng; bảng chung cuộc phiên cuối, bục Top 3, VN-Index cùng kỳ. Thương vụ tốt nhất là lô mua đã bán có % lãi cao nhất theo FIFO (`reasons.closed_lots`, tách từ `reason_stats`; có phí, thuế, điều chỉnh quyền), kèm số phiên giữ (từ phiên mua tới phiên bán, tính cả hai đầu), lý do vào lệnh; mã chỉ hiện với chính người đó hoặc khi người đó bật công khai danh mục.
- **Bài học của nhóm**, không nêu tên: tỷ lệ lệnh có lãi của lệnh có ghi lý do so với không ghi (dưới 5 lệnh đã bán thì "chưa đủ để kết luận"); ROI trung bình của người có sụt giảm lớn nhất dưới 10% so với còn lại; số người từng có một mã chiếm hơn 50% vốn ban đầu, tính theo giá vốn sau mỗi lần khớp (`PaperStore.max_cost_share`, không cần giá thị trường từng phiên).
- **Danh mục sau giải:** cột `contest_entries.show_portfolio_at` (migration `contests` bước 9), bật, tắt lúc nào cũng được, chỉ hiện trong tổng kết. Mỗi mã một tỷ trọng % tổng tài sản phiên cuối (giá đóng cửa tới phiên đó trong `cache/`, thiếu thì giá vốn) và phần tiền; không khối lượng, giá vốn.
- **Thẻ chia sẻ giải nhóm:** `ShareStore.create_league` (cột `share_cards.kind`, migration `share_cards` bước 2), chụp hạng, ROI phiên mới nhất đã xếp, không phân vị, không huy chương. Trang công khai, ảnh ghi "Giải nhóm <tên>", nút đăng ký đổi chữ.
- **Thẻ mời PNG:** nút Tải thẻ mời trong hộp Mời bạn (`web/components/leagues/LeagueInviteCard.tsx`): bản tối, logo, tên giải, thể thức, số phiên, ngày bắt đầu, vốn, mã mời, dòng tiền ảo; ảnh 1080 × 1080 bằng html-to-image.
- **Tạo giải mới với nhóm này:** `/giai-dau/nhom/tao?tu=<mã>` điền sẵn luật (tên để trống); `LeagueStore.create(..., rematch=)` cần giải cũ đã kết thúc, thành viên còn lại nhận tin `league_rematch` kèm link trang mời, mỗi người tự vào và đồng ý luật.
- **Giao diện:** `web/components/leagues/LeagueSummaryView.tsx` ở trang giải đã kết thúc (Tổng kết giải, Thương vụ tốt nhất, Bài học của nhóm, Danh mục cuối giải, thẻ chia sẻ, Giải tiếp theo); bảng đổi tên thành Bảng chung cuộc.
- Test: `tests/test_league_summary.py` (4 test), `tests/test_league_api.py` thêm 1 test.

## Quyết định

Người dùng đồng ý cả 5 câu ngày 05/12/2026:

| Câu hỏi | Quyết định |
|---|---|
| Thể thức Wyckoff & Kỷ luật | Mamola Score: 50 hiệu suất so với VN-Index, 30 sụt giảm lớn nhất, 20 tuân thủ quy tắc bán tự đặt; bỏ phạt cắt lỗ -10% và điểm nhãn lý do |
| Chat | Bỏ ở giai đoạn 1; thay bằng thả cảm xúc và câu chọn sẵn |
| Mã cổ phiếu | Bảng tin và tổng kết không hiện mã; danh mục chỉ hiện sau giải khi chính người đó bật |
| Quyền riêng tư của giải | Giai đoạn 1 chỉ giải riêng tư bằng mã mời |
| Vị trí | Tab con Giải nhóm trong mục Giải đấu, không thêm mục menu "Đấu trường" |
