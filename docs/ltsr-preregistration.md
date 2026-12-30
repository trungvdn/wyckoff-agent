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

## Lần 2: phiên tăng mạnh trước phiên bán mạnh (ghi trước khi chạy, 29/12/2026)

Người dùng xem ca CTD (T 23/12, phiên tăng mạnh 25/12, phiên giảm 28/12/2026 bị nhận là SO) và yêu cầu: giữa phiên Test cuối và phiên bán mạnh mà có phiên tăng mạnh thì mẫu hình hết hiệu lực.

- **Quy tắc thêm:** sau phiên Test, trước phiên bán mạnh, gặp phiên đóng cửa trên mở cửa và trên phiên trước, khối lượng từ 1,30 lần và biên độ từ 1,50 lần phiên Test, đóng cửa ở 70% trên của biên độ thì mẫu hình hết hạn. Đối xứng với điều kiện cốt lõi của phiên bán mạnh, dùng lại ngưỡng có sẵn, không thêm ngưỡng nào, không ngưỡng nào khác đổi. Phải có đoạn thu hẹp mới thì mới tìm phiên Test mới.
- **Cách đo, năm tiêu chí:** giữ nguyên như trên.
- **Không phải kiểm chứng độc lập:** lần 1 đã xem trên cùng dữ liệu, nên dù đạt cũng chỉ là khám phá. Quy tắc đổi vì định nghĩa mẫu hình, không vì bảng kết quả lần 1. Kết quả lần 1 giữ nguyên ở trên.

### Kết quả lần 2 (chạy ngày 29/12/2026)

Lệnh `python scripts/ltsr_eval.py --out output/ltsr/lan2` trên cùng bản chụp. **Không chấp nhận:** vẫn trượt bốn trong năm tiêu chí. Số lần xác nhận còn 2.704 (lần 1: 3.352). `D` cả hai mẫu −0,42 (lần 1: −0,33): quy tắc mới làm định nghĩa đúng ý hơn nhưng không làm kết quả tốt hơn.

Mẫu chính 300 mã, mẫu kiểm tra chéo 78 mã, tín hiệu xác nhận từ 01/01/2018, ngưỡng LTSR `c739c4cf`. `D` là chênh lệch lợi suất 20 phiên so với phiên cùng ô (điểm %), trong ngoặc là khoảng tin cậy 90%.

| Tiêu chí | Kết quả |
|---|---|
| 1. Từ 300 và 100 tín hiệu | Đạt: 2.201 và 486 |
| 2. Mẫu chính `D` ≥ +1,0, cận dưới > 0 | **Trượt: −0,41 [−0,78; −0,01]** |
| 3. Hơn từng bản placebo ≥ 1,0 điểm % | **Trượt: cách bản gần nhất −0,61** |
| 4. `D` > 0 ở cả hai giai đoạn | **Trượt: 2018–2022: −0,29; 2023–nay: −0,51** |
| 5. Mẫu kiểm tra chéo `D` ≥ +0,5 | **Trượt: −0,46 [−1,46; +0,55]** |
| Kết luận | **KHÔNG CHẤP NHẬN** |

#### Placebo

| Dữ liệu | Tín hiệu ghép được | Lợi suất tín hiệu / đối chứng (%) | `D` 20 phiên |
|---|---|---|---|
| thật | 2.201 | −0,18 / +0,23 | −0,41 [−0,78; −0,01] |
| xáo từng ngày, seed 1 | 2.272 | +0,87 / +0,78 | +0,09 [−0,26; +0,46] |
| xáo từng ngày, seed 2 | 2.216 | +0,91 / +0,71 | +0,20 [−0,20; +0,61] |
| xáo khối 20 phiên | 1.843 | +0,59 / +0,89 | −0,30 [−0,77; +0,16] |
| thật, kiểm tra chéo | 486 | +0,38 / +0,84 | −0,46 [−1,46; +0,55] |

