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
| Lãi suất tái cấp vốn, tái chiết khấu | Khi đổi | NHNN | Giá trị cuối năm |
| Lãi suất liên ngân hàng qua đêm, 1 tuần, 1 tháng | Ngày, hiện bình quân tháng | NHNN | Trung bình |
| Tỷ giá trung tâm USD/VND | Ngày, hiện cuối tháng | NHNN; lịch sử cuối tháng từ IMF ([tỷ giá trung tâm](#tỷ-giá-trung-tâm)). Tỷ giá ngân hàng thương mại bỏ khỏi kế hoạch ngày 22/11/2026 (#84): nguồn duy nhất là Vietcombank, ghi "For reference only", điều khoản chưa rõ | Giá trị cuối năm |
| CPI so cùng kỳ | Tháng | Cục Thống kê | Trung bình |
| GDP so cùng kỳ, kèm quy mô tỷ USD theo năm | Quý | Cục Thống kê ([GDP theo quý](#gdp-theo-quý)); tỷ USD từ World Bank ([Quy mô GDP](#quy-mô-gdp-tỷ-usd)) | Số cả năm của Cục Thống kê, trước 2016 của World Bank ([GDP theo năm](#gdp-theo-năm)); năm chưa có thì trung bình các quý |
| Tăng trưởng tín dụng từ đầu năm | Tháng | NHNN | Giá trị cuối năm |
| Cán cân thương mại | Tháng | Cục Thống kê | Tổng |
| PMI sản xuất | Tháng | S&P Global, nhập tay ([PMI](#pmi)); chưa có văn bản đồng ý | Trung bình |

Giao dịch khối ngoại để ở #11.

### Thế giới

Lấy từ FRED API, chỉ dùng chuỗi thuộc phạm vi công cộng:

| Chỉ số | Chuỗi FRED | Gộp theo năm |
|---|---|---|
| Lãi suất Fed | `DFF` | Trung bình |
| Lợi suất trái phiếu Mỹ 2 năm, 10 năm | `DGS2`, `DGS10` | Trung bình |
| CPI Mỹ | `CPIAUCSL` (tính % so cùng kỳ) | Trung bình |
| Dầu Brent, dầu WTI | `DCOILBRENTEU`, `DCOILWTICO` | Trung bình |
| Chỉ số USD (rộng) | `DTWEXBGS` | Giá trị cuối năm |
| EUR/USD, USD/CNY, USD/JPY | `DEXUSEU`, `DEXCHUS`, `DEXJPUS` | Trung bình |
| Lợi suất tín phiếu Mỹ 3 tháng | `DGS3MO` | Trung bình |
| Thất nghiệp Mỹ | `UNRATE` (tháng) | Trung bình |
| VIX | `VIXCLS` (bản quyền CBOE, xem dưới bảng) | Trung bình |

Chưa đưa vào: S&P 500, giá vàng LBMA, DXY. Các chuỗi này có chủ bản quyền riêng và cần xin phép trước khi dùng cho dịch vụ thu phí ở giai đoạn 3. Điều khoản FRED chỉ cho dùng miễn phí với mục đích phi thương mại, vì vậy bản quyền từng chuỗi phải được kiểm tra lại cùng #48.

Bản quyền từng chuỗi (ghi chú `notes` của FRED API, đọc ngày 22/11/2026): chỉ `VIXCLS` ghi "Copyright, 2016, Chicago Board Options Exchange, Inc."; 12 chuỗi còn lại là số của Fed (H.15, H.10), BLS (CPI, việc làm) và EIA (giá dầu giao ngay), không ghi bản quyền. Trước giai đoạn 3: bỏ thẻ VIX khỏi danh mục hoặc xin phép CBOE; điều khoản chung của FRED vẫn xem cùng #48.

## Giao diện

| Khối | Nội dung |
|---|---|
| Tóm tắt kỳ này | 4 ý do LLM viết từ số của các thẻ mặc định (Lãi suất & Thanh khoản, Tiền tệ & Tỷ giá, Tăng trưởng & Thương mại, Lạm phát & Sự kiện sắp tới), mỗi ý nêu 1–2 con số đắt giá rồi giải thích ý nghĩa bằng lời đời thường, kèm nhãn Tích cực, Thận trọng, Ổn định hoặc Sự kiện. Mọi con số đã kiểm tra; không dùng được LLM thì hiện bản theo mẫu. Chưa có bản nào thì không hiện khối (xem [Tóm tắt kỳ này](#tóm-tắt-kỳ-này)) |
| Thẻ chỉ số | Giá trị, kỳ số liệu, thay đổi so với kỳ trước, đường diễn biến 24 kỳ, một dòng mô tả do code tính ("Tăng 4 tháng liên tiếp", "Cao nhất 3 tháng"), nguồn. Bấm thẻ để chọn chỉ số cho biểu đồ. Nhãn **Mới** cạnh tên khi số mới nhất vừa công bố trong 10 ngày (ngày công bố và 9 ngày sau, `NEW_DAYS`, cờ `fresh` của `/api/macro` do `is_new` ở `wyckoff/macro_view.py` tính, cũng hiện ở tiêu đề biểu đồ). Chuỗi theo ngày (tỷ giá, liên ngân hàng, thị trường Mỹ) không có nhãn vì đổi mỗi ngày; số bị sửa công bố lại thì thẻ có nhãn lại |
| Bố cục thẻ | Việt Nam mặc định 10 chỉ số (từ 05/12/2026, thêm PMI sản xuất và Nhập khẩu), Thế giới 8. Ở tab con Chỉ số, danh sách bên trái và khung biểu đồ bên phải cao bằng nhau, 10 dòng vừa một màn hình 1440 × 900. Nút **Tùy chỉnh** ở đầu danh sách: thêm chỉ số từ danh mục của tab, bỏ (giữ ít nhất một), đổi chỗ bằng ↑ ↓, **Khôi phục mặc định**. Lưu theo tài khoản ngay sau mỗi thao tác (xem [Bố cục thẻ](#bố-cục-thẻ)) |
| Biểu đồ | Chỉ số đang chọn. Khoảng thời gian: 12 tháng, 3 năm, 5 năm, 10 năm hoặc Từ tháng – Đến tháng. Cách xem: **Theo tháng** (đường) hoặc **Theo năm** (cột, gộp theo `year_agg` của chỉ số; năm chưa đủ kỳ trong khoảng tô màu nhạt, giá trị hiện khi rê chuột; GDP theo năm là cột quy mô tỷ USD ở trục trái cùng đường % ở trục phải, xem [Quy mô GDP](#quy-mô-gdp-tỷ-usd)) |
| Bốn ô số | Trong khoảng đã chọn: kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi từ đầu đến cuối khoảng. Theo năm chỉ tính năm đủ kỳ |
| Lịch công bố | Sắp công bố trong 60 ngày tới (ngày chính thức hoặc ước tính theo lịch quen thuộc của cơ quan công bố) và số vừa công bố trong 30 ngày qua; không có số dự báo (xem [Lịch công bố](#lịch-công-bố)) |

- Thẻ và biểu đồ dùng màu trung tính, không tô xanh/đỏ theo chiều tăng giảm: CPI hay tỷ giá tăng không tự nó là tốt hay xấu.
- Số hiển thị kiểu Việt Nam qua `lib/format.ts`. Thay đổi của chỉ số tính bằng % ghi theo điểm phần trăm (`+0,35 điểm`).
- Số liệu theo quý (GDP) giữ nguyên trong ba tháng của quý khi xem theo tháng.

### Bố cục thẻ

Danh mục và mặc định ở `DEFAULTS`, `CATALOG` trong `wyckoff/macro_view.py`:

| Tab | Mặc định (theo thứ tự) | Thêm được |
|---|---|---|
| Việt Nam | Tái cấp vốn, Liên ngân hàng qua đêm, Tỷ giá trung tâm, Tỷ giá USD/VND, CPI, GDP, Xuất khẩu, Cán cân thương mại | PMI sản xuất, Nhập khẩu, Tái chiết khấu, Liên ngân hàng 1 tuần, 1 tháng |
| Thế giới | Lãi suất Fed, Lợi suất 2 năm, 10 năm, CPI Mỹ, Dầu Brent, Chỉ số USD, Dầu WTI, EUR/USD | USD/CNY, USD/JPY, Lợi suất 3 tháng, Thất nghiệp Mỹ, VIX |

- Bố cục lưu ở cột `user_settings.macro_cards` (JSON `{vùng: [mã]}`, migration bước 2 của `wyckoff/user_settings.py`), mỗi tài khoản một bản. Vùng chưa tùy chỉnh, hoặc lưu đúng bằng mặc định, thì không lưu gì: đổi mặc định về sau người dùng nhận bản mới.
- `PUT /api/macro/layout` kiểm tra danh sách bằng `valid_cards`: ít nhất một thẻ, không trùng, mọi mã thuộc danh mục của vùng; sai thì 422. Mã đã bỏ khỏi danh mục trong bố cục cũ được bỏ qua khi đọc.
- Thêm chỉ số mới vào danh mục: thêm `Series` ở `wyckoff/macro.py`, nguồn ở `macro_sources.py`, `Indicator` và `CATALOG` ở `macro_view.py`; chuỗi FRED mới cần chạy lại `sync_macro.py --source fred --backfill 2015` một lần.

## Dữ liệu

- Danh mục chuỗi (`SERIES` trong `wyckoff/macro.py`): mã, tên, vùng, đơn vị, kỳ (ngày, tháng, quý), cách gộp theo năm, nguồn, độ trễ công bố ước tính. Danh mục nằm trong code, không có bảng riêng.
- Bảng `macro_observations` (migration phần `macro`): chuỗi, kỳ (ngày cuối kỳ), giá trị, **ngày công bố**, `published_est` (1 nếu ngày công bố là ước tính), nguồn, ngày lấy về. Khóa chính (chuỗi, kỳ, ngày công bố).
- **Không look-ahead:** `MacroStore.series_as_of(chuỗi, ngày)` chỉ trả các kỳ đã công bố tới hết ngày đó, mỗi kỳ lấy số công bố mới nhất. Cơ quan thống kê sửa số thì ghi thêm một dòng với ngày công bố mới, không ghi đè dòng cũ.
- **Ngày công bố:**
  - Nguồn có ghi thì lấy của nguồn (tỷ giá trung tâm: ngày áp dụng của NHNN).
  - Đồng bộ hằng ngày gặp kỳ mới: ngày lấy về, là chặn trên đúng của ngày công bố.
  - Dựng lịch sử (`--backfill`): cuối kỳ cộng độ trễ của chuỗi, đánh dấu ước tính; kỳ đã có thì giữ số đã lưu.
- **Số bị sửa** (#84): một số chỉ sửa được dòng đã lưu khi ngày nguồn ghi nhận nó (ngày công bố của nguồn, hoặc `reported`: ngày 01 của tháng trong đường dẫn bài Cục Thống kê) sau ngày công bố của dòng đó. Đọc lại báo cáo cũ (còn số lần công bố đầu) hay bảng nhập tay có dòng sửa mới hơn không đưa số cũ trở lại. Số không có ngày nguồn (đồng bộ hằng ngày gặp số khác) vẫn coi là công bố hôm nay.
- Bộ tách số và hàm lấy từ nguồn ở `wyckoff/macro_sources.py`, dùng chung cho `scripts/check_macro.py` và `scripts/sync_macro.py`. Server chỉ đọc Postgres, không gọi nguồn ngoài khi có request.
- Dữ liệu vĩ mô là dữ liệu chung, không có thông tin riêng của người dùng. Danh mục không đi vào payload của trang này.

### Đồng bộ

```
python scripts/sync_macro.py --dry-run            # lấy số, in số kỳ, không ghi
python scripts/sync_macro.py                      # hằng ngày: NHNN, Cục Thống kê (bài mới nhất), World Bank (GDP tỷ USD), FRED từ năm trước
python scripts/sync_macro.py --source qd          # lịch sử lãi suất điều hành từ bảng quyết định (không gọi mạng)
python scripts/sync_macro.py --source lich        # lịch phát hành FRED của CPI, thất nghiệp Mỹ (cần khóa FRED; chạy cả hằng ngày)
python scripts/sync_macro.py --backfill 2015      # một lần: IMF (cả tỷ giá trung tâm cuối tháng từ 2016), World Bank (GDP năm trước 2016), FRED từ 2015, mọi bài trên trang danh sách của Cục Thống kê
python scripts/sync_macro.py --source gdp         # bảng GDP quý và cả năm của Cục Thống kê (không gọi mạng, chạy cả hằng ngày)
python scripts/sync_macro.py --manual vn_gdp_yoy 2026-12 9,1 --published 2027-01-05   # nhập tay GDP quý mới (tháng cuối quý)
python scripts/sync_macro.py --summary-only [--dry-run]   # chỉ viết lại Tóm tắt kỳ này; --dry-run in bản theo mẫu, không gọi LLM
```

Sau khi ghi số, script viết Tóm tắt kỳ này cho từng vùng ([Tóm tắt kỳ này](#tóm-tắt-kỳ-này)); `--no-summary` bỏ bước này, `--dry-run` không viết.

Một nguồn lỗi không chặn nguồn khác; thoát mã 1 nếu có nguồn lỗi.

Mỗi lần gọi nguồn (`http_get`) thử lại hai lần, đợi 3 rồi 8 giây, khi gặp lỗi mạng tạm thời: hết thời gian, không phân giải được tên miền, ngắt kết nối, HTTP 5xx. HTTP 4xx là lỗi thật, không thử lại. Thêm từ 10/12/2026 sau ba lần lỗi trong tuần (World Bank hết thời gian 05/12, DNS của Cục Thống kê chập chờn 06/12 và 09/12) làm cả job thoát mã 1. Nguồn vẫn lỗi sau ba lần thì lỗi được ghi và job vẫn thoát mã 1 như trước.

Nguồn `qd` là bảng `SBV_POLICY_DECISIONS` trong `wyckoff/macro_sources.py` ([Lịch sử lãi suất tái cấp vốn](#lịch-sử-lãi-suất-tái-cấp-vốn-20112026)). Nó chạy trong cả đồng bộ hằng ngày (kỳ đã có thì bỏ qua) và xóa các kỳ sai liệt kê ở `SBV_WRONG_PERIODS`, nên VM tự có lịch sử và tự sửa ở lần chạy lịch kế tiếp.

**Trên VM Azure.** Khóa FRED và khóa Gemini (Tóm tắt kỳ này) nằm trong Key Vault (`wyckoff-fred-api-key`, `wyckoff-gemini-api-key`), vào container theo [Thêm khóa mới](deploy.md#thêm-khóa-mới): đặt khóa vào vault, `sudo systemctl restart wyckoff-secrets` rồi `docker compose -f docker-compose.azure.yml pull && up -d` (phải `up -d` vì có file secret mới). Dựng lịch sử một lần, rồi cài lịch hằng ngày lúc 16:40 ([deploy/wyckoff-macro.timer](../deploy/wyckoff-macro.timer)):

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

**Còn thiếu:** tỷ giá trung tâm thiếu các tháng giữa kỳ IMF mới nhất và ngày bắt đầu đồng bộ NHNN (09–10/2026 ngày 22/11/2026; IMF tới 08/2026). Từ #84 nguồn `imf` chạy cả hằng ngày ở chế độ chỉ lấp kỳ trống (như `--backfill`, không sửa số Cục Thống kê, NHNN đã có), nên các tháng này tự có khi IMF cập nhật ([tỷ giá trung tâm](#tỷ-giá-trung-tâm)); tăng trưởng tín dụng chưa có nguồn (mục Kiểm tra nguồn). Xuất nhập khẩu 09/2026 đã lấp ngày 22/11/2026 ([GDP theo quý](#gdp-theo-quý)).

### Lịch sử GDP và tỷ giá trung tâm (21/11/2026)

Thử ngày 21/11/2026 từ máy phát triển, chỉ đọc.

| Nguồn | Chuỗi | Kết quả | Độ phủ | Ghi chú |
|---|---|---|---|---|
| IMF `QNEA` (khóa `VNM`) | GDP theo quý | Không dùng được | – | Trả về danh sách chuỗi của Việt Nam (B1GQ, B1G theo ngành, giá so sánh và giá hiện hành) nhưng mọi chuỗi đều không có quan sát. Lỗi 400 trước đây là do khóa sai chiều (`COUNTRY.INDICATOR.PRICE_TYPE.S_ADJUSTMENT.TYPE_OF_TRANSFORMATION.FREQUENCY`) |
| PX-Web Cục Thống kê `pxweb.nso.gov.vn/api/v1/vi/` | GDP | Không có | – | API chạy, nhưng chỉ có 8 cơ sở dữ liệu (công nghiệp, đầu tư, doanh nghiệp, dân số và lao động, giáo dục), không có tài khoản quốc gia |
| Cục Thống kê, trang danh sách báo cáo | GDP theo quý | Chỉ năm hiện tại | Quý I, II/2026 | Trang danh sách chỉ giữ 9 bài, `page/N/` trả lại cùng 9 bài, tìm kiếm `?s=` không ra bài. Báo cáo quý III/2026 (có ngày 20/11) không còn trên trang danh sách. Từ #84 danh sách báo cáo lấy từ sitemap `wp-sitemap.xml` (có cả bài đã rời trang danh sách), trang danh sách chỉ còn là dự phòng khi sitemap lỗi |
| World Bank `NY.GDP.MKTP.KD.ZG` | GDP tăng trưởng theo năm | Lấy được | 2000–2025 (2025: 8,02%, 2024: 7,04%, 2023: 4,98%) | Giấy phép CC BY 4.0, chỉ có số năm. Là chuỗi đã tính lại sau lần đánh giá lại quy mô GDP năm 2021: lệch số Cục Thống kê công bố (2016: 6,69% so với 6,21%; 2022: 8,54% so với 8,02%) |
| IMF WEO (datamapper `NGDP_RPCH`, FRED `VNMNGDPRPCPPPT`) | GDP tăng trưởng theo năm | Lúc thử trả 503 (datamapper) | 1990–2031 | Có cả số dự báo của IMF, phải bỏ các năm chưa qua. World Bank đủ dùng nên không cần |
| FRED | GDP Việt Nam | Chỉ có số năm | – | Không có chuỗi theo quý |
| IMF `ER`, `VNM.XDC_USD.EOP_RT.M` | Tỷ giá chính thức cuối tháng | Lấy được | Tới 08/2026; `.Q`, `.A` cuối quý, cuối năm | Là tỷ giá trung tâm của NHNN: cuối 2024 là 24.335, 08/2026 là 25.610, khớp mức 25.659 ngày 20/11/2026 của NHNN (tỷ giá Vietcombank cao hơn khoảng 300 đồng). Chuỗi `PA_RT.M` cùng bộ đang dùng cho thẻ USD/VND bình quân tháng |
| NHNN `sbv.gov.vn/tỷ-giá` | Tỷ giá trung tâm theo ngày | Chỉ ngày hiện tại | – | Trang không có ô chọn ngày, không có lịch sử |

Chủ hệ thống duyệt ngày 21/11/2026; đã làm như ba mục dưới.

### Tỷ giá trung tâm

- Lịch sử là chuỗi IMF `IMF.STA,ER/VNM.XDC_USD.EOP_RT.M` (tỷ giá chính thức cuối tháng) ghi vào `vn_central_rate`, kỳ là ngày cuối tháng, nguồn `imf`, chỉ có trong `--backfill`. Số theo ngày của NHNN ghi tiếp từ ngày bắt đầu đồng bộ; theo tháng lấy ngày cuối tháng, theo năm lấy cuối năm.
- Chỉ lấy từ 01/2016 (`CENTRAL_RATE_FROM`): NHNN công bố tỷ giá trung tâm từ 04/01/2016, trước đó tỷ giá chính thức là tỷ giá bình quân liên ngân hàng, khác cơ chế.
- Máy phát triển ngày 21/11/2026 (`sync_macro.py --backfill 2000 --source imf wb gdp`): 128 tháng 01/2016 (21.881) – 08/2026 (25.610) cùng số NHNN 20/11/2026 (25.659). Thẻ ghi "+0,19% so với 31/08/2026" vì 09–10/2026 chưa có số; đồng bộ hằng ngày tự lấp khi IMF cập nhật (#84).
- Ngày công bố ước tính bằng cuối tháng cộng 0 ngày (độ trễ của chuỗi NHNN). Tỷ giá trung tâm công bố mỗi sáng nên số cuối tháng đúng là đã biết vào ngày đó.

### GDP theo quý

- Bảng `GDP_HISTORY` trong `wyckoff/macro_sources.py`, nguồn `gdp` của `sync_macro.py` (không gọi mạng, chạy cả hằng ngày, kỳ đã có thì bỏ qua). 43 quý, quý I/2016 – quý III/2026.
- Mỗi năm lấy bốn quý trong báo cáo quý IV và cả năm của Cục Thống kê. Số quý I–III ở đó đã tính lại so với lần công bố đầu (2016: quý III 6,40% lúc công bố, 6,56% cuối năm; 2021: quý III −6,17% rồi −6,02%). Ngày công bố là ngày họp báo của báo cáo cuối năm, nên khi xem lùi về giữa một năm cũ, các quý của năm đó chưa hiện: không look-ahead nhưng thiếu kỳ.
- Năm 2026 lấy báo cáo quý III (họp báo 03/10/2026): quý I 8,15%, quý II 8,81% (đã tính lại từ 7,83% và 8,39% lúc công bố đầu), quý III 9,95%. Database đã có số quý I, II từ đồng bộ hằng ngày thì ghi thêm dòng sửa với ngày 03/10/2026 (`MacroStore.save` dùng ngày công bố của nguồn cho số bị sửa).
- Đối chiếu ngày 21/11/2026: trang báo cáo trên `nso.gov.vn` và ít nhất một báo (VnExpress, VTC News, Báo Pháp luật, Nhà đầu tư, VCCI) cho từng năm. Test kiểm tra trung bình bốn quý cách số cả năm cùng báo cáo dưới 0,25 điểm (lệch lớn nhất 0,18 điểm năm 2017, vì số năm có trọng số theo quy mô quý).
- Quý mới: đồng bộ hằng ngày tự lấy từ báo cáo quý. Danh sách bài lấy từ sitemap WordPress của `nso.gov.vn` (`wp-sitemap.xml`, hằng ngày hai sitemap bài viết mới nhất, `--backfill` mọi sitemap) gộp với trang danh sách, vì trang danh sách có khi thiếu báo cáo quý: báo cáo quý III/2026 nằm ở `tin-tuc-thong-ke/2026/10/...`, không hiện trên trang danh sách nên đồng bộ đã lỡ xuất nhập khẩu 09/2026 (#84, lấp ngày 22/11/2026: xuất khẩu 59.477 triệu USD, nhập khẩu 58.207 triệu USD). Hằng ngày đọc 3 bài mới nhất nên một kỳ bị lỡ tự được lấp, với ngày công bố là ngày lấy về. Sitemap lỗi thì dùng trang danh sách như trước; vẫn không có thì nhập tay trên VM sau họp báo, tháng là tháng cuối quý:

```bash
docker compose -f docker-compose.azure.yml exec -T api python scripts/sync_macro.py --manual vn_gdp_yoy 2026-12 9,1 --published 2027-01-05
```

### GDP theo năm

- Chuỗi `vn_gdp_annual` (kỳ 31/12, không phải thẻ riêng): cột năm của thẻ GDP dùng số này khi năm có đủ bốn quý trong khoảng chọn hoặc chỉ có số năm. Năm chưa có số cả năm (năm đang chạy) hoặc khoảng cắt giữa năm thì vẫn trung bình các quý, tô nhạt nếu chưa đủ kỳ. Rê chuột vào cột hiện "(số cả năm)".
- 2016–2025: số cả năm trong cùng báo cáo cuối năm với số quý (6,21%, 6,81%, 7,08%, 7,02%, 2,91%, 2,58%, 8,02%, 5,05%, 7,09%, 8,02%), nguồn `nso`. Không dùng World Bank cho các năm này vì World Bank là chuỗi đã tính lại, lệch số quý (bảng trên).
- 2000–2015: World Bank (nguồn `wb` của `--backfill`, chỉ lấy các năm trước `gdp_first_year()`), là chuỗi đã tính lại; không có số quý để lệch. Biểu đồ theo năm vì vậy bắt đầu từ 2000.

### Quy mô GDP (tỷ USD)

- Biểu đồ GDP theo năm vẽ hai chuỗi: cột quy mô GDP theo giá hiện hành, tỷ USD (trục trái, màu `macro-bar`), và đường % so cùng kỳ có điểm (trục phải; năm chưa đủ kỳ điểm nhạt). Rê chuột: "2025 · 8,02% (số cả năm) · Quy mô GDP 514,7 tỷ USD". Theo quý chỉ có đường %: số quý theo USD không có nguồn lấy tự động.
- Chuỗi `vn_gdp_usd` từ World Bank `NY.GDP.MKTP.CD` đổi ra tỷ USD, 2000–2025 (2024: 476,3, bằng số Cục Thống kê công bố; 2025: 514,7). Chủ hệ thống chọn giá hiện hành thay cho giá so sánh 2015 (`NY.GDP.MKTP.KD`, 2025: 437,7) ngày 21/11/2026.
- Nguồn `wb` chạy cả hằng ngày (từ năm trước) để năm mới tự vào khi World Bank công bố, thường giữa năm sau; năm chưa có thì cột trống. Ngày công bố ước tính cuối năm cộng 200 ngày khi dựng lịch sử.
- API: `indicator.bar` ở `macro_view.py` (`vn_gdp_yoy` → `vn_gdp_usd`); theo năm mỗi điểm có `bar`, response có `bar` (`key`, `name`, `unit`).

## Lịch công bố

Khối cuối mỗi tab Vĩ mô (`wyckoff/macro_calendar.py`, trong `calendar` của `GET /api/macro`): **Sắp công bố** trong 60 ngày tới và **Vừa công bố** trong 30 ngày qua. Lịch chỉ cho biết khi nào có số: không có số dự báo hay đồng thuận thị trường (các nguồn có số này đều là dịch vụ thương mại, điều khoản không cho phân phối lại, và trang không dự báo). Kế hoạch duyệt ngày 22/11/2026.

| Dòng lịch | Vùng | Ngày lấy từ | Loại |
|---|---|---|---|
| CPI | Việt Nam | Ngày 06 tháng sau kỳ: Cục Thống kê họp báo số liệu kinh tế - xã hội tháng quanh ngày này từ 2023 | Ước tính, ghi "Dự kiến khoảng" |
| Xuất nhập khẩu, cán cân thương mại | Việt Nam | Cùng họp báo với CPI | Ước tính |
| GDP | Việt Nam | Ngày 06 tháng sau quý (họp báo quý; số quý III/2026 thực tế công bố 03/10/2026) | Ước tính |
| PMI sản xuất | Việt Nam | Ngày làm việc đầu tiên của tháng sau, bỏ 01/01 (`pmi_release_day`, như [PMI](#pmi)) | Ước tính |
| Lãi suất điều hành NHNN | Việt Nam | Không có lịch: chỉ hiện ở Vừa công bố khi có quyết định mới | – |
| Họp FOMC | Thế giới | Bảng `FOMC_MEETINGS`, chép từ [lịch của Fed](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) ngày 22/11/2026: ngày thứ hai của cuộc họp (ngày ra tuyên bố, 14:00 giờ Washington, tức rạng sáng hôm sau giờ Việt Nam), đánh dấu cuộc họp có dự phóng kinh tế (SEP) | Chính thức; Fed ghi mỗi ngày họp là tạm định tới khi cuộc họp liền trước xác nhận, nên cuộc họp có cuộc họp liền trước chưa diễn ra ghi "Dự kiến khoảng" |
| CPI Mỹ, Thất nghiệp Mỹ | Thế giới | Lịch phát hành FRED (`fred/release/dates`, release 10 Consumer Price Index và 50 Employment Situation, có cả ngày sắp tới chưa có số); kỳ là tháng trước tháng phát hành | Chính thức |

- Chuỗi có số mỗi ngày làm việc (lãi suất, lợi suất, tỷ giá, dầu, VIX) không đưa vào lịch. FRED không có lịch họp FOMC dùng được: release 101 (FOMC Press Release) có dòng cho mọi ngày.
- **FOMC:** 2026 đối chiếu thêm lịch đã công bố từ năm 2025; 2027 mới có một nguồn và trang Fed (cập nhật 18/11/2026) chưa ghi cuộc họp tháng 12/2027 (cuộc họp sau 16-17/11/2027 là 25-26/01/2028). Bảng có tới 26/01/2028: thêm năm mới thì chép lại từ trang Fed.
- **Dữ liệu:** lịch FRED lưu ở bảng `macro_calendar` (migration bước 3 của phần `macro`: `item`, `release_date`, `source`, `fetched`), do nguồn `lich` của `sync_macro.py` ghi hằng ngày: lấy từ 30 ngày trước, thay lịch đã lưu từ ngày đó (FRED dời ngày thì ngày cũ bị bỏ). Lịch ước tính và họp FOMC tính trong code, không lưu. Trang chỉ đọc dòng lịch đã lấy về tới ngày xem và số đã công bố tới ngày xem.
- **Vừa công bố:** kỳ mới nhất của chỉ số có ngày công bố trong 30 ngày qua, kèm số và thay đổi như thẻ chỉ số (ngày công bố ước tính thì ghi "Ngày công bố ước tính"). Kỳ đã qua ngày dự kiến (ước tính hoặc lịch FRED) mà kho chưa có số thì ghi **Chưa có số**; họp FOMC đã diễn ra ghi **Đã họp**.
- Dòng có thẻ trên trang (và thẻ có số) bấm được: chọn thẻ đó và cuộn tới biểu đồ. Tóm tắt kỳ này dùng chung quy tắc ngày 06 (`next_period`, `nso_release_day`) nên câu "Số liệu tiếp theo … dự kiến khoảng" khớp với lịch.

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

### Lãi suất, tín dụng, PMI (20/11/2026)

Thử thêm sau bước 3, cho ba thẻ còn thiếu so với mockup. Trang của NHNN chặn User-Agent của trình duyệt giả; gọi bằng `http_get` của `wyckoff/macro_sources.py` thì lấy được.

| Chỉ tiêu | Nguồn | Kết quả | Ghi chú |
|---|---|---|---|
| Lãi suất tái cấp vốn, tái chiết khấu | NHNN `sbv.gov.vn/lãi-suất1` (mục Lãi suất NHNN quy định) | Lấy được: tái cấp vốn 4,500%, tái chiết khấu 3,000%, kèm số quyết định và ngày áp dụng | HTML cùng cổng với tỷ giá trung tâm, tách được bằng regex. Ít khi đổi: lưu mỗi lần đổi, ngày công bố là ngày áp dụng |
| Lãi suất liên ngân hàng (qua đêm, 1, 2 tuần, 1, 3, 6, 9 tháng) | Cùng trang trên (mục Lãi suất thị trường liên ngân hàng) | Lấy được: ngày áp dụng 19/11/2026, qua đêm 4,68%/năm, doanh số 876.147 tỷ đồng | Mỗi ngày làm việc. Trang chỉ có ngày gần nhất: lịch sử tích lũy dần như tỷ giá trung tâm |
| Dư nợ tín dụng | NHNN `sbv.gov.vn/du-no-tin-dung-doi-voi-nen-kt-dttktt` | Có bảng nhưng cũ: kỳ mới nhất 10/2025 (18.007.536,76 tỷ đồng, tăng 15,31% so với cuối năm 2024) | Không có ô chọn kỳ, trang không cập nhật hơn một năm |
| Dư nợ tín dụng | Thông cáo, họp báo của NHNN (báo chí đưa lại) | Chỉ có trong văn bản: ví dụ 29/6/2026 tăng 7,73% so với cuối năm 2025 | Không định kỳ, không có bảng; tách bằng regex trên câu văn dễ sai. Không dùng |
| Dư nợ tín dụng | Excel báo cáo tháng của Cục Thống kê | Không có | 20 sheet, không có sheet tiền tệ, tín dụng |
| Lãi suất, tín dụng | IMF `MFS_IR`, MFS | Không lấy được | API trả 400 với mọi dạng khóa thử; số của IMF cũng chậm 2–4 tháng |
| PMI sản xuất | S&P Global `pmi.spglobal.com` | Có thông cáo PDF hằng tháng (ngày làm việc đầu tháng, 07:30 giờ VN); bản 10/2026 công bố 02/11/2026 | Số liệu thuộc S&P Global ("All rights reserved"; số chi tiết phải liên hệ `economics@spglobal.com`). Hiển thị trong sản phẩm có thu phí cần hỏi giấy phép trước, chưa dùng |

Đề xuất:

- **Đã làm (20/11/2026):** thẻ Lãi suất tái cấp vốn (`vn_refi_rate`) và Liên ngân hàng qua đêm (`vn_interbank_on`). `fetch_sbv` đọc thêm trang lãi suất mỗi lần đồng bộ hằng ngày. Kỳ của tái cấp vốn là ngày áp dụng; ngày công bố không sớm hơn ngày ký quyết định. Tái cấp vốn là chỉ số "giữ mức" (`step` trong `wyckoff/macro_view.py`): mỗi tháng tới ngày xem lấy mức đang áp dụng, thẻ ghi "Hiện hành", "Áp dụng từ", "Giữ nguyên N tháng", biểu đồ vẽ bậc thang. Liên ngân hàng chỉ có số từ ngày bắt đầu đồng bộ. Tab Việt Nam còn 8 thẻ (4 × 2); thẻ Nhập khẩu bỏ khỏi lưới, số vẫn lưu và vẫn dùng cho cán cân thương mại.
- **Đã làm (20/11/2026):** bố cục thẻ tùy chỉnh ([Bố cục thẻ](#bố-cục-thẻ)). Thêm chuỗi tái chiết khấu, liên ngân hàng 1 tuần, 1 tháng (cùng trang lãi suất NHNN; bảng ngày nào thiếu kỳ hạn thì bỏ qua kỳ hạn đó) và bảy chuỗi FRED (WTI, EUR/USD, USD/CNY, USD/JPY, lợi suất 3 tháng, thất nghiệp Mỹ, VIX). Tab Thế giới có 8 thẻ mặc định.
- Tường lửa của NHNN trả 403 cho cả trang tỷ giá sau khoảng 20 lần gọi liên tiếp từ một máy; đồng bộ hằng ngày chỉ gọi 2 trang nên không gặp, khi thử bằng tay thì giãn các lần gọi.
- **Tín dụng:** chưa có nguồn định kỳ còn cập nhật. Kiểm tra lại ngày 22/11/2026 (#84): `dttktt.sbv.gov.vn` vẫn không kết nối được, trang Thống kê của `sbv.gov.vn` chỉ trả trang chuyển hướng. Quyết định ngày 22/11/2026: để ngoài trang, không tách số từ thông cáo; có nguồn thống kê định kỳ thì thêm.
- **PMI:** đã thêm thẻ trước khi có giấy phép theo quyết định của chủ hệ thống (20/11/2026), xem [PMI](#pmi); xin S&P Global đồng ý bằng văn bản trước giai đoạn 3.

### PMI

Thẻ "PMI sản xuất" (`vn_pmi`, điểm, theo tháng) nằm trong 10 thẻ mặc định của tab Việt Nam từ 05/12/2026 (trước đó là thẻ thêm được), cạnh GDP. Mô tả thẻ ghi mốc 50 (trên 50 là điều kiện kinh doanh cải thiện so với tháng trước), không gắn tốt xấu.

- **Bản quyền:** số liệu thuộc S&P Global. Chủ hệ thống quyết định hiển thị trước và sẽ xin đồng ý bằng văn bản ở giai đoạn 3; chưa có văn bản thì đây là rủi ro đã biết. Không hiện thẻ trong tin Telegram, email hay payload LLM.
- **Không lấy tự động được:** `pmi.spglobal.com` (trang danh sách và file PDF bản tin) trả 403 từ CloudFront cho mọi yêu cầu không phải trình duyệt (thử ngày 20/11/2026 bằng curl với nhiều User-Agent). Đây là chặn truy cập tự động, không tìm cách vượt.
- **Lịch sử:** `PMI_HISTORY` trong `wyckoff/macro_sources.py`, 24 tháng 11/2024 – 10/2026, mỗi tháng đối chiếu ít nhất hai bài đưa tin bản tin S&P Global (VnEconomy, VietnamPlus, Vietnam News, VCCI, VIR) ngày 20/11/2026. Kiểm tra chéo: bản tin 10/2026 ghi tháng thứ 16 liên tiếp trên 50 (từ 07/2025), bản 03/2026 ghi tháng thứ chín. Ngày công bố ước tính là ngày làm việc đầu tiên của tháng sau, bỏ 01/01 (`pmi_release_day`), thẻ ghi "khoảng". Nguồn `pmi` của `sync_macro.py` nạp bảng này, chạy cả hằng ngày (kỳ đã có thì bỏ qua).
- **Tháng mới:** sau khi S&P Global công bố (ngày làm việc đầu tháng, 07:30 giờ VN), nhập tay trên VM:

```bash
docker compose -f docker-compose.azure.yml exec -T api python scripts/sync_macro.py --manual vn_pmi 2026-11 52,0 --published 2026-12-01
```

`--manual` chỉ nhận chuỗi trong `MANUAL_SERIES`, tháng YYYY-MM, ngày công bố sau cuối kỳ; số đã có mà khác thì ghi thêm dòng công bố mới như số bị sửa. Số nhập tay không đánh dấu ước tính.

### Lịch sử lãi suất tái cấp vốn (20/11/2026)

Trang lãi suất NHNN chỉ hiện mức đang áp dụng, nên lịch sử phải dựng từ các quyết định của Thống đốc. Tìm ngày 20/11/2026:

| Nguồn | Có gì | Dùng được không |
|---|---|---|
| NHNN `sbv.gov.vn/lãi-suất1` | Mức hiện hành 4,5%, số quyết định, ngày áp dụng | Có, đang dùng. **Lỗi trên trang:** dòng tái cấp vốn và tái chiết khấu ghi Quyết định 1123/QĐ-NHNN ngày 16/06/2023 nhưng ngày áp dụng là 19/03/2023 (trước ngày ký); đúng là 19/06/2023. `fetch_sbv` sửa bằng `policy_applied`: ngày áp dụng trước ngày ký thì lấy theo bảng quyết định, không có trong bảng thì lấy ngày ký |
| Quyết định của Thống đốc (văn bản pháp luật, đăng lại trên `thuvienphapluat.vn`, `luatvietnam.vn`, báo ngành) | Mức, ngày ký, ngày hiệu lực từng lần đổi | Có: văn bản quy phạm và số liệu điều hành không thuộc đối tượng bảo hộ bản quyền. Nhập tay một lần, ghi số quyết định để đối chiếu |
| Trading Economics `tradingeconomics.com/vietnam/interest-rate` | Mức hiện tại 4,50%, cao nhất 15,00% (06/2008), thấp nhất 4,00% (09/2020), chuỗi 2000–2026; trang công khai chỉ có biểu đồ, không có bảng | Không: điều khoản chỉ cấp "limited, personal, nontransferable" license; tải lịch sử và phân phối lại cần gói API trả phí (phân phối lại chỉ ở gói doanh nghiệp) |
| MacroMicro `macromicro.me` | Biểu đồ (trang chặn trình duyệt tự động bằng Cloudflare, không mở được) | Không: điều khoản cấm dùng dữ liệu của mọi gói cho mục đích thương mại và cấm dựng lại cơ sở dữ liệu; cấp phép thương mại phải xin riêng |
| CEIC, FocusEconomics | Chuỗi tháng từ 1997, số cuối năm | Không: dữ liệu thuê bao |

Các quyết định từ 2014 (đủ cho lịch sử từ 2015 của trang), mỗi dòng đối chiếu ít nhất hai nguồn (trang văn bản pháp luật và báo) ngày 20/11/2026. Đã nạp: `SBV_POLICY_DECISIONS` trong `wyckoff/macro_sources.py`, nguồn `qd` của `sync_macro.py`:

| Áp dụng từ | Quyết định | Tái cấp vốn | Tái chiết khấu |
|---|---|---|---|
| 18/03/2014 | 496/QĐ-NHNN ngày 17/03/2014 | 6,50 | 4,50 |
| 10/07/2017 | 1424/QĐ-NHNN ngày 07/07/2017 | 6,25 | 4,25 |
| 16/09/2019 | 1870/QĐ-NHNN ngày 12/09/2019 | 6,00 | 4,00 |
| 17/03/2020 | 418/QĐ-NHNN ngày 16/03/2020 | 5,00 | 3,50 |
| 13/05/2020 | 918/QĐ-NHNN ngày 12/05/2020 | 4,50 | 3,00 |
| 01/10/2020 | 1728/QĐ-NHNN ngày 30/09/2020 | 4,00 | 2,50 |
| 23/09/2022 | 1606/QĐ-NHNN ngày 22/09/2022 | 5,00 | 3,50 |
| 25/10/2022 | 1809/QĐ-NHNN ngày 24/10/2022 | 6,00 | 4,50 |
| 15/03/2023 | 313/QĐ-NHNN ngày 14/03/2023 | 6,00 (giữ) | 3,50 |
| 03/04/2023 | 574/QĐ-NHNN ngày 31/03/2023 | 5,50 | 3,50 (giữ) |
| 25/05/2023 | 950/QĐ-NHNN ngày 23/05/2023 | 5,00 | 3,50 (giữ) |
| 19/06/2023 | 1123/QĐ-NHNN ngày 16/06/2023 | 4,50 | 3,00 |

- Mỗi lần mức đổi là một kỳ (ngày áp dụng); ngày công bố là ngày ký. Mức giữ nguyên không ghi kỳ.
- Quyết định mới sau này `fetch_sbv` tự lấy từ trang NHNN, không cần thêm dòng vào bảng (trừ khi trang lại ghi sai ngày áp dụng).
- Kỳ sai `2023-03-19` đã lưu trước khi sửa (`SBV_WRONG_PERIODS`) bị xóa khi chạy nguồn `qd`. Máy phát triển ngày 20/11/2026: xóa 1 dòng, nạp 21 kỳ (tái cấp vốn 11, tái chiết khấu 10); thẻ ghi "Áp dụng từ 19/06/2023", giảm 0,5 điểm so với mức trước, biểu đồ từ 03/2014.

Kết luận cho bước 2:

- **Số mới nhất** lấy từ nguồn Việt Nam: tỷ giá trung tâm (NHNN, ngày), CPI, xuất nhập khẩu (Excel tháng của Cục Thống kê), GDP (Excel quý).
- **Lịch sử** dựng một lần từ IMF (CPI, tỷ giá, xuất nhập khẩu, theo tháng), rồi nối tiếp bằng số của Cục Thống kê.
- **Thế giới** lấy từ FRED, đủ cả sáu chuỗi.
- **Chưa có nguồn:** lãi suất điều hành, liên ngân hàng và tín dụng (`dttktt.sbv.gov.vn` không mở được; thử IMF `MFS_IR` và thông cáo của NHNN ở bước 2), PMI. Cập nhật 20/11/2026: lãi suất đã có nguồn, xem [Lãi suất, tín dụng, PMI](#lãi-suất-tín-dụng-pmi-20112026).
- File Excel của Cục Thống kê đổi bố cục theo từng kỳ, nên bộ tách số phải tìm theo tiêu đề hàng và cột, không theo vị trí ô, và báo lỗi khi không thấy thay vì đoán.
- Script đọc Excel cần `openpyxl`; gói này chưa có trong `requirements-prod.txt`, sẽ thêm ở bước 2.

## Tóm tắt kỳ này

Khối đầu trang Vĩ mô Việt Nam và Thế giới (bước 4, 21/11/2026). Luồng giống diễn giải mã ([llm-usage.md](llm-usage.md)): code tính mọi con số, LLM chỉ viết câu.

1. **Payload** (`wyckoff/agent/macro_summary.py::build_payload`, `SUMMARY_VERSION`): các thẻ mặc định của vùng (`DEFAULTS`, không theo bố cục riêng của từng người), số đã công bố tới ngày chạy nên không look-ahead. Mỗi chỉ số có:
   - số mới nhất (kỳ, giá trị đã định dạng, ngày công bố);
   - thay đổi so với kỳ có số liền trước (`change`), kèm `gap` khi kỳ liền trước chưa có số (xuất khẩu 10/2026 so với 08/2026);
   - diễn biến theo tháng hoặc quý (`trend`): chiều, số kỳ liên tiếp, đổi chiều kèm độ dài chuỗi trước (`reversal`), cao hoặc thấp nhất 24 kỳ, `partial` khi tháng hiện tại chưa trọn (số ngày);
   - mức điều hành (lãi suất tái cấp vốn): `held_since` thay cho diễn biến;
   - ngày công bố kỳ sau ước tính (`next_release`) cho CPI, xuất nhập khẩu (ngày 06 tháng sau) và GDP (ngày 06 tháng sau quý); quá ngày ước tính mà chưa có số thì bỏ;
   - chỉ số mới có một kỳ (liên ngân hàng qua đêm) chỉ có `note`, không mô tả diễn biến.

   Số tỷ, triệu USD có thêm số đầy đủ (`value_usd`) để bước kiểm tra nhận "64,67 tỷ USD".
2. **Viết và kiểm tra** (v4, 29/11/2026): mỗi chỉ số trong payload có `topic` (`rates`: lãi suất tái cấp vốn, liên ngân hàng, Fed, lợi suất trái phiếu Mỹ; `money`: tỷ giá, chỉ số USD; `growth`: GDP, xuất nhập khẩu, giá dầu; `inflation`: CPI). Nhóm `rates` nêu số lãi suất mới nhất, chi phí vốn rẻ hay đắt hơn và tác động tới ngân hàng, chứng khoán, bất động sản. LLM trả `{points: [{topic, tone, headline, text, indicators}]}`: đúng một ý cho mỗi nhóm có chỉ số, theo thứ tự trên. `headline` gọi tên điều đang xảy ra bằng lời đời thường, con số chính trong ngoặc ("Áp lực tỷ giá tăng (25.659 đồng, cao nhất 24 tháng)"); `text` giải thích gần gũi cho người mới: ai hưởng lợi, ai chịu áp lực, nhóm ngành liên quan (dệt may, thủy sản, ngân hàng...), không nêu mã cổ phiếu, giữ khách quan, không khuyến nghị. `tone`: `positive` (thuận lợi), `cautious` (cần theo dõi), `event` (số sắp công bố hoặc mức đứng yên); sắc thái là phần diễn giải của LLM, code chỉ kiểm giá trị hợp lệ. `validate_summary` kiểm tra đúng ba nhóm theo thứ tự, mọi con số và ngày có trong payload (`validate.py`, cả ngày dd/mm/yyyy), headline tối đa 90 ký tự (số trong headline cũng phải có trong payload), tối đa 4 con số liệu một ý, 420 ký tự `text` và 1.500 ký tự cả khối, mã chỉ số, văn phong và từ dự báo, khuyến nghị ("dự báo", "sẽ tăng", "nên mua", "cơ hội", "kỳ vọng"...). Sai thì gửi lỗi cho LLM viết lại một lần, vẫn sai thì dùng bản theo mẫu (`template_summary`: mỗi nhóm một ý chỉ nêu số, sắc thái `neutral`, giao diện ghi nhãn "Số liệu"). Bản lưu có `points` (kèm `label` của nhóm) cùng `sentences`, `indicators` cho nơi đọc kiểu cũ; bản viết trước v2 chỉ có `sentences` và giao diện vẫn hiện được.
3. **Lưu:** bảng `macro_summaries` (`region`, `day`, `payload_hash`, `payload`, `summary`, `source`, `model`, `created`; migration 2 của phần `macro`). API trả bản mới nhất có `day` ≤ ngày xem (`summary` trong `GET /api/macro`), server không gọi LLM.
4. **Khi nào viết lại:** `sync_macro.py` so `payload_hash` (bỏ ngày xem, gồm phiên bản, model và prompt) với bản đã lưu; số liệu không đổi thì giữ bản cũ, không gọi LLM. Bản theo mẫu lưu với hash không có model, nên lần chạy sau có LLM thì viết lại.
5. **Model và chi phí:** có `WYCKOFF_GEMINI_API_KEY` thì `sync_macro.py` gọi Gemini (`GeminiClient`, model `WYCKOFF_GEMINI_MODEL`, mặc định `gemini-3.5-flash-lite`, 3 giây một lần ở thử nghiệm 28/11/2026) cho rẻ; `WYCKOFF_MACRO_LLM=claude` ép dùng Claude, không có khóa Gemini thì dùng Claude như trước (`WYCKOFF_MODEL`, mặc định Sonnet 5.5, `max_tokens` 3.000 vì tiếng Việt tốn token). Giá Gemini chưa có trong `config/llm_prices.yaml` nên `llm_usage` chỉ ghi token, chưa tính USD (thêm khi đối chiếu trang giá Google). Tối đa 4 con số liệu một ý, không tính ngày, kỳ và số đếm nhỏ. Con số bên dưới là của Claude bản v1 và chưa đo lại cho Gemini bản v2. Chạy thử 21/11/2026: khoảng 2.600 token vào, 1.500 token ra, 0,02 USD mỗi vùng mỗi lần. Tỷ giá trung tâm và FRED đổi gần như mỗi ngày nên thường viết lại cả hai vùng mỗi ngày: khoảng 1,2 USD một tháng. Ghi vào `llm_usage` với người dùng `system`, loại `macro_summary`; trần `WYCKOFF_LLM_DAILY_BUDGET_USD` đã chạm thì dùng bản theo mẫu.

Lần chạy thử đầu với `max_tokens` 1.500: bản Thế giới đạt kiểm tra ngay lần đầu; bản Việt Nam bị cắt cả hai lần và về bản theo mẫu, nên tăng lên 3.000.

**CPI Mỹ 10/2026 chưa có:** BLS không công bố CPI tháng 10/2025 (chính phủ Mỹ đóng cửa), nên không tính được % so cùng kỳ của 10/2026. Thẻ và tóm tắt dừng ở 09/2026 cho tới khi có số 11/2026.

### Gemini theo vùng

Gemini từ chối gọi từ một số vùng: VM `eastasia` nhận `HTTP 400 ... "User location is not supported for the API use."` mỗi ngày (xem log `journalctl -u wyckoff-macro.service`), nên Tóm tắt kỳ này luôn rơi về bản theo mẫu mà job vẫn báo thành công. Từ 10/12/2026 địa chỉ gọi đặt được bằng `WYCKOFF_GEMINI_BASE_URL` (mặc định `https://generativelanguage.googleapis.com`, bỏ dấu `/` cuối): trỏ tới một điểm trung chuyển đặt ở vùng Gemini hỗ trợ, nhận `POST /v1beta/models/<model>:generateContent` và chuyển nguyên thân và header `x-goog-api-key` sang Google. Điểm trung chuyển không lưu khóa; khóa vẫn nằm trong Key Vault của VM.

Điểm trung chuyển nên là một dịch vụ nhỏ chuyển tiếp thuần (Azure Function, Container App hoặc Cloudflare Worker ở vùng Mỹ hay Nhật), không ghi thân yêu cầu vào log vì có số liệu vĩ mô và không có dữ liệu người dùng. Đặt biến vào Key Vault hoặc `.env` của container api rồi `docker compose -f docker-compose.azure.yml up -d`. Kiểm tra: `docker compose -f docker-compose.azure.yml exec -T api python scripts/sync_macro.py --summary-only`, dòng `tóm tắt <vùng>: đã ghi (LLM ...)` thay cho `theo mẫu`. Cách khác không cần trung chuyển: `WYCKOFF_MACRO_LLM=claude` dùng Claude.

## Lãi suất huy động

Thẻ "Lãi suất huy động 12 tháng" (`vn_deposit_12m`, 29/11/2026): bình quân lãi suất tiền gửi VND kỳ hạn 12 tháng niêm yết tại quầy của Vietcombank, BIDV, VietinBank, Agribank, %/năm, mỗi tháng một số. Thuộc nhóm Lãi suất & Thanh khoản của Tóm tắt kỳ này.

- **Nhập tay:** chưa có nguồn tự động ổn định (các bài báo tổng hợp lệch nhau, có bài lẫn chứng chỉ tiền gửi). Mỗi tháng nhập một số: `python scripts/sync_macro.py --manual vn_deposit_12m 2026-10 4,7 --published 2026-11-03`. Số là trung bình cộng bốn ngân hàng, lấy từ biểu lãi suất trên website của từng ngân hàng, ghi cùng ngày xem biểu làm ngày công bố.
- **Trên trang:** có trong danh mục thẻ thêm được (Tùy chỉnh), chưa nằm trong thẻ mặc định vì chưa có số lịch sử. Có số của vài tháng thì thêm vào `DEFAULTS` ở `wyckoff/macro_view.py` và Tóm tắt kỳ này sẽ tự dùng.
- Nguồn hiển thị: "Biểu lãi suất ngân hàng".

### Tóm tắt viết trên máy phát triển

VM `eastasia` bị Gemini từ chối (`HTTP 400 "User location is not supported for the API use."`, mỗi ngày trong log `wyckoff-macro.service`), nên Tóm tắt kỳ này trên VM luôn là bản theo mẫu. Máy ở Việt Nam gọi được Gemini, nên bước tốn tiền chạy ở đó và chỉ đẩy kết quả lên VM (từ 10/12/2026). Không mở cổng Postgres, không tạo tài nguyên Azure: dùng ssh đã có của `sync_cache.py`.

Luồng mỗi ngày giao dịch lúc 17:00, sau khi VM chạy `sync_macro.py` lúc 16:40:

1. `scripts/push_macro_summary.py` (máy phát triển) chạy `macro_summary_remote.py export` trên VM qua ssh: payload số liệu từng vùng, kèm cờ `up_to_date` (VM đã có bản LLM đúng model cho số liệu này thì bỏ qua, không gọi Gemini).
2. Gọi Gemini ngay trên máy này (`WYCKOFF_GEMINI_API_KEY`, `WYCKOFF_GEMINI_MODEL` trong `.env`), dùng `summarize` và `validate_summary` hiện có. Bản theo mẫu (Gemini lỗi, kiểm tra không đạt sau hai lần) không đẩy.
3. `macro_summary_remote.py import` trên VM dựng lại payload từ database của VM, kiểm tra lại mọi con số rồi mới lưu (`source = llm`, ghi token vào `llm_usage`, người dùng `system`). Bản có con số không có trong số liệu của VM bị từ chối: máy phát triển không được tin, nên tóm tắt luôn khớp số hiển thị.

Logic ở `wyckoff/macro_remote.py`; `tests/test_macro_remote.py` chạy cả hai phía bằng FakeClient và lệnh ssh giả.

**Phía VM.** Đặt `WYCKOFF_MACRO_LLM=remote` ở `.env` của container api rồi `docker compose -f docker-compose.azure.yml up -d`: `sync_macro.py` không gọi LLM nữa (hết 4 lần gọi lỗi mỗi ngày), chỉ viết bản theo mẫu khi số liệu đổi, và không ghi đè bản LLM đã đẩy lên khi số liệu chưa đổi (`same_numbers` so payload bỏ ngày xem). Số liệu đổi sau 17:00 thì trang dùng bản theo mẫu tới 17:00 hôm sau.

**Phía máy phát triển.** Tác vụ Task Scheduler thứ Hai–thứ Sáu 17:00, nhật ký `output\macro_summary.log`, bật chạy bù khi lỡ lịch (chạy PowerShell, sửa đường dẫn `python.exe`, địa chỉ VM nếu khác):

```powershell
$py = "C:\Users\Admin\AppData\Local\Programs\Python\Python312\python.exe"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -WorkingDirectory "C:\Backend Engineer\wyckoff_agent" -Argument "/c `"`"$py`" -X utf8 scripts\push_macro_summary.py --host azureuser@20.255.94.27 >> output\macro_summary.log 2>&1`""
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 17:00
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable
Register-ScheduledTask -TaskName "Wyckoff Macro Summary" -Action $action -Trigger $trigger -Settings $settings
```

Thử tay: `python scripts/push_macro_summary.py --host azureuser@<ip-VM> --dry-run` (viết và in, không đẩy). Thoát mã 1 khi có vùng không viết được hoặc bị VM từ chối, mã 2 khi không nối được VM.

**Khi máy tắt hoặc Gemini lỗi:** trang vẫn hiện bản theo mẫu của VM, không hỏng; Task Scheduler chạy bù khi máy bật lại. Token đo ngày 09/12/2026 với `gemini-3.6-flash`: mỗi vùng khoảng 2.300 token vào, 2.300–3.500 token ra (gồm token suy nghĩ), tức khoảng 100 nghìn token vào và 125 nghìn token ra mỗi tháng cho 2 vùng × 22 ngày. Giá Gemini chưa kiểm chứng ở `config/llm_prices.yaml` nên `llm_usage` chỉ ghi token; theo giá công khai thông thường của dòng flash thì dưới 0,5 USD mỗi tháng, rẻ hơn Claude (khoảng 1 USD).

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Kiểm tra nguồn | `scripts/check_macro.py`: lấy thử từng chuỗi, ghi kỳ mới nhất, giá trị, độ trễ. Đã chạy ngày 20/11/2026, kết quả ở mục [Kiểm tra nguồn](#kiểm-tra-nguồn) |
| 2. Dữ liệu | `wyckoff/macro.py` (danh mục chuỗi, `MacroStore`, migration), `wyckoff/macro_sources.py`, `scripts/sync_macro.py`, test không gọi mạng. Xong ngày 20/11/2026, mục [Dữ liệu](#dữ-liệu) |
| 3. API và giao diện | `wyckoff/macro_view.py`, `/api/macro`, `/api/macro/series/{key}`, tab Vĩ mô Việt Nam và Thế giới ([handoff-dashboard.md](handoff-dashboard.md#vĩ-mô-83)), khóa FRED qua Key Vault, lịch `wyckoff-macro.timer`. Xong ngày 20/11/2026 |
| 4. Diễn giải LLM | Khối Tóm tắt kỳ này: `wyckoff/agent/macro_summary.py`, bảng `macro_summaries`, viết trong `sync_macro.py`. Xong ngày 21/11/2026, mục [Tóm tắt kỳ này](#tóm-tắt-kỳ-này) |
| 5. Lịch công bố | `wyckoff/macro_calendar.py`, bảng `macro_calendar`, nguồn `lich` của `sync_macro.py`, khối Lịch công bố ở hai tab. Xong ngày 22/11/2026, mục [Lịch công bố](#lịch-công-bố) |

Phân quyền: trang vĩ mô mở cho mọi người dùng đã đăng nhập, không phân gói (chốt ở bước 3). Lịch công bố cũng không phân gói.
