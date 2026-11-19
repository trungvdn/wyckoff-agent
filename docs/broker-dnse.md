# Kết nối DNSE chỉ đọc

Roadmap #19. Lấy mã đang giữ và số dư tiền từ tài khoản DNSE của người dùng để đồng bộ vào Nắm giữ thay cho nhập tay.
Code: `wyckoff/dnse.py` (client), `wyckoff/broker.py` (lưu kết nối, xem trước, đồng bộ), route `/api/broker/dnse*` trong
`wyckoff/web/app.py`; giao diện `components/account/BrokerPanel.tsx` (`/tai-khoan/ket-noi`) và
`components/portfolio/BrokerSync.tsx` (nút Đồng bộ DNSE ở `/danh-muc`).

## DNSE Open API

Nguồn: đặc tả `docs/dnseopenapi-en.yaml` và `src/dnse/_hmac_signer.py` trong repo
[dnse-tech/dnse-py](https://github.com/dnse-tech/dnse-py) (SDK của DNSE, bản 0.5.0), trang
[developers.dnse.com.vn](https://developers.dnse.com.vn); đọc ngày 19/11/2026.

- **Xác thực:** API key và API secret do khách hàng tự tạo trên Entrade X (Thông tin cá nhân → Light Speed). Secret chỉ
  hiện một lần lúc tạo; tạo key mới hoặc thu hồi thì key cũ mất hiệu lực ngay. Hệ thống không dùng mật khẩu DNSE.
- **Chữ ký:** mỗi yêu cầu gửi `X-API-Key`, `X-Aux-Date` (RFC 2822, UTC) và `X-Signature`:
  `Signature keyId="<key>",algorithm="hmac-sha256",headers="(request-target) x-aux-date",signature="<base64 đã URL-encode>",nonce="<uuid4 hex>"`.
  Chuỗi ký là ba dòng nối bằng `\n`: `(request-target): get <đường dẫn kèm query>`, `x-aux-date: <ngày>`, `nonce: <nonce>`.
- **Chỉ đọc không cần OTP.** Đặt, sửa, hủy lệnh cần thêm trading token lấy qua OTP (`/registration/*`). Client của
  hệ thống chỉ có ba hàm GET, không gọi `/registration/*` hay route lệnh; test `test_client_chi_co_lenh_doc` và
  `test_transport_that_chi_gui_get` giữ điều này. Đặt lệnh là #20, làm riêng.
- **Endpoint dùng:**

  | Endpoint | Dùng cho |
  |---|---|
  | `GET /accounts` | Kiểm tra key khi kết nối, danh sách tiểu khoản (`id`, `dealAccount`) |
  | `GET /accounts/{acc}/positions?marketType=STOCK&pageSize=200` | Vị thế cơ sở: `symbol`, `openQuantity`, `costPrice`, `createdDate`, `status` |
  | `GET /accounts/{acc}/balances` | Mục `stock`: `totalCash`, `availableCash`, `withdrawableCash`, `totalDebt`, `cashDividendReceiving` (đồng) |

- **Giới hạn tần suất:** đặc tả ghi `X-Ratelimit-Limit: 300` cho các route tài khoản. Hệ thống giữ ảnh chụp 60 giây
  theo người dùng và tự giới hạn 10 lần gọi DNSE mỗi phút, 5 lần kết nối mỗi 5 phút.
- **Base URL:** `https://openapi.dnse.com.vn` (mặc định của SDK). Môi trường Sandbox của DNSE là
  `https://sb-openapi.dnse.com.vn`; đổi bằng `WYCKOFF_DNSE_BASE_URL`. Khóa Sandbox chỉ chạy trên Sandbox, khóa
  production chỉ chạy trên production; dữ liệu Sandbox là giả lập (trang Sandbox của DNSE, đọc ngày 19/11/2026).

Chưa kiểm chứng với tài khoản thật (19/11/2026): đơn vị của `costPrice` cho cổ phiếu. Đặc tả chỉ có ví dụ phái sinh
(`1834.5`) và lệnh cổ phiếu tính bằng đồng (`price: 27200` cho HPG). `position_price` coi giá từ 500 trở lên là đồng
và chia 1.000; giá dưới 500 coi là đã tính bằng nghìn đồng (cổ phiếu niêm yết không có giá dưới 500 đồng). Lần đầu chạy
thật thì so giá vốn ở bước xem trước với giá vốn trên Entrade X.

## Lưu trữ

- Key và secret lưu bằng `SecretStore` (#21, [database.md](database.md#khóa-bí-mật-của-người-dùng)), hai loại riêng
  `dnse_api_key`, `dnse_api_secret`, mỗi giá trị được thêm vào bộ lọc log. Thiếu `WYCKOFF_DATA_KEY` thì kết nối trả
  503 `data_key_missing`, không ghi gì.
- Bảng `user_broker` (`user_key`, `broker`, `account_no`, `key_tail`, `connected_at`, `synced_at`) chỉ có phần không bí
  mật; `key_tail` là 4 ký tự cuối của key để người dùng nhận ra key đang dùng.
- Bảng `user_broker_symbols` đánh dấu mã đã đồng bộ từ DNSE (cột "đã đồng bộ" ở bước xem trước).
- Không route nào trả key hay secret. Số dư, vị thế chỉ trả về giao diện của chính người dùng; không gửi LLM, không vào
  tin cảnh báo, không ghi log.
- Ngắt kết nối xóa key, secret, tiểu khoản và dấu mã đã đồng bộ; mã trong Nắm giữ ở lại như nhập tay.

## Đồng bộ vào Nắm giữ

Luôn qua bước xem trước. `build_preview` so vị thế DNSE (gộp các deal cùng mã, giá vốn bình quân gia quyền, ngày mua là
deal mở sớm nhất theo giờ Việt Nam) với Nắm giữ:

| Việc | Khi nào | Đồng bộ làm gì |
|---|---|---|
| Thêm mới | Mã chỉ có trên DNSE | Thêm mã với số lượng, giá vốn, ngày mua của DNSE. Mã không có dữ liệu giá thì báo lỗi theo dòng. Đủ `portfolio_max` thì báo lỗi theo dòng |
| Cập nhật | Khác số lượng hoặc giá vốn (chênh từ 0,5 đồng) | Đổi số lượng, giá vốn; **giữ ngày mua**, quy tắc, bộ quy tắc, cảnh báo |
| Đã khớp | Cùng số lượng, giá vốn | Không làm gì |
| Không có trên DNSE | Mã trong Nắm giữ không có ở tiểu khoản này | Chỉ báo, không xóa. Đã bán thì người dùng tự Chốt lãi / Chốt lỗ (#61) |

Giữ ngày mua khi cập nhật để quy tắc theo số phiên nắm giữ và đỉnh từ lúc mua (#38) không bị đặt lại. Giao diện chỉ gửi
danh sách mã đã chọn; số lượng, giá vốn lấy lại từ ảnh chụp DNSE ở server (đúng ảnh chụp người dùng vừa xem nếu còn
trong 60 giây).

Chưa làm (bước 2 trong kế hoạch #19): khớp phần chênh với lịch sử lệnh khớp (`GET /accounts/{acc}/orders/history`) để
tăng số lượng thành lệnh Mua thêm (#65) và giảm số lượng thành lệnh Chốt (#63) với ngày, giá khớp thật.

## API

Cần tính năng `broker` (hạng `paid`, `guest` và admin; `config/plans.yaml`). Lỗi trả `{detail, code}`.

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/broker/dnse` | `{connected}`; khi đã kết nối thêm `account_no`, `key_tail`, `connected_at`, `synced_at` |
| PUT | `/api/broker/dnse` | `{api_key, api_secret, account_no?, confirm: true}`: gọi `GET /accounts` bằng key mới, đúng thì lưu và trả trạng thái kèm `accounts`. Sai key: 400 `dnse_auth`, không lưu gì |
| GET | `/api/broker/dnse/accounts` | Tiểu khoản của key đã lưu |
| PUT | `/api/broker/dnse/account` | `{account_no}`: đổi tiểu khoản; không thuộc key thì 400 `dnse_bad_account` |
| DELETE | `/api/broker/dnse` | Ngắt kết nối (204) |
| GET | `/api/broker/dnse/preview?refresh=` | `{account_no, rows, balances, limit, status}`; mỗi dòng `{symbol, action, remote, local, synced}`, giá nghìn đồng, số dư bằng đồng |
| POST | `/api/broker/dnse/sync` | `{symbols, confirm: true}` → `{results: [{symbol, result, message?}], status}`; `result` là `added`, `updated`, `unchanged`, `error` |

Mã lỗi: `dnse_not_connected`, `dnse_reconnect` (409, không đọc được khóa đã lưu), `dnse_auth` (400),
`dnse_rate_limited` (429), `dnse_unavailable`, `dnse_error` (502), `data_key_missing` (503).

## Chạy trên server

- Đặt `WYCKOFF_DATA_KEY` (trên Azure nằm trong Key Vault, [deploy.md](deploy.md#khóa-trong-key-vault)).
- VM cần ra được `https://openapi.dnse.com.vn` (cổng 443).
- Điều khoản DNSE: dữ liệu chỉ phục vụ mục đích của chính khách hàng ([data-source.md](data-source.md)). Mỗi người dùng
  dùng key của chính mình; giai đoạn 1 chỉ chủ hệ thống dùng. Mở cho người khác thì chờ kết luận pháp lý (#48).

## Test

- `tests/test_dnse.py`: chữ ký, client chỉ GET, đọc vị thế (gộp, đổi đơn vị, mốc 9 chữ số lẻ, ngày theo giờ Việt
  Nam), xem trước, khóa mã hóa và tách người dùng, luồng API với DNSE giả, phân quyền.
- `tests_ui/test_broker_ui.py`: kết nối ở `/tai-khoan/ket-noi`, đồng bộ ở `/danh-muc`; DNSE giả là máy chủ HTTP trên
  127.0.0.1 (`dnse_url` trong `tests_ui/conftest.py`).
