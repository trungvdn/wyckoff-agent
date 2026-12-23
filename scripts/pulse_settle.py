"""Chấm phiếu Dự Đoán Phiên Mai sau phiên (#103, docs/games.md#dự-đoán-phiên-mai).

Chấm mọi phiên có phiếu chưa chấm, đã qua `results_at` (15:15) và `cache/` đã có nến VN-Index của phiên đó: ghi kết quả,
Hạt Mầm hái được vào `game_seeds` và chuông thông báo. Chạy lặp an toàn (không cộng thưởng hai lần). Server cũng tự
chấm khi có người mở trang; lịch trên VM: deploy/wyckoff-pulse.timer (17:05, sau đồng bộ cache).

    python scripts/pulse_settle.py --dry-run   # chỉ in phiên sẽ chấm và ô trúng, không ghi
    python scripts/pulse_settle.py
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402


def _zones(win: list[int] | None) -> str:
    from wyckoff.pulse_garden import BEDS
    return "chưa đủ khối lượng" if win is None else ", ".join(b["labels"][z] for b, z in zip(BEDS, win))


def run(*, dry_run: bool) -> int:
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.pulse import MarketReader, PulseStore, day_stats, load_config
    from wyckoff.web.store import Settings, database

    settings = Settings(no_llm=True)
    cfg = load_config()
    store = PulseStore(database(settings), lambda: cfg, MarketReader(settings.cache_dir), lambda: datetime.now(TZ),
                       holidays=load_holidays())
    days = store.due_days()
    if not days:
        print("Không có phiên nào cần chấm.")
        return 0
    for day in days:
        label = day.strftime("%d/%m/%Y")
        if dry_run:
            stats = day_stats(store.market, cfg, day)
            print(f"{label}: " + ("chưa có nến trong cache/, bỏ qua" if stats is None else f"bướm đậu {_zones(stats['win'])} (thử, không ghi)"))
            continue
        res = store.settle(day)
        print(f"{label}: " + ("chưa có nến trong cache/, chấm lần sau" if res is None
                              else f"đã chấm {res['settled']} phiếu, bướm đậu {_zones(res['win'])}"))
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Chấm phiếu Dự Đoán Phiên Mai (#103)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in phiên sẽ chấm và ô trúng, không ghi")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    return run(dry_run=args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
