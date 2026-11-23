# Giả lập mua bán

Roadmap #60. Trang `/danh-muc/kiem-tra-quy-tac-ban` là phiên bản theo dõi thực tế (forward test) của câu hỏi mà [exit-backtest.md](exit-backtest.md) (#14) trả lời trên dữ liệu lịch sử: bán theo quy tắc hơn hay kém giữ tiếp. Người dùng tự nhập vị thế giả định và quy tắc. **Hệ thống không tự bán**: quy tắc đạt thì vị thế hiện nhãn Chốt lãi hoặc Chốt lỗ như trang Nắm giữ, người dùng tự quyết chốt hay giữ. Sau khi chốt, trang so lệnh chốt với giữ tiếp và với bán ngay khi quy tắc đạt.

Chỉ là mô tả kết quả, không phải khuyến nghị mua bán, và không phải lệnh thật. Mọi quyết định bán thuộc về người dùng.

## Ai dùng được

Mọi tài khoản đã đăng nhập, kể cả bản miễn phí: không có tính năng `forward_test` trong `tiers` của `config/plans.yaml` và không đường dẫn nào trả 403 `plan_required`. Giới hạn chung `MAX_POSITIONS = 50` vị thế mỗi người, không đổi theo gói (đủ thì thêm trả 409 `forward_full`). Hết hạn gói không ảnh hưởng.

## Vị trí trên giao diện

