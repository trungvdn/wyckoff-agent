# Mẫu hình LTSR có thông tin về lợi suất ngoài vị trí giá hay không (chốt trước khi chạy, 29/12/2026)

Mẫu hình `LOW_VOLUME_TEST_SHAKEOUT_REVERSAL` (Kiểm tra cung – Rũ bỏ – Đảo chiều, [ltsr.md](ltsr.md)) là giả thuyết riêng của Paper2Pro, không phải mẫu hình Wyckoff kinh điển. Ngưỡng lấy từ đề bài của người dùng ngày 29/12/2026, phần đề bài không nêu thì Claude đặt theo mức đã dùng trong dự án. **Chưa đo lợi suất nào trước khi viết bản này.** Bản này chưa được người dùng duyệt riêng và chưa commit trước khi chạy; người dùng yêu cầu làm liền một mạch.

## Đã biết trước khi chốt

- Đã chạy engine trên 10 mã (HPG, FPT, VCB, SSI, MWG, BCM, VNINDEX, DGC, NLG, AAA) và chỉ xem **số lượng** mẫu hình theo trạng thái: khoảng 60–90 mẫu hình mỗi mã trong 10 năm, khoảng 1/6 được xác nhận, thất bại nhiều nhất vì giá tiếp tục giảm.
- Sau lần đó sửa một lỗi logic tìm ra từ test tổng hợp: phiên lấy lại đáy có low cũng dưới đáy thì không được ghi nhận kiểm tra lại. Không ngưỡng nào đổi.
- Hai lượt chạy đầu của script dừng vì lỗi dữ liệu, chưa in số lợi suất nào: phiên có giá hoặc khối lượng bằng 0, và phiên có mở cửa hay đóng cửa nằm ngoài biên độ. Đã sửa cách xử lý: khối lượng 0 là thiếu dữ liệu, đoạn có phiên như vậy không tính là thu hẹp; biên độ được nới cho chứa mở cửa và đóng cửa. Không ngưỡng nào đổi.
- Điều tra H8, H10: Spring không hơn một phiên cùng vị trí giá. Vì vậy phải so với đối chứng cùng vị trí, không so với 0.

## Quy tắc

Đúng như `wyckoff/ltsr/` với `config/ltsr.yaml` (mặc định của `LtsrConfig`, mã phiên bản in ở kết quả) và `config/v3.yaml` cho swing, range, SC. Tín hiệu tính từ `detected_idx`: phiên hệ thống biết, không phải phiên của sự kiện.

## Cách đo

- **Dữ liệu:** bản chụp `cache/` ngày 29/12/2026 (tới phiên 28/12/2026), chép vào `output/ltsr/cache`. Mã có từ 300 phiên, trừ chỉ số.
- **Mẫu chính:** mã có trong cache H8. **Mẫu kiểm tra chéo:** mã còn lại (chủ yếu HNX, UPCOM cũ đủ thanh khoản).
- **Tín hiệu chính:** mọi lần chuyển sang CONFIRMED (V-Reversal và các dạng xác nhận khác) từ 01/01/2018. Về sau thất bại vẫn tính.
- **Lợi suất:** `bexcess_20` của `wyckoff.backtest.metrics`: mua ở open phiên sau, bán ở close phiên thứ 20, trừ chi phí khứ hồi 0,3% và phần beta nhân VN-Index.
- **Đối chứng:** mọi phiên khác phiên xác nhận của chính mã đó, từ phiên thứ 60 và từ 2018, ghép cùng ô theo: vị trí close trong biên độ 60 phiên, đà 20 phiên theo ATR, năm (mốc chia ô như H10). Chỉ dùng ô có từ 30 phiên đối chứng.
- **`D`:** trung bình của (lợi suất tín hiệu − trung bình đối chứng cùng ô), điểm %. Khoảng tin cậy 90% bootstrap theo mã, 2.000 lần, seed 7.
- **Placebo:** ba bản `STANDARD_PLACEBOS`, chạy lại toàn bộ pipeline.
- **Ngoài mẫu:** không tối ưu tham số nào trên dữ liệu nên không cần walk-forward để chọn ngưỡng; ổn định được kiểm bằng hai giai đoạn (2018–2022, 2023–nay) và mẫu mã riêng.

## Tiêu chí chấp nhận

Cần **cả 5**:

