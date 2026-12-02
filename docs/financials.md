# Báo cáo tài chính ở trang Phân tích cơ bản (#100)

Yêu cầu và kế hoạch duyệt ngày 02/12/2026. Trang `/co-phieu/<mã>/co-ban` (mục con Phân tích cơ bản của menu Phân tích
cổ phiếu) vẽ ba báo cáo tài chính thành hình để đọc nhanh thay vì bảng số khô, rồi nối với khóa Phân tích cơ bản
doanh nghiệp (#93) để vừa học vừa thực hành.

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1 | Số liệu, bốn tab báo cáo, mẫu doanh nghiệp thường | Đang làm |
| 2 | Nhãn bài học trên mỗi hình (mở bài trong ngăn bên), nút "Xem trên mã thật" trong bài | Chưa làm |
| 3 | Câu hỏi thực hành sinh từ số liệu thật, chấm bằng code, tính vào tiến độ khóa học và Hành trình | Chưa làm |

## Nguồn số liệu

FHSC Open API qua `vnstock` 6: `Fundamental().equity(mã).income_statement / balance_sheet / cash_flow(period=None,
source="fhsc")`. Số liệu đã chuẩn hóa về cây chỉ tiêu VAS với mã dòng cố định (`IS_NET_REVENUE`, `BS_TOTAL_ASSETS`,
`CF_NET_CASH_FLOWS_FROM_OPERATING_ACTIVITIES`...), tính bằng đồng, khoản giảm trừ (giá vốn, chi phí, thuế) mang dấu âm,
số quý là số riêng của quý đó (cộng 4 quý ra 12 tháng).

- Khóa: `FHSC_API_KEY`, dùng chung với EPS của tab Thông tin (`scripts/sync_fundamentals.py --fetch`).
- Bộ chỉ tiêu: máy chưa đăng nhập gói vnstock chỉ có chỉ tiêu cấp 1 (`reduced`): đủ cho mọi hình của giai đoạn 1 (doanh
  thu, giá vốn, lợi nhuận gộp, chi phí, tiền, phải thu, tồn kho, tài sản cố định, nợ ngắn hạn, dài hạn, vốn chủ, ba dòng
  tiền). Không có nợ vay có lãi và chi đầu tư tài sản cố định riêng, nên trang dùng nợ phải trả trên vốn chủ và "tiền
  kinh doanh cộng tiền đầu tư" thay cho D/E và dòng tiền tự do.
- Mẫu biểu `df.attrs["template"]`: `DN` (doanh nghiệp thường), `TCTD` (ngân hàng), `CTCK` (chứng khoán), `DNPNT` (bảo
  hiểm). Giai đoạn 1 chỉ dựng hình cho `DN`; mẫu khác trang ghi chưa hỗ trợ.
- FHSC không trả ngày công bố từng kỳ: trang chỉ hiển thị kỳ mới nhất đã có, không dùng cho backtest.

## Đồng bộ

```bash
python scripts/sync_financials.py --dry-run --symbols HPG,FPT -v   # tải thử, in số dòng, không ghi
python scripts/sync_financials.py --symbols HPG,FPT                  # tải và ghi vài mã
python scripts/sync_financials.py                                    # mọi cổ phiếu trong cache/, bỏ mã tải trong 30 ngày
python scripts/sync_financials.py --refresh                          # tải lại mọi mã
```

Mỗi mã 3 lời gọi, mỗi lời gọi lấy cả kỳ năm và kỳ quý. Nguồn giới hạn khoảng 0,6 lần/giây nên một lượt đủ mọi mã mất vài
giờ; mã ghi xong được giữ, bị ngắt thì chạy lại để tiếp tục. Chạy sau mùa báo cáo (cuối tháng 1, 4, 7, 10) hoặc hằng tuần.
Lỗi khóa, quyền thì dừng cả lượt (mã 2). Ghi vào `WYCKOFF_DATABASE_URL`; trên VM chạy trong container `api` như
`sync_macro.py`. Server chỉ đọc database.

Bảng (`wyckoff/financials.py`, migration `financials`):

| Bảng | Cột |
|---|---|
| `financial_items` | `symbol`, `statement` (`income_statement`, `balance_sheet`, `cash_flow`), `period` (`2026-Q3` hoặc `2025`), `item_id`, `item_name`, `item_level`, `item_order`, `value` (BIGINT, đồng) |
| `financial_reports` | `symbol`, `template`, `taxonomy` (`reduced` / `full`), `fetched_at` |

Tải lại một mã thì thay toàn bộ dòng của mã đó. Mã `DEMO` dùng báo cáo tổng hợp tất định (`demo_items`, khớp các đẳng thức
kế toán) nên test và demo không cần mạng, không cần dòng trong database.

## Trang

API `GET /api/stocks/{mã}/financials?period=quarter|year` (8 quý hoặc 5 năm, bảng ở
[handoff-dashboard.md](handoff-dashboard.md)). Mọi con số do `financial_view` tính; giao diện chỉ định dạng.

| Tab (`?muc=`) | Hình chính | Bên dưới |
|---|---|---|
| Tổng quan (mặc định) | Đầu trang: tên, mã, sàn, ngành, giá đóng cửa và thay đổi so với phiên trước. Bức tranh nhanh 12 tháng: bốn thẻ bấm được mở tab chi tiết, mỗi thẻ một đường 8 kỳ (Tăng trưởng: doanh thu 12 tháng, so cùng kỳ của doanh thu và lợi nhuận; Biên lợi nhuận: biên gộp, biên gộp cùng kỳ, biên ròng; Hiệu quả vốn: ROE, ROA; Sức khỏe: số dấu hiệu cần đọc kỹ kèm tên, nợ trên vốn chủ, thanh toán hiện hành) | Định giá (P/E, P/B, EPS 12 tháng, vốn hóa; bài 5.2, 5.3), Giao dịch (KLTB 20 phiên, ATR, hiệu suất 1T/3T, Room ngoại). Mã chưa có báo cáo: bốn thẻ ghi "Chưa có số liệu", hai khối dưới vẫn hiện |
| Kết quả kinh doanh (`ket-qua-kinh-doanh`) | Thác "100 đồng doanh thu còn lại bao nhiêu": doanh thu, giá vốn, lợi nhuận gộp, chi phí bán hàng, quản lý, hoạt động tài chính, thu nhập khác (phần còn lại để các bước cộng đúng), thuế, lợi nhuận sau thuế | Doanh thu, lợi nhuận, biên gộp từng kỳ; tăng trưởng so cùng kỳ |
| Cân đối kế toán (`can-doi-ke-toan`) | Hai cột chồng 100% Tài sản và Nguồn vốn, thanh kéo xem cơ cấu qua các kỳ | Nợ phải trả, vốn chủ từng kỳ; nợ trên vốn chủ, thanh toán hiện hành |
| Lưu chuyển tiền tệ (`luu-chuyen-tien-te`) | Cầu tiền đầu kỳ → kinh doanh → đầu tư → tài chính (→ tỷ giá, khác) → tiền cuối kỳ | Lợi nhuận so với tiền từ kinh doanh từng kỳ; tỷ lệ 12 tháng |
| Sức khỏe tài chính (`suc-khoe`) | Dấu hiệu cần đọc kỹ (bài 6.2) | ROE, ROA 12 tháng theo vốn, tài sản bình quân |

Số của Bức tranh nhanh nằm trong khối `overview` của `financial_view` (`_overview`: 12 tháng tới kỳ gần nhất so với 12
tháng trước, ở chế độ năm là năm gần nhất so với năm trước; `spark` là doanh thu, biên gộp riêng của từng kỳ, ROE như tab
Sức khỏe, nợ trên vốn chủ). P/B ở `/api/stocks/{mã}/summary`: giá đóng cửa chia giá trị sổ sách mỗi cổ phiếu
(`book_value`: vốn chủ của cổ đông công ty mẹ ở kỳ cân đối gần nhất, quý hoặc năm, chia cổ phiếu lưu hành); vốn chủ âm hay
chưa có báo cáo thì không tính.

Mỗi tab báo cáo có bảng số đầy đủ (tỷ đồng) đóng sẵn. Chuyển Theo quý, Theo năm giữ số cũ làm mờ tới khi số mới về.

### Dấu hiệu cần đọc kỹ

Mỗi dấu hiệu ghi "Có dấu hiệu", "Không thấy" hoặc "Chưa đủ số liệu" theo một quy tắc viết rõ trên trang; đây là câu hỏi
để đọc thuyết minh, không phải đánh giá hay khuyến nghị. Ngưỡng là hằng số trong `wyckoff/financials.py`:

| Dấu hiệu | Quy tắc | Bài |
|---|---|---|
| Phải thu (tồn kho) tăng nhanh hơn doanh thu | Cuối kỳ so cùng kỳ năm trước tăng nhanh hơn doanh thu 12 tháng quá `RECEIVABLE_GAP_PCT` = 10 điểm % | 3.2 |
| Tiền thu từ kinh doanh thấp hơn nhiều so với lợi nhuận | Dòng tiền kinh doanh 12 tháng dưới `CFO_TO_PROFIT_MIN` = 0,5 lần lợi nhuận 12 tháng (lợi nhuận dương) | 4.2 |
| Lợi nhuận sau thuế 12 tháng âm | Tổng 4 quý (hoặc cả năm) nhỏ hơn 0 | 2.3 |
| Biên lợi nhuận gộp giảm liên tiếp | Giảm `MARGIN_DOWN_PERIODS` = 3 kỳ liên tiếp | 2.2 |
| Tài sản ngắn hạn ít hơn nợ ngắn hạn | Tỷ số thanh toán hiện hành dưới 1 | 3.4 |

## Test

`tests/test_financials.py`: đọc bảng vnstock (hồ sơ v5, v6), đẳng thức kế toán của DEMO, thác và cầu cộng đúng, cán cân
bằng nhau, TTM, mẫu chưa hỗ trợ, lưu và tải lại, đồng bộ bỏ qua mã còn mới, lỗi một mã, dừng khi lỗi khóa, route.