**Bỏ khỏi giao diện ngày 24/11/2026 (#85):** đường dẫn chuyển sang [Đầu tư giả lập](paper-trading.md), bảng `ft_positions`, `ft_rules` và API `/api/forward-test*` giữ nguyên. Trước đó là mục con thứ tư của Danh mục, tên **Giả lập mua bán** (trước 18/11/2026 là Kiểm tra quy tắc bán): có trong hàng tab của `/danh-muc` và trong menu trái (từ 1280px), cạnh Nắm giữ, Theo dõi, Bộ quy tắc. Tách khỏi danh mục thật và danh sách theo dõi (#43): không đồng bộ DNSE, không ảnh hưởng cảnh báo của Nắm giữ.

## Vị thế giả định

| Trường | Ghi chú |
|---|---|
| Mã | Phải có dữ liệu giá (mã không có thì từ chối, không lưu) |
| Số lượng, giá mua (nghìn đồng), ngày mua | Ngày mua không sau hôm nay |
| Quy tắc bán | Nhập tay từng quy tắc, và/hoặc chép từ một bộ quy tắc của trang Danh mục (#38) |

- Một mã có thể có nhiều vị thế (nhiều lần mua giả định).
- Quy tắc chép từ bộ quy tắc là bản sao tại lúc thêm; sửa bộ sau đó không đổi vị thế.
- Chỉ nhận quy tắc tính được từ chuỗi giá (`PRICE_KINDS` trong `wyckoff/forward_test.py`): theo giá vốn (lỗ, lãi, lãi dưới), giảm từ đỉnh, số phiên nắm giữ, đóng cửa dưới mức giá và đường trung bình, khối lượng, phiên giảm lớn nhất, khoảng trống kiệt sức. Quy tắc theo cấu trúc Wyckoff (giai đoạn, mức vô hiệu, hỗ trợ) và RS yếu cần lớp đánh giá lại hoặc chuỗi chỉ số nên chưa dùng được, như #14. Bộ quy tắc chứa các loại này vẫn chép được phần theo giá.
- **Đóng cửa dưới đường trung bình kèm khối lượng.** Các quy tắc "đóng cửa dưới" (SMA, EMA, mức giá, đáy phiên giảm lớn nhất) có thêm ba điều kiện: biên độ so với đường (ví dụ -3 là đóng cửa dưới đường 3%), khối lượng phiên đầu tiên xuống dưới đường từ N lần trung bình 20 phiên (`vol_ratio`, TB20 tính tới phiên liền trước), và số phiên liền nằm dưới. Loại **Đóng cửa dưới SMA chu kỳ tự chọn** (`below_sma_n`, chu kỳ 2 đến 250 phiên ở `Rule.period`) cho chọn đường như SMA9 thay vì SMA50 và SMA200 mặc định; dùng chung với trang Nắm giữ và Bộ quy tắc, bộ quy tắc có loại này chép sang được. Ví dụ "đóng cửa dưới SMA9 với biên độ -3% và khối lượng 1,5 lần TB20": loại SMA tự chọn, chu kỳ 9, biên độ -3, khối lượng 1,5, số phiên 1. Khối lượng xét ở phiên đầu tiên của đợt đóng cửa dưới đường, như trang Nắm giữ.
- Mỗi quy tắc là một điều kiện độc lập: một quy tắc đạt là đủ hiện nhãn. Không xét "đạt là đủ" như trang Nắm giữ.

## Nhãn Chốt lãi, Chốt lỗ

Vị thế đang giữ được chấm quy tắc bằng `portfolio.evaluate_rule` theo phiên mới nhất, giá vốn là giá mua người dùng nhập:

- Có quy tắc chốt lãi đang đạt: nhãn **Chốt lãi**; quy tắc chốt lỗ đang đạt: nhãn **Chốt lỗ** (cùng kiểu nhãn `RuleBadges` của trang Nắm giữ). Chưa đạt nhưng gần đạt: **Gần chốt lãi**, **Gần chốt lỗ**.
- Nhãn theo trạng thái hiện tại: giá quay lại thì nhãn tắt. Hệ thống không tự ghi lệnh bán.
- Đầu trang đếm số vị thế đang có nhãn Chốt lãi và Chốt lỗ (`summary.profit_ready`, `summary.loss_ready`).

## Tín hiệu quy tắc

Để biết quyết định của người dùng hơn hay kém quy tắc, trang ghi lại **lần đầu quy tắc đạt** kể từ ngày mua (`row.signal`), cùng quy ước `wyckoff/backtest/exits.py`:

1. Mỗi phiên từ ngày mua (phiên đầu tiên có ngày ≥ ngày mua), chấm quy tắc với dữ liệu tới phiên đó (không nhìn trước).
2. Quy tắc đạt theo đóng cửa phiên `j`: tín hiệu `date` là phiên `j`; lệnh bán theo quy tắc giả định ở **giá mở cửa phiên `j + 1`** (`sell_date`, `sell_price`), lợi suất `ret_pct` trừ chi phí khứ hồi. Phiên `j + 1` chưa có thì giá là `null`.
3. Nhiều quy tắc đạt cùng phiên thì `rule` ghép các nhãn bằng " · ".
4. Tín hiệu và tiến độ quét (`checked_through`) được lưu đệm vào `ft_positions` khi mở trang (`rule_signal_date`, `rule_signal_rule`, `rule_signal_side`): tính lại được từ giá, chỉ để lần sau khỏi quét lại. Đã có tín hiệu thì không đổi.
5. Vị thế đã chốt chỉ xét tới ngày chốt.

Vị thế đang giữ có tín hiệu hiện một dòng: quy tắc nào đạt ngày nào, nếu bán theo quy tắc thì giá và lợi suất bao nhiêu.

## Chốt thủ công

Vị thế đang giữ có nút **Chốt lãi** và **Chốt lỗ**, có hay không có nhãn:

- Ngày bán mặc định là phiên mới nhất; ngày nghỉ lấy phiên kế tiếp có dữ liệu. Không được trước ngày mua hay sau hôm nay.
- Giá bán mặc định là giá đóng cửa của ngày bán; nhập giá khác được (nghìn đồng).
- Lệnh lưu với `sell_manual = 1`, `sell_rule = "Bán thủ công"`, `sell_side` là `profit` hoặc `loss`; lợi suất trừ chi phí khứ hồi `backtest.cost_pct` (mặc định 0,3%). Vị thế đang giữ hiển thị lãi lỗ theo giá đóng cửa, chưa trừ chi phí.
- "Bỏ lệnh chốt" xóa lệnh đó để vị thế được theo dõi tiếp.

## So sánh sau khi chốt

Với vị thế đã chốt (`row.comparison`):

- **Với giữ tiếp**, tại 5, 20, 60 phiên sau ngày chốt và tại phiên mới nhất: `hold_ret_pct` là lợi suất nếu giữ tới mốc đó (đóng cửa), đã trừ chi phí khứ hồi; `diff_pct` = lợi suất lệnh chốt − `hold_ret_pct`, điểm %. Dương: chốt có lợi hơn; âm: giữ tiếp có lợi hơn (không phải lỗ). `diff_value` là số tiền (đồng) theo số lượng. Mốc chưa đủ phiên hiển thị "Chưa đủ phiên".
- **Với bán theo quy tắc** (`vs_rule`, khi có tín hiệu trước ngày chốt và đã có giá mở cửa phiên sau): `diff_pct` = lợi suất lệnh chốt − lợi suất bán theo quy tắc. Dương: chốt theo ý mình có lợi hơn; âm: bán ngay khi quy tắc đạt có lợi hơn.

## Hiệu suất đầu tư

Đầu trang tổng hợp mọi vị thế: tổng giá vốn, giá trị hiện tại (đang giữ theo giá đóng cửa gần nhất, đã chốt theo giá chốt sau chi phí), lợi nhuận và %, lợi nhuận nếu giữ tiếp các mã đã chốt (`hold_all_pl`) và lệnh chốt hơn hay kém bao nhiêu (`sold_vs_hold`). Bảng mốc cho số lệnh chốt hơn, kém và chênh lệch trung bình so với giữ tiếp; một dòng cho số lệnh chốt hơn, kém và chênh lệch trung bình so với bán theo quy tắc (`summary.vs_rule`). Số lệnh ít thì chỉ để tham khảo, không có khoảng tin cậy.

## Thẻ, sắp xếp và lọc

Danh sách chia hai thẻ kèm số lượng: **Đang giữ** (gồm chưa có phiên từ ngày mua và lỗi dữ liệu) và **Đã chốt**. Mở trang thì ở thẻ Đang giữ. Mỗi thẻ ghi lãi lỗ cạnh tên thẻ và một dòng tổng (`summary.groups`): giá vốn, lãi lỗ (Đang giữ là tạm tính theo giá đóng cửa, chưa trừ chi phí; Đã chốt là sau chi phí khứ hồi), và với thẻ Đã chốt thì hơn hay kém giữ tiếp tới nay bao nhiêu (`vs_hold`). Vị thế lỗi dữ liệu được đếm nhưng không cộng vào tiền.

Thẻ có từ hai vị thế thì có:

- **Sắp xếp**: mới thêm trước (mặc định), lợi nhuận cao hoặc thấp nhất theo đồng hoặc theo %; vị thế lỗi dữ liệu luôn ở cuối.
- **Mã**: lọc theo mã cổ phiếu (chứa chuỗi đã gõ, không phân biệt hoa thường).
- **Quy tắc**: lọc vị thế có gắn quy tắc đó; danh sách lấy từ các vị thế của thẻ, bỏ qua ở thẻ không có quy tắc đó.
- Khi đang lọc: nút **Xóa bộ lọc** bỏ cả lọc mã và lọc quy tắc (giữ cách sắp xếp). Dòng tổng của thẻ vẫn tính trên mọi vị thế của thẻ.

Cả ba lựa chọn dùng chung cho hai thẻ và được nhớ ở trình duyệt (localStorage `wyckoff.forward-test.sort`, `.symbol`, `.rule`) khi tải lại trang; không lưu ở server nên máy khác vẫn là mặc định.

## Dữ liệu và quyền riêng tư

- Bảng Postgres `ft_positions` (vị thế, tiến độ quét, tín hiệu, lệnh chốt), `ft_rules` (quy tắc của từng vị thế); migration `forward_test` trong `wyckoff/forward_test.py`. Mọi dòng có `user_key`, mọi truy vấn qua `ForwardTestStore.for_user`; test chéo hai người dùng ở `tests/test_forward_test.py`.
- Bước 4 của migration (18/11/2026) chuyển các lệnh bán do hệ thống tự ghi trước đây thành tín hiệu và mở lại vị thế; lệnh bán thủ công giữ nguyên.
- Số lượng, giá mua và kết quả là thông tin riêng: không vào payload LLM (`wyckoff/agent`), không vào tin Telegram hay email (`wyckoff/alerts.py`); có test kiểm hai module này không nhắc tới dữ liệu này.

## Không có lịch chạy

Trang tự chấm quy tắc theo giá mới nhất mỗi lần mở, không có gì phải ghi định kỳ. Từ #64, job cảnh báo sau phiên (16:25)
cũng chấm như vậy và báo một lần khi vị thế đang giữ đạt quy tắc lần đầu, nếu người dùng bật "Vị thế giả định đạt quy tắc"
trong Cài đặt thông báo (mặc định bật; [alerts.md](alerts.md#vị-thế-giả-định-64)). Tin chỉ có mã, tên quy tắc và ngày. Lịch 16:35 và nút "Cập nhật và ghi nhận" của bản đầu đã bỏ. VM đã cài unit cũ thì gỡ:

```bash
sudo systemctl disable --now wyckoff-forward-test.timer
sudo rm /etc/systemd/system/wyckoff-forward-test.service /etc/systemd/system/wyckoff-forward-test.timer
sudo systemctl daemon-reload
```

Muốn xem nhanh mọi tài khoản có vị thế nào đang đạt tiêu chí chốt (chỉ in, không ghi):

```bash
python scripts/forward_test_ready.py --no-update   # dùng giá trong cache đang có
python scripts/forward_test_ready.py               # tải giá của các mã đang theo dõi rồi in
```

Script chỉ in mã và quy tắc, không in số lượng hay giá vốn. Nhật ký `output/forward_test.log`.

## Kỷ luật bán

Khối "Kỷ luật bán" (#62) ở thẻ Đã chốt của trang này và của Nắm giữ cho biết các lệnh chốt có theo quy tắc đã đặt không. Chỉ
xét quy tắc theo giá; tính từ dữ liệu đã lưu, không thêm bảng (`discipline_of`, `discipline` trong `wyckoff/forward_test.py`).

| Nhóm | Điều kiện | Số đo |
|---|---|---|
| Chốt khi quy tắc đã đạt | Có quy tắc đạt tới ngày chốt | Số phiên chậm từ phiên quy tắc đạt tới phiên chốt; 0 hoặc 1 phiên là "đúng lúc" (`ON_TIME_LAG`). Tách quy tắc chốt lỗ, chốt lãi; so với bán ngay khi quy tắc đạt (mở cửa phiên sau) |
| Chốt trước khi quy tắc đạt | Chưa quy tắc nào đạt tới ngày chốt | So với giữ tiếp tới phiên mới nhất |
| Không có quy tắc theo giá | Vị thế không có quy tắc nào dùng được | Chỉ đếm |
| Đang giữ đã đạt quy tắc | Vị thế giả định chưa chốt mà quy tắc đã đạt | Số vị thế, số phiên lâu nhất kể từ lần đầu quy tắc đạt (chỉ trang này; Nắm giữ dùng nhãn Chốt lãi / Chốt lỗ) |

Trung bình (số phiên chậm, chênh lệch) chỉ tính khi có từ 3 lệnh (`MIN_FOR_MEAN`); ít hơn thì chỉ đếm hơn, kém. Giá chốt ở Nắm
giữ do người dùng nhập nên chênh lệch phụ thuộc vào giá đó. Chỉ mô tả các lệnh đã ghi, không phải khuyến nghị mua bán.

## Chốt ở Nắm giữ

Trang Nắm giữ (`/danh-muc`) dùng cùng cách so sánh cho lệnh bán thật của người dùng (#61): nút Chốt lãi, Chốt lỗ chốt toàn bộ
một mã, mã rời Nắm giữ (thôi cảnh báo) và vào thẻ Đã chốt. Quy tắc riêng và bộ quy tắc gắn với mã được lưu kèm lệnh chốt
(bảng `user_closed_positions`, `wyckoff/portfolio.py`); Bỏ lệnh chốt trả mã về Nắm giữ như trước khi chốt (bộ quy tắc đã xóa
thì bỏ qua). Tín hiệu quy tắc được tính một lần lúc chốt, từ ngày mua tới ngày chốt, chỉ với quy tắc theo giá.

Chốt một phần (#63): hộp thoại chốt có ô số lượng bán (mặc định toàn bộ, nút Một nửa, Toàn bộ; số nguyên từ 1 tới số đang
giữ, không bắt buộc lô 100). Bán ít hơn số đang giữ thì mã ở lại Nắm giữ với số còn lại; giá vốn bình quân, ngày mua, quy tắc,
bộ quy tắc và cảnh báo giữ nguyên. Lệnh chốt ghi số đã bán và số đang giữ trước đó (cột `quantity_before`, `partial`), so sánh
và kỷ luật bán (#62) tính theo số đã bán. Bỏ lệnh chốt một phần cộng lại số lượng vào mã đang giữ, giá vốn bình quân gia quyền
nếu giá vốn đã đổi; mã đã bán hết thì phải bỏ lệnh chốt phần còn lại trước. Lệnh chốt ghi trước #63 là bán toàn bộ. Vị thế giả
định của trang này vẫn chốt toàn bộ.

### Mua thêm

Mua thêm (#65): mục Mua thêm trong menu ⋯ cuối dòng của mã mở hộp thoại ngày mua (từ ngày mua đầu tới phiên mới nhất), số lượng, giá
mua (mặc định giá đóng cửa), có dòng xem trước số lượng và giá vốn sau lệnh. Số lượng cộng thêm, giá vốn bình quân gia quyền
(làm tròn 4 chữ số, như khi bỏ lệnh chốt một phần). **Ngày mua đầu giữ nguyên**: quy tắc nắm giữ đủ N phiên, giảm X% từ đỉnh
kể từ lúc mua, phiên khối lượng lớn từ lúc mua, khoảng trống kiệt sức, RS yếu và "đạt từ" vẫn tính từ ngày mua đầu, không đặt
lại khi mua thêm. Quy tắc, bộ quy tắc và cảnh báo của mã không đổi; lệnh chốt sau đó lưu giá vốn bình quân lúc chốt và ngày mua
đầu.

Mỗi lệnh lưu ở bảng `user_holding_buys` (bước 15 của `portfolio.py`) kèm số lượng, giá vốn trước và sau lệnh. Khối "Lệnh mua
thêm" dưới quy tắc bán của mã đang chọn liệt kê các lệnh, mới trước; lệnh mới nhất có nút Bỏ lệnh trả số lượng, giá vốn về như
trước lệnh. Chỉ bỏ được khi mã chưa đổi sau lệnh đó (chưa chốt, sửa hay mua thêm); nếu không thì 409. Chốt hết rồi Bỏ lệnh chốt
thì lệnh mua vẫn gắn với mã; xóa mã hoặc thêm lại mã như vị thế mới thì lệnh mua cũ bị xóa. Không tính vào số mã của gói; dữ
liệu riêng, không gửi LLM hay Telegram.

## Ghi chú lý do chốt

Ghi chú lý do chốt (#66): hộp thoại Chốt lãi / Chốt lỗ ở Nắm giữ và ở Giả lập mua bán có ô "Ghi chú lý do chốt (không bắt
buộc)", tối đa 500 ký tự (`NOTE_MAX_CHARS` trong `wyckoff/portfolio.py`), có xuống dòng. Server bỏ khoảng trắng hai đầu; ô trống
lưu là không có ghi chú. Mỗi lệnh chốt trong thẻ Đã chốt hiện ghi chú kèm nút Sửa ghi chú (hoặc Thêm ghi chú), sửa hay xóa mà
không phải bỏ lệnh chốt.

- Lưu ở cột `note` của `user_closed_positions` (bước 16 của `portfolio.py`) và cột `sell_note` của `ft_positions` (bước 6 của
  `forward_test.py`). Lệnh chốt có trước #66 không có ghi chú.
- Bỏ lệnh chốt thì ghi chú mất theo: ở Nắm giữ lệnh chốt bị xóa, ở Giả lập mua bán `sell_note` về rỗng.
- Dữ liệu riêng như số lượng, giá vốn: chỉ người tạo đọc và sửa được, không vào payload LLM, tin Telegram hay email (tin của #64
  chỉ đọc mã và tín hiệu). Có test ở `tests/test_trade_notes.py`.

## Xuất CSV

Nút **Xuất CSV** (#66) nằm trên hàng nút cạnh tiêu đề trang, cùng kiểu nút viền và icon với các nút khác trên hàng (màn hẹp
chỉ hiện icon). Ở Nắm giữ, nút tải theo thẻ đang xem: Đang giữ là danh mục, Đã chốt là lịch sử chốt. File chỉ chứa dữ liệu
của người đang đăng nhập; server dựng file mỗi lần tải, không lưu lại:

| Nút | File | Cột |
|---|---|---|
| Xuất CSV ở thẻ Đang giữ (Nắm giữ) | `danh-muc-<ngày>.csv` | Mã, Số lượng, Giá vốn, Ngày mua, Giá đóng cửa, Ngày giá, Giá trị vốn, Giá trị hiện tại, Lãi/lỗ (đồng và %), Giai đoạn, Pha, Cảnh báo, Lỗi dữ liệu |
| Xuất CSV ở thẻ Đã chốt (Nắm giữ) | `lich-su-chot-<ngày>.csv` | Ngày bán, Mã, Loại, Một phần, Số lượng bán, Giá vốn, Ngày mua, Giá bán, Giá trị vốn, Lợi nhuận sau chi phí (đồng và %), Quy tắc đạt đầu tiên và ngày đạt, Giữ tới hiện tại (%), Ghi chú |
| Xuất CSV (Giả lập mua bán) | `gia-lap-mua-ban-<ngày>.csv` | Mã, Trạng thái, Số lượng, Giá mua, Ngày mua, Giá trị vốn, Loại chốt, Ngày bán, Giá bán, Giá đóng cửa gần nhất và ngày giá (vị thế đang giữ), Lãi/lỗ (đồng và %), Quy tắc đạt đầu tiên và ngày đạt, Giữ tới hiện tại (%), Ghi chú |

- Định dạng cho Excel tiếng Việt: UTF-8 có BOM, phân cách `;`, số kiểu `1.725,36`, ngày `19/11/2026`. Giá tính bằng nghìn
  đồng như trên trang, tiền tính bằng đồng. Excel đặt vùng tiếng Anh sẽ đọc sai số; khi đó nhập bằng Data > From Text/CSV và chọn
  vùng Vietnamese.
- Lãi/lỗ của mã đang giữ tính theo giá đóng cửa, chưa trừ chi phí; lệnh đã chốt trừ chi phí khứ hồi `backtest.cost_pct`, như
  trên trang.
- Ô chữ bắt đầu bằng `=`, `+`, `-`, `@` (ghi chú, tên quy tắc) được thêm `'` ở đầu để Excel không chạy như công thức.
- Module `wyckoff/export_csv.py`; tên file chỉ có loại và ngày, không có mã hay số liệu.

## API

| Method | Đường dẫn | Nội dung |
|---|---|---|
| GET | `/api/forward-test` | `rows` (mỗi dòng có `exit`, `signal`, `sale`, `comparison`), `summary`, `limit`, `rule_limit`, `cost_pct`, `rule_catalog` (chỉ quy tắc theo giá), `rule_sets`, `as_of`, `notices`; lưu đệm tín hiệu và tiến độ quét |
| POST | `/api/forward-test` | Thêm `{symbol, quantity, buy_price, buy_date, rules[], rule_set_id?}`; 422 sai dữ liệu hoặc loại quy tắc chưa dùng được, 409 `forward_full` |
| DELETE | `/api/forward-test/{id}` | Xóa vị thế (404 nếu không phải của mình) |
| POST | `/api/forward-test/{id}/sell` | Chốt thủ công `{side: "profit"\|"loss", sell_date?, sell_price?, note?}`; 404 không phải của mình, 422 ngày sau hôm nay hoặc ghi chú quá 500 ký tự, 409 đã chốt |
| DELETE | `/api/forward-test/{id}/sell` | Bỏ lệnh chốt (404 nếu không có); ghi chú bỏ theo |
| PUT | `/api/forward-test/{id}/note` | Sửa ghi chú lý do chốt `{note}` (null hoặc rỗng là xóa); 404 vị thế chưa chốt hoặc không phải của mình |
| GET | `/api/forward-test/export` | CSV mọi vị thế giả định kèm ghi chú (#66) |
| PUT | `/api/portfolio/closed/{id}/note` | Sửa ghi chú của một lệnh chốt ở Nắm giữ `{note}`; 404 không có hoặc không phải của mình |
| GET | `/api/portfolio/export/holdings`, `/api/portfolio/export/closed` | CSV danh mục Nắm giữ, lịch sử chốt kèm ghi chú (#66); cần quyền danh mục như các route `/api/portfolio` khác |

## Giới hạn

- Giá lấy theo dữ liệu đã điều chỉnh của hệ thống, nên giá mua người dùng nhập nên cùng cơ sở điều chỉnh; cổ tức và quyền mua không được mô hình hóa riêng.
- Mở cửa phiên sau là giá khớp lý tưởng cho lệnh bán theo quy tắc; giá trần, sàn, thanh khoản và khối lượng khớp thật không được mô hình hóa.
- Ít lệnh chốt nên kết quả dao động mạnh; kết quả lịch sử trên số mẫu lớn xem [exit-backtest.md](exit-backtest.md).