#### Bảy nhóm (dữ liệu thật, cả hai mẫu, để tham khảo)

| Nhóm | Số mẫu | 3 phiên: TB / trung vị / % dương | 5 phiên: TB / trung vị / % dương | 10 phiên: TB / trung vị / % dương | 20 phiên: TB / trung vị / % dương | 60 phiên: TB / trung vị / % dương |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | 28.541 | −0,30 / −0,30 / 43,9 | −0,30 / −0,30 / 44,8 | −0,25 / −0,30 / 45,5 | +0,16 / −0,52 / 46,6 | +2,32 / −0,93 / 47,0 |
| Test + bán mạnh | 12.785 | −0,52 / −0,30 / 43,5 | −0,61 / −0,30 / 44,7 | −0,50 / −0,41 / 45,5 | −0,18 / −0,68 / 46,4 | +1,81 / −0,94 / 47,5 |
| + từ chối giảm | 4.879 | −0,19 / −0,30 / 43,3 | −0,09 / −0,30 / 44,4 | +0,03 / −0,30 / 46,2 | +0,38 / −0,51 / 46,8 | +2,07 / −0,76 / 47,5 |
| + kiểm tra lại | 1.279 | −0,19 / −0,30 / 43,4 | −0,20 / −0,30 / 45,7 | −0,02 / −0,30 / 47,6 | +0,03 / −0,52 / 46,1 | +2,52 / −0,66 / 47,9 |
| Xác nhận (không phải chữ V) | 1.419 | −0,65 / −0,95 / 37,4 | −0,52 / −0,96 / 40,3 | −0,11 / −0,96 / 42,8 | +0,42 / −0,93 / 43,5 | +3,11 / −0,97 / 46,6 |
| V-Reversal | 1.319 | −0,61 / −0,84 / 39,5 | −0,57 / −0,96 / 40,0 | −0,46 / −1,08 / 42,0 | +0,23 / −0,87 / 45,1 | +2,06 / −0,73 / 47,6 |
| Thất bại vì giá tiếp tục giảm | 5.397 | −0,42 / −0,30 / 45,2 | −0,38 / −0,30 / 47,2 | −0,21 / −0,30 / 47,0 | +0,26 / −0,30 / 48,7 | +2,44 / −0,45 / 48,4 |

| Nhóm | TB 20 phiên, khoảng tin cậy 90% | Vượt VN-Index 20 phiên | MFE / MAE 20 phiên | Đóng cửa dưới đáy bán mạnh trong 20 phiên (%) | Mở cửa giá trần (%) | `D` 20 phiên |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | +0,16 [+0,04; +0,28] | −0,34 | +8,9 / −8,1 | 73,9 | 0,3 | −0,32 [−0,41; −0,23] |
| Test + bán mạnh | −0,18 [−0,36; +0,01] | −0,72 | +8,9 / −8,9 | 74,7 | 0,6 | −0,58 [−0,70; −0,44] |
| + từ chối giảm | +0,38 [+0,11; +0,68] | −0,20 | +9,1 / −7,6 | 51,4 | 0,9 | −0,14 [−0,37; +0,11] |
| + kiểm tra lại | +0,03 [−0,51; +0,56] | −0,46 | +8,4 / −7,4 | 59,1 | 0,4 | −0,08 [−0,50; +0,37] |
| Xác nhận (không phải chữ V) | +0,42 [−0,15; +1,01] | +0,05 | +9,5 / −8,0 | 28,4 | 2,6 | −0,36 [−0,88; +0,19] |
| V-Reversal | +0,23 [−0,37; +0,84] | −0,26 | +9,5 / −8,1 | 35,9 | 2,0 | −0,49 [−0,97; +0,02] |
| Thất bại vì giá tiếp tục giảm | +0,26 [−0,04; +0,56] | −0,33 | +9,7 / −9,8 | 97,7 | 1,0 | −0,18 [−0,41; +0,04] |

#### Diễn biến sau phiên bán mạnh

