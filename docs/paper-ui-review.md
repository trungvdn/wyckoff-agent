# Rà soát giao diện Đầu tư giả lập (#105)

Phê bình thiết kế ngày 08/12/2026 trên bản chạy local (`serve.py` + `npm run dev`, tài khoản Tập luyện, mã FPT), desktop và mobile 375px. Chỉ xem và nhập thử, chưa gửi lệnh nào. Số đo cỡ chữ và vùng bấm lấy từ DOM (`getComputedStyle`, `getBoundingClientRect`). Khung trình duyệt rộng khoảng 800px khi chụp.

Mục đánh dấu **(cần xác nhận)** là điều chưa kiểm chứng đủ: làm bước xác nhận trước khi sửa.

Phạm vi: `web/components/paper/`, các tab Bảng giá, Đặt lệnh (Biểu đồ, Khớp lệnh, Sổ lệnh, Quy tắc bán, Thông tin), Sổ lệnh, Tài sản, Lịch sử. Quy tắc áp dụng: `.claude/rules/web.md`, `.claude/rules/money.md`, ba trạng thái loading, empty, error ở `CLAUDE.md`.

## Ưu tiên cao

| # | Việc | Ở đâu | Xong khi |
|---|---|---|---|
| 1 | Báo lỗi ngay tại ô Giá, Khối lượng: sai bước giá (ví dụ `47.27` ở HOSE), lẻ lô (`50`), ô trống. Viền đỏ, biểu tượng, câu ngắn có gợi ý giá hợp lệ gần nhất; nút Đặt lệnh tắt khi dữ liệu sai. Hiện nút "làm tròn về giá hợp lệ". Đo được: với `47.27` và KL `50`, nút vẫn bật, viền ô không đổi. **(cần xác nhận)** gửi thử một lệnh sai ở tài khoản Tập luyện để xem lỗi hiện ở đâu | `PaperTicket.tsx`, `estimate.ts` | Test giao diện cho ba lỗi trên; nút tắt kèm lý do |
| 2 | Điền sẵn giá gần nhất và KL 100, hoặc tắt nút cho tới khi nhập: hai ô đang trống (chỉ có placeholder) nhưng nút đã bật | `PaperTicket.tsx` | Mở trang thì không gửi được lệnh rỗng |
| 3 | Thống nhất và gắn nhãn các giá "hiện tại" của một mã: FPT hiện `47.25` (tiêu đề, biểu đồ, danh mục), `47.18` (lệnh khớp cuối ở tab Khớp lệnh), `47.10` (ô Khớp ở tab Thông tin). Gắn nhãn nguồn và thời điểm ("Đóng cửa", "Khớp cuối 13:39:31") hoặc dùng một giá chính. **(cần xác nhận)** nguyên nhân từng số trước khi chọn cách sửa | `PaperDepth.tsx`, `PaperInfo.tsx`, `PaperChart.tsx` | Một mã không còn hai giá không nhãn trên cùng màn hình |
| 4 | Trạng thái lỗi một thông báo duy nhất, tiếng Việt, có nút Thử lại, thay cho dòng "Lỗi máy chủ (500)" lặp ở biểu đồ, danh mục, thẻ đặt lệnh; tắt nút đặt lệnh khi chưa có giá. Thấy khi server chạy không có dữ liệu thị trường | `PaperTabShell.tsx`, `PaperTicket.tsx`, `PaperChart.tsx` | Chạy `serve.py --no-market`: một thông báo, nút Thử lại, nút Đặt lệnh tắt |
| 5 | Ô `—` ở tab Thông tin (P/E, EPS, Ngành) thành empty state có lý do ("Chưa có dữ liệu cơ bản", ngày cập nhật). **(cần xác nhận)** có phải do `cache/fundamentals.csv` thiếu trên máy này hay lỗi ở môi trường thật | `PaperInfo.tsx`, `wyckoff/fundamentals.py` | Không còn ô `—` không giải thích |

## Ưu tiên trung bình

