---
paths:
  - "wyckoff/portfolio.py"
  - "wyckoff/alerts.py"
  - "wyckoff/scanner.py"
  - "wyckoff/billing.py"
  - "wyckoff/payments.py"
  - "wyckoff/db.py"
  - "wyckoff/migrate.py"
  - "wyckoff/web/**"
  - "scripts/send_alerts.py"
  - "scripts/scan_market.py"
---

# Dữ liệu cục bộ, quyền riêng tư và thao tác ra ngoài

## Dữ liệu danh mục là thông tin riêng

- Số lượng, giá vốn, số tiền, lãi lỗ chỉ nằm trong `data/portfolio.db` (đã gitignore) hoặc Postgres của server, và trả về giao diện. Không ghi `WYCKOFF_DATABASE_URL` (có mật khẩu) ra log hay thông báo lỗi: dùng `Database.describe()`.
- Không gửi dữ liệu danh mục cho LLM: không đưa vào payload, prompt hay `/api/ask`.
- Tin Telegram (`alerts.py::format_message`) không chứa số lượng, giá vốn hay số tiền; chỉ có mã, trạng thái quy tắc và ngưỡng giá người dùng cần đối chiếu.
- Không ghi dữ liệu danh mục vào log, `output/`, tên file hay tham số URL.
- Không commit file trong `data/` hay file `.env`; token Telegram đọc từ `.env` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).

## Schema (SQLite và Postgres, `wyckoff/db.py`, docs/database.md)

- Bảng tạo trong bước 1 của `MIGRATIONS` mỗi module, bằng `CREATE TABLE IF NOT EXISTS`. Cột mới là một bước mới `add_column_step(...)` (kiểm tra cột rồi `ALTER TABLE ... ADD COLUMN ... NOT NULL DEFAULT ...` với giá trị mặc định giữ hành vi cũ); không sửa bước đã phát hành.
- SQL phải chạy trên cả hai loại database: tham số `?`, `conn.insert` để lấy id, `{id}`/`{real}` trong câu tạo bảng, `BIGINT` cho số có thể vượt 2^31, cột trùng từ khóa viết trong ngoặc kép. Store mới thêm test vào `tests/test_database.py` (fixture `any_db`).
- Không xóa, đổi tên hay đổi kiểu cột, không `DROP TABLE`: dữ liệu người dùng phải còn nguyên sau khi cập nhật code.
- Có test migrate từ schema cũ khi thêm cột (tạo DB kiểu cũ trong `tmp_path`, mở bằng code mới, kiểm tra dữ liệu còn).

## Thao tác có tác động ra ngoài

- Route gửi Telegram, bắt đầu quét và các thao tác tương tự nhận thân JSON có `confirm: Literal[True]` (xem `SendAlert`, `StartScan` trong `app.py`). Thân JSON bắt buộc để trang web khác không gửi được yêu cầu nếu không qua CORS; không đổi sang query string hay form.
- Script có tác động ra ngoài có chế độ `--dry-run` chỉ in kết quả; giữ chế độ này khi sửa script.
- Cảnh báo chỉ gửi khi trạng thái thay đổi so với lần báo trước (`alert_state`); không làm mất cơ chế chống gửi trùng.

## Nội dung

- Chỉ mô tả trạng thái và quy tắc người dùng đặt đã đạt hay chưa. Không xếp hạng "mã tốt nhất", không khuyến nghị mua bán, kể cả trong tin Telegram và kết quả quét.

## Đăng nhập và tài khoản (`wyckoff/web/auth.py`, docs/accounts.md)

- Dữ liệu người dùng (danh mục, quy tắc, cảnh báo, bộ lọc, gói, đồng ý) luôn lọc theo tài khoản của phiên: route dùng `my_portfolio()`, `my_scans()`, `current_user()`; store dùng `for_user`. Bảng mới chứa dữ liệu người dùng phải có `user_key` và test chéo hai người dùng (`tests/test_accounts.py`).
- Đăng ký, gửi lại link, quên mật khẩu không được lộ email nào đã có tài khoản (cùng phản hồi, email gửi ở nền). Route tài khoản mới phải có giới hạn tần suất.
- Token xác minh, đặt lại mật khẩu chỉ lưu bản băm, dùng một lần, có hạn; không ghi token ra log trừ `LogMailer` khi chưa cấu hình SMTP (chỉ dùng khi phát triển).
- Route mới dưới `/api/*` mặc định bị khóa khi chưa đăng nhập. Không thêm vào `PUBLIC_PATHS` (`app.py`) route nào trả dữ liệu (ngoại lệ: webhook thanh toán có chữ ký chỉ trả `{"success": true}`; các route tài khoản trong `ACCOUNT_PATHS` có giới hạn tần suất); `test_every_route_locked_except_public` phải luôn xanh.
- Không ghi mật khẩu, chuỗi băm hay token phiên vào log, thông báo lỗi, payload LLM hay tin Telegram. `data/auth.db` chỉ lưu bản băm của token.
- `serve.py` giữ mặc định `127.0.0.1`; lắng nghe địa chỉ khác thì bắt buộc đã đặt tài khoản (`WYCKOFF_AUTH_REQUIRED`). Không nới điều kiện này.
- Đăng nhập nhận thân JSON, cookie giữ `HttpOnly` và `SameSite=Lax`.

## Gói đăng ký và thanh toán (`wyckoff/billing.py`, `wyckoff/payments.py`)

- Chỉ cộng hạn trong `BillingStore.apply_payment`, sau khi cổng kiểm chữ ký (`parse_webhook`) và số tiền khớp đơn; thông báo lặp không cộng lần hai. Không thêm đường cộng hạn nào khác ngoài `grant` (script cộng tay).
- Giai đoạn 1 chỉ `make_gateway("sandbox")`; không nới để thu tiền thật trước giai đoạn 3.
- Không lưu, ghi log hay trả về khóa API, checksum key của cổng. Người dùng chỉ đọc được đơn và phiếu thu của chính mình.
- Hạn dùng tính theo giờ Việt Nam qua `now` truyền vào `BillingStore`; test dùng đồng hồ cố định.
