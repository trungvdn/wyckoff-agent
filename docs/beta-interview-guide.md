# Phỏng vấn sâu beta kín

Mục 1.3 của [launch-roadmap.md](launch-roadmap.md): 15–20 cuộc, mỗi cuộc 30–40 phút, kết quả là một báo cáo tổng hợp nỗi đau và mức giá chấp nhận. Chạy song song với [kịch bản thử](beta-test-script.md): người thử đi hết hành trình trước, phỏng vấn sau khi họ dùng ít nhất hai phiên giao dịch.

## Mục tiêu

Trả lời ba câu, theo thứ tự quan trọng:

1. **Hiểu Wyckoff tới đâu.** Người mới có theo được khóa học không, người đã biết có thấy phân tích của engine đáng tin không.
2. **Bỏ cuộc ở đâu.** Bước nào làm họ chậm lại, bối rối hoặc ngừng dùng.
3. **Có trả tiền không, bao nhiêu.** Giá nào làm họ ngần ngại, giá nào là quá rẻ tới mức nghi ngờ.

Không phỏng vấn để bán hàng hay sửa lỗi. Lỗi cụ thể đi qua nút góp ý ([feedback.md](feedback.md)), không tốn thời gian cuộc phỏng vấn.

## Tuyển người

Tổng 18 cuộc, dư 2 để bù người hủy. Chọn trong nhóm beta, theo ba nhóm của mục 1.3:

| Nhóm | Số cuộc | Chọn ai | Điều cần biết nhất |
|---|---|---|---|
| Người mới học đầu tư | 8 | Mới mở hoặc chưa mở tài khoản chứng khoán, chưa biết Wyckoff | Khóa học có dạy được không, nỗi sợ mất tiền, có dám dùng tiền ảo tập trước |
| Nhà đầu tư biết Wyckoff | 6 | Đã đọc hoặc áp dụng Wyckoff, hoặc giao dịch theo cấu trúc giá, khối lượng | Nhãn sự kiện, pha, độ tin cậy có khớp cách họ đọc biểu đồ không |
| Bạn trong ngành tài chính, công nghệ | 4 | Làm chứng khoán, fintech, sản phẩm | So với sản phẩm khác, chỗ nào đáng tiền, chỗ nào thiếu |

Mỗi nhóm lấy đa dạng mức độ dùng: cả người dùng nhiều (đã đi hết 5 bước) lẫn người dừng giữa chừng (xem phễu ở Workbook Hành vi người dùng). **Người bỏ giữa chừng là nguồn thông tin tốt nhất cho câu 2**, đừng chỉ phỏng vấn người nhiệt tình. Mời theo cùng cách với mã mời beta; không trả tiền để phỏng vấn, tặng thêm hạn gói (`scripts/grant_plan.py`) như lời cảm ơn, nói trước khi hẹn để không ảnh hưởng câu trả lời về giá.

## Chuẩn bị

- Hẹn qua nhóm beta, gửi trước: mục đích (cải thiện Paper2Pro, không có đúng sai), thời lượng, hỏi xin ghi âm để ghi chép chính xác (không đồng ý thì chỉ ghi tay).
- Người hỏi một, người ghi một nếu có thể. Mở sẵn tài khoản demo để chia sẻ màn hình, không dùng tài khoản của người được phỏng vấn.
- Mã hóa người tham gia `P01`–`P20`, nhóm `M` (mới), `W` (Wyckoff), `N` (ngành): `P03-M`. Tên thật, email, tài khoản chỉ ở bảng liên hệ riêng của người điều phối, **không đưa vào repo, ghi chú chung hay báo cáo**. File ghi âm xóa sau khi gõ lại, chậm nhất 30 ngày.
- Không xin xem số lượng, giá vốn hay danh mục thật của họ.

## Kịch bản (30–40 phút)

Giọng hỏi mở, hỏi "kể lại lần gần nhất" thay vì "bạn có thích không". Im lặng 5 giây sau khi họ nói xong, thường họ nói thêm. Không dẫn dắt, không giải thích sản phẩm khi họ lúng túng: ghi lại chỗ lúng túng.

**1. Mở đầu (3 phút).** Giới thiệu, nhắc không có đúng sai, xin ghi âm.

**2. Bối cảnh (5 phút).**
- Bạn bắt đầu quan tâm chứng khoán từ khi nào, vì sao?
- Hiện bạn học và quyết định mua bán bằng cách nào? Nguồn nào bạn tin, nguồn nào bạn nghi?
- Lần gần nhất bạn lỗ hoặc suýt lỗ, chuyện gì đã xảy ra? (nỗi đau gốc)

**3. Hiểu Wyckoff (8 phút).** Bỏ cho nhóm M câu 3, hỏi câu 1–2, 4.
- Bạn nói Wyckoff là gì bằng lời của bạn? (đo mức hiểu thật, không phải thuộc lòng)
- Khái niệm nào bạn thấy khó nhất? Bài nào bạn đọc hoặc xem lại nhiều lần?
- (Nhóm W) Mở một mã trên Paper2Pro: bạn có đồng ý với nhãn sự kiện và pha của hệ thống không? Chỗ nào bạn gắn nhãn khác? Bạn tin con số độ tin cậy tới mức nào?
- Nếu hệ thống nói sai, bạn nghĩ nó sai vì sao?

