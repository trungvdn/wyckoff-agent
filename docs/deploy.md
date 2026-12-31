# Triển khai riêng tư trên VPS

Mục tiêu: xem dashboard từ mọi thiết bị khi máy cá nhân đang tắt, chỉ mình bạn đăng nhập được. Chưa dùng được để mở công khai (xem cuối file). Môi trường thử nghiệm trên Azure ở mục [Azure](#azure-môi-trường-thử-nghiệm); đưa từng loại thay đổi lên server ở [release.md](release.md).

## Kiến trúc

```
Máy cá nhân (có vnstock)  --ssh, sau 15:00-->  VPS: data/cache/*.csv  (chỉ đọc)
                                                       |
Trình duyệt --> Cloudflare Access --> Tunnel --> web (Next.js) --> api (FastAPI) --> Anthropic
                                                                      |
                                                                      +--> db (Postgres)
```

- **Server không cài vnstock.** PyPI đang để gói này ở trạng thái `quarantined`, không có file để cài, và chỉ mục của nhà cung cấp không có bản 5.2.1 cho Linux (kiểm tra ngày 06/11/2026).
- **Giá chỉ mới đến lần đồng bộ gần nhất.** Dashboard ghi rõ phiên cuối; nút "Phân tích lại" không tải giá mới. Mã chưa đồng bộ trả về 404.
- **Không có cổng nào mở ra Internet.** Chỉ `cloudflared` kết nối ra ngoài, và chỉ thấy service `web`.

## Cần chuẩn bị

- VPS Linux từ 1 GB RAM, có Docker và Docker Compose.
- Một tên miền đã đưa vào Cloudflare.
- SSH từ máy cá nhân tới VPS bằng khóa.

## 1. Đưa code lên VPS

Code phải được commit và push trước.

```bash
sudo mkdir -p /opt/wyckoff-agent && sudo chown "$USER" /opt/wyckoff-agent
git clone https://github.com/trungvdn/wyckoff-agent.git /opt/wyckoff-agent
cd /opt/wyckoff-agent
cp .env.example .env
chmod 600 .env
mkdir -p data/cache
```

Điền `ANTHROPIC_API_KEY` vào `.env`. Nên dùng một khóa riêng cho server và đặt hạn mức chi tiêu trong Anthropic Console.

Đặt tài khoản đăng nhập theo mục [Đăng nhập](#đăng-nhập) trước khi khởi động: thiếu tài khoản thì container `api` không chạy.

Đặt `WYCKOFF_DB_PASSWORD` (chỉ chữ và số, ví dụ `python3 -c "import secrets; print(secrets.token_hex(24))"`): thiếu thì Docker Compose không chạy. Danh mục, kết quả quét, phiên đăng nhập và gói đăng ký nằm trong service `db` (Postgres, [chi tiết](database.md)). Đã có file SQLite từ trước thì chép sang theo [hướng dẫn](database.md#chuyển-dữ-liệu-đang-có-sang-postgres).

## 2. Tạo Access trước, tunnel sau

Làm theo đúng thứ tự này để trang không bao giờ lộ ra khi chưa có đăng nhập.

1. Trong Cloudflare Zero Trust, vào **Access > Applications**, tạo **Self-hosted** cho tên miền con, ví dụ `wyckoff.ten-mien-cua-ban.com`.
2. Tạo policy **Allow** chỉ gồm đúng email của bạn.
3. Vào **Networks > Tunnels**, tạo tunnel loại Cloudflared, chép token vào `TUNNEL_TOKEN` trong `.env`.
4. Thêm **Public Hostname** cho tên miền con trên, trỏ tới `http://web:3000`.

## 3. Đồng bộ dữ liệu lần đầu

Chạy trên máy cá nhân, tại thư mục dự án:

```bash
python scripts/sync_cache.py --host user@server --no-update
```

Lệnh này đẩy toàn bộ `cache/` hiện có (khoảng 30 MB), không gọi vnstock.

## 4. Khởi động

```bash
docker compose --profile tunnel up -d --build
docker compose ps
```

## 5. Kiểm tra

1. Mở trang bằng cửa sổ ẩn danh: phải thấy màn hình đăng nhập của Cloudflare, **không** thấy dashboard. Nếu thấy dashboard, chạy `docker compose stop cloudflared` rồi sửa Access.
2. Đăng nhập Cloudflare: phải thấy trang `/dang-nhap` của dashboard. Đăng nhập bằng tài khoản đã đặt, mở một mã, kiểm tra dòng "Dữ liệu đồng bộ đến phiên ...".
3. Thử một câu hỏi cho agent.

## Đăng nhập

Tài khoản admin đặt trong `.env`; file này chỉ chứa chuỗi băm scrypt, không chứa mật khẩu. Người dùng khác tự đăng ký bằng email và mã mời, xem [accounts.md](accounts.md) (cấu hình SMTP, `WYCKOFF_PUBLIC_URL`, tạo mã mời).

```bash
python scripts/set_password.py --write   # hỏi tên và mật khẩu (10 ký tự trở lên), ghi vào .env
python scripts/set_password.py           # chỉ in hai dòng để tự dán
```

- **Trên máy cá nhân:** chạy lệnh có `--write`, rồi khởi động lại `python serve.py`. Chưa đặt tài khoản thì dashboard không hỏi đăng nhập và `serve.py` chỉ chạy được trên `127.0.0.1`; `--host 0.0.0.0` sẽ báo lỗi và dừng.
- **Trên VPS:** chạy lệnh không có `--write` trên máy cá nhân, dán hai dòng `WYCKOFF_AUTH_USER=...` và `WYCKOFF_AUTH_PASSWORD_HASH=...` vào `.env` trên VPS, rồi `docker compose --profile tunnel up -d`.
- **Đổi mật khẩu:** chạy lại lệnh và khởi động lại API. Mọi phiên đang đăng nhập hết hiệu lực.
- **Phiên** kéo dài 30 ngày (`WYCKOFF_AUTH_SESSION_DAYS`), lưu trong bảng `sessions` của Postgres. `DELETE FROM sessions` để đăng xuất mọi thiết bị.
- **Cookie** trên VPS chỉ gửi qua HTTPS (`WYCKOFF_AUTH_COOKIE_SECURE=1` trong `docker-compose.yml`); bản chạy thử cục bộ tắt cờ này.
- Sai mật khẩu 5 lần cho một tài khoản thì phải chờ 60 giây; có thêm giới hạn theo IP cho đăng nhập, đăng ký và quên mật khẩu ([accounts.md](accounts.md#bảo-vệ)).

## Đồng bộ hằng ngày

```bash
python scripts/sync_cache.py --host user@server
```

Lệnh này chạy tuần tự mọi mã trong `cache/`; `--symbols HPG,FPT` chỉ chạy các mã bạn cần và luôn kèm chỉ số so sánh. Máy tắt vào ngày nào thì dữ liệu dừng ở lần đồng bộ trước.

Để tự chạy trên Windows, tạo tác vụ trong Task Scheduler vào khoảng 15:30 các ngày giao dịch. Bật "Run task as soon as possible after a scheduled start is missed" để chạy bù khi máy bật lại.

Các job sau phiên trên máy cá nhân: quét thị trường 15:15 ([screener.md](screener.md#chạy-tự-động)), cảnh báo Telegram 15:30 ([alerts.md](alerts.md#chạy-tự-động-trên-windows)), đồng bộ lên VPS sau đó. Mỗi job tự tải giá phần mình cần nên không phụ thuộc thứ tự. Lượt quét trên máy cá nhân ghi vào database của máy đó; VM Azure tự quét lúc 16:15 trên giá vừa đồng bộ ([screener.md](screener.md#trên-vm-azure)) và tự tải khối ngoại lúc 16:30 ([data-source.md](data-source.md#khối-ngoại), cài timer một lần).

## Mở các trang Công cụ

Mặc định người dùng thường chỉ thấy hai mục Phân tích cơ bản và Phương pháp Wyckoff trong menu Công cụ. Toàn cảnh Wyckoff, Lọc cổ phiếu, Thử nắm giữ, Cổ tức hay tiết kiệm (cùng Danh mục và Hôm nay, vào bằng đường dẫn) chỉ admin thấy. Hai cờ trong `.env` trên VM, đổi xong chạy `docker compose -f docker-compose.azure.yml up -d`:

| Cờ | Tác dụng khi đặt `0` |
|---|---|
| `WYCKOFF_SOON_PAGES` | Hiện đủ sáu mục và cho người dùng vào các trang trên |
| `WYCKOFF_ANALYSIS_DEMO_ONLY` | Cho người dùng xem số liệu mọi mã ([Mã DEMO](#mã-demo)) |

Chỉ đặt cờ thứ nhất thì Lọc cổ phiếu dùng được, còn Toàn cảnh Wyckoff, Thử nắm giữ và Cổ tức hay tiết kiệm báo "Đang đàm phán nguồn dữ liệu" vì API vẫn trả 403 `demo_only`.

## Mã DEMO

Chưa có hợp đồng nguồn dữ liệu nên người dùng thường chỉ xem được mã `DEMO` ở Phân tích cổ phiếu (`WYCKOFF_ANALYSIS_DEMO_ONLY`, mặc định bật, admin không giới hạn). Mở mọi mã: đặt `WYCKOFF_ANALYSIS_DEMO_ONLY=0` trong `.env` trên VM rồi `docker compose -f docker-compose.azure.yml up -d`. Mở mã khác thì API trả 403 `demo_only` và trang hiện "Đang đàm phán nguồn dữ liệu, vui lòng thử lại sau!". Chi tiết giao diện ở [handoff-dashboard.md](handoff-dashboard.md#trang-tài-khoản).

Server tự sinh dữ liệu DEMO (giá từ `wyckoff/synthetic.py`, báo cáo tài chính từ `demo_report`), không đọc CSV trong `cache/`, nên không có file nào phải đẩy. Sau khi deploy, kiểm tra bản code trên VM dựng được DEMO:

```bash
python scripts/sync_demo.py --host azureuser@<ip-VM> --dry-run   # in lệnh sẽ chạy
python scripts/sync_demo.py --host azureuser@<ip-VM>
```

Script ssh vào VM, chạy `python scripts/sync_demo.py --local` trong container `api` (`docker compose -f docker-compose.azure.yml exec -T api`), in số nến, ngày nến cuối, số sự kiện, pha hiện tại, báo cáo tài chính và cờ `WYCKOFF_ANALYSIS_DEMO_ONLY` đang áp dụng. Lỗi phần nào thì mã thoát 1. `--remote-dir`, `--compose`, `--service` đổi thư mục code, file compose, service khi khác mặc định.

## Khóa học

Tài liệu (`docs/wyckoff/chapter-*.md`) và slide, quiz, bài tập, video (`data/course/`) không commit, nên trang `/khoa-hoc` trên server chỉ có nội dung khi bạn đẩy lên từ máy cá nhân:

```bash
python scripts/sync_course.py --dry-run                        # liệt kê file và dung lượng, không gửi
python scripts/sync_course.py --host user@server               # gửi tất cả; mp4 đã lên R2 thì không gửi
python scripts/sync_course.py --host user@server --no-video    # chỉ sửa slide, quiz: giữ video đang có trên server
python scripts/sync_course.py --host user@server --with-mp4    # gửi cả mp4 đã lên R2 (server chưa bật R2)
```

- Trên server, nội dung nằm ở `/opt/wyckoff-agent/data/course/docs` và `.../slides` (`--remote-dir` để đổi). Container `api` mount `data/course` chỉ đọc và đặt `WYCKOFF_COURSE_DIR`, `WYCKOFF_COURSE_SLIDES_DIR` trỏ vào hai thư mục con.
- Khóa Nhập môn chứng khoán (#92): `docs/intro/` (có trong repo, không có trong image) lên `data/course/intro`, `data/course/nhap-mon/` lên `data/course/slides/nhap-mon`; `docker-compose.azure.yml` đặt `WYCKOFF_INTRO_DIR=/data/course/intro`, nên lần đầu cần `git pull` trên VM rồi `dc up -d api` để container nhận biến mới.
- Khóa Phân tích cơ bản doanh nghiệp (#93): `docs/fundamental/` lên `data/course/fundamental`, `data/course/co-ban/` lên `data/course/slides/co-ban`; `docker-compose.azure.yml` đặt `WYCKOFF_FUNDAMENTAL_DIR=/data/course/fundamental`, lần đầu cũng cần `git pull` rồi `dc up -d api`.
- Server giải nén vào thư mục tạm rồi thay `docs/` và `slides/` bằng `mv`, nên không cần khởi động lại container. File đã xóa trên máy cá nhân cũng mất trên server.
- Chỉ gửi đúng file khóa học dùng: `chapter-*.md`, slide `*.json`, `quiz/*.json`, `exercises.json`, `replay_bank.json` (sóng biểu đồ thật của Bắt Nhịp Sóng Wyckoff, docs/games.md), video `<mã bài>.mp4|vtt|json`. File thử giọng (`1-1.edge.mp4`) và thư mục làm việc `video/.work` ở lại máy cá nhân.
- Chạy lần đầu **trước** `docker compose up`. Nếu Docker khởi động trước, nó tự tạo `data/course` với chủ sở hữu root và script không ghi được: chạy `sudo rm -rf /opt/wyckoff-agent/data/course` rồi đồng bộ lại.
- Đo ngày 14/11/2026 bằng `--dry-run`: 216 file, 57,5 MB (video 55,3 MB); bỏ video còn 2,2 MB. Ngày 20/12/2026, sau khi khóa Phân tích cơ bản có đủ 24 video: 685 file, 2.058,5 MB, trong đó mp4 là 2.048,9 MB. Đưa mp4 lên R2 thì mỗi lần đồng bộ còn khoảng 10 MB.

### Video trên R2

mp4 bài học nằm trên Cloudflare R2, học viên tải thẳng từ R2 qua URL có chữ ký nên VM không tốn băng thông ra cho video ([course.md](course.md#video-trên-r2)). Chưa cấu hình thì app trả mp4 từ đĩa như trước.

**1. Tạo bucket và token** (Cloudflare dashboard, **R2**):

- Tạo bucket riêng cho app, ví dụ `paper2pro-course`, không dùng chung với bucket `paper2pro-studio` của repo Studio. Không bật Public access, không gắn custom domain, không cần CORS.
- **Manage R2 API Tokens > Create API token**, tạo 2 token, giới hạn ở bucket trên:
  - Token **Object Read only** cho VM: đặt vào Key Vault.
  - Token **Object Read & Write** cho máy cá nhân: đặt vào `.env` máy này để tải lên.
- Mỗi token cho một cặp Access Key ID và Secret Access Key. Account ID nằm ở trang tổng quan R2.

**2. Tải video lên** (máy cá nhân). `.env` có `WYCKOFF_R2_ACCOUNT_ID`, `WYCKOFF_R2_BUCKET` và token đọc ghi:

```bash
python scripts/upload_course_video.py            # liệt kê
python scripts/upload_course_video.py --apply    # tải lên, ghi data/course/**/video/r2.json
```

**3. Bật R2 trên VM**, theo [Thêm khóa mới](#thêm-khóa-mới):

- Đặt `wyckoff-r2-access-key-id`, `wyckoff-r2-secret-access-key` (token chỉ đọc) vào vault.
- Thêm `WYCKOFF_R2_ACCOUNT_ID=<account>` và `WYCKOFF_R2_BUCKET=paper2pro-course` vào `.env` trên VM (`docker-compose.azure.yml` truyền hai biến này vào container `api`). Bucket là tên, không phải Account ID: điền nhầm thì lệnh kiểm tra bên dưới vẫn in `True` nhưng R2 báo `NoSuchBucket`.
- Chạy `git pull`, `sudo systemctl restart wyckoff-secrets`, rồi `dc pull && dc up -d`.
- Kiểm tra bằng `dc exec -T api python -c "from wyckoff.web.store import Settings; print(Settings().r2() is not None)"`, lệnh in `True` (không in khóa).

**4. Đồng bộ** bằng `python scripts/sync_course.py --host azureuser@<ip-VM>`. Lần này mp4 không gửi nữa, và mp4 cũ trong `data/course/slides/**/video/` trên VM bị thay cùng thư mục, giải phóng khoảng 2 GB. Phải làm bước 3 trước bước 4: server chưa bật R2 mà mp4 đã rời đĩa thì các bài đó mất tab Video. Lỡ làm ngược thì chạy lại với `--with-mp4`.

**Kiểm tra.** Đăng nhập, mở một bài có video. Trong DevTools, tab Network, `video.mp4` trả 302 tới `<account>.r2.cloudflarestorage.com/...?X-Amz-...`, rồi 206 từ R2. Mở thẳng URL `video.mp4` khi chưa đăng nhập thì nhận 401.

## Cập nhật phiên bản

```bash
cd /opt/wyckoff-agent
git pull
docker compose --profile tunnel up -d --build
```

Kết quả diễn giải LLM nằm trong volume `llm_output`, được giữ lại sau khi build lại. Đổi `NEXT_PUBLIC_DEFAULT_SYMBOL` thì cũng cần `--build`.

Đổi dependency của API: sửa `requirements-prod.in` rồi sinh lại file khóa.

```bash
docker run --rm -v "$PWD/requirements-prod.in:/tmp/r.in:ro" python:3.12-slim sh -c 'pip install -q -r /tmp/r.in >&2 && pip freeze' > requirements-prod.txt
```

## Chạy thử trên máy phát triển

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

Mở `http://127.0.0.1:3000`. Bản này đọc `./cache`, tắt LLM và không dùng tunnel. Vẫn cần tài khoản trong `.env` (mục [Đăng nhập](#đăng-nhập)).

## Azure (môi trường thử nghiệm)

Chạy trên tài khoản Azure for Students (100 USD, 12 tháng, không cần thẻ). Khác bản VPS ở ba điểm:

- **VM Linux B2ats_v2** (2 vCPU AMD x64, 1 GiB RAM) chỉ chạy `api`, `web`, `cloudflared` theo [docker-compose.azure.yml](../docker-compose.azure.yml).
- **Postgres là Azure Database for PostgreSQL Flexible Server** (Burstable B1ms, 32 GB), không có service `db`. Azure tự sao lưu.
- **Image build sẵn** trên GitHub Actions ([images.yml](../.github/workflows/images.yml)) và đẩy lên GHCR mỗi lần merge vào `main`. VM chỉ kéo về: 1 GB RAM không đủ cho `next build`.

VM B1s và B2ats_v2, Postgres B1ms đều có 750 giờ miễn phí mỗi tháng trong 12 tháng. Ở `eastasia`, B1s không tạo được (14/11/2026); portal chỉ cho chọn B2ats_v2 (x64) và B2pts_v2. Không dùng B2pts_v2: máy này chạy ARM64, còn image trên GHCR chỉ build cho amd64. Kiểm tra lại ở mục **Free services** của portal trước khi tạo, vì danh sách thay đổi theo thời gian.

RAM đo ngày 14/11/2026 bằng `docker stats`: chạy compose trên máy phát triển, phân tích 40 mã ở cả hai khung rồi quét 318 mã. Đỉnh của `api` là 97 MiB, `web` 56 MiB, `db` 49 MiB. Giới hạn trong file compose Azure (512, 256, 128 MiB) vẫn để dư.

### 1. Tạo tài nguyên

Dùng portal hoặc Azure CLI (`az login` trước). Tài khoản Students chỉ được tạo ở một số region: xem chính sách **Allowed locations** trong Subscription > Policies. Tài khoản đang dùng không được tạo ở `southeastasia`, nên mọi lệnh dưới đây dùng `eastasia` (Hong Kong). VM và Postgres phải cùng region.

Tạo khóa SSH trên máy cá nhân, là máy sẽ SSH vào VM và chạy `sync_cache.py`. Dùng RSA 4096: khi không tìm thấy file khóa, `az vm create` báo "An RSA key file or key value must be supplied" (gặp ngày 14/11/2026), và khóa RSA được mọi phiên bản `az` chấp nhận.

```powershell
New-Item -ItemType Directory -Force $env:USERPROFILE\.ssh   # ssh-keygen trên Windows không tự tạo thư mục
ssh-keygen -t rsa -b 4096 -f $env:USERPROFILE\.ssh\id_rsa
Get-Content $env:USERPROFILE\.ssh\id_rsa.pub   # chuỗi bắt đầu bằng ssh-rsa
```

Chạy `az` trên máy cá nhân thì truyền đường dẫn tới file `id_rsa.pub`. Chạy trong Azure Cloud Shell thì dán nguyên chuỗi `ssh-rsa ...` trong ngoặc kép, vì Cloud Shell không thấy file trên máy bạn. Không dùng `--generate-ssh-keys` trong Cloud Shell: khóa riêng sẽ nằm trên Cloud Shell chứ không nằm trên máy cá nhân.

```bash
az group create -n rg-wyckoff-staging -l eastasia
az vm create -g rg-wyckoff-staging -n wyckoff-vm --image Ubuntu2404 --size Standard_B2ats_v2 \
  --admin-username azureuser --ssh-key-values "ssh-rsa AAAA..."   # hoặc đường dẫn tới id_rsa.pub
```

Chỉ cho SSH từ IP của bạn (lệnh tạo VM mặc định mở cổng 22 cho mọi nơi). Không mở 80 hay 443:

```bash
az network nsg rule update -g rg-wyckoff-staging --nsg-name wyckoff-vmNSG -n default-allow-ssh \
  --source-address-prefixes <ip-của-bạn>/32
```

Postgres: mật khẩu chỉ gồm chữ và số (`python -c "import secrets; print(secrets.token_hex(24))"`); ký tự như `@` làm hỏng chuỗi kết nối. `--public-access` chỉ cho IP công khai của VM:

```bash
az postgres flexible-server create -g rg-wyckoff-staging -n <tên-server> -l eastasia \
  --tier Burstable --sku-name Standard_B1ms --storage-size 32 --version 17 \
  --admin-user wyckoff --admin-password <mật-khẩu> --database-name wyckoff \
  --public-access <ip-công-khai-của-VM>
```

Tên server là duy nhất trên toàn Azure. Cờ của `az` đổi theo phiên bản, nên báo lỗi thì xem `--help`.

Trong **Cost Management > Budgets**, đặt ngân sách cho subscription, cảnh báo ở 10, 25 và 50 USD.

### 2. Chuẩn bị VM

```bash
ssh azureuser@<ip-VM>
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"    # đăng xuất rồi vào lại
```

Lấy code và tạo `.env` như [mục 1](#1-đưa-code-lên-vps). Khác bản VPS:

- **Khóa bí mật không để trong `.env`** mà để trong Azure Key Vault, theo mục [Khóa trong Key Vault](#khóa-trong-key-vault): chuỗi kết nối Postgres, chuỗi băm mật khẩu admin, `TUNNEL_TOKEN`, khóa Anthropic, mật khẩu SMTP, token bot Telegram. `.env` chỉ còn cấu hình không bí mật, ví dụ `WYCKOFF_AUTH_USER`, `WYCKOFF_PUBLIC_URL`, `WYCKOFF_SMTP_HOST`.
- Chuỗi kết nối có dạng `postgresql://wyckoff:<mật-khẩu>@<tên-server>.postgres.database.azure.com:5432/wyckoff?sslmode=require`. Azure bắt buộc TLS. Không cần `WYCKOFF_DB_PASSWORD`.
- Đặt `WYCKOFF_LLM_DAILY_BUDGET_USD` (file compose mặc định 1 USD) và dùng khóa Anthropic riêng có hạn mức chi tiêu.
- Bot Telegram chỉ chạy ở một nơi: bật trên VM thì gỡ job cảnh báo ở máy cá nhân, theo [alerts.md](alerts.md#trên-vm-azure). Chưa đặt `telegram-bot-token` thì trang Thông báo báo máy chủ chưa có bot. Để trống SMTP thì email được ghi ra log của `api`.

Tạo Access và tunnel theo [mục 2](#2-tạo-access-trước-tunnel-sau), rồi đồng bộ dữ liệu theo [mục 3](#3-đồng-bộ-dữ-liệu-lần-đầu) và khóa học theo mục [Khóa học](#khóa-học), cùng `--host azureuser@<ip-VM>`.

### 3. Khởi động và cập nhật

Trước lần đầu, cài unit lấy khóa theo mục [Khóa trong Key Vault](#khóa-trong-key-vault): thiếu file trong `/run/wyckoff/secrets` thì `up` báo lỗi không tìm thấy file secret.

```bash
cd /opt/wyckoff-agent
docker compose -f docker-compose.azure.yml pull
docker compose -f docker-compose.azure.yml up -d
docker compose -f docker-compose.azure.yml ps
```

Lần đầu, API tự tạo bảng trong Postgres. Kiểm tra theo [mục 5](#5-kiểm-tra). Cập nhật và quay về bản cũ bằng workflow Deploy hoặc `deploy/deploy.sh` trên VM, theo [release.md](release.md#deploy-tự-động); cài đặt một lần (app Entra, quyền run-command trên VM) cũng ở đó.

Nếu `pull` báo `denied`, package trên GHCR đang để riêng tư. Đặt package thành Public trong tab Packages của GitHub, hoặc chạy `docker login ghcr.io` trên VM bằng token có quyền `read:packages`. Image không chứa `.env` hay dữ liệu (`.dockerignore`).

Script quản trị chạy trong container, ví dụ `docker compose -f docker-compose.azure.yml exec api python scripts/invite.py --list`.

Cài lịch quét trang Lọc cổ phiếu (systemd timer 16:15 giờ Việt Nam, sau đồng bộ giá) theo [screener.md](screener.md#trên-vm-azure), và lịch cảnh báo Telegram (16:25) theo [alerts.md](alerts.md#trên-vm-azure).

## Tên miền của app

App chạy ở `https://paper2pro.com` (từ 11/12/2026, trước đó là `wyckoff.nhtrunginvest.com`). Đổi tên miền thì đổi đủ:

- Public Hostname của tunnel trỏ tới `http://web:3000`.
- `WYCKOFF_PUBLIC_URL` trong `.env` trên VM, rồi `docker compose -f docker-compose.azure.yml up -d`.
- Google Cloud, OAuth client: thêm callback `<WYCKOFF_PUBLIC_URL>/api/auth/google/callback`, thiếu thì Google báo `redirect_uri_mismatch`.
- Meta for Developers, Facebook Login: thêm callback `<WYCKOFF_PUBLIC_URL>/api/auth/facebook/callback` vào Valid OAuth Redirect URIs, thiếu thì Facebook báo lỗi URL bị chặn ([accounts.md](accounts.md#đăng-nhập-bằng-facebook)).
- Tên miền cũ: Redirect Rule 301 sang tên miền mới. Cookie theo host nên đăng nhập Google bắt đầu ở tên miền cũ không hoàn tất được.
- Cloudflare Access (nếu có, kể cả Application theo đường dẫn) và webhook PayOS theo tên miền mới.

## Trang chủ ở tên miền gốc

Tên miền gốc `nhtrunginvest.com` là trang giới thiệu công khai, code ở repo riêng [nhtrunginvest-site](https://github.com/trungvdn/nhtrunginvest-site). Trang tĩnh chạy bằng Cloudflare Worker `nhtrunginvest-site` (static assets), deploy tự động khi push vào `main` của repo đó, không dùng VM, tunnel hay Postgres. `www` không gắn vào Worker: bản ghi `AAAA www 100::` bật Proxied và một Redirect Rule chuyển 301 về tên miền gốc. Chi tiết ở README của repo trang chủ.

- **Access chỉ áp cho tên miền con của app.** Application trong Cloudflare Access phải là `wyckoff.nhtrunginvest.com`, không dùng `*.nhtrunginvest.com` hay tên miền gốc, nếu không trang chủ cũng bị chặn sau màn hình đăng nhập.
- **Văn bản pháp lý có hai bản.** App đọc `config/legal/*.md`; trang chủ có bản HTML sinh từ các file đó bằng `scripts/build_pages.py` của repo trang chủ. Sửa văn bản ở đây thì sinh lại và đẩy repo trang chủ, với cùng giá trị `WYCKOFF_LEGAL_OPERATOR`, `WYCKOFF_LEGAL_CONTACT`.

## Khóa bí mật

Trên Azure, khóa nằm trong Azure Key Vault và chỉ ra file trong `/run` (bộ nhớ) lúc VM chạy, mục [Khóa trong Key Vault](#khóa-trong-key-vault). Trên VPS (`docker-compose.yml`), khóa vẫn ở dạng chữ rõ trong `.env`. Bước 3 của roadmap #21, mã hóa thông tin DNSE, làm cùng #19.

Người đọc được khóa:

- **Bản `.env`:** ai SSH được vào server, ai trong nhóm `docker` (`docker inspect` và `docker compose config` in ra mọi biến môi trường), ai có quyền Run Command hay Contributor trên VM, bản sao lưu và ảnh chụp đĩa.
- **Bản Key Vault:** bạn (chủ subscription) và Managed Identity của VM. Ai có root trên VM vẫn đọc được: mọi tiến trình trên VM đều xin được token của identity, và file trong `/run/wyckoff/secrets` nằm trên chính VM đó. Không còn bản rõ trên đĩa, sao lưu hay trong cấu hình container.

Kiểm tra cấu hình bảo mật của VM bằng một lệnh (chỉ đọc, chạy lại sau mỗi lần deploy): `sudo python3 scripts/check_prod_config.py`. Sự cố và trang trạng thái `/api/status`: [runbook.md](runbook.md).

Kiểm tra trên server dùng `.env`:

```bash
stat -c '%a %U' /opt/wyckoff-agent/.env    # phải là 600 và chủ là tài khoản chạy docker
getent group docker                         # chỉ tài khoản quản trị
```

- Khóa Anthropic riêng cho từng môi trường, có hạn mức chi tiêu trong Anthropic Console. `WYCKOFF_LLM_DAILY_BUDGET_USD` chỉ chặn trong app, không chặn người dùng khóa ở nơi khác.
- SMTP dùng mật khẩu ứng dụng riêng, không dùng mật khẩu tài khoản email.
- Không chép `.env` của server về máy cá nhân. Không chạy `docker compose config` hay `docker inspect` khi đang chia sẻ màn hình.

**Che trong log.** `serve.py`, `create_app`, `send_alerts.py` và `scan_market.py` bật `wyckoff/logredact.py`. Bộ lọc thay giá trị các biến có tên chứa `KEY`, `TOKEN`, `PASSWORD`, `SECRET` (từ 8 ký tự), mật khẩu trong URL `scheme://user:...@`, khóa `sk-ant-...` và token bot Telegram bằng `***`, kể cả trong traceback. Đây là lớp thứ hai: code vẫn không được đưa khóa vào log. Bộ lọc không che link xác minh khi chưa cấu hình SMTP (`LogMailer`): server có người dùng thật thì cấu hình SMTP.

**Đổi khóa.** Đổi xong mới thu hồi khóa cũ.

- **Key Vault (Azure):** đặt giá trị mới theo [Đổi giá trị một khóa](#đổi-giá-trị-một-khóa) (vault giữ các phiên bản cũ), rồi lấy lại file và khởi động lại container:

  ```bash
  sudo systemctl restart wyckoff-secrets
  docker compose -f docker-compose.azure.yml restart api cloudflared
  ```

  `restart` là bắt buộc: script thay file mới, còn container đang chạy vẫn giữ file cũ.
- **`.env` (VPS):** sửa `.env` rồi chạy `docker compose up -d` (container có biến đổi sẽ được tạo lại).

| Khóa | Tên trong Key Vault | Cách đổi |
|---|---|---|
| `ANTHROPIC_API_KEY` | `anthropic-api-key` | Tạo khóa mới trong Anthropic Console, đặt vào vault hoặc `.env`, rồi xóa khóa cũ |
| `WYCKOFF_DATABASE_URL` | `wyckoff-database-url` | `az postgres flexible-server update -g <nhóm> -n <tên-server> --admin-password <mới>` (chỉ chữ và số), rồi đặt lại cả chuỗi kết nối |
| `TUNNEL_TOKEN` | `tunnel-token` | Cloudflare Zero Trust, **Networks > Tunnels**: lấy token mới cho tunnel, hoặc tạo tunnel mới rồi xóa tunnel cũ |
| `WYCKOFF_SMTP_PASSWORD` | `wyckoff-smtp-password` | Resend, **API Keys**: tạo key mới, đặt vào vault, rồi xóa key cũ ([accounts.md](accounts.md#vào-hộp-thư-đến-thay-vì-spam)) |
| `WYCKOFF_GOOGLE_CLIENT_SECRET` | `wyckoff-google-client-secret` | Google Cloud, **APIs & Services > Credentials**: tạo secret mới cho OAuth client, đặt vào vault, rồi xóa secret cũ. `WYCKOFF_GOOGLE_CLIENT_ID` không bí mật, để ở `.env` ([accounts.md](accounts.md#đăng-nhập-bằng-google)) |
| `WYCKOFF_AUTH_PASSWORD_HASH` | `wyckoff-auth-password-hash` | `python scripts/set_password.py` trên máy cá nhân, đặt chuỗi băm vào vault (`WYCKOFF_AUTH_USER` vẫn ở `.env`); `DELETE FROM sessions` để đăng xuất mọi thiết bị |
| `WYCKOFF_DATA_KEY` | `wyckoff-data-key` | Không chỉ thay giá trị: chuyển khóa cũ sang `wyckoff-data-key-old` rồi chạy `scripts/rotate_data_key.py`, theo [Đổi khóa dữ liệu](database.md#đổi-khóa-dữ-liệu). Mất khóa thì không đọc lại được token của người dùng |
| `TELEGRAM_BOT_TOKEN` | `telegram-bot-token` | `/revoke` với BotFather, đặt token mới vào vault hoặc `.env`. Chat ID và liên kết của người dùng giữ nguyên |
| `WYCKOFF_SIGNUP_WEBHOOK_URL` | `wyckoff-signup-webhook-url` | URL `sendMessage` của bot báo admin khi có người dùng mới ([accounts.md](accounts.md#báo-admin-khi-có-người-dùng-mới)). `/revoke` với BotFather, ghép lại URL với token mới, đặt vào vault. Thiếu thì không gửi tin |
| `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET` | `wyckoff-dnse-md-api-key`, `wyckoff-dnse-md-api-secret` | Tạo khóa mới ở trang Open API của DNSE. DNSE chỉ cấp một khóa production tại một thời điểm nên khóa cũ hết hiệu lực ngay: đặt khóa mới vào vault và vào `.env` máy cá nhân (lấy giá ngày, #46) cùng lúc ([broker-dnse.md](broker-dnse.md#bật-trên-azure)) |
| `WYCKOFF_FRED_API_KEY` | `wyckoff-fred-api-key` | Tạo khóa mới ở trang API Keys của tài khoản FRED, đặt vào vault và `.env` máy cá nhân, rồi xóa khóa cũ. Thiếu khóa thì `scripts/sync_macro.py` báo lỗi nguồn `fred`, các nguồn khác vẫn chạy ([macro.md](macro.md#đồng-bộ)) |
| `WYCKOFF_GEMINI_API_KEY` | `wyckoff-gemini-api-key` | Khóa Gemini cho Tóm tắt kỳ này của trang Vĩ mô ([macro.md](macro.md#tóm-tắt-kỳ-này)). Thiếu khóa thì dùng `ANTHROPIC_API_KEY` như trước |
| `WYCKOFF_FACEBOOK_APP_SECRET` | `wyckoff-facebook-app-secret` | Meta for Developers, **App settings > Basic > App secret**: đặt lại (Reset), ghi vào vault. `WYCKOFF_FACEBOOK_APP_ID` không bí mật, để ở `.env` ([accounts.md](accounts.md#đăng-nhập-bằng-facebook)) |
| `WYCKOFF_GEMINI_BASE_URL` | (không phải khóa, đặt ở `.env` của container api) | Địa chỉ điểm trung chuyển tới Gemini khi vùng của VM bị từ chối ([macro.md](macro.md#gemini-theo-vùng)); bỏ trống thì gọi thẳng Google |
| `WYCKOFF_R2_ACCESS_KEY_ID`, `WYCKOFF_R2_SECRET_ACCESS_KEY` | `wyckoff-r2-access-key-id`, `wyckoff-r2-secret-access-key` | Token R2 **chỉ đọc** của bucket video ([Video trên R2](#video-trên-r2)). Cloudflare, **R2 > Manage R2 API Tokens**: tạo token mới, đặt vào vault, `restart wyckoff-secrets`, `up -d`, rồi xóa token cũ. Account ID và bucket không bí mật, để ở `.env`. Thiếu thì trả mp4 từ đĩa VM |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | `applicationinsights-connection-string` | Connection string của Application Insights `appi-mamola` ([monitoring.md](monitoring.md#triển-khai)). Lấy lại bằng `az monitor app-insights component show`; muốn vô hiệu khóa cũ thì tạo lại tài nguyên. Thiếu thì không bật giám sát |

### Khóa trong Key Vault

Chỉ cho bản Azure (roadmap #21, bước 2). Managed Identity của VM đọc vault, nên trên VM không có mật khẩu nào để đăng nhập vault. [scripts/keyvault_secrets.py](../scripts/keyvault_secrets.py) chạy bằng python3 của Ubuntu (chỉ thư viện chuẩn) và ghi mỗi khóa một file quyền 0400 vào `/run/wyckoff/secrets`. Chủ file là user của container đọc nó: 1000 cho `api`, 65532 cho `cloudflared`. `docker-compose.azure.yml` mount các file vào `/run/secrets` của container. `api` nạp chúng bằng `wyckoff/secret_files.py`, còn `cloudflared` đọc qua `TUNNEL_TOKEN_FILE`.

**1. Tạo vault và cấp quyền** (máy cá nhân, `az login`). Tên vault duy nhất trên toàn Azure, từ 3 đến 24 ký tự:

```bash
az vm identity assign -g rg-wyckoff-staging -n wyckoff-vm
az keyvault create -g rg-wyckoff-staging -n <tên-vault> -l eastasia \
  --enable-rbac-authorization true --enable-purge-protection true
VAULT_ID=$(az keyvault show -n <tên-vault> --query id -o tsv)
VM_PRINCIPAL=$(az vm show -g rg-wyckoff-staging -n wyckoff-vm --query identity.principalId -o tsv)
az role assignment create --assignee-object-id "$VM_PRINCIPAL" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" --scope "$VAULT_ID"
az role assignment create --assignee "$(az ad signed-in-user show --query id -o tsv)" \
  --role "Key Vault Secrets Officer" --scope "$VAULT_ID"
```

VM chỉ có quyền đọc, và chỉ trên vault này. Purge protection giữ khóa đã xóa trong 90 ngày, không xóa vĩnh viễn được. Quyền vừa cấp có thể mất vài phút mới có hiệu lực.

**2. Đặt khóa** (máy cá nhân). Nhập giá trị bằng `read -rs` để giá trị không vào lịch sử shell. Lặp lại cho `wyckoff-database-url`, `wyckoff-auth-password-hash`, `tunnel-token`, `anthropic-api-key`, `wyckoff-smtp-password`, `telegram-bot-token`. Ba khóa đầu bắt buộc. Thiếu khóa Anthropic thì Agent trả lời theo mẫu, thiếu SMTP thì email ghi ra log, thiếu token Telegram thì không có cảnh báo Telegram. `wyckoff-data-key-old` chỉ đặt khi [đổi khóa dữ liệu](database.md#đổi-khóa-dữ-liệu). `wyckoff-dnse-md-api-key`, `wyckoff-dnse-md-api-secret` chỉ cần khi bật nến realtime ([broker-dnse.md](broker-dnse.md#bật-trên-azure)). `wyckoff-fred-api-key` cần cho số liệu vĩ mô thế giới ([macro.md](macro.md#đồng-bộ)). `wyckoff-r2-access-key-id`, `wyckoff-r2-secret-access-key` chỉ cần khi để video trên R2 ([Video trên R2](#video-trên-r2)).

```bash
read -rs V && az keyvault secret set --vault-name <tên-vault> -n anthropic-api-key --value "$V" -o none; unset V
```

Khóa mã hóa token của người dùng (`wyckoff-data-key`, [database.md](database.md#khóa-bí-mật-của-người-dùng)) do bạn tự tạo, không lấy từ dịch vụ nào. Tạo thẳng vào vault để khóa không hiện ra màn hình, rồi chép một bản từ portal vào trình quản lý mật khẩu:

```bash
az keyvault secret set --vault-name <tên-vault> -n wyckoff-data-key -o none \
  --value "$(python3 -c 'import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())')"
```

**3. Cài unit trên VM** ([deploy/wyckoff-secrets.service](../deploy/wyckoff-secrets.service)). Unit chạy trước Docker mỗi lần khởi động máy:

```bash
cd /opt/wyckoff-agent && git pull
sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py --dry-run   # chỉ in tên khóa và có hay chưa
sudo mkdir -p /etc/wyckoff && echo 'WYCKOFF_KEYVAULT=<tên-vault>' | sudo tee /etc/wyckoff/keyvault.env
sudo cp deploy/wyckoff-secrets.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-secrets
sudo ls -l /run/wyckoff/secrets
```

**4. Chuyển từ `.env`.** Xóa các dòng khóa khỏi `.env` trên VM (`WYCKOFF_DATABASE_URL`, `WYCKOFF_AUTH_PASSWORD_HASH`, `TUNNEL_TOKEN`, `ANTHROPIC_API_KEY`, `WYCKOFF_SMTP_PASSWORD`, `TELEGRAM_BOT_TOKEN`), rồi chạy `docker compose -f docker-compose.azure.yml up -d`. Kiểm tra theo [mục 5](#5-kiểm-tra). Sau đó đổi các khóa đó theo bảng trên, vì chúng đã từng nằm trên đĩa.

#### Đổi giá trị một khóa

Dùng khi đổi khóa định kỳ, khi khóa bị lộ hoặc khi đổi mật khẩu. Tên khóa không đổi nên không phải sửa code. Riêng `wyckoff-data-key` làm theo [Đổi khóa dữ liệu](database.md#đổi-khóa-dữ-liệu), vì token trong database đang được mã hóa bằng khóa cũ. Cách lấy giá trị mới của từng khóa có ở bảng trong mục [Khóa bí mật](#khóa-bí-mật).

1. Trên máy cá nhân hoặc trong Cloud Shell, đặt giá trị mới. Vault tạo một phiên bản mới, còn phiên bản cũ vẫn được giữ:

   ```bash
   read -rs V && az keyvault secret set --vault-name <tên-vault> -n <tên-khóa> --value "$V" -o none; unset V
   ```

2. Trên VM, lấy lại file rồi khởi động lại các container đọc khóa đó (`cloudflared` chỉ đọc `tunnel-token`):

   ```bash
   sudo systemctl restart wyckoff-secrets
   docker compose -f docker-compose.azure.yml restart api cloudflared
   ```

3. Kiểm tra theo [mục 5](#5-kiểm-tra), rồi thu hồi giá trị cũ ở nơi cấp nó (Anthropic Console, Cloudflare, nhà cung cấp email, Postgres).
4. Cập nhật bản sao trong trình quản lý mật khẩu của bạn.

Nếu giá trị mới sai, quay về phiên bản cũ. Lệnh đầu liệt kê các phiên bản, lệnh sau chép giá trị của phiên bản cũ thành phiên bản mới nhất mà không in giá trị ra màn hình. Sau đó chạy lại bước 2.

```bash
az keyvault secret list-versions --vault-name <tên-vault> -n <tên-khóa> --query "[].{id:id, tao:attributes.created}" -o table
az keyvault secret set --vault-name <tên-vault> -n <tên-khóa> -o none   --value "$(az keyvault secret show --id <id-phiên-bản-cũ> --query value -o tsv)"
```

#### Thêm khóa mới

Khóa PayOS (`wyckoff-payos-api-key`, `wyckoff-payos-checksum-key`) đã đi theo cách này; `WYCKOFF_PAYOS_CLIENT_ID` không bí mật nên đặt trong `.env`. Đường webhook thanh toán phải mở khỏi Cloudflare Access: tạo một Application hoặc chính sách **Bypass** chỉ cho đường dẫn `/api/payments/webhook` của tên miền con, các đường khác vẫn qua Access ([subscription.md](subscription.md#payos)).

Dùng khi một tính năng cần một bí mật mới, ví dụ token Telegram hoặc khóa của cổng thanh toán. Tên biến phải chứa `KEY`, `TOKEN`, `PASSWORD` hoặc `SECRET` để bộ lọc log che được giá trị. Tên trong vault là tên biến viết thường, `_` đổi thành `-`: `TELEGRAM_BOT_TOKEN` thành `telegram-bot-token`.

Sửa code trong một PR, theo đúng thứ tự dưới đây. Thiếu một chỗ thì khóa không vào được container, và app chạy như chưa đặt khóa.

| Chỗ sửa | Việc cần làm |
|---|---|
| `scripts/keyvault_secrets.py`, `SECRETS` | Thêm `Secret("<TÊN_BIẾN>", API_UID, False)`. Đặt `True` chỉ khi app không chạy được nếu thiếu khóa: thiếu khóa bắt buộc thì script không ghi file nào và app không khởi động. |
| `wyckoff/secret_files.py`, `NAMES` | Thêm tên biến. App chỉ nạp file có tên trong danh sách này. |
| Code đọc khóa | `serve.py` nạp file vào biến môi trường lúc khởi động, và `Settings` đọc file qua `read_secret`. Script chạy bằng `docker compose exec api python scripts/...` không đi qua `serve.py`. Nếu script đó đọc khóa bằng `os.environ`, gọi `load_secret_files()` ở đầu script hoặc đọc khóa qua `Settings`. Ví dụ, `send_alerts.py` gọi `load_secret_files()` vì đọc `TELEGRAM_BOT_TOKEN` bằng `os.environ`. |
| `docker-compose.azure.yml` | Thêm khóa vào `secrets:` của service đọc nó (`source: telegram_bot_token`, `target: TELEGRAM_BOT_TOKEN`) và vào mục `secrets:` cuối file (`file: .../<TÊN_BIẾN>`). Xóa biến khỏi `environment:` nếu đang có. |
| `tests/test_keyvault_secrets.py` | Kiểm tra lại các test đếm số khóa hoặc liệt kê tên khóa. |
| `docs/deploy.md` | Thêm một dòng vào bảng đổi khóa trong mục [Khóa bí mật](#khóa-bí-mật), và thêm tên vào danh sách ở bước 2 và bước 4 trên đây. |
| `.env.example` | Ghi tên biến với giá trị trống, có chú thích rằng trên Azure khóa nằm trong vault. |

Chạy `python scripts/check.py` cho xanh, rồi mở PR. Sau khi merge, đưa khóa lên server theo thứ tự sau:

1. Đặt khóa vào vault như bước 1 của [Đổi giá trị một khóa](#đổi-giá-trị-một-khóa).
2. Trên VM, `git pull`, rồi `sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py --dry-run`. Lệnh in tên khóa mới và cho biết vault đã có khóa đó chưa.
3. Chạy `sudo systemctl restart wyckoff-secrets`, rồi `docker compose -f docker-compose.azure.yml pull` và `up -d`. Lần này phải dùng `up -d`, không dùng `restart`, vì compose phải tạo lại container để mount file mới.
4. Nếu khóa từng nằm trong `.env` trên VM, xóa dòng đó và đổi giá trị khóa, vì nó đã từng nằm trên đĩa.

Đặt khóa vào vault trước khi pull image mới. Nếu làm ngược lại, file của khóa mới chưa có và `up -d` sẽ báo không tìm thấy file secret.

**Bỏ một khóa.** Làm ngược lại: xóa khóa khỏi ba chỗ trong code, merge, `up -d`, rồi `az keyvault secret delete`. Purge protection vẫn giữ khóa đã xóa trong 90 ngày.

**Khi lỗi.** `sudo journalctl -u wyckoff-secrets` cho biết lý do:

- `IMDS trả 400`: VM chưa bật identity.
- `Key Vault từ chối (403)`: chưa có vai trò, quyền chưa có hiệu lực, hoặc vault chặn mạng.
- `vault thiếu ...`: chưa đặt khóa bắt buộc.

Sửa xong thì chạy `sudo systemctl restart wyckoff-secrets` rồi `up -d`.

**Giới hạn.** Subscription Students hết hạn hoặc hết tín dụng thì vault bị khóa và VM không khởi động được app. Hãy giữ bản sao khóa trong trình quản lý mật khẩu của bạn, không giữ trên VM. Nếu muốn vault chỉ nhận kết nối từ IP của VM và máy bạn, dùng `az keyvault network-rule add` và `az keyvault update --default-action Deny`.

## Xử lý sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Lỗi 502 hoặc không vào được trang | `docker compose ps`, `docker compose logs web api cloudflared` |
| Mã báo chưa có dữ liệu | Đồng bộ lại mã đó |
| Mất bối cảnh thị trường | `data/cache/VNINDEX_1D.csv` có tồn tại không |
| Agent trả lời theo mẫu | `/api/health` có `llm: true` không, `ANTHROPIC_API_KEY` trong `.env` |
| Lỗi 524 khi gọi LLM | Cloudflare ngắt request quá khoảng 100 giây; bấm thử lại |
| Container `api` khởi động lại liên tục | `docker compose logs api`: nếu báo thiếu `WYCKOFF_AUTH_USER`, đặt tài khoản theo mục Đăng nhập |
| Đăng nhập đúng nhưng bị đưa về trang đăng nhập | Trang đang mở qua HTTP trong khi `WYCKOFF_AUTH_COOKIE_SECURE=1`; mở qua HTTPS hoặc đặt biến này bằng `0` |

## Giới hạn

- **Chưa mở công khai được.** API đã có đăng nhập nhưng chưa có giới hạn tần suất chung và CSP (`docs/roadmap.md`, mục #23), nên vẫn giữ Cloudflare Access ở phía trước.
- **Giấy phép vnstock.** Bản cập nhật 11/2026 (dự kiến hiệu lực 30/11/2026) không cho phân phối lại dữ liệu của nguồn và giới hạn bản Cộng đồng ở mục đích cá nhân, học tập, nghiên cứu. Đây là một lý do nữa để giữ trang riêng tư ([phân tích nguồn dữ liệu](data-source.md)).
- **Khóa học chỉ có khi đã đồng bộ.** Chưa chạy `scripts/sync_course.py` thì trang `/khoa-hoc` trên server báo "Chưa có tài liệu khóa học" (mục [Khóa học](#khóa-học)).
- **Chỉ có một bản dữ liệu.** `data/cache` tạo lại được từ máy cá nhân, nên không cần sao lưu trên server. Riêng danh mục, gói đăng ký và bộ lọc nằm trong Postgres (volume `pgdata`) và không tạo lại được: sao lưu bằng `pg_dump` theo [hướng dẫn](database.md#sao-lưu).
