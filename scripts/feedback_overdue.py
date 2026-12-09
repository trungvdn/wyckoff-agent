"""Báo admin các góp ý chưa phản hồi quá 24 giờ (beta kín, docs/feedback.md#hạn-phản-hồi).

Góp ý còn trạng thái `new` quá `SLA_HOURS` giờ thì gửi một tin tới `WYCKOFF_FEEDBACK_WEBHOOK_URL` (mã, loại, trang; không
nội dung, email hay tên đăng nhập). Mỗi góp ý báo đúng một lần (cột `overdue_notified_at`). Chưa đặt webhook thì chỉ in.
Chạy lặp an toàn. Lịch: mỗi giờ (deploy/wyckoff-feedback.timer trên VM).

    python scripts/feedback_overdue.py --dry-run   # chỉ in, không gửi, không ghi dấu đã báo
    python scripts/feedback_overdue.py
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

logger = logging.getLogger("feedback_overdue")


def run(*, dry_run: bool) -> int:
    from wyckoff.feedback import FeedbackStore, make_notifier, overdue_text
    from wyckoff.paper.calendar import TZ
    from wyckoff.web.store import Settings, database

    settings = Settings(no_llm=True)
    store = FeedbackStore(database(settings), lambda: datetime.now(TZ))   # cùng dạng giờ với app (có múi giờ)
    items = store.overdue_unnotified()
    if not items:
        print("Không có góp ý nào quá hạn chưa báo.")
        return 0
    text = overdue_text(items)
    print(text)
    if dry_run:
        print("(thử, không gửi)")
        return 0
    hook = make_notifier(settings.feedback_webhook_url)
    if hook is None:
        print("Chưa đặt WYCKOFF_FEEDBACK_WEBHOOK_URL: không gửi, không ghi dấu đã báo.")
        return 0
    hook.send(text)
    store.mark_overdue_notified([i.id for i in items])
    logger.info("overdue_notified=%s", len(items))
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Báo admin góp ý chưa phản hồi quá 24 giờ")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không gửi")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "feedback.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    try:
        return run(dry_run=args.dry_run)
    except Exception:
        logger.exception("Báo góp ý quá hạn lỗi")
        raise


if __name__ == "__main__":
    sys.exit(main())
