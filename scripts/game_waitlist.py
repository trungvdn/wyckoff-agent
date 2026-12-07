"""Danh sách chờ trò chơi sắp ra mắt của Sảnh Gieo Hạt (#103, docs/games.md#nhắc-tôi).

Người chơi bấm Nhắc tôi ở thẻ úp Sắp ra mắt (`game_waitlist`). Khi một trò ra mắt, lệnh `launch` ghi một tin chuông cho
mỗi người đang chờ (một lần) kèm link vào trò. Không gửi email hay Telegram, không in danh tính.

    python scripts/game_waitlist.py list                                   # số người chờ theo trò
    python scripts/game_waitlist.py launch composite-man --href /tro-choi/tham-tu-composite-man --dry-run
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


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    from wyckoff.arcade import SOON_GAMES
    p = argparse.ArgumentParser(description="Danh sách chờ trò chơi sắp ra mắt (#103)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="số người đang chờ theo trò")
    lp = sub.add_parser("launch", help="báo trò đã ra mắt cho người đang chờ")
    lp.add_argument("game", choices=sorted(SOON_GAMES))
    lp.add_argument("--href", required=True, help="đường dẫn trò chơi, ví dụ /tro-choi/...")
    lp.add_argument("--dry-run", action="store_true", help="chỉ in số người sẽ được nhắc")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")

    from wyckoff.arcade import ArcadeStore
    from wyckoff.paper.calendar import TZ
    from wyckoff.web.store import Settings, database

    store = ArcadeStore(database(Settings(no_llm=True)), lambda: datetime.now(TZ))
    if args.cmd == "list":
        counts = store.waitlist_counts()
        for game, name in SOON_GAMES.items():
            print(f"{game:20} {name}: {counts.get(game, 0)} người chờ")
        return 0
    n = store.notify_launch(args.game, args.href, dry_run=args.dry_run)
    verb = "Sẽ nhắc" if args.dry_run else "Đã nhắc"
    print(f"{verb} {n} người: {SOON_GAMES[args.game]} -> {args.href}{' (thử, không ghi)' if args.dry_run else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
