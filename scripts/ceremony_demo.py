"""Thử lễ trao giải (#86 bước 7d, docs/contests.md#thử-lễ): tạo một giải thử đã kết thúc với người tham gia ngẫu nhiên,
lời phát biểu đã duyệt và lịch lễ ở giờ chọn, để xem hội trường ở trang `/giai-dau/<mã>/le-trao-giai`.

    python scripts/ceremony_demo.py --people 30 --at 2026-11-25T20:00     # tạo giải thử, lễ lúc 20:00
    python scripts/ceremony_demo.py --people 12                            # lễ bắt đầu sau 1 phút
    python scripts/ceremony_demo.py --people 30 --mo-phong                 # chạy tiếp: khán giả ảo vỗ tay, gửi cảm xúc
    python scripts/ceremony_demo.py --people 30 --thuyet-minh edge         # dựng thuyết minh (edge-tts, nghe thử)
    python scripts/ceremony_demo.py --dry-run                              # in sẽ tạo gì, không ghi
    python scripts/ceremony_demo.py --xoa                                  # xóa mọi giải thử và tài khoản thử

Chỉ chạy với Postgres trên máy này (localhost, 127.0.0.1, ::1). Giải thử lấy một tháng trống từ năm 2000 (tên "Giải thử
lễ trao giải"), tài khoản thử `thu-<số>@vidu.vn` không đăng nhập được. Biệt danh, ROI, sụt giảm, số phiên có lệnh và
nhân vật chọn ngẫu nhiên (`--seed` để lặp lại); vài người chưa đủ số phiên có lệnh để thấy giải chuyển cho người kế tiếp.
`--khan-gia` người thử ngồi sẵn trong hội trường; `--mo-phong` giữ họ có mặt và cho vỗ tay, gửi icon cảm xúc tới hết lễ.
Tiền ảo, không phải khuyến nghị mua bán.
"""
from __future__ import annotations

import argparse
import os
import random
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.alerts import load_env_file  # noqa: E402

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
DEMO_NAME = "Giải thử lễ trao giải"
EMAIL = "thu-{}@vidu.vn"
FIRST = ["Lúa", "Sóng", "Gió", "Mây", "Hổ", "Rồng", "Sen", "Tre", "Đá", "Núi", "Sông", "Trăng", "Nắng", "Mưa", "Bão",
         "Cáo", "Ưng", "Sói", "Cá", "Hạc", "Bút", "Sao", "Biển", "Đồi", "Lửa"]
SECOND = ["mùa", "ngầm", "bấc", "trắng", "xanh", "đỏ", "vàng", "nhỏ", "lớn", "đêm", "sớm", "lặng", "bạc", "tím",
          "nhẫn", "tâm", "vững", "xa", "gần", "mới"]
SPEECHES = ["Cảm ơn mọi người đã cổ vũ suốt tháng qua. Mình học được nhiều nhất từ những lần cắt lỗ đúng quy tắc.",
            "Không ngờ được lên sân khấu! Hẹn gặp mọi người ở giải tháng sau.",
            "Bí quyết của mình là kiên nhẫn chờ điểm vào và không đuổi giá. Chúc mọi người đầu tư vững vàng."]


def local_only(url: str) -> str | None:
    host = (urlsplit(url).hostname or "").lower()
    if host not in LOCAL_HOSTS:
        return f"Chỉ chạy với Postgres trên máy này (localhost, 127.0.0.1, ::1); database đang trỏ tới {host or 'không rõ'}."
    return None


def build():
    from wyckoff.ceremonies import CeremonyStore
    from wyckoff.contests import ContestStore, load_contest_config
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import load_paper_config
    from wyckoff.paper.store import PaperStore
    from wyckoff.web.store import Settings, database

    settings = Settings(no_llm=True)
    err = local_only(settings.database_url)
    if err:
        raise SystemExit(err)
    db = database(settings)
    holidays = load_holidays()
    contests = ContestStore(db, PaperStore(db, "ceremony-demo", load_paper_config(), holidays),
                            load_contest_config(), holidays)
    return settings, db, contests, CeremonyStore(db, contests)


def free_month(contests) -> tuple[int, int]:
    """Tháng chưa có giải, tìm từ 01/2000 (không đụng giải thật)."""
    for y in range(2000, 2020):
        for m in range(1, 13):
            if contests.get(f"{y}-{m:02d}") is None:
                return y, m
    raise SystemExit("Không còn tháng trống cho giải thử; chạy --xoa trước.")


