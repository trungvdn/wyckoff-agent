"""Phía VM của job đẩy Tóm tắt vĩ mô từ máy phát triển (docs/macro.md#tóm-tắt-viết-trên-máy-phát-triển).

Chạy trong container api qua ssh, do `scripts/push_macro_summary.py` gọi:

    python scripts/macro_summary_remote.py export --model gemini-3.5-flash-lite [--day 2026-12-10]   # in JSON ra stdout
    python scripts/macro_summary_remote.py import                                                    # đọc JSON từ stdin

`import` kiểm tra lại mọi con số bằng số liệu trong database của VM trước khi lưu (không tin máy gửi). Stdout chỉ có
JSON để máy gọi đọc; thông báo đi vào stderr.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff import macro_remote as mr  # noqa: E402
from wyckoff.db import DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.macro import MacroStore  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    ex = sub.add_parser("export", help="in payload từng vùng và cờ up_to_date")
    ex.add_argument("--model", required=True)
    ex.add_argument("--day", help="YYYY-MM-DD (mặc định hôm nay, giờ Việt Nam)")
    sub.add_parser("import", help="đọc mảng bản tóm tắt từ stdin, kiểm tra rồi lưu")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    now = datetime.now(TZ)

    from wyckoff.web.store import Settings, database
    try:
        settings = Settings(no_llm=True)
        store = MacroStore(database(settings))
    except (DatabaseConfigError, DatabaseError) as exc:
        print(f"Không mở được database: {exc}", file=sys.stderr)
        return 2

    if args.cmd == "export":
        print(json.dumps(mr.export_payloads(store, args.day or now.date().isoformat(), args.model), ensure_ascii=False))
        return 0

    from wyckoff.llm_usage import UsageStore, load_prices
    usage = UsageStore(store.db, now=lambda: datetime.now(TZ), prices=load_prices(settings.llm_prices_path))
    try:
        items = json.load(sys.stdin)
        results = mr.import_summaries(store, items, now=now,
                                      record=lambda _region, model, u: usage.record("system", "macro_summary", model, u, "llm"))
    except (json.JSONDecodeError, mr.ImportRejected) as exc:
        print(f"Đầu vào không hợp lệ: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(results, ensure_ascii=False))
    return 1 if any(not r["saved"] for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
