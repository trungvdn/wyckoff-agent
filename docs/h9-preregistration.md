# Giả thuyết H9 – bộ phát hiện range phân biệt được dữ liệu thật với dữ liệu xáo trộn (chốt trước khi chạy, 10/11/2026)

Nguồn: hệ quả 4 của [điều tra H8](h8-investigation.md): bộ phát hiện range là điểm yếu nền tảng hơn từng sự kiện. H9 kiểm tra xem hai cách dựng range chặt hơn có tìm ra range mà dữ liệu xáo trộn không có, và có cho cú thoát ít nhiễu hơn hay không. Quy tắc do Claude đề xuất; người dùng duyệt 10/11/2026. **Chưa viết mã, chưa chạy số liệu nào của hai quy tắc này.**

Kết quả đã biết trước khi đề xuất (nên không hoàn toàn mù), đều của bộ phát hiện hiện tại trên `Config()` mặc định, từ điều tra H8:

- Số range đã kết thúc: 6.643 trên dữ liệu thật; khoảng 7.100 đến 7.450 trên ba bản placebo. Tỷ lệ thật so với placebo khoảng 0,92.
- 55,4% range quay lại biên cũ trong 30 phiên sau khi thoát; placebo 58,9%.
- Độ dài trung vị 25 phiên (placebo 21), chiều cao trung vị 4,73 ATR (placebo 5,0).
- Số đo khám phá ngày 10/11/2026 cho BC và SOS (`docs/event-definitions.md`) cũng cho thấy bước xác nhận sự kiện không phân biệt được dữ liệu thật với placebo. Hai quy tắc dưới đây không được chỉnh theo các số này.

## Quy tắc

Cả hai biến thể chỉ đổi điều kiện **hình thành** range trong `detect_trading_ranges`. Giữ nguyên: nguồn swing, cách lấy biên (resistance là swing high cao nhất, support là swing low thấp nhất trong cửa sổ), chiều cao tối đa 6 ATR, độ dốc tối đa 0,1 ATR mỗi phiên, dung sai close 0,5 ATR, `max_lookback` 250 phiên, và quy tắc thoát range (close ngoài biên quá 0,5 ATR trong 3 phiên liên tiếp). Mọi điều kiện tại phiên `t` chỉ dùng dữ liệu đến `t`.

Ký hiệu: `s` là phiên bắt đầu của cửa sổ đang xét, `t` là phiên đang xét, `ATR_t` là ATR tại `t`.

| | H9a: biên được kiểm tra nhiều lần | H9b: biến động co lại |
|---|---|---|
| Độ dài tối thiểu | `t − s` >= **30** phiên (hiện tại 20) | Như H9a |
| Số lần chạm biên trên | Tối thiểu **3** swing high trong cửa sổ có giá >= resistance − **0,5** `ATR_t` | Như H9a |
| Số lần chạm biên dưới | Tối thiểu **3** swing low trong cửa sổ có giá <= support + **0,5** `ATR_t` | Như H9a |
| Biến động co lại | Không xét | `ATR_t` <= **0,8** lần trung bình ATR của 60 phiên `[s − 60, s − 1]` |
| Volume lắng xuống | Không xét | Volume trung bình của `[s, t]` <= volume trung bình của `[s − 60, s − 1]` |

- Swing tạo ra biên tự nó được tính là một lần chạm.
- H9b: `s` < 60, hoặc đoạn 60 phiên trước `s` có ATR thiếu, thì cửa sổ đó không thành range.
- Neo SC–AR (`ranges.anchor_sc_ar`) để tắt như mặc định.
- Cấu hình: `config/h9a.yaml`, `config/h9b.yaml`, chỉ ghi các khóa của `ranges` cần đổi; mọi khóa khác là `Config()` mặc định, như H4 đến H8.

## Cách đo

- **Mẫu:** bản cache đóng băng của H8 (`output/h8/cache`, dữ liệu đến 03–04/11/2026), mọi mã có >= 300 phiên, trừ chỉ số: 311 mã. Chỉ tính range có `confirmed_date` từ 01/01/2018.
- **Placebo:** hàm `shuffle_days` của `scripts/h8_investigate.py`, hạt giống của từng mã là `seed + crc32(mã) % 100.000`. Ba bản như điều tra H8: xáo từng ngày `seed` 1, xáo từng ngày `seed` 2, xáo khối 20 phiên `seed` 3. Mỗi bản chạy lại toàn bộ pipeline với cùng cấu hình.
- **Range đã kết thúc:** `end_confirmed_idx` khác rỗng.
- **Quay lại biên cũ:** trong 30 phiên sau phiên xác nhận thoát có ít nhất một close nằm trong `[support, resistance]` (đúng cách đo `back_in_30` của điều tra H8). Range thoát khi còn dưới 30 phiên dữ liệu vẫn được tính với số phiên hiện có, như điều tra H8.
- **Giai đoạn:** theo `confirmed_date` của range: 2018–2022 và 2023–nay.
- **Dòng đối chứng:** bộ phát hiện hiện tại (`Config()`) được chạy lại bằng cùng script để so sánh trực tiếp; không dùng để chấm.

