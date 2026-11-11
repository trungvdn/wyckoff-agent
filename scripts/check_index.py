"""Dò mã chỉ số mà nguồn vnstock 6 chấp nhận (vd. VNSmallCap có thể là VNSML, VNSMALLCAP...).

    python scripts/check_index.py                          # thử các mã VNSmallCap / VNMidCap thường gặp
    python scripts/check_index.py VNSML VNSI --sources dnse

In số phiên, ngày đầu / cuối cho từng mã × nguồn. Dùng mã có lịch sử dài nhất cho `market.context_benchmark`.
Mỗi nguồn cần khóa riêng (`vnstock-oapi keys set <nguồn>`).
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from wyckoff.data.fetcher import _index_ohlcv, normalize_ohlcv  # noqa: E402

CANDIDATES = ["VNSML", "VNSMALLCAP", "VNSMALL", "VNSC", "VNSI", "VNSMCAP", "VNMID", "VNMIDCAP", "VNALL", "VN100"]


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("symbols", nargs="*")
    p.add_argument("--sources", default="dnse,ssi")
    p.add_argument("--start", default="2017-01-01")
    p.add_argument("--end", default=date.today().isoformat())
    args = p.parse_args()

    syms = [s.upper() for s in args.symbols] or CANDIDATES
    sources = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    for s in syms:
        for src in sources:
            try:
                df = normalize_ohlcv(_index_ohlcv(src)(s, args.start, args.end))
                res = f"{len(df)} phiên, {df.index[0].date()} → {df.index[-1].date()}" if len(df) else "rỗng"
            except Exception as exc:  # noqa: BLE001
                res = "lỗi: " + str(exc).splitlines()[0][:100]
            print(f"{s:12s} [{src}] {res}")


if __name__ == "__main__":
    main()
