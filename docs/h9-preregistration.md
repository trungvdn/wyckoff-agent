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

## Kết quả (10/11/2026): KHÔNG CHẤP NHẬN cả H9a và H9b, hai file cấu hình để tắt

Lệnh: `python scripts/h9_eval.py --cache-dir output/h8/cache --out output/h9 --workers 10 --reference-v3`, chạy một lần ngày 10/11/2026 ở commit `53973f6` (script và test của hàm chấm đã commit trước khi chạy). Mẫu 311 mã, range xác nhận từ 01/01/2018, `Config()` mặc định. Bảng đầy đủ: `output/h9/report.md`, `output/h9/summary.csv`. Không chỉnh tham số nào sau khi xem kết quả.

| Tiêu chí | H9a | H9b |
|---|---|---|
| 1. ≥ 1.500 range đã kết thúc | **Trượt: 433** | **Trượt: 165** |
| 2. Số range thật ≥ 1,5 lần trung bình placebo | **Trượt: 1,00 lần** | Đạt: 2,72 lần |
| 3. Quay lại biên cũ ≤ 50% và thấp hơn từng placebo ≥ 5 điểm % | **Trượt: 52,7%, cách placebo gần nhất 2,3 điểm** | **Trượt: 55,8%, cách placebo gần nhất -6,9 điểm** |
| 4. Tiêu chí 2 và 3 ở cả hai giai đoạn | **Trượt: 2018–2022: 0,97 lần, 54,5%, cách 1,5; 2023–nay: 1,04 lần, 50,5%, cách 3,0** | **Trượt: 2018–2022: 2,01 lần, 65,7%, cách -23,4; 2023–nay: 3,59 lần, 49,0%, cách -6,1** |
| 5. Tiêu chí 2 và 3 so với placebo xáo khối 20 phiên | **Trượt: 0,83 lần, cách 2,3 điểm** | **Trượt: 1,57 lần, cách 1,4 điểm** |
| Kết luận | **KHÔNG CHẤP NHẬN** | **KHÔNG CHẤP NHẬN** |

Ở tiêu chí 3, 4, 5, "cách" là tỷ lệ của placebo trừ tỷ lệ của dữ liệu thật; số âm nghĩa là dữ liệu thật quay lại biên cũ **nhiều hơn** placebo.

Đọc kết quả:

- **H9a không làm range khác placebo.** Đòi 3 lần chạm mỗi biên và 30 phiên cắt số range từ 6.643 xuống 433 trên dữ liệu thật, nhưng placebo cũng còn 369 đến 519. Bản xáo khối 20 phiên còn nhiều range hơn dữ liệu thật (519 so với 433). "Biên được kiểm tra nhiều lần" xuất hiện trên dữ liệu không có cấu trúc gần như nhiều bằng trên dữ liệu thật.
- **H9b đạt tiêu chí 2 đúng theo cách cơ học đã nêu ở mục hạn chế.** Dữ liệu thật có 165 range, hai bản xáo từng ngày chỉ 45 và 32, nhưng bản xáo khối 20 phiên còn 105 (1,57 lần). Điều kiện ATR và volume co lại chủ yếu nhận ra cụm biến động, một tính chất mà xáo từng ngày phá mất.
- **Cú thoát không bớt nhiễu.** Tỷ lệ quay lại biên cũ là 52,7% (H9a) và 55,8% (H9b), so với 55,4% của bộ phát hiện hiện tại. Với H9b, dữ liệu thật còn quay lại nhiều hơn bản placebo seed 1 (48,9%), và ở 2018–2022 lên tới 65,7%.
- **Cả hai trượt tiêu chí 1.** 433 và 165 range trên 311 mã trong gần 9 năm là quá ít để kiểm định các lớp phía sau; 108 mã không có range H9a nào, 197 mã không có range H9b nào.
- **Dòng đối chứng tái lập đúng điều tra H8:** 6.643 range đã kết thúc và 55,4% quay lại biên cũ trên dữ liệu thật; 7.099 đến 7.451 range trên placebo.
- Độ dài trung vị trong bảng tham khảo tính từ phiên bắt đầu range đến phiên xác nhận thoát, nên lớn hơn con số 25 phiên của điều tra H8 (tính từ phiên xác nhận range).

Hệ quả:

1. **Giữ bộ phát hiện range hiện tại.** `config/h9a.yaml`, `config/h9b.yaml` để tắt; không bật, không gộp vào `config/v3.yaml`.
2. **Siết điều kiện hình thành theo hình dạng giá không giải quyết được vấn đề:** số lần chạm biên và độ dài là những thứ dữ liệu xáo trộn cũng tạo ra được. Biến động co lại thì phân biệt được với xáo từng ngày, nhưng không làm cú thoát đáng tin hơn.
3. **Mọi nhãn dựa vào range vẫn chỉ nên đọc là mô tả**, như kết luận của điều tra H8.
4. Biến thể khác (ví dụ đổi quy tắc thoát thay vì quy tắc hình thành, hoặc dùng mẫu mới) phải đăng ký thành giả thuyết mới; không thử lại H9a, H9b với ngưỡng khác.

### Tham khảo, `Config()` mặc định (không dùng để chấm)

