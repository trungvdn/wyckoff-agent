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
| Tóm tắt kỳ này | LLM diễn giải 3–4 câu: chỉ số nào đổi chiều, chỉ số nào cao hoặc thấp nhất 24 tháng, kỳ công bố tiếp theo. Payload tất định, `validate.py` kiểm tra mọi con số; tắt LLM thì hiện bản theo mẫu |
| Thẻ chỉ số | Giá trị, kỳ số liệu, thay đổi so với kỳ trước, đường diễn biến 24 kỳ, một dòng mô tả do code tính ("Tăng 4 tháng liên tiếp", "Cao nhất 3 tháng"), nguồn. Bấm thẻ để chọn chỉ số cho biểu đồ |
| Biểu đồ | Chỉ số đang chọn. Khoảng thời gian: 12 tháng, 3 năm, 5 năm, 10 năm hoặc Từ tháng – Đến tháng. Cách xem: **Theo tháng** (đường) hoặc **Theo năm** (cột có ghi giá trị, gộp theo cột "Gộp theo năm"; năm chưa đủ 12 tháng có dấu `*` và màu nhạt) |
| Bốn ô số | Trong khoảng đã chọn: kỳ cuối, cao nhất, thấp nhất (kèm kỳ), thay đổi từ đầu đến cuối khoảng |
| Lịch công bố | Các kỳ công bố sắp tới, ngày dự kiến theo lịch của cơ quan công bố |

- Thẻ và biểu đồ dùng màu trung tính, không tô xanh/đỏ theo chiều tăng giảm: CPI hay tỷ giá tăng không tự nó là tốt hay xấu.
- Số hiển thị kiểu Việt Nam qua `lib/format.ts`. Thay đổi của chỉ số tính bằng % ghi theo điểm phần trăm (`+0,35 điểm`).
- Số liệu theo quý (GDP) giữ nguyên trong ba tháng của quý khi xem theo tháng.

## Dữ liệu

- Hai bảng Postgres trong `wyckoff/macro.py`, có migration riêng:
  - `macro_series`: mã chuỗi, tên, nguồn, đơn vị, kỳ, cách gộp theo năm.
  - `macro_observations`: chuỗi, kỳ, giá trị, **ngày công bố**, ngày lấy về.
- **Không look-ahead:** số liệu tại một ngày chỉ gồm các kỳ đã công bố tới ngày đó. Cơ quan thống kê sửa lại số liệu thì ghi thêm một dòng với ngày công bố mới, không ghi đè dòng cũ.
- Dữ liệu vĩ mô là dữ liệu chung, không có thông tin riêng của người dùng. Danh mục không đi vào payload của trang này.
- `scripts/sync_macro.py` chạy theo lịch hằng ngày, có `--dry-run`; server chỉ đọc Postgres, không gọi nguồn ngoài khi có request.

## Các bước

| Bước | Nội dung |
|---|---|
| 1. Kiểm tra nguồn | `scripts/check_macro.py`: lấy thử từng chuỗi, ghi độ phủ, kỳ mới nhất, định dạng; chốt nguồn cho tỷ giá NHTM và PMI. Kết quả ghi vào file này |
| 2. Dữ liệu | `wyckoff/macro.py`, migration, `scripts/sync_macro.py`, test không gọi mạng bằng dữ liệu mẫu |
| 3. API và giao diện | `/api/macro` (danh sách chỉ số, chuỗi theo khoảng thời gian, gộp theo năm do server tính), tab Vĩ mô Việt Nam và Thế giới; cập nhật `docs/handoff-dashboard.md` |
| 4. Diễn giải LLM | Khối Tóm tắt kỳ này, PR riêng |

Phân quyền theo hạng gói (`config/plans.yaml`) chốt ở bước 3.
