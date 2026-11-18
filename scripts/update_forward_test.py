"""Cập nhật sau phiên cho trang Kiểm tra quy tắc bán (#60, docs/forward-test.md): quét quy tắc của mọi vị thế giả định chưa bán,
ghi lệnh bán giả định (mở cửa phiên sau tín hiệu, trừ chi phí khứ hồi). Không gửi tin, không dùng LLM.

    python scripts/update_forward_test.py --dry-run             # chỉ in lệnh bán sẽ ghi, không lưu gì
    python scripts/update_forward_test.py --no-update           # không tải giá, dùng cache đang có
    python scripts/update_forward_test.py                       # tải giá của các mã đang theo dõi rồi ghi

Chạy sau `scan_market.py` (lịch 16:15, docs/forward-test.md#cập-nhật-sau-phiên). Mọi tài khoản đều được cập nhật, không phân gói.
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from wyckoff.alerts import load_env_file  # noqa: E402

logger = logging.getLogger("update_forward_test")


def run_once(*, dry_run: bool, no_update: bool) -> int:
    from wyckoff.forward_test import ForwardTester, ForwardTestStore, bars_for
    from wyckoff.indicators.core import add_indicators
    from wyckoff.portfolio import LOCAL_USER
    from wyckoff.service import index_symbols, load_ohlcv
    from wyckoff.web.auth import Auth
    from wyckoff.web.store import AnalysisStore, Settings, database, load_app_config
    import pandas as pd

    settings = Settings(no_llm=True)
    cfg = load_app_config(settings)
    db = database(settings)
    auth = Auth(settings.auth_user, settings.auth_password_hash, db, session_days=settings.auth_session_days)
    owner = auth.user if auth.enabled else LOCAL_USER
    store = ForwardTestStore(db, owner)
    users = store.user_keys()
    if not users:
        print("Chưa có vị thế giả định nào chưa bán.")
        return 0
    if not no_update:
        symbols = sorted({p.symbol for u in users for p in store.for_user(u).list() if p.sale is None} | index_symbols(cfg))
        from sync_cache import update   # image API không có sync_cache.py: trên VM luôn chạy --no-update
        failed = update(symbols, Path(settings.cache_dir), cfg)
        for s in failed:
            print(f"{s}: không cập nhật được giá", file=sys.stderr)
    cfg = replace(cfg, data=replace(cfg.data, offline=True))   # giá vừa cập nhật: chỉ đọc cache
    catalog = AnalysisStore(settings, cfg, lambda: (None, "không dùng LLM")).rule_catalog()

    def load(symbol: str, buy_date: str):
        start = (pd.Timestamp(buy_date) - pd.Timedelta(days=420)).strftime("%Y-%m-%d")
        return bars_for(add_indicators(load_ohlcv(symbol, "1D", cfg, start=start, cache_dir=settings.cache_dir), cfg.indicators))

    tester = ForwardTester(load, catalog, cfg.backtest.cost_pct, (cfg.market.sma_fast, cfg.market.sma_slow))
    total = 0
    for u in users:
        recorded = tester.update(store.for_user(u), dry_run=dry_run)
        total += len(recorded)
        for r in recorded:   # chỉ in mã và quy tắc, không in số lượng hay giá vốn
            print(f"{'[chạy thử] ' if dry_run else ''}{r['symbol']}: {r['rule']} đạt ngày {r['signal_date']}, "
                  f"bán giả định ngày {r['sell_date']} giá {r['sell_price']}")
    logger.info("Đã %s %d lệnh bán giả định cho %d tài khoản", "tìm thấy" if dry_run else "ghi", total, len(users))
    print(f"{'Sẽ ghi' if dry_run else 'Đã ghi'} {total} lệnh bán giả định.")
    return 0


def main() -> int:
    p = argparse.ArgumentParser(description="Cập nhật Kiểm tra quy tắc bán sau phiên")
    p.add_argument("--dry-run", action="store_true", help="chỉ in lệnh bán sẽ ghi, không lưu")
    p.add_argument("--no-update", action="store_true", help="không tải giá, dùng dữ liệu đang có")
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "forward_test.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from wyckoff.logredact import install as redact_logs
    redact_logs()
    try:
        return run_once(dry_run=args.dry_run, no_update=args.no_update)
    except Exception:
        logger.exception("Job kiểm tra quy tắc bán lỗi")
        raise


if __name__ == "__main__":
    raise SystemExit(main())
