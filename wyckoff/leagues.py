"""Giải nhóm do người dùng tạo (#102, docs/private-league.md), bước 1: tạo giải, mã mời, vào giải, quyền chủ giải.

- Giải nhóm là một dòng `contests` có `kind = 'league'`: dùng chung tài khoản giải (`paper_accounts.contest_id`),
  `contest_entries`, biệt danh của giải tháng (#86). Không có giải thưởng, không admin duyệt.
- Chỉ thành viên đọc được giải; người khác và mã sai nhận cùng một lỗi `LeagueNotFound` (không lộ giải có tồn tại).
  Trang mời (`preview`) chỉ có thông tin công khai trong nhóm: tên, chủ giải, số thành viên, thời gian, luật.
- Luật khóa lúc phiên đầu bắt đầu. Trước đó chủ giải sửa được (`update`), `settings.version` tăng, thành viên đồng ý
  lại (`contest_entries.rules_version`).
- Xếp hạng, Mamola Score, huy hiệu ở bước 2; API, giao diện ở bước 3.
"""
from __future__ import annotations

import json
import re
import secrets
from dataclasses import asdict, dataclass, replace
from datetime import date, datetime, time
from typing import Any, Iterable

from wyckoff.contests import (C_COLS, LEAGUE, Contest, ContestConfig, ContestError, ContestStore, _contest, _iso,
                              _plain, session_days, sessions_between)
from wyckoff.paper.calendar import TZ, add_trading_days, is_trading_day, next_trading_day, previous_trading_day

# Mã mời: 6 ký tự, bỏ chữ dễ nhầm (0/O, 1/I/L); hiện kèm tiền tố "MML-". 31^6 ≈ 887 triệu mã.
INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
INVITE_LEN = 6
INVITE_PREFIX = "MML-"
DURATIONS = {"week": 5, "month": 20, "quarter": 60}   # số phiên
CAPITALS = (100_000_000, 500_000_000, 1_000_000_000)
FORMATS = ("roi", "score")
WEIGHTS = (None, 20, 30, 50)                          # tỷ trọng tối đa một mã, % tổng tài sản; None là tắt
MEMBERS = (2, 50)
NAME_LEN = (3, 40)
DESC_MAX = 200
START_WITHIN_DAYS = 14                                # ngày bắt đầu chọn được trong bấy nhiêu ngày tới
LATE_JOIN_SHARE = 0.25                                # vào muộn tới hết 25% số phiên
SESSION_CLOSE = time(15, 0)
KICKED = "Chủ giải mời ra"


class LeagueNotFound(ContestError):
    """Không có giải nhóm này, hoặc người hỏi không phải thành viên."""

    def __init__(self) -> None:
        super().__init__("Không tìm thấy giải nhóm.")


class NotOwner(ContestError):
    def __init__(self) -> None:
        super().__init__("Chỉ chủ giải làm được việc này.")


@dataclass(frozen=True)
class LeagueSettings:
    """Luật của một giải nhóm, lưu JSON ở `contests.settings`. Hằng số điểm chụp từ config lúc tạo để đổi config không
    làm đổi điểm giải đang chạy."""
    duration: str = "month"
    sessions: int = 20
    format: str = "score"
    max_weight_pct: int | None = 30
    late_join: bool = True
    max_members: int = 50
    return_span_pct: float = 20.0
    mdd_span_pct: float = 20.0
    version: int = 1

    @classmethod
    def of(cls, raw: dict[str, Any]) -> "LeagueSettings":
        known = {k: v for k, v in raw.items() if k in cls.__dataclass_fields__}
        return cls(**known)


def normalize_code(text: str) -> str | None:
    """Mã mời người dùng gõ -> 6 ký tự chuẩn, sai thì None. Nhận chữ thường, khoảng trắng, có hoặc không tiền tố MML-."""
    s = re.sub(r"[\s-]", "", (text or "").upper())
    if s.startswith(INVITE_PREFIX[:-1]):
        s = s[len(INVITE_PREFIX) - 1:]
    return s if len(s) == INVITE_LEN and all(ch in INVITE_ALPHABET for ch in s) else None


