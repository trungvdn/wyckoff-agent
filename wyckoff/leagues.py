"""Giải nhóm do người dùng tạo (#102, docs/private-league.md), bước 1: tạo giải, mã mời, vào giải, quyền chủ giải.

- Giải nhóm là một dòng `contests` có `kind = 'league'`: dùng chung tài khoản giải (`paper_accounts.contest_id`),
  `contest_entries`, biệt danh của giải tháng (#86). Không có giải thưởng, không admin duyệt.
- Chỉ thành viên đọc được giải; người khác và mã sai nhận cùng một lỗi `LeagueNotFound` (không lộ giải có tồn tại).
  Trang mời (`preview`) chỉ có thông tin công khai trong nhóm: tên, chủ giải, số thành viên, thời gian, luật.
- Luật khóa lúc phiên đầu bắt đầu. Trước đó chủ giải sửa được (`update`), `settings.version` tăng, thành viên đồng ý
  lại (`contest_entries.rules_version`).
- Bước 2: xếp hạng sau phiên (`rank`): ROI, sụt giảm lớn nhất như giải tháng (`ContestStore.compute`), Paper2Pro Score
  (thể thức `score`), huy hiệu; mỗi phiên một bản trong `contest_standings`, không sửa bản cũ. Điểm Kỷ luật dựa trên
  lần quy tắc bán của chính người chơi đạt (`league_rule_hits`), chấm theo chuỗi giá tới phiên đó, không look-ahead.
- Bước 3: API, giao diện. Bước 4: bảng tin, cảm xúc (`wyckoff/league_feed.py`), thông báo (`wyckoff/league_notices.py`).
"""
from __future__ import annotations

import json
import re
import secrets
from dataclasses import asdict, dataclass, replace
from datetime import date, datetime, time
from typing import Any, Callable, Iterable

from wyckoff.contests import (C_COLS, LEAGUE, Contest, ContestConfig, ContestError, ContestStore, NotReady, Row,
                              _contest, _iso, _plain, order_rows, session_days, sessions_between, top_pct)
from wyckoff import notifications as nt
from wyckoff.league_notices import notify
from wyckoff.paper.quotes import CloseSource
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
CRESTS = 8                                            # số huy hiệu nhóm chọn được (hình ở web/components/contests/month/Crest.tsx)
START_WITHIN_DAYS = 14                                # ngày bắt đầu chọn được trong bấy nhiêu ngày tới
LATE_JOIN_SHARE = 0.25                                # vào muộn tới hết 25% số phiên
SESSION_CLOSE = time(15, 0)
KICKED = "Chủ giải mời ra"
INDEX = "VNINDEX"
SCORE_WEIGHTS = {"return": 50, "risk": 30, "discipline": 20}
DISCIPLINE_NEUTRAL = 10.0          # chưa có lần quy tắc nào đạt (hoặc chưa đặt quy tắc): điểm trung tính
SELL_WINDOW = 2                     # quy tắc đạt ở phiên d: bán trong phiên d+1 .. d+2 là bán đúng quy tắc
BADGES = {"composite_man": "Composite Man", "steel_shield": "Lá chắn thép", "analyst": "Nhà phân tích",
          "on_plan": "Đúng kế hoạch", "patient": "Kiên nhẫn"}
SHIELD_MIN_SESSIONS = 3
ANALYST_MIN_ORDERS, ANALYST_SHARE = 5, 0.8
ON_PLAN_MIN_HITS = 2
BarsLoader = Callable[[str, str], list[dict[str, Any]]]   # (mã, phiên mua) -> nến ngày có chỉ báo, như ForwardTester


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
    crest: int | None = None          # huy hiệu nhóm 0 – 7, chỉ để hiển thị; None (giải cũ) thì khiên chữ cái đầu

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


def _clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def score_parts(roi_pct: float, index_roi_pct: float, mdd_pct: float, followed: int, resolved: int,
                st: LeagueSettings) -> dict[str, float]:
    """Paper2Pro Score (thang 100, docs/private-league.md#mamola-score), mỗi phần làm tròn 2 chữ số:

    - Hiệu suất 50: `50 × clamp(0,5 + (ROI − ROI VN-Index) / return_span_pct)`; bằng VN-Index 25, hơn nửa khoảng (10
      điểm % với khoảng 20) được 50.
    - Rủi ro 30: `30 × clamp(1 − MDD / mdd_span_pct)`.
    - Kỷ luật 20: tỷ lệ lần quy tắc bán tự đặt đạt mà đã bán trong `SELL_WINDOW` phiên; chưa có lần nào: 10.

    >>> score_parts(5.0, 2.0, 4.0, 1, 2, LeagueSettings())
    {'return': 32.5, 'risk': 24.0, 'discipline': 10.0, 'total': 66.5}
    """
    ret = SCORE_WEIGHTS["return"] * _clamp01(0.5 + (roi_pct - index_roi_pct) / st.return_span_pct)
    risk = SCORE_WEIGHTS["risk"] * _clamp01(1 - mdd_pct / st.mdd_span_pct)
    disc = DISCIPLINE_NEUTRAL if resolved == 0 else SCORE_WEIGHTS["discipline"] * followed / resolved
    parts = {"return": round(ret, 2), "risk": round(risk, 2), "discipline": round(disc, 2)}
    return {**parts, "total": round(sum(parts.values()), 2)}