## Tiêu chí chấp nhận

Chấm riêng H9a và H9b, mỗi giả thuyết cần **cả 5**:

1. **Đủ mẫu:** tối thiểu 1.500 range đã kết thúc trên dữ liệu thật.
2. **Phân biệt được với placebo:** số range đã kết thúc trên dữ liệu thật >= 1,5 lần trung bình của ba bản placebo.
3. **Thoát range bớt nhiễu:** tỷ lệ quay lại biên cũ trên dữ liệu thật <= 50%, và thấp hơn tỷ lệ của **từng** bản placebo tối thiểu 5 điểm %.
4. **Ổn định theo thời gian:** tiêu chí 2 và 3 đạt ở cả 2018–2022 và 2023–nay, tính riêng từng giai đoạn.
5. **Không phải nhờ mất cụm biến động:** tiêu chí 2 và 3 đạt khi chỉ so với bản placebo xáo khối 20 phiên (tiêu chí 2: >= 1,5 lần số range của riêng bản này).

Chấp nhận chỉ là **đề xuất**: biến thể nằm sau khóa cấu hình, mặc định tắt. Bật cho dashboard (`config/v3.yaml`) cần người dùng duyệt riêng, sau khi đo lại sự kiện, pha, điểm tin cậy và backtest trên range mới, vì đổi range làm đổi tất cả các lớp này.
Không chấp nhận thì ghi kết quả vào file này, giữ hai file cấu hình ở trạng thái tắt. Không chỉnh ngưỡng sau khi xem kết quả; biến thể khác phải đăng ký thành giả thuyết mới (`H9c`...).

## Tham khảo (không dùng để chấm)

Với từng biến thể và dòng đối chứng, trên dữ liệu thật và từng bản placebo: số range, độ dài và chiều cao trung vị, tỷ lệ thoát lên, tỷ lệ quay lại biên cũ theo hướng thoát, số range mỗi mã mỗi năm, số mã không có range nào. Cùng các số đo trên `config/v3.yaml` (biên theo pivot của close) cộng thêm quy tắc của từng biến thể. Lợi suất 20 và 60 phiên sau khi thoát, theo hướng thoát.

## Hạn chế biết trước

- **Không phải mẫu mới.** 311 mã này đã dùng cho H4 đến H8, điều tra H8 và mọi số đo khám phá đến 10/11/2026. `vnstock` đang bị PyPI cách ly nên chưa có nguồn mẫu khác. Danh sách mã có thiên lệch sống sót. Không hiệu chỉnh cho số lần thử.
- **H9b có thể đạt tiêu chí 2 một cách cơ học.** Xáo từng ngày phá cụm biến động, nên điều kiện "ATR co lại so với 60 phiên trước" hiếm khi đạt trên hai bản placebo đó. Đạt tiêu chí 2 khi ấy chỉ nói rằng dữ liệu thật có cụm biến động, một tính chất đã biết, chưa phải cấu trúc Wyckoff. Tiêu chí 3 và 5 là chốt chặn cho trường hợp này; bản xáo khối 20 phiên cũng chỉ giữ được một phần cụm biến động.
- **Tiêu chí 1 có thể loại cả hai biến thể chỉ vì quá chặt.** Ngưỡng 1.500 range (khoảng 23% số range hiện tại) được chọn để các lớp sau còn đủ mẫu kiểm định, không vì lý do thống kê nào khác.
- **Các ngưỡng 3 lần chạm, 0,5 ATR, 30 phiên, 0,8 lần ATR và 60 phiên là lựa chọn đơn giản**, không tối ưu. Trượt không có nghĩa mọi cách dựng range đều vô ích.
- **Tiêu chí đo cấu trúc và độ nhiễu của cú thoát, không đo lợi suất.** Đạt cả 5 tiêu chí chưa cho thấy range mới có ích cho việc ra quyết định.
- **Placebo kiểu hoán vị** phá đà giá; chưa thử mô hình giả lập khác.
- **Chất lượng dữ liệu:** cache có phiên close bằng 0 ở NHT (2), NTC, PVP, SCS, VCA (mỗi mã 1). Placebo loại các phiên này; pipeline thật vẫn chạy trên chúng.

## Kết quả

Chưa chạy. Phần này chỉ được thêm vào sau khi chạy `scripts/h9_eval.py`, ghi kèm ngày và lệnh đã dùng; các phần trên không sửa.
