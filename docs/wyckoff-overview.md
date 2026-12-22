# Toàn cảnh Wyckoff

Trang `/toan-canh-wyckoff` (#106, giai đoạn 2; menu Công cụ) cho thấy mỗi mã đang ở đâu trong chu kỳ Wyckoff và mã nào vừa đổi trạng thái. Từ đây bấm một mã để mở [Hồ sơ Wyckoff](wyckoff-reading.md).

Trang chỉ mô tả trạng thái. Thứ tự trong một vùng là thanh khoản, không phải thứ hạng, và không có gợi ý mua bán hay vùng mua của hệ thống.

## Dữ liệu

`GET /api/wyckoff/overview` (`wyckoff/cycle_map.py`) đọc hai lượt quét mới nhất của [Lọc cổ phiếu](screener.md#chạy-quét), không phân tích lại. VN-Index đọc từ `cache/`, cắt tới phiên của lượt quét.

- **Vùng:** `zone_of` xếp theo nhóm giai đoạn, trạng thái và pha của dòng quét. Accumulation tách theo pha B, C, D; pha E của Accumulation và Re-accumulation chung một vùng; Markdown tách chờ xác nhận và đã xác nhận. Nền chưa rõ phía nào nằm ở dải Chưa phân định bên dưới bản đồ.
- **Đường cong** là sơ đồ minh họa, không phải giá của mã nào.
- **Phạm vi:** mặc định mã giao dịch từ 10 tỷ đồng mỗi phiên (trung bình 20 phiên, `LIQUID_BN`), hoặc tất cả.
- **Câu tóm tắt:** phía giảm giá gồm Markdown và Re-distribution; đang xây nền gồm Accumulation, trừ pha E.

## Đổi trạng thái

Một mã được tính khi đổi vùng hoặc đổi pha so với lượt quét liền trước. Mã không có phiên mới ở lượt này thì bỏ qua.

Hai lượt quét chỉ được so khi chạy cùng bộ quy tắc. Sửa engine hoặc ngưỡng làm nhiều mã đổi nhãn dù giá không đổi: ngày 22/12/2026, so hai lượt khác bản engine thì 262 trên 407 mã đổi pha, quét lại hai phiên đó bằng cùng một bản thì chỉ 43 mã đổi trạng thái. Vì vậy mỗi lượt quét lưu dấu bộ quy tắc ở cột `scans.engine` (`engine_id` trong `wyckoff/scanner.py`: băm mã nguồn engine và cấu hình, trừ nguồn dữ liệu). Khác dấu, hoặc lượt cũ chưa có dấu, thì trang nói chưa so sánh được và có lại từ lượt kế tiếp. Thêm file quyết định giai đoạn hay pha thì bổ sung vào `_ENGINE_FILES`.

## Kế hoạch của bạn

Cột phải liệt kê kế hoạch đã lưu ở Hồ sơ Wyckoff cùng kết quả lần kiểm sau phiên gần nhất (`plans` của API, [chi tiết](wyckoff-reading.md#lưu-và-báo-tin)). Hạng không có `wyckoff_reading` chỉ nhận số kế hoạch đang giữ.

## Phân quyền

| Hạng | Nhận được |
|---|---|
| Không giới hạn số mã xem mỗi ngày | Mọi mã, danh sách đổi trạng thái |
| Có `analysis_max` (bản miễn phí) | Số mã từng vùng, tên các mã đã xem hôm nay, số mã đổi trạng thái (không có tên) |
| Chỉ mở mã DEMO | 403 `demo_only` |

Server không gửi tên các mã bị ẩn, để bản đồ không thành đường vòng qua giới hạn số mã xem mỗi ngày. Mở bản đồ không tính lượt xem.
