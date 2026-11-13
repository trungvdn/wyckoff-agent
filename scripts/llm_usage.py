"""Báo cáo lượt dùng và chi phí LLM (roadmap #41, docs/llm-usage.md). Chỉ đọc.

    python scripts/llm_usage.py                     # 30 ngày gần nhất, theo ngày
    python scripts/llm_usage.py --days 7 --by user  # theo người dùng
    python scripts/llm_usage.py --by model

Dùng chung database Postgres với máy chủ (WYCKOFF_DATABASE_URL). Chi phí tính bằng USD theo config/llm_prices.yaml
tại lúc ghi; dòng có "chưa có giá" là lượt gọi model chưa khai báo giá.
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.db import DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.fmt import vn_int, vn_num  # noqa: E402
from wyckoff.llm_usage import UsageStore  # noqa: E402
from wyckoff.web.store import Settings, database, load_app_config  # noqa: E402

LABELS = {"day": "Ngày", "user": "Người dùng", "model": "Model"}


def main() -> int:
    p = argparse.ArgumentParser(description="Lượt dùng và chi phí LLM")
    p.add_argument("--days", type=int, default=30, help="số ngày gần nhất, tính cả hôm nay (mặc định 30)")
    p.add_argument("--by", choices=sorted(LABELS), default="day", help="gom theo ngày, người dùng hoặc model")
    args = p.parse_args()
    if args.days < 1:
        print("--days phải từ 1.", file=sys.stderr)
        return 2

    s = Settings()
    tz = ZoneInfo(load_app_config(s).data.timezone)
    try:
        store = UsageStore(database(s), now=lambda: datetime.now(tz), prices={})
        rows = store.report(args.days, args.by)
    except DatabaseConfigError as exc:
        print(f"Lỗi cấu hình: {exc}", file=sys.stderr)
        return 2
    except DatabaseError as exc:
        print(f"Không đọc được database ({type(exc).__name__}).", file=sys.stderr)
        return 2

    print(f"Lượt dùng LLM {args.days} ngày gần nhất, theo {LABELS[args.by].lower()}:")
    if not rows:
        print("  Chưa có lượt gọi LLM nào.")
        return 0
    head = (LABELS[args.by], "Hỏi", "Diễn giải", "Lần gọi", "Token vào", "Token ra", "Ghi cache", "Đọc cache", "Chi phí USD")
    table = []
    for r in rows:
        key = r["key"] or "(không rõ)"
        if args.by == "day":
            key = f"{key[8:10]}/{key[5:7]}/{key[:4]}"
        cost = vn_num(r["cost_usd"], 4) + (f" ({r['unpriced']} chưa có giá)" if r["unpriced"] else "")
        table.append((key, vn_int(r["asks"]), vn_int(r["explains"]), vn_int(r["calls"]), vn_int(r["input_tokens"]),
                      vn_int(r["output_tokens"]), vn_int(r["cache_write_tokens"]), vn_int(r["cache_read_tokens"]), cost))
    total = sum(r["cost_usd"] for r in rows)
    table.append(("Tổng", vn_int(sum(r["asks"] for r in rows)), vn_int(sum(r["explains"] for r in rows)),
                  vn_int(sum(r["calls"] for r in rows)), vn_int(sum(r["input_tokens"] for r in rows)),
                  vn_int(sum(r["output_tokens"] for r in rows)), vn_int(sum(r["cache_write_tokens"] for r in rows)),
                  vn_int(sum(r["cache_read_tokens"] for r in rows)), vn_num(total, 4)))
    widths = [max(len(str(x[i])) for x in [head, *table]) for i in range(len(head))]
    for i, line in enumerate([head, *table]):
        if i == len(table):   # trước dòng tổng
            print("  " + "  ".join("-" * w for w in widths))
        print("  " + "  ".join(str(v).ljust(w) if j == 0 else str(v).rjust(w) for j, (v, w) in enumerate(zip(line, widths))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
