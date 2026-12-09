# Lộ trình chiến lược ra mắt Mamola

Ngày soạn: 01/12/2026. Chép từ bản trên claude.ai; cột **Xong** ở các bảng công việc dùng để đánh dấu khi hoàn thành (☐ chưa xong, ☑ đã xong, kèm ngày và PR nếu có).

## Tổng quan

Mamola ra mắt qua 4 giai đoạn, mỗi giai đoạn chỉ mở cổng sang giai đoạn sau khi đạt tiêu chí đo được, không theo ngày cố định. Thứ tự ưu tiên xuyên suốt: niềm tin trước, tăng trưởng sau.

Mamola là nền tảng **giáo dục và phân tích** cổ phiếu Việt Nam theo Wyckoff: khóa học, phân tích tự động, Đầu tư giả lập, giải đấu, Hành trình đầu tư, cảnh báo. Mamola **không giữ tiền, không khớp lệnh thật, không khuyến nghị mua bán**. Vì vậy khung pháp lý xoay quanh Luật Chứng khoán (ranh giới với tư vấn đầu tư), dữ liệu cá nhân, thương mại điện tử và thanh toán gói, chứ không phải giấy phép của NHNN hay quỹ lưu ký như một ví hoặc công ty chứng khoán.

**Cách đọc mức độ ưu tiên**

| Mức độ | Nghĩa | Quy tắc |
| --- | --- | --- |
| Must-have | Thiếu thì không được chuyển giai đoạn | Chặn cổng, có người chịu trách nhiệm và hạn |
| Nice-to-have | Làm tăng kết quả rõ rệt nhưng không chặn cổng | Làm khi còn nguồn lực, cắt đầu tiên khi trễ |
| Not needed / Future | Chưa cần ở giai đoạn này | Ghi lại để không bàn lại, xem xét ở giai đoạn sau |

**Bốn giai đoạn**

| Giai đoạn | Thời lượng đề xuất | Mục tiêu một câu | Cổng sang giai đoạn sau |
| --- | --- | --- | --- |
| 1. Tiền ra mắt | 8–10 tuần | Hệ thống ổn, 200–300 người được mời dùng thử thật | Không còn lỗi nghiêm trọng 2 tuần liền, D7 retention ≥ 30% |
| 2. Ra mắt mềm | 3–4 tháng | Chiếm ngách sinh viên và nhân viên văn phòng mới học đầu tư | 3.000 người dùng hoạt động tuần, ≥ 3% trả phí, CAC dưới mục tiêu |
| 3. Bùng nổ | 4–6 tuần chiến dịch | Tạo sự kiện truyền thông quanh giải đấu và mùa học | Hệ thống chịu tải đỉnh, tỷ lệ kích hoạt không giảm khi lượng mới tăng |
| 4. Sau ra mắt | Liên tục | Giữ chân, tăng doanh thu mỗi người, tối ưu chi phí | Đánh giá theo quý |

Cổng chưa đạt thì ở lại giai đoạn hiện tại và sửa điểm nghẽn, không đẩy tiếp theo lịch.

## Thời gian và chi phí ước tính

Từ nay tới hết đợt bùng nổ mất khoảng 11 tháng (12/2026 – 10/2027) và tốn khoảng **225–575 triệu đồng**, trong đó riêng giai đoạn 3 đã chiếm khoảng 70%. Sau ra mắt, chi phí duy trì khoảng 30–85 triệu đồng mỗi tháng. Doanh thu cần để hòa vốn nằm ở mục Doanh thu và hoàn vốn ngay bên dưới.

**Lịch dự kiến**

| Giai đoạn | Thời gian dự kiến | Ghi chú |
| --- | --- | --- |
| 1. Tiền ra mắt | 12/2026 – 02/2027 (khoảng 2,5 tháng) | Tết Nguyên đán 2027 rơi vào đầu tháng 2, tính thêm 1–2 tuần nghỉ |
| 2. Ra mắt mềm | 03/2027 – 06/2027 (4 tháng) | Mục 2.0 pháp lý trong 2–4 tuần đầu |
| 3. Bùng nổ | 07/2027 – 10/2027 (chuẩn bị 6–8 tuần, chiến dịch 6–8 tuần) | Giải đấu mùa 1 mở cùng đầu năm học, tháng 9 |
| 4. Sau ra mắt | Từ 11/2027 | Đánh giá theo quý |

**Chi phí theo giai đoạn** (triệu đồng; giai đoạn 4 tính mỗi tháng)

| Hạng mục | GĐ1 (2,5 tháng) | GĐ2 (4 tháng) | GĐ3 (4 tháng) | GĐ4 (mỗi tháng) |
| --- | --- | --- | --- | --- |
| Claude Code (500.000 đ/tháng) | 1,25 | 2 | 2 | 0,5 |
| Azure: VM và Postgres | 0–0,3 | 4–10 | 12–21 | 3–6 |
| API LLM (Claude, Gemini) | 1–2 | 5–10 | 10–25 | 4–10 |
| Email, tên miền, công cụ thiết kế và dựng video | 0,3–0,5 | 2–3 | 3–4 | 1–2 |
| Pháp lý: luật sư, nhãn hiệu, thể lệ giải | 0 | 20–35 | 5–10 | 0–2 |
| KOC, KOL, workshop câu lạc bộ | 0 | 30–75 | 50–150 | 10–25 |
| Quảng cáo trả phí | 0 | 0–10 | 50–150 | 10–30 |
| Giải đấu, PR, sự kiện | 0 | 0 | 15–40 | 3–5 |
| Quà cảm ơn người phỏng vấn beta, hỗ trợ khách hàng tạm thời | 3–4 | 0 | 10–20 | 0–6 |
| **Tổng** | **5–8** | **65–145** | **155–420** | **30–85** |

Giả định:

