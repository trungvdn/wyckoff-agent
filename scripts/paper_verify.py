"""Đối chiếu lệnh khớp thật của Đầu tư giả lập với bản tính độc lập (beta kín 1.3, docs/paper-trading.md#đối-chiếu-độ-đúng).

Chỉ đọc: lấy lệnh đã chốt của các phiên gần đây từ Postgres, tải lại nến phút DNSE độc lập (lưu ở `output/paper_verify/`
để chạy lại cho cùng một kết quả), khớp lại bằng `wyckoff/paper/reference.py` (viết lại từ tài liệu, không dùng
`matching.py`) rồi so từng lần khớp: phút, giá, khối lượng, giá trị, phí, thuế, mốc T+2. Không ghi database, không in
tên người dùng, số dư hay danh mục; chỉ mã lệnh, mã cổ phiếu và độ lệch.

Chỉ xét lệnh khớp thuần bằng job sau phiên: bỏ lệnh đã sửa, đã hủy, có khớp trong phiên (`live_until`), hết hạn vì thiếu
dữ liệu. Số lệnh bỏ và lý do in ở cuối. Có lệch thì thoát mã 1.

    python scripts/paper_verify.py --days 10                  # 10 ngày lịch gần nhất, tải nến phút DNSE
    python scripts/paper_verify.py --session 2026-12-09 --symbols HPG,FPT
    python scripts/paper_verify.py --offline                  # chỉ dùng nến đã lưu, không gọi DNSE
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

ORDER_COLS = ("id, symbol, exchange, side, kind, price, quantity, filled, status, reason, floor_price, ceiling_price, "
              "session_date, not_before, canceled_at, replaces, live_until")
SKIP = {"modified": "đã sửa hoặc là lệnh sửa", "canceled": "người dùng hủy", "live": "có khớp trong phiên",
        "no_data": "hết hạn vì thiếu dữ liệu", "no_bars": "không có nến phút để đối chiếu"}


def bar_dict(b) -> dict:
    return {"at": b.at.isoformat(), "open": b.open, "high": b.high, "low": b.low, "close": b.close, "volume": b.volume}


def load_bars(cache_dir: Path, symbol: str, day: date, fetch) -> list[dict]:
    """Nến phút của (mã, phiên): từ file đã lưu, không có thì tải rồi lưu (nến chỉ lưu khi phiên đã qua)."""
    path = cache_dir / f"{symbol}_{day.isoformat()}.json"
    if path.exists():
        return [{**b, "at": datetime.fromisoformat(b["at"])} for b in json.loads(path.read_text(encoding="utf-8"))]
    if fetch is None:
        return []
    rows = [bar_dict(b) for b in fetch(symbol, day)]
    if rows and day < date.today():
        path.write_text(json.dumps(rows), encoding="utf-8")
    return [{**b, "at": datetime.fromisoformat(b["at"])} for b in rows]


def skip_reason(o: dict) -> str | None:
    if o["replaces"] is not None or o["replaced"]:
        return "modified"
    if o["canceled_at"]:
        return "canceled"
    if o["live_until"]:
        return "live"
    if o["reason"] == "no_data":
        return "no_data"
    return None


def run(args: argparse.Namespace) -> int:
    from wyckoff.paper import reference as ref
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.minutes import dnse_minutes
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.web.store import Settings, database

    cfg, holidays = load_paper_config(), load_holidays()
    db = database(Settings(no_llm=True))
    since = (date.today() - timedelta(days=args.days)).isoformat()
    where, params = "o.status IN ('filled', 'partial', 'expired') AND o.session_date >= ?", [since]
    if args.session:
        where, params = "o.status IN ('filled', 'partial', 'expired') AND o.session_date = ?", [args.session]
    if args.symbols:
        syms = [s.strip().upper() for s in args.symbols.split(",") if s.strip()]
        where += f" AND o.symbol IN ({', '.join('?' for _ in syms)})"
        params += syms
    with db.connect() as c:
        rows = c.execute(f"SELECT {', '.join('o.' + x.strip() for x in ORDER_COLS.split(','))}, "
                         f"(SELECT COUNT(*) FROM paper_orders r WHERE r.replaces = o.id) "
                         f"FROM paper_orders o WHERE {where} ORDER BY o.session_date, o.symbol, o.id", params).fetchall()
        keys = ORDER_COLS.replace(" ", "").split(",") + ["replaced"]
        orders = [dict(zip(keys, r)) for r in rows]
        fills: dict[int, list[dict]] = defaultdict(list)
        if orders:
            ids = [o["id"] for o in orders]
            for r in c.execute(f"SELECT order_id, quantity, price, value, fee, tax, filled_at, available_at FROM paper_fills "
                               f"WHERE order_id IN ({', '.join('?' for _ in ids)}) ORDER BY id", ids).fetchall():
                fills[int(r[0])].append({"quantity": r[1], "price": r[2], "value": r[3], "fee": r[4], "tax": r[5],
                                         "filled_at": datetime.fromisoformat(r[6]),
                                         "available_at": datetime.fromisoformat(r[7])})
    cache_dir = ROOT / "output" / "paper_verify" / "bars"
    cache_dir.mkdir(parents=True, exist_ok=True)
    fetch = None if args.offline else dnse_minutes()

    checked, skipped, report = 0, Counter(), []
    bars_of: dict[tuple[str, date], list[dict]] = {}
    for o in orders:
        why = skip_reason(o)
        if why is None:
            day = date.fromisoformat(o["session_date"])
            key = (o["symbol"], day)
            if key not in bars_of:
                bars_of[key] = load_bars(cache_dir, o["symbol"], day, fetch)
            if not bars_of[key]:
                why = "no_bars"
        if why:
            skipped[why] += 1
            continue
        o["not_before"] = datetime.fromisoformat(o["not_before"])
        diffs = ref.compare_order(o, fills[o["id"]], bars_of[(o["symbol"], date.fromisoformat(o["session_date"]))],
                                  fee_pct=cfg.fee_pct, tax_pct=cfg.sell_tax_pct, liquidity_pct=cfg.liquidity_pct,
                                  touch_fraction=cfg.touch_fraction, holidays=holidays, settle_days=cfg.settle_days)
        got = sum(int(f["quantity"]) for f in fills[o["id"]])
        if got != int(o["filled"]):
            diffs.append(f"khối lượng đã khớp của lệnh {o['filled']} khác tổng các lần khớp {got}")
        checked += 1
        report.append((o["id"], o["session_date"], o["symbol"], o["side"], o["kind"], "LECH" if diffs else "KHOP",
                       " | ".join(diffs)))
        if diffs:
            print(f"LỆCH lệnh #{o['id']} {o['symbol']} {o['session_date']} {o['side']} {o['kind']}: " + "; ".join(diffs))

    out = ROOT / "output" / "paper_verify" / f"report-{datetime.now():%Y%m%d-%H%M}.csv"
    with open(out, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["lenh", "phien", "ma", "chieu", "loai", "ket_qua", "chi_tiet"])
        w.writerows(report)
    bad = sum(1 for r in report if r[5] == "LECH")
    print(f"Đã đối chiếu {checked} lệnh của {len({(o['session_date'], o['symbol']) for o in orders})} cặp (phiên, mã): "
          f"{checked - bad} khớp tuyệt đối, {bad} lệch.")
    if skipped:
        print("Bỏ qua: " + ", ".join(f"{n} lệnh {SKIP[k]}" for k, n in skipped.items()) + ".")
    print(f"Báo cáo: {out.relative_to(ROOT)}")
    return 1 if bad else 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Đối chiếu lệnh khớp giả lập với bản tính độc lập (chỉ đọc)")
    p.add_argument("--days", type=int, default=10, help="số ngày lịch gần nhất (mặc định 10)")
    p.add_argument("--session", help="chỉ một phiên, YYYY-MM-DD")
    p.add_argument("--symbols", help="lọc mã, cách nhau bằng dấu phẩy")
    p.add_argument("--offline", action="store_true", help="chỉ dùng nến phút đã lưu, không gọi DNSE")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    return run(args)


if __name__ == "__main__":
    sys.exit(main())
