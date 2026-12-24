"""Thẻ chia sẻ thành tích giải đấu (#86 bước 6, docs/contests.md#thẻ-chia-sẻ).

- Người dùng bấm "Tạo thẻ chia sẻ" ở trang giải thì mới có link công khai `/chia-se/<token>` (token ngẫu nhiên). Thẻ chụp
  số liệu của phiên mới nhất đã xếp hạng lúc tạo: không đổi theo hạng về sau. Thu hồi thì link trả 404.
- Thẻ chỉ có biệt danh, tên giải, ngày tính, ROI, hạng hoặc phân vị, số phiên: không mã, số lượng, giá vốn, tổng tài sản
  (bất biến 4). Biệt danh bị admin ẩn sau khi tạo thì thẻ cũng hiện "Nhà đầu tư #<số>".
- Nền thẻ (Nền Thẻ Lì Xì, Đêm Sao đổi ở Sảnh Gieo Hạt, #103) lấy theo món chủ thẻ đang trang bị lúc xem, chỉ trả mã nền.
- Đếm lượt mở link (trang gọi `opened` từ trình duyệt, không lưu IP) và lượt đăng ký đến từ link (`signed_up`).
"""
from __future__ import annotations

import re
import secrets
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import date, datetime
from typing import Any, Callable, Iterator

from wyckoff.contests import ContestError, ContestStore, sessions_between
from wyckoff.db import Conn, Database, add_column_step, sql_step
from wyckoff.paper.calendar import TZ

MIGRATIONS = [
    sql_step(1, "thẻ chia sẻ thành tích giải đấu (#86 bước 6)",
             """CREATE TABLE IF NOT EXISTS share_cards (
                 token TEXT PRIMARY KEY,
                 user_key TEXT NOT NULL,
                 contest_id BIGINT NOT NULL,
                 profile_id BIGINT NOT NULL,
                 day TEXT NOT NULL,
                 nickname TEXT NOT NULL,
                 contest_name TEXT NOT NULL,
                 roi_pct DOUBLE PRECISION NOT NULL,
                 rank INTEGER NOT NULL,
                 entrants INTEGER NOT NULL,
                 top_pct INTEGER,
                 sessions INTEGER NOT NULL,
                 views INTEGER NOT NULL DEFAULT 0,
                 signups INTEGER NOT NULL DEFAULT 0,
                 created TEXT NOT NULL,
                 revoked_at TEXT)""",
             "CREATE INDEX IF NOT EXISTS share_cards_user ON share_cards (user_key, contest_id)"),
    add_column_step(2, "thẻ chia sẻ giải nhóm (#102 bước 5)", "share_cards", "kind", "TEXT NOT NULL DEFAULT 'monthly'"),
]

TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
MAX_ACTIVE = 20          # thẻ chưa thu hồi của một người trong một giải
COLS = ("token, user_key, contest_id, profile_id, day, nickname, contest_name, roi_pct, rank, entrants, top_pct, "
        "sessions, views, signups, created, revoked_at, kind")


@dataclass(frozen=True)
class ShareCard:
    token: str
    user_key: str
    contest_id: int
    profile_id: int
    day: date
    nickname: str
    contest_name: str
    roi_pct: float
    rank: int
    entrants: int
    top_pct: int | None      # chỉ có khi giải có từ `percentile_min_entrants` người
    sessions: int            # số phiên của giải tính tới `day`
    views: int
    signups: int
    created: str
    revoked_at: str | None
    kind: str = "monthly"    # monthly (giải tháng #86), league (giải nhóm #102)
    background: str | None = None     # nền thẻ đang trang bị (mã món ở wyckoff/arcade.py), không lưu trong bảng

    def public(self) -> dict[str, Any]:
        """Số liệu hiện trên thẻ và trang công khai: không có người dùng, lượt mở hay lượt đăng ký."""
        return {"token": self.token, "nickname": self.nickname, "contest": self.contest_name,
                "day": self.day.isoformat(), "roi_pct": self.roi_pct, "rank": self.rank, "entrants": self.entrants,
                "top_pct": self.top_pct, "sessions": self.sessions, "created": self.created, "kind": self.kind,
                "background": self.background}

    def own(self) -> dict[str, Any]:
        """Cho chính người tạo: thêm lượt mở, lượt đăng ký."""
        return {**self.public(), "views": self.views, "signups": self.signups}


def _card(r: Any) -> ShareCard:
    return ShareCard(r[0], r[1], int(r[2]), int(r[3]), date.fromisoformat(r[4]), r[5], r[6], float(r[7]), int(r[8]),
                     int(r[9]), None if r[10] is None else int(r[10]), int(r[11]), int(r[12]), int(r[13]), r[14], r[15],
                     r[16] or "monthly")


def _iso(t: datetime) -> str:
    return t.astimezone(TZ).isoformat(timespec="seconds")