- 12.785 phiên bán mạnh: 21,4% được xác nhận, trung bình 6,7 phiên (trung vị 5); 63,4% thất bại trước khi xác nhận.
- Xuyên hỗ trợ: 7.578 lần, 71,2% đóng cửa lại trên hỗ trợ trong 20 phiên.
- Sau xác nhận, 19,7% rơi dưới mức vô hiệu trong 20 phiên.

#### So sánh trong nhóm xác nhận

So với phiên cầu cùng ô mà không có mẫu hình: `D` −0,27 [−0,66; +0,10], 2.671 tín hiệu.

| So sánh | Nhóm | Số mẫu | % dương 20 phiên | `D` 20 phiên |
|---|---|---|---|---|
| Hỗ trợ | xuyên | 1.462 | 44,5 | −0,41 [−0,85; +0,03] |
| Hỗ trợ | không xuyên | 1.276 | 44,1 | −0,43 [−0,99; +0,15] |
| KL bán mạnh / TB20 | từ 1 | 1.209 | 45,7 | −0,51 [−1,08; +0,06] |
| KL bán mạnh / TB20 | dưới 1 | 1.529 | 43,2 | −0,35 [−0,84; +0,15] |
| KL bán mạnh / Test | 1,3–2 | 944 | 42,2 | −1,14 [−1,75; −0,53] |
| KL bán mạnh / Test | 2–3 | 807 | 44,0 | −0,56 [−1,19; +0,09] |
| KL bán mạnh / Test | từ 3 | 987 | 46,6 | +0,39 [−0,27; +1,08] |
| Từ chối giảm | tối đa 2 phiên | 1.114 | 45,6 | −0,57 [−1,14; +0,01] |
| Từ chối giảm | từ 3 phiên | 1.624 | 43,4 | −0,32 [−0,76; +0,17] |
| Kiểm tra lại | có | 505 | 42,7 | −0,63 [−1,40; +0,20] |
| Kiểm tra lại | không | 2.233 | 44,7 | −0,37 [−0,77; +0,03] |
| Xu hướng lúc Test | giảm | 1.941 | 44,7 | −0,28 [−0,67; +0,15] |
| Xu hướng lúc Test | đi ngang | 127 | 43,2 | +0,49 [−0,88; +1,92] |
| Xu hướng lúc Test | tăng | 670 | 43,3 | −1,00 [−1,85; −0,14] |
| GTGD trung bình 20 phiên | dưới 5 tỷ | 1.509 | 45,3 | +0,36 [−0,15; +0,86] |
| GTGD trung bình 20 phiên | 5–50 tỷ | 871 | 43,1 | −1,17 [−1,77; −0,56] |
| GTGD trung bình 20 phiên | từ 50 tỷ | 358 | 42,9 | −1,86 [−2,82; −0,91] |
| Điểm chất lượng lúc xác nhận | dưới 60 | 64 | 36,5 | −1,45 [−3,97; +1,00] |
| Điểm chất lượng lúc xác nhận | 60–74 | 795 | 44,1 | −0,07 [−0,78; +0,67] |
| Điểm chất lượng lúc xác nhận | từ 75 | 1.879 | 44,7 | −0,53 [−0,97; −0,10] |

#### Chỉ số

| Chỉ số | Xác nhận | Lợi suất 20 phiên TB (%) | % dương |
|---|---|---|---|
| HNXINDEX | 5 | −2,96 | 20,0 |
| UPCOMINDEX | 4 | +5,24 | 75,0 |
| VNINDEX | 3 | −0,98 | 33,3 |

## Lần 3: nới điều kiện phiên Test (ghi trước khi chạy, 30/12/2026)

Người dùng xem ca VIB và đọc là T 23/12, SO 24/12, rồi xác nhận, nhưng hệ thống không nhận 23/12/2026 là phiên Test: khối lượng 0,686 lần TB20 (ngưỡng 0,65) và phiên thu hẹp gần nhất là 17/12, cách 4 phiên (ngưỡng 3). Người dùng duyệt nới cả hai ngưỡng.

