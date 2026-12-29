# Kiểm chứng điểm hỗ trợ của trang Phương pháp Wyckoff trên lịch sử

Điểm hỗ trợ (`score_factors`, `add_scores` ở `wyckoff/web/wyckoff_pro.py`) là điểm theo quy tắc cố định: bắt đầu từ 50, bốn tín hiệu cộng cho hướng này thì trừ ở hướng kia. Trọng số đặt theo quy ước, chưa hiệu chỉnh bằng dữ liệu, nên giao diện không gọi điểm là xác suất. Tài liệu này kiểm xem điểm cao có đi kèm biến động theo đúng hướng nhiều hơn mức nền hay không.

**Đây là phép đo, không phải thay đổi mô hình.** Dù kết quả thế nào, trọng số, công thức và câu "không phải xác suất" vẫn giữ nguyên trong lần này. Muốn đổi trọng số hoặc hiện tỷ lệ cho người dùng thì phải đăng ký một giả thuyết riêng ([quy trình](h8-investigation.md)).

Phần Cách đo và Tiêu chí viết ngày 29/12/2026, trước khi chạy bất kỳ số nào về giá sau phiên chấm điểm. Thay đổi chưa được commit tại lúc đó, nên thứ tự này chỉ có giờ ghi file làm chứng, không chặt bằng các bản đăng ký H4–H10.

## Cách đo

- **Điểm tại phiên `t`:** đúng công thức của trang ở khung ngày, `config/v3.yaml`, chỉ dùng dữ liệu tới `t`. Vùng giá hiện tại lấy từ nhật ký pha (`result.phases`, ghi tại từng thời điểm). Script kiểm lại bằng cách cắt dữ liệu tới một phiên ngẫu nhiên, chạy lại toàn bộ (`analyze`, `build_view`, `build_pro`) rồi so điểm; lệch một phiên cũng dừng.
- **Mẫu chính:** cache đóng băng của H8 (`output/h8/cache`, tới 03–04/11/2026), mã có từ 300 phiên, trừ chỉ số. **Mẫu kiểm tra chéo:** `output/h10/holdout_cache` (HNX, UPCOM).
- **Phiên chấm:** mọi phiên từ 01/01/2018. Hai giai đoạn: 2018–2022 và 2023–nay.
- **Nhóm điểm:** theo điểm của hướng được ưu tiên: 52–59, 60–69, 70–80. Phiên 50 điểm (cân bằng) không có hướng nên không chấm.
- **Kỳ:** 1, 5, 10, 20 phiên, giá đóng cửa tới giá đóng cửa như hộp Kiểm chứng lịch sử, chưa trừ phí.
- **Hai số đo**, luôn so với mức nền:
  - *đúng hướng*: tỷ lệ phiên có giá sau kỳ đi theo hướng ưu tiên (đứng giá không tính là đúng);
  - *biến động theo hướng*: trung bình biến động, đổi dấu khi hướng ưu tiên là giảm.
- **Mức nền:** cùng số đo, cùng hướng, ở **mọi phiên của chính mã đó trong cùng năm**. Nhờ vậy năm tăng hay giảm mạnh không được tính thành công của điểm.
- **Khoảng tin cậy 90%:** bootstrap theo tháng (chọn lại các tháng, mọi mã trong tháng đi cùng nhau), 2.000 lần, seed 7. Các mã cùng tháng đi theo thị trường chung nên không coi là độc lập.
- **Placebo:** ba bản chuẩn `STANDARD_PLACEBOS`, chạy lại toàn bộ pipeline trên giá đã xáo trộn.

## Tiêu chí

Chấm ở nhóm 70–80 điểm, kỳ 10 phiên (mặc định của hộp Kiểm chứng lịch sử). Gọi là **có thông tin** khi đạt cả bốn:

1. Đúng hướng hơn mức nền từ 2 điểm % và cận dưới khoảng tin cậy trên 0.
2. Hơn mức nền ở cả hai giai đoạn.
3. Hơn từng bản placebo từ 1 điểm %.
4. Hơn mức nền ở mẫu kiểm tra chéo.

