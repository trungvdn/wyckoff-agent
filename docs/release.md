# Đưa thay đổi lên server

Cách đưa từng loại thay đổi lên môi trường thử nghiệm trên Azure (VM `wyckoff-vm`, thư mục `/opt/wyckoff-agent`, [docker-compose.azure.yml](../docker-compose.azure.yml)). Cài đặt ban đầu ở [deploy.md](deploy.md#azure-môi-trường-thử-nghiệm).

Lệnh trên VM viết gọn với biến `dc`. Đặt một lần trong `~/.bashrc` của VM:

```bash
alias dc='docker compose -f /opt/wyckoff-agent/docker-compose.azure.yml --project-directory /opt/wyckoff-agent'
```

Code, giao diện, cấu hình và file compose lên VM bằng workflow **Deploy** (mục [Deploy tự động](#deploy-tự-động)): bấm Run workflow trên GitHub, hoặc để tự chạy sau khi merge hay cuối ngày. Không cần SSH.

## Bảng tra nhanh

| Thay đổi | Qua PR? | Làm trên máy cá nhân | Làm trên VM | Gián đoạn |
|---|---|---|---|---|
| Code API (`wyckoff/`, `serve.py`) | Có | Merge PR, chờ workflow Images, chạy workflow Deploy | Không | Vài giây |
| Giao diện (`web/`) | Có | Như trên | Không | Vài giây |
| Dependency (`requirements-prod.*`, `web/package*.json`) | Có | Như trên | Không | Vài giây |
| Schema database (`MIGRATIONS`) | Có | Như trên, Deploy bấm tay (chạy tự động bỏ qua bản có migration) | Không, API tự chạy migration khi khởi động | Vài giây |
| Cấu hình trong repo (`config/*.yaml`, `config/legal/*.md`) | Có | Như trên | Không | Vài giây |
| File compose | Có | Như trên | Không | Chỉ service đổi |
| Biến môi trường, bí mật (`.env`) | Không | Không | Sửa `.env` (giữ dòng `WYCKOFF_IMAGE_TAG`), `dc up -d` | Chỉ service đổi |
| Giá cổ phiếu (`cache/`) | Không | `scripts/sync_cache.py --host ...` | Không | Không |
| Khóa học (`docs/wyckoff/`, `data/course/`) | Không | `scripts/sync_course.py --host ...` | Không | Không |
| Tài khoản, mã mời, gói, giải đấu (`contest.py`) | Không | Không | `dc exec api python scripts/...` | Không |
| Lịch quét, cảnh báo (`deploy/wyckoff-scan.*`, `deploy/wyckoff-alerts.*`, `deploy/wyckoff-fills.*` của #75, `deploy/wyckoff-paper.*` của #85, `deploy/wyckoff-trial-purge.*` của #88, `deploy/wyckoff-ticks-purge.*` của #89, `deploy/wyckoff-foreign.*` của #11; unit `wyckoff-forward-test.*` đã bỏ, gỡ theo [forward-test.md](forward-test.md#không-có-lịch-chạy)) | Có | Merge PR, chạy workflow Deploy | Chép unit, `daemon-reload` | Không |

`dc up -d` chỉ tạo lại container có image hoặc cấu hình đổi. Trong lúc `api` khởi động lại, trang báo lỗi tạm thời và người dùng chỉ cần tải lại.

## Thay đổi code, giao diện, cấu hình trong repo

Mọi thứ đóng gói trong image đi theo một đường: PR, merge, image mới trên GHCR, VM kéo về.

1. Mở PR vào `main` (`python scripts/check.py` đang tắt từ 22/11/2026, chỉ chạy khi cần, xem `CLAUDE.md`). Repo private trên gói GitHub Free nên `main` không bắt buộc check xanh: tự xem check `python`, `web` của PR trước khi merge.
2. Sau khi merge, workflow **Images** ([images.yml](../.github/workflows/images.yml)) build hai image và gắn tag `main` cùng `sha-<7 ký tự commit>`. Chờ workflow xanh trong tab Actions: lần chạy đầu ngày 14/11/2026 mất 2 phút 40 giây, lần sau có cache chỉ khoảng 30 giây.
3. Chạy workflow **Deploy** (tab Actions > Deploy > Run workflow, để trống ô commit), hoặc để nó tự chạy theo mục [Deploy tự động](#deploy-tự-động). Workflow đưa repo trên VM về đúng commit, kéo image `sha-<7 ký tự>`, chờ `api`, `web` healthy và tự quay về bản trước nếu không healthy.
4. Kiểm tra theo mục [Sau mỗi lần cập nhật](#sau-mỗi-lần-cập-nhật) (bước 1, 2 đã nằm trong log của workflow).

Những gì nằm trong image, nên chỉ đổi được bằng cách này:

- **API:** `wyckoff/`, `serve.py`, `config/` (gồm `v3.yaml`, `plans.yaml`, `llm_prices.yaml`, `legal/*.md`), ba script quản trị `invite.py`, `grant_plan.py`, `migrate_to_postgres.py`.
- **Giao diện:** toàn bộ `web/`, và mã mở mặc định `NEXT_PUBLIC_DEFAULT_SYMBOL` (đổi bằng biến repo cùng tên trong Settings > Secrets and variables > Actions, rồi chạy lại workflow Images bằng **Run workflow**).

### Dependency

- **Python:** sửa `requirements-prod.in`, sinh lại `requirements-prod.txt` theo [deploy.md](deploy.md#cập-nhật-phiên-bản). Dependency mà test cần phải có trong file này để CI chạy được.
- **Node:** `npm install <gói>` trong `web/` để cập nhật `package-lock.json`.

Cả hai đi qua PR như code.

### Schema database

API tự chạy migration (`MIGRATIONS` trong từng module, [database.md](database.md)) khi khởi động, nên không có bước riêng. Trước khi merge một PR có migration:

- Azure Database for PostgreSQL tự sao lưu hằng ngày và cho khôi phục về một thời điểm (Point-in-time restore, tạo ra server mới). Ghi lại giờ trước khi cập nhật để biết khôi phục về đâu.
- Migration chỉ chạy một chiều. Quay về image cũ (mục [Quay lại bản trước](#quay-lại-bản-trước)) không đưa schema về như cũ.

### Văn bản pháp lý

Sửa `config/legal/*.md` theo quy tắc ở [legal.md](legal.md): sửa câu chữ thì giữ `version`; đổi nội dung có ảnh hưởng thì tăng `version`, và mọi người dùng phải đồng ý lại ở lần mở trang tiếp theo.

## Thay đổi file compose

Ví dụ thêm biến môi trường, đổi volume, đổi `mem_limit`. File compose trên VM lấy từ git nên phải qua PR, rồi chạy workflow Deploy như code: `deploy.sh` đưa repo về đúng commit trước khi `dc up -d`.

## Deploy tự động

Workflow **Deploy** ([deploy.yml](../.github/workflows/deploy.yml)) đăng nhập Azure bằng OIDC rồi gọi `az vm run-command`. Lệnh chạy qua agent của Azure trên VM nên không cần SSH, không mở thêm cổng, và GitHub không giữ mật khẩu hay khóa nào. Trên VM, workflow chạy [deploy/deploy.sh](../deploy/deploy.sh) lấy từ `origin/main` bằng user `azureuser`.

### Cách chạy

| Cách | Khi nào | Bật bằng |
|---|---|---|
| Bấm tay | Tab Actions > Deploy > **Run workflow**. Ô commit để trống là commit mới nhất của `main`; điền 7 ký tự để quay lại bản cũ | Luôn có |
| Sau khi merge | Workflow Images xanh trên `main` thì deploy đúng commit đó | Biến repo `AUTO_DEPLOY=on_merge` |
| Cuối ngày | 17:30 giờ VN mỗi ngày, commit mới nhất của `main`; đang chạy bản đó thì không làm gì | Biến repo `AUTO_DEPLOY=nightly` |

Biến `AUTO_DEPLOY` đặt ở Settings > Secrets and variables > Actions > Variables. Không đặt (hoặc giá trị khác) thì chỉ deploy bằng tay. Bấm từ dòng lệnh:

```bash
gh workflow run deploy.yml
```

```bash
gh workflow run deploy.yml -f commit=abc1234
```

### `deploy.sh` làm gì

1. Từ chối và không đổi gì (mã thoát 2) khi: đang trong khung 16:10–16:40 giờ VN (quét 16:15, cảnh báo 16:25; ô **force** của Run workflow bỏ qua khung này), có lần deploy khác đang chạy, file đã commit trên VM bị sửa tay, commit không nằm trên `origin/main`, hoặc GHCR chưa có image `sha-<7 ký tự>` của commit.
2. Chạy tự động (sau merge, cuối ngày) thì thêm `--block-migrations`: chạy `python -m wyckoff.schema_manifest` trong image đang chạy và image mới. Khác nhau nghĩa là bản mới có migration, nên từ chối, job đỏ và GitHub gửi email báo. Ghi lại giờ theo mục [Schema database](#schema-database) rồi bấm tay. Image đang chạy cũ hơn bản có `schema_manifest` thì cũng từ chối: lần deploy đầu tiên làm bằng tay.
3. Đưa repo trên VM về đúng commit (`git reset --hard` trên nhánh `main`), ghi `WYCKOFF_IMAGE_TAG=sha-<7 ký tự>` vào `.env`, lấy lại khóa từ Key Vault (`sudo systemctl restart wyckoff-secrets`, bằng `scripts/keyvault_secrets.py` của commit mới: compose có khóa mới thì file khóa có trước khi tạo container), `dc up -d`.
4. Chờ `api`, `web` healthy (tối đa 4 phút). Không healthy thì in log `api`, quay về commit và tag trước (mã thoát 1). Quay về cũng lỗi thì mã thoát 3, phải xử lý tay.
5. Ghi một dòng vào `/opt/wyckoff-agent/.deploy-history`, nhắc nếu unit systemd trong `deploy/` có đổi (chép lại tay theo bảng trên), rồi `docker image prune -f`.

`.env` vì vậy luôn ghim một tag `sha-...`: `dc pull && dc up -d` bằng tay không còn lấy bản mới. Trên VM, deploy tay bằng chính script này:

```bash
cd /opt/wyckoff-agent && git pull && deploy/deploy.sh main     # hoặc một commit: deploy/deploy.sh abc1234
deploy/deploy.sh --status                                        # tag, commit, trạng thái container, 5 lần deploy gần nhất
```

Log của mỗi lần chạy nằm trong job của workflow và phần Summary. Workflow không chạy được khi VM đang tắt (`az vm deallocate`): bật VM rồi chạy lại.

### Cài đặt một lần

Cần quyền tạo app trong Microsoft Entra ID của tài khoản Azure. Tài khoản Azure for Students thường được tạo app trong tenant của mình. Nếu bị chặn thì chuyển sang cách VM tự kéo bản mới theo lịch (chưa làm).

1. VM phải `git fetch` được repo private bằng user `azureuser` (đã có nếu `git pull` đang chạy được) và `docker pull` được từ GHCR (package Public hoặc đã `docker login ghcr.io`).
2. Tạo app và federated credential cho nhánh `main` của repo (chạy trên máy cá nhân sau `az login`):

   ```bash
   app=$(az ad app create --display-name wyckoff-deploy --query appId -o tsv)
   az ad sp create --id "$app"
   az ad app federated-credential create --id "$app" --parameters '{"name":"main","issuer":"https://token.actions.githubusercontent.com","subject":"repo:trungvdn/wyckoff-agent:ref:refs/heads/main","audiences":["api://AzureADTokenExchange"]}'
   ```

3. Cấp quyền chỉ trên VM, chỉ đủ đọc VM và chạy run-command. Ai chạy được run-command là root trên VM, nên không cấp ở mức resource group hay subscription:

   ```bash
   sub=$(az account show --query id -o tsv)
   vm=$(az vm show -g rg-wyckoff-staging -n wyckoff-vm --query id -o tsv)
   az role definition create --role-definition "{\"Name\":\"Wyckoff VM Run Command\",\"Actions\":[\"Microsoft.Compute/virtualMachines/read\",\"Microsoft.Compute/virtualMachines/runCommand/action\"],\"AssignableScopes\":[\"/subscriptions/$sub\"]}"
   az role assignment create --assignee "$app" --role "Wyckoff VM Run Command" --scope "$vm"
   ```

   Không tạo được vai trò riêng thì dùng vai trò có sẵn `Virtual Machine Contributor`, vẫn chỉ ở scope `$vm`.

4. Thêm biến repo (Variables, không phải Secrets, vì đây không phải giá trị bí mật): `AZURE_CLIENT_ID` (`$app`), `AZURE_TENANT_ID` (`az account show --query tenantId -o tsv`), `AZURE_SUBSCRIPTION_ID` (`$sub`). Tên resource group, VM và user khác mặc định thì thêm `AZURE_RESOURCE_GROUP`, `AZURE_VM_NAME`, `DEPLOY_VM_USER`.
5. Lần đầu: trên VM `git pull`, rồi bấm Run workflow để có bản chạy có `schema_manifest`. Sau đó mới đặt `AUTO_DEPLOY` nếu muốn.

Federated credential chỉ nhận token của nhánh `main`, nên workflow chạy từ nhánh khác hay từ PR không đăng nhập được Azure. Ai push được vào `main` thì deploy được.

## Thay đổi `.env` (biến môi trường, bí mật)

`.env` chỉ có trên VM, không qua git. Sửa trực tiếp rồi áp dụng:

```bash
cd /opt/wyckoff-agent
nano .env
dc up -d                # tạo lại service có biến đổi
```

`dc restart` **không** đọc lại `.env`; luôn dùng `dc up -d`.

| Đổi gì | Ghi chú |
|---|---|
| `ANTHROPIC_API_KEY`, `WYCKOFF_LLM_DAILY_BUDGET_USD` | Kiểm tra `/api/health` có `llm: true` |
| Mật khẩu admin | Tạo chuỗi băm bằng `python scripts/set_password.py` trên máy cá nhân, dán hai dòng `WYCKOFF_AUTH_*`. Mọi phiên đăng nhập hết hiệu lực |
| `WYCKOFF_SMTP_*` | Gửi thử theo [accounts.md](accounts.md); chỉ dùng cổng 587 (`starttls`) hoặc 465 (`ssl`), Azure chặn cổng 25 |
| `WYCKOFF_DATABASE_URL` | Chỉ chữ và số trong mật khẩu, giữ `?sslmode=require` |
| `TUNNEL_TOKEN` | Container `cloudflared` kết nối lại; tunnel trên Cloudflare phải về **HEALTHY** |
| `WYCKOFF_PUBLIC_URL` | Link trong email dùng địa chỉ này |

Sau khi sửa: `chmod 600 .env` nếu file vừa tạo lại.

## Dữ liệu giá

Server không cài vnstock, chỉ đọc CSV do máy cá nhân đẩy lên. Chạy sau 15:00 các ngày giao dịch:

```bash
python scripts/sync_cache.py --host azureuser@<ip-VM>
```

Không cần khởi động lại; cache phân tích hết hạn theo TTL. Chi tiết và lịch chạy tự động ở [deploy.md](deploy.md#đồng-bộ-hằng-ngày).

Trang Lọc cổ phiếu trên VM lấy từ lượt quét của timer `wyckoff-scan` lúc 16:15 ([screener.md](screener.md#trên-vm-azure)). Đồng bộ trễ hơn giờ đó thì quét tay: `sudo systemctl start wyckoff-scan`. Sửa file unit trong `deploy/` thì sau `git pull` chép lại vào `/etc/systemd/system/` và chạy `sudo systemctl daemon-reload`.

## Khóa học

Tài liệu, slide, quiz, bài tập và video không commit, nên không đi theo image:

```bash
python scripts/sync_course.py --dry-run                              # xem sẽ gửi gì
python scripts/sync_course.py --host azureuser@<ip-VM> --no-video    # chỉ sửa slide, quiz, bài tập (~2 MB)
python scripts/sync_course.py --host azureuser@<ip-VM>               # có video mới (~57 MB)
```

Không cần khởi động lại container. Chi tiết ở [deploy.md](deploy.md#khóa-học).

## Thao tác quản trị

Script quản trị chạy trong container, dùng database của server:

```bash
dc exec api python scripts/invite.py --uses 5 --days 14 --note "nguoi dung thu"
dc exec api python scripts/invite.py --list
dc exec api python scripts/grant_plan.py <tài-khoản> month --dry-run
```

## Sau mỗi lần cập nhật

1. `dc ps`: `api`, `web` ở `(healthy)`, `cloudflared` ở `Up`.
2. `dc logs --tail 50 api`: không có lỗi migration hay kết nối Postgres.
3. Mở trang qua tên miền: đăng nhập, mở một mã, thử đúng tính năng vừa đổi.
4. `docker stats --no-stream`: VM chỉ có 1 GiB RAM.

## Quay lại bản trước

Image cũ vẫn còn trên GHCR theo tag `sha-<7 ký tự commit>` (xem trong tab Actions, `git log --oneline` hoặc `deploy/deploy.sh --status`). Chạy workflow Deploy với ô commit là commit của bản chạy tốt gần nhất, hoặc trên VM:

```bash
cd /opt/wyckoff-agent && deploy/deploy.sh abc1234
```

Repo trên VM và `WYCKOFF_IMAGE_TAG` trong `.env` cùng về commit đó. Khi bản sửa đã merge, deploy lại commit mới nhất như thường. Đang bật `AUTO_DEPLOY=nightly` thì lần chạy cuối ngày đưa VM lên commit mới nhất của `main`: muốn giữ bản cũ thì tắt biến này trước. Nếu bản lỗi đã chạy migration, xem mục [Schema database](#schema-database).

**Quay về bản trước ngày 25/12/2026 (chưa có lệnh MTL):** job khớp sau phiên của bản cũ gặp lệnh MTL đang chờ thì dừng cả lượt, các mã xếp sau không được chốt. Lệnh MTL chỉ sống trong ngày, nên để bản mới chạy xong job 15:10 (mã tải nến lỗi thì tới lượt 16:40) rồi mới quay về. Kiểm tra trước, kết quả phải là 0:

```sql
SELECT COUNT(*) FROM paper_orders WHERE kind = 'MTL' AND status = 'pending';
```

## Dọn dẹp

Mỗi lần kéo image mới, image cũ vẫn nằm trên đĩa. Thỉnh thoảng dọn:

```bash
docker image prune -f
df -h /
```

## VPS chạy `docker-compose.yml`

Bản VPS ban đầu ([deploy.md](deploy.md)) build image ngay trên server và có Postgres trong compose. Khác với bảng trên:

- Code, giao diện, cấu hình, dependency: `git pull && docker compose --profile tunnel up -d --build`.
- Trước khi cập nhật một PR có migration: sao lưu bằng `pg_dump` theo [database.md](database.md#sao-lưu).
- Quay lại bản trước: `git checkout <commit>` rồi build lại.
