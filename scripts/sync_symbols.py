"""Cập nhật `config/symbols.csv` (mã, sàn, tên công ty) từ file Excel danh sách niêm yết của một sàn (#90).

    python scripts/sync_symbols.py --dry-run                                  # in thay đổi, không ghi
    python scripts/sync_symbols.py --file data/co-phieu-niem-yet/cp-niem-yet.xlsx --exchange HOSE

File Excel cần cột `Mã CK` và `Tên DN niêm yết` (như file tải từ trang danh sách chứng khoán của HOSE). Script giữ tên
thường gọi (`alias`) và mã của sàn khác; mã của sàn này không còn trong file thì bỏ khỏi danh sách. In mã mới, mã đổi
tên, mã bị bỏ. File Excel để trong `data/` (không commit); `config/symbols.csv` có commit.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.symbols import EXCHANGES, SYMBOLS_PATH, load_symbols, merge_listing, read_listing, write_symbols  # noqa: E402

DEFAULT_FILE = ROOT / "data" / "co-phieu-niem-yet" / "cp-niem-yet.xlsx"


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--file", type=Path, default=DEFAULT_FILE, help="file Excel danh sách niêm yết")
    p.add_argument("--exchange", default="HOSE", choices=EXCHANGES, help="sàn của file (mặc định HOSE)")
    p.add_argument("--out", type=Path, default=SYMBOLS_PATH, help="file CSV (mặc định config/symbols.csv)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in thay đổi, không ghi")
    args = p.parse_args(argv)

    if not args.file.exists():
        print(f"Không có file {args.file}", file=sys.stderr)
        return 2
    listing = read_listing(args.file)
    current = load_symbols(args.out)
    result = merge_listing(current, listing, args.exchange)
    print(f"{args.file.name}: {len(listing)} mã {args.exchange}; {args.out.name} hiện có {len(current)} mã, "
          f"sau khi ghép {len(result.rows)} mã")
    print(f"Mã mới ({len(result.added)}): {', '.join(result.added) or '-'}")
    print(f"Đổi tên ({len(result.renamed)}):")
    for sym, old, new in result.renamed:
        print(f"  {sym}: {old} -> {new}")
    print(f"Bỏ vì không còn trong file ({len(result.removed)}): {', '.join(result.removed) or '-'}")
    if args.dry_run:
        print("--dry-run: chưa ghi.")
        return 0
    write_symbols(result.rows, args.out)
    print(f"Đã ghi {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
