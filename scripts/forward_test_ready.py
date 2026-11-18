"""Liệt kê vị thế giả định đạt tiêu chí Chốt lãi / Chốt lỗ của mọi tài khoản (#60, docs/forward-test.md). Chỉ in, không ghi gì:
hệ thống không tự bán, người dùng tự quyết trên trang Kiểm tra quy tắc bán. Không gửi tin, không dùng LLM.

    python scripts/forward_test_ready.py --no-update           # dùng giá trong cache đang có
    python scripts/forward_test_ready.py                       # tải giá của các mã đang theo dõi rồi in

Không có lịch chạy; trang tự chấm quy tắc theo giá mới nhất mỗi lần mở.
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

logger = logging.getLogger("forward_test_ready")


def run_once(*, no_update: bool) -> int:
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
        for r in tester.rows(store.for_user(u).list()):
            ready = [s for s in ("profit", "loss") if r["status"] == "holding" and r["exit"][s]["ready"]]
            if not ready:
                continue
            total += 1
            met = ", ".join(x["label"] for x in r["rules"] if x.get("met"))
            # chỉ in mã và quy tắc, không in số lượng hay giá vốn
            print(f"{r['symbol']}: {' và '.join('Chốt lãi' if s == 'profit' else 'Chốt lỗ' for s in ready)} ({met})")
    logger.info("%d vị thế đạt tiêu chí chốt ở %d tài khoản", total, len(users))
    print(f"{total} vị thế đạt tiêu chí chốt lãi hoặc chốt lỗ.")
    return 0


def main() -> int:
    p = argparse.ArgumentParser(description="Liệt kê vị thế giả định đạt tiêu chí chốt (chỉ in)")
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
        return run_once(no_update=args.no_update)
    except Exception:
        logger.exception("Job kiểm tra quy tắc bán lỗi")
        raise


if __name__ == "__main__":
    raise SystemExit(main())
