# Runbook sự cố (beta)

Một trang cho người trực. Mục tiêu: biết kiểm gì trước, khôi phục thế nào, báo ai. Lệnh chạy trên VM, trong `/opt/wyckoff-agent`, với `alias dc='docker compose -f docker-compose.azure.yml'`.

## Ai trực

| Vai | Người | Liên hệ |
|---|---|---|
| Trực chính (vận hành, khôi phục) | Trung | [+84 368161641](https://t.me/trungvdn) |

Trực chính nhận cảnh báo từ trang trạng thái bên ngoài (mục [Theo dõi](#theo-dõi)). Chưa điền tên thì không coi là có người trực.

## Theo dõi

- `GET https://wyckoff.nhtrunginvest.com/api/status` công khai, không cần đăng nhập. Trả `status` là `ok`, `degraded` hoặc `down` (HTTP 503 khi `down`), kèm hai thành phần: `database` và `prices` (file giá mới nhất trong `cache/` không quá 4 ngày tuổi).
- Gắn một dịch vụ giám sát miễn phí (UptimeRobot, Better Stack) vào địa chỉ trên, kiểm mỗi 5 phút, báo qua Telegram hoặc email cho người trực. Trang trạng thái công khai của dịch vụ đó dùng làm "trang trạng thái" cho người thử.
- `GET /api/health` cho Docker và kiểm tra nhanh app còn sống.
- Azure Monitor ([monitoring.md](monitoring.md)): cảnh báo CPU, RAM, tín dụng CPU của VM, CPU và ổ đĩa của Postgres, hơn 10 lỗi 5xx trong 5 phút, độ trễ nhóm paper, chạm trần dung lượng ghi; gửi email, app Azure và Telegram. Xem nhanh ở Portal Dashboard `dash-mamola`, chi tiết lỗi ở Workbook "Mamola - Sức khỏe hệ thống", thời gian thực ở Live Metrics của `appi-mamola`.

## Kiểm trước (3 phút)

```bash
curl -s https://wyckoff.nhtrunginvest.com/api/status
dc ps                                   # api, web, cloudflared đều Up (healthy)
dc logs --tail 100 api                  # lỗi gần nhất
free -m; df -h /                        # RAM, đĩa (VM chỉ có 1 GB RAM)
systemctl list-timers 'wyckoff-*'       # lịch quét, khớp lệnh, cảnh báo có chạy không
```

## Theo triệu chứng

| Triệu chứng | Nguyên nhân thường gặp | Xử lý |
|---|---|---|
| Web không mở, `/api/status` không trả lời | Container dừng, tunnel Cloudflare rớt, VM tắt | `dc ps`; `dc up -d`; VM tắt thì `az vm start -g rg-wyckoff-staging -n wyckoff-vm` |
| `/api/status` trả `database: false` | Postgres tắt (gói miễn phí dừng khi hết giờ), sai khóa kết nối | `az postgres flexible-server start ...`; kiểm `/run/wyckoff/secrets/WYCKOFF_DATABASE_URL` còn file (`systemctl status wyckoff-secrets`) |
| `prices: false` | Job đồng bộ giá hỏng hoặc chưa đẩy cache lên VM | Chạy `python scripts/sync_cache.py --host azureuser@<ip-VM>` trên máy cá nhân; xem `journalctl -u wyckoff-scan.service -n 50` |
| Chậm, hết bộ nhớ | VM 1 GB RAM đầy | `docker stats --no-stream`; `dc restart api`; nếu lặp lại thì nâng cấu hình (xem lộ trình, chi phí server) |
| Timer không chạy | Dịch vụ lỗi hoặc VM tắt lúc đến giờ | `journalctl -u <tên>.service -n 50`; `Persistent=true` nên chạy bù khi VM bật lại |
| Nghi lộ khóa hoặc truy cập lạ | Khóa rò rỉ, tài khoản admin bị chiếm | Xem [Nghi lộ dữ liệu](#nghi-lộ-dữ-liệu) |

## Nghi lộ dữ liệu

1. Đổi ngay khóa nghi lộ ở Key Vault, chạy lại `sudo WYCKOFF_KEYVAULT=<vault> python3 scripts/keyvault_secrets.py`, rồi `dc up -d`. Đổi `WYCKOFF_DATA_KEY` thì làm theo [database.md](database.md#đổi-khóa-dữ-liệu).
2. Khóa tài khoản nghi bị chiếm ở trang quản trị; nếu là admin thì `python scripts/reset_mfa.py` chỉ dùng khi chính chủ mất điện thoại.
3. Ghi lại: thời điểm phát hiện, dữ liệu có thể bị lộ, đã làm gì.
4. Luật bảo vệ dữ liệu cá nhân (Nghị định 13/2023) yêu cầu thông báo cho Bộ Công an (A05) trong 72 giờ kể từ khi phát hiện vi phạm gây hại nghiêm trọng. Thông báo cho người dùng bị ảnh hưởng qua email liên hệ của Mamola.

## Báo người dùng

- Sự cố ngắn (dưới 30 phút): không cần báo, ghi vào nhật ký.
- Sự cố dài hơn hoặc mất dữ liệu: gửi email cho người thử và đăng ở nhóm beta (Zalo hoặc Telegram): chuyện gì xảy ra, ảnh hưởng gì, khi nào xong. Không đổ lỗi, không hứa thời gian khi chưa chắc.

## Sau sự cố

Trong 2 ngày ghi lại: nguyên nhân gốc, mất bao lâu, điều gì giúp phát hiện sớm hơn, việc sửa lâu dài (thêm vào lộ trình hoặc roadmap).

## Sao lưu và khôi phục

Sao lưu hằng đêm lên Azure Blob và biên bản khôi phục thử: làm ở PR riêng (lộ trình mục 1.2); sẽ bổ sung mục này khi xong.