def index_roi(series: list[tuple[date, float]], start: date, day: date) -> float | None:
    """% thay đổi của VN-Index từ đóng cửa phiên trước phiên đầu tới đóng cửa phiên `day`; thiếu giá thì None."""
    base = next((k for d, k in reversed(series) if d < start), None)
    last = next((k for d, k in reversed(series) if d <= day), None)
    if not base or last is None:
        return None
    return round((last - base) / base * 100, 4)


def discipline(hits: Iterable[tuple[str, str]], sells: set[tuple[str, str]], day: date,
               holidays: Iterable[date] = ()) -> tuple[int, int]:
    """(lần bán đúng quy tắc, lần đã chốt kết quả) tới phiên `day`. `hits`: (mã, phiên quy tắc đạt); `sells`: (mã, phiên
    có lệnh bán khớp). Một lần chốt kết quả khi đã bán trong cửa sổ, hoặc cửa sổ đã qua."""
    hs = frozenset(holidays)
    followed = resolved = 0
    for sym, met in hits:
        met_day = date.fromisoformat(met)
        end = add_trading_days(met_day, SELL_WINDOW, hs)
        sold = any(s == sym and met < d <= end.isoformat() and d <= day.isoformat() for s, d in sells)
        if sold or end <= day:
            resolved += 1
            followed += sold
    return followed, resolved


def badges_of(rows: list[dict[str, Any]]) -> dict[str, list[str]]:
    """Huy hiệu của phiên (chỉ ghi nhận, không cộng điểm). `rows` theo hạng, mỗi dòng có `user_key`, `rank`,
    `max_drawdown_pct`, `active_sessions`, `orders`, `tagged`, `roi_pct`, `followed`, `resolved`."""
    out: dict[str, list[str]] = {r["user_key"]: [] for r in rows}
    if not rows:
        return out
    out[rows[0]["user_key"]].append("composite_man")
    shield = [r for r in rows if r["active_sessions"] >= SHIELD_MIN_SESSIONS]
    if shield:
        out[min(shield, key=lambda r: (r["max_drawdown_pct"], r["rank"]))["user_key"]].append("steel_shield")
    for r in rows:
        if r["orders"] >= ANALYST_MIN_ORDERS and r["tagged"] >= ANALYST_SHARE * r["orders"]:
            out[r["user_key"]].append("analyst")
        if r["resolved"] >= ON_PLAN_MIN_HITS and r["followed"] == r["resolved"]:
            out[r["user_key"]].append("on_plan")
    patient = [r for r in rows if r["roi_pct"] > 0 and r["orders"] >= 1]
    if patient:
        out[min(patient, key=lambda r: (r["orders"], r["rank"]))["user_key"]].append("patient")
    return out