1. Từ 300 tín hiệu ghép được ở mẫu chính và từ 100 ở mẫu kiểm tra chéo.
2. Mẫu chính `D` ≥ +1,0 điểm % và cận dưới khoảng tin cậy 90% > 0.
3. `D` cao hơn từng bản placebo tối thiểu 1,0 điểm %.
4. `D` > 0 ở cả hai giai đoạn.
5. Mẫu kiểm tra chéo `D` ≥ +0,5 điểm %.

## Dùng kết quả thế nào

- **Trượt:** ghi vào đây; mẫu hình vẫn hiển thị vì chỉ mô tả trạng thái, nhưng giao diện phải nói rõ là chưa hơn mức nền và không được nói có lợi thế.
- **Đạt:** chỉ nói đúng điều tiêu chí đo.
- Không chỉnh ngưỡng sau khi xem kết quả. Biến thể khác là một giả thuyết mới.

## Tham khảo (không dùng để chấm)

- Bảy nhóm: chỉ T0; T0+T1; thêm từ chối giảm; thêm kiểm tra lại; xác nhận (không phải chữ V); V-Reversal; thất bại vì giá tiếp tục giảm. Mỗi nhóm: số mẫu, lợi suất 3/5/10/20/60 phiên (trung bình, trung vị, % dương), vượt VN-Index, MFE, MAE 20 phiên, % đóng cửa dưới đáy T1 trong 20 phiên, `D` 20 phiên.
- So sánh trong nhóm xác nhận: xuyên hỗ trợ hay không; KL T1 trên hay dưới TB20; KL T1/T0; từ chối nhanh (tối đa 2 phiên) hay chậm; có kiểm tra lại hay không; xu hướng; nhóm thanh khoản; điểm chất lượng.
- `D` khi đối chứng chỉ gồm phiên cầu (đủ bốn điều kiện nến xác nhận) không có mẫu hình: phần đóng góp riêng của chuỗi T0–T1.
- Tỷ lệ lấy lại hỗ trợ, số phiên trung bình tới xác nhận, tỷ lệ thất bại; kết quả trên chỉ số.

So nhiều nhóm một lúc thì có nhóm tốt do may rủi; các số này không điều chỉnh cho việc đó.

## Hạn chế biết trước

- Danh sách mã là mã còn niêm yết và đủ thanh khoản hiện nay: thiên lệch sống sót, không có dữ liệu mã đã hủy niêm yết để sửa.
- Mã và thời gian của mẫu chính đã dùng cho các giả thuyết trước. Bootstrap theo mã không xử lý hết tương quan cùng thời điểm.
- Chưa tính trượt giá ngoài 0,3%; tỷ lệ phiên vào lệnh mở cửa giá trần được in riêng.

## Kết quả (chạy ngày 29/12/2026)

Lệnh `python scripts/ltsr_eval.py --workers 11` trên bản chụp `output/ltsr/cache`. **Không chấp nhận:** bốn trong năm tiêu chí trượt. Phiên được xác nhận cho lợi suất
20 phiên thấp hơn phiên cùng vị trí giá, cùng đà, cùng năm; dữ liệu xáo trộn không kém dữ liệu thật; điểm chất lượng cao không đi cùng kết quả tốt hơn. Ngưỡng giữ nguyên
như đăng ký, không chỉnh theo bảng dưới. Mẫu hình vẫn hiển thị để mô tả diễn biến giá và khối lượng, giao diện ghi rõ lịch sử chưa cho thấy lợi thế.

Trong các bảng so sánh có vài nhóm nhỏ dương (khối lượng bán mạnh từ 3 lần phiên Test: +0,71). Đó là một trong hơn hai mươi nhóm xem sau khi đã biết kết quả, không phải
bằng chứng; muốn dùng thì phải đăng ký giả thuyết mới và chấm trên dữ liệu chưa xem.

Mẫu chính 300 mã, mẫu kiểm tra chéo 78 mã, tín hiệu xác nhận từ 01/01/2018, ngưỡng LTSR `f397721f`. `D` là chênh lệch lợi suất 20 phiên so với phiên cùng ô (điểm %), trong ngoặc là khoảng tin cậy 90%.

