# Kiểm thử chịu tải (lộ trình 1.2)

Mục tiêu: biết thời gian phản hồi p95 và giới hạn của Bảng giá, Đầu tư giả lập và job khớp lệnh sau phiên khi có 300 người cùng dùng. Đo ngày 02/12/2026 bằng `scripts/loadtest.py` trên máy thử Docker, không đụng VM thật.

## Kết luận

| Câu hỏi | Trả lời |
|---|---|
| 300 người đồng thời có chịu được không? | **Chưa**, vì Bảng giá. Với đủ thao tác, API 1 CPU bão hòa ở khoảng **27 yêu cầu/giây** (tương đương ~100 người); 300 người thì p95 ≈ 10 giây |
| Điểm nghẽn | **Tab Bảng giá**: mỗi lần mở đọc lại cuối file CSV của 400+ mã trong `cache/` (`wyckoff/paper/board.py`, `paper_board_source` ở `app.py`), không có bộ đệm. Khoảng 150–200 ms CPU mỗi yêu cầu, gấp 10–20 lần các thao tác khác |
| Nếu bỏ Bảng giá khỏi kịch bản | 300 người, 71 yêu cầu/giây, **p95 78 ms**, p99 383 ms, CPU 62%, RAM 116 MiB, không lỗi |
| Job khớp lệnh sau phiên | 1.751 lệnh khớp hết trong **9,2 giây** (~5 ms/lệnh, tuần tự), chưa tính tải nến DNSE |
| RAM | Đỉnh 191 MiB trên hạn mức 512 MiB của container API: không phải điểm nghẽn |

Việc nên làm trước ngày mời 200–300 người: thêm bộ đệm vài giây cho `paper_board_source` (dữ liệu chỉ đổi sau phiên), rồi chạy lại phép đo đầu tiên bên dưới. Ước tính từ phép đo bỏ Bảng giá, mục tiêu 300 người p95 dưới 1 giây khả thi. Đây là việc riêng, chưa làm trong PR này.

## Cách đo

- **Máy thử** (`deploy/loadtest/docker-compose.yml`): API đóng gói như production, giới hạn **512 MiB RAM và 1 CPU** (VM thật là B2ats_v2, 2 vCPU, 1 GiB, API 512 MiB), Postgres 17 riêng, dữ liệu giá thật trong `cache/` (413 mã). Không có khóa DNSE.
- **Người dùng ảo**: mỗi người mở phiên chơi thử (`/api/trial/start`, không cần tài khoản), rồi lặp: tổng quan 25%, Bảng giá VN30 25%, Bảng giá tất cả 5%, báo giá 15%, kiểm tra lệnh 10%, đặt lệnh 10%, tài sản, sổ lệnh, lịch sử 5% mỗi loại; nghỉ ngẫu nhiên 2–6 giây (trung bình 4). Tăng dần 30 giây, giữ 120 giây.
- Máy chạy test và máy thử là cùng một máy (không tính độ trễ mạng).

## Kết quả (02/12/2026)

| Phép đo | Người | Yêu cầu/giây | p50 | p95 | p99 | Lỗi | CPU đỉnh | RAM đỉnh |
|---|---|---|---|---|---|---|---|---|
| Đủ thao tác | 100 | 24 | 13 ms | 261 ms | 413 ms | 0 | 62% | 119 MiB |
| Đủ thao tác | 300 | 27 (bão hòa) | 6.945 ms | 10.054 ms | 11.199 ms | 0 | 101% | 191 MiB |
| Bỏ Bảng giá (`--skip board_all,board_vn30`) | 300 | 71 | 11 ms | 78 ms | 383 ms | 0 | 62% | 116 MiB |

Theo thao tác ở phép đo 100 người: Bảng giá p50 205 ms, p95 ~340 ms; mọi thao tác khác p95 dưới 50 ms. Ở phép đo 300 người đủ thao tác, hàng đợi trước Bảng giá kéo mọi thao tác lên 6–10 giây (một tiến trình Python dùng một lõi). Không yêu cầu nào lỗi hay bị giới hạn 429; chậm là do xếp hàng chứ không hỏng.

## Điều chưa đo, đọc kết quả cần nhớ

- **Báo giá và đặt lệnh dùng mã DEMO.** Máy thử không có khóa DNSE nên mã thật không xác định được sàn. Chi phí gọi DNSE (`secdef`) không nằm trong số đo; trên VM thật đặt lệnh mã thật chậm hơn nếu thông tin mã chưa được lưu tạm. Bảng giá thì dùng đủ mã thật.
- **Job khớp lệnh dùng nến phút giả** (một phiên, mọi lệnh khớp hết) trên Postgres cùng máy, nên là chi phí ghi database. Postgres Azure thêm độ trễ mạng mỗi câu lệnh; ước 10–30 ms/lệnh thêm, tức 1.500 lệnh trong khoảng 15–50 giây. Tải nến từ DNSE chạy 3 lượt song song, mỗi mã một lượt: thời gian = số mã × độ trễ DNSE ÷ 3. Cần chạy `python scripts/paper_match.py --dry-run` trên VM sau phiên đầu tiên có người dùng thật để có số đo thật.
- **Không qua Next.js và Cloudflare.** Thêm một chặng proxy (web chỉ 256 MiB); số đo là của API.
- **CPU của VM B2ats_v2 là burstable**: nền 20% mỗi vCPU, vượt thì tiêu tín dụng, hết tín dụng bị bóp. Máy thử đặt 1 CPU liên tục, nên khi tải kéo dài hàng giờ VM thật có thể chậm hơn số đo. Theo dõi tín dụng CPU trong Azure Monitor khi mở beta.
- **Realtime, Bước giá, WebSocket, lễ trao giải 3D** không nằm trong kịch bản.
- **Một tiến trình API.** Ở 1 CPU thì thêm worker không giúp; trên VM 2 vCPU có thể chạy 2 worker, nhưng bộ giới hạn tần suất trong RAM (docs/security-review.md) sẽ chia đôi.

## Chạy lại

Từ gốc repo, trên PowerShell:

```powershell
$env:LT_HASH = python -c "from wyckoff.web.auth import hash_password; print(hash_password('loadtest-only'))"
docker compose -p wyckoff-load -f deploy/loadtest/docker-compose.yml up -d --build
python scripts/loadtest.py --users 300 --duration 120 --docker-stats wyckoff-load-api --json output/loadtest/300.json
```

Bỏ Bảng giá: thêm `--skip board_all,board_vn30`. Đo job khớp lệnh sau phiên trên database thử: thêm `--match-db postgresql://wyckoff:loadtest@127.0.0.1:5543/wyckoff`. Dọn sạch (xóa cả database thử):

```powershell
docker compose -p wyckoff-load -f deploy/loadtest/docker-compose.yml down -v
```

Script từ chối địa chỉ ngoài máy này (`--allow-remote` mới cho qua) vì mỗi lần chạy tạo hàng trăm phiên chơi thử và lệnh giả lập. Đừng trỏ vào máy chủ thật đang có người dùng.

## Chạy trên VM tạm (khi cần số đo sát phần cứng thật)

Máy Docker cục bộ đủ để so sánh trước và sau khi tối ưu. Cần số đo trên đúng loại VM (tín dụng CPU, độ trễ tới Postgres Azure) thì tạo một VM B2ats_v2 thứ hai cùng vùng với một database Postgres tạm, chạy lại như trên rồi **xóa hoặc `az vm deallocate` ngay khi xong** để không tính tiền. Không dùng VM và database thật của beta. Số đo trên VM tạm ghi thêm vào bảng kết quả với ngày và loại máy.