- Chưa tính lương, thời gian của đội và khoản thu.
- Hạ tầng hiện chạy trên Azure for Students: VM B2ats\_v2 và Postgres B1ms có 750 giờ miễn phí mỗi tháng trong 12 tháng. Vì thế giai đoạn 1 gần như không tốn tiền máy chủ. Từ giai đoạn 2 nhiều khả năng phải nâng cấu hình (VM hiện chỉ có 1 GB RAM), và hết năm miễn phí thì trả đủ.
- Chi phí LLM bị chặn bởi trần `WYCKOFF_LLM_DAILY_BUDGET_USD`. Mức đề xuất: 1 USD/ngày ở giai đoạn 1, 3 USD/ngày ở giai đoạn 2, 6–10 USD/ngày khi chạy chiến dịch, sau đó đặt theo doanh thu. Quy đổi 1 USD ≈ 26.000 đ.
- Giải thưởng là ngày dùng gói, không tốn tiền mặt. Khoản tiền trong bảng là cúp, vật phẩm và tổ chức.
- Phí PayOS tính theo phần trăm doanh thu, nên chưa đưa vào bảng.
- Không làm kiểm thử xâm nhập (Nice-to-have, khoảng 30–60 triệu). Nếu làm thì cộng vào giai đoạn 3.
- Chưa rõ: phí dữ liệu thị trường DNSE khi số người dùng tăng. Cần hỏi DNSE trước giai đoạn 2.

Hai khoản có biên độ rộng nhất là KOL và quảng cáo ở giai đoạn 3. Nên chốt trần theo CAC đo được ở giai đoạn 2, không chốt trước.

## Chi phí server theo số người dùng

Chi phí server tăng theo bậc, chậm hơn số người dùng: từ khoảng 0,65 triệu đồng/tháng với 500 người dùng hoạt động (MAU) lên 14–23 triệu với 100.000 MAU. Chi phí trên mỗi người giảm từ trên 1.000 đ xuống khoảng 150–300 đ/tháng, tức 5–8% ARPU cơ sở 4.000 đ.

| MAU | Người dùng cùng lúc giờ cao điểm | Cấu hình Azure | Chi phí (USD/tháng) | Chi phí (triệu đồng/tháng) | Mỗi người dùng (đ/tháng) |
| --- | --- | --- | --- | --- | --- |
| ≤ 500 | \~50 | VM B2ats\_v2 (2 vCPU, 1 GB RAM), Postgres B1ms, ổ 32 GB (cấu hình hiện tại) | \~25 (0 trong năm Azure for Students) | \~0,65 | ≥ 1.300 |
| 500–5.000 | 50–500 | VM B2s (2 vCPU, 4 GB), Postgres B1ms lên B2s, ổ 64 GB | 60–100 | 1,6–2,6 | 500–3.200 |
| 5.000–30.000 | 500–3.000 | VM B2ms (2 vCPU, 8 GB) hoặc 2 VM, Postgres General Purpose D2ds\_v5, ổ 128 GB, sao lưu giữ lâu hơn | 150–250 | 3,9–6,5 | 130–1.300 |
| 30.000–100.000 | 3.000–10.000 | 2–3 VM B4ms sau Load Balancer, Postgres D4ds\_v5 có bản dự phòng (HA), bộ nhớ đệm Redis | 550–900 | 14–23 | 140–770 |

Mỗi bậc gồm VM, Postgres, ổ đĩa, sao lưu, băng thông ra và giám sát. Không gồm API LLM, email và phí dữ liệu DNSE (đã tính riêng ở bảng chi phí). Người dùng cùng lúc giả định bằng khoảng 10% MAU.

Vì sao tăng chậm hơn số người:

- Phân tích Wyckoff được cache theo mã và khung thời gian, nên tải tăng theo số mã được xem, không theo số người.
- Nến realtime dùng một kết nối WebSocket chung tới DNSE cho mọi người xem.
- Khớp lệnh giả lập chạy sau phiên (15:10, 16:40), mỗi mã tải nến phút một lần.

Những chỗ tải dồn lên là giờ giao dịch 9:00–15:00, lúc khớp lệnh sau phiên và giờ lễ trao giải. Nút thắt đầu tiên là 1 GB RAM của VM hiện tại.

Nâng bậc khi một trong ba điều kiện kéo dài quá một tuần: RAM của VM trên 80%, thời gian phản hồi p95 trên 1 giây trong giờ giao dịch, hoặc CPU của Postgres trên 70%.

Giá trên là giá tham khảo tôi nhớ, chưa tra bảng giá. Vùng eastasia thường đắt hơn vùng Mỹ 10–20%, nên cần kiểm lại bằng Azure Pricing Calculator. Mua trước VM 1 năm (Reserved Instance) giảm khoảng 30–40% khi tải đã ổn định.

Theo bảng này, dòng Azure của giai đoạn 3 đã được nâng từ 8–16 lên 12–21 triệu. Phần tổng, bảng lãi lỗ và biểu đồ đã cập nhật theo.

## Doanh thu và hoàn vốn

Mỗi người dùng hoạt động trong tháng (MAU) mang về khoảng **2.900–5.150 đ/tháng**, từ gói trả phí và hoa hồng mở tài khoản chứng khoán (affiliate). Ở kịch bản cơ sở, Mamola thu hồi vốn khoảng 4–5 tháng sau khi vào giai đoạn 4, nếu giữ được 20.000 MAU. Điều kiện sống còn là không để chi phí giai đoạn 3 chạm mức cao trong khi doanh thu mỗi người dùng chỉ ở mức thấp.

**Doanh thu mỗi người dùng hoạt động mỗi tháng (ARPU)**