def display_code(code: str) -> str:
    """'7KQ2XD' -> 'MML-7KQ2XD'."""
    return INVITE_PREFIX + code


def new_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_LEN))


def text_error(text: str, cfg: ContestConfig) -> str | None:
    """Tên, mô tả có từ thô tục (`nickname_banned`, so sau khi bỏ dấu, tách theo ký tự không phải chữ số) thì báo."""
    tokens = [t for t in re.split(r"[\W_]+", _plain(text)) if t]
    return "Tên hoặc mô tả có từ ngữ không phù hợp." if any(t in cfg.nickname_banned for t in tokens) else None


def late_join_sessions(st: LeagueSettings) -> int:
    """Vào muộn được tới hết phiên thứ mấy (0: chỉ trước phiên đầu)."""
    return max(1, int(st.sessions * LATE_JOIN_SHARE)) if st.late_join else 0


def first_open_session(now: datetime, holidays: Iterable[date] = ()) -> date:
    """Phiên sớm nhất giải mới tạo được bắt đầu: phiên giao dịch kế tiếp sau hôm nay (giải tạo trong phiên không tính
    phiên đang chạy, để có sảnh chờ)."""
    return next_trading_day(now.astimezone(TZ).date(), holidays)


def last_done_session(now: datetime, holidays: Iterable[date] = ()) -> date:
    """Phiên gần nhất đã đóng cửa lúc `now` (hôm nay nếu là ngày giao dịch và đã qua 15:00)."""
    local = now.astimezone(TZ)
    today = local.date()
    if is_trading_day(today, holidays) and local.time() >= SESSION_CLOSE:
        return today
    return previous_trading_day(today, holidays)


