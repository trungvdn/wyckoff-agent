# Việc hằng ngày của người vận hành (giai đoạn beta)

Danh sách ngắn để làm mỗi ngày trong lúc beta kín. Tiêu đề viết gọn; việc dài hoặc phức tạp có link sang tài liệu. Lịch Google gửi nhắc lúc **07:00** mỗi ngày với bản tóm tắt này (cùng link). Việc theo phiên giao dịch chỉ làm ngày có phiên (thứ Hai – thứ Sáu, trừ ngày lễ ở `config/holidays.yaml`).

Đường dẫn bên dưới là link GitHub (repo `trungvdn/wyckoff-agent`, nhánh `main`).

## Sáng (trước 09:00)

| # | Việc | Chi tiết |
|---|---|---|
| 1 | Trả lời góp ý mới | Trang Góp ý `/quan-tri/gop-y`, trả lời trong 24 giờ. [feedback.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/feedback.md) |
| 2 | Job đêm chạy đúng chưa | Quét, cảnh báo, sao lưu, đồng bộ giá. [monitoring.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/monitoring.md#job-chạy-đúng-giờ) |
| 3 | Cảnh báo hệ thống và chi phí | Telegram của đội, trần LLM ngày. [monitoring.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/monitoring.md#chi-phí), [llm-usage.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/llm-usage.md) |
| 4 | Giá cập nhật tới phiên trước | Ngày có phiên. [data-source.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/data-source.md) |

## Sau phiên (15:30 – 17:30, ngày có phiên)

| # | Việc | Chi tiết |
|---|---|---|
| 5 | Đối chiếu khớp lệnh hôm nay | `paper_verify.py --days 1` trên VM, lệch thì ghi lại. [paper-trading.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/paper-trading.md#đối-chiếu-độ-đúng) |
| 6 | Xem phễu và nhắn người kẹt | Workbook Hành vi người dùng. [beta-test-script.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/beta-test-script.md#cho-người-điều-phối) |
| 7 | Giải đấu xếp hạng 17:00 | `rank` chạy không lỗi. [contests.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/contests.md#lịch-trên-vm) |

## Cuối ngày

| # | Việc | Chi tiết |
|---|---|---|
| 8 | Ghi lỗi và việc tồn | Lỗi mới thành việc có mã; việc chưa xong chuyển ngày mai |
| 9 | Phản hồi người thử còn treo | Không để quá 24 giờ |

## Khi có sự cố

Làm theo [runbook.md](https://github.com/trungvdn/wyckoff-agent/blob/main/docs/runbook.md); không chờ tới 07:00 hôm sau.

## Lịch nhắc

Sự kiện lặp hằng ngày 07:00 (giờ Việt Nam), nhắc đúng giờ, nội dung là bảng việc trên rút gọn. Sửa danh sách ở đây thì cập nhật mô tả sự kiện lịch cho khớp.
