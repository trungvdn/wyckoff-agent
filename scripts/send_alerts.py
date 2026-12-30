"""Cảnh báo sau phiên qua Telegram và email: cập nhật giá, kiểm tra quy tắc bán, báo khi có thay đổi (docs/alerts.md).

Chạy trên máy có nguồn dữ liệu, sau 15:00, hoặc trên VM Azure bằng `exec api ... --no-update` trên giá do máy cá nhân đẩy lên
(deploy/wyckoff-alerts.timer, docs/alerts.md#trên-vm-azure). Mỗi tài khoản nhận cảnh báo danh mục của mình ở kênh họ đã bật (#44). Tài khoản không có gói mở tính năng danh mục
(#36, `portfolio` trong `tiers` của config/plans.yaml) thì không nhận phần Nắm giữ; dữ liệu và cài đặt của họ vẫn giữ. Vị thế giả định
đạt quy tắc lần đầu (#64, trang Giả lập mua bán, mọi gói) được báo thêm một lần nếu công tắc của người dùng đang bật.

    python scripts/send_alerts.py                       # chạy một lượt cho mọi tài khoản có kênh nhận
    python scripts/send_alerts.py --dry-run             # in tin của từng tài khoản, không gửi, không lưu trạng thái đã báo
    python scripts/send_alerts.py --dry-run --no-update # như trên, không tải giá
    python scripts/send_alerts.py --test                # gửi một tin thử
    python scripts/send_alerts.py --chat-id             # xem chat ID sau khi đã nhắn cho bot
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

from wyckoff.account_notices import plan_notices  # noqa: E402
from wyckoff.alert_channels import ChannelStore, sync_telegram_links, user_channels  # noqa: E402
from wyckoff.alerts import (AlertSendError, TelegramSender, load_env_file, near_default, run_alerts,  # noqa: E402
                            telegram_bot_from_env, telegram_from_env)
from wyckoff.alerts import forward_lines, paper_lines  # noqa: E402
from wyckoff.forward_test import ForwardTestStore  # noqa: E402
from wyckoff.ltsr.alerts import check_ltsr  # noqa: E402
from wyckoff.ltsr.telegram import LtsrAlertStore, send_ltsr  # noqa: E402
from wyckoff.notifications import NotificationStore  # noqa: E402
from wyckoff import telemetry  # noqa: E402
from wyckoff.paper.calendar import load_holidays  # noqa: E402
from wyckoff.paper.exits import note_met, unalerted  # noqa: E402
from wyckoff.paper.settings import load_paper_config  # noqa: E402
from wyckoff.paper.store import PaperStore  # noqa: E402
from wyckoff.portfolio import LOCAL_USER, PortfolioStore  # noqa: E402
from wyckoff.reading_plans import ReadingPlanStore, check_plans  # noqa: E402
from wyckoff.financials import DEMO_SYMBOL, FinancialStore, financial_view  # noqa: E402
from wyckoff.theses import ThesisStore, check_theses  # noqa: E402
from wyckoff.scanner import engine_id  # noqa: E402
from wyckoff.watchlist import WatchlistStore  # noqa: E402

logger = logging.getLogger("send_alerts")


def _sender() -> TelegramSender | None:
    token, chat_id = os.environ.get("TELEGRAM_BOT_TOKEN", ""), os.environ.get("TELEGRAM_CHAT_ID", "")
    return TelegramSender(token, chat_id) if token and chat_id else None


STATUS_TEXT = {"quiet": "Không có gì mới.", "no_holdings": "Danh mục trống, không có vị thế giả định mới đạt quy tắc.",
               "dry_run": "Không có gì mới."}


def run_once(*, dry_run: bool, no_update: bool) -> int:
    # Nhập muộn: các lệnh --test, --chat-id không cần tới phần phân tích
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from wyckoff.access import AccessPolicy, load_tiers
    from wyckoff.billing import BillingStore, load_plans
    from wyckoff.mailer import LogMailer, make_mailer
    from wyckoff.service import index_symbols
    from wyckoff.web.auth import Auth
    from wyckoff.web.store import AnalysisStore, Settings, database, load_app_config

    settings = Settings(no_llm=True)
    cfg = load_app_config(settings)
    db = database(settings)
    auth = Auth(settings.auth_user, settings.auth_password_hash, db, session_days=settings.auth_session_days)
    # Chủ hệ thống: admin trong .env, hoặc `local` khi chưa bật đăng nhập. Chat TELEGRAM_CHAT_ID trong .env chỉ là của họ
    owner = auth.user if auth.enabled else LOCAL_USER
    if auth.enabled:
        users = [(a.login, a.email if a.email and a.verified_at else None) for a in auth.accounts() if a.active]
    else:
        users = [(LOCAL_USER, None)]
    roles = {a.login: a.role for a in auth.accounts()} if auth.enabled else {}
    tz = ZoneInfo(cfg.data.timezone)
    access = AccessPolicy(load_tiers(settings.plans_path), load_plans(settings.plans_path, include_disabled=True),
                          BillingStore(db, now=lambda: datetime.now(tz)),
                          lambda u: not auth.enabled or u == owner or roles.get(u) == "admin")

    bot, env_sender = telegram_bot_from_env(), telegram_from_env()
    mailer = make_mailer(settings.smtp_host, settings.smtp_port, settings.smtp_user, settings.smtp_password,
                         settings.smtp_from, settings.smtp_security)
    channel_store = ChannelStore(db, owner, default_near=near_default())
    if bot is not None and not dry_run:
        try:   # hoàn tất các liên kết Telegram đang chờ trước khi gửi
            sync_telegram_links(bot, channel_store)
        except AlertSendError as exc:
            logger.warning("Không đọc được tin của bot: %s", exc)

    portfolios = PortfolioStore(db, owner, owner)
    forwards = ForwardTestStore(db, owner)
    papers = PaperStore(db, owner, load_paper_config(), load_holidays())
    paper_users = set(papers.user_keys())
    now = datetime.now(tz)
    # Kế hoạch của bạn (#106): tài khoản có gói mở `wyckoff_reading`; hết hạn thì giữ nguyên kế hoạch, không kiểm
    plan_store = ReadingPlanStore(db, owner)
    active = {login for login, _ in users}
    planners = {u: plan_store.for_user(u) for u in plan_store.users() if u in active and access.allows(u, "wyckoff_reading")}
    plan_symbols = {p.symbol for mine in planners.values() for p in mine.list()}
    # Mẫu hình LTSR (docs/ltsr.md): mã ở Theo dõi và Nắm giữ của tài khoản có gói mở `wyckoff_reading`. Chuông báo sáu trạng thái,
    # Telegram chỉ báo R, ST, C và bỏ mã đã tắt thông báo ở Nắm giữ
    watchlists = WatchlistStore(db, owner)
    ltsr_symbols: dict[str, set[str]] = {}
    ltsr_muted: dict[str, set[str]] = {}
    for login, _ in users:
        if access.allows(login, "wyckoff_reading"):
            mine = {w.symbol for w in watchlists.for_user(login).list()}
            if access.allows(login, "portfolio"):
                held_rows = portfolios.for_user(login).list()
                mine |= {h.symbol for h in held_rows}
                ltsr_muted[login] = {h.symbol for h in held_rows if not h.alerts_enabled}
            if settings.analysis_demo_only and not access.is_admin(login):   # admin xem được mọi mã, như trên web
                mine &= {DEMO_SYMBOL}
            if mine:
                ltsr_symbols[login] = mine
    jobs = []
    for login, email in users:
        prefs = channel_store.for_user(login).settings()
        # Hết hạn hoặc không có gói: không báo phần Nắm giữ, không đổi trạng thái đã báo của nó. Giả lập mua bán mở cho
        # mọi gói (#60) nên phần vị thế giả định (#64) vẫn báo nếu công tắc bật
        allowed = access.allows(login, "portfolio")
        holdings = portfolios.for_user(login)
        symbols = {h.symbol for h in holdings.list() if h.alerts_enabled} if allowed else set()
        ft = forwards.for_user(login) if prefs.forward_enabled else None
        ft_symbols = {p.symbol for p in ft.list() if p.sale is None} if ft is not None else set()
        # Đầu tư giả lập (#85): cùng công tắc với Giả lập mua bán, mọi gói; chỉ người đã mở tài khoản ảo
        pp = papers.for_user(login) if prefs.forward_enabled and login in paper_users else None
        if pp is not None:
            held = {s for s, p in pp.balance(now).positions.items() if p.quantity > 0}
            ft_symbols |= {r.symbol for r in pp.rules(now) if r.symbol in held}
        if not allowed and not ft_symbols and login not in planners:
            logger.info("Bỏ qua một tài khoản: gói không có cảnh báo danh mục, không có vị thế giả định cần báo")
            if dry_run:
                print(f"== {login}: bỏ qua, không có gói mở cảnh báo danh mục ==")
            continue
        channels = user_channels(prefs, bot=bot, env_sender=env_sender if login == owner else None,
                                 mailer=None if isinstance(mailer, LogMailer) else mailer, email=email)
        if channels or (dry_run and (symbols or ft_symbols or login in planners)):   # chạy thử: xem được cả tài khoản chưa có kênh nhận
            jobs.append((login, prefs, channels, holdings, symbols, allowed, ft, ft_symbols, pp))
    # Chuông thông báo (docs/notifications.md): quy tắc bán đạt của mọi tài khoản Tập luyện, không cần kênh nhận hay công
    # tắc; tin gói sắp hết hạn, đã hết hạn của mọi tài khoản
    bell: list[tuple[str, PaperStore]] = []
    bell_symbols: set[str] = set()
    for login in sorted(paper_users):
        mine = papers.for_user(login)
        held = {s for s, p in mine.balance(now).positions.items() if p.quantity > 0}
        ruled = {r.symbol for r in mine.rules(now)} & held
        if ruled:
            bell.append((login, mine))
            bell_symbols |= ruled
    if auth.enabled:
        plan_notices(NotificationStore(db, now=lambda: now), BillingStore(db, now=lambda: now),
                     [login for login, _ in users if not access.is_admin(login)], now, dry_run=dry_run)

    # Luận điểm ở Phân tích cơ bản (#100): chỉ ghi chuông, chỉ đọc database nên không cần kênh nhận hay giá mới
    thesis_store, reports = ThesisStore(db, owner), FinancialStore(db)
    thesis_users = [u for u in thesis_store.users() if u in active]
    thesis_news = thesis_errors = 0
    views: dict[str, dict] = {}   # mỗi mã đọc báo cáo một lần cho mọi tài khoản

    def quarter_view(symbol: str) -> dict:
        if symbol not in views:
            hidden = settings.analysis_demo_only and symbol != DEMO_SYMBOL   # trang cũng đang trả 403 cho mã này
            views[symbol] = {"available": False} if hidden else financial_view(reports.report(symbol))
        return views[symbol]

    for login in thesis_users:
        try:
            thesis_news += check_theses(thesis_store.for_user(login), quarter_view, now, dry_run=dry_run)
        except Exception as exc:  # noqa: BLE001 - một tài khoản lỗi không dừng job
            thesis_errors += 1
            logger.error("Không kiểm được luận điểm của một tài khoản: %s", type(exc).__name__)
    if thesis_users:
        print(f"Luận điểm ở Phân tích cơ bản: {thesis_news} tin mới ở {len(thesis_users)} tài khoản" + (" (chạy thử, không ghi)" if dry_run else ""))

    if not jobs and not bell and not planners and not ltsr_symbols:
        print("Chưa có tài khoản nào có kênh nhận: liên kết Telegram hoặc bật email trong Cài đặt thông báo, "
              "hoặc đặt TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID trong .env (docs/alerts.md).", file=sys.stderr)
        return 2

    wanted = set().union(bell_symbols, plan_symbols, *ltsr_symbols.values(), *(job[4] | job[7] for job in jobs))
    failed: set[str] = set()
    indices = index_symbols(cfg)
    if wanted and not no_update:   # tải giá một lần cho mọi tài khoản
        from sync_cache import update   # image API không có sync_cache.py: trên VM luôn chạy --no-update
        failed = set(update(sorted(wanted | indices), Path(settings.cache_dir), cfg))

    # Giá vừa được cập nhật ở trên: phần phân tích chỉ đọc cache, tránh gọi nguồn thêm lần nữa
    cfg = replace(cfg, data=replace(cfg.data, offline=True))
    store = AnalysisStore(settings, cfg, lambda: (None, "job cảnh báo không dùng LLM"))
    errors = thesis_errors
    # Kiểm kế hoạch trước: ghi chuông cho mọi tài khoản, kể cả chưa có kênh nhận; dòng chưa gửi được thì lần sau gửi lại
    fresh: dict[str, list[str]] = {}
    for login, mine in planners.items():
        try:
            fresh[login] = check_plans(mine, lambda s: store.get(s, "1D").view, engine_id(cfg), now, dry_run=dry_run)
        except Exception as exc:  # noqa: BLE001 - một tài khoản lỗi không dừng job
            errors += 1
            logger.error("Không kiểm được kế hoạch của một tài khoản: %s", type(exc).__name__)
    if planners:
        print(f"Kế hoạch của bạn: {sum(map(len, fresh.values()))} tin mới ở {len(planners)} tài khoản" + (" (chạy thử, không ghi)" if dry_run else ""))
    ltsr_news = ltsr_sent = 0
    for login, mine in ltsr_symbols.items():
        try:
            found = check_ltsr(NotificationStore(db, login, now=lambda: now), mine, lambda s: store.get(s, "1D").ltsr, dry_run=dry_run)
            ltsr_news += len(found)
            if dry_run:
                for n in found:
                    print(f"[LTSR] {login}: {n['title']}. {n['body']}")
        except Exception as exc:  # noqa: BLE001 - một tài khoản lỗi không dừng job
            errors += 1
            logger.error("Không xét được mẫu hình LTSR của một tài khoản: %s", type(exc).__name__)
        telegram = next((ch for ch in user_channels(channel_store.for_user(login).settings(), bot=bot, env_sender=env_sender if login == owner else None,
                                                    mailer=None, email=None) if ch.name == "telegram"), None)
        try:
            text = send_ltsr(LtsrAlertStore(db, login), mine - ltsr_muted.get(login, set()), lambda s: store.get(s, "1D").ltsr,
                             telegram.send if telegram else None, now, dry_run=dry_run)
            if text and dry_run:
                print(f"== {login} (LTSR, {'telegram' if telegram else 'chưa liên kết Telegram'}) ==\n{text}")
            ltsr_sent += text is not None and not dry_run
        except Exception as exc:  # noqa: BLE001 - gửi lỗi thì mốc vẫn là chưa gửi, lần sau gửi lại
            errors += 1
            logger.error("Không gửi được tin LTSR cho một tài khoản: %s", exc if isinstance(exc, AlertSendError) else type(exc).__name__)
    if ltsr_symbols:
        print(f"Mẫu hình LTSR: {ltsr_news} tin chuông, {ltsr_sent} tin Telegram ở {len(ltsr_symbols)} tài khoản" + (" (chạy thử, không ghi)" if dry_run else ""))
    for login, prefs, channels, holdings, symbols, allowed, ft, ft_symbols, pp in jobs:
        names = ", ".join(ch.name for ch in channels) or "chưa có kênh nhận"
        if len(jobs) > 1 or dry_run:
            print(f"== {login} ({names}) ==")
        problems = [f"{s}: không cập nhật được giá" for s in sorted(failed & ((symbols | indices) if allowed else ft_symbols))]
        lines, alerted, ft_as_of = [], [], None
        if ft is not None and ft_symbols:
            # Quét như khi mở trang (lưu tiến độ và tín hiệu, là bộ nhớ đệm), rồi lấy tín hiệu chưa báo
            rows = store.forward_tester().rows(ft.list(), ft)
            ft_as_of = max((r["as_of"] for r in rows if r.get("as_of")), default=None)
            pending = ft.unalerted_signals()
            lines = forward_lines([(sym, sig) for _, sym, sig in pending])
            alerted = [pid for pid, *_ in pending]
        paper, paper_marks, paper_account = [], [], None
        if pp is not None:
            tester = store.forward_tester()
            paper_account, hits, paper_marks = unalerted(pp, now, tester.load_bars, tester.catalog, tester.sma_periods)
            paper = paper_lines(hits)
            ft_as_of = max([ft_as_of or "", *(h[3] or "" for h in hits)]) or None
        waiting = planners[login].unsent(now) if login in planners else []
        plan_lines = [line for _, line in waiting] + (fresh.get(login, []) if dry_run else [])
        if plan_lines and ft_as_of is None:
            ft_as_of = max((p.state["as_of"] for p in planners[login].list()), default=None)
        view = store.portfolio(holdings) if allowed else {"rows": []}
        try:
            result = run_alerts(view, holdings, None, channels=channels, dry_run=dry_run,
                                include_near=prefs.near_enabled, extra_problems=problems, forward=lines, forward_as_of=ft_as_of,
                                paper=paper, plans=plan_lines)
        except AlertSendError as exc:   # lỗi của một tài khoản không dừng các tài khoản khác; lần sau gửi lại
            errors += 1
            logger.error("Không gửi được cho một tài khoản (%s): %s", names, exc)
            print(f"Không gửi được: {exc}", file=sys.stderr)
            continue
        if result.status == "sent" and alerted:   # chỉ đánh dấu sau khi gửi được; chạy thử không đánh dấu
            ft.mark_alerted(alerted)
        if result.status == "sent" and paper_marks and pp is not None and paper_account is not None:
            pp.mark_alerted(paper_account, paper_marks, now.date())
        if result.status == "sent" and waiting:
            planners[login].mark_sent([i for i, _ in waiting], now)
        if result.status == "sent" and not dry_run:
            telemetry.track_event("alert_received", login, channels=len(channels))   # bước cuối hành trình beta; chỉ đếm
        logger.info("Kết quả (%s): %s", names, result.status)
        print(result.text or STATUS_TEXT.get(result.status, result.status))
    if bell:
        tester = store.forward_tester()
        met = 0
        for login, mine in bell:
            try:
                met += note_met(mine, now, tester.load_bars, tester.catalog, tester.sma_periods, dry_run=dry_run)
            except Exception as exc:  # noqa: BLE001 - chuông của một tài khoản lỗi không dừng job
                errors += 1
                logger.error("Không ghi được chuông quy tắc của một tài khoản: %s", exc)
        print(f"Chuông thông báo: {met} quy tắc bán đang đạt ở {len(bell)} tài khoản giả lập"
              + (" (chạy thử, không ghi)" if dry_run else ""))
    if not jobs:
        print("Chưa có tài khoản nào có kênh nhận: liên kết Telegram hoặc bật email trong Cài đặt thông báo, "
              "hoặc đặt TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID trong .env (docs/alerts.md).", file=sys.stderr)
        return 2
    return 1 if errors else 0


def log_path() -> Path:
    """Nhật ký nằm trong WYCKOFF_OUT_DIR: mặc định output/; trong image API là /data/output vì /app chỉ đọc với user app."""
    return Path(os.environ.get("WYCKOFF_OUT_DIR") or "output") / "alerts.log"


def main() -> int:
    p = argparse.ArgumentParser(description="Cảnh báo sau phiên qua Telegram")
    p.add_argument("--dry-run", action="store_true", help="in tin nhắn, không gửi, không lưu trạng thái")
    p.add_argument("--no-update", action="store_true", help="không tải giá, dùng dữ liệu đang có")
    p.add_argument("--test", action="store_true", help="gửi một tin thử")
    p.add_argument("--chat-id", action="store_true", help="in chat ID của các cuộc trò chuyện vừa nhắn cho bot")
    args = p.parse_args()

    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    os.chdir(ROOT)   # Task Scheduler chạy từ thư mục khác; đường dẫn dữ liệu tính từ gốc dự án
    # Khóa từ file mount vào /run/secrets (VM Azure, Key Vault) trước .env, như serve.py; không có thư mục thì bỏ qua
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    log = log_path()
    log.parent.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    from wyckoff.logredact import install as redact_logs
    redact_logs()   # che khóa bí mật nếu lỡ lọt vào log (#21)

    try:
        if args.chat_id:
            token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
            if not token:
                print("Thiếu TELEGRAM_BOT_TOKEN trong .env.", file=sys.stderr)
                return 2
            chats = TelegramSender(token, "").recent_chats()
            print("\n".join(f"{cid}  {name}" for cid, name in chats) or "Chưa thấy tin nhắn nào. Hãy nhắn một tin cho bot rồi chạy lại.")
            return 0
        if args.test:
            send = _sender()
            if send is None:
                print("Thiếu TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID trong .env.", file=sys.stderr)
                return 2
            send.send("Paper2Pro: tin thử, cảnh báo đã kết nối.")
            print("Đã gửi tin thử.")
            return 0
        return run_once(dry_run=args.dry_run, no_update=args.no_update)
    except AlertSendError as exc:
        logger.error("%s", exc)
        print(f"Không gửi được: {exc}", file=sys.stderr)
        return 1
    except Exception:
        logger.exception("Job cảnh báo lỗi")
        raise


if __name__ == "__main__":
    raise SystemExit(main())
