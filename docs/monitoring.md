# Giám sát bằng Azure Monitor

Lộ trình ra mắt, mục 1.4. API gửi request, lỗi và log lên Application Insights, trình duyệt gửi lỗi JavaScript và trang xem; Azure dựng dashboard, Workbook và cảnh báo. Không có `APPLICATIONINSIGHTS_CONNECTION_STRING` thì không bật gì, không nạp thư viện (máy phát triển, test).

| Thành phần | Ở đâu |
|---|---|
| Gửi dữ liệu từ API | [wyckoff/telemetry.py](../wyckoff/telemetry.py), bật trong `create_app` |
| Gửi dữ liệu từ trình duyệt | [web/lib/telemetry.ts](../web/lib/telemetry.ts), nạp bởi `TelemetryRoot` trong `app/layout.tsx` ([mục Trình duyệt](#trình-duyệt)) |
| Sự kiện nghiệp vụ | `telemetry.track_event` trong API và script ([mục Sự kiện nghiệp vụ](#sự-kiện-nghiệp-vụ)) |
| Job trên VM | [scripts/job_heartbeat.py](../scripts/job_heartbeat.py) qua drop-in [deploy/wyckoff-heartbeat.conf](../deploy/wyckoff-heartbeat.conf) ([mục Job chạy đúng giờ](#job-chạy-đúng-giờ)) |
| Hạ tầng | [deploy/azure/monitoring.bicep](../deploy/azure/monitoring.bicep): Log Analytics `log-mamola`, Application Insights `appi-mamola`, Action group `ag-mamola`, Logic App `logic-mamola-telegram`, 10 cảnh báo, ngân sách tháng `budget-mamola` (tùy chọn), Portal Dashboard `dash-mamola`, Workbook "Mamola - Sức khỏe hệ thống" ([workbook-health.json](../deploy/azure/workbook-health.json)) và "Mamola - Hành vi người dùng" ([workbook-behavior.json](../deploy/azure/workbook-behavior.json)) |
| Kiểm tra từ bên ngoài | UptimeRobot gọi `/api/status` ([runbook.md](runbook.md#theo-dõi)): VM chết thì Azure trong VM cũng im |

Chưa có: bản đồ dùng tính năng (Nice-to-have của lộ trình 1.4).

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
- **Log** của logger `wyckoff.*` từ mức WARNING; INFO không gửi. Bản gửi lên Azure đã che khóa (`wyckoff/logredact.py`) và email (`a***@vidu.vn`); log Docker giữ nguyên.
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

## Sự kiện nghiệp vụ

Bảng `customEvents`, không lấy mẫu. Người dùng là ID ẩn danh (`user_AuthenticatedId`), cùng cách băm với request. Không có email, mã cổ phiếu, giá, khối lượng, chiều mua bán.

| Sự kiện | Khi nào | Thuộc tính |
|---|---|---|
| `signup` | Tạo tài khoản mới bằng email hoặc Google | `method` (`email`, `google`), `from_trial` |
| `email_verified` | Nhập đúng mã gửi tới email (`method: code`), mở link xác minh; đăng ký Google tính luôn | `method` |
| `account_activated` | Nhập đúng mã mời (#98) | |
| `trial_started`, `trial_claimed` | Bắt đầu chơi thử; dữ liệu chơi thử chuyển sang tài khoản | |
| `lesson_completed` | Lần đầu học xong một bài (xem lại không đếm) | `course`, `lesson`, `done` (số bài đã xong của khóa) |
| `paper_order_placed` | Đặt lệnh Đầu tư giả lập thành công | `account` (`practice`, `contest`), `trial` |
| `paper_fill` | Lệnh Đầu tư giả lập đóng với kết quả có khớp (khớp toàn bộ hoặc một phần), kể cả khớp trong phiên | `outcome` (`filled`, `partial_closed`) |
| `alert_received` | `scripts/send_alerts.py` gửi được cảnh báo tới người dùng (chạy thật, không `--dry-run`) | `channels` (số kênh) |
| `user_active` | Lần đầu trong ngày (giờ Việt Nam) người dùng gọi API | `kind` (`account`, `trial`) |
| `llm_call` | Mỗi lượt có gọi LLM (diễn giải, hỏi Agent, tóm tắt vĩ mô) | `kind`, `model`, `source`, `calls`, `input_tokens`, `output_tokens`, `cost_usd`, `priced` |
| `email_sent` | Gửi được một email qua SMTP | |
| `job_run` | Một unit `wyckoff-*.service` trên VM dừng | `job`, `result`, `exit_status`, `duration_s`, `price_age_h` |

Trong API sự kiện đi qua logger `wyckoff.events` cùng pipeline với log. Script trong container (`send_alerts.py`, `sync_macro.py`...) không dựng pipeline: có `APPLICATIONINSIGHTS_CONNECTION_STRING` thì `track_event` gửi thẳng một bản ghi bằng HTTP (`send_direct`, thời gian chờ 5 giây, lỗi bỏ qua). Số nằm trong `customDimensions` dạng chữ, đọc bằng `todouble()`.

Workbook "Mamola - Hành vi người dùng" dựng từ các sự kiện này:

- **Phễu kích hoạt** theo tuần đăng ký: lượt mở trang (page view của trình duyệt, đếm theo lần tải trang), đăng ký, xác minh email, học xong bài đầu, lệnh giả lập đầu, có lệnh khớp (`paper_fill`), nhận cảnh báo (`alert_received`), kèm tỷ lệ trên số đăng ký. Bước sau tính tới hôm nay, không giới hạn trong tuần đăng ký. Lượt mở trang không nối được với người đăng ký (trình duyệt không lưu ID), chỉ để so số lượng.
- **Chơi thử** theo tuần: bắt đầu, có đặt lệnh, đăng ký từ chơi thử, nhận dữ liệu.
- **Cohort** theo tuần đăng ký: tỷ lệ có `user_active` đúng ngày thứ 1, 7, 30 sau ngày đăng ký, chỉ tính người đã tới ngày đó. Người đăng ký trước khi bật sự kiện không có trong bảng. Dữ liệu giữ 90 ngày nên cohort D30 xem được tới tuần đăng ký 60 ngày trước.
- Người dùng hoạt động mỗi ngày, sự kiện theo tuần, chi phí LLM theo ngày và theo model, email đã gửi, lần chạy gần nhất của từng job, tuổi file giá lúc quét.

## Job chạy đúng giờ

Drop-in `deploy/wyckoff-heartbeat.conf` cài vào `/etc/systemd/system/wyckoff-.service.d/` áp cho mọi unit tên `wyckoff-*.service` (systemd từ bản 246). Mỗi lần unit dừng, `ExecStopPost` chạy `scripts/job_heartbeat.py %n` bằng `/usr/bin/python3` của VM (chỉ thư viện chuẩn): đọc kết quả systemd (`SERVICE_RESULT`, `EXIT_STATUS`), thời gian chạy, tuổi file giá mới nhất trong `data/cache` (thư mục mount vào container api, đổi bằng `WYCKOFF_CACHE_HOST_DIR`), gửi sự kiện `job_run`. Connection string đọc từ `/run/wyckoff/secrets`. Không có thì không gửi; heartbeat lỗi không làm unit lỗi.

Cảnh báo `mamola-jobs` chạy mỗi giờ, báo khi có một trong ba:

- Job lỗi (`result` khác `success`) trong giờ qua: mọi job, kể cả `fills` (2 phút một lần trong phiên), `contest-remind`, `contest-create`, `secrets`.
- Job không chạy xong đúng lịch, chậm hơn 45 phút (`backup` 60 phút). Lịch trước lần `job_run` đầu tiên không tính, nên mới cài drop-in không báo nhầm. Lịch chép trong KQL của Bicep, phải khớp `deploy/*.timer`:

  | Job | Lịch (giờ VN) |
  |---|---|
  | `paper` | thứ Hai–thứ Sáu 15:10 và 16:40 |
  | `scan` | thứ Hai–thứ Sáu 16:15 |
  | `foreign` | thứ Hai–thứ Sáu 16:30 |
  | `alerts` | thứ Hai–thứ Sáu 16:25 |
  | `contest-rank` | thứ Hai–thứ Sáu 17:00 |
  | `macro` | hằng ngày 16:40 |
  | `backup` | hằng ngày 02:30 |
  | `trial-purge`, `ticks-purge` | hằng ngày 03:30, 03:45 |

- File giá trong `data/cache` cũ hơn 30 giờ lúc quét 16:15. Giá do máy cá nhân đẩy lên (`sync_cache.py --host`), VM không có job tải giá. Phiên đầu sau kỳ nghỉ lễ dài có thể báo nhầm nếu chưa đẩy giá.

**Bảng job trong workbook Hành vi người dùng** (`job-bang`): mỗi job một dòng với Mô tả, Lịch, lần chạy gần nhất, mã thoát, số lần chạy và lỗi trong 7 ngày, và cột Check (xem log thế nào, lỗi thường do đâu). Cột Kết quả tô xanh khi `success`, đỏ khi lỗi, vàng khi chưa chạy lần nào trong 35 ngày (35 ngày để `contest-create` chạy tháng một lần vẫn có mặt). Danh sách job, mô tả, Check chép tay trong KQL (`datatable`) của `deploy/azure/workbook-behavior.json`: thêm hoặc đổi timer thì sửa cả ở đó; job chưa có trong bảng vẫn hiện, với mô tả "job mới". Cột Check là gợi ý nguyên nhân theo cách job được viết, không phải chẩn đoán: xem `journalctl` để chắc chắn. Workbook triển khai bằng Bicep, sửa JSON xong phải chạy lại `monitoring.bicep` thì Azure mới đổi.

Đổi lịch hay thêm timer thì sửa bảng `schedule` trong `deploy/azure/monitoring.bicep` rồi chạy lại `create`. Ngày lễ timer vẫn chạy và script tự bỏ qua, nên không báo nhầm.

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
| Job lỗi, trễ hoặc giá cũ | [Job chạy đúng giờ](#job-chạy-đúng-giờ), mỗi giờ | Log (KQL) |
| Chi phí LLM đạt 80% trần ngày | Tổng `cost_usd` của `llm_call` hôm nay (giờ VN) ≥ 80% `llmDailyBudgetUsd`, mỗi giờ | Log (KQL) |
| Ngân sách tháng | Chi thật đạt 80% hoặc dự báo vượt 100% `monthlyBudgetUsd` của resource group | Cost Management (khi đặt `monthlyBudgetUsd`) |

Nơi nhận (Action group `ag-mamola`): email `alertEmail`, thông báo đẩy của app Azure trên điện thoại (đăng nhập app bằng cùng email), Telegram qua Logic App (khi có `telegramChatId` và `telegramBotToken`). Metric alert tự gửi tin "Đã hồi phục" khi chỉ số trở lại bình thường.

## Chi phí

Giá nhớ lại, chưa tra bảng giá; kiểm bằng Azure Pricing Calculator trước khi bật:

| Hạng mục | Ước tính mỗi tháng |
|---|---|
| Ghi dữ liệu Application Insights | 0 khi dưới 5 GB (trần ngày giữ dưới 4 GB) |
| 6 metric alert | khoảng 0,6 USD |
| 4 log alert (một 15 phút, ba 1 giờ) | khoảng 2–3 USD |
| Ngân sách Cost Management | 0 |
| Logic App Consumption | gần 0 (vài chục lần chạy) |
| Dashboard, Workbook, Live Metrics, email, thông báo đẩy | 0 |

## Triển khai

Chạy trong **Azure Cloud Shell (Bash)** ở Portal, không cần máy cá nhân: Cloud Shell đã đăng nhập `az`, có sẵn Bicep và git. Lần đầu lấy repo: `git clone https://github.com/trungvdn/wyckoff-agent.git && cd wyckoff-agent` (repo private: dùng `gh auth login` hoặc token đọc); các lần sau `git pull`.

**1. Heartbeat job trên VM** (trước bước 2, không thì cảnh báo `mamola-jobs` báo mọi job "chưa chạy xong lịch"). Trên VM, trong `/opt/wyckoff-agent`, sau khi đã deploy bản code có `scripts/job_heartbeat.py`:

```bash
sudo mkdir -p /etc/systemd/system/wyckoff-.service.d
sudo cp deploy/wyckoff-heartbeat.conf /etc/systemd/system/wyckoff-.service.d/heartbeat.conf
sudo systemctl daemon-reload
systemctl show wyckoff-scan.service -p DropInPaths       # phải có .../wyckoff-.service.d/heartbeat.conf
sudo systemctl start wyckoff-trial-purge.service         # chạy thử một job, vài phút sau có job_run trong Workbook
```

**2. Hạ tầng** (Cloud Shell, trong thư mục repo):

```bash
RG=rg-wyckoff-staging
VAULT=<tên-vault>
# Token bot lấy thẳng từ Key Vault vào biến, không in ra
TG_TOKEN=$(az keyvault secret show --vault-name $VAULT --name telegram-bot-token --query value -o tsv)
PARAMS="postgresServerName=<tên-server> alertEmail=<email-trực> telegramChatId=<chat-id> llmDailyBudgetUsd=1 monthlyBudgetUsd=<USD>"

az deployment group what-if -g $RG -f deploy/azure/monitoring.bicep -p $PARAMS telegramBotToken="$TG_TOKEN"
az deployment group create -g $RG -f deploy/azure/monitoring.bicep -p $PARAMS telegramBotToken="$TG_TOKEN" -o none
unset TG_TOKEN
```

- `telegramChatId`: chat của người trực, cùng giá trị `TELEGRAM_CHAT_ID` trong `.env` của VM. Bỏ hai tham số Telegram thì chỉ nhận email và thông báo đẩy.
- `llmDailyBudgetUsd`: bằng `WYCKOFF_LLM_DAILY_BUDGET_USD` của VM (mặc định 1). `monthlyBudgetUsd`: ngân sách tháng của resource group; bỏ hoặc 0 thì không tạo. Gói đăng ký không hỗ trợ Cost Management budgets thì what-if báo lỗi ở `budget-mamola`: đặt `monthlyBudgetUsd=0`.
- Chạy lại `create` là cập nhật tại chỗ (tên tài nguyên cố định). Tên tài nguyên chỉ dùng chữ không dấu, số, `-`: dấu `%`, chữ có dấu trong tên làm what-if báo `MultipleErrorsOccurred`; chữ tiếng Việt để ở `displayName`, `description`.
- What-if báo lỗi chung chung: xem chi tiết bằng `az deployment group validate` cùng tham số, hoặc thêm `--debug 2>&1 | grep -i '"message"'`.
- Thử đường Telegram: gói Azure for Students không cho **Test** action group ("Free subscription not supported"); gửi thử thẳng vào Logic App: Portal > `logic-mamola-telegram` > Run trigger, hoặc lấy URL trigger bằng `az rest` (`listCallbackUrl`) rồi `curl -X POST` một JSON mẫu.

**3. Connection string vào Key Vault** (lần đầu):

```bash
CONN=$(az monitor app-insights component show -g $RG -a appi-mamola --query connectionString -o tsv)
az keyvault secret set --vault-name $VAULT --name applicationinsights-connection-string --value "$CONN" -o none
unset CONN
```

Cài lần đầu `az extension add -n application-insights` nếu lệnh `az monitor app-insights` báo thiếu.

**4. Nạp khóa trên VM.** `deploy/deploy.sh` tự chạy lại `wyckoff-secrets.service` trước khi tạo container, nên lần deploy sau tự có khóa. Bật ngay không chờ deploy:

```bash
# Trên VM, trong /opt/wyckoff-agent
sudo systemctl restart wyckoff-secrets.service
docker compose -f docker-compose.azure.yml up -d
docker compose -f docker-compose.azure.yml logs api | grep "Application Insights"
```

Log có dòng "Bật Application Insights: mẫu 20%, route gọi lặp 1%" là đã bật. Mở Application Insights `appi-mamola` > **Live Metrics** để thấy request ngay; dashboard `dash-mamola` và Workbook có dữ liệu sau vài phút.

## Xem

- **Portal Dashboard `dash-mamola`** (Portal > Dashboard, chọn "Mamola - Giám sát"): request/giây, người dùng, request lỗi, exception, thời gian phản hồi trung bình, CPU, tín dụng CPU, RAM còn trống của VM, CPU, RAM, ổ đĩa của Postgres.
- **Workbook "Mamola - Sức khỏe hệ thống"** (Application Insights `appi-mamola` > Workbooks): bảng theo nhóm (request, 5xx, 429, p50, p95), độ trễ p95 và số request theo nhóm, người dùng hoạt động, request lỗi, exception, log cảnh báo, dung lượng ghi theo ngày.
- **Workbook "Mamola - Hành vi người dùng"**: phễu kích hoạt, chơi thử, cohort D1/D7/D30, người dùng hoạt động, sự kiện theo tuần, chi phí LLM, email, job, tuổi file giá ([mục Sự kiện nghiệp vụ](#sự-kiện-nghiệp-vụ)).
- **Live Metrics**: request/giây, lỗi, CPU, RAM của tiến trình api theo thời gian thực.

## Tắt

Xóa secret `applicationinsights-connection-string` trong Key Vault (`az keyvault secret delete`), chạy lại `keyvault_secrets.py` và `up -d`: khóa không bắt buộc nên script ghi file rỗng, `wyckoff/telemetry.py` không bật. Tài nguyên Azure giữ nguyên, không tốn ghi dữ liệu. Xóa hẳn: xóa các tài nguyên tên `*mamola*` trong resource group.

Đổi tỷ lệ mẫu: đặt `WYCKOFF_TELEMETRY_SAMPLE`, `WYCKOFF_TELEMETRY_POLL_SAMPLE` (0 đến 1) trong `.env` của VM rồi `up -d`.
