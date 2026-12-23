# Báo cáo tài chính ở trang Phân tích cơ bản (#100)

Yêu cầu và kế hoạch duyệt ngày 02/12/2026. Trang `/co-phieu/<mã>/co-ban` (mục con Phân tích cơ bản của menu Phân tích
cổ phiếu) vẽ ba báo cáo tài chính thành hình để đọc nhanh thay vì bảng số khô, rồi nối với khóa Phân tích cơ bản
doanh nghiệp (#93) để vừa học vừa thực hành.

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1 | Số liệu, bốn tab báo cáo, mẫu doanh nghiệp thường | Xong |
| 2 | Nhãn bài học trên mỗi hình (mở bài trong ngăn bên), nút "Xem trên mã thật" trong bài ([mục dưới](#nối-với-khóa-học)) | Xong 02/12/2026 |
| 3 | Câu hỏi thực hành sinh từ số liệu thật, chấm bằng code, tính vào tiến độ khóa học và Hành trình | Xong 02/12/2026 |
| 4 | Làm lại tab Tổng quan và thanh mã, tab Định giá ngược, tab Luận điểm của bạn (mockup duyệt 23/12/2026) | Xong 23/12/2026 |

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
| Tổng quan (mặc định) | [Câu chuyện 12 tháng](#tổng-quan) cạnh ba hình chung trục quý (doanh thu, biên gộp, lợi nhuận) | Tách ROE; lợi nhuận so với tiền thật; dấu hiệu cần đọc kỹ; định giá và giao dịch (P/E, P/B, KLTB 20 phiên, ATR, hiệu suất 1T/3T, Room ngoại). Mã chưa có báo cáo vẫn hiện khối cuối |
| Kết quả kinh doanh (`ket-qua-kinh-doanh`) | Thác "100 đồng doanh thu còn lại bao nhiêu": doanh thu, giá vốn, lợi nhuận gộp, chi phí bán hàng, quản lý, hoạt động tài chính, thu nhập khác (phần còn lại để các bước cộng đúng), thuế, lợi nhuận sau thuế | Doanh thu, lợi nhuận, biên gộp từng kỳ; tăng trưởng so cùng kỳ |
| Cân đối kế toán (`can-doi-ke-toan`) | Hai cột chồng 100% Tài sản và Nguồn vốn, thanh kéo xem cơ cấu qua các kỳ | Nợ phải trả, vốn chủ từng kỳ; nợ trên vốn chủ, thanh toán hiện hành |
| Lưu chuyển tiền tệ (`luu-chuyen-tien-te`) | Cầu tiền đầu kỳ → kinh doanh → đầu tư → tài chính (→ tỷ giá, khác) → tiền cuối kỳ | Lợi nhuận so với tiền từ kinh doanh từng kỳ; tỷ lệ 12 tháng |
| Sức khỏe tài chính (`suc-khoe`) | Dấu hiệu cần đọc kỹ (bài 6.2) | ROE, ROA 12 tháng theo vốn, tài sản bình quân |
| Định giá ngược (`dinh-gia-nguoc`) | Lợi nhuận phải tăng bao nhiêu mỗi năm theo giả định của người dùng ([dưới đây](#định-giá-ngược)) | Bảng theo mức lãi mong muốn và P/E khi bán |
| Luận điểm của bạn (`luan-diem`) | Ghi chú và điều kiện riêng của từng tài khoản ([dưới đây](#luận-điểm-của-bạn)) | |

Thanh mã: mã, giá đóng cửa, thời điểm số liệu, vốn hóa, P/E, P/B, EPS và các nút. Thiếu chỗ thì cả nhóm xuống hàng, không cắt
số. P/B ở `/api/stocks/{mã}/summary`: giá đóng cửa chia giá trị sổ sách mỗi cổ phiếu (`book_value`: vốn chủ của cổ đông công ty
mẹ ở kỳ cân đối gần nhất, quý hoặc năm, chia cổ phiếu lưu hành); vốn chủ âm hay chưa có báo cáo thì không tính. Khối `overview` của
`financial_view` (12 tháng so với 12 tháng trước, `spark` 8 kỳ) còn dùng cho popup Phân tích nhanh, Thực hành và luận điểm.

Mỗi tab báo cáo có bảng số đầy đủ (tỷ đồng) đóng sẵn. Chuyển Theo quý, Theo năm giữ số cũ làm mờ tới khi số mới về.

Bố cục (07/12/2026): hàng 4 thẻ chỉ số, rồi thẻ biểu đồ xếp lưới 12 cột từ màn rộng 1280px, thẻ chính rộng hơn thẻ phụ
(Kết quả kinh doanh 8/4, Cân đối kế toán 7/5, Lưu chuyển tiền tệ 8/4 rồi 5/7, Sức khỏe tài chính 5/7); màn hẹp hơn hai cột
đều hoặc một cột. Hàng tab và nút Theo quý, Theo năm ghim ở đầu khung khi cuộn (dưới thanh điều hướng của site), kèm mã, giá
thu gọn khi thẻ đầu trang đã khuất. Chú giải của biểu đồ cột theo kỳ và biểu đồ đường là nút: bấm để ẩn, hiện từng chỉ số, trục
tính lại theo chỉ số đang hiện, luôn giữ ít nhất một chỉ số. Mã chưa có báo cáo hoặc lập theo mẫu riêng hiện bố cục tab mờ
kèm hộp giải thích, nút xem dữ liệu mẫu mã DEMO đúng tab đang xem và nút về tab Tổng quan.

### Tổng quan

Khối `brief` của `/financials` (`wyckoff/fin_brief.py`), chỉ có ở chế độ quý. Tab này luôn dùng báo cáo quý. Câu chữ soạn theo mẫu, không
dùng LLM.

- **Câu chuyện:** tiêu đề so doanh thu với lợi nhuận 12 tháng (`headline`: tăng, giảm, đi ngang dưới 1%, lỗ, từ lỗ sang lãi), một
  câu về biên gộp và quý gần nhất, tối đa ba số kèm bài học (biên gộp quý, tiền kinh doanh, số ngày thu tiền).
- **Ba hình chung trục quý** (`TrendPanels.tsx`): chọn một quý thì cả ba cùng đổi. Đường tím (`--color-fin-yoy`) là % so với cùng quý
  năm trước, vẽ đè lên cột, số ghi tại điểm. Hai hình cột dùng chung một thang %, tự giãn theo số trong khoảng -100% tới 200%; điểm
  vượt khoảng vẽ ở mép kèm mũi tên, số vẫn là số thật. Cùng kỳ lỗ hoặc bằng 0 thì để trống.
- **Tách ROE:** biên ròng (lợi nhuận cổ đông công ty mẹ) × vòng quay tài sản × đòn bẩy, vốn và tài sản bình quân đầu, cuối 12 tháng,
  bằng đúng ROE ở tab Sức khỏe. Phần kéo ROE nhiều nhất chọn theo logarit tỷ số hai kỳ. Kỳ trước thiếu số đầu kỳ thì không so.
- **Lợi nhuận và tiền thật:** lợi nhuận, tiền kinh doanh, tiền còn lại sau đầu tư (12 tháng). Số ngày thu tiền = phải thu ngắn hạn
  cuối kỳ ÷ doanh thu 12 tháng × 365; số ngày tồn kho = tồn kho cuối kỳ ÷ giá vốn 12 tháng × 365.

### Định giá ngược

`GET /api/stocks/{mã}/implied-growth` (`wyckoff/implied_growth.py`). Giải tốc độ tăng lợi nhuận `g` mỗi năm:

```
giá × (1 + mức lãi mong muốn)^n = EPS 12 tháng × (1 + g)^n × P/E khi bán
```

Server trả cả lưới giả định (mức lãi 6–24%, P/E từ khoảng một phần ba tới gấp đôi hiện tại, 3, 5, 10 năm), trang chỉ tra ô khi kéo thanh trượt.
Mặc định 12%, 5 năm, P/E gần mức hiện tại. EPS âm hoặc chưa có thì trang nói rõ lý do. Không có giá mục tiêu, vùng mua, nhãn đắt hay rẻ;
chưa tính cổ tức, phát hành thêm, thuế, phí.

### Luận điểm của bạn

`wyckoff/theses.py`, bảng `user_theses`: mỗi tài khoản, mỗi mã một dòng (tối đa 50 mã), ghi chú tới 2.000 ký tự và tới 6 điều kiện trên
sáu chỉ số (`METRICS`): biên gộp quý, doanh thu và lợi nhuận 12 tháng so cùng kỳ, ROE, tiền kinh doanh trên lợi nhuận, nợ trên vốn chủ.

- Dữ liệu riêng: đọc qua `for_user`, không gửi LLM, Telegram, email. Tin chuông có chỉ số, số hiện tại và mốc, không có ghi chú.
- `scripts/send_alerts.py` (16:25) kiểm mọi luận điểm, không cần kênh nhận. Chỉ báo khi một điều kiện **đổi** giữa đúng và không còn
  đúng so với lần kiểm trước; lúc lưu là mốc đầu. Thiếu số thì giữ kết quả cũ.
- Báo cáo chỉ đổi sau khi chạy `scripts/sync_financials.py`, nên tin về theo lịch đồng bộ đó.

### Nhận xét nhanh

Dòng đầu tiên của ba tab Kết quả kinh doanh, Cân đối kế toán, Lưu chuyển tiền tệ, trên hàng thẻ chỉ số: một câu theo mẫu
do server soạn từ `kpis` của tab (trường `insight`), kèm nhãn bài học mở ngăn bên. Chỉ mô tả số đã có, không đánh giá tốt
xấu, không khuyến nghị; thiếu số thì không có dòng này.

| Tab | Hàm | Nội dung | Bài |
|---|---|---|---|
| Kết quả kinh doanh | `income_insight` | Doanh thu, lợi nhuận so cùng kỳ, biên gộp mở rộng hay thu hẹp | 2.2, 2.3, 2.4 |
| Cân đối kế toán | `balance_insight` | Tổng tài sản so cùng kỳ, khoản tài sản tăng (giảm) nhiều nhất, phần tăng giảm đến từ nợ phải trả và vốn chủ bao nhiêu; nợ trên vốn chủ, tài sản ngắn hạn đủ phủ nợ ngắn hạn hay không | 3.4 khi thanh toán hiện hành dưới 1; 3.3 khi nợ trên vốn chủ trên 2 lần; 3.2 khi phải thu hoặc tồn kho đổi nhiều nhất; còn lại 3.1 |
| Lưu chuyển tiền tệ | `cash_insight` | Tiền từ kinh doanh 12 tháng so với lợi nhuận, còn dư hay thiếu sau đầu tư | 4.1, 4.2, 4.3 |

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

## Nối với khóa học

Giai đoạn 2, duyệt và làm ngày 02/12/2026. Trang và khóa Phân tích cơ bản doanh nghiệp (`co-ban`, #93) dẫn qua lại hai chiều,
dùng chung một bảng ánh xạ `FUNDAMENTAL_CHARTS` trong `wyckoff/course.py`. Mỗi dòng của bảng gồm id thẻ trên trang (khớp
`id` của tiêu đề, khối hoặc ô P/E, P/B), tab `?muc=` và bài.

| Tab | Thẻ → bài |
|---|---|
| Tổng quan | Ba hình chung trục quý 2.4, Biên gộp 2.2, Tách ROE 5.1, Dấu hiệu 6.2, Tiền thật 4.2, Giá đang chờ đợi điều gì 5.3, P/E 5.3, P/B 5.2 |
| Kết quả kinh doanh | Thác lợi nhuận 2.3, Cơ cấu chi phí 2.3, Doanh thu và lợi nhuận qua các kỳ 2.4, Biên lợi nhuận 2.2 |
| Cân đối kế toán | Cán cân 3.1, Tăng giảm so với cùng kỳ 3.2, Nợ và vốn chủ 3.3, Khả năng trả nợ ngắn hạn 3.4 |
| Lưu chuyển tiền tệ | Tiền đi đâu 4.1, Ba dòng tiền đi chiều nào 4.1, Lợi nhuận so với tiền thật 4.2, Ba dòng tiền qua các kỳ 4.3 |
| Sức khỏe tài chính | Dấu hiệu cần đọc kỹ 6.2 (mỗi dấu hiệu giữ bài riêng ở bảng trên), ROE và ROA 5.1, Khả năng thanh toán 3.4 |

**Hình → bài.** Góc mỗi thẻ có nhãn "Bài 2.3" (thêm tên bài khi màn rộng). Bảng lấy từ nhóm `charts` của
`GET /api/courses/co-ban/links`; bài chưa có trên máy chủ thì nhãn ẩn. Nhận xét nhanh, mẫu hình dòng tiền và từng dấu hiệu
vẫn dùng bài do `financial_view` chọn theo số liệu, cùng kiểu nhãn. Bấm nhãn mở ngăn bên (`LessonDrawer`,
`web/components/fundamental/LessonDrawer.tsx`): bên phải trên máy tính, kéo lên từ dưới trên điện thoại. Ngăn hiện bài
đọc và nút "Mở trang bài học" (trang đó có video, quiz). Bài đang mở ghi ở `?bai=2-3`: Back hoặc nút đóng thì ngăn đóng, Esc
cũng đóng; link có `?bai=` mở thẳng ngăn. Mở bài trong ngăn ghi tiến độ "đang học" như mở trang bài
(`recordProgress`). Khóa này không có slide nên ngăn không tính "đã học".

**Bài → hình.** API bài học (`GET /api/courses/co-ban/{mã bài}`) có thêm `practice: {tab, chart, symbols}`.
`practice_target` lấy dòng đầu tiên của bảng có bài đó, nên hình ở tab chi tiết đứng trước thẻ ở Tổng quan. Ba bài không
có nhãn riêng vẫn có hình thực hành (`FUNDAMENTAL_PRACTICE_ONLY`): 2.1 Doanh thu, 2.5 Chất lượng lợi nhuận, 6.3 Checklist.
Bài không có hình tương ứng (1.x, 5.4, 5.5, 6.1) và khóa khác trả `practice: null`. Bài có `practice` hiện thẻ "Thực hành
trên mã thật":

- Mã mặc định là mã người dùng xem gần nhất ở trang Phân tích cơ bản, lưu ở `localStorage` `wyckoff.fundamental.last`.
- Sau đó là mã ví dụ `PRACTICE_SYMBOLS` (DGC, FPT, HPG, MWG, VNM) trong `wyckoff/financials.py`. Server chỉ trả mã đã có báo
  cáo mẫu `DN` (`FinancialStore.practice_symbols`), xếp ABC; chưa có mã nào thì trả `DEMO`. Trang ghi rõ đây là ví dụ,
  không phải khuyến nghị.
- Nút mở `/co-phieu/<mã>/co-ban?muc=<tab>&hinh=<thẻ>&tu-bai=<bài>` (`practiceHref`). Trang cuộn tới thẻ, viền sáng 3 giây,
  rồi bỏ `hinh` khỏi URL. Thanh trên đầu ghi "Đang thực hành Bài 2.3 trên số liệu thật của <mã>" kèm link "← Quay lại bài".

Thêm hình mới thì thêm dòng vào `FUNDAMENTAL_CHARTS` với id thẻ khớp trang; `test_hinh_co_ban_tro_toi_bai_co_that` kiểm
mọi bài có thật trong `docs/fundamental`, id thẻ không trùng, tab hợp lệ.

## Thực hành trên số liệu thật

Giai đoạn 3, duyệt và làm ngày 02/12/2026. 17 bài có hình (2.1–2.5, 3.1–3.4, 4.1–4.3, 5.1–5.3, 6.2, 6.3) có thêm tab
**Thực hành** ở trang bài học: 3 câu trắc nghiệm sinh từ `financial_view` (chế độ quý) của một mã, code tính đáp án, không
dùng LLM (`wyckoff/fin_practice.py`, mỗi bài một hàm trong `LESSONS`).

- **Dạng câu.** Câu tính số (biên, tăng trưởng, tỷ số, tỷ đồng) và câu đọc nhãn (mẫu hình dòng tiền, mức nợ, đủ phủ nợ ngắn
  hạn, dấu hiệu đang xuất hiện). Chỉ hỏi số liệu nói gì, không hỏi "có nên mua".
- **Phương án sai là lỗi hay gặp**, mỗi phương án kèm ghi chú hiện khi chọn sai: biên ròng thay biên gộp, so quý liền trước
  thay cùng kỳ, % thay đổi thay điểm %, một quý thay 12 tháng, số nghịch đảo. Không đủ 4 phương án khác nhau sau khi định
  dạng thì thêm số lệch (×1,5, ×0,5, ×2, đổi dấu) với ghi chú chung.
- **Tất định.** Đề xác định bởi (bài, mã, kỳ báo cáo, ngày giá với bài 5.2, 5.3); thứ tự phương án trộn theo băm của bộ đó.
  Trình duyệt chỉ nhận câu hỏi, phương án và `key` (băm nội dung đề). Lúc nộp server dựng lại đề; `key` khác (số liệu vừa
  đồng bộ, hoặc sang phiên mới với bài định giá) thì trả 409 và giao diện tải đề mới.
- **Thiếu số.** Câu thiếu số thì bỏ; còn dưới 2 câu thì 404 "chọn mã khác". Bài 5.2, 5.3 dùng giá đóng cửa gần nhất, EPS
  (`cache/fundamentals.csv`) và giá trị sổ sách mỗi cổ phiếu như tab Tổng quan; mã DEMO dùng số cổ phiếu tổng hợp
  `DEMO_SHARES` (200 triệu).
- **Mã.** Cùng danh sách với thẻ "Thực hành trên mã thật": mã xem gần nhất, rồi mã ví dụ đã có báo cáo; ghi rõ là ví dụ.
- **Lưu và tiến độ.** Bảng `practice_attempts` (migration `course` bước 4: mã, kỳ, lựa chọn, điểm, `passed`). Đạt từ 70% số
  câu (cùng mốc quiz) thì bài tính là đã học (`course_progress`), tab có dấu ✓, mục lục khóa có nhãn "Thực hành".
  `GET .../progress` có thêm `practice: {mã bài: {count, symbol, period, score, total, passed, passed_symbols, at}}`.
  Hành trình: nhiệm vụ "Làm đạt thực hành trên số liệu thật ở 3 bài" ở chặng 5; lượt thực hành tính vào chuỗi ngày học
  ([journey.md](journey.md)).
- **Giao diện** (`web/components/course/PracticeView.tsx`): chọn mã, dòng "Số liệu Q3/2026 của <mã>", mỗi câu có link
  "Xem trên hình" mở đúng thẻ trên trang Phân tích cơ bản ở tab mới (giữ bài đang làm). Nộp xong hiện đáp án, ghi chú vì sao
  phương án đã chọn sai và cách tính bằng chính số liệu. Thẻ "Thực hành trên mã thật" có nút "Làm 3 câu thực hành".

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/courses/co-ban/{bài}/practice?ma=<mã>` | Đề không có đáp án: `symbol`, `period`, `label`, `price_day`, `key`, `questions` (`id`, `prompt`, `options`, `chart`, `tab`), `result` lần gần nhất. 404 khi bài không có thực hành hoặc mã chưa đủ số liệu, 422 mã sai dạng |
| POST | `/api/courses/co-ban/{bài}/practice/attempts` | Nộp `{symbol, key, answers}`: `score`, `total`, `passed`, `results` (`answer`, `correct`, `note`, `explain`, `chart`, `tab`), `result`. 409 khi `key` cũ, 422 khi thiếu câu |

## Test

`tests/test_fin_brief.py`: mẫu tiêu đề, số DEMO, tích ba phần bằng ROE, thiếu chỉ tiêu, định giá ngược giải đúng phương trình, EPS âm.
`tests/test_theses.py`: chỉ báo khi đổi trạng thái, thiếu số, mỗi người một kho, API, job ghi chuông. `tests_ui/test_fundamental_overview_ui.py`:
chọn quý bằng bàn phím, đổi giả định, lưu và xóa luận điểm, không tràn ngang từ 360 tới 1.440px.

`tests/test_financials.py`: đọc bảng vnstock (hồ sơ v5, v6), đẳng thức kế toán của DEMO, thác và cầu cộng đúng, cán cân
bằng nhau, TTM, mẫu chưa hỗ trợ, lưu và tải lại, đồng bộ bỏ qua mã còn mới, lỗi một mã, dừng khi lỗi khóa, route, mã ví dụ
thực hành chỉ lấy mẫu `DN`. `tests/test_course.py`: bảng hình → bài, `practice` của bài. `tests_ui/test_fundamental_course_ui.py`:
nhãn mở ngăn bên, Back và Esc đóng, nút "Xem trên mã thật" mở đúng tab, viền sáng hình, quay lại bài, làm bài thực hành.
`tests/test_fin_practice.py`: đủ 17 bài sinh đề với DEMO, đáp án khớp số của trang, đề tất định, thiếu số, đề công khai
không lộ đáp án, chấm và ghi chú câu sai, lưu theo người dùng, đạt thì đã học, nhiệm vụ Hành trình và chuỗi ngày, API.
