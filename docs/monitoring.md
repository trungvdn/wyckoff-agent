# Giám sát bằng Azure Monitor

Lộ trình ra mắt, mục 1.4. API gửi request, lỗi và log lên Application Insights; Azure dựng dashboard, Workbook và cảnh báo. Không có `APPLICATIONINSIGHTS_CONNECTION_STRING` thì không bật gì, không nạp thư viện (máy phát triển, test).

| Thành phần | Ở đâu |
|---|---|
| Gửi dữ liệu từ API | [wyckoff/telemetry.py](../wyckoff/telemetry.py), bật trong `create_app` |
| Hạ tầng | [deploy/azure/monitoring.bicep](../deploy/azure/monitoring.bicep): Log Analytics `log-mamola`, Application Insights `appi-mamola`, Action group `ag-mamola`, Logic App `logic-mamola-telegram`, 8 cảnh báo, Portal Dashboard `dash-mamola`, Workbook "Mamola - Sức khỏe hệ thống" ([workbook-health.json](../deploy/azure/workbook-health.json)) |
| Kiểm tra từ bên ngoài | UptimeRobot gọi `/api/status` ([runbook.md](runbook.md#theo-dõi)): VM chết thì Azure trong VM cũng im |

Chưa có: lỗi JavaScript và page view từ trình duyệt (PR 2), sự kiện nghiệp vụ, phễu, cohort, job trễ (PR 3).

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

Chạy hết trong **Azure Cloud Shell, chế độ Bash** (portal.azure.com, biểu tượng `>_` trên thanh trên cùng): đã đăng nhập sẵn, có `az`, Bicep, `git`, `gh`. Không cần máy cá nhân, không SSH vào VM (bước trên VM đi qua `az vm run-command` như [deploy.yml](../.github/workflows/deploy.yml)).

**1. Lấy file Bicep.** Repo là private nên đăng nhập GitHub một lần (`gh` hỏi mã thiết bị, mở link trên trình duyệt):

```bash
gh auth login --hostname github.com --git-protocol https --web
gh repo clone trungvdn/wyckoff-agent ~/wyckoff-agent -- --depth 1 --branch main
cd ~/wyckoff-agent && git pull --ff-only     # lần sau chỉ cần lệnh này
```

Trước khi merge PR thì thay `main` bằng nhánh của PR. Thư mục `~` của Cloud Shell được giữ giữa các lần mở.

**2. Biến dùng chung** (điền giá trị thật; mở Cloud Shell mới thì đặt lại):

```bash
RG=rg-wyckoff-staging
VAULT=<tên-vault>
PG=<tên-server-postgres>
EMAIL=<email-người-trực>
CHAT=<chat-id-telegram>          # cùng giá trị TELEGRAM_CHAT_ID trên VM
```

**3. Dựng tài nguyên giám sát.** Token bot lấy thẳng từ Key Vault vào biến, không in ra:

```bash
TG_TOKEN=$(az keyvault secret show --vault-name $VAULT --name telegram-bot-token --query value -o tsv)
PARAMS="postgresServerName=$PG alertEmail=$EMAIL telegramChatId=$CHAT"

az deployment group what-if -g $RG -f deploy/azure/monitoring.bicep -p $PARAMS telegramBotToken="$TG_TOKEN"
az deployment group create  -g $RG -f deploy/azure/monitoring.bicep -p $PARAMS telegramBotToken="$TG_TOKEN" -o table
unset TG_TOKEN
```

- Đọc kết quả `what-if` trước (chỉ liệt kê tài nguyên sẽ tạo, không đổi gì), rồi mới chạy `create`.
- Lỗi chỉ hiện `MultipleErrorsOccurred` thì xem từng lỗi con: thêm `--debug 2>&1 | grep -o '"message":"[^"]*"' | sort -u` vào cuối lệnh `what-if`.
- Bỏ `telegramChatId` và `telegramBotToken` thì chỉ nhận email và thông báo đẩy.
- Chạy lại `create` là cập nhật tại chỗ (tên tài nguyên cố định).
- Thử đường Telegram: Portal > Monitor > Alerts > Action groups > `ag-mamola` > **Test**, chọn mẫu Metric alert.

**4. Đưa connection string vào Key Vault:**

```bash
az extension add -n application-insights --upgrade -y 2>/dev/null
CONN=$(az monitor app-insights component show -g $RG -a appi-mamola --query connectionString -o tsv)
az keyvault secret set --vault-name $VAULT --name applicationinsights-connection-string --value "$CONN" -o none
unset CONN
```

**5. Bật trên VM.** VM phải đang chạy bản code có `wyckoff/telemetry.py` (merge PR rồi deploy: `gh workflow run deploy.yml -R trungvdn/wyckoff-agent`). Sau đó nạp lại khóa từ Key Vault và khởi động lại container, cũng từ Cloud Shell:

```bash
az vm run-command invoke -g $RG -n wyckoff-vm --command-id RunShellScript --query "value[0].message" -o tsv --scripts '
set -e
systemctl restart wyckoff-secrets
cd /opt/wyckoff-agent
OWNER=$(stat -c %U .)
sudo -u "$OWNER" docker compose -f docker-compose.azure.yml up -d
sleep 30
sudo -u "$OWNER" docker compose -f docker-compose.azure.yml logs --tail 300 api | grep "Application Insights" || echo "Chưa thấy dòng bật giám sát"
'
```

`wyckoff-secrets.service` đọc tên vault từ `/etc/wyckoff/keyvault.env` và ghi lại `/run/wyckoff/secrets`. Kết quả có dòng "Bật Application Insights: mẫu 20%, route gọi lặp 1%" là đã bật. Mở Application Insights `appi-mamola` > **Live Metrics** để thấy request ngay; dashboard `dash-mamola` và Workbook có dữ liệu sau vài phút.

## Xem

- **Portal Dashboard `dash-mamola`** (Portal > Dashboard, chọn "Mamola - Giám sát"): request/giây, người dùng, request lỗi, exception, thời gian phản hồi trung bình, CPU, tín dụng CPU, RAM còn trống của VM, CPU, RAM, ổ đĩa của Postgres.
- **Workbook "Mamola - Sức khỏe hệ thống"** (Application Insights `appi-mamola` > Workbooks): bảng theo nhóm (request, 5xx, 429, p50, p95), độ trễ p95 và số request theo nhóm, người dùng hoạt động, request lỗi, exception, log cảnh báo, dung lượng ghi theo ngày.
- **Live Metrics**: request/giây, lỗi, CPU, RAM của tiến trình api theo thời gian thực.

## Tắt

Trong Cloud Shell, xóa secret `applicationinsights-connection-string` (`az keyvault secret delete --vault-name $VAULT --name applicationinsights-connection-string`) rồi chạy lại lệnh ở bước 5 của [Triển khai](#triển-khai): khóa không bắt buộc nên script ghi file rỗng, `wyckoff/telemetry.py` không bật. Tài nguyên Azure giữ nguyên, không tốn ghi dữ liệu. Xóa hẳn: xóa các tài nguyên tên `*mamola*` trong resource group.

Đổi tỷ lệ mẫu: đặt `WYCKOFF_TELEMETRY_SAMPLE`, `WYCKOFF_TELEMETRY_POLL_SAMPLE` (0 đến 1) trong `/opt/wyckoff-agent/.env` của VM rồi `up -d` (sửa bằng `az vm run-command invoke`, như bước 5).
