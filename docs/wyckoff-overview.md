# Toàn cảnh Wyckoff

Trang `/toan-canh-wyckoff` (#106, giai đoạn 2; menu Công cụ) cho thấy mỗi mã đang ở đâu trong chu kỳ Wyckoff và mã nào vừa đổi trạng thái. Từ đây bấm một mã để mở trang [Phương pháp Wyckoff](handoff-dashboard.md#trang-phương-pháp-wyckoff).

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

## Tỷ lệ giai đoạn

Hai phần cuối trang (#7, 25/12/2026) đọc `GET /api/wyckoff/breadth` (`wyckoff/stage_breadth.py`). Trang tải riêng phần này: lỗi thì báo tại chỗ kèm nút thử lại, bản đồ vẫn dùng được. Cả hai theo phạm vi mã chọn ở đầu trang.

**Tỷ lệ mã theo xu hướng, 250 phiên.** Vẽ dưới đường VN-Index cùng trục ngày, ba nhóm: Markup, Markdown, trong range hoặc chưa rõ xu hướng.

- Nguồn là nhật ký giai đoạn của engine (`result.stages.series`), nhãn của một phiên chỉ dùng dữ liệu tới phiên đó (`test_khong_nhin_truoc`).
- Mỗi lượt quét đủ mã tính lại cả 250 phiên bằng một bộ quy tắc rồi thay toàn bộ bảng `stage_days`, nên không bị gãy khi engine đổi giữa hai lượt. Lượt quét bằng `--symbols` hoặc bị dừng giữa chừng thì không ghi. Ghi lịch sử lỗi không làm mất lượt quét.
- Mã không giao dịch ở một phiên thì giữ nhãn phiên trước, giống bản đồ. Phạm vi thanh khoản tính theo trung bình 20 phiên tới từng phiên. Mã đã hủy niêm yết không có trong `cache/` nên không được đếm ở các phiên cũ.
- Nhật ký chưa xét thêm cấu trúc như thẻ Giai đoạn nên có thể lệch vài mã: phiên 25/12/2026 nhật ký có 198 mã Markdown, lượt quét có 192, trên 407 mã (`scripts/scan_market.py --no-update`).

**Giai đoạn theo ngành.** 24 ngành của `config/sectors.yaml` và nhóm Khác, đếm từ lượt quét mới nhất. Thanh ghi số mã, không ghi %, vì nhiều ngành chỉ có vài mã. RS 60, RS 20 là thay đổi của ngành trừ VN-Index, tính bằng điểm % trên mọi mã của ngành, cùng cách tính với bản đồ sức mạnh ngành ở trang Thị trường (`market_structure.sector_rs`). Người dùng tự chọn cách sắp; bảng không xếp hạng ngành. Phần Ngành của `/thi-truong` có link tới bảng này (`#nganh`).

Sau khi đưa bản này lên server, biểu đồ 250 phiên trống tới lượt quét kế tiếp. Muốn có ngay thì chạy `python scripts/scan_market.py --no-update` trong container `api`.

## Kế hoạch của bạn

Cột phải liệt kê kế hoạch đã lưu ở [Kế hoạch của bạn](wyckoff-reading.md#kế-hoạch-của-bạn) cùng kết quả lần kiểm sau phiên gần nhất (`plans` của API, [chi tiết](wyckoff-reading.md#lưu-và-báo-tin)). Hạng không có `wyckoff_reading` chỉ nhận số kế hoạch đang giữ.

## Phân quyền

| Hạng | Nhận được |
|---|---|
| Không giới hạn số mã xem mỗi ngày | Mọi mã, danh sách đổi trạng thái, tỷ lệ 250 phiên, bảng theo ngành |
| Có `analysis_max` (bản miễn phí) | Số mã từng vùng, tên các mã đã xem hôm nay, số mã đổi trạng thái (không có tên), tỷ lệ 250 phiên |
| Chỉ mở mã DEMO | 403 `demo_only` |

Server không gửi tên các mã bị ẩn, để bản đồ không thành đường vòng qua giới hạn số mã xem mỗi ngày. Bảng theo ngành cũng bị ẩn vì lý do đó: ngành chỉ có một, hai mã thì số đếm cho biết luôn giai đoạn của từng mã. Mở bản đồ không tính lượt xem.