| Nguồn | Cách tính | Thận trọng | Mục tiêu |
| --- | --- | --- | --- |
| Gói trả phí | Tỷ lệ MAU trả phí × 73.000 đ (70% gói tháng 79.000 đ, 30% gói năm 790.000 đ chia 12, trừ phí cổng thanh toán) | 3% → 2.190 đ | 5% → 3.650 đ |
| Affiliate | Tỷ lệ MAU mở tài khoản thật qua link đối tác trong tháng × 150.000 đ mỗi tài khoản | 0,5% → 750 đ | 1% → 1.500 đ |
| **Cộng** |  | **\~2.900 đ** | **\~5.150 đ** |

Kịch bản cơ sở lấy ARPU 4.000 đ và chi phí ở giữa khoảng.

**Người dùng dự kiến và mức cần để hòa vốn từng giai đoạn**

| Giai đoạn | MAU dự kiến | MAU trung bình cần để doanh thu bù chi phí của giai đoạn | Người trả phí tương ứng (5%) |
| --- | --- | --- | --- |
| 1. Tiền ra mắt | 200–300 | Không đặt, beta miễn phí | 0 |
| 2. Ra mắt mềm | 300 → 6.000, trung bình 3.000 | 3.200–12.500 | 160–630 |
| 3. Bùng nổ | 6.000 → 25.000, trung bình 15.000 | 7.500–36.200 | 375–1.810 |
| 4. Sau ra mắt | 20.000–30.000 | 5.800–29.300 mỗi tháng | 290–1.470 |

**Lãi lỗ theo ba kịch bản** (triệu đồng; giai đoạn 4 tính mỗi tháng với 20.000 MAU)

|  | Mục tiêu | Cơ sở | Thận trọng |
| --- | --- | --- | --- |
| Giả định | Chi phí thấp, ARPU 5.150 đ | Chi phí giữa, ARPU 4.000 đ | Chi phí cao, ARPU 2.900 đ |
| GĐ1 | −5 | −6,5 | −8 |
| GĐ2 (doanh thu − chi phí) | 62 − 65 = −3 | 48 − 105 = −57 | 35 − 145 = −110 |
| GĐ3 (doanh thu − chi phí) | 309 − 155 = +154 | 240 − 288 = −48 | 174 − 420 = −246 |
| **Lũy kế hết GĐ3** | **+146** | **−112** | **−364** |
| GĐ4 mỗi tháng | 103 − 30 = +73 | 80 − 57 = +23 | 58 − 85 = −27 |
| Hoàn vốn | Ngay trong GĐ3 | Khoảng 4–5 tháng sau khi vào GĐ4 | Chưa hoàn vốn: cần 29.300 MAU hoặc cắt chi phí |

Khoảng cách giữa các kịch bản mở ra ở giai đoạn 3, nơi chi phí marketing lớn nhất. Vì vậy ngân sách giai đoạn 3 là quyết định quan trọng nhất trong cả lộ trình.

Cách đọc và hành động:

- Hai đòn bẩy mạnh nhất là tỷ lệ trả phí và chi phí marketing giai đoạn 3. Tỷ lệ trả phí từ 3% lên 5% tăng doanh thu gói thêm khoảng 67%.
- Giai đoạn 2 gần như chắc chắn lỗ. Mục đích của nó là đo ARPU và CAC thật, không phải kiếm lời. Ngân sách giai đoạn 3 chỉ chốt khi ARPU đo được ≥ 4.000 đ.
- Quy tắc chi quảng cáo: CAC của một người dùng hoạt động không vượt quá ARPU × số tháng người dùng ở lại trung bình. Ví dụ ARPU 4.000 đ, ở lại 6 tháng thì CAC tối đa 24.000 đ.
- Affiliate không phụ thuộc người dùng trả phí, nhưng chỉ nên mời mở tài khoản khi người dùng đã qua các chặng học cơ bản, đúng tinh thần điểm tốt nghiệp của giai đoạn 4.

Chưa rõ, cần hỏi đối tác: mức hoa hồng thật của DNSE và VPS cho mỗi tài khoản, và điều kiện tính (mở tài khoản hay phải nạp tiền, giao dịch). Con số 150.000 đ ở trên là giả định.

Các con số trong tài liệu là mục tiêu đề xuất để thảo luận, cần chốt lại theo ngân sách và năng lực đội.

## Giai đoạn 1 — Tiền ra mắt (Pre-launch): Beta kín và niềm tin nền tảng

**Chiến lược:** giai đoạn này chỉ mở cho vài trăm người **được mời**, dùng miễn phí, không thu tiền và không quảng bá công khai. Vì vậy chưa cần đầu tư vào hồ sơ pháp lý đầy đủ (luật sư, thông báo website thương mại điện tử, đăng ký nhãn hiệu, trang pháp nhân): các việc đó chuyển sang đầu giai đoạn 2, trước khi mở công khai. Ở đây chỉ giữ phần tối thiểu để người thử yên tâm: họ biết dữ liệu của mình được dùng thế nào, biết Mamola không khuyến nghị mua bán, và sản phẩm chạy ổn. Toàn bộ sức lực dồn vào kiểm lỗi, đo hành vi và hiểu người dùng.

**Cổng sang giai đoạn 2:** không còn lỗi mức nghiêm trọng trong 2 tuần liền; D7 retention của nhóm beta ≥ 30%; ít nhất 40% người thử hoàn thành một bài học và đặt một lệnh giả lập; đã có báo cáo phỏng vấn về nỗi đau và mức giá chấp nhận.

