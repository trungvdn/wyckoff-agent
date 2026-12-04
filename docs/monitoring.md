# Giám sát bằng Azure Monitor

Lộ trình ra mắt, mục 1.4. API gửi request, lỗi và log lên Application Insights, trình duyệt gửi lỗi JavaScript và trang xem; Azure dựng dashboard, Workbook và cảnh báo. Không có `APPLICATIONINSIGHTS_CONNECTION_STRING` thì không bật gì, không nạp thư viện (máy phát triển, test).

| Thành phần | Ở đâu |
|---|---|
| Gửi dữ liệu từ API | [wyckoff/telemetry.py](../wyckoff/telemetry.py), bật trong `create_app` |
| Gửi dữ liệu từ trình duyệt | [web/lib/telemetry.ts](../web/lib/telemetry.ts), nạp bởi `TelemetryRoot` trong `app/layout.tsx` ([mục Trình duyệt](#trình-duyệt)) |
| Hạ tầng | [deploy/azure/monitoring.bicep](../deploy/azure/monitoring.bicep): Log Analytics `log-mamola`, Application Insights `appi-mamola`, Action group `ag-mamola`, Logic App `logic-mamola-telegram`, 8 cảnh báo, Portal Dashboard `dash-mamola`, Workbook "Mamola - Sức khỏe hệ thống" ([workbook-health.json](../deploy/azure/workbook-health.json)) |
| Kiểm tra từ bên ngoài | UptimeRobot gọi `/api/status` ([runbook.md](runbook.md#theo-dõi)): VM chết thì Azure trong VM cũng im |

Chưa có: sự kiện nghiệp vụ, phễu, cohort, job trễ (PR 3).

## Dữ liệu gửi đi

- **Request** của API, trừ `/api/health` (Docker gọi vài giây một lần). Mỗi request có nhóm `mamola.api_group`:

  | Nhóm | Tiền tố |
  |---|---|
  | `learning` | `/api/courses`, `/api/journey` |
  | `paper` | `/api/paper`, `/api/realtime`, `/api/market`, `/api/quote`, `/api/trial`, `/api/stocks` |
  | `portfolio` | `/api/portfolio`, `/api/watchlist`, `/api/forward-test`, `/api/broker`, `/api/orders`, `/api/rules`, `/api/rule-sets` |
  | `contest` | `/api/contests`, `/api/share`, `/api/admin/contests` |
  | `other` | còn lại |

- **Exception** khi request lỗi, thông báo đã qua bộ che khóa của `wyckoff/logredact.py`.
- **Log** của logger `wyckoff.*` từ mức WARNING; INFO không gửi.
- **Gọi ra ngoài** (httpx, requests, urllib3: DNSE, Claude, Gemini) chỉ gửi khi lỗi. Không ghi truy vấn Postgres.
- **Live Metrics** và bộ đếm hiệu năng của tiến trình (CPU, RAM): đọc trực tiếp, không tính vào dung lượng ghi.

Không gửi: IP, user agent, query string, đường dẫn thật. Đường dẫn thay bằng mẫu route (`/api/portfolio/{symbol}/close`), nên mã cổ phiếu, mã giải, token trong đường dẫn không ra khỏi server; đường không khớp route chỉ còn tên phương thức. Người dùng chỉ có ID ẩn danh 16 ký tự: HMAC-SHA256 của tên đăng nhập với khóa suy từ `WYCKOFF_DATA_KEY` (`enduser.id`, `enduser.pseudo.id`). Đổi `WYCKOFF_DATA_KEY` thì ID ẩn danh đổi theo, số người dùng trên Azure đếm lại từ đầu. Thiếu khóa thì không gắn ID.

Dữ liệu nằm ở vùng của resource group (`eastasia`), cùng nơi với Postgres.

## Trình duyệt

Giao diện gọi `GET /api/telemetry` một lần khi mở (route công khai để bắt cả lỗi ở trang đăng nhập). API chưa bật Application Insights thì trả `{}` và giao diện không nạp SDK; bật thì trả `{connection_string, user}`, giao diện nạp `@microsoft/applicationinsights-web` bằng dynamic import (chunk riêng, không nằm trong bundle chính). Connection string không phải bí mật: SDK trình duyệt nào cũng lộ nó, nó chỉ cho phép ghi vào Application Insights.

| Gửi | Cách bắt |
|---|---|
| Lỗi JavaScript không bắt, promise bị từ chối không bắt | SDK (`window.onerror`, `unhandledrejection`) |
| Lỗi dựng trang bắt ở các `error.tsx` | `reportError(error, "<trang>")`: React không đưa lỗi đã bắt lên `window.onerror`; kèm `boundary` và `digest` |
| Trang xem | `TelemetryRoot` theo `usePathname`, mỗi lần đổi đường dẫn; kèm thời gian tải lần đầu (`PageviewPerformance`) |

Làm sạch trước khi gửi (telemetry initializer trong `web/lib/telemetry.ts`):

- Đường dẫn thành mẫu route bằng `routePattern`: `/co-phieu/HPG/co-ban` thành `/co-phieu/[symbol]/co-ban`; tương tự `/chia-se/[token]`, `/giai-dau/[code]`, `/goi-dang-ky/hoa-don/[id]`. Khóa học giữ mã bài (nội dung công khai, cần cho phễu học). Đường lạ chỉ giữ 3 đoạn đầu. Thêm trang động mới có tham số riêng tư thì thêm vào `ROUTES`.
- Bỏ query, hash, trang trước (`refUri`), tiêu đề trang (thường có mã cổ phiếu), `url` của lỗi. URL cùng origin trong thông báo lỗi, stack, `errorSrc` cũng qua `scrubUrls`.
- `ai.location.ip` là `0.0.0.0` nên Azure không suy ra thành phố.
- Không cookie, không localStorage, sessionStorage (`disableCookiesUsage`, `isStorageUseDisabled`, `enableSessionStorageBuffer: false`): lỗi chưa kịp gửi khi đóng tab thì mất. Mỗi lần tải trang SDK tự sinh `user_Id`, `session_Id` mới; người dùng thật đếm theo `user_AuthenticatedId` (cùng ID ẩn danh với API, lấy lại sau khi đăng nhập).
- Tắt theo dõi fetch, XHR (`disableAjaxTracking`, `disableFetchTracking`): lời gọi `/api` đã có ở phía API, và URL có mã cổ phiếu.

Không lấy mẫu phía trình duyệt: số trang xem nhỏ so với request API. Thông báo lỗi gửi nguyên văn sau khi lọc URL; thông báo do API trả có thể chứa mã cổ phiếu.

Thử trên máy không cần Azure: chạy một máy nhận giả ghi mọi POST (trả CORS và `{"itemsReceived": n, "itemsAccepted": n, "errors": []}`), đặt `APPLICATIONINSIGHTS_CONNECTION_STRING=InstrumentationKey=<uuid bất kỳ>;IngestionEndpoint=http://127.0.0.1:<cổng>/` cho `serve.py`, build web với `WYCKOFF_API_URL` trỏ đúng API (rewrite chốt lúc build). Kiểm 04/12/2026: trang xem, lỗi, promise không còn mã cổ phiếu, query; `document.cookie`, sessionStorage rỗng.

Chính sách quyền riêng tư (cập nhật 04/12/2026) thêm dòng Thống kê sử dụng và câu về dịch vụ giám sát của Azure. Giữ bản 3 theo quyết định của người dùng ngày 04/12/2026: không bắt đồng ý lại.

## Lấy mẫu

Mọi request vẫn được ghi trong tiến trình (Live Metrics đếm đủ); chỉ phần gửi lên Azure được lọc:

| Request | Gửi lên |
|---|---|
| 5xx, 429, có exception | Tất cả |
| Route gọi lặp: `/api/realtime/*`, `/api/paper/board`, `/api/market/indices-intraday`, `/api/notifications/summary`, `/api/contests/{code}/ceremony/presence`, video bài học | 1% (`WYCKOFF_TELEMETRY_POLL_SAMPLE`, mặc định `0.01`) |
| Còn lại, kể cả 401, 403 | 20% (`WYCKOFF_TELEMETRY_SAMPLE`, mặc định `0.2`) |

Quyết định theo trace id nên tất định. Mỗi bản ghi mang `_MS.sampleRate`; Azure nhân số đếm lại (`sum(itemCount)`), nên số request, tỷ lệ lỗi trên dashboard là ước tính của tổng thật. Số người dùng (`users/count`, `dcount(user_AuthenticatedId)`) chỉ đếm trên bản ghi được gửi nên thấp hơn thật.

Vì sao cần: giao diện gọi Bước giá 2 giây một lần, nến realtime 3 giây một lần. 50 người cùng lúc tạo khoảng 1 triệu request mỗi ngày giao dịch; gửi hết thì vượt 5 GB miễn phí sau vài ngày.

## Dung lượng

- Trần ngày `dailyCapGb` (mặc định 0,13 GB) ở Log Analytics: 0,13 × 31 ngày ≈ 4 GB/tháng, dưới 5 GB miễn phí. Chạm trần thì Log Analytics ngừng ghi tới 0 giờ UTC (7 giờ sáng giờ Việt Nam) và cảnh báo "Chạm trần dung lượng ghi" gửi tới người trực.
- Xem dung lượng thật ở ô cuối Workbook (bảng `Usage` theo ngày, loại dữ liệu). Gần chạm trần thường xuyên thì giảm `WYCKOFF_TELEMETRY_SAMPLE` trước khi nâng trần.
- Giữ 90 ngày (`retentionDays`) để đủ dữ liệu cho cohort D30. Application Insights miễn phí lưu trữ tới 90 ngày.

## RAM

Đo ngày 04/12/2026 trong `python:3.12-slim` với `requirements-prod.txt`, app FastAPI có pandas, 2.000 request, exporter trỏ vào địa chỉ không có máy chủ: RSS từ 92 MB lên 131 MB, **tăng 39 MB**. Container api giới hạn 512 MB, đỉnh đo khi quét 318 mã khoảng 100 MB (`docker-compose.azure.yml`). Sau khi bật trên VM, theo dõi ô "VM: RAM còn trống" của dashboard và cảnh báo RAM dưới 150 MB; vượt thì tắt bằng cách để trống secret (mục [Tắt](#tắt)).

## Cảnh báo

| Cảnh báo | Điều kiện | Loại |
|---|---|---|
| VM CPU trên 80% | Trung bình 5 phút | Metric |
| VM RAM còn dưới 150 MB | Trung bình 5 phút; VM chỉ có metric RAM còn trống, không có % khi không cài agent | Metric |
| VM sắp hết tín dụng CPU | Dưới 30, 15 phút; VM dòng B hết tín dụng thì bị bóp CPU | Metric |
| Postgres CPU trên 70% | Trung bình 15 phút | Metric |
| Postgres ổ đĩa trên 80% | Lớn nhất 15 phút | Metric |
| Hơn 10 lỗi 5xx trong 5 phút | `requests/failed` mã 500, 502, 503, 504 | Metric |
| Độ trễ nhóm paper trên 2000 ms | p95 trong 15 phút, ít nhất 20 request được gửi lên | Log (KQL) |
| Chạm trần dung lượng ghi | `_LogOperation` có `OverQuota` | Log (KQL) |

Nơi nhận (Action group `ag-mamola`): email `alertEmail`, thông báo đẩy của app Azure trên điện thoại (đăng nhập app bằng cùng email), Telegram qua Logic App (khi có `telegramChatId` và `telegramBotToken`). Metric alert tự gửi tin "Đã hồi phục" khi chỉ số trở lại bình thường.

## Chi phí

Giá nhớ lại, chưa tra bảng giá; kiểm bằng Azure Pricing Calculator trước khi bật:

| Hạng mục | Ước tính mỗi tháng |
|---|---|
| Ghi dữ liệu Application Insights | 0 khi dưới 5 GB (trần ngày giữ dưới 4 GB) |
| 6 metric alert | khoảng 0,6 USD |
| 2 log alert (15 phút, 1 giờ) | khoảng 1–2 USD |
| Logic App Consumption | gần 0 (vài chục lần chạy) |
| Dashboard, Workbook, Live Metrics, email, thông báo đẩy | 0 |

## Triển khai

Chạy trên máy cá nhân sau `az login`, trong thư mục repo. Cần Bicep: `az bicep install`.

```bash
RG=rg-wyckoff-staging
VAULT=<tên-vault>
# Token bot lấy thẳng từ Key Vault vào biến, không in ra
TG_TOKEN=$(az keyvault secret show --vault-name $VAULT --name telegram-bot-token --query value -o tsv)

az deployment group what-if -g $RG -f deploy/azure/monitoring.bicep \
  -p postgresServerName=<tên-server> alertEmail=<email-trực> telegramChatId=<chat-id> telegramBotToken="$TG_TOKEN"

az deployment group create -g $RG -f deploy/azure/monitoring.bicep \
  -p postgresServerName=<tên-server> alertEmail=<email-trực> telegramChatId=<chat-id> telegramBotToken="$TG_TOKEN"
unset TG_TOKEN
```

- `telegramChatId`: chat của người trực, cùng giá trị `TELEGRAM_CHAT_ID` trong `.env` của VM. Bỏ hai tham số Telegram thì chỉ nhận email và thông báo đẩy.
- Chạy lại lệnh `create` là cập nhật tại chỗ (tên tài nguyên cố định).
- Thử đường Telegram: Portal > Monitor > Alerts > Action groups > `ag-mamola` > **Test**, chọn mẫu Metric alert.

Đưa connection string vào Key Vault rồi khởi động lại api trên VM:

```bash
CONN=$(az monitor app-insights component show -g $RG -a appi-mamola --query connectionString -o tsv)
az keyvault secret set --vault-name $VAULT --name applicationinsights-connection-string --value "$CONN" -o none
unset CONN
```

```bash
# Trên VM, trong /opt/wyckoff-agent, sau khi đã deploy bản code có wyckoff/telemetry.py
sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py
docker compose -f docker-compose.azure.yml up -d
docker compose -f docker-compose.azure.yml logs api | grep "Application Insights"
```

Log có dòng "Bật Application Insights: mẫu 20%, route gọi lặp 1%" là đã bật. Mở Application Insights `appi-mamola` > **Live Metrics** để thấy request ngay; dashboard `dash-mamola` và Workbook có dữ liệu sau vài phút.

Cài lần đầu `az extension add -n application-insights` nếu lệnh `az monitor app-insights` báo thiếu.

## Xem

- **Portal Dashboard `dash-mamola`** (Portal > Dashboard, chọn "Mamola - Giám sát"): request/giây, người dùng, request lỗi, exception, thời gian phản hồi trung bình, CPU, tín dụng CPU, RAM còn trống của VM, CPU, RAM, ổ đĩa của Postgres.
- **Workbook "Mamola - Sức khỏe hệ thống"** (Application Insights `appi-mamola` > Workbooks): bảng theo nhóm (request, 5xx, 429, p50, p95), độ trễ p95 và số request theo nhóm, người dùng hoạt động, request lỗi, exception, log cảnh báo, dung lượng ghi theo ngày.
- **Live Metrics**: request/giây, lỗi, CPU, RAM của tiến trình api theo thời gian thực.

## Tắt

Xóa secret `applicationinsights-connection-string` trong Key Vault (`az keyvault secret delete`), chạy lại `keyvault_secrets.py` và `up -d`: khóa không bắt buộc nên script ghi file rỗng, `wyckoff/telemetry.py` không bật. Tài nguyên Azure giữ nguyên, không tốn ghi dữ liệu. Xóa hẳn: xóa các tài nguyên tên `*mamola*` trong resource group.

Đổi tỷ lệ mẫu: đặt `WYCKOFF_TELEMETRY_SAMPLE`, `WYCKOFF_TELEMETRY_POLL_SAMPLE` (0 đến 1) trong `.env` của VM rồi `up -d`.
