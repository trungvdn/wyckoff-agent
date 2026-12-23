"""Dựng ngân hàng sóng biểu đồ thật cho trò Bắt Nhịp Sóng Wyckoff (#103, docs/games.md#ngân-hàng-sóng).

Phân tích mọi cổ phiếu trong cache/ (không tải giá, không gọi mạng) bằng cấu hình của dashboard, lấy mọi lần giá vượt
biên của trading range đã xác nhận: 30 nến trước, nến vượt biên, 10 nến sau. Ghi <WYCKOFF_COURSE_SLIDES_DIR>/
replay_bank.json (mặc định data/course/replay_bank.json, không commit); `scripts/sync_course.py` đẩy file lên server
cùng slide. Server đọc lại file khi file đổi.

    python scripts/build_replay_bank.py --dry-run           # chỉ in số sóng, tỷ lệ hệ thống gọi đúng
    python scripts/build_replay_bank.py                     # ghi file, mỗi dáng sóng tối đa 400
    python scripts/build_replay_bank.py --symbols HPG,FPT -v
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff.replay_bank import FAMILIES, is_real, points_of, save_bank, system_call, thin, waves_of  # noqa: E402
from wyckoff.service import DEFAULT_START, cached_symbols, is_index, run_analysis  # noqa: E402
from wyckoff.web.store import Settings, load_app_config  # noqa: E402


@lru_cache(maxsize=1)
def _setup() -> tuple[Settings, Any]:
    logging.basicConfig(level=logging.ERROR, format="%(levelname)s %(message)s")
    warnings.simplefilter("ignore")
    settings = Settings(no_llm=True)
    cfg = load_app_config(settings)
    return settings, replace(cfg, data=replace(cfg.data, offline=True))   # chỉ đọc cache/, không gọi mạng


def _one(sym: str) -> tuple[str, list[dict[str, Any]], str | None]:
    """Sóng của một mã, chạy ở tiến trình con."""
    settings, cfg = _setup()
    try:
        result = run_analysis(sym, "1D", cfg, start=DEFAULT_START["1D"], cache_dir=settings.cache_dir)
        return sym, waves_of(result, sym), None
    except Exception as exc:  # noqa: BLE001 - dữ liệu một mã hỏng không chặn cả ngân hàng
        return sym, [], str(exc)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Dựng ngân hàng sóng Bắt Nhịp Sóng Wyckoff từ cache/")
    p.add_argument("--symbols", help="danh sách mã, cách nhau dấu phẩy; mặc định mọi cổ phiếu trong cache")
    p.add_argument("--limit", type=int, default=400, help="số sóng tối đa của mỗi dáng (mặc định 400)")
    p.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 2), help="số tiến trình chạy song song")
    p.add_argument("--out", help="file kết quả; mặc định <WYCKOFF_COURSE_SLIDES_DIR>/replay_bank.json")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi file")
    p.add_argument("-v", "--verbose", action="store_true", help="in sóng của từng mã")
    args = p.parse_args()

    settings, cfg = _setup()
    symbols = ([s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols
               else [s for s in cached_symbols(settings.cache_dir) if not is_index(s, cfg) and s != "DEMO"])
    if not symbols:
        print(f"Không có mã nào trong {settings.cache_dir}/.")
        return 1

    print(f"Phân tích {len(symbols)} mã...")
    found: list[dict[str, Any]] = []
    errors = 0
    with ProcessPoolExecutor(min(args.workers, len(symbols))) as pool:
        for sym, xs, error in pool.map(_one, symbols, chunksize=4):
            if error:
                errors += 1
                print(f"  {sym}: lỗi ({error})")
            found += xs
            if args.verbose:
                for x in xs:
                    print(f"  {sym} {x['date']} {x['family']}")
    bank = thin(found, args.limit)
    if not bank:
        print("Không có con sóng nào.")
        return 0
    calls = [(x, system_call(x)) for x in bank]
    right = sum(s["out"] == is_real(x) for x, s in calls) / len(bank) * 100
    mean = sum(points_of(x, s["w"], s["out"]) for x, s in calls) / len(bank)
    print(f"{len(bank)} sóng từ {len({x['symbol'] for x in bank})} mã ({errors} mã lỗi; mỗi dáng tối đa {args.limit}): "
          + ", ".join(f"{f} {sum(x['family'] == f for x in bank)}/{sum(x['family'] == f for x in found)}" for f in FAMILIES))
    print(f"Hệ thống gọi đúng {right:.0f}%, trung bình {mean:.0f} m mỗi sóng")
    if args.dry_run:
        return 0
    out = Path(args.out) if args.out else Path(settings.course_slides_dir) / "replay_bank.json"
    meta = {"built_at": datetime.now().isoformat(timespec="seconds"), "config": settings.config_path or "Config()",
            "symbols": len(symbols)}
    print(f"Đã ghi {save_bank(out, bank, meta)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
