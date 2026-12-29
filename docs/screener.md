# Lọc cổ phiếu

Trang `/loc-co-phieu` cho lọc mọi cổ phiếu trong `cache/` theo trạng thái Wyckoff, xu hướng, thanh khoản, quy mô và ngành.

Kết quả chỉ mô tả trạng thái theo điều kiện bạn đặt. Trang không xếp hạng và không khuyến nghị: bộ phát hiện range chưa vượt được kiểm định placebo ([H8](h8-investigation.md)).

## Chạy quét

Trang đọc kết quả quét đã lưu, không phân tích lại khi mở trang. Có hai cách tạo kết quả:

```bash
python scripts/scan_market.py                    # cập nhật giá rồi quét mọi cổ phiếu trong cache/
python scripts/scan_market.py --no-update        # quét trên dữ liệu đang có
python scripts/scan_market.py --symbols HPG,FPT  # chỉ vài mã
python scripts/scan_market.py --dry-run          # chỉ liệt kê mã sẽ quét, không tải giá, không ghi database
python scripts/scan_market.py --notify-only --dry-run  # không quét, in tin chuông của hai lượt quét gần nhất, không ghi tin
```

Hoặc bấm **Quét lại** trên trang. Server chạy lượt quét nền và hiện tiến độ, có nút Dừng. Trong lúc quét, bảng cũ vẫn hiện. Dừng giữa chừng thì không lưu gì.

- Danh sách mã: mọi file `*_1D.csv` trong `cache/`, trừ các chỉ số (VNINDEX, HNXINDEX, UPCOMINDEX, VNSMALLCAP).
- Cập nhật giá: tăng dần từng mã, giống `sync_cache.py`. Hết hạn mức theo phút thì chờ rồi thử lại. Mã không cập nhật được vẫn được phân tích trên dữ liệu cũ và được ghi chú. Server chạy `WYCKOFF_OFFLINE` thì không tải giá.
- VN-Index được cập nhật và phân tích một lần cho cả lượt. Đo ngày 07/11/2026: 316 mã mất 99 giây khi không tải giá, khoảng 2 phút khi có tải giá.
- Mỗi phiên lưu một lượt; quét lại cùng phiên thì thay lượt cũ. Lịch sử giữ trong Postgres (bảng `scans`, `scan_rows`; [database.md](database.md)).

## Chạy tự động