class LeagueStore:
    """Giải nhóm của mọi người dùng; mọi thao tác nhận `user` tường minh và kiểm tra quyền."""

    def __init__(self, contests: ContestStore) -> None:
        self.contests = contests
        self.cfg = contests.cfg
        self.holidays = contests.holidays

    # ------------------------------------------------------------------ đọc

    def _by(self, column: str, value: str) -> Contest | None:
        with self.contests._connect() as c:
            r = c.execute(f"SELECT {C_COLS} FROM contests WHERE kind = ? AND {column} = ?", (LEAGUE, value)).fetchone()
        return _contest(r) if r else None

    def _member(self, code: str, user: str) -> Contest:
        """Giải mà `user` đang là thành viên (chưa rời, chưa bị mời ra); không thì `LeagueNotFound`."""
        lg = self._by("code", code)
        if lg is None:
            raise LeagueNotFound()
        e = self._entry(lg, user)
        if e is None or e["left_at"] is not None:
            raise LeagueNotFound()
        return lg

    def _owned(self, code: str, user: str) -> Contest:
        lg = self._member(code, user)
        if lg.owner_key != user:
            raise NotOwner()
        return lg

    def _entry(self, lg: Contest, user: str) -> dict[str, Any] | None:
        with self.contests._connect() as c:
            r = c.execute("SELECT account_id, joined_at, left_at, disqualified_reason, rules_version FROM contest_entries "
                          "WHERE contest_id = ? AND user_key = ?", (lg.id, user)).fetchone()
        return ({"account_id": int(r[0]), "joined_at": r[1], "left_at": r[2], "reason": r[3], "rules_version": int(r[4])}
                if r else None)

    def _members(self, lg: Contest) -> list[str]:
        with self.contests._connect() as c:
            rows = c.execute("SELECT user_key FROM contest_entries WHERE contest_id = ? AND left_at IS NULL "
                             "ORDER BY joined_at, user_key", (lg.id,)).fetchall()
        return [r[0] for r in rows]

    def get(self, code: str, user: str) -> Contest:
        return self._member(code, user)

    def settings(self, lg: Contest) -> LeagueSettings:
        return LeagueSettings.of(lg.settings)

    def status(self, lg: Contest, now: datetime) -> str:
        """upcoming (sảnh chờ), running, ended, canceled."""
        if lg.closed_at and lg.end_day < lg.start_day:
            return "canceled"
        if lg.closed_at or now.astimezone(TZ).date() > lg.end_day:
            return "ended"
        return "running" if now.astimezone(TZ).date() >= lg.start_day else "upcoming"

    def view(self, lg: Contest, user: str, now: datetime) -> dict[str, Any]:
        """Thông tin giải cho thành viên và trang mời: không có tài khoản đăng nhập, email của ai."""
        st = self.settings(lg)
        members = self._members(lg)
        names = self.contests.displays([lg.owner_key or ""] + members)
        today = now.astimezone(TZ).date()
        return {"code": lg.code, "name": lg.name, "description": lg.description, "status": self.status(lg, now),
                "owner": names.get(lg.owner_key or "", "Nhà đầu tư"), "is_owner": lg.owner_key == user,
                "start_day": lg.start_day.isoformat(), "end_day": lg.end_day.isoformat(), "capital": lg.capital,
                "format": lg.format, "max_weight_pct": st.max_weight_pct, "late_join_sessions": late_join_sessions(st),
                "max_members": st.max_members, "sessions": st.sessions, "rules_version": st.version,
                "members": len(members),
                "session_no": (sessions_between(lg.start_day, min(today, lg.end_day), self.holidays)
                               if today >= lg.start_day else 0)}

    def mine(self, user: str, now: datetime) -> list[dict[str, Any]]:
        """Giải nhóm `user` đang tham gia, kèm mã mời nếu là chủ giải. Đang diễn ra, sảnh chờ trước, rồi đã kết thúc."""
        with self.contests._connect() as c:
            rows = c.execute(f"SELECT {', '.join('c.' + x.strip() for x in C_COLS.split(','))} FROM contests c "
                             "JOIN contest_entries e ON e.contest_id = c.id WHERE c.kind = ? AND e.user_key = ? "
                             "AND e.left_at IS NULL ORDER BY c.start_day DESC, c.id DESC", (LEAGUE, user)).fetchall()
        order = {"running": 0, "upcoming": 1, "ended": 2, "canceled": 3}
        out = []
        for lg in (_contest(r) for r in rows):
            item = self.view(lg, user, now)
            if lg.owner_key == user:
                item["invite_code"] = display_code(lg.invite_code or "")
            out.append(item)
        return sorted(out, key=lambda x: order[x["status"]])

    def preview(self, invite: str, user: str, now: datetime) -> dict[str, Any]:
        """Trang mời: giải theo mã mời (cần đăng nhập, route giới hạn tần suất). Mã sai, giải đã hủy thì
        `LeagueNotFound`. `joined`: đã là thành viên; `can_join`: còn nhận người."""
        lg = self._invited(invite)
        e = self._entry(lg, user)
        item = self.view(lg, user, now)
        item["joined"] = e is not None and e["left_at"] is None
        item["can_join"] = self._join_issue(lg, user, now) is None
        return item

    def _invited(self, invite: str) -> Contest:
        code = normalize_code(invite)
        lg = self._by("invite_code", code) if code else None
        if lg is None or lg.closed_at is not None:
            raise LeagueNotFound()
        return lg

    # ------------------------------------------------------------------ giới hạn

    def _active_count(self, user: str, today: date, *, owned: bool) -> int:
        with self.contests._connect() as c:
            if owned:
                return int(c.execute("SELECT COUNT(*) FROM contests WHERE kind = ? AND owner_key = ? AND closed_at IS NULL "
                                     "AND end_day >= ?", (LEAGUE, user, today.isoformat())).fetchone()[0])
            return int(c.execute("SELECT COUNT(*) FROM contest_entries e JOIN contests c ON c.id = e.contest_id "
                                 "WHERE e.user_key = ? AND e.left_at IS NULL AND c.closed_at IS NULL AND c.end_day >= ?",
                                 (user, today.isoformat())).fetchone()[0])

    def _join_issue(self, lg: Contest, user: str, now: datetime) -> str | None:
        """Lý do chưa vào được giải, vào được thì None (đã là thành viên cũng None)."""
        e = self._entry(lg, user)
        if e is not None and e["left_at"] is None:
            return None
        if e is not None and e["reason"] == KICKED:
            return "Chủ giải đã mời bạn ra khỏi giải này."
        st = self.settings(lg)
        today = now.astimezone(TZ).date()
        if lg.closed_at or today > lg.end_day:
            return "Giải đã kết thúc."
        if today >= lg.start_day and sessions_between(lg.start_day, today, self.holidays) > late_join_sessions(st):
            return "Giải đã qua thời gian cho vào muộn."
        if len(self._members(lg)) >= st.max_members:
            return f"Giải đã đủ {st.max_members} thành viên."
        if e is None and self._active_count(user, today, owned=False) >= self.cfg.league_max_joined:
            return f"Bạn đang tham gia {self.cfg.league_max_joined} giải, hãy chờ một giải kết thúc."
        return None

    # ------------------------------------------------------------------ tạo, sửa

    def _validate(self, name: str, description: str | None, duration: str, capital: int, fmt: str,
                  max_weight_pct: int | None, max_members: int) -> None:
        if not NAME_LEN[0] <= len(name) <= NAME_LEN[1]:
            raise ContestError(f"Tên giải dài {NAME_LEN[0]} – {NAME_LEN[1]} ký tự.")
        if description is not None and len(description) > DESC_MAX:
            raise ContestError(f"Mô tả tối đa {DESC_MAX} ký tự.")
        err = text_error(f"{name} {description or ''}", self.cfg)
        if err:
            raise ContestError(err)
        if duration not in DURATIONS:
            raise ContestError("Thời lượng phải là 1 tuần, 1 tháng hoặc 1 quý.")
        if capital not in CAPITALS:
            raise ContestError("Vốn phải là 100 triệu, 500 triệu hoặc 1 tỷ đồng.")
        if fmt not in FORMATS:
            raise ContestError("Thể thức không hợp lệ.")
        if max_weight_pct not in WEIGHTS:
            raise ContestError("Tỷ trọng tối đa một mã phải là Tắt, 20%, 30% hoặc 50%.")
        if not MEMBERS[0] <= max_members <= MEMBERS[1]:
            raise ContestError(f"Số thành viên từ {MEMBERS[0]} tới {MEMBERS[1]}.")

    def _window(self, start: date | None, duration: str, now: datetime) -> tuple[date, date]:
        earliest = first_open_session(now, self.holidays)
        start = start or earliest
        today = now.astimezone(TZ).date()
        if start < earliest or (start - today).days > START_WITHIN_DAYS or not is_trading_day(start, self.holidays):
            raise ContestError(f"Ngày bắt đầu là một ngày giao dịch từ {earliest:%d/%m/%Y}, "
                               f"trong {START_WITHIN_DAYS} ngày tới.")
        return start, add_trading_days(start, DURATIONS[duration] - 1, self.holidays)

    def create(self, owner: str, now: datetime, *, name: str, description: str | None = None, duration: str = "month",
               start: date | None = None, capital: int = CAPITALS[0], fmt: str = "score",
               max_weight_pct: int | None = 30, late_join: bool = True, max_members: int = MEMBERS[1]) -> Contest:
        """Tạo giải nhóm, chủ giải vào giải ngay (đồng ý luật bản 1). Cần biệt danh; phiên chơi thử không tạo được."""
        if owner.startswith("trial:"):
            raise ContestError("Phiên chơi thử không tạo giải được, hãy đăng ký tài khoản.")
        if self.contests.profile(owner) is None:
            raise ContestError("Đặt biệt danh trước khi tạo giải.")
        name, description = name.strip(), (description or "").strip() or None
        self._validate(name, description, duration, capital, fmt, max_weight_pct, max_members)
        start_day, end_day = self._window(start, duration, now)
        today = now.astimezone(TZ).date()
        if self._active_count(owner, today, owned=True) >= self.cfg.league_max_owned:
            raise ContestError(f"Bạn đang có {self.cfg.league_max_owned} giải tự tạo chưa kết thúc.")
        if self._active_count(owner, today, owned=False) >= self.cfg.league_max_joined:
            raise ContestError(f"Bạn đang tham gia {self.cfg.league_max_joined} giải, hãy chờ một giải kết thúc.")
        st = LeagueSettings(duration=duration, sessions=DURATIONS[duration], format=fmt, max_weight_pct=max_weight_pct,
                            late_join=late_join, max_members=max_members,
                            return_span_pct=self.cfg.league_return_span_pct, mdd_span_pct=self.cfg.league_mdd_span_pct)
        with self.contests._connect(write=True) as c:
            c.lock(f"league-owner:{owner}")
            for _ in range(10):
                code, invite = f"nhom-{secrets.token_hex(5)}", new_invite_code()
                if c.execute("SELECT 1 FROM contests WHERE code = ? OR invite_code = ?", (code, invite)).fetchone() is None:
                    break
            else:   # pragma: no cover - 10 lần trùng liên tiếp gần như không xảy ra
                raise ContestError("Chưa tạo được mã mời, thử lại.")
            c.execute("INSERT INTO contests (code, name, open_day, start_day, end_day, capital, created, kind, owner_key, "
                      "invite_code, format, description, settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                      (code, name, today.isoformat(), start_day.isoformat(), end_day.isoformat(), capital, _iso(now),
                       LEAGUE, owner, invite, fmt, description, json.dumps(asdict(st))))
        lg = self._by("code", code)
        assert lg is not None
        self._add(lg, owner, now, st.version)
        return lg

    def _add(self, lg: Contest, user: str, now: datetime, version: int) -> None:
        acc = self.contests.papers.for_user(user).open_contest_account(lg.id, lg.capital, now)
        with self.contests._connect(write=True) as c:
            c.execute("INSERT INTO contest_entries (contest_id, user_key, account_id, joined_at, rules_version) "
                      "VALUES (?, ?, ?, ?, ?) ON CONFLICT (contest_id, user_key) DO UPDATE SET left_at = NULL, "
                      "rules_version = EXCLUDED.rules_version", (lg.id, user, acc.id, _iso(now), version))

    def update(self, code: str, owner: str, now: datetime, **changes: Any) -> Contest:
        """Chủ giải sửa tên, mô tả, luật trước phiên đầu. Luật đổi thì `version` tăng: thành viên khác đồng ý lại (bước
        3), chủ giải coi như đã đồng ý. Đổi thời lượng hay ngày bắt đầu tính lại phiên cuối."""
        lg = self._owned(code, owner)
        if self.status(lg, now) != "upcoming":
            raise ContestError("Giải đã bắt đầu, luật đã khóa.")
        allowed = {"name", "description", "duration", "start", "capital", "fmt", "max_weight_pct", "late_join",
                   "max_members"}
        bad = set(changes) - allowed
        if bad:
            raise ContestError(f"Không sửa được: {', '.join(sorted(bad))}.")
        st = self.settings(lg)
        cur = {"name": lg.name, "description": lg.description, "duration": st.duration, "start": lg.start_day,
               "capital": lg.capital, "fmt": lg.format, "max_weight_pct": st.max_weight_pct, "late_join": st.late_join,
               "max_members": st.max_members}
        new = {**cur, **changes}
        new["name"] = str(new["name"]).strip()
        new["description"] = (new["description"] or "").strip() or None
        self._validate(new["name"], new["description"], new["duration"], new["capital"], new["fmt"],
                       new["max_weight_pct"], new["max_members"])
        if new["max_members"] < len(self._members(lg)):
            raise ContestError("Số thành viên tối đa nhỏ hơn số người đã vào.")
        start_day, end_day = ((lg.start_day, lg.end_day) if (new["start"], new["duration"]) == (cur["start"], cur["duration"])
                              else self._window(new["start"], new["duration"], now))
        rules = {k: new[k] for k in allowed - {"name", "description"}} != {k: cur[k] for k in allowed - {"name", "description"}}
        st2 = replace(st, duration=new["duration"], sessions=DURATIONS[new["duration"]], format=new["fmt"],
                      max_weight_pct=new["max_weight_pct"], late_join=new["late_join"], max_members=new["max_members"],
                      version=st.version + (1 if rules else 0))
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contests SET name = ?, description = ?, start_day = ?, end_day = ?, capital = ?, format = ?, "
                      "settings = ? WHERE id = ?", (new["name"], new["description"], start_day.isoformat(),
                                                    end_day.isoformat(), new["capital"], new["fmt"],
                                                    json.dumps(asdict(st2)), lg.id))
            if new["capital"] != lg.capital:   # trước phiên đầu chưa có lệnh khớp: đổi vốn của mọi tài khoản giải
                self._recapital(c, lg, new["capital"])
            if rules:
                c.execute("UPDATE contest_entries SET rules_version = ? WHERE contest_id = ? AND user_key = ?",
                          (st2.version, lg.id, owner))
        got = self._by("code", code)
        assert got is not None
        return got

    @staticmethod
    def _recapital(c: Any, lg: Contest, capital: int) -> None:
        """Đổi vốn trước phiên đầu: sửa `paper_accounts.capital` và dòng vốn của sổ cái (chưa có lệnh khớp nào vì
        lệnh trước phiên đầu không được nhận)."""
        c.execute("UPDATE paper_accounts SET capital = ? WHERE contest_id = ?", (capital, lg.id))
        c.execute("UPDATE paper_ledger SET amount = ? WHERE kind = 'capital' AND account_id IN "
                  "(SELECT id FROM paper_accounts WHERE contest_id = ?)", (capital, lg.id))

    def regenerate_code(self, code: str, owner: str) -> str:
        """Tạo lại mã mời; mã cũ hết hiệu lực. Trả mã mới dạng MML-XXXXXX."""
        lg = self._owned(code, owner)
        with self.contests._connect(write=True) as c:
            while True:
                invite = new_invite_code()
                if c.execute("SELECT 1 FROM contests WHERE invite_code = ?", (invite,)).fetchone() is None:
                    break
            c.execute("UPDATE contests SET invite_code = ? WHERE id = ?", (invite, lg.id))
        return display_code(invite)

    # ------------------------------------------------------------------ thành viên

    def join(self, invite: str, user: str, now: datetime, rules_version: int) -> Contest:
        """Vào giải bằng mã mời, sau khi đồng ý luật bản `rules_version` (phải đúng bản hiện hành). Cần biệt danh.
        Đã là thành viên thì trả như cũ; đã rời thì vào lại cùng tài khoản (không cấp vốn mới)."""
        if user.startswith("trial:"):
            raise ContestError("Phiên chơi thử không tham gia giải được, hãy đăng ký tài khoản.")
        if self.contests.profile(user) is None:
            raise ContestError("Đặt biệt danh trước khi tham gia giải.")
        lg = self._invited(invite)
        with self.contests._connect(write=True) as c:
            c.lock(f"league:{lg.id}")
            issue = self._join_issue(lg, user, now)
            if issue:
                raise ContestError(issue)
            st = self.settings(lg)
            if rules_version != st.version:
                raise ContestError("Luật giải vừa đổi, hãy đọc lại trước khi vào.")
        self._add(lg, user, now, st.version)
        return lg

    def accept_rules(self, code: str, user: str, rules_version: int) -> None:
        """Thành viên đồng ý luật mới sau khi chủ giải sửa."""
        lg = self._member(code, user)
        if rules_version != self.settings(lg).version:
            raise ContestError("Luật giải vừa đổi, hãy đọc lại.")
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contest_entries SET rules_version = ? WHERE contest_id = ? AND user_key = ?",
                      (rules_version, lg.id, user))

    def members(self, code: str, user: str) -> list[dict[str, Any]]:
        """Thành viên cho sảnh chờ: biệt danh, chủ giải, đã đồng ý luật hiện hành chưa. Không có tài khoản đăng nhập."""
        lg = self._member(code, user)
        version = self.settings(lg).version
        users = self._members(lg)
        names = self.contests.displays(users)
        with self.contests._connect() as c:
            agreed = {r[0]: int(r[1]) >= version for r in c.execute(
                "SELECT user_key, rules_version FROM contest_entries WHERE contest_id = ?", (lg.id,)).fetchall()}
        return [{"nickname": names.get(u, "Nhà đầu tư"), "owner": u == lg.owner_key, "you": u == user,
                 "agreed": agreed.get(u, False)} for u in users]

    def leave(self, code: str, user: str, now: datetime) -> bool:
        """Rời giải: giữ tài khoản (chỉ xem), bỏ khỏi bảng từ phiên sau. Chủ giải không rời được, hủy hoặc kết thúc."""
        lg = self._member(code, user)
        if lg.owner_key == user:
            raise ContestError("Chủ giải không rời được; hãy hủy giải (trước phiên đầu) hoặc kết thúc sớm.")
        return self._set_left(lg, user, now, None)

    def _set_left(self, lg: Contest, user: str, now: datetime, reason: str | None) -> bool:
        with self.contests._connect(write=True) as c:
            return bool(c.execute("UPDATE contest_entries SET left_at = ?, disqualified_reason = COALESCE(?, "
                                  "disqualified_reason) WHERE contest_id = ? AND user_key = ? AND left_at IS NULL",
                                  (_iso(now), reason, lg.id, user)).rowcount)

    def kick(self, code: str, owner: str, nickname: str, now: datetime) -> bool:
        """Chủ giải mời một thành viên ra (theo biệt danh, route cần `{confirm: true}`). Người đó giữ tài khoản ở chế độ
        chỉ xem (lệnh chờ hủy ở bước 2 khi đóng tài khoản), không vào lại được bằng mã mời."""
        lg = self._owned(code, owner)
        names = self.contests.displays(self._members(lg))
        target = next((u for u, n in names.items() if n.casefold() == nickname.strip().casefold()), None)
        if target is None:
            raise ContestError("Không có thành viên này trong giải.")
        if target == owner:
            raise ContestError("Chủ giải không tự mời mình ra.")
        return self._set_left(lg, target, now, KICKED)

    def cancel(self, code: str, owner: str, now: datetime) -> None:
        """Hủy giải trước phiên đầu (route cần `{confirm: true}`): tài khoản giải đóng, không còn trên danh sách giải."""
        lg = self._owned(code, owner)
        if self.status(lg, now) != "upcoming":
            raise ContestError("Giải đã bắt đầu; hãy dùng Kết thúc sớm.")
        self.contests.papers.close_contest(lg.id, now)
        before = previous_trading_day(lg.start_day, self.holidays)
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contests SET closed_at = ?, end_day = ?, invite_code = NULL WHERE id = ?",
                      (_iso(now), before.isoformat(), lg.id))

    def end_early(self, code: str, owner: str, now: datetime) -> date:
        """Kết thúc sớm giải đang diễn ra (route cần `{confirm: true}`): phiên cuối thành phiên gần nhất đã đóng cửa;
        job xếp hạng và đóng giải (bước 2) chốt kết quả. Trả phiên cuối mới. Không sửa được kết quả đã xếp."""
        lg = self._owned(code, owner)
        if self.status(lg, now) != "running":
            raise ContestError("Chỉ kết thúc sớm được giải đang diễn ra.")
        last = max(lg.start_day, last_done_session(now, self.holidays))
        if last >= lg.end_day:
            return lg.end_day
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contests SET end_day = ? WHERE id = ?", (last.isoformat(), lg.id))
        return last


def league_days(lg: Contest, holidays: Iterable[date] = ()) -> list[date]:
    """Các phiên của giải nhóm."""
    return session_days(lg.start_day, lg.end_day, holidays)
