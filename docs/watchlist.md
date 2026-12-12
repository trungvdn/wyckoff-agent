# Danh sách theo dõi

Roadmap #43. Trang `/danh-muc/theo-doi`: các mã quan tâm, tách khỏi danh mục nắm giữ. Mỗi mã chỉ có mã và ngày thêm, không có số lượng, giá vốn hay lãi lỗ, nên dùng được cả ở bản miễn phí.

## Danh mục gồm hai trang con

| Trang | Đường dẫn | Nội dung |
|---|---|---|
| Nắm giữ | `/danh-muc` | Các mã đang giữ, quy tắc bán, cảnh báo (trang danh mục từ trước) |
| Theo dõi | `/danh-muc/theo-doi` | Danh sách theo dõi |

- Menu trái (từ 1280px): Danh mục có hai mục con Nắm giữ và Theo dõi. Màn hẹp giữ 7 mục menu; bấm Danh mục mở Nắm giữ.
- Hàng tab [Nắm giữ | Theo dõi] nằm đầu cả hai trang, ở mọi cỡ màn hình (`app/danh-muc/layout.tsx`).

## Trang Theo dõi

| Cột | Nguồn |
|---|---|
| Mã, nhãn "Đang giữ", ngày thêm | Mã cũng có trong Nắm giữ thì có nhãn; bấm mã mở trang cổ phiếu |
| Giá · Trong phiên | Giá đóng cửa phiên cuối và % so với phiên trước |
| Giai đoạn · Pha | View model phân tích khung 1D, như trang Nắm giữ |
| Mức dưới giá, Mức trên giá | Mức gần nhất (xác nhận, vô hiệu, rồi hỗ trợ, kháng cự), cùng hàm `nearest_levels` với Nắm giữ |
| Thay đổi trong phiên | Đổi giai đoạn, đổi pha, giá đóng cửa vừa cắt qua một mức (`session_changes`) |

- Mã có thay đổi ở phiên cuối xếp trước, còn lại mới thêm trước.
- Ô Thêm mã ở đầu trang; nút thùng rác bỏ mã khỏi danh sách. Mã không tải được dữ liệu vẫn hiện để xóa.
- Dòng "n/giới hạn mã" cạnh tiêu đề; đủ số mã thì chữ đổi màu.

**Nút Theo dõi.** Trang cổ phiếu có nút ☆ Theo dõi / ★ Đang theo dõi cạnh khung thời gian; mỗi hàng của Lọc cổ phiếu có nút ngôi sao. Nút đọc `/api/watchlist/symbols` (chỉ danh sách mã, không phân tích).

**Trang Hôm nay.** Khối "Thay đổi trong danh sách theo dõi" dưới khối "Thay đổi trong danh mục", cùng cách so phiên.

## Giới hạn theo gói

| Hạng | Nắm giữ (`portfolio_max`) | Theo dõi (`watchlist_max`) |
|---|---|---|
| `free` (không có gói) | Không có Danh mục (từ 29/11/2026) | 10 mã |
| `basic` (gói ngày, ngừng bán 29/11/2026) | Không giới hạn | 30 mã |
| `paid` (gói tháng, năm) | Không giới hạn | 100 mã |
| Admin | Không giới hạn | Không giới hạn |

