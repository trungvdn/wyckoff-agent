"""Giải đấu đầu tư giả lập (#86, docs/contests.md#script): tạo giải tháng, xếp hạng sau phiên, kết thúc giải.

    python scripts/contest.py list                      # các giải, trạng thái, số người tham gia
    python scripts/contest.py create [--month 2026-12] [--dry-run]   # mặc định tháng sau
    python scripts/contest.py rank [--code 2026-12] [--date 2026-12-08] [--dry-run]
    python scripts/contest.py close [--code 2026-12] [--dry-run]
    python scripts/contest.py remind [--dry-run]       # nhắc lễ trao giải (60 phút trước), công bố bảng khi hết lễ
    python scripts/contest.py narrate --code 2026-12 [--tts azure|edge] [--force] [--dry-run]   # thuyết minh của lễ

`rank` xếp mọi phiên chưa xếp của các giải chưa kết thúc, tới phiên mới nhất cache đã có giá (theo VNINDEX), dừng ở
phiên còn lệnh chờ khớp. Chạy sau `scripts/paper_match.py` (khớp lệnh và điều chỉnh quyền). Chạy lặp an toàn: phiên đã
xếp không tính lại. `close` chỉ chạy được khi đã xếp phiên cuối; người thắng chờ admin trao thưởng (chưa cộng gói).
Trên VM chạy theo timer `deploy/wyckoff-contest-*` (docs/contests.md#lịch-trên-vm). Không có `--code`, `rank` và
`close` xử lý cả giải nhóm (#102, mã `nhom-...`): xếp hạng kèm Paper2Pro Score, huy hiệu (docs/private-league.md); hết phiên
cuối thì đóng giải, không có người thắng. `remind` gửi lời nhắc lễ qua email
(địa chỉ đã xác minh) và Telegram (chat đã liên kết, công tắc bật) cho người bấm Nhắc tôi và người thắng, mỗi người một
lần; chạy 5 – 10 phút một lần (docs/contests.md#lịch-lễ). `narrate` dựng file thuyết minh tiếng Việt cho từng câu
người dẫn và lời phát biểu đã duyệt vào `data/ceremony/<mã giải>/`; chạy lại sau khi admin duyệt lời phát biểu hay
đổi người thắng (câu đã có không dựng lại). Giọng Azure cần `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`; edge-tts chỉ để
nghe thử (docs/contests.md#hội-trường).
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402


def pct(x: float) -> str:
    return f"{x:+.2f}%".replace(".", ",")


def build():
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore
    from wyckoff.web.store import Settings, database

    settings = Settings(no_llm=True)
    db = database(settings)
    holidays = load_holidays()
    papers = PaperStore(db, "contest-job", load_paper_config(), holidays)
    return settings, db, ContestStore(db, papers, load_contest_config(), holidays)


def cmd_list(store, now: datetime) -> int:
    from wyckoff.contests import STATUS_LABELS
    items = store.contests()
    if not items:
        print("Chưa có giải nào.")
    for ct in items:
        n = len([e for e in store.entries(ct) if e.left_at is None])
        print(f"{ct.code} {ct.name}: {STATUS_LABELS[ct.status(now)]}, đăng ký từ {ct.open_day:%d/%m/%Y}, "
              f"{ct.start_day:%d/%m/%Y} – {ct.end_day:%d/%m/%Y}, {n} người")
    return 0


def cmd_create(store, now: datetime, month: str | None, dry_run: bool) -> int:
    if month:
        y, m = (int(x) for x in month.split("-"))
    else:
        today = now.date()
        y, m = (today.year + 1, 1) if today.month == 12 else (today.year, today.month + 1)
    ct, created = store.create_month(y, m, now, dry_run=dry_run)
    state = ("sẽ tạo (thử, không ghi)" if dry_run else "đã tạo") if created else "đã có"
    print(f"{ct.name} ({ct.code}) {state}: đăng ký từ {ct.open_day:%d/%m/%Y}, phiên {ct.start_day:%d/%m/%Y} – "
          f"{ct.end_day:%d/%m/%Y}")
    return 0


def cmd_rank(store, settings, now: datetime, code: str | None, through: date | None, dry_run: bool) -> int:
    from wyckoff.contests import NotReady
    from wyckoff.paper.calendar import is_trading_day
    from wyckoff.paper.rights import cache_closes

    closes = cache_closes(settings.cache_dir)
    index = closes("VNINDEX")
    if not index:
        print("Không có cache/VNINDEX_1D.csv để biết cache đã đồng bộ tới phiên nào.", file=sys.stderr)
        return 1
    synced = index[-1][0]
    targets = [] if code and code.startswith("nhom-") else (
        [store.get(code)] if code else [c for c in store.contests() if not c.closed_at])
    if code and targets and targets[0] is None:
        print(f"Không có giải {code}.", file=sys.stderr)
        return 1
    from wyckoff.contest_notices import ranked
    from wyckoff.notifications import NotificationStore

    notes = NotificationStore(store.db)
    status = 0
    if code is None or code.startswith("nhom-"):
        status |= rank_leagues(store, settings, closes, synced, now, code, through, dry_run)
    for ct in targets:
        newest = None
        last = min(d for d in (through, synced, ct.end_day, now.date()) if d is not None)
        done = set(store.ranked_days(ct.code))
        days = [d for d in _days(ct.start_day, last) if is_trading_day(d, store.holidays) and d not in done]
        if not days:
            print(f"{ct.name}: không có phiên mới để xếp (cache tới {synced:%d/%m/%Y}).")
        for d in days:
            try:
                res = store.rank(ct.code, d, closes, now, synced_through=synced, dry_run=dry_run)
            except NotReady as exc:
                print(f"{ct.name} phiên {d:%d/%m/%Y}: chưa xếp được, {exc}")   # thử lại lần chạy sau
                break
            head = res.rows[0] if res.rows else None
            print(f"{ct.name} phiên {d:%d/%m/%Y}: {len(res.rows)} người"
                  + (f", hạng 1 ROI {pct(head.roi_pct)}" if head else "")
                  + (" (thử, không ghi)" if dry_run else ""))
            if dry_run:
                break          # phiên sau cần đỉnh và sụt giảm của phiên này đã lưu
            newest = d
        if newest is not None:     # chỉ phiên mới nhất vừa xếp: xếp bù nhiều phiên không thành chuỗi tin
            print(f"{ct.name}: {ranked(store, notes, ct.code, newest, now)} thông báo phiên {newest:%d/%m/%Y}")
    return status


def rank_leagues(store, settings, closes, synced: date, now: datetime, code: str | None, through: date | None,
                 dry_run: bool) -> int:
    """Xếp hạng giải nhóm (#102): mọi phiên chưa xếp tới phiên mới nhất cache đã có giá, dừng ở phiên còn lệnh chờ."""
    from dataclasses import replace as dc_replace

    from wyckoff.contests import NotReady
    from wyckoff.leagues import LeagueNotFound, LeagueStore
    from wyckoff.paper.calendar import is_trading_day
    from wyckoff.web.store import AnalysisStore, load_app_config

    from wyckoff.league_notices import ranked as league_ranked
    from wyckoff.notifications import NotificationStore

    leagues = LeagueStore(store)
    notes = NotificationStore(store.db)
    targets = [lg for lg in leagues.due(now) if code is None or lg.code == code]
    if not targets:
        if code:
            print(f"Không có giải nhóm {code} cần xếp.", file=sys.stderr)
        return 1 if code else 0
    cfg = load_app_config(settings)
    cfg = dc_replace(cfg, data=dc_replace(cfg.data, offline=True))     # chỉ đọc cache, không gọi nguồn giá
    tester = AnalysisStore(settings, cfg, lambda: (None, "job giải nhóm không dùng LLM")).forward_tester()
    for lg in targets:
        last = min(d for d in (through, synced, lg.end_day, now.date()) if d is not None)
        done = set(store.ranked_days(lg.code))
        days = [d for d in _days(lg.start_day, last) if is_trading_day(d, store.holidays) and d not in done]
        newest = None
        for d in days:
            try:
                table, _ = leagues.rank(lg.code, d, closes, now, synced_through=synced, load_bars=tester.load_bars,
                                        catalog=tester.catalog, sma_periods=tester.sma_periods, dry_run=dry_run)
            except (NotReady, LeagueNotFound) as exc:
                print(f"Giải nhóm {lg.code} phiên {d:%d/%m/%Y}: chưa xếp được, {exc}")
                break
            head = table[0] if table else None
            print(f"Giải nhóm {lg.code} phiên {d:%d/%m/%Y}: {len(table)} người"
                  + (f", hạng 1 ROI {pct(head['roi_pct'])}" if head else "")
                  + (f", {head['score']:.2f} điểm".replace(".", ",") if head and head["score"] is not None else "")
                  + (" (thử, không ghi)" if dry_run else ""))
            if dry_run:
                break
            newest = d
        if newest is not None:     # chỉ phiên mới nhất vừa xếp, như giải tháng
            print(f"Giải nhóm {lg.code}: {league_ranked(leagues, notes, lg.code, newest, now)} thông báo "
                  f"phiên {newest:%d/%m/%Y}")
    return 0


def close_leagues(store, now: datetime, code: str | None, dry_run: bool) -> int:
    """Đóng giải nhóm (#102) đã xếp hạng phiên cuối."""
    from wyckoff.contests import ContestError, NotReady
    from wyckoff.league_notices import ended
    from wyckoff.leagues import LeagueStore
    from wyckoff.notifications import NotificationStore

    leagues = LeagueStore(store)
    notes = NotificationStore(store.db)
    status = 0
    for lg in leagues.due(now):
        if (code and lg.code != code) or now.date() < lg.end_day:
            continue
        try:
            expired = leagues.close(lg.code, now, dry_run=dry_run)
        except (ContestError, NotReady) as exc:
            print(f"Giải nhóm {lg.code}: chưa đóng được, {exc}", file=sys.stderr)
            status = 1
            continue
        print(f"Giải nhóm {lg.code}: {'sẽ đóng (thử, không ghi)' if dry_run else 'đã đóng'}, {expired} lệnh chờ hết hạn")
        if not dry_run:
            print(f"Giải nhóm {lg.code}: {ended(leagues, notes, lg.code, now)} thông báo kết thúc")
    return status


def _days(start: date, end: date):
    from datetime import timedelta
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)