Tạo tác vụ Task Scheduler chạy 15:15 từ thứ Hai đến thứ Sáu, trước job cảnh báo 15:30 ([alerts.md](alerts.md#chạy-tự-động-trên-windows)). Chạy trong PowerShell, sửa đường dẫn `python.exe` nếu cần:

```powershell
$action = New-ScheduledTaskAction -Execute "python" -Argument '"C:\Backend Engineer\wyckoff_agent\scripts\scan_market.py"'
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 15:15
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "Wyckoff Scan" -Action $action -Trigger $trigger -Settings $settings
```

- **Chạy bù:** `-StartWhenAvailable` cho tác vụ chạy ngay khi máy bật lại nếu lỡ giờ hẹn. Chỉ chạy một lượt; các phiên đã lỡ không có lượt quét riêng.
- **Cuối tuần, ngày nghỉ:** không có phiên mới thì lượt quét ghi đè lượt của phiên gần nhất, không tạo phiên mới.
- **Nhật ký:** `output/scan.log` (hoặc `$WYCKOFF_OUT_DIR/scan.log`) ghi giờ bắt đầu, số mã đã lưu, phiên, mã lỗi và thời gian chạy. Script tự chuyển về thư mục gốc dự án và đọc `.env`.
- **Tỷ lệ giai đoạn:** lượt quét đủ mã cũng ghi lại lịch sử 250 phiên cho [Toàn cảnh Wyckoff](wyckoff-overview.md#tỷ-lệ-giai-đoạn).
- **Thử trước:** `python scripts/scan_market.py --dry-run`. Chạy tay tác vụ: `Start-ScheduledTask -TaskName "Wyckoff Scan"`. Gỡ: `Unregister-ScheduledTask -TaskName "Wyckoff Scan"`.

### Trên VM Azure

Server chạy `WYCKOFF_OFFLINE`, không có khóa nguồn dữ liệu, nên chỉ quét trên giá do máy cá nhân đẩy lên lúc 15:45 ([deploy.md](deploy.md#đồng-bộ-hằng-ngày)). Lượt quét trên máy cá nhân ghi vào Postgres của máy đó, không phải database của VM. Systemd timer [deploy/wyckoff-scan.timer](../deploy/wyckoff-scan.timer) chạy 16:15 giờ Việt Nam từ thứ Hai đến thứ Sáu:

```bash
docker compose -f docker-compose.azure.yml exec -T api python scripts/scan_market.py --no-update
```

Lệnh chạy trong container `api` đang chạy: dùng chung secrets, `WYCKOFF_AUTH_USER` và `mem_limit` 512 MB (quét 318 mã đỉnh khoảng 100 MB), không bật thêm container trên VM 1 GiB. Kết quả ghi thẳng vào Postgres, trang Lọc cổ phiếu thấy ngay.

Cài một lần trên VM (cần image có `scripts/scan_market.py`; `dc` là alias trong [release.md](release.md)):

```bash
cd /opt/wyckoff-agent && git pull && dc pull && dc up -d
dc exec -T api python scripts/scan_market.py --dry-run     # danh sách mã, không ghi database
dc exec -T api python scripts/scan_market.py --no-update   # chạy thật một lượt, in phiên mới nhất
sudo cp deploy/wyckoff-scan.service deploy/wyckoff-scan.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-scan.timer
systemctl list-timers wyckoff-scan.timer                   # lần chạy kế tiếp
```

- **Nhật ký:** `journalctl -u wyckoff-scan` (từng mã và dòng tóm tắt), và `/data/output/scan.log` trong container (volume `llm_output`): `dc exec api tail /data/output/scan.log`.
- **Chạy tay:** `sudo systemctl start wyckoff-scan`. **Gỡ:** `sudo systemctl disable --now wyckoff-scan.timer`.
- **Chạy bù:** `Persistent=true`, VM tắt lúc 16:15 thì quét một lượt khi bật lại. Đồng bộ giá chưa tới thì lượt quét chỉ ghi lại phiên cũ, không hỏng dữ liệu; quét tay sau khi đồng bộ xong.

## Điều kiện lọc

Bộ lọc là danh sách điều kiện có thứ tự, kết hợp bằng "và". Mỗi điều kiện lọc tiếp phần còn lại của điều kiện trước, nên trang ghi được số mã còn lại và số mã bị loại sau từng bước. Đổi thứ tự không đổi kết quả cuối.

Có bốn loại điều kiện:

- **Khoảng số:** từ, đến, hoặc cả hai. Mã không có số đó thì bị loại; trang ghi rõ bao nhiêu mã.
- **Nhóm:** chọn một hay nhiều giá trị. Chưa chọn gì thì chưa loại mã nào.
- **Sự kiện:** một hay nhiều loại sự kiện trong N phiên gần nhất (1 tới 60), có thể chỉ lấy sự kiện đã xác nhận. Không chọn loại nào nghĩa là sự kiện bất kỳ.
- **Cờ:** bật là áp dụng.

| Nhóm | Điều kiện | Cách tính |
|---|---|---|
| Cấu trúc Wyckoff | Giai đoạn | Đọc từ tên giai đoạn trên trang cổ phiếu. "Initial Accumulation" tính là Accumulation. Tên có "hoặc" (nhiều khả năng) và "Chưa có xu hướng rõ" xếp vào Chưa rõ |
| | Trạng thái giai đoạn | Đã xác nhận, đang hình thành, tiềm năng, theo đuôi tên giai đoạn |
| | Pha | Pha A–E hoặc Vô hiệu của lớp đánh giá lại |
| | Độ tin cậy | Thấp, Trung bình, Cao. Mã không chấm tin cậy không khớp mức nào |
| | Số phiên từ khi vào pha | Đếm từ ngày bắt đầu pha hiện tại |
| | Còn cách mức xác nhận | % từ giá tới mức xác nhận gần nhất ở trên giá |
| | Còn cách mức vô hiệu | % mức vô hiệu cao nhất nằm dưới giá. Âm khi giá đã thủng mức đó |
| | Vị trí trong vùng giá | 0% là ngay hỗ trợ, 100% là ngay kháng cự |
| Sự kiện | Sự kiện Wyckoff | Sự kiện trong danh sách của mã (bỏ sự kiện đã bị bác bỏ), tính theo ngày xảy ra |
| Mẫu hình LTSR (nghiên cứu) | Trạng thái, Điểm chất lượng, Số phiên từ mốc gần nhất | [Mẫu hình LTSR](ltsr.md#lọc-cổ-phiếu) của Paper2Pro, khung ngày. Không phải mẫu hình Wyckoff kinh điển, điểm không phải xác suất; bộ cột "Mẫu hình" có ngày Test, ngày bán mạnh, KL so Test, Hồi phục, Xác nhận |
| So với VN-Index | 20 phiên, 60 phiên | Thay đổi của tỷ số giá cổ phiếu / VN-Index, cùng định nghĩa với trang cổ phiếu |
| Giá và xu hướng | Trong phiên, 20 phiên, 60 phiên | % thay đổi giá đóng cửa |
| | So với SMA50, SMA200 | % giá so với đường trung bình; số phiên theo cấu hình đang chạy |
| | Cách đỉnh 52 tuần | % giá so với đỉnh 250 phiên |
| Thanh khoản | GTGD trung bình 20 phiên | Trung bình 20 phiên của giá đóng cửa × khối lượng, tỷ đồng |
| | Khối lượng so với ngày thường | Khối lượng phiên cuối chia trung bình 20 phiên |
| | GTGD trên vốn hóa | GTGD trung bình 20 phiên chia vốn hóa, % |
| Quy mô và phân loại | Sàn, Ngành | Sàn ở `config/symbols.csv`, ngành ở `config/sectors.yaml` (như trang Thị trường) |
| | Vốn hóa | Cổ phiếu lưu hành (`cache/fundamentals.csv`) × giá đóng cửa của lượt quét, tỷ đồng. Ngày 25/12/2026 có số cho 316 trên 407 mã |
| | Giá | Giá đóng cửa, nghìn đồng |
| Của bạn | Chỉ mã đang theo dõi | Danh sách Theo dõi của tài khoản. Chưa tải được danh sách thì điều kiện chưa áp dụng và trang ghi rõ |
| | Bỏ mã đang giữ | Danh mục Nắm giữ của tài khoản lúc mở trang |

Chưa lọc được theo P/E, ROE: số liệu báo cáo tài chính chưa phủ đủ các mã đã quét.

### Bộ lọc có sẵn

Sáu bộ để bắt đầu nhanh (`PRESETS` trong `web/lib/screener.ts`), đều kèm GTGD từ 5 tỷ: Tích lũy còn cách mức xác nhận dưới 5%; có Spring trong 5 phiên; mạnh hơn VN-Index và trên SMA50, SMA200; thấp hơn đỉnh 52 tuần dưới 10%; khối lượng từ 2 lần ngày thường; phân phối hoặc tái phân phối. Tên bộ chỉ nói điều kiện, không gợi ý mua bán. Thêm bộ mới cũng phải theo cách này.

### Bộ lọc đã lưu và link

- Bộ lọc lưu dạng `{"v": 2, "conds": [...]}`. Bộ lưu trước 25/12/2026 (mỗi nhóm một trường, điều kiện số một phía) được đổi lúc đọc bằng `normalizeFilters` và cho đúng danh sách mã như trước; database chỉ đổi khi người dùng bấm Cập nhật.
- Link chia sẻ có dạng `/loc-co-phieu?dk=value20:5..;stage_group:Markup;event:Spring@5!`. Dấu `!` là chỉ sự kiện đã xác nhận. Link chỉ chứa điều kiện, không có danh sách theo dõi hay mã đang giữ của người gửi. Phần không hợp lệ bị bỏ qua.

### Sàn HNX trong bộ lọc cũ

Từ 28/12/2026 cổ phiếu HNX giao dịch ở HOSE nên không còn mã nào thuộc sàn HNX. Hộp chọn sàn chỉ còn HOSE, UPCOM (`retired`
trong `FIELDS.exchange` của `web/lib/screener.ts`). Bộ lọc đã lưu và link cũ có HNX vẫn đọc được và giữ nguyên điều kiện: thẻ
điều kiện ghi lý do kèm nút Đổi sang HOSE (hoặc Bỏ HNX khi đã chọn cả HOSE), danh sách trống cũng ghi lý do thay vì gợi ý nới
khoảng. Hệ thống không tự đổi bộ lọc của người dùng. `wyckoff/scan_filter.py` vẫn nhận giá trị HNX để khớp với giao diện.

## Lịch sử bộ lọc

Trang chạy bộ lọc đang mở trên tối đa 30 phiên quét gần nhất để trả lời ba câu: mỗi phiên có bao nhiêu mã khớp, mã nào mới khớp, mã nào không còn khớp so với phiên quét liền trước.

- **Số liệu của từng phiên:** `/api/scan/history` trả các trường mà điều kiện lọc cần, lấy từ lượt quét đã lưu của phiên đó. Vốn hóa và GTGD trên vốn hóa dùng số cổ phiếu lưu hành hiện nay nhân giá của phiên đó.
- **Danh sách riêng:** điều kiện Chỉ mã đang theo dõi, Bỏ mã đang giữ dùng danh sách hiện tại của tài khoản cho mọi phiên.
- **Hai bộ quy tắc:** lượt quét ghi `engine_id` của bộ quy tắc Wyckoff. Bộ lọc có điều kiện Wyckoff hoặc sự kiện mà hai phiên quét bằng hai bộ quy tắc khác nhau thì trang không so mã mới khớp, và cột của phiên cũ vẽ nét đứt. Điều kiện giá, thanh khoản, quy mô vẫn so được. Lượt quét trước 23/12/2026 không có `engine_id` nên tính là bộ quy tắc cũ.
- **Phiên không quét:** không có cột. "Phiên trước" là phiên quét liền trước, không nhất thiết là phiên giao dịch liền trước.
- **Phiên cũ có ít mã hơn:** trước 30/11/2026 mỗi lượt chỉ quét khoảng 316 mã, nên số mã khớp thấp hơn một phần vì vậy.
- **Xem phiên cũ:** bấm một cột thì danh sách, phễu, bộ lọc có sẵn, bản đồ và biểu đồ đều chuyển sang phiên đó. Biểu đồ nến cắt tới phiên đó, không thấy giá về sau.

Server đệm phản hồi trong RAM và chỉ dựng lại khi có lượt quét mới hoặc file tên, ngành, số cổ phiếu đổi. Đo ngày 24/12/2026 với 26 phiên: 1,19 MB (nén 0,43 MB), 0,31 giây lần đầu, 8 ms các lần sau. Trình duyệt tải phần này sau khi danh sách đã hiện.

## Báo ở chuông

Bộ lọc đã lưu bật được mục **Báo ở chuông khi có mã mới khớp**. Lưu xong lượt quét, `scripts/scan_market.py` so lượt đó với phiên quét liền trước và ghi một tin ở [chuông](notifications.md#quy-tắc-và-rủi-ro) cho mỗi bộ lọc có mã mới khớp.

- **Khi nào có tin:** có ít nhất một mã mới khớp. Chỉ có mã rời danh sách thì không báo. Mỗi bộ lọc tối đa một tin mỗi phiên; quét lại cùng phiên không báo thêm.
- **Từ phiên nào:** từ phiên sau phiên đang hiện lúc bật hoặc lúc sửa điều kiện, vì danh sách của phiên đó đã ở trên trang.
- **Cách so:** giống [Lịch sử bộ lọc](#lịch-sử-bộ-lọc). Mã phải có ở cả hai lượt quét. Bộ lọc có điều kiện Wyckoff hoặc sự kiện mà hai phiên dùng hai bộ quy tắc thì bỏ qua phiên đó.
- **Nội dung tin:** tên bộ lọc, các mã mới khớp (8 mã đầu trong câu, tối đa 60 mã trong chi tiết), số mã không còn khớp, số mã đang khớp. Tin không ghi mã nào đang nắm giữ. Tin chỉ ở chuông, không gửi Telegram hay email.
- **Không báo:** lượt quét bấm từ trang (Quét lại), lượt quét vài mã (`--symbols`), tài khoản bị khóa, gói không mở Lọc cổ phiếu. Gói mở lại thì công tắc còn nguyên.
- **Lỗi:** một tài khoản lỗi không làm dừng các tài khoản khác. Lượt quét đã lưu vẫn giữ, script ghi nhật ký và trả mã 1.
- **Chạy thử:** `--notify-only --dry-run` in tin kèm số thứ tự tài khoản, không in tên đăng nhập. Script đọc tài khoản như server nên vẫn cập nhật mật khẩu admin theo `.env` và xóa phiên đăng nhập đã hết hạn.

Công tắc nằm ở bảng `user_filter_alerts` (`filter_id`, `user_key`, `since`), xóa bộ lọc thì công tắc xóa theo. Vì job chạy ngoài trình duyệt, điều kiện lọc có bản Python ở `wyckoff/scan_filter.py`. Bản này phải cho đúng kết quả như `web/lib/screener.ts`: sửa điều kiện lọc thì sửa cả hai và thêm ca vào `web/lib/fixtures/screener-filters.json`, file mà test hai bên cùng đọc.

## Xuất CSV

Nút Xuất CSV tải mọi mã đang khớp (cả các trang sau) theo thứ tự đang xếp thành `loc-co-phieu-<phiên>.csv`. File tạo ngay trong trình duyệt, theo định dạng cho Excel tiếng Việt của [CSV danh mục](forward-test.md#xuất-csv): UTF-8 có BOM, phân cách `;`, số kiểu `1.725,36`, ô chữ bắt đầu như công thức thì thêm dấu nháy đơn.

Các cột cố định, không theo bộ cột đang xem: mã, tên, sàn, ngành, ngày giá, giá, mức đổi trong phiên, 20 và 60 phiên, giai đoạn, trạng thái, pha, RS 20 và 60 phiên, so với SMA50 và SMA200, cách đỉnh 52 tuần, GTGD, khối lượng so với trung bình, vốn hóa. File không có mã đang giữ hay danh sách theo dõi.

## Giao diện

| Thành phần | Hành vi |
|---|---|
| Bộ lọc đã lưu | Chọn để nạp điều kiện. Mở trang thì tự chọn bộ lọc đầu tiên theo tên, chưa lưu bộ nào thì mở bộ có sẵn "Mạnh hơn VN-Index"; `?bo-loc=<id>` (link từ trang Hôm nay) mở sẵn bộ lọc đó, `?dk=` mở theo link chia sẻ. Đã sửa thì có nhãn Đã sửa, chưa lưu và nút Khôi phục. Nút chuông bật, tắt [báo khi có mã mới khớp](#báo-ở-chuông). Nút thùng rác xóa bộ lọc, có bước xác nhận |
| Phễu điều kiện | Mỗi điều kiện một thẻ. Khoảng số có biểu đồ phân bố của các mã đang đi vào bước đó: kéo hai đầu, dùng phím mũi tên (giữ Shift để đi nhanh, Home, End), hoặc gõ ở ô Từ, Đến. Lựa chọn trong nhóm ghi sẵn số mã. Thu gọn được, nhớ trên máy |
| Thêm điều kiện | Hộp chọn theo nhóm hoặc tìm theo tên, không cần dấu. Điều kiện chỉ có số ở một phần các mã thì ghi số mã có dữ liệu |
| Hoàn tác | 30 bước, nút Hoàn tác hoặc Ctrl+Z, gồm cả lúc đổi sang bộ lọc khác. Một lần kéo là một bước |
| Lưu bộ lọc | Đặt tên (tối đa 60 ký tự, không trùng), chọn có báo ở chuông hay không (bật sẵn khi lưu mới). Đang chọn một bộ lọc thì có hai nút: Cập nhật (ghi đè) và Lưu mới |
| Kết quả | Bốn bộ cột: Tổng quan, Wyckoff, Xu hướng, Thanh khoản (nhớ trên máy). Mặc định xếp theo GTGD giảm dần, cách xếp ghi ở thanh cách xem; bấm tiêu đề cột để đổi. Từ 5 mã trở xuống thì gợi ý bỏ điều kiện nào để có thêm bao nhiêu mã |
| Lịch sử bộ lọc | Mỗi cột là số mã khớp ở một phiên quét, bấm để xem danh sách phiên đó, phím ← → để qua phiên khác. Bên cạnh là mã Mới khớp và Không còn khớp; mã mới có nhãn "mới" trong bảng. Khung hẹp hiện các phiên gần nhất, hai nút ở hai đầu và phím Home, End tới các phiên còn lại ([cách tính](#lịch-sử-bộ-lọc)) |
| Cách xem | Bảng, Bản đồ, Biểu đồ; nhớ trên máy. Bên phải là nút [Xuất CSV](#xuất-csv) |
| Xem nhanh | Bấm một dòng, một chấm hoặc một ô để mở; Ctrl+bấm vẫn mở trang của mã. Có nến 90 phiên kèm sự kiện, mức xác nhận, mức vô hiệu; từng điều kiện của bộ lọc đạt hay không; link sang Phương pháp Wyckoff, Cơ bản, Thử nắm giữ, Đặt lệnh. Phím ↑ ↓ qua mã khác, Esc đóng. Từ 1081px là ngăn bên phải, hẹp hơn là hộp thoại. Không có vùng mua hay mức cắt lỗ |
| Bản đồ | Mỗi chấm là một mã theo hai điều kiện số chọn ở hai trục. Mã khớp có màu giai đoạn, cỡ theo GTGD; mã không khớp là chấm mờ. Kéo chuột để khoanh vùng rồi lọc theo vùng đó, hoàn tác được. Trên cảm ứng, vuốt là cuộn trang nên chỉ chạm để chọn mã. Mã vượt thang của trục nằm ở mép |
| Biểu đồ | Lưới nến 70 phiên gần nhất của các mã trong trang kết quả |
| Dữ liệu cũ | Mã có phiên cuối cũ hơn phiên quét ghi "đến dd/mm" cạnh mã, đầu trang ghi tổng số mã như vậy |
| Màn hình hẹp hơn 1081px | Phễu mở dạng hộp thoại (toàn màn hình trên điện thoại), nút "Xem N mã" ở đáy; điều kiện đang dùng thành một hàng vuốt ngang. Điện thoại: danh sách mỗi mã hai dòng, chọn cách xếp bằng ô chọn |

## API

| Method | Path | Trả về |
|---|---|---|
| GET | `/api/scan?as_of=` | Lượt quét (mặc định mới nhất): `rows` có cờ `held` và phần mô tả (dưới), `sectors`, `failed`, `sessions`, `held`, `job`, `notices` |
| POST | `/api/scan` | `{confirm: true}`: bắt đầu quét nền; 409 nếu đang có lượt chạy |
| GET | `/api/scan/history` | Tối đa 30 phiên quét gần nhất, dạng cột: các trường mà bộ lọc cần, `rules` là `engine_id` của từng phiên |
| GET | `/api/scan/candles?symbols=HPG,FPT&as_of=` | 90 nến ngày tới hết phiên `as_of` của tối đa 100 mã, dạng cột `t`, `o`, `h`, `l`, `c`, `v` |
| GET | `/api/scan/status` | Tiến độ: `running`, `done`, `total`, `current`, `waiting`, `eta_s`, `failed`, `stopped`, `error` |
| POST | `/api/scan/stop` | Dừng lượt đang chạy; 409 nếu không có |
| GET, POST | `/api/filters` | Danh sách bộ lọc, có `notify`; thêm `{name, filters, notify}` (409 nếu trùng tên; thiếu `notify` thì tắt) |
| PUT, DELETE | `/api/filters/{id}` | Sửa (thiếu `notify` thì giữ nguyên công tắc) hoặc xóa |
| PUT | `/api/filters/{id}/notify` | `{notify}`: bật, tắt báo ở chuông |

`rows` được ghép thêm lúc trả API (`wyckoff/scan_listing.py`), không lưu trong lượt quét và không cần quét lại: `name`, `exchange`, `sector`, `cap` (tỷ đồng), `turnover_pct`, `low52`, `high52`, `spark` (đóng cửa 60 phiên quy về mức 0–100). Giá chỉ đọc tới phiên của dòng đó, nên xem lại lượt quét cũ không thấy giá về sau. Phần này nằm ngoài `scanner.py` vì sửa file đó làm đổi `engine_id` và hai lượt quét không so được với nhau.

Mã nguồn: `wyckoff/scanner.py` (dòng quét, lưu trữ, job), `scan_runner` trong `wyckoff/web/store.py`, `wyckoff/scan_history.py` (lịch sử lượt quét, nến), `wyckoff/filter_alerts.py`, `wyckoff/scan_filter.py` (báo ở chuông), `web/lib/screener.ts` (danh mục điều kiện, phễu, link, sắp xếp), `web/lib/screenerHistory.ts` (đếm từng phiên, mã mới khớp, đặt nhãn bản đồ), `web/lib/screenerText.ts` (chữ hiển thị), `web/lib/csv.ts`, `web/components/screener/`. Test: `tests/test_scanner.py`, `tests/test_scan_listing.py`, `tests/test_scan_history.py`, `tests/test_filter_alerts.py`, `tests/test_scan_filter.py`, `web/lib/screener*.test.mjs`, `web/lib/csv.test.mjs`, `tests_ui/test_screener_ui.py`.

## Chưa làm

- Kiểm thử bộ lọc: kết quả lịch sử của mỗi bộ lọc so với nền (#15).
- Lịch quét trên VPS (cần server tự có dữ liệu giá).
