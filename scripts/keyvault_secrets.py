"""Lấy khóa bí mật từ Azure Key Vault ra file trong /run cho docker compose (roadmap #21, bước 2).

Chạy trên VM Azure bằng python3 của hệ điều hành, chỉ dùng thư viện chuẩn (không cần cài gói). Đăng nhập Key Vault
bằng Managed Identity của VM: xin token ở IMDS (169.254.169.254), nên trên máy không lưu mật khẩu nào để đọc vault.

    sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py --dry-run   # chỉ báo khóa nào có
    sudo WYCKOFF_KEYVAULT=<tên-vault> python3 scripts/keyvault_secrets.py             # ghi /run/wyckoff/secrets

Mỗi khóa một file, quyền 0400, chủ là user chạy container đọc file đó (api: 1000, cloudflared: 65532).
/run là tmpfs: tắt máy thì file mất, systemd chạy lại script lúc khởi động (deploy/wyckoff-secrets.service).
Không in giá trị khóa, kể cả khi lỗi. Hướng dẫn: docs/deploy.md, mục Khóa trong Key Vault.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

API_UID, CLOUDFLARED_UID = 1000, 65532   # USER app trong Dockerfile; user mặc định của image cloudflared
DEFAULT_OUT = "/run/wyckoff/secrets"
IMDS_URL = ("http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource="
            + urllib.parse.quote("https://vault.azure.net", safe=""))
KV_API_VERSION = "7.4"


@dataclass(frozen=True)
class Secret:
    env: str          # tên biến, cũng là tên file và target trong docker-compose.azure.yml
    uid: int
    required: bool

    @property
    def vault_name(self) -> str:
        """Key Vault chỉ cho chữ, số và gạch ngang: ANTHROPIC_API_KEY -> anthropic-api-key."""
        return self.env.lower().replace("_", "-")


SECRETS = (
    Secret("WYCKOFF_DATABASE_URL", API_UID, True),
    Secret("WYCKOFF_AUTH_PASSWORD_HASH", API_UID, True),
    Secret("TUNNEL_TOKEN", CLOUDFLARED_UID, True),
    Secret("ANTHROPIC_API_KEY", API_UID, False),
    # Tóm tắt kỳ này của trang Vĩ mô (#83, docs/macro.md#tóm-tắt-kỳ-này): thiếu thì dùng Claude như trước
    Secret("WYCKOFF_GEMINI_API_KEY", API_UID, False),
    # Application Insights (docs/monitoring.md). Thiếu thì không bật giám sát
    Secret("APPLICATIONINSIGHTS_CONNECTION_STRING", API_UID, False),
    Secret("WYCKOFF_SMTP_PASSWORD", API_UID, False),
    # Đăng nhập bằng Google (#34, docs/accounts.md#đăng-nhập-bằng-google). Thiếu thì ẩn nút Google; client ID không bí mật, để ở .env
    Secret("WYCKOFF_GOOGLE_CLIENT_SECRET", API_UID, False),
    # Đăng nhập bằng Facebook (docs/accounts.md#đăng-nhập-bằng-facebook). Thiếu thì ẩn nút; App ID không bí mật, để ở .env
    Secret("WYCKOFF_FACEBOOK_APP_SECRET", API_UID, False),
    # Bot cảnh báo dùng chung (docs/alerts.md#trên-vm-azure). Thiếu thì app chạy như chưa cấu hình Telegram
    Secret("TELEGRAM_BOT_TOKEN", API_UID, False),
    # Báo admin khi có người dùng mới (docs/accounts.md#báo-admin-khi-có-người-dùng-mới): URL chứa token bot. Thiếu thì không gửi
    Secret("WYCKOFF_SIGNUP_WEBHOOK_URL", API_UID, False),
    # Mã hóa token của người dùng (wyckoff/sealed.py, #21 bước 3). Khóa cũ chỉ đặt khi đang đổi khóa
    Secret("WYCKOFF_DATA_KEY", API_UID, False),
    Secret("WYCKOFF_DATA_KEY_OLD", API_UID, False),
    # Thu tiền thật qua PayOS (docs/subscription.md#payos). Thiếu thì cổng payos không khởi động, sandbox không cần
    Secret("WYCKOFF_PAYOS_API_KEY", API_UID, False),
    Secret("WYCKOFF_PAYOS_CHECKSUM_KEY", API_UID, False),
    # Nến realtime (#70, docs/broker-dnse.md#bật-trên-azure): khóa market data production của chủ hệ thống. Thiếu khóa
    # thì /api/realtime trả enabled=false; có khóa mà chưa đặt WYCKOFF_REALTIME=1 thì cũng không kết nối tới DNSE
    Secret("WYCKOFF_DNSE_MD_API_KEY", API_UID, False),
    Secret("WYCKOFF_DNSE_MD_API_SECRET", API_UID, False),
    # Số liệu vĩ mô thế giới (#83, docs/macro.md#đồng-bộ). Thiếu thì scripts/sync_macro.py báo lỗi nguồn fred, nguồn khác vẫn chạy
    Secret("WYCKOFF_FRED_API_KEY", API_UID, False),
    # Video bài học trên Cloudflare R2 (docs/course.md#video-trên-r2): token chỉ đọc của bucket video. Thiếu thì trả mp4
    # từ đĩa VM như cũ; account ID, bucket không bí mật, để ở .env
    Secret("WYCKOFF_R2_ACCESS_KEY_ID", API_UID, False),
    Secret("WYCKOFF_R2_SECRET_ACCESS_KEY", API_UID, False),
)

# fetch(url, headers) -> (mã HTTP, thân). Thay bằng bản giả trong test.
Fetch = Callable[[str, dict[str, str]], tuple[int, bytes]]


class SecretsError(RuntimeError):
    """Lỗi khi lấy khóa. Nội dung không bao giờ chứa token hay giá trị khóa."""


def http_fetch(url: str, headers: dict[str, str]) -> tuple[int, bytes]:
    # Bỏ proxy: IMDS chỉ trả lời kết nối trực tiếp từ VM
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(urllib.request.Request(url, headers=headers), timeout=10) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, b""
    except (urllib.error.URLError, TimeoutError) as exc:
        raise SecretsError(f"Không kết nối được {urllib.parse.urlsplit(url).hostname} ({type(exc).__name__}).") from None


def identity_token(fetch: Fetch) -> str:
    status, body = fetch(IMDS_URL, {"Metadata": "true"})
    if status != 200:
        raise SecretsError(f"IMDS trả {status}: VM chưa bật Managed Identity (az vm identity assign)?")
    try:
        return json.loads(body)["access_token"]
    except (ValueError, KeyError):
        raise SecretsError("IMDS trả dữ liệu không đọc được.") from None


def read_vault(vault: str, token: str, fetch: Fetch) -> dict[str, str | None]:
    """Giá trị từng khóa; None khi vault chưa có khóa đó."""
    out: dict[str, str | None] = {}
    for s in SECRETS:
        url = f"https://{vault}.vault.azure.net/secrets/{s.vault_name}?api-version={KV_API_VERSION}"
        status, body = fetch(url, {"Authorization": f"Bearer {token}"})
        if status == 404:
            out[s.env] = None
            continue
        if status in (401, 403):
            raise SecretsError(f"Key Vault từ chối ({status}) khi đọc {s.vault_name}: "
                               "VM cần vai trò Key Vault Secrets User trên vault, và IP của VM phải được phép nếu vault chặn mạng.")
        if status != 200:
            raise SecretsError(f"Key Vault trả {status} khi đọc {s.vault_name}.")
        try:
            value = str(json.loads(body)["value"]).strip()
        except (ValueError, KeyError):
            raise SecretsError(f"Key Vault trả dữ liệu không đọc được cho {s.vault_name}.") from None
        out[s.env] = value or None
    return out


def missing_required(values: dict[str, str | None]) -> list[str]:
    return [s.vault_name for s in SECRETS if s.required and not values.get(s.env)]


def write_files(values: dict[str, str | None], out_dir: Path) -> None:
    """Ghi mỗi khóa một file 0400. Khóa không bắt buộc mà vault chưa có thì ghi file rỗng (compose cần file tồn tại)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(out_dir, 0o700)
    as_root = hasattr(os, "geteuid") and os.geteuid() == 0
    for s in SECRETS:
        target = out_dir / s.env
        tmp = out_dir / f".{s.env}.tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(values.get(s.env) or "")
        if as_root:
            os.chown(tmp, s.uid, s.uid)
        os.chmod(tmp, 0o400)
        os.replace(tmp, target)


