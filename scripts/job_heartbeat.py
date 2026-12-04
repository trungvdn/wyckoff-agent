"""Báo kết quả một job systemd lên Application Insights (docs/monitoring.md#job-chạy-đúng-giờ).

Chạy trên VM bằng `/usr/bin/python3` (chỉ thư viện chuẩn), sau mỗi lần một unit `wyckoff-*.service` dừng: drop-in
`deploy/wyckoff-heartbeat.conf` đặt `ExecStopPost=` cho mọi unit có tiền tố `wyckoff-`. systemd truyền kết quả qua
biến môi trường `SERVICE_RESULT`, `EXIT_CODE`, `EXIT_STATUS`.

Gửi sự kiện `job_run`: tên job (`scan` từ `wyckoff-scan.service`), kết quả, mã thoát, thời gian chạy, tuổi file giá mới
nhất trong thư mục giá của VM (`data/cache`, mount vào container api; giá do máy cá nhân đẩy lên, không có job trên VM). Không có connection string (file khóa rỗng)
thì không làm gì. Luôn thoát 0: giám sát không được làm unit báo lỗi.

    python3 scripts/job_heartbeat.py wyckoff-scan.service            # systemd gọi
    python3 scripts/job_heartbeat.py wyckoff-scan.service --dry-run  # in sự kiện, không gửi
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.telemetry import CONNECTION_ENV, send_direct  # noqa: E402

SECRETS_DIR = "/run/wyckoff/secrets"   # scripts/keyvault_secrets.py ghi ở đây


def job_name(unit: str) -> str:
    """`wyckoff-contest-rank.service` -> `contest-rank`."""
    name = unit.removesuffix(".service")
    return name.removeprefix("wyckoff-")


def connection_string(environ: dict[str, str], secrets_dir: Path) -> str:
    value = (environ.get(CONNECTION_ENV) or "").strip()
    if value:
        return value
    try:
        return (secrets_dir / CONNECTION_ENV).read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def cache_dir(root: Path, environ: dict[str, str]) -> Path:
    """Thư mục giá trên VM, như `docker-compose.azure.yml`: `WYCKOFF_CACHE_HOST_DIR` (môi trường hoặc `.env`), mặc định
    `data/cache` trong repo."""
    value = (environ.get("WYCKOFF_CACHE_HOST_DIR") or "").strip()
    if not value:
        try:
            for line in (root / ".env").read_text(encoding="utf-8").splitlines():
                if line.startswith("WYCKOFF_CACHE_HOST_DIR="):
                    value = line.split("=", 1)[1].strip().strip("'\"")
        except OSError:
            pass
    path = Path(value or "data/cache")
    return path if path.is_absolute() else root / path


def price_age_hours(cache_dir: Path, now: float) -> float | None:
    """Tuổi (giờ) của file giá sửa gần nhất trong cache/, như `/api/status` (wyckoff/web/status.py)."""
    try:
        times = [p.stat().st_mtime for p in cache_dir.glob("*.csv")]
    except OSError:
        return None
    return round((now - max(times)) / 3600, 1) if times else None


def duration_seconds(unit: str) -> float | None:
    """Thời gian chạy của lần vừa xong, từ mốc monotonic systemd ghi cho ExecStart chính."""
    try:
        out = subprocess.run(["systemctl", "show", unit, "-p", "ExecMainStartTimestampMonotonic",
                              "-p", "ExecMainExitTimestampMonotonic"], capture_output=True, text=True, timeout=10,
                             check=True).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    vals = dict(line.split("=", 1) for line in out.splitlines() if "=" in line)
    try:
        start = int(vals["ExecMainStartTimestampMonotonic"])
        end = int(vals["ExecMainExitTimestampMonotonic"])
    except (KeyError, ValueError):
        return None
    return round((end - start) / 1e6, 1) if start and end >= start else None


def event_props(unit: str, environ: dict[str, str], cache_dir: Path, now: float,
                duration: float | None) -> dict[str, str | float]:
    result = environ.get("SERVICE_RESULT") or "unknown"   # success, exit-code, timeout, signal, core-dump...
    props: dict[str, str | float] = {"job": job_name(unit), "unit": unit, "result": result,
                                     "exit_code": environ.get("EXIT_CODE") or "", "exit_status": environ.get("EXIT_STATUS") or ""}
    if duration is not None:
        props["duration_s"] = duration
    age = price_age_hours(cache_dir, now)
    if age is not None:
        props["price_age_h"] = age
    return props


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("unit", help="tên unit, systemd truyền bằng %%n")
    ap.add_argument("--dry-run", action="store_true", help="in sự kiện, không gửi")
    ap.add_argument("--cache-dir", help="thư mục giá; mặc định như docker-compose.azure.yml (data/cache)")
    args = ap.parse_args(argv)
    env = dict(os.environ)
    cache = Path(args.cache_dir) if args.cache_dir else cache_dir(ROOT, env)
    props = event_props(args.unit, env, cache, time.time(), duration_seconds(args.unit))
    if args.dry_run:
        print(json.dumps({"name": "job_run", "properties": props}, ensure_ascii=False))
        return 0
    conn = connection_string(env, Path(env.get("WYCKOFF_SECRETS_DIR") or SECRETS_DIR))
    if conn and not send_direct(conn, "job_run", props):
        print(f"Không gửi được job_run của {args.unit} lên Application Insights", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