Các nhóm, kỳ và từng tín hiệu còn lại chỉ để đọc thêm. Đạt cả bốn cũng chỉ có nghĩa là đáng đăng ký một giả thuyết riêng, không phải điểm đã được hiệu chỉnh.

## Bổ sung sau khi chạy thử 12 mã

Lần chạy thử (chỉ để kiểm script) cho thấy mức nền "cùng năm" có một điểm yếu: trung bình của năm chứa luôn nhịp giá vừa qua của chính phiên được chấm. Giá vừa tăng mạnh kéo trung bình năm lên, nên phần còn lại của năm trông kém hơn. Cách so này bất lợi cho mọi tín hiệu theo đà, kể cả trên dữ liệu placebo. Tiêu chí ở trên giữ nguyên; thêm một bảng so với mức nền của cả giai đoạn, nơi độ lệch này nhỏ hơn nhiều lần, chỉ để đọc cùng.

## Kết quả (29/12/2026)

**Không đạt tiêu chí nào trong bốn.** Hướng có điểm hỗ trợ cao không đi đúng nhiều hơn mức nền, và gần như không khác khi chấm cùng cách trên giá đã xáo trộn.

- Nhóm 70–80 điểm, sau 10 phiên: đi đúng hướng 49,3% số phiên, mức nền 54,0%. Ba bản placebo cũng thấp hơn mức nền 3,9–4,3 điểm %, nên phần lớn khoảng −4,7 là do cách so "cùng năm" đã nêu ở trên. Phần còn lại sau khi trừ placebo là −0,4 tới −0,8 điểm %.
- So với mức nền của cả giai đoạn, chênh lệch quanh 0: hướng giảm −1,0 điểm %, hướng tăng +0,5, mẫu kiểm tra chéo +1,2; khoảng tin cậy đều chứa 0.
- Điểm cao hơn không đi kèm tỷ lệ đúng hướng cao hơn: chênh lệch không tăng dần từ nhóm 52–59 lên nhóm 70–80.
- Không tín hiệu nào trong bốn tín hiệu, khi đứng riêng, đi đúng hướng hơn mức nền.

**Hệ quả:** điểm hỗ trợ chỉ mô tả các tín hiệu hiện có đang nghiêng về đâu. Không gọi điểm là xác suất, không ghi tỷ lệ chính xác, không dùng để xếp hạng mã. Trọng số và công thức giữ nguyên trong lần này.

### Giới hạn

- `config/v3.yaml` được chọn khi đã xem phần lớn mẫu chính, nên mẫu chính không hoàn toàn mới. Mẫu kiểm tra chéo chưa dùng để chọn cấu hình (chỉ dùng một lần để chấm H10) nhưng gồm nhiều mã HNX, UPCOM thanh khoản thấp.
- Danh sách mã là các mã đang niêm yết khi tải dữ liệu, thiếu mã đã hủy niêm yết. Giá là giá điều chỉnh.
- Chỉ đo khung ngày. Chưa đo khung tuần và chưa đo mốc giá của kịch bản (mốc nào được chạm trước): mốc gần hơn thường bị chạm trước, cần đối chứng theo khoảng cách tới mốc.
- Phiên liền nhau có kỳ đo chồng lên nhau; bootstrap theo tháng chỉ xử lý được một phần.
- Tiêu chí viết trước khi chạy nhưng chưa có commit làm chứng.

### Bảng đầy đủ

Chạy lại: `python scripts/score_eval.py --cache-dir output/h8/cache --holdout-dir output/h10/holdout_cache`, khoảng 2 phút, ghi `output/score/report.md`.

Mẫu chính 311 mã, mẫu kiểm tra chéo 89 mã, phiên từ 01/01/2018 tới 11/2026. Đối chiếu 400 phiên ngẫu nhiên với code của trang: khớp hết. Trong ngoặc vuông là khoảng tin cậy 90%.

