---
chapter_summary: Mở tài khoản, phiên giao dịch, các loại lệnh, trần sàn, lô, bước giá và T+2.
---

# Chương 2 – Giao dịch hoạt động ra sao

> Các quy định giao dịch (giờ phiên, biên độ, bước giá, chu kỳ thanh toán) do sở giao dịch ban hành và có thể thay đổi. Hãy đối chiếu với thông báo mới nhất của HOSE, HNX và công ty chứng khoán của bạn. Giá trong ví dụ là giả định.

## 2.1 Công ty chứng khoán và tài khoản

### Khái niệm (3 phút)

Bạn không thể tự bước vào sàn để mua cổ phiếu. Mọi lệnh phải đi qua một **công ty chứng khoán**, đơn vị được cấp phép làm trung gian giữa nhà đầu tư và sở giao dịch.

Để bắt đầu, bạn cần:

- **Mở tài khoản chứng khoán** tại một công ty chứng khoán, thường làm trực tuyến bằng căn cước công dân.
- **Nạp tiền** vào tài khoản. Đây là tiền bạn dùng để mua cổ phiếu.
- **Cài ứng dụng giao dịch** của công ty chứng khoán để xem bảng giá và đặt lệnh.

Cổ phiếu bạn mua được **lưu ký** tại Trung tâm Lưu ký Chứng khoán, tách biệt với tài sản của công ty chứng khoán. Nghĩa là cổ phiếu của bạn vẫn đứng tên bạn.

Khi chọn công ty chứng khoán, người mới nên so sánh ba điều:

- **Phí giao dịch** mỗi lần mua hoặc bán.
- **Ứng dụng** có dễ dùng và ổn định không.
- **Hỗ trợ** khi gặp sự cố.

Bạn cũng cần phân biệt **tài khoản thường** (chỉ dùng tiền của mình) với **tài khoản ký quỹ** (vay thêm tiền để mua, có rủi ro lớn hơn nhiều). Người mới nên bắt đầu với tài khoản thường.

### Ví dụ Việt Nam (1 phút)

Ở Việt Nam có rất nhiều công ty chứng khoán, từ các công ty gắn với ngân hàng đến các công ty độc lập. Bài học này không so sánh hay khuyên chọn đơn vị nào. Ứng dụng Wyckoff Agent cũng có tính năng Đầu tư giả lập để bạn tập đặt lệnh bằng tiền ảo trước khi dùng tiền thật.

### Tương tác (1 phút)

**Câu hỏi nhanh:** Để mua cổ phiếu, nhà đầu tư cá nhân cần làm gì đầu tiên?

- A. Đến trực tiếp sàn HOSE
- B. Mở tài khoản tại một công ty chứng khoán
- C. Liên hệ trực tiếp công ty phát hành
- D. Nhờ ngân hàng mua giúp tại sàn

**Đáp án: B.** Mọi lệnh đi qua công ty chứng khoán.

**Việc nhỏ trên app:** mở trang Đầu tư giả lập (`/dau-tu-gia-lap`) và xem số vốn ảo ban đầu.

## 2.2 Các phiên giao dịch trong ngày

### Khái niệm (3 phút)

Sàn không mở cửa cả ngày. Mỗi ngày giao dịch chia thành các **phiên** với cách khớp lệnh khác nhau. Lấy sàn HOSE làm ví dụ:

- **9:00 đến 9:15, phiên ATO:** khớp lệnh định kỳ xác định giá mở cửa.
- **9:15 đến 11:30, khớp lệnh liên tục:** lệnh mua và lệnh bán gặp nhau là khớp ngay.
- **11:30 đến 13:00:** nghỉ trưa.
- **13:00 đến 14:30, khớp lệnh liên tục** buổi chiều.
- **14:30 đến 14:45, phiên ATC:** khớp lệnh định kỳ xác định giá đóng cửa.

**Khớp lệnh liên tục** giống một chợ mở: có người trả giá và có người chào bán, hai bên gặp giá thì giao dịch xảy ra tức thì.

**Khớp lệnh định kỳ** giống một buổi đấu giá: sàn gom các lệnh trong một khoảng thời gian rồi chọn một mức giá duy nhất khớp được nhiều khối lượng nhất.

