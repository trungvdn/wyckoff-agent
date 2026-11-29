---
name: biz-sequence
description: Phân tích codebase và vẽ sơ đồ tuần tự (Mermaid Sequence Diagram) cho luồng xử lý logic nghiệp vụ, bao gồm cả luồng chính (Happy Path) và các nhánh ngoại lệ/lỗi. Sử dụng khi người dùng yêu cầu vẽ luồng API, service, hoặc tài liệu hóa nghiệp vụ.
---

# Hướng dẫn vẽ Sequence Diagram Nghiệp Vụ

Khi được yêu cầu vẽ sơ đồ xử lý cho một nghiệp vụ hoặc endpoint, hãy thực hiện tuần tự các bước sau:

## Bước 1: Truy vết Codebase (Trace Logic)
1. Tìm điểm khởi đầu (Controller, Route, Consumer, Cronjob) mà người dùng chỉ định.
2. Lần theo toàn bộ lời gọi hàm qua các tầng: `Middleware/Validation` -> `Service` -> `Repository/Database` -> `External API / Message Queue`.
3. Ghi nhận đầy đủ các điều kiện rẽ nhánh (`if/else`, `try/catch`, throw exception, rollback transaction).

## Bước 2: Quy chuẩn hóa thành phần (Participants)
Khai báo `participant` ở đầu sơ đồ theo thứ tự từ trái sang phải (từ tác nhân ngoài vào sâu trong hệ thống):
- `actor User` (hoặc Client/Webhook)
- `participant API` (Controller/Gateway)
- `participant Service` (Tên cụ thể của từng Service nghiệp vụ)
- `participant DB@{ "type": "database" }` (cho PostgreSQL/MySQL/Redis...; cú pháp Mermaid 11 trở lên)
- `participant MQ@{ "type": "queue" }` (cho Kafka/RabbitMQ/BullMQ...; cú pháp Mermaid 11 trở lên)
- Không dùng `database DB` hay `queue MQ`: Mermaid không có từ khóa này và sẽ báo lỗi cú pháp.
- `participant Ext` (Bên thứ 3 như Payment Gateway, Email...)

## Bước 3: Quy tắc trình bày Mermaid (Chống lỗi & Dễ đọc)
1. **Đánh số thứ tự:** Luôn bật `autonumber` ở dòng đầu tiên dưới `sequenceDiagram` để dễ đối chiếu từng bước.
2. **Phân nhóm luồng bằng khối chuẩn:**
   - Dùng `alt [Điều kiện thành công]` và `else [Điều kiện lỗi]` cho các nhánh rẽ chính.
   - Dùng `opt [Điều kiện]` cho các bước xử lý phụ (ví dụ: gửi thông báo, ghi log).
   - Dùng `par` ... `and` ... `end` nếu hệ thống chạy bất đồng bộ song song (`Promise.all`, goroutines...).
3. **Định dạng mũi tên:**
   - Gọi đồng bộ (Request): `->>`
   - Phản hồi (Response): `-->>`
   - Bắn event bất đồng bộ (Async/Queue): `-)`
4. **Quy tắc chống lỗi cú pháp (Bắt buộc):**
   - Đặt nội dung message trong dấu ngoặc kép hoặc tránh dùng các ký tự đặc biệt như `;`, `#`, `{`, `}` trực tiếp trong nhãn mũi tên.
   - Nếu tên hàm hoặc payload quá dài, chỉ ghi tên hành động nghiệp vụ ngắn gọn + tên hàm chính trong ngoặc đơn. Ví dụ: `Service->>DB: Kiểm tra tồn kho (checkStock)`
   - Dùng `Note over A,B: ...` để giải thích các quy tắc nghiệp vụ quan trọng (VD: công thức tính tiền, thời gian cache TTL).

## Bước 4: Cấu trúc đầu ra
Xuất kết quả vào file Markdown (mặc định trong thư mục `docs/flows/<ten-nghiep-vu>.md` hoặc hiển thị trực tiếp nếu được yêu cầu) gồm 3 phần:
1. **Tóm tắt nghiệp vụ:** 3–5 gạch đầu dòng mô tả mục tiêu, input, output.
2. **Sơ đồ Sequence Diagram:** Khối code ```mermaid ... ``` hoàn chỉnh.
3. **Bảng mã lỗi / Edge cases:** Liệt kê ngắn gọn các trường hợp lỗi đã xử lý trong luồng.