| Tiêu chí (nhóm 70–80, 10 phiên) | Kết quả |
|---|---|
| 1. Đúng hướng hơn mức nền từ 2 điểm %, cận dưới trên 0 | **Không đạt: −4,7 [−6,4; −2,9]** |
| 2. Hơn mức nền ở cả hai giai đoạn | **Không đạt: 2018–2022: −3,7 [−6,6; −1,0]; 2023–nay: −5,9 [−7,8; −3,8]** |
| 3. Hơn từng bản placebo từ 1 điểm % | **Không đạt: cách bản gần nhất −0,7** |
| 4. Hơn mức nền ở mẫu kiểm tra chéo | **Không đạt: −4,2 [−6,5; −1,9]** |
| Kết luận | **Chưa có thông tin đủ rõ** |

#### Theo nhóm điểm và kỳ, mẫu chính

| Nhóm điểm | Kỳ | Số phiên | Đúng hướng / mức nền (%) | Chênh (điểm %) | Biến động theo hướng / mức nền (%) | Chênh |
|---|---|---|---|---|---|---|
| 52–59 | 1 phiên | 237.744 | 40,5 / 42,0 | −1,5 [−1,7; −1,2] | −0,03 / +0,02 | −0,05 [−0,06; −0,04] |
| 52–59 | 5 phiên | 237.339 | 46,5 / 48,2 | −1,7 [−2,2; −1,3] | −0,01 / +0,10 | −0,11 [−0,16; −0,07] |
| 52–59 | 10 phiên | 236.734 | 47,9 / 49,4 | −1,6 [−2,0; −1,1] | +0,07 / +0,20 | −0,13 [−0,21; −0,05] |
| 52–59 | 20 phiên | 235.590 | 49,1 / 50,4 | −1,3 [−1,8; −0,8] | +0,20 / +0,39 | −0,19 [−0,34; −0,04] |
| 60–69 | 1 phiên | 231.692 | 41,3 / 43,5 | −2,2 [−2,6; −1,8] | +0,00 / +0,04 | −0,03 [−0,06; −0,01] |
| 60–69 | 5 phiên | 231.204 | 46,6 / 49,4 | −2,7 [−3,5; −2,0] | +0,15 / +0,19 | −0,05 [−0,15; +0,06] |
| 60–69 | 10 phiên | 230.603 | 48,7 / 50,6 | −1,9 [−2,8; −1,0] | +0,40 / +0,38 | +0,02 [−0,16; +0,19] |
| 60–69 | 20 phiên | 229.517 | 49,7 / 51,7 | −2,1 [−3,1; −1,1] | +0,59 / +0,75 | −0,16 [−0,46; +0,14] |
| 70–80 | 1 phiên | 144.355 | 43,0 / 45,0 | −1,9 [−2,6; −1,3] | +0,12 / +0,10 | +0,02 [−0,03; +0,07] |
| 70–80 | 5 phiên | 144.036 | 47,3 / 51,8 | −4,5 [−5,7; −3,3] | +0,32 / +0,52 | −0,20 [−0,38; −0,03] |
| 70–80 | 10 phiên | 143.776 | 49,3 / 54,0 | −4,7 [−6,4; −2,9] | +0,66 / +1,03 | −0,37 [−0,78; +0,03] |
| 70–80 | 20 phiên | 143.065 | 50,0 / 56,2 | −6,2 [−8,3; −4,1] | +0,96 / +1,99 | −1,03 [−1,72; −0,33] |

#### Nhóm 70–80: theo hướng, giai đoạn và dữ liệu đối chứng (chênh đúng hướng so với mức nền, điểm %)

