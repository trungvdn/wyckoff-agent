# Giả thuyết H10 – Spring theo quy tắc chặt có thông tin về lợi suất ngoài vị trí giá (chốt trước khi chạy, 25/12/2026)

Nguồn: #107 trong [roadmap](roadmap.md), tiếp [điều tra H8](h8-investigation.md): Spring chỉ xảy ra khi giá ở sát biên dưới, và khi đã biết vị trí giá thì sự kiện gần như không cho thêm thông tin. H10 kiểm tra xem Spring theo quy tắc chặt hơn, bám đúng [định nghĩa đã viết](event-definitions.md#spring), có khác một phiên bất kỳ cùng vị trí hay không. Quy tắc do Claude đề xuất; người dùng duyệt 25/12/2026. **Bản này commit trước khi viết mã; chưa đo lợi suất, hướng thoát hay tỷ lệ mất đáy nào của quy tắc mới.**

## Đã biết trước khi đề xuất

Số đo cấu trúc của Spring hiện tại (lớp đánh giá lại, `config/v3.yaml`, cache H8, 311 mã, từ 2018, chạy 25/12/2026). Đây là lý do đề xuất quy tắc; không có số nào về giá sau xác nhận.

| Lệch với định nghĩa, trên các Spring đã xác nhận | Thật (n = 4.993) | Placebo, xáo từng ngày seed 1 (n = 5.715) |
|---|---|---|
| Xác nhận ngay phiên lấy lại hỗ trợ | 55,0% | 60,2% |
| trong đó ngay phiên xuyên đầu tiên | 19,9% | 17,4% |
| Đáy cú xuyên chưa thủng đáy cũ của range quá 0,1 ATR | 31,2% | 29,7% |
| Có phiên cung mạnh trong cú xuyên mà không cần Test | 8,4% | 10,5% |
| Close lại dưới hỗ trợ, hoặc có phiên cung mạnh, giữa lấy lại và xác nhận | 7,8% | 6,7% |
| Dính một trong hai lỗi đầu | 75,5% | 78,5% |

- Mô phỏng gần đúng ngoài engine cho khoảng 2.900 Spring theo quy tắc mới trên mẫu chính và 600 trên mẫu kiểm tra chéo. Chỉ đếm số lượng, dùng để biết mẫu có đủ không.
- Kết quả cũ của các định nghĩa trước (điều tra H8, mục Số đo khám phá của Spring) cho thấy Spring không vượt placebo.

## Quy tắc

Một khóa cấu hình `revision.spring_strict`, mặc định tắt, bật cả bốn quy tắc cùng lúc. Chỉ đổi `_springs` ở `wyckoff/revision.py` (lớp chỉ ghi nhận). Mọi điều kiện tại phiên `t` chỉ dùng dữ liệu đến `t`.

Ký hiệu: `b` là phiên xuyên đầu tiên, `đệm(t)` = max(0,1 ATR tại `t`, 1 bước giá) như hiện tại.

1. **Thủng đáy cũ.** Đáy cũ là Low thấp nhất trong `[phiên bắt đầu range, phiên xác nhận range]`. Cú xuyên chỉ thành ứng viên Spring khi có phiên low < đáy cũ − `đệm`. Lấy lại hỗ trợ mà chưa thủng đáy cũ thì không ghi sự kiện.
2. **Xác nhận từ phiên sau phiên lấy lại.** Phiên lấy lại hỗ trợ (close >= support + 1 bước giá) chỉ là ứng viên. Từ phiên kế tiếp, xác nhận khi có một trong ba:
   - phiên cầu: nến tăng, volume >= 1,5 lần TB20, close_pos >= 0,7, close >= support (như hiện tại);
   - close vượt high của phiên lấy lại;
   - Test thành công (tiêu chí hiện tại).

   Bỏ điều kiện "close cách đáy tối thiểu 2 ATR".
3. **Phiên cung mạnh** trong cú xuyên: close dưới support, volume >= 1,5 lần TB20, biên độ >= 1,2 ATR, close_pos <= 0,3. Có phiên này thì chỉ Test mới xác nhận được.
4. **Close lại dưới support sau khi lấy lại, chưa xác nhận:** phải lấy lại lần nữa, vẫn trong 15 phiên tính từ `b`. Quá hạn thì thất bại. Cú xuyên khi đó tính đến lần lấy lại sau cùng.

