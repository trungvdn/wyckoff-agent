# Định nghĩa các sự kiện Wyckoff

Tài liệu sống, bổ sung dần từng sự kiện. Định nghĩa các giai đoạn nằm ở `docs/stage-definitions.md`; trạng thái tiềm năng, xác nhận, bác bỏ của các sự kiện chưa định nghĩa lại nằm ở `docs/revision-rules.md`.

| Sự kiện | Tình trạng |
|---|---|
| SC (Selling Climax) | Định nghĩa 05/11/2026 |
| LPS (Last Point of Support) | Định nghĩa 05/11/2026 |
| AR (Automatic Rally / Automatic Reaction) | Định nghĩa 06/11/2026 |
| ST (Secondary Test) | Định nghĩa 06/11/2026 |
| Spring | Định nghĩa 06/11/2026 |
| BC (Buying Climax) | Định nghĩa 10/11/2026 |
| SOS (Sign of Strength) | Định nghĩa 10/11/2026 |
| PS (Preliminary Support) | Định nghĩa 11/11/2026 |
| UT (Upthrust), UTAD (Upthrust After Distribution) | Định nghĩa 11/11/2026 |
| SOW (Sign of Weakness) | Định nghĩa 11/11/2026 |
| LPSY (Last Point of Supply) | Định nghĩa 11/11/2026 |

---

## LPS (Last Point of Support)

### Định nghĩa

LPS là sự kiện giá điều chỉnh trở lại sau khi xuất hiện sức mạnh tăng giá (SOS), nhưng áp lực bán suy yếu rõ rệt và lực cầu vẫn duy trì khả năng kiểm soát thị trường. Đây thường là vùng hỗ trợ quan trọng trước khi giá tiếp tục bước vào Markup.

### Điều kiện nhận diện

- **Bối cảnh:** đã xuất hiện SOS hoặc có bằng chứng rõ ràng về sức mạnh cầu.
- **Vị trí giá:** giá điều chỉnh về vùng hỗ trợ, thường là vùng kháng cự cũ đã breakout hoặc vùng cầu gần nhất.
- **Volume:** khối lượng giảm so với các nhịp tăng trước đó và giảm dần trong quá trình điều chỉnh.
- **Spread:** biên độ nến giảm hẹp dần, thể hiện áp lực bán suy yếu.
- **Price action:** giá không phá vỡ cấu trúc hỗ trợ quan trọng, lực bán không thể đẩy giá xuống sâu.
- **Demand response:** xuất hiện phản ứng tăng giá, cho thấy cầu quay trở lại và hấp thụ lượng cung còn lại.

### Quá trình hình thành

1. Giá hình thành vùng Accumulation.
2. Xuất hiện SOS: giá tăng mạnh, vượt kháng cự.
3. Giá điều chỉnh trở lại vùng hỗ trợ.
4. Volume giảm, spread thu hẹp, áp lực bán suy yếu.
5. Giá phản ứng tăng trở lại, xác nhận LPS.
6. Markup tiếp diễn.

### Quy tắc

```
LPS_CANDIDATE:
    Prior SOS or confirmed demand strength
    + Pullback toward support
    + Declining volume
    + Narrowing spread
    + Support holds or break slightly

LPS_CONFIRMED:
    LPS_CANDIDATE
    + Demand response
    + Price reversal upward
    + No meaningful support breakdown
```

### Phân biệt với nhịp điều chỉnh thông thường

| Tiêu chí | LPS | Điều chỉnh thông thường |
|---|---|---|
| Bối cảnh | Sau SOS hoặc sức mạnh cầu đã được xác nhận | Có thể xuất hiện ở bất kỳ giai đoạn nào |
| Volume giảm | Thường có | Không nhất thiết |
| Spread thu hẹp | Thường có | Không nhất thiết |
| Hỗ trợ | Giữ được vùng hỗ trợ quan trọng | Có thể phá cấu trúc |
| Phản ứng tăng | Có dấu hiệu cầu quay trở lại | Chưa chắc có |

### Không nên gán LPS

- Chưa có SOS hoặc bằng chứng sức mạnh cầu trước đó.
- Giá điều chỉnh với volume tăng mạnh và spread giảm rộng.
- Giá phá vỡ hỗ trợ với lực bán lớn.
- Giá hồi phục yếu, không có dấu hiệu cầu quay trở lại.
- Chỉ dựa vào việc giá chạm đường hỗ trợ để gán LPS.

### Lưu ý

Không bắt buộc LPS phải xuất hiện sau một cú breakout hoàn chỉnh. Trong một số cấu trúc Accumulation, LPS có thể hình thành sau SOS nội bộ hoặc một nhịp thể hiện sức mạnh cầu rõ ràng.

Đối với cổ phiếu Việt Nam, nên đánh giá volume tương đối so với trung bình 20 phiên, đồng thời xét đến thanh khoản và các phiên tăng trần, giảm sàn để tránh nhận diện sai LPS.

### Cách đo trong hệ thống

