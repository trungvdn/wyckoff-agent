"""Dựng ngân hàng đề bài tập đánh dấu SC, Spring, SOS (roadmap #45, docs/course.md#bài-tập).

Phân tích mọi cổ phiếu trong cache/ (không tải giá, không gọi mạng), mỗi mã lấy tối đa một đoạn biểu đồ có SC, rồi
Spring, rồi SOS đều đã xác nhận ở lớp đánh giá lại; đáp án là các sự kiện engine ghi nhận trong đoạn. Ghi vào
data/course/exercises.json (không commit). Server đọc lại file khi file đổi, không cần khởi động lại.

    python scripts/build_exercises.py --dry-run          # chỉ in các đề sẽ dựng
    python scripts/build_exercises.py                    # ghi file, tối đa 60 đề
    python scripts/build_exercises.py --limit 100 --symbols HPG,FPT,VCB
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
from dataclasses import replace
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff.exercises import build_bank, save_bank  # noqa: E402
from wyckoff.service import DEFAULT_START, cached_symbols, is_index, run_analysis  # noqa: E402
from wyckoff.web.store import Settings, load_app_config  # noqa: E402


def main() -> int:
    p = argparse.ArgumentParser(description="Dựng ngân hàng đề bài tập đánh dấu sự kiện")
    p.add_argument("--symbols", help="danh sách mã, cách nhau dấu phẩy; mặc định mọi cổ phiếu trong cache")
    p.add_argument("--limit", type=int, default=60, help="số đề tối đa (mặc định 60)")
    p.add_argument("--out", help="file đề; mặc định <WYCKOFF_COURSE_SLIDES_DIR>/exercises.json")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi file")
    args = p.parse_args()
    logging.basicConfig(level=logging.ERROR, format="%(levelname)s %(message)s")
    warnings.simplefilter("ignore")

    settings = Settings(no_llm=True)
    cfg = load_app_config(settings)
    cfg = replace(cfg, data=replace(cfg.data, offline=True))   # chỉ đọc cache/, không gọi vnstock
    symbols = ([s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols
               else [s for s in cached_symbols(settings.cache_dir) if not is_index(s, cfg)])
    if not symbols:
        print(f"Không có mã nào trong {settings.cache_dir}/.")
        return 1

    def report(sym: str, x: dict | None, error: str | None) -> None:
        if error:
            print(f"  {sym}: lỗi ({error})")
        elif x:
            kinds = ", ".join(f"{a['label']}@{a['i']}" for a in x["answers"])
            print(f"  {sym}: {x['start']} → {x['end']}, {len(x['bars'])} phiên; {kinds}")

    print(f"Phân tích {len(symbols)} mã...")
    bank = build_bank(symbols, lambda s: run_analysis(s, "1D", cfg, start=DEFAULT_START["1D"], cache_dir=settings.cache_dir),
                      args.limit, report)
    print(f"{len(bank)} đề (tối đa {args.limit}).")
    if args.dry_run or not bank:
        return 0
    out = Path(args.out) if args.out else Path(settings.course_slides_dir) / "exercises.json"
    meta = {"built_at": datetime.now().isoformat(timespec="seconds"), "config": settings.config_path or "Config()"}
    print(f"Đã ghi {save_bank(out, bank, meta)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