def valid_token(token: str) -> bool:
    return bool(TOKEN_RE.match(token))


class ShareStore:
    """Thẻ chia sẻ của mọi người dùng. Tạo, xem danh sách, thu hồi nhận `user` tường minh; xem công khai theo token."""

    def __init__(self, db: Database, contests: ContestStore) -> None:
        self.db = db
        self.contests = contests
        # Món đang trang bị (`ArcadeStore.worn`): (ô, tài khoản) -> mã món; app gắn khi dựng
        self.worn: Callable[[str, list[str]], dict[str, str]] = lambda slot, users: {}

    def _dress(self, cards: list[ShareCard]) -> list[ShareCard]:
        """Gắn nền thẻ mà chủ thẻ đang trang bị."""
        bg = self.worn("card", list({x.user_key for x in cards}))
        return [replace(x, background=bg.get(x.user_key)) for x in cards]

    @contextmanager
    def _connect(self, *, write: bool = False) -> Iterator[Conn]:
        self.db.migrate("share_cards", MIGRATIONS)
        with self.db.connect(write=write) as c:
            yield c

    def _get(self, c: Conn, token: str) -> ShareCard | None:
        r = c.execute(f"SELECT {COLS} FROM share_cards WHERE token = ?", (token,)).fetchone()
        return _card(r) if r else None

    def create(self, code: str, user: str, now: datetime) -> ShareCard:
        return self._dress([self._create(code, user, now)])[0]

    def _create(self, code: str, user: str, now: datetime) -> ShareCard:
        """Chụp số liệu phiên mới nhất đã xếp hạng của người dùng. Cùng phiên đã có thẻ chưa thu hồi thì trả thẻ đó."""
        ct = self.contests.get(code)
        if ct is None:
            raise ContestError(f"Không có giải {code}.")
        e = self.contests.entry(code, user)
        if e is None or e.left_at is not None:
            raise ContestError("Chỉ người đang tham gia giải mới tạo được thẻ chia sẻ.")
        if e.disqualified_reason:
            raise ContestError("Tài khoản đã bị loại khỏi giải, không tạo được thẻ chia sẻ.")
        prof = self.contests.profile(user)
        if prof is None:
            raise ContestError("Đặt biệt danh trước khi tạo thẻ chia sẻ.")
        # Bảng đang đóng băng (#86 bước 7c) thì thẻ chụp phiên cuối trước đóng băng, không lộ hạng mới
        day = self.contests.visible_day(code)
        mine = next((s for s in self.contests.standings(code, day) if s.user_key == user), None) if day else None
        if mine is None:
            if self.contests.frozen(code):
                raise ContestError("Bảng xếp hạng đang đóng băng tới lễ trao giải, chưa tạo được thẻ có hạng mới.")
            raise ContestError("Chưa có hạng: thẻ chia sẻ có sau phiên đầu tiên được xếp hạng.")
        top = mine.top_pct if mine.entrants >= self.contests.cfg.percentile_min_entrants else None
        with self._connect(write=True) as c:
            c.lock(f"share:{user}")
            r = c.execute(f"SELECT {COLS} FROM share_cards WHERE user_key = ? AND contest_id = ? AND day = ? "
                          "AND revoked_at IS NULL", (user, ct.id, day.isoformat())).fetchone()
            if r is not None:
                return _card(r)
            active = int(c.execute("SELECT COUNT(*) FROM share_cards WHERE user_key = ? AND contest_id = ? "
                                   "AND revoked_at IS NULL", (user, ct.id)).fetchone()[0])
            if active >= MAX_ACTIVE:
                raise ContestError(f"Đã có {MAX_ACTIVE} thẻ trong giải này. Thu hồi bớt thẻ cũ trước.")
            token = secrets.token_urlsafe(16)
            c.execute(
                "INSERT INTO share_cards (token, user_key, contest_id, profile_id, day, nickname, contest_name, roi_pct, "
                "rank, entrants, top_pct, sessions, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (token, user, ct.id, prof["id"], day.isoformat(), prof["display"], ct.name, mine.roi_pct, mine.rank,
                 mine.entrants, top, sessions_between(ct.start_day, day, self.contests.holidays), _iso(now)))
            card = self._get(c, token)
        assert card is not None
        return card

    def mine(self, code: str, user: str) -> list[ShareCard]:
        """Thẻ chưa thu hồi của người dùng trong giải, mới nhất trước."""
        ct = self.contests.get(code)
        return self._mine(ct.id, user) if ct is not None else []

    def _mine(self, contest_id: int, user: str) -> list[ShareCard]:
        with self._connect() as c:
            rows = c.execute(f"SELECT {COLS} FROM share_cards WHERE user_key = ? AND contest_id = ? "
                             "AND revoked_at IS NULL ORDER BY created DESC", (user, contest_id)).fetchall()
        return self._dress([_card(r) for r in rows])

    # ------------------------------------------------------------------ giải nhóm (#102 bước 5)

    def create_league(self, leagues: Any, code: str, user: str, now: datetime) -> ShareCard:
        return self._dress([self._create_league(leagues, code, user, now)])[0]

    def _create_league(self, leagues: Any, code: str, user: str, now: datetime) -> ShareCard:
        """Thẻ của thành viên giải nhóm: chụp hạng, ROI phiên mới nhất đã xếp (đang diễn ra hay đã kết thúc). Không
        có phân vị (giải nhỏ), không mã hay lệnh. Cùng phiên đã có thẻ chưa thu hồi thì trả thẻ đó."""
        lg = leagues.get(code, user)                       # không phải thành viên: LeagueNotFound
        prof = self.contests.profile(user)
        if prof is None:
            raise ContestError("Đặt biệt danh trước khi tạo thẻ chia sẻ.")
        rows = leagues.standings(code)
        mine = next((r for r in rows if r["user_key"] == user), None)
        if mine is None:
            raise ContestError("Chưa có hạng: thẻ chia sẻ có sau phiên đầu tiên được xếp hạng.")
        with self.contests._connect() as c:
            day = date.fromisoformat(c.execute("SELECT MAX(day) FROM contest_standings WHERE contest_id = ?",
                                               (lg.id,)).fetchone()[0])
        with self._connect(write=True) as c:
            c.lock(f"share:{user}")
            r = c.execute(f"SELECT {COLS} FROM share_cards WHERE user_key = ? AND contest_id = ? AND day = ? "
                          "AND revoked_at IS NULL", (user, lg.id, day.isoformat())).fetchone()
            if r is not None:
                return _card(r)
            active = int(c.execute("SELECT COUNT(*) FROM share_cards WHERE user_key = ? AND contest_id = ? "
                                   "AND revoked_at IS NULL", (user, lg.id)).fetchone()[0])
            if active >= MAX_ACTIVE:
                raise ContestError(f"Đã có {MAX_ACTIVE} thẻ trong giải này. Thu hồi bớt thẻ cũ trước.")
            token = secrets.token_urlsafe(16)
            c.execute(
                "INSERT INTO share_cards (token, user_key, contest_id, profile_id, day, nickname, contest_name, roi_pct, "
                "rank, entrants, top_pct, sessions, created, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (token, user, lg.id, prof["id"], day.isoformat(), prof["display"], lg.name, mine["roi_pct"],
                 mine["rank"], mine["entrants"], None, sessions_between(lg.start_day, day, self.contests.holidays),
                 _iso(now), "league"))
            card = self._get(c, token)
        assert card is not None
        return card

    def mine_league(self, leagues: Any, code: str, user: str) -> list[ShareCard]:
        return self._mine(leagues.get(code, user).id, user)

    def revoke(self, token: str, user: str, now: datetime) -> bool:
        """Thu hồi thẻ của chính mình. Trả False khi không có thẻ đó (hoặc của người khác)."""
        if not valid_token(token):
            return False
        with self._connect(write=True) as c:
            card = self._get(c, token)
            if card is None or card.user_key != user:
                return False
            if card.revoked_at is None:
                c.execute("UPDATE share_cards SET revoked_at = ? WHERE token = ?", (_iso(now), token))
        return True

    def public(self, token: str) -> dict[str, Any] | None:
        """Số liệu công khai của thẻ; đã thu hồi hoặc không có thì None. Biệt danh bị ẩn sau khi tạo thì thay luôn."""
        if not valid_token(token):
            return None
        with self._connect() as c:
            card = self._get(c, token)
            if card is None or card.revoked_at is not None:
                return None
            r = c.execute("SELECT hidden FROM contest_profiles WHERE id = ?", (card.profile_id,)).fetchone()
            code = c.execute("SELECT code FROM contests WHERE id = ?", (card.contest_id,)).fetchone()
        out = self._dress([card])[0].public()
        if r is not None and r[0]:
            out["nickname"] = f"Nhà đầu tư #{card.profile_id}"
        # Huy chương nhận ở giải này (tính lúc xem: thẻ tạo trong giải vẫn hiện huy chương sau lễ)
        out["medal"] = self.contests.medal_kind(code[0], card.user_key) if code and card.kind == "monthly" else None
        return out

    def _bump(self, token: str, column: str) -> bool:
        if not valid_token(token):
            return False
        with self._connect(write=True) as c:
            n = c.execute(f"UPDATE share_cards SET {column} = {column} + 1 WHERE token = ? AND revoked_at IS NULL",
                          (token,)).rowcount
        return bool(n)

    def opened(self, token: str) -> bool:
        """Một lượt mở link (trang công khai gọi từ trình duyệt, mỗi phiên trình duyệt một lần)."""
        return self._bump(token, "views")

    def signed_up(self, token: str) -> bool:
        """Một tài khoản mới đăng ký từ link của thẻ."""
        return self._bump(token, "signups")