Vì sao điều này quan trọng? Vì **giá đóng cửa** (kết quả của phiên ATC) là con số được dùng nhiều nhất: nó là cơ sở tính giá tham chiếu hôm sau và là dữ liệu cho hầu hết biểu đồ ngày. Ứng dụng này phân tích trên nến ngày đã đóng, nên chỉ dùng dữ liệu sau khi phiên kết thúc.

Ngoài giờ giao dịch, bạn vẫn đặt lệnh chờ được ở một số công ty chứng khoán, nhưng lệnh chỉ được khớp khi phiên tương ứng mở cửa.

### Ví dụ Việt Nam (1 phút)

Một nhà đầu tư đặt lệnh mua cổ phiếu VCB lúc 10:00: lệnh vào phiên khớp lệnh liên tục và có thể khớp ngay nếu có người bán ở giá đó. Nếu đặt lúc 12:00 (nghỉ trưa), lệnh chờ đến 13:00. Còn giá đóng cửa của VCB hôm nay chỉ được xác định sau phiên ATC.

### Tương tác (1 phút)

**Câu hỏi nhanh:** Giá đóng cửa trên sàn HOSE được xác định ở phiên nào?

- A. ATO
- B. Khớp lệnh liên tục buổi sáng
- C. Nghỉ trưa
- D. ATC

**Đáp án: D.** Phiên ATC từ 14:30 đến 14:45 xác định giá đóng cửa.

**Việc nhỏ trên app:** mở biểu đồ một mã và nhìn cây nến ngày gần nhất: đó là kết quả của cả phiên.

## 2.3 Các loại lệnh: LO, ATO, ATC, MP

### Khái niệm (3 phút)

Đặt lệnh là nói với sàn: "tôi muốn mua hoặc bán cổ phiếu này, với số lượng này, ở điều kiện này". Điều kiện chính là **loại lệnh**. Bốn loại thường gặp ở HOSE:

- **LO (Limit Order, lệnh giới hạn):** bạn chọn mức giá. Lệnh mua LO chỉ khớp ở giá bạn đặt hoặc thấp hơn, lệnh bán LO chỉ khớp ở giá bạn đặt hoặc cao hơn. Nếu chưa ai khớp, lệnh nằm chờ trong sổ lệnh.
- **ATO:** lệnh đặt để khớp ở phiên mở cửa, theo giá mở cửa.
- **ATC:** lệnh đặt để khớp ở phiên đóng cửa, theo giá đóng cửa.
- **MP (Market Price, lệnh thị trường):** khớp ngay ở giá tốt nhất đang có trong phiên liên tục. Phần chưa khớp sẽ bị hủy hoặc chuyển thành lệnh giới hạn tùy quy định của sàn.

Điểm khác biệt cần nhớ:

- **LO cho bạn kiểm soát giá nhưng không chắc khớp.**
- **ATO, ATC, MP gần như chắc khớp nhưng bạn không biết trước giá chính xác.**

Người mới thường bắt đầu với LO vì dễ kiểm soát giá nhất. Hãy kiểm tra kỹ **mã, số lượng, giá** trước khi bấm gửi, vì lệnh đã khớp không thể hủy.

### Ví dụ Việt Nam (1 phút)

Giả sử FPT đang có giá 100.000 đồng. Bạn đặt lệnh mua LO 100 cổ phiếu ở 99.000 đồng. Nếu giá không xuống tới 99.000 trong ngày thì lệnh không khớp. Còn nếu bạn đặt mua ATC, lệnh sẽ khớp theo giá đóng cửa, dù cao hay thấp hơn mức bạn tưởng.

### Tương tác (1 phút)

**Câu hỏi nhanh:** Bạn muốn mua và chỉ chấp nhận trả tối đa một mức giá do bạn chọn. Chọn lệnh nào?

- A. LO
- B. ATO
- C. ATC
- D. MP

**Đáp án: A.** Lệnh LO cho bạn đặt giá, đổi lại có thể không khớp.

**Việc nhỏ trên app:** vào Đầu tư giả lập, đặt thử một lệnh LO mua một mã bất kỳ, rồi xem lệnh ở Sổ lệnh.

## 2.4 Giá tham chiếu, giá trần và giá sàn

### Khái niệm (3 phút)

Mỗi sáng, sàn đặt một mức giá "mốc" cho từng cổ phiếu, gọi là **giá tham chiếu**. Thông thường đó là giá đóng cửa của phiên trước.

Trong ngày, giá chỉ được dao động trong một biên quanh mốc đó:

- **Giá trần** là mức cao nhất được phép.
- **Giá sàn** là mức thấp nhất được phép.

