"""Chọn mã UPCOM và mã từ HNX chuyển sang HOSE đủ thanh khoản rồi tải nến ngày vào `cache/` (bảng giá Đầu tư giả lập).

    python scripts/sync_liquid.py --measure-only            # chỉ đo, ghi output/liquid/screen.csv, không tải
    python scripts/sync_liquid.py --dry-run                 # in mã đạt ngưỡng, chưa tải
    python scripts/sync_liquid.py [--min-value 0.5]         # tải mã đạt ngưỡng chưa có trong cache/

Thanh khoản = trung vị giá trị khớp (giá đóng cửa × khối lượng) của `--sessions` phiên gần nhất, tính bằng tỷ đồng.
Mã phải có đủ `--min-sessions` phiên trong cửa sổ xét (mã mới niêm yết, tạm ngừng giao dịch bị loại). Mã đã có trong
`cache/` không bị gỡ khi tụt dưới ngưỡng (tránh bảng giá nhấp nháy); chạy lại định kỳ (mỗi tháng) để thêm mã mới đạt.
Cổ phiếu HNX ở HOSE từ 28/12/2026 vẫn xét theo ngưỡng này (nhóm `HNX`, theo `old_exchange` của `config/symbols.csv`).
Từ đó `sync_cache.py` tự cập nhật hằng ngày vì nó đọc mọi mã có trong `cache/`. Chỉ GET, dùng khóa `WYCKOFF_DNSE_MD_*`.
"""
from __future__ import annotations

import argparse
import csv
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import pandas as pd  # noqa: E402

from wyckoff.config import load_config  # noqa: E402
from wyckoff.data.cache import cache_path  # noqa: E402
from wyckoff.data.dnse_ohlc import dnse_ohlcv  # noqa: E402
from wyckoff.data.loader import with_rate_limit_retry  # noqa: E402
from wyckoff.paper.board import LIQUID_MIN_VALUE_BN, LIQUID_SESSIONS  # noqa: E402
from wyckoff.service import update_symbol  # noqa: E402
from wyckoff.symbols import SymbolInfo, load_symbols  # noqa: E402

MIN_VALUE_BN, SESSIONS = LIQUID_MIN_VALUE_BN, LIQUID_SESSIONS   # một nguồn ở wyckoff/paper/board.py (giao diện đọc cùng số)
MIN_SESSIONS = 15
WORKERS = 3                 # DNSE chưa công bố giới hạn lượt gọi, giữ thấp như paper/job.py
EXCHANGES = ("HNX", "UPCOM")


def group_of(info: SymbolInfo) -> str:
    """Nhóm xét thanh khoản: `HNX` là cả mã đã chuyển từ HNX sang HOSE, còn lại là sàn hiện tại."""
    return "HNX" if info.exchange == "HOSE" and info.old_exchange == "HNX" else info.exchange


def median_value_bn(frame: pd.DataFrame, sessions: int, min_sessions: int) -> float | None:
    """Trung vị giá trị khớp (tỷ đồng) của `sessions` phiên cuối; None nếu chưa đủ `min_sessions` phiên."""
    if frame is None or len(frame) < min_sessions:
        return None
    tail = frame.sort_values("time").tail(sessions)
    return float((tail["close"] * 1000.0 * tail["volume"]).median() / 1e9)


def measure(symbols: list[str], sessions: int, min_sessions: int) -> dict[str, float | None]:
    fetch = dnse_ohlcv("STOCK")
    today = date.today()
    start = (today - timedelta(days=int(sessions * 1.6) + 7)).isoformat()   # đủ phiên dù có nghỉ lễ

    def one(sym: str) -> tuple[str, float | None]:
        try:
            frame = with_rate_limit_retry(lambda: fetch(sym, start, today.isoformat()))
            return sym, median_value_bn(frame, sessions, min_sessions)
        except Exception as exc:  # noqa: BLE001 - một mã lỗi không dừng cả lượt
            print(f"{sym}: LỖI {exc}", file=sys.stderr)
            return sym, None

    with ThreadPoolExecutor(WORKERS) as pool:
        return dict(pool.map(one, symbols))


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--min-value", type=float, default=MIN_VALUE_BN, help="ngưỡng trung vị giá trị khớp, tỷ đồng mỗi phiên")
    p.add_argument("--sessions", type=int, default=SESSIONS)
    p.add_argument("--min-sessions", type=int, default=MIN_SESSIONS)
    p.add_argument("--exchange", nargs="+", choices=EXCHANGES, default=list(EXCHANGES))
    p.add_argument("--cache-dir", default="cache")
    p.add_argument("--out", type=Path, default=ROOT / "output" / "liquid" / "screen.csv")
    p.add_argument("--measure-only", action="store_true", help="chỉ đo và ghi file, không tải nến")
    p.add_argument("--reuse", action="store_true", help="dùng lại file đo --out thay vì gọi DNSE")
    p.add_argument("--dry-run", action="store_true", help="in mã sẽ tải, chưa tải")
    args = p.parse_args(argv)

    info = load_symbols()
    todo = sorted(s for s, r in info.items() if group_of(r) in args.exchange)
    if args.reuse and args.out.exists():
        with args.out.open(encoding="utf-8", newline="") as f:
            values = {r["symbol"]: (float(r["value_bn"]) if r["value_bn"] else None) for r in csv.DictReader(f)}
    else:
        values = measure(todo, args.sessions, args.min_sessions)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(["symbol", "exchange", "value_bn"])
            for s in todo:
                v = values.get(s)
                w.writerow([s, info[s].exchange, "" if v is None else f"{v:.4f}"])
        print(f"Đã ghi {args.out}")

    for ex in args.exchange:
        vs = sorted((v for s, v in values.items() if v is not None and group_of(info[s]) == ex), reverse=True)
        n_all = sum(1 for s in values if group_of(info[s]) == ex)
        pct = ", ".join(f">={t}: {sum(1 for v in vs if v >= t)}" for t in (0.1, 0.5, 1, 2, 5, 10))
        print(f"{ex}: {n_all} mã, đo được {len(vs)} (tỷ đồng/phiên) | {pct}")
    if args.measure_only:
        return 0

    chosen = sorted(s for s, v in values.items() if v is not None and v >= args.min_value)
    new = [s for s in chosen if not cache_path(Path(args.cache_dir), s).exists()]
    print(f"Ngưỡng {args.min_value} tỷ/phiên: {len(chosen)} mã đạt, {len(new)} mã chưa có trong {args.cache_dir}/")
    if args.dry_run:
        print("--dry-run: chưa tải.")
        return 0
    cfg, failed = load_config(ROOT / "config" / "v3.yaml"), []
    for i, sym in enumerate(new, 1):
        try:
            update_symbol(sym, cfg, cache_dir=args.cache_dir)
            print(f"[{i}/{len(new)}] {sym}: xong")
        except Exception as exc:  # noqa: BLE001
            failed.append(sym)
            print(f"[{i}/{len(new)}] {sym}: LỖI {exc}", file=sys.stderr)
    if failed:
        print(f"{len(failed)} mã không tải được: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
