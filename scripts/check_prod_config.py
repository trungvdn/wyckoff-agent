"""Kiểm tra cấu hình bảo mật của VM Azure đang chạy beta (roadmap ra mắt, mục 1.2). Chỉ đọc, không đổi gì.

Chạy trên VM, trong /opt/wyckoff-agent, bằng python3 của hệ điều hành (chỉ dùng thư viện chuẩn):

    sudo python3 scripts/check_prod_config.py            # đủ các kiểm tra
    sudo python3 scripts/check_prod_config.py --no-db    # bỏ kiểm tra hai lớp của admin (không gọi docker)

Kiểm tra: `.env` quyền 600 và không còn khóa bí mật chữ rõ; file khóa Key Vault ở /run/wyckoff/secrets quyền 0400;
`WYCKOFF_MFA_ENFORCE` không bị tắt; thanh toán thật tắt; admin đã bật xác thực hai lớp. Không in giá trị khóa.
Thoát 0 khi mọi mục đạt, 1 khi có mục không đạt, để chạy lại sau mỗi lần deploy.
"""
from __future__ import annotations

import argparse
import os
import stat
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SECRETS_DIR = Path("/run/wyckoff/secrets")
# Khóa phải nằm trong Key Vault, không được có giá trị trong .env (khớp scripts/keyvault_secrets.py::SECRETS)
VAULT_KEYS = (
    "WYCKOFF_DATABASE_URL", "WYCKOFF_AUTH_PASSWORD_HASH", "TUNNEL_TOKEN", "ANTHROPIC_API_KEY", "WYCKOFF_GEMINI_API_KEY",
    "WYCKOFF_SMTP_PASSWORD", "WYCKOFF_GOOGLE_CLIENT_SECRET", "WYCKOFF_FACEBOOK_APP_SECRET", "TELEGRAM_BOT_TOKEN", "WYCKOFF_DATA_KEY",
    "WYCKOFF_FEEDBACK_WEBHOOK_URL",
    "WYCKOFF_DATA_KEY_OLD", "WYCKOFF_PAYOS_API_KEY", "WYCKOFF_PAYOS_CHECKSUM_KEY", "WYCKOFF_DNSE_MD_API_KEY",
    "WYCKOFF_DNSE_MD_API_SECRET", "WYCKOFF_FRED_API_KEY", "APPLICATIONINSIGHTS_CONNECTION_STRING",
)
REQUIRED_FILES = ("WYCKOFF_DATABASE_URL", "WYCKOFF_AUTH_PASSWORD_HASH", "TUNNEL_TOKEN")
ADMIN_QUERY = (
    "from wyckoff.web.store import Settings; from wyckoff.db import open_database; "
    "db = open_database(Settings().database_url); "
    "c = db.connect().__enter__(); "
    "rows = c.execute(\"SELECT login, mfa_enabled_at FROM accounts WHERE role = 'admin'\").fetchall(); "
    "print(';'.join(f'{r[0]}={\"on\" if r[1] else \"off\"}' for r in rows) or 'none')"
)


def parse_env(text: str) -> dict[str, str]:
    """KEY=value từng dòng của .env; bỏ dòng trống, chú thích, và dấu nháy ngoài giá trị."""
    values: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip("\"'")
    return values


def check_env(env: dict[str, str], env_mode: int | None) -> list[tuple[str, bool, str]]:
    """Các kiểm tra chỉ dựa trên nội dung và quyền của .env."""
    out: list[tuple[str, bool, str]] = []
    out.append((".env quyền 600", env_mode == 0o600, f"hiện {oct(env_mode) if env_mode is not None else 'không có file'}"))
    leaked = [k for k in VAULT_KEYS if env.get(k)]
    out.append(("không còn khóa bí mật chữ rõ trong .env", not leaked, ", ".join(leaked) or "sạch"))
    enforce = env.get("WYCKOFF_MFA_ENFORCE", "")
    out.append(("WYCKOFF_MFA_ENFORCE không bị tắt", enforce.strip() != "0", f"hiện {enforce or '(mặc định bật)'}"))
    live = env.get("WYCKOFF_PAYMENTS_LIVE", "").strip()
    gateway = env.get("WYCKOFF_PAYMENT_GATEWAY", "sandbox").strip().lower() or "sandbox"
    out.append(("thanh toán thật tắt (beta miễn phí)", live != "1" and gateway == "sandbox",
                f"gateway={gateway}, live={live or '0'}"))
    return out


def check_secret_files(directory: Path) -> list[tuple[str, bool, str]]:
    out: list[tuple[str, bool, str]] = []
    for name in REQUIRED_FILES:
        path = directory / name
        if not path.is_file():
            out.append((f"khóa {name} ở {directory}", False, "thiếu file"))
            continue
        mode = stat.S_IMODE(path.stat().st_mode)
        out.append((f"khóa {name} quyền 0400", mode == 0o400, f"hiện {oct(mode)}"))
    return out


def check_admin_mfa() -> tuple[str, bool, str]:
    """Hỏi database qua container api (có đủ kết nối, khóa). Lỗi docker thì báo không đạt, không đoán."""
    cmd = ["docker", "compose", "-f", "docker-compose.azure.yml", "exec", "-T", "api", "python", "-c", ADMIN_QUERY]
    try:
        res = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return "admin đã bật hai lớp", False, f"không chạy được docker: {exc.__class__.__name__}"
    if res.returncode != 0:
        return "admin đã bật hai lớp", False, "container api không trả lời (xem docker compose logs api)"
    state = res.stdout.strip()
    admins = [p for p in state.split(";") if p and p != "none"]
    ok = bool(admins) and all(p.endswith("=on") for p in admins)
    return "admin đã bật hai lớp", ok, state or "không có tài khoản admin"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Kiểm tra cấu hình bảo mật của VM beta (chỉ đọc)")
    p.add_argument("--env-file", default=str(ROOT / ".env"), help="đường dẫn .env cần kiểm")
    p.add_argument("--secrets-dir", default=str(SECRETS_DIR), help="thư mục file khóa Key Vault")
    p.add_argument("--no-db", action="store_true", help="bỏ kiểm tra hai lớp của admin (không gọi docker)")
    args = p.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")

    env_path = Path(args.env_file)
    env = parse_env(env_path.read_text(encoding="utf-8")) if env_path.is_file() else {}
    env_mode = stat.S_IMODE(env_path.stat().st_mode) if env_path.is_file() else None
    results = check_env(env, env_mode) + check_secret_files(Path(args.secrets_dir))
    if not args.no_db:
        results.append(check_admin_mfa())
    failed = 0
    for name, ok, detail in results:
        print(f"[{'ĐẠT' if ok else 'LỖI'}] {name}: {detail}")
        failed += 0 if ok else 1
    print(f"{len(results) - failed}/{len(results)} mục đạt.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