| Tiêu chí | Kết quả |
|---|---|
| 1. Từ 300 và 100 tín hiệu | Đạt: 2.728 và 603 |
| 2. Mẫu chính `D` ≥ +1,0, cận dưới > 0 | **Trượt: −0,44 [−0,77; −0,09]** |
| 3. Hơn từng bản placebo ≥ 1,0 điểm % | **Trượt: cách bản gần nhất −0,56** |
| 4. `D` > 0 ở cả hai giai đoạn | **Trượt: 2018–2022: −0,41; 2023–nay: −0,48** |
| 5. Mẫu kiểm tra chéo `D` ≥ +0,5 | **Trượt: +0,18 [−0,68; +1,08]** |
| Kết luận | **KHÔNG CHẤP NHẬN** |

### Placebo

| Dữ liệu | Tín hiệu ghép được | Lợi suất tín hiệu / đối chứng (%) | `D` 20 phiên |
|---|---|---|---|
| thật | 2.728 | −0,17 / +0,27 | −0,44 [−0,77; −0,09] |
| xáo từng ngày, seed 1 | 2.856 | +0,67 / +0,79 | −0,11 [−0,44; +0,23] |
| xáo từng ngày, seed 2 | 2.734 | +0,83 / +0,72 | +0,11 [−0,25; +0,48] |
| xáo khối 20 phiên | 2.304 | +0,76 / +0,90 | −0,14 [−0,54; +0,28] |
| thật, kiểm tra chéo | 603 | +1,21 / +1,03 | +0,18 [−0,68; +1,08] |

### Bảy nhóm (dữ liệu thật, cả hai mẫu, để tham khảo)

| Nhóm | Số mẫu | 3 phiên: TB / trung vị / % dương | 5 phiên: TB / trung vị / % dương | 10 phiên: TB / trung vị / % dương | 20 phiên: TB / trung vị / % dương | 60 phiên: TB / trung vị / % dương |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | 26.141 | −0,28 / −0,30 / 44,2 | −0,29 / −0,30 / 45,0 | −0,26 / −0,30 / 45,4 | +0,14 / −0,55 / 46,4 | +2,32 / −0,93 / 47,0 |
| Test + bán mạnh | 15.736 | −0,46 / −0,30 / 43,1 | −0,56 / −0,41 / 44,2 | −0,41 / −0,54 / 44,9 | −0,06 / −0,63 / 46,5 | +2,03 / −0,97 / 47,2 |
| + từ chối giảm | 5.880 | −0,19 / −0,30 / 43,3 | −0,10 / −0,30 / 44,1 | +0,09 / −0,30 / 46,1 | +0,58 / −0,30 / 47,4 | +2,57 / −0,64 / 47,8 |
| + kiểm tra lại | 1.446 | −0,19 / −0,30 / 43,3 | −0,14 / −0,30 / 45,8 | +0,04 / −0,30 / 47,6 | +0,24 / −0,45 / 46,1 | +2,66 / −0,65 / 47,7 |
| Xác nhận (không phải chữ V) | 1.658 | −0,63 / −0,90 / 38,2 | −0,50 / −0,88 / 40,2 | −0,20 / −1,03 / 42,1 | +0,32 / −0,99 / 43,6 | +3,12 / −0,85 / 46,9 |
| V-Reversal | 1.729 | −0,43 / −0,80 / 40,5 | −0,33 / −0,77 / 42,1 | −0,09 / −0,93 / 43,6 | +0,80 / −0,55 / 46,8 | +3,38 / −0,49 / 48,4 |
| Thất bại vì giá tiếp tục giảm | 6.708 | −0,46 / −0,30 / 44,4 | −0,42 / −0,30 / 46,8 | −0,30 / −0,30 / 46,7 | +0,13 / −0,30 / 47,9 | +2,18 / −0,63 / 47,9 |

| Nhóm | TB 20 phiên, khoảng tin cậy 90% | Vượt VN-Index 20 phiên | MFE / MAE 20 phiên | Đóng cửa dưới đáy bán mạnh trong 20 phiên (%) | Mở cửa giá trần (%) | `D` 20 phiên |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | +0,14 [+0,01; +0,27] | −0,35 | +8,9 / −8,2 | 76,8 | 0,3 | −0,33 [−0,42; −0,24] |
| Test + bán mạnh | −0,06 [−0,22; +0,11] | −0,56 | +9,0 / −8,8 | 75,2 | 0,6 | −0,50 [−0,62; −0,38] |
| + từ chối giảm | +0,58 [+0,31; +0,85] | +0,01 | +9,3 / −7,7 | 51,1 | 1,0 | −0,04 [−0,28; +0,20] |
| + kiểm tra lại | +0,24 [−0,28; +0,79] | −0,34 | +8,6 / −7,3 | 59,2 | 0,4 | −0,00 [−0,42; +0,43] |
| Xác nhận (không phải chữ V) | +0,32 [−0,18; +0,88] | +0,03 | +9,5 / −8,1 | 29,1 | 2,7 | −0,48 [−0,93; −0,02] |
| V-Reversal | +0,80 [+0,24; +1,38] | +0,18 | +10,3 / −8,1 | 36,3 | 2,0 | −0,19 [−0,69; +0,31] |
| Thất bại vì giá tiếp tục giảm | +0,13 [−0,13; +0,41] | −0,39 | +9,5 / −9,6 | 97,7 | 0,9 | −0,27 [−0,48; −0,08] |