def cmd_close(store, db, settings, now: datetime, code: str | None, dry_run: bool) -> int:
    from wyckoff.contests import ContestError, NotReady, account_issue_from
    from wyckoff.web.auth import Auth

    if code and code.startswith("nhom-"):
        return close_leagues(store, now, code, dry_run)
    league_status = close_leagues(store, now, None, dry_run) if code is None else 0
    issue = account_issue_from(Auth(settings.auth_user, settings.auth_password_hash, db))
    targets = [store.get(code)] if code else [c for c in store.contests() if not c.closed_at and now.date() >= c.end_day]
    if not targets or targets[0] is None:
        print("Không có giải tháng nào cần kết thúc." if not code else f"Không có giải {code}.")
        return league_status if not code else 1
    status = league_status
    for ct in targets:
        try:
            awards, expired = store.close(ct.code, now, issue, dry_run=dry_run)
        except (ContestError, NotReady) as exc:
            print(f"{ct.name}: chưa kết thúc được, {exc}", file=sys.stderr)
            status = 1
            continue
        print(f"{ct.name}: {'sẽ kết thúc (thử, không ghi)' if dry_run else 'đã kết thúc'}, {expired} lệnh chờ hết hạn, "
              f"{len(awards)} người thắng chờ admin trao thưởng")
        for a in awards:
            label = "giải Ổn định" if a.prize == "stable" else f"hạng {a.rank}"
            print(f"  {label}: {a.user_key}, gói {a.plan} {a.days} ngày")
    return status


