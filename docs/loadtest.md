# Kiểm thử chịu tải (lộ trình 1.2)

Mục tiêu: biết thời gian phản hồi p95 và giới hạn của Bảng giá, Đầu tư giả lập và job khớp lệnh sau phiên khi có 300 người cùng dùng. Đo ngày 02/12/2026 bằng `scripts/loadtest.py` trên máy thử Docker, không đụng VM thật.

## Kết luận

Sau khi giảm số truy vấn mỗi yêu cầu (mục "Đã tối ưu" bên dưới), **một API (1 worker, 1 CPU) đủ cho 300 người**: không cần nhiều worker, không cần tách tiến trình nền realtime.

| Câu hỏi | Trả lời |
|---|---|
| 300 người đồng thời | 71 yêu cầu/giây, **p95 30 ms**, p99 58 ms, CPU đỉnh 63%, RAM 138 MiB, không lỗi |
| Giới hạn của 1 worker, 1 CPU | ~**115 yêu cầu/giây, ~500 người**: 500 người p95 363 ms, p99 675 ms, CPU ~99%, không lỗi |
| Job khớp lệnh sau phiên | 2.653 lệnh khớp hết trong **13 giây** (~5 ms/lệnh, tuần tự), chưa tính tải nến DNSE |
| Điểm nghẽn còn lại | CPU của một tiến trình Python. Mỗi yêu cầu còn ~8–9 ms CPU, phần lớn là truy vấn Postgres |

Cách đo cũ (trước khi tối ưu): cùng máy thử, 1 worker bão hòa ở ~56 yêu cầu/giây, 300 người p95 2,8 giây.

Lưu ý khi đọc: lần đo đầu tiên trong ngày cho kết quả khác (Bảng giá chậm 130 ms, p95 10 giây ở 300 người). Đó là **lỗi của máy thử**: thư mục `cache/` mount từ Windows vào Docker Desktop làm mỗi lần `stat` 411 file mất ~130 ms, trên đĩa Linux thật chỉ ~4 ms. Đã sửa bằng cách chép cache vào container; các số ở đây đều là sau khi sửa.

## Đã tối ưu (improve/giam-chi-phi-moi-yeu-cau)

Đo bằng cách đếm truy vấn Postgres từng route (cProfile và đếm `Conn.execute` trên Postgres cùng máy):

| Route | Truy vấn trước | Sau | Cách |
|---|---|---|---|
| `GET /api/paper` (tổng quan) | 22 | 13 | `PaperStore.state()` đọc tài khoản, số dư, lệnh khớp một lượt thay cho ba lần gọi (mỗi lần tra lại tài khoản và tính lại số dư); `margin_of()` dùng số dư đã có |
| `GET /api/paper/board` | 10 | 6 | `PaperStore.held()` chỉ lấy mã đang giữ bằng một truy vấn gộp, không tính cả số dư |
| `GET /api/paper/assets` | 13 | 10 | `state()` |
| Bảng giá, đọc 411 file nến | mỗi lần | 5 giây một lần | Kết quả cả bảng giữ 5 giây dùng chung (`app.state.board_ttl`); dữ liệu chỉ đổi khi chạy đồng bộ giá cuối phiên |

Không đổi kết quả trả về: có test chứng minh `state()`, `held()`, `margin_of()` bằng các cách gọi cũ (`tests/test_paper_store.py`), test bộ đệm Bảng giá (`tests/test_paper_board.py`), và toàn bộ test Đầu tư giả lập hiện có. Chưa làm: bộ đệm kiểm phiên đăng nhập và đồng ý điều khoản (một truy vấn mỗi yêu cầu); cần hiệu lực tức thì khi đăng xuất hoặc khóa tài khoản nên chỉ làm nếu thật sự cần.

## Cách đo

- **Máy thử** (`deploy/loadtest/docker-compose.yml`): API đóng gói như production, giới hạn **512 MiB RAM và 1 CPU** (VM thật B2ats_v2 có 2 vCPU, 1 GiB; API 512 MiB), Postgres 17 riêng, dữ liệu giá thật (413 mã, chép vào container). Không có khóa DNSE.
- **Người dùng ảo**: mỗi người mở phiên chơi thử (`/api/trial/start`, không cần tài khoản) rồi lặp: tổng quan 25%, Bảng giá VN30 25%, Bảng giá tất cả 5%, báo giá 15%, kiểm tra lệnh 10%, đặt lệnh 10%, tài sản, sổ lệnh, lịch sử 5% mỗi loại; nghỉ ngẫu nhiên 2–6 giây (trung bình 4). Tăng dần 20–30 giây, giữ 90–120 giây.
- Máy chạy test và máy thử là cùng một máy (không tính độ trễ mạng).

## Kết quả (02/12/2026)

| Cấu hình | Người | Yêu cầu/giây | p50 | p95 | p99 | Lỗi | CPU đỉnh | RAM đỉnh |
|---|---|---|---|---|---|---|---|---|
| Trước tối ưu: 1 worker, 1 CPU | 150 | 37 | 12 ms | 48 ms | 80 ms | 0 | — | — |
| Trước tối ưu: 1 worker, 1 CPU | 300 | 56 (bão hòa) | 1.063 ms | 2.825 ms | 3.371 ms | 0 | 101% | 188 MiB |
| Trước tối ưu: 2 worker, 2 CPU | 300 | 71 | 12 ms | 53 ms | 82 ms | 0 | 82% (của 2 lõi) | 346 MiB |
| **Sau tối ưu: 1 worker, 1 CPU** | 300 | 71 | 9 ms | 30 ms | 58 ms | 0 | 63% | 138 MiB |
| **Sau tối ưu: 1 worker, 1 CPU** | 500 | 113 (gần bão hòa) | 19 ms | 363 ms | 675 ms | 0 | ~99% | 136 MiB |

