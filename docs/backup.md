# Sao lưu và khôi phục Postgres

Lộ trình ra mắt, mục 1.2. Hai lớp sao lưu:

1. **Azure tự sao lưu** Flexible Server (khôi phục về một thời điểm). Giữ mặc định 7 ngày; nâng lên 14 ngày.
2. **Bản dump hằng đêm lên Azure Blob** (`scripts/backup_db.py`, 02:30 giờ Việt Nam): bản độc lập với server, khôi phục được vào bất kỳ Postgres nào. Blob miễn phí 5 GB; một bản dump nén của beta chỉ vài MB, giữ 14 ngày là thừa.

`data/cache` (giá) không cần sao lưu vì tạo lại được từ máy cá nhân; chỉ Postgres (tài khoản, lệnh giả lập, tiến độ học, giải đấu) không tạo lại được.

## Cài đặt một lần (chạy trên máy có `az`)

Thay `<account>` bằng tên storage account (chữ thường và số, duy nhất toàn Azure, ví dụ `wyckoffbackup01`).

```bash
RG=rg-wyckoff-staging
az storage account create -g $RG -n <account> -l eastasia --sku Standard_LRS --kind StorageV2 \
  --min-tls-version TLS1_2 --allow-blob-public-access false
az storage container create --account-name <account> -n pgbackups --auth-mode login
# Cho Managed Identity của VM ghi vào storage account (không dùng khóa)
PRINCIPAL=$(az vm show -g $RG -n wyckoff-vm --query identity.principalId -o tsv)
SCOPE=$(az storage account show -g $RG -n <account> --query id -o tsv)
az role assignment create --assignee $PRINCIPAL --role "Storage Blob Data Contributor" --scope $SCOPE
```

VM chưa có identity thì bật trước: `az vm identity assign -g $RG -n wyckoff-vm` (VM Key Vault đã dùng identity này thì bỏ qua).

Tự xóa bản cũ sau 14 ngày (script không xóa gì): lưu đoạn dưới thành `policy.json` rồi áp dụng.

```json
{"rules": [{"name": "xoa-sau-14-ngay", "enabled": true, "type": "Lifecycle",
  "definition": {"filters": {"blobTypes": ["blockBlob"], "prefixMatch": ["pgbackups/wyckoff-"]},
                 "actions": {"baseBlob": {"delete": {"daysAfterModificationGreaterThan": 14}}}}}]}
```

```bash
az storage account management-policy create --account-name <account> -g $RG --policy @policy.json
```

Nâng thời gian giữ sao lưu của Azure lên 14 ngày:

```bash
az postgres flexible-server show -g $RG -n <tên-server> --query backup
az postgres flexible-server update -g $RG -n <tên-server> --backup-retention 14
```

## Cài timer trên VM

Thêm hai dòng không bí mật vào `/opt/wyckoff-agent/.env`:

```
WYCKOFF_BACKUP_ACCOUNT=<account>
WYCKOFF_BACKUP_CONTAINER=pgbackups
```

```bash
cd /opt/wyckoff-agent
sudo python3 scripts/backup_db.py --dry-run     # thử dump, không tải lên
sudo python3 scripts/backup_db.py               # sao lưu thật một lần
sudo python3 scripts/backup_db.py --list        # thấy bản vừa tải lên
sudo cp deploy/wyckoff-backup.service deploy/wyckoff-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wyckoff-backup.timer
systemctl list-timers 'wyckoff-backup*'
```

## Diễn tập khôi phục

Làm một lần trước khi mở beta và lặp lại mỗi quý. Lệnh dưới tải bản mới nhất, khôi phục vào một Postgres tạm trong Docker (xóa sau khi xong), rồi in thời gian và số bảng, số dòng; không đụng database thật.

```bash
sudo python3 scripts/backup_db.py --restore-test latest
```

Ghi kết quả vào biên bản dưới đây. Khôi phục thật (mất database): tạo Postgres mới, `pg_restore --no-owner -d <db> file.dump`, đổi `WYCKOFF_DATABASE_URL` trong Key Vault, chạy lại `scripts/keyvault_secrets.py` và `docker compose up -d` (xem [runbook](runbook.md)). Token DNSE cần đúng `WYCKOFF_DATA_KEY` cũ mới giải mã được ([database.md](database.md#đổi-khóa-dữ-liệu)), nên khóa này phải được sao lưu riêng ở Key Vault.

## Biên bản diễn tập

| Ngày | Bản sao lưu | Kích thước | Thời gian khôi phục | Bảng / dòng | Người làm | Ghi chú |
|---|---|---|---|---|---|---|
| _chưa diễn tập_ | | | | | | |
