"""Đọc khóa bí mật từ file do docker compose mount vào /run/secrets (roadmap #21, bước 2).

Trên Azure, `scripts/keyvault_secrets.py` lấy khóa từ Key Vault ra /run/wyckoff/secrets (tmpfs) và
`docker-compose.azure.yml` mount từng file vào container. Nhờ vậy khóa không nằm trong biến môi trường của
cấu hình container (`docker inspect`, /var/lib/docker trên đĩa) mà chỉ nằm trong bộ nhớ của tiến trình.

Thứ tự: biến môi trường có giá trị > file trong thư mục khóa > .env. Không có thư mục (máy phát triển, VPS dùng .env)
thì không làm gì. Chỉ đọc các tên trong `NAMES`, không nạp file lạ.
"""
from __future__ import annotations

import os
from collections.abc import MutableMapping
from pathlib import Path

DEFAULT_DIR = "/run/secrets"
NAMES = ("WYCKOFF_DATABASE_URL", "WYCKOFF_AUTH_PASSWORD_HASH", "ANTHROPIC_API_KEY", "WYCKOFF_SMTP_PASSWORD",
         "WYCKOFF_GOOGLE_CLIENT_SECRET", "WYCKOFF_FACEBOOK_APP_SECRET",
         "TELEGRAM_BOT_TOKEN", "WYCKOFF_FEEDBACK_WEBHOOK_URL", "WYCKOFF_DATA_KEY", "WYCKOFF_DATA_KEY_OLD",
         "WYCKOFF_PAYOS_API_KEY", "WYCKOFF_PAYOS_CHECKSUM_KEY", "WYCKOFF_PAYOS_CLIENT_ID",
         "WYCKOFF_DNSE_MD_API_KEY", "WYCKOFF_DNSE_MD_API_SECRET", "WYCKOFF_FRED_API_KEY",
         "WYCKOFF_GEMINI_API_KEY", "APPLICATIONINSIGHTS_CONNECTION_STRING",
         "WYCKOFF_R2_ACCESS_KEY_ID", "WYCKOFF_R2_SECRET_ACCESS_KEY")


def secrets_dir() -> Path:
    return Path(os.environ.get("WYCKOFF_SECRETS_DIR") or DEFAULT_DIR)


def read_secret(name: str, directory: Path | None = None) -> str | None:
    """Giá trị trong file `<thư mục>/<name>`; None khi không có file, file rỗng hoặc tên không nằm trong NAMES."""
    if name not in NAMES:
        return None
    path = (directory or secrets_dir()) / name
    try:
        value = path.read_text(encoding="utf-8").strip()
    except (FileNotFoundError, NotADirectoryError, PermissionError, IsADirectoryError):
        return None
    return value or None


def load_secret_files(directory: Path | None = None, environ: MutableMapping[str, str] | None = None) -> list[str]:
    """Đặt biến môi trường còn trống từ file khóa. Trả về tên các biến đã nạp (không trả giá trị)."""
    env = os.environ if environ is None else environ
    loaded = []
    for name in NAMES:
        if env.get(name):
            continue
        value = read_secret(name, directory)
        if value:
            env[name] = value
            loaded.append(name)
    return loaded