Không yêu cầu nào lỗi hay bị giới hạn 429 ở mọi phép đo. Thời gian không tải của từng thao tác (3 người, trước tối ưu): Bảng giá 17 ms, tổng quan 11 ms, đặt lệnh 11 ms, kiểm tra lệnh 7 ms.

## Nếu sau này cần nhiều worker

Beta 300 người không cần. Nhưng khi vượt khoảng 500 người đồng thời, chạy `--workers 2` ở `serve.py` chưa an toàn, vì trạng thái nằm trong từng tiến trình:

- `RealtimeHub` mở **một WebSocket tới DNSE cho mỗi worker** và `TickRecorder` ghi lệnh khớp vào `realtime_ticks` từ cả hai: nến realtime, Bước giá, lệnh khớp bị nhân đôi hoặc lệch giữa các worker (chỉ ảnh hưởng khi `WYCKOFF_REALTIME=1`).
- `RateLimiter` đếm riêng từng worker: giới hạn thực tế gấp đôi (docs/security-review.md).
- Bộ nhớ đệm phân tích, trình quét chạy nền cũng nhân đôi.

Hướng làm: tách việc nền (hub, ghi lệnh khớp) ra một tiến trình riêng hoặc chỉ bật ở worker 0, và chuyển bộ giới hạn tần suất sang Postgres. Đây là việc riêng, chưa làm. Cho tới đó, một worker đủ cho khoảng 150–200 người đồng thời; mốc mời 300 người cần việc này, hoặc giảm chi phí mỗi yêu cầu (ví dụ gộp truy vấn kiểm phiên và đồng ý điều khoản).

## Điều chưa đo

- **Báo giá và đặt lệnh dùng mã DEMO.** Máy thử không có khóa DNSE nên mã thật không xác định được sàn. Chi phí gọi DNSE (`secdef`) không nằm trong số đo. Bảng giá dùng đủ mã thật.
- **Job khớp lệnh dùng nến phút giả** (một phiên, mọi lệnh khớp hết) trên Postgres cùng máy: là chi phí ghi database. Postgres Azure thêm độ trễ mạng mỗi câu lệnh; ước 10–30 ms/lệnh thêm, tức 1.500 lệnh trong khoảng 15–50 giây. Tải nến DNSE chạy 3 lượt song song, mỗi mã một lượt. Cần chạy `python scripts/paper_match.py --dry-run` trên VM sau phiên đầu tiên có người dùng thật.
- **Không qua Next.js và Cloudflare.** Thêm một chặng proxy (web chỉ 256 MiB); số đo là của API.
- **CPU của VM B2ats_v2 là burstable**: nền 20% mỗi vCPU, vượt thì tiêu tín dụng, hết tín dụng bị bóp. Máy thử đặt CPU liên tục nên khi tải kéo dài hàng giờ VM thật có thể chậm hơn. Theo dõi tín dụng CPU trong Azure Monitor khi mở beta.
- **Realtime, WebSocket, lễ trao giải 3D** không nằm trong kịch bản.

## Chạy lại

Từ gốc repo, trên PowerShell:

```powershell
$env:LT_HASH = python -c "from wyckoff.web.auth import hash_password; print(hash_password('loadtest-only'))"
docker compose -p wyckoff-load -f deploy/loadtest/docker-compose.yml up -d --build
docker cp cache wyckoff-load-api:/tmp/cache
docker exec -u 0 wyckoff-load-api sh -c "rm -rf /data/cache && mv /tmp/cache /data/cache"
python scripts/loadtest.py --users 300 --duration 120 --docker-stats wyckoff-load-api --json output/loadtest/300.json
```

Hai lệnh `docker cp` và `docker exec` là bắt buộc (xem phần Kết luận về bind mount). Đo 2 worker: đặt `$env:LT_WORKERS = 2; $env:LT_CPUS = 2` trước `up`. Đo job khớp lệnh sau phiên trên database thử: thêm `--match-db postgresql://wyckoff:loadtest@127.0.0.1:5543/wyckoff`. Bỏ một thao tác: `--skip board_all,board_vn30`. Dọn sạch (xóa cả database thử):

```powershell
docker compose -p wyckoff-load -f deploy/loadtest/docker-compose.yml down -v
```

Script từ chối địa chỉ ngoài máy này (`--allow-remote` mới cho qua) vì mỗi lần chạy tạo hàng trăm phiên chơi thử và lệnh giả lập. Đừng trỏ vào máy chủ thật đang có người dùng.

## Chạy trên VM tạm (khi cần số đo sát phần cứng thật)

Máy Docker cục bộ đủ để so sánh trước và sau khi tối ưu. Cần số đo trên đúng loại VM (tín dụng CPU, độ trễ tới Postgres Azure) thì tạo một VM B2ats_v2 thứ hai cùng vùng với một database Postgres tạm, chạy lại như trên rồi **xóa hoặc `az vm deallocate` ngay khi xong**. Không dùng VM và database thật của beta. Ghi số đo thêm vào bảng kết quả với ngày và loại máy.
