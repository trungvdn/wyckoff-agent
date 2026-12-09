"""Viết Tóm tắt vĩ mô trên máy này rồi đẩy lên VM (docs/macro.md#tóm-tắt-viết-trên-máy-phát-triển).

VM Azure ở vùng Gemini từ chối, máy ở Việt Nam gọi được và rẻ (dưới 0,1 USD/tháng). Mỗi ngày giao dịch lúc 17:00,
sau khi VM chạy `sync_macro.py` lúc 16:40: lấy payload số liệu từ VM qua ssh, gọi Gemini, kiểm tra từng con số, đẩy
bản đạt lên. VM kiểm tra lại bằng số liệu của chính nó nên bản sai bị từ chối. Máy tắt hay Gemini lỗi thì trang vẫn
hiện bản theo mẫu VM đã viết.

    python scripts/push_macro_summary.py --host azureuser@<ip-VM>              # viết và đẩy
    python scripts/push_macro_summary.py --host azureuser@<ip-VM> --dry-run    # viết và in, không đẩy lên VM

`--host` mặc định lấy từ biến WYCKOFF_VM_HOST. Khóa Gemini lấy từ WYCKOFF_GEMINI_API_KEY (.env máy này), model từ
WYCKOFF_GEMINI_MODEL. Thoát mã 1 nếu có vùng không viết được hoặc bị VM từ chối, mã 2 nếu không nối được VM.
"""
from __future__ import annotations

import argparse
import os
import shlex
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import macro_remote as mr  # noqa: E402
from wyckoff.agent.llm import GEMINI_DEFAULT_MODEL, GeminiClient, LLMError  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
COMPOSE = "docker compose -f docker-compose.azure.yml"
SSH_TIMEOUT = 300


def env_value(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name].strip()
    env = ROOT / ".env"
    if env.is_file():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, _, value = line.strip().partition("=")
            if key.strip() == name:
                return value.strip().strip("'\"")
    return ""


def ssh_remote(host: str, remote_dir: str) -> mr.Remote:
    """Chạy `macro_summary_remote.py <args>` trong container api trên VM; trả stdout, lỗi thì ném RuntimeError."""
    def run(args: str, stdin: str | None) -> str:
        command = f"cd {shlex.quote(remote_dir)} && {COMPOSE} exec -T api python scripts/macro_summary_remote.py {args}"
        proc = subprocess.run(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=20", host, command], input=stdin,
                              capture_output=True, text=True, encoding="utf-8", timeout=SSH_TIMEOUT)
        if proc.returncode not in (0, 1) or not proc.stdout.strip():     # 1: có vùng bị từ chối, JSON vẫn đầy đủ
            raise RuntimeError(f"ssh {host} thoát mã {proc.returncode}: {(proc.stderr or proc.stdout).strip()[:300]}")
        return proc.stdout
    return run


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--host", default=os.environ.get("WYCKOFF_VM_HOST", ""), help="user@server (mặc định WYCKOFF_VM_HOST)")
    ap.add_argument("--remote-dir", default="/opt/wyckoff-agent")
    ap.add_argument("--day", help="YYYY-MM-DD (mặc định hôm nay, giờ Việt Nam)")
    ap.add_argument("--dry-run", action="store_true", help="viết và in, không đẩy lên VM")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if not args.host:
        print("Thiếu --host (hoặc biến WYCKOFF_VM_HOST)", file=sys.stderr)
        return 2
    key = env_value("WYCKOFF_GEMINI_API_KEY")
    if not key:
        print("Thiếu WYCKOFF_GEMINI_API_KEY trong .env", file=sys.stderr)
        return 2
    try:
        client = GeminiClient(model=env_value("WYCKOFF_GEMINI_MODEL") or GEMINI_DEFAULT_MODEL, api_key=key)
    except LLMError as exc:
        print(exc, file=sys.stderr)
        return 2
    day = args.day or datetime.now(TZ).date().isoformat()
    stamp = datetime.now(TZ).strftime("%d/%m/%Y %H:%M")
    print(f"=== {stamp} tóm tắt vĩ mô {day} ({client.model}){' --dry-run' if args.dry_run else ''}")
    try:
        failed = mr.push_summaries(ssh_remote(args.host, args.remote_dir), client, day, dry_run=args.dry_run)
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as exc:
        print(f"Không nối được VM: {exc}", file=sys.stderr)
        return 2
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
