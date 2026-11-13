# Gói đăng ký

Roadmap #35. Người dùng đăng ký gói ngày, tháng hoặc năm, xem hạn dùng, gia hạn, thanh toán bằng mã VietQR và xem phiếu thu.

Trạng thái ngày 12/11/2026, giai đoạn 1:

- Chỉ chạy **cổng giả lập** (`sandbox`). Không có tiền thật, mã QR không quét được bằng ứng dụng ngân hàng.
- Chưa có đăng ký tài khoản (#34). Gói gắn với tài khoản đăng nhập duy nhất (`WYCKOFF_AUTH_USER`); chưa bật đăng nhập thì là tài khoản `local`.
- Chưa chặn trang theo gói. Việc đó thuộc #36, dùng hàm `BillingStore.has_active_plan(user)`. Riêng hạn mức hỏi Agent đã theo gói từ #41 (13/11/2026, [llm-usage.md](llm-usage.md)).

## Thành phần

| File | Vai trò |
|---|---|
| `config/plans.yaml` | Danh sách gói: `id`, `name`, `days`, `price` (đồng, đã gồm thuế), `enabled` |
| `wyckoff/billing.py` | `BillingStore` (Postgres, docs/database.md): người dùng, đơn, các khoảng hạn dùng, phiếu thu, nhật ký thông báo thanh toán; quy tắc cộng hạn |
| `wyckoff/payments.py` | Cổng thanh toán: `SandboxGateway` (giả lập), `PayOSGateway` (chưa bật), kiểm tra chữ ký thông báo |
| `wyckoff/web/app.py` | Các route `/api/billing`, `/api/orders`, `/api/payments/webhook`, `/api/invoices` |
| `web/app/goi-dang-ky/` | Trang Gói dịch vụ và trang phiếu thu |
| `scripts/grant_plan.py` | Cộng hạn bằng tay từ dòng lệnh; trên giao diện dùng nút Gia hạn ở trang quản trị ([admin.md](admin.md)) |

## Quy tắc

**Hạn dùng.**
- Tính theo ngày lịch, giờ Việt Nam. Ngày hết hạn được dùng trọn ngày, tới 23:59.
- "Còn N ngày" có tính cả hôm nay. Từ 3 ngày trở xuống thì trạng thái là "Sắp hết hạn".

**Gia hạn.**
- Gói còn hạn: khoảng mới bắt đầu từ ngày sau ngày hết hạn, nên không mất ngày nào. Ví dụ đang hết hạn 27/11/2026, mua thêm gói tháng thì hạn mới là 27/12/2026.
- Gói đã hết hạn hoặc chưa có gói: tính từ ngày thanh toán.
- Không tự động trừ tiền. Người dùng chủ động gia hạn.

**Đơn.**
- Mỗi đơn chốt số tiền theo giá gói lúc tạo. Đổi giá trong `plans.yaml` không ảnh hưởng đơn đã tạo.
- Mã đơn là số `YYYYMMDDNNNN`, hiển thị dạng `DH-20261112-0001`. Nội dung chuyển khoản là `DH202611120001`: không dấu, không chứa thông tin cá nhân.
- Mã QR có hiệu lực 15 phút, sau đó đơn chuyển sang "Hết hạn QR".
- Tạo đơn mới thì đơn đang chờ của cùng người dùng bị hủy, để mỗi lúc chỉ có một mã QR còn hiệu lực.
- Tạo đơn cần thân JSON `{confirm: true}`.

**Ghi nhận thanh toán.** Chỉ cộng hạn khi cổng gửi thông báo có chữ ký HMAC-SHA256 hợp lệ và số tiền đúng bằng số tiền của đơn. Kết quả xử lý mỗi thông báo được ghi vào bảng `payment_events`:

| Kết quả | Xử lý |
|---|---|
| `credited` | Cộng hạn, tạo phiếu thu |
| `duplicate` | Cổng gửi lại thông báo cho đơn đã trả: không cộng thêm |
| `amount_mismatch` | Số tiền lệch: không cộng, đơn giữ trạng thái chờ |
| `unknown_order`, `wrong_gateway` | Bỏ qua |

Hai thông báo đến cùng lúc cho một đơn không cộng hạn hai lần, vì phần ghi chạy trong một giao dịch `BEGIN IMMEDIATE`. Đơn đã hết hạn QR hoặc đã hủy mà tiền vẫn về đúng số thì vẫn cộng hạn, vì người dùng đã trả tiền.

**Phiếu thu.**
- Số `HD-<năm>-<6 số>`, đánh tăng dần trong năm.
- Ghi nội dung gói, thời hạn, số tiền, mã giao dịch của cổng.
- Đây là chứng từ nội bộ, chưa phải hóa đơn điện tử theo Nghị định 123/2020. Hóa đơn điện tử thuộc giai đoạn 3.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `WYCKOFF_PLANS` | `config/plans.yaml` | Danh sách gói, và hạn mức hỏi Agent theo gói (`ask_quota`, [llm-usage.md](llm-usage.md)) |
| `WYCKOFF_PAYMENT_GATEWAY` | `sandbox` | Cổng thanh toán. Giai đoạn 1 chỉ nhận `sandbox`: đặt `payos` thì máy chủ không khởi động |
| `WYCKOFF_PUBLIC_URL` | `http://localhost:3000` | Địa chỉ giao diện, để cổng chuyển người dùng về sau khi trả tiền |

`plans.yaml` sai định dạng (thiếu trường, `days` hoặc `price` không dương, trùng `id`, không còn gói nào bật) thì `serve.py` báo lỗi một dòng và không khởi động. Giá trong file hiện là giá ví dụ: ngày 15.000 đ, tháng 199.000 đ, năm 1.990.000 đ.

## Cổng giả lập (`sandbox`)

- Không gọi mạng. Khóa ký sinh ngẫu nhiên mỗi lần khởi động máy chủ.
- Nút "Giả lập đã thanh toán" (`POST /api/orders/{id}/simulate-paid`) dựng một thông báo giống cổng thật, ký bằng khóa đó rồi cho đi qua đúng đường kiểm tra chữ ký và cộng hạn như webhook thật.
- Route này trả 404 khi dùng cổng thật.

## PayOS (chưa bật)

`PayOSGateway` làm theo tài liệu PayOS. Phần này chưa chạy thử với tài khoản thật, vì máy phát triển không truy cập được `payos.vn`. Test chỉ kiểm tra cách tính chữ ký.

- **Tạo link:** `POST https://api-merchant.payos.vn/v2/payment-requests` với header `x-client-id`, `x-api-key`. Chuỗi ký là `amount=…&cancelUrl=…&description=…&orderCode=…&returnUrl=…`, ký HMAC-SHA256 bằng checksum key. Kết quả nhận về gồm `checkoutUrl` và `qrCode`.
- **Webhook:** xếp các khóa của `data` theo bảng chữ cái, nối `k=v` bằng `&` (giá trị rỗng ghi `''`), ký HMAC-SHA256 bằng checksum key rồi so với `signature`.
- **Để bật ở giai đoạn 3:**
  1. Sửa `make_gateway` để nhận `payos`, đọc `WYCKOFF_PAYOS_CLIENT_ID`, `WYCKOFF_PAYOS_API_KEY`, `WYCKOFF_PAYOS_CHECKSUM_KEY` từ `.env`.
  2. Đăng ký địa chỉ webhook `https://<tên miền>/api/payments/webhook` với PayOS.
  3. Chạy thử một giao dịch nhỏ.
  4. Đối chiếu chuỗi ký với tài liệu mới nhất của PayOS.

## Bảo mật

- `/api/payments/webhook` là route duy nhất của tính năng này mở khi chưa đăng nhập, vì cổng gọi về không có cookie. Route chỉ nhận thông báo có chữ ký đúng, sai thì trả 400. Kết quả luôn là `{"success": true}`, không lộ dữ liệu đơn.
- Các route khác bị khóa như mọi `/api/*`. Người dùng chỉ thấy đơn và phiếu thu của chính mình.
- Không lưu hay ghi log khóa API, checksum key. `payment_events` chỉ lưu mã đơn, số tiền, mã tham chiếu và kết quả.

## Cộng hạn bằng tay

```bash
python scripts/grant_plan.py                        # hạn dùng của mọi tài khoản đã có
python scripts/grant_plan.py admin month            # cộng một gói tháng cho admin
python scripts/grant_plan.py admin day --days 7     # cộng 7 ngày
python scripts/grant_plan.py local month --dry-run  # chỉ in hạn mới
```

Cộng bằng tay theo cùng quy tắc nối tiếp hạn dùng, ghi nguồn là `manual`, không tạo đơn hay phiếu thu.

## Còn lại

- Đăng ký nhiều tài khoản (#34). Bảng `users` hiện chỉ có tên đăng nhập, #34 mở rộng tiếp.
- Chặn tính năng theo gói (#36). Doanh thu và gia hạn bằng tay đã có ở trang quản trị ([admin.md](admin.md)).
- Chọn cổng thật và thu tiền thật, hóa đơn điện tử: giai đoạn 3.
- Chuyển sang Postgres cùng các DB khác (#39).
