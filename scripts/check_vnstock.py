"""Chẩn đoán vnstock 6: khóa của từng nguồn, độ phủ lịch sử và độ khớp với cache.

    python scripts/check_vnstock.py HPG --start 2020-01-01
    python scripts/check_vnstock.py HPG --sources dnse,ssi --compare-cache

vnstock 6 chỉ lấy dữ liệu qua Open API của công ty chứng khoán; mỗi nguồn cần khóa riêng, đặt bằng
`vnstock-oapi keys set <nguồn>`. Script không in giá trị khóa.

`--compare-cache` so close của nguồn với `cache/<MÃ>_1D.csv` trên các phiên trùng nhau: lệch đều
khoảng 1000 lần là khác đơn vị (đồng và nghìn đồng); lệch ở một đoạn trước ngày giao dịch không hưởng
quyền là khác cách điều chỉnh giá. Gửi toàn bộ output này khi báo lỗi dữ liệu.
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.data.cache import cache_path, load_cache  # noqa: E402
from wyckoff.data.fetcher import _equity_ohlcv, chunked, normalize_ohlcv  # noqa: E402

_SECRET_WORDS = ("secret", "token", "password")


def print_key_status() -> None:
    try:
        import vnstock_oapi
    except ImportError:
        print("Chưa cài vnstock-oapi (đi kèm vnstock 6)")
        return
    for row in vnstock_oapi.status():
        shown = {k: v for k, v in row.items() if not any(w in k.lower() for w in _SECRET_WORDS)}
        keys = shown.get("keys")
        state = keys if isinstance(keys, str) else ("có khóa" if keys else "không cần khóa")
        print(f"  {shown.get('source', '?'):8s} {str(state)[:160]}")


def compare_with_cache(symbol: str, df) -> str:  # noqa: ANN001
    cached = load_cache(cache_path(ROOT / "cache", symbol))
    if cached is None or cached.empty:
        return "không có cache để so"
    common = df.index.intersection(cached.index)
    if not len(common):
        return "không có phiên trùng với cache"
    ratio = df.loc[common, "close"] / cached.loc[common, "close"]
    off = (ratio - 1).abs() > 0.001
    text = f"{len(common)} phiên trùng, tỷ lệ close nguồn/cache trung vị {ratio.median():.4f}, {int(off.sum())} phiên lệch > 0,1%"
    if off.any():
        text += f" (lệch cuối cùng {common[off][-1].date()})"
    return text


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("symbol", nargs="?", default="HPG")
    p.add_argument("--start", default="2020-01-01")
    p.add_argument("--end", default=date.today().isoformat())
    p.add_argument("--sources", default="dnse,ssi")
    p.add_argument("--compare-cache", action="store_true", help="so với cache/<MÃ>_1D.csv")
    args = p.parse_args()

    import vnstock

    print(f"vnstock {getattr(vnstock, '__version__', '?')}  | Python {sys.version.split()[0]}")
    print("Khóa theo nguồn:")
    print_key_status()

    print(f"\nYêu cầu {args.symbol} {args.start} -> {args.end}")
    for src in [s.strip().lower() for s in args.sources.split(",") if s.strip()]:
        for name, fetch in (
            ("Market.equity.ohlcv", _equity_ohlcv(src)),
            ("Market.equity.ohlcv chia đoạn 365 ngày", chunked(_equity_ohlcv(src), 365)),
        ):
            df = None
            try:
                df = normalize_ohlcv(fetch(args.symbol, args.start, args.end))
                info = f"{len(df):5d} phiên  {df.index[0].date()} -> {df.index[-1].date()}" if len(df) else "rỗng"
            except Exception as exc:  # noqa: BLE001
                info = f"lỗi {type(exc).__name__}: {str(exc)[:200]}"
            print(f"  [{src}] {name:40s} {info}")
            if args.compare_cache and df is not None and len(df):
                print(f"         so với cache: {compare_with_cache(args.symbol.upper(), df)}")
            if df is None:
                break                                  # nguồn lỗi (thường là thiếu khóa): bỏ cách gọi còn lại


if __name__ == "__main__":
    main()