| Dữ liệu | Số phiên (10 phiên) | 1 phiên | 5 phiên | 10 phiên | 20 phiên |
|---|---|---|---|---|---|
| Hướng giảm được ưu tiên | 68.679 | −3,3 [−4,4; −2,2] | −5,0 [−7,3; −2,8] | −5,1 [−8,3; −1,9] | −7,0 [−10,9; −3,0] |
| Hướng tăng được ưu tiên | 75.097 | −0,7 [−1,6; +0,0] | −4,0 [−5,8; −2,4] | −4,2 [−6,9; −1,8] | −5,4 [−8,6; −2,6] |
| 2018–2022 | 81.195 | −1,3 [−2,3; −0,4] | −3,6 [−5,4; −1,8] | −3,7 [−6,6; −1,0] | −5,4 [−8,6; −2,5] |
| 2023–nay | 62.581 | −2,7 [−3,5; −2,0] | −5,7 [−7,2; −4,2] | −5,9 [−7,8; −3,8] | −7,2 [−9,3; −5,0] |
| Mẫu kiểm tra chéo | 29.027 | −1,9 [−2,7; −1,1] | −4,5 [−6,0; −3,0] | −4,2 [−6,5; −1,9] | −6,8 [−9,3; −4,2] |
| Placebo, xáo từng ngày, seed 1 | 162.889 | −1,0 [−1,2; −0,8] | −2,6 [−2,9; −2,2] | −4,0 [−4,4; −3,6] | −5,3 [−5,7; −4,8] |
| Placebo, xáo từng ngày, seed 2 | 162.698 | −1,2 [−1,3; −1,0] | −3,0 [−3,3; −2,7] | −4,3 [−4,7; −3,9] | −5,7 [−6,2; −5,2] |
| Placebo, xáo khối 20 phiên | 146.678 | −1,7 [−2,0; −1,5] | −3,8 [−4,0; −3,4] | −3,9 [−4,3; −3,5] | −5,6 [−6,1; −5,0] |

#### Từng tín hiệu đứng riêng, mẫu chính (chênh đúng hướng so với mức nền, điểm %)

| Tín hiệu | Số phiên (10 phiên) | 1 phiên | 5 phiên | 10 phiên | 20 phiên |
|---|---|---|---|---|---|
| Vị trí giá | 296.999 | −1,1 [−1,6; −0,7] | −2,9 [−4,0; −1,9] | −3,9 [−5,5; −2,3] | −5,5 [−7,3; −3,8] |
| Xu hướng 5 phiên | 615.493 | −1,7 [−2,0; −1,3] | −2,4 [−3,1; −1,7] | −1,5 [−2,3; −0,8] | −1,6 [−2,5; −0,7] |
| Khối lượng phiên | 215.902 | −0,3 [−0,8; +0,1] | −1,6 [−2,0; −1,2] | −1,2 [−1,6; −0,7] | −1,2 [−1,7; −0,7] |
| Tỷ trọng KL 10 phiên | 504.189 | −0,8 [−1,0; −0,5] | −1,3 [−1,9; −0,8] | −1,0 [−1,8; −0,3] | −1,2 [−2,0; −0,4] |

#### Bổ sung: nhóm 70–80 so với mức nền của cả giai đoạn (chênh đúng hướng, điểm %)

| Dữ liệu | 1 phiên | 5 phiên | 10 phiên | 20 phiên |
|---|---|---|---|---|
| Hướng giảm được ưu tiên | −1,8 [−3,2; −0,6] | −1,9 [−4,4; +0,4] | −1,0 [−4,4; +2,5] | −1,6 [−5,8; +2,6] |
| Hướng tăng được ưu tiên | +1,2 [+0,2; +2,1] | −0,5 [−2,5; +1,3] | +0,5 [−2,5; +3,1] | +0,5 [−3,0; +3,5] |
| 2018–2022 | +0,5 [−0,8; +1,6] | 0,0 [−2,0; +1,9] | +0,9 [−2,1; +3,9] | +0,3 [−3,3; +3,5] |
| 2023–nay | −1,2 [−2,0; −0,4] | −2,7 [−4,4; −0,9] | −1,7 [−3,8; +0,4] | −1,5 [−3,8; +1,0] |
| Mẫu kiểm tra chéo | +0,4 [−0,6; +1,4] | −0,2 [−1,8; +1,4] | +1,2 [−1,2; +3,7] | +0,2 [−2,6; +3,0] |
| Placebo, xáo từng ngày, seed 1 | −0,2 [−0,4; 0,0] | −0,5 [−0,9; −0,2] | −1,2 [−1,6; −0,7] | −1,2 [−1,6; −0,7] |
| Placebo, xáo từng ngày, seed 2 | −0,4 [−0,6; −0,2] | −1,1 [−1,4; −0,7] | −1,5 [−1,9; −1,1] | −1,8 [−2,3; −1,4] |
| Placebo, xáo khối 20 phiên | −0,8 [−1,1; −0,6] | −1,7 [−2,0; −1,4] | −1,0 [−1,4; −0,6] | −1,5 [−2,0; −1,1] |
