"""Dựng `cache/fundamentals.csv` cho tab Thông tin của Đầu tư giả lập (docs/paper-trading.md#tab-thông-tin).

    python scripts/sync_fundamentals.py --dry-run          # in số mã có vốn hóa, ngành, EPS; không ghi
    python scripts/sync_fundamentals.py                    # ghi cache/fundamentals.csv

Nguồn: cột `KL lưu hành` của file Excel niêm yết của sàn (mặc định data/co-phieu-niem-yet/cp-niem-yet.xlsx, như
scripts/sync_symbols.py) cho vốn hóa; `config/fundamentals.csv` (nhập tay: symbol, industry, eps_ttm theo đồng,
eps_period) cho ngành và EPS. `scripts/sync_cache.py` gọi lại bước này sau khi cập nhật giá và đẩy file lên server
cùng CSV giá.
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.fundamentals import MANUAL_PATH, build_rows, read_manual, read_shares, write_cache  # noqa: E402

DEFAULT_LISTING = ROOT / "data" / "co-phieu-niem-yet" / "cp-niem-yet.xlsx"


def rebuild(cache_dir: Path, listing: Path = DEFAULT_LISTING, manual: Path = MANUAL_PATH, *,
            dry_run: bool = False) -> Path | None:
    """Dựng lại file cache; in số mã theo từng loại số liệu. Trả đường dẫn file đã ghi (None khi --dry-run)."""
    shares = read_shares(listing) if listing.exists() else {}
    if not listing.exists():
        print(f"Không có {listing}: bỏ qua số cổ phiếu lưu hành (vốn hóa để trống)", file=sys.stderr)
    rows = build_rows(shares, read_manual(manual), date.today())
    print(f"fundamentals: {len(rows)} mã; {sum(r.shares is not None for r in rows)} có cổ phiếu lưu hành, "
          f"{sum(bool(r.industry) for r in rows)} có ngành, {sum(r.eps_ttm is not None for r in rows)} có EPS")
    if dry_run:
        return None
    cache_dir.mkdir(parents=True, exist_ok=True)
    return write_cache(rows, cache_dir)


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--listing", type=Path, default=DEFAULT_LISTING, help="file Excel niêm yết (cột KL lưu hành)")
    p.add_argument("--manual", type=Path, default=MANUAL_PATH, help="file nhập tay ngành, EPS")
    p.add_argument("--cache-dir", type=Path, default=ROOT / "cache")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi")
    args = p.parse_args(argv)
    path = rebuild(args.cache_dir, args.listing, args.manual, dry_run=args.dry_run)
    print("--dry-run: chưa ghi." if path is None else f"Đã ghi {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
