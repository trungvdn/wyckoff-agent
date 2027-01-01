# Kiểm định Trading Range trên tập Development (#116)

Ngày chạy 01/01/2027, dữ liệu là bản chụp trong `data/tr_labels/`. Chưa mở Validation và Holdout, không sửa nhãn, không đổi thuật toán, không làm sự kiện hay pha.

```powershell
python scripts/tr_eval.py --workers 10 --sensitivity
```

> **Cập nhật cùng ngày:** các phần dưới dùng nhãn lượt một do AI gán. Sau khi người dùng gán lại và phân xử 24 ảnh, bản mẫu **không còn hơn** bộ dò đang chạy. Đọc [kết quả trên đủ 60 ảnh do người dùng gán](#kết-quả-trên-60-ảnh-do-người-dùng-gán) trước.

## Kết luận

**Bản mẫu chưa đủ tốt để viết thành engine như đặc tả hiện tại.** Nó tìm thấy nhiều nhãn hơn bộ dò đang chạy và đặt biên sát nhãn, nhưng vẽ quá nhiều: 4,5 TR mỗi ảnh, nhãn có 1,7. Tính cả hai mặt (F1) thì hai bên ngang nhau. Primary đúng 71,2%, bằng bộ dò đang chạy và không hơn việc luôn trả lời "không có" (72,9%).

| Tiêu chí (ngưỡng đề xuất cho holdout, ở đây chỉ để tham khảo) | Development | |
|---|---|---|
| Primary đúng ≥ 70%, hơn bộ dò cũ ≥ 15 điểm % | 71,2%, hơn 0 điểm | Chưa đạt |
| Nhận đúng ca không có TR ≥ 80% | 0/4 ảnh | Chưa đạt, mẫu quá nhỏ |
| Precision ≥ 70% | 28,2% | Chưa đạt |
| Recall ≥ 65% | 76,5% | Đạt |
| Lệch biên, trung vị ≤ 0,5 ATR | 0,04 ATR | Đạt |
| Lệch bắt đầu ≤ 7, kết thúc ≤ 3 phiên | 2,0 và 0,0 phiên | Đạt |
| Đổi Primary ≤ 1 lần mỗi 20 phiên | 2 lần trong 60 phiên | Đạt |
| Gộp sai, tách sai ≤ 10% mỗi loại | 3,1% và 1,0% | Đạt |

## Đối tượng và cách chấm

Gói `wyckoff/trading_range/` chưa được viết, nên không có engine mới để chấm. Kiểm định chạy trên hai đối tượng:

- **Bộ dò đang chạy**: `config/v3.yaml`, làm mốc so sánh.
- **Bản mẫu đặc tả**: `scripts/tr_prototype.py`, đặc tả ở [trading-range.md](trading-range.md#đặc-tả-engine-mới) viết thành code chỉ để đo. Chưa có giới hạn 6 TR đang mở và phần quan hệ giữa các TR. Chạy tới phiên `t` cho kết quả giống chạy hết rồi cắt tại `t` (20 ảnh, mỗi ảnh 5 phiên).

Cách chấm:

- Khớp khi IoU giá và IoU thời gian cùng từ 0,5, ghép một-một, cặp tốt nhất trước. TR của engine được cắt theo khung ảnh; bỏ TR thấy dưới 15 phiên hoặc dưới nửa chiều dài.
- DEV-03 là `khong-ro` nên **không được chấm**, không tính là `khong`. Còn 59 ảnh, 98 nhãn.
- Ở nhóm Cao và nhóm Cao và vừa, TR khớp một nhãn ngoài nhóm không bị tính là sai. Nhưng TR thừa trên cả ảnh vẫn tính, nên precision của nhóm Cao thấp là do cách chia, chỉ nên đọc recall ở nhóm này.
- Khoảng 90% lấy bằng cách chọn lại theo mã (20 mã), vì ba ảnh của một mã có thể chồng thời gian.
- Dòng "đặt ngẫu nhiên" giữ số lượng và độ dài TR của bản mẫu nhưng đặt ở chỗ ngẫu nhiên. Đây là mức đạt được chỉ nhờ vẽ nhiều.

**Giới hạn của nhãn.** Nhãn do AI gán và tự rà lại, chưa có lượt gán độc lập. Quy ước gán và đặc tả cùng dựa trên "phản ứng lặp lại ở hai biên", nên một phần độ khớp, nhất là ở biên, có thể đến từ cách nghĩ chung. Chưa biết mức đồng thuận giữa hai người gán, nên các số dưới đây chưa phải độ đúng so với chuyên gia.

## 1–3. Nhận diện theo độ chắc

| Nhóm | Đối tượng | Nhãn | Khớp | Recall % | Khoảng 90% | Precision % | F1 % |
|---|---|---|---|---|---|---|---|
| **Cao** | Bộ dò đang chạy | 30 | 19 | 63,3 | 50,0–76,0 | 15,0 | 24,2 |
| | Bản mẫu | 30 | 26 | **86,7** | 76,0–96,3 | 12,0 | 21,1 |
| | Đặt ngẫu nhiên | 30 | – | 38,5 | – | 4,7 | 8,4 |
| **Cao và vừa** | Bộ dò đang chạy | 94 | 52 | 55,3 | 46,3–65,4 | 32,5 | 40,9 |
| | Bản mẫu | 94 | 72 | **76,6** | 67,6–85,4 | 27,4 | 40,3 |
| | Đặt ngẫu nhiên | 94 | – | 31,8 | – | 11,3 | 16,7 |
| **Toàn bộ** | Bộ dò đang chạy | 98 | 55 | 56,1 | 47,6–65,6 | 33,7 | 42,1 |
| | Bản mẫu | 98 | 75 | **76,5** | 67,7–85,2 | 28,2 | 41,2 |
| | Đặt ngẫu nhiên | 98 | – | 32,2 | – | 11,9 | 17,4 |

- Nhãn càng chắc thì bản mẫu càng dễ thấy.
- Khi đòi khớp chặt hơn (IoU 0,7), bản mẫu giữ được recall 55,1%, bộ dò cũ còn 29,6%; F1 là 29,7% và 22,2%. Lợi thế của bản mẫu là vị trí, không phải số lượng.
- Nhãn dưới 30 phiên: bản mẫu thấy 8/14. Từ 30 đến 59 phiên: 45/58. Từ 60 phiên: 22/26.

## 4. Không có Trading Range

| | Bộ dò đang chạy | Bản mẫu |
|---|---|---|
| Ảnh `khong` mà engine không có TR nào | 0/4 | 0/4 |
| Số TR vẽ trên 4 ảnh đó | 10 | 10 |
| Ảnh `khong` có Primary trống | 3/4 | 4/4 |

Cả hai đều vẽ TR ở cả bốn ảnh (DEV-13, 16, 17, 45). Bốn ảnh không đủ để ước lượng tỷ lệ. Ở phiên cuối, bản mẫu không chọn Primary trên ảnh nào trong bốn ảnh: lỗi nằm ở phần lịch sử, không ở trạng thái hiện tại.

## 5. Primary

| Kết quả | Bộ dò đang chạy | Bản mẫu | Luôn trả "không có" |
|---|---|---|---|
| Đúng: không có | 33 | 33 | 43 |
| Đúng: khớp TR `chinh` | 9 | 9 | 0 |
| Sai: nhãn không có, engine có | 10 | 10 | 0 |
| Sai: nhãn có, engine không có | 4 | 7 | 16 |
| Sai: chọn TR khác | 3 | 0 | 0 |
| **Đúng trên 59 ảnh** | 71,2% | 71,2% | 72,9% |
| Đúng khi nhãn có Primary (16 ảnh) | 56,2% | 56,2% | 0,0% |
| Đúng khi nhãn không có (43 ảnh) | 76,7% | 76,7% | 100,0% |

43/59 ảnh không có `chinh`, nên tỷ lệ đúng chung che mất phần khó. Nên chấm riêng hai dòng cuối.

**Bản mẫu thiếu Primary (7 ảnh):**

| Ảnh | Nguyên nhân |
|---|---|
| DEV-30, 31, 37 | Chưa đủ hai phản ứng cùng cụm ở một phía |
| DEV-54 | Thiếu phản ứng, thiếu lượt đổi phía và cao quá 8 ATR |
| DEV-60 | Nhãn mới 21 phiên, không cửa sổ nào khớp |
| DEV-39, 56 | Có tìm thấy TR nhưng đã coi là thoát (rời vùng sau phiên −19 và −33), trong khi nhãn vẫn còn |

**Bản mẫu thừa Primary (10 ảnh):**

| Ảnh | Nguyên nhân |
|---|---|
| DEV-07, 14, 15 | Tìm đúng TR, nhưng nhãn ghi `boi-canh` hoặc `dang-hinh-thanh` |
| DEV-11, 44 | TR khớp về vị trí, nhãn coi là đã kết thúc (−19 và −3), bản mẫu còn mở |
| DEV-36, 43, 58 | TR lệch so với nhãn |
| DEV-01, 47 | Không có nhãn tương ứng; xác nhận mới 2–3 phiên trước |

Khi cả hai cùng có Primary ở ảnh có nhãn `chinh`, bản mẫu chưa chọn nhầm lần nào. Cây quyết định chọn TR ổn; sai đến từ danh sách TR đưa vào, trạng thái thoát và ranh giới vai trò.

## 6. Sai lệch biên và thời gian

Chỉ tính trên cặp đã khớp, nên số này không nói gì về TR bị bỏ sót. Biên tính bằng ATR, khoảng cách tới vùng của nhãn (trong vùng là 0).

| Số đo | Bộ dò đang chạy (55 cặp) | Bản mẫu (75 cặp) |
|---|---|---|
| Hỗ trợ: trung vị / phân vị 90 | 0,00 / 1,33 | 0,04 / 0,47 |
| Kháng cự: trung vị / phân vị 90 | 0,14 / 0,95 | 0,04 / 0,58 |
| Mép ngoài hỗ trợ: trung vị / phân vị 90 | 0,44 / 1,72 | 0,16 / 0,87 |
| Mép ngoài kháng cự: trung vị / phân vị 90 | 0,38 / 1,01 | 0,26 / 1,17 |
| Bắt đầu, phiên: trung vị / phân vị 90 | 1,0 / 19,6 | 2,0 / 16,0 |
| Kết thúc, phiên: trung vị / phân vị 90 | 1,0 / 11,5 | 0,0 / 9,0 |
| Xác nhận sau khi nhãn bắt đầu, trung vị | 21 phiên | 25 phiên |
| Nhãn đã kết thúc, engine còn mở | 5 | 1 |
| Nhãn còn mở, engine đã kết thúc | 1 | 3 |

Không thấy lệch có hệ thống về một phía. Bản mẫu ít giữ TR cũ quá lâu hơn bộ dò đang chạy, đổi lại có 3 lần kết thúc sớm.

## 7. Gộp, tách, bỏ sót, TR giả

| Nhãn | Bộ dò đang chạy | Bản mẫu |
|---|---|---|
| Khớp | 55 (56,1%) | 75 (76,5%) |
| Gộp | 10 (10,2%) | 3 (3,1%): DEV-11, 26, 47 |
| Tách | 1 (1,0%) | 1 (1,0%): DEV-09 |
| Lệch thời gian | 2 (2,0%) | 4 (4,1%) |
| Lệch giá | 11 (11,2%) | 1 (1,0%) |
| Không thấy | 19 (19,4%) | 14 (14,3%) |

| TR của engine | Bộ dò đang chạy | Bản mẫu |
|---|---|---|
| Khớp | 55 (33,7%) | 75 (28,2%) |
| Trùng với nhãn đã khớp | 0 | 20 (7,5%) |
| Gộp nhiều nhãn | 5 (3,1%) | 5 (1,9%) |
| Lệch so với nhãn | 23 (14,1%) | 58 (21,8%) |
| Không có nhãn tương ứng | 80 (49,1%) | 108 (40,6%) |
| Tổng | 163 | 266 |

**Chưa thể gọi cả 108 TR không có nhãn là giả.** Người gán có thể chỉ ghi các TR đáng chú ý, không ghi hết. Muốn biết phần nào là giả thật thì phải xem lại từng TR. Trong 108 TR này, trung vị dài 34 phiên và cao 3,7 ATR, gần bằng TR khớp (48 phiên, 3,6 ATR): kích thước không tách được hai nhóm.

### Vì sao bản mẫu bỏ sót 23 nhãn

Xét cửa sổ gần đạt nhất trong các cửa sổ khớp nhãn:

| Lý do | Nhãn |
|---|---|
| Chỉ thiếu phản ứng cùng cụm | 9 |
| Thiếu phản ứng kèm điều kiện khác | 4 |
| Chỉ thiếu lượt đổi phía | 2 |
| Chỉ thiếu độ dài | 2 |
| Cửa sổ đạt nhưng bị coi là trùng, hoặc lệch sau khi xác nhận | 3 |
| Chỉ trượt độ trôi; chỉ trượt vì từng thoát | 1; 1 |
| Không cửa sổ nào khớp | 1 |

13/23 nhãn có lỗi thiếu phản ứng: hai lần thử của nhãn cách nhau quá 0,6 ATR, hoặc nhịp bật giữa chúng chưa tới 1,5 ATR.

## Độ nhạy

Khám phá trên chính tập này, 18 biến thể, khoảng 90% chưa hiệu chỉnh cho việc thử nhiều lần. **Không dùng để chốt ngưỡng.** Bảng chỉ giữ các dòng có tác động; các ngưỡng về close trong vùng, hiệu suất hướng, độ trôi và chiều cao gần như không đổi kết quả.

| Biến thể | Recall % | Precision % | F1 % | Hiệu F1, khoảng 90% (điểm %) | Primary đúng % | Khớp `chinh` |
|---|---|---|---|---|---|---|
| Đặc tả | 76,5 | 28,2 | 41,2 | – | 71,2 | 9/16 |
| Phản ứng 1,0 ATR | 89,8 | 20,0 | 32,7 | −12,0 đến −5,0 | 67,8 | 13/16 |
| Phản ứng 2,0 ATR | 49,0 | 35,8 | 41,4 | −6,4 đến 6,1 | 74,6 | 5/16 |
| Cụm 0,4 ATR | 62,2 | 33,9 | 43,9 | −0,9 đến 5,9 | 79,7 | 9/16 |
| Cụm 0,8 ATR | 83,7 | 25,0 | 38,5 | −5,1 đến −0,2 | 69,5 | 11/16 |
| 4 lượt đổi phía | 67,3 | 37,7 | 48,4 | 3,8 đến 10,1 | 79,7 | 8/16 |
| Trùng từ IoU giá 0,5 | 72,4 | 34,3 | 46,6 | 2,3 đến 8,1 | 72,9 | 8/16 |
| 4 lượt, trùng 0,5 | 65,3 | 43,8 | 52,5 | 7,2 đến 14,9 | 79,7 | 8/16 |
| 4 lượt, cụm 0,8 ATR | 76,5 | 32,5 | 45,6 | −0,6 đến 8,7 | 81,4 | 11/16 |

Nới ngưỡng thì thấy thêm nhãn nhưng thừa nhiều hơn, siết thì ngược lại. Không biến thể nào đưa precision tới gần 70%: chỉnh ngưỡng không đủ.

## Nguyên nhân

1. **Điều kiện xác nhận quá dễ đạt.** Hai phản ứng mỗi phía với ba lượt đổi phía xuất hiện cả trong nhiễu. Khớp với số nền trước đây: bản thử tìm 21,2 TR / 1.000 phiên trên dữ liệu thật, 20,6–22,0 trên dữ liệu xáo trộn.
2. **Luật trùng quá hẹp.** Các TR gần như một vẫn được giữ riêng khi vùng giá lệch nhẹ: 20 TR trùng nhãn đã khớp, và 40% số TR không có nhãn nằm phần lớn trong một TR khác của chính bản mẫu.
3. **Cụm phản ứng cứng theo ATR.** Một ngưỡng 0,6 ATR cho cả TR cao 3 ATR lẫn 7 ATR. Nhiều nhãn bỏ sót chỉ thiếu điều kiện này.
4. **Thoát là trạng thái cuối.** Giá rời vùng rồi quay lại thì phải dựng TR mới từ đầu, nên DEV-39 và 56 mất Primary.
5. **Vai trò chưa được định nghĩa bằng số.** Khi nào một TR còn mở là `chinh`, `boi-canh` hay `dang-hinh-thanh` chỉ nằm ở người gán.

## Sau kiểm định: quy ước nhãn đã chốt

Ngày 01/01/2027, [quy ước gán nhãn](trading-range.md#quy-ước-gán-nhãn) đã chốt, tiêu chí nghiệm thu đổi theo. Đối chiếu nhãn hiện có bằng `python scripts/tr_label_sheet.py check`: mọi TR đã ghi `chinh`, `boi-canh`, `da-ket-thuc` đều đủ 2 lần thử mỗi phía. Còn 23 chỗ cần người gán xem lại, **nhãn chưa bị sửa**:

- **Vai trò, 6 nhãn:** DEV-07, 15, 43 ghi `boi-canh` nhưng đạt điều kiện `chinh`; DEV-11, 14, 41 ghi `dang-hinh-thanh` nhưng đã đủ 2 lần thử mỗi phía.
- **60 phiên cuối, 17 ảnh:** DEV-01, 02, 05, 06, 10, 18, 21, 22, 24, 29, 32, 33, 47, 52, 53, 57, 59 không có TR nào trong đoạn này, cần xác nhận là không có thật.

Các số trong báo cáo này tính theo nhãn **trước** khi rà, cách chấm cũ.

## Đồng thuận giữa hai lượt gán

Ngày 01/01/2027, 24 ảnh được gán lại độc lập bằng cách vẽ trên ảnh. Lượt một do AI gán, lượt hai do người dùng gán. DEV-41 là `khong-ro` ở lượt hai nên còn 23 ảnh. Không sửa nhãn nào sau khi so.

```powershell
python scripts/tr_eval.py --workers 10 --agreement
```

| A so với B | TR của A | TR của B | Khớp | B được A tìm thấy % | A khớp B % | F1 % | F1, khoảng 90% |
|---|---|---|---|---|---|---|---|
| **Lượt một so với lượt hai** | 36 | 26 | 14 | 53,8 | 38,9 | **45,2** | 36,1–54,2 |
| Bộ dò đang chạy so với lượt một | 64 | 36 | 18 | 50,0 | 28,1 | 36,0 | 24,8–50,0 |
| Bản mẫu so với lượt một | 91 | 36 | 25 | 69,4 | 27,5 | 39,4 | 32,8–45,3 |
| Bộ dò đang chạy so với lượt hai | 64 | 26 | 13 | 50,0 | 20,3 | 28,9 | 16,8–39,0 |
| Bản mẫu so với lượt hai | 91 | 26 | 14 | 53,8 | 15,4 | 23,9 | 16,7–31,8 |
| Đặt ngẫu nhiên so với lượt hai | – | – | – | 29,3 | 8,4 | 13,0 | – |

- **Hai lượt chưa thống nhất TR là gì.** F1 45,2%; nới điều kiện khớp xuống IoU 0,3 thì được 64,5%. Chưa lượt nào dùng làm chuẩn cho ngưỡng 70% precision và 65% recall được.
- **Lợi thế của bản mẫu phụ thuộc người gán.** So với lượt một nó tìm được 69,4% nhãn, so với lượt hai còn 53,8%, gần bằng bộ dò đang chạy (50,0%). Điều này hợp với giới hạn đã nêu ở trên: nhãn lượt một và đặc tả có cách nghĩ chung.
- **Vẽ thừa là kết luận chắc nhất.** Lượt hai có 26 TR trên 23 ảnh, bản mẫu 91, bộ dò đang chạy 64.
- **Khi đã khớp thì khá sát:** 14 cặp lệch trung vị 3,0 phiên ở đầu, 1,5 phiên ở cuối, 10,8% và 14,1% chiều cao TR ở hỗ trợ và kháng cự.

**Hai lượt khác nhau ở đâu**

| | Lượt một | Lượt hai |
|---|---|---|
| Độ dài trung vị | 42 phiên | 58 phiên |
| Chiều cao trung vị | 13,1% | 13,1% |
| TR chạm 60 phiên cuối | 21 | 9 |
| TR còn mở | 9 | 4 |
| Ghi `chinh` | 9 ảnh | 0 ảnh |
| Độ chắc cao được lượt kia xác nhận | 6/8 | 3/6 |

- **Ngược nhau hẳn, 4 ảnh:** DEV-46, 60 lượt hai ghi không có TR, lượt một có hai TR mỗi ảnh. DEV-17, 45 thì ngược lại.
- **Cùng chỗ, khác cách cắt, 6 ảnh:** DEV-24, 48, 49, 50, 54, 58. Ở DEV-24, 50, 54, 58 lượt hai vẽ một khung dài, lượt một cắt ngắn hoặc chia đôi.
- **Gần phiên cuối:** phần lớn TR lượt một ghi ở đoạn này không có ở lượt hai.
- **Vai trò:** lượt hai ghi cả 4 TR còn mở là `dang-hinh-thanh`. Tính theo quy ước thì 3 trong 4 (DEV-35, 54, 56) đã đủ điều kiện `chinh`.

**Primary** tính lại theo quy ước: hai lượt giống nhau ở 16/23 ảnh. So với lượt hai, bản mẫu đúng 16/23, bộ dò đang chạy 14/23, còn luôn trả "không có" đúng 20/23. Chỉ 3 ảnh có `chinh` ở cả hai lượt, quá ít để đặt ngưỡng.

**Hệ quả:** chưa sửa thuật toán và chưa chốt ngưỡng nghiệm thu. Cần phân xử các ảnh khác nhau trước, làm rõ quy ước ở ba điểm (chia hay gộp, TR gần phiên cuối, `chinh` so với `dang-hinh-thanh`), rồi gán lại bằng cùng một người.

## Kết quả theo bản chốt

Người dùng đã phân xử 24 ảnh: 38 TR, 2 ảnh không có TR, không còn ảnh `khong-ro`. Bản chốt không dựa vào kết quả engine, nhưng người phân xử thấy cả hai lượt nhãn nên đây không phải lượt gán độc lập thứ ba.

```powershell
python scripts/tr_eval.py --workers 10 --final --sensitivity
```

| | Bộ dò đang chạy | Bản mẫu | Đặt ngẫu nhiên |
|---|---|---|---|
| Recall toàn bộ (38 nhãn), khoảng 90% | 63,2% (50,0–75,0) | 65,8% (53,2–80,0) | 31,3% |
| Precision toàn bộ | 36,4% | 26,3% | 12,5% |
| F1 toàn bộ | **46,2%** | 37,6% | 17,9% |
| Recall trong 60 phiên cuối (20 nhãn), khoảng 90% | 70,0% (50,0–90,0) | 65,0% (48,1–83,3) | – |
| Precision trong 60 phiên cuối | **63,6%** (14/22) | 41,4% (12/29) | – |
| F1 trong 60 phiên cuối | **66,7%** | 50,6% | – |
| Lệch hỗ trợ / kháng cự, trung vị | 0,22 / 0,43 ATR | 0,25 / 0,30 ATR | – |
| Lệch bắt đầu / kết thúc, trung vị | 1,5 / 1,5 phiên | 5,0 / 2,0 phiên | – |

**Primary so với TR còn mở, không xét vai trò:**

| Kết quả | Bộ dò đang chạy | Bản mẫu |
|---|---|---|
| Đúng, không có | 11 | 14 |
| Đúng, khớp TR | 5 | 2 |
| Thừa | 5 | 2 |
| Sót | 3 | 5 |
| Khác chỗ | 0 | 1 |
| **Đúng** | **16/24** | **16/24** |

Luôn trả "không có" cũng đúng 16/24.

- **Bản mẫu chưa hơn bộ dò đang chạy.** Recall, lệch biên gần nhau; precision thấp hơn. 24 ảnh là ít, khoảng 90% rộng và chồng nhau, nên cũng chưa thể nói bộ dò đang chạy tốt hơn chắc chắn.
- **Hai bên sai khác kiểu.** Bộ dò đang chạy giữ TR quá lâu (thừa ở DEV-20, 33, 40, 48, 58). Bản mẫu bỏ sót TR đang diễn ra (DEV-30, 31, 41, 54, 56).
- **Biến thể có ích vẫn là hai ý cũ:** 4 lượt đổi phía tăng F1 từ 3,1 đến 11,7 điểm, trùng từ IoU 0,5 tăng từ 0,4 đến 7,2 điểm. Bản tốt nhất trong các biến thể đã thử đạt F1 46,4%, chỉ bằng bộ dò đang chạy.

**Cách người dùng chọn đã đổi quy ước ở hai điểm:**

- **Gộp hay chia:** DEV-24, 54, 58 giữ một khung dài; DEV-50 chia đôi vì hai biên cùng dời xuống. Quy ước nay ghi rõ điều này.
- **Vai trò:** 4 TR còn mở (DEV-35, 41, 46, 54) được giữ là `dang-hinh-thanh` dù đã đủ 2 lần thử mỗi phía. Ba TR `chinh` cao 9–12%, năm TR `dang-hinh-thanh` cao 15–24%, nhưng 8 ca là quá ít để đặt thành công thức. Primary vì vậy được chấm với mọi TR còn mở.

**Hệ quả:** lý do viết engine mới yếu đi. Chưa nên bắt đầu M2. Sau khi đủ 60 ảnh do cùng một người gán, chọn một trong hai hướng: sửa bản mẫu tới khi hơn bộ dò đang chạy rõ ràng, hoặc giữ bộ dò đang chạy và chỉ bổ sung phần nó yếu (kết thúc TR sớm hơn, thấy TR con).

## Kết quả trên 60 ảnh do người dùng gán

Ngày 01/01/2027, người dùng vẽ nốt 36 ảnh. Cùng bản chốt 24 ảnh: 60 ảnh, 70 TR, 17 ảnh không có TR. Không sửa nhãn sau khi chấm.

```powershell
python scripts/tr_eval.py --workers 10 --human --sensitivity
```

| | Bộ dò đang chạy | Bản mẫu | Đặt ngẫu nhiên |
|---|---|---|---|
| 1. Recall, độ chắc cao (24) | 62,5% | 79,2% | 29,2% |
| 2. Recall, cao và vừa (67) | 58,2% | 71,6% | 29,6% |
| 3. Recall, toàn bộ (70) | 58,6% | **71,4%** | 29,0% |
| Precision, toàn bộ | **24,7%** | 18,5% | 7,5% |
| F1, toàn bộ | **34,7%** | 29,4% | 11,9% |
| 60 phiên cuối: recall (31) | 67,7% | 67,7% | – |
| 60 phiên cuối: precision | **37,3%** | 21,6% | – |
| 60 phiên cuối: F1 | **48,1%** | 32,7% | – |
| 4. Ảnh không có TR mà engine không vẽ gì | 0/17 | 0/17 | – |
| 5. Primary đúng so với TR còn mở | 39/60 | 37/60 | – |
| 6. Lệch hỗ trợ / kháng cự, trung vị | 0,20 / 0,56 ATR | 0,34 / 0,31 ATR | – |
| 6. Lệch bắt đầu / kết thúc, trung vị | 2,0 / 1,5 phiên | 3,0 / 2,0 phiên | – |
| 7. Gộp / tách / không thấy | 2 / 0 / 9 | 2 / 0 / 11 | – |
| Số TR vẽ ra | 166 | 270 | – |

Luôn trả "không có" đúng Primary 50/60, hơn cả hai.

**So cặp F1, bộ dò đang chạy trừ bản mẫu** (khoảng 90%, chọn lại theo mã): toàn bộ 5,3 điểm (−2,0 đến 13,4), 60 phiên cuối **15,4 điểm (7,5 đến 23,3)**. Với biến thể tốt nhất đã thử (4 lượt đổi phía, trùng từ 0,5): −3,0 điểm (−12,9 đến 8,5) và 5,4 điểm (−8,5 đến 20,6), tức là chưa phân biệt được.

### Hai phần nhãn không cùng một cách nhìn

| | 24 ảnh phân xử | 36 ảnh vẽ trên ảnh trắng |
|---|---|---|
| TR mỗi ảnh | 1,6 | 0,9 |
| Ảnh không có TR | 2 | 15 |
| TR chạm 60 phiên cuối | 20 | 11 |
| TR còn mở | 8 | 2 |
| F1 bộ dò đang chạy / bản mẫu | 46,2% / 37,6% | 25,8% / 24,2% |
| F1 trong 60 phiên cuối | 66,7% / 50,6% | 32,3% / 20,4% |

Khi phân xử, người dùng thấy gợi ý của lượt một và nhận 11/17 TR gần phiên cuối mà lượt hai đã không vẽ. Có hai cách hiểu, dữ liệu chưa phân biệt được: vẽ trên ảnh trắng hay bỏ sót TR gần phiên cuối, hoặc gợi ý làm người gán dễ nhận hơn. Vì vậy **precision tuyệt đối chưa đáng tin**. Thứ hạng hai engine theo F1 thì giống nhau ở cả hai phần.

### Primary thừa của bộ dò đang chạy

17 ảnh: 12 ảnh người dùng không vẽ TR nào ở đó (5 ảnh trong số này không có TR nào), 3 ảnh chồng một phần với TR đã kết thúc, 2 ảnh khớp TR đã kết thúc. Nhận xét trước đây rằng bộ dò đang chạy chủ yếu "giữ TR quá lâu" **không đúng trên đủ 60 ảnh**: lỗi đó chỉ giải thích tối đa 5/17.

### Kết luận và hướng đề nghị

Người dùng đồng ý dừng ngày 01/01/2027. Bước tiếp theo là mockup cho khung đã thoát: trên 407 mã trong `cache/` (phiên 31/12/2026), 365 mã có khung, 202 mã (55%) là khung đã thoát. Giá đóng cửa của 21 mã trong số đó đang nằm trong vùng cũ.

1. **Không viết engine theo đặc tả hiện tại (dừng M2–M7).** Nó không hơn bộ dò đang chạy ở chỗ quan trọng nhất là 60 phiên cuối, trên cả hai phần nhãn.
2. **Không chỉnh ngưỡng bản mẫu để đuổi theo.** Biến thể tốt nhất chỉ ngang bộ dò đang chạy, và được chọn trên chính tập này.
3. **Giữ bộ dò đang chạy**, chuyển sang vấn đề ban đầu: giao diện vẽ khung đã thoát như vùng hiện tại. Kế hoạch #116 đã thấy 5/9 mã ví dụ (ACB, GEX, GEE, DSE, GEL) thuộc loại này. Đây là thay đổi giao diện, cần mockup duyệt trước.
4. **Validation và Holdout vẫn đóng**, để dành nếu sau này có đặc tả mới.

## Đề xuất ban đầu, không còn áp dụng

Viết khi mới có nhãn lượt một.


Mọi thay đổi chỉ chọn trên Development, sau đó chốt bằng Validation một lần.

| # | Đề xuất | Căn cứ | Cái giá |
|---|---|---|---|
| 1 | **Hai mức TR:** 3 lượt đổi phía thì ghi nhận ở mức "sơ bộ", từ 4 lượt mới là "đã xác nhận" và được làm Primary | 4 lượt tăng F1 và Primary rõ nhất khi đổi một ngưỡng | Recall 76,5% còn 67,3%; biết muộn hơn |
| 2 | **Nhóm các TR gần trùng** thành một, giữ bản xác nhận trước làm đại diện, bản khác là biến thể | Nguyên nhân 2; trùng từ 0,5 tăng F1 | Có thể mất TR con thật; cần giữ riêng TR con thấp hơn 70% TR cha |
| 3 | **Cụm phản ứng theo cả chiều cao TR**, không chỉ theo ATR | 9 nhãn chỉ thiếu điều kiện này | Chưa thử; phải đi cùng đề xuất 1 để không thừa thêm |
| 4 | **Cho phép nối lại TR** khi giá quay vào vùng và có phản ứng mới ở cả hai biên; bản ghi mới nối với bản cũ, không sửa quá khứ | DEV-39, 56 | Chỉ hai ca, chưa nên ưu tiên |
| 5 | **Định nghĩa vai trò bằng số** trong quy ước gán nhãn rồi mới sửa luật chọn Primary | 3 ảnh tìm đúng TR nhưng khác vai trò | Phải rà lại cột `vai_tro` mà không xem kết quả engine |

Về nhãn và tiêu chí, nên làm **trước** khi sửa thuật toán:

- **Gán độc lập 20–30 ảnh Development**, không xem nhãn cũ, để có mức đồng thuận. Thiếu số này thì không biết ngưỡng 70% có hợp lý không.
- **Chốt nhãn có phải danh sách đầy đủ không.** Nếu chỉ ghi TR đáng chú ý, precision phải chấm khác: chấm trên Primary và TR trong 60 phiên cuối, còn TR lịch sử chỉ báo cáo.
- **Thêm ảnh không có TR.** 4 ảnh không kiểm được tiêu chí 80%.
- **Đổi tiêu chí Primary** thành hai tỷ lệ riêng, khi nhãn có và khi nhãn không có, vì luôn trả "không có" đã được 72,9%.

Thứ tự đề nghị: chốt quy ước nhãn và đồng thuận, rồi đề xuất 1 và 2, chấm lại Development, sau đó mới xét 3. Đề xuất 4 và 5 để sau.