class LeagueStore:
    """Giải nhóm của mọi người dùng; mọi thao tác nhận `user` tường minh và kiểm tra quyền."""

    def __init__(self, contests: ContestStore) -> None:
        self.contests = contests
        self.cfg = contests.cfg
        self.holidays = contests.holidays
        # Món đang trang bị đổi ở Sảnh Gieo Hạt (#103, `ArcadeStore.worn`): (ô, tài khoản) -> mã món; app gắn khi dựng
        self.worn: Callable[[str, list[str]], dict[str, str]] = lambda slot, users: {}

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
                "max_members": st.max_members, "sessions": st.sessions, "rules_version": st.version, "crest": st.crest,
                "members": len(members),
                "session_no": (sessions_between(lg.start_day, min(today, lg.end_day), self.holidays)
                               if today >= lg.start_day else 0)}

    def mine(self, user: str, now: datetime) -> list[dict[str, Any]]:
        """Giải nhóm `user` đang tham gia, kèm mã mời nếu là chủ giải. Đang diễn ra, sảnh chờ trước, rồi đã kết thúc."""
        with self.contests._connect() as c:
            rows = c.execute(f"SELECT {', '.join('c.' + x.strip() for x in C_COLS.split(','))} FROM contests c "
                             "JOIN contest_entries e ON e.contest_id = c.id WHERE c.kind = ? AND e.user_key = ? "
                             "AND e.left_at IS NULL ORDER BY c.start_day DESC, c.id DESC", (LEAGUE, user)).fetchall()
            leagues = [_contest(r) for r in rows]
            # Hạng của chính mình ở phiên đã xếp mới nhất, cho badge trên thẻ giải; chưa xếp phiên nào thì None
            ranks: dict[int, tuple[int, int]] = {}
            for lg in leagues:
                r = c.execute("SELECT rank, day FROM contest_standings WHERE contest_id = ? AND user_key = ? "
                              "ORDER BY day DESC LIMIT 1", (lg.id, user)).fetchone()
                if r is not None:
                    n = c.execute("SELECT COUNT(*) FROM contest_standings WHERE contest_id = ? AND day = ?",
                                  (lg.id, r[1])).fetchone()[0]
                    ranks[lg.id] = (int(r[0]), int(n))
        order = {"running": 0, "upcoming": 1, "ended": 2, "canceled": 3}
        out = []
        for lg in leagues:
            item = self.view(lg, user, now)
            mine = ranks.get(lg.id)
            item["my_rank"] = mine[0] if mine else None
            item["ranked"] = mine[1] if mine else None
            if lg.owner_key == user:
                item["invite_code"] = display_code(lg.invite_code or "")
            out.append(item)
        return sorted(out, key=lambda x: order[x["status"]])

    def detail(self, code: str, user: str, now: datetime) -> dict[str, Any]:
        """Trang giải và sảnh chờ: thông tin giải, thành viên, mình đã đồng ý luật hiện hành chưa; chủ giải thêm mã mời."""
        lg = self._member(code, user)
        item = self.view(lg, user, now)
        e = self._entry(lg, user)
        item["agreed"] = e is not None and e["rules_version"] >= self.settings(lg).version
        item["late_join"] = self.settings(lg).late_join
        item["duration"] = self.settings(lg).duration
        item["member_list"] = self.members(code, user)
        if lg.owner_key == user:
            item["invite_code"] = display_code(lg.invite_code or "")
        return item

    def board(self, code: str, user: str) -> dict[str, Any]:
        """Bảng xếp hạng phiên mới nhất cho thành viên: biệt danh, hạng, ROI, sụt giảm, điểm, huy hiệu. Không có tài khoản
        đăng nhập, tổng tài sản, mã hay lệnh của ai (docs/private-league.md#riêng-tư)."""
        lg = self._member(code, user)
        rows = self.standings(code)
        names = self.contests.displays([r["user_key"] for r in rows])
        honors, frames = (self.worn(slot, [r["user_key"] for r in rows]) for slot in ("title", "frame"))
        with self.contests._connect() as c:
            r = c.execute("SELECT MAX(day) FROM contest_standings WHERE contest_id = ?", (lg.id,)).fetchone()
        return {"day": r[0], "format": lg.format, "index_roi_pct": rows[0]["index_roi_pct"] if rows else None,
                "rows": [{"rank": x["rank"], "nickname": names.get(x["user_key"], "Nhà đầu tư"),
                          "you": x["user_key"] == user, "roi_pct": x["roi_pct"],
                          "max_drawdown_pct": x["max_drawdown_pct"], "active_sessions": x["active_sessions"],
                          "score": x["score"], "score_parts": x["score_parts"], "badges": x["badges"],
                          "honor": honors.get(x["user_key"]), "frame": frames.get(x["user_key"])} for x in rows]}

    def race(self, code: str, user: str) -> dict[str, Any]:
        """Đường đua cho thành viên (docs/private-league.md#đường-đua): điểm, ROI, hạng của mọi người trên bảng qua từng
        phiên đã xếp, đọc từ bản đã lưu; người ngoài giải nhận `LeagueNotFound`."""
        from wyckoff.contests import AVATAR_COLORS
        from wyckoff.league_race import build_league_race

        lg = self._member(code, user)
        boards: dict[date, list[dict[str, Any]]] = {}
        with self.contests._connect() as c:
            for r in c.execute(f"SELECT {LEAGUE_S_COLS}, day FROM contest_standings WHERE contest_id = ? ORDER BY day, rank",
                               (lg.id,)).fetchall():
                boards.setdefault(date.fromisoformat(r[12]), []).append(_league_standing(r))
        users = [r["user_key"] for r in boards[max(boards)]] if boards else []
        names, avs = self.contests.displays(users), self.contests.avatars(users)
        honors, frames = self.worn("title", users), self.worn("frame", users)
        people = {u: {"nickname": names.get(u, "Nhà đầu tư"),
                      "avatar": {k: avs[u][k] for k in AVATAR_COLORS} if u in avs else None,
                      "honor": honors.get(u), "frame": frames.get(u)} for u in users}
        return build_league_race(sessions=league_days(lg, self.holidays), boards=boards, me=user, fmt=lg.format,
                                 people=people)

    def preview(self, invite: str, user: str, now: datetime) -> dict[str, Any]:
        """Trang mời: giải theo mã mời (cần đăng nhập, route giới hạn tần suất). Mã sai, giải đã hủy thì
        `LeagueNotFound`. `joined`: đã là thành viên; `can_join`: vào được; `join_issue`: lý do chưa vào được."""
        lg = self._invited(invite)
        e = self._entry(lg, user)
        item = self.view(lg, user, now)
        item["joined"] = e is not None and e["left_at"] is None
        issue = self._join_issue(lg, user, now)
        item["can_join"], item["join_issue"] = issue is None, issue
        return item

    def _invited(self, invite: str) -> Contest:
        code = normalize_code(invite)
        lg = self._by("invite_code", code) if code else None
        if lg is None or lg.closed_at is not None:
            raise LeagueNotFound()
        return lg

    # ------------------------------------------------------------------ giới hạn

    def _active(self, user: str, today: date, *, owned: bool) -> tuple[int, date | None]:
        """Số giải chưa kết thúc (tự tạo hoặc đang tham gia) và ngày giải sớm nhất kết thúc."""
        with self.contests._connect() as c:
            if owned:
                row = c.execute("SELECT COUNT(*), MIN(end_day) FROM contests WHERE kind = ? AND owner_key = ? AND closed_at IS NULL "
                                "AND end_day >= ?", (LEAGUE, user, today.isoformat())).fetchone()
            else:
                row = c.execute("SELECT COUNT(*), MIN(c.end_day) FROM contest_entries e JOIN contests c ON c.id = e.contest_id "
                                "WHERE e.user_key = ? AND e.left_at IS NULL AND c.closed_at IS NULL AND c.end_day >= ?",
                                (user, today.isoformat())).fetchone()
        return int(row[0]), date.fromisoformat(str(row[1])) if row[1] else None

    def create_issue(self, user: str, now: datetime) -> str | None:
        """Lý do đã hết lượt tạo giải (đủ số giải tự tạo hoặc đang tham gia), kèm ngày giải sớm nhất kết thúc."""
        today = now.astimezone(TZ).date()
        for owned, limit, text in ((True, self.cfg.league_max_owned, "Bạn đang có {} giải tự tạo chưa kết thúc, là mức tối đa."),
                                   (False, self.cfg.league_max_joined, "Bạn đang tham gia {} giải, là mức tối đa.")):
            n, first_end = self._active(user, today, owned=owned)
            if n >= limit:
                return text.format(limit) + (f" Giải sớm nhất kết thúc ngày {first_end:%d/%m/%Y}." if first_end else "")
        return None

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
        if e is None and self._active(user, today, owned=False)[0] >= self.cfg.league_max_joined:
            return f"Bạn đang tham gia {self.cfg.league_max_joined} giải, hãy chờ một giải kết thúc."
        return None

    # ------------------------------------------------------------------ tạo, sửa

    def _validate(self, name: str, description: str | None, duration: str, capital: int, fmt: str,
                  max_weight_pct: int | None, max_members: int, crest: int | None = None) -> None:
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
        if crest is not None and not 0 <= crest < CRESTS:
            raise ContestError("Huy hiệu nhóm không hợp lệ.")

    def _window(self, start: date | None, duration: str, now: datetime) -> tuple[date, date]:
        earliest = first_open_session(now, self.holidays)
        start = start or earliest
        today = now.astimezone(TZ).date()
        if start < earliest or (start - today).days > START_WITHIN_DAYS or not is_trading_day(start, self.holidays):
            raise ContestError(f"Ngày bắt đầu là một ngày giao dịch từ {earliest:%d/%m/%Y}, "
                               f"trong {START_WITHIN_DAYS} ngày tới.")
        return start, add_trading_days(start, DURATIONS[duration] - 1, self.holidays)

    def schedule(self, start: date) -> dict[str, dict[str, str]]:
        """Ngày kết thúc (`end`) và ngày cuối còn vào muộn được (`late`) theo từng thời lượng, nếu khai mạc ngày `start`."""
        def day(n: int) -> str:
            return add_trading_days(start, n - 1, self.holidays).isoformat()
        return {k: {"end": day(n), "late": day(late_join_sessions(LeagueSettings(sessions=n)))} for k, n in DURATIONS.items()}

    def create(self, owner: str, now: datetime, *, name: str, description: str | None = None, duration: str = "month",
               start: date | None = None, capital: int = CAPITALS[0], fmt: str = "score",
               max_weight_pct: int | None = 30, late_join: bool = True, max_members: int = MEMBERS[1],
               rematch: str | None = None, crest: int | None = None) -> Contest:
        """Tạo giải nhóm, chủ giải vào giải ngay (đồng ý luật bản 1). Cần biệt danh; phiên chơi thử không tạo được.
        `rematch`: mã giải đã kết thúc mà chủ giải là thành viên; thành viên còn lại của giải đó nhận thông báo kèm link
        trang mời của giải mới (vẫn tự vào bằng mã mời, đồng ý luật)."""
        if owner.startswith("trial:"):
            raise ContestError("Phiên chơi thử không tạo giải được, hãy đăng ký tài khoản.")
        if self.contests.profile(owner) is None:
            raise ContestError("Đặt biệt danh trước khi tạo giải.")
        name, description = name.strip(), (description or "").strip() or None
        self._validate(name, description, duration, capital, fmt, max_weight_pct, max_members, crest)
        start_day, end_day = self._window(start, duration, now)
        today = now.astimezone(TZ).date()
        old = self._member(rematch, owner) if rematch else None
        if old is not None and self.status(old, now) != "ended":
            raise ContestError("Chỉ mời lại nhóm của giải đã kết thúc.")
        if (issue := self.create_issue(owner, now)) is not None:
            raise ContestError(issue)
        st = LeagueSettings(duration=duration, sessions=DURATIONS[duration], format=fmt, max_weight_pct=max_weight_pct,
                            late_join=late_join, max_members=max_members, crest=crest,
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
        if old is not None:
            others = [u for u in self._members(old) if u != owner]
            nick = self.contests.displays([owner]).get(owner, "Nhà đầu tư")
            nt.ensure(self.contests.db)
            with self.contests._connect(write=True) as c:
                notify(c, others, "league_rematch", "Mời vào giải nhóm mới",
                       f"{nick} mở {lg.name} cho nhóm {old.name}, bắt đầu {lg.start_day:%d/%m/%Y}",
                       key=f"league:{lg.id}:rematch", code=lg.code, name=lg.name, at=now,
                       link=f"/giai-dau/vao/{display_code(invite)}", data={"from": old.code})
        return lg

    def _add(self, lg: Contest, user: str, now: datetime, version: int, *, check: bool = False) -> None:
        """Ghi thành viên vào giải. `check`: kiểm tra lại điều kiện vào (`_join_issue`) trong cùng giao dịch có khóa giải,
        để hai người vào cùng lúc không vượt số thành viên tối đa. Tài khoản giải tạo trước (tạo lại thì dùng tài khoản
        cũ), người đã rời thì mở lại tài khoản."""
        papers = self.contests.papers.for_user(user)
        acc = papers.open_contest_account(lg.id, lg.capital, now)
        nt.ensure(self.contests.db)
        with self.contests._connect(write=True) as c:
            c.lock(f"league:{lg.id}")
            if check:
                issue = self._join_issue(lg, user, now)
                if issue:
                    raise ContestError(issue)
            c.execute("INSERT INTO contest_entries (contest_id, user_key, account_id, joined_at, rules_version) "
                      "VALUES (?, ?, ?, ?, ?) ON CONFLICT (contest_id, user_key) DO UPDATE SET left_at = NULL, "
                      "rules_version = EXCLUDED.rules_version", (lg.id, user, acc.id, _iso(now), version))
            c.execute("UPDATE paper_accounts SET closed_at = NULL WHERE id = ?", (acc.id,))
            if lg.owner_key and user != lg.owner_key:
                nick = self.contests.displays([user]).get(user, "Nhà đầu tư")
                notify(c, [lg.owner_key], "league_joined", "Có người vào giải nhóm", f"{nick} vừa vào {lg.name}",
                       key=f"league:{lg.id}:join:{acc.id}:{_iso(now)}", code=lg.code, name=lg.name, at=now)

    def update(self, code: str, owner: str, now: datetime, **changes: Any) -> Contest:
        """Chủ giải sửa tên, mô tả, huy hiệu, luật trước phiên đầu. Luật đổi thì `version` tăng: thành viên khác đồng ý lại (bước
        3), chủ giải coi như đã đồng ý. Đổi thời lượng hay ngày bắt đầu tính lại phiên cuối."""
        lg = self._owned(code, owner)
        if self.status(lg, now) != "upcoming":
            raise ContestError("Giải đã bắt đầu, luật đã khóa.")
        allowed = {"name", "description", "duration", "start", "capital", "fmt", "max_weight_pct", "late_join",
                   "max_members", "crest"}
        bad = set(changes) - allowed
        if bad:
            raise ContestError(f"Không sửa được: {', '.join(sorted(bad))}.")
        st = self.settings(lg)
        cur = {"name": lg.name, "description": lg.description, "duration": st.duration, "start": lg.start_day,
               "capital": lg.capital, "fmt": lg.format, "max_weight_pct": st.max_weight_pct, "late_join": st.late_join,
               "max_members": st.max_members, "crest": st.crest}
        new = {**cur, **changes}
        new["name"] = str(new["name"]).strip()
        new["description"] = (new["description"] or "").strip() or None
        self._validate(new["name"], new["description"], new["duration"], new["capital"], new["fmt"],
                       new["max_weight_pct"], new["max_members"], new["crest"])
        if new["max_members"] < len(self._members(lg)):
            raise ContestError("Số thành viên tối đa nhỏ hơn số người đã vào.")
        start_day, end_day = ((lg.start_day, lg.end_day) if (new["start"], new["duration"]) == (cur["start"], cur["duration"])
                              else self._window(new["start"], new["duration"], now))
        looks = {"name", "description", "crest"}   # chỉ hiển thị, không phải luật
        rules = {k: new[k] for k in allowed - looks} != {k: cur[k] for k in allowed - looks}
        st2 = replace(st, duration=new["duration"], sessions=DURATIONS[new["duration"]], format=new["fmt"],
                      max_weight_pct=new["max_weight_pct"], late_join=new["late_join"], max_members=new["max_members"],
                      crest=new["crest"], version=st.version + (1 if rules else 0))
        nt.ensure(self.contests.db)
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
                notify(c, [u for u in self._members(lg) if u != owner], "league_rules", "Luật giải nhóm đã đổi",
                       f"Chủ giải đã đổi luật {new['name']}: mở trang giải để đọc và đồng ý trước phiên đầu",
                       key=f"league:{lg.id}:rules:{st2.version}", code=lg.code, name=new["name"], at=now)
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
        issue = self._join_issue(lg, user, now)
        if issue:
            raise ContestError(issue)
        st = self.settings(lg)
        if rules_version != st.version:
            raise ContestError("Luật giải vừa đổi, hãy đọc lại trước khi vào.")
        self._add(lg, user, now, st.version, check=True)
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
        """Rời giải: lệnh chờ hết hạn, tài khoản giải chỉ còn xem (không đặt lệnh được nữa)."""
        self.contests.papers.for_user(user).leave_contest(lg.id, now)
        with self.contests._connect(write=True) as c:
            return bool(c.execute("UPDATE contest_entries SET left_at = ?, disqualified_reason = COALESCE(?, "
                                  "disqualified_reason) WHERE contest_id = ? AND user_key = ? AND left_at IS NULL",
                                  (_iso(now), reason, lg.id, user)).rowcount)

    def kick(self, code: str, owner: str, nickname: str, now: datetime) -> bool:
        """Chủ giải mời một thành viên ra (theo biệt danh, route cần `{confirm: true}`). Người đó giữ tài khoản ở chế độ
        chỉ xem (lệnh chờ hết hạn), không vào lại được bằng mã mời."""
        lg = self._owned(code, owner)
        names = self.contests.displays(self._members(lg))
        target = next((u for u, n in names.items() if n.casefold() == nickname.strip().casefold()), None)
        if target is None:
            raise ContestError("Không có thành viên này trong giải.")
        if target == owner:
            raise ContestError("Chủ giải không tự mời mình ra.")
        done = self._set_left(lg, target, now, KICKED)
        if done:
            nt.ensure(self.contests.db)
            with self.contests._connect(write=True) as c:
                notify(c, [target], "league_kicked", "Bạn đã rời giải nhóm",
                       f"Chủ giải đã mời bạn ra khỏi {lg.name}; tài khoản giải còn xem được ở Đầu tư giả lập",
                       key=f"league:{lg.id}:kicked", code=lg.code, name=lg.name, at=now)
        return done

    def cancel(self, code: str, owner: str, now: datetime) -> None:
        """Hủy giải trước phiên đầu (route cần `{confirm: true}`): tài khoản giải đóng, không còn trên danh sách giải."""
        lg = self._owned(code, owner)
        if self.status(lg, now) != "upcoming":
            raise ContestError("Giải đã bắt đầu; hãy dùng Kết thúc sớm.")
        self.contests.papers.close_contest(lg.id, now)
        before = previous_trading_day(lg.start_day, self.holidays)
        nt.ensure(self.contests.db)
        with self.contests._connect(write=True) as c:
            notify(c, [u for u in self._members(lg) if u != owner], "league_canceled", "Giải nhóm đã hủy",
                   f"Chủ giải đã hủy {lg.name} trước phiên đầu", key=f"league:{lg.id}:canceled", code=lg.code,
                   name=lg.name, at=now)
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


    # ------------------------------------------------------------------ xếp hạng (bước 2)

    def due(self, now: datetime) -> list[Contest]:
        """Giải nhóm chưa đóng đã tới phiên đầu, cho job xếp hạng và đóng giải."""
        today = now.astimezone(TZ).date().isoformat()
        with self.contests._connect() as c:
            rows = c.execute(f"SELECT {C_COLS} FROM contests WHERE kind = ? AND closed_at IS NULL AND start_day <= ? "
                             "ORDER BY start_day, id", (LEAGUE, today)).fetchall()
        return [_contest(r) for r in rows]

    def standings(self, code: str, day: date | None = None) -> list[dict[str, Any]]:
        """Bảng đã lưu của phiên `day` (mặc định phiên mới nhất), theo hạng, kèm tài khoản đăng nhập: chỉ cho job và
        lớp API (bước 3 lọc trước khi trả cho thành viên)."""
        lg = self._by("code", code)
        if lg is None:
            raise LeagueNotFound()
        with self.contests._connect() as c:
            if day is None:
                r = c.execute("SELECT MAX(day) FROM contest_standings WHERE contest_id = ?", (lg.id,)).fetchone()
                if r[0] is None:
                    return []
                day = date.fromisoformat(r[0])
            rows = c.execute(f"SELECT {LEAGUE_S_COLS} FROM contest_standings WHERE contest_id = ? AND day = ? "
                             "ORDER BY rank", (lg.id, day.isoformat())).fetchall()
        return [_league_standing(r) for r in rows]

    def _rule_hits(self, lg: Contest, user: str, account_id: int, day: date, load_bars: BarsLoader,
                   catalog: list[dict[str, Any]], sma_periods: tuple[int, int]) -> list[tuple[int, str, str]]:
        """(quy tắc, mã, phiên mở vị thế) của các quy tắc bán đang đạt cuối phiên `day`: vị thế, quy tắc tới phiên đó, nến
        cắt tới phiên đó. Mã không tải được nến thì bỏ qua."""
        from wyckoff.paper.exits import rule_rows   # tránh nạp forward_test khi chỉ tạo giải

        papers = self.contests.papers
        rules = papers.rules_at(account_id, day)
        if not rules:
            return []
        positions = papers.positions_at(account_id, day)
        out = []
        by_symbol: dict[str, list[Any]] = {}
        for r in rules:
            by_symbol.setdefault(r.symbol, []).append(r)
        for sym, mine in sorted(by_symbol.items()):
            pos = positions.get(sym)
            if pos is None or pos.opened is None:
                continue
            try:
                bars = [b for b in load_bars(sym, pos.opened) if b["t"][:10] <= day.isoformat()]
            except Exception:  # noqa: BLE001 - một mã lỗi không làm hỏng cả bảng
                continue
            res = rule_rows(pos, mine, bars, catalog, sma_periods)
            if res.get("as_of") != day.isoformat():
                continue
            out += [(r.id, sym, pos.opened) for row, r in zip(res["rules"], mine) if row["met"]]
        return out

    def rank(self, code: str, day: date, closes: CloseSource, now: datetime, *, synced_through: date,
             load_bars: BarsLoader, catalog: list[dict[str, Any]], sma_periods: tuple[int, int],
             dry_run: bool = False) -> tuple[list[dict[str, Any]], bool]:
        """Xếp hạng phiên `day` và lưu (cùng điều kiện của giải tháng: không còn lệnh chờ, cache đã có giá). Trả (bảng,
        có ghi mới không); phiên đã xếp thì trả bản đã lưu, không tính lại."""
        lg = self._by("code", code)
        if lg is None:
            raise LeagueNotFound()
        if day in self.contests.ranked_days(code):
            return self.standings(code, day), False
        rows = self.contests.compute(code, day, closes, synced_through=synced_through)
        st = self.settings(lg)
        idx = index_roi(closes(INDEX), lg.start_day, day)
        if idx is None:
            raise NotReady(f"Không có giá VN-Index quanh phiên {day:%d/%m/%Y}.")
        accounts = {e.user_key: e.account_id for e in self.contests.entries(lg)}
        papers = self.contests.papers
        with self.contests._connect() as c:
            seen = {(r[0], int(r[1]), r[2]) for r in c.execute(
                "SELECT user_key, rule_id, opened FROM league_rule_hits WHERE contest_id = ?", (lg.id,)).fetchall()}
        new_hits = []
        info: dict[str, dict[str, Any]] = {}
        for r in rows:
            aid = accounts[r.user_key]
            for rule_id, sym, opened in self._rule_hits(lg, r.user_key, aid, day, load_bars, catalog, sma_periods):
                if (r.user_key, rule_id, opened) not in seen:
                    seen.add((r.user_key, rule_id, opened))
                    new_hits.append((lg.id, r.user_key, rule_id, sym, opened, day.isoformat(), _iso(now)))
            with self.contests._connect() as c:
                mine = [(x[0], x[1]) for x in c.execute(
                    "SELECT symbol, met_day FROM league_rule_hits WHERE contest_id = ? AND user_key = ? AND met_day <= ?",
                    (lg.id, r.user_key, day.isoformat())).fetchall()]
            mine += [(h[3], h[5]) for h in new_hits if h[1] == r.user_key]
            followed, resolved = discipline(mine, papers.sell_sessions(aid, day), day, self.holidays)
            orders, tagged = papers.tagged_orders(aid, day)
            info[r.user_key] = {"followed": followed, "resolved": resolved, "orders": orders, "tagged": tagged,
                                "parts": score_parts(r.roi_pct, idx, r.max_drawdown_pct, followed, resolved, st)}
        ordered: list[Row] = (sorted(rows, key=lambda r: (-info[r.user_key]["parts"]["total"], r.max_drawdown_pct,
                                                          r.joined_at, r.user_key))
                              if lg.format == "score" else order_rows(rows))
        n = len(ordered)
        table = [{"user_key": r.user_key, "rank": i, "roi_pct": r.roi_pct, "max_drawdown_pct": r.max_drawdown_pct,
                  "active_sessions": r.active_sessions, "top_pct": top_pct(i, n), "entrants": n, "total_vnd": r.total_vnd,
                  "score": info[r.user_key]["parts"]["total"] if lg.format == "score" else None,
                  "score_parts": info[r.user_key]["parts"] if lg.format == "score" else None, "index_roi_pct": idx,
                  **{k: info[r.user_key][k] for k in ("orders", "tagged", "followed", "resolved")}}
                 for i, r in enumerate(ordered, start=1)]
        marks = badges_of(table)
        for t in table:
            t["badges"] = marks[t["user_key"]]
        if not dry_run and table:
            by_user = {r.user_key: r for r in ordered}
            with self.contests._connect(write=True) as c:
                c.executemany("INSERT INTO league_rule_hits (contest_id, user_key, rule_id, symbol, opened, met_day, "
                              "created) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", new_hits)
                c.executemany(
                    "INSERT INTO contest_standings (contest_id, day, user_key, total_vnd, roi_pct, peak_vnd, "
                    "max_drawdown_pct, active_sessions, rank, top_pct, entrants, created, score, score_parts, "
                    "index_roi_pct, badges) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
                    [(lg.id, day.isoformat(), t["user_key"], t["total_vnd"], t["roi_pct"], by_user[t["user_key"]].peak_vnd,
                      t["max_drawdown_pct"], t["active_sessions"], t["rank"], t["top_pct"], n, _iso(now), t["score"],
                      json.dumps(t["score_parts"]) if t["score_parts"] else None, idx, json.dumps(t["badges"]))
                     for t in table])
        return table, bool(table) and not dry_run

    def close(self, code: str, now: datetime, *, dry_run: bool = False) -> int:
        """Đóng giải nhóm sau khi đã xếp hạng phiên cuối: lệnh chờ hết hạn, tài khoản giải chỉ còn xem. Trả số lệnh hết
        hạn. Không có người thắng hay giải thưởng."""
        lg = self._by("code", code)
        if lg is None:
            raise LeagueNotFound()
        if lg.closed_at:
            return 0
        if now.astimezone(TZ).date() < lg.end_day:
            raise ContestError(f"{lg.name} chưa tới phiên cuối.")
        if lg.end_day not in self.contests.ranked_days(code):
            raise NotReady(f"Chưa xếp hạng phiên cuối {lg.end_day:%d/%m/%Y}.")
        if dry_run:
            return 0
        expired = self.contests.papers.close_contest(lg.id, now)
        with self.contests._connect(write=True) as c:
            c.execute("UPDATE contests SET closed_at = ? WHERE id = ? AND closed_at IS NULL", (_iso(now), lg.id))
        return expired


LEAGUE_S_COLS = ("user_key, rank, roi_pct, max_drawdown_pct, active_sessions, top_pct, entrants, total_vnd, score, "
                 "score_parts, index_roi_pct, badges")


def _league_standing(r: Any) -> dict[str, Any]:
    return {"user_key": r[0], "rank": int(r[1]), "roi_pct": float(r[2]), "max_drawdown_pct": float(r[3]),
            "active_sessions": int(r[4]), "top_pct": int(r[5]), "entrants": int(r[6]), "total_vnd": int(r[7]),
            "score": float(r[8]) if r[8] is not None else None, "score_parts": json.loads(r[9]) if r[9] else None,
            "index_roi_pct": float(r[10]) if r[10] is not None else None, "badges": json.loads(r[11]) if r[11] else []}


def league_days(lg: Contest, holidays: Iterable[date] = ()) -> list[date]:
    """Các phiên của giải nhóm."""
    return session_days(lg.start_day, lg.end_day, holidays)