Biên độ khác nhau theo sàn: **HOSE ±7%, HNX ±10%, UPCoM ±15%.**

Biên độ giống như lan can để giá không biến động quá mạnh chỉ trong một phiên. Trên bảng giá điện tử, màu sắc thường là:

- **Tím:** giá trần.
- **Xanh lơ:** giá sàn.
- **Vàng:** giá tham chiếu.
- **Xanh lá:** giá cao hơn tham chiếu.
- **Đỏ:** giá thấp hơn tham chiếu.

Giá trần và giá sàn cũng được làm tròn theo **bước giá** của sàn (bài 2.5), nên con số thực tế có thể lệch đôi chút so với phép nhân thuần túy.

Cổ phiếu đóng cửa ở giá trần với nhiều lệnh mua chờ nghĩa là phía mua đang rất mạnh, và ngược lại với giá sàn. Nhưng đó chỉ là mô tả trạng thái, không phải dự báo ngày mai.

### Ví dụ Việt Nam (1 phút)

Giả sử FPT (HOSE) đóng cửa hôm qua ở 100.000 đồng. Hôm nay giá tham chiếu là 100.000 đồng, giá trần là 107.000 đồng và giá sàn là 93.000 đồng. Lệnh mua cao hơn 107.000 đồng sẽ không được sàn nhận.

### Tương tác (1 phút)

**Câu hỏi nhanh:** Cổ phiếu HOSE có giá tham chiếu 50.000 đồng. Giá trần là bao nhiêu?

- A. 51.500 đồng
- B. 53.500 đồng
- C. 55.000 đồng
- D. 57.500 đồng

**Đáp án: B.** 50.000 nhân 1,07 bằng 53.500 đồng.

**Việc nhỏ trên app:** mở một mã VN30 và tìm giá tham chiếu cùng biên độ của sàn mã đó.

## 2.5 Lô giao dịch, bước giá và T+2

### Khái niệm (3 phút)

Ba quy tắc nhỏ nhưng đặt lệnh sai là bị từ chối ngay.

**1. Lô giao dịch.** Ở HOSE, lệnh thường phải là bội số của **100 cổ phiếu** (gọi là lô chẵn). Lệnh từ 1 đến 99 cổ phiếu là **lô lẻ**, giao dịch riêng và thường khó khớp hơn.

**2. Bước giá.** Giá đặt lệnh phải nằm trên các mức cách nhau một khoảng cố định. Ở HOSE với cổ phiếu:

- Giá dưới 10.000 đồng: bước giá 10 đồng.
- Từ 10.000 đến dưới 50.000 đồng: bước giá 50 đồng.
- Từ 50.000 đồng trở lên: bước giá 100 đồng.

Nghĩa là cổ phiếu 60.000 đồng chỉ có thể đặt ở 60.000, 60.100, 60.200, không có mức 60.050.

**3. T+2.** Cổ phiếu mua ngày T (ngày giao dịch) về tài khoản sau **hai ngày làm việc**, gọi là T+2. Khi cổ phiếu chưa về, bạn chưa thể bán chúng. Tiền bán cổ phiếu cũng về theo chu kỳ tương tự.

Với bước giá và lô chẵn, tiền tối thiểu để mua một lô là số cổ phiếu nhân giá. Ví dụ 100 cổ phiếu ở 50.000 đồng cần 5.000.000 đồng, chưa tính phí.

### Ví dụ Việt Nam (1 phút)

Giả sử một cổ phiếu HOSE có giá 25.000 đồng. Bước giá là 50 đồng nên bạn đặt được 25.000 hoặc 25.050, nhưng không đặt được 25.020. Bạn mua 100 cổ phiếu hôm thứ Hai, theo T+2 thì đến thứ Tư cổ phiếu mới về tài khoản để bán (không tính ngày nghỉ).

### Tương tác (1 phút)

**Câu hỏi nhanh:** Cổ phiếu HOSE giá 60.000 đồng. Mức giá nào đặt lệnh hợp lệ?

- A. 60.050 đồng
- B. 60.020 đồng
- C. 60.100 đồng
- D. 60.075 đồng

**Đáp án: C.** Từ 50.000 đồng trở lên bước giá là 100 đồng.

**Việc nhỏ trên app:** trong Đầu tư giả lập, thử đặt giá không đúng bước giá và đọc thông báo từ chối.