Giữ nguyên: thời hạn 15 phiên, thất bại vì đáy mới, vì Markdown, SC mới hay range mới, cách gộp, phiên đặt Spring, bác bỏ sau xác nhận, Spring Test xuyên hỗ trợ (`_below_support_test`), và `detect_spring` của nhật ký.

Cấu hình kiểm định: `config/h10.yaml` là bản chụp `config/v3.yaml` ngày 25/12/2026 cộng `spring_strict: true`, để tái lập được khi v3 đổi về sau.

## Cách đo

- **Mẫu chính:** cache đóng băng của H8 (`output/h8/cache`, dữ liệu đến 03–04/11/2026), mã có >= 300 phiên, trừ chỉ số: 311 mã.
- **Mẫu kiểm tra chéo:** 89 mã trong `cache/` ngày 25/12/2026 không có trong cache H8, >= 300 phiên (45 HNX, 43 UPCOM, 1 HOSE), chép vào `output/h10/holdout_cache`. Các mã này chưa dùng cho giả thuyết nào.
- **Sự kiện:** Spring từng được xác nhận trong `result.revision.events`, phiên xác nhận từ 01/01/2018. Không tính ca bị gộp. Spring về sau bị bác bỏ hoặc bị thay vẫn tính.
- **Lợi suất:** `bexcess_20` của `wyckoff.backtest.metrics.baseline_returns`: mua ở open phiên sau phiên xác nhận, bán ở close phiên thứ 20, trừ chi phí khứ hồi 0,3% và phần beta nhân VN-Index (beta 250 phiên tới thời điểm đó). Giá mua hoặc bán không dương thì bỏ.
- **Phiên đối chứng:** mọi phiên từ phiên xác nhận range đến hết range (range thoát xuống thì thêm 30 phiên sau, không quá phiên trước khi range mới xác nhận) mà range đó **tới phiên ấy chưa có** Spring nào được xác nhận. Điều kiện chỉ dùng thông tin tại phiên ấy, nên phiên nằm trong cú xuyên về sau thành Spring vẫn là đối chứng.
- **Ghép ô:** Spring (tại phiên xác nhận) và đối chứng được chia ô theo ba chiều:
  - vị trí close trong range `(close − support) / (resistance − support)`: < 0; 0–0,2; 0,2–0,4; 0,4–0,6; 0,6–0,8; 0,8–1; > 1;
  - đà 20 phiên `(close − close 20 phiên trước) / ATR`: < −3; −3 đến −1,5; −1,5 đến 0; 0 đến 1,5; > 1,5;
  - năm.

  Chỉ dùng ô có từ 30 phiên đối chứng.
- **Chênh lệch `D`:** trung bình của (lợi suất Spring − lợi suất trung bình của đối chứng cùng ô), điểm %.
- **Khoảng tin cậy 90%:** bootstrap theo mã, 2.000 lần, seed 7. Mỗi lần chọn lại mã thì tính lại cả đối chứng.
- **Placebo:** ba bản chuẩn `STANDARD_PLACEBOS`, chạy lại toàn bộ pipeline và cùng cách đo.
- **Giai đoạn:** theo phiên xác nhận, 2018–2022 và 2023–nay.

## Tiêu chí chấp nhận

Cần **cả 5**:

1. **Đủ mẫu:** từ 300 Spring ghép được ô ở mẫu chính và từ 300 ở mẫu kiểm tra chéo.
2. **Hơn phiên cùng vị trí:** mẫu chính `D` >= +1,0 điểm % và cận dưới khoảng tin cậy 90% > 0. Mức 1,0 bằng khoảng ba lần chi phí khứ hồi.
3. **Hơn placebo:** `D` của dữ liệu thật cao hơn `D` của **từng** bản placebo tối thiểu 1,0 điểm %.
4. **Ổn định:** `D` > 0 ở cả hai giai đoạn trên mẫu chính.
5. **Lặp lại ở mã chưa dùng:** mẫu kiểm tra chéo `D` >= +0,5 điểm %.

## Dùng kết quả thế nào

- **Kết quả H10 không quyết định việc bật nhãn.** Người dùng duyệt ngày 25/12/2026: quy tắc mới được bật ở dashboard kể cả khi H10 trượt, vì nhãn chỉ mô tả và bản hiện tại trái với định nghĩa đã viết. Đây là ngoại lệ có chủ ý so với dòng #107 của roadmap ("tiêu chí mới phải vượt placebo").
- **Trượt:** ghi kết quả vào đây; giao diện và tài liệu không được nói Spring có lợi thế.
- **Đạt:** chỉ được nói đúng những gì tiêu chí đo. Điểm tin cậy, backtest và khung Kế hoạch của hệ thống không đổi theo; muốn đổi phải duyệt riêng.
- Không chỉnh ngưỡng sau khi xem kết quả. Biến thể khác phải đăng ký thành giả thuyết mới.

