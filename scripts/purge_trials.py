"""Dọn phiên chơi thử không ai nhận (#88, docs/trial.md#dọn-dẹp).

Phiên chơi thử hết hạn lúc 23:59 ngày bắt đầu nhưng dữ liệu được giữ `PURGE_DAYS` ngày để người đăng ký kịp bấm link
xác minh email. Quá hạn đó mà chưa tài khoản nào nhận thì xóa dữ liệu Đầu tư giả lập (lệnh, khớp, sổ cái, quy tắc, sự
kiện, thông báo) và dòng phiên. Cũng xóa thông báo trong ứng dụng quá `KEEP_DAYS` ngày của mọi người dùng
(docs/notifications.md#dọn-dẹp). Chạy lặp an toàn. Lịch: 03:30 mỗi ngày (deploy/wyckoff-trial-purge.timer trên VM).

    python scripts/purge_trials.py --dry-run   # chỉ in số phiên sẽ xóa
    python scripts/purge_trials.py
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

logger = logging.getLogger("purge_trials")


def run(*, dry_run: bool, days: int) -> int:
    from wyckoff.notifications import NotificationStore
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore
    from wyckoff.trial import TrialStore
    from wyckoff.web.store import Settings, database

    db = database(Settings(no_llm=True))
    now = datetime.now(TZ)
    old = NotificationStore(db).prune(now, dry_run=dry_run)
    print(f"{'Sẽ xóa' if dry_run else 'Đã xóa'} {old} thông báo quá hạn giữ.")
    trials = TrialStore(db, lambda: now)
    stale = trials.stale(now.date(), days)
    if not stale:
        print("Không có phiên chơi thử nào cần dọn.")
        return 0
    if dry_run:
        print(f"Sẽ xóa {len(stale)} phiên chơi thử tạo trước {days} ngày, chưa ai nhận (thử, không xóa).")
        return 0
    papers = PaperStore(db, "trial-purge", load_paper_config(), load_holidays())
    for t in stale:
        papers.for_user(t.user_key).purge()
    trials.delete([t.id for t in stale])
    print(f"Đã xóa {len(stale)} phiên chơi thử.")
    logger.info("purged=%s", len(stale))
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    from wyckoff.trial import PURGE_DAYS
    p = argparse.ArgumentParser(description="Dọn phiên chơi thử không ai nhận (#88)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in số phiên sẽ xóa")
    p.add_argument("--days", type=int, default=PURGE_DAYS, help=f"giữ bao nhiêu ngày (mặc định {PURGE_DAYS})")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "trial.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    try:
        return run(dry_run=args.dry_run, days=max(1, args.days))
    except Exception:
        logger.exception("Dọn phiên chơi thử lỗi")
        raise


if __name__ == "__main__":
    sys.exit(main())