- **Đổi hai ngưỡng:** `t0_vol_ma` 0,65 → 0,70; `contraction_memory` 3 → 4. Đổi một trong hai thì ca VIB vẫn không được nhận. Không ngưỡng hay quy tắc nào khác đổi.
- **Cách đo, năm tiêu chí:** giữ nguyên như trên, cùng bản chụp `output/ltsr/cache`.
- **Xem thêm, không dùng để chấm:** các lần xác nhận có ở lần 3 mà không có ở lần 2, so với phiên cùng ô.
- **Đã biết trước khi chạy:** số lượng trên 100 mã ngẫu nhiên từ 2018, xác nhận từ 638 lên 666, phiên bán mạnh từ 3.060 lên 3.183. Chưa xem lợi suất của bộ ngưỡng này.
- **Không phải kiểm chứng độc lập:** ngưỡng được chọn để nhận một ca đã biết giá tăng sau đó, và dữ liệu đã xem hai lần. Dù đạt cũng chỉ là khám phá. Dù trượt, ngưỡng mới vẫn dùng vì đây là đổi định nghĩa theo yêu cầu người dùng, và giao diện vẫn ghi rõ là chưa có lợi thế.

### Kết quả lần 3 (chạy ngày 30/12/2026)

Lệnh `python scripts/ltsr_eval.py --out output/ltsr/lan3` trên cùng bản chụp. **Không chấp nhận:** vẫn trượt bốn trong năm tiêu chí. Số lần xác nhận có đủ 20 phiên về sau là 2.810 (lần 2: 2.704). `D` cả hai mẫu −0,39 (lần 2: −0,42): chênh lệch nhỏ hơn nhiều so với khoảng tin cậy, nên nới ngưỡng không làm mẫu hình tốt hơn hay kém đi thấy được.

**Các lần xác nhận mới thêm** (138 lần, 136 lần đủ 20 phiên, cả hai mẫu): `D` +0,44 [−1,45; +2,60]. Khoảng tin cậy rộng và chứa 0, không kết luận được. Ngược lại 31 lần xác nhận của lần 2 không còn, vì phiên Test mới được nhận làm đổi diễn biến sau đó.

Mẫu chính 300 mã, mẫu kiểm tra chéo 78 mã, tín hiệu xác nhận từ 01/01/2018, ngưỡng LTSR `ed2c9d7c`. `D` là chênh lệch lợi suất 20 phiên so với phiên cùng ô (điểm %), trong ngoặc là khoảng tin cậy 90%.

| Tiêu chí | Kết quả |
|---|---|
| 1. Từ 300 và 100 tín hiệu | Đạt: 2.291 và 502 |
| 2. Mẫu chính `D` ≥ +1,0, cận dưới > 0 | **Trượt: −0,31 [−0,67; +0,08]** |
| 3. Hơn từng bản placebo ≥ 1,0 điểm % | **Trượt: cách bản gần nhất −0,55** |
| 4. `D` > 0 ở cả hai giai đoạn | **Trượt: 2018–2022: −0,14; 2023–nay: −0,46** |
| 5. Mẫu kiểm tra chéo `D` ≥ +0,5 | **Trượt: −0,71 [−1,69; +0,27]** |
| Kết luận | **KHÔNG CHẤP NHẬN** |

#### Placebo

| Dữ liệu | Tín hiệu ghép được | Lợi suất tín hiệu / đối chứng (%) | `D` 20 phiên |
|---|---|---|---|
| thật | 2.291 | −0,08 / +0,23 | −0,31 [−0,67; +0,08] |
| xáo từng ngày, seed 1 | 2.330 | +0,82 / +0,78 | +0,05 [−0,31; +0,41] |
| xáo từng ngày, seed 2 | 2.313 | +0,95 / +0,71 | +0,24 [−0,15; +0,63] |
| xáo khối 20 phiên | 1.945 | +0,48 / +0,88 | −0,40 [−0,85; +0,04] |
| thật, kiểm tra chéo | 502 | +0,13 / +0,84 | −0,71 [−1,69; +0,27] |