| # | Việc | Ở đâu |
|---|---|---|
| 6 | Hộp Hướng dẫn sử dụng tự bật khi vào Bảng giá: chỉ hiện lần đầu, đóng được bằng Escape, nhớ "không hiện nữa". Escape không đóng được khi thử. **(cần xác nhận)** với tài khoản mới | `PaperGuide.tsx` |
| 7 | Bảng giá rộng 1709px trong khung 1444px, cột Tổng KL, Cao, Thấp bị cắt: cho ẩn/hiện Giá 3, KL 3, đưa Tổng KL lên trước | `PaperBoardView.tsx` |
| 8 | Thu gọn dải 4 thẻ chỉ số (khoảng 190px) để thấy nhiều mã hơn khi chưa cuộn | `IndexCards.tsx` |
| 9 | Rút gọn thẻ đặt lệnh: gom 6 mốc giá (Tham chiếu, Trần, Sàn, Thấp, TB, Cao) thành một dải, thu gọn "Lý do vào lệnh", đặt khối ước tính phí gần nút gửi để lỗi nằm trong tầm mắt | `PaperTicket.tsx` |
| 10 | Cân bằng nút Bán với nút Mua (nút Bán đỏ nâu mờ, trông như bị tắt) | `PaperTicket.tsx` |
| 11 | Đổi tên tab con "Sổ lệnh" trong Đặt lệnh (trùng trang Sổ lệnh cấp trên); phân biệt: tab con chỉ là lệnh của mã đang chọn | `PaperTabs.tsx`, `PaperOrdersView.tsx` |
| 12 | Tab Sổ lệnh: gộp 4 thẻ tổng quan với bộ lọc ngay dưới (cùng số 16, 0, 12, 4) | `PaperOrdersView.tsx` |
| 13 | Tab Khớp lệnh: đưa cảnh báo "Dữ liệu DNSE lưu từ 09:29:26 · chỉ để tham khảo" lên đầu bảng, ghi rõ thiếu từ mấy giờ; đặt tên đầy đủ cho cột M, B ("Mua chủ động", "Bán chủ động") | `PaperDepth.tsx` |
| 14 | Tab Quy tắc bán: tách xa nút Xóa khỏi Sửa, thêm xác nhận khi xóa; dòng nhiều quy tắc ghi rõ "2 quy tắc" thay vì "+1 quy tắc…" bị cắt; thêm giá trị tuyệt đối cạnh phần trăm của thanh tiến độ | `PaperRulesTab.tsx`, `PaperRules.tsx`, `ExitBadge.tsx` |
| 15 | Bộ chọn ngày ở Sổ lệnh, Lịch sử hiện `mm/dd/yyyy` của trình duyệt: dùng định dạng `dd/mm/yyyy` | `PaperOrdersView.tsx`, `PaperHistoryView.tsx`, `web/lib/format.ts` |
| 16 | Màu cơ cấu tài sản: tránh xanh lá cho "Tiền khả dụng" (trùng nghĩa token tăng giá `--color-pos`); dùng bảng màu trung tính | `PaperAssetsView.tsx` |
| 17 | Hiển thị đồng nhất đơn vị giá: ô nhập là nghìn đồng (`47.27`), ước tính là đồng (`47.270`); thêm "= 47.270 đ" cạnh ô | `PaperTicket.tsx`, `estimate.ts` |

## Khả năng tiếp cận

| # | Việc | Số đo |
|---|---|---|
| 18 | Chữ tối thiểu 12px cho thông tin ra quyết định: tiêu đề cột danh mục bên trái (`Mã`, `Giá`, `+/-%`, `KL`), `HOSE`, `Được cấp Margin 50%`, nút `25%` đến `100%`, `Vay Margin`, số margin ở dòng danh mục, `khả dụng`, `Chốt phiên` | Đang 10 đến 11px |
| 19 | Vùng bấm tối thiểu 24px (kể cả bằng padding): nút `?` giải thích, hàng mã ở danh mục bên trái, nút +/-, nút phần trăm | Nút `?` 14 đến 16px; hàng mã cao 17px |
| 20 | `aria-label` hoặc `label` gắn rõ cho ô Giá, Khối lượng (đang chỉ có `id`). **(cần xác nhận)** có `<label for>` hay không | Kiểm tra bằng trình đọc màn hình |
| 21 | Không chỉ dùng màu: thêm mũi tên hoặc dấu +/- ở cột Giá thị trường, biến động bảng giá | Cột Giá thị trường chỉ dùng màu |
| 22 | Đo lại tương phản ở nền gradient và trong biểu đồ canvas (quét DOM chỉ thấy chữ trên nền phẳng, không có chữ dưới 4,5:1) | Cần công cụ đo trên ảnh |