## Tham khảo (không dùng để chấm)

`D` ở 60 phiên; `D` theo cách xác nhận (phiên cầu, vượt high phiên lấy lại, Test); cùng cách đo cho định nghĩa cũ (`spring_strict` tắt); tỷ lệ range thoát lên của Spring và đối chứng cùng ô; tỷ lệ close dưới đáy Spring trong 60 phiên; số Spring.

## Hạn chế biết trước

- **Mẫu chính không mới.** 311 mã này đã dùng cho H4 đến H9 và mọi số đo khám phá. Mẫu kiểm tra chéo mới về mã nhưng trùng thời gian, nên không độc lập hoàn toàn.
- **HNX, UPCOM khác HOSE** về biên độ giá (10%, 15%), bước giá và thanh khoản; engine vẫn dùng bước giá HOSE như dashboard. Các mã này được chọn vì đủ thanh khoản hiện nay, nên có thiên lệch sống sót.
- **Bootstrap theo mã** không xử lý hết tương quan giữa các mã trong cùng thời gian, nên khoảng tin cậy có thể hẹp hơn thực tế. Ghép theo năm và trừ phần VN-Index chỉ giảm một phần.
- **Trên placebo**, beta gần 0 vì thứ tự ngày đã xáo, nên lợi suất gần như là lợi suất thô. So sánh vẫn hợp lệ vì đối chứng của mỗi bản nằm trong chính bản đó.
- **Ghép ô không kiểm soát** biến động, thanh khoản và tuổi range.
- Các ngưỡng mới (1,2 ATR và close_pos 0,3 của phiên cung mạnh, high phiên lấy lại) lấy theo mức đã dùng cho SOS và UT trong dự án, không tối ưu.

## Kết quả (25/12/2026): KHÔNG CHẤP NHẬN

Lệnh: `python scripts/h10_eval.py --cache-dir output/h8/cache --holdout-dir output/h10/holdout_cache --out output/h10 --workers 10`, chạy một lần ngày 25/12/2026 ở commit `5c357bd` (script và test của hàm chấm đã commit trước khi chạy). Mẫu chính 311 mã, 2.644 Spring xác nhận, 2.584 ghép được; mẫu kiểm tra chéo 89 mã, 552 Spring, 516 ghép được. Trong ngoặc là khoảng tin cậy 90%. Không chỉnh quy tắc hay ngưỡng sau khi thấy kết quả.

| Tiêu chí | Kết quả |
|---|---|
| 1. ≥ 300 Spring ở mỗi mẫu | Đạt: 2.584 và 516 |
| 2. Mẫu chính `D` ≥ +1,0, cận dưới > 0 | **Trượt: +0,21 [−0,17; +0,59]** |
| 3. Hơn từng bản placebo ≥ 1,0 điểm % | **Trượt: cách bản gần nhất +0,08** |
| 4. `D` > 0 ở cả hai giai đoạn | Đạt: 2018–2022: +0,07; 2023–nay: +0,38 |
| 5. Mẫu kiểm tra chéo `D` ≥ +0,5 | Đạt: +0,96 [−0,12; +2,04] |
| Kết luận | **KHÔNG CHẤP NHẬN** |

Đọc kết quả:

- **Spring theo quy tắc chặt gần như không khác một phiên cùng vị trí giá, cùng đà, cùng năm.** Hơn 0,21 điểm % trong 20 phiên, khoảng tin cậy chứa 0, thấp hơn cả chi phí khứ hồi 0,3%. Sau 60 phiên thì kém 0,52 điểm %.
- **Không hơn placebo.** Bản xáo từng ngày seed 2 cho +0,13, gần bằng dữ liệu thật.
- **Range có Spring không thoát lên nhiều hơn:** 35,2% so với 37,2% của đối chứng cùng ô. Kết luận của [điều tra H8](h8-investigation.md) vẫn đúng với định nghĩa mới.
- **Đạt tiêu chí 5 không cứu được giả thuyết.** Trên mẫu kiểm tra chéo, định nghĩa cũ cũng hơn đối chứng 1,00 điểm %, nên chênh lệch này không đến từ quy tắc mới. Khoảng tin cậy của quy tắc chặt ở mẫu này còn chứa 0, và mẫu này không có bản placebo để so.
- **Bớt mất đáy là hệ quả cơ học.** Tỷ lệ close dưới đáy Spring trong 60 phiên giảm từ 55,2% xuống 51,2% khi dùng quy tắc chặt, nhưng placebo cũng giảm tương tự (58,3% xuống 54,5% ở seed 1).
- **Spring xác nhận bằng Test có +0,60** [+0,07; +1,14], cao nhất trong ba cách. Đây là một trong ba nhóm xem thêm, chưa đạt mức +1,0 và chưa điều chỉnh cho việc so nhiều nhóm; muốn dùng phải đăng ký thành giả thuyết mới trên dữ liệu chưa xem.

