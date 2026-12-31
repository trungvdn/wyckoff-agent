# Kết nối DNSE chỉ đọc

Roadmap #19. Lấy mã đang giữ và số dư tiền từ tài khoản DNSE của người dùng để đồng bộ vào Nắm giữ thay cho nhập tay.
Code: `wyckoff/dnse.py` (client), `wyckoff/broker.py` (lưu kết nối, xem trước, đồng bộ), route `/api/broker/dnse*` trong
`wyckoff/web/app.py`; giao diện `components/account/BrokerPanel.tsx` (`/tai-khoan/ket-noi`) và
`components/portfolio/BrokerSync.tsx` (nút Đồng bộ DNSE ở `/danh-muc`).

**Tạm chỉ admin (28/11/2026).** Người dùng khác chưa có OAuth với công ty chứng khoán (#47, #91) và không muốn nhập API key, secret vì sợ lộ, nên `broker` bị bỏ khỏi mọi hạng trong `config/plans.yaml`. Người không phải admin: `/api/broker/*` trả 403 `plan_required` với thông báo "Kết nối DNSE tạm thời chỉ dành cho admin." (không gợi ý mua gói), không có tab Kết nối DNSE, nút Đồng bộ DNSE (`broker` của `/api/portfolio`), công tắc báo lệnh khớp (#75), phần kết nối trong hộp Mở tài khoản thật (#87); `/tai-khoan/ket-noi` hiện lời giải thích. Kết nối đã lưu từ trước vẫn giữ nguyên (mã hóa) nhưng người đó chưa tự ngắt được. Mở lại: thêm `broker` vào `features` của hạng.

## DNSE Open API

Nguồn: đặc tả `docs/dnseopenapi-en.yaml` và `src/dnse/_hmac_signer.py` trong repo
[dnse-tech/dnse-py](https://github.com/dnse-tech/dnse-py) (SDK của DNSE, bản 0.5.0), trang
[developers.dnse.com.vn](https://developers.dnse.com.vn); đọc ngày 19/11/2026.

- **Xác thực:** API key và API secret do khách hàng tự tạo trên Entrade X (Thông tin cá nhân → Light Speed). Secret chỉ
  hiện một lần lúc tạo; tạo key mới hoặc thu hồi thì key cũ mất hiệu lực ngay. Hệ thống không dùng mật khẩu DNSE.
- **Chữ ký:** mỗi yêu cầu gửi `X-API-Key`, `X-Aux-Date` (RFC 2822, UTC) và `X-Signature`:
  `Signature keyId="<key>",algorithm="hmac-sha256",headers="(request-target) x-aux-date",signature="<base64 đã URL-encode>",nonce="<uuid4 hex>"`.
  Chuỗi ký là ba dòng nối bằng `\n`: `(request-target): <method> <đường dẫn, không kèm query>`, `x-aux-date: <ngày>`,
  `nonce: <nonce>`. SDK ghi là ký cả query string, nhưng Sandbox trả 401 khi ký cả query và chấp nhận khi chỉ ký đường
  dẫn (thử ngày 19/11/2026 với `GET /accounts/{acc}/positions?marketType=STOCK`).
- **Chỉ đọc không cần OTP.** Đặt, sửa, hủy lệnh cần thêm trading token lấy qua OTP (`/registration/*`). Client
  `DnseClient` chỉ có ba hàm GET, không gọi `/registration/*` hay route lệnh; test `test_client_chi_co_lenh_doc` và
  `test_transport_that_chi_gui_get` giữ điều này. Đặt lệnh (#20) dùng client riêng, xem [Đặt lệnh](#đặt-lệnh-20).
- **Vị thế:** đặc tả ghi danh sách nằm ở `positions`, Sandbox trả ở `deals`; client đọc cả hai.
- **Endpoint dùng:**

  | Endpoint | Dùng cho |
  |---|---|
  | `GET /accounts` | Kiểm tra key khi kết nối, danh sách tiểu khoản (`id`, `dealAccount`) |
  | `GET /accounts/{acc}/positions?marketType=STOCK&pageSize=200` | Vị thế cơ sở: `symbol`, `openQuantity`, `costPrice`, `createdDate`, `status` |
  | `GET /accounts/{acc}/balances` | Mục `stock`: `totalCash`, `availableCash`, `withdrawableCash`, `totalDebt`, `cashDividendReceiving` (đồng) |
  | `GET /accounts/{acc}/orders/history?marketType=STOCK&from=&to=` | Lệnh đã khớp để đồng bộ theo lịch sử lệnh (#69): `id`, `symbol`, `side`, `fillQuantity`, `averagePrice`, `price`, `transDate` |

- **Giới hạn tần suất:** đặc tả ghi `X-Ratelimit-Limit: 300` cho các route tài khoản. Hệ thống giữ ảnh chụp 60 giây
  theo người dùng và tự giới hạn 10 lần gọi DNSE mỗi phút, 5 lần kết nối mỗi 5 phút.
- **Base URL:** `https://openapi.dnse.com.vn` (mặc định của SDK). Môi trường Sandbox của DNSE là
  `https://sb-openapi.dnse.com.vn`; đổi bằng `WYCKOFF_DNSE_BASE_URL`. Khóa Sandbox chỉ chạy trên Sandbox, khóa
  production chỉ chạy trên production; dữ liệu Sandbox là giả lập (trang Sandbox của DNSE, đọc ngày 19/11/2026).
- **WebSocket:** production `wss://ws-openapi.dnse.com.vn/v1/stream`, Sandbox `wss://ws-sb-openapi.dnse.com.vn`
  (`WYCKOFF_DNSE_WS_URL`). Sandbox không có market data: trang Sandbox chỉ liệt kê kênh `order.*`, `position.*`. Thử
  ngày 20/11/2026 lúc 10:17 (trong giờ giao dịch) bằng `scripts/dnse_stream_probe.py`: Sandbox xác thực được,
  `ohlc.1D`, `ohlc.1W`, `security_definition.G1`, `tick.G1` đều trả `subscribed` nhưng không có message dữ liệu nào.
  Thử nến đang hình thành (#70) cần khóa production; khóa chỉ dùng để đọc, không cần bật đặt lệnh.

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
| Cập nhật | Khác số lượng hoặc giá vốn (chênh từ 0,5 đồng) | Khớp được lịch sử lệnh: ghi lệnh Mua thêm, Chốt (mục dưới). Không khớp được: đổi thẳng số lượng, giá vốn. Cả hai cách đều **giữ ngày mua**, quy tắc, bộ quy tắc, cảnh báo |
| Đã khớp | Cùng số lượng, giá vốn | Không làm gì |
| Không có trên DNSE | Mã trong Nắm giữ không có ở tiểu khoản này | Khớp được lệnh bán trong lịch sử lệnh: ghi lệnh Chốt, mã rời Nắm giữ. Không khớp được: chỉ báo, không xóa; đã bán thì người dùng tự Chốt lãi / Chốt lỗ (#61) |

Giữ ngày mua khi cập nhật để quy tắc theo số phiên nắm giữ và đỉnh từ lúc mua (#38) không bị đặt lại. Giao diện chỉ gửi
danh sách mã đã chọn; số lượng, giá vốn lấy lại từ ảnh chụp DNSE ở server (đúng ảnh chụp người dùng vừa xem nếu còn
trong 60 giây).

### Khớp với lịch sử lệnh (#69)

Code: `parse_fills` (`wyckoff/dnse.py`), `plan_steps`, `apply_sync` (`wyckoff/broker.py`). Mỗi lần lấy ảnh chụp, server
đọc thêm lịch sử lệnh từ ngày mua sớm nhất (Nắm giữ hoặc DNSE), tối đa 1 năm theo đặc tả.

- **Lệnh khớp:** chỉ phần `fillQuantity` của lệnh cổ phiếu, kể cả lệnh khớp một phần rồi hủy. Giá là `averagePrice`
  (giá khớp trung bình); thiếu thì lấy `price` (giá đặt LO). Ngày là `transDate` theo giờ Việt Nam.
- **Khớp:** với mã Cập nhật hoặc Không có trên DNSE, chỉ xét lệnh khớp chưa dùng của mã, từ ngày mua đầu trở đi. Lấy
  đoạn lệnh mới nhất ngắn nhất có (mua − bán) đúng bằng phần chênh số lượng và chạy hợp lệ (không bán quá số đang giữ,
  không mua sau khi đã bán hết). Lệnh cũ hơn đoạn đó coi như đã có sẵn trong Nắm giữ, ví dụ người dùng tự nhập.
- **Ghi:** theo thứ tự thời gian, lệnh mua thành Mua thêm (#65: giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên),
  lệnh bán thành Chốt (#61, #63) qua cùng hàm với nút Chốt nên lần đầu quy tắc theo giá đạt vẫn được lưu kèm. Chốt lãi
  khi giá bán từ giá vốn lúc bán trở lên, Chốt lỗ khi thấp hơn. Một lệnh lỗi thì dừng ở mã đó, giữ các lệnh đã ghi và
  báo theo dòng.
- **Giá vốn:** sau khi ghi theo lịch sử lệnh, giá vốn tính từ giá khớp nên có thể lệch giá vốn DNSE (DNSE có thể cộng
  phí). Hệ thống không tự sửa: bước xem trước hiện "Giá vốn sau khi ghi … DNSE …"; lần xem trước sau, mã đó là Cập nhật
  chỉ lệch giá vốn, không được chọn sẵn, người dùng tự chọn nếu muốn lấy giá vốn DNSE.
- **Không ghi hai lần:** bảng `user_broker_fills` (bước 3 của migration `broker`) ghi mã lệnh, mã cổ phiếu, việc
  (`buy`, `close`, hoặc `absorbed` khi phần khớp đã nằm trong số lượng lúc Thêm mới, Đã khớp hay sửa thẳng), khối
  lượng và id lệnh Mua thêm hoặc Chốt. Lệnh khớp thêm sau lần đồng bộ trước chỉ còn phần mới. Ngắt kết nối không xóa
  bảng này.
- **Không khớp được** (lịch sử thiếu dòng, lỗi khi đọc, mua bán ngoài tiểu khoản, lệnh cũ hơn 1 năm): quay về cách
  trên, sửa thẳng với Cập nhật, chỉ báo với Không có trên DNSE. Bước xem trước ghi rõ từng dòng đi cách nào, và ghi
  khi lịch sử lệnh thiếu hay không đọc được.

Kiểm trên Sandbox ngày 20/11/2026 (gọi `GET /accounts/{acc}/orders/history`): danh sách nằm ở `data`, có `total`,
`transDate` dạng `2026-11-19T00:00:00.000Z`, `id` là số, không có `averagePrice`; Sandbox bỏ qua `from`, `to`. Đặc tả
(`docs/dnseopenapi-en.yaml` của `dnse-tech/dnse-py`, đọc cùng ngày) ghi `from`, `to`, `marketType` là bắt buộc, `id`
là chuỗi, có `averagePrice` và không có tham số phân trang. `parse_fills` nhận cả hai dạng; `total` lớn hơn số dòng
nhận được thì coi là thiếu và sửa thẳng. Chưa chạy với tài khoản thật.

## API

Cần tính năng `broker` (hạng `paid`, `guest` và admin; `config/plans.yaml`). Lỗi trả `{detail, code}`.

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/broker/dnse` | `{connected}`; khi đã kết nối thêm `account_no`, `key_tail`, `connected_at`, `synced_at` |
| PUT | `/api/broker/dnse` | `{api_key, api_secret, account_no?, confirm: true}`: gọi `GET /accounts` bằng key mới, đúng thì lưu và trả trạng thái kèm `accounts`. Sai key: 400 `dnse_auth`, không lưu gì |
| GET | `/api/broker/dnse/accounts` | Tiểu khoản của key đã lưu |
| PUT | `/api/broker/dnse/account` | `{account_no}`: đổi tiểu khoản; không thuộc key thì 400 `dnse_bad_account` |
| DELETE | `/api/broker/dnse` | Ngắt kết nối (204) |
| GET | `/api/broker/dnse/preview?refresh=` | `{account_no, rows, balances, history, limit, status}`; mỗi dòng `{symbol, action, remote, local, synced, method, steps, cost_after}`, giá nghìn đồng, số dư bằng đồng. `history`: `ok`, `incomplete`, `unavailable`. `method`: `history` (kèm `steps`: `[{kind, side, date, quantity, price, order_id}]`, `kind` là `buy` hoặc `close`, và `cost_after`), `direct` hoặc null |
| POST | `/api/broker/dnse/sync` | `{symbols, confirm: true}` → `{results: [{symbol, result, steps?, message?}], status}`; `result` là `added`, `updated` (sửa thẳng), `replayed` (ghi theo lịch sử lệnh, `steps` là số lệnh), `unchanged`, `error` |

Mã lỗi: `dnse_not_connected`, `dnse_reconnect` (409, không đọc được khóa đã lưu), `dnse_auth` (400),
`dnse_rate_limited` (429), `dnse_unavailable`, `dnse_error` (502), `data_key_missing` (503).

## Đặt lệnh (#20)

Đặt, sửa, hủy lệnh LO cổ phiếu ở trang Sổ lệnh (`/danh-muc/so-lenh`). Code: `wyckoff/dnse_trading.py` (client riêng,
kiểm tra trước khi gửi, sổ lệnh), nhật ký và trading token trong `wyckoff/broker.py`, giao diện
`components/portfolio/OrderBookView.tsx` (form, hộp xác nhận, OTP dùng chung ở `OrderTicket.tsx`). Trang Cổ phiếu cũng
đặt được lệnh, xem [Đặt lệnh từ trang Cổ phiếu](#đặt-lệnh-từ-trang-cổ-phiếu-72).

**Giới hạn:**

- Chỉ admin (tài khoản chủ hệ thống), tắt mặc định: bật bằng `WYCKOFF_DNSE_TRADING=1`. Base URL không phải Sandbox
  (`sb-openapi...`) thì phải có thêm `WYCKOFF_DNSE_TRADING_LIVE=1`, như cổng PayOS thu tiền thật. Production là việc
  của giai đoạn 3.
- Ngoài Sandbox phải đặt đủ hai trần của [giới hạn an toàn](#giới-hạn-an-toàn-76) thì mới gửi được lệnh.
- Chỉ lệnh LO, `marketType=STOCK`, `orderCategory=NORMAL`, gói vay tiền mặt (`initialRate` = 1, trên Sandbox là
  "GD Tiền mặt"). Không có lệnh thị trường, phái sinh, chốt lời/cắt lỗ tự động, đóng hay đảo vị thế.
- Hệ thống không tự đặt lệnh theo tín hiệu và không gợi ý mua bán. Mỗi lệnh do người dùng nhập, qua bước kiểm tra
  và hộp xác nhận, gửi kèm `{confirm: true}`. Mỗi người dùng tối đa 10 thao tác lệnh mỗi phút.

**OTP và trading token:** đặt, sửa, hủy cần header `trading-token`, lấy bằng `POST /registration/trading-token`
`{otpType: email_otp | smart_otp, passcode}`; Email OTP gửi bằng `POST /registration/send-email-otp`, Smart OTP lấy
mã trong app DNSE; email là email đăng ký tài khoản DNSE. **Sandbox không gửi OTP thật**: dùng mã cố định `666666`
cho cả `email_otp` và `smart_otp` (trang Sandbox của DNSE, đọc ngày 20/11/2026), hộp OTP nhắc mã này khi chạy Sandbox.
Token trả ở `tradingToken` (trang Sandbox ghi ví dụ `trading-token`, client nhận cả hai). Token hiệu lực 8 giờ. Mã OTP chỉ đi qua một lần, không lưu, không ghi log. Token lưu bằng
`SecretStore` (loại `dnse_trading_token`), hết hạn tính từ lúc lưu trừ 10 phút. DNSE trả 401/403 cho lệnh có token
thì token bị xóa và giao diện xin OTP lại (409 `dnse_otp_required`). Ngắt kết nối xóa cả token.

**Kiểm tra trước khi gửi** (`check_order`, server kiểm tra lại khi gửi; mục `fail` thì không gửi):

| Mục | Nguồn | Khi thiếu dữ liệu |
|---|---|---|
| Lô 100 | Khối lượng | Luôn kiểm tra; lô lẻ chưa hỗ trợ |
| Bước giá | Sàn niêm yết từ `GET /price/{symbol}/secdef` (`marketId`: STO HOSE, STX HNX, UPX UPCoM) | Chỉ kiểm tra bội số 10 đồng, ghi "Chưa kiểm tra được" |
| Trần, sàn | `ceilingPrice`, `floorPrice` của `secdef` | "Chưa kiểm tra được" |
| Sức mua, sức bán | `GET /accounts/{acc}/ppse` (`qmaxBuy`, `qmaxSell`) tại giá đặt | "Chưa kiểm tra được" |

Sandbox không có `secdef` (404, thử ngày 19/11/2026) nên bước giá và trần/sàn để DNSE kiểm tra lần cuối. Giá trên
giao diện tính bằng nghìn đồng, gửi DNSE bằng đồng (`27,05` thành `27050`). Sửa lệnh bỏ qua mục sức mua vì lệnh cũ đã
giữ sức mua.

**Nhật ký:** bảng `user_broker_orders` (bước 2 của migration `broker`) ghi mỗi lần đặt, sửa, hủy, kể cả lệnh bị chặn
hay DNSE từ chối: tiểu khoản, mã lệnh, mã, chiều, giá (nghìn đồng), khối lượng, kết quả, lời báo, cờ Sandbox, thời
điểm. Không có token. Dữ liệu riêng của người dùng; ngắt kết nối không xóa nhật ký.

**Đồng bộ sau khi khớp:** lệnh khớp thì bấm Đồng bộ DNSE ở Nắm giữ; bước xem trước khớp lệnh đó thành Mua thêm hoặc
Chốt (#69). Không có đường tự ghi vào Nắm giữ.

**Nhắc đồng bộ (#74):** mỗi dòng sổ lệnh có `unsynced`, là số cổ phiếu đã khớp (`filled`) trừ phần các lần đồng bộ
trước đã dùng (`user_broker_fills`, #69). Lệnh khớp một phần, hay khớp một phần rồi hủy, cũng tính. Có lệnh `unsynced`
lớn hơn 0 thì thẻ Lệnh hôm nay hiện dải nhắc "N lệnh đã khớp chưa đồng bộ vào Nắm giữ: HPG Mua 500, ..." và nút Đồng
bộ Nắm giữ; cột Đã khớp ghi thêm "Chưa đồng bộ". Nút mở đúng hộp xem trước của #19 ngay trên trang, gọi DNSE lại thay
vì dùng ảnh chụp đang giữ, để lệnh vừa khớp có trong bản xem trước. Người dùng vẫn tự chọn mã và bấm đồng bộ. Đồng bộ
xong sổ lệnh tải lại, lệnh đã dùng hết thì hết nhắc.

- Mã không được chọn khi đồng bộ thì lệnh của mã đó vẫn được nhắc.
- Khi lịch sử lệnh thiếu hoặc không đọc được, đồng bộ sửa thẳng và không ghi lệnh nào vào `user_broker_fills`, nên
  lời nhắc còn đến khi lịch sử đọc được đủ và đồng bộ lại.
- Trang không tự hỏi DNSE theo chu kỳ: lời nhắc cập nhật khi mở trang, bấm Tải lại, hoặc sau khi đặt, sửa, hủy lệnh.

### Giới hạn an toàn (#76)

Thẻ **Giới hạn an toàn** ở Sổ lệnh có hai trần do chủ tài khoản đặt, nhập theo triệu đồng, lưu theo đồng ở bảng
`user_trading_limits` (`order_max_vnd`, `daily_max_vnd`, NULL là chưa đặt):

| Trần | Mục kiểm tra | Tính |
|---|---|---|
| Một lệnh | `order_cap` | Giá đặt × khối lượng của lệnh đang đặt, hoặc của lệnh sau khi sửa |
| Trong ngày | `daily_cap` | Giá trị đã dùng hôm nay cộng lệnh này |

**Giá trị đã dùng hôm nay** lấy từ sổ lệnh DNSE trong ngày (`day_value_vnd`), nên lệnh đặt trong app DNSE cũng được
tính: giá đặt × (đã khớp + còn chờ) của mọi lệnh mua và bán. Lệnh bị từ chối và phần đã hủy chưa khớp không tính. Sửa
lệnh thì bỏ giá trị cũ của chính lệnh đó rồi cộng giá trị mới.

- Hai mục nằm trong `check_order` cùng lô, bước giá, trần/sàn, sức mua (`limit_checks`). Mục `fail` thì lệnh không
  được gửi tới DNSE (400 `dnse_order_blocked`, nhật ký ghi lỗi), cả khi đặt từ Sổ lệnh và từ trang Cổ phiếu (#72).
  Khi sửa lệnh, chỉ mục sức mua được bỏ qua như trước.
- **Ngoài Sandbox chưa đặt đủ hai trần thì mọi lệnh bị chặn** ("Chưa đặt giới hạn an toàn"). Trên Sandbox chưa đặt thì
  hai mục là `unknown`, vẫn đặt được.
- Không đọc được sổ lệnh để tính tổng ngày thì `daily_cap` là `fail`: thiếu dữ liệu thì chặn.
- Giảm trần ghi ngay. **Tăng hoặc bỏ trần** cần xác nhận lại bằng mật khẩu hoặc mã hai lớp trong 10 phút qua (#78);
  hộp sửa hỏi thêm ô này khi server trả `reauth_required`.
- Chỉ admin, cùng điều kiện với Sổ lệnh.

**Báo lệnh khớp (#75):** bật ở trang Thông báo thì `scripts/notify_fills.py` hỏi sổ lệnh 2 phút một lần trong giờ giao
dịch và nhắn khi lệnh khớp một phần, khớp hết hay bị từ chối; tin không có số lượng hay giá
([alerts.md](alerts.md#lệnh-dnse-khớp)). Không cần OTP, cũng không cần bật đặt lệnh.

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/broker/dnse/trading` | `{enabled, sandbox, connected, account_no, token_expires}`; người không phải admin nhận `enabled: false` |
| POST | `/api/broker/dnse/otp` | `{confirm: true}`: DNSE gửi Email OTP |
| POST | `/api/broker/dnse/trading-token` | `{otp_type: email \| smart, passcode, confirm: true}` → trạng thái; sai mã: 400 `dnse_otp_invalid` |
| POST | `/api/broker/dnse/orders/check` | `{symbol, side: buy \| sell, price, quantity}` → `{checks, blocked, value, loan_package, reference, ceiling, floor, exchange, ...}`; không gửi lệnh |
| POST | `/api/broker/dnse/orders` | Như trên kèm `confirm: true`: kiểm tra lại rồi gửi; mục `fail` thì 400 `dnse_order_blocked` |
| GET | `/api/broker/dnse/orders` | `{orders, unsynced_count, log, status}`: sổ lệnh hôm nay (giá nghìn đồng, giờ Việt Nam), mỗi lệnh có `unsynced` (số cổ phiếu khớp chưa đồng bộ, #74), và 50 dòng nhật ký mới nhất |
| PUT | `/api/broker/dnse/orders/{id}` | `{price, quantity, confirm: true}`: sửa lệnh còn mở; mã và chiều lấy lại từ sổ lệnh DNSE |
| POST | `/api/broker/dnse/orders/{id}/cancel` | `{confirm: true}`: hủy lệnh còn mở; lệnh đã đóng thì 409 `dnse_order_closed` |
| GET, PUT | `/api/broker/dnse/limits` | Giới hạn an toàn (#76): `{order_max_vnd, daily_max_vnd, updated_at, used_today_vnd, required, complete}`; PUT `{order_max_vnd, daily_max_vnd, confirm: true}` (đồng, null là bỏ trần), tăng hoặc bỏ trần cần xác nhận lại |

Mã lỗi thêm: `dnse_trading_disabled`, `admin_required` (403), `dnse_otp_required`, `dnse_no_cash_package`,
`dnse_order_closed` (409), `dnse_order_not_found` (404), `dnse_otp_invalid`, `dnse_order_blocked` (400).

### Đặt lệnh từ trang Cổ phiếu (#72)

Nút **Mua** (nền `pos`) và **Bán** (nền `neg`) ở thanh trên trang `/co-phieu/[symbol]`, trước nút Theo dõi
(`components/portfolio/TradeButtons.tsx`). Nút chỉ hiện khi `GET /api/broker/dnse/trading` trả `enabled` và
`connected`, tức cùng điều kiện với Sổ lệnh: admin, máy chủ bật `WYCKOFF_DNSE_TRADING`, đã kết nối DNSE. Các trường
hợp khác không vẽ gì. Trạng thái tải một lần mỗi lần tải trang (`useDnseTradingStatus` trong `lib/dnseTrading.ts`).

Bấm nút thì mở hộp "Đặt lệnh <mã>" (`OrderTicketDialog` trong `components/portfolio/OrderTicket.tsx`). Hộp dùng
chung form, hộp xác nhận và hộp OTP với Sổ lệnh. Mã điền sẵn và khóa lại (đổi mã ở ô tìm kiếm). Chiều lệnh theo nút
đã bấm, đổi được trong hộp. **Giá để trống**, khối lượng mặc định 100 như Sổ lệnh. Không lấy giá, khối lượng từ tín
hiệu, hỗ trợ, kháng cự hay mục tiêu của Wyckoff. Nút không đặt cạnh nhãn sự kiện trên biểu đồ hay thẻ Sự kiện (mục
Nguyên tắc của `roadmap.md`).

Luồng giống Sổ lệnh: Kiểm tra lệnh (`POST /api/broker/dnse/orders/check`) → hộp Xác nhận → Gửi
(`POST /api/broker/dnse/orders` kèm `confirm: true`). Chưa có phiên đặt lệnh thì server trả 409 `dnse_otp_required`,
hộp OTP mở ra rồi quay lại hộp xác nhận. Hộp xác nhận và OTP mở chồng lên hộp đặt lệnh nên đóng chúng thì giá,
khối lượng vừa nhập vẫn còn. Gửi xong hộp báo "Đã gửi lệnh" kèm link Sổ lệnh để xem khớp, sửa, hủy. Nhật ký do server
ghi như mọi lệnh. Không có API mới.

### Quy tắc bán trong form Bán (#77)

Chọn chiều **Bán** trong form lệnh (Sổ lệnh và hộp đặt lệnh ở trang Cổ phiếu) thì form hiện khối "Quy tắc bán của
<mã>": các quy tắc riêng của mã và từng bộ quy tắc đã gắn (#38), mỗi quy tắc một chip Đạt, Gần đạt hay Chưa đạt như
trang Nắm giữ, kèm nhãn Chốt lãi, Chốt lỗ khi một nhóm đủ điều kiện. Số liệu theo phiên đã đóng gần nhất, cùng nguồn với
Nắm giữ (`GET /api/portfolio/{symbol}/rules`, code `components/portfolio/SellRules.tsx`).

- Mã chưa có trong Nắm giữ: "chưa có quy tắc bán". Đang nắm giữ mà chưa gắn quy tắc: link sang Nắm giữ.
- Form gọi route sau khi ngừng gõ mã 400 ms; ở trang Cổ phiếu mã đã khóa nên gọi ngay. Lỗi tải hoặc gói không có Nắm
  giữ thì không hiện khối này và không chặn đặt lệnh.
- Chỉ để xem: không đổi `check_order`, không điền giá hay khối lượng, không thêm nút; dòng cuối ghi "không phải khuyến
  nghị mua bán" (mục Nguyên tắc). Route không trả số lượng, giá vốn hay lãi lỗ.

## Nến realtime (#70)

Kế hoạch, chưa code (chốt ngày 20/11/2026). Mã đang xem ở `/co-phieu/[symbol]` có thêm nến đang hình thành, nối vào biểu
đồ ngày. Nến này chỉ để xem: engine Wyckoff vẫn chạy trên nến đã đóng, quy tắc bỏ nến hôm nay khi chạy trước 15:00 và
các test không look-ahead giữ nguyên. Chạy được cả trên máy cá nhân và trên Azure. Xem được: admin và, từ #98
(01/12/2026, DNSE cho phép hiển thị cho một nhóm người), tài khoản đã kích hoạt bằng mã mời
([accounts.md](accounts.md#kích-hoạt-bằng-mã-mời)); thành viên không mở thêm mã mới khi đã nghe 30 mã (giữ số kênh DNSE).

**Hai bộ khóa, không dùng chéo:**

| Việc | Khóa | Máy chủ DNSE | Nơi lưu |
|---|---|---|---|
| Stream market data (#70) | Khóa production của chủ hệ thống, chỉ có quyền market data | `wss://ws-openapi.dnse.com.vn` | Máy cá nhân: `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET` trong `.env`. Azure: Key Vault `wyckoff-dnse-md-api-key`, `wyckoff-dnse-md-api-secret` |
| Kết nối, đồng bộ Nắm giữ, đặt lệnh (#19, #20) | Khóa Sandbox, mỗi người dùng nhập ở `/tai-khoan/ket-noi` | `https://sb-openapi.dnse.com.vn` (`WYCKOFF_DNSE_BASE_URL`) | `SecretStore` trong Postgres |

Code market data chỉ đọc khóa `WYCKOFF_DNSE_MD_*`; code kết nối và đặt lệnh chỉ đọc khóa của người dùng. Script
`scripts/dnse_stream_probe.py` đọc `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET` với máy chủ
`WYCKOFF_DNSE_MD_WS_URL` (để trống là production); thiếu một trong hai khóa thì dùng trọn bộ tên cũ
`WYCKOFF_DNSE_API_*`, `WYCKOFF_DNSE_WS_URL` và in lời nhắc. Dòng đầu in máy chủ và tên biến khóa đang dùng.

**Chỉ chủ tài khoản dùng được.** Dữ liệu lấy bằng khóa của chủ hệ thống, cho người khác xem là phân phối lại
([data-source.md](data-source.md)). Các lớp dưới đây để người khác về kỹ thuật không thấy được dữ liệu realtime, và có
nhật ký chứng minh khi DNSE hỏi:

1. **API:** route realtime (dự kiến `GET /api/realtime/{symbol}`, Server-Sent Events) trả 403 với mọi tài khoản không
   phải admin, có test. Máy cá nhân không đặt admin thì chỉ chạy trên `127.0.0.1` như hiện nay.
2. **Cloudflare Access:** một Application riêng cho đường dẫn `/api/realtime/*` trên Azure, chỉ cho email của chủ hệ thống.
3. **Hai lớp:** bắt buộc cho admin trước khi bật realtime trên Azure (#78).
4. **Kết nối theo yêu cầu:** server chỉ mở WebSocket tới DNSE khi có phiên admin đang xem, đóng khi không còn ai xem.
5. **Không lưu, không chia sẻ:** nến realtime không ghi vào `cache/`, database, không vào trình quét, cảnh báo hay trang
   nào khác. Ngoại lệ do người dùng chọn ngày 30/11/2026: 4 chỉ số (VNINDEX, VN30, VN100, UPCOM; tới 27/12/2026 là HNX30, HNX thay cho hai mã sau) trên thẻ chỉ số của Bảng
   giá và trang Hôm nay hiện cho **mọi người dùng**, kể cả người chơi thử ([Chỉ số realtime](#chỉ-số-realtime)); người
   dùng tự xác nhận điều khoản khóa market data của DNSE cho phép hiển thị lại. Nến cổ phiếu, Bước giá: admin và thành
   viên kích hoạt bằng mã mời (#98).
6. **Nhật ký:** mỗi lần mở luồng realtime ghi tài khoản, giờ bắt đầu, giờ kết thúc, IP; cùng log của Cloudflare Access
   là bằng chứng chỉ chủ tài khoản dùng.

**Thử bằng khóa production** (20/11/2026, 11:01–11:03, `scripts/dnse_stream_probe.py HPG VNM FPT --seconds 120 --save`,
94 message trong `output/dnse_probe/20261120_110125.jsonl`):

- Khóa production chỉ có quyền market data xác thực và subscribe được cả bốn kênh.
- `ohlc.1D` (`T: "b"`) có `open`, `high`, `low`, `close`, `volume`, `time` (đầu phiên 09:00, giây Unix), `lastUpdated`.
  Giá tính bằng nghìn đồng như `cache/` nhưng **chưa điều chỉnh**: ngày có chia cổ tức, tách cổ phiếu thì nến realtime
  lệch với nến đã điều chỉnh, phải xử lý khi nối vào biểu đồ.
- `volume` của `ohlc.1D` là **tổng khối lượng từ đầu ngày, tính bằng cổ phiếu**, tăng dần qua từng message, không phải
  phần thay đổi. `totalVolumeTraded` và `matchQtty` của `tick` tính theo đơn vị 10 cổ phiếu: cả ba mã đều đúng tỉ lệ
  10 lần (HPG 562.250 so với 5.622.500).
- **Không có nến hiện tại ngay khi subscribe:** mỗi mã có số message `ohlc.1D` bằng đúng số message `tick` (HPG 13 và 13,
  VNM 6 và 6, FPT 28 và 28), tức nến chỉ được gửi khi có lệnh khớp. Mã ít giao dịch có thể chờ lâu mới có nến đầu tiên,
  nên lúc mở trang cần một nguồn ảnh chụp ban đầu (REST của production, chưa thử).
- Không nhận message nào của `ohlc.1W`. `security_definition` cũng không có, đúng tài liệu (gửi theo lô lúc 08:00 và 20:00).

**Còn lại trước khi code:** nguồn ảnh chụp nến khi mở trang; cách nối giá chưa điều chỉnh vào biểu đồ đã điều chỉnh; hỏi
DNSE bằng văn bản về cách dùng này (#48); duyệt thiết kế API và giao diện.

### Thiết kế (duyệt ngày 20/11/2026)

Đã làm phần server (PR 1): `wyckoff/realtime.py`, hai route ở bảng dưới, bảng `realtime_sessions`, test ở
`tests/test_realtime.py`. Chạy thử với khóa production ngày 20/11/2026 lúc 11:25: ảnh chụp REST và nến từ WebSocket khớp
nhau (HPG mở 20,3, cao 20,45, thấp 20,15). Đã làm giao diện (PR 2): `lib/useRealtime.ts`, `PriceChart`, token
`--color-live`; thử trên máy cá nhân cùng ngày, nhãn "Trực tiếp · cập nhật 11:30:00" và nến HPG khớp API. Đã làm phần
đưa lên Azure (PR 3): khóa qua Key Vault, biến trong compose, `WYCKOFF_REALTIME` mặc định tắt; bật theo
[Bật trên Azure](#bật-trên-azure) sau #78.

**Luồng dữ liệu.**

```
DNSE ws-openapi ──(1 kết nối, chỉ khi có người xem)──> RealtimeHub (RAM của api)
                                                           │  nến 1D mới nhất của từng mã đang xem
trình duyệt admin ──GET /api/realtime/{symbol}?tf= mỗi 3 giây──┘  (qua rewrite của Next, như mọi /api/*)
```

- **`wyckoff/realtime.py`, `RealtimeHub`:** một kết nối WebSocket tới DNSE dùng chung cho mọi tab. Mỗi lần gọi API gia
  hạn "đang xem" mã đó thêm 30 giây; mã hết hạn thì `unsubscribe`, không còn mã nào thì đóng kết nối. Chỉ mở trong
  09:00–15:05 ngày giao dịch. Giữ nến mới nhất của từng mã trong RAM, không ghi đĩa, không ghi database; khởi động lại
  api là mất.
- **Hỏi định kỳ 3 giây thay vì Server-Sent Events:** đi qua rewrite của Next và Cloudflare Tunnel như các route khác,
  không lo bộ đệm cắt luồng; nến ngày chậm 3 giây là đủ. Đổi sang SSE sau nếu cần.
- **Không đụng engine:** nến realtime không vào `AnalysisStore`, `cache/`, trình quét, cảnh báo. `drop_incomplete_today`,
  `test_no_lookahead`, `test_lifecycle_no_lookahead` giữ nguyên; thêm test chứng minh phân tích không thấy nến realtime.

**API** (admin và thành viên kích hoạt bằng mã mời, #98; người khác nhận 403 `realtime_members_only`, có test):

| Phương thức | Đường dẫn | Trả về |
|---|---|---|
| GET | `/api/realtime` | `{enabled, market_open}`: bật khi có `WYCKOFF_REALTIME=1`, đủ khóa `WYCKOFF_DNSE_MD_*` và là admin |
| GET | `/api/realtime/market/stocks` | Giá trong phiên của mọi mã HOSE cho trang Thị trường ([chi tiết](#giá-trong-phiên-của-mọi-mã-hose)) |
| GET | `/api/realtime/{symbol}?tf=1D\|1W` | `{status, bar, updated, note, quote}`; `quote` là dòng giá trực tiếp (#89, xem dưới) |
| GET | `/api/realtime/{symbol}/depth` | Bước giá ở Đầu tư giả lập (#89): kênh `top_price`, `tick_extra`, `foreign` chỉ đăng ký cho mã đang mở khung ([chi tiết](paper-trading.md#bước-giá)) |

**Dòng giá trực tiếp (#89).** `quote` có khi `status` là `live` hoặc `held`, `null` khi khác: `price` (giá khớp gần nhất),
`ref`, `ceiling`, `floor` (nghìn đồng), `change`, `change_pct` (so với tham chiếu), `qty`, `side` (lệnh khớp cuối, bên chủ
động), `volume` (cổ phiếu), `value` (đồng) trong ngày, `updated`. Để có KL lệnh cuối và GT, route này gia hạn luôn kênh
`tick_extra` (cùng các kênh Bước giá) cho mã đang xem; chưa có lệnh khớp trên luồng thì giá và KL lấy từ nến hôm nay,
`qty`, `value` là `null`. Giao diện (`components/dashboard/LiveQuote.tsx`): giá xanh khi trên tham chiếu, đỏ khi dưới,
vàng khi bằng, nền nháy khi giá đổi; bản đầy đủ dưới tiêu đề biểu đồ trang Cổ phiếu (KL khớp, Tổng KL, Tổng GT, TC),
bản gọn một dòng cạnh tiêu đề biểu đồ Đầu tư giả lập. Tắt nút Trực tiếp thì ẩn.

`status`: `live` (có nến), `waiting` (đã subscribe, chưa có lệnh khớp), `closed` (ngoài giờ, hoặc nến hôm nay đã có trong
`cache/`), `held` (nghi giá hôm nay đã điều chỉnh, xem dưới). `bar` là `{t, o, h, l, c, v}` cùng chuẩn với `bars` của
view model; khung 1W thì server gộp nến hôm nay vào nến tuần hiện tại (high, low, close, volume), giao diện không tự
tính. Ngày giờ trả theo ISO, giao diện định dạng bằng `lib/format.ts`.

**Hai vấn đề từ lần thử production:**

- *Không có nến lúc mới subscribe.* REST `/price/ohlc` của production (thử ngày 20/11/2026) trả nến ngày tới hết hôm
  qua, chưa có hôm nay, nhưng có nến 1 phút của hôm nay. `RealtimeHub.prime` lấy nến 1 phút từ 09:00 rồi gộp (mở cửa
  phút đầu, đóng cửa phút cuối, volume cộng dồn), một lần mỗi mã mỗi ngày, cùng giá tham chiếu `basicPrice` của
  `GET /price/{mã}/secdef` (bảng G1, nghìn đồng). Không lấy được thì `waiting` tới lệnh khớp đầu tiên.
- *Giá chưa điều chỉnh.* Ngày bình thường giá realtime và `cache/` (lấy sau 15:00 hôm trước) cùng mặt bằng giá. Ngày
  giao dịch không hưởng quyền thì lịch sử trong `cache/` còn ở mặt bằng cũ tới lần đồng bộ sau. Có giá tham chiếu (từ `security_definition`
  hoặc REST) thì so với giá đóng cửa cuối trong `cache/`: lệch quá một bước giá thì trả `held`, không vẽ nến và ghi chú
  "Giá hôm nay đã điều chỉnh, chờ đồng bộ". Chưa có giá tham chiếu thì dùng biên độ của sàn (HOSE 7%, HNX 10%, UPCOM
  15%): giá mở cửa realtime vượt biên so với giá đóng cửa trong `cache/` thì cũng `held`.

**Giao diện** (`ProChart` ở `/co-phieu/[symbol]`):

- Chỉ hiện khi `/api/realtime` trả `enabled`. Nút bật tắt **Trực tiếp** trên thanh của biểu đồ, mặc định bật, nhớ lựa
  chọn bằng `localStorage`; tắt thì ngừng gọi API và hub tự đóng sau 30 giây.
- Nến hôm nay vẽ khác nến đã đóng (thân rỗng, màu token mới `--color-live` có comment công dụng), cột volume cùng kiểu.
  Không có nhãn sự kiện, pha hay giai đoạn trên nến này.
- Trạng thái ở hàng menu của trang (từ 29/12/2026): "Trực tiếp", "Chờ lệnh khớp đầu tiên", "Giá hôm nay đã điều chỉnh,
  chờ đồng bộ", hoặc "Dữ liệu cuối phiên" khi `closed`. Chú giải khi rê chuột: "Nến đang hình thành, chưa dùng cho phân tích".
- Không thêm chữ gợi ý mua bán; nhãn chỉ mô tả trạng thái dữ liệu.
- Chỉ hỏi khi tab đang hiện (`document.visibilityState`); tab ẩn thì ngừng và hub tự bỏ mã sau 30 giây. Mã DEMO không
  hỏi. Đặc tả trạng thái ở [handoff-dashboard.md](handoff-dashboard.md#components).

**Cấu hình và lưu trữ:**

- `WYCKOFF_REALTIME=1` bật tính năng, mặc định tắt. Khóa `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET`,
  `WYCKOFF_DNSE_MD_WS_URL`; trên Azure khóa vào Key Vault theo [Thêm khóa mới](deploy.md#thêm-khóa-mới)
  (`keyvault_secrets.py`, `secret_files.py`, `docker-compose.azure.yml`).
- Bảng `realtime_sessions` (migration mới): tài khoản, IP, giờ bắt đầu, giờ kết thúc, số mã đã xem. Đây là lớp 6.
- Trên Azure chỉ đặt `WYCKOFF_REALTIME=1` sau khi có Cloudflare Access riêng cho `/api/realtime*` và hai lớp cho admin
  (#78). Máy cá nhân bật được ngay.

**Chia PR:** (1) `RealtimeHub`, API, nhật ký, test với DNSE giả, kiểm tra REST ảnh chụp; (2) giao diện; (3) đưa lên
Azure: Key Vault, compose, Access, sau #78.

**Đã chốt khi duyệt:** hỏi định kỳ 3 giây (chưa cần SSE); nút Trực tiếp mặc định bật; nghi giá đã điều chỉnh thì
`held`, không vẽ nến.

### Chỉ số realtime

Thẻ chỉ số ở Bảng giá (docs/paper-trading.md#thẻ-chỉ-số) dùng hai kênh của cùng kết nối `RealtimeHub` (30/11/2026):

- `market_index.{VNINDEX|VN30|VN100|UPCOM}.json`, `symbols: []`: tin `T: "mi"` mỗi 5 giây. `valueIndexes` điểm,
  `priorValueIndexes` tham chiếu, `highestValueIndexes` / `lowestValueIndexes` cao, thấp, `totalVolumeTraded` KL cổ
  phiếu (= khớp lệnh `contauctAccTrdVol` + thỏa thuận `blkTrdAccTrdVol`), `grossTradeAmount` giá trị **tỷ đồng**,
  `fluctuationUp/Down/SteadinessIssueCount` số mã tăng, giảm, đứng, `fluctuationUpper/LowerLimitIssueCount` trần, sàn
  (VN30 không gửi hai trường này), giờ ở `transactTime` `{Seconds, Nanos}`.
- `ohlc.1.json` với 4 mã chỉ số: tin `T: "b"`, `resolution: "1"`, `type: "INDEX"`, nến phút đang hình thành (`time` đầu
  phút, `volume` KL trong phút tới lúc gửi), khoảng 1 tin mỗi giây; chỉ có phút hiện tại, không có phút đã qua.

VN100, UPCOM thay HNX30, HNX từ 28/12/2026. Thử thứ Bảy 26/12/2026: đăng ký được cả hai, nhưng DNSE cũng báo đăng ký được với
tên mã không có thật, nên chỉ biết chắc có tin khi xem trong phiên. Không có tin thì thẻ dùng nến phút REST (REST có đủ hai mã).

Thử ngày 30/11/2026 10:38 bằng khóa production (40 giây, 47 tin): VNINDEX 1.647,6, tham chiếu 1.653,9, KL 142.902.388,
giá trị 2.959,92 tỷ, 116 tăng, 146 giảm, 59 đứng; nến phút REST `/price/ohlc` lúc đó chưa có nến nào của hôm nay.

- Hub nghe khi có người xem thẻ trong giờ giao dịch: mỗi lần gọi `/api/market/indices-intraday` gia hạn
  `INDEX_LEASE_SECONDS` (90 giây), hết hạn thì bỏ đăng ký. Chỉ chạy khi `WYCKOFF_REALTIME=1` và có khóa
  `WYCKOFF_DNSE_MD_*`; tắt thì thẻ dùng nến phút REST như trước.
- Tin giữ trong RAM (`index_ticks`, `index_minutes`), không ghi database. Server khởi động lại giữa phiên thì đường điểm
  có khoảng trống từ nến REST cuối tới lúc nghe lại, tới khi REST bắt kịp; điểm, KL, giá trị đúng ngay vì là tổng cả ngày.
- Route không ghi `realtime_sessions` (không theo tài khoản, như mọi số liệu thị trường công khai).

### Giá trong phiên của mọi mã HOSE

Mốc **1 phiên** ở phần Cổ phiếu của `/thi-truong` cho hơn 300 hình tròn di chuyển theo giá trong phiên (23/12/2026,
`wyckoff/market_live.py`, `GET /api/realtime/market/stocks`). Cùng quyền với nến realtime; người khác nhận 403 và giao
diện giữ phiên đã đóng.

Đo bằng khóa production ngày 23/12/2026:

- WebSocket: tối đa **200 kênh** (mỗi mã một kênh), đăng ký 316 mã bị `SUBSCRIBE_FAILED`, `MAX_CHANNELS_EXCEEDED`.
- `GET /price/{mã}/trades/latest?boardId=G1`: lệnh khớp mới nhất, `X-Ratelimit-Limit: 100000`, hạn mức đặt lại sau
  khoảng một ngày.
- `GET /price/{mã}/secdef`: hạn mức riêng, thấp hơn nhiều: trả 429 `OA-400` sau vài trăm lần gọi trong khoảng 10 phút và
  còn chặn ít nhất vài phút sau đó. Bước giá cũng dùng đường này.

Vì vậy giá ghép từ hai nguồn: mã hub đang nghe `tick_extra` (rổ VN30 của Bảng giá) lấy thẳng lệnh khớp trong RAM; các mã
còn lại hỏi `trades/latest` xoay vòng, 50 mã mỗi 20 giây (mã của danh sách đang mở ở cột trái trang Phương pháp Wyckoff, gửi bằng `?ds=<id>`, rồi vốn hóa lớn nhất), mã khác mỗi 120 giây (dưới 70.000 lần mỗi
phiên). Chỉ chạy khi có người đang xem (gia hạn 45 giây mỗi lần gọi), trong giờ khớp lệnh; nghỉ trưa và sau 14:46 mỗi mã
hỏi thêm một lần để chốt. Tham chiếu ban đầu là đóng cửa phiên trước trong `cache/`, rồi xác nhận dần bằng `secdef` một mã
mỗi 4 giây, mã lệch nhiều nhất trước; lỗi thì nghỉ 15 phút. Trước khi được xác nhận, mã ở ngày không hưởng quyền có thể
hiện % sai.

Trả về `status` (`off` ngoài phiên hoặc số cuối phiên đã có, `loading` chưa hỏi đủ 90% số mã, `waiting`, `live`, `closed`
chờ số cuối ngày), `session_day`, `updated`, `loaded`, `total`, `stocks` (mã -> giá, %, trạng thái giá), `distribution`
(số mã tăng, giảm, đứng, `untraded` chưa khớp lệnh, trung vị, VN-Index, số mã kém VN-Index). Giá chỉ nằm trong RAM, không
vào `cache/`, database, phân tích. Test: `tests/test_market_live.py`.

### Bật trên Azure

PR 3 đưa sẵn khóa và biến vào `docker-compose.azure.yml`, nhưng `WYCKOFF_REALTIME` để trống: VM không mở kết nối nào tới
DNSE và `/api/realtime` trả `enabled: false`. Khóa có trong Key Vault mà chưa bật thì không được dùng.

Không cần đổi gì ở Cloudflare Tunnel hay Next: trình duyệt chỉ gọi HTTP `/api/realtime/*` mỗi 3 giây, WebSocket chỉ nằm
giữa container `api` và DNSE (kết nối đi ra, NSG mặc định cho phép). `serve.py` chạy một tiến trình uvicorn nên chỉ có
một `RealtimeHub` và một kết nối WebSocket.

Làm theo thứ tự; thiếu bước nào thì chưa bật:

1. **Hai lớp cho admin (#78)** đã lên Azure và đã bật cho tài khoản admin. Bắt buộc mặc định: deploy bản có #78
   xong, admin đăng nhập là được chuyển tới thẻ Bảo mật để bật ([accounts.md](accounts.md#xác-thực-hai-lớp)).
2. **Hỏi DNSE bằng văn bản (#48)** về việc xem nến realtime bằng khóa của mình trên server riêng, chỉ mình xem.
3. **Cloudflare Access riêng.** Trong Zero Trust, **Access > Applications**, tạo Application **Self-hosted** cho
   `paper2pro.com` với đường dẫn `api/realtime`, chính sách **Allow** chỉ email của chủ hệ thống. Access ưu
   tiên Application có đường dẫn cụ thể hơn, nên đường này không theo chính sách chung của tên miền con. Thử bằng một
   email khác: `https://paper2pro.com/api/realtime` phải dừng ở màn hình Access.
4. **Đặt khóa vào Key Vault** (máy cá nhân), cùng khóa với `.env` máy cá nhân:

   ```bash
   read -rs V && az keyvault secret set --vault-name <tên-vault> -n wyckoff-dnse-md-api-key --value "$V" -o none; unset V
   read -rs V && az keyvault secret set --vault-name <tên-vault> -n wyckoff-dnse-md-api-secret --value "$V" -o none; unset V
   ```

5. **Tắt realtime ở máy cá nhân:** bỏ `WYCKOFF_REALTIME=1` khỏi `.env` rồi khởi động lại `serve.py`. Chưa thử DNSE có
   cho hai kết nối WebSocket cùng lúc bằng một khóa không. Lấy giá ngày bằng REST (#46) vẫn dùng chung khóa được.
6. **Bật trên VM** (thư mục `/opt/wyckoff-agent`):

   ```bash
   sudo systemctl restart wyckoff-secrets
   sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py --dry-run   # hai khóa dnse-md phải là "có"
   echo 'WYCKOFF_REALTIME=1' >> .env
   docker compose -f docker-compose.azure.yml up -d api
   ```

7. **Kiểm tra** trong giờ giao dịch:
   - Đăng nhập admin, mở `/co-phieu/HPG`: có nút Trực tiếp và nhãn "Trực tiếp · cập nhật ...".
   - Tài khoản không phải admin gọi `/api/realtime/HPG` nhận 403.
   - Nhật ký có phiên vừa xem:

     ```bash
     psql "host=<tên-server>.postgres.database.azure.com port=5432 dbname=wyckoff user=wyckoff sslmode=require" \
       -c "SELECT ip, started_at, ended_at, symbols FROM realtime_sessions ORDER BY started_at DESC LIMIT 10"
     ```

Tắt lại: xóa dòng `WYCKOFF_REALTIME=1` khỏi `.env` trên VM rồi chạy `docker compose -f docker-compose.azure.yml up -d api`.

## Chạy trên server

- Đặt `WYCKOFF_DATA_KEY` (trên Azure là khóa `wyckoff-data-key` trong Key Vault,
  [deploy.md](deploy.md#khóa-trong-key-vault)). Khóa của server khác khóa trên máy phát triển vì mỗi database có khóa
  riêng. Đặt khóa vào vault rồi chạy `sudo systemctl restart wyckoff-secrets` trước khi deploy.
- Trước khi bật `WYCKOFF_DNSE_TRADING_LIVE=1`, đặt hai trần ở thẻ Giới hạn an toàn; chưa đặt thì lệnh bị chặn (#76).
- `WYCKOFF_DNSE_BASE_URL`, `WYCKOFF_DNSE_TRADING`, `WYCKOFF_DNSE_TRADING_LIVE` đặt trong `.env` của VM, không phải bí
  mật. `docker-compose.azure.yml` chuyển ba biến này vào container `api`; container không đọc `.env` của VM, nên
  biến không có trong `environment:` của compose thì không tới được API. Dùng khóa Sandbox thì đặt
  `WYCKOFF_DNSE_BASE_URL=https://sb-openapi.dnse.com.vn`, sửa `.env` xong chạy `dc up -d` ([release.md](release.md)).
- Key, secret DNSE không đặt trên server: mỗi người dùng nhập ở `/tai-khoan/ket-noi`.
- VM cần ra được `https://openapi.dnse.com.vn` hoặc `https://sb-openapi.dnse.com.vn` (cổng 443).
- Điều khoản DNSE: dữ liệu chỉ phục vụ mục đích của chính khách hàng ([data-source.md](data-source.md)). Mỗi người dùng
  dùng key của chính mình; giai đoạn 1 chỉ chủ hệ thống dùng. Mở cho người khác thì chờ kết luận pháp lý (#48).

## Test

- `tests/test_dnse.py`: chữ ký, client chỉ GET, đọc vị thế (gộp, đổi đơn vị, mốc 9 chữ số lẻ, ngày theo giờ Việt
  Nam), xem trước, khóa mã hóa và tách người dùng, luồng API với DNSE giả, phân quyền; #69: đọc lịch sử lệnh (dạng
  Sandbox và đặc tả, thiếu dòng), khớp Mua thêm và Chốt, lệnh khớp thêm, lệnh đã dùng tách người dùng, luồng đồng bộ
  mua thêm, chốt một phần rồi bán hết, lịch sử thiếu thì sửa thẳng.
- `tests/test_dnse_trading.py` (#20): chữ ký và token của lệnh ghi, kiểm tra trước khi gửi, sổ lệnh, token hết hạn,
  tắt mặc định, chặn ngoài Sandbox, chỉ admin, OTP và token không vào log, luồng đặt, sửa, hủy với DNSE giả.
- `tests_ui/test_order_ticket_ui.py` (#72): nút Mua, Bán ẩn khi chưa bật đặt lệnh hoặc chưa kết nối; hộp đặt lệnh
  khóa mã, giá trống; Kiểm tra lệnh → Xác nhận → OTP → Gửi. Trạng thái và route lệnh giả ở trình duyệt.
- `tests_ui/test_broker_ui.py`: kết nối ở `/tai-khoan/ket-noi`, đồng bộ ở `/danh-muc` (lệnh mua thêm từ lịch sử lệnh); DNSE giả là máy chủ HTTP trên
  127.0.0.1 (`dnse_url` trong `tests_ui/conftest.py`).
