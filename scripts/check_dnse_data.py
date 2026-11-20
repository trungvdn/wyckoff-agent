"""Kiểm tra nến ngày lấy thẳng từ DNSE (#46) so với `cache/`: khóa, độ phủ, điều chỉnh giá, khối lượng.

    python scripts/check_dnse_data.py HPG FPT VNINDEX
    python scripts/check_dnse_data.py --all --since 2025-01-01

Chỉ đọc, không ghi cache. Khóa lấy từ `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET` (biến môi trường hoặc
`.env`); script không in giá trị khóa. Mã chỉ số (VNINDEX, VN30...) gửi `type=INDEX`.

Mỗi mã in: số nến hai bên, số phiên chỉ có ở một bên, tỉ lệ close cache/DNSE từ `--since` (1,000 là khớp; lệch đều
khoảng 1000 lần là khác đơn vị; lệch một đoạn trước ngày không hưởng quyền là khác cách điều chỉnh), tỉ lệ khối lượng.
Mã nào lệch quá `--tolerance` từ `--since` thì thoát mã 1.
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import pandas as pd  # noqa: E402

from wyckoff.data.cache import cache_path, load_cache  # noqa: E402
from wyckoff.data.dnse_ohlc import KEY_ENV, SECRET_ENV, DnseDataError, dnse_keys, dnse_ohlcv  # noqa: E402
from wyckoff.data.fetcher import normalize_ohlcv  # noqa: E402

INDEXES = {"VNINDEX", "VN30", "HNXINDEX", "HNX30", "UPCOMINDEX", "VN100", "VNMIDCAP", "VNSML"}


def compare(symbol: str, cache: pd.DataFrame | None, dnse: pd.DataFrame, since: str, tolerance: float) -> tuple[str, bool]:
    if dnse.empty:
        return "DNSE rỗng", False
    head = f"DNSE {len(dnse)} nến {dnse.index[0]:%d/%m/%Y}–{dnse.index[-1]:%d/%m/%Y}"
    if cache is None or cache.empty:
        return f"{head} | chưa có trong cache/", True
    common = cache.index.intersection(dnse.index)
    recent = common[common >= pd.Timestamp(since)]
    if not len(recent):
        return f"{head} | không có phiên chung từ {since}", False
    ratio = cache.loc[recent, "close"] / dnse.loc[recent, "close"]
    vol = cache.loc[recent, "volume"] / dnse.loc[recent, "volume"].replace(0, float("nan"))
    worst = float((ratio - 1).abs().max())
    ok = worst <= tolerance
    only_cache = len(cache.index.difference(dnse.index))
    only_dnse = len(dnse.index[dnse.index >= cache.index[0]].difference(cache.index))
    return (f"{head} | cache {len(cache)} nến | chỉ cache {only_cache}, chỉ DNSE {only_dnse} | "
            f"close cache/DNSE từ {since}: {ratio.min():.4f}–{ratio.max():.4f} | KL {vol.median():.3f} | "
            f"{'khớp' if ok else 'LỆCH'}"), ok


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("symbols", nargs="*")
    p.add_argument("--all", action="store_true", help="mọi mã đang có trong cache/")
    p.add_argument("--cache-dir", default=str(ROOT / "cache"))
    p.add_argument("--start", default="2016-01-01", help="tải DNSE từ ngày này")
    p.add_argument("--since", default="2023-09-01", help="so khớp giá từ ngày này (DNSE và cache khớp từ 08/2023)")
    p.add_argument("--tolerance", type=float, default=0.002, help="lệch close tối đa coi là khớp (mặc định 0,2%%)")
    p.add_argument("--pause", type=float, default=0.2, help="nghỉ giữa hai lần gọi (giây)")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    try:
        dnse_keys()
    except DnseDataError as exc:
        print(exc)
        return 2
    print(f"Khóa: {KEY_ENV}, {SECRET_ENV} (không in giá trị)")
    cache_dir = Path(args.cache_dir)
    symbols = [s.upper() for s in args.symbols]
    if args.all:
        symbols += sorted(p.name[:-7] for p in cache_dir.glob("*_1D.csv"))
    if not symbols:
        p.error("cần mã hoặc --all")
    end = pd.Timestamp.today().strftime("%Y-%m-%d")
    bad: list[str] = []
    for symbol in dict.fromkeys(symbols):
        kind = "INDEX" if symbol in INDEXES else "STOCK"
        try:
            dnse = normalize_ohlcv(dnse_ohlcv(kind)(symbol, args.start, end))
            line, ok = compare(symbol, load_cache(cache_path(cache_dir, symbol)), dnse, args.since, args.tolerance)
        except Exception as exc:  # noqa: BLE001 - in lỗi từng mã rồi chạy tiếp
            line, ok = f"lỗi: {exc}", False
        print(f"{symbol:8s} {line}")
        if not ok:
            bad.append(symbol)
        time.sleep(args.pause)
    print(f"\n{len(symbols) - len(bad)}/{len(dict.fromkeys(symbols))} mã khớp" + (f"; lệch hoặc lỗi: {', '.join(bad)}" if bad else ""))
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
