# Thử nắm giữ

Trang `/thu-nam-giu` (#108, menu Công cụ) trả lời một câu: nếu bỏ một số tiền vào một mã rồi giữ một thời gian, thì trong quá khứ phải chịu lỗ tới đâu. Kế hoạch duyệt ngày 24/12/2026, giao diện dựng lại theo mockup `thu-nam-giu-pro` ngày 29/12/2026.

Trang chỉ kể lại chuyện đã xảy ra. Không có dự báo, không xếp hạng mã, không khuyến nghị mua bán.

## Bố cục

| Phần | Nội dung |
|---|---|
| Hàng nhập | Mã cổ phiếu (ô tìm chung), Vốn giả định, Thời gian giữ |
| Khung đầu | Lỗ sâu nhất (trung vị) bằng tiền và %, ba số: tỷ lệ có lãi, lợi nhuận trung vị, tỷ lệ vượt VN-Index |
| Kết quả theo ngày mua | Kết quả cuối kỳ và lỗ sâu nhất của từng ngày mua. Rê chuột chỉ hiện số; bấm, phím mũi tên hoặc nút Tệ nhất, Ở giữa, Tốt nhất, Gần nhất mới chọn ngày |
| Ngưỡng lỗ chịu được | Thanh trượt 5% tới 50%, tỷ lệ đã chạm ngưỡng và kết quả cuối kỳ của các lần đó |
| Diễn biến lần mua đã chọn | Đường của mã, VN-Index, vùng giữa 80% số lần mua, đường ngưỡng lỗ, danh sách số |
| So sánh thời gian giữ | Bấm một hàng để xem cả trang theo kỳ hạn đó. Trên điện thoại bảng kéo ngang, cột đầu đứng yên |
| Khả năng bán ra, Cách đọc kết quả | Mục Lúc muốn bán và Đọc số cho đúng bên dưới |

Nền dãy núi ở `web/public/images/holding-hero.svg`, đổi màu theo giao diện Tối, Sáng.

## Cách tính

`GET /api/stocks/{mã}/holding?sessions=120` (`wyckoff/holding_test.py::holding_view`) đọc giá ngày trong `cache/`, không gọi mạng, không dùng LLM.

- **Một lần mua:** mua ở giá đóng cửa của một phiên, bán ở giá đóng cửa sau đúng N phiên. Lấy mọi phiên trong lịch sử đã đủ N phiên phía sau. N là 20, 60, 120, 250 hoặc 500 phiên (1 tháng tới 2 năm).
- **Chi phí:** phí mua, phí bán và thuế bán theo `config/paper.yaml`, như Đầu tư giả lập. Giá đứng yên thì lần mua lỗ khoảng 0,4%.
- **Lúc lỗ sâu nhất:** mức thấp nhất trong thời gian giữ nếu bán ở giá đóng cửa hôm đó, cũng đã trừ chi phí.
- **So với VN-Index:** cùng ngày mua, ngày bán và chi phí. Phiên VN-Index thiếu dữ liệu thì dùng giá trị liền trước.
- **Đủ dữ liệu:** cần ít nhất 250 ngày mua (`MIN_ENTRIES`), tức N + 250 phiên. Thiếu thì trang nói rõ còn thiếu bao nhiêu phiên. Mã DEMO quá ngắn nên luôn rơi vào trường hợp này.
- **Mức lỗ chịu được:** từ 5% tới 50%, server tính sẵn từng mức: bao nhiêu lần chạm, trong đó bao nhiêu lần về có lãi và bao nhiêu lần vẫn lỗ từ mức đó trở lên lúc bán.

## Lúc muốn bán

- **Số phiên để bán hết:** nếu chỉ chiếm phần thanh khoản cho phép của Đầu tư giả lập (10%) trong giá trị khớp trung vị 20 phiên gần nhất.
- **Chuỗi giảm hết biên độ:** chuỗi phiên liền nhau có giá đóng cửa giảm từ 93% biên độ của sàn tại phiên đó trở lên (HOSE: từ 6,5%; mã từ HNX sang HOSE dùng ±10% cho phiên trước 28/12/2026). Đây là ước lượng từ giá đóng cửa, không phải dữ liệu lệnh. Mã từng chuyển sàn vẫn tính theo sàn hiện tại.
- **Cổ phiếu chưa về:** thay đổi giá tệ nhất sau 2 phiên, chưa trừ chi phí.

## Đọc số cho đúng

Các ngày mua liền nhau dùng chung gần hết quãng giữ nên kết quả gần giống nhau. 2.395 ngày mua giữ 6 tháng chỉ gồm khoảng 20 quãng tách rời, vì vậy trang ghi số quãng này và nói tỷ lệ còn rất thô khi dưới 15 quãng. Chỉ các mã còn dữ liệu trong `cache/` mới xem được, mã đã hủy niêm yết không có ở đây.

## Dữ liệu riêng và quyền xem

Số tiền chỉ nằm trong trình duyệt: server trả tỷ lệ, trang tự nhân. Số tiền không có trong địa chỉ trang, yêu cầu gửi đi hay database (`test_so_tien_khong_gui_len_may_chu`). Địa chỉ trang chỉ giữ mã và thời gian giữ: `?ma=HPG&phien=120`.

Mục menu hiện với tài khoản thấy Toàn cảnh Wyckoff (ẩn khi bật `WYCKOFF_SOON_PAGES`). Trang không giới hạn theo hạng gói và không tính lượt xem phân tích. Tài khoản chỉ mở mã DEMO nhận 403 `demo_only`, phiên chơi thử nhận 401 `trial_limited`.

## Code và test

| Phần | File |
|---|---|
| Phần tính | `wyckoff/holding_test.py`, route trong `wyckoff/web/app.py` |
| Giao diện | `web/app/thu-nam-giu/`, `web/components/holding/` (`HoldingView`, `EntryChart`, `PathChart`, `HeroArt`, `Holding.module.css`) |
| Quy đổi ra tiền, đường đi của một lần mua | `web/lib/holding.ts` |
| Test | `tests/test_holding_test.py`, `web/lib/holding.test.mjs`, `tests_ui/test_holding_ui.py` |