Ngưỡng trong `RevisionConfig`, mã nguồn `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Sức mạnh cầu trước đó | SOS đã xác nhận theo định nghĩa 10/11/2026 (mục SOS): SOS của range (hỗ trợ là resistance), hoặc SOS nội bộ (hỗ trợ là đỉnh swing đã vượt). Nhịp điều chỉnh được dò ngay sau phiên SOS, nhưng LPS chỉ được biết từ phiên SOS xác nhận |
| Điều chỉnh về hỗ trợ | Điều chỉnh bắt đầu trong 20 phiên sau nền sức mạnh; close <= hỗ trợ + 1 ATR; đã giảm >= 0,5 ATR từ đỉnh |
| Volume giảm | Volume phiên ứng viên thấp hơn trung bình các phiên điều chỉnh trước đó; trung bình nhịp điều chỉnh thấp hơn trung bình nhịp tăng từ nền sức mạnh. Volume tính theo tỷ lệ TB20 |
| Spread thu hẹp | Biên độ phiên ứng viên nhỏ hơn trung bình các phiên điều chỉnh trước đó |
| Hỗ trợ giữ hoặc thủng nhẹ | Close không sâu quá 3% dưới hỗ trợ, không quá 4 close liên tiếp dưới hỗ trợ. Dashboard (`config/v3.yaml`, từ 16/11/2026): xuyên nhẹ không giới hạn số phiên, chỉ cần lấy lại hỗ trợ (close >= hỗ trợ) trong 10 phiên (`lps_reclaim_bars`) |
| Phản ứng của cầu | Trong 5 phiên: nến tăng, close vượt đỉnh phiên ứng viên, close_pos >= 0,7, volume cao hơn phiên ứng viên. Dashboard: phiên cầu phải close trên hỗ trợ; 5 phiên tính từ phiên lấy lại hỗ trợ nếu giá đã xuyên sau ứng viên, và không đếm khi close còn dưới hỗ trợ |

**Xuyên nhẹ (16/11/2026, chỉ dashboard):** LPS được xác định bởi hành vi kiểm tra cung tại hỗ trợ sau SOS, không phải bởi việc giá tuyệt đối không xuyên hỗ trợ. Xuyên nhẹ không làm mất hiệu lực LPS nếu giá nhanh chóng lấy lại hỗ trợ và không có áp lực cung đáng kể. Vì vậy với ứng viên, giới hạn 4 close liên tiếp dưới hỗ trợ được thay bằng "lấy lại hỗ trợ trong 10 phiên"; độ sâu 3%, phiên cung mạnh và phiên khóa sàn vẫn bác bỏ như cũ. LPS có xuyên sau ứng viên ghi thêm `reclaim_date`, và `depth_close_pct` tính tới phiên cầu quay lại. Bác bỏ sau xác nhận (`_lps_break`) không đổi. Ví dụ VJC: SOS 18/09/2026 vượt 128,5; ứng viên 07/10; 7 close liên tiếp dưới hỗ trợ từ 13/10 đến 21/10, sâu nhất 127,3 (0,93%); lấy lại hỗ trợ 22/10; cầu quay lại 23/10 (close 129,7). Quy tắc cũ bác bỏ ngày 15/10 vì hết 5 phiên chờ cầu.

Phiên ứng viên được dời xuống phiên đủ điều kiện có close thấp hơn, nên LPS là điểm cung yếu nhất ở vùng hỗ trợ.

**Bác bỏ ứng viên:** phá giới hạn hỗ trợ; có phiên giảm volume >= 2 lần TB20 và biên độ >= 1,5 ATR; có phiên khóa sàn; hết 5 phiên không có phản ứng; vượt đỉnh mà không có dấu hiệu cầu.

**Bác bỏ sau xác nhận:** trong 60 phiên, phá giới hạn hỗ trợ như trên.

**Phiên từ chối giá thấp (16/11/2026, chỉ dashboard, `lps_rejection_exempt`):** close sâu quá 3% dưới hỗ trợ không bác bỏ LPS, cả ứng viên lẫn sau xác nhận, nếu phiên đó là phiên từ chối giá thấp: nến không giảm (close >= open) và close_pos >= 0,5 (`lps_reject_close_pos`). Đó là cầu hấp thụ ở vùng thấp, không phải áp lực cung. Phiên giảm sâu quá 3% vẫn bác bỏ như cũ; giới hạn số phiên dưới hỗ trợ, phiên cung mạnh và phiên khóa sàn không đổi. Ví dụ SZC: SOS 23/10/2026 vượt 19,59; ngày 02/11 low 18,30, close 19,00 (19,59 x 0,97 = 19,0023, hụt chưa tới 1 bước giá), nến tăng, close_pos 0,87; cầu quay lại 04/11 (close 20,55, volume 2,54 lần). Quy tắc cũ bác bỏ ngày 02/11; nay LPS 02/11 xác nhận 04/11.

Số đo ngày 16/11/2026 (`python scripts/event_explore.py --event behavior --cache-dir output/h8/cache`, 311 mã, từ 2018, `config/v3.yaml`): LPS từ 793 lên 795 (placebo 416 lên 418), các tỷ lệ gần như không đổi (lợi suất 60 phiên +2,2% so với placebo +2,5%). Quy tắc này hiếm khi có tác dụng; nó sửa ca kiểu SZC chứ không đổi thống kê, và không vượt placebo.

**Đặc thù Việt Nam:**
- Phiên khóa sàn volume thấp không được xem là cung yếu, nên ứng viên bị bác bỏ.
- Phiên khóa trần volume thấp vẫn tính là cầu quay lại, vì không có người bán.
- Thanh khoản: giá trị giao dịch TB20 dưới 1 tỷ đồng thì không nhận diện ứng viên.

### Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Đây là phân tích trên mẫu cũ, không phải kiểm định. "Thủng hỗ trợ" là close sâu quá 3% dưới hỗ trợ trong 60 phiên sau xác nhận. Bảng đo ngày 05/11/2026 khi nền sức mạnh còn là SOS cũ; số LPS theo SOS mới (426 và 274, placebo 221 và 150) ở mục SOS, các cột tỷ lệ và lợi suất chưa đo lại.

| Nhóm | n, thật / placebo | Bị bác bỏ, thật / placebo (%) | Thủng hỗ trợ, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| LPS theo quy tắc cũ | 2.914 / 2.167 | Không so sánh được | 48,4 / 52,6 | +4,8 / +3,3 |
| LPS mới sau SOS | 509 / 290 | 61,3 / 66,6 | 57,3 / 64,1 | +2,8 / +0,2 |
| LPS mới sau SOS nội bộ | 308 / 196 | 67,9 / 63,8 | 65,6 / 62,2 | −0,3 / +1,4 |

Định nghĩa này chọn lọc mạnh hơn nhiều: số LPS sau SOS chỉ còn khoảng 1/6, và tỷ lệ thật so với placebo tăng từ 1,34 lên 1,76 lần. Lợi suất và tỷ lệ thủng hỗ trợ không tốt hơn quy tắc cũ, một phần vì LPS mới luôn nằm sát hỗ trợ. LPS sau SOS nội bộ không vượt placebo.

**Xuyên nhẹ rồi lấy lại hỗ trợ (16/11/2026):** `python scripts/event_explore.py --event lps --cache-dir output/h8/cache`, cùng `config/v3.yaml` (biên cấu trúc #52), so khi bật và khi tắt `lps_reclaim_bars` và `acc_markdown_context`. "Thủng hỗ trợ quá 3%" tính trong 60 phiên sau xác nhận.

| Nhóm | n, thật / placebo | Còn xác nhận ở cuối, thật / placebo (%) | Thủng hỗ trợ quá 3%, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| LPS khi tắt (tối đa 4 close dưới hỗ trợ) | 708 / 380 | 36,6 / 39,7 | 61,5 / 58,2 | +1,5 / +2,0 |
| LPS khi bật (lấy lại hỗ trợ trong 10 phiên) | 793 / 416 | 36,4 / 39,7 | 60,6 / 57,7 | +2,2 / +2,4 |
| Trong đó có xuyên sau ứng viên rồi lấy lại | 298 / 158 | 26,2 / 32,9 | 67,5 / 63,2 | +1,2 / +1,5 |

Số LPS tăng 12,0% (placebo 9,5%), tỷ lệ thật so với placebo gần như giữ nguyên (1,86 và 1,91 lần). Cả hai cách đều **không vượt placebo** về lợi suất và tỷ lệ thủng hỗ trợ; nhóm có xuyên rồi lấy lại kém hơn LPS không xuyên. Thay đổi này theo định nghĩa lý thuyết của người dùng, không phải vì cho kết quả tốt hơn, và chỉ dùng cho dashboard.

### Phạm vi

Áp dụng cho dashboard và nhãn Accumulation qua lớp đánh giá lại; với Accumulation, LPS chỉ là một bằng chứng, không bắt buộc. Nhật ký, điểm tin cậy và backtest vẫn dùng quy tắc LPS cũ (`detect_lps`); dashboard chỉ hiện LPS theo định nghĩa mới.

### Giới hạn

- Các ngưỡng trên là diễn giải định lượng do Claude đề xuất, trừ 3% và 4 phiên do người dùng đặt; cần được rà soát cùng người dùng. Mức 10 phiên lấy lại hỗ trợ (16/11/2026) cũng do Claude đề xuất.
- Mức "volume cao hơn phiên ứng viên" nhẹ hơn nhiều so với ngưỡng 1,5 lần TB20 trước đây, vì sau một nhịp volume cạn, nhịp đảo chiều thường có volume dưới trung bình.

---

## Spring

### Định nghĩa

Spring là sự kiện giá xuyên thủng xuống dưới vùng hỗ trợ của Trading Range, thường xuất hiện trong Accumulation hoặc Re-accumulation, sau đó nhanh chóng quay trở lại bên trong TR. Bản chất của Spring là một false breakdown:

- Giá xuyên thủng vùng hỗ trợ, kích hoạt lệnh stop-loss và lệnh bán theo xu hướng.
- Lượng cung được hấp thụ bởi lực cầu.
- Giá không thể duy trì dưới vùng hỗ trợ và nhanh chóng quay trở lại TR.
- Nếu được xác nhận, Spring cho thấy nguồn cung tại vùng giá thấp có thể đã suy yếu đáng kể.

Spring có thể là dấu hiệu quá trình tích lũy đang tiến triển, nhưng không tự động xác nhận cổ phiếu đã sẵn sàng bước vào Markup.

**Kết luận:** bằng chứng quan trọng nhất không phải là việc giá xuyên thủng đáy, mà là khả năng lấy lại hỗ trợ và phản ứng của cung cầu sau đó.

### Điều kiện nhận diện

**A. Bối cảnh**

| Điều kiện | Mô tả |
|---|---|
| Có Trading Range | Giá đã hình thành vùng hỗ trợ và kháng cự tương đối rõ |
| Có hỗ trợ trước đó | Có một vùng đáy được kiểm tra hoặc có ý nghĩa cấu trúc |
| Bối cảnh phù hợp | Thường nằm trong Accumulation hoặc Re-accumulation |
| Có thể có ST trước đó | Thường sau một hoặc nhiều lần kiểm tra hỗ trợ, không bắt buộc |

Không phát hiện Spring chỉ dựa trên việc giá tạo đáy thấp hơn đáy trước đó. Phải xác định được Trading Range và vùng hỗ trợ tham chiếu.

**B. Hành động giá**

1. Giá xuyên thủng vùng hỗ trợ TR.
2. Mức thấp nhất của phiên hoặc một số phiên nằm dưới vùng hỗ trợ.
3. Giá nhanh chóng quay trở lại bên trong TR.
4. Giá đóng cửa có thể nằm trên vùng hỗ trợ, thể hiện sự từ chối mức giá thấp.

Không bắt buộc phải có bóng nến dưới dài. Spring vẫn có thể có thân nến tương đối lớn nếu giá giảm mạnh rồi được hấp thụ và hồi phục.

**C. Volume và biên độ**

| Yếu tố | Dấu hiệu tích cực |
|---|---|
| Volume | Thường thấp hơn các phiên bán tháo trước đó, hoặc không tăng tương xứng với mức phá đáy |
| Biên độ | Có thể rộng trong phiên xuyên thủng, nhưng cần quan sát phản ứng hồi phục |
| Giá đóng cửa | Gần vùng cao của nến, hoặc quay lại trên hỗ trợ |
| Volume tương đối | So sánh với TB20 và các phiên kiểm tra hỗ trợ trước đó |

Không đặt điều kiện volume bắt buộc phải thấp. Spring có volume cao vẫn có thể hợp lệ nếu lực cầu hấp thụ mạnh và giá nhanh chóng lấy lại vùng hỗ trợ.

**D. Xác nhận**

- Giá không tiếp tục giảm và đóng cửa dưới vùng hỗ trợ.
- Xuất hiện phản ứng tăng giá.
- Khi giá kiểm tra lại vùng đáy Spring, volume thường thấp hơn và biên độ thu hẹp.
- Giá giữ được vùng hỗ trợ và xuất hiện dấu hiệu cầu quay trở lại.

Spring có thể được xác nhận bằng phản ứng hồi phục mạnh, hoặc thông qua một lần kiểm tra thành công (Spring Test).

### Ba trạng thái

| Trạng thái | Điều kiện |
|---|---|
| `SPRING_CANDIDATE` | Giá xuyên thủng vùng hỗ trợ TR và có dấu hiệu từ chối giá thấp |
| `SPRING_CONFIRMED` | Giá quay lại TR, không duy trì được breakdown và có phản ứng cầu đủ thuyết phục |
| `SPRING_FAILED` | Giá tiếp tục giao dịch dưới hỗ trợ, không thể lấy lại TR, hoặc xuất hiện áp lực bán tiếp diễn |

Spring Confirmed không đồng nghĩa với Accumulation Confirmed hay Markup Confirmed. Không gán Spring ngay tại phiên đầu tiên xuyên thủng.

### Phân biệt Spring, ST và Breakdown

| Tiêu chí | ST | Spring | Breakdown |
|---|---|---|---|
| Xuyên hỗ trợ | Không bắt buộc | Có | Có |
| Quay lại TR | Thường vẫn ở trong TR | Có | Không hoặc thất bại |
| Mục đích | Kiểm tra cung | Kiểm tra cung và hấp thụ | Phá vỡ cấu trúc |
| Ý nghĩa | Thành công nếu cung suy yếu | Có khả năng rũ bỏ nguồn cung | Có thể bắt đầu Markdown |

### Không nên gán Spring

- Giá phá hỗ trợ với volume lớn, biên độ rộng và đóng cửa gần đáy.
- Giá tiếp tục tạo LL trong các phiên sau.
- Giá hồi phục nhưng không thể lấy lại vùng hỗ trợ.
- Giá chỉ xuyên hỗ trợ một khoảng rất nhỏ do nhiễu, không có bằng chứng hấp thụ.
- Không có Trading Range đủ rõ để xác định vùng hỗ trợ tham chiếu.

Không gán Spring cho mọi phiên có low thấp hơn đáy TR nhưng close vẫn trên hỗ trợ. Cần đánh giá cả hành vi sau sự kiện.

### Nguyên tắc

- Hỗ trợ phải được xác định từ cấu trúc TR, không chỉ từ một mức low đơn lẻ.
- Dùng vùng giá hỗ trợ thay vì một mức giá chính xác, đặc biệt với cổ phiếu Việt Nam.
- Cho phép Spring xuyên thủng hơn một phiên, nhưng phải đánh giá tốc độ lấy lại vùng hỗ trợ.
- Tách thời điểm phát hiện Candidate và thời điểm Confirmed.
- Không bắt buộc phải có Spring trong mọi Accumulation.

**Spring và Shakeout:** Spring mô tả hành động xuyên thủng hỗ trợ TR rồi quay trở lại. Shakeout là hành động rũ bỏ mạnh hơn, đôi khi trong một cấu trúc tăng hoặc tái tích lũy, không nhất thiết có hình thái Spring cổ điển. Hệ thống lưu Spring như một sự kiện cụ thể; Shakeout có thể là nhãn hành vi rộng hơn nếu sau này cần mở rộng.

### Cách đo trong hệ thống

Ngưỡng trong `SpringConfig` và `RevisionConfig`. Mã nguồn: `_springs` trong `wyckoff/revision.py`. Thay cho Spring kéo dài và Spring hồi phục nhanh là hai quy tắc riêng trước đây.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Range đã xác nhận tối thiểu 5 phiên và còn hoạt động; hoặc đã thoát xuống mà Markdown đang bị bác bỏ, còn trong thời hạn đánh giá |
| Xuyên hỗ trợ | Low dưới support hơn max(0,1 ATR, 1 tick), phiên trước chưa xuyên. Mức này loại nhiễu |
| Candidate | Trong cú xuyên, có phiên close_pos >= 0,5 hoặc close từ support trở lên. Chưa có dấu hiệu này thì là breakdown thông thường, không ghi sự kiện |
| Lấy lại hỗ trợ | Close từ support + 1 tick, trong 15 phiên tính cả phiên xuyên |
| Phiên đặt Spring | Xuyên nhiều phiên: phiên xa range nhất, tức phiên có high thấp nhất trong các phiên xuyên, đến phiên lấy lại hỗ trợ. Dashboard (`spring_at_lowest_low`, từ 16/11/2026): phiên rũ bỏ, tức phiên low thấp nhất; bằng nhau thì volume lớn hơn, rồi phiên sớm hơn. Phiên xuyên đầu tiên lưu ở `penetration_date`, đáy thấp nhất của cú xuyên lưu ở `lowest_low` |
| Confirmed, một trong ba | Sau khi lấy lại: phiên demand (nến tăng, volume >= 1,5 lần TB20, close_pos >= 0,7); hoặc close cách đáy tối thiểu 2 ATR (ATR tại phiên xuyên); hoặc Test: low về sát support (trong 0,1 ATR), giữ đáy, close trong range, volume dưới 0,6 lần và biên độ hẹp hơn phiên xuyên lớn nhất |
| Failed | Không lấy lại hỗ trợ trong 15 phiên; đáy mới sau khi đã quay lại; 15 phiên sau khi quay lại không có phản ứng; hết thời hạn của range; Markdown xác nhận; có SC mới (từ 19/11/2026 trừ SC rũ bỏ trong chính range này, mục SC); có range mới |
| Bác bỏ sau xác nhận | Trong 60 phiên, close dưới đáy − 0,5 ATR; hoặc có SC xác nhận tạo sau cú xuyên |
| Gộp | Cú xuyên mới cách cú trước dưới 10 phiên: đáy không thấp hơn thì gộp vào cú trước; đáy thấp hơn thì thay cú trước |
| Spring Test | Lần kiểm tra đầu tiên theo tiêu chí trên, trong 15 phiên sau khi lấy lại. Spring bị bác bỏ thì Test bị bác bỏ theo |
| Spring Test xuyên hỗ trợ | Dashboard (`spring_test_below_support`, từ 16/11/2026), xem đoạn dưới bảng |

**Nhãn:** hồi phục nhanh khi lấy lại hỗ trợ trong 4 phiên, kéo dài khi lâu hơn. `volume_profile` ghi thấp hoặc cao theo mức 1 lần TB20. Hai nhãn này chỉ để mô tả, không quyết định trạng thái.

**Cú xuyên bắt đầu trước mốc 5 phiên (16/11/2026, chỉ dashboard, `revision.early_penetration`):** bước dò chỉ mở từ phiên thứ 5 sau xác nhận range và chỉ nhận cú xuyên "mới" (phiên trước chưa xuyên). Hai điều kiện ghép lại làm cú xuyên bắt đầu trong 4 phiên đầu và còn kéo dài qua mốc bị bỏ qua hoàn toàn: không có ứng viên, không có lý do bác bỏ. Khi bật, nếu phiên ngay trước mốc đang xuyên thì lùi về phiên bắt đầu thật của cú xuyên (sau phiên xác nhận range) và xét như mọi cú xuyên khác: 15 phiên lấy lại hỗ trợ tính từ phiên xuyên thật, `penetration_date` là phiên đó. Mọi trạng thái (ứng viên, xác nhận, bác bỏ) chỉ được biết từ phiên mở cửa sổ. Áp dụng đối xứng cho UT/UTAD. Ví dụ SZC: TR 10/08–30/09/2026 xác nhận 22/09, support 17,50; low thủng từ 28/09 (phiên thứ 4) liên tục tới 20/10. Trước đây không có Spring nào; nay có ứng viên Spring 06/10, bác bỏ 16/10 vì không lấy lại hỗ trợ trong 15 phiên (close cao nhất 17,45, thiếu 1 bước giá). Biểu đồ vẫn hiện ST 06/10 vì đáy 16,20 giữ trên đáy SC 16,03.

**Cú xuyên mới sau đáy mới (16/11/2026, chỉ dashboard, `revision.spring_new_low_restart`):** Spring thất bại vì "đáy mới sau khi quay lại hỗ trợ" thì chính phiên tạo đáy mới đó đang xuyên hỗ trợ. Trước đây bước dò tiếp tục từ phiên sau, và vì phiên trước đang xuyên nên cú xuyên này không bao giờ được coi là "mới": cả nhịp xuống đó bị bỏ qua. Khi bật, phiên tạo đáy mới được xét như một cú xuyên mới (15 phiên lấy lại hỗ trợ tính từ phiên đó), như UT/UTAD vẫn làm với đỉnh mới. Ví dụ VIX: TR 12/08–01/10/2026, support 12,29. Ứng viên 28/10 lấy lại hỗ trợ rồi thất bại ngày 30/10 vì đáy mới 12,00; giá xuống 11,45 ngày 02/11, rồi 04/11 close 12,60 với volume 1,82 lần TB20. Trước đây không có Spring nào sau 30/10; nay có Spring 02/11 xác nhận 04/11 bằng phiên demand. Ứng viên 29/09 (thất bại 01/10) cũng mở cú xuyên mới từ 01/10, thành Spring kéo dài 14/10 xác nhận 21/10.

**Quy tắc chặt (25/12/2026, #107, chỉ dashboard, `revision.spring_strict`):** đo 4.993 Spring đã xác nhận trên 311 mã thì 75,5% lệch với định nghĩa ở trên: 55,0% được xác nhận ngay phiên lấy lại hỗ trợ (chưa có phản ứng nào để xem), 31,2% chưa thủng đáy cũ của range vì hỗ trợ là close thấp nhất chứ không phải Low. Khi bật, bốn dòng của bảng đổi như sau:

| Yếu tố | Cách đo khi bật |
|---|---|
| Thủng đáy cũ | Trong cú xuyên phải có phiên low dưới Low thấp nhất của `[phiên bắt đầu range, phiên xác nhận range]` hơn max(0,1 ATR, 1 tick). Chưa có thì không phải ứng viên; lấy lại hỗ trợ mà chưa thủng đáy cũ thì chỉ là lần kiểm tra hỗ trợ, không ghi sự kiện |
| Confirmed, một trong ba | Từ phiên **sau** phiên lấy lại hỗ trợ: phiên demand như trên; hoặc close vượt high của phiên lấy lại; hoặc Test như trên. Bỏ mức 2 ATR từ đáy |
| Phiên cung mạnh trong cú xuyên | Close dưới support, volume >= 1,5 lần TB20, biên độ >= 1,2 ATR, close_pos <= 0,3. Có phiên này thì chỉ Test mới xác nhận được |
| Close lại dưới hỗ trợ trước khi xác nhận | Phải lấy lại hỗ trợ lần nữa, vẫn trong 15 phiên tính từ phiên xuyên đầu. Quá hạn thì thất bại |

- `details` có thêm `prior_low` (đáy cũ), `undercut_atr` (thủng đáy cũ bao nhiêu ATR), `supply_bar` (có phiên cung mạnh). Gộp, phiên đặt Spring, bác bỏ và Spring Test xuyên hỗ trợ giữ nguyên.
- Bật để nhãn khớp định nghĩa, **không phải vì có lợi thế**: [kiểm định H10](h10-preregistration.md) không chấp nhận.
- Ảnh hưởng ngày 25/12/2026 trên 407 mã trong `cache/`: Spring từng xác nhận giảm từ 5.365 còn 2.800; mã có Spring trong 60 phiên gần nhất giảm từ 151 còn 98; 11 mã lùi từ pha C về pha B. Không mã nào đổi giai đoạn, nhật ký hay điểm tin cậy.
- Ví dụ FPT: giá xuyên hỗ trợ từ 15/07/2026 bằng một phiên volume lớn, đóng cửa ở đáy phiên; quy tắc cũ xác nhận Spring ngay ngày lấy lại hỗ trợ 03/08/2026.

**Thủng đáy ngay sau xác nhận (25/12/2026, #107, chỉ dashboard, `revision.spring_deeper_low_restart`):** Spring có thể được xác nhận khi low còn dưới hỗ trợ, ví dụ bằng Test. Nếu các phiên liền sau vẫn dưới hỗ trợ thì không phiên nào được coi là cú xuyên "mới", nên giá thủng đáy Spring mà không có nhãn. Khi bật, phiên đầu tiên trong chuỗi đó thủng đáy Spring được xét như một cú xuyên mới; Spring mới xác nhận trong khoảng gộp thì thay Spring trước. Phiên sau vẫn giữ trên đáy Spring thì không thêm nhãn. Áp dụng cả sau Spring Test xuyên hỗ trợ. Ví dụ ABB: Spring 02/11/2026 (đáy 13,18) xác nhận 11/11 bằng Test; phiên 12/11 xuống 12,78 rồi đóng cửa ở đỉnh phiên với volume 3,36 lần TB20, trước đây không có nhãn, nay là Spring và thay Spring 02/11.

**Spring bị thay (sửa ngày 25/12/2026):** Spring mới có đáy thấp hơn trong khoảng gộp thay Spring trước ngay tại phiên xác nhận. Trước đây bước này bỏ qua Spring trước nếu nó bị bác bỏ ở một phiên về sau, nên ngày bác bỏ đổi khi có thêm dữ liệu. Tập Spring xác nhận không đổi.

**Phiên rũ bỏ và Spring Test xuyên hỗ trợ (16/11/2026, chỉ dashboard, `revision.spring_at_lowest_low`, `revision.spring_test_below_support`):**

- Spring xuyên nhiều phiên đặt tại phiên low thấp nhất, tức phiên rũ bỏ, thay cho phiên high thấp nhất. Phiên high thấp nhất thường là một phiên hẹp, volume thấp sau cú rũ bỏ, giống một lần kiểm tra lặng hơn là chính Spring. Ngày xác nhận, trạng thái và `penetration_date` không đổi; mốc pha C trên biểu đồ hồi cứu dời theo.
- Có Spring đã xác nhận, chưa bị bác bỏ, trong 60 phiên (`lifecycle.watch_bars`) sau xác nhận: cú xuyên hỗ trợ mới có low giữ trên đáy Spring (`lowest_low`) là **Spring Test xuyên hỗ trợ** (`test_form: below_support`), không phải Spring mới. Trước đây cú xuyên này là Spring thứ hai, hoặc gộp vào Spring trước nếu cách dưới 10 phiên.
  - Ứng viên: như Spring (close_pos >= 0,5 hoặc close từ support trở lên trong cú xuyên). Đặt tại phiên low thấp nhất của cú xuyên.
  - Xác nhận: lấy lại hỗ trợ, rồi phiên demand trên hỗ trợ hoặc close cách đáy tối thiểu 2 ATR. Đáy sâu hơn mà vẫn trên đáy Spring không làm thất bại, chỉ cần lấy lại hỗ trợ lần nữa.
  - Thất bại: không lấy lại hỗ trợ trong 15 phiên, không có phản ứng cầu trong 15 phiên sau khi lấy lại, range hết hạn, Markdown xác nhận, có SC mới. Low thủng đáy Spring: không còn là Test, từ phiên đó xét như một cú xuyên mới (có thể là Spring mới).
  - Volume không là điều kiện. `vol_vs_spring` là volume tương đối lớn nhất của cú xuyên so với của Spring, `volume_profile` thấp khi dưới 0,6 lần.
  - Spring Test sát hỗ trợ cũ giữ nguyên, ghi `test_form: near_support`. Một Spring có thể có nhiều Test. Spring bị bác bỏ thì các Test bị bác bỏ theo.
- Ví dụ VIX (support 12,29): phiên 09/10/2026 low 11,00, volume 45,7 triệu (1,53 lần TB20, lớn nhất cú xuyên), biên độ 2,17 ATR, close hồi lên 11,65. Trước đây Spring đặt ở 14/10 (high thấp nhất 11,65, volume 0,76 lần), nay ở 09/10, xác nhận 21/10. Test 27/10 sát hỗ trợ. Cú xuyên 28/10–04/11 xuống 11,45, giữ trên đáy Spring 11,00, là Spring Test xuyên hỗ trợ đặt ở 02/11, xác nhận 04/11 bằng phiên demand; volume 0,93 lần Spring (cao).

### Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Đây là phân tích trên mẫu cũ, không phải kiểm định. Đã bỏ các ca gộp. Các cột cuối đo trong 60 phiên sau xác nhận. "Về sau bị bác bỏ" là tỷ lệ cuối cùng bị bác bỏ trong số đã xác nhận.

| Nhóm, thật / placebo | n | Về sau bị bác bỏ (%) | Close trên resistance (%) | Mất đáy Spring (%) | Lợi suất (%) |
|---|---|---|---|---|---|
| Mọi Spring xác nhận | 5.200 / 5.641 | 57,7 / 59,5 | 41,5 / 53,9 | 60,9 / 62,7 | +1,6 / +2,7 |
| Xác nhận bằng phản ứng tăng | 2.298 / 2.757 | 50,5 / 53,7 | 44,1 / 57,8 | 53,7 / 57,5 | +1,5 / +2,9 |
| Xác nhận bằng phiên demand | 1.747 / 2.062 | 57,6 / 60,3 | 44,2 / 53,6 | 60,7 / 63,3 | +1,8 / +2,2 |
| Xác nhận bằng Test | 1.155 / 822 | 72,2 / 77,0 | 31,9 / 42,1 | 75,8 / 78,3 | +1,5 / +3,0 |
| Hồi phục nhanh | 4.251 / 4.318 | 59,5 / 62,7 | 41,5 / 54,6 | 62,8 / 65,4 | +1,6 / +2,5 |
| Kéo dài | 949 / 1.323 | 49,7 / 49,1 | 41,2 / 51,7 | 52,5 / 53,7 | +1,6 / +3,3 |
| Volume cao | 3.475 / 3.628 | 57,5 / 58,9 | 41,6 / 53,1 | 60,3 / 62,0 | +1,7 / +3,0 |
| Volume thấp | 1.725 / 2.013 | 58,1 / 60,6 | 41,2 / 55,5 | 62,3 / 63,7 | +1,5 / +2,2 |

- **Spring xác nhận chưa cho thấy lợi thế:** lợi suất thấp hơn placebo, giá thật vượt resistance ít hơn placebo, và khoảng 60% ca mất đáy Spring trong 60 phiên.
- Spring khá phổ biến: 9.590 ứng viên trên 7.765 range (placebo 10.233 trên 8.413), 54,2% được xác nhận (placebo 55,1%). Hơn một nửa số đã xác nhận về sau bị bác bỏ.
- Volume thấp không tốt hơn volume cao, đúng với việc không đặt volume thấp làm điều kiện.
- Lý do Failed phổ biến nhất khi chưa xác nhận: đáy mới sau khi quay lại (2.480 / 2.500), không lấy lại hỗ trợ trong 15 phiên (1.310 / 1.485).
- So mức thời hạn lấy lại hỗ trợ: 5, 10, 15, 30 phiên xác nhận 47,1%, 51,6%, 54,2%, 57,5% (placebo 45,9%, 51,9%, 55,1%, 58,7%), lợi suất khoảng +1,6%. Không khác biệt, nên 15 phiên được chọn theo mô tả "nhanh chóng", không phải vì kết quả tốt hơn.
- 74,1% Spring của nhật ký trùng phiên với Spring mới (placebo 77,6%). Con số này giảm vì Spring mới đặt tại phiên có high thấp nhất, nên không đo được độ khớp của hai định nghĩa.

**Cú xuyên bắt đầu trước mốc 5 phiên (16/11/2026):** `python scripts/event_explore.py --event early --cache-dir output/h8/cache`, cùng `config/v3.yaml` (biên cấu trúc #52), so khi bật và khi tắt `early_penetration`. Tính cả ứng viên không xác nhận; khóa so sánh là loại, range và phiên xuyên đầu. "Mất mốc": Spring có close dưới đáy, UT/UTAD có close trên đỉnh trong 60 phiên sau xác nhận.

| Nhóm | n, thật / placebo | Từng xác nhận, thật / placebo (%) | Mất mốc, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| Spring có cả khi tắt | 9.227 / 9.683 | 51,9 / 51,7 | 61,4 / 62,3 | +0,9 / +3,1 |
| Spring chỉ có khi bật | 662 / 831 | 45,8 / 50,8 | 51,5 / 61,9 | +5,2 / +3,1 |
| UT/UTAD có cả khi tắt | 7.646 / 8.366 | 36,5 / 34,0 | 60,3 / 65,6 | +4,1 / +3,5 |
| UT/UTAD chỉ có khi bật | 1.065 / 1.198 | 27,2 / 27,0 | 58,2 / 66,6 | +4,2 / +1,3 |

- Khe hở không nhỏ: khi bật có thêm 662 Spring (7,2%) và 1.065 UT/UTAD (13,9%) trước đây bị bỏ qua không dấu vết. Placebo cũng có tỷ lệ tương tự (8,6% và 14,3%), nên đây là hệ quả cơ học của cách dò, không riêng dữ liệu thật.
- 197 sự kiện (placebo 252) chỉ có khi tắt: cú xuyên sớm nay được xét trước nên các cú xuyên sau đó bị gộp hoặc thay.
- Spring mới được xác nhận ít hơn placebo (45,8% so với 50,8%). Trong số đã xác nhận, mất đáy ít hơn và lợi suất cao hơn placebo, nhưng mẫu nhỏ (khoảng 300 ca). UT/UTAD mới có lợi suất sau xác nhận cao hơn placebo, tức ngược chiều UT. **Không có nhóm nào vượt placebo một cách thuyết phục.** Thay đổi này là sửa lỗi cách dò, không phải vì cho kết quả tốt hơn.

**Cú xuyên mới sau đáy mới (16/11/2026):** `python scripts/event_explore.py --event restart --cache-dir output/h8/cache`, `config/v3.yaml`, so khi bật và khi tắt `spring_new_low_restart`, cùng cách so như trên.

| Nhóm | n, thật / placebo | Từng xác nhận, thật / placebo (%) | Mất đáy, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| Spring có cả khi tắt | 9.636 / 10.289 | 50,6 / 50,6 | 61,1 / 62,5 | +1,0 / +2,9 |
| Spring chỉ có khi bật | 2.578 / 2.715 | 50,5 / 52,9 | 56,5 / 59,7 | +1,0 / +3,2 |

- Khe hở lớn: khi bật có thêm 2.578 Spring (26,8% số Spring khi tắt), placebo 2.715 (26,4%). "Đáy mới sau khi quay lại" là lý do thất bại phổ biến nhất, nên nhịp xuống tiếp theo hay bị bỏ qua; tỷ lệ gần như nhau trên placebo nên đây là hệ quả cơ học của cách dò.
- 253 Spring (placebo 225) chỉ có khi tắt: cú xuyên mới được xét trước nên Spring sau đó bị gộp hoặc thay.
- Spring mới có tỷ lệ xác nhận, mất đáy và lợi suất tương đương Spring cũ và không vượt placebo. UT/UTAD không đổi. Thay đổi này là sửa lỗi cách dò, không phải vì cho kết quả tốt hơn.

**Phiên rũ bỏ và Spring Test xuyên hỗ trợ (16/11/2026):** `python scripts/event_explore.py --event springtest --cache-dir output/h8/cache`, `config/v3.yaml`, so khi bật và khi tắt cả `spring_at_lowest_low` và `spring_test_below_support`. Chỉ Spring đã xác nhận; "Close dưới đáy": Spring có close dưới đáy của nó, Test có close dưới đáy Spring mẹ, trong 60 phiên sau xác nhận.

| Nhóm | n, thật / placebo | Close dưới đáy, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|
| Spring khi bật | 4.493 / 5.007 | 55,7 / 59,3 | +1,9 / +3,5 |
| Spring khi tắt, mất đi khi bật | 1.996 / 2.080 | 68,1 / 66,9 | −1,0 / +1,7 |
| trong đó thành Spring Test xuyên hỗ trợ | 1.324 / 1.354 | 71,3 / 69,7 | −1,3 / +0,8 |
| Spring Test xuyên hỗ trợ đã xác nhận | 1.840 / 1.864 | 42,5 / 44,4 | +2,6 / +4,5 |
| volume thấp (dưới 0,6 lần Spring) | 559 / 815 | 36,0 / 43,7 | +4,9 / +3,5 |
| volume cao | 1.281 / 1.038 | 45,2 / 45,1 | +1,6 / +5,1 |

- Đổi phiên đặt: 1.194 trên 4.176 Spring khớp được (28,6%, placebo 32,0%) đổi phiên, lệch trung vị 1 phiên. Phiên mới sớm hơn ở 747 ca (62,6%, placebo 49,0%): trên dữ liệu thật, phiên rũ bỏ thường đến trước phiên hẹp.
- 1.996 Spring (placebo 2.080) mất đi khi bật, phần lớn thành Spring Test xuyên hỗ trợ. Nhóm này có kết quả kém (68,1% close dưới đáy, lợi suất −1,0%), trên placebo cũng kém tương tự (66,9%), nên tách nhóm này ra làm Spring còn lại trông tốt hơn mà không phải lợi thế riêng của dữ liệu thật.
- Spring Test xuyên hỗ trợ volume thấp ít mất đáy Spring hơn placebo (36,0% so với 43,7%) và lợi suất cao hơn (+4,9% so với +3,5%), đúng với mô tả kiểm tra với volume thấp. Mẫu 559 ca, là số đo khám phá, chưa phải kiểm định. Volume cao không khác placebo.

**Thủng đáy ngay sau xác nhận (25/12/2026):** `python scripts/event_explore.py --event deeperlow --cache-dir output/h8/cache`, `config/v3.yaml`, so khi bật và khi tắt `spring_deeper_low_restart`, cùng cách so như trên.

| Nhóm | n, thật / placebo | Từng xác nhận, thật / placebo (%) | Mất đáy, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| Spring có cả khi tắt | 5.848 / 6.818 | 44,7 / 45,1 | 51,4 / 54,5 | +2,2 / +3,4 |
| Spring chỉ có khi bật | 247 / 167 | 36,0 / 35,9 | 45,2 / 42,1 | +0,4 / +10,0 |

- Khi tắt, 209 trên 2.861 Spring đã xác nhận (7,3%) về sau thủng đáy trong chính chuỗi phiên còn dở mà không có nhãn; quy tắc trước #107 là 651 trên 5.455 (11,9%).
- Spring mới không tốt hơn placebo; mẫu đã xác nhận chỉ khoảng 90 ca. Đây là sửa lỗi cách dò, không phải vì cho kết quả tốt hơn. 48 sự kiện (placebo 32) chỉ có khi tắt, vì cú xuyên mới được xét trước.
- Kết quả H10 không đổi: `config/h10.yaml` để tắt khóa này và vẫn cho đúng 2.644 Spring.
- Trên 407 mã trong `cache/` ngày 25/12/2026: 9 mã đổi Spring đang hiện trong 60 phiên gần nhất. Không mã nào đổi giai đoạn, pha, nhật ký hay điểm tin cậy.

**Kiểm định H10 cho quy tắc chặt (25/12/2026, [đăng ký trước và kết quả](h10-preregistration.md)):** `python scripts/h10_eval.py --cache-dir output/h8/cache --holdout-dir output/h10/holdout_cache`. Khác các bảng trên, mỗi Spring được so với phiên cùng vị trí trong range, cùng đà 20 phiên, cùng năm. **Không chấp nhận.**

| Quy tắc, dữ liệu | Spring | Hơn phiên cùng vị trí sau 20 phiên (điểm %) | Close dưới đáy trong 60 phiên (%) |
|---|---|---|---|
| Chặt, thật | 2.584 | +0,21 [−0,17; +0,59] | 51,2 |
| Chặt, ba bản placebo | 2.791 đến 3.079 | −0,23 đến +0,13 | 52,3 đến 54,5 |
| Cũ, thật | 4.875 | +0,03 [−0,27; +0,33] | 55,2 |
| Cũ, ba bản placebo | 5.443 đến 5.611 | −0,17 đến +0,09 | 56,7 đến 58,6 |

- Cả hai định nghĩa đều chưa cho thấy lợi thế so với một phiên bất kỳ cùng vị trí. Quy tắc chặt bớt gần một nửa số Spring và khớp mô tả hơn, không phải vì cho kết quả tốt hơn.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại. Nhật ký, điểm tin cậy, backtest và cảnh báo Spring xuyên sâu vẫn dùng `detect_spring`. Mốc pha C trên biểu đồ hồi cứu bắt đầu từ phiên đặt Spring.

### Giới hạn

- Các ngưỡng từ chối giá thấp, 15 phiên, 2 ATR là diễn giải định lượng do Claude đề xuất; cần được rà soát cùng người dùng.
- **UT/UTAD không cần khóa tương tự `spring_deeper_low_restart`:** phiên ngay sau khi UT/UTAD xác nhận vốn đã được xét như một cú vượt mới. Soi từng lượt dò trên 311 mã (25/12/2026): 377 ca vượt đỉnh UT ngay trong chuỗi phiên còn trên kháng cự thì 316 ca có nhãn UT/UTAD mới, 31 ca là breakout, 30 ca range đã kết thúc. Còn 8 trên 11.386 lượt dò bị sót ở nhánh khác (đã quay lại dưới kháng cự, 15 phiên không có yếu kém, rồi vượt đỉnh); để nguyên vì quá ít.
- Bối cảnh "thường trong Accumulation hoặc Re-accumulation" chưa dùng để lọc, vì mức Accumulation dùng chính Spring làm bằng chứng. Spring trong range nghiêng về Distribution vẫn được ghi.
- Hỗ trợ là một mức theo range với dung sai xuyên thủng và tick, chưa phải một vùng giá đầy đủ.
- Chưa có nhãn Shakeout riêng.

---

## ST (Secondary Test)

### Định nghĩa

ST là sự kiện giá quay trở lại kiểm tra vùng giá đã xuất hiện cao trào trước đó (SC hoặc BC), nhằm đánh giá lượng cung hoặc cầu còn tồn tại trên thị trường. Trong Accumulation, ST kiểm tra lại vùng đáy SC để đánh giá nguồn cung còn lại. Trong Distribution, ST kiểm tra lại vùng đỉnh BC để đánh giá lực cầu còn lại.

**Nguyên tắc cốt lõi:** ST không đơn giản là giá quay lại vùng SC hoặc BC. ST phải thể hiện một lần kiểm tra cung cầu, trong đó áp lực giao dịch theo hướng trước đó suy yếu tương đối so với sự kiện cao trào.

### Điều kiện nhận diện

| Tiêu chí | Accumulation | Distribution |
|---|---|---|
| Bối cảnh | Đã có SC và AR | Đã có BC và AR |
| Vị trí giá | Quay lại vùng đáy SC hoặc hỗ trợ gần SC | Quay lại vùng đỉnh BC hoặc kháng cự gần BC |
| Volume | Thường thấp hơn đáng kể so với SC | Thường thấp hơn đáng kể so với BC |
| Biên độ | Biên độ giảm thường hẹp hơn SC | Biên độ tăng thường hẹp hơn BC |
| Áp lực | Không tạo được áp lực bán mạnh như SC | Không tạo được lực cầu mạnh như BC |
| Phản ứng giá | Giữ hỗ trợ, hoặc chỉ xuyên nhẹ rồi phục hồi | Không duy trì trên kháng cự, bắt đầu suy yếu |
| Ý nghĩa | Nguồn cung suy yếu, cổ phiếu bán ra có thể đã được hấp thụ đáng kể | Lực cầu mua đuổi suy yếu, nguồn cung có thể đang kiểm soát vùng giá cao |

### Phân biệt với các sự kiện khác

| Sự kiện | Đặc điểm |
|---|---|
| SC | Cao trào bán, tạo vùng đáy quan trọng |
| AR | Phản ứng tăng mạnh sau SC |
| ST | Kiểm tra lại vùng SC với áp lực bán thường suy yếu |
| Spring | Giá xuyên thủng hỗ trợ TR rồi nhanh chóng quay trở lại |
| UTAD | Giá vượt kháng cự TR rồi nhanh chóng quay trở lại |

ST không nhất thiết phải xuyên thủng vùng SC. Spring là một dạng kiểm tra hỗ trợ đặc biệt có hành vi phá vỡ giả.

### ST có bắt buộc không

Không bắt buộc. Có thể có một hoặc nhiều ST, hoặc không có ST rõ ràng. ST có thể kiểm tra vùng SC, BC trong nhiều phiên. Một ST không thành công không đồng nghĩa cấu trúc Accumulation hoặc Distribution bị vô hiệu ngay.

### Hai trạng thái

- **ST Candidate:** đã có SC + AR hoặc BC + AR; giá quay lại vùng cực trị trước đó; có dấu hiệu suy yếu tương đối của volume hoặc biên độ.
- **ST Confirmed:** giá hoàn thành quá trình kiểm tra vùng SC, BC; không xuất hiện áp lực mạnh tương đương cao trào; có phản ứng giá cho thấy vùng hỗ trợ, kháng cự đang được bảo vệ.

```
ACCUMULATION_ST:
    Prior SC + AR
    + Retest SC support zone
    + Lower relative selling volume
    + Narrower downward spread
    + Support holds or quickly recovers

