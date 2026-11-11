# Nguồn dữ liệu

Cập nhật: 11/11/2026. Tài liệu này phục vụ việc "Quyết định nguồn dữ liệu lâu dài" ở mục Đang làm của [roadmap](roadmap.md). Đây là ghi chép kỹ thuật, không phải ý kiến pháp lý.

## Hiện trạng

- Giá lấy qua thư viện `vnstock` 5.x, nguồn chính VCI, dự phòng KBS; VN-Index lấy từ KBS, dự phòng VCI (`wyckoff/data/fetcher.py`).
- `cache/` có 321 file `*_1D.csv`, khoảng 31 MB, lịch sử từ 11/2016 (đếm ngày 11/11/2026). Giá đã điều chỉnh, tính bằng nghìn đồng.
- Từ 24/09/2026, PyPI để `vnstock` ở trạng thái `quarantined`, nên máy mới không cài được bằng `pip`. Server chỉ đọc CSV, không cần gói này ([deploy](deploy.md)).

## Vì sao phải quyết định

Có hai vấn đề tách biệt nhau.

**1. Cài đặt và bảo trì.** Gói bị cách ly nên không cài được trên máy mới hay trong CI. Kể từ thế hệ 5, `vnstock` là lõi Rust đóng gói sẵn, phát hành theo giấy phép riêng; kho GitHub cũ đã lưu trữ. Như vậy phần thu thập dữ liệu đang phụ thuộc vào một gói mà dự án không tự build lại được.

**2. Quyền sử dụng dữ liệu.** Đây là vấn đề lớn hơn khi có #34–#36. Giấy phép `vnstock` bản `license-2026.11.1` công bố ngày 10/11/2026, hiệu lực từ 30/11/2026 ([giấy phép](https://vnstocks.com/onboard/giay-phep-su-dung)), quy định:

| Điểm | Nội dung |
|---|---|
| Bản Cộng đồng (miễn phí) | Chỉ cho mục đích cá nhân, học tập, nghiên cứu |
| Bản Mở rộng (trả phí) | Dùng cho công việc của chính mình, kể cả có thu nhập, trong giới hạn người dùng, thiết bị, tính năng của gói |
| Dữ liệu nguồn | `vnstock` không cấp quyền gì với dữ liệu của VCI, KBS...; người dùng tự kiểm tra điều khoản của từng nguồn về truy cập, lưu trữ, hiển thị và phân phối lại. Không gói nào có quyền bán lại dữ liệu nguồn |
| Sản phẩm cho bên thứ ba truy xuất dữ liệu | Cần thỏa thuận riêng bằng văn bản |

Hệ quả:

- **Dùng riêng như hiện nay:** vẫn nằm trong phạm vi bản Cộng đồng.
- **Mở cho người khác đăng ký và thu phí (#34–#36):** mua bản Mở rộng cũng không đủ. Dashboard hiển thị biểu đồ giá và khối lượng, tức là hiển thị lại dữ liệu nguồn cho người dùng trả phí. Quyền này phải xin từ chủ dữ liệu, không phải từ `vnstock`. VCI và KBS cung cấp dữ liệu qua `vnstock` mà không có hợp đồng với dự án này.

## Các phương án

| Phương án | Giải quyết cài đặt | Cho phép thu phí | Ghi chú |
|---|---|---|---|
| A. Giữ `vnstock` bản Cộng đồng | Không | Không | Đủ cho dùng riêng. Cần giữ một máy đã cài sẵn để đồng bộ |
| B. `vnstock` bản Mở rộng | Có thể (gói của nhà cung cấp) | Không | Chỉ mở rộng quyền dùng phần mềm, không cấp quyền dữ liệu |
| C. API của công ty chứng khoán: SSI FastConnect Data, DNSE | Có | Chưa rõ | Có EOD và realtime, gắn với tài khoản khách hàng của công ty đó. Tài liệu công khai không nói về quyền hiển thị lại cho người dùng khác; phải hỏi trực tiếp. DNSE trùng hướng với #19 |
| D. Nhà cung cấp dữ liệu có hợp đồng (ví dụ FiinGroup) | Có | Có, nếu hợp đồng ghi rõ | Thường có phí; hỏi gói cho ứng dụng có người dùng cuối |
| E. Mua trực tiếp từ Sở giao dịch (HOSE, HNX) | Có | Có, theo hợp đồng | Chưa tìm được điều khoản và biểu phí công khai |

Chưa có số liệu giá của C, D, E: tài liệu công khai của SSI và DNSE không nêu phí hay điều khoản phân phối lại (kiểm tra ngày 11/11/2026).

## Câu hỏi gửi nhà cung cấp

1. Được hiển thị giá và khối lượng cho người dùng cuối trả phí không? Có giới hạn số người dùng không?
2. Được hiển thị kết quả tính từ dữ liệu (nhãn giai đoạn, sự kiện, mức giá) không, và có khác quyền hiển thị dữ liệu thô không?
3. Có giá điều chỉnh theo cổ tức, chia tách không? Lịch sử EOD bao xa (dự án cần từ 2016 cho backtest)?
4. Có đủ mọi mã HOSE, HNX, UPCoM và các chỉ số (VN-Index) không?
5. Giới hạn tần suất gọi, cách tính phí (theo người dùng, theo request, trọn gói), thời hạn hợp đồng.
6. Được lưu dữ liệu lâu dài trên server của mình không, và khi chấm dứt hợp đồng có phải xóa không?

## Đề xuất

1. **Ngay bây giờ:** giữ phương án A cho dùng riêng. Không cần đổi gì trong code.
2. **Trước khi bắt đầu #34:** gửi bộ câu hỏi trên tới ít nhất hai bên trong nhóm C và D, so giá và quyền hiển thị. Không làm #35 nếu chưa có nguồn cho phép hiển thị cho người dùng trả phí.
3. **Về kỹ thuật:** `get_ohlcv` trong `wyckoff/data/loader.py` đã nhận `source_fn` bất kỳ, nên đổi nguồn chỉ cần viết thêm một hàm trong `fetcher.py` trả về OHLCV cùng chuẩn. Việc chính là kiểm tra lại giá điều chỉnh: so nguồn mới với `cache/` hiện có trên vài mã, vì chênh lệch điều chỉnh sẽ làm đổi swing, range và sự kiện.

Quyết định chọn nguồn và ký hợp đồng thuộc về người dùng.
