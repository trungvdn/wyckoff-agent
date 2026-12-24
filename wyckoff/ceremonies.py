"""Lịch lễ trao giải của giải đấu (#86 bước 7c, docs/contests.md#lịch-lễ).

Admin đặt giờ lễ (giờ Việt Nam), bảng màu hội trường và dòng chữ trên màn LED sau khi giải kết thúc. Người dùng bấm
"Nhắc tôi" (RSVP); người thắng giải luôn được nhắc. `scripts/contest.py remind` gửi lời nhắc một lần, trong 60 phút trước
giờ lễ, qua email và Telegram (`docs/alerts.md`). Lễ dài bằng kịch bản (`ceremony_show.duration_s`, tối đa 10 phút)
cộng thời gian admin tạm dừng.

Hội trường (#86 bước 7d): kịch bản tính ở `wyckoff/ceremony_show.py`; ở đây là tạm dừng, chạy tiếp, người có mặt, vỗ
tay, icon cảm xúc, lời phát biểu của 3 hạng đầu (admin duyệt trước khi hiện công khai) và khe nhạc. Kịch bản tới đoạn
bảng chung cuộc (hoặc hết lễ) thì bảng xếp hạng được công bố (`ContestStore.reveal`).

Bảng `contest_ceremonies` (một lễ mỗi giải), `contest_ceremony_rsvps` (ai bấm Nhắc tôi), `contest_ceremony_reminders`
(đã nhắc ai, qua kênh nào), `contest_ceremony_presence` (lần cuối thấy trong hội trường, lần vỗ tay, icon cảm xúc cuối),
`contest_ceremony_speeches` (lời phát biểu, trạng thái duyệt). Không lưu nội dung tin nhắn.

File âm thanh nằm ở thư mục lễ (`WYCKOFF_CEREMONY_DIR`, mặc định `data/ceremony`, không commit): `music/*.mp3` là nhạc
admin chọn (bài có giấy phép), `<mã giải>/<khóa>.mp3` là thuyết minh do `scripts/contest.py narrate` dựng.
"""

from __future__ import annotations

import os
import re
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Iterator

from wyckoff.contests import Contest, ContestError, ContestStore
from wyckoff.db import Conn, Database, add_column_step, sql_step
from wyckoff.paper.calendar import TZ

DEFAULT_DURATION_S = 600   # thời lượng khi chưa tính được kịch bản (trần của kịch bản)
REMIND_BEFORE_MIN = 60     # nhắc trước giờ lễ bao lâu
LEAD_MIN = 30              # giờ lễ phải sau lúc đặt ít nhất bao lâu
MAX_AHEAD_DAYS = 60        # đặt lễ trước tối đa bao nhiêu ngày
TITLE_MAX, SUBTITLE_MAX = 30, 80
DEFAULT_TITLE = "ĐÊM VINH DANH"
PRESENT_S = 15             # coi là đang xem nếu tín hiệu cuối trong bấy nhiêu giây (trình duyệt gửi 5 giây một lần)
SEATS = 48                 # số nhân vật ngồi trong hội trường; người vào sau hiện bằng con số
CLAP_SHOW_MS = 6000        # vỗ tay trong bấy nhiêu mili giây thì nhân vật còn làm động tác
CLAP_GAP_S = 1.0           # hai lần vỗ tay (hoặc hai icon cảm xúc) của một người cách nhau ít nhất bấy nhiêu giây
REACTIONS = ("clap", "heart", "party", "wow", "laugh", "fire")   # icon cảm xúc; hình ở web/lib/ceremony.ts
REACTION_SHOW_MS = 4000    # icon bay trên ghế trong bấy nhiêu mili giây
SPEECH_MAX = 200           # lời phát biểu của 3 hạng đầu
SPEECH_STATUSES = ("pending", "approved", "hidden")
MUSIC_RE = re.compile(r"^[\w .()-]{1,80}\.mp3$")

PALETTES = {"tim-hong": "Tím – hồng", "do-vang": "Đỏ – vàng", "xanh": "Xanh công nghệ"}
STATUS_LABELS = {"scheduled": "Sắp diễn ra", "live": "Đang diễn ra", "ended": "Đã kết thúc", "canceled": "Đã hủy"}