## Mobile (375px)

| # | Việc |
|---|---|
| 23 | Thanh tab (Biểu đồ, Khớp lệnh, Sổ lệnh, Quy tắc bán, Thông tin): "Thông tin" nằm ngoài tầm nhìn không có dấu hiệu cuộn |
| 24 | Dòng phụ của dải 4 số bị cắt (`Rút được 4.3…`, `Công ty Cổ …`, `+0.45 (+…`): xuống dòng hoặc rút gọn |
| 25 | **(cần xác nhận)** `scrollWidth` 428 so với 375 khi giả lập: kiểm tra có tràn ngang thật hay chỉ do giả lập |

## Việc nên giữ nguyên

Điểm tốt đã ghi nhận, không đổi khi sửa: ước tính phí, tổng tiền theo thời gian thực khi gõ; biểu đồ nến có đường giá vốn, lệnh chờ, trần, sàn, tham chiếu; tab Tài sản (NAV so với VN-Index, Max Drawdown, cơ cấu); tab Lịch sử (kết quả theo lý do vào lệnh, FIFO sau phí và thuế); tab Quy tắc bán gắn hành động cạnh thông tin; dải cảnh báo "không phải tài khoản thật"; số đều cột.

## Chưa xem

Khung Đặt lệnh khi phiên đang mở (thời gian thực), luồng gửi, sửa, hủy lệnh, hộp Đặt quy tắc, tài khoản Giải và Nhóm, Margin, bản tablet, chế độ sáng.

## Tiến độ (08/12/2026, nhánh `improve/105-ra-soat-ui-dau-tu-gia-lap`)

