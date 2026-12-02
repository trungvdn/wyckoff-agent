"""Tải ba báo cáo tài chính (kết quả kinh doanh, cân đối kế toán, lưu chuyển tiền tệ) từ FHSC vào Postgres cho trang
Phân tích cơ bản (docs/financials.md).

    python scripts/sync_financials.py --dry-run --symbols HPG,FPT -v   # tải thử vài mã, in số dòng, không ghi
    python scripts/sync_financials.py --symbols HPG,FPT                  # tải và ghi vài mã
    python scripts/sync_financials.py                                    # mọi cổ phiếu có trong cache/, bỏ mã tải trong 30 ngày
    python scripts/sync_financials.py --refresh                          # tải lại mọi mã

Cần khóa `FHSC_API_KEY` (biến môi trường, `.env`, hoặc `vnstock-oapi keys set fhsc`) và `WYCKOFF_DATABASE_URL` (trừ
--dry-run). Mỗi mã 3 lời gọi, mỗi lời gọi lấy cả kỳ năm và kỳ quý; nguồn giới hạn khoảng 0,6 lần/giây nên một lượt đủ mọi
mã mất vài giờ: chạy sau mùa báo cáo (cuối tháng 1, 4, 7, 10) hoặc hằng tuần là đủ. Mã đã ghi được giữ lại khi bị ngắt;
chạy lại lệnh để tiếp tục. Server chỉ đọc database.
"""
from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.data.fhsc_fundamentals import Caller  # noqa: E402
from wyckoff.service import cached_symbols  # noqa: E402


def stock_symbols(cache_dir: Path) -> list[str]:
    """Cổ phiếu (mã 3 ký tự) có nến ngày trong cache; bỏ chỉ số (VNINDEX, VN30...) và mã DEMO."""
    return [s for s in cached_symbols(cache_dir) if len(s) == 3 and s.isalnum() and s != "DEMO"]


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--symbols", help="chỉ các mã này, cách nhau dấu phẩy (mặc định: mọi cổ phiếu trong cache/)")
    p.add_argument("--cache-dir", type=Path, default=ROOT / "cache")
    p.add_argument("--limit", type=int, help="tải tối đa N mã trong lượt này")
    p.add_argument("--max-age-days", type=float, default=30.0, help="bỏ qua mã đã tải trong N ngày (mặc định 30)")
    p.add_argument("--refresh", action="store_true", help="tải lại mọi mã")
    p.add_argument("--min-interval", type=float, default=1.7, help="giây tối thiểu giữa hai lần gọi (mặc định 1,7)")
    p.add_argument("--retries", type=int, default=3)
    p.add_argument("--dry-run", action="store_true", help="tải và in, không ghi database")
    p.add_argument("-v", "--verbose", action="store_true")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s", datefmt="%H:%M:%S")
    if not args.verbose:
        logging.getLogger("fhsc_financials").setLevel(logging.WARNING)

    from wyckoff.data.fhsc_financials import VnstockClient, sync
    from wyckoff.financials import FinancialStore

    symbols = ([s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols
               else stock_symbols(args.cache_dir))
    if not symbols:
        print(f"Không có mã nào (cache {args.cache_dir} trống?)", file=sys.stderr)
        return 1
    try:
        client = VnstockClient()
    except ImportError as e:
        print(f"Chưa cài vnstock 6 ({e}): pip install 'vnstock>=6.0,<7'", file=sys.stderr)
        return 2
    store = None
    if not args.dry_run:
        from wyckoff.web.store import Settings, database
        store = FinancialStore(database(Settings(no_llm=True)))
    rep = sync(client, store, symbols, max_age_days=0 if args.refresh else args.max_age_days, limit=args.limit,
               caller=Caller(min_interval=args.min_interval, retries=args.retries), dry_run=args.dry_run)
    kinds = ", ".join(f"{k} {v}" for k, v in sorted(rep.templates.items())) or "—"
    print(f"Báo cáo tài chính: {rep.universe} mã, {rep.fetched} tải mới ({kinds}), {rep.skipped_fresh} còn mới bỏ qua, "
          f"{len(rep.failed)} lỗi; {rep.rows} dòng." + (" --dry-run: chưa ghi database." if args.dry_run else ""))
    if rep.failed:
        print(f"Mã lỗi (chạy lại để thử lại): {', '.join(rep.failed[:30])}{' …' if len(rep.failed) > 30 else ''}",
              file=sys.stderr)
    if rep.aborted:
        print(f"Dừng giữa chừng: {rep.aborted}\nMã đã ghi được giữ lại; sửa lỗi rồi chạy lại để tiếp tục.", file=sys.stderr)
        return 2
    return 1 if rep.failed else 0


if __name__ == "__main__":
    sys.exit(main())
