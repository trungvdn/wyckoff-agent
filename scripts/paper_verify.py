"""Đối chiếu lệnh khớp thật của Đầu tư giả lập với bản tính độc lập (beta kín 1.3, docs/paper-trading.md#đối-chiếu-độ-đúng).

Chỉ đọc: lấy lệnh đã chốt của các phiên gần đây từ Postgres, tải lại nến phút DNSE độc lập (lưu ở `output/paper_verify/`
để chạy lại cho cùng một kết quả), khớp lại bằng `wyckoff/paper/reference.py` (viết lại từ tài liệu, không dùng
`matching.py`) rồi so từng lần khớp: phút, giá, khối lượng, giá trị, phí, thuế, mốc T+2. Không ghi database, không in
tên người dùng, số dư hay danh mục; chỉ mã lệnh, mã cổ phiếu và độ lệch.

Lệnh khớp thuần bằng job sau phiên so với nến phút. Lệnh có khớp trong phiên (`live_until`, WYCKOFF_PAPER_LIVE=1) so với
các lệnh khớp thật đã lưu ở `realtime_ticks`, chỉ khi `realtime_tick_coverage` cho thấy luồng tick nghe liên tục từ lúc
đặt tới `live_until` (không có đoạn bù bằng nến); phần sau `live_until` do job khớp thì so với nến phút. Bỏ lệnh đã sửa,
đã hủy, hết hạn vì thiếu dữ liệu. Số lệnh bỏ và lý do in ở cuối. Có lệch thì thoát mã 1.

    python scripts/paper_verify.py --days 10                  # 10 ngày lịch gần nhất, tải nến phút DNSE
    python scripts/paper_verify.py --session 2026-12-09 --symbols HPG,FPT
    python scripts/paper_verify.py --offline                  # chỉ dùng nến đã lưu, không gọi DNSE
    python scripts/paper_verify.py --no-live                  # bỏ lệnh có khớp trong phiên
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
# Trong container /app không ghi được; `/data/output` là volume ghi được (docker-compose.azure.yml)
OUT_ROOT = Path("/data/output") if Path("/data/output").is_dir() and os.access("/data/output", os.W_OK) else ROOT / "output"

from wyckoff.alerts import load_env_file  # noqa: E402

ORDER_COLS = ("id, symbol, exchange, side, kind, price, quantity, filled, status, reason, floor_price, ceiling_price, "
              "session_date, not_before, placed_at, canceled_at, replaces, live_until, limit_price")
SKIP = {"modified": "đã sửa hoặc là lệnh sửa", "canceled": "người dùng hủy", "live": "có khớp trong phiên",
        "no_data": "hết hạn vì thiếu dữ liệu", "no_bars": "không có nến phút để đối chiếu",
        "no_ticks": "không có lệnh khớp đã lưu của mã đó", "catch_up": "có lần khớp bù bằng nến phút lúc vào sổ trễ (không so được theo tick)",
        "gap": "luồng tick không nghe liên tục từ lúc đặt tới live_until",
        "contest": "hết hạn giữa chừng vì giải kết thúc hoặc rời giải"}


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


def skip_reason(o: dict, *, live: bool = False) -> str | None:
    if o["replaces"] is not None or o["replaced"]:
        return "modified"
    if o["canceled_at"]:
        return "canceled"
    if o["live_until"] and not live:
        return "live"
    if o["reason"] == "no_data":
        return "no_data"
    if o["reason"] in ("contest_end", "contest_left"):
        return "contest"
    return None


def covered(spans: list[tuple[datetime, datetime]], start: datetime, end: datetime) -> bool:
    """Có một lần nghe liên tục bao trọn [start, end] (chừa 20 giây: `live_until` dời 15 giây một lần, tick ghi 2 giây)."""
    slack = timedelta(seconds=20)
    return any(a <= start and b + slack >= end for a, b in spans)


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
    ticks_of: dict[tuple[str, str], list] = {}
    spans_of: dict[tuple[str, str], list] = {}
    live_keys = {(o["symbol"], o["session_date"]) for o in orders if o["live_until"]}
    if live_keys and not args.no_live:
        with db.connect() as c:
            for sym, day in live_keys:
                ticks_of[(sym, day)] = [ref.Tick(datetime.fromisoformat(r[0]), float(r[1]), float(r[2]), float(r[3]))
                                        for r in c.execute("SELECT at, price, qty, volume FROM realtime_ticks WHERE symbol = ? "
                                                           "AND day = ? ORDER BY volume", (sym, day)).fetchall()]
                spans_of[(sym, day)] = [(datetime.fromisoformat(r[0]), datetime.fromisoformat(r[1]))
                                        for r in c.execute("SELECT started_at, ended_at FROM realtime_tick_coverage "
                                                           "WHERE symbol = ? AND day = ?", (sym, day)).fetchall()]
    cache_dir = OUT_ROOT / "paper_verify" / "bars"
    cache_dir.mkdir(parents=True, exist_ok=True)
    fetch = None if args.offline else dnse_minutes()

    checked, skipped, report = 0, Counter(), []
    bars_of: dict[tuple[str, date], list[dict]] = {}
    unchecked: Counter = Counter()
    common = dict(fee_pct=cfg.fee_pct, tax_pct=cfg.sell_tax_pct, liquidity_pct=cfg.liquidity_pct,
                  touch_fraction=cfg.touch_fraction, holidays=holidays, settle_days=cfg.settle_days)
    for o in orders:
        why = skip_reason(o, live=not args.no_live)
        live = bool(o["live_until"]) and why is None
        day = date.fromisoformat(o["session_date"])
        key = (o["symbol"], day)
        if why is None and (not live or o["filled"] < o["quantity"] or any(f["filled_at"] > datetime.fromisoformat(o["live_until"])
                                                                          for f in fills[o["id"]])):
            if key not in bars_of:
                bars_of[key] = load_bars(cache_dir, o["symbol"], day, fetch)
            if not bars_of[key] and not live:
                why = "no_bars"
        if why is None and live:
            lk = (o["symbol"], o["session_date"])
            have = {t.at.replace(microsecond=0) for t in ticks_of.get(lk, [])}
            if not ticks_of.get(lk):
                why = "no_ticks"
            elif any(f["filled_at"] <= datetime.fromisoformat(o["live_until"]) and f["filled_at"] not in have
                     for f in fills[o["id"]]):
                why = "catch_up"          # có lần khớp không trùng lệnh khớp nào đã lưu: bù bằng nến phút lúc vào sổ trễ
            elif not covered(spans_of.get(lk, []), datetime.fromisoformat(o["placed_at"]),
                             datetime.fromisoformat(o["live_until"])):
                why = "gap"
        if why:
            skipped[why] += 1
            continue
        o["not_before"] = datetime.fromisoformat(o["not_before"])
        if live:
            diffs, notes = ref.compare_live(o, fills[o["id"]], ticks_of[(o["symbol"], o["session_date"])], bars_of.get(key),
                                            placed_at=datetime.fromisoformat(o["placed_at"]),
                                            live_until=datetime.fromisoformat(o["live_until"]), **common)
            unchecked.update(notes)
        else:
            diffs = ref.compare_order(o, fills[o["id"]], bars_of[key], **common)
        got = sum(int(f["quantity"]) for f in fills[o["id"]])
        if got != int(o["filled"]):
            diffs.append(f"khối lượng đã khớp của lệnh {o['filled']} khác tổng các lần khớp {got}")
        checked += 1
        report.append((o["id"], o["session_date"], o["symbol"], o["side"], o["kind"], "LECH" if diffs else "KHOP",
                       " | ".join(diffs)))
        if diffs:
            print(f"LỆCH lệnh #{o['id']} {o['symbol']} {o['session_date']} {o['side']} {o['kind']}: " + "; ".join(diffs))

    out = OUT_ROOT / "paper_verify" / f"report-{datetime.now():%Y%m%d-%H%M}.csv"
    with open(out, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["lenh", "phien", "ma", "chieu", "loai", "ket_qua", "chi_tiet"])
        w.writerows(report)
    bad = sum(1 for r in report if r[5] == "LECH")
    print(f"Đã đối chiếu {checked} lệnh của {len({(o['session_date'], o['symbol']) for o in orders})} cặp (phiên, mã): "
          f"{checked - bad} khớp tuyệt đối, {bad} lệch.")
    if skipped:
        print("Bỏ qua: " + ", ".join(f"{n} lệnh {SKIP[k]}" for k, n in skipped.items()) + ".")
    if unchecked:
        print("Chưa đối chiếu được: " + ", ".join(f"{n} lệnh ({k})" for k, n in unchecked.items()) + ".")
    print(f"Báo cáo: {out}")
    return 1 if bad else 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Đối chiếu lệnh khớp giả lập với bản tính độc lập (chỉ đọc)")
    p.add_argument("--days", type=int, default=10, help="số ngày lịch gần nhất (mặc định 10)")
    p.add_argument("--session", help="chỉ một phiên, YYYY-MM-DD")
    p.add_argument("--symbols", help="lọc mã, cách nhau bằng dấu phẩy")
    p.add_argument("--offline", action="store_true", help="chỉ dùng nến phút đã lưu, không gọi DNSE")
    p.add_argument("--no-live", action="store_true", help="bỏ lệnh có khớp trong phiên (live_until)")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    return run(args)


if __name__ == "__main__":
    sys.exit(main())