def nicknames(rng: random.Random, n: int, taken: set[str], cfg=None) -> list[str]:
    """Biệt danh ngẫu nhiên không trùng; bỏ tên bị bộ lọc từ ngữ của giải chặn (`nickname_error`) để `set_nickname` không lỗi."""
    from wyckoff.contests import load_contest_config, nickname_error

    cfg = cfg or load_contest_config()
    out: list[str] = []
    while len(out) < n:
        name = f"{rng.choice(FIRST)}_{rng.choice(SECOND)}"
        if rng.random() < 0.3:
            name += str(rng.randint(1, 99))
        if nickname_error(name, cfg):
            continue
        if name.lower() not in taken:
            taken.add(name.lower())
            out.append(name)
    return out


def random_avatar(rng: random.Random) -> dict:
    from wyckoff.contests import AVATAR_COLORS, AVATAR_KINDS

    av: dict = {k: rng.randrange(n) for k, n in AVATAR_COLORS.items()}
    av.update({k: rng.choice(opts) for k, opts in AVATAR_KINDS.items()})
    return av


def create(args, settings, db, contests, ceremonies, now: datetime) -> int:
    from wyckoff.ceremonies import _iso
    from wyckoff.contests import account_issue_from
    from wyckoff.paper.calendar import TZ
    from wyckoff.web.auth import MIGRATIONS as AUTH_MIGRATIONS
    from wyckoff.web.auth import Auth

    rng = random.Random(args.seed)
    starts = (datetime.fromisoformat(args.at).replace(tzinfo=TZ) if args.at
              else (now + timedelta(minutes=1)).replace(second=0, microsecond=0))
    y, m = free_month(contests)
    with db.connect() as c:
        taken = {r[0].lower() for r in c.execute("SELECT nickname FROM contest_profiles").fetchall()} \
            if _has_table(c, "contest_profiles") else set()
    names = nicknames(rng, args.people, taken)
    rows = []
    for i, nick in enumerate(names, start=1):
        roi = round(max(-35.0, min(60.0, rng.gauss(4, 12))), 2)
        rows.append({"user": EMAIL.format(f"{y}{m:02d}-{i}"), "nick": nick, "roi": roi,
                     "dd": round(abs(rng.gauss(6, 4)), 2), "act": rng.choice([3, 4] + list(range(5, 23)))})
    rows.sort(key=lambda r: (-r["roi"], r["dd"]))
    code = f"{y}-{m:02d}"
    print(f"Giải thử {code}: {args.people} người, lễ lúc {starts:%H:%M %d/%m/%Y}, {args.khan_gia} khán giả ảo.")
    for i, r in enumerate(rows[:5], start=1):
        print(f"  hạng {i}: {r['nick']} ROI {r['roi']:+.2f}%".replace(".", ","))
    if args.dry_run:
        print("Thử, không ghi.")
        return 0

    open_at = datetime(y, m, 1, 9, tzinfo=TZ) - timedelta(days=40)
    ct, _ = contests.create_month(y, m, open_at)
    db.migrate("auth", AUTH_MIGRATIONS)
    with db.connect(write=True) as c:
        c.execute("UPDATE contests SET name = ? WHERE id = ?", (f"{DEMO_NAME} {m:02d}/{y}", ct.id))
        for r in rows:
            c.execute("INSERT INTO accounts (login, email, password_hash, role, status, verified_at, created) "
                      "VALUES (?, ?, 'khong-dang-nhap', 'user', 'active', ?, ?) ON CONFLICT DO NOTHING",
                      (r["user"], r["user"], _iso(now), _iso(now)))
    join_at = datetime.combine(ct.open_day, datetime.min.time(), TZ).replace(hour=10)
    for r in rows:
        contests.set_nickname(r["user"], r["nick"], join_at)
        contests.join(ct.code, r["user"], join_at)
        contests.set_avatar(r["user"], random_avatar(rng), now)
    total = len(rows)
    with db.connect(write=True) as c:
        for rank, r in enumerate(rows, start=1):
            tot = round(100_000_000 * (1 + r["roi"] / 100))
            c.execute("INSERT INTO contest_standings (contest_id, day, user_key, total_vnd, roi_pct, peak_vnd, "
                      "max_drawdown_pct, active_sessions, rank, top_pct, entrants, created) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
                      (ct.id, ct.end_day.isoformat(), r["user"], tot, r["roi"], max(tot, 100_000_000), r["dd"],
                       r["act"], rank, round(rank / total * 100), total, _iso(now)))
    awards, _ = contests.close(ct.code, now, account_issue_from(Auth(settings.auth_user, settings.auth_password_hash,
                                                                         db)))
    speakers = ceremonies.speakers(ct.code)
    for i, u in enumerate(sorted(speakers, key=lambda u: speakers[u])):
        ceremonies.set_speech(ct.code, u, SPEECHES[i % len(SPEECHES)], now)
        ceremonies.review_speech(ct.code, u, "approved", now)
    winners = {a.user_key for a in awards}
    for r in rows:      # người thắng đeo huy chương của giải thử
        if r["user"] in winners:
            contests.set_avatar(r["user"], {**random_avatar(rng), "medal": ct.code}, now)
    ceremonies.get(ct.code)       # tạo bảng của lễ nếu chưa có
    with db.connect(write=True) as c:
        c.execute("INSERT INTO contest_ceremonies (contest_id, starts_at, palette, title, subtitle, created, updated, "
                  "music_bg, music_award) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (contest_id) DO UPDATE SET "
                  "starts_at = excluded.starts_at, palette = excluded.palette, canceled_at = NULL, paused_at = NULL, "
                  "paused_total_s = 0", (ct.id, _iso(starts), args.palette, args.title, f"{DEMO_NAME} {m:02d}/{y}",
                                         _iso(now), _iso(now), args.music_bg or None, args.music_award or None))
        far = _iso(starts + timedelta(hours=2))
        viewers = rng.sample([r["user"] for r in rows], min(args.khan_gia, len(rows)))
        for i, u in enumerate(viewers):
            c.execute("INSERT INTO contest_ceremony_presence (contest_id, user_key, first_seen, seen_at, claps) "
                      "VALUES (?, ?, ?, ?, 0) ON CONFLICT (contest_id, user_key) DO UPDATE SET seen_at = excluded.seen_at",
                      (ct.id, u, _iso(starts - timedelta(seconds=len(viewers) - i)), far))
    cer = ceremonies.get(ct.code)
    assert cer is not None
    print(f"Đã tạo: {len(awards)} người nhận giải, {len(speakers)} lời phát biểu đã duyệt, lễ dài "
          f"{cer.duration_s // 60} phút {cer.duration_s % 60} giây.")
    if args.thuyet_minh:
        from wyckoff.ceremony_show import VOICES, narrate
        from wyckoff.course_video import AzureSpeaker, EdgeSpeaker

        def speaker_for(voice: str):
            name = VOICES.get(voice, VOICES["host"])
            if args.thuyet_minh == "azure":
                return AzureSpeaker(os.environ.get("AZURE_SPEECH_KEY", ""), os.environ.get("AZURE_SPEECH_REGION", ""),
                                    name)
            return EdgeSpeaker(name)
        made, kept = narrate(ceremonies, ct.code, speaker_for)
        print(f"Thuyết minh: {made} câu đã dựng, {kept} câu đã có.")
    print(f"Mở: http://localhost:3000/giai-dau/{ct.code}/le-trao-giai")
    if args.mo_phong:
        simulate(db, ceremonies, ct, viewers, rng)
    return 0


