# Chuông thông báo

Yêu cầu 04/12/2026, kế hoạch và mockup duyệt cùng ngày. Nút chuông trên menu có số tin chưa đọc. Bấm vào thì mở popup các tin mới nhất, xem chi tiết ngay tại đó; **Xem tất cả thông báo** mở trang `/thong-bao` (danh sách và màn hình chi tiết từng tin). Thông báo ghi lại sự kiện quan trọng của chính người dùng: đặt lệnh, khớp lệnh ở Đầu tư giả lập, kết quả giải đấu.

Giai đoạn 1: nhóm **Giao dịch giả lập** và **Giải đấu**. Giai đoạn 2 (cùng ngày): **Quy tắc và rủi ro** (quy tắc bán đạt, Call margin), **Hành trình** (chặng xong, rương chờ nhận thưởng), **Tài khoản** (kích hoạt, cộng hạn gói, gói sắp hết hạn, đã hết hạn). Popup của chuông có tab Tất cả / Chưa đọc và bộ lọc 5 nhóm: Giao dịch giả lập, Quy tắc và rủi ro, Giải đấu, Hành trình, Tài khoản.

## Nguyên tắc

- **Dữ liệu riêng.** Tin có mã, khối lượng, giá, lãi lỗ đã chốt nên chỉ chủ tài khoản đọc được (`NotificationStore.for_user`, bảng có `user_key`). Không gửi nội dung này ra Telegram, email hay LLM.
- **Chỉ mô tả việc đã xảy ra.** Không chúc, không gợi ý mua bán hay "lần sau", không xếp hạng mã (mục Nguyên tắc của `roadmap.md`). Lỗ ghi đúng số: `Lãi lỗ đã chốt -597.314 đ (-9,46%)`.
- **Ghi cùng giao dịch với sự kiện.** Lệnh, lần khớp và thông báo ghi trong cùng một giao dịch Postgres: lệnh bị từ chối thì không có tin, tin không bị mất khi lệnh đã ghi.
- **Không trùng.** Mỗi tin có khóa `dedupe_key` duy nhất theo người dùng, nên job chạy lại không ghi thêm tin.
- Số do server định dạng sẵn trong `body` (`wyckoff/fmt.py`: `1.200`, giá kiểu bảng điện `10.55`, tiền `-597.314 đ`). Màn hình chi tiết định dạng lại từ `data` bằng `web/lib/format.ts` (`.claude/rules/money.md`).

## Dữ liệu

Bảng `user_notifications` (`wyckoff/notifications.py`, phần migration `notifications`):

| Cột | Ghi chú |
|---|---|
| `id` | Tăng dần, dùng để phân trang (`truoc`) |
| `user_key` | Chủ tin |
| `category` | `trade` (Giao dịch giả lập), `risk` (Quy tắc và rủi ro), `contest` (Giải đấu), `journey` (Hành trình), `account` (Tài khoản); danh sách ở `CATEGORIES` |
| `kind` | Loại tin trong nhóm, quyết định biểu tượng và bảng chi tiết |
| `title`, `body` | Tiêu đề và một dòng nội dung do server soạn |
| `data` | JSON chi tiết cho màn hình chi tiết |
| `link` | Trang liên quan: sổ lệnh (kèm `?tai-khoan=` với tài khoản giải), trang giải |
| `dedupe_key` | Duy nhất theo `user_key` |
| `created` | Lúc ghi (giờ Việt Nam ISO) |
| `read_at` | Lúc đọc; `NULL` là chưa đọc |

