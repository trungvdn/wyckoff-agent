"""Quét thị trường cho trang Lọc cổ phiếu: cập nhật giá, phân tích mọi mã trong cache, lưu vào Postgres (docs/screener.md).

Chạy sau 15:00 khi đã có nến ngày. Trang web cũng có nút "Quét lại" làm cùng việc này.
Chạy tự động bằng Task Scheduler, trên VM Azure bằng systemd timer: docs/screener.md#chạy-tự-động.
Nhật ký ở $WYCKOFF_OUT_DIR/scan.log (mặc định output/scan.log).

    python scripts/scan_market.py                    # mọi cổ phiếu trong cache/
    python scripts/scan_market.py --no-update        # không tải giá, quét trên dữ liệu đang có
    python scripts/scan_market.py --symbols HPG,FPT  # chỉ vài mã (lưu thành lượt quét của phiên đó)
    python scripts/scan_market.py --dry-run          # chỉ liệt kê mã sẽ quét, không tải giá, không ghi database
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
from wyckoff.web.store import Settings, database, load_app_config, scan_runner  # noqa: E402

logger = logging.getLogger("scan_market")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Quét thị trường cho trang Lọc cổ phiếu")
    p.add_argument("--symbols", help="danh sách mã, cách nhau dấu phẩy; mặc định mọi cổ phiếu trong cache")
    p.add_argument("--no-update", action="store_true", help="không tải giá")
    p.add_argument("--dry-run", action="store_true", help="chỉ liệt kê mã sẽ quét, không tải giá, không ghi database")
    return p.parse_args(argv)


def run_once(args: argparse.Namespace) -> int:
    settings = Settings(no_llm=True)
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
    universe, analyze, update = scan_runner(settings, cfg, update_prices=update_prices, symbols=symbols)(progress)
    logger.info("Bắt đầu quét %d mã, %s tải giá", len(universe), "có" if update is not None else "không")

    def report(symbol: str) -> dict:
        row = analyze(symbol)
        print(f"[{progress.done + 1}/{progress.total}] {symbol}: {row['stage']} · {row['phase_title']}")
        return row

    rows, failed = run_scan(universe, report, update=update, progress=progress)
    db = database(settings)
    owner = settings.auth_user.strip() or "local"
    as_of = ScanStore(db, owner, owner).save_scan(rows, failed, started=progress.started or "", universe=len(universe),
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
    return 0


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
