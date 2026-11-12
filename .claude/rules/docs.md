---
paths:
  - "docs/**"
  - "README.md"
  - "CLAUDE.md"
---

# Tài liệu

## Định dạng

- Viết tiếng Việt, giữ thuật ngữ Wyckoff tiếng Anh (SC, AR, Spring, SOS, LPS, UTAD...). Số và ngày theo kiểu Việt Nam: `1.725,36`, `06/11/2026`.
- Các file trong `docs/` và `README.md` dùng CRLF: sửa bằng script thì giữ nguyên kiểu xuống dòng (đọc và ghi ở chế độ nhị phân; `sed -i` trong Git Bash làm mất `\r`).
- Câu ngắn, nói thẳng điều cần biết; con số trong tài liệu phải lấy từ kết quả chạy thật, ghi kèm ngày và lệnh/script đã dùng.

## Roadmap (`docs/roadmap.md`)

- Mỗi tính năng một dòng trong bảng, có số `#` cố định (không đánh số lại). Thiết kế và kết quả để ở file riêng rồi dẫn link.
- Tính năng mới: trình bày kế hoạch hoặc mockup để người dùng duyệt **trước khi code**.
- PR hoàn thành tính năng nào thì chuyển dòng đó sang mục "Đã xong" với cột Hoàn thành (dd/mm/yyyy) và PR (link đầy đủ `https://github.com/trungvdn/wyckoff-agent/pull/N`). Hoàn thành một phần thì thu hẹp dòng còn lại thay vì xóa.
- Không sửa mục "Nguyên tắc" trừ khi người dùng yêu cầu.

## Tài liệu theo tính năng

- Đổi giao diện hoặc API thì cập nhật `docs/handoff-dashboard.md` (đặc tả và bảng API) trong cùng thay đổi; lọc cổ phiếu: `docs/screener.md`; cảnh báo: `docs/alerts.md`; khóa học: `docs/course.md`; triển khai: `docs/deploy.md`.
- Đổi logic sự kiện, giai đoạn hay đánh giá lại thì cập nhật `docs/event-definitions.md`, `docs/stage-definitions.md`, `docs/revision-rules.md`.
- File `docs/h*-preregistration.md` là bản chốt trước khi chạy: không sửa quy tắc sau khi đã có kết quả, chỉ thêm phần kết quả hoặc ghi chú có ngày.
- Thêm lệnh, module hay quy ước quan trọng thì cập nhật `CLAUDE.md` hoặc rule tương ứng trong `.claude/rules/`.