DISTRIBUTION_ST:
    Prior BC + AR
    + Retest BC resistance zone
    + Lower relative buying volume
    + Narrower upward spread
    + Resistance holds or price weakens
```

### Lưu ý cho chứng khoán Việt Nam

- So sánh volume với SC, BC và trung bình 20 phiên, không chỉ dùng volume tuyệt đối.
- Điều chỉnh đánh giá với phiên giảm sàn hoặc tăng trần.
- Không yêu cầu ST nằm chính xác tại low của SC hoặc high của BC.
- Dùng vùng giá thay vì một mức giá cố định.
- Phân biệt ST với Spring, UTAD bằng hành vi giá sau khi xuyên thủng vùng hỗ trợ, kháng cự.

### Cách đo trong hệ thống

Ngưỡng vùng, volume, biên độ trong `STConfig` và `DistributionConfig`; ngưỡng phản ứng trong `RevisionConfig`. Mã nguồn: `_st_tests`, `_st_events` trong `wyckoff/revision.py`. Phía BC dùng cùng thuật toán trên giá đổi dấu. Dưới đây mô tả phía SC.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Sau khi AR đã xác nhận, trong 60 phiên kể từ đỉnh AR |
| Vùng kiểm tra | Low trong khoảng đáy SC − 0,5 ATR đến đáy SC + 1 ATR (phía BC: đỉnh BC − 1 ATR đến đỉnh BC + 0,5 ATR) |
| Volume yếu hơn | Volume dưới 0,7 lần volume SC, và dưới 2 lần TB20 |
| Biên độ yếu hơn | Biên độ phiên hẹp hơn phiên SC |
| Ứng viên | Close giảm so với phiên trước, trong vùng, volume hoặc biên độ yếu hơn, không khóa sàn |
| Áp lực tương đương cao trào | Phiên giảm mà cả volume lẫn biên độ đều không yếu hơn, hoặc phiên khóa sàn (khóa trần với BC) |
| Xác nhận | Trong 10 phiên, close phản ứng tối thiểu 1 ATR khỏi điểm thấp nhất của lần kiểm tra, không có áp lực tương đương cao trào |
| Bác bỏ lần ST | Low xuyên sâu hơn đáy vùng; có áp lực tương đương cao trào; hoặc hết 10 phiên không phản ứng |
| Cao trào bị bác bỏ | ST đã xác nhận bị bác bỏ theo |
| Nhiều ST | Các lần kiểm tra bắt đầu cách nhau tối thiểu 10 phiên |

Sự kiện đặt tại phiên có điểm kiểm tra sâu nhất. Xuyên sâu hơn vùng thì không phải ST; hành vi đó được xét theo Spring, UTAD. ST gắn với range đã xác nhận tại lúc biết sự kiện. ST thất bại không làm đổi nhãn Accumulation, Distribution.

**ST trùng phiên Spring (16/11/2026, chỉ dashboard, `revision.st_spring_conflict`, bật trong `config/v3.yaml`):** cùng một nến có thể vừa về vùng đáy SC (ST) vừa xuyên hỗ trợ của range đã xác nhận rồi được lấy lại (Spring). Khi Spring cùng phiên xác nhận, ST bị bác bỏ tại phiên đó với lý do "Spring ... đã xác nhận cùng phiên: cú xuyên hỗ trợ range, không phải ST": range đã có hỗ trợ thì cú xuyên này là pha C, không phải kiểm tra của pha A/B. ST đã bị bác bỏ trước đó giữ nguyên. Ví dụ VIX: phiên 09/10/2026 low 11,00 bằng đáy SC 22/07 và thủng hỗ trợ 12,29; ST xác nhận ngày 09/10, bị bác bỏ ngày 21/10 khi Spring 09/10 xác nhận. Từ 19/11/2026 quy tắc áp dụng cả với Spring Test cùng phiên đã xác nhận, cùng lý do. Ví dụ GEE: ST 21/09/2026 (theo SC 22/07) bị bác bỏ ngày 22/09 khi Test 21/09 của Spring 15/09 xác nhận.

### Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Đây là phân tích trên mẫu cũ, không phải kiểm định. Lợi suất và "mất đáy, đỉnh" đo trong 60 phiên sau xác nhận. Dòng ST(d) đo ngày 06/11/2026 khi còn dựa vào BC cũ; số ST(d) theo BC mới ở mục BC.

| Loại | n ứng viên, thật / placebo | Từng xác nhận, thật / placebo (%) | Mất đáy SC / đỉnh BC, thật / placebo (%) | Lợi suất, thật / placebo (%) |
|---|---|---|---|---|
| ST | 855 / 1.441 | 55,8 / 55,3 | 60,0 / 64,2 | +1,5 / +4,5 |
| ST(d) | 897 / 848 | 52,7 / 48,7 | 67,8 / 69,0 | +6,6 / +2,5 |

Ở cả hai bên, volume lớn nhất của lần kiểm tra có trung vị khoảng 0,5 đến 0,6 lần cao trào, biên độ khoảng 0,75 đến 0,85 lần, kéo dài trung vị 3 phiên. Lý do bác bỏ phổ biến nhất là xuyên sâu (322 trong 376 ca ST bị bác bỏ, chưa từng xác nhận; placebo 604 trong 644).

So sánh các SC có AR, đo sau 60 phiên kể từ AR xác nhận:

| | n, thật / placebo | Mất đáy SC trong 60 phiên tiếp, thật / placebo (%) | Lợi suất 60 phiên tiếp, thật / placebo (%) |
|---|---|---|---|
| Đã có ST xác nhận | 291 / 531 | 57,0 / 59,5 | +0,9 / +4,7 |
| Chưa có ST | 591 / 651 | 30,1 / 46,2 | +6,2 / +2,2 |

- ST đã xác nhận **không cho thấy giá mạnh hơn**: sau ST, giá thật có lợi suất thấp hơn placebo, và tỷ lệ mất đáy gần bằng placebo.
- Nhóm chưa có ST tốt hơn rõ, nhưng một phần là cơ học: giá chưa quay lại vùng SC thì còn cách đáy SC xa hơn. Đây không phải bằng chứng rằng ST có hại.
- Sau ST(d), lợi suất dương và cao hơn placebo, nên ST(d) không cho thấy giá giảm tiếp.
- Chỉ 6,4% ST của nhật ký trùng phiên với ST mới (ST(d) 11,0%), vì sự kiện mới đặt ở điểm kiểm tra sâu nhất nên con số này không đo được độ khớp của hai định nghĩa.

**ST trùng phiên Spring (16/11/2026):** `python scripts/event_explore.py --event stspring --cache-dir output/h8/cache`, `config/v3.yaml`. ST từng xác nhận từ 2018; "close dưới giá kiểm tra" trong 60 phiên sau xác nhận ST.

| ST từng xác nhận | n, thật / placebo | Close dưới giá kiểm tra, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|
| Trùng phiên Spring đã xác nhận (bị bác bỏ) | 40 / 100 | 37,1 / 59,0 | +11,0 / +8,4 |
| Còn lại | 525 / 826 | 68,3 / 70,1 | +0,4 / +0,8 |

- Hiếm: 7,1% ST từng xác nhận trùng phiên Spring (placebo 10,8%). Nhóm này giữ giá tốt hơn hẳn nhóm còn lại và tốt hơn placebo, đúng với cách đọc là Spring đã xác nhận (giá đã lấy lại hỗ trợ), không phải ST. Mẫu 40 ca, là số đo khám phá.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại. Nhật ký, điểm tin cậy và backtest vẫn dùng ST, ST(d) theo quy tắc cũ. Mốc pha B trên biểu đồ hồi cứu dùng ST mới.

### Giới hạn

- Các ngưỡng phản ứng 1 ATR và 10 phiên, cùng mức 2 lần TB20, là diễn giải định lượng do Claude đề xuất; ngưỡng vùng, volume, biên độ giữ từ quy tắc cũ. Cần được rà soát cùng người dùng.
- Chỉ xét sau khi AR đã xác nhận, đúng theo định nghĩa, nên SC, BC không có AR thì không có ST.
- ST xảy ra sau khi range đã thoát chưa được tính vào điều kiện "Hấp thụ cung" của range đó, vì chưa gắn với range; vẫn hiện trên biểu đồ và danh sách sự kiện.
- ST(d) dựa vào BC theo định nghĩa 10/11/2026 (mục BC).

---

## AR (Automatic Rally / Automatic Reaction)

### Định nghĩa

AR là sự kiện giá phục hồi mạnh sau Selling Climax (SC) trong Accumulation, hoặc giảm mạnh sau Buying Climax (BC) trong Distribution. Đây là phản ứng tự nhiên của thị trường khi áp lực mua, bán mất cân bằng sau một sự kiện cao trào.

- **Accumulation AR:** giá tăng mạnh sau SC do lực cầu hấp thụ lượng cung bán tháo và áp lực bán suy giảm.
- **Distribution AR:** giá giảm mạnh sau BC do nguồn cung gia tăng và lực cầu mua đuổi suy yếu.

**Nguyên tắc:** SC, BC thể hiện điểm cao trào của áp lực giao dịch; AR thể hiện phản ứng ngược chiều sau cao trào. Hai sự kiện kết hợp giúp xác định biên độ Trading Range ban đầu, nhưng chưa đủ để kết luận thị trường đã hoàn tất Accumulation hoặc Distribution.

### Điều kiện nhận diện

| Tiêu chí | Accumulation AR | Distribution AR |
|---|---|---|
| Bối cảnh | Sau SC hoặc vùng bán tháo cực độ | Sau BC hoặc vùng mua cao trào |
| Biến động giá | Tăng mạnh, biên độ tăng lớn | Giảm mạnh, biên độ rộng |
| Volume | Thường cao hoặc cải thiện, không bắt buộc đột biến | Thường cao hoặc cải thiện do nguồn cung xuất hiện |
| Cung cầu | Lực cầu đủ mạnh để đẩy giá rời vùng đáy SC | Áp lực bán đủ lớn để đẩy giá rời vùng đỉnh BC |
| Tác động cấu trúc | Đỉnh hồi phục đầu tiên, xác định kháng cự ban đầu | Đáy phản ứng đầu tiên, xác định hỗ trợ ban đầu |

### Vai trò trong Trading Range

| | Accumulation | Distribution |
|---|---|---|
| Sự kiện cao trào | SC xác định hỗ trợ ban đầu | BC xác định kháng cự ban đầu |
| AR | Xác định kháng cự ban đầu | Xác định hỗ trợ ban đầu |
| ST | Kiểm tra lại hỗ trợ SC | Kiểm tra lại kháng cự BC |

### Hai trạng thái

- **AR Candidate:** xuất hiện sau SC, BC; giá phản ứng mạnh theo hướng ngược lại; biên độ lớn hơn bình thường.
- **AR Confirmed:** giá hoàn thành một nhịp phản ứng rõ ràng; tạo được swing high (Accumulation) hoặc swing low (Distribution); xác định được kháng cự, hỗ trợ ban đầu.

Không cần chờ ST mới xác nhận AR. ST là sự kiện kiểm tra tiếp theo, không phải điều kiện của AR.

### Không nên gán AR

- Giá chỉ hồi phục nhẹ sau SC, không có thay đổi đáng kể về biên độ.
- Giá tăng nhưng không có bối cảnh bán tháo hoặc SC trước đó.
- Giá giảm thông thường trong Markup nhưng không có BC trước đó.
- Nhầm một nhịp hồi kỹ thuật với Automatic Rally.

### Quy tắc

```
ACCUMULATION_AR_CANDIDATE:
    Prior SC or Selling Climax context
    + Strong upward price reaction
    + Wide upward spread
    + Meaningful displacement from SC low