def simulate(db, ceremonies, ct, viewers: list[str], rng: random.Random) -> None:
    """Khán giả ảo vỗ tay và gửi icon cảm xúc tới hết lễ (ghi thẳng bảng có mặt, không qua giới hạn tần suất)."""
    from wyckoff.ceremonies import REACTIONS
    from wyckoff.paper.calendar import TZ

    print("Mô phỏng khán giả (Ctrl+C để dừng)…")
    try:
        while True:
            now = datetime.now(TZ)
            cer = ceremonies.get(ct.code)
            if cer is None or cer.status(now) == "ended":
                print("Lễ đã kết thúc.")
                return
            if cer.status(now) == "live" and viewers:
                stamp = now.isoformat(timespec="milliseconds")
                with db.connect(write=True) as c:
                    for u in rng.sample(viewers, max(1, len(viewers) // 4)):
                        if rng.random() < 0.6:
                            c.execute("UPDATE contest_ceremony_presence SET clap_at = ?, claps = claps + 1 "
                                      "WHERE contest_id = ? AND user_key = ?", (stamp, ct.id, u))
                        else:
                            c.execute("UPDATE contest_ceremony_presence SET reaction = ?, reaction_at = ? "
                                      "WHERE contest_id = ? AND user_key = ?", (rng.choice(REACTIONS), stamp, ct.id, u))
            time.sleep(rng.uniform(1.5, 3.0))
    except KeyboardInterrupt:
        print("Đã dừng mô phỏng.")


def _has_table(c, name: str) -> bool:
    return c.execute("SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() "
                     "AND table_name = ?", (name,)).fetchone() is not None


def remove(db, dry_run: bool) -> int:
    """Xóa giải thử (theo tên) và tài khoản thử: mọi dòng có `contest_id` của giải thử hoặc `user_key` / `login` thử."""
    with db.connect() as c:
        ids = [int(r[0]) for r in c.execute("SELECT id FROM contests WHERE name LIKE ?", (f"{DEMO_NAME}%",)).fetchall()]
        users = [r[0] for r in c.execute("SELECT login FROM accounts WHERE login LIKE 'thu-%@vidu.vn'").fetchall()]
        cols = c.execute("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = "
                         "current_schema() AND column_name IN ('contest_id', 'user_key', 'account_id')").fetchall()
        paper = [int(r[0]) for r in c.execute(
            f"SELECT id FROM paper_accounts WHERE user_key IN ({', '.join('?' * len(users))})", tuple(users)
        ).fetchall()] if users and _has_table(c, "paper_accounts") else []
    print(f"{len(ids)} giải thử, {len(users)} tài khoản thử{' (thử, không xóa)' if dry_run else ''}.")
    if dry_run or (not ids and not users):
        return 0
    with db.connect(write=True) as c:
        for table, col in cols:
            if col == "account_id" and paper and table.startswith("paper_"):   # lệnh, sổ tiền của tài khoản ảo thử
                c.execute(f'DELETE FROM "{table}" WHERE account_id IN ({", ".join("?" * len(paper))})', tuple(paper))
        for table, col in cols:
            if col == "contest_id" and ids:
                c.execute(f'DELETE FROM "{table}" WHERE contest_id IN ({", ".join("?" * len(ids))})', tuple(ids))
            elif col == "user_key" and users:
                c.execute(f'DELETE FROM "{table}" WHERE user_key IN ({", ".join("?" * len(users))})', tuple(users))
        if ids:
            c.execute(f"DELETE FROM contests WHERE id IN ({', '.join('?' * len(ids))})", tuple(ids))
        if users:
            c.execute(f"DELETE FROM accounts WHERE login IN ({', '.join('?' * len(users))})", tuple(users))
    print("Đã xóa.")
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Thử lễ trao giải với người tham gia ngẫu nhiên (#86)")
    p.add_argument("--people", type=int, default=30, help="số người tham gia (2 – 500), mặc định 30")
    p.add_argument("--at", help="giờ lễ, giờ Việt Nam (2026-11-25T20:00); mặc định sau 1 phút")
    p.add_argument("--khan-gia", type=int, default=20, help="số người thử ngồi sẵn trong hội trường, mặc định 20")
    p.add_argument("--palette", choices=["tim-hong", "do-vang", "xanh"], default="tim-hong")
    p.add_argument("--title", default="ĐÊM VINH DANH")
    p.add_argument("--music-bg", default="", help="tên file nhạc nền trong data/ceremony/music/")
    p.add_argument("--music-award", default="", help="tên file nhạc lúc lên nhận giải")
    p.add_argument("--seed", type=int, help="hạt ngẫu nhiên để tạo lại đúng bộ cũ")
    p.add_argument("--thuyet-minh", choices=["azure", "edge"], help="dựng thuyết minh tiếng Việt ngay")
    p.add_argument("--mo-phong", action="store_true", help="khán giả ảo vỗ tay, gửi cảm xúc tới hết lễ")
    p.add_argument("--xoa", action="store_true", help="xóa mọi giải thử và tài khoản thử")
    p.add_argument("--dry-run", action="store_true", help="in, không ghi")
    args = p.parse_args()
    if not 2 <= args.people <= 500:
        p.error("--people từ 2 tới 500")
    os.chdir(ROOT)
    from wyckoff.secret_files import load_secret_files
    load_secret_files()
    load_env_file(".env")
    from wyckoff.paper.calendar import TZ

    settings, db, contests, ceremonies = build()
    if args.xoa:
        return remove(db, args.dry_run)
    return create(args, settings, db, contests, ceremonies, datetime.now(TZ))


if __name__ == "__main__":
    sys.exit(main())
