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

**Trang Hôm nay.** Mã theo dõi nằm trong bảng Mã của bạn, lọc riêng bằng nút Theo dõi ([chi tiết](handoff-dashboard.md#trang-hôm-nay)).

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
| GET | `/api/watchlist` | `{rows, count, limit, as_of, notices}`. Mỗi dòng: `symbol`, `added`, `held`, `as_of`, `price`, `prev_close`, `day_pct`, `day_state` (`ceiling`, `up`, `unchanged`, `down`, `floor`: màu của %, `market_breadth.day_state`), `stage`, `phase`, `below`, `above`, `changes`, `error` |
| GET | `/api/watchlist/symbols` | `{symbols, limit}`, không phân tích |
| POST | `/api/watchlist` | `{symbol}`; 201 `{symbol, added}`. 409 nếu mã đã có hoặc danh sách đã đủ (`watchlist_full`); 404 hoặc 502 nếu mã không có dữ liệu (không lưu) |
| DELETE | `/api/watchlist/{symbol}` | 204; 404 nếu mã không có trong danh sách |

Mọi route cần đăng nhập và chỉ đọc, sửa danh sách của người gọi. Không có route nào cần gói (`requirement` trả `None`).

## Lưu trữ

Bảng `user_watchlist (user_key, symbol, added)`, khóa chính `(user_key, symbol)`, migration khu `watchlist` (`wyckoff/watchlist.py`). Ngày thêm theo giờ Việt Nam.

## Chưa làm

- Cảnh báo Telegram, email cho mã theo dõi.
- Nhiều danh sách theo dõi riêng (hiện dùng Danh mục tự tạo ở Bảng giá), ghi chú cho từng mã trên server.

## Các danh sách ở cột trái

Cột trái trang Phương pháp Wyckoff (`web/components/wyckoff-pro/ProWatchlist.tsx`, [mockup Wyckoff Pro V4](handoff-dashboard.md#trang-phương-pháp-wyckoff), 29/12/2026) có ô chọn danh sách:

| Danh sách | Id | Mã lấy từ |
|---|---|---|
| Theo dõi | `watch` | Danh sách theo dõi của tài khoản (`/api/watchlist`, phân tích từng mã) |
| VN30 | `vn30` | Rổ `VN30` (`wyckoff/paper/settings.py`) |
| Nắm giữ | `held` | Trang Nắm giữ (`user_portfolio`); chỉ có khi hạng dùng được Danh mục (`portfolio`), hạng khác không thấy danh sách này và gọi thẳng thì nhận 404 |
| Nắm giữ giả lập | `paper` | Vị thế của tài khoản Tập luyện ở Đầu tư giả lập; chưa có tài khoản thì trả danh sách trống, không tự mở |
| Danh mục tự tạo | `my-<số>` | Danh mục ở Bảng giá ([paper-trading.md](paper-trading.md#danh-mục-bảng-giá)) |
| Ngành | `sector-<mã ngành>` | Ngành của trang Thị trường, chỉ mã có trong lượt quét |

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/watchlist/lists` | `{groups: [{label, lists: [{id, label}]}]}` |
| GET | `/api/watchlist/lists/{id}` | `{rows, count, as_of}` theo lượt quét mới nhất (`ScanStore`, cùng nguồn trang Lọc cổ phiếu), không phân tích lại; `as_of` null khi chưa có lượt quét nào; mã thiếu trong lượt quét có `error`. 404 khi danh sách không còn hoặc của người khác |

- Chỉ trả mã, giá, pha: không có số lượng, giá vốn hay lãi lỗ của Nắm giữ.
- Mã đã có trong lượt quét mà chưa xem phân tích hôm nay (`analysis_max`) bị khóa như Theo dõi: giữ giá và % ngày, bỏ pha, giai đoạn, sự kiện gần nhất (`locked: true`), dòng ghi "Đang khóa". Mã DEMO và chỉ số luôn mở. Máy chủ chỉ mở phân tích mã DEMO (`WYCKOFF_ANALYSIS_DEMO_ONLY`) thì mọi mã khác đều khóa. Cùng một quy tắc cho `/api/watchlist` và các danh sách (`shown_symbols` trong `wyckoff/web/app.py`).
- Trình duyệt nhớ danh sách đã chọn (`localStorage`, chỉ id). Chưa chọn thì mở VN30; máy chủ chưa có lượt quét nào thì mở Theo dõi.
- Mã code: `wyckoff/watch_lists.py` (`ListItems`, `list_groups`, `list_view`), `web/lib/watchlistCache.ts`; test `tests/test_watch_lists.py`.

### Giá trong phiên

Trong giờ giao dịch, khi tài khoản xem được realtime và nút Trực tiếp bật (31/12/2026), giá và % ở cột trái theo giá trực tiếp như thanh mã:

- Mã đang xem dùng chung một nguồn với thanh mã (`useRealtime`, 3 giây một lần) nên hai chỗ luôn cùng số.
- Mã khác lấy từ `GET /api/realtime/market/stocks?ds=<id danh sách>` (5 giây một lần, chỉ khi cột đang hiện). Server xếp mã của danh sách đang mở vào nhóm hỏi dày (20 giây) mà không tăng tổng số lần gọi DNSE ([broker-dnse.md](broker-dnse.md#giá-trong-phiên-của-mọi-mã-hose)).
- Mã UPCOM, mã chưa có giá trực tiếp giữ giá đóng cửa, chân danh sách có ghi. Ngoài phiên, tắt Trực tiếp hoặc tài khoản không xem được realtime thì mọi mã là giá đóng cửa.
- Pha, giai đoạn, sự kiện vẫn theo phiên đã đóng.

### Bố cục cột trái

- Hàng tiêu đề: **Watchlist** và số mã; dưới là ô chọn danh sách.
- Ô **Tìm cổ phiếu**: lọc trong danh sách, thêm nhóm "Mã khác" cho mã ngoài danh sách; Enter mở mã khớp đầu tiên.
- Lọc theo pha: chỉ hiện những pha đang có trong danh sách; hơn 3 pha thì nút chỉ ghi chữ cái để vừa một dòng.
- Mỗi dòng: mã, nhãn pha (hoặc trạng thái), giá và % ngày ([trong phiên là giá trực tiếp](#giá-trong-phiên)). Mã đang mở có viền trái và nền nhạt, được cuộn vào khung nhìn. Mã `Cấu trúc vô hiệu` mờ đi và xếp cuối, các mã khác giữ thứ tự server trả.
- Nút **Quét tín hiệu** ở đáy cột mở hộp Scanner.

Trường thêm vào mỗi dòng của `/api/watchlist` và `/api/watchlist/lists/{id}`, cùng cách tính với trang Lọc cổ phiếu (`wyckoff/scanner.py::recent_events`):

| Trường | Ý nghĩa |
|---|---|
| `last_event` | `{kind, ago}`: sự kiện mới nhất trong 60 phiên, bỏ sự kiện bị bác bỏ; `ago` số phiên trước phiên cuối (0 là phiên cuối); null khi không có |