| # | Trạng thái | Ghi chú |
|---|---|---|
| 1 | Xong | Giá lệch lưới bước giá và khối lượng không phải bội số 100: viền đỏ tại ô, `aria-invalid`, nút điền mức hợp lệ (`Đặt 47.25`, `Đặt 47.30`, `Đặt 100 cp`), nút Đặt lệnh khóa. Dùng `tick_bands` của API và `roundToTick`, không chép bảng bước giá. Đã thử trên trình duyệt với FPT. Server vẫn kiểm tra lại ở hộp xác nhận, nên lỗi này nhẹ hơn lúc đầu tưởng |
| 2 | Không đổi | Ô trống đã có thông báo "Nhập mã, giá và khối lượng" khi bấm nút; giữ vì không điền sẵn giá, khối lượng theo quy ước của form |
| 3 | Một phần | Ô Khớp, Tổng KL, Tổng GT ở tab Thông tin lấy từ bảng lệnh khớp đã lưu (bắt đầu 09:29:26 hôm thử), nên 47.10 và 8,9 tr khác giá đóng cửa 47.25 và 12,0 tr cả phiên. Đã ghi "Lệnh khớp từ 09:29:26" dưới ba ô và sửa lời giải thích. Còn: nhãn ở tab Khớp lệnh (#13) |
| 4 | Một phần | `lib/api.ts`: lỗi 5xx không có `detail` hiện "Chưa tải được dữ liệu. Thử lại sau ít phút." thay cho "Lỗi máy chủ (500)". Thành phần mới `LoadError.tsx` có nút Thử lại, dùng ở tab shell, tab Thông tin, báo giá của thẻ đặt lệnh. Chưa thử bằng lỗi thật; còn biểu đồ (`PaperChart.tsx`), danh mục (`PaperWatchPanel.tsx`) |
| 5 | Xong | P/E, EPS: dòng "Chưa có dữ liệu" dưới dấu `—`; Ngành hiện "Chưa có dữ liệu". Chưa xác nhận nguyên nhân thiếu dữ liệu trên máy này |

### Nhóm ưu tiên trung bình (08/12/2026)

| # | Trạng thái | Ghi chú |
|---|---|---|
| 6 | Không đổi | Phát hiện sai: hộp Hướng dẫn dùng `<dialog>` gốc nên Escape đóng được, và chỉ tự mở một lần nhờ `localStorage` (lần đầu thấy do trình duyệt thử chưa có khóa này) |
| 7 | Chưa làm | Bảng giá có 25 cột trong tiêu đề nhóm; nút ẩn/hiện cần sửa cả tiêu đề lẫn từng ô, làm riêng |
| 8 | Chưa làm | `IndexCards.tsx` đang có thay đổi chưa commit của người dùng, không đụng |
| 9 | Xong | Trang Đặt lệnh thiết kế lại ngày 22/12/2026, phiếu lệnh cao cố định theo màn hình ([bố cục](paper-trading.md#bố-cục-trang-đặt-lệnh)) |
| 10 | Không đổi | Nút Mua, Bán là nút chọn chiều: bên không chọn mờ 45% là trạng thái có chủ ý (`aria-pressed`); chưa có ý kiến cần đổi |
| 11 | Hủy | Phát hiện sai: menu Đầu tư giả lập không có mục Sổ lệnh (chỉ Bảng giá, Đặt lệnh, Tài sản, Lịch sử), nên không có trùng tên ở cấp trên; tab con Sổ lệnh hiện mọi lệnh của tài khoản, đổi thành "Lệnh của mã" sẽ sai nghĩa. Đã hoàn tác tên và test. Trang `/dau-tu-gia-lap/so-lenh` còn tồn tại nhưng chưa có đường vào ở menu: cần người dùng quyết định giữ hay bỏ |
| 12 | Xong | Chip lọc trạng thái ở tab Sổ lệnh bỏ số đếm; số nằm ở 4 thẻ phía trên |
| 13 | Xong | Banner "Chỉ có lệnh khớp từ 09:29:26…" đầu bảng khi dữ liệu bắt đầu sau 09:05 (token `notice-warn`); cột "M/B" thành "Chủ động", "M", "B" thành "Mua CĐ", "Bán CĐ" kèm tooltip |
| 14 | Một phần | Hộp xác nhận xóa quy tắc đã có sẵn ("Xóa quy tắc bán của X?"); chỉ nâng "+N quy tắc khác" từ 11px lên 12px |
| 15 | Chưa làm | Ô ngày là `<input type="date">`: định dạng do trình duyệt quyết, cần bộ chọn ngày riêng |
| 16 | Không đổi | Donut dùng token `alloc-*` riêng, không dùng token tăng giảm |
| 17 | Xong | Dòng dưới ô Giá hiện "= 47.250 đ mỗi cổ phiếu" khi đã nhập giá |

## Nhóm khả năng tiếp cận (08/12/2026)

| # | Việc | Kết quả |
|---|---|---|
| 18 | Chữ dưới 12px | Đã đổi `text-[10px]`, `text-[11px]` thành `text-xs` ở 17 file (kể cả dấu `?` của HelpTip). Còn lại chỉ mũi tên sắp xếp 10px (trang trí). `IndexCards.tsx` chưa đụng vì đang có thay đổi dở. |
| 19 | Vùng bấm nhỏ | Mở rộng vùng bấm bằng `::before` cho nút 25/50/75/100% và tiêu đề cột sắp xếp của Bảng giá. Dòng mã trong Danh mục bấm cả dòng nên không tính. |
| 20 | Điều hướng bàn phím | Đã đạt sẵn (hộp thoại Hướng dẫn dùng `<dialog>` gốc, đóng bằng Escape). |
| 21 | Màu là tín hiệu duy nhất | Cột +/- vốn có dấu, không sửa. |
| 22 | Tương phản | Đo có tính độ trong suốt: nút Bán chưa chọn chỉ đạt 2,31 (do `opacity-45`), đã đổi sang kiểu viền + chữ `text-neg` (Mua tương tự). Nút 25–100% khi bị khóa đạt 2,82 nhưng là trạng thái disabled nên miễn trừ. |

Việc còn lại: tab/menu Sổ lệnh cấp trên (người dùng hoãn), mobile #23–25.