**4. Hành trình và chỗ bỏ cuộc (8 phút).** Xem lại 5 bước ở [beta-test-script.md](beta-test-script.md).
- Kể lại lần dùng đầu từ lúc đăng ký. Bạn nhớ bước nào chậm hoặc bối rối nhất?
- Có lúc nào bạn định đóng tab? Vì sao? (cho nhóm đã dừng giữa chừng: "Lần cuối bạn mở Paper2Pro, chuyện gì khiến bạn không quay lại?")
- Đầu tư giả lập: bạn đặt lệnh có tự tin không? Kết quả khớp có khớp điều bạn dự đoán không? Bạn có tin kết quả giả lập phản ánh thật không?
- Cảnh báo: bạn muốn nhận gì, lúc nào, ở đâu? Bao nhiêu tin thì phiền?

**5. Giá trị và giá (8 phút).**
- Nếu ngày mai Paper2Pro biến mất, bạn thiếu gì nhất? Bạn sẽ dùng gì thay? (đo nhu cầu thật)
- Bạn thấy sản phẩm này dành cho ai?
- Hỏi giá bốn câu (Van Westendorp), **chưa cho họ xem bảng giá**, hỏi cho gói dùng đầy đủ một tháng:
  1. Giá nào bạn thấy rẻ tới mức nghi ngờ chất lượng?
  2. Giá nào bạn thấy hợp lý, đáng mua?
  3. Giá nào bạn bắt đầu thấy đắt, phải cân nhắc?
  4. Giá nào bạn thấy quá đắt, không bao giờ mua?
- Sau đó mới cho xem các gói hiện tại và hỏi: bạn chọn gói nào, vì sao? Trả theo ngày, tháng hay năm?
- Bạn đã từng trả tiền cho khóa học, công cụ, tín hiệu chứng khoán nào chưa? Bao nhiêu, vì sao thấy đáng hoặc không?

**6. Đóng (3 phút).** Một điều bạn muốn chúng tôi sửa đầu tiên? Có gì chúng tôi chưa hỏi mà bạn muốn nói? Cảm ơn, nhắc việc tặng hạn gói.

Gói hiện tại để tham chiếu khi cho xem (nguồn: `config/plans.yaml`, kiểm tra lại trước khi phỏng vấn): gói ngày 9.000 đ, tháng 79.000 đ, năm 790.000 đ.

## Ghi chép ngay sau cuộc

Điền trong vòng 1 giờ, một file một người, đặt ở thư mục riêng của người điều phối (không commit):

```
Mã: P03-M     Ngày:     Người hỏi:
Mức dùng: (số bước đã đi hết, 1–5)
Hiểu Wyckoff: 1 không | 2 nghe qua | 3 nói được đại ý | 4 áp dụng được
Bỏ cuộc/bối rối ở: (bước, trích câu nói)
Nỗi đau gốc: (một câu, trích nguyên văn nếu có)
Giá (VND/tháng): rẻ nghi ngờ __ | hợp lý __ | đắt __ | quá đắt __
Chọn gói: ngày | tháng | năm | không mua. Lý do:
Trích dẫn đáng nhớ (tối đa 3):
Việc cần sửa họ nêu (đã chuyển vào nút góp ý chưa): 
```

## Báo cáo tổng hợp

Viết sau cuộc cuối, ngắn (3–4 trang), đặt ở `docs/beta-interview-report.md` khi hoàn thành. Cấu trúc:

1. **Ai đã nói chuyện** (số người theo nhóm, mức dùng), không tên.
2. **Nỗi đau** xếp theo số người nhắc, kèm trích dẫn: chỗ bỏ cuộc theo từng bước của hành trình, mức hiểu Wyckoff theo nhóm (bảng đếm theo thang 1–4).
3. **Mức giá chấp nhận.** Bảng khoảng giá theo nhóm: trung vị bốn câu Van Westendorp, điểm giao "rẻ nghi ngờ" với "đắt" cho khoảng chấp nhận; tỷ lệ chọn từng gói và tỷ lệ không mua. Với 18 người chỉ là **hướng**, ghi rõ, không kết luận chắc về tỷ lệ chuyển đổi.
4. **Điều bất ngờ** và điều **trái với giả định** của đội (đối chiếu giả định ở [launch-roadmap.md](launch-roadmap.md)).
5. **Quyết định đề xuất:** việc sửa trước ra mắt mềm, giá thử, nhóm nên nhắm; mỗi đề xuất gắn với bằng chứng (số người, trích dẫn).

Tiêu chí xong của mục 1.3: có báo cáo này và gắn link ở dòng "Phỏng vấn sâu" của lộ trình.

## Nguyên tắc

- Dữ liệu danh mục là thông tin riêng ([CLAUDE.md](../CLAUDE.md), bất biến 4): không xin xem, không ghi.
- Không hứa tính năng hay giá khi đang phỏng vấn.
- Người hỏi không phản biện hay bảo vệ sản phẩm; chỗ nào họ hiểu sai, đó là dữ liệu.