ACCUMULATION_AR_CONFIRMED:
    AR_CANDIDATE
    + Completed upward swing
    + Identifiable reaction high

DISTRIBUTION_AR_CANDIDATE:
    Prior BC or Buying Climax context
    + Strong downward price reaction
    + Wide downward spread
    + Meaningful displacement from BC high

DISTRIBUTION_AR_CONFIRMED:
    AR_CANDIDATE
    + Completed downward swing
    + Identifiable reaction low
```

### Lưu ý

1. AR không bắt buộc phải có volume đột biến.
2. AR phải được đánh giá trong bối cảnh SC hoặc BC; không phải mọi nhịp tăng, giảm mạnh đều là AR.
3. AR không đồng nghĩa với xác nhận Accumulation hoặc Distribution.
4. Không cố định AR phải xuất hiện ngay phiên sau SC, BC.
5. Lưu `ar_high`, `ar_low` để làm biên Trading Range ban đầu.

### Cách đo trong hệ thống

Ngưỡng trong `RevisionConfig`, `ARConfig` và `DistributionConfig`. Mã nguồn: `_ar_reactions`, `_ar_events` trong `wyckoff/revision.py`. Phía BC dùng cùng thuật toán trên giá đổi dấu.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Trong 30 phiên sau SC hoặc BC đã xác nhận (định nghĩa mới) |
| Phiên phản ứng | Close đi đúng chiều so với phiên trước, True Range từ 1 ATR, đóng cửa ở nửa thuận chiều của phiên. Volume không tham gia, chỉ ghi lại |
| Rời vùng cao trào | Close cách đáy vùng (đỉnh vùng với BC) tối thiểu 2 ATR, tính từ đáy thấp nhất kể từ SC. Có đáy mới thì phiên phản ứng phải có lại từ đáy đó |
| Ứng viên | Đã có phiên phản ứng và đã rời vùng đủ xa, có thể ở bất kỳ phiên nào trong 30 phiên |
| Xác nhận | Đỉnh pivot (đáy pivot với BC) 3 phiên mỗi bên, từ phiên ứng viên trở đi; biết sau 3 phiên, không sớm hơn SC xác nhận |
| Bác bỏ ứng viên | Close thủng đáy SC quá 1 ATR (vượt đỉnh BC quá 0,5 ATR), hoặc hết 33 phiên chưa tạo swing. Phía SC với `sc_undercut_reclaim` (dashboard): phiên cầu ngay sau lấy lại ngưỡng thì không bác bỏ (mục SC) |
| Bác bỏ sau xác nhận | SC hoặc BC bị bác bỏ |
| Biên ban đầu | `ar_high` và `sc_low`; `ar_low` và `bc_high` trong `details` |

Không đạt ứng viên thì không có sự kiện nào, nên hồi nhẹ không được ghi là AR. SC xác nhận bằng đường "có AR" cũng dùng định nghĩa này. ST được tìm sau AR theo định nghĩa này.

**AR kéo dài** (từ 16/11/2026, khóa `revision.ar_extend`, bật trong `config/v3.yaml`): nhịp phản ứng sau cao trào chưa kết thúc ở đỉnh pivot đầu tiên nếu giá còn lên đỉnh cao hơn trước khi quay về vùng cao trào. Sau khi AR xác nhận, mỗi đỉnh pivot 3 phiên mỗi bên cao hơn `ar_high` hiện tại, nằm trong 30 phiên sau SC, là một lần dời: AR mới đặt ở đỉnh đó (biết sau 3 phiên), `ar_high` và `rally_atr` cập nhật, `extended_from` ghi ngày AR đầu. AR cũ giữ lịch sử xác nhận và kết thúc bằng "dời lên đỉnh nhịp phản ứng ...", hiển thị như sự kiện đã bị bác bỏ. Dừng xét dời khi low về dải ST quanh đáy SC (đáy SC + `st.band_above_atr` ATR) hoặc close thủng đáy SC quá 1 ATR, vì từ đó giá đang kiểm tra lại (ST). ST chỉ được tìm sau AR cuối. Phía BC đối xứng (đáy thấp hơn, dải `distribution.st_band_below_atr`). Ví dụ SSI: SC 20/07/2026 (đáy 17,34), AR đầu 13/08 (20,38), giá chưa về vùng SC và lên 21,75 ngày 27/08, nên AR dời lên 27/08, biết ngày 04/09.

**Ngưỡng dời AR** (từ 16/11/2026, `revision.ar_extend_min_atr` = 0,5 trong `config/v3.yaml`, mặc định 0 = cao hơn là đủ): đỉnh mới chỉ là lần dời khi vượt `ar_high` hiện tại tối thiểu 0,5 ATR (ATR tại đỉnh mới); phía BC đối xứng. Đỉnh chỉ nhích hơn chút ít rồi quay lại range là kiểm tra lại đỉnh AR, không phải nhịp phản ứng mới. Ví dụ VCI: AR 05/08 (22,25) dời lên 11/08 (22,85, vượt 0,67 ATR); 28/08 (23,15) chỉ vượt 0,39 ATR nên AR giữ ở 11/08. SSI vẫn dời 13/08 -> 27/08.

### Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Đây là phân tích trên mẫu cũ, không phải kiểm định. Các cột cuối đo trong 60 phiên sau xác nhận. Dòng AR(d) đo ngày 06/11/2026 khi còn dựa vào BC cũ; số AR(d) theo BC mới ở mục BC.

| Loại | n ứng viên, thật / placebo | Từng xác nhận, thật / placebo (%) | Chiều cao trung vị (ATR) | Vượt `ar_high` / `ar_low`, thật / placebo (%) | Mất đáy SC / đỉnh BC, thật / placebo (%) | Lợi suất, thật / placebo (%) |
|---|---|---|---|---|---|---|
| AR | 1.030 / 1.309 | 92,1 / 94,3 | 3,9 / 4,0 | 72,4 / 72,5 | 39,0 / 53,2 | +5,6 / +2,8 |
| AR(d) | 1.135 / 840 | 89,6 / 89,8 | 4,1 / 4,2 | 66,1 / 70,3 | 51,7 / 58,6 | +6,1 / +3,4 |

- Sau xác nhận, close nằm trong vùng ban đầu khoảng một nửa số phiên (AR 49,7%, placebo 44,6%). Khoảng 70% ca vượt biên AR trong 60 phiên, trên cả dữ liệu thật và placebo, nên biên ban đầu chỉ là mốc tạm, không phải vùng giữ giá.
- Tỷ lệ xác nhận khoảng 90% ở cả hai bên: gần như mọi ứng viên đều tạo swing, nên phần sàng lọc nằm ở bước ứng viên.
- AR thật "mất đáy" ít hơn placebo, nhưng phần lớn thừa hưởng từ việc chọn SC (SC xác nhận: 46,0% / 57,2%). Chưa tách được đóng góp riêng của AR.
- Sau AR(d), lợi suất vẫn dương và cao hơn placebo, nên AR(d) không cho thấy giá giảm tiếp.
- Mức rời vùng 3 ATR cho 798 AR xác nhận, chiều cao 4,6 ATR, trễ 11 phiên, vượt biên 71,6% / 71,9%, lợi suất +5,7% / +3,4%. Kết quả tương tự, nên chọn 2 ATR để không bỏ qua phản ứng sớm.
- So với quy tắc cũ, 55,3% AR của nhật ký đạt định nghĩa này (placebo 40,6%), và 83,3% với AR(d) (placebo 72,4%).

**AR kéo dài (16/11/2026):** `python scripts/event_explore.py --event ar --cache-dir output/h8/cache`, `config/v3.yaml`, so khi bật và khi tắt `ar_extend` (cùng `sow_sc_conflict`). Chỉ tính AR đang hiệu lực (AR cuối). "Phá biên": close vượt `ar_high` (AR(d): dưới `ar_low`) trong 60 phiên sau xác nhận.

| Nhóm | n, thật / placebo | Số phiên từ cao trào tới AR (trung vị) | Phá biên, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| AR khi tắt | 933 / 1.182 | 8 / 10 | 71,9 / 73,3 | +5,6 / +3,9 |
| AR khi bật | 933 / 1.185 | 13 / 14 | 60,5 / 63,3 | +3,3 / +2,3 |
| trong đó đã dời lên đỉnh mới | 365 / 449 | 22 / 23 | 67,0 / 67,7 | +6,5 / +3,6 |
| AR(d) khi tắt | 1.038 / 898 | 6 / 8 | 66,7 / 68,4 | +6,5 / +3,4 |
| AR(d) khi bật | 1.039 / 902 | 11 / 12 | 53,4 / 57,0 | +9,3 / +5,1 |
| trong đó đã dời xuống đáy mới | 427 / 337 | 20 / 22 | 63,3 / 59,3 | +3,7 / +4,5 |

- Khoảng 39% AR và 41% AR(d) dời ít nhất một lần, tỷ lệ gần như nhau trên placebo: việc dời là hệ quả hình học của nhịp phản ứng nhiều đỉnh, không riêng dữ liệu thật.
- Biên AR bị phá ít hơn khoảng 11–13 điểm phần trăm khi bật, nhưng placebo giảm tương tự (10–11 điểm): biên cao hơn thì khó phá hơn, không phải lợi thế thống kê. Thay đổi này để nhãn khớp cách đọc biểu đồ (đỉnh nhịp phản ứng thật), không dựa trên số đo.
- ST từng xác nhận tăng nhẹ (thật 950 -> 994, placebo 1.350 -> 1.416) vì ST được tìm sau AR cuối.

**Ngưỡng dời AR 0,5 ATR (16/11/2026):** `python scripts/event_explore.py --event armargin --cache-dir output/h8/cache`, so v3 lúc đo ("khi tắt") với v3 thêm `ar_extend_min_atr` 0,5 ("khi bật").

| Nhóm | n, thật / placebo | Số phiên từ cao trào tới AR (trung vị) | Phá biên, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| AR khi tắt | 1.178 / 1.380 | 14 / 14 | 61,8 / 63,2 | +3,1 / +2,0 |
| AR khi bật | 1.178 / 1.380 | 13 / 14 | 62,6 / 63,6 | +3,0 / +2,0 |
| AR(d) khi tắt | 1.039 / 902 | 11 / 12 | 53,4 / 57,0 | +9,3 / +5,1 |
| AR(d) khi bật | 1.039 / 902 | 9 / 11 | 55,5 / 58,5 | +9,1 / +5,2 |

- Số đo gần như không đổi (chênh dưới 2 điểm phần trăm, placebo đổi tương tự): ngưỡng là lựa chọn định nghĩa cho đúng cách đọc biểu đồ, không tạo hay mất lợi thế thống kê.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại. Nhật ký, điểm tin cậy, backtest và cách dựng range (`detect_ar`, `sc_ar_anchors`) vẫn theo quy tắc cũ. Vì vậy `ar_high`, `ar_low` được lưu và đưa vào payload, nhưng khung range trên biểu đồ chưa dùng các giá trị này, và có thể khác biên ban đầu (ví dụ SSI: SC 17,34, AR 21,75 sau khi dời; range 12/08 – 16/11/2026 có hỗ trợ 19,20, kháng cự 21,75).

### Giới hạn

- Các ngưỡng 1 ATR, 2 ATR, close_pos 0,5 và thời gian chờ là diễn giải định lượng do Claude đề xuất cho các cụm "biên độ lớn", "rời khỏi vùng đáy đáng kể"; cần được rà soát cùng người dùng.
- AR(d) dựa vào BC theo định nghĩa 10/11/2026 (mục BC).
- Bối cảnh chỉ tính SC, BC đã nhận diện. Trường hợp "vùng bán tháo cực độ" mà không có SC chưa được xét.

---

## SC (Selling Climax)

### Định nghĩa

SC là sự kiện xuất hiện ở cuối một xu hướng giảm (Markdown), khi áp lực bán đạt mức cực đoan, khiến giá giảm mạnh nhưng gặp lực cầu hấp thụ lớn, tạo tiền đề cho quá trình hình thành vùng tích lũy (Accumulation).

### Yếu tố nhận diện

SC được đánh giá đồng thời 5 yếu tố:

1. Xuất hiện sau một giai đoạn Markdown hoặc xu hướng giảm kéo dài.
2. Biên độ giảm lớn bất thường so với các phiên trước (Wide Spread Down).
3. Khối lượng giao dịch tăng đột biến, thể hiện hoạt động bán tháo mạnh.
4. Giá có thể tạo bóng nến dưới dài, đóng cửa cách xa mức thấp nhất phiên, cho thấy lực cầu hấp thụ cung.
5. Sau SC, giá không tiếp tục giảm dễ dàng; áp lực bán bắt đầu suy yếu.

### Hai thời điểm

```
SC Candidate:
    Prior Markdown
    + Abnormally Wide Spread Down
    + Climactic Volume
    + Evidence of Absorption

