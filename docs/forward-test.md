# Kiểm tra quy tắc bán trên thực tế

Roadmap #60. Trang `/danh-muc/kiem-tra-quy-tac-ban` là phiên bản theo dõi thực tế (forward test) của câu hỏi mà [exit-backtest.md](exit-backtest.md) (#14) trả lời trên dữ liệu lịch sử: bán theo quy tắc hơn hay kém giữ tiếp. Người dùng tự nhập vị thế giả định và quy tắc; hệ thống ghi lệnh bán giả định khi quy tắc đạt rồi theo dõi giá sau đó.

Chỉ là mô tả kết quả, không phải khuyến nghị mua bán, và không phải lệnh thật. Mọi quyết định bán thuộc về người dùng.

## Ai dùng được

Mọi tài khoản đã đăng nhập, kể cả bản miễn phí: không có tính năng `forward_test` trong `tiers` của `config/plans.yaml` và không đường dẫn nào trả 403 `plan_required`. Giới hạn chung `MAX_POSITIONS = 50` vị thế mỗi người, không đổi theo gói (đủ thì thêm trả 409 `forward_full`). Hết hạn gói không ảnh hưởng.

## Vị trí trên giao diện

Mục con thứ tư của Danh mục, tên **Kiểm tra quy tắc bán**: có trong hàng tab của `/danh-muc` và trong menu trái (từ 1280px), cạnh Nắm giữ, Theo dõi, Bộ quy tắc. Tách khỏi danh mục thật và danh sách theo dõi (#43): không đồng bộ DNSE, không ảnh hưởng cảnh báo của Nắm giữ.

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
- Mỗi quy tắc là một điều kiện bán độc lập, chốt lãi hay chốt lỗ như nhau: quy tắc đầu tiên đạt là bán. Không xét "đạt là đủ" như trang Nắm giữ.

## Cách ghi nhận lệnh bán

Cùng quy ước `wyckoff/backtest/exits.py`:

1. Mỗi phiên từ ngày mua (phiên đầu tiên có ngày ≥ ngày mua), chấm quy tắc bằng `portfolio.evaluate_rule` với dữ liệu tới phiên đó (không nhìn trước), giá vốn là giá mua người dùng nhập.
2. Quy tắc đạt theo đóng cửa phiên `j` thì ghi lệnh bán giả định ở **giá mở cửa phiên `j + 1`**. Phiên `j + 1` chưa có thì vị thế ở trạng thái "quy tắc đã đạt, chờ phiên sau".
3. Lợi suất trừ chi phí khứ hồi `backtest.cost_pct` (mặc định 0,3%) ở cả hai nhánh (bán và giữ tiếp). Vị thế chưa bán hiển thị lãi lỗ theo giá đóng cửa, chưa trừ chi phí.
4. Đã ghi lệnh bán thì không đổi; quét lại chỉ từ phiên chưa quét (`checked_through`).

## Bán thủ công (chốt lãi, chốt lỗ)

Vị thế đang giữ (kể cả "quy tắc đã đạt, chờ phiên sau") có nút **Chốt lãi** và **Chốt lỗ**: người dùng tự ghi lệnh bán giả định, không chờ quy tắc.

- Ngày bán mặc định là phiên mới nhất; ngày nghỉ lấy phiên kế tiếp có dữ liệu. Không được trước ngày mua hay sau hôm nay.
- Giá bán mặc định là giá đóng cửa của ngày bán; nhập giá khác được (nghìn đồng).
- Quy tắc đã bán vị thế trước đó (chưa bấm "Cập nhật và ghi nhận") thì từ chối, báo ngày quy tắc bán để ghi lệnh đó trước.
- Lệnh lưu với `sell_manual = 1`, `sell_rule = "Bán thủ công"`, `sell_side` là `profit` hoặc `loss`; vẫn trừ chi phí khứ hồi và so với giữ tiếp như lệnh theo quy tắc. Tổng hợp đầu trang đếm riêng số lệnh thủ công.
- "Bỏ lệnh bán thủ công" xóa lệnh đó để vị thế được theo dõi tiếp; lệnh do quy tắc ghi thì không bỏ được.

Danh sách chia ba thẻ kèm số lượng: **Đang giữ** (gồm chờ phiên sau, chưa có dữ liệu, lỗi), **Bán theo quy tắc**, **Chốt thủ công**. Mở trang thì ở thẻ Đang giữ. Mỗi thẻ ghi lãi lỗ cạnh tên thẻ và một dòng tổng (`summary.groups`): giá vốn, lãi lỗ (thẻ Đang giữ là tạm tính theo giá đóng cửa, chưa trừ chi phí; hai thẻ đã bán là sau chi phí khứ hồi), và với hai thẻ đã bán thì hơn hay kém giữ tiếp tới nay bao nhiêu (`vs_hold`). Vị thế lỗi dữ liệu được đếm nhưng không cộng vào tiền. Thẻ có từ hai vị thế thì có ô **Sắp xếp**: mới thêm trước (mặc định), lợi nhuận cao hoặc thấp nhất theo đồng hoặc theo %; vị thế lỗi dữ liệu luôn ở cuối. Cách sắp áp dụng chung cho cả ba thẻ và được nhớ ở trình duyệt (localStorage `wyckoff.forward-test.sort`) khi tải lại trang; không lưu ở server nên máy khác vẫn là mặc định. Cạnh đó là ô **Mã** lọc theo mã cổ phiếu (chứa chuỗi đã gõ, không phân biệt hoa thường), dùng chung cho ba thẻ, cũng nhớ ở trình duyệt (`wyckoff.forward-test.symbol`), xóa ô thì bỏ lọc; ô **Quy tắc** lọc theo quy tắc bán (thẻ Bán theo quy tắc: quy tắc đã bán vị thế, ghi là "Bán bởi"; hai thẻ còn lại: vị thế có gắn quy tắc đó), danh sách lấy từ các vị thế của thẻ, cũng nhớ ở trình duyệt (`wyckoff.forward-test.rule`) và bỏ qua ở thẻ không có quy tắc đó; khi đang lọc có nút **Xóa bộ lọc** bỏ cả lọc mã và lọc quy tắc (giữ cách sắp xếp); dòng tổng của thẻ vẫn tính trên mọi vị thế của thẻ.

## So với giữ tiếp

Với vị thế đã bán, tại 5, 20, 60 phiên sau ngày bán và tại phiên mới nhất:

- `hold_ret_pct`: lợi suất nếu giữ tới mốc đó (đóng cửa), đã trừ chi phí khứ hồi.
- `diff_pct` = lợi suất bán theo quy tắc − `hold_ret_pct`, điểm %. Dương: bán có lợi hơn; âm: giữ tiếp có lợi hơn. `diff_value` là số tiền (đồng) theo số lượng. Mỗi mốc trên trang hiện cả hai dòng: "Nếu giữ tiếp" (`hold_ret_pct`) và "Chênh lệch" (`diff_pct`, `diff_value`).
- Mốc chưa đủ phiên hiển thị "Chưa đủ phiên".

## Hiệu suất đầu tư

Đầu trang tổng hợp mọi vị thế: tổng giá vốn, giá trị hiện tại (đang giữ theo giá đóng cửa gần nhất, đã bán theo giá bán sau chi phí), lợi nhuận và %, lợi nhuận nếu giữ tiếp các mã đã bán, và bán theo quy tắc hơn hay kém bao nhiêu. Bảng mốc cho số lệnh bán hơn, kém và chênh lệch trung bình. Số lệnh ít thì chỉ để tham khảo, không có khoảng tin cậy.

## Dữ liệu và quyền riêng tư

- Bảng Postgres `ft_positions` (vị thế, tiến độ quét, lệnh bán), `ft_rules` (quy tắc của từng vị thế); migration `forward_test` trong `wyckoff/forward_test.py`. Mọi dòng có `user_key`, mọi truy vấn qua `ForwardTestStore.for_user`; test chéo hai người dùng ở `tests/test_forward_test.py`.
- Số lượng, giá mua và kết quả là thông tin riêng: không vào payload LLM (`wyckoff/agent`), không vào tin Telegram hay email (`wyckoff/alerts.py`); có test kiểm hai module này không nhắc tới dữ liệu này.

## Cập nhật sau phiên

- Mở trang chỉ tính, không ghi. Nút **Cập nhật và ghi nhận** (hỏi xác nhận, gửi `{confirm: true}`) ghi các lệnh bán mới.
- Tự động: `scripts/update_forward_test.py` quét vị thế chưa bán của mọi tài khoản.

```bash
python scripts/update_forward_test.py --dry-run     # chỉ in lệnh bán sẽ ghi, không lưu
python scripts/update_forward_test.py --no-update   # không tải giá, dùng cache đang có
python scripts/update_forward_test.py               # tải giá của các mã đang theo dõi rồi ghi
```

Script chỉ in mã, quy tắc và ngày, không in số lượng hay giá vốn. Nhật ký `output/forward_test.log`.

**Trên máy cá nhân:** đặt lịch 16:35 sau `scan_market.py` (Task Scheduler, như `scan_market.py`).

**Trên VM Azure:** unit `deploy/wyckoff-forward-test.service` và `.timer` (16:35 giờ Việt Nam, thứ Hai đến thứ Sáu), chạy `--no-update` trên giá do máy cá nhân đẩy lên:

```bash
sudo cp deploy/wyckoff-forward-test.service deploy/wyckoff-forward-test.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-forward-test.timer
```

## API

| Method | Đường dẫn | Nội dung |
|---|---|---|
| GET | `/api/forward-test` | `rows`, `summary`, `limit`, `rule_limit`, `cost_pct`, `rule_catalog` (chỉ quy tắc theo giá), `rule_sets`, `as_of`, `notices` |
| POST | `/api/forward-test` | Thêm `{symbol, quantity, buy_price, buy_date, rules[], rule_set_id?}`; 422 sai dữ liệu hoặc loại quy tắc chưa dùng được, 409 `forward_full` |
| DELETE | `/api/forward-test/{id}` | Xóa vị thế (404 nếu không phải của mình) |
| POST | `/api/forward-test/{id}/sell` | Bán thủ công `{side: "profit"\|"loss", sell_date?, sell_price?}`; 404 không phải của mình, 422 ngày sau hôm nay, 409 đã bán hoặc quy tắc đã bán trước |
| DELETE | `/api/forward-test/{id}/sell` | Bỏ lệnh bán thủ công (404 nếu không có) |
| POST | `/api/forward-test/refresh` | `{confirm: true}`: ghi lệnh bán mới, trả `{recorded}` |

## Giới hạn

- Giá lấy theo dữ liệu đã điều chỉnh của hệ thống, nên giá mua người dùng nhập nên cùng cơ sở điều chỉnh; cổ tức và quyền mua không được mô hình hóa riêng.
- Mở cửa phiên sau là giá khớp lý tưởng; giá trần, sàn, thanh khoản và khối lượng khớp thật không được mô hình hóa.
- Ít lệnh bán nên kết quả dao động mạnh; kết quả lịch sử trên số mẫu lớn xem [exit-backtest.md](exit-backtest.md).