- `push(c, ...)` ghi trong giao dịch có sẵn; `NotificationStore.add` ghi riêng (script). `replace=True` ghi đè tin cùng khóa và đánh dấu lại là chưa đọc (khớp một phần trong phiên).
- Phiên chơi thử (#88) cũng có tin. Đăng ký thì `PaperStore.claim` chuyển tin sang tài khoản mới (bảng có trong `USER_TABLES`); dọn phiên chơi thử thì xóa cùng dữ liệu giả lập.
- Mức độ theo loại tin (`SEVERITY` ở `wyckoff/notifications.py`), trả trong `severity` của mỗi tin: `high` (Khẩn: `force_sell`, `margin_call`), `warn` (Cần chú ý: `rule_loss`, `sessions_warning`, `league_rules`, `plan_expiring`, `plan_expired`), còn lại `null`. Giao diện không tự gán mức độ.

### Dọn dẹp

`scripts/purge_trials.py` (lịch 03:30) xóa tin cũ hơn `KEEP_DAYS` = 90 ngày của mọi người dùng; `--dry-run` chỉ in số tin sẽ xóa.

## Giao dịch giả lập

`wyckoff/paper/notices.py`, gọi từ `PaperStore` (`wyckoff/paper/store.py`). Mỗi lệnh có tối đa bốn tin:

| Khóa | Loại | Khi nào |
|---|---|---|
| `order:<id>:placed` | `placed` Lệnh đã đặt, `modified` Lệnh đã sửa | `place`, `modify` (lệnh mới thay lệnh cũ; lệnh cũ không có tin đóng lệnh riêng) |
| `order:<id>:cancel` | `canceled` | `cancel`: đóng ngay thì Lệnh đã hủy; còn chờ chốt thì Đã gửi yêu cầu hủy, job sau phiên chốt mà chưa khớp gì thì ghi đè thành Lệnh đã hủy |
| `order:<id>:partial` | `partial` Khớp một phần | Khớp trong phiên (`apply_live`) mà chưa đủ khối lượng: một dòng cho lệnh, ghi đè mỗi lần khớp thêm |
| `order:<id>:closed` | `filled` Khớp toàn bộ, `partial_closed` Khớp một phần (phần còn lại hết hiệu lực), `expired` Lệnh hết hạn, `force_sell` Bán giải chấp Margin | Job sau phiên (`settle_session`, 15:10 và 16:40), khớp đủ trong phiên, bán giải chấp (`margin_calls`), hết giải (`close_contest`) |

`data` của tin lệnh: `order_id`, `account` (Tập luyện hoặc tên giải), `contest`, `symbol`, `exchange`, `side`, `kind`, `price`, `quantity`, `filled` (lệnh này đã khớp), `prior_filled` (phần các lệnh trước trong chuỗi sửa đã khớp), `status`, `reason`, `session_date`, `placed_at`. Tin đã khớp thêm `avg_price`, `value_vnd`, `fee_vnd`, `tax_vnd`, `last_fill_at`; lệnh bán thêm `realized_vnd`, `realized_pct`. Lãi lỗ đã chốt của lệnh tính theo giá vốn bình quân, như tab Lịch sử: `Balance.sold` giữ lãi lỗ và giá vốn của từng lần khớp bán.

Lệnh đã sửa có khối lượng đặt là tổng muốn có, nên từ 25/12/2026 khối lượng đã khớp trong câu cũng là tổng cả chuỗi: "Mua 1.000 HPG giá 27.05: đã khớp 600/1.000 (400 ở lệnh trước), giá TB lệnh này 27.05". Giá TB, giá trị, phí, thuế, lãi lỗ đã chốt vẫn chỉ của lệnh này; trang chi tiết tách hai dòng Khớp ở lệnh trước, Khớp ở lệnh này. Tin ghi trước đó giữ nguyên ([Sửa lệnh](paper-trading.md#sửa-lệnh)). Tin Lệnh hết hạn vì thiếu nến phút, hết giải hoặc rời giải mà lệnh đã khớp một phần cũng ghi phần đã khớp (trước đó ghi "chưa khớp").

Đặt lệnh bị từ chối, đặt lại vốn (lệnh chờ bị hủy hàng loạt) không có tin.

## Giải đấu

`wyckoff/contest_notices.py::ranked`, do `scripts/contest.py rank` gọi sau khi xếp xong phiên mới nhất của mỗi giải. Xếp bù nhiều phiên thì chỉ ghi tin cho phiên cuối.

| Khóa | Loại | Nội dung |
|---|---|---|
| `contest:<id>:rank:<phiên>` | `ranked` Kết quả phiên | ROI, hạng (5 phiên cuối bảng đóng băng thì ghi "bảng xếp hạng đang đóng băng"), phiên có lệnh khớp so với điều kiện |
| `contest:<id>:warn:<phiên>` | `sessions_warning` Chưa đủ phiên có lệnh khớp | Cùng điều kiện với `ContestStore.session_warning`: giải đang diễn ra, còn không quá 5 phiên mà chưa đủ `min_active_sessions` |

Số phiên có lệnh khớp đếm theo ngày: nhiều lệnh khớp trong một phiên chỉ tính một phiên.

Dự Đoán Phiên Mai (#103) ghi chung nhóm này khi `PulseStore.settle` chấm một phiên:

| Khóa | Loại | Nội dung |
|---|---|---|
| `pulse:<ngày>` | `pulse_result` Kết quả Dự Đoán Phiên Mai | Người có phiếu của phiên đó, khi phiên được chấm (#103, `wyckoff/pulse.py`): ô bướm đậu, Hạt Mầm hái được ([trò chơi](games.md#dự-đoán-phiên-mai)) |

## Giải nhóm

`wyckoff/league_notices.py` (#102), cùng nhóm Giải đấu, link tới `/giai-dau/nhom/<mã>`. Câu chữ chỉ có biệt danh, tên giải, hạng, điểm, ROI; không mã, lệnh, số tiền.

| Khóa | Loại | Ai nhận, khi nào |
|---|---|---|
| `league:<id>:rank:<phiên>` | `league_ranked` Kết quả phiên giải nhóm | Thành viên đang ở giải, sau `scripts/contest.py rank` (xếp bù nhiều phiên thì chỉ phiên cuối): hạng, điểm (thể thức Wyckoff & Kỷ luật), ROI |
| `league:<id>:end` | `league_ended` Giải nhóm kết thúc | Thành viên đang ở giải, sau `scripts/contest.py close`: hạng chung cuộc |
| `league:<id>:join:<tài khoản>:<lúc vào>` | `league_joined` | Chủ giải, khi có người vào |
| `league:<id>:rules:<phiên bản>` | `league_rules` | Thành viên khác, khi chủ giải đổi luật (cần đồng ý lại) |
| `league:<id>:kicked` | `league_kicked` | Người bị mời ra |
| `league:<id>:canceled` | `league_canceled` | Thành viên khác, khi chủ giải hủy giải |
| `league:<id mới>:rematch` | `league_rematch` | Thành viên còn lại của giải đã kết thúc, khi một người tạo giải mới cho nhóm; link tới trang mời của giải mới |
| `duel:<phòng>:challenge` | `duel_challenge` Lời thách đấu 1v1 | Thành viên khác của giải nhóm, khi một người tạo phòng Đấu Trường Nến Mù gắn giải (#103, `wyckoff/duel_rooms.py`); link tới `/tro-choi/dau-truong-nen-mu?phong=<mã>` |
| `duel:<phòng>:result:<người>` | `duel_result` Có người nhận thách đấu / Chủ phòng đã đấu | Chủ phòng, khi có người đấu xong: biệt danh, thắng / thua / hòa (chủ phòng chưa đấu thì "tới lượt bạn đấu"); người đã đấu trước chủ phòng, khi chủ phòng đấu xong: kết quả của họ |

Năm loại sau ghi trong cùng giao dịch với thao tác của `LeagueStore`.

## Quy tắc và rủi ro

`wyckoff/paper/notices.py` (`rule_met`, `margin_call`), chỉ tài khoản Tập luyện; `wyplan_*` ở `wyckoff/reading_plans.py`, `thesis_*` ở `wyckoff/theses.py`, `screener_match` ở `wyckoff/filter_alerts.py`.

| Khóa | Loại | Khi nào |
|---|---|---|
| `rule:<quy tắc>:<phiên mở vị thế>` (lần Đạt thứ hai trở đi thêm `:met2`, `:met3`…) | `rule_profit`, `rule_loss` Đạt quy tắc Chốt lãi / Chốt lỗ | `scripts/send_alerts.py` (16:25) chấm quy tắc bán của mọi người có tài khoản Tập luyện (`paper/exits.py::note_met`), kể cả người chưa liên kết Telegram, email hay tắt công tắc cảnh báo. Tin khi quy tắc chuyển sang Đạt (xem dưới). Tin ghi "Hệ thống không tự bán." |
| `rule:<quy tắc>:<phiên mở vị thế>:near` (`:near2`…) | `rule_near` Gần đạt quy tắc Chốt lãi / Chốt lỗ | Cùng job, khi quy tắc chuyển từ Chưa đạt sang Gần đạt (cùng `evaluate_rule`, ngưỡng `NEAR_RULE_PCT`). Tin ghi "Hệ thống không tự bán, bạn tự quyết định và đặt lệnh." |
| `margin:<tài khoản>:call:<phiên>` | `margin_call` Call margin | Job sau phiên (`margin_calls` trong `scripts/paper_match.py`): Rtt theo giá đóng cửa nằm giữa ngưỡng giải chấp và ngưỡng Call (`config/paper.yaml`). Dưới ngưỡng giải chấp thì job bán ngay, tin là `force_sell` của nhóm Giao dịch giả lập. Chạy thử không ghi |
| `wyplan:<kế hoạch>:<loại>:<phiên>` | `wyplan_stop`, `wyplan_confirm`, `wyplan_change` | Kế hoạch của bạn ở trang Phương pháp Wyckoff chuyển trạng thái, `scripts/send_alerts.py` kiểm sau phiên ([chi tiết](wyckoff-reading.md#lưu-và-báo-tin)). Không có giá vào; link `/co-phieu/<mã>?ke-hoach=1` |
| `thesis:<luận điểm>:<thời điểm>` | `thesis_broken`, `thesis_met` | Điều kiện trong Luận điểm của bạn đổi trạng thái sau khi có báo cáo mới, cùng job, không cần kênh nhận ([chi tiết](financials.md#luận-điểm-của-bạn)). Không có ghi chú của người dùng; link `/co-phieu/<mã>/co-ban?muc=luan-diem` |
| `ltsr:<loại>:<phiên>` | `ltsr_test_detected`, `ltsr_sell_off_detected`, `ltsr_rejection_detected`, `ltsr_retest_detected`, `ltsr_confirmed`, `ltsr_failed` | [Mẫu hình LTSR](ltsr.md#báo-ở-chuông) đổi trạng thái ở mã Theo dõi, Nắm giữ; `scripts/send_alerts.py`, nến đã đóng, gộp các mã cùng trạng thái |
| `screener:<bộ lọc>:<phiên>` | `screener_match` Bộ lọc đã lưu có mã mới khớp | `scripts/scan_market.py` sau khi lưu lượt quét cuối ngày (VM 16:15), chỉ bộ lọc đang bật báo ([chi tiết](screener.md#báo-ở-chuông)). `data` có danh sách mã mới khớp và mã không còn khớp, không nói mã nào đang nắm giữ; link `/loc-co-phieu?bo-loc=<id>` |

**Chỉ báo khi chuyển trạng thái** (06/12/2026): bảng `paper_rule_states` (migration `paper` số 10) giữ trạng thái lần chấm trước của mỗi (quy tắc, lần nắm giữ): `none`, `near`, `met`, cùng số lần đã vào Gần đạt (`near_n`) và Đạt (`met_n`). `PaperStore.note_rule_states` so trạng thái mới với lần trước:

- Lên bậc (Chưa đạt → Gần đạt, Chưa đạt hoặc Gần đạt → Đạt): tăng số lần của trạng thái đó và ghi tin với khóa `notices.rule_state_key` (quy tắc, phiên mở vị thế, lần thứ mấy). Chấm lặp (chạy lại job, nhiều lần một ngày) không ra tin lặp vì trạng thái không đổi; khóa trùng thì `push` bỏ qua.
- Xuống bậc (Đạt → Gần đạt hay Chưa đạt, Gần đạt → Chưa đạt): chỉ ghi nhận, không có tin. Sau đó vào lại Gần đạt / Đạt là lần mới, có tin mới.
- Lần Đạt đầu giữ khóa cũ `rule:<quy tắc>:<phiên mở>` nên tin đã gửi trước khi có bảng không lặp lại.
- Mã chưa chấm được (chưa có phiên từ ngày mua, lỗi tải giá, lỗi chấm một quy tắc) thì giữ trạng thái lần trước, không coi là rời trạng thái.
- Sửa thông số quy tắc (`PUT /api/paper/rules/{id}`) thì trạng thái về `none` (quy tắc tính như mới) và bỏ mốc Telegram `paper_rule_alerts` của quy tắc đó; xóa quy tắc thì xóa trạng thái.
- Tin có mã, tên quy tắc, trạng thái, phiên đóng cửa; `data` thêm `state`, `rule_id`, `opened`, `account`, `contest`; không khối lượng, giá vốn. Link `/dau-tu-gia-lap?ma=<mã>` (tài khoản giải thêm `&tai-khoan=`).

Tin Telegram của quy tắc (`paper_rule_alerts`) vẫn như cũ (chỉ Đạt, mỗi lần nắm giữ một lần): chuông và Telegram đánh dấu riêng, Telegram lỗi không làm mất tin chuông.

## Hành trình

`JourneyStore.notify` (`wyckoff/journey.py`): chặng đã xong mà chưa nhận thưởng thì có tin (thưởng giữa đường đi cùng tin của chặng 2, chỉ có tin riêng khi chặng 2 đã nhận trước 23/12/2026) `journey:<chặng>:claimable` (loại `stage_done`, `chest`), nội dung có XP, Ngọc của phần thưởng. Tiến độ tính tất định từ dữ liệu sẵn có, không có sự kiện riêng, nên tin được tính khi hỏi `/api/notifications/summary` (mỗi người tối đa một lần mỗi phút, phiên chơi thử không có). Bấm Nhận thưởng thì tin của chặng đó thành đã đọc.

Chứng nhận (#104, `wyckoff/certificates.py`): đạt bài thi tổng hợp thì có tin `certificate:<cấp>` (loại `certificate`) ghi trong cùng giao dịch cấp mã, nội dung có cấp, mã, điểm; link `/hanh-trinh/chung-nhan` ([certificates.md](certificates.md)).

## Tài khoản

`wyckoff/account_notices.py`, link `/goi-dang-ky` (kích hoạt: `/hanh-trinh`).

| Khóa | Loại | Khi nào |
|---|---|---|
| `account:activated` | `activated` Tài khoản đã kích hoạt | `Auth.activate` nhập mã mời đúng (#98), cùng giao dịch |
| `period:<id>` | `plan_granted` Gói …: dùng tới … | Mỗi lần cộng hạn trong `BillingStore`: thanh toán có chữ ký hợp lệ, admin cộng tay, gói Khách mời, phần thưởng giải đấu; cùng giao dịch với dòng `periods` |
| `plan:<ngày cuối>:plan_expiring` | `plan_expiring` Gói … còn N ngày | `send_alerts.py` mỗi ngày: còn `EXPIRING_DAYS` = 3 ngày trở xuống (như trang Gói đăng ký). Gia hạn thì ngày cuối đổi nên lần sau có tin mới |
| `plan:<ngày cuối>:plan_expired` | `plan_expired` Gói … đã hết hạn | Trong 7 ngày sau ngày cuối, để lần chạy đầu không ghi tin cho gói hết hạn đã lâu. Admin không có tin gói |

## API

Mọi người dùng đã đăng nhập và phiên chơi thử (`TRIAL_PREFIXES`), không phân gói. Route ở `wyckoff/web/notification_routes.py`.

| Phương thức | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/notifications/summary` | `{unread, categories: [{key, label, unread, latest}]}` cho hộp của chuông |
| GET | `/api/notifications?nhom=&q=&trang-thai=&sap-xep=&truoc=&sau=&limit=` | Tối đa 50 tin mỗi trang. `q`: tìm không phân biệt hoa thường trong tiêu đề và nội dung (mã cổ phiếu, loại tin; `%`, `_` là chữ thường), tối đa 100 ký tự. `trang-thai`: `chua-doc` hoặc `da-doc`. `sap-xep=cu`: cũ trước (mặc định mới trước). `next` là con trỏ trang sau: đưa vào `truoc` (mới trước) hoặc `sau` (cũ trước), `null` khi hết. `total`: số tin khớp bộ lọc. Mỗi tin có `symbol` (mã cổ phiếu trong `data`, `null` khi không gắn mã). Nhóm, trạng thái, sắp xếp sai: 422 |
| POST | `/api/notifications/unread` | Hoàn tác đọc hết: thân `{ids}` (1 đến 10.000 id do `read-all` trả), đưa các tin của mình về chưa đọc; trả `{updated}`. Thân sai: 422 |
| GET | `/api/notifications/{id}` | Tin kèm `data`; tin của người khác hoặc không có: 404 |
| POST | `/api/notifications/{id}/read` | Đánh dấu đã đọc, trả tin |
| POST | `/api/notifications/read-all` | Thân `{nhom?}`: đọc hết một nhóm hoặc tất cả; trả `{updated, ids}` (`ids`: các tin vừa đổi) |

Đánh dấu đã đọc chỉ ghi dữ liệu của chính người dùng, không ra ngoài, nên không cần `{confirm: true}`.

## Giao diện

- Chuông `web/components/notifications/NotificationBell.tsx`, gắn trong `web/components/layout/Sidebar.tsx`. Màn hẹp và menu hàng trên cùng: nút tròn cạnh ảnh đại diện; popup thả xuống dưới thanh (điện thoại: rộng gần hết màn hình). Dock trái: dòng Thông báo trên thẻ tài khoản; dock thu gọn chỉ còn biểu tượng có số đỏ.
- Số chưa đọc dùng chung cho mọi nút chuông (`web/lib/notifications.ts`): hỏi `/api/notifications/summary` 30 giây một lần khi tab đang hiện, khi quay lại tab, khi mở hộp, và ngay sau khi đặt, hủy, sửa lệnh giả lập (sự kiện `NOTIFICATIONS_CHANGED_EVENT`). Quá 99 ghi `99+`.
- Popup `NotificationPopup.tsx` (mockup duyệt 28/12/2026):
  - Từng tin một, mới nhất trước theo giờ, không chia Hôm nay / Hôm qua; tin trong ngày ghi `HH:mm`, tin cũ ghi `dd/MM`. Tiêu đề ghép mã cổ phiếu (`FPT · Khớp toàn bộ`), câu lãi lỗ đã chốt tách thành dòng riêng có màu. Tin chưa đọc chữ đậm và có chấm xanh ngọc. 30 tin mỗi trang, cuộn gần cuối thì tải tiếp.
  - Tab Tất cả / Chưa đọc, Bộ lọc 5 nhóm. Bấm một tin mở chi tiết ngay trong popup và đánh dấu đã đọc; nút mở trang liên quan ở dưới. Quay lại thì về đúng chỗ đang cuộn.
  - Đánh dấu tất cả đã đọc (mọi nhóm) hiện dải Hoàn tác tới khi mở một tin hay đóng popup; chỉ các tin vừa đổi trở lại chưa đọc.
  - Nút Cài đặt thông báo mở `/tai-khoan/thong-bao` (chơi thử không có nút này). Esc lùi từng bước: đóng Bộ lọc, về danh sách, đóng popup; bấm ra ngoài thì đóng.
  - Màu riêng `--color-notif-*` trong `globals.css`, đủ bộ Tối và Sáng.
- Trang `/thong-bao` (thiết kế lại 07/12/2026: "nhật ký phiên"):
  - `NotificationsView.tsx`: dòng số chưa đọc của nhóm đang xem và nút Đánh dấu tất cả đã đọc (thông báo nổi, lỗi dùng `tone: "error"`); không có dải tin ghim ở đầu trang (dòng chưa đọc, nhãn mức độ trong danh sách đã đủ nổi). Màn rộng (từ 1081px) chia ba cột: nhóm 212px (220px từ 1360px), danh sách, chi tiết 330px (400px từ 1360px); ba cột dính và cao tối đa bằng màn hình, danh sách và chi tiết cuộn trong khung riêng nên trang không dài ra; ô chi tiết luôn giữ chỗ (chưa chọn tin thì hiện gợi ý) nên mở tin không làm bố cục nhảy. Màn hẹp: chi tiết là ngăn kéo (toàn màn hình trên điện thoại), Esc để đóng, Tab đi vòng trong ngăn kéo, focus về dòng tin vừa xem. URL giữ `?nhom=` và `?tin=`. Font số `IBM Plex Sans Condensed` chỉ tải ở trang này (`web/lib/figureFont.ts`, lớp `font-figure`).
  - `NotificationFilters.tsx`: cột nhóm `CategoryNav` ở màn rộng (Tất cả và 5 nhóm, số chưa đọc, không hiện số 0, nhóm đang xem vạch chàm bên trái); màn hẹp thay bằng hàng nút `CategoryChips` cuộn ngang (nút có `relative` để chữ `sr-only` không kéo giãn trang); ô tìm, công tắc Chỉ chưa đọc, Mới nhất / Cũ nhất (1081–1359px ô tìm chiếm một hàng riêng). Mọi bộ lọc chạy ở server. Số kết quả chỉ hiện khi đang tìm hay lọc.
  - `NotificationList.tsx` và `useNotificationList.ts`: tin nhóm theo ngày (Hôm nay, Hôm qua kèm thứ và ngày); ngày giao dịch chia Trước phiên (trước 09:00), Trong phiên (09:00–15:00), Sau phiên (từ 15:00), thứ Bảy, Chủ nhật ghi Ngày nghỉ, không chia. Mỗi tin là một mốc trên trục thời gian dọc, giờ ở cột trái (màn hẹp: cạnh tiêu đề): mốc chàm đặc là chưa đọc, đỏ là tin Khẩn chưa đọc, rỗng là đã đọc; dòng chưa đọc nền `attn-soft`, chữ đậm; dòng đang chọn nền `raised`, vạch trái chàm. Nhãn mức độ Khẩn (đỏ, bát giác) và Cần chú ý (hổ phách, tam giác) theo `severity` của API. Trang 30 tin, cuộn tới cuối thì tải tiếp, có nút Xem thêm; màn rộng theo dõi cuộn trong khung danh sách (`scrollRoot`), màn hẹp theo cuộn trang. Tiêu đề ngày dính đầu khung khi cuộn (màn rộng). Gõ tìm chờ 300 ms, giữ danh sách cũ (làm mờ). Trạng thái: khung giữ chỗ cùng lưới với dòng thật, lỗi có Thử lại, chưa có tin, không có kết quả có Xóa bộ lọc, đã đọc hết.
  - `NotificationDetail.tsx`: tiêu đề, nhóm, giờ, mức độ, nội dung; dải con số chính (font hẹp: lãi lỗ đã chốt hoặc giá trị khớp, Rtt và dư nợ, ROI và hạng, số câu đúng...), nút mở trang liên quan ngay dưới (tin Khẩn nút đỏ, còn lại màu thương hiệu), rồi các bảng số liệu theo loại tin. Tiêu đề bảng chữ thường, không viết hoa giãn chữ; số `tabular-nums`, mã (cổ phiếu, chứng nhận) font mono.
  - Màu: chưa đọc, đang chọn, focus dùng chàm `--color-attn` (`attn-soft` nền, `on-attn` chữ trên nền attn), để `pos` chỉ mang nghĩa lãi, khớp; viền ô nhập `--color-field-line` (≥3:1, WCAG 1.4.11); chữ vàng Giải đấu `--color-medal-gold-fg`, chữ Cần chú ý `--color-sev-warn` (bộ Sáng đậm hơn để đủ 4,5:1 cả trên nền dòng chưa đọc). Biểu tượng theo loại tin (`NotificationIcon.tsx`, lucide): khớp xanh ngọc, khớp một phần xanh dương, hủy và hết hạn xám, bán giải chấp, Call margin đỏ, quy tắc Chốt lỗ, thiếu phiên, gói sắp hết hạn hổ phách, giải đấu vàng, Hành trình tím, Tài khoản lục lam.
  - Toast (`components/ui/Toast.tsx`, dùng chung) có `tone: "error"`: biểu tượng, vạch đỏ, `role="alert"`, giữ 8 giây.
  - Kiểm tra 07/12/2026 (bản build, dữ liệu mẫu 14 tin): mọi chữ trong trang đạt ≥4,5:1 ở bộ Sáng (thấp nhất 4,79) và bộ Tối (5,84); vùng bấm ≥44px ở 375px, không tràn ngang; focus bàn phím hiện viền chàm 2px.
- Phiên chơi thử vào được `/thong-bao` (`isTrialPage`).

## Test

`tests/test_notifications.py`: định dạng số, ghi lặp, ghi đè, tóm tắt, phân trang, đọc hết, tách người dùng, dọn tin cũ; tin của đặt, khớp hết, bán có lãi lỗ đã chốt, hủy trước và trong phiên, hết hạn, chạy lại job, sửa lệnh, lệnh đã sửa có phần khớp ở lệnh trước, khớp trong phiên, chuyển tin khi nhận phiên chơi thử; tin xếp hạng và lời nhắc của giải; quy tắc đạt mỗi lần nắm giữ một tin, Call margin mỗi phiên một tin (chạy thử không ghi); cộng hạn, sắp hết hạn, hết hạn; chặng Hành trình xong, nhận thưởng thì đã đọc; tìm, lọc đã đọc, sắp xếp cũ trước và phân trang; hoàn tác đọc hết chỉ trả lại tin vừa đọc; API (tin kích hoạt sau đăng ký, tham số lọc, hoàn tác). Giao diện popup: `tests_ui/test_notification_popup.py`.