MIGRATIONS = [
    sql_step(1, "lễ trao giải: lịch, người bấm nhắc, lời nhắc đã gửi (#86 bước 7c)",
             """CREATE TABLE IF NOT EXISTS contest_ceremonies (
                 contest_id BIGINT PRIMARY KEY,
                 starts_at TEXT NOT NULL,
                 palette TEXT NOT NULL,
                 title TEXT NOT NULL,
                 subtitle TEXT NOT NULL,
                 created TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 canceled_at TEXT)""",
             """CREATE TABLE IF NOT EXISTS contest_ceremony_rsvps (
                 contest_id BIGINT NOT NULL,
                 user_key TEXT NOT NULL,
                 created TEXT NOT NULL,
                 PRIMARY KEY (contest_id, user_key))""",
             """CREATE TABLE IF NOT EXISTS contest_ceremony_reminders (
                 contest_id BIGINT NOT NULL,
                 user_key TEXT NOT NULL,
                 starts_at TEXT NOT NULL,
                 channels TEXT NOT NULL,
                 sent_at TEXT NOT NULL,
                 PRIMARY KEY (contest_id, user_key, starts_at))"""),
    add_column_step(2, "lễ trao giải: tạm dừng kịch bản (#86 bước 7d)", "contest_ceremonies", "paused_at", "TEXT"),
    add_column_step(3, "lễ trao giải: tổng thời gian tạm dừng (#86 bước 7d)", "contest_ceremonies", "paused_total_s",
                    "INTEGER NOT NULL DEFAULT 0"),
    sql_step(4, "lễ trao giải: người có mặt và vỗ tay (#86 bước 7d)",
             """CREATE TABLE IF NOT EXISTS contest_ceremony_presence (
                 contest_id BIGINT NOT NULL,
                 user_key TEXT NOT NULL,
                 first_seen TEXT NOT NULL,
                 seen_at TEXT NOT NULL,
                 clap_at TEXT,
                 claps INTEGER NOT NULL DEFAULT 0,
                 PRIMARY KEY (contest_id, user_key))"""),
    sql_step(5, "lễ trao giải: lời phát biểu của 3 hạng đầu, admin duyệt",
             """CREATE TABLE IF NOT EXISTS contest_ceremony_speeches (
                 contest_id BIGINT NOT NULL,
                 user_key TEXT NOT NULL,
                 text TEXT NOT NULL,
                 status TEXT NOT NULL,
                 updated TEXT NOT NULL,
                 reviewed_at TEXT,
                 PRIMARY KEY (contest_id, user_key))"""),
    add_column_step(6, "lễ trao giải: icon cảm xúc cuối", "contest_ceremony_presence", "reaction", "TEXT"),
    add_column_step(7, "lễ trao giải: lúc bấm icon cảm xúc", "contest_ceremony_presence", "reaction_at", "TEXT"),
    add_column_step(8, "lễ trao giải: nhạc nền", "contest_ceremonies", "music_bg", "TEXT"),
    add_column_step(9, "lễ trao giải: nhạc lúc lên nhận giải", "contest_ceremonies", "music_award", "TEXT"),
]

COLS = ("contest_id, starts_at, palette, title, subtitle, created, updated, canceled_at, paused_at, paused_total_s, "
        "music_bg, music_award")


def media_dir() -> Path:
    """Thư mục âm thanh của lễ: nhạc (`music/`) và thuyết minh (`<mã giải>/`)."""
    return Path(os.environ.get("WYCKOFF_CEREMONY_DIR", "data/ceremony"))


def music_files(base: Path | None = None) -> list[str]:
    """Tên file nhạc admin chọn được (mp3 trong `music/`)."""
    d = (base or media_dir()) / "music"
    return sorted(p.name for p in d.glob("*.mp3") if MUSIC_RE.match(p.name)) if d.is_dir() else []


def clean_speech(text: str) -> str:
    """Lời phát biểu: gộp khoảng trắng, kiểm tra độ dài, không link."""
    t = " ".join(str(text).split())
    if not t:
        raise ContestError("Lời phát biểu trống.")
    if len(t) > SPEECH_MAX:
        raise ContestError(f"Lời phát biểu tối đa {SPEECH_MAX} ký tự.")
    if re.search(r"https?://|www\.|\.(com|vn|net)\b", t, re.I):
        raise ContestError("Lời phát biểu không chứa đường link.")
    return t


def _iso(t: datetime) -> str:
    return t.astimezone(TZ).isoformat(timespec="seconds")


