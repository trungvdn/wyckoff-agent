"""Dựng `cache/fundamentals.csv` và `cache/pe.csv` cho tab Thông tin của Đầu tư giả lập (docs/paper-trading.md#tab-thông-tin).

    python scripts/sync_fundamentals.py --dry-run          # in số mã có vốn hóa, ngành, EPS, P/E; không ghi
    python scripts/sync_fundamentals.py                    # dựng lại từ nguồn đã có, không gọi mạng (hằng ngày)
    python scripts/sync_fundamentals.py --fetch            # lấy ngành, EPS từ FHSC qua vnstock 6 rồi dựng lại
    python scripts/sync_fundamentals.py --fetch --symbols HPG,FPT --limit 5 -v   # thử vài mã
    python scripts/sync_fundamentals.py --fetch --refresh  # lấy lại mọi mã, bỏ qua tiến độ cũ

Nguồn, theo thứ tự ưu tiên:
- cột `KL lưu hành` của file Excel niêm yết (mặc định data/co-phieu-niem-yet/cp-niem-yet.xlsx, như
  scripts/sync_symbols.py) cho số cổ phiếu lưu hành, tức vốn hóa;
- `config/fundamentals.csv` (nhập tay: symbol, industry, eps_ttm theo đồng, eps_period) cho ngành và EPS;
- FHSC Open API (`--fetch`, `wyckoff/data/fhsc_fundamentals.py`): danh sách mã HOSE, HNX, UPCOM và ngành từ
  `Market("fhsc").equity.screener`, EPS từng mã từ `Fundamental().equity(mã).ratio(period="quarter", source="fhsc")`.
  Cần khóa `FHSC_API_KEY` (`vnstock-oapi keys set fhsc`). Tiến độ lưu dần ở `data/fundamentals/fhsc.json`: bị ngắt thì
  chạy lại lệnh, mã đã lấy trong `--max-age-days` ngày được bỏ qua. EPS đổi theo quý nên chạy `--fetch` hằng tuần hoặc
  sau mùa báo cáo là đủ.

P/E = giá đóng cửa gần nhất trong `cache/` (đồng) / EPS khi EPS > 0, ghi `cache/pe.csv` mỗi lần dựng lại.
`scripts/sync_cache.py` gọi bước dựng lại (không `--fetch`) sau khi cập nhật giá mỗi ngày và đẩy `fundamentals.csv` lên
server cùng CSV giá; server tự tính P/E theo giá lúc gọi.
"""
from __future__ import annotations

import argparse
import logging
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.data.fhsc_fundamentals import DEFAULT_STATE, EXCHANGES, read_state  # noqa: E402
from wyckoff.fundamentals import (  # noqa: E402
    MANUAL_PATH, build_rows, pe_rows, read_manual, read_shares, write_cache, write_pe,
)

DEFAULT_LISTING = ROOT / "data" / "co-phieu-niem-yet" / "cp-niem-yet.xlsx"
log = logging.getLogger("sync_fundamentals")


def rebuild(cache_dir: Path, listing: Path = DEFAULT_LISTING, manual: Path = MANUAL_PATH, *,
            state: Path = DEFAULT_STATE, dry_run: bool = False) -> Path | None:
    """Dựng lại `fundamentals.csv` và `pe.csv` (không gọi mạng); in số mã theo từng loại số liệu.

    Trả đường dẫn `fundamentals.csv` đã ghi (None khi --dry-run)."""
    shares = read_shares(listing) if listing.exists() else {}
    if not listing.exists():
        print(f"Không có {listing}: số cổ phiếu lưu hành chỉ lấy từ FHSC nếu đã --fetch", file=sys.stderr)
    fetched = read_state(state)
    rows = build_rows(shares, read_manual(manual), date.today(), fetched)
    pes = pe_rows(rows, cache_dir)
    print(f"fundamentals: {len(rows)} mã; {sum(r.shares is not None for r in rows)} có cổ phiếu lưu hành, "
          f"{sum(bool(r.industry) for r in rows)} có ngành, {sum(r.eps_ttm is not None for r in rows)} có EPS "
          f"({len(fetched)} mã từ FHSC); P/E: {sum(p['pe'] is not None for p in pes)}/{len(pes)} mã có giá")
    if dry_run:
        return None
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = write_cache(rows, cache_dir)
    write_pe(pes, cache_dir)
    return path