Hệ quả:

1. **Không có lợi thế nào được kiểm chứng cho Spring.** Giao diện và tài liệu không được nói mua sau Spring tốt hơn một phiên bất kỳ trong nền.
2. **Nhãn mới vẫn được bật ở dashboard** theo quyết định đã ghi ở trên, chỉ vì nó khớp định nghĩa đã viết hơn. Điểm tin cậy, nhật ký, backtest không đổi.
3. Không thử lại H10 với ngưỡng khác.

### Tham khảo (không dùng để chấm)

| Quy tắc | Dữ liệu | Spring ghép được / có lợi suất | Lợi suất 20 phiên, Spring / đối chứng (%) | `D` 20 phiên | `D` 60 phiên | Range thoát lên, Spring / đối chứng (%) | Close dưới đáy Spring trong 60 phiên (%) |
|---|---|---|---|---|---|---|---|
| chặt | thật | 2.584 / 2.584 | +0,18 / −0,03 | +0,21 [−0,17; +0,59] | −0,52 [−1,22; +0,17] | 35,2 / 37,2 | 51,2 |
| chặt | xáo từng ngày, seed 1 | 3.034 / 3.035 | +0,91 / +0,82 | +0,09 [−0,29; +0,48] | −0,09 [−0,81; +0,67] | 41,1 / 42,6 | 54,5 |
| chặt | xáo từng ngày, seed 2 | 3.079 / 3.081 | +1,07 / +0,94 | +0,13 [−0,23; +0,47] | +0,63 [−0,05; +1,30] | 43,2 / 43,5 | 52,3 |
| chặt | xáo khối 20 phiên | 2.791 / 2.793 | +0,85 / +1,08 | −0,23 [−0,68; +0,18] | −1,12 [−1,96; −0,31] | 41,5 / 46,2 | 53,1 |
| chặt | kiểm tra chéo | 516 / 519 | +1,38 / +0,43 | +0,96 [−0,12; +2,04] | −0,33 [−2,62; +1,93] | 41,5 / 43,2 | 45,2 |
| cũ | thật | 4.875 / 4.876 | −0,04 / −0,07 | +0,03 [−0,27; +0,33] | −0,50 [−1,03; +0,05] | 35,5 / 37,5 | 55,2 |
| cũ | xáo từng ngày, seed 1 | 5.611 / 5.612 | +0,77 / +0,94 | −0,17 [−0,46; +0,14] | +0,13 [−0,43; +0,69] | 40,2 / 42,0 | 58,3 |
| cũ | xáo từng ngày, seed 2 | 5.582 / 5.583 | +1,05 / +0,96 | +0,09 [−0,20; +0,38] | −0,00 [−0,54; +0,53] | 42,0 / 43,4 | 56,7 |
| cũ | xáo khối 20 phiên | 5.443 / 5.446 | +0,87 / +0,78 | +0,09 [−0,25; +0,42] | −0,30 [−0,89; +0,32] | 39,8 / 43,8 | 58,6 |
| cũ | kiểm tra chéo | 986 / 1.014 | +1,40 / +0,40 | +1,00 [+0,32; +1,74] | +0,11 [−1,32; +1,65] | 37,8 / 41,3 | 52,4 |

| Cách xác nhận (quy tắc chặt) | Spring, thật | `D` 20 phiên, thật | `D` 20 phiên, xáo từng ngày, seed 1 |
|---|---|---|---|
| Test | 1.093 | +0,60 [+0,07; +1,14] | +0,01 [−0,63; +0,70] |
| vượt high phiên lấy lại | 1.100 | −0,16 [−0,76; +0,45] | −0,06 [−0,54; +0,45] |
| phiên cầu | 391 | +0,16 [−0,62; +0,96] | +0,82 [−0,18; +1,80] |