def report(values: dict[str, str | None]) -> list[str]:
    """Từng dòng trạng thái: chỉ tên khóa, có hay chưa, không có giá trị."""
    lines = []
    for s in SECRETS:
        state = "có" if values.get(s.env) else ("THIẾU (bắt buộc)" if s.required else "chưa có, ghi file rỗng")
        lines.append(f"  {s.env:<28} {s.vault_name:<28} {state}")
    return lines


def run(vault: str, out_dir: Path, *, dry_run: bool, fetch: Fetch = http_fetch) -> int:
    values = read_vault(vault, identity_token(fetch), fetch)
    print(f"Key Vault {vault}:")
    print("\n".join(report(values)))
    missing = missing_required(values)
    if missing:
        print(f"Không ghi file: vault thiếu {', '.join(missing)}.", file=sys.stderr)
        return 2
    if dry_run:
        print("--dry-run: không ghi file.")
        return 0
    if not str(out_dir).startswith("/run/"):
        print(f"Lưu ý: {out_dir} không nằm trong /run, khóa sẽ nằm trên đĩa.", file=sys.stderr)
    write_files(values, out_dir)
    print(f"Đã ghi {len(SECRETS)} file vào {out_dir}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Lấy khóa từ Azure Key Vault ra /run cho docker compose (#21)")
    p.add_argument("--vault", default=os.environ.get("WYCKOFF_KEYVAULT", ""), help="tên Key Vault (hoặc WYCKOFF_KEYVAULT)")
    p.add_argument("--out", default=DEFAULT_OUT, help=f"thư mục ghi file (mặc định {DEFAULT_OUT})")
    p.add_argument("--dry-run", action="store_true", help="chỉ báo khóa nào có trong vault, không ghi file")
    args = p.parse_args(argv)
    if not args.vault:
        print("Thiếu tên vault: --vault <tên> hoặc WYCKOFF_KEYVAULT.", file=sys.stderr)
        return 2
    try:
        return run(args.vault, Path(args.out), dry_run=args.dry_run)
    except SecretsError as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