def cmd_remind(store, db, settings, now: datetime, dry_run: bool) -> int:
    from wyckoff.alert_channels import ChannelStore
    from wyckoff.alerts import telegram_bot_from_env
    from wyckoff.ceremonies import CeremonyStore, send_reminders, when_text
    from wyckoff.mailer import LogMailer, make_mailer
    from wyckoff.web.auth import Auth

    auth = Auth(settings.auth_user, settings.auth_password_hash, db)
    ceremonies = CeremonyStore(db, store)
    if not dry_run:
        for code in ceremonies.reveal_ended(now):
            print(f"Giải {code}: lễ đã kết thúc, công bố bảng xếp hạng.")
    mailer = make_mailer(settings.smtp_host, settings.smtp_port, settings.smtp_user, settings.smtp_password,
                         settings.smtp_from, settings.smtp_security)

    def email_of(user: str) -> str | None:
        acc = auth.account_by_login(user)
        return acc.email if acc is not None and acc.email and acc.verified_at and acc.status == "active" else None

    results = send_reminders(ceremonies, now, settings.public_url, email_of=email_of,
                             mailer=None if isinstance(mailer, LogMailer) else mailer, bot=telegram_bot_from_env(),
                             channels=ChannelStore(db, "contest-job"), dry_run=dry_run)
    if not results:
        print("Không có lời nhắc lễ nào đến hạn.")
    status = 0
    for res in results:
        r = res.reminder
        state = ", ".join(res.sent) if res.sent else "không có kênh nhận"
        if res.failed:
            state += f"; lỗi: {', '.join(res.failed)}"
            status = 1 if not res.sent else status
        print(f"{r.contest.name}, lễ {when_text(r.ceremony.starts_at)}: {r.user_key}"
              f"{' (người thắng)' if r.winner else ''}: {state}{' (thử, không gửi)' if dry_run else ''}")
    return status


