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

Giao dịch khối ngoại ở tab VN-Index của trang Thị trường (#11, [data-source.md](data-source.md#khối-ngoại)).

### Thế giới

Từ 26/12/2026 (#84) số liệu Mỹ lấy từ cơ quan công bố; FRED còn cho CPI, việc làm, giá dầu, PCE lõi, GDP Mỹ và lịch công bố ([Nguồn gốc số liệu Mỹ](#nguồn-gốc-số-liệu-mỹ)).

| Chỉ số | Nguồn | Mã ở nguồn | Gộp theo năm |
|---|---|---|---|
| Lãi suất Fed | Fed New York | `EFFR` | Trung bình |
| Lợi suất trái phiếu Mỹ 3 tháng, 2 năm, 10 năm | Bộ Tài chính Mỹ | Daily Treasury Par Yield Curve, cột `3 Mo`, `2 Yr`, `10 Yr` | Trung bình |
| Chỉ số USD (rộng) | Fed | H.10, Nominal Broad Dollar Index | Giá trị cuối năm |
| EUR/USD, USD/CNY, USD/JPY | Fed | H.10 | Trung bình |
| CPI, CPI lõi Mỹ | FRED (số của BLS) | `CPIAUCSL`, `CPILFESL` (tính % so cùng kỳ) | Trung bình |
| Thất nghiệp Mỹ | FRED (số của BLS) | `UNRATE` | Trung bình |
| Việc làm phi nông nghiệp Mỹ (NFP) | FRED (số của BLS) | `PAYEMS` (thay đổi so tháng trước, nghìn việc làm) | Tổng |
| Dầu Brent, dầu WTI | FRED (số của EIA) | `DCOILBRENTEU`, `DCOILWTICO` | Trung bình |
| PCE lõi Mỹ | FRED (số của BEA) | `PCEPILFE` (tính % so cùng kỳ) | Trung bình |
| GDP Mỹ (quý so quý, năm hóa) | FRED (số của BEA) | `A191RL1Q225SBEA` (quý) | Trung bình |
| Chênh lệch lợi suất 10 năm − 2 năm, 10 năm − 3 tháng | Bộ Tài chính Mỹ | Tính từ hai kỳ hạn cùng ngày | Trung bình |

Chưa đưa vào: S&P 500, giá vàng LBMA, DXY. Các chuỗi này có chủ bản quyền riêng, cần xin phép trước. VIX, lãi suất ECB, giá đồng, quặng sắt đã bỏ ngày 26/12/2026 ([Bản quyền](#bản-quyền)).

### Bản quyền

Kiểm tra ngày 26/12/2026 (#84). Đây là cách đọc điều khoản của nhóm phát triển, không phải ý kiến pháp lý.

**Từng chuỗi** (`notes` của `fred/series` và `fred/series/release`, đọc cho cả 20 chuỗi đang dùng): bốn chuỗi ghi "Copyright" và đã bỏ khỏi đồng bộ, danh mục thẻ, Bản đồ nhiệt, Tác động. Bản kiểm tra ngày 22/11/2026 chỉ thấy `VIXCLS` vì ba chuỗi kia được thêm ngày 18/12/2026.

| Chuỗi FRED | Chỉ số | Chủ bản quyền |
|---|---|---|
| `VIXCLS` | VIX | CBOE |
| `ECBDFR` | Lãi suất tiền gửi ECB | ECB |
| `PCOPPUSDM`, `PIORECRUSDM` | Giá đồng, quặng sắt | IMF |

16 chuỗi còn lại là số của Fed (H.15, H.10), BLS, BEA và EIA, không ghi bản quyền. Test `test_khong_dung_chuoi_fred_co_ban_quyen` chặn việc thêm lại. Số cũ của bốn chuỗi vẫn nằm trong bảng `macro_observations`, không trang nào đọc ([dọn](#dọn-số-cũ-của-fred)).

Chưa kiểm tra: số Việt Nam lấy thẳng từ API của IMF (`vn_usd_avg`, lịch sử CPI, xuất nhập khẩu, tỷ giá trung tâm) theo điều khoản riêng của IMF, không qua FRED.

**Điều khoản FRED** ([pháp lý](https://fred.stlouisfed.org/legal/), [FRED API](https://fred.stlouisfed.org/docs/api/terms_of_use.html)) áp dụng cho cả chuỗi không có bản quyền, nay còn liên quan tới 8 chuỗi (CPI, CPI lõi, thất nghiệp, việc làm, Brent, WTI, PCE lõi, GDP Mỹ) và lịch công bố:

| Điều khoản | Hệ thống hiện nay |
|---|---|
| Cấm lưu, đệm nội dung FRED hoặc đưa vào database khác khi chưa có văn bản đồng ý | **Chưa đạt** với 8 chuỗi và lịch còn lại; số cũ của các chuỗi đã chuyển nguồn chờ [dọn](#dọn-số-cũ-của-fred) |
| Dùng cho thương mại phải có văn bản đồng ý | Chưa thu phí thật; phải xử lý trước giai đoạn 3 |
| Cấm dùng để phát triển, huấn luyện phần mềm học máy, LLM | Không huấn luyện. Tóm tắt kỳ này đưa số lấy qua FRED (giá dầu, CPI Mỹ) cho LLM lúc chạy, điều khoản không nói rõ trường hợp này |
| Dẫn link điều khoản FRED API, ghi trong điều khoản của mình là người dùng đồng ý theo | Đã có link; văn bản pháp lý (`config/legal/`) chưa ghi |

**Thông báo bắt buộc** ở `components/macro/story/SourceNotice.tsx`, cuối hai trang Vĩ mô, mọi tab; câu tiếng Anh giữ nguyên văn:

| Nguồn | Điều khoản đọc ngày 26/12/2026 | Hệ thống |
|---|---|---|
| FRED | Hiện câu không được Fed St. Louis bảo chứng, chứng nhận | Có |
| [Fed New York](https://www.newyorkfed.org/privacy/termsofuse) | Cho tải, lưu, dùng cả mục đích kinh doanh; lãi suất tham chiếu phải kèm đúng câu miễn trừ của họ | Có, điền tên EFFR và Paper2Pro |
| [BLS](https://www.bls.gov/developers/termsOfService.htm) | Hiện câu "BLS.gov cannot vouch for..." và ngày lấy số | Đã bỏ ngày 27/12/2026 vì trang không còn số lấy thẳng từ BLS ([BLS chặn VM](#bls-chặn-vm)); dùng lại nguồn `bls` thì phải hiện lại câu này kèm ngày lấy số |
| Fed (Board) | Thuộc phạm vi công cộng trừ khi ghi khác, đề nghị ghi nguồn | Ghi nguồn "Fed (H.10)" |
| Bộ Tài chính Mỹ | Trang chính sách không có mục bản quyền; số liệu của cơ quan liên bang | Ghi nguồn "Bộ Tài chính Mỹ" |

### Nguồn gốc số liệu Mỹ

Bốn nguồn không cần khóa, bộ tách số ở `wyckoff/macro_sources.py`; ba nguồn đầu chạy hằng ngày:

| Nguồn trong `sync_macro.py` | Địa chỉ | Ghi chú |
|---|---|---|
| `treasury` | `home.treasury.gov`, CSV mỗi năm một file | Đầu tháng 1 file năm mới chưa có (404) thì dùng năm trước |
| `nyfed` | `markets.newyorkfed.org`, API theo khoảng ngày | Chỉ có ngày làm việc |
| `fed` | `federalreserve.gov/releases/h10/`, trang lịch sử từng đồng tiền | Cập nhật mỗi thứ Hai, số tới thứ Sáu tuần trước |
| `bls` | `api.bls.gov`, API v1 | Tối đa 25 lượt mỗi ngày, 10 năm mỗi lượt. Không chạy hằng ngày ([BLS chặn VM](#bls-chặn-vm)) |

- **Không dùng gói CSV của Data Download Program** (H.15, H.10): Fed báo gỡ gói tải sẵn ngày 31/03/2027 và bỏ cả trang ngày 01/07/2027 ([thông báo](https://www.federalreserve.gov/data/data-download-fred-information.htm)). Vì vậy lợi suất lấy từ Bộ Tài chính Mỹ, lãi suất Fed lấy từ Fed New York.
- **Đối chiếu ngày 26/12/2026** trên bản sao database, `sync_macro.py --backfill 2015 --source treasury nyfed fed bls`: 24.518 kỳ từ 2015, gồm 24.475 kỳ đã có qua FRED đều trùng số và 43 kỳ mới hơn.
- **Ngày nghỉ:** FRED chép lãi suất Fed của ngày làm việc liền trước sang ngày nghỉ, Fed New York thì không. Sau khi dọn số cũ, bình quân tháng của lãi suất Fed tính trên ngày làm việc.
- **Đổi nhãn nguồn:** kỳ đã lưu qua FRED mà trùng số nguồn gốc thì `MacroStore.save` chỉ đổi nguồn thành nơi công bố, giữ số và ngày công bố.

Chưa chuyển: Brent, WTI cần khóa miễn phí của [EIA](https://www.eia.gov/opendata/register.php) (chưa rõ giá giao ngay có lấy từ bên thứ ba không, phải kiểm tra trước); PCE lõi, GDP Mỹ cần khóa miễn phí của [BEA](https://apps.bea.gov/API/signup/). Lãi suất ECB có thể thêm lại từ ECB Data Portal (cho dùng cả thương mại nếu ghi nguồn; máy phát triển đang lỗi chứng chỉ khi gọi API). Giá đồng, quặng sắt chưa có nguồn xác nhận được giấy phép.

#### BLS chặn VM

Ngày 27/12/2026, `api.bls.gov` trả 403 "Access Denied" cho VM Azure; cùng đoạn code chạy trên máy phát triển thì lấy được. Bốn chuỗi CPI, CPI lõi, thất nghiệp, việc làm vì vậy tạm quay về FRED (người dùng chọn cùng ngày), chấp nhận còn vướng điều khoản lưu trữ của FRED tới khi có cách khác.

Bộ lấy số BLS vẫn giữ: `sync_macro.py --source bls` và `check_macro.py --source bls` chạy được trên máy không bị chặn. Hướng dứt điểm là lấy số trên máy phát triển rồi đẩy lên VM, giống [Tóm tắt viết trên máy phát triển](#tóm-tắt-viết-trên-máy-phát-triển); chưa làm.

#### Dọn số cũ của FRED

Làm một lần cho mỗi database sau khi cập nhật code, theo thứ tự. Bước 3 dừng, không xóa gì nếu nguồn gốc chưa có đủ lịch sử (chưa chạy bước 1). Bước 3 xóa hẳn, không lấy lại được nếu không có bản sao lưu ([backup.md](backup.md)).

```bash
python scripts/sync_macro.py --backfill 2015 --source treasury nyfed fed       # 1. lấy lại lịch sử, đổi nhãn nguồn
python scripts/sync_macro.py --purge-fred --dry-run                            # 2. đếm số còn lại lấy qua FRED
python scripts/sync_macro.py --purge-fred                                      # 3. xóa
```

Bước 2 trên bản sao ngày 26/12/2026 còn 9.061 dòng: VIX 3.041, lãi suất ECB 4.369, giá đồng 143, quặng sắt 143, lãi suất Fed ngày nghỉ 1.365. Nếu một kỳ từng bị sửa số, bản công bố cũ lấy qua FRED cũng bị xóa.

## Giao diện

| Khối | Nội dung |
|---|---|
| Tóm tắt kỳ này | 4 ý do LLM viết từ các chỉ số trong `SUMMARY_CARDS` (Lãi suất & Thanh khoản, Tiền tệ & Tỷ giá, Tăng trưởng & Thương mại, Lạm phát & Sự kiện sắp tới), mỗi ý nêu 1–2 con số đắt giá rồi giải thích ý nghĩa bằng lời đời thường, kèm nhãn Tích cực, Thận trọng, Ổn định hoặc Sự kiện. Mọi con số đã kiểm tra; không dùng được LLM thì hiện bản theo mẫu. Chưa có bản nào thì không hiện khối (xem [Tóm tắt kỳ này](#tóm-tắt-kỳ-này)) |
| Thẻ chỉ số | Giá trị, kỳ số liệu, thay đổi so với kỳ trước, đường diễn biến 24 kỳ, một dòng mô tả do code tính ("Tăng 4 tháng liên tiếp", "Cao nhất 3 tháng"), nguồn. Bấm thẻ để chọn chỉ số cho biểu đồ. Nhãn **Mới** cạnh tên khi số mới nhất vừa công bố trong 10 ngày (ngày công bố và 9 ngày sau, `NEW_DAYS`, cờ `fresh` của `/api/macro` do `is_new` ở `wyckoff/macro_view.py` tính, cũng hiện ở tiêu đề biểu đồ). Chuỗi theo ngày (tỷ giá, liên ngân hàng, thị trường Mỹ) không có nhãn vì đổi mỗi ngày; số bị sửa công bố lại thì thẻ có nhãn lại |
| Bố cục thẻ | Việt Nam mặc định 10 chỉ số (từ 05/12/2026, thêm PMI sản xuất và Nhập khẩu), Thế giới 7 (từ 26/12/2026). Ở tab con Chỉ số, danh sách bên trái và khung biểu đồ bên phải cao bằng nhau, 10 dòng vừa một màn hình 1440 × 900. Nút **Tùy chỉnh** ở đầu danh sách: thêm chỉ số từ danh mục của tab, bỏ (giữ ít nhất một), đổi chỗ bằng ↑ ↓, **Khôi phục mặc định**. Lưu theo tài khoản ngay sau mỗi thao tác (xem [Bố cục thẻ](#bố-cục-thẻ)). Trên trang Thế giới, Tổng quan hiện tối đa 8 thẻ, ưu tiên chỉ số ghim. Nút Tùy chỉnh ở Tổng quan mở trình sửa chung trong tab Chỉ số, cho phép sửa cả những thẻ ngoài lưới. Khôi phục mặc định áp dụng cho cả danh sách. |
| Biểu đồ | Chỉ số đang chọn. Khoảng thời gian: 12 tháng, 3 năm, 5 năm, 10 năm hoặc Từ tháng – Đến tháng. Cách xem: **Theo tháng** (đường) hoặc **Theo năm** (cột, gộp theo `year_agg` của chỉ số; năm chưa đủ kỳ trong khoảng tô màu nhạt, giá trị hiện khi rê chuột; GDP theo năm là cột quy mô tỷ USD ở trục trái cùng đường % ở trục phải, xem [Quy mô GDP](#quy-mô-gdp-tỷ-usd)) |
| Bốn ô số | Trong khoảng đã chọn: kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi từ đầu đến cuối khoảng. Theo năm chỉ tính năm đủ kỳ |
| Lịch công bố | Sắp công bố trong 60 ngày tới (ngày chính thức hoặc ước tính theo lịch quen thuộc của cơ quan công bố) và số vừa công bố trong 30 ngày qua; không có số dự báo (xem [Lịch công bố](#lịch-công-bố)) |

- Thẻ và biểu đồ dùng màu trung tính, không tô xanh/đỏ theo chiều tăng giảm: CPI hay tỷ giá tăng không tự nó là tốt hay xấu.
- Số hiển thị kiểu Việt Nam qua `lib/format.ts`. Thay đổi của chỉ số tính bằng % ghi theo điểm phần trăm (`+0,35 điểm`).
- Số liệu theo quý (GDP) giữ nguyên trong ba tháng của quý khi xem theo tháng.

### Vĩ mô 2.0

Bản hiện hành từ 23/12/2026, mockup duyệt cùng ngày: [Mockup Vĩ mô 2.0](https://claude.ai/artifact/6sDtfS7MzFaWPiGws5K1X6) (riêng tư). Hai trang Việt Nam và Thế giới dùng chung một khung, nên các bản V3–V5.1, V1.0–V1.1 và Vòng 4 bên dưới chỉ còn là lịch sử: giao diện của các bản đó đã thay, cách tính trong server còn dùng ở chỗ nào thì mục này dẫn tới.

**Đầu trang** (`components/macro/story/MacroHeader.tsx`): hai hàng. Hàng tên: tên trang, ngày cập nhật, kỳ công bố kế tiếp (bấm mở tab Lịch), tình trạng dữ liệu ("8/11 đúng lịch, 3 chậm"), nút góp ý; hàng này cuộn đi. Hàng điều hướng: năm tab giống nhau (Tổng quan, Chỉ số, Bản đồ nhiệt, Tác động, Lịch) và công tắc Việt Nam / Thế giới ở cuối hàng, luôn ghim. Màn hẹp: công tắc nằm dưới tên trang, chỉ hàng tab ghim.

**Tab Tổng quan**, từ trên xuống:

| Khối | Việt Nam | Thế giới |
|---|---|---|
| Kết luận | Một câu về tăng trưởng và lạm phát, đoạn dẫn nêu số (điện thoại bỏ đoạn dẫn, dải KPI đã có đúng các số đó) | Một câu theo phân vị 5 năm, đoạn dẫn, biến động một tháng |
| Dải KPI | Bốn trụ cột của `macro_insights.pillars`: trạng thái, số chính, thay đổi, kỳ dữ liệu, đường diễn biến, chỉ số thứ hai | Không có |
| Biểu đồ mở đầu | Chu kỳ tăng trưởng và lạm phát: bốn vùng, đường đi 12 quý, tua từng quý | Mọi chỉ số trên thang phân vị 5 năm 0–100, bấm chấm để mở biểu đồ |
| Nhóm ngành | Cạnh bản đồ chu kỳ: các ngành đang có yếu tố vượt ngưỡng, kèm yếu tố, chiều, lý do; bấm mở chuỗi tác động | Khối Kênh tác động rút gọn, bấm dòng sang tab Tác động |
| Các chỉ số chính | Bảng theo thẻ của người dùng; chọn dòng thì hiện diễn biến 24 kỳ bên cạnh (màn hẹp: ngay dưới dòng). Cột vị trí trong 24 kỳ | Như bên trái, cột vị trí trong 5 năm |
| Biểu đồ theo chủ đề | Xuất nhập khẩu và cán cân 24 tháng | Lãi suất tái cấp vốn so với Fed; lợi suất Mỹ 3 tháng, 2 năm, 10 năm hôm nay so với một năm trước |
| Lịch | Ba kỳ vừa công bố, ba kỳ sắp tới | Như bên trái |

Tổng quan Việt Nam làm lại ngày 27/12/2026 để đọc được tình hình trong vài giây, chỉ đổi giao diện, không đổi API:

- **Dải KPI** (`vn/KpiStrip.tsx`): trạng thái (Tăng tốc, Hạ nhiệt...) do server chọn, rê chuột xem cách tính. Trụ cột không theo thẻ người dùng ghim; trụ cột chưa có số nào thì API bỏ, dải còn lại chia đều số ô. Số chậm cập nhật ghi ngày số dừng thay cho thay đổi, đường diễn biến màu xám.
- **Chu kỳ** (`vn/CycleMap.tsx`): trung vị 20 quý của GDP và CPI chia khung thành bốn vùng. Tên vùng chỉ nói vị trí (tăng nhanh hay chậm, lạm phát cao hay thấp), không gọi là phục hồi, quá nóng hay đình lạm vì chưa có quy tắc nào đủ căn cứ cho kết luận đó. Vùng của quý đang xem được tô, mũi tên chỉ chiều đi, quý càng xa càng mờ.
- **Nhóm ngành** (`vn/SectorPulse.tsx`): lấy nguyên các ô của tab Tác động (`/api/macro/impact`, cùng một lần tải). Một ngành có nhiều yếu tố thì hiện đủ, không gộp thành điểm; thứ tự ngành cố định, không phải xếp hạng.

Bản đồ nhiệt là một tab riêng (`?muc=ban-do-nhiet`; đường dẫn cũ `?muc=chi-so&xem=ban-do-nhiet` vẫn mở được, `macroTabOf`). Bốn tab Chỉ số, Bản đồ nhiệt, Tác động, Lịch dùng chung component cho hai trang, tải số liệu riêng khi mở tab lần đầu. Mockup duyệt ngày 23/12/2026 trên cùng canvas.

#### Chỉ số

`IndicatorLab.tsx`, `IndicatorList.tsx`, `LabChart.tsx`; số liệu ở `wyckoff/macro_lab.py`.

- **Danh sách:** tìm, ghim (Việt Nam lưu theo tài khoản, Thế giới lưu ở trình duyệt), Tùy chỉnh thẻ ngay trong danh sách. Màn hẹp thành ô chọn.
- **Biểu đồ:** 1, 3, 5 (mặc định), 10 năm hoặc tất cả (`?khoang=1y|3y|10y|all`); trung vị, đỉnh và đáy của khoảng. Mức điều hành vẽ bậc thang. Chuỗi ngày gộp theo tháng, tháng chưa hết ghi "tạm tính".
- **So với:** một chỉ số khác hoặc VN-Index, vẽ ở ô riêng bên dưới cùng trục thời gian, không dùng hai trục tung. Danh sách chỉ gồm chuỗi có ít nhất 13 kỳ (`comparable`).
- **Vị trí trong khoảng, các kỳ gần nhất, Đọc chỉ số này:** câu chữ và phần trăm do server tính. Có tải CSV và toàn màn hình.

#### Bản đồ nhiệt

`HeatMap.tsx`, `wyckoff/macro_heat.py`. Mỗi hàng một chỉ số, mỗi ô một tháng (GDP một quý), 60 tháng.

- **Mức cao thấp:** hạng của kỳ trong 60 tháng tính tới chính ô đó, bảy bậc; vùng cao từ 80%, vùng thấp từ 20% trở xuống. Dưới 12 kỳ thì ô nét đứt.
- **Mức thay đổi:** thay đổi so với kỳ liền trước, chia cho độ lớn thay đổi thường gặp của chính chỉ số. Kỳ liền trước thiếu số thì không so.
- Không ô nào dùng số về sau. Màu xanh dương và cam (`--color-heat-*`) chỉ nói cao, thấp, không nói tốt, xấu.
- Câu tiêu đề đếm chỉ số ở vùng cao, bỏ chỉ số đang chậm cập nhật.
- Chú giải là thang bảy bậc có tên vùng và mốc giữa hai bậc (`SCALE`); đổi mốc ở `level_of`, `move_of` thì sửa cả ở đây.
- Kỳ mới nhất đóng khung xanh. Cột bên phải là ô của kỳ đó phóng to, cùng màu bậc; số chậm cập nhật chỉ có viền đứt.

#### Tác động

`ImpactMatrix.tsx`, `wyckoff/macro_impact.py`. Trên là chuỗi ba chặng nối bằng mũi tên: nguyên nhân (điều đã xảy ra), tác động (truyền qua, dẫn tới), nhóm ngành (chạm tới ngành), kèm điều kiện làm đánh giá đổi; dưới là bảng 12 nhóm ngành và 9 yếu tố (26/12/2026 bỏ VIX, giá đồng, quặng sắt và ngành Thiết bị điện vốn chỉ gắn với giá đồng, #84). Thứ tự ngành cố định, không phải xếp hạng.

Yếu tố chưa vượt ngưỡng hiện vòng tròn, số chậm cập nhật hiện dấu hỏi. Chiều tác động lấy từ bảng cố định `LINKS`, là cơ chế kinh tế thường gặp chứ không phải kết quả kiểm định. Yếu tố đi xuống thì chiều ngược lại; lãi suất điều hành giữ nguyên ghi "hai chiều". Tỷ giá, USD/CNY đi lên nghĩa là VND, nhân dân tệ yếu đi.

| Ngành | Yếu tố đi lên thì |
|---|---|
| Ngân hàng | Hai chiều: Lãi suất, Lãi suất Fed, Lợi suất Mỹ |
| Chứng khoán | Áp lực: Lãi suất, Lãi suất Fed, Lợi suất Mỹ |
| Bất động sản | Áp lực: Lạm phát, Lãi suất, Lãi suất Fed, Lợi suất Mỹ |
| Khu công nghiệp | Hỗ trợ: Tăng trưởng |
| Thép | Áp lực: Tỷ giá, Chỉ số USD, USD/CNY |
| Xây dựng, vật liệu | Hỗ trợ: Tăng trưởng |
| Bán lẻ, tiêu dùng | Áp lực: Lạm phát; Hỗ trợ: USD/CNY |
| Dệt may, thủy sản, gỗ | Hỗ trợ: Tỷ giá, Chỉ số USD; Hai chiều: USD/CNY |
| Vận tải, logistics | Hỗ trợ: Tăng trưởng; Áp lực: Dầu Brent |
| Hàng không | Áp lực: Tỷ giá, Chỉ số USD, Dầu Brent |
| Dầu khí | Hỗ trợ: Dầu Brent |
| Hóa chất, nhựa, phân bón | Áp lực: Tỷ giá, Chỉ số USD, Dầu Brent |

#### Lịch

`Agenda.tsx`, `wyckoff/macro_agenda.py`. Dòng thời gian hai làn Việt Nam và Mỹ (từ 30 ngày trước, ẩn ở màn hẹp), danh sách sắp công bố 60 ngày và vừa công bố 30 ngày. Bấm một dòng sắp công bố để xem ý nghĩa và 12 kỳ gần nhất. Sự kiện lớn (`big` của API: lãi suất, lạm phát, GDP, việc làm) có vạch, nhãn, chữ và chấm to hơn các sự kiện còn lại. Hai ô chọn: kèm lịch khu vực kia, chỉ sự kiện lớn. Theo dõi chỉ đánh dấu trên trình duyệt. Quy tắc ngày ở [Lịch công bố](#lịch-công-bố).

#### Trợ năng và test

Mỗi biểu đồ có chữ đọc được bằng trình đọc màn hình và điều khiển được bằng phím mũi tên. Đường thứ hai luôn là nét đứt kèm nhãn vì hai màu `macro`, `macro-cmp` khó phân biệt với người mù màu ở giao diện tối. Test giao diện: `tests_ui/test_macro_story_ui.py`.

### Vĩ mô Việt Nam (bản nâng cấp 18/12/2026)

Trang `/thi-truong/vi-mo` dùng `web/components/macro/vn/` (`MacroVnView.tsx`); trang Thế giới giữ `MacroView.tsx` như bảng
trên. Banner Dự Đoán Phiên Mai không hiện ở trang này (`MacroPulseBanner.tsx`) để màn đầu dành cho số liệu.

| Tab | Nội dung |
|---|---|
| Tổng quan | **Bức tranh vĩ mô**: 4 trụ cột (tăng trưởng, lạm phát, tiền tệ và thanh khoản, tỷ giá và thương mại), mỗi trụ một chỉ số đại diện, trạng thái kèm cách tính (rê chuột), đường diễn biến, một câu nêu số và mốc so sánh, chỉ số phụ, phần "Diễn giải chi tiết" lấy ý cùng chủ đề của Tóm tắt kỳ này. **Điểm nhấn** (tối đa 5) cạnh **Sắp công bố**. **Chỉ số kinh tế chính**: thẻ các chỉ số đã ghim, số chính và đơn vị nhỏ, thay đổi so với kỳ trước và cùng kỳ năm trước, đường 24 kỳ có dải khoảng 12 tháng (rê chuột xem kỳ, số), ngưỡng 50 của PMI, nhãn trạng thái dữ liệu, sao bỏ ghim. **Tác động tới thị trường và nhóm ngành**: cơ chế thường gặp theo trạng thái trụ cột. **Nguồn dữ liệu** kèm ngày công bố mới nhất từng nguồn |
| Chỉ số | Cột trái: ô tìm (không dấu cũng được), nhóm Đã ghim (đổi thứ tự ↑ ↓) và ba nhóm thu gọn được (nhớ trong trình duyệt), đủ 14 chỉ số của danh mục (`extra` của `/api/macro`), sao để ghim lên Tổng quan. Khung phải: nguồn, kỳ dữ liệu, ngày công bố, tần suất; 1N, 3N, 5N, 10N, Tất cả, khoảng tự chọn, theo tháng / năm, so sánh với VN-Index hoặc chỉ số khác (trục trái), Base 100, đặt lại khung, toàn màn hình, PNG, CSV; báo khi khoảng chọn dài hơn lịch sử đã lưu (`shown.truncated`); 5 ô số (kỳ cuối, cao nhất, thấp nhất, bình quân, thay đổi, đều theo kỳ thực có số); bảng số liệu có ngày công bố từng kỳ |
| Lịch công bố | Bảng nhóm theo ngày: giờ, sự kiện (kỳ, nguồn, lịch chính thức hay ngày ước tính), mức tác động, kỳ trước, dự báo, thực tế, chênh lệch. Lọc hôm nay, tuần này, tháng này, mức tác động, nhóm chỉ số. Đếm ngày tới kỳ công bố; kỳ quá ngày dự kiến chưa có số ghi rõ |

Kiểu biểu đồ theo bản chất số liệu (`macroChartKind`, `web/lib/macro.ts`): lãi suất điều hành bậc thang, tỷ giá vùng,
GDP và xuất nhập khẩu cột, cán cân cột hai phía quanh 0 (thâm hụt màu `macro-low`), PMI đường quanh ngưỡng 50 (dưới 50 màu
`macro-low`), CPI và chỉ số khác đường kèm đường bình quân của khoảng đang xem.

Quy tắc số liệu (server tính, giao diện chỉ hiển thị):

- `card` (`wyckoff/macro_view.py`) thêm `yoy` (so cùng kỳ năm trước; chuỗi ngày so ngày gần nhất trong 7 ngày, không có
  thì số cuối cùng tháng năm trước, `period` là ngày thật được so), `range12`, `age_days`, `stale` (chuỗi theo ngày quá 7
  ngày chưa có số mới, trừ lãi suất điều hành), `spark_periods`.
- `late` (`macro_calendar.mark_late`): kỳ đã qua ngày công bố dự kiến mà chưa có số; thẻ, trụ cột hiện "Chậm cập nhật",
  hàng tab đếm số chỉ số chậm. Chuỗi chậm không lên Điểm nhấn.
- Lãi suất điều hành: "Hiệu lực từ 19/06/2023" và nhãn "Đang hiệu lực"; thay đổi là "lần đổi trước" (kèm bps), không
  hiện như thay đổi tháng này.
- Lịch: "Kỳ trước" chỉ kèm cho kỳ liền sau kỳ mới nhất (kỳ xa hơn thì kỳ trước của nó chưa công bố); Dự báo luôn trống.
- `series` thêm `shown`, `stats.avg`, `stats.n`, `published` theo kỳ, `overlay` (`?overlay=vnindex|<mã>`, VN-Index là giá
  đóng cửa phiên cuối tháng từ `cache/VNINDEX_1D.csv`) và `idx` khi `?base100=true`.
- `wyckoff/macro_insights.py`: trụ cột (`pillars`), điểm nhấn (`highlights`: vượt ngưỡng, lãi suất điều hành vừa đổi 5
  điểm; cao nhất / thấp nhất 24 kỳ 4; biến động lớn hơn 2 lần độ lệch chuẩn 24 kỳ, đảo chiều sau ít nhất 3 kỳ 3; số mới 2),
  kênh tác động (`CHANNELS`, chỉ cơ chế, không mã cổ phiếu). Chỉ vùng Việt Nam (`insights` của `/api/macro`).

#### Chưa làm (backlog)

| Việc | Lý do |
|---|---|
| Lãi suất OMO, tăng trưởng tín dụng, M2, FDI, IIP, giải ngân đầu tư công, lợi suất trái phiếu chính phủ | Chưa có bộ tách số và nguồn ổn định trong `macro_sources.py`; liên ngân hàng 1 tuần, 1 tháng, lãi suất huy động đã có chỗ nhưng chưa có số |
| PMI trước 11/2024 | `PMI_HISTORY` nhập tay mới có 24 tháng; cần chép số S&P Global đã công bố, không tự điền |
| Cột Dự báo của lịch, giờ công bố của Cục Thống kê | Chưa có nguồn dự báo hay giờ chính thức được kiểm chứng |
| Nhắc lịch công bố, cảnh báo khi chỉ số vượt ngưỡng người dùng đặt | Cần bảng ngưỡng theo người dùng và job gửi (dùng lại `wyckoff/notifications.py`, `send_alerts.py`); chưa thiết kế |
| "Có gì mới từ lần trước" lưu theo tài khoản | Bản V3 lưu kỳ đã xem trong trình duyệt (`localStorage`), đổi máy thì mất; lưu ở server cần cột mới trong `user_settings` |
| Mức lạm phát mục tiêu trên biểu đồ CPI | Cần ghi mục tiêu Quốc hội từng năm kèm nguồn văn bản |
| Chu kỳ kinh tế, chấm điểm sức khỏe vĩ mô | Cần phương pháp đăng ký trước và kiểm định, không chấm điểm cảm tính |
| Cột nhóm xuất khẩu cạnh nhập khẩu trên cùng biểu đồ | Lightweight Charts không có cột nhóm; hiện so sánh bằng chuỗi thứ hai dạng đường |
| So nhanh CPI với Tín dụng, Lãi suất với Tín dụng | Chưa có chuỗi tín dụng; ô So nhanh chỉ hiện chuỗi đã có số |
| Tỷ giá trung tâm, liên ngân hàng tự động ở máy phát triển | Trang NHNN chặn bằng tường lửa ("Request Rejected", rồi thử thách JavaScript chống bot); không vượt. `macro_sync_status` ghi `failed`, giao diện hiện "Đồng bộ thất bại". Trạng thái trên VM chưa kiểm (18/12/2026). Nhập tay bằng `sync_macro.py --manual` khi cần |
| Ngày công bố đúng của số lấy từ văn bản bài | Đồng bộ hằng ngày ghi ngày lấy được số (`fetched`), có thể muộn hơn ngày Cục Thống kê đăng vài ngày; an toàn với look-ahead. Lịch ghi "Ngày hệ thống có số" thay cho "Lịch chính thức" |
| Bảng số liệu đặt cạnh biểu đồ dưới 1600px | Không đủ chỗ; dưới 1600px bảng vẫn mở bên dưới biểu đồ |
| Liên kết nhóm ngành ở mục tác động | Chưa có trang ngành; nhóm ngành là nhãn |
| Macro × VN-Index theo độ trễ, cảnh báo vĩ mô cá nhân | Chưa có hạ tầng tương quan đăng ký trước, bảng ngưỡng theo người dùng; không mở rộng phạm vi V4 |

#### Bản V3 (18/12/2026)

**Nguyên nhân số liệu "lùi ngày".** Code không đọc ngược kỳ (`series_as_of` lấy số đã công bố tới hôm nay). Ảnh chụp có
CPI T10, PMI T10, tỷ giá 20/11 là do chạy trên Postgres của máy phát triển, lần đồng bộ cuối 20–22/11/2026, trong khi
production đồng bộ hằng ngày. Khi đồng bộ lại máy này lộ thêm ba lỗi nguồn:

1. Bài CPI tháng 11 của Cục Thống kê nằm ở chuyên mục `/tin-tuc-thong-ke/`, bộ lọc link cũ không nhận. Đã sửa:
   `nso_cpi_articles` nhận mọi chuyên mục, sắp theo tháng của bài; file Excel lỗi thì đọc câu mở đầu bài
   (`parse_nso_cpi_text`, tháng trong câu phải đúng tháng trước tháng của bài, sai thì báo lỗi, không đoán).
2. `fetch_nso` trước đây hỏng một phần là bỏ cả nguồn. Nay CPI, báo cáo tháng, xuất nhập khẩu, GDP độc lập: phần lỗi ghi
   log, phần còn lại vẫn ghi; chỉ báo lỗi khi mọi phần đều hỏng.
3. PMI là bảng nhập tay (`PMI_HISTORY`), số tháng 11 phải nhập bằng `--manual`. Các nguồn báo chí ghi PMI T11/2026 là
   52,1 điểm (VCCI, VOV); nếu production đang hiện 52,00 thì cần soát lại số đã nhập.

**Độ mới theo tần suất** (`freshness` trong `card`, `wyckoff/macro_view.py`): `effective` (lãi suất điều hành), `stale`
(chuỗi ngày quá `STALE_DAYS`), `late` (đã qua cuối kỳ kế tiếp + độ trễ công bố thường lệ của chuỗi + `GRACE_DAYS`: tháng
7 ngày, quý 10 ngày), `new` (vừa công bố), `current`. Kèm `expected` (ngày kỳ sau thường công bố) và `next_period`.
Chuỗi `late`, `stale` không lên Điểm nhấn mà vào danh sách `waiting` ("Đang chờ số mới") của `insights`.

**So sánh hai chuỗi** (`VnChart.tsx`): chuỗi chính và chuỗi so sánh đều là đường, hai màu; cùng đơn vị thì chung trục,
khác đơn vị thì trục trái cho chuỗi so sánh; chú giải bấm để ẩn, hiện từng chuỗi; con trỏ hiện số cả hai chuỗi, chuỗi
khác tần suất lấy kỳ gần nhất không sau kỳ đang trỏ và ghi kỳ của nó. `overlay.overlap` = số tháng hai chuỗi cùng có
số; 0 thì báo không có kỳ chung. So sánh nhớ theo chỉ số chính: đổi chỉ số thì về "Không so sánh".

**Base 100** chỉ cho chuỗi mức (`can_rebase`: `change == "pct"`, như tỷ giá, kim ngạch, VN-Index), mốc là tháng đầu
cùng có số của hai chuỗi. CPI, PMI, GDP, lãi suất, cán cân không đổi được: API trả 422, ô Base 100 khóa kèm lý do.

**Đặt theo tháng công bố** (`?align=published`, chỉ khi so với VN-Index, chuỗi tháng hoặc quý): mỗi số nằm ở tháng nó
được công bố (`data_period` giữ kỳ gốc) để không so số vĩ mô với giá trước khi thị trường biết số đó.

**Khoảng thời gian**: `history` (`{first, n}`) của thẻ cho biết lịch sử đã lưu; nút khoảng dài hơn bị khóa kèm lý do,
đang chọn khoảng đó thì hiện toàn bộ lịch sử và ghi rõ (PMI mới có từ 11/2024). Bộ chọn khoảng một nút (Từ, Đến, Áp
dụng) thay hai ô tháng năm. Ô số: Cuối khoảng (khác số Mới nhất ở dải đầu khung), Cao nhất, Thấp nhất, Bình quân, Thay
đổi trong khoảng, kèm vị trí cuối khoảng giữa thấp nhất và cao nhất.

**Thẻ mặc định** từ 18/12/2026: GDP, CPI, PMI, Tỷ giá trung tâm, Lãi suất tái cấp vốn, Xuất khẩu, Nhập khẩu, Cán cân
thương mại (`DEFAULTS["vn"]`). Bố cục người dùng đã lưu giữ nguyên. Tóm tắt kỳ này vẫn dùng 10 chỉ số cũ
(`SUMMARY_CARDS`) để bản do LLM viết không đổi phạm vi. Thẻ không có số không hiện (ghi tên bên dưới); thẻ mới một kỳ
hiện số và ghi chú thay cho biểu đồ; lãi suất điều hành hiện số tháng giữ nguyên và lần điều chỉnh gần nhất.

**Lịch**: ba nhóm Sắp công bố, Quá lịch dự kiến (đang chờ số), Đã công bố; bộ đếm Hôm nay, 7 ngày tới, Tác động cao
sắp tới, Chờ cập nhật dùng làm bộ lọc nhanh; bỏ cột Dự báo, Chênh lệch (không có nguồn), thêm Thay đổi so kỳ trước; làm
nổi sự kiện tác động cao gần nhất; bấm dòng mở ngăn chi tiết (ngày chính thức hay ước tính, nguồn, ghi chú lịch, diễn
biến, các kỳ gần nhất, nút mở biểu đồ). Chưa có nút nhắc lịch: backend chưa hỗ trợ.

**Có gì mới từ lần xem trước**: kỳ mới nhất của từng chỉ số lưu ở `localStorage` (`macro-vn-visit`, không gửi server);
lần sau mở trang, dải đầu Tổng quan liệt kê chỉ số có kỳ mới và số kỳ công bố trong 7 ngày.

#### Bản V4 (18/12/2026)

**Nguyên nhân 5 chỉ số chậm** (tỷ giá trung tâm 20/11, liên ngân hàng 19/11, xuất khẩu, nhập khẩu, cán cân T10):

| Chỉ số | Nguyên nhân | Xử lý |
|---|---|---|
| Xuất khẩu, nhập khẩu, cán cân | Bài báo cáo tháng 11 của Cục Thống kê có, nhưng file Excel biểu số liệu trả 404 ở phía nguồn (cả với trình duyệt). Đồng bộ thất bại, không phải nguồn chưa công bố | Đọc câu trong bài (`parse_nso_trade_text`): tháng trong câu phải là tháng trước tháng bài, và xuất khẩu − nhập khẩu phải khớp câu cán cân trong `TRADE_TEXT_TOLERANCE` (0,02 tỷ USD), sai thì báo lỗi, không đoán. GDP quý cũng có bản đọc từ văn bản (`parse_nso_gdp_text`). Bài cũ lỗi (404) không làm hỏng lần đồng bộ |
| Tỷ giá trung tâm, liên ngân hàng | Trang NHNN chặn máy này bằng tường lửa và thử thách JavaScript chống bot | Không vượt; ghi `failed` vào `macro_sync_status`, giao diện nói rõ lý do |

**Tình trạng đồng bộ** (bảng `macro_sync_status`, migration 4 của `macro`): mỗi nguồn một dòng `last_run`, `last_ok`,
`status` (`ok`, `partial` khi nguồn ghi cảnh báo, `failed`), lỗi rút gọn tối đa `SYNC_ERROR_MAX` ký tự; `sync_macro.py`
ghi sau mỗi nguồn (trừ `--dry-run`). `freshness.reason` của thẻ (`macro_view.reason`): `on_time`, `effective`,
`no_data`, `sync_failed`, `sync_partial`, `source_pending` (đồng bộ chạy tốt, nguồn chưa đăng kỳ mới), `manual_pending`
(PMI, lãi suất huy động nhập tay). `data_status` của `/api/macro`: số chỉ số đúng lịch trên tổng số có số, từng chỉ số
kèm kỳ, nguồn, lần đồng bộ, kỳ tiếp theo dự kiến. Giao diện: chip "Dữ liệu đúng lịch 9/11" ở hàng tab, bấm mở bảng
(`VnDataStatus.tsx`). Lỗi thô không gửi xuống trình duyệt.

**PMI T11/2026** = 52,1 điểm (S&P Global công bố 01/12/2026, đối chiếu VCCI, VOV) thêm vào `PMI_HISTORY`. PMI hiện một
chữ số thập phân (`52,1 điểm`) như nguồn công bố.

**Nhất quán số**: thay đổi tính trên số gốc 4 chữ số thập phân rồi mới làm tròn khi hiện, nên có thể lệch 0,01 so với
hiệu hai số đã làm tròn (CPI T11 3,1418 − T10 5,0851 = −1,9433, hiện −1,94; còn 3,14 − 5,09 = −1,95). Ghi chú này ở
phần chi tiết của trụ cột Lạm phát và ô Thay đổi trong khoảng. Cán cân thương mại là xuất khẩu − nhập khẩu tính ở
`macro_view` nên luôn khớp; bản đọc từ văn bản kiểm thêm câu cán cân của nguồn.

**Điểm nhấn** (`macro_insights.highlights`): điểm = tín hiệu (2–5) + tầm quan trọng của chỉ số (`IMPORTANCE`: CPI, GDP,
tái cấp vốn 1,0; tỷ giá, PMI 0,8; cán cân, xuất khẩu 0,6; nhập khẩu 0,5; khác 0,3) + độ mới của lần công bố (dưới 10
ngày +1, tới 35 ngày +0,5) − 0,5 khi lịch sử dưới 13 kỳ. Không lên điểm nhấn: chuỗi chậm cập nhật và kỳ dữ liệu quá cũ
(`MAX_PERIOD_AGE_DAYS`: tháng 62 ngày, quý 110 ngày từ cuối kỳ; USD/VND bình quân T8 của IMF không còn là tin mới ở tháng
12). Tiêu đề bằng lời thường; độ lệch chuẩn, cách tính ở `detail` (biểu tượng "i"). Nhãn: Mới công bố, Biến động lớn,
Vượt ngưỡng, Đảo chiều, Cao nhất, Thấp nhất, Đổi lãi suất, Xu hướng gần nhất.

**Bức tranh vĩ mô**: câu ngắn (`sentence`) kèm `detail`. Trụ Tiền tệ chỉ nói về lãi suất điều hành ("Điều hành giữ N
tháng"), không kết luận chính sách ổn định; liên ngân hàng chưa cập nhật thì ghi rõ và nói chưa đủ số để đánh giá chi
phí vốn thực tế. Trụ Tỷ giá ghi ngày của số tỷ giá khi số đã cũ.

**Vĩ mô ảnh hưởng gì tới chứng khoán**: mỗi trụ một dòng gọn (điều vừa thay đổi, dữ liệu chứng minh lấy từ thẻ kèm kỳ,
nhóm ngành), mở ra xem cơ chế truyền dẫn (giả định), điều cần theo dõi tiếp kèm kỳ công bố sắp tới, kịch bản ngược
chiều (`CHANNELS` 4 phần, `impact(..., cards)` có `evidence`).

**So sánh**: `gaps` (đoạn tháng thiếu số) của chuỗi chính và chuỗi so sánh: đường ngắt, ghi dưới thanh công cụ. Chuỗi
quý (GDP) khi so sánh vẽ bậc thang có điểm ở đúng quý, không nối như có số tháng giữa quý. Con trỏ ghi kỳ riêng và ngày
công bố của từng chuỗi. Base 100 chọn tháng gốc chung đầu tiên mà cả hai chuỗi có số dương (số 0, số âm không làm gốc);
không có tháng nào như vậy thì không có `idx`. Hai trục: chữ trục cùng màu chuỗi.

**Phép biến đổi** (`?transform=` của `/api/macro/series`, `macro_view.transforms`): So kỳ trước (MoM, QoQ), So cùng kỳ
(YoY, không cho chuỗi đã là so cùng kỳ), Từ đầu năm (lũy kế kim ngạch, cán cân; CPI bình quân), Trung bình trượt 3 kỳ,
12 tháng, Mùa vụ (năm nay, năm trước, bình quân 3 năm, 5 năm theo tháng). Tính trên chuỗi đủ trước khi cắt khoảng; kỳ
thiếu số tham chiếu thì bỏ. Lãi suất điều hành không có phép nào; dùng cùng Base 100 trả 422.

**Macro Heatmap** (`heatmap` của `/api/macro`, `VnHeatmap.tsx`): 10 chỉ số × 12/24 tháng, giữa thẻ chỉ số và mục tác
động, thu gọn được. Màu `tone` −2..2 chỉ dùng số tới kỳ của ô: vị trí trong 24 kỳ trước (cần ít nhất 6 kỳ), khoảng cách
tới 50 (PMI), thặng dư, thâm hụt (cán cân), tháng đổi lãi suất. Hai màu trung tính (cao `--color-macro`, thấp
`--color-macro-low`), không mang nghĩa tốt xấu. GDP chỉ có ô ở tháng cuối quý. Bấm ô mở biểu đồ.

**Lịch**: cột 12/32/12/14/14/16%, số canh phải, dòng gọn; chip lọc có số đếm, sáng theo bộ lọc đang chọn, bấm lại để bỏ;
"Sự kiện quá lịch, chờ số" (theo lịch) tách khỏi số chỉ số chậm cập nhật (theo tần suất); mức tác động có chữ; ngày ước
tính rơi vào cuối tuần, ngày nghỉ (`config/holidays.yaml`) thì ghi `off_day`; ngăn chi tiết thêm Kỳ trước, Thực tế, nút
Xem phân tích.

**Tab Chỉ số**: thanh công cụ hai hàng; chỉ số chưa có số ẩn ở cột trái, có nút hiện; chú giải đặt trên biểu đồ; chiều
cao biểu đồ theo màn hình; từ 1600px bảng số liệu đặt cạnh biểu đồ.

#### Bản V5 (18/12/2026)

**Trục khi so sánh** (`macroSharedAxis` ở `web/lib/macro.ts`): chung trục chỉ khi cùng đơn vị, cùng nhóm ngữ nghĩa
(`FAMILY`: lãi suất, kim ngạch USD, tỷ giá, chỉ số khuếch tán PMI, chỉ số chứng khoán) và độ lớn lệch không quá 4 lần.
Trước đây chỉ so đơn vị nên PMI và VN-Index (cùng "điểm") chung một trục. Ngưỡng 50 của PMI vẽ trên trục của PMI khi
PMI là chuỗi so sánh. Hai trục thì ghi dưới biểu đồ là độ dốc, điểm cắt không so được.

**Đổi chỉ số nhanh** (`VnIndicators.tsx`): nguyên nhân hiện "tiêu đề mới, biểu đồ cũ" là khung giữ `loaded.data` của chỉ
số trước trong lúc tải. Nay dữ liệu lưu theo khóa yêu cầu (`want`: chỉ số, chuỗi so sánh, phép biến đổi, khoảng), yêu
cầu cũ bị hủy (`AbortController`) và kết quả về muộn bị bỏ; chỉ giữ dữ liệu cũ khi cùng chỉ số, chuỗi so sánh, phép,
cách xem; khác thì hiện Skeleton.

**Chú giải** (`macroLegend`): So kỳ trước, So cùng kỳ: Tăng / Giảm; cán cân số gốc: Thặng dư / Thâm hụt; PMI số gốc:
trên 50 mở rộng, dưới 50 thu hẹp.

**Chuỗi ngắn**: 1 kỳ hiện số, ngày, nguồn, trạng thái, không vẽ đường; 2–3 kỳ có điểm đánh dấu và cảnh báo lịch sử
ngắn, không có đường trung bình; phép trung bình trượt, so cùng kỳ, mùa vụ chỉ mở khi đủ kỳ.

**NHNN** (tỷ giá trung tâm dừng 20/11, liên ngân hàng qua đêm 19/11): trang NHNN trả "Request Rejected" của tường lửa
cho máy đồng bộ (kiểm lại 18/12/2026). `fetch_sbv` nhận ra trang chặn (`check_blocked`, lỗi `SourceBlocked`), lý do thẻ
là `source_blocked` ("Nguồn chặn truy cập"), khác lỗi tách số và khác nguồn chưa công bố. Trang NHNN chỉ có ngày gần
nhất nên lịch sử liên ngân hàng không dựng lại được từ nguồn này. Trụ Tỷ giá không kết luận chiều khi số đã cũ
("Chờ số mới").

**Heatmap**: ba cách xem Giá trị / Biến động / Vị trí lịch sử (`tone`, `tone_change`, `tone_pct`, `pct` của ô). Biến
động so với trung vị độ lớn thay đổi 24 kỳ trước (cần 6 kỳ); vị trí lịch sử là phần trăm số kỳ trước đó không cao hơn
(cần `HEAT_PCT_MIN` = 12 kỳ), không dùng số sau ô. Hàng nhóm theo `HEATMAP_GROUP`, hàng không có số ẩn mặc định, số
trong ô ở 12 tháng, sáng hàng và cột khi rê chuột, bấm ô mở biểu đồ với khoảng kết thúc ở đúng kỳ của ô.

**Điểm nhấn**: tối đa 4, mỗi chủ đề tối đa 2; xuất khẩu, nhập khẩu, cán cân cùng kỳ gộp một dòng (`kind = "group"`).
**Bức tranh**: câu không lặp số của KPI. **Tác động**: dòng gọn có ý nghĩa với thị trường, mở ra có dữ liệu chứng minh,
cơ chế (giả định), điều kiện xác nhận, kịch bản ngược chiều, sự kiện cần theo dõi, link trang VN-Index.

**Lịch**: một hàng bộ lọc có số đếm trên nút (bỏ hàng chip lặp "Hôm nay"), nút Quá lịch, chờ số, Xóa bộ lọc; trạng
thái trống theo bộ lọc có nút Xem sự kiện sắp tới, Xóa bộ lọc; đếm ngược tới sự kiện tác động cao gần nhất; ghi chú kỹ
thuật vào biểu tượng "i".

#### Bản V5.1 (18/12/2026)

- **Biểu đồ khi mở bảng, đổi cỡ**: nguyên nhân là `fixLeftEdge` giữ mép trái và độ rộng nến khi khung hẹp lại nên các
  kỳ cuối bị đẩy ra ngoài bên phải (mở bảng thì chỉ thấy tới 2023). `VnChart` dùng `ResizeObserver`, chỉ ghi khoảng
  đang xem khi người dùng phóng to, kéo (500 ms sau thao tác); đổi cỡ thì khôi phục đúng khoảng đó, đang xem toàn bộ thì
  vừa khung lại. Khung biểu đồ có `data-from`, `data-to` (YYYY-MM) cho test giao diện.
- **Bảng số liệu**: một bảng duy nhất, cạnh biểu đồ khi khung chứa từ 1080px (container query), dưới biểu đồ khi hẹp
  hơn; ô không xuống dòng, cột số căn phải, tiêu đề dính; nút Mở rộng bảng; giữ vị trí cuộn. Cột So kỳ trước lấy từ
  server (`change` của từng điểm), Ngày công bố ghi `~` khi là ngày ước tính; CSV thêm So kỳ trước, Loại ngày.
- **Kỳ dữ liệu và tháng công bố**: khoảng có sẵn kết thúc ở tháng công bố của số mới nhất khi đặt theo tháng công bố
  (khoảng tự chọn giữ nguyên); dòng Chế độ ghi Mới nhất (giá trị, kỳ, ngày công bố) và Cuối khoảng phân tích. Kỳ có số
  sửa nằm ở tháng công bố **đầu tiên** với số biết được tới hết tháng đó (`MacroStore.releases`,
  `macro_view.first_releases`): trước đây kỳ bị dời sang tháng sửa số rồi bị kỳ mới hơn đè (CPI T4/2026 mất khỏi biểu
  đồ), và số sửa bị dùng ngược về quá khứ.
- **So kỳ trước khi thiếu kỳ**: tháng, quý so với đúng kỳ liền trước theo lịch (`prev_period`, `prev_of`); thiếu thì
  không so (`None`, giao diện `—` hoặc `·`), không nội suy, không so với kỳ cũ hơn. Chuỗi ngày chỉ so với phiên trước cách
  không quá `DAY_GAP_MAX` = 10 ngày. Áp cho thẻ (`prev_missing` ghi kỳ thiếu), Heatmap (`ref` là kỳ đã so), điểm biểu
  đồ, bảng, CSV, Điểm nhấn, chuỗi liên tiếp và Tóm tắt kỳ này (`gap`).
- **Tình trạng dữ liệu**: thêm trạng thái `waiting` (Đang chờ nguồn công bố: nguồn có độ trễ thường lệ dài như IMF,
  chưa quá hạn), lý do `source_blocked` (trang NHNN trả "Request Rejected" của tường lửa, `SourceBlocked`; không vượt
  chặn). Chip ghi số đúng lịch / tổng, số chờ nguồn, số chậm; dòng ghi độ trễ thường lệ và "Thiếu dữ liệu lịch sử" khi
  dưới 12 kỳ.
- **Heatmap**: bách phân vị chia đều cho số bằng nhau (mid-rank, lãi suất giữ nguyên không còn P100), chọn Toàn bộ lịch
  sử hoặc 36 kỳ gần nhất (`pct36`, chỉ khi đủ 36 kỳ); tooltip ghi kỳ đã so, lật lên ở nửa dưới; phím mũi tên, Home, End;
  hàng tháng dính đầu trang ở màn rộng.
- **Tổng quan, Lịch**: câu "Lãi suất điều hành giữ nguyên N tháng", "Chờ cập nhật", "Tạm loại khỏi phân tích do thiếu
  dữ liệu mới", "Tốc độ tăng CPI giảm mạnh so với tháng trước" (chuỗi tốc độ tăng không viết như giá giảm); Điểm nhấn
  đếm riêng diễn biến nổi bật và xu hướng gần nhất; thẻ lãi suất ghi lần đổi gần nhất thay đường phẳng; chỗ cố định cho
  nhãn chậm cập nhật. Tác động có icon từng mục, không gắn nhãn đã / chưa xác nhận vì chưa có quy tắc tự chấm, chip ngành
  không link vì chưa có trang ngành. Lịch: ngăn chi tiết 500–540px, tách Nguồn lịch công bố và Nguồn dữ liệu lịch sử,
  "Dự kiến còn X ngày" với ngày ước tính, Tab giữ trong ngăn, Esc đóng và trả focus, quay lại tab Lịch giữ vị trí cuộn.

### Vĩ mô Thế giới V1.0 (18/12/2026)

Trang `/thi-truong/the-gioi` (`web/components/macro/world/`, số do `wyckoff/macro_world.py` tính) có ba tab ghim đầu
khung: Tổng quan, Chỉ số, Lịch công bố; một khu trạng thái dữ liệu (`DataStatusChip` của trang Việt Nam, thêm `label`).

- **Mô hình chỉ số thống nhất** (`metric`, trường `world` của mỗi thẻ): số mới nhất và ngày quan sát, thay đổi so với kỳ
  liền trước (ghi rõ phiên, tháng, quý), thay đổi theo 1D, 1W, 1M, 3M, YTD, 1Y (chuỗi tháng không có 1D, 1W), phân vị 5
  năm, xu hướng chỉ tính trên tháng đã kết thúc kèm cơ sở ("bình quân tháng", "cuối tháng"), cờ tháng chưa hết. Lãi suất,
  lợi suất đổi bằng bps. Sửa lỗi cũ: thẻ Fed lấy số ngày (4,14%) trong khi biểu đồ và "Kỳ mới nhất" lấy bình quân tháng
  chưa hết (≈4,00%), chuỗi "Tăng 6 tháng" tính theo bình quân tháng nhưng không ghi.
- **Tổng quan**: Bức tranh vĩ mô toàn cầu (6 nhóm, cần ít nhất 4 nhóm có số mới; ngưỡng ghi trong `macro_world.py`, không
  chấm điểm 0–100), Diễn biến nổi bật cạnh Sự kiện sắp tới (65/35), Chỉ số chính 4×2 (thẻ hoặc bảng, ghim), Thế giới ảnh
  hưởng gì đến Việt Nam (bảng và ngăn chi tiết; kênh tác động "thường gặp", không khẳng định nhân quả, không khuyến nghị),
  Macro Heatmap (Hiện tại, 1D…1Y, phân vị 5 năm; màu theo độ lệch so với biến động lịch sử của chính chỉ số).
- **Chỉ số**: danh sách tìm theo tên tiếng Việt không dấu, tiếng Anh, mã FRED; ghim và xem gần đây lưu ở trình duyệt.
  Biểu đồ `/api/macro/world/series` (tối đa 4 chuỗi, `vnindex` là VN-Index): khoảng theo tần suất, độ phân giải ngày /
  tuần / tháng / quý / năm (tuần lấy phiên cuối tuần, tháng trở lên gộp theo `year_agg`, không tạo điểm mịn hơn kỳ gốc),
  so sánh hai trục, Base 100 tại điểm đầu chung (tỷ lệ % không đưa về 100), mốc FOMC, CPI, NFP, Fed đổi lãi suất (chỉ ngày
  chính thức), xuất CSV, toàn màn hình; thống kê trong khoảng (cao, thấp, trung bình, trung vị, thay đổi, chuỗi, phân vị).
- **Lịch công bố thế giới**: 45 ngày qua, 90 ngày tới (`WORLD_BACK`, `WORLD_AHEAD`); giờ công bố theo lịch cơ quan Mỹ
  (08:30, FOMC 14:00 giờ New York) đổi sang giờ Việt Nam bằng `zoneinfo` (đúng giờ mùa hè); không biết giờ thì ghi "Chưa
  rõ giờ". Mức tác động Cao (FOMC, CPI, việc làm, PCE), Vừa (GDP, bán lẻ, PPI) là quy ước của trang. Cột Dự báo luôn "—"
  vì chưa có nguồn. "Theo dõi" chỉ đánh dấu ở trình duyệt, không gửi nhắc nhở.

Chưa làm và lý do: đường cong lợi suất đủ kỳ hạn (mới có 3 tháng, 2 năm, 10 năm nên hiện chênh lệch), Risk-on/off (chưa có
quy tắc đủ căn cứ), số dự báo, nhắc nhở qua chuông hay email, giá vàng, DXY, S&P 500 (bản quyền, xem trên), ISM PMI, PMI
và GDP Trung Quốc, Baltic Dry, lãi suất BOJ, bảng cân đối Fed (chuỗi tuần chưa hỗ trợ). Lịch phát hành FRED hiện chỉ có tới
hết năm, lịch năm sau hiện khi cơ quan công bố đăng. Giá đồng, quặng sắt, VIX, lãi suất ECB có trong bản này
đã bỏ ngày 26/12/2026 ([Bản quyền](#bản-quyền)).

### Vĩ mô Thế giới V1.1 (19/12/2026)

V1.1 sắp lại thông tin thành năm tab, URL `?muc=` (`tong-quan` mặc định, `chi-so`, `ban-do-nhiet`, `tac-dong`, `lich`),
Back, Forward về tab trước, tab chỉ dựng khi mở lần đầu rồi giữ (bộ lọc không mất khi đổi tab). Trang Vĩ mô Việt Nam
không đổi.

- **Tiêu đề**: một nút "Cập nhật dd/mm/yyyy · X/Y chỉ số" (`WorldStatus.tsx`, gắn vào hàng tab Việt Nam / Thế giới qua
  `lib/macroWorldSlot.ts`) mở bảng tình trạng từng chỉ số: Đúng lịch, Chờ công bố, Chậm cập nhật, Gián đoạn, Thiếu dữ
  liệu; số chậm không tô xanh.
- **Tổng quan**: khối Bức tranh (tiêu đề cụ thể do `headline` sinh, nhãn trạng thái chung `regime`, thanh phân bố
  hỗ trợ / trung tính / gây áp lực, 3 biến động chính, ngăn 6 nhóm), 3 sự kiện sắp tới, tối đa 8 thẻ chỉ số (sparkline
  ngày 3 tháng, tháng 24 kỳ, quý 12 kỳ; dòng phụ "P95 trong 5 năm · 16/12"), xem trước 3 dòng tác động, chân trang nguồn.
  Nút Tùy chỉnh mở trình sửa bố cục chung (`MacroLayoutEditor`) ở danh sách tab Chỉ số.
- **Bản đồ nhiệt** (`WorldHeatmap.tsx`): lọc nhanh (Biến động mạnh, P90+, P10-, Đã ghim), nhóm, tìm, xếp theo nhóm hoặc
  danh sách, cột Hiện tại, 1D…1Y, Phân vị 5N; 7 mức màu theo độ lệch so với biến động thường lệ của chính chỉ số, tiêu đề
  bảng dính dưới thanh tab từ màn rộng.
- **Tác động Việt Nam** (`WorldImpact.tsx`): đồng và quặng sắt tách hai dòng; cột Biến động (số học, không tô màu) tách
  khỏi Tác động dự kiến (`effect`: hỗ trợ, gây áp lực, phân hóa, trung tính; `IMPACT_EFFECT`). Ngăn chi tiết có chuỗi
  truyền dẫn, đối chiếu chỉ số Việt Nam; hai số lệch quá `SYNC_DAYS` ngày thì cảnh báo và hiện giá trị thế giới tại ngày
  của số Việt Nam (`sync_check`, `world_at_vn`); chỉ số áp dụng theo bậc (lãi suất tái cấp vốn) ghi "mức áp dụng từ".
  "So sánh với Việt Nam" mở tab Chỉ số với chuỗi Việt Nam thêm vào.
- **Chỉ số**: danh sách thu gọn được, thanh công cụ hai hàng (So sánh, toàn màn hình, CSV, thêm; khoảng, độ phân giải,
  Đường / Cột, Mốc sự kiện, Base 100 chỉ khi đang so sánh), thống kê 4 × 2.
- **Lịch kinh tế**: mặc định Sắp tới; Đã công bố, Hôm nay, Tuần này, Tùy chọn; không có cột Dự báo. Số ngày còn lại và
  đếm ngược tính theo ngày giờ Việt Nam (`days` từ `local_date`: FOMC 27/01 giờ New York là 02:00 28/01 giờ Việt Nam).
  Mỗi lần công bố có số riêng của từng chỉ số (`RELEASE_METRICS`, `release_metrics`, `enrich_calendar`): báo cáo việc
  làm có NFP và thất nghiệp, CPI có CPI và CPI lõi; số thực tế chỉ khi đúng kỳ đó đã có, kỳ trước là kỳ có số gần nhất
  (CPI so cùng kỳ T10/2026 không có vì Mỹ không công bố CPI T10/2025), `revised` khi kỳ đã bị sửa. Họp FOMC đã diễn ra
  hiện "Đã họp": chưa có nguồn biên lãi suất mục tiêu, EFFR không thay cho quyết định.
- Thay đổi của lãi suất ghi bps, của tỷ lệ khác (thất nghiệp, CPI) ghi "điểm %" (`RATE_KEYS`).

Giới hạn còn lại: không có số dự báo, ngày lưu số của FRED là ngày đồng bộ, lịch FRED chỉ tới hết lịch đã tải.

### Vòng 4: màn hẹp và khung biểu đồ (20/12/2026)

Không đổi số liệu, API hay cách tính; chỉ bố cục để dữ liệu lên sớm hơn.

- **Nút góp ý nổi**: trang Thế giới gắn điểm mở `SupportEntry` cạnh chip trạng thái dữ liệu trên hàng tiêu đề, nút nổi
  góc dưới phải ẩn trên trang này (không che trục giá, phân vị, nút theo dõi). Chi tiết ở `docs/feedback.md#giao-diện`.
- **Hàng tab**: mép còn tab khuất mờ dần (`UnderlineTabs` `fadeEdges`, mặc định tắt cho trang khác); tab đang chọn tự
  cuộn vào khung khi mở bằng liên kết hoặc Back, Forward. Điện thoại: chip trạng thái gọn "22/22 đúng lịch · 18/12".
- **Chỉ số**: tiêu đề và nút hành động (So sánh, toàn màn hình, CSV, thêm) chung một hàng; giá trị, kỳ so sánh, thông tin
  chính hàng dưới. Chiều cao biểu đồ `clamp(320px, 100dvh − 330px, 640px)`. Điện thoại: ô chọn chỉ số và nút Tùy chỉnh
  thẻ một hàng (`MacroLayoutEditor` `hideHeader`), tên chỉ số không lặp trong khung, xu hướng và kỳ tới sau nút Chi tiết,
  khoảng thời gian một hàng cuộn ngang, độ phân giải, Đường / Cột, Mốc sự kiện, Base 100, Đặt lại sau nút Thiết lập, CSV
  trong menu Thêm. Trục biểu đồ chữ 12px màu `fg-2`.
- **Bộ lọc thu gọn** (`world/FilterSheet.tsx`, ngăn mở từ đáy dùng `Drawer` `sheet`): dưới md, Bản đồ nhiệt (nhóm, cách
  xếp), Tác động (kênh, ngành), Lịch (quốc gia, mức tác động, nhóm sự kiện) dồn vào ngăn; nút Bộ lọc ghi số bộ lọc đang
  dùng. State vẫn thuộc từng tab nên đóng mở ngăn, đổi cỡ màn hình không mất lựa chọn.
- **Bản đồ nhiệt** điện thoại: điểm đáng chú ý cuộn ngang ("≥ P90", "≤ P10", nhãn đầy đủ cho trình đọc màn hình), cột tên
  dính rộng 132px để thấy ngay giá trị và ít nhất một kỳ biến động, dải mờ báo còn cột (`lib/useScrollEdges.ts`). Nhãn
  "Phân vị 5 năm ≥ P90", "≤ P10" đúng điều kiện lọc cũ (`pct ≥ 90`, `pct ≤ 10`).
- **Tác động** điện thoại: danh sách hàng gọn (tên, mức theo dõi; giá trị, kỳ, biến động; kênh, tác động dự kiến), bảng đủ
  cột từ md; nhóm ngành và phần còn lại trong ngăn chi tiết.
- **Lịch** điện thoại: thẻ sự kiện kế tiếp hai dòng, bộ lọc một hàng (Bộ lọc, tóm tắt, Đã theo dõi). Từ xl khoảng ngày và
  bộ lọc chung một hàng.
- **Tổng quan**: thanh phân bổ có tiêu đề "Phân bổ 6 nhóm chỉ báo" và ⓘ giải thích (không phải xác suất); điện thoại: biến
  động chính thành hàng dữ liệu, thẻ KPI 2 cột từ 340px (tên và ngày hai dòng, phân vị chỉ chữ).
- Test: `tests_ui/test_macro_world_responsive_ui.py`.

### Bố cục thẻ

Danh mục và mặc định ở `DEFAULTS`, `CATALOG` trong `wyckoff/macro_view.py`:

| Tab | Mặc định (theo thứ tự) | Thêm được |
|---|---|---|
| Việt Nam | GDP, CPI, PMI sản xuất, Tỷ giá trung tâm, Tái cấp vốn, Xuất khẩu, Nhập khẩu, Cán cân thương mại (từ 18/12/2026) | Liên ngân hàng qua đêm, 1 tuần, 1 tháng, USD/VND bình quân, Huy động 12 tháng, Tái chiết khấu |
| Thế giới | Lãi suất Fed, Lợi suất 10 năm, 2 năm, Chỉ số USD, CPI Mỹ, Thất nghiệp Mỹ, Dầu Brent (từ 26/12/2026) | Lợi suất 3 tháng, chênh lệch 10 năm – 2 năm, 10 năm – 3 tháng, USD/CNY, USD/JPY, EUR/USD, CPI lõi, PCE lõi, NFP, GDP Mỹ, Dầu WTI |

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
python scripts/sync_macro.py                      # hằng ngày: NHNN, Cục Thống kê (bài mới nhất), World Bank (GDP tỷ USD), số liệu Mỹ (Bộ Tài chính, Fed, FRED) từ năm trước
python scripts/sync_macro.py --source qd          # lịch sử lãi suất điều hành từ bảng quyết định (không gọi mạng)
python scripts/sync_macro.py --source lich        # lịch phát hành FRED của CPI, thất nghiệp Mỹ (cần khóa FRED; chạy cả hằng ngày)
python scripts/sync_macro.py --backfill 2015      # một lần: IMF (cả tỷ giá trung tâm cuối tháng từ 2016), World Bank (GDP năm trước 2016), số liệu Mỹ từ 2015, mọi bài trên trang danh sách của Cục Thống kê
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

- Chuỗi có số mỗi ngày làm việc (lãi suất, lợi suất, tỷ giá, dầu) không đưa vào lịch. FRED không có lịch họp FOMC dùng được: release 101 (FOMC Press Release) có dòng cho mọi ngày.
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

- **Bản quyền:** số liệu thuộc S&P Global. Chủ hệ thống quyết định hiển thị trước và sẽ xin đồng ý bằng văn bản ở giai đoạn 3; chưa có văn bản thì đây là rủi ro đã biết. PMI chỉ hiện trên trang Vĩ mô, không vào tin Telegram, email hay payload LLM. Tới 26/12/2026 PMI vẫn nằm trong payload của Tóm tắt kỳ này, trái với quy định này; đã bỏ khỏi `SUMMARY_CARDS`, có test `test_pmi_khong_gui_cho_llm` (#84).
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
- **Thế giới** lấy từ FRED, đủ cả sáu chuỗi (đổi nguồn ngày 26/12/2026, [Nguồn gốc số liệu Mỹ](#nguồn-gốc-số-liệu-mỹ)).
- **Chưa có nguồn:** lãi suất điều hành, liên ngân hàng và tín dụng (`dttktt.sbv.gov.vn` không mở được; thử IMF `MFS_IR` và thông cáo của NHNN ở bước 2), PMI. Cập nhật 20/11/2026: lãi suất đã có nguồn, xem [Lãi suất, tín dụng, PMI](#lãi-suất-tín-dụng-pmi-20112026).
- File Excel của Cục Thống kê đổi bố cục theo từng kỳ, nên bộ tách số phải tìm theo tiêu đề hàng và cột, không theo vị trí ô, và báo lỗi khi không thấy thay vì đoán.
- Script đọc Excel cần `openpyxl`; gói này chưa có trong `requirements-prod.txt`, sẽ thêm ở bước 2.

## Tóm tắt kỳ này

Khối đầu trang Vĩ mô Việt Nam và Thế giới (bước 4, 21/11/2026). Luồng giống diễn giải mã ([llm-usage.md](llm-usage.md)): code tính mọi con số, LLM chỉ viết câu.

1. **Payload** (`wyckoff/agent/macro_summary.py::build_payload`, `SUMMARY_VERSION`): các chỉ số cố định của vùng (`SUMMARY_CARDS`, không theo bố cục riêng của từng người, không có PMI), số đã công bố tới ngày chạy nên không look-ahead. Mỗi chỉ số có:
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
| 6. Vĩ mô 2.0 | `wyckoff/macro_story.py`, `web/components/macro/story/`: một khung cho hai trang, câu kết luận, biểu đồ theo chủ đề. Code ngày 23/12/2026, mục [Vĩ mô 2.0](#vĩ-mô-20) |

Phân quyền: trang vĩ mô mở cho mọi người dùng đã đăng nhập, không phân gói (chốt ở bước 3). Lịch công bố cũng không phân gói.