def run_fetch(args: argparse.Namespace) -> int:
    """Lấy dữ liệu FHSC vào file trạng thái. 0: xong; 2: dừng vì lỗi khóa, quyền; 1: có mã lỗi."""
    from wyckoff.data.fhsc_fundamentals import Caller, VnstockClient, fetch

    try:
        client = VnstockClient()
    except ImportError as e:
        print(f"Chưa cài vnstock 6 ({e}): pip install 'vnstock>=6.0,<7'", file=sys.stderr)
        return 2
    symbols = [s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols else None
    caller = Caller(min_interval=args.min_interval, retries=args.retries)
    rep = fetch(client, args.state, symbols=symbols, exchanges=args.exchanges, eps_mode=args.eps_mode,
                max_age_days=0 if args.refresh else args.max_age_days, limit=args.limit, caller=caller)
    print(f"FHSC: {rep.universe} mã cần lấy, {rep.fetched} lấy mới, {rep.skipped_fresh} còn mới bỏ qua, "
          f"{len(rep.failed)} lỗi; {rep.with_eps} mã có EPS; cách đọc EPS: {rep.eps_mode or 'chưa chốt'}; "
          f"{rep.calls} lần gọi API")
    if rep.failed:
        print(f"Mã lỗi (chạy lại lệnh để thử lại): {', '.join(rep.failed[:30])}"
              f"{' …' if len(rep.failed) > 30 else ''}", file=sys.stderr)
    if rep.aborted:
        print(f"Dừng giữa chừng: {rep.aborted}\nTiến độ đã lưu ở {args.state}; sửa lỗi rồi chạy lại để tiếp tục.",
              file=sys.stderr)
        return 2
    return 1 if rep.failed else 0


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--listing", type=Path, default=DEFAULT_LISTING, help="file Excel niêm yết (cột KL lưu hành)")
    p.add_argument("--manual", type=Path, default=MANUAL_PATH, help="file nhập tay ngành, EPS")
    p.add_argument("--cache-dir", type=Path, default=ROOT / "cache")
    p.add_argument("--state", type=Path, default=DEFAULT_STATE, help="file trạng thái, tiến độ của --fetch")
    p.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi cache (--fetch vẫn lưu tiến độ)")
    g = p.add_argument_group("--fetch: lấy từ FHSC qua vnstock 6")
    g.add_argument("--fetch", action="store_true", help="gọi API FHSC trước khi dựng lại")
    g.add_argument("--symbols", help="chỉ lấy EPS các mã này, cách nhau dấu phẩy")
    g.add_argument("--exchanges", nargs="+", default=list(EXCHANGES), choices=EXCHANGES)
    g.add_argument("--limit", type=int, help="lấy tối đa N mã trong lượt này (thử nghiệm)")
    g.add_argument("--max-age-days", type=float, default=7.0, help="bỏ qua mã đã lấy trong N ngày (mặc định 7)")
    g.add_argument("--refresh", action="store_true", help="lấy lại mọi mã, không bỏ qua mã còn mới")
    g.add_argument("--eps-mode", choices=("auto", "ttm", "sum4"), default="auto",
                   help="cột eps của dòng quý: ttm = đã là 4 quý, sum4 = cộng 4 quý; auto so với EPS của screener")
    g.add_argument("--min-interval", type=float, default=1.7, help="giây tối thiểu giữa hai lần gọi (mặc định 1,7)")
    g.add_argument("--retries", type=int, default=3, help="số lần thử lại khi bị giới hạn tần suất, lỗi mạng")
    p.add_argument("-v", "--verbose", action="store_true", help="log chi tiết từng bước")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose or args.fetch else logging.WARNING,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s", datefmt="%H:%M:%S")
    if args.verbose:
        logging.getLogger("fhsc_fundamentals").setLevel(logging.DEBUG)

    code = run_fetch(args) if args.fetch else 0
    path = rebuild(args.cache_dir, args.listing, args.manual, state=args.state, dry_run=args.dry_run)
    print("--dry-run: chưa ghi cache." if path is None else f"Đã ghi {path} và {path.with_name('pe.csv')}")
    return code


if __name__ == "__main__":
    sys.exit(main())