def cmd_narrate(store, db, code: str | None, tts: str, force: bool, dry_run: bool) -> int:
    from http.client import HTTPException

    from wyckoff.ceremonies import CeremonyStore
    from wyckoff.ceremony_show import VOICES, narrate
    from wyckoff.course_video import AzureSpeaker, EdgeSpeaker

    if not code:
        print("Cần --code của giải.", file=sys.stderr)
        return 1
    cache: dict[str, object] = {}

    def speaker_for(voice: str):
        if voice not in cache:
            name = VOICES.get(voice, VOICES["host"])
            cache[voice] = (AzureSpeaker(os.environ.get("AZURE_SPEECH_KEY", ""), os.environ.get("AZURE_SPEECH_REGION", ""),
                                         name) if tts == "azure" else EdgeSpeaker(name))
        return cache[voice]

    try:
        made, kept = narrate(CeremonyStore(db, store), code, speaker_for, force=force, dry_run=dry_run)
    except (ValueError, OSError, HTTPException) as exc:     # câu đã dựng được giữ: chạy lại để dựng tiếp
        print(f"Không dựng được thuyết minh ({type(exc).__name__}), chạy lại để dựng tiếp.", file=sys.stderr)
        return 1
    print(f"Giải {code}: {made} câu {'sẽ dựng (thử, không ghi)' if dry_run else 'đã dựng'}, {kept} câu đã có.")
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Giải đấu đầu tư giả lập (#86)")
    p.add_argument("command", choices=["list", "create", "rank", "close", "remind", "narrate"])
    p.add_argument("--tts", choices=["azure", "edge"], default="azure", help="narrate: giọng đọc")
    p.add_argument("--force", action="store_true", help="narrate: dựng lại cả câu đã có")
    p.add_argument("--month", help="tháng của giải cần tạo (YYYY-MM)")
    p.add_argument("--code", help="mã giải (YYYY-MM)")
    p.add_argument("--date", type=date.fromisoformat, help="rank: chỉ xếp tới phiên này (YYYY-MM-DD)")
    p.add_argument("--dry-run", action="store_true", help="tính và in, không ghi")
    args = p.parse_args()
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    from wyckoff.paper.calendar import TZ

    now = datetime.now(TZ)
    settings, db, store = build()
    if args.command == "list":
        return cmd_list(store, now)
    if args.command == "create":
        return cmd_create(store, now, args.month, args.dry_run)
    if args.command == "rank":
        return cmd_rank(store, settings, now, args.code, args.date, args.dry_run)
    if args.command == "narrate":
        return cmd_narrate(store, db, args.code, args.tts, args.force, args.dry_run)
    if args.command == "remind":
        return cmd_remind(store, db, settings, now, args.dry_run)
    return cmd_close(store, db, settings, now, args.code, args.dry_run)


if __name__ == "__main__":
    sys.exit(main())