- Đặt trong `tiers` của `config/plans.yaml`; bỏ trống là không giới hạn ([phân quyền](subscription.md#phân-quyền)).
- Bản miễn phí (#94): giai đoạn, pha, mức gần nhất, thay đổi trong phiên chỉ hiện cho mã đã xem phân tích hôm nay (tối đa 5 mã, [chi tiết](subscription.md#giới-hạn-mã-xem-phân-tích)); mã khác hiện giá, % ngày và dòng khóa có link Xem (tính 1 mã).
- Đủ số mã: thêm mã trả 409 `{detail, code}` với `code` là `portfolio_full` hoặc `watchlist_full`; `detail` ghi giới hạn và các gói cho thêm mã. Giao diện hiện lời nhắn kèm link Xem các gói.
- Hết hạn gói mà đang có nhiều mã Theo dõi hơn giới hạn của bản miễn phí: vẫn xem, xóa được; chỉ không thêm được mã mới. Nắm giữ thì khóa cả trang (bản miễn phí không có `portfolio`). Không mã nào bị xóa.
- Số mã kiểm trước khi tải dữ liệu của mã mới, rồi kiểm lại trong cùng giao dịch có khóa theo người dùng nên hai yêu cầu cùng lúc không vượt giới hạn.

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/watchlist` | `{rows, count, limit, as_of, notices}`. Mỗi dòng: `symbol`, `added`, `held`, `as_of`, `price`, `prev_close`, `day_pct`, `stage`, `phase`, `below`, `above`, `changes`, `error` |
| GET | `/api/watchlist/symbols` | `{symbols, limit}`, không phân tích |
| POST | `/api/watchlist` | `{symbol}`; 201 `{symbol, added}`. 409 nếu mã đã có hoặc danh sách đã đủ (`watchlist_full`); 404 hoặc 502 nếu mã không có dữ liệu (không lưu) |
| DELETE | `/api/watchlist/{symbol}` | 204; 404 nếu mã không có trong danh sách |

Mọi route cần đăng nhập và chỉ đọc, sửa danh sách của người gọi. Không có route nào cần gói (`requirement` trả `None`).

## Lưu trữ

Bảng `user_watchlist (user_key, symbol, added)`, khóa chính `(user_key, symbol)`, migration khu `watchlist` (`wyckoff/watchlist.py`). Ngày thêm theo giờ Việt Nam.

## Chưa làm

- Cảnh báo Telegram, email cho mã theo dõi.
- Nhiều danh sách, ghi chú cho từng mã.

## Rổ VN30 ở cột trái Wyckoff Workspace

Cột trái trang Phương pháp Wyckoff có thanh chuyển **Theo dõi | VN30**. Tab VN30 hiện 30 mã của rổ `VN30` (`wyckoff/paper/settings.py`) lấy từ lượt quét mới nhất (`ScanStore`, cùng nguồn trang Lọc cổ phiếu), không phân tích lại:

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/watchlist/vn30` | `{rows, count: 30, as_of}`; `as_of` null khi chưa có lượt quét nào; mã thiếu trong lượt quét có `error` |

- Mã đã có trong lượt quét mà chưa xem phân tích hôm nay (`analysis_max`) bị khóa như Watchlist: giữ giá và % ngày, bỏ pha, giai đoạn, sự kiện gần nhất, vị trí trong range (`locked: true`).
- Không có mục quản lý như Theo dõi: rổ cố định theo `VN30`. Tab chỉ tải khi người dùng mở.
- Mã code: `wyckoff/vn30.py::vn30_view`, `web/components/dashboard/WorkspaceWatchlist.tsx`; test `tests/test_vn30.py`.

### Bố cục cột trái (12/12/2026)

Hai tab dùng chung một bố cục, gọn theo chiều dọc:

- Hàng tiêu đề: tiêu đề cố định `Watchlist` ở cả hai tab, số mã và Segmented Control **Theo dõi | VN30** (tab đang chọn tô màu `pos`).
- Bộ lọc pha trên nền chìm (`bg-sunken`, viền trên) để tách khỏi hàng tiêu đề, một hàng cuộn ngang, không xuống dòng: `Tất cả (n)`, `Pha C (n)`, `Pha D (n)`, `Phân phối (n)`; số mã đếm trên các dòng API trả về.
- Mỗi dòng: mã và badge pha nền mờ; dòng dưới là sự kiện gần nhất (`Spring · 2 phiên trước`, `SOS · phiên này`), không có sự kiện trong 60 phiên thì là tên giai đoạn; bên phải giá, % trong phiên (xanh tăng, đỏ giảm, vàng tham chiếu) và thanh 2px vị trí giá trong range từ Hỗ trợ tới Kháng cự (ngoài range thì kịch một đầu; chưa có range thì giữ chỗ trống).
- Mã đang mở có viền trái và nền nhạt màu token `--color-row-active`. Mã `Cấu trúc vô hiệu` mờ đi và xếp cuối, các mã khác giữ thứ tự server trả.
- Nút `Quản lý danh sách theo dõi` (tab VN30: ngày lượt quét) cố định ở đáy cột.

Hai trường thêm vào mỗi dòng của `/api/watchlist` và `/api/watchlist/vn30`, cùng cách tính với trang Lọc cổ phiếu (`wyckoff/scanner.py::recent_events`, `range_position`):

| Trường | Ý nghĩa |
|---|---|
| `last_event` | `{kind, ago}`: sự kiện mới nhất trong 60 phiên, bỏ sự kiện bị bác bỏ; `ago` số phiên trước phiên cuối (0 là phiên cuối); null khi không có |
| `range_pos` | Vị trí giá đóng cửa trong range của pha, % (0 ở Hỗ trợ, 100 ở Kháng cự, có thể ngoài 0–100); null khi pha chưa có đủ hai biên |