@dataclass(frozen=True)
class Ceremony:
    contest_id: int
    starts_at: datetime
    palette: str
    title: str
    subtitle: str
    created: str
    updated: str
    canceled_at: str | None = None
    paused_at: str | None = None      # đang tạm dừng từ lúc này
    paused_total_s: int = 0           # tổng thời gian các lần tạm dừng đã xong
    music_bg: str | None = None       # nhạc nền (tên file trong music/)
    music_award: str | None = None    # nhạc lúc người thắng lên nhận giải
    duration_s: int = DEFAULT_DURATION_S   # độ dài kịch bản, `CeremonyStore.get` tính theo người thắng

    def paused_s(self, now: datetime) -> float:
        """Tổng thời gian tạm dừng tính tới `now` (kể cả lần đang dừng)."""
        cur = max(0.0, (now - datetime.fromisoformat(self.paused_at)).total_seconds()) if self.paused_at else 0.0
        return self.paused_total_s + cur

    def end_at(self, now: datetime) -> datetime:
        return self.starts_at + timedelta(seconds=self.duration_s + self.paused_s(now))

    def elapsed(self, now: datetime) -> float:
        """Giây kịch bản đã chạy (không tính lúc tạm dừng), từ 0 tới hết kịch bản."""
        raw = (now - self.starts_at).total_seconds() - self.paused_s(now)
        return max(0.0, min(raw, float(self.duration_s)))

    @property
    def remind_at(self) -> datetime:
        return self.starts_at - timedelta(minutes=REMIND_BEFORE_MIN)

    def status(self, now: datetime) -> str:
        if self.canceled_at:
            return "canceled"
        if now < self.starts_at:
            return "scheduled"
        return "live" if now < self.end_at(now) else "ended"


def _ceremony(r: tuple) -> Ceremony:
    return Ceremony(int(r[0]), datetime.fromisoformat(r[1]), r[2], r[3], r[4], r[5], r[6], r[7], r[8],
                    int(r[9] or 0), r[10] or None, r[11] or None)


def parse_local(text: str) -> datetime:
    """`2026-12-05T20:00` (giờ Việt Nam, không múi giờ) hoặc ISO có múi giờ."""
    try:
        t = datetime.fromisoformat(text)
    except ValueError:
        raise ContestError("Giờ lễ không hợp lệ.") from None
    return t.replace(tzinfo=TZ) if t.tzinfo is None else t.astimezone(TZ)


@dataclass(frozen=True)
class Reminder:
    """Một lời nhắc chưa gửi: người nhận và họ có phải người thắng không."""
    contest: Contest
    ceremony: Ceremony
    user_key: str
    winner: bool


