"""Tài khoản thử cho test giao diện (roadmap #67, docs/ui-tests.md). Chỉ chạy với Postgres trên máy này.

    python scripts/seed_demo.py --dry-run                 # in việc sẽ làm, không ghi
    python scripts/seed_demo.py --out output/ui-demo.json # tạo (hoặc làm mới) hai tài khoản, ghi mật khẩu vào file

Tạo hai tài khoản email đi qua đúng đường của người dùng thật (mã mời, xác minh email, đồng ý điều khoản):

- `demo@example.test`: gói tháng (hạng `paid`); Nắm giữ có mã DEMO kèm hai quy tắc bán; một vị thế giả định ở trang
  Kiểm tra quy tắc bán. Chạy lại thì đưa dữ liệu của tài khoản này về đúng trạng thái trên.
- `free@example.test`: không có gói, dùng để kiểm tra thẻ Cần gói dịch vụ.

Chỉ dùng mã DEMO (dữ liệu tổng hợp, `wyckoff/synthetic.py`). Mật khẩu sinh ngẫu nhiên mỗi lần chạy, chỉ ghi vào file
`--out`, không in ra màn hình. Từ chối chạy khi `WYCKOFF_DATABASE_URL` không trỏ tới localhost, 127.0.0.1 hoặc ::1, và
khi máy chủ chưa bật đăng nhập (`WYCKOFF_AUTH_USER`, `WYCKOFF_AUTH_PASSWORD_HASH`).
"""
from __future__ import annotations

import argparse
import json
import secrets
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.billing import BillingStore, load_plans  # noqa: E402
from wyckoff.db import Database, DatabaseConfigError, DatabaseError  # noqa: E402
from wyckoff.forward_test import ForwardTestStore  # noqa: E402
from wyckoff.legal import ConsentStore, load_docs  # noqa: E402
from wyckoff.paper.calendar import load_holidays  # noqa: E402
from wyckoff.paper.settings import load_paper_config  # noqa: E402
from wyckoff.paper.store import PaperStore  # noqa: E402
from wyckoff.portfolio import Holding, PortfolioStore, Rule  # noqa: E402
from wyckoff.web.auth import Account, Auth  # noqa: E402
from wyckoff.web.store import Settings, database  # noqa: E402

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
PAID_EMAIL = "demo@example.test"
FREE_EMAIL = "free@example.test"
SYMBOL = "DEMO"
PLAN_ID = "month"

# Dữ liệu DEMO cố định từ 02/01/2023 tới 24/10/2023, đóng cửa cuối 85,2
HOLDING = Holding(SYMBOL, quantity=1000, cost=70.0, bought_on="2023-06-01")
HOLDING_RULES = [("profit_pct", 10.0, "profit"), ("loss_pct", 8.0, "loss")]
POSITION = {"quantity": 500, "buy_price": 72.0, "buy_date": "2023-06-01"}
POSITION_RULES = [("profit_pct", 15.0, "profit")]


def local_only(url: str) -> str | None:
    """Lỗi nếu database không nằm trên máy này, ngược lại None."""
    host = (urlsplit(url).hostname or "").lower()
    if host not in LOCAL_HOSTS:
        return f"Chỉ chạy với Postgres trên máy này (localhost, 127.0.0.1, ::1); WYCKOFF_DATABASE_URL đang trỏ tới {host or 'không rõ'}."
    return None


def new_password() -> str:
    return "Ui-" + secrets.token_urlsafe(18)


def ensure_account(auth: Auth, email: str, password: str) -> Account:
    """Tài khoản đã xác minh với mật khẩu mới; có rồi thì chỉ đặt lại mật khẩu (đăng xuất phiên cũ)."""
    account = auth.account_by_email(email)
    if account is None:
        code = auth.create_invite(max_uses=1, days=1, note="seed_demo (#67)", email=email)
        account, _ = auth.signup(email, password, code)
        verified = auth.verify_email(auth.issue_token(account, "verify"))
        assert verified is not None
        return verified
    reset = auth.reset_password(auth.issue_token(account, "reset"), password)
    assert reset is not None
    return reset