SC Confirmed:
    SC Candidate
    + Subsequent Selling Pressure Weakens
    + Price Stabilization or Automatic Rally
```

- **SC Candidate:** phiên giảm mạnh, volume đột biến, xuất hiện dấu hiệu hấp thụ cung. Đây mới là ứng viên SC.
- **SC Confirmed:** các phiên tiếp theo cho thấy giá không thể tiếp tục giảm đáng kể. Giá có thể giảm thêm một ít trong vài phiên, nhưng sau đó hồi lại, xuất hiện phản ứng tăng mạnh hoặc hình thành Automatic Rally (AR).

**Lưu ý:** SC không bắt buộc phải có bóng nến dưới dài hoặc đóng cửa ở nửa trên cây nến. SC có thể đóng cửa gần Low nếu lực bán vẫn mạnh, nhưng khi đó cần chờ phản ứng của các phiên tiếp theo để xác nhận.

### Không nên gán SC

- Giá giảm mạnh nhưng volume thấp hoặc bình thường.
- Giá giảm mạnh, volume cao nhưng đóng cửa gần Low và tiếp tục giảm mạnh ở các phiên sau.
- Chỉ có một phiên giảm mạnh nhưng không có bối cảnh Markdown trước đó.
- Giá giảm mạnh do tin tức hoặc sự kiện bất thường nhưng chưa có bằng chứng hấp thụ cung.

### Nguyên tắc

Không dùng điều kiện cứng để tự động kết luận SC. Một phiên đạt các ngưỡng mới chỉ là ứng viên; kết luận phụ thuộc vào phản ứng của giá ở các phiên sau.

### Cách đo trong hệ thống

Ngưỡng ứng viên dùng `SellingClimaxConfig`, ngưỡng xác nhận dùng `RevisionConfig`. Mã nguồn: `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh giảm | Close thấp hơn close cao nhất 60 phiên từ 15%, low là thấp nhất 60 phiên, close dưới SMA50, và đang ở Markdown theo nhật ký hoặc SMA50 giảm so với 20 phiên trước |
| Biên độ giảm lớn | True Range > 1,5 ATR và close thấp hơn phiên trước. Dạng riêng cho Việt Nam: từ 3 phiên giảm sàn trong 10 phiên trước, rồi phiên rút chân có close_pos >= 0,5, vì biên độ bị sàn chặn |
| Volume đột biến | Volume > 2 lần TB20 |
| Hấp thụ cung | close_pos >= 0,5 hoặc bóng dưới >= 1/3 biên độ phiên. **Không bắt buộc**: không có thì ghi "chờ phản ứng" |
| Xác nhận, một trong ba | Close >= đáy vùng + 2 ATR trong 10 phiên; hoặc có AR đã xác nhận; hoặc giá ổn định: tối thiểu 5 phiên trong 10 phiên đầu, không close dưới đáy ứng viên, volume trung bình <= 0,5 lần volume ứng viên. Riêng ổn định chỉ áp dụng khi có hấp thụ ngay trong phiên |
| Được phép giảm thêm | Close không thấp hơn đáy ứng viên quá 1 ATR. Dashboard từ 16/11/2026 (`sc_undercut_reclaim`): close thủng ngưỡng chờ phiên sau; phiên sau là phiên cầu (volume từ 1,5 lần TB20, close ở nửa trên, close > open) lấy lại ngưỡng thì không bác bỏ, đáy vùng dời xuống low phiên thủng; không thì bác bỏ tại phiên sau. Áp dụng cả trước và sau xác nhận, và cho AR phía SC |
| Bác bỏ | Trước xác nhận: close thủng ngưỡng trên, hoặc hết 30 phiên không có phản ứng. Sau xác nhận: close thủng ngưỡng trên trước khi giá hồi được đáy vùng + 3 ATR, trong 30 phiên |

Ứng viên xuất hiện trong 10 phiên sau một ứng viên khác mà chưa thủng ngưỡng thì được gộp vào ứng viên trước.

PS, AR, ST của một SC bị bác bỏ cũng bị bác bỏ theo. Trên biểu đồ hồi cứu, pha A bắt đầu từ phiên SC đã xác nhận còn hiệu lực; đoạn A mở bởi SC không còn hiệu lực thì được bỏ.

**SC nhiều phiên (16/11/2026, chỉ dashboard, `revision.sc_multi_bars` = 3 trong `config/v3.yaml`, mặc định 0 = tắt):** cao trào bán có thể trải trên vài phiên mà không phiên nào đủ biên độ 1,5 ATR. ATR cũng phình ra trong chính nhịp bán tháo nên từng phiên trông hẹp đi. Dạng này chỉ xét khi phiên không đạt hai dạng trên, bối cảnh giảm giữ nguyên:

| Yếu tố | Cách đo |
|---|---|
| Chuỗi | 2 hoặc 3 phiên close giảm liên tiếp, kết thúc ở phiên đang xét |
| Volume | Phiên cuối có volume lớn nhất chuỗi (dashboard từ 16/11/2026, `sc_multi_raw_volume`: so volume thật, vì TB20 tăng dần trong chính chuỗi bán; mặc định so tỷ lệ TB20) và > 2 lần TB20; SC đặt tại phiên này. Dashboard từ 16/11/2026 (`sc_multi_last_vol_ratio` 1,5, `sc_multi_total_vol_ratio` 3,0; mặc định 0 = như trên): phiên cuối từ 1,5 lần TB20 và tổng volume tương đối cả chuỗi từ 3 lần |
| Biên độ gộp | Từ max(close trước chuỗi, high cao nhất chuỗi) tới low thấp nhất chuỗi, >= 2,5 ATR tính tại phiên đầu chuỗi. Chuỗi ngắn nhất đạt ngưỡng được chọn |

`form` ghi `multi_bar`, kèm `multi_bar_start` (phiên đầu chuỗi), `multi_bar_atr` (biên độ gộp) và `multi_bar_vol` (tổng volume tương đối của chuỗi). Xác nhận, bác bỏ, gộp như SC một phiên. Ví dụ VIX: 20–22/07/2026 giảm 13,10 -> 11,52, các phiên có True Range 1,48 / 1,35 / 1,32 ATR, phiên 22/07 volume 2,38 lần TB20. Trước đây không có SC nên không có AR, ST. Nay có SC 22/07 (biên độ gộp 2,80 ATR), xác nhận 30/07; AR dời từ 05/08 lên 11/08 rồi 27/08 (14,65, trùng kháng cự range); ST 09/10 bị bác bỏ vì trùng phiên Spring 09/10 (mục ST).

Volume nới cho dạng nhiều phiên: cao trào bán trải trên vài phiên thì volume cũng trải ra, không phiên nào vượt 2 lần TB20. Ví dụ GEX: 20–22/07/2026 giảm 25,00 -> 20,75 (biên độ gộp 3,47 ATR), volume 1,21 / 0,86 / 1,92 lần TB20, tổng 3,99. Trước đây không có SC vì phiên 22/07 dưới 2 lần; nay có SC 22/07, xác nhận 31/07 bằng phản ứng tăng mạnh, AR dời tới 28/08 (27,20, trùng kháng cự range).

### Số đo khám phá

Cache H8, 311 mã, từ 2018, `config/v3.yaml`. Đây là phân tích trên mẫu cũ, không phải kiểm định. "Mất đáy" là close dưới đáy SC trong 60 phiên sau xác nhận.

| Nhóm | n, thật / placebo | Mất đáy, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|
| SC theo quy tắc cũ | 1.410 / 1.532 | 59,6 / 67,7 | +6,8 / +2,9 |
| SC xác nhận theo định nghĩa này | 1.104 / 1.377 | 46,0 / 57,2 | +6,0 / +2,9 |
| Xác nhận bằng phản ứng tăng mạnh | 874 / 1.054 | 41,8 / 54,7 | +7,0 / +3,2 |
| Xác nhận bằng AR | 81 / 154 | 46,8 / 57,3 | +2,4 / −0,4 |
| Xác nhận bằng giá ổn định | 149 / 169 | 70,9 / 72,7 | +2,0 / +4,4 |

Khoảng 55% ứng viên được xác nhận, trên cả dữ liệu thật và placebo. 60,5% SC xác nhận trùng phiên với SC cũ; 39,5% còn lại là SC cũ không nhận ra. Đường xác nhận bằng giá ổn định yếu nhất và không vượt placebo về lợi suất.

**SC nhiều phiên (16/11/2026):** `python scripts/event_explore.py --event scmulti --cache-dir output/h8/cache`, `config/v3.yaml` (gồm các khóa revision khác của ngày này), so khi bật và khi tắt `sc_multi_bars`. Mọi ứng viên SC từ 2018 (bỏ ca gộp); hai cột cuối chỉ tính SC đã xác nhận.

| Dạng SC | n ứng viên, thật / placebo | Từng xác nhận, thật / placebo (%) | Close dưới đáy SC, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| Một phiên (biên độ rộng) | 1.648 / 2.206 | 55,9 / 58,7 | 48,6 / 55,9 | +4,6 / +3,8 |
| Chuỗi khóa sàn | 187 / 26 | 81,8 / 88,5 | 34,0 / 54,5 | +14,4 / +11,9 |
| Nhiều phiên (mới) | 268 / 316 | 55,2 / 57,3 | 44,1 / 57,1 | +7,1 / +2,3 |

Đo lại sau khi nới volume (cùng lệnh, cùng ngày):

| Dạng SC | n ứng viên, thật / placebo | Từng xác nhận, thật / placebo (%) | Close dưới đáy SC, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| Nhiều phiên, phiên cuối > 2 lần TB20 | 263 / 277 | 55,1 / 59,6 | 43,0 / 58,5 | +7,3 / +1,7 |
| Nhiều phiên, phiên cuối 1,5–2 lần, tổng chuỗi từ 3 lần (nới) | 165 / 55 | 48,5 / 43,6 | 38,5 / 47,8 | +9,9 / +8,1 |

- Dạng nhiều phiên thêm 268 ứng viên (16,3% so với SC một phiên), tỷ lệ xác nhận như SC một phiên. Sau xác nhận, giá ít thủng đáy hơn placebo (44,1% so với 57,1%) và lợi suất cao hơn (+7,1% so với +2,3%); chênh lệch so với placebo lớn hơn của SC một phiên. Mẫu khoảng 150 SC đã xác nhận, là số đo khám phá, chưa phải kiểm định.
- Kéo theo: AR từng xác nhận 1.453 -> 1.650 (kể cả AR đã dời), ST 492 -> 565; placebo 1.781 -> 2.016 và 828 -> 926. Số range nhãn Accumulation từng Confirmed không đổi (1.400), vì nhãn không cần SC.
- Nới volume thêm 165 ứng viên trên dữ liệu thật, gấp 3 placebo (55): chuỗi giảm có volume tăng dần ít khi xuất hiện ngẫu nhiên. SC đã xác nhận thủng đáy ít hơn placebo (38,5% so với 47,8%) và ít hơn SC một phiên (48,7%); lợi suất cao hơn placebo nhưng chênh lệch nhỏ (+9,9% so với +8,1%). Mẫu placebo nhỏ (khoảng 25 SC đã xác nhận) nên số đo thô. Điều kiện tổng chuỗi cũng bỏ 5 SC nhiều phiên có phiên cuối > 2 lần (268 -> 263). AR 1.650 -> 1.773, ST 565 -> 600; placebo 2.016 -> 2.026 và 926 -> 930.
- Biến thể không chấp nhận (`sc_multi_wide_low_vol`, để tắt): xét dạng nhiều phiên cả khi phiên cuối đủ biên độ SC một phiên nhưng volume 1,5–2 lần, ví dụ VCI 16/07/2026 (chuỗi 15–16/07, tổng volume 3,24 lần, biên độ gộp 3,54 ATR; ứng viên này bị bác bỏ ngày 20/07 vì close thủng đáy quá 1 ATR). Đo cùng lệnh: nhóm nới tăng 165 -> 416 ca thật, 55 -> 113 placebo; SC đã xác nhận thủng đáy 47,0% / 51,9%, lợi suất 60 phiên +5,4% / +7,5%, tức phần thêm vào kém placebo về lợi suất.
- So volume thật và phiên cầu phủ định cú thủng (16/11/2026): `python scripts/event_explore.py --event scvol --cache-dir output/h8/cache`, so từng biến thể với v3 lúc đo. "Mới" là SC đã xác nhận mà v3 không có hoặc chưa xác nhận.

| Biến thể | SC đã xác nhận, thật / placebo | Close dưới đáy SC (%) | Lợi suất 60 phiên (%) | SC mới | Close dưới đáy, mới (%) | Lợi suất, mới (%) |
|---|---|---|---|---|---|---|
| v3 lúc đo | 1.297 / 1.507 | 45,7 / 56,1 | +6,4 / +3,7 | – | – | – |
| So volume thật (bật) | 1.311 / 1.515 | 45,4 / 56,1 | +6,5 / +3,7 | 19 / 11 | 21,1 / 54,5 | +13,2 / +6,8 |
| So volume thật, xét cả phiên đủ biên độ (tắt) | 1.443 / 1.544 | 46,2 / 56,1 | +6,2 / +3,8 | 157 / 41 | 49,7 / 55,0 | +4,1 / +7,0 |
| Phiên cầu phủ định cú thủng (bật) | 1.339 / 1.539 | 45,5 / 56,2 | +6,6 / +3,8 | 42 / 32 | 40,5 / 62,5 | +12,7 / +5,1 |
| Cả ba | 1.495 / 1.576 | 45,9 / 56,2 | +6,3 / +3,8 | 209 / 73 | 46,8 / 58,3 | +5,6 / +6,1 |

  So volume thật và phiên cầu phủ định đều thêm ít SC nhưng vượt placebo rõ (mẫu nhỏ: 19 và 42 ca thật); xét cả phiên đủ biên độ lại kém placebo về lợi suất như lần đo trước nên vẫn tắt. AR thật 1.773 -> 1.796 (so volume thật), 1.846 (phủ định); ST 600 -> 605, 623. Ví dụ VCI 16–20/07/2026: volume thật 20/07 (14,31 triệu) lớn hơn 16/07 (14,09 triệu) nhưng tỷ lệ TB20 nhỏ hơn (1,88 so với 1,97); 27/07 close 18,45 thủng đáy 19,80 quá 1 ATR, 28/07 phiên cầu (1,86 lần, close ở đỉnh) lấy lại. Chỉ khi bật cả ba khóa mới có SC 20/07 (xác nhận 29/07, AR 28/08 tại 23,15, ST 06/10); với hai khóa bật, VCI vẫn không có SC vì 20/07 tự đủ biên độ một phiên mà thiếu volume.
