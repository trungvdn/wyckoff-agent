"""Đồng bộ số liệu vĩ mô vào Postgres (#83, docs/macro.md#dữ-liệu).

    python scripts/sync_macro.py --dry-run            # lấy số, in số kỳ sẽ ghi, không ghi database
    python scripts/sync_macro.py                      # đồng bộ hằng ngày: NHNN, Cục Thống kê, FRED (từ năm trước)
    python scripts/sync_macro.py --backfill 2015      # dựng lịch sử một lần: IMF, FRED từ năm 2015, rồi nguồn hằng ngày
    python scripts/sync_macro.py --source fred        # chỉ một số nguồn

Ghi vào database của máy chủ (`WYCKOFF_DATABASE_URL`). Server chỉ đọc database, không gọi nguồn ngoài. Một nguồn
lỗi thì in lỗi, các nguồn khác vẫn ghi; thoát mã 1 nếu có nguồn lỗi.

Ngày công bố: tỷ giá trung tâm lấy ngày áp dụng của NHNN; kỳ mới gặp lần đầu lấy ngày chạy; `--backfill` ước tính
bằng cuối kỳ cộng độ trễ công bố của chuỗi (`wyckoff/macro.py`). Kỳ đã có mà số khác: đồng bộ hằng ngày ghi thêm
dòng công bố mới, `--backfill` giữ số đã lưu.
"""
from __future__ import annotations

import argparse
import os
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Callable
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import macro_sources as ms  # noqa: E402
from wyckoff.db import DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.macro import SERIES, MacroStore, Observation  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
DAILY = ("sbv", "nso", "fred")
BACKFILL = ("imf", "fred", "sbv", "nso")   # lịch sử trước, số mới nhất của nguồn Việt Nam sau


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


def fetchers(start_year: int, reports: int) -> dict[str, Callable[[], list[Observation]]]:
    def fred() -> list[Observation]:
        key = env_value(ms.FRED_KEY_ENV)
        if not key:
            raise ValueError(f"thiếu {ms.FRED_KEY_ENV} (.env, hoặc Key Vault trên VM)")
        return ms.fetch_fred(key, f"{start_year}-01-01")
    return {"sbv": ms.fetch_sbv, "nso": lambda: ms.fetch_nso(reports=reports),
            "imf": lambda: ms.fetch_imf(start_year), "fred": fred}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--source", nargs="+", choices=["sbv", "nso", "imf", "fred"], help="chỉ các nguồn này")
    ap.add_argument("--backfill", type=int, metavar="NĂM", help="dựng lịch sử từ năm này (có IMF)")
    ap.add_argument("--dry-run", action="store_true", help="lấy số và in, không ghi database")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    now = datetime.now(TZ)
    today = now.date().isoformat()
    start = args.backfill or now.year - 1
    order = args.source or (BACKFILL if args.backfill else DAILY)
    run = fetchers(start, reports=24 if args.backfill else 1)   # dựng lịch sử: mọi bài trên trang danh sách

    from wyckoff.secret_files import load_secret_files
    load_secret_files()   # VM Azure: khóa FRED, chuỗi kết nối database từ /run/secrets của container

    store = None
    if not args.dry_run:
        from wyckoff.web.store import Settings, database
        try:
            store = MacroStore(database(Settings(no_llm=True)))
        except (DatabaseConfigError, DatabaseError) as exc:
            print(f"Không mở được database: {exc}", file=sys.stderr)
            return 2

    failed = 0
    for name in order:
        try:
            observations = run[name]()
        except Exception as exc:  # noqa: BLE001 - một nguồn lỗi không chặn nguồn khác
            failed += 1
            print(f"{name}: LỖI {type(exc).__name__}: {exc}")
            continue
        per = Counter(o.series for o in observations)
        detail = ", ".join(f"{SERIES[k].name} {n}" for k, n in per.items())
        if store is None:
            print(f"{name}: {len(observations)} kỳ ({detail}), chưa ghi (--dry-run)")
            continue
        try:
            rep = store.save(observations, fetched=today, backfill=bool(args.backfill))
        except DatabaseError as exc:
            failed += 1
            print(f"{name}: LỖI ghi database: {exc}")
            continue
        print(f"{name}: {len(observations)} kỳ ({detail}); mới {rep.new}, sửa {rep.revised}, không đổi {rep.unchanged}")

    if store is not None:
        print("\nTrong database:")
        counts = store.counts()
        for key, s in SERIES.items():
            n, last = counts.get(key, (0, None))
            print(f"  {s.name:<28} {n:>5} kỳ, mới nhất {last or '–'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
