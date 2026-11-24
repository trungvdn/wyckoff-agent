"""Khớp lệnh Đầu tư giả lập sau phiên (#85 bước 4, docs/paper-trading.md#job-khớp-sau-phiên).

Tải nến 1 phút DNSE của các mã còn lệnh chờ (khóa market data `WYCKOFF_DNSE_MD_*`), khớp theo `match_order`, ghi sổ
cái; lệnh không khớp hết thì hết hạn. Chỉ xét phiên đã đóng cửa quá 5 phút. Sau đó điều chỉnh quyền theo giá đã điều chỉnh của `cache/` (#86,
`wyckoff/paper/rights.py`). Chạy lặp an toàn.
Lịch: 15:10 và 16:40 thứ Hai–Sáu (deploy/wyckoff-paper.timer trên VM, Task Scheduler trên Windows).

    python scripts/paper_match.py              # chốt mọi phiên đã đóng tới hôm nay
    python scripts/paper_match.py --dry-run    # tải nến, in số lệnh sẽ khớp từng mã, không ghi
    python scripts/paper_match.py --date 2026-11-25   # chỉ tới phiên ngày này
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

logger = logging.getLogger("paper_match")
LABELS = {"filled": "khớp hết", "partial": "khớp một phần", "expired": "hết hạn", "canceled": "đã hủy",
          "pending": "chờ lần sau"}


def run(*, dry_run: bool, through: date | None) -> int:
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.job import run_match
    from wyckoff.paper.minutes import dnse_minutes
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore
    from wyckoff.web.store import Settings, database

    from wyckoff.paper.rights import apply_rights, cache_closes

    settings = Settings(no_llm=True)
    db = database(settings)
    store = PaperStore(db, "paper-job", load_paper_config(), load_holidays())
    results = run_match(store, dnse_minutes(), datetime.now(TZ), through=through, dry_run=dry_run)
    errors = 0
    if not results:
        print("Không có phiên nào đã đóng còn lệnh chờ.")
    errors += print_results(results, dry_run)
    # Quyền (#86 bước 2): sau khi khớp, so mốc giá với cache; chỉ in khi có điều chỉnh hoặc thiếu mốc
    for r in apply_rights(store, cache_closes(settings.cache_dir), datetime.now(TZ), dry_run=dry_run):
        if r.ex_day is not None:
            print(f"Quyền {r.symbol} ngày {r.ex_day:%d/%m/%Y}: mốc {r.mark_k:g}, đã điều chỉnh {r.adjusted_k:g}; "
                  f"bù {r.accounts} tài khoản, {f'{r.amount_vnd:,}'.replace(',', '.')} đồng"
                  + (" (thử, không ghi)" if dry_run else ""))
        elif r.note:
            print(f"Quyền {r.symbol}: {r.note}")
        logger.info("rights %s ex=%s accounts=%s amount=%s note=%s", r.symbol, r.ex_day, r.accounts, r.amount_vnd,
                    r.note)
    return 1 if errors else 0


def print_results(results, dry_run: bool) -> int:
    errors = 0
    for r in results:
        counts = ", ".join(f"{LABELS.get(k, k)} {n}" for k, n in sorted(r.statuses.items())) or "không lệnh nào"
        head = f"{r.day:%d/%m/%Y} {r.symbol}: "
        if r.error:
            errors += 1
            print(head + f"lỗi tải nến phút ({r.error}); {counts}", file=sys.stderr)
        else:
            print(head + f"{r.bars} nến phút; {counts}" + (" (thử, không ghi)" if dry_run else ""))
        logger.info("%s %s bars=%s %s", r.day, r.symbol, r.bars, r.statuses)
    return errors


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Khớp lệnh Đầu tư giả lập sau phiên (#85)")
    p.add_argument("--dry-run", action="store_true", help="tải nến và tính khớp, không ghi")
    p.add_argument("--date", type=date.fromisoformat, help="chỉ chốt phiên tới ngày này (YYYY-MM-DD)")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "paper.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from wyckoff.logredact import install as redact_logs
    redact_logs()
    try:
        return run(dry_run=args.dry_run, through=args.date)
    except Exception:
        logger.exception("Job khớp lệnh giả lập lỗi")
        raise


if __name__ == "__main__":
    sys.exit(main())
