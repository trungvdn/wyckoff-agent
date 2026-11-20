# Vĩ mô trong nước và thế giới

Roadmap #83. Hai tab mới trong trang Thị trường: **Vĩ mô Việt Nam** và **Thế giới**, đặt cạnh tab VN-Index hiện có. Trang chỉ mô tả số liệu và diễn biến, không dự báo, không khuyến nghị mua bán.

Kế hoạch và mockup được duyệt ngày 20/11/2026. Mockup (riêng tư): [Mockup trang Vĩ mô](https://claude.ai/artifact/HLRpZUUA6L8E2mesBUWhwY). Số liệu trong mockup chỉ để minh họa.

## Vị trí

| Tab | Đường dẫn | Nội dung |
|---|---|---|
| VN-Index | `/thi-truong` | Trang thị trường hiện có (#16), không đổi |
| Vĩ mô Việt Nam | `/thi-truong/vi-mo` | Chỉ số vĩ mô trong nước |
| Thế giới | `/thi-truong/the-gioi` | Lãi suất, lợi suất, giá hàng hóa, lạm phát Mỹ |

Không thêm mục menu. Mảng này nằm trong app hiện tại để dùng chung tài khoản, phân quyền theo hạng gói và pipeline LLM. Muốn có tên miền con riêng thì sau này trỏ tên miền đó vào cùng app.

## Chỉ số

### Việt Nam

| Chỉ số | Kỳ | Nguồn dự kiến | Gộp theo năm |
|---|---|---|---|
| Lãi suất tái cấp vốn | Khi đổi | NHNN | Giá trị cuối năm |
| Lãi suất liên ngân hàng qua đêm | Ngày, hiện bình quân tháng | NHNN | Trung bình |
| Tỷ giá USD/VND (trung tâm, NHTM) | Ngày, hiện cuối tháng | NHNN; giá NHTM cần chốt nguồn | Giá trị cuối năm |
| CPI so cùng kỳ | Tháng | Cục Thống kê | Trung bình |
| GDP so cùng kỳ | Quý | Cục Thống kê | Trung bình |
| Tăng trưởng tín dụng từ đầu năm | Tháng | NHNN | Giá trị cuối năm |
| Cán cân thương mại | Tháng | Cục Thống kê | Tổng |
| PMI sản xuất | Tháng | Chưa có nguồn được phép dùng (S&P Global giữ bản quyền) | Trung bình |

Giao dịch khối ngoại để ở #11.

### Thế giới

Lấy từ FRED API, chỉ dùng chuỗi thuộc phạm vi công cộng:

| Chỉ số | Chuỗi FRED | Gộp theo năm |
|---|---|---|
| Lãi suất Fed | `DFF` | Trung bình |
| Lợi suất trái phiếu Mỹ 2 năm, 10 năm | `DGS2`, `DGS10` | Trung bình |
| CPI Mỹ | `CPIAUCSL` (tính % so cùng kỳ) | Trung bình |
| Dầu Brent | `DCOILBRENTEU` | Trung bình |
| Chỉ số USD (rộng) | `DTWEXBGS` | Giá trị cuối năm |

Chưa đưa vào: S&P 500, giá vàng LBMA, DXY. Các chuỗi này có chủ bản quyền riêng và cần xin phép trước khi dùng cho dịch vụ thu phí ở giai đoạn 3. Điều khoản FRED chỉ cho dùng miễn phí với mục đích phi thương mại, vì vậy bản quyền từng chuỗi phải được kiểm tra lại cùng #48.

## Giao diện

| Khối | Nội dung |
|---|---|
| Tóm tắt kỳ này (bước 4, chưa làm) | LLM diễn giải 3–4 câu: chỉ số nào đổi chiều, chỉ số nào cao hoặc thấp nhất 24 tháng, kỳ công bố tiếp theo. Payload tất định, `validate.py` kiểm tra mọi con số; tắt LLM thì hiện bản theo mẫu |
| Thẻ chỉ số | Giá trị, kỳ số liệu, thay đổi so với kỳ trước, đường diễn biến 24 kỳ, một dòng mô tả do code tính ("Tăng 4 tháng liên tiếp", "Cao nhất 3 tháng"), nguồn. Bấm thẻ để chọn chỉ số cho biểu đồ |
| Biểu đồ | Chỉ số đang chọn. Khoảng thời gian: 12 tháng, 3 năm, 5 năm, 10 năm hoặc Từ tháng – Đến tháng. Cách xem: **Theo tháng** (đường) hoặc **Theo năm** (cột, gộp theo `year_agg` của chỉ số; năm chưa đủ kỳ trong khoảng tô màu nhạt, giá trị hiện khi rê chuột) |
| Bốn ô số | Trong khoảng đã chọn: kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi từ đầu đến cuối khoảng. Theo năm chỉ tính năm đủ kỳ |
| Lịch công bố (chưa làm, chưa có nguồn lịch) | Các kỳ công bố sắp tới, ngày dự kiến theo lịch của cơ quan công bố |

- Thẻ và biểu đồ dùng màu trung tính, không tô xanh/đỏ theo chiều tăng giảm: CPI hay tỷ giá tăng không tự nó là tốt hay xấu.
- Số hiển thị kiểu Việt Nam qua `lib/format.ts`. Thay đổi của chỉ số tính bằng % ghi theo điểm phần trăm (`+0,35 điểm`).
- Số liệu theo quý (GDP) giữ nguyên trong ba tháng của quý khi xem theo tháng.

## Dữ liệu

- Danh mục chuỗi (`SERIES` trong `wyckoff/macro.py`): mã, tên, vùng, đơn vị, kỳ (ngày, tháng, quý), cách gộp theo năm, nguồn, độ trễ công bố ước tính. Danh mục nằm trong code, không có bảng riêng.
- Bảng `macro_observations` (migration phần `macro`): chuỗi, kỳ (ngày cuối kỳ), giá trị, **ngày công bố**, `published_est` (1 nếu ngày công bố là ước tính), nguồn, ngày lấy về. Khóa chính (chuỗi, kỳ, ngày công bố).
- **Không look-ahead:** `MacroStore.series_as_of(chuỗi, ngày)` chỉ trả các kỳ đã công bố tới hết ngày đó, mỗi kỳ lấy số công bố mới nhất. Cơ quan thống kê sửa số thì ghi thêm một dòng với ngày công bố mới, không ghi đè dòng cũ.
- **Ngày công bố:**
  - Nguồn có ghi thì lấy của nguồn (tỷ giá trung tâm: ngày áp dụng của NHNN).
  - Đồng bộ hằng ngày gặp kỳ mới: ngày lấy về, là chặn trên đúng của ngày công bố.
  - Dựng lịch sử (`--backfill`): cuối kỳ cộng độ trễ của chuỗi, đánh dấu ước tính; kỳ đã có thì giữ số đã lưu.
- Bộ tách số và hàm lấy từ nguồn ở `wyckoff/macro_sources.py`, dùng chung cho `scripts/check_macro.py` và `scripts/sync_macro.py`. Server chỉ đọc Postgres, không gọi nguồn ngoài khi có request.
- Dữ liệu vĩ mô là dữ liệu chung, không có thông tin riêng của người dùng. Danh mục không đi vào payload của trang này.

### Đồng bộ

```
python scripts/sync_macro.py --dry-run            # lấy số, in số kỳ, không ghi
python scripts/sync_macro.py                      # hằng ngày: NHNN, Cục Thống kê (bài mới nhất), FRED từ năm trước
python scripts/sync_macro.py --backfill 2015      # một lần: IMF, FRED từ 2015, mọi bài trên trang danh sách của Cục Thống kê
```

Một nguồn lỗi không chặn nguồn khác; thoát mã 1 nếu có nguồn lỗi.

**Trên VM Azure.** Khóa FRED nằm trong Key Vault (`wyckoff-fred-api-key`), vào container theo [Thêm khóa mới](deploy.md#thêm-khóa-mới): đặt khóa vào vault, `sudo systemctl restart wyckoff-secrets` rồi `docker compose -f docker-compose.azure.yml pull && up -d` (phải `up -d` vì có file secret mới). Dựng lịch sử một lần, rồi cài lịch hằng ngày lúc 16:40 ([deploy/wyckoff-macro.timer](../deploy/wyckoff-macro.timer)):

```bash
docker compose -f docker-compose.azure.yml exec -T api python scripts/sync_macro.py --backfill 2015
sudo cp deploy/wyckoff-macro.service deploy/wyckoff-macro.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-macro.timer
journalctl -u wyckoff-macro.service -n 50   # kết quả lần chạy gần nhất
```

Lần dựng lịch sử đầu tiên ngày 20/11/2026 trên máy phát triển (`--backfill 2015`, khoảng 1 phút):

| Chuỗi | Số kỳ | Kỳ mới nhất | Nguồn |
|---|---|---|---|
| Tỷ giá trung tâm USD/VND | 1 | 20/11/2026 | NHNN (chỉ có số trong ngày, lịch sử tích lũy dần) |
| USD/VND bình quân tháng | 139 | 08/2026 | IMF |
| CPI so cùng kỳ | 142 | 10/2026 | IMF, Cục Thống kê |
| Xuất khẩu, nhập khẩu | 142 mỗi chuỗi | 10/2026 | IMF tới 07/2026, Cục Thống kê từ 08/2026 |
| GDP so cùng kỳ | 2 | Quý II/2026 | Cục Thống kê (trang danh sách chỉ còn báo cáo quý I, II năm 2026) |
| Lãi suất Fed, lợi suất 2 và 10 năm, dầu Brent, chỉ số USD | 2.959–4.340 | 13–18/11/2026 | FRED, theo ngày |
| CPI Mỹ | 141 | 10/2026 | FRED |

Chạy lại ngay sau đó không ghi thêm dòng nào (mọi kỳ "không đổi").

**Còn thiếu:** tỷ giá trung tâm chỉ có số từ ngày bắt đầu đồng bộ (NHNN chỉ hiện số trong ngày), thẻ chưa có thay đổi và biểu đồ cho tới khi tích lũy đủ; xuất nhập khẩu trên máy phát triển thiếu kỳ 09/2026 (thẻ ghi so với 08/2026; chưa rõ nguyên nhân, kiểm tra lại bằng `sync_macro.py --dry-run --source nso` khi `nso.gov.vn` truy cập được); lịch sử GDP theo quý trước năm 2026 (IMF `QNEA` trả lỗi 400 khi lấy cả bộ, cần thử theo từng chỉ tiêu); lãi suất trong nước và tín dụng (mục Kiểm tra nguồn).

## Kiểm tra nguồn

Chạy ngày 20/11/2026 bằng `python scripts/check_macro.py` (chỉ đọc, `--source` chọn nguồn, `--json` ghi kết quả). 16/19 chuỗi lấy được, 3 lỗi (FRED chạy lại sau khi có khóa, cùng ngày).

| Nguồn | Chuỗi | Kết quả | Kỳ mới nhất | Ghi chú |
|---|---|---|---|---|
| NHNN `sbv.gov.vn` | Tỷ giá trung tâm USD/VND | Lấy được | 20/11/2026: 25.659 | HTML, cập nhật mỗi ngày, tách được bằng regex |
| NHNN `dttktt.sbv.gov.vn` | Lãi suất điều hành, liên ngân hàng, dư nợ tín dụng | Không kết nối được | – | Hết thời gian kết nối từ máy phát triển (curl và Python), trình duyệt của chủ hệ thống cũng không mở được. Coi như không dùng được; thay bằng IMF `MFS_IR` (lúc thử trả lỗi 400 khi lấy cả bộ, cần thử theo từng chỉ tiêu) hoặc thông cáo báo chí hằng tuần của NHNN trên `sbv.gov.vn` |
| Vietcombank XML | USD/VND mua, bán | Lấy được | Trong ngày: mua chuyển khoản 25.600, bán 25.980 | Nguồn ghi "For reference only", tối đa một lần mỗi 5 phút. Điều khoản sử dụng chưa rõ, nên dùng tỷ giá trung tâm làm chuỗi chính |
| Cục Thống kê `nso.gov.vn` | CPI so cùng kỳ | Lấy được | 10/2026: 5,09% | File Excel đính kèm bài công bố CPI tháng, sheet "Cả nước"; khớp số trong bài (5,09%). Tên miền cũ `gso.gov.vn` không còn phân giải |
| Cục Thống kê | Báo cáo kinh tế xã hội tháng | Có file Excel | 10/2026 | 20 sheet: xuất khẩu, nhập khẩu, CPI, bán lẻ, FDI, IIP. Chưa viết bộ tách số |
| Cục Thống kê | Báo cáo quý | Có file Excel | Quý III/2026 | 48 sheet, có GDP. Chưa viết bộ tách số |
| IMF SDMX API | CPI, USD/VND bình quân tháng, xuất khẩu, nhập khẩu | Lấy được | CPI 09/2026, tỷ giá 08/2026, xuất nhập khẩu 07/2026 | Chậm 2–4 tháng: dùng để dựng lịch sử nhiều năm, không dùng làm số mới nhất |
| World Bank API | GDP tăng trưởng | Lấy được | 2025: 8,02% | Chỉ có số năm |
| FRED API | Lãi suất Fed, lợi suất 2 và 10 năm, CPI Mỹ, dầu Brent, chỉ số USD | Lấy được | Lãi suất Fed 3,88%, lợi suất 2 năm 4,80%, 10 năm 5,07% (18/11/2026); CPI Mỹ 10/2026; Brent 92,94 (17/11/2026); chỉ số USD 122,65 (13/11/2026) | Khóa miễn phí `WYCKOFF_FRED_API_KEY` trong `.env`; tải CSV không khóa (`fredgraph.csv`) bị ngắt kết nối |

Kết luận cho bước 2:

- **Số mới nhất** lấy từ nguồn Việt Nam: tỷ giá trung tâm (NHNN, ngày), CPI, xuất nhập khẩu (Excel tháng của Cục Thống kê), GDP (Excel quý).
- **Lịch sử** dựng một lần từ IMF (CPI, tỷ giá, xuất nhập khẩu, theo tháng), rồi nối tiếp bằng số của Cục Thống kê.
- **Thế giới** lấy từ FRED, đủ cả sáu chuỗi.
- **Chưa có nguồn:** lãi suất điều hành, liên ngân hàng và tín dụng (`dttktt.sbv.gov.vn` không mở được; thử IMF `MFS_IR` và thông cáo của NHNN ở bước 2), PMI.
- File Excel của Cục Thống kê đổi bố cục theo từng kỳ, nên bộ tách số phải tìm theo tiêu đề hàng và cột, không theo vị trí ô, và báo lỗi khi không thấy thay vì đoán.
- Script đọc Excel cần `openpyxl`; gói này chưa có trong `requirements-prod.txt`, sẽ thêm ở bước 2.

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Kiểm tra nguồn | `scripts/check_macro.py`: lấy thử từng chuỗi, ghi kỳ mới nhất, giá trị, độ trễ. Đã chạy ngày 20/11/2026, kết quả ở mục [Kiểm tra nguồn](#kiểm-tra-nguồn) |
| 2. Dữ liệu | `wyckoff/macro.py` (danh mục chuỗi, `MacroStore`, migration), `wyckoff/macro_sources.py`, `scripts/sync_macro.py`, test không gọi mạng. Xong ngày 20/11/2026, mục [Dữ liệu](#dữ-liệu) |
| 3. API và giao diện | `wyckoff/macro_view.py`, `/api/macro`, `/api/macro/series/{key}`, tab Vĩ mô Việt Nam và Thế giới ([handoff-dashboard.md](handoff-dashboard.md#vĩ-mô-83)), khóa FRED qua Key Vault, lịch `wyckoff-macro.timer`. Xong ngày 20/11/2026 |
| 4. Diễn giải LLM | Khối Tóm tắt kỳ này, PR riêng |

Phân quyền: trang vĩ mô mở cho mọi người dùng đã đăng nhập, không phân gói (chốt ở bước 3). Lịch công bố chưa làm vì chưa có nguồn lịch của các cơ quan.
