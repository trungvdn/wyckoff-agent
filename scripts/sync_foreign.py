"""Tải khối ngoại mua, bán theo phiên từ DNSE vào Postgres (#11, docs/data-source.md#khối-ngoại).

    python scripts/sync_foreign.py --dry-run            # tải phiên gần nhất, in tổng và vài mã lớn nhất, không ghi
    python scripts/sync_foreign.py                      # 5 phiên gần nhất, chỉ hỏi mã chưa có số
    python scripts/sync_foreign.py --backfill           # như trên rồi bù dần về 08/04/2026, mỗi lượt khoảng 10 phiên; lịch 16:30 trên VM
    python scripts/sync_foreign.py --refresh 2026-12-25 # hỏi lại mọi mã của một phiên rồi ghi đè, khi số đã lưu bị thiếu
    python scripts/sync_foreign.py --backfill 2026-10-01 --dry-run   # in số phiên, số lần gọi ước tính

Hỏi mọi cổ phiếu HOSE (để cộng toàn sàn) và mã có nến trong `cache/`, khoảng 500 lần gọi mỗi phiên. Khóa market data
`WYCKOFF_DNSE_MD_*`; DNSE giới hạn riêng đường này (đo ngày 26/12/2026: 429 sau khoảng 10.000 lần gọi trong ngày), tính chung
cho mọi máy dùng cùng khóa, nên mỗi lượt dừng ở `--max-calls`. Mỗi phiên ghi một lần khi đã hỏi đủ mã, nên ngắt giữa chừng
không để lại phiên dở. Số của hôm nay chỉ lấy sau 16:15, khi UPCoM đã chốt.
Mã thoát: 0 khi phiên gần nhất đã có số (dù còn phiên cũ hay vài mã lỗi phải tải ở lượt sau); 1 khi phiên gần nhất chưa đủ số;
2 thiếu khóa hay sai khóa.
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

logger = logging.getLogger("sync_foreign")
RECENT = 5
MAX_CALLS = 5_000
MIN_HOSE = 300      # HOSE có trên 400 cổ phiếu; danh sách ngắn hơn là DNSE trả thiếu, cộng toàn sàn sẽ sai


def _int(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _dmy(d: date) -> str:
    return f"{d:%d/%m/%Y}"


def run(*, dry_run: bool, backfill: date | None, workers: int, max_calls: int, refresh: date | None = None,
        now: datetime | None = None, client=None, listed=None) -> int:
    from wyckoff.data.dnse_foreign import ForeignClient, sync_day
    from wyckoff.data.dnse_instruments import fetch_stocks
    from wyckoff.data.dnse_ohlc import DnseDataError
    from wyckoff.data.fetcher import RateLimitError
    from wyckoff.fmt import vn_num
    from wyckoff.foreign_flow import MAX_FAILED_PCT, ForeignStore, last_ready_session, sessions_between, universe
    from wyckoff.paper.calendar import TZ, load_holidays, previous_trading_day
    from wyckoff.service import cached_symbols
    from wyckoff.symbols import load_symbols
    from wyckoff.web.store import Settings, database

    settings = Settings(no_llm=True)
    now = now or datetime.now(TZ)
    holidays = load_holidays()
    last = last_ready_session(now, holidays)
    first = backfill or last
    if backfill is None:
        for _ in range(RECENT - 1):
            first = previous_trading_day(first, holidays)
    days = sessions_between(first, last, holidays) if refresh is None else [d for d in [refresh] if sessions_between(d, last, holidays)[-1:] == [d]]
    if not days and refresh is not None:
        print(f"{_dmy(refresh)} không phải phiên giao dịch đã chốt số.", file=sys.stderr)
        return 1
    if not days:
        print(f"Không có phiên nào từ {_dmy(first)} tới {_dmy(last)}.")
        return 0

    try:
        client = client or ForeignClient()
        listed = listed if listed is not None else fetch_stocks()
    except DnseDataError as exc:
        print(f"Không tải được danh sách mã: {exc}", file=sys.stderr)
        return 2 if exc.kind in ("auth", "credential") else 1
    except OSError as exc:
        print(f"Không tải được danh sách mã: {type(exc).__name__}", file=sys.stderr)
        return 1
    hose = sum(1 for ex, _ in listed.values() if ex == "HOSE")
    if hose < MIN_HOSE:
        print(f"DNSE chỉ trả {_int(hose)} cổ phiếu HOSE, danh sách thiếu nên không tải.", file=sys.stderr)
        return 1
    infos, cached = load_symbols(), cached_symbols(settings.cache_dir)
    store = None if dry_run else ForeignStore(database(settings))
    if dry_run:
        n = sum(len(universe(d, listed, infos, cached)) for d in days)
        print(f"{len(days)} phiên từ {_dmy(days[-1])} tới {_dmy(days[0])}, tối đa {_int(n)} lần gọi, "
              f"{_int(-(-n // max_calls))} lượt chạy. Thử phiên gần nhất:")
        days = days[:1]

    calls = 0
    failed: list[str] = []
    latest_ok = False
    for day in days:
        symbols = universe(day, listed, infos, cached)
        known = store.known(day.isoformat()) if store is not None and refresh is None else set()
        todo = sum(1 for s in symbols if s not in known)
        if not todo:
            latest_ok = latest_ok or day == days[0]
            continue
        if calls and calls + todo > max_calls:
            print(f"Dừng ở {_int(calls)} lần gọi (--max-calls {_int(max_calls)}). Chạy lại để tải tiếp từ phiên {_dmy(day)} về trước.")
            break
        try:
            rep = sync_day(client, store, day, symbols, workers=workers, refresh=refresh is not None,
                           synced_at=now.isoformat(timespec="seconds"))
        except RateLimitError as exc:
            print(f"{exc}; dừng ở phiên {_dmy(day)}, các phiên đã ghi được giữ lại. Để qua ngày rồi chạy lại.", file=sys.stderr)
            return 0 if latest_ok else 1
        except DnseDataError as exc:
            print(f"{exc}; dừng ở phiên {_dmy(day)}.", file=sys.stderr)
            return 2
        calls += rep.asked
        failed += [f"{s} {day:%d/%m}" for s in rep.failed]
        if rep.empty:
            print(f"{_dmy(day)}: nguồn chưa có số ({len(rep.failed)} mã lỗi), không ghi.")
            continue
        latest_ok = latest_ok or (day == days[0] and len(rep.failed) * 100 <= len(symbols) * MAX_FAILED_PCT)
        rows = [r for r in rep.rows if r.exchange == "HOSE"]
        buy, sell = sum(r.buy_vnd for r in rows), sum(r.sell_vnd for r in rows)
        note = "" if not known else " (chỉ các mã vừa tải thêm)"
        print(f"{_dmy(day)}: {_int(rep.asked)} mã, {len(rep.failed)} lỗi; HOSE mua {vn_num(buy / 1e9, 1)}, bán {vn_num(sell / 1e9, 1)}, "
              f"ròng {vn_num((buy - sell) / 1e9, 1)} tỷ đồng{note}")
        if dry_run:
            top = sorted(rows, key=lambda r: -abs(r.buy_vnd - r.sell_vnd))[:6]
            print("  " + ", ".join(f"{r.symbol} {vn_num((r.buy_vnd - r.sell_vnd) / 1e9, 1)}" for r in top))
    if dry_run:
        print("Chạy thử: chưa ghi gì.")
    elif not calls:
        print("Đã đủ số, không có gì phải tải.")
    if failed:
        print(f"{len(failed)} mã lỗi, lần chạy sau tự hỏi lại: {', '.join(failed[:20])}{' …' if len(failed) > 20 else ''}", file=sys.stderr)
    return 0 if latest_ok else 1


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    from wyckoff.foreign_flow import HISTORY_START

    p = argparse.ArgumentParser(description="Tải khối ngoại mua, bán theo phiên từ DNSE (#11)")
    p.add_argument("--dry-run", action="store_true", help="chỉ thử phiên gần nhất và in, không ghi database")
    p.add_argument("--backfill", nargs="?", type=date.fromisoformat, const=HISTORY_START, metavar="YYYY-MM-DD",
                   help=f"tải bù từ ngày này tới phiên gần nhất (mặc định {HISTORY_START:%d/%m/%Y}, phiên đầu DNSE có số)")
    p.add_argument("--refresh", type=date.fromisoformat, metavar="YYYY-MM-DD", help="hỏi lại mọi mã của đúng phiên này rồi ghi đè")
    p.add_argument("--workers", type=int, default=4, help="số luồng gọi song song (mặc định 4)")
    p.add_argument("--max-calls", type=int, default=MAX_CALLS, help=f"dừng khi đã gọi chừng này lần (mặc định {_int(MAX_CALLS)})")
    args = p.parse_args(argv)
    if args.refresh and args.backfill:
        p.error("chỉ dùng một trong hai: --refresh hoặc --backfill")
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s", datefmt="%H:%M:%S")
    from wyckoff.logredact import install as redact_logs
    redact_logs()
    backfill = max(args.backfill, HISTORY_START) if args.backfill else None
    return run(dry_run=args.dry_run, backfill=backfill, refresh=args.refresh, workers=max(1, min(args.workers, 8)), max_calls=max(1, args.max_calls))


if __name__ == "__main__":
    sys.exit(main())