#### Bảy nhóm (dữ liệu thật, cả hai mẫu, để tham khảo)

| Nhóm | Số mẫu | 3 phiên: TB / trung vị / % dương | 5 phiên: TB / trung vị / % dương | 10 phiên: TB / trung vị / % dương | 20 phiên: TB / trung vị / % dương | 60 phiên: TB / trung vị / % dương |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | 29.963 | −0,28 / −0,30 / 44,0 | −0,26 / −0,30 / 45,0 | −0,22 / −0,30 / 45,7 | +0,20 / −0,50 / 46,6 | +2,31 / −0,95 / 46,9 |
| Test + bán mạnh | 13.320 | −0,53 / −0,30 / 43,4 | −0,63 / −0,30 / 44,6 | −0,51 / −0,43 / 45,4 | −0,16 / −0,70 / 46,3 | +1,78 / −0,99 / 47,3 |
| + từ chối giảm | 5.073 | −0,22 / −0,30 / 43,1 | −0,13 / −0,30 / 44,3 | −0,05 / −0,30 / 45,9 | +0,31 / −0,52 / 46,7 | +2,01 / −0,83 / 47,5 |
| + kiểm tra lại | 1.326 | −0,22 / −0,30 / 43,2 | −0,24 / −0,30 / 45,3 | −0,13 / −0,30 / 47,2 | −0,09 / −0,48 / 46,3 | +2,40 / −0,40 / 48,4 |
| Xác nhận (không phải chữ V) | 1.464 | −0,63 / −0,92 / 37,6 | −0,51 / −0,93 / 40,0 | −0,10 / −0,91 / 43,1 | +0,41 / −0,91 / 43,9 | +3,14 / −0,86 / 47,0 |
| V-Reversal | 1.381 | −0,65 / −0,87 / 39,4 | −0,60 / −0,97 / 40,3 | −0,50 / −1,08 / 42,0 | +0,26 / −0,89 / 45,2 | +2,09 / −0,85 / 47,4 |
| Thất bại vì giá tiếp tục giảm | 5.657 | −0,45 / −0,30 / 45,2 | −0,42 / −0,30 / 47,2 | −0,21 / −0,30 / 47,1 | +0,33 / −0,30 / 48,8 | +2,41 / −0,46 / 48,3 |

| Nhóm | TB 20 phiên, khoảng tin cậy 90% | Vượt VN-Index 20 phiên | MFE / MAE 20 phiên | Đóng cửa dưới đáy bán mạnh trong 20 phiên (%) | Mở cửa giá trần (%) | `D` 20 phiên |
|---|---|---|---|---|---|---|
| Chỉ phiên Test | +0,20 [+0,08; +0,32] | −0,29 | +8,9 / −8,1 | 74,0 | 0,3 | −0,29 [−0,38; −0,20] |
| Test + bán mạnh | −0,16 [−0,34; +0,01] | −0,70 | +8,9 / −8,9 | 74,8 | 0,6 | −0,55 [−0,67; −0,43] |
| + từ chối giảm | +0,31 [+0,01; +0,60] | −0,23 | +9,0 / −7,7 | 51,4 | 0,9 | −0,15 [−0,39; +0,08] |
| + kiểm tra lại | −0,09 [−0,59; +0,46] | −0,56 | +8,3 / −7,5 | 59,5 | 0,4 | −0,18 [−0,61; +0,27] |
| Xác nhận (không phải chữ V) | +0,41 [−0,15; +0,99] | +0,02 | +9,5 / −8,0 | 28,2 | 2,6 | −0,35 [−0,84; +0,19] |
| V-Reversal | +0,26 [−0,33; +0,90] | −0,19 | +9,6 / −8,2 | 35,8 | 2,0 | −0,42 [−0,93; +0,07] |
| Thất bại vì giá tiếp tục giảm | +0,33 [+0,03; +0,64] | −0,27 | +9,8 / −9,9 | 97,6 | 0,9 | −0,14 [−0,35; +0,07] |

