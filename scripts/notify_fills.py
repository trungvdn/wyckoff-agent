"""Báo lệnh DNSE khớp qua Telegram và email (#75, docs/alerts.md#lệnh-dnse-khớp).

Chạy theo lịch 2 phút một lần trong giờ giao dịch (deploy/wyckoff-fills.timer trên VM, Task Scheduler trên Windows). Mỗi
tài khoản đã bật "Báo lệnh khớp DNSE" ở trang Thông báo và đã kết nối DNSE được hỏi sổ lệnh trong ngày bằng key của chính
họ (chỉ lệnh đọc, không cần OTP). Tin chỉ có mã, chiều, loại (khớp một phần, khớp hết, bị từ chối) và giờ.

    python scripts/notify_fills.py              # một lượt; ngoài 09:00–15:05 thứ Hai–Sáu thì thoát, không gọi DNSE
    python scripts/notify_fills.py --dry-run    # in tin của từng tài khoản, không gửi, không đánh dấu đã báo
    python scripts/notify_fills.py --any-time   # bỏ qua khung giờ (thử trên Sandbox)
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

logger = logging.getLogger("notify_fills")


def run_once(*, dry_run: bool, any_time: bool) -> int:
    from wyckoff.access import AccessPolicy, load_tiers
    from wyckoff.alert_channels import ChannelStore, user_channels
    from wyckoff.alerts import near_default, telegram_bot_from_env, telegram_from_env
    from wyckoff.billing import BillingStore, load_plans
    from wyckoff.broker import BrokerStore
    from wyckoff.dnse_trading import DnseTradingClient, parse_orders
    from wyckoff.fill_notices import VN_TZ, Account, FillNoticeStore, in_session, run_fill_notices
    from wyckoff.mailer import LogMailer, make_mailer
    from wyckoff.portfolio import LOCAL_USER
    from wyckoff.sealed import SecretStore
    from wyckoff.web.auth import Auth
    from wyckoff.web.store import Settings, database

    now = datetime.now(timezone.utc)
    if not any_time and not in_session(now):
        print("Ngoài giờ giao dịch (09:00–15:05 thứ Hai–Sáu): không hỏi DNSE.")
        return 0

    settings = Settings(no_llm=True)
    db = database(settings)
    auth = Auth(settings.auth_user, settings.auth_password_hash, db, session_days=settings.auth_session_days)
    owner = auth.user if auth.enabled else LOCAL_USER
    if auth.enabled:
        users = [(a.login, a.email if a.email and a.verified_at else None) for a in auth.accounts() if a.active]
    else:
        users = [(LOCAL_USER, None)]
    roles = {a.login: a.role for a in auth.accounts()} if auth.enabled else {}
    access = AccessPolicy(load_tiers(settings.plans_path), load_plans(settings.plans_path, include_disabled=True),
                          BillingStore(db, now=lambda: datetime.now(VN_TZ)),
                          lambda u: not auth.enabled or u == owner or roles.get(u) == "admin")

    bot, env_sender = telegram_bot_from_env(), telegram_from_env()
    mailer = make_mailer(settings.smtp_host, settings.smtp_port, settings.smtp_user, settings.smtp_password,
                         settings.smtp_from, settings.smtp_security)
    channels_store = ChannelStore(db, owner, default_near=near_default())
    brokers = BrokerStore(db, owner, SecretStore(db, owner))

    accounts = []
    for login, email in users:
        prefs = channels_store.for_user(login).settings()
        if prefs.fills_since is None or not access.allows(login, "broker"):
            continue
        broker = brokers.for_user(login)
        link, creds = broker.link(), broker.credentials()
        if link is None or creds is None:
            continue
        client = DnseTradingClient(creds[0].reveal(), creds[1].reveal(), settings.dnse_base_url)
        channels = user_channels(prefs, bot=bot, env_sender=env_sender if login == owner else None,
                                 mailer=None if isinstance(mailer, LogMailer) else mailer, email=email)
        accounts.append(Account(login, link.account_no, prefs.fills_since, channels,
                                lambda c=client, a=link.account_no: parse_orders(c.orders(a))))
    if not accounts:
        print("Không có tài khoản nào bật Báo lệnh khớp DNSE và đã kết nối DNSE.")
        return 0

    errors = 0
    for r in run_fill_notices(accounts, FillNoticeStore(db, owner), dry_run=dry_run, now=now):
        if dry_run or len(accounts) > 1:
            print(f"== {r.login} ==")
        if r.status == "error":
            errors += 1
            logger.error("Không báo được lệnh khớp cho một tài khoản: %s", r.message)
            print(f"Lỗi: {r.message}", file=sys.stderr)
        elif r.status == "no_channel":
            print("Chưa có kênh nhận: liên kết Telegram hoặc bật email ở trang Thông báo.")
        else:
            logger.info("Báo lệnh khớp: %s", r.status)
            print(r.text or "Không có lệnh mới khớp.")
    return 1 if errors else 0


def main() -> int:
    p = argparse.ArgumentParser(description="Báo lệnh DNSE khớp qua kênh cảnh báo (#75)")
    p.add_argument("--dry-run", action="store_true", help="in tin, không gửi, không đánh dấu đã báo")
    p.add_argument("--any-time", action="store_true", help="chạy cả ngoài giờ giao dịch")
    args = p.parse_args()

    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "alerts.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from wyckoff.logredact import install as redact_logs
    redact_logs()
    try:
        return run_once(dry_run=args.dry_run, any_time=args.any_time)
    except Exception:
        logger.exception("Job báo lệnh khớp lỗi")
        raise


if __name__ == "__main__":
    sys.exit(main())