### 1.1 Niềm tin tối thiểu cho nhóm được mời

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☑ 02/12/2026 | Thỏa thuận tham gia beta ngắn gọn: bản dùng thử, có thể lỗi, dữ liệu có thể bị xóa khi hết beta (dùng luồng đồng ý văn bản đã có, `config/legal/*.md` bản nháp là đủ) | Must-have | Người thử đồng ý trước khi dùng |
| ☑ 02/12/2026 | Thông báo quyền riêng tư một trang: thu thập gì, dùng làm gì, ai xem được, xóa theo yêu cầu (Nghị định 13/2023 vẫn áp dụng dù quy mô nhỏ) | Must-have | Đường dẫn trong email mời và chân trang |
| ☑ 02/12/2026 | Dòng miễn trừ "không phải khuyến nghị mua bán" ở trang phân tích, Hỏi Agent, cảnh báo | Must-have | Hiển thị ở mọi nơi có nhận định về mã |
| ☑ 02/12/2026 | Beta miễn phí: tắt thanh toán thật, chỉ dùng cổng giả lập; cấp gói qua mã mời | Must-have | Không phát sinh giao dịch tiền nên chưa cần thủ tục thương mại điện tử |
| ☑ 02/12/2026 | Giải đấu thử trong beta không có giải thưởng (quyết định: giữ giải là ngày dùng gói, không quy ra tiền, nên không coi là khuyến mại) | Must-have | Chưa vướng quy định khuyến mại |
| ☐ | Email mời ghi rõ ai đứng sau Mamola và kênh liên hệ trực tiếp với đội | Nice-to-have | Người thử biết hỏi ai |
| ☐ | Luật sư rà ranh giới tư vấn đầu tư, điều khoản chính thức, thông báo Bộ Công Thương, trang pháp nhân, đăng ký nhãn hiệu, hợp đồng đối tác chứng khoán | Not needed / Future | Chuyển sang mục 2.0, làm trước khi mở công khai |
| ☐ | PCI-DSS, giấy phép tư vấn đầu tư | Not needed / Future | Không cần với mô hình hiện tại |

### 1.2 Bảo mật và vận hành

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☑ 02/12/2026 | Bật xác thực hai lớp bắt buộc cho admin (`WYCKOFF_MFA_ENFORCE=1`), khóa ở Key Vault, không còn bí mật trong file | Must-have | Kiểm tra cấu hình VM đạt |
| ☐ | Sao lưu Postgres tự động và diễn tập khôi phục một lần | Must-have | Biên bản khôi phục, thời gian khôi phục đo được |
| ☑ 02/12/2026 | Rà bảo mật ứng dụng: phân quyền `for_user`, giới hạn tần suất, mã hóa token người dùng | Must-have | Danh sách lỗi đã sửa, không còn lỗi mức cao |
| ☑ 02/12/2026 | Trang trạng thái và quy trình xử lý sự cố (ai trực, báo người dùng thế nào) | Must-have | Runbook một trang |
| ☑ 02/12/2026 | Kiểm thử chịu tải trang Bảng giá, Đầu tư giả lập, job khớp lệnh sau phiên với 300 người đồng thời | Must-have | Thời gian phản hồi p95 và giới hạn đã biết | (đã đo ngày 02/12/2026, xem [loadtest.md](loadtest.md); 1 worker chịu 300 người với p95 30 ms, giới hạn khoảng 500 người)
| ☐ | Kiểm thử xâm nhập bởi bên thứ ba | Nice-to-have | Báo cáo độc lập để công bố khi ra mắt chính thức |
| ☐ | Chứng nhận ISO 27001 | Not needed / Future | Xét khi làm việc với doanh nghiệp hoặc đối tác lớn |

### 1.3 Beta kín (Closed Beta)

