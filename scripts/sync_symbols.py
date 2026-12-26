"""Cập nhật `config/symbols.csv` (mã, sàn, tên công ty) từ file Excel danh sách niêm yết của một sàn (#90).

    python scripts/sync_symbols.py --dry-run                                  # in thay đổi, không ghi
    python scripts/sync_symbols.py --file data/co-phieu-niem-yet/cp-niem-yet.xlsx --exchange HOSE
    python scripts/sync_symbols.py --from-dnse --dry-run                      # mã đổi sàn, danh sách UPCOM từ DNSE /instruments (khóa WYCKOFF_DNSE_MD_*)
    python scripts/sync_symbols.py --from-dnse --moved-at 2026-12-28          # ngày của các lần đổi sàn (mặc định hôm nay)

File Excel cần cột `Mã CK` và `Tên DN niêm yết` (như file tải từ trang danh sách chứng khoán của HOSE). Script giữ tên
thường gọi (`alias`) và mã của sàn khác; mã của sàn này không còn trong file thì bỏ khỏi danh sách. In mã mới, mã đổi
tên, mã bị bỏ. File Excel để trong `data/` (không commit); `config/symbols.csv` có commit.

`--from-dnse` xét mã đổi sàn trước (mọi sàn, giữ tên, ghi sàn cũ và ngày chuyển) rồi mới ghép tên và bỏ mã, nên mã chuyển
sàn không bị mất. Nguồn trả danh sách rỗng thì dừng, không ghi: từ 28/12/2026 HNX không còn cổ phiếu niêm yết.
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.symbols import (EXCHANGES, SYMBOLS_PATH, load_symbols, merge_listing, move_exchanges,  # noqa: E402
                             read_listing, write_symbols)

DEFAULT_FILE = ROOT / "data" / "co-phieu-niem-yet" / "cp-niem-yet.xlsx"


def print_moved(moved: list[tuple[str, str, str]]) -> None:
    for old, new in sorted({(o, n) for _, o, n in moved}):
        syms = [s for s, o, n in moved if (o, n) == (old, new)]
        print(f"Đổi sàn {old} -> {new} ({len(syms)}): {', '.join(syms)}")


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--file", type=Path, default=DEFAULT_FILE, help="file Excel danh sách niêm yết")
    p.add_argument("--exchange", choices=EXCHANGES, help="sàn của file Excel (mặc định HOSE); với --from-dnse: sàn cần ghép tên, bỏ mã (mặc định UPCOM)")
    p.add_argument("--from-dnse", action="store_true", help="lấy danh sách và tên từ DNSE /instruments thay cho file Excel")
    p.add_argument("--moved-at", type=date.fromisoformat, default=date.today(), help="phiên đầu trên sàn mới của mã đổi sàn, YYYY-MM-DD (mặc định hôm nay)")
    p.add_argument("--out", type=Path, default=SYMBOLS_PATH, help="file CSV (mặc định config/symbols.csv)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in thay đổi, không ghi")
    args = p.parse_args(argv)

    current, moved_at = load_symbols(args.out), args.moved_at.isoformat()
    rows = current
    if args.from_dnse:
        from wyckoff.data.dnse_instruments import fetch_stocks
        stocks = fetch_stocks()
        exchange = args.exchange or "UPCOM"
        batches = [(exchange, {s: n for s, (e, n) in stocks.items() if e == exchange})]
        label = "DNSE /instruments"
        result = move_exchanges(rows, {s: e for s, (e, _) in stocks.items()}, moved_at)
        print_moved(result.moved)
        rows = {r.symbol: r for r in result.rows}
    else:
        if not args.file.exists():
            print(f"Không có file {args.file}", file=sys.stderr)
            return 2
        args.exchange = args.exchange or "HOSE"
        batches, label = [(args.exchange, read_listing(args.file))], args.file.name
    for exchange, listing in batches:
        try:
            result = merge_listing(rows, listing, exchange, moved_at)
        except ValueError as exc:
            print(f"{label}: {exc} Chưa ghi gì.", file=sys.stderr)
            return 2
        print_moved(result.moved)
        print(f"{label}: {len(listing)} mã {exchange}; {args.out.name} hiện có {len(rows)} mã, "
              f"sau khi ghép {len(result.rows)} mã")
        print(f"Mã mới ({len(result.added)}): {', '.join(result.added) or '-'}")
        print(f"Đổi tên ({len(result.renamed)}):")
        for sym, old, new in result.renamed:
            print(f"  {sym}: {old} -> {new}")
        print(f"Bỏ vì không còn trong danh sách ({len(result.removed)}): {', '.join(result.removed) or '-'}")
        rows = {r.symbol: r for r in result.rows}
    if args.dry_run:
        print("--dry-run: chưa ghi.")
        return 0
    write_symbols(rows.values(), args.out)
    print(f"Đã ghi {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
