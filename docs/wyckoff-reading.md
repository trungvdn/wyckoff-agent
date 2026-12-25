# Hồ sơ Wyckoff

Roadmap #106, mockup duyệt ngày 22/12/2026. Trang `/co-phieu/<mã>/ho-so`, mở từ menu Công cụ, mục Phương pháp Wyckoff. Trang dạy cách đọc một mã theo trình tự của khóa Wyckoff, rồi đặt hai kế hoạch cạnh nhau: của hệ thống và của người dùng. Trang biểu đồ cũ `/co-phieu/<mã>` giữ nguyên, mở bằng nút "Biểu đồ đầy đủ".

Mã nguồn: `wyckoff/web/reading.py` (nội dung), `wyckoff/position_size.py` (khối lượng), `web/components/reading/` (giao diện), `web/lib/reading.ts` (kiểu dữ liệu), `tests/test_reading.py`.

## Nguyên tắc

- **Lớp chỉ ghi nhận:** dựng từ view model của `/api/analysis`, không đổi pha, điểm tin cậy hay backtest, không gọi LLM. Mọi con số do code tính.
- **Không look-ahead:** kết luận chỉ dùng nến tới phiên cuối. Phần "các phiên sau đó" của một nến là nhìn lại, giao diện ghi rõ.
- **Hai cách hiểu:** bước nào chưa rõ thì ghi cả cách hiểu theo cầu, theo cung và bằng chứng nào phân định.
- **Các ngưỡng dưới đây là đề xuất, chưa qua kiểm định placebo.** Không dùng chúng làm tín hiệu ở nơi khác.

## Sáu bước

Mỗi bước có `lean`: -1 nghiêng về cung, 0 chưa rõ, 1 nghiêng về cầu.

| Bước | Trả lời câu hỏi | Quy tắc |
|---|---|---|
| 1. Bối cảnh | Trước nền giá đi đâu, chỉ số chung ra sao | Dấu của tổng ba phần: xu hướng trước nền, xu hướng VN-Index, sức mạnh so với VN-Index trong 60 phiên (từ ±3%) |
| 2. Cấu trúc | Nền đang ở pha nào, sự kiện nào đã có | Sự kiện quyết định đã xác nhận gần nhất: Spring, Test, SOS, LPS thuộc cầu; UT, UTAD, SOW, LPSY thuộc cung |
| 3. Cung cầu | Bên nào tốn ít sức hơn | Sóng đảo chiều khi giá đóng cửa đi ngược 3 ATR. So quãng đường trên cùng khối lượng của sóng lên và sóng xuống gần nhất (lệch từ 1,5 lần), và các đợt thủng hỗ trợ có giữ được đáy không |
| 4. Nỗ lực và kết quả | Khối lượng lớn có đẩy được giá không | Từng phiên: nỗ lực là khối lượng so với trung bình 20 phiên (lớn từ 1,5; nhỏ tới 0,7), kết quả là quãng đường đóng cửa so với biên độ trung bình (lớn từ 1; nhỏ tới 0,5). Kết luận theo các phiên khối lượng lớn trong 10 phiên gần nhất |
| 5. Composite Man | Dấu vết khớp với vai gom hay vai xả | Mỗi vai bốn dấu vết, lệch từ 2 dấu vết mới kết luận |
| 6. Quyết định | Mức nào làm nhận định đổi | Mức xác nhận là phiên SOS, mức bác bỏ là mức vô hiệu của engine. Luôn để `lean` bằng 0: người dùng tự quyết định |

### Chu kỳ trước đó (bước Bối cảnh)

Bước 1 mở ở biểu đồ VN-Index. Nút Chu kỳ trước chuyển sang các nền đã qua và nhịp giá giữa chúng, để biết nền hiện tại xuất hiện sau điều gì. Biểu đồ vẽ đường giá đóng cửa với khung từng nền; danh sách bên cạnh có cùng số thứ tự, bấm để làm nổi. Tính ở `_history` trong `wyckoff/web/reading.py`, kết cục từng nền lấy từ `range_outcome` trong `wyckoff/web/viewmodel.py`.

| Tên | Quy tắc |
|---|---|
| Tích lũy, Tái tích lũy, Phân phối, Tái phân phối | Cấu trúc đại diện của nền ở lớp đánh giá lại, từ mức đang hình thành trở lên |
| Tích lũy (Tái tích lũy) thất bại | Không còn cấu trúc nào; phía cầu từng đạt mức đang hình thành rồi giá thoát xuống, hoặc từng được xác nhận rồi giá thoát lên nhưng không giữ được |
| Phân phối (Tái phân phối) thất bại | Không còn cấu trúc nào; phía cung từng đạt mức đang hình thành rồi giá thoát lên |
| Nền chưa rõ loại | Các trường hợp còn lại |
| Markdown, Markup kéo dài | Các nền nối nhau thấp dần (cao dần) từ 3% mỗi bậc; dài từ 60 phiên (12 tuần) và có nền đi ngang giữa đường hoặc đi được 20%. Giá trả lại quá nửa đợt thì tính lại từ cực trị ngược chiều |
| Nhịp giảm, Nhịp tăng | Đợt ngắn hoặc nhỏ hơn mức trên |