class CeremonyStore:
    def __init__(self, db: Database, contests: ContestStore, media: Path | None = None) -> None:
        self.db = db
        self.contests = contests
        self.media = media or media_dir()

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("ceremonies", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def get(self, code: str) -> Ceremony | None:
        """Lễ của giải kèm độ dài kịch bản (tính theo người thắng hiện tại)."""
        from wyckoff.ceremony_show import duration_s

        ct = self.contests.require(code)
        with self._connect() as c:
            r = c.execute(f"SELECT {COLS} FROM contest_ceremonies WHERE contest_id = ?", (ct.id,)).fetchone()
        if r is None:
            return None
        return replace(_ceremony(r), duration_s=duration_s([p.award for p in self.contests.prize_rows(code)]))

    # ------------------------------------------------------------------ admin

    def schedule(self, code: str, starts_at: datetime, palette: str, title: str, subtitle: str,
                 now: datetime, music_bg: str = "", music_award: str = "") -> Ceremony:
        """Đặt hoặc đổi lịch lễ. Đổi giờ thì lời nhắc gửi lại theo giờ mới."""
        ct = self.contests.require(code)
        if ct.status(now) not in ("review", "awarded"):
            raise ContestError("Chỉ đặt lịch lễ sau khi giải kết thúc.")
        old = self.get(code)
        if old is not None and old.status(now) in ("live", "ended"):
            raise ContestError("Lễ đã diễn ra, không đổi lịch được.")
        if palette not in PALETTES:
            raise ContestError("Bảng màu không hợp lệ.")
        title, subtitle = " ".join(title.split()), " ".join(subtitle.split())
        if not title or len(title) > TITLE_MAX:
            raise ContestError(f"Dòng chữ chính cần 1 – {TITLE_MAX} ký tự.")
        if len(subtitle) > SUBTITLE_MAX:
            raise ContestError(f"Dòng phụ tối đa {SUBTITLE_MAX} ký tự.")
        starts_at = starts_at.astimezone(TZ).replace(second=0, microsecond=0)
        if starts_at < now + timedelta(minutes=LEAD_MIN):
            raise ContestError(f"Giờ lễ phải sau bây giờ ít nhất {LEAD_MIN} phút.")
        if starts_at > now + timedelta(days=MAX_AHEAD_DAYS):
            raise ContestError(f"Chỉ đặt lễ trong {MAX_AHEAD_DAYS} ngày tới.")
        files = music_files(self.media)
        for m in (music_bg, music_award):
            if m and m not in files:
                raise ContestError(f"Không có file nhạc {m} trong thư mục nhạc của lễ.")
        with self._connect(write=True) as c:
            c.execute(
                "INSERT INTO contest_ceremonies (contest_id, starts_at, palette, title, subtitle, created, updated, "
                "music_bg, music_award) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (contest_id) DO UPDATE SET "
                "starts_at = excluded.starts_at, palette = excluded.palette, title = excluded.title, "
                "subtitle = excluded.subtitle, updated = excluded.updated, canceled_at = NULL, "
                "music_bg = excluded.music_bg, music_award = excluded.music_award",
                (ct.id, _iso(starts_at), palette, title, subtitle, _iso(now), _iso(now), music_bg or None,
                 music_award or None))
        got = self.get(code)
        assert got is not None
        return got

    def cancel(self, code: str, now: datetime) -> bool:
        """Hủy lễ chưa diễn ra. Người đã bấm Nhắc tôi giữ nguyên, đặt lại lịch thì vẫn được nhắc."""
        ct = self.contests.require(code)
        cer = self.get(code)
        if cer is None or cer.status(now) != "scheduled":
            raise ContestError("Không có lễ sắp diễn ra để hủy.")
        with self._connect(write=True) as c:
            return bool(c.execute("UPDATE contest_ceremonies SET canceled_at = ?, updated = ? WHERE contest_id = ? "
                                  "AND canceled_at IS NULL", (_iso(now), _iso(now), ct.id)).rowcount)

    # ------------------------------------------------------------------ người dùng

    def set_rsvp(self, code: str, user: str, on: bool, now: datetime) -> bool:
        ct = self.contests.require(code)
        cer = self.get(code)
        if on and (cer is None or cer.status(now) != "scheduled"):
            raise ContestError("Lễ chưa có lịch hoặc đã bắt đầu.")
        with self._connect(write=True) as c:
            if on:
                c.execute("INSERT INTO contest_ceremony_rsvps (contest_id, user_key, created) VALUES (?, ?, ?) "
                          "ON CONFLICT DO NOTHING", (ct.id, user, _iso(now)))
            else:
                c.execute("DELETE FROM contest_ceremony_rsvps WHERE contest_id = ? AND user_key = ?", (ct.id, user))
        return on

    def _winners(self, c: Conn, contest_id: int) -> set[str]:
        return {r[0] for r in c.execute("SELECT user_key FROM contest_prizes WHERE contest_id = ?",
                                        (contest_id,)).fetchall()}

    def view(self, code: str, user: str | None, now: datetime) -> dict[str, Any] | None:
        """Lễ cho trang người dùng: lịch, trạng thái, mình đã bấm Nhắc tôi chưa, có phải người thắng không."""
        ct = self.contests.require(code)
        cer = self.get(code)
        if cer is None:
            return None
        with self._connect() as c:
            rsvps = {r[0] for r in c.execute("SELECT user_key FROM contest_ceremony_rsvps WHERE contest_id = ?",
                                             (ct.id,)).fetchall()}
            winners = self._winners(c, ct.id)
        status = cer.status(now)
        return {"code": ct.code, "name": ct.name, "status": status, "status_label": STATUS_LABELS[status],
                "starts_at": _iso(cer.starts_at), "ends_at": _iso(cer.end_at(now)), "remind_at": _iso(cer.remind_at),
                "duration_s": cer.duration_s, "paused": bool(cer.paused_at) and status == "live",
                "music": {"bg": cer.music_bg, "award": cer.music_award},
                "palette": cer.palette, "palette_label": PALETTES.get(cer.palette, cer.palette),
                "title": cer.title, "subtitle": cer.subtitle, "rsvp_count": len(rsvps | winners),
                "rsvp": user in rsvps if user else False, "winner": user in winners if user else False}

    def admin_view(self, code: str, now: datetime) -> dict[str, Any] | None:
        ct = self.contests.require(code)
        base = self.view(code, None, now)
        if base is None:
            return None
        cer = self.get(code)
        assert cer is not None
        with self._connect() as c:
            reminded = int(c.execute("SELECT COUNT(*) FROM contest_ceremony_reminders WHERE contest_id = ? "
                                     "AND starts_at = ?", (ct.id, _iso(cer.starts_at))).fetchone()[0])
        return {**base, "reminded": reminded}

    def live_now(self, now: datetime) -> list[str]:
        """Mã giải đang diễn ra lễ (khóa sửa nhân vật)."""
        with self._connect() as c:
            rows = c.execute("SELECT c.code FROM contest_ceremonies e JOIN contests c ON c.id = e.contest_id "
                             "WHERE e.canceled_at IS NULL").fetchall()
        out = []
        for (code,) in rows:
            cer = self.get(code)
            if cer is not None and cer.status(now) == "live":
                out.append(code)
        return out

    def upcoming(self, now: datetime) -> list[dict[str, Any]]:
        """Lễ sắp hoặc đang diễn ra của mọi giải (cho băng rôn ở trang Giải đấu), sớm nhất trước."""
        with self._connect() as c:
            rows = c.execute("SELECT c.code FROM contest_ceremonies e JOIN contests c ON c.id = e.contest_id "
                             "WHERE e.canceled_at IS NULL ORDER BY e.starts_at").fetchall()
        out = []
        for (code,) in rows:
            v = self.view(code, None, now)
            if v is not None and v["status"] in ("scheduled", "live"):
                out.append(v)
        return out

    # ------------------------------------------------------------------ nhắc lịch, công bố bảng

    def due(self, now: datetime) -> list[Reminder]:
        """Lời nhắc chưa gửi của các lễ trong khoảng `REMIND_BEFORE_MIN` phút trước giờ lễ. Người nhận: người bấm
        Nhắc tôi và người thắng giải."""
        out: list[Reminder] = []
        for ct in self.contests.contests():
            cer = self.get(ct.code)
            if cer is None or cer.status(now) != "scheduled" or now < cer.remind_at:
                continue
            with self._connect() as c:
                rsvps = {r[0] for r in c.execute("SELECT user_key FROM contest_ceremony_rsvps WHERE contest_id = ?",
                                                 (ct.id,)).fetchall()}
                winners = self._winners(c, ct.id)
                done = {r[0] for r in c.execute("SELECT user_key FROM contest_ceremony_reminders WHERE contest_id = ? "
                                                "AND starts_at = ?", (ct.id, _iso(cer.starts_at))).fetchall()}
            out += [Reminder(ct, cer, u, u in winners) for u in sorted((rsvps | winners) - done)]
        return out

    def mark_reminded(self, r: Reminder, channels: list[str], now: datetime) -> None:
        with self._connect(write=True) as c:
            c.execute("INSERT INTO contest_ceremony_reminders (contest_id, user_key, starts_at, channels, sent_at) "
                      "VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
                      (r.contest.id, r.user_key, _iso(r.ceremony.starts_at), ",".join(channels) or "-", _iso(now)))

    def winner_count(self, code: str) -> int:
        ct = self.contests.require(code)
        with self._connect() as c:
            return len(self._winners(c, ct.id))

    def reveal_ended(self, now: datetime) -> list[str]:
        """Công bố bảng xếp hạng của các giải có lễ đã tới đoạn bảng chung cuộc (hoặc đã hết). Trả mã giải vừa
        công bố."""
        from wyckoff.ceremony_show import board_at

        done = []
        for ct in self.contests.contests():
            if ct.board_revealed_at:
                continue
            cer = self.get(ct.code)
            if cer is None or cer.status(now) in ("scheduled", "canceled"):
                continue
            awards = [p.award for p in self.contests.prize_rows(ct.code)]
            reached = cer.status(now) == "ended" or cer.elapsed(now) >= board_at(awards)
            if reached and self.contests.reveal(ct.code, now):
                done.append(ct.code)
        return done

    # ------------------------------------------------------------------ hội trường (#86 bước 7d)

    def pause(self, code: str, now: datetime) -> Ceremony:
        """Tạm dừng kịch bản (admin). Chỉ khi lễ đang diễn ra và chưa dừng."""
        ct = self.contests.require(code)
        cer = self.get(code)
        if cer is None or cer.status(now) != "live":
            raise ContestError("Lễ không đang diễn ra.")
        if cer.paused_at:
            raise ContestError("Kịch bản đang tạm dừng.")
        with self._connect(write=True) as c:
            c.execute("UPDATE contest_ceremonies SET paused_at = ?, updated = ? WHERE contest_id = ? "
                      "AND paused_at IS NULL", (_iso(now), _iso(now), ct.id))
        got = self.get(code)
        assert got is not None
        return got

    def resume(self, code: str, now: datetime) -> Ceremony:
        """Chạy tiếp: thời gian vừa dừng cộng vào tổng, lễ kết thúc muộn hơn chừng ấy."""
        ct = self.contests.require(code)
        cer = self.get(code)
        if cer is None or not cer.paused_at:
            raise ContestError("Kịch bản không tạm dừng.")
        add = max(0, round((now - datetime.fromisoformat(cer.paused_at)).total_seconds()))
        with self._connect(write=True) as c:
            c.execute("UPDATE contest_ceremonies SET paused_at = NULL, paused_total_s = paused_total_s + ?, "
                      "updated = ? WHERE contest_id = ? AND paused_at IS NOT NULL", (add, _iso(now), ct.id))
        got = self.get(code)
        assert got is not None
        return got

    def beat(self, code: str, user: str, clap: bool, now: datetime, reaction: str | None = None) -> None:
        """Tín hiệu đang xem (5 giây một lần), vỗ tay và icon cảm xúc. Chỉ khi lễ đang diễn ra."""
        if reaction is not None and reaction not in REACTIONS:
            raise ContestError("Icon cảm xúc không hợp lệ.")
        ct = self.contests.require(code)
        cer = self.get(code)
        if cer is None or cer.status(now) != "live":
            raise ContestError("Hội trường chỉ mở trong lúc lễ diễn ra.")
        stamp = now.astimezone(TZ).isoformat(timespec="milliseconds")

        def gap_ok(last: str | None) -> bool:
            return last is None or (now - datetime.fromisoformat(last)).total_seconds() >= CLAP_GAP_S

        with self._connect(write=True) as c:
            c.lock(f"ceremony-presence:{ct.id}:{user}")
            r = c.execute("SELECT clap_at, reaction_at FROM contest_ceremony_presence WHERE contest_id = ? "
                          "AND user_key = ?", (ct.id, user)).fetchone()
            if r is None:
                c.execute("INSERT INTO contest_ceremony_presence (contest_id, user_key, first_seen, seen_at) "
                          "VALUES (?, ?, ?, ?)", (ct.id, user, _iso(now), _iso(now)))
                r = (None, None)
            else:
                c.execute("UPDATE contest_ceremony_presence SET seen_at = ? WHERE contest_id = ? AND user_key = ?",
                          (_iso(now), ct.id, user))
            if clap and gap_ok(r[0]):
                c.execute("UPDATE contest_ceremony_presence SET clap_at = ?, claps = claps + 1 WHERE contest_id = ? "
                          "AND user_key = ?", (stamp, ct.id, user))
            if reaction and gap_ok(r[1]):
                c.execute("UPDATE contest_ceremony_presence SET reaction = ?, reaction_at = ? WHERE contest_id = ? "
                          "AND user_key = ?", (reaction, stamp, ct.id, user))

    def hall(self, code: str, user: str | None, now: datetime) -> dict[str, Any]:
        """Người đang xem: `SEATS` người vào trước có ghế (biệt danh, nhân vật, vừa vỗ tay chưa, icon cảm xúc vừa bấm),
        số còn lại, tổng lượt vỗ tay. Không có tài khoản đăng nhập: mỗi người một mã ngắn chỉ dùng để giữ ghế."""
        ct = self.contests.require(code)
        since = _iso(now - timedelta(seconds=PRESENT_S))
        with self._connect() as c:
            rows = c.execute("SELECT user_key, clap_at, reaction, reaction_at FROM contest_ceremony_presence "
                             "WHERE contest_id = ? AND seen_at >= ? ORDER BY first_seen, user_key",
                             (ct.id, since)).fetchall()
            claps = int(c.execute("SELECT COALESCE(SUM(claps), 0) FROM contest_ceremony_presence WHERE contest_id = ?",
                                  (ct.id,)).fetchone()[0])
        seated = rows[:SEATS]
        users = [r[0] for r in seated]
        names, avatars = self.contests.displays(users), self.contests.avatars(users)
        gowns = self.contests.gowns(users)

        def ago_ms(at: str | None, window: int) -> int | None:
            if not at:
                return None
            ms = (now - datetime.fromisoformat(at)).total_seconds() * 1000
            return round(ms) if 0 <= ms < window else None

        seats = []
        for u, clap_at, reaction, reaction_at in seated:
            r_ms = ago_ms(reaction_at, REACTION_SHOW_MS)
            seats.append({"id": seat_id(ct.id, u), "nickname": names.get(u, "Khách"), "avatar": avatars.get(u), "gown": u in gowns,
                          "clap_ms": ago_ms(clap_at, CLAP_SHOW_MS),
                          "reaction": reaction if r_ms is not None else None, "reaction_ms": r_ms,
                          "you": u == user})
        return {"present": len(rows), "seats": seats, "others": max(0, len(rows) - SEATS), "claps": claps,
                "you_present": any(r[0] == user for r in rows)}

    # ------------------------------------------------------------------ lời phát biểu của 3 hạng đầu

    def speakers(self, code: str) -> dict[str, str]:
        """Người được phát biểu (3 hạng đầu) và tên giải của họ."""
        from wyckoff.ceremony_show import SPEAKER_LABELS
        from wyckoff.contest_awards import prize_labels

        labels = prize_labels([p.award for p in self.contests.prize_rows(code)])
        return {u: lb for u, lb in labels.items() if lb in SPEAKER_LABELS}

    def speech(self, code: str, user: str) -> dict[str, Any] | None:
        """Lời phát biểu của mình (None khi không thuộc 3 hạng đầu)."""
        ct = self.contests.require(code)
        label = self.speakers(code).get(user)
        if label is None:
            return None
        with self._connect() as c:
            r = c.execute("SELECT text, status, updated FROM contest_ceremony_speeches WHERE contest_id = ? "
                          "AND user_key = ?", (ct.id, user)).fetchone()
        return {"label": label, "text": r[0] if r else "", "status": r[1] if r else None, "updated": r[2] if r else None,
                "max": SPEECH_MAX}

    def set_speech(self, code: str, user: str, text: str, now: datetime) -> dict[str, Any]:
        """Viết hoặc sửa lời phát biểu trước giờ lễ; sửa thì chờ admin duyệt lại. Chuỗi rỗng: xóa."""
        ct = self.contests.require(code)
        if user not in self.speakers(code):
            raise ContestError("Chỉ người nhận giải hạng 1 – 3 viết lời phát biểu.")
        cer = self.get(code)
        if cer is not None and cer.status(now) in ("live", "ended"):
            raise ContestError("Lễ đã bắt đầu, không sửa lời phát biểu được.")
        with self._connect(write=True) as c:
            if not " ".join(str(text).split()):
                c.execute("DELETE FROM contest_ceremony_speeches WHERE contest_id = ? AND user_key = ?", (ct.id, user))
            else:
                t = clean_speech(text)
                c.execute("INSERT INTO contest_ceremony_speeches (contest_id, user_key, text, status, updated) "
                          "VALUES (?, ?, ?, 'pending', ?) ON CONFLICT (contest_id, user_key) DO UPDATE SET "
                          "text = EXCLUDED.text, status = 'pending', updated = EXCLUDED.updated, reviewed_at = NULL",
                          (ct.id, user, t, _iso(now)))
        got = self.speech(code, user)
        assert got is not None
        return got

    def speeches(self, code: str) -> list[dict[str, Any]]:
        """Mọi lời phát biểu của giải cho admin duyệt (kèm tài khoản và tên giải)."""
        ct = self.contests.require(code)
        speakers = self.speakers(code)
        with self._connect() as c:
            rows = c.execute("SELECT user_key, text, status, updated, reviewed_at FROM contest_ceremony_speeches "
                             "WHERE contest_id = ? ORDER BY user_key", (ct.id,)).fetchall()
        names = self.contests.displays([r[0] for r in rows])
        return [{"login": r[0], "nickname": names.get(r[0]), "label": speakers.get(r[0]), "text": r[1],
                 "status": r[2], "updated": r[3], "reviewed_at": r[4]} for r in rows if r[0] in speakers]

    def review_speech(self, code: str, user: str, status: str, now: datetime) -> bool:
        """Admin duyệt (`approved`) hoặc ẩn (`hidden`) một lời phát biểu."""
        if status not in ("approved", "hidden"):
            raise ContestError("Trạng thái duyệt không hợp lệ.")
        ct = self.contests.require(code)
        with self._connect(write=True) as c:
            n = c.execute("UPDATE contest_ceremony_speeches SET status = ?, reviewed_at = ? WHERE contest_id = ? "
                          "AND user_key = ?", (status, _iso(now), ct.id, user)).rowcount
        if not n:
            raise ContestError("Không có lời phát biểu này.")
        return True

    def approved_speeches(self, code: str) -> dict[str, str]:
        """Lời phát biểu đã duyệt theo người dùng (dùng trong kịch bản)."""
        ct = self.contests.require(code)
        with self._connect() as c:
            rows = c.execute("SELECT user_key, text FROM contest_ceremony_speeches WHERE contest_id = ? "
                             "AND status = 'approved'", (ct.id,)).fetchall()
        return {r[0]: r[1] for r in rows}

    # ------------------------------------------------------------------ âm thanh

    def narration_dir(self, code: str) -> Path:
        return self.media / code

    def music_path(self, name: str) -> Path | None:
        """Đường dẫn file nhạc nếu tên hợp lệ và có trong thư mục nhạc."""
        if name not in music_files(self.media):
            return None
        return self.media / "music" / name

    def narration_path(self, code: str, key: str) -> Path | None:
        if not re.fullmatch(r"[0-9a-f]{16}", key):
            return None
        p = self.narration_dir(code) / f"{key}.mp3"
        return p if p.is_file() else None


def seat_id(contest_id: int, user: str) -> str:
    """Mã ngắn ổn định của một người trong một lễ, để giao diện giữ ghế; không suy ra được tài khoản."""
    import hashlib

    return hashlib.sha256(f"ceremony:{contest_id}:{user}".encode()).hexdigest()[:10]


WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"]


def when_text(t: datetime) -> str:
    """`20:00 Thứ Bảy, 05/12/2026`."""
    t = t.astimezone(TZ)
    return f"{t:%H:%M} {WEEKDAYS[t.weekday()]}, {t:%d/%m/%Y}"


def reminder_text(r: Reminder, link: str) -> tuple[str, str]:
    """Tiêu đề và nội dung lời nhắc (email và Telegram dùng chung). Không có số tiền, mã hay lệnh."""
    subject = f"Lễ trao giải {r.contest.name} bắt đầu lúc {r.ceremony.starts_at.astimezone(TZ):%H:%M}"
    lines = [f"Lễ trao giải {r.contest.name} bắt đầu lúc {when_text(r.ceremony.starts_at)}.",
             "Vào hội trường để xem bảng xếp hạng chung cuộc được công bố và vỗ tay cho người thắng."]
    if r.winner:
        lines.append("Bạn có tên trong danh sách nhận giải: nhân vật của bạn sẽ lên sân khấu.")
    lines += ["", link, "", "Giải đấu dùng tiền ảo, không phải khuyến nghị mua bán."]
    return subject, "\n".join(lines)


@dataclass
class SendResult:
    reminder: Reminder
    sent: list[str]          # kênh đã gửi được: email, telegram
    failed: list[str]        # kênh lỗi (lần chạy sau thử lại nếu chưa kênh nào được)


def send_reminders(store: CeremonyStore, now: datetime, public_url: str, *, email_of: Any, mailer: Any | None,
                   bot: Any | None, channels: Any | None, dry_run: bool = False) -> list[SendResult]:
    """Gửi lời nhắc đến hạn. `email_of(user)`: email đã xác minh hoặc None; `mailer`: có `send_strict` (None khi chưa
    cấu hình SMTP); `bot`: `TelegramSender` dùng chung; `channels`: `ChannelStore` (chat Telegram đã liên kết, công tắc).
    Ghi đã nhắc khi có kênh gửi được, hoặc khi người đó không có kênh nào (không thử lại vô ích); mọi kênh lỗi thì để
    lần chạy sau."""
    from wyckoff.alerts import AlertSendError
    from wyckoff.mailer import MailError

    out = []
    for r in store.due(now):
        subject, body = reminder_text(r, f"{public_url}/giai-dau/{r.contest.code}/le-trao-giai")
        targets: list[tuple[str, Any]] = []
        email = email_of(r.user_key)
        if email and mailer is not None:
            targets.append(("email", lambda to=email: (getattr(mailer, "send_strict", None) or mailer.send)(
                to, subject, body)))
        if bot is not None and channels is not None:
            prefs = channels.for_user(r.user_key).settings()
            if prefs.telegram_chat_id and prefs.telegram_enabled:
                targets.append(("telegram", lambda chat=prefs.telegram_chat_id: bot.to(chat).send(
                    f"{subject}\n\n{body}")))
        res = SendResult(r, [], [])
        for name, fn in targets:
            if dry_run:
                res.sent.append(name)
                continue
            try:
                fn()
                res.sent.append(name)
            except (AlertSendError, MailError, OSError):
                res.failed.append(name)
        if not dry_run and (res.sent or not targets):
            store.mark_reminded(r, res.sent, now)
        out.append(res)
    return out
