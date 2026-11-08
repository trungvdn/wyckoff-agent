---
paths:
  - "wyckoff/portfolio.py"
  - "wyckoff/alerts.py"
  - "wyckoff/scanner.py"
  - "wyckoff/web/**"
  - "scripts/send_alerts.py"
  - "scripts/scan_market.py"
---

# Dữ liệu cục bộ, quyền riêng tư và thao tác ra ngoài

## Dữ liệu danh mục là thông tin riêng

- Số lượng, giá vốn, số tiền, lãi lỗ chỉ nằm trong `data/portfolio.db` (đã gitignore) và trả về giao diện cục bộ.
- Không gửi dữ liệu danh mục cho LLM: không đưa vào payload, prompt hay `/api/ask`.
- Tin Telegram (`alerts.py::format_message`) không chứa số lượng, giá vốn hay số tiền; chỉ có mã, trạng thái quy tắc và ngưỡng giá người dùng cần đối chiếu.
- Không ghi dữ liệu danh mục vào log, `output/`, tên file hay tham số URL.
- Không commit file trong `data/` hay file `.env`; token Telegram đọc từ `.env` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).

## Schema SQLite

- Bảng tạo bằng `CREATE TABLE IF NOT EXISTS`. Cột mới thêm theo mẫu sẵn có trong `portfolio.py`: kiểm tra bằng `PRAGMA table_info`, rồi `ALTER TABLE ... ADD COLUMN ... NOT NULL DEFAULT ...` với giá trị mặc định giữ hành vi cũ.
- Không xóa, đổi tên hay đổi kiểu cột, không `DROP TABLE`: dữ liệu người dùng phải còn nguyên sau khi cập nhật code.
- Có test migrate từ schema cũ khi thêm cột (tạo DB kiểu cũ trong `tmp_path`, mở bằng code mới, kiểm tra dữ liệu còn).

## Thao tác có tác động ra ngoài

- Route gửi Telegram, bắt đầu quét và các thao tác tương tự nhận thân JSON có `confirm: Literal[True]` (xem `SendAlert`, `StartScan` trong `app.py`). Thân JSON bắt buộc để trang web khác không gửi được yêu cầu nếu không qua CORS; không đổi sang query string hay form.
- Script có tác động ra ngoài có chế độ `--dry-run` chỉ in kết quả; giữ chế độ này khi sửa script.
- Cảnh báo chỉ gửi khi trạng thái thay đổi so với lần báo trước (`alert_state`); không làm mất cơ chế chống gửi trùng.

## Nội dung

- Chỉ mô tả trạng thái và quy tắc người dùng đặt đã đạt hay chưa. Không xếp hạng "mã tốt nhất", không khuyến nghị mua bán, kể cả trong tin Telegram và kết quả quét.
- Chưa có xác thực (roadmap #10): không thêm route lộ dữ liệu danh mục ra ngoài máy và không đổi `serve.py` sang lắng nghe `0.0.0.0` mặc định.