Nhịp giữa hai nền dưới 10 phiên và dưới 8% thì bỏ qua; đi rồi về mỗi chiều từ 10% thì tách đôi; thay đổi dưới 3% ghi là giằng co. Hiện ít nhất bốn nền gần nhất, hoặc cả đợt xu hướng, tối đa bảy nền. Tên nền là nhãn hồi cứu, không dùng cho backtest. Nền hiện tại không ghi tên vì thuộc bước Cấu trúc. Các ngưỡng là đề xuất, chưa kiểm định.

Chế độ **Tự đọc trước**: người dùng chọn cầu, cung hay chưa rõ ở từng bước rồi mới thấy đáp án; hai kế hoạch hiện khi xong năm bước đầu.

Khung tuần: đủ sáu bước, chữ "phiên" đổi thành "tuần", không có vùng mua của hệ thống và chưa có dữ liệu chỉ số ở bước 1.

## Kế hoạch của hệ thống

Các mức giá tính bằng quy tắc cố định từ hỗ trợ, kháng cự của nền, giống nhau cho mọi người dùng, không biết vốn hay vị thế của ai. Mức giá làm tròn theo bước giá của sàn.

| Kiểu | Vùng mua | Cắt lỗ | Điều kiện |
|---|---|---|---|
| Mua ở Spring (pha C) | Từ hỗ trợ tới hỗ trợ + 1 ATR | Dưới đáy Spring 0,5 ATR | Spring được xác nhận; giá đóng cửa từ hỗ trợ trở lên; Test có khối lượng dưới trung bình; chỉ số chung không giảm |
| Mua ở LPS (pha D) | Kháng cự ± 0,5 ATR | Dưới kháng cự 1 ATR | SOS được xác nhận; nhịp lùi có khối lượng thấp hơn phiên SOS; chỉ số chung không giảm |

Hệ thống **không đưa vùng mua**, kèm lý do, khi: khung tuần; chưa có nền hiện tại; giả thuyết tích lũy đã bị bác bỏ hoặc chưa đủ bằng chứng; phía cung đạt nhiều điều kiện hơn phía cầu; mã là chỉ số. Test chỉ tính khi sau Spring, LPS chỉ tính khi sau SOS.

Mỗi kiểu mua hiện kèm kết quả kiểm chứng, kể cả khi bất lợi: mua sau Spring chỉ hơn một phiên khác cùng vị trí trong nền 0,21 điểm % sau 20 phiên, không khác dữ liệu xáo trộn ([kiểm định H10](h10-preregistration.md), từ 25/12/2026 đo đúng quy tắc Spring đang dùng), cú thoát nền quay lại biên cũ gần như dữ liệu ngẫu nhiên. Đổi quy tắc hoặc có số đo mới thì sửa `SPRING_PROOF`, `LPS_PROOF`.

### Bật cho người dùng

Mặc định **chỉ admin** thấy kế hoạch của hệ thống. `WYCKOFF_SYSTEM_PLANS=1` mở cho mọi người dùng có tính năng `wyckoff_reading`. Trước khi bật cần:

1. Rà soát pháp lý. Vùng mua và mức cắt lỗ có thể bị coi là tư vấn đầu tư chứng khoán.
2. Sửa [mien-tru.md](../config/legal/mien-tru.md) và [dieu-khoan.md](../config/legal/dieu-khoan.md). Bản hiện tại ghi dịch vụ không khuyến nghị mua, bán và không đưa ra mục tiêu giá để giao dịch.

## Kế hoạch của bạn

Người dùng nhập giá vào, cắt lỗ (nghìn đồng), vốn (đồng) và mức lỗ chịu được (% vốn). `position_size` trả khối lượng lớn nhất theo lô 100 sao cho lỗ khi bán ở mức cắt lỗ, gồm phí hai chiều và thuế bán của `config/paper.yaml`, không quá mức chịu được, và tiền mua không quá vốn. Kết quả có thêm khoản lỗ nếu giá giảm sàn hai phiên trước khi cổ phiếu về (T+2).

