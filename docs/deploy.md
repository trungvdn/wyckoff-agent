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

Các job sau phiên trên máy cá nhân: quét thị trường 15:15 ([screener.md](screener.md#chạy-tự-động)), cảnh báo Telegram 15:30 ([alerts.md](alerts.md#chạy-tự-động-trên-windows)), đồng bộ lên VPS sau đó. Mỗi job tự tải giá phần mình cần nên không phụ thuộc thứ tự.

## Khóa học

Tài liệu (`docs/wyckoff/chapter-*.md`) và slide, quiz, bài tập, video (`data/course/`) không commit, nên trang `/khoa-hoc` trên server chỉ có nội dung khi bạn đẩy lên từ máy cá nhân:

```bash
python scripts/sync_course.py --dry-run                        # liệt kê file và dung lượng, không gửi
python scripts/sync_course.py --host user@server               # gửi tất cả, kể cả video
python scripts/sync_course.py --host user@server --no-video    # chỉ sửa slide, quiz: giữ video đang có trên server
```

- Trên server, nội dung nằm ở `/opt/wyckoff-agent/data/course/docs` và `.../slides` (`--remote-dir` để đổi). Container `api` mount `data/course` chỉ đọc và đặt `WYCKOFF_COURSE_DIR`, `WYCKOFF_COURSE_SLIDES_DIR` trỏ vào hai thư mục con.
- Server giải nén vào thư mục tạm rồi thay `docs/` và `slides/` bằng `mv`, nên không cần khởi động lại container. File đã xóa trên máy cá nhân cũng mất trên server.
- Chỉ gửi đúng file khóa học dùng: `chapter-*.md`, slide `*.json`, `quiz/*.json`, `exercises.json`, video `<mã bài>.mp4|vtt|json`. File thử giọng (`1-1.edge.mp4`) và thư mục làm việc `video/.work` ở lại máy cá nhân.
- Chạy lần đầu **trước** `docker compose up`. Nếu Docker khởi động trước, nó tự tạo `data/course` với chủ sở hữu root và script không ghi được: chạy `sudo rm -rf /opt/wyckoff-agent/data/course` rồi đồng bộ lại.
- Đo ngày 14/11/2026 bằng `--dry-run`: 216 file, 57,5 MB (video 55,3 MB); bỏ video còn 2,2 MB.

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

- Đặt `WYCKOFF_DATABASE_URL=postgresql://wyckoff:<mật-khẩu>@<tên-server>.postgres.database.azure.com:5432/wyckoff?sslmode=require`. Azure bắt buộc TLS. Không cần `WYCKOFF_DB_PASSWORD`.
- Đặt `WYCKOFF_LLM_DAILY_BUDGET_USD` (file compose mặc định 1 USD) và dùng khóa Anthropic riêng có hạn mức chi tiêu.
- Để trống `TELEGRAM_BOT_TOKEN` để không gửi cảnh báo trùng với máy cá nhân. Để trống SMTP thì email được ghi ra log của `api`.

Tạo Access và tunnel theo [mục 2](#2-tạo-access-trước-tunnel-sau), rồi đồng bộ dữ liệu theo [mục 3](#3-đồng-bộ-dữ-liệu-lần-đầu) và khóa học theo mục [Khóa học](#khóa-học), cùng `--host azureuser@<ip-VM>`.

### 3. Khởi động và cập nhật

```bash
cd /opt/wyckoff-agent
docker compose -f docker-compose.azure.yml pull
docker compose -f docker-compose.azure.yml up -d
docker compose -f docker-compose.azure.yml ps
```

Lần đầu, API tự tạo bảng trong Postgres. Kiểm tra theo [mục 5](#5-kiểm-tra). Cập nhật: `git pull` (khi file compose đổi), rồi chạy lại `pull` và `up -d`. Quay về bản cũ: đặt `WYCKOFF_IMAGE_TAG=sha-<7 ký tự commit>` trong `.env`.

Nếu `pull` báo `denied`, package trên GHCR đang để riêng tư. Đặt package thành Public trong tab Packages của GitHub, hoặc chạy `docker login ghcr.io` trên VM bằng token có quyền `read:packages`. Image không chứa `.env` hay dữ liệu (`.dockerignore`).

Script quản trị chạy trong container, ví dụ `docker compose -f docker-compose.azure.yml exec api python scripts/invite.py --list`.

## Trang chủ ở tên miền gốc

Tên miền gốc `nhtrunginvest.com` là trang giới thiệu công khai, code ở repo riêng [nhtrunginvest-site](https://github.com/trungvdn/nhtrunginvest-site). Trang tĩnh chạy bằng Cloudflare Worker `nhtrunginvest-site` (static assets), deploy tự động khi push vào `main` của repo đó, không dùng VM, tunnel hay Postgres. `www` không gắn vào Worker: bản ghi `AAAA www 100::` bật Proxied và một Redirect Rule chuyển 301 về tên miền gốc. Chi tiết ở README của repo trang chủ.

- **Access chỉ áp cho tên miền con của app.** Application trong Cloudflare Access phải là `wyckoff.nhtrunginvest.com`, không dùng `*.nhtrunginvest.com` hay tên miền gốc, nếu không trang chủ cũng bị chặn sau màn hình đăng nhập.
- **Văn bản pháp lý có hai bản.** App đọc `config/legal/*.md`; trang chủ có bản HTML sinh từ các file đó bằng `scripts/build_pages.py` của repo trang chủ. Sửa văn bản ở đây thì sinh lại và đẩy repo trang chủ, với cùng giá trị `WYCKOFF_LEGAL_OPERATOR`, `WYCKOFF_LEGAL_CONTACT`.

## Khóa bí mật

Khóa nằm ở dạng chữ rõ trong `.env` trên server (roadmap #21, bước 1). Bước 2 chuyển sang Azure Key Vault, bước 3 mã hóa thông tin DNSE cùng #19.

Người đọc được khóa: ai SSH được vào server, ai trong nhóm `docker` (`docker inspect` và `docker compose config` in ra mọi biến môi trường), ai có quyền Run Command hay Contributor trên VM, và bản sao lưu, ảnh chụp đĩa.

Kiểm tra trên server:

```bash
stat -c '%a %U' /opt/wyckoff-agent/.env    # phải là 600 và chủ là tài khoản chạy docker
getent group docker                         # chỉ tài khoản quản trị
```

- Khóa Anthropic riêng cho từng môi trường, có hạn mức chi tiêu trong Anthropic Console. `WYCKOFF_LLM_DAILY_BUDGET_USD` chỉ chặn trong app, không chặn người dùng khóa ở nơi khác.
- SMTP dùng mật khẩu ứng dụng riêng, không dùng mật khẩu tài khoản email.
- Không chép `.env` của server về máy cá nhân. Không chạy `docker compose config` hay `docker inspect` khi đang chia sẻ màn hình.

**Che trong log.** `serve.py`, `create_app`, `send_alerts.py` và `scan_market.py` bật `wyckoff/logredact.py`. Bộ lọc thay giá trị các biến có tên chứa `KEY`, `TOKEN`, `PASSWORD`, `SECRET` (từ 8 ký tự), mật khẩu trong URL `scheme://user:...@`, khóa `sk-ant-...` và token bot Telegram bằng `***`, kể cả trong traceback. Đây là lớp thứ hai: code vẫn không được đưa khóa vào log. Bộ lọc không che link xác minh khi chưa cấu hình SMTP (`LogMailer`): server có người dùng thật thì cấu hình SMTP.

**Đổi khóa.** Sửa `.env` rồi chạy `docker compose -f docker-compose.azure.yml up -d` (container có biến đổi sẽ được tạo lại). Đổi xong mới thu hồi khóa cũ.

| Khóa | Cách đổi |
|---|---|
| `ANTHROPIC_API_KEY` | Tạo khóa mới trong Anthropic Console, thay vào `.env`, rồi xóa khóa cũ |
| Mật khẩu trong `WYCKOFF_DATABASE_URL` | `az postgres flexible-server update -g <nhóm> -n <tên-server> --admin-password <mới>` (chỉ chữ và số), sửa URL trong `.env` |
| `TUNNEL_TOKEN` | Cloudflare Zero Trust, **Networks > Tunnels**: lấy token mới cho tunnel, hoặc tạo tunnel mới rồi xóa tunnel cũ |
| `WYCKOFF_SMTP_PASSWORD` | Tạo mật khẩu ứng dụng mới ở nhà cung cấp email, xóa mật khẩu cũ |
| `TELEGRAM_BOT_TOKEN` | `/revoke` với BotFather, chép token mới |
| Tài khoản admin | `python scripts/set_password.py` trên máy cá nhân, dán hai dòng vào `.env`; `DELETE FROM sessions` để đăng xuất mọi thiết bị |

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
