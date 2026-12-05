"""Dựng ngân hàng kịch bản biểu đồ thật cho trò Bắt Nhịp Sóng Wyckoff (#103, docs/games.md#kịch-bản-từ-biểu-đồ-thật).

Phân tích mọi cổ phiếu trong cache/ (không tải giá, không gọi mạng) bằng cấu hình của dashboard, lấy các phiên engine
xác nhận Spring, SOS, UTAD, LPSY và phiên giữa pha B; mỗi kịch bản 35 phiên tới phiên quyết định và 15 phiên sau.
Đáp án theo diễn biến thật 15 phiên sau (±5%). Ghi <WYCKOFF_COURSE_SLIDES_DIR>/replay_bank.json (mặc định
data/course/replay_bank.json, không commit); `scripts/sync_course.py` đẩy file lên server cùng slide. Server đọc lại
file khi file đổi.

    python scripts/build_replay_bank.py --dry-run           # chỉ in số kịch bản
    python scripts/build_replay_bank.py                     # ghi file, mỗi mẫu hình tối đa 400 kịch bản
    python scripts/build_replay_bank.py --symbols HPG,FPT -v
"""
from __future__ import annotations

import argparse
import logging
import sys
import warnings
from collections import Counter
from dataclasses import replace
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff.replay_bank import FAMILIES, NAMES, build_bank, save_bank  # noqa: E402
from wyckoff.service import DEFAULT_START, cached_symbols, is_index, run_analysis  # noqa: E402
from wyckoff.web.store import Settings, load_app_config  # noqa: E402


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Dựng ngân hàng kịch bản Bắt Nhịp Sóng Wyckoff từ cache/")
    p.add_argument("--symbols", help="danh sách mã, cách nhau dấu phẩy; mặc định mọi cổ phiếu trong cache")
    p.add_argument("--limit", type=int, default=400, help="số kịch bản tối đa của mỗi mẫu hình (mặc định 400)")
    p.add_argument("--out", help="file kết quả; mặc định <WYCKOFF_COURSE_SLIDES_DIR>/replay_bank.json")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi file")
    p.add_argument("-v", "--verbose", action="store_true", help="in kịch bản của từng mã")
    args = p.parse_args()
    logging.basicConfig(level=logging.ERROR, format="%(levelname)s %(message)s")
    warnings.simplefilter("ignore")

    settings = Settings(no_llm=True)
    cfg = load_app_config(settings)
    cfg = replace(cfg, data=replace(cfg.data, offline=True))   # chỉ đọc cache/, không gọi mạng
    symbols = ([s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols
               else [s for s in cached_symbols(settings.cache_dir) if not is_index(s, cfg) and s != "DEMO"])
    if not symbols:
        print(f"Không có mã nào trong {settings.cache_dir}/.")
        return 1

    errors = 0

    def report(sym: str, xs: list[dict], error: str | None) -> None:
        nonlocal errors
        if error:
            errors += 1
            print(f"  {sym}: lỗi ({error})")
        elif args.verbose:
            for x in xs:
                print(f"  {sym} {x['decisionDate']} {x['patternName']}: {x['priceChangePct']:+.1f}% -> {x['correctAction']}"
                      f" ({x['outcome']})")

    print(f"Phân tích {len(symbols)} mã...")
    bank = build_bank(symbols, lambda s: run_analysis(s, "1D", cfg, start=DEFAULT_START["1D"], cache_dir=settings.cache_dir),
                      args.limit, report)
    print(f"{len(bank)} kịch bản từ {len({x['symbol'] for x in bank})} mã ({errors} mã lỗi; mỗi mẫu hình tối đa {args.limit}):")
    for f in FAMILIES:
        xs = [x for x in bank if x["family"] == f]
        actions = Counter(x["correctAction"] for x in xs)
        outcomes = Counter(x["outcome"] for x in xs)
        print(f"  {NAMES[f]:7} {len(xs):4}  đáp án Mua {actions['BUY']}, Đứng ngoài {actions['HOLD']}, Bán {actions['SELL']}"
              f" · thành công {outcomes['success']}, thất bại {outcomes['failed']}, chưa đi tiếp {outcomes['flat']}")
    if args.dry_run or not bank:
        return 0
    out = Path(args.out) if args.out else Path(settings.course_slides_dir) / "replay_bank.json"
    meta = {"built_at": datetime.now().isoformat(timespec="seconds"), "config": settings.config_path or "Config()",
            "symbols": len(symbols)}
    print(f"Đã ghi {save_bank(out, bank, meta)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
