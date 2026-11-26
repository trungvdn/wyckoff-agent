"""Dọn lệnh khớp cả ngày của Bước giá (#89, docs/paper-trading.md#lệnh-khớp-cả-ngày).

Chỉ giữ `KEEP_SESSIONS` phiên gần nhất trong `realtime_ticks` và `realtime_tick_coverage`. Dữ liệu thị trường, không gắn
người dùng. Chạy lặp an toàn; lịch đề xuất: sau phiên (ví dụ 16:00) mỗi ngày làm việc.

    python scripts/purge_ticks.py --dry-run   # chỉ in số phiên, số lệnh khớp sẽ xóa
    python scripts/purge_ticks.py [--keep 20]
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402


def run(*, dry_run: bool, keep: int) -> int:
    from wyckoff.ticks import TickStore
    from wyckoff.web.store import Settings, database

    store = TickStore(database(Settings(no_llm=True)))
    days, n = store.purge(keep, dry_run=dry_run)
    if not days:
        print(f"Không có phiên nào cũ hơn {keep} phiên gần nhất.")
    elif dry_run:
        print(f"Sẽ xóa {len(days)} phiên ({days[-1]} tới {days[0]}), {n:,} lệnh khớp (thử, không xóa).".replace(",", "."))
    else:
        print(f"Đã xóa {len(days)} phiên ({days[-1]} tới {days[0]}), {n:,} lệnh khớp.".replace(",", "."))
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    from wyckoff.ticks import KEEP_SESSIONS
    p = argparse.ArgumentParser(description="Dọn lệnh khớp cả ngày của Bước giá (#89)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in số phiên, số lệnh khớp sẽ xóa")
    p.add_argument("--keep", type=int, default=KEEP_SESSIONS, help=f"số phiên giữ lại (mặc định {KEEP_SESSIONS})")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    return run(dry_run=args.dry_run, keep=max(1, args.keep))


if __name__ == "__main__":
    sys.exit(main())
