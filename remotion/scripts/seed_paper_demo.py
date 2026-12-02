"""Dữ liệu Đầu tư giả lập cho video hướng dẫn, trên tài khoản thử demo@example.test (chỉ Postgres trên máy này).

    python scripts/seed_paper_demo.py                 # dựng lại tài khoản giả lập của demo@example.test
    python scripts/seed_paper_demo.py --dry-run       # chỉ in kịch bản và tỷ lệ ký quỹ dự kiến
    python scripts/seed_paper_demo.py --admin on|off  # bật / tắt quyền admin tạm (tab Bước giá chỉ có với admin)

Admin phải bật hai lớp (WYCKOFF_MFA_ENFORCE mặc định bật) nên `--admin on` bật luôn hai lớp cho tài khoản thử bằng khóa TOTP
mới và ghi khóa vào khóa "paid.totp" của file --creds (mặc định output/ui-demo.json, không commit) cho
record_paper_demo.py; `--admin off` tắt cả hai.

Cần chạy `scripts/seed_demo.py` trước (tạo tài khoản thử). Mỗi lần chạy đặt lại vốn tài khoản thử (tài khoản cũ đóng)
rồi ghi kịch bản cố định:

- FPT mua bằng Margin 29/01/2026 ở vùng đỉnh, nay giảm sâu: tỷ lệ ký quỹ rơi vào vùng Cảnh báo (giữa ngưỡng giải chấp và
  ngưỡng Call của config/paper.yaml); có quy tắc Cắt lỗ đã đạt. Lãi vay ghi từng ngày như job sau phiên.
- STB mua 15/10, bán 20/11 (chốt lãi); MSN mua 19/11, bán 25/11 (lỗ nhẹ, tiền đã về 27/11 nên còn sức mua cho lệnh
  mua HPG lúc quay): tab Lịch sử có lãi lỗ đã chốt theo lý do.
- HPG (3 quy tắc, Gần chốt lỗ), VRE (chưa quy tắc), VNM (2 quy tắc) như danh mục thật lúc quay bản đầu.
- Lệnh trong ngày 02/12: VNM đặt rồi sửa giá, khớp.
- Danh mục bảng giá tự tạo "Ngân hàng" (6 mã) cạnh danh mục Nắm giữ.

Giá khớp là giá đóng cửa của ngày trong cache/, tiền, phí, thuế tính bằng hàm của wyckoff/paper/rules.py.
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import pandas as pd  # noqa: E402

from wyckoff import mfa as mfa_lib  # noqa: E402
from wyckoff.db import Database  # noqa: E402
from wyckoff.legal import ConsentStore, load_docs  # noqa: E402
from wyckoff.paper import margin as mg  # noqa: E402
from wyckoff.paper.calendar import load_holidays, settle_at  # noqa: E402
from wyckoff.paper.lists import ListStore  # noqa: E402
from wyckoff.paper.rules import buy_cost_vnd, sell_proceeds_vnd  # noqa: E402
from wyckoff.paper.settings import load_paper_config  # noqa: E402
from wyckoff.paper.store import PaperStore  # noqa: E402
from wyckoff.sealed import SecretStore  # noqa: E402
from wyckoff.web.auth import Auth  # noqa: E402
from wyckoff.web.store import Settings, database  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
USER = "demo@example.test"
CAPITAL = 100_000_000
CREATED = datetime(2026, 1, 26, 9, 0, tzinfo=TZ)
FPT_QTY = 1400
MARGIN_OWN = 68_000_000      # tiền của tài khoản cho lệnh FPT, phần còn lại là vay (không quá 1:1)


@dataclass
class Trade:
    symbol: str
    side: str
    qty: int
    day: str            # ngày khớp (giá đóng cửa ngày đó)
    placed: str         # giờ đặt HH:MM
    filled: str         # giờ khớp HH:MM
    tag: str | None = None
    margin: bool = False
    price: float | None = None   # None: giá đóng cửa


TRADES = [
    Trade("FPT", "buy", FPT_QTY, "2026-01-29", "09:12", "10:24", "wyckoff_support", margin=True),
    Trade("STB", "buy", 300, "2026-10-15", "09:20", "09:41", "wyckoff_support"),
    Trade("STB", "sell", 300, "2026-11-20", "13:05", "13:32", "take_profit"),
    Trade("HPG", "buy", 100, "2026-11-25", "13:20", "13:27", "practice"),
    Trade("MSN", "buy", 200, "2026-11-19", "09:28", "09:33", "experiment"),
    Trade("VRE", "buy", 300, "2026-11-26", "11:05", "11:11", "wyckoff_support"),
    Trade("VNM", "buy", 100, "2026-12-02", "10:08", "10:10", "practice"),
    Trade("MSN", "sell", 200, "2026-11-25", "14:05", "14:09", "cut_loss"),
]
# Lệnh không khớp cho Sổ lệnh: (mã, chiều, giá, khối lượng, ngày, giờ đặt, giờ hủy, lý do hủy)
CANCELED = [
    ("HPG", "buy", 20.0, 1000, "2026-11-25", "09:02", "09:40", None),
    ("VNM", "buy", 53.7, 100, "2026-12-02", "10:04", "10:08", "modified"),
]
RULES = [
    ("HPG", "loss_pct", 10.0, "loss"), ("HPG", "profit_pct", 15.0, "profit"), ("HPG", "below_sma_fast", -5.0, "loss"),
    ("VNM", "loss_pct", 5.0, "loss"), ("VNM", "profit_pct", 10.0, "profit"),
    ("FPT", "loss_pct", 8.0, "loss"),
]
# Danh mục tự tạo ở Bảng giá (tên, mã)
LISTS = [("Ngân hàng", ["VCB", "BID", "CTG", "TCB", "MBB", "STB"])]


def closes(symbol: str) -> pd.Series:
    d = pd.read_csv(ROOT / "cache" / f"{symbol}_1D.csv", index_col=0)
    return d["close"]


def at(day: str, hm: str) -> datetime:
    h, m = (int(x) for x in hm.split(":"))
    return datetime.combine(date.fromisoformat(day), time(h, m), TZ)


def iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def tick(p: float) -> float:
    return round(round(p / 0.05) * 0.05, 2)


def band(symbol: str, day: str) -> tuple[float, float, float]:
    c = closes(symbol)
    ref = float(c[c.index < day].iloc[-1])
    return ref, tick(ref * 0.93), tick(ref * 1.07)


def set_admin(db: Database, auth: Auth, on: bool, creds: Path) -> None:
    with db.connect(write=True) as c:
        c.execute("UPDATE accounts SET role = ? WHERE login = ?", ("admin" if on else "user", USER))
    account = auth.account_by_login(USER)
    secrets = SecretStore(db, USER).for_user(USER)
    data = json.loads(creds.read_text(encoding="utf-8")) if creds.exists() else {}
    if on:
        secret = mfa_lib.new_secret()
        secrets.put(mfa_lib.SECRET_KIND, secret)
        if account.mfa:
            auth.mfa_disable(account.id)
        auth.mfa_enable(account, mfa_lib.step_at(datetime.now().timestamp()) - 2, [])
        data.setdefault("paid", {})["totp"] = secret
    else:
        auth.mfa_disable(account.id)
        secrets.delete(mfa_lib.SECRET_KIND)
        data.get("paid", {}).pop("totp", None)
    if data:
        creds.write_text(json.dumps(data, indent=2), encoding="utf-8")
    print(f"{USER}: role {'admin' if on else 'user'}, hai lớp {'bật (khóa ghi vào ' + str(creds) + ')' if on else 'tắt'}")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--admin", choices=["on", "off"])
    ap.add_argument("--creds", default=str(ROOT / "output" / "ui-demo.json"), help="file tài khoản thử của seed_demo.py")
    args = ap.parse_args()

    s = Settings()
    host = (s.database_url or "").split("@")[-1].split("/")[0].split(":")[0]
    if host not in {"localhost", "127.0.0.1", "::1"}:
        print("Chỉ chạy với Postgres trên máy này.", file=sys.stderr)
        return 2
    db = database(s)
    cfg = load_paper_config()
    holidays = load_holidays()
    auth = Auth(s.auth_user, s.auth_password_hash, db)
    if auth.account_by_login(USER) is None:
        print("Chưa có tài khoản thử: chạy scripts/seed_demo.py trước.", file=sys.stderr)
        return 2
    if args.admin:
        set_admin(db, auth, args.admin == "on", Path(args.creds))
        return 0

    # Mô phỏng sổ cái để in tỷ lệ ký quỹ dự kiến (cùng công thức wyckoff/paper/margin.py)
    ledger: list[tuple[datetime, str, int, str | None]] = [(CREATED, "capital", CAPITAL, None)]
    fills = []
    for t in sorted(TRADES, key=lambda t: (t.day, t.filled)):      # id lệnh tăng theo thời gian như khi đặt thật
        price = t.price or float(closes(t.symbol)[t.day])
        when = at(t.day, t.filled)
        if t.side == "buy":
            value, fee = buy_cost_vnd(price, t.qty, cfg)
            own = MARGIN_OWN if t.margin else value + fee           # phần tiền của tài khoản cho lệnh Margin
            draw = max(0, value + fee - own) if t.margin else 0
            rows = ([(when, mg.DRAW, draw, t.symbol)] if draw else []) + [(when, "buy", -value, None), (when, "fee", -fee, None)]
        else:
            value, fee, tax = sell_proceeds_vnd(price, t.qty, cfg)
            rows = [(when, "sell", value, None), (when, "fee", -fee, None), (when, "tax", -tax, None)]
        fills.append((t, price, when, rows))
        ledger.extend(rows)
    # Lãi vay từng ngày tới hết hôm qua: dư nợ cuối ngày × lãi năm / 365, thiếu tiền thì giải ngân thêm
    interest = []
    first = min(d for d, k, _, _ in ledger if k == mg.DRAW).date()
    today = datetime.now(TZ).date()
    day = first
    while day < today:
        stamp = datetime.combine(day, time(23, 59, 59), TZ)
        debt = sum(a for d, k, a, _ in ledger + interest if k in mg.DEBT_KINDS and d <= stamp)
        amount = mg.daily_interest(debt, cfg)
        if amount:
            cash = sum(a for d, k, a, _ in ledger + interest if d <= stamp)
            short = max(0, amount - max(0, cash))
            if short:
                interest.append((stamp, mg.DRAW, short, None))
            interest.append((stamp, mg.INTEREST, -amount, None))
        day += timedelta(days=1)
    all_rows = ledger + interest
    cash = sum(a for _, _, a, _ in all_rows)
    debt = sum(a for _, k, a, _ in all_rows if k in mg.DEBT_KINDS)
    holdings: dict[str, int] = {}
    for t in TRADES:
        holdings[t.symbol] = holdings.get(t.symbol, 0) + (t.qty if t.side == "buy" else -t.qty)
    last = {sym: float(closes(sym).iloc[-1]) for sym in holdings}
    stock = sum(round(q * last[sym] * 1000) for sym, q in holdings.items() if q)
    marg = sum(round(q * last[sym] * 1000) for sym, q in holdings.items() if q and mg.marginable(sym, cfg))
    nav = cash + stock - debt
    rtt = nav / marg * 100
    print(f"Tiền {cash:,} · cổ phiếu {stock:,} · dư nợ {debt:,} · lãi đã tính {-sum(a for _, k, a, _ in interest if k == mg.INTEREST):,}")
    print(f"NAV {nav:,} · M {marg:,} · Rtt {rtt:.1f}% ({mg.status_of(rtt, cfg)}; Call {cfg.margin_call_pct}%, giải chấp {cfg.margin_force_pct}%)")
    if args.dry_run:
        return 0

    # Văn bản pháp lý có phiên bản mới thì tài khoản thử phải đồng ý lại (như seed_demo.py), không thì trang chuyển sang /dong-y
    consents = ConsentStore(db, load_docs(s.legal_operator, s.legal_contact), now=lambda: datetime.now(TZ))
    consents.accept(USER, {d.slug: d.version for d in consents.docs.values()})
    store = PaperStore(db, USER, cfg, holidays).for_user(USER)
    acc = store.reset(datetime.now(TZ))
    aid = acc.id
    with db.connect(write=True) as c:
        c.execute("DELETE FROM paper_ledger WHERE account_id = ?", (aid,))
        c.execute("UPDATE paper_accounts SET capital = ?, created = ? WHERE id = ?", (CAPITAL, iso(CREATED), aid))
        c.execute("INSERT INTO paper_ledger (account_id, user_key, at, kind, amount) VALUES (?, ?, ?, ?, ?)",
                  (aid, USER, iso(CREATED), "capital", CAPITAL))
        for t, price, when, rows in fills:
            ref, floor, ceil = band(t.symbol, t.day)
            placed = at(t.day, t.placed)
            oid = c.insert(
                "INSERT INTO paper_orders (account_id, user_key, symbol, exchange, side, kind, price, quantity, filled, "
                "status, reason, ref_price, floor_price, ceiling_price, session_date, not_before, placed_at, closed_at, "
                "reason_tag, live_until, use_margin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (aid, USER, t.symbol, "HOSE", t.side, "LO", price, t.qty, t.qty, "filled", "", ref, floor, ceil, t.day,
                 iso(placed), iso(placed), iso(when), t.tag, iso(when), t.margin))
            value = next(abs(a) for _, k, a, _ in rows if k in ("buy", "sell"))
            fee = next(-a for _, k, a, _ in rows if k == "fee")
            tax = next((-a for _, k, a, _ in rows if k == "tax"), 0)
            available = settle_at(date.fromisoformat(t.day), holidays)
            fid = c.insert(
                "INSERT INTO paper_fills (order_id, account_id, user_key, symbol, side, quantity, price, value, fee, tax, "
                "filled_at, session_date, available_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (oid, aid, USER, t.symbol, t.side, t.qty, price, value, fee, tax, iso(when), t.day, iso(available)))
            c.executemany("INSERT INTO paper_ledger (account_id, user_key, at, kind, amount, order_id, fill_id, symbol) "
                          "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                          [(aid, USER, iso(d), k, a, oid, fid, sym) for d, k, a, sym in rows])
        for sym, side, price, qty, day_s, placed_s, cancel_s, reason in CANCELED:
            ref, floor, ceil = band(sym, day_s)
            placed, canceled = at(day_s, placed_s), at(day_s, cancel_s)
            c.execute(
                "INSERT INTO paper_orders (account_id, user_key, symbol, exchange, side, kind, price, quantity, filled, "
                "status, reason, ref_price, floor_price, ceiling_price, session_date, not_before, placed_at, canceled_at, "
                "closed_at, reason_tag, live_until, use_margin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (aid, USER, sym, "HOSE", side, "LO", price, qty, 0, "canceled", reason or "", ref, floor, ceil, day_s,
                 iso(placed), iso(placed), iso(canceled), iso(canceled), "practice", iso(canceled), False))
        for d, k, a, sym in interest:
            c.execute("INSERT INTO paper_ledger (account_id, user_key, at, kind, amount, symbol) VALUES (?, ?, ?, ?, ?, ?)",
                      (aid, USER, iso(d), k, a, sym))
        day = first
        while day < today:
            stamp = datetime.combine(day, time(23, 59, 59), TZ)
            debt_d = sum(a for d, k, a, _ in all_rows if k in mg.DEBT_KINDS and d <= stamp)
            c.execute("INSERT INTO paper_margin_interest (account_id, user_key, day, debt, amount) VALUES (?, ?, ?, ?, ?)",
                      (aid, USER, day.isoformat(), debt_d, mg.daily_interest(debt_d, cfg)))
            day += timedelta(days=1)
        now = iso(datetime.now(TZ))
        for sym, kind, value, side in RULES:
            c.execute("INSERT INTO paper_rules (account_id, user_key, symbol, kind, value, side, created) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?)", (aid, USER, sym, kind, value, side, now))
    lists = ListStore(db, USER).for_user(USER)
    for old in lists.all():
        if any(old.name == name for name, _ in LISTS):
            lists.delete(old.id)
    for name, symbols in LISTS:
        made = lists.create(name, now)
        for sym in symbols:
            lists.add_symbol(made.id, sym, now)
    print(f"Đã dựng tài khoản giả lập #{aid} của {USER}: {len(fills)} lệnh khớp, {len(CANCELED)} lệnh hủy, "
          f"{len(interest)} dòng lãi vay, {len(RULES)} quy tắc.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