- **SC một phiên volume thấp** (16/11/2026, `revision.sc_low_vol_min_ratio` = 1,5 trong `config/v3.yaml`, mặc định 0 = tắt): phiên giảm đủ biên độ SC một phiên, volume từ 1,5 đến 2 lần TB20, là SC dạng `wide_low_vol`. Bù cho volume thấp, chỉ xác nhận bằng phản ứng tăng mạnh (close cách đáy vùng từ 2 ATR trong 10 phiên), không qua AR hay giá ổn định. Ví dụ VCI 20/07/2026 (1,75 ATR, 1,88 lần): xác nhận 29/07 (close 20,80), AR 11/08, ST 06/10. Đo `python scripts/event_explore.py --event sclowvol --cache-dir output/h8/cache` (so với v3 lúc đo, đã có hai khóa trên): thêm 415 SC đã xác nhận trên dữ liệu thật, 298 placebo; thủng đáy 44,9% / 52,6%, lợi suất 60 phiên +4,9% / +4,5%. Ít thủng đáy hơn placebo, lợi suất ngang placebo: lợi thế yếu hơn SC volume lớn (toàn bộ SC đã xác nhận thủng đáy 45,1% / 55,9%, lợi suất +6,3% / +3,8%), nhưng không kém placebo như biến thể đi qua dạng nhiều phiên. AR thật 1.869 -> 2.422, ST 628 -> 816.
- **SC rũ bỏ trong range** (19/11/2026, `revision.sc_in_range_spring` bật trong `config/v3.yaml`, mặc định tắt): SC đã xác nhận có đáy dưới hỗ trợ của range đang hoạt động tại phiên SC (range đã xác nhận, chưa xác nhận thoát), và close lấy lại hỗ trợ trong 15 phiên tính từ phiên SC (`revision.spring_max_bars`) trước khi range xác nhận thoát, thì cú giảm là rũ bỏ của range đó (Spring), không phải cao trào mở cấu trúc mới. SC bị bác bỏ tại phiên lấy lại (hoặc phiên xác nhận SC nếu muộn hơn), AR và ST của nó bị bác bỏ theo; `details.in_range_id` ghi range, và Spring của range này không còn thất bại vì "đã có SC mới". Range thoát trước khi lấy lại thì SC giữ nguyên. Ví dụ GEE (cùng `ranges.deep_exit_negation`, docs/stage-definitions.md#biên-trading-range): TR 27/07/2026, support 63,00; SC 14/09 (đáy 56,55) xác nhận 16/09, bị bác bỏ 17/09 khi close 65,00 lấy lại support; Spring 15/09 xác nhận 17/09, Test 21/09 xác nhận 22/09. Đo `python scripts/event_explore.py --event scinrange --cache-dir output/h8/cache --workers 8` (19/11/2026, 311 mã), so với v3 khi tắt khóa này; "close dưới đáy" trong 60 phiên sau xác nhận:

  | Nhóm | n, thật / placebo | Close dưới đáy sự kiện (%) | Lợi suất 60 phiên từ xác nhận (%) |
  |---|---|---|---|
  | SC bị bác bỏ khi bật (rũ bỏ trong range) | 141 / 199 | 39,1 / 51,0 | +6,5 / +3,8 |
  | SC giữ nguyên | 1.618 / 1.617 | 45,5 / 56,5 | +6,4 / +3,8 |
  | Spring mới khi bật | 67 / 128 | 48,4 / 44,1 | +7,6 / +5,3 |
  | Spring khi tắt (tham chiếu) | 4.985 / 5.673 | 55,3 / 58,6 | +2,2 / +3,4 |

  Khoảng 8% SC đã xác nhận được đọc lại thành rũ bỏ trong range; nhóm này hành xử như các SC khác (ít thủng đáy hơn placebo, lợi suất cao hơn placebo). Spring mới có lợi suất cao hơn placebo (+7,6% so với +5,3%) và cao hơn Spring cũ, nhưng thủng đáy nhiều hơn placebo (48,4% so với 44,1%); mẫu 67 ca thật, là số đo khám phá, chưa phải kiểm định.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại. Nhật ký tại từng thời điểm, điểm tin cậy và backtest vẫn dùng quy tắc SC cũ (`detect_selling_climax`), nên điểm tin cậy "Có SC" có thể khác với nhãn trên biểu đồ.

### Giới hạn

- Hệ thống không có dữ liệu tin tức, nên chỉ nhận ra trường hợp tin tức gián tiếp qua việc thiếu phản ứng của giá.
- Các ngưỡng xác nhận (1 ATR, 2 ATR, 10 phiên, 0,5 lần volume) là diễn giải định lượng do Claude đề xuất cho các cụm "giảm thêm một ít", "phản ứng tăng mạnh", "ổn định"; cần được rà soát cùng người dùng.

---

## BC (Buying Climax)

### Định nghĩa

BC là sự kiện xuất hiện ở cuối một xu hướng tăng (Markup), khi lực mua đạt mức cực đoan, khiến giá tăng mạnh nhưng gặp nguồn cung lớn, tạo tiền đề cho quá trình hình thành vùng phân phối (Distribution). BC đối xứng với SC.

### Yếu tố nhận diện

BC được đánh giá đồng thời 5 yếu tố:

1. Xuất hiện sau một giai đoạn Markup hoặc xu hướng tăng kéo dài.
2. Biên độ tăng lớn bất thường so với các phiên trước (Wide Spread Up).
3. Khối lượng giao dịch tăng đột biến, thể hiện hoạt động mua đuổi mạnh.
4. Giá có thể tạo bóng nến trên dài, đóng cửa cách xa mức cao nhất phiên, cho thấy cung hấp thụ cầu.
5. Sau BC, giá không tiếp tục tăng dễ dàng; lực mua bắt đầu suy yếu.

### Hai thời điểm

```
BC Candidate:
    Prior Markup
    + Abnormally Wide Spread Up
    + Climactic Volume
    + Evidence of Supply

BC Confirmed:
    BC Candidate
    + Subsequent Buying Pressure Weakens
    + Price Stalls or Automatic Reaction
```

- **BC Candidate:** phiên tăng mạnh, volume đột biến, có thể có dấu hiệu cung. Đây mới là ứng viên BC.
- **BC Confirmed:** các phiên tiếp theo cho thấy giá không thể tiếp tục tăng đáng kể. Giá có thể tăng thêm một ít trong vài phiên, nhưng sau đó giảm lại, xuất hiện phản ứng giảm mạnh hoặc hình thành Automatic Reaction (AR).

**Lưu ý:** BC không bắt buộc phải có bóng nến trên dài hoặc đóng cửa ở nửa dưới cây nến. BC có thể đóng cửa gần High nếu lực mua vẫn mạnh, nhưng khi đó cần chờ phản ứng của các phiên tiếp theo để xác nhận.

### Không nên gán BC

- Giá tăng mạnh nhưng volume thấp hoặc bình thường.
- Giá tăng mạnh, volume cao, đóng cửa gần High và tiếp tục tăng mạnh ở các phiên sau.
- Chỉ có một phiên tăng mạnh nhưng không có bối cảnh Markup trước đó.
- Phiên khóa trần: chưa có người bán ra, nên chưa thấy cung.

### Nguyên tắc

Không dùng điều kiện cứng để tự động kết luận BC. Một phiên đạt các ngưỡng mới chỉ là ứng viên; kết luận phụ thuộc vào phản ứng của giá ở các phiên sau. BC xác nhận không đồng nghĩa Distribution đã xác nhận hay giá sẽ giảm.

### Cách đo trong hệ thống

Ngưỡng ứng viên dùng `DistributionConfig` (các trường `bc_*`), ngưỡng xác nhận dùng `RevisionConfig`. Mã nguồn: `_buying_climaxes` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh tăng | Close cao hơn close thấp nhất 60 phiên từ 30%, high là cao nhất 60 phiên, close trên SMA50, và đang ở Markup theo nhật ký hoặc SMA50 tăng so với 20 phiên trước |
| Biên độ tăng lớn | True Range > 1,5 ATR, close cao hơn phiên trước, không phải phiên khóa trần. Dạng riêng cho Việt Nam: từ 3 phiên tăng trần trong 10 phiên trước, rồi phiên có close_pos <= 0,5, vì biên độ bị trần chặn |
| Volume đột biến | Volume > 2 lần TB20 |
| Dấu hiệu cung | close_pos <= 0,5 hoặc bóng trên >= 1/3 biên độ phiên. **Không bắt buộc**: không có thì ghi "chờ phản ứng" |
| Xác nhận, một trong ba | Close <= đỉnh vùng − 2 ATR trong 10 phiên; hoặc có AR(d) đã xác nhận; hoặc giá ngừng tăng: tối thiểu 5 phiên trong 10 phiên đầu, không close trên đỉnh ứng viên, volume trung bình <= 0,5 lần volume ứng viên. Riêng ngừng tăng chỉ áp dụng khi có dấu hiệu cung ngay trong phiên |
| Được phép tăng thêm | Close không cao hơn đỉnh ứng viên quá 0,5 ATR |
| Bác bỏ | Trước xác nhận: close vượt ngưỡng trên, hoặc hết 30 phiên không có phản ứng. Sau xác nhận: close vượt ngưỡng trên trước khi giá giảm được tới đỉnh vùng − 3 ATR, trong 30 phiên |

Ứng viên xuất hiện trong 10 phiên sau một ứng viên khác mà chưa vượt ngưỡng thì được gộp vào ứng viên trước. Đỉnh vùng (`highest_high`) là high cao nhất từ phiên ứng viên đến phiên xác nhận.

AR(d), ST(d) của một BC bị bác bỏ cũng bị bác bỏ theo. Trên biểu đồ hồi cứu, pha A của Distribution bắt đầu từ phiên BC đã xác nhận còn hiệu lực. BC của nhật ký không đạt định nghĩa này được đánh dấu bác bỏ trong lớp đánh giá lại.

### Số đo khám phá

Chạy ngày 10/11/2026: `python scripts/event_explore.py --event bc --cache-dir output/h8/cache`. Cache H8, 311 mã, từ 2018, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Đây là phân tích trên mẫu cũ, không phải kiểm định. Các cột cuối đo trong 60 phiên sau xác nhận. "Về sau bị bác bỏ" là tỷ lệ cuối cùng bị bác bỏ trong số đã xác nhận.

| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close vượt đỉnh BC, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| BC theo quy tắc cũ | 1.656 / 1.379 | Không áp dụng | 70,0 / 75,7 | +7,2 / +2,4 |
| BC xác nhận theo định nghĩa này | 1.253 / 1.090 | 21,5 / 25,3 | 59,7 / 66,5 | +7,0 / +3,2 |
| Xác nhận bằng phản ứng giảm mạnh | 1.105 / 874 | 18,6 / 19,0 | 58,2 / 63,4 | +6,9 / +3,1 |
| Xác nhận bằng AR(d) | 40 / 43 | 27,5 / 23,3 | 47,5 / 65,9 | +5,6 / +0,9 |
| Xác nhận bằng giá ngừng tăng | 108 / 173 | 48,1 / 57,8 | 80,2 / 82,5 | +8,3 / +4,5 |
| Có dấu hiệu cung cùng phiên | 691 / 546 | 23,7 / 32,1 | 62,2 / 73,1 | +7,8 / +4,8 |
| Không có dấu hiệu cung cùng phiên | 562 / 544 | 18,7 / 18,6 | 56,7 / 59,9 | +5,9 / +1,7 |

- **BC xác nhận không cho thấy giá giảm sau đó:** lợi suất 60 phiên vẫn dương (+7,0%) và cao hơn placebo (+3,2%); khoảng 60% ca có close vượt đỉnh BC trong 60 phiên. BC chỉ nên đọc là mô tả một phiên cao trào, không phải dấu hiệu đỉnh.
- So với quy tắc cũ, số BC giảm từ 1.656 xuống 1.253 và tỷ lệ vượt đỉnh giảm từ 70,0% xuống 59,7%, nhưng placebo cũng giảm tương ứng (75,7% xuống 66,5%). Khoảng cách với placebo gần như không đổi.
- 2.367 ứng viên trên dữ liệu thật (placebo 2.157), không tính 67 ca gộp (placebo 35); 52,9% được xác nhận (placebo 50,5%). Tỷ lệ xác nhận gần bằng placebo, nên bước xác nhận chưa phân biệt được dữ liệu thật với dữ liệu xáo trộn.
- Lý do không xác nhận gần như duy nhất: close vượt đỉnh ứng viên quá 0,5 ATR (1.105 ca, placebo 1.061).
- Đường "giá ngừng tăng" yếu nhất: 80,2% vượt đỉnh và 48,1% về sau bị bác bỏ.
- Dấu hiệu cung cùng phiên không làm kết quả tốt hơn, đúng với việc không đặt nó làm điều kiện bắt buộc.
- Dạng chuỗi tăng trần có 226 ca trên dữ liệu thật, placebo chỉ 38, vì xáo trộn ngày phá các chuỗi tăng trần liên tiếp.
- 52,2% BC cũ trùng phiên với BC mới đã xác nhận (placebo 44,8%).
- AR(d) theo BC mới: 1.188 ứng viên, 88,4% từng xác nhận (placebo 991, 90,9%). ST(d) theo BC mới: 911 ứng viên, 52,8% từng xác nhận (placebo 1.093, 51,4%).

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại: biểu đồ, danh sách sự kiện, AR(d), ST(d), bằng chứng của nhãn Distribution và mốc pha A phân phối. Nhật ký phân phối (`detect_buying_climax`, `detect_ar_d`, `detect_st_d`) và pha theo sơ đồ phân phối của nhật ký vẫn dùng quy tắc BC cũ. Điểm tin cậy và backtest không dùng BC.

### Giới hạn

- Phần mô tả ở trên là bản đối xứng của SC do Claude soạn, người dùng duyệt ngày 10/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Các ngưỡng xác nhận (0,5 ATR, 2 ATR, 10 phiên, 0,5 lần volume) là diễn giải định lượng do Claude đề xuất, đối xứng với SC; riêng mức tăng thêm 0,5 ATR (SC là 1 ATR) giữ theo `bc_fail_atr` của quy tắc cũ. Cần được rà soát cùng người dùng.
- Số đo trên không ủng hộ việc dùng BC làm tín hiệu: sau BC xác nhận, giá thật tăng nhiều hơn placebo.
- Bối cảnh chỉ nhận ra xu hướng tăng qua mức tăng 60 phiên và SMA50; PSY chưa được định nghĩa.

---

## SOS (Sign of Strength)

### Định nghĩa

SOS là sự kiện giá tăng với biên độ rộng và khối lượng cao, vượt qua một mức kháng cự có ý nghĩa cấu trúc, cho thấy lực cầu đang kiểm soát thị trường. SOS thường xuất hiện ở cuối Accumulation hoặc Re-accumulation, khi giá vượt kháng cự của Trading Range (còn gọi là Jump Across the Creek).

**Nguyên tắc cốt lõi:** một phiên tăng mạnh vượt kháng cự mới chỉ là ứng viên. SOS được xác nhận bằng việc giá giữ được vùng vừa vượt ở các phiên sau, không phải bằng độ mạnh của riêng phiên breakout.

### Ba phạm vi

| Phạm vi | Mô tả |
|---|---|
| Breakout | Vượt kháng cự của Trading Range đang hoạt động |
| Reclaim | Range đã thoát xuống, sau đó giá lấy lại kháng cự cũ: nhịp thoát xuống là cú rũ kéo dài |
| Nội bộ | Còn trong range: vượt đỉnh swing gần nhất nhưng chưa tới kháng cự của range |

### Điều kiện nhận diện

- **Bối cảnh:** có Trading Range đã xác nhận, hoặc range vừa thoát xuống.
- **Hành động giá:** nến tăng, biên độ rộng, đóng cửa gần mức cao nhất phiên và vượt mức kháng cự.
- **Volume:** cao hơn rõ so với trung bình 20 phiên.
- **Follow-through:** các phiên sau không quay lại dưới mức vừa vượt.

### Hai thời điểm

```
SOS_CANDIDATE:
    Trading Range context
    + Wide spread up bar
    + High relative volume
    + Close near the high, above the level

SOS_CONFIRMED:
    SOS_CANDIDATE
    + Follow-through: price holds above the level
```

### Không nên gán SOS

- Giá vượt kháng cự với volume thấp hoặc biên độ hẹp.
- Giá vượt kháng cự rồi đóng cửa quay lại dưới kháng cự trong vài phiên.
- Một phiên tăng trần tự nó không phải SOS: vẫn cần đủ volume và follow-through.
- Không có Trading Range đủ rõ để xác định mức kháng cự.

### Lưu ý

SOS xác nhận không đồng nghĩa Accumulation đã xác nhận hay Markup đã bắt đầu. Sau SOS, giá lùi về kiểm tra kháng cự cũ là bình thường (backup, LPS); chỉ khi giá quay sâu vào range thì breakout mới được xem là thất bại. Các phiên mạnh liên tiếp trong cùng một nhịp breakout là một SOS, không phải nhiều SOS.

### Cách đo trong hệ thống

Ngưỡng nến và follow-through trong `SOSConfig`, ngưỡng gộp và theo dõi trong `RevisionConfig`, mức bác bỏ theo `phase.d_invalid_mode`. Mã nguồn: `_signs_of_strength` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Breakout, nội bộ: từ phiên sau khi range xác nhận đến phiên range kết thúc. Reclaim: range đã thoát xuống, trong 30 phiên, trước khi có range mới |
| Nến ứng viên | Nến tăng, biên độ > 1,2 ATR, volume > 1,5 lần TB20, close_pos >= 0,7 |
| Mức đã vượt | Breakout, reclaim: close > resistance + 0,2 ATR. Nội bộ: close trên đỉnh swing gần nhất đã biết và chưa quá resistance |
| Xác nhận | Trong 3 phiên: close vượt high của phiên ứng viên, hoặc đủ 3 phiên không có close dưới mức đã vượt |
| Bác bỏ ứng viên | Trong 3 phiên có close dưới mức đã vượt |
| Bác bỏ sau xác nhận | Trong 60 phiên: close dưới giữa range (breakout, reclaim); close dưới support của range (nội bộ) |
| Gộp | Phiên đạt ngưỡng trong 10 phiên sau một SOS cùng nhóm của range, khi SOS đó chưa bị bác bỏ, thì gộp vào SOS đó. Breakout và reclaim là một nhóm, nội bộ là một nhóm. Mỗi range tối đa một SOS reclaim đã xác nhận còn hiệu lực |
| Phiên khóa trần | Không có ngoại lệ; chỉ ghi `ceiling_locked` trong `details` |

SOS của nhật ký (`detect_sos`, xác nhận ngay trong phiên) trùng phiên với SOS mới thì lấy trạng thái của SOS mới; không trùng, hoặc trùng với phiên đã gộp, thì bị bác bỏ trong lớp đánh giá lại và không vẽ trên biểu đồ.

### Số đo khám phá

Chạy ngày 10/11/2026: `python scripts/event_explore.py --event sos --cache-dir output/h8/cache`. Cache H8, 311 mã, từ 2018, `config/v3.yaml`, placebo xáo trộn từng ngày (seed 1). Đây là phân tích trên mẫu cũ, không phải kiểm định. Các cột cuối đo trong 60 phiên sau xác nhận. "Về sau bị bác bỏ" là tỷ lệ cuối cùng bị bác bỏ trong số đã xác nhận.

| Nhóm | n, thật / placebo | Về sau bị bác bỏ, thật / placebo (%) | Close quay lại dưới mức đã vượt, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|---|
| SOS theo quy tắc cũ | 4.782 / 2.792 | Không áp dụng | 68,7 / 73,5 | +5,6 / +3,4 |
| SOS breakout theo định nghĩa này | 2.856 / 1.829 | 43,1 / 43,6 | 65,2 / 69,7 | +5,2 / +3,0 |
| SOS reclaim theo định nghĩa này | 226 / 233 | 50,0 / 43,8 | 64,3 / 68,0 | +3,0 / +4,7 |
| SOS nội bộ | 1.939 / 1.204 | 36,8 / 38,9 | 68,9 / 70,7 | +4,0 / +3,7 |
| Breakout, phiên khóa trần | 1.196 / 759 | 45,2 / 43,1 | 63,6 / 67,6 | +4,2 / +2,8 |
| Breakout, không khóa trần | 1.660 / 1.070 | 41,6 / 43,9 | 66,3 / 71,1 | +6,0 / +3,1 |

- **Follow-through không phân biệt được dữ liệu thật với placebo:** 79,0% ứng viên breakout được xác nhận (placebo 79,1%), và 43,1% SOS breakout đã xác nhận về sau bị bác bỏ (placebo 43,6%).
- Sau SOS breakout, khoảng 65% ca có close quay lại dưới resistance trong 60 phiên (placebo 69,7%). Lợi suất 60 phiên +5,2% so với placebo +3,0%; khoảng cách này gần bằng của quy tắc cũ (+5,6% so với +3,4%), nên định nghĩa mới không tạo thêm lợi thế.
- Dữ liệu thật có nhiều SOS breakout hơn placebo khoảng 1,6 lần (2.856 so với 1.829), và gộp nhiều hơn hẳn (902 phiên gộp so với 222): các phiên mạnh trên dữ liệu thật đi thành cụm.
- **SOS reclaim không vượt placebo:** lợi suất +3,0% so với +4,7%, tỷ lệ về sau bị bác bỏ 50,0% so với 43,8%.
- **SOS nội bộ gần như không khác placebo:** lợi suất +4,0% so với +3,7%.
- Phiên breakout khóa trần có lợi suất thấp hơn phiên không khóa trần (+4,2% so với +6,0%), tỷ lệ bị bác bỏ tương đương.
- Ứng viên, không tính phiên gộp: breakout 3.617 (placebo 2.311), reclaim 285 (267), nội bộ 2.567 (1.618). Tỷ lệ xác nhận: 79,0% (79,1%), 79,3% (87,3%), 75,5% (74,4%).
- 64,1% SOS cũ trùng phiên với SOS mới đã xác nhận (placebo 73,6%); phần còn lại chủ yếu là phiên đã gộp hoặc không qua follow-through.

Ảnh hưởng tới phần phụ thuộc, đo bằng `python scripts/event_explore.py --event structure --cache-dir output/h8/cache` trước (commit `beeef12`) và sau thay đổi:

| | Trước, thật / placebo | Sau, thật / placebo |
|---|---|---|
| LPS từng xác nhận, sau SOS | 509 / 273 | 426 / 221 |
| LPS từng xác nhận, sau SOS nội bộ | 308 / 169 | 274 / 150 |
| Range từng là Accumulation hoặc Re-accumulation Confirmed | 2.358 / 2.476 | 2.358 / 2.470 |
| Range còn Confirmed ở cuối dữ liệu | 1.606 / 1.851 | 1.602 / 1.842 |
| Range có pha D | 1.868 / 1.652 | 1.864 / 1.644 |

Nhãn Accumulation và pha D gần như không đổi. Số LPS giảm khoảng 15%, vì nền sức mạnh giờ phải qua follow-through và các phiên cùng nhịp được gộp.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại: biểu đồ, danh sách sự kiện, nền của LPS, điều kiện "SOS hoặc breakout" của Accumulation, mốc pha D và việc bác bỏ Markdown bằng SOS reclaim. Các phần này chỉ dùng SOS breakout và reclaim; SOS nội bộ chỉ là nền cho LPS và hiện trên biểu đồ, danh sách sự kiện với nhãn riêng "SOS nội bộ". Nhật ký, điểm tin cậy, backtest và cảnh báo vẫn dùng `detect_sos`, `detect_sos_reclaim`.

### Giới hạn

- Phần mô tả ở trên do Claude soạn, người dùng duyệt ngày 10/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Bản duyệt ban đầu đề xuất bác bỏ sau xác nhận theo mức "thủng nhẹ" của LPS (3% và 4 phiên). Khi làm thì mức đó trùng với điều kiện bác bỏ LPS, nên một LPS thất bại sẽ kéo theo SOS bị bác bỏ và gỡ nhãn Accumulation, trái với quy tắc "một LPS thất bại không gỡ nhãn" trong `docs/stage-definitions.md`. Vì vậy giữ mức cũ: dưới giữa range. Cần người dùng xác nhận lựa chọn này.
- SOS là một phiên. Nhịp tăng nhiều phiên vượt kháng cự mà không phiên nào đạt đủ ngưỡng thì không được ghi là SOS.
- Follow-through ở nhật ký từng được kiểm định ở H5 và không được chấp nhận cho backtest (`docs/h5-preregistration.md`); ở đây nó chỉ dùng cho lớp hiển thị.
- Bối cảnh chưa lọc theo Accumulation hay Distribution, vì nhãn Accumulation dùng chính SOS làm bằng chứng.

---

## PS (Preliminary Support)

### Định nghĩa

PS là lần đầu lực cầu đáng kể xuất hiện sau một xu hướng giảm kéo dài: volume tăng, biên độ mở rộng và giá hồi lên ngắn. Thường giá vẫn giảm tiếp xuống SC. PS cho thấy nhịp giảm có thể sắp kết thúc, nhưng chưa đủ sức chặn xu hướng.

**Nguyên tắc cốt lõi:** PS chỉ được biết khi đã có SC. Một phiên rút chân có volume lớn trong xu hướng giảm mới là ứng viên; nếu sau đó không có SC thấp hơn thì nó chỉ là một nhịp hỗ trợ trong xu hướng giảm.

### Điều kiện nhận diện

- **Bối cảnh:** đang có Markdown hoặc xu hướng giảm kéo dài.
- **Vị trí giá:** ở vùng đáy mới của nhịp giảm.
- **Volume:** tăng rõ so với trung bình 20 phiên.
- **Spread:** biên độ phiên mở rộng.
- **Dấu hiệu cầu:** đóng cửa cách xa mức thấp nhất phiên, hoặc có bóng dưới dài.
- **Phản ứng:** các phiên sau hồi lên ngắn.

### Hai thời điểm

```
PS Candidate:
    Prior Markdown
    + New low area
    + Increased Volume
    + Wide Spread
    + Evidence of Demand
    + Short Rally

PS Confirmed:
    PS Candidate
    + Selling Climax confirmed later, below the PS low
```

### Không nên gán PS

- Phiên khóa sàn: chưa có người mua.
- Phiên nằm trong chính nhịp cao trào, cách SC dưới 3 phiên.
- Phiên tăng mạnh giữa một nhịp hồi, không ở vùng đáy mới.
- Không có SC nào xuất hiện sau đó.

### Cách đo trong hệ thống

Ngưỡng trong `RevisionConfig` (các trường `ps_*`); cửa sổ đỉnh 60 phiên theo `sc.trend_lookback`, độ dốc SMA50 theo `stage.slope_bars`. Mã nguồn: `_preliminary_supports` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh giảm | Close thấp hơn close cao nhất 60 phiên từ 10%, close dưới SMA50, và đang ở Markdown theo nhật ký hoặc SMA50 giảm so với 20 phiên trước |
| Vùng đáy mới | Low <= low thấp nhất 20 phiên trước + 0,5 ATR |
| Volume, biên độ | Volume >= 1,5 lần TB20, True Range >= 1 ATR, không phải phiên khóa sàn |
| Không phải SC | Phiên đã là ứng viên SC thì không xét PS |
| Dấu hiệu cầu | close_pos >= 0,5 hoặc bóng dưới >= 1/3 biên độ phiên |
| Phản ứng tăng | Trong 5 phiên: close > high phiên PS, hoặc close >= close PS + 1 ATR |
| Bác bỏ ứng viên | Trước khi có phản ứng, close thấp hơn low PS quá 1 ATR; hoặc hết 5 phiên không có phản ứng |
| Xác nhận | SC theo định nghĩa mới đã xác nhận, cách PS từ 3 đến 40 phiên, đáy thấp hơn low PS, và phản ứng tăng xảy ra trước phiên SC. Biết tại phiên SC xác nhận |
| Nhiều ứng viên | Mỗi SC một PS: ứng viên gần SC nhất. Ứng viên trước đó bị bác bỏ khi SC xác nhận |
| Không có SC | Bác bỏ khi hết 40 phiên và mọi ứng viên SC thấp hơn trong cửa sổ đã có kết cục mà không SC nào được xác nhận |
| Sau xác nhận | SC bị bác bỏ thì PS bị bác bỏ theo |

PS của nhật ký (`detect_ps`) trùng phiên với PS mới thì lấy trạng thái của PS mới; không trùng thì bị bác bỏ trong lớp đánh giá lại và không vẽ trên biểu đồ. Ứng viên PS xuất hiện ở hầu hết các nhịp giảm nên không được vẽ; biểu đồ chỉ hiện PS đã xác nhận.

### Số đo khám phá

Chưa chạy: container làm tính năng này không có cache H8. Lệnh:

```
python scripts/event_explore.py --event ps --cache-dir output/h8/cache
```

Báo cáo so dữ liệu thật với placebo: số PS cũ và mới, tỷ lệ về sau bị bác bỏ, tỷ lệ close dưới low PS và lợi suất 60 phiên sau xác nhận, tỷ lệ ứng viên có phản ứng và được xác nhận, tỷ lệ SC có PS, khoảng cách PS tới SC, độ sâu từ low PS xuống đáy SC và kết cục của ứng viên chưa xác nhận.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại: biểu đồ, danh sách sự kiện, sự kiện của cấu trúc hiện tại trong payload (v13). Nhật ký (`detect_ps`), pha A của nhật ký, điểm tin cậy và backtest vẫn dùng quy tắc PS cũ.

### Giới hạn

- Phần mô tả ở trên do Claude soạn, người dùng duyệt ngày 11/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Các ngưỡng (10%, 0,5 ATR, 5 phiên, 1 ATR, 3 đến 40 phiên) là diễn giải định lượng do Claude đề xuất; cần rà soát lại khi có số đo khám phá.
- PS chỉ có khi có SC theo định nghĩa mới. Accumulation không có SC rõ ràng thì cũng không có PS.
- Chọn ứng viên gần SC nhất (như quy tắc cũ), không phải ứng viên đầu tiên của nhịp giảm.

---

## PSY (Preliminary Supply)

Từ 22/12/2026 (`revision.psy_events`, bật trong v3). Đối xứng với PS: nguồn cung lớn đầu tiên xuất hiện trong nhịp tăng, trước BC.

### Quy tắc

- Bối cảnh: close cao hơn close thấp nhất 60 phiên từ `psy_min_rise` (20%; BC cần 30%). Các ngưỡng volume, từ chối giá cao, phản ứng giảm và khoảng cách dùng chung `ps_*` với PS, đảo chiều.
- **Chỉ xác nhận cùng lúc với một BC cao hơn** xuất hiện sau đó; trước thời điểm ấy không hiện PSY. BC bị bác bỏ thì PSY cũng bị bác bỏ.
- Chỉ ghi nhận: không vào nhật ký sự kiện, pha hay điểm tin cậy.

### Số đo khám phá

Cache H8, 311 mã, từ 2018, placebo xáo trộn từng ngày (seed 1), 60 phiên sau xác nhận. `python scripts/event_explore.py --event psy --cache-dir output/h8/cache`, chạy ngày 22/12/2026.

| Dữ liệu | PSY | BC có PSY (%) | PSY tới BC, trung vị (phiên) | Về sau bị bác bỏ (%) | Close vượt high PSY (%) | Lợi suất 60 phiên (%) |
|---|---|---|---|---|---|---|
| thật | 319 | 25,7 | 15 | 21,3 | 89,5 | +8,0 |
| placebo | 273 | 25,1 | 18 | 30,0 | 91,1 | +5,2 |

Tỷ lệ BC có PSY gần bằng placebo, và giá thường vẫn vượt high của PSY. PSY chỉ giúp đọc lại quá trình hình thành đỉnh, không báo trước đỉnh.

### Giới hạn

- Định nghĩa và ngưỡng do Claude soạn theo PS, chưa được rà soát trên ca thật.

---

## UT (Upthrust) và UTAD (Upthrust After Distribution)

### Định nghĩa

Upthrust là cú vượt giả lên trên resistance của Trading Range rồi nhanh chóng quay lại trong range, đối xứng với Spring:

- Giá vượt resistance, kích hoạt lệnh mua đuổi và lệnh mua theo breakout.
- Nguồn cung hấp thụ lượng cầu đó.
- Giá không giữ được trên resistance và quay lại TR.
- Nếu được xác nhận, upthrust cho thấy cầu ở vùng giá cao không đủ sức đẩy giá đi tiếp.

**UT** thường xuất hiện ở pha B, khi cung kiểm tra cầu ở biên trên của range. **UTAD** là lần kiểm tra cầu cuối cùng ở pha C của Distribution, trước SOW và LPSY.

**Kết luận:** bằng chứng quan trọng không phải việc giá vượt đỉnh, mà là việc giá không giữ được vùng vừa vượt và cung xuất hiện sau đó.

### Ba trạng thái

```
UPTHRUST_CANDIDATE:
    Trading Range
    + Penetration above resistance
    + Rejection of higher prices

UPTHRUST_CONFIRMED:
    UPTHRUST_CANDIDATE
    + Return into the range
    + Weakness: supply appears

UPTHRUST_FAILED:
    Price holds above resistance, or makes a new high: a real breakout
```

UT, UTAD đã xác nhận không đồng nghĩa Distribution đã xác nhận hay giá sẽ giảm.

### Không nên gán UT, UTAD

- Giá vượt resistance với nến tăng mạnh, đóng cửa gần high và giữ trên resistance ở các phiên sau.
- Giá chỉ nhích qua resistance một khoảng rất nhỏ do nhiễu, không có dấu hiệu từ chối.
- Không có Trading Range đủ rõ để xác định resistance.

### Cách đo trong hệ thống

Ngưỡng trong `RevisionConfig` (các trường `ut_*`, `utad_*`); mức xuyên resistance theo `utad.min_penetration_atr`, `utad.min_penetration_ticks`. Mã nguồn: `_upthrusts` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Range đã xác nhận tối thiểu 5 phiên và còn hoạt động (quy tắc cũ: 20 phiên) |
| Vượt resistance | High trên resistance hơn max(0,1 ATR, 1 tick), phiên trước chưa vượt. Phiên ngay sau một upthrust đã quay lại (đã xác nhận, hoặc thất bại vì đỉnh mới) cũng được xét như một cú vượt mới. Dashboard (`early_penetration`, từ 16/11/2026): cú vượt bắt đầu trong 5 phiên đầu sau xác nhận range và còn diễn ra khi cửa sổ mở cũng được xét, như với Spring |
| Candidate | Trong cú vượt có phiên close_pos <= 0,5 hoặc close từ resistance trở xuống. Chưa có dấu hiệu này thì là breakout thông thường, không ghi sự kiện |
| Quay lại | Close <= resistance − 1 tick, trong 5 phiên tính cả phiên vượt |
| Phiên đặt sự kiện | Phiên có high cao nhất của cú vượt. Phiên vượt đầu tiên lưu ở `penetration_date`, đỉnh ở `highest_high` |
| Confirmed, một trong ba | Trong 15 phiên sau khi quay lại: phiên cung (nến giảm, volume >= 1,5 lần TB20, close_pos <= 0,3); hoặc close <= đỉnh − 2 ATR (ATR tại phiên vượt); hoặc close dưới giữa range |
| Failed | Không quay lại trong 5 phiên (breakout); đỉnh mới sau khi đã quay lại; 15 phiên sau khi quay lại không có yếu kém; range kết thúc |
| Bác bỏ sau xác nhận | Trong 60 phiên, close vượt đỉnh upthrust |
| Gộp | Cú vượt mới cách cú trước dưới 10 phiên: đỉnh không cao hơn thì gộp vào cú trước; cao hơn thì thay cú trước |
| UT hay UTAD | Quyết định tại phiên vượt, không đổi về sau. UTAD khi range có Markup trước đó (cùng điều kiện với Distribution, `_prior_markup`) và range đã qua pha B: đã có upthrust xác nhận trước đó, hoặc range đã xác nhận từ 30 phiên. Còn lại là UT, kể cả range sau Markdown. Lý do ghi ở `kind_reason` |

**Nhãn:** `volume_profile` ghi cao hoặc thấp theo mức 1 lần TB20 của phiên có volume lớn nhất trong cú vượt. Nhãn này chỉ để mô tả, không quyết định trạng thái.

UT, UTAD của nhật ký (`detect_utad`) trùng range và phiên với sự kiện mới thì lấy trạng thái của sự kiện mới; không trùng thì bị bác bỏ trong lớp đánh giá lại và không vẽ trên biểu đồ.

### Số đo khám phá

Chưa chạy: container làm tính năng này không có cache H8. Lệnh:

```
python scripts/event_explore.py --event ut --cache-dir output/h8/cache
```

Báo cáo so dữ liệu thật với placebo, tách UT và UTAD: số sự kiện, tỷ lệ về sau bị bác bỏ, tỷ lệ close vượt đỉnh upthrust, tỷ lệ range thoát xuống và lợi suất 60 phiên sau xác nhận; theo cách xác nhận và theo volume; tỷ lệ ứng viên được xác nhận và kết cục của ứng viên chưa xác nhận; độ khớp với UTAD cũ.

Cú vượt bắt đầu trước mốc 5 phiên (16/11/2026): số đo chung với Spring ở mục Spring, "Số đo khám phá".

Theo `docs/h8-investigation.md`, UTAD cũ chủ yếu cho biết giá đang ở sát biên trên của range (range có UTAD thoát lên 84%, placebo cũng 84%). Cần xem số đo mới có khác placebo không trước khi đọc UTAD như một dấu hiệu.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại: biểu đồ, danh sách sự kiện, bằng chứng của nhãn Distribution, mốc pha C của Distribution và sự kiện của cấu trúc hiện tại trong payload (v14). Nhật ký (`detect_utad`, `utad.mode: v2`), việc UTAD làm vô hiệu pha của nhật ký, điểm tin cậy và backtest vẫn dùng quy tắc cũ.

### Giới hạn

- Phần mô tả ở trên là bản đối xứng của Spring do Claude soạn, người dùng duyệt ngày 11/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Các ngưỡng (5 phiên, 15 phiên, 2 ATR, 30 phiên, phiên cung 1,5 lần TB20 và close_pos <= 0,3) là diễn giải định lượng do Claude đề xuất; cần rà soát lại khi có số đo khám phá.
- Thời hạn quay lại 5 phiên ngắn hơn Spring (15 phiên): giữ trên resistance lâu hơn được xem là breakout.
- Việc tách UT và UTAD theo thứ tự xuất hiện từng được kiểm định ở H6 và không được chấp nhận cho backtest (`docs/h6-preregistration.md`). Cách tách ở đây khác (theo bối cảnh và độ chín của range) và chỉ dùng cho lớp hiển thị.
- Resistance là một mức theo range với dung sai xuyên và tick, chưa phải một vùng giá đầy đủ.

---

## SOW (Sign of Weakness)

### Định nghĩa

SOW là sự kiện giá giảm với biên độ rộng và khối lượng cao, xuyên xuống dưới một mức hỗ trợ có ý nghĩa cấu trúc, cho thấy nguồn cung đang kiểm soát thị trường. SOW thường xuất hiện ở pha D của Distribution hoặc Re-distribution, khi giá thủng support của Trading Range. SOW đối xứng với SOS.

**Nguyên tắc cốt lõi:** một phiên giảm mạnh thủng hỗ trợ mới chỉ là ứng viên. SOW được xác nhận khi giá không lấy lại được vùng vừa thủng ở các phiên sau, không phải bằng độ mạnh của riêng phiên đó.

**Mỗi lần thoát xuống chỉ một SOW, và chỉ gắn nhãn khi đã xác nhận** (người dùng chốt ngày 02/01/2027, chỉ dashboard, khóa `revision.sow_hold_bars`, v3: 15). Cú thoát xuống còn có thể là Spring hoặc shakeout, nên:

- SOW thủng support chỉ được xác nhận khi đủ 15 phiên sau phiên thủng (bằng cửa sổ Spring) không có phiên nào đóng cửa lại trên support. Có một phiên đóng cửa lại trên support thì ứng viên bị bác bỏ.
- Trong lúc chờ, biểu đồ không vẽ nhãn, kể cả `SOW?`.
- Mọi phiên giảm mạnh về sau của cùng lần thoát gộp vào SOW đầu tiên còn hiệu lực, không giới hạn số phiên.
- SOW nội bộ (giá còn trong range) không gắn nhãn trên biểu đồ.
- SC cùng phiên xác nhận trong lúc SOW còn chờ thì SOW bị loại ngay tại phiên đó, chưa từng được xác nhận.

Đổi lại, nhãn SOW hiện muộn hơn khoảng ba tuần. Ví dụ VIX: 10/07/2026 là SOW nội bộ nên không vẽ; 13/07 là SOW của lần thoát đó, xác nhận 03/08; cú thủng 24/12 tới 31/12 vẫn còn chờ.

### Hai phạm vi

| Phạm vi | Mô tả |
|---|---|
| Breakdown | Thủng support của Trading Range đang hoạt động |
| Nội bộ | Còn trong range: thủng đáy swing gần nhất nhưng chưa thủng support |

Bản đối xứng với SOS reclaim (range đã thoát lên rồi giá thủng lại support cũ) chưa được làm.

### Hai thời điểm

```
SOW_CANDIDATE:
    Trading Range context
    + Wide spread down bar
    + High relative volume
    + Close near the low, below the level

SOW_CONFIRMED:
    SOW_CANDIDATE
    + Follow-through: price stays below the level
```

### Không nên gán SOW

- Giá thủng hỗ trợ với volume thấp hoặc biên độ hẹp.
- Giá thủng hỗ trợ rồi đóng cửa quay lại trên hỗ trợ trong vài phiên.
- Một phiên khóa sàn đơn lẻ.
- Không có Trading Range đủ rõ để xác định mức hỗ trợ.

### Lưu ý

SOW xác nhận không đồng nghĩa Distribution đã xác nhận hay Markdown đã bắt đầu. Sau SOW, giá hồi lên kiểm tra support cũ là bình thường (LPSY); chỉ khi giá quay sâu vào range thì cú thủng mới được xem là thất bại. Các phiên giảm mạnh liên tiếp trong cùng một nhịp là một SOW, không phải nhiều SOW.

### Cách đo trong hệ thống

Ngưỡng nến và dạng chuỗi khóa sàn trong `DistributionConfig` (các trường `sow_*`), follow-through, gộp và theo dõi trong `RevisionConfig`. Mã nguồn: `_signs_of_weakness` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Bối cảnh | Từ phiên sau khi range xác nhận đến phiên biết range kết thúc |
| Nến ứng viên | Nến giảm, biên độ > 1,2 ATR, volume > 1,5 lần TB20, close_pos <= 0,3 |
| Mức đã thủng | Breakdown: close < support − 0,2 ATR. Nội bộ: close dưới đáy swing gần nhất đã biết, chưa thủng support |
| Dạng chuỗi khóa sàn | Chỉ với breakdown: phiên khóa sàn đầu tiên đạt 2 phiên khóa sàn trong 3 phiên, close dưới support − 0,2 ATR; không xét volume, biên độ |
| Xác nhận (nội bộ; breakdown khi `sow_hold_bars` = 0) | Trong 3 phiên: close dưới low của phiên ứng viên, hoặc đủ 3 phiên không có close trên mức đã thủng |
| Xác nhận (breakdown, 02/01/2027, chỉ dashboard) | Đủ `sow_hold_bars` (15) phiên sau phiên thủng không có close trên support; ngày xác nhận là phiên thứ 15 |
| Bác bỏ ứng viên | Trong 3 phiên (breakdown trên dashboard: 15 phiên) có close trên mức đã thủng |
| Chờ qua nhịp hồi (breakdown, 31/12/2026; từ 02/01/2027 dashboard không còn dùng vì `sow_hold_bars` thay thế) | Với `break_retest_max` (0,25): close lấy lại mức đã thủng nhưng đi vào range không quá 25% chiều cao thì chưa bác bỏ; xác nhận khi close dưới low phiên SOW trong 60 phiên. Ngày xác nhận là phiên đó, không lùi ngày. Ví dụ GEL: SOW 26/11/2026 xác nhận 24/12 |
| Bác bỏ sau xác nhận | Trong 60 phiên: close trên giữa range (breakdown); close trên resistance (nội bộ) |
| Gộp | Phiên đạt ngưỡng trong 10 phiên sau một SOW cùng phạm vi của range, khi SOW đó chưa bị bác bỏ, thì gộp vào SOW đó. Breakdown với `sow_hold_bars` > 0: gộp không giới hạn số phiên |

SOW của nhật ký (`detect_sow`, xác nhận ngay trong phiên) trùng phiên với SOW mới thì lấy trạng thái của SOW mới; không trùng thì bị bác bỏ trong lớp đánh giá lại và không vẽ trên biểu đồ.

**SOW trùng phiên SC** (từ 16/11/2026, khóa `revision.sow_sc_conflict`, bật trong `config/v3.yaml`): một nến không thể vừa là cung kiểm soát (SOW) vừa là cung cạn kiệt (SC). Khi SC cùng phiên được xác nhận (giá phản ứng tăng), SOW bị bác bỏ tại phiên SC xác nhận với lý do "SC ... đã xác nhận cùng phiên"; SOW đã bị bác bỏ trước đó giữ nguyên. SOW này không làm nền LPSY. Ví dụ SSI: nến 20/07/2026 thủng hỗ trợ 20,14 là ứng viên SOW (xác nhận 22/07) và SC (xác nhận 30/07); khi bật, SOW bị bác bỏ ngày 30/07.

### Số đo khám phá

Chưa chạy: container làm tính năng này không có cache H8. Lệnh (gồm cả LPSY):

```
python scripts/event_explore.py --event sow --cache-dir output/h8/cache
```

Báo cáo so dữ liệu thật với placebo: số SOW và LPSY cũ và mới theo phạm vi, tỷ lệ về sau bị bác bỏ, tỷ lệ close quay lại trên mức đã thủng, lợi suất 60 phiên sau xác nhận, tỷ lệ ứng viên được xác nhận, độ khớp với quy tắc cũ.

**SOW trùng phiên SC (16/11/2026):** `python scripts/event_explore.py --event ar --cache-dir output/h8/cache`, `config/v3.yaml`. Chỉ SOW thủng support đã xác nhận; số đo trong 60 phiên sau xác nhận SOW.

| Nhóm | n, thật / placebo | Close trên mức đã thủng, thật / placebo (%) | Lợi suất 60 phiên, thật / placebo (%) |
|---|---|---|---|
| Trùng phiên SC đã xác nhận (bị bác bỏ khi bật) | 93 / 138 | 83,7 / 92,8 | +7,5 / +9,7 |
| Còn lại | 1.076 / 1.039 | 64,9 / 71,1 | +4,0 / +4,2 |

- 8% SOW thủng support trùng phiên một SC đã xác nhận. Nhóm này quay lại trên mức đã thủng nhiều hơn và lợi suất cao hơn nhóm còn lại, đúng với cách đọc là cao trào bán, không phải cung kiểm soát. Placebo cho chênh lệch cùng chiều (92,8% so với 71,1%), nên đây là hệ quả của việc SC đã xác nhận (giá đã phản ứng tăng), không phải lợi thế riêng.
- LPSY mất đi khi bật: thật 9, placebo 14.

**SOW chờ hết cửa sổ Spring (02/01/2027):** `python scripts/event_explore.py --event sowhold --cache-dir output/h8/cache`, 311 mã, sự kiện từ 2018, `config/v3.yaml`, thật / placebo.

| SOW thủng support | n | Số phiên chờ (trung vị) | Close trên support trong 15 phiên sau xác nhận (%) | ... trong 60 phiên (%) | Lợi suất 60 phiên (%) | Cùng range về sau có Spring (%) |
|---|---|---|---|---|---|---|
| Trước (`sow_hold_bars: 0`) | 1.534 / 1.675 | 2 / 2 | 38,4 / 46,3 | 65,8 / 71,3 | +3,7 / +4,2 | 3,5 / 1,0 |
| Sau (v3) | 861 / 863 | 15 / 15 | 22,4 / 25,6 | 49,9 / 53,2 | +4,6 / +3,1 | 0,5 / 0,2 |

- Range có hơn một nhãn SOW: 241 trên 1.244 range có nhãn, nay 0 trên 646 (placebo 211/1.262, nay 0/604). LPSY đã xác nhận giảm từ 210 xuống 143 vì LPSY cần SOW đã xác nhận.
- Placebo cũng giảm tương tự: nhãn đáng tin hơn là hệ quả của việc chờ lâu hơn, không phải lợi thế dự báo. Lợi suất 60 phiên sau xác nhận vẫn dương, nên SOW không được đọc là tín hiệu giá sẽ giảm tiếp.

### Phạm vi

Định nghĩa này áp dụng cho dashboard qua lớp đánh giá lại: biểu đồ, danh sách sự kiện, nền của LPSY, sự kiện hỗ trợ của Markdown, bằng chứng của nhãn Distribution, mốc pha D của Distribution và sự kiện của cấu trúc hiện tại trong payload (v15).

**SOW nội bộ** (từ 16/11/2026, đối xứng với SOS nội bộ): sự kiện hỗ trợ của Markdown, bằng chứng của nhãn Distribution và mốc pha D của Distribution chỉ dùng SOW thủng support. SOW nội bộ chỉ là nền cho LPSY (khóa `revision.lpsy_internal_weakness`, mặc định bật) và có trong danh sách sự kiện, bộ lọc cổ phiếu với nhãn riêng "SOW nội bộ"; từ 02/01/2027 không vẽ trên biểu đồ. Trước ngày này SOW nội bộ được tính như SOW thủng support ở mọi phần trên. Đo ngày 16/11/2026 trên cache H8 (311 mã, từ 2018, `config/v3.yaml`, so code trước và sau thay đổi): 640 SOW nội bộ (445 đã xác nhận, 195 về sau bị bác bỏ) so với 1.246 SOW thủng support; không range nào đổi nhãn cấu trúc hay mức (2.560 range), pha hồi cứu giống nhau ở 99,93% số phiên, số LPSY không đổi (179).

Nhật ký phân phối (`detect_sow`), pha theo sơ đồ phân phối của nhật ký, điểm tin cậy và backtest vẫn dùng quy tắc cũ.

### Giới hạn

- Phần mô tả ở trên là bản đối xứng của SOS do Claude soạn, người dùng duyệt ngày 11/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Mức bác bỏ sau xác nhận (giữa range) đối xứng với mặc định `phase.d_invalid_mode` của SOS; cần rà soát lại khi có số đo khám phá.
- SOW là một phiên. Nhịp giảm nhiều phiên thủng hỗ trợ mà không phiên nào đạt đủ ngưỡng thì không được ghi là SOW.

---

## LPSY (Last Point of Supply)

### Định nghĩa

LPSY là nhịp hồi yếu sau SOW: giá hồi về vùng kháng cự (support cũ đã thủng, hoặc đáy swing đã thủng), volume và biên độ thu hẹp, cho thấy cầu đã cạn. Sau đó cung quay lại và giá tiếp tục giảm. Đây thường là điểm cung cuối cùng trước Markdown. LPSY đối xứng với LPS.

### Quy tắc

```
LPSY_CANDIDATE:
    Prior SOW
    + Rally toward resistance (old support)
    + Declining volume
    + Narrowing spread
    + Resistance holds or is exceeded slightly

LPSY_CONFIRMED:
    LPSY_CANDIDATE
    + Supply response
    + Price reversal downward
    + No meaningful move back above resistance
```

### Không nên gán LPSY

- Chưa có SOW trước đó.
- Giá hồi với volume tăng mạnh và biên độ tăng rộng.
- Giá vượt kháng cự với lực cầu lớn.
- Giá giảm lại yếu, không có dấu hiệu cung quay trở lại.

### Cách đo trong hệ thống

Ngưỡng trong `RevisionConfig` (các trường `lpsy_*`), mã nguồn `_lpsy_events` trong `wyckoff/revision.py`.

| Yếu tố | Cách đo |
|---|---|
| Nền | SOW đã xác nhận theo định nghĩa mới, cả breakdown và nội bộ (SOW nội bộ tắt được bằng `revision.lpsy_internal_weakness: false`). Kháng cự là mức SOW đã thủng. Nhịp hồi được dò ngay sau phiên SOW, nhưng LPSY chỉ được biết từ phiên SOW xác nhận |
| Hồi về kháng cự | Nhịp hồi bắt đầu trong 20 phiên sau SOW; close >= kháng cự − 1 ATR; đã hồi >= 0,5 ATR từ đáy |
| Volume giảm | Volume phiên ứng viên thấp hơn trung bình các phiên hồi trước đó; trung bình nhịp hồi thấp hơn trung bình nhịp giảm từ SOW. Volume tính theo tỷ lệ TB20 |
| Biên độ thu hẹp | Biên độ phiên ứng viên nhỏ hơn trung bình các phiên hồi trước đó |
| Kháng cự giữ hoặc bị vượt nhẹ | Close không cao quá 3% trên kháng cự, không quá 4 close liên tiếp trên kháng cự |
| Phản ứng của cung | Trong 5 phiên: nến giảm, close dưới low phiên ứng viên, close_pos <= 0,3, volume cao hơn phiên ứng viên (hoặc phiên khóa sàn) |

Phiên ứng viên được dời lên phiên đủ điều kiện có close cao hơn, nên LPSY là điểm cầu yếu nhất ở vùng kháng cự.

**Bác bỏ ứng viên:** vượt giới hạn kháng cự; có phiên tăng volume >= 2 lần TB20 và biên độ >= 1,5 ATR; có phiên khóa trần; hết 5 phiên không có phản ứng; xuống dưới đáy mà chưa thấy cung quay lại.

**Bác bỏ sau xác nhận:** trong 60 phiên, vượt giới hạn kháng cự như trên.

**Đặc thù Việt Nam:**
- Phiên khóa trần trong nhịp hồi cho thấy cầu còn mạnh, nên ứng viên bị bác bỏ.
- Phiên khóa sàn volume thấp vẫn tính là cung quay lại, vì không có người mua.
- Thanh khoản: giá trị giao dịch TB20 dưới 1 tỷ đồng thì không nhận diện ứng viên.

LPSY của nhật ký (`detect_lpsy`) trùng phiên với LPSY mới thì lấy trạng thái của LPSY mới; không trùng thì bị bác bỏ trong lớp đánh giá lại.

### Số đo khám phá

Chưa chạy, cùng lệnh với SOW ở trên.

### Phạm vi

Như SOW: dashboard qua lớp đánh giá lại; LPSY chỉ là sự kiện hỗ trợ của Markdown và bằng chứng của Distribution, không bắt buộc. Nhật ký phân phối (`detect_lpsy`), điểm tin cậy và backtest không đổi.

### Giới hạn

- Phần mô tả ở trên là bản đối xứng của LPS do Claude soạn, người dùng duyệt ngày 11/11/2026; chưa phải mô tả do người dùng viết như các sự kiện khác.
- Các ngưỡng lấy theo LPS (3% và 4 phiên do người dùng đặt cho LPS; còn lại do Claude đề xuất); cần rà soát lại khi có số đo khám phá.
