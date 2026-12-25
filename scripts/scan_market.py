"""Quét thị trường cho trang Lọc cổ phiếu: cập nhật giá, phân tích mọi mã trong cache, lưu vào Postgres (docs/screener.md).

Chạy sau 15:00 khi đã có nến ngày. Trang web cũng có nút "Quét lại" làm cùng việc này.
Chạy tự động bằng Task Scheduler, trên VM Azure bằng systemd timer: docs/screener.md#chạy-tự-động.
Nhật ký ở $WYCKOFF_OUT_DIR/scan.log (mặc định output/scan.log).

Lưu xong thì ghi chuông cho người dùng có bộ lọc đang bật báo và có mã mới khớp (docs/screener.md#báo-ở-chuông). Quét vài mã
bằng --symbols thì không báo, vì lượt quét đó không đủ mã để so.
Lượt quét đủ mã cũng ghi lại tỷ lệ giai đoạn của 250 phiên cho Toàn cảnh Wyckoff (docs/wyckoff-overview.md#tỷ-lệ-giai-đoạn).

    python scripts/scan_market.py                    # mọi cổ phiếu trong cache/
    python scripts/scan_market.py --no-update        # không tải giá, quét trên dữ liệu đang có
    python scripts/scan_market.py --symbols HPG,FPT  # chỉ vài mã (lưu thành lượt quét của phiên đó)
    python scripts/scan_market.py --dry-run          # chỉ liệt kê mã sẽ quét, không tải giá, không ghi database
    python scripts/scan_market.py --notify-only --dry-run  # không quét: in tin chuông của hai lượt quét gần nhất, không ghi tin
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from dataclasses import replace
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402
from wyckoff.scanner import ScanProgress, ScanStore, run_scan  # noqa: E402
from wyckoff.stage_breadth import StageHistoryStore, StageTally  # noqa: E402
from wyckoff.web.store import Settings, database, load_app_config, scan_runner  # noqa: E402

logger = logging.getLogger("scan_market")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Quét thị trường cho trang Lọc cổ phiếu")
    p.add_argument("--symbols", help="danh sách mã, cách nhau dấu phẩy; mặc định mọi cổ phiếu trong cache")
    p.add_argument("--no-update", action="store_true", help="không tải giá")
    p.add_argument("--notify-only", action="store_true", help="không quét, chỉ báo chuông cho bộ lọc đã lưu theo hai lượt quét gần nhất")
    p.add_argument("--dry-run", action="store_true", help="chỉ liệt kê mã sẽ quét (kèm --notify-only: in tin chuông), không ghi database")
    return p.parse_args(argv)


def notify_filters(settings: Settings, scans: ScanStore, *, dry_run: bool = False) -> int:
    """Ghi chuông cho bộ lọc đã lưu có mã mới khớp. Trả số tài khoản lỗi; lượt quét đã lưu không bị ảnh hưởng."""
    from zoneinfo import ZoneInfo

    from wyckoff.access import AccessPolicy, load_tiers
    from wyckoff.billing import BillingStore, load_plans
    from wyckoff.filter_alerts import FilterAlertStore, load_pair, notify_all
    from wyckoff.fundamentals import load_cache as load_funds
    from wyckoff.market_breadth import load_sectors
    from wyckoff.portfolio import LOCAL_USER, PortfolioStore
    from wyckoff.scan_filter import FilterContext
    from wyckoff.symbols import load_symbols
    from wyckoff.watchlist import WatchlistStore
    from wyckoff.web.auth import Auth

    db, now = scans.db, datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    alerts = FilterAlertStore(scans)
    if not alerts.users():
        print("Báo chuông Lọc cổ phiếu: chưa có bộ lọc nào bật.")
        return 0
    pair = load_pair(scans, load_symbols(), load_sectors(), load_funds(settings.cache_dir))
    if pair is None:
        print("Báo chuông Lọc cổ phiếu: chưa đủ hai lượt quét để so.")
        return 0
    auth = Auth(settings.auth_user, settings.auth_password_hash, db, session_days=settings.auth_session_days)
    owner = auth.user if auth.enabled else LOCAL_USER
    accounts = {a.login: a for a in auth.accounts() if a.active} if auth.enabled else {}
    access = AccessPolicy(load_tiers(settings.plans_path), load_plans(settings.plans_path, include_disabled=True), BillingStore(db, now=lambda: now),
                          lambda u: not auth.enabled or u == owner or (u in accounts and accounts[u].role == "admin"))
    watch, holdings = WatchlistStore(db, owner), PortfolioStore(db, owner, owner)
    sent, errors = notify_all(
        alerts, pair,
        lambda u: (u in accounts or u == owner) and access.allows(u, "screener"),
        lambda u: FilterContext(watched={w.symbol for w in watch.for_user(u).list()}, held={h.symbol for h in holdings.for_user(u).list()}),
        now, dry_run=dry_run)
    if dry_run:
        for i, notices in enumerate(sent.values(), 1):           # không in tên đăng nhập: tin có mã trong danh sách riêng của họ
            for n in notices:
                print(f"== Tài khoản {i} ==\n{n['title']}\n{n['body']}")
    text = f"Báo chuông Lọc cổ phiếu, phiên {pair.day}: {sum(map(len, sent.values()))} tin ở {len(sent)} tài khoản" + (" (chạy thử, không ghi)" if dry_run else "")
    logger.info("%s, %d tài khoản lỗi", text, errors)
    print(text + ".")
    return errors


def run_once(args: argparse.Namespace) -> int:
    settings = Settings(no_llm=True)
    if args.notify_only:
        owner = settings.auth_user.strip() or "local"
        return 1 if notify_filters(settings, ScanStore(database(settings), owner, owner), dry_run=args.dry_run) else 0
    cfg = load_app_config(settings)
    symbols = [s.strip().upper() for s in args.symbols.split(",") if s.strip()] if args.symbols else None
    update_prices = not args.no_update

    if args.dry_run:
        # Không tải giá, không đọc chỉ số, không mở database: chỉ cần danh sách mã
        universe, _, _ = scan_runner(replace(settings, no_market=True), cfg, update_prices=False, symbols=symbols)(ScanProgress())
        online = update_prices and not cfg.data.offline
        print(f"Sẽ quét {len(universe)} mã, {'có' if online else 'không'} tải giá. Chạy thử: không tải giá, không ghi database.")
        if universe:
            print(" ".join(universe))
        return 0

    progress = ScanProgress(running=True, started=datetime.now().isoformat(timespec="seconds"))
    tally = StageTally()
    universe, analyze, update = scan_runner(settings, cfg, update_prices=update_prices, symbols=symbols, tally=tally)(progress)
    logger.info("Bắt đầu quét %d mã, %s tải giá", len(universe), "có" if update is not None else "không")

    def report(symbol: str) -> dict:
        row = analyze(symbol)
        print(f"[{progress.done + 1}/{progress.total}] {symbol}: {row['stage']} · {row['phase_title']}")
        return row

    rows, failed = run_scan(universe, report, update=update, progress=progress)
    db = database(settings)
    owner = settings.auth_user.strip() or "local"
    scans = ScanStore(db, owner, owner)
    as_of = scans.save_scan(rows, failed, started=progress.started or "", universe=len(universe),
                            finished=datetime.now().isoformat(timespec="seconds"), engine=progress.engine)
    for f in failed:
        logger.warning("%s: %s", f["symbol"], f["reason"])
        print(f"{f['symbol']}: {f['reason']}", file=sys.stderr)
    if as_of is None:
        logger.error("Không quét được mã nào (%d mã trong danh sách)", len(universe))
        print("Không quét được mã nào.", file=sys.stderr)
        return 1
    logger.info("Đã lưu %d/%d mã, phiên %s, %d ghi chú lỗi, %.0f giây", len(rows), len(universe), as_of, len(failed), progress.elapsed_s)
    print(f"Đã lưu {len(rows)}/{len(universe)} mã, phiên {as_of}, vào {db.describe()} ({progress.elapsed_s:.0f} giây).")
    if symbols:
        return 0
    status = 0
    try:
        StageHistoryStore(db).replace(tally.days(), progress.engine)
    except Exception:   # trang giữ lịch sử của lượt trước
        logger.exception("Không lưu được lịch sử tỷ lệ giai đoạn")
        print("Đã lưu lượt quét nhưng không lưu được lịch sử tỷ lệ giai đoạn, xem scan.log.", file=sys.stderr)
        status = 1
    try:
        return 1 if notify_filters(settings, scans) else status
    except Exception:   # lượt quét đã lưu: báo lỗi phần chuông, không làm mất kết quả quét
        logger.exception("Không báo được chuông cho bộ lọc đã lưu")
        print("Đã lưu lượt quét nhưng không báo được chuông cho bộ lọc đã lưu, xem scan.log.", file=sys.stderr)
        return 1


def log_path() -> Path:
    """Nhật ký nằm trong WYCKOFF_OUT_DIR: mặc định output/; trong image API là /data/output vì /app chỉ đọc với user app."""
    return Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "scan.log"


def main() -> int:
    args = parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    os.chdir(ROOT)   # Task Scheduler chạy từ thư mục khác; đường dẫn cache/ và output/ tính từ gốc dự án
    load_env_file(".env")
    log = log_path()
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from wyckoff.logredact import install as redact_logs
    redact_logs()   # che khóa bí mật nếu lỡ lọt vào log (#21)
    try:
        return run_once(args)
    except Exception:
        logger.exception("Lượt quét lỗi")
        raise


if __name__ == "__main__":
    raise SystemExit(main())
