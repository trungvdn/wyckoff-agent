# Đưa thay đổi lên server

Cách đưa từng loại thay đổi lên môi trường thử nghiệm trên Azure (VM `wyckoff-vm`, thư mục `/opt/wyckoff-agent`, [docker-compose.azure.yml](../docker-compose.azure.yml)). Cài đặt ban đầu ở [deploy.md](deploy.md#azure-môi-trường-thử-nghiệm).

Lệnh trên VM viết gọn với biến `dc`. Đặt một lần trong `~/.bashrc` của VM:

```bash
alias dc='docker compose -f /opt/wyckoff-agent/docker-compose.azure.yml --project-directory /opt/wyckoff-agent'
```

## Bảng tra nhanh

| Thay đổi | Qua PR? | Làm trên máy cá nhân | Làm trên VM | Gián đoạn |
|---|---|---|---|---|
| Code API (`wyckoff/`, `serve.py`) | Có | Merge PR, chờ workflow Images | `dc pull && dc up -d` | Vài giây |
| Giao diện (`web/`) | Có | Như trên | `dc pull && dc up -d` | Vài giây |
| Dependency (`requirements-prod.*`, `web/package*.json`) | Có | Như trên | `dc pull && dc up -d` | Vài giây |
| Schema database (`MIGRATIONS`) | Có | Như trên | Như trên, API tự chạy migration khi khởi động | Vài giây |
| Cấu hình trong repo (`config/*.yaml`, `config/legal/*.md`) | Có | Như trên | `dc pull && dc up -d` | Vài giây |
| File compose | Có | Merge PR | `git pull && dc up -d` | Chỉ service đổi |
| Biến môi trường, bí mật (`.env`) | Không | Không | Sửa `.env`, `dc up -d` | Chỉ service đổi |
| Giá cổ phiếu (`cache/`) | Không | `scripts/sync_cache.py --host ...` | Không | Không |
| Khóa học (`docs/wyckoff/`, `data/course/`) | Không | `scripts/sync_course.py --host ...` | Không | Không |
| Tài khoản, mã mời, gói | Không | Không | `dc exec api python scripts/...` | Không |
| Lịch quét, cảnh báo (`deploy/wyckoff-scan.*`, `deploy/wyckoff-alerts.*`; unit `wyckoff-forward-test.*` đã bỏ, gỡ theo [forward-test.md](forward-test.md#không-có-lịch-chạy)) | Có | Merge PR | `git pull`, chép unit, `daemon-reload` | Không |

`dc up -d` chỉ tạo lại container có image hoặc cấu hình đổi. Trong lúc `api` khởi động lại, trang báo lỗi tạm thời và người dùng chỉ cần tải lại.

## Thay đổi code, giao diện, cấu hình trong repo

Mọi thứ đóng gói trong image đi theo một đường: PR, merge, image mới trên GHCR, VM kéo về.

1. Chạy `python scripts/check.py` trước khi push, rồi mở PR vào `main`. Repo private trên gói GitHub Free nên `main` không bắt buộc check xanh: tự xem check `python`, `web` của PR trước khi merge.
2. Sau khi merge, workflow **Images** ([images.yml](../.github/workflows/images.yml)) build hai image và gắn tag `main` cùng `sha-<7 ký tự commit>`. Chờ workflow xanh trong tab Actions: lần chạy đầu ngày 14/11/2026 mất 2 phút 40 giây, lần sau có cache chỉ khoảng 30 giây.
3. Trên VM:
   ```bash
   cd /opt/wyckoff-agent && git pull     # để file compose và tài liệu khớp với image
   dc pull && dc up -d
   dc ps                                   # api và web phải (healthy)
   ```
4. Kiểm tra theo mục [Sau mỗi lần cập nhật](#sau-mỗi-lần-cập-nhật).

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

Ví dụ thêm biến môi trường, đổi volume, đổi `mem_limit`. File compose trên VM lấy từ git nên phải qua PR:

```bash
cd /opt/wyckoff-agent && git pull && dc up -d
```

Nếu PR đổi cả image, chạy thêm `dc pull` trước `dc up -d`.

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

Image cũ vẫn còn trên GHCR theo tag `sha-<7 ký tự commit>` (xem trong tab Actions hoặc `git log --oneline`).

```bash
cd /opt/wyckoff-agent
echo 'WYCKOFF_IMAGE_TAG=sha-abc1234' >> .env    # tag của bản chạy tốt gần nhất
dc pull && dc up -d
```

Khi bản sửa đã merge, xóa dòng `WYCKOFF_IMAGE_TAG` trong `.env` để quay về tag `main`, rồi `dc pull && dc up -d`. Nếu bản lỗi đã chạy migration, xem mục [Schema database](#schema-database).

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