| Biến thể | Dữ liệu | Range đã kết thúc | Số mã có range | Quay lại biên cũ (%) | Sau thoát lên / xuống (%) | Thoát lên (%) | Độ dài trung vị | Chiều cao trung vị (ATR) | Lợi suất 20 phiên sau thoát lên / xuống (%) | Lợi suất 60 phiên sau thoát lên / xuống (%) |
|---|---|---|---|---|---|---|---|---|---|---|
| hiện tại | thật | 6.643 | 311 | 55,4 | 55,2 / 55,7 | 52,5 | 56 | 4,73 | 2,3 / 0,5 | 5,8 / 2,0 |
| hiện tại | xáo từng ngày, seed 1 | 7.379 | 311 | 59,2 | 57,9 / 60,8 | 55,0 | 51 | 5,02 | 0,9 / 1,0 | 3,3 / 3,8 |
| hiện tại | xáo từng ngày, seed 2 | 7.451 | 311 | 59,1 | 57,7 / 60,8 | 55,3 | 51 | 4,99 | 1,3 / 1,3 | 3,5 / 3,8 |
| hiện tại | xáo khối 20 phiên | 7.099 | 311 | 55,0 | 53,3 / 57,0 | 54,9 | 56 | 4,78 | 1,2 / 1,3 | 3,6 / 4,0 |
| H9a | thật | 433 | 203 | 52,7 | 49,1 / 56,6 | 52,7 | 117 | 4,21 | 1,8 / 0,2 | 6,6 / 3,4 |
| H9a | xáo từng ngày, seed 1 | 411 | 235 | 59,9 | 58,6 / 61,5 | 57,7 | 87 | 4,72 | 0,7 / 0,4 | 2,5 / 3,4 |
| H9a | xáo từng ngày, seed 2 | 369 | 203 | 63,1 | 62,5 / 64,1 | 58,5 | 89 | 4,70 | 0,3 / 1,3 | 1,8 / 4,6 |
| H9a | xáo khối 20 phiên | 519 | 230 | 54,9 | 54,9 / 55,0 | 55,5 | 109 | 4,51 | 1,0 / 2,0 | 2,6 / 6,3 |
| H9b | thật | 165 | 114 | 55,8 | 48,8 / 63,0 | 50,9 | 94 | 4,19 | 2,7 / 1,6 | 3,0 / 4,3 |
| H9b | xáo từng ngày, seed 1 | 45 | 43 | 48,9 | 50,0 / 47,6 | 53,3 | 76 | 4,83 | 5,5 / 4,0 | 11,2 / 8,9 |
| H9b | xáo từng ngày, seed 2 | 32 | 32 | 56,2 | 50,0 / 62,5 | 50,0 | 73 | 4,49 | 2,6 / -0,3 | 2,0 / 6,6 |
| H9b | xáo khối 20 phiên | 105 | 81 | 57,1 | 50,9 / 64,6 | 54,3 | 93 | 4,38 | 1,2 / 1,9 | 1,3 / 4,8 |

### Tham khảo, `config/v3.yaml` cộng quy tắc của biến thể (không dùng để chấm)

| Biến thể | Dữ liệu | Range đã kết thúc | Số mã có range | Quay lại biên cũ (%) | Sau thoát lên / xuống (%) | Thoát lên (%) | Độ dài trung vị | Chiều cao trung vị (ATR) | Lợi suất 20 phiên sau thoát lên / xuống (%) | Lợi suất 60 phiên sau thoát lên / xuống (%) |
|---|---|---|---|---|---|---|---|---|---|---|
| hiện tại | thật | 7.713 | 311 | 55,0 | 55,9 / 54,0 | 52,8 | 53 | 3,91 | 1,6 / 0,5 | 5,6 / 2,1 |
| hiện tại | xáo từng ngày, seed 1 | 8.420 | 311 | 59,2 | 57,5 / 61,2 | 53,3 | 49 | 4,19 | 1,4 / 1,3 | 3,6 / 3,4 |
| hiện tại | xáo từng ngày, seed 2 | 8.450 | 311 | 60,1 | 58,3 / 62,3 | 54,4 | 49 | 4,19 | 1,2 / 1,3 | 3,3 / 4,0 |
| hiện tại | xáo khối 20 phiên | 8.141 | 311 | 55,2 | 54,1 / 56,4 | 54,2 | 52 | 3,90 | 1,4 / 1,2 | 4,2 / 3,5 |
| H9a | thật | 572 | 237 | 54,9 | 52,2 / 57,7 | 51,2 | 103 | 3,18 | 0,1 / 0,0 | 5,0 / 2,1 |
| H9a | xáo từng ngày, seed 1 | 425 | 225 | 52,0 | 49,6 / 55,0 | 55,5 | 92 | 3,92 | 3,3 / 0,1 | 5,0 / 3,6 |
| H9a | xáo từng ngày, seed 2 | 448 | 246 | 60,0 | 61,3 / 58,5 | 54,2 | 95 | 3,92 | -0,3 / 0,5 | 1,5 / 2,4 |
| H9a | xáo khối 20 phiên | 638 | 253 | 52,4 | 53,4 / 51,0 | 54,5 | 99 | 3,41 | 0,8 / -0,1 | 1,6 / 1,9 |
| H9b | thật | 243 | 161 | 56,8 | 50,4 / 62,9 | 49,0 | 88 | 3,23 | 1,9 / 1,5 | 3,7 / 3,1 |
| H9b | xáo từng ngày, seed 1 | 58 | 54 | 58,6 | 53,3 / 64,3 | 51,7 | 92 | 4,17 | 4,6 / 0,4 | 2,7 / 4,4 |
| H9b | xáo từng ngày, seed 2 | 63 | 60 | 60,3 | 63,9 / 55,6 | 57,1 | 74 | 3,13 | -0,3 / -0,7 | -1,6 / 2,7 |
| H9b | xáo khối 20 phiên | 157 | 124 | 56,1 | 54,4 / 57,7 | 50,3 | 79 | 3,04 | -0,5 / 0,0 | 1,6 / 0,8 |

Trên `config/v3.yaml` kết quả cùng hướng: H9a 572 range trên dữ liệu thật so với 425 đến 638 trên placebo; H9b 243 so với 58 đến 157; tỷ lệ quay lại biên cũ 54,9% và 56,8%.