#### Diễn biến sau phiên bán mạnh

- 13.320 phiên bán mạnh: 21,3% được xác nhận, trung bình 6,7 phiên (trung vị 5); 63,5% thất bại trước khi xác nhận.
- Xuyên hỗ trợ: 7.915 lần, 70,9% đóng cửa lại trên hỗ trợ trong 20 phiên.
- Sau xác nhận, 19,8% rơi dưới mức vô hiệu trong 20 phiên.

#### So sánh trong nhóm xác nhận

So với phiên cầu cùng ô mà không có mẫu hình: `D` −0,23 [−0,61; +0,13], 2.775 tín hiệu.

| So sánh | Nhóm | Số mẫu | % dương 20 phiên | `D` 20 phiên |
|---|---|---|---|---|
| Hỗ trợ | xuyên | 1.522 | 44,7 | −0,42 [−0,83; +0,01] |
| Hỗ trợ | không xuyên | 1.323 | 44,2 | −0,34 [−0,93; +0,22] |
| KL bán mạnh / TB20 | từ 1 | 1.297 | 45,9 | −0,39 [−0,94; +0,16] |
| KL bán mạnh / TB20 | dưới 1 | 1.548 | 43,3 | −0,38 [−0,88; +0,12] |
| KL bán mạnh / Test | 1,3–2 | 1.007 | 42,4 | −1,04 [−1,67; −0,42] |
| KL bán mạnh / Test | 2–3 | 830 | 43,6 | −0,62 [−1,25; +0,05] |
| KL bán mạnh / Test | từ 3 | 1.008 | 47,3 | +0,47 [−0,19; +1,15] |
| Từ chối giảm | tối đa 2 phiên | 1.175 | 45,6 | −0,42 [−0,98; +0,12] |
| Từ chối giảm | từ 3 phiên | 1.670 | 43,7 | −0,36 [−0,79; +0,11] |
| Kiểm tra lại | có | 517 | 43,6 | −0,59 [−1,36; +0,22] |
| Kiểm tra lại | không | 2.328 | 44,7 | −0,34 [−0,73; +0,05] |
| Xu hướng lúc Test | giảm | 2.022 | 45,0 | −0,29 [−0,68; +0,13] |
| Xu hướng lúc Test | đi ngang | 132 | 42,3 | +0,25 [−1,05; +1,61] |
| Xu hướng lúc Test | tăng | 691 | 43,5 | −0,77 [−1,66; +0,12] |
| GTGD trung bình 20 phiên | dưới 5 tỷ | 1.549 | 45,4 | +0,41 [−0,08; +0,92] |
| GTGD trung bình 20 phiên | 5–50 tỷ | 908 | 43,9 | −1,13 [−1,71; −0,53] |
| GTGD trung bình 20 phiên | từ 50 tỷ | 388 | 42,0 | −1,79 [−2,74; −0,84] |
| Điểm chất lượng lúc xác nhận | dưới 60 | 65 | 37,5 | −1,60 [−4,07; +0,85] |
| Điểm chất lượng lúc xác nhận | 60–74 | 825 | 44,5 | −0,05 [−0,75; +0,67] |
| Điểm chất lượng lúc xác nhận | từ 75 | 1.955 | 44,7 | −0,49 [−0,91; −0,06] |

#### Chỉ số

| Chỉ số | Xác nhận | Lợi suất 20 phiên TB (%) | % dương |
|---|---|---|---|
| HNXINDEX | 6 | −1,29 | 33,3 |
| UPCOMINDEX | 5 | +4,26 | 80,0 |
| VNINDEX | 4 | −4,27 | 25,0 |