- Vốn là dữ liệu riêng: gửi trong thân JSON, server chỉ tính rồi trả về, không lưu, không ghi log.
- "Lưu kế hoạch" lưu giá vào, cắt lỗ, % lỗ và ba công tắc báo tin theo tài khoản, **không lưu vốn** ([dưới đây](#lưu-và-báo-tin)). Bản nhớ ở `localStorage` của bản trước chỉ dùng để điền sẵn ô nhập khi tài khoản chưa có kế hoạch, lưu xong thì xóa.
- "Thử bằng vốn ảo" mở phiếu lệnh Đầu tư giả lập với mã và giá đã điền.

### Lưu và báo tin

`wyckoff/reading_plans.py`: bảng `user_wyckoff_plans` (mỗi tài khoản, mỗi mã một dòng, tối đa `PLAN_MAX` = 50 mã) và `user_wyckoff_plan_events` (tin chờ gửi ra Telegram, email). Chỉ số không lập được kế hoạch.

Lúc lưu, server ghi mốc xác nhận của cấu trúc (bước Quyết định, khung ngày), giai đoạn, pha và bộ quy tắc đọc biểu đồ (`engine_id`). `scripts/send_alerts.py` (16:25) kiểm lại từng kế hoạch ở phiên mới nhất và chỉ báo khi **chuyển** trạng thái so với lần kiểm trước:

| Công tắc | Báo khi |
|---|---|
| Đóng cửa trên mốc xác nhận | Đóng cửa vượt mốc, trước đó chưa vượt |
| Đóng cửa dưới mức cắt lỗ | Đóng cửa xuống dưới mức, trước đó chưa dưới |
| Giai đoạn hoặc pha thay đổi | Vùng của chu kỳ hoặc pha khác lần kiểm trước (cùng cách so với [Toàn cảnh](wyckoff-overview.md#đổi-trạng-thái)) |

- Chỉ dùng nến đã đóng cửa. Kế hoạch lưu khi giá đã ở dưới mức thì không báo mức đó cho tới khi giá quay lên rồi xuống lại.
- Lưu lại mà giá vào và cắt lỗ như cũ (đổi công tắc, % lỗ, mốc xác nhận) thì giữ mốc so sánh và tin chờ gửi. Đổi giá vào hoặc cắt lỗ là kế hoạch mới.
- Bộ quy tắc vừa đổi thì không báo đổi pha, chỉ lấy trạng thái mới làm mốc.
- Giá cũ bị điều chỉnh (cổ tức, chia tách; đóng cửa của ngày lưu lệch từ 0,5%) thì các mức nhân cùng tỷ lệ.
- Tin ghi vào chuông cho mọi tài khoản có kế hoạch, và vào mục "📐 KẾ HOẠCH CỦA BẠN" của tin Telegram, email nếu có kênh nhận. Gửi lỗi thì lần chạy sau gửi lại, quá 3 ngày thì thôi.
- Tin chỉ có mã, giá đóng cửa và mức cần đối chiếu; không có giá vào, % lỗ hay vốn. Vùng mua của hệ thống không vào tin.
- Hết hạn gói: kế hoạch được giữ nhưng không kiểm, không báo; có gói lại thì kiểm tiếp so với lần kiểm cuối. Mã `DEMO` lưu được ở mọi hạng, còn báo tin cần `wyckoff_reading`.

## API và phân quyền

| Route | Nội dung |
|---|---|
| `GET /api/analysis/{mã}/reading?tf=1D\|1W` | Sáu bước, biểu đồ, giả thuyết, nhật ký, kế hoạch của hệ thống. Tính lượt xem mã như `/api/analysis` |
| `POST /api/analysis/{mã}/position-size` | Thân `{entry, stop, capital_vnd, risk_pct}`; cắt lỗ không thấp hơn giá vào thì trả 422 |
| `PUT /api/analysis/{mã}/plan` | Lưu kế hoạch của mình, thân `{entry, stop, risk_pct, notify_confirm, notify_stop, notify_change}`; gửi thừa trường (ví dụ vốn) trả 422, quá 50 mã trả 409 |
| `DELETE /api/analysis/{mã}/plan` | Xóa kế hoạch của mình, kể cả khi hết hạn gói; chưa có thì 404 |

Kế hoạch đã lưu nằm ở `my_plan` của route đọc hồ sơ và `plans` của `/api/wyckoff/overview`.

Bước 1 và 2 mở cho mọi hạng. Bước 3 tới 6 và hai kế hoạch cần tính năng `wyckoff_reading` (`config/plans.yaml`); bản miễn phí nhận `locked: true` và server không gửi phần bị khóa, gồm cả hai giả thuyết, nhật ký, độ tin cậy và câu kết luận ở tiêu đề. `plans_open` cho biết vùng mua của hệ thống đã mở chưa. Mã `DEMO` mở đủ cho mọi hạng.

## Chưa làm

- Nêu kế hoạch đã lưu trong Chính sách quyền riêng tư (`config/legal/quyen-rieng-tu.md`), làm cùng lần rà soát pháp lý; câu "tin Telegram chỉ gồm mã và trạng thái quy tắc" ở đó cũng cần thêm giá đóng cửa và mức cắt lỗ người dùng tự lưu.
- Chốt khi rà soát pháp lý: ô cắt lỗ được điền sẵn mức của hệ thống (khi `plans_open`), người dùng lưu nguyên thì mức đó thành mức của họ và có thể xuất hiện trong tin gửi cho họ.
- Kiểm định placebo cho các ngưỡng của sáu bước.