### Diễn biến sau phiên bán mạnh

- 15.736 phiên bán mạnh: 21,5% được xác nhận, trung bình 6,5 phiên (trung vị 5); 63,5% thất bại trước khi xác nhận.
- Xuyên hỗ trợ: 7.768 lần, 71,9% đóng cửa lại trên hỗ trợ trong 20 phiên.
- Sau xác nhận, 20,5% rơi dưới mức vô hiệu trong 20 phiên.

### So sánh trong nhóm xác nhận

So với phiên cầu cùng ô mà không có mẫu hình: `D` −0,19 [−0,55; +0,15], 3.309 tín hiệu.

| So sánh | Nhóm | Số mẫu | % dương 20 phiên | `D` 20 phiên |
|---|---|---|---|---|
| Hỗ trợ | xuyên | 1.506 | 44,5 | −0,42 [−0,87; +0,03] |
| Hỗ trợ | không xuyên | 1.881 | 45,8 | −0,26 [−0,72; +0,20] |
| KL bán mạnh / TB20 | từ 1 | 1.571 | 46,7 | −0,27 [−0,74; +0,20] |
| KL bán mạnh / TB20 | dưới 1 | 1.816 | 43,9 | −0,39 [−0,90; +0,11] |
| KL bán mạnh / Test | 1,3–2 | 1.104 | 42,9 | −1,10 [−1,70; −0,49] |
| KL bán mạnh / Test | 2–3 | 990 | 44,9 | −0,83 [−1,40; −0,22] |
| KL bán mạnh / Test | từ 3 | 1.293 | 47,5 | +0,71 [+0,12; +1,33] |
| Từ chối giảm | tối đa 2 phiên | 1.502 | 46,5 | −0,46 [−0,96; +0,02] |
| Từ chối giảm | từ 3 phiên | 1.885 | 44,2 | −0,23 [−0,64; +0,20] |
| Kiểm tra lại | có | 575 | 43,1 | −0,40 [−1,12; +0,40] |
| Kiểm tra lại | không | 2.812 | 45,7 | −0,32 [−0,70; +0,06] |
| Xu hướng lúc Test | giảm | 2.365 | 45,5 | +0,05 [−0,33; +0,45] |
| Xu hướng lúc Test | đi ngang | 169 | 45,8 | +0,11 [−1,00; +1,26] |
| Xu hướng lúc Test | tăng | 853 | 44,4 | −1,48 [−2,19; −0,80] |
| GTGD trung bình 20 phiên | dưới 5 tỷ | 1.822 | 45,6 | +0,46 [−0,03; +0,95] |
| GTGD trung bình 20 phiên | 5–50 tỷ | 1.110 | 44,9 | −1,01 [−1,54; −0,45] |
| GTGD trung bình 20 phiên | từ 50 tỷ | 455 | 44,6 | −1,86 [−2,71; −1,03] |
| Điểm chất lượng lúc xác nhận | dưới 60 | 93 | 40,9 | −1,25 [−3,29; +0,76] |
| Điểm chất lượng lúc xác nhận | 60–74 | 1.005 | 45,1 | +0,08 [−0,56; +0,72] |
| Điểm chất lượng lúc xác nhận | từ 75 | 2.289 | 45,5 | −0,48 [−0,90; −0,07] |

### Chỉ số

| Chỉ số | Xác nhận | Lợi suất 20 phiên TB (%) | % dương |
|---|---|---|---|
| HNXINDEX | 6 | −1,27 | 33,3 |
| UPCOMINDEX | 4 | +5,24 | 75,0 |
| VNINDEX | 5 | −1,92 | 20,0 |