Mời 200–300 người theo ba nhóm: người mới học đầu tư (nhóm mục tiêu thật), nhà đầu tư có kinh nghiệm Wyckoff (kiểm chất lượng phân tích), bạn bè trong ngành tài chính và công nghệ (bắt lỗi). Dùng luồng mã mời có sẵn (#98) với `WYCKOFF_INVITE_CAP` để giới hạn số tài khoản.

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Kịch bản kiểm thử theo hành trình chính: đăng ký → bài học đầu → đặt lệnh giả lập → xem kết quả khớp sau phiên → nhận cảnh báo | Must-have | Mỗi người thử đi hết ít nhất một lần ([beta-test-script.md](beta-test-script.md); phễu 5 bước trong Workbook Hành vi người dùng, chờ chạy với người thử thật) |
| ☐ | Kênh báo lỗi trong ứng dụng và nhóm Telegram riêng cho beta (quyết định 09/12/2026: góp ý về Telegram của đội qua `WYCKOFF_FEEDBACK_WEBHOOK_URL`) | Must-have | Mọi lỗi có mã theo dõi, phản hồi trong 24 giờ |
| ☐ | Kiểm tra độ đúng của khớp lệnh giả lập so với dữ liệu phút DNSE, phí, thuế, T+2, điều chỉnh quyền | Must-have | Sai lệch bằng 0 trên mẫu lệnh đối chiếu tay |
| ☐ | Phỏng vấn sâu 15–20 người: hiểu Wyckoff tới đâu, chỗ nào bỏ cuộc, có sẵn lòng trả tiền không | Must-have | Báo cáo tổng hợp nỗi đau và mức giá chấp nhận ([beta-survey.md](beta-survey.md): biểu mẫu Google Forms 17 câu thay phỏng vấn trực tiếp, lấy cả NPS; [beta-interview-guide.md](beta-interview-guide.md) nếu gọi riêng vài người; chờ phản hồi thật) |
| ☐ | Khảo sát NPS cuối beta | Nice-to-have | Điểm NPS và lý do ([beta-survey.md](beta-survey.md) câu 15, 16; [beta-contest-rehearsal.md](beta-contest-rehearsal.md#nps)) |
| ☐ | Giải đấu thử nội bộ với nhóm beta để chạy toàn bộ luồng giải đấu và lễ trao giải | Nice-to-have | Lễ thử chạy trọn 10 phút không lỗi ([beta-contest-rehearsal.md](beta-contest-rehearsal.md): ba lớp thử, lớp A chạy backend 09/12/2026, lớp B, C chờ nhóm beta) |
| ☐ | Ứng dụng di động gốc (iOS, Android) | Not needed / Future | Web trên điện thoại đủ cho beta |

### 1.4 Dashboard theo dõi hệ thống và hành vi người dùng

Hai dashboard tách riêng: **Sức khỏe hệ thống** cho người vận hành, **Hành vi người dùng** cho người làm sản phẩm. Trang quản trị (#42) đã có tài khoản, gói, chi phí LLM và số đo Đầu tư giả lập theo tuần; phần còn thiếu là phễu và nhóm theo tuần.

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☑ 04/12/2026 | Sức khỏe hệ thống: uptime, lỗi 5xx, độ trễ API, job đồng bộ giá, quét, khớp lệnh, cảnh báo chạy đúng giờ hay không | Must-have | Cảnh báo tự động tới người trực khi job trễ hoặc lỗi ([monitoring.md](monitoring.md): cảnh báo Azure, job qua `job_heartbeat.py`) |
| ☑ 04/12/2026 | Chi phí: LLM theo ngày (đã có `llm_usage`), máy chủ, email | Must-have | Trần chi phí ngày và cảnh báo khi vượt 80% ([monitoring.md](monitoring.md#chi-phí): LLM qua `llm_call`, ngân sách tháng Cost Management, đếm email) |
| ☑ 04/12/2026 | Phễu kích hoạt: truy cập → đăng ký → xác minh email → bài học đầu → lệnh giả lập đầu | Must-have | Tỷ lệ rơi từng bước theo tuần ([monitoring.md](monitoring.md#sự-kiện-nghiệp-vụ), Workbook Hành vi người dùng) |
| ☑ 04/12/2026 | Nhóm theo tuần đăng ký (cohort) và D1, D7, D30 retention | Must-have | Bảng cohort cập nhật hằng ngày ([monitoring.md](monitoring.md#sự-kiện-nghiệp-vụ)) |
| ☐ | Bản đồ dùng tính năng: khóa học, phân tích mã, Hỏi Agent, Đầu tư giả lập, Hành trình, giải đấu | Nice-to-have | Biết tính năng nào giữ chân người dùng |
| ☐ | Ghi lại phiên dùng (session replay) | Not needed / Future | Cân nhắc kỹ quyền riêng tư; phỏng vấn đủ thay ở beta |

Dữ liệu hành vi chỉ đếm sự kiện, không chứa số lượng hay giá vốn danh mục, theo nguyên tắc dữ liệu riêng của Mamola.

## Giai đoạn 2 — Ra mắt mềm (Soft Launch): Đánh chiếm thị trường ngách

**Chiến lược:** không đốt tiền quảng cáo đại trà. Tập trung vào **sinh viên năm 3–4 và nhân viên văn phòng 22–30 tuổi** vừa mở tài khoản chứng khoán, có nỗi đau rõ nhất: sợ mất tiền thật khi chưa hiểu thị trường, bị cuốn theo nhóm "phím hàng". Lời hứa của Mamola với họ: *học bài bản, tập với tiền ảo, không ai hô mua bán*. Kênh tăng trưởng chính là nội dung giáo dục, người có uy tín dẫn đường và người dùng mời người dùng.

**Cổng sang giai đoạn 3:** 3.000 người dùng hoạt động tuần; ≥ 3% tài khoản trả phí; D30 retention ≥ 20%; chi phí có một người dùng kích hoạt (CAC) thấp hơn mục tiêu đã chốt; ≥ 30% người dùng mới đến từ giới thiệu hoặc nội dung tự nhiên.

### 2.0 Pháp lý trước khi mở công khai

Làm trong 2–4 tuần đầu giai đoạn 2, trước khi có KOL, quảng bá hay thu tiền.

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Luật sư rà ranh giới "giáo dục, phân tích" với "tư vấn đầu tư chứng khoán" (Luật Chứng khoán 2019), kể cả lời Hỏi Agent và cảnh báo | Must-have | Ý kiến pháp lý bằng văn bản; danh sách câu chữ cấm dùng |
| ☐ | Chốt Điều khoản, Chính sách quyền riêng tư, Miễn trừ trách nhiệm bản chính thức; tuân thủ Nghị định 13/2023 và Luật Bảo vệ dữ liệu cá nhân 2025 | Must-have | Bản có số phiên bản, người dùng đồng ý lại; nút xóa tài khoản chạy được |
| ☐ | Thông báo website thương mại điện tử với Bộ Công Thương trước khi bán gói | Must-have | Logo "Đã thông báo" ở chân trang |
| ☐ | Trang "Về chúng tôi": pháp nhân, mã số thuế, địa chỉ, người đại diện | Must-have | Hiển thị ở web và email |
| ☐ | Thể lệ giải đấu có giải thưởng rà theo quy định khuyến mại | Must-have | Thể lệ được duyệt trước giải đầu tiên có thưởng |
| ☐ | Đăng ký nhãn hiệu Mamola | Nice-to-have | Đơn đã nộp |
| ☐ | Hợp đồng tiếp thị liên kết với công ty chứng khoán đối tác (#87), công bố rõ Mamola nhận hoa hồng | Nice-to-have | Dòng công bố cạnh hộp Mở tài khoản thật |

### 2.1 Định vị và thông điệp

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Chân dung 2 nhóm khách hàng từ phỏng vấn beta: nỗi đau, kênh đọc tin, mức chi trả | Must-have | Hai trang persona |
| ☐ | Bộ thông điệp chính và câu chữ an toàn pháp lý (không "mã tốt nhất", không cam kết lợi nhuận) | Must-have | Tài liệu giọng văn cho mọi kênh và KOL |
| ☐ | Landing page riêng cho từng nhóm, dẫn vào Chơi thử không cần đăng ký (#88) | Must-have | Tỷ lệ từ landing sang Chơi thử đo được |
| ☐ | Gói giá sinh viên (xác minh bằng email trường hoặc thẻ sinh viên) | Nice-to-have | Gói riêng trong `config/plans.yaml` |
| ☐ | Bản tiếng Anh cho nhà đầu tư nước ngoài | Not needed / Future | Xét sau khi thị trường chính ổn |

### 2.2 Hợp tác KOC/KOL tài chính (Finfluencers)

Chọn người làm nội dung thiên về kiến thức, có lịch sử không "lùa gà". Họ dùng Mamola thật trong 2–4 tuần rồi kể lại trải nghiệm, không đọc kịch bản quảng cáo.

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Bộ tiêu chí chọn KOL: lịch sử nội dung, không gọi mã, tương tác thật, tệp người xem đúng ngách | Must-have | Danh sách 20 ứng viên, chọn 5–8 người |
| ☐ | Hợp đồng ghi rõ: nội dung gắn nhãn hợp tác, không hô mua bán, Mamola duyệt câu chữ pháp lý | Must-have | Mẫu hợp đồng được luật sư duyệt |
| ☐ | Link giới thiệu riêng cho từng KOL để đo đăng ký, kích hoạt, trả phí | Must-have | Bảng hiệu quả theo từng người |
| ☐ | Ưu tiên KOC (người dùng thật, 5–50 nghìn người theo dõi) hơn KOL lớn | Must-have | Tỷ lệ chi phí trên người dùng kích hoạt so sánh được |
| ☐ | Livestream "Đọc biểu đồ theo Wyckoff" chung với KOL, dùng công cụ Mamola | Nice-to-have | 1–2 buổi mỗi tháng |
| ☐ | Mời KOL làm giám khảo hoặc khách mời giải đấu | Nice-to-have | Chuẩn bị cho giai đoạn 3 |
| ☐ | Hợp tác KOL lớn trên 1 triệu người theo dõi | Not needed / Future | Để dành cho giai đoạn 3 |

### 2.3 Cộng đồng ngách và nội dung miễn phí

Nội dung kéo người dùng về một cách tự nhiên: mỗi bài là một kiến thức trọn vẹn, cuối bài dẫn vào công cụ trên Mamola. Ở Việt Nam, Facebook Group, TikTok, YouTube, Threads và Zalo hiệu quả hơn Reddit.

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Lịch nội dung đều đặn: video micro-learning khóa Nhập môn (đã có Remotion), bài phân tích pha Wyckoff của VN-Index hằng tuần | Must-have | 3–5 nội dung mỗi tuần |
| ☐ | Kênh TikTok và YouTube Shorts của Mamola với video ngắn 60–90 giây | Must-have | Kênh chạy đều 12 tuần |
| ☐ | Công cụ miễn phí làm "mồi": máy tính lãi kép, tính phí và thuế giao dịch, bảng theo dõi danh mục | Must-have | 2–3 công cụ không cần đăng ký |
| ☐ | Tham gia 10–15 nhóm Facebook đầu tư lớn theo kiểu chia sẻ kiến thức, không spam link | Must-have | Quy tắc đăng bài cho đội nội dung |
| ☐ | Cộng đồng riêng của Mamola (nhóm Facebook hoặc Zalo) do đội quản lý | Nice-to-have | Nơi người dùng hỏi đáp, đội nghe phản hồi |
| ☐ | SEO cho các từ khóa Wyckoff, Spring, SOS, tự học chứng khoán | Nice-to-have | Bài viết trên trang công khai, lượt tìm kiếm tự nhiên tăng |
| ☐ | Podcast dài kỳ | Not needed / Future | Tốn công, hiệu quả chậm |

### 2.4 Hợp tác trường học và câu lạc bộ (đề xuất thêm)

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Liên kết 5–10 câu lạc bộ đầu tư, tài chính ở các trường kinh tế: tài khoản nhóm, buổi workshop | Must-have | Mỗi câu lạc bộ một buổi workshop, có link mời riêng |
| ☐ | Giải đấu đầu tư giả lập giữa các câu lạc bộ (dùng hạ tầng giải đấu #86) | Nice-to-have | Giải nhỏ 4 tuần, thử quy trình trước giai đoạn 3 |
| ☐ | Hợp tác chính thức với khoa, đưa Mamola vào giáo trình | Not needed / Future | Chu kỳ quyết định của trường dài |

### 2.5 Người dùng mời người dùng

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Chương trình giới thiệu: người mời và người được mời đều được cộng ngày dùng gói | Must-have | Hệ số lan truyền đo được (số người mới trên mỗi người dùng) |
| ☐ | Thẻ chia sẻ thành tích Hành trình, giải đấu (đã có `share_cards`) gắn link mời | Must-have | Tỷ lệ bấm từ thẻ chia sẻ |
| ☐ | Bảng xếp hạng người giới thiệu | Not needed / Future | Dễ biến thành spam, xét lại sau |

## Giai đoạn 3 — Bùng nổ (Official Launch): Tạo hiệu ứng truyền thông

**Chiến lược:** dồn lực vào **một sự kiện trung tâm** thay vì rải quảng cáo: Giải đấu Đầu tư giả lập Mamola mùa 1, kéo dài 6–8 tuần, kết thúc bằng lễ trao giải trong hội trường 3D. Giải đấu cho người mới một lý do để tham gia ngay, cho truyền thông một câu chuyện có diễn biến hằng tuần, và cho người chơi lý do mời bạn bè. Mọi hoạt động khác (PR, KOL lớn, quảng cáo trả phí) đều xoay quanh sự kiện này. Chỉ chạy khi giai đoạn 2 đã chứng minh phễu kích hoạt hoạt động: quảng cáo đổ người vào một phễu rò rỉ là đốt tiền.

**Thời điểm đề xuất:** tránh Tết Nguyên đán và mùa thi; hợp nhất là đầu năm học (tháng 9) hoặc sau Tết khi người mới mở tài khoản chứng khoán tăng.

**Thành công khi:** số đăng ký trong 6 tuần gấp 3–5 lần giai đoạn 2; tỷ lệ kích hoạt không giảm quá 5 điểm phần trăm; hệ thống không có sự cố quá 30 phút; ít nhất 10 bài báo hoặc kênh lớn đưa tin.

### 3.1 Sự kiện trung tâm: Giải đấu mùa 1

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Thể lệ, cơ cấu giải, lịch đóng băng bảng xếp hạng, điều kiện nhận giải (đã có khung ở `config/contests.yaml`) được luật sư duyệt | Must-have | Thể lệ công bố trước 2 tuần |
| ☐ | Xếp hạng không chỉ theo lợi nhuận: thêm hạng mục kỷ luật (sụt giảm thấp, tuân thủ quy tắc bán) để không cổ vũ đánh liều | Must-have | Ít nhất 2 hạng mục giải |
| ☐ | Cập nhật diễn biến hằng tuần (top tăng hạng, bài học từ người chơi) trên mạng xã hội, không lộ lệnh hay danh mục | Must-have | Một bản tin mỗi tuần |
| ☐ | Nhà tài trợ giải: công ty chứng khoán đối tác, ứng dụng tài chính | Nice-to-have | 1–2 nhà tài trợ, giảm chi phí giải thưởng |
| ☐ | Lễ trao giải phát trực tiếp với KOL làm khách mời | Nice-to-have | Video lễ cắt thành nội dung ngắn |
| ☐ | Giải đấu nhiều mùa song song theo nhóm trình độ | Not needed / Future | Mở từ mùa 2 nếu mùa 1 thành công |

### 3.2 PR và truyền thông

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Thông cáo báo chí và bộ tài liệu cho báo chí (logo, ảnh giao diện, câu chuyện người sáng lập, số liệu beta) | Must-have | Gửi 20–30 phóng viên mảng tài chính, công nghệ |
| ☐ | Câu chuyện chính: "học đầu tư không cần mất tiền thật", kèm số liệu thật từ beta và giai đoạn 2 | Must-have | Thông điệp thống nhất mọi kênh |
| ☐ | Ra mắt trên các cộng đồng khởi nghiệp, công nghệ Việt Nam | Nice-to-have | Bài giới thiệu, phỏng vấn người sáng lập |
| ☐ | Ra mắt trên Product Hunt | Not needed / Future | Không phải thị trường mục tiêu |

### 3.3 KOL lớn và quảng cáo trả phí

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | 2–3 KOL tài chính lớn tham gia giải hoặc dẫn livestream, chọn theo cùng tiêu chí giai đoạn 2 | Must-have | Mỗi KOL có link riêng, đo hiệu quả |
| ☐ | Quảng cáo trả phí Facebook, TikTok, YouTube nhắm đúng hai nhóm ngách, chỉ cho những thông điệp đã chứng minh hiệu quả ở giai đoạn 2 | Must-have | Ngân sách theo tuần, dừng nhóm quảng cáo có CAC vượt trần |
| ☐ | Quảng cáo Google cho từ khóa học chứng khoán, Wyckoff | Nice-to-have | Thử ngân sách nhỏ, giữ nhóm có lãi |
| ☐ | Quảng cáo ngoài trời, truyền hình | Not needed / Future | Chi phí cao, khó đo |

### 3.4 Sẵn sàng hệ thống và vận hành

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Kiểm thử chịu tải ở 5–10 lần lưu lượng giai đoạn 2, đặc biệt lúc 15:10 khi khớp lệnh và giờ lễ trao giải | Must-have | Kế hoạch tăng cấu hình máy chủ có sẵn |
| ☐ | Trần chi phí LLM và hạn mức hỏi Agent theo gói được rà lại cho lưu lượng mới | Must-have | Không vượt ngân sách ngày |
| ☐ | Đội hỗ trợ khách hàng mở rộng tạm thời, câu trả lời mẫu cho 20 câu hỏi thường gặp | Must-have | Phản hồi trong 4 giờ làm việc |
| ☐ | Bật lại chế độ chơi thử, xem xét tạm bỏ mã mời trong thời gian chiến dịch | Must-have | Quyết định ghi lại trước khi chạy |
| ☐ | Trực ban kỹ thuật 2 tuần đầu chiến dịch | Nice-to-have | Lịch trực rõ ràng |

## Giai đoạn 4 — Sau ra mắt (Post-launch): Giữ chân và tối ưu

**Chiến lược:** sau đợt bùng nổ, phần lớn người mới sẽ rời đi trong 30 ngày nếu không có lý do quay lại. Trọng tâm chuyển từ kéo người mới sang **xây thói quen**: mỗi ngày giao dịch có một việc nhỏ đáng làm trên Mamola (một bài học ngắn, xem lệnh giả lập khớp, cảnh báo sau phiên). Sau đó tối ưu doanh thu bằng giá trị thật, không bằng áp lực. Người dùng đã thành thạo thì được dẫn sang mở tài khoản thật qua đối tác (#87): đó là điểm tốt nghiệp, không phải điểm rời bỏ.

**Chỉ số theo dõi theo quý:** D30 và D90 retention; tỷ lệ người dùng hoạt động ngày trên tháng (DAU/MAU); tỷ lệ chuyển đổi trả phí và gia hạn; doanh thu mỗi người trả phí; tỷ lệ hủy gói hàng tháng; chi phí vận hành mỗi người dùng hoạt động.

### 4.1 Giữ chân và xây thói quen

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Chuỗi email, Telegram theo vòng đời: ngày 1, 3, 7, 14 sau đăng ký, dẫn tới bước tiếp theo trong Hành trình (#95) | Must-have | D7 retention tăng so với nhóm không nhận |
| ☐ | Phát hiện người sắp rời bỏ (7 ngày không vào) và gửi nội dung kéo lại phù hợp chặng đang học | Must-have | Tỷ lệ quay lại đo được |
| ☐ | Giải đấu định kỳ theo mùa (mỗi quý một mùa) | Must-have | Lịch mùa cố định cả năm |
| ☐ | Nội dung mới đều đặn: bài học, video, bản tin pha Wyckoff của thị trường hằng tuần, tóm tắt vĩ mô | Must-have | Lịch xuất bản không gián đoạn |
| ☐ | Phân tích cá nhân hóa cho lệnh giả lập: "lệnh này vào ở pha nào, quy tắc bán có đạt không" | Nice-to-have | Người dùng học từ chính lệnh của mình |
| ☐ | Ứng dụng di động gốc với thông báo đẩy | Nice-to-have | Quyết định dựa trên tỷ lệ dùng web trên điện thoại |
| ☐ | Mạng xã hội nội bộ (bài đăng, theo dõi người khác) | Not needed / Future | Rủi ro biến thành nơi hô mua bán, cần kiểm duyệt lớn |

### 4.2 Tối ưu doanh thu

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Bật thanh toán thật PayOS (`WYCKOFF_PAYMENTS_LIVE=1`) nếu chưa bật từ giai đoạn 2, đối soát hàng ngày | Must-have | Không có đơn lệch tiền |
| ☐ | Thử nghiệm giá và cấu trúc gói (tháng, quý, năm; giới hạn số mã phân tích, lượt hỏi Agent) | Must-have | Một thử nghiệm mỗi tháng, có kết luận |
| ☐ | Nhắc gia hạn và ưu đãi gói năm trước khi hết hạn | Must-have | Tỷ lệ gia hạn tăng |
| ☐ | Doanh thu tiếp thị liên kết mở tài khoản thật qua đối tác, theo dõi trong `referral_clicks` | Nice-to-have | Nguồn thu thứ hai ổn định |
| ☐ | Gói cho doanh nghiệp, câu lạc bộ (nhiều tài khoản, giải đấu riêng) | Not needed / Future | Xét khi có yêu cầu lặp lại |

### 4.3 Tối ưu sản phẩm và vận hành

| Xong | Công việc | Mức độ | Kết quả cần có |
| --- | --- | --- | --- |
| ☐ | Nhịp đánh giá hằng tuần trên dashboard: cohort, phễu, tính năng; mỗi tuần một quyết định | Must-have | Biên bản họp sản phẩm |
| ☐ | Thu phản hồi liên tục: NPS theo quý, phỏng vấn người hủy gói | Must-have | Danh sách lý do hủy xếp theo tần suất |
| ☐ | Tối ưu chi phí: LLM, máy chủ, dữ liệu DNSE theo số người dùng hoạt động | Must-have | Chi phí mỗi người dùng giảm theo quý |
| ☐ | Công bố minh bạch định kỳ: số liệu kiểm định sự kiện Wyckoff (backtest, placebo), điểm mạnh và giới hạn của engine | Nice-to-have | Niềm tin dài hạn, khác biệt với nhóm hô mã |
| ☐ | Thị trường mới, ngôn ngữ mới | Not needed / Future | Sau khi đạt điểm hòa vốn ở Việt Nam |

## Rủi ro và nguyên tắc xuyên suốt

Bốn nguyên tắc áp dụng ở mọi giai đoạn, kể cả với KOL và đối tác:

1. Không khuyến nghị mua bán, không xếp hạng "mã tốt nhất", không cam kết lợi nhuận trong bất kỳ nội dung nào.
2. Dữ liệu danh mục và lệnh của người dùng là thông tin riêng: không dùng cho truyền thông nếu chưa được đồng ý.
3. Thưởng cho việc học và kỷ luật, không thưởng theo lãi lỗ đơn thuần.
4. Chuyển giai đoạn theo số đo, không theo ngày đặt trước.

| Rủi ro | Giai đoạn dễ xảy ra | Cách giảm |
| --- | --- | --- |
| Nội dung của Mamola hoặc KOL bị xem là tư vấn đầu tư không phép | 2, 3 | Giọng văn và danh sách câu cấm, hợp đồng KOL có điều khoản duyệt nội dung |
| Lộ dữ liệu người dùng hoặc token DNSE | Mọi giai đoạn | Hai lớp, mã hóa, kiểm thử xâm nhập, quy trình báo sự cố theo luật dữ liệu cá nhân |
| Hệ thống sập lúc đỉnh chiến dịch | 3 | Kiểm thử chịu tải, kế hoạch tăng máy, trực ban |
| Chi phí LLM tăng vượt doanh thu | 3, 4 | Trần chi phí ngày, hạn mức theo gói, theo dõi chi phí mỗi người dùng |
| Giải đấu cổ vũ đánh liều, ảnh hưởng hình ảnh giáo dục | 3 | Hạng mục kỷ luật, bản tin nhấn mạnh quản trị rủi ro |
| Người dùng mới rời đi nhanh sau chiến dịch | 4 | Chuỗi vòng đời, Hành trình, giải đấu theo mùa |
| Phụ thuộc một nguồn dữ liệu giá (DNSE) | Mọi giai đoạn | Giữ nguồn dự phòng, cảnh báo khi đồng bộ lỗi |

**Câu hỏi cần chốt:**

- [ ] Ngân sách marketing cho giai đoạn 2 và 3, và trần CAC chấp nhận được
- [ ] Bật thanh toán thật từ giai đoạn 2 hay giai đoạn 3
- [ ] Thời điểm mùa giải đấu 1: sau Tết 2027 hay tháng 9/2027
- [ ] Có giữ mã mời trong giai đoạn 3 hay mở đăng ký tự do