def seed_paid_data(db: Database, owner: str, user: str) -> None:
    """Đưa danh mục, quy tắc, chốt, mua thêm và vị thế giả định của tài khoản thử về trạng thái ban đầu."""
    portfolio = PortfolioStore(db, owner, owner).for_user(user)
    for closed in portfolio.closed():
        portfolio.reopen(closed.id)
    for h in portfolio.list():
        portfolio.delete(h.symbol)
    for rule_set in portfolio.rule_sets():
        portfolio.delete_rule_set(rule_set.id)
    portfolio.add(HOLDING)
    for kind, value, side in HOLDING_RULES:
        portfolio.add_rule(SYMBOL, kind, value, side)

    forward = ForwardTestStore(db, owner).for_user(user)
    for p in forward.list():
        forward.delete(p.id)
    rules = [Rule(0, SYMBOL, kind, value, side) for kind, value, side in POSITION_RULES]
    forward.add(SYMBOL, created=datetime.now(TZ).isoformat(timespec="seconds"), rules=rules, **POSITION)

    # Đầu tư giả lập (#85): tài khoản ảo mới 100 triệu, không lệnh; tài khoản cũ đóng lại, lịch sử vẫn giữ
    PaperStore(db, owner, load_paper_config(), load_holidays()).for_user(user).reset(datetime.now(TZ))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Tài khoản thử cho test giao diện (#67), chỉ Postgres trên máy này")
    p.add_argument("--out", default="output/ui-demo.json", help="file ghi email và mật khẩu (mặc định output/ui-demo.json)")
    p.add_argument("--dry-run", action="store_true", help="chỉ in việc sẽ làm, không ghi")
    args = p.parse_args()

    s = Settings()
    if not s.database_url:
        print("Thiếu WYCKOFF_DATABASE_URL (docs/database.md).", file=sys.stderr)
        return 2
    problem = local_only(s.database_url)
    if problem:
        print(problem, file=sys.stderr)
        return 2
    if not s.auth_user or not s.auth_password_hash:
        print("Máy chủ chưa bật đăng nhập: đặt WYCKOFF_AUTH_USER, WYCKOFF_AUTH_PASSWORD_HASH (scripts/set_password.py).",
              file=sys.stderr)
        return 2

    print(f"{PAID_EMAIL}: gói {PLAN_ID}, Nắm giữ {SYMBOL} {HOLDING.quantity} cp giá vốn {HOLDING.cost:g} "
          f"({len(HOLDING_RULES)} quy tắc), 1 vị thế giả định, tài khoản Đầu tư giả lập mới")
    print(f"{FREE_EMAIL}: không gói")
    if args.dry_run:
        print("--dry-run: không ghi.")
        return 0

    try:
        db = database(s)
        db.check()
    except (DatabaseConfigError, DatabaseError) as exc:
        print(f"Không kết nối được database: {type(exc).__name__}.", file=sys.stderr)
        return 2
    auth = Auth(s.auth_user, s.auth_password_hash, db)
    now = lambda: datetime.now(TZ)  # noqa: E731
    consents = ConsentStore(db, load_docs(s.legal_operator, s.legal_contact), now=now)
    billing = BillingStore(db, now=now)
    plan = next(pl for pl in load_plans(s.plans_path) if pl.id == PLAN_ID)

    creds = {}
    for email in (PAID_EMAIL, FREE_EMAIL):
        password = new_password()
        account = ensure_account(auth, email, password)
        consents.accept(account.login, {d.slug: d.version for d in consents.docs.values()})
        creds[email] = password
    if not billing.has_active_plan(PAID_EMAIL):
        billing.grant(PAID_EMAIL, plan, source="manual")
    seed_paid_data(db, auth.user, PAID_EMAIL)

    out = Path(args.out)
    if not out.is_absolute():
        out = ROOT / out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"paid": {"email": PAID_EMAIL, "password": creds[PAID_EMAIL]},
                               "free": {"email": FREE_EMAIL, "password": creds[FREE_EMAIL]}}, indent=2), encoding="utf-8")
    print(f"Đã ghi tài khoản thử vào {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
