"""Route Giải nhóm do người dùng tạo (#102 bước 3, docs/private-league.md#api).

Mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử không gọi được (middleware trả 401 `trial_limited`).
Người không phải thành viên và mã sai nhận cùng một 404 (không lộ giải có tồn tại). Không route nào trả tài khoản đăng
nhập, tổng tài sản, mã hay lệnh của người khác. Đặt lệnh trong giải đi qua `/api/paper*` với `?account=<mã giải>`.
Thao tác chủ giải làm thay đổi người khác (mời ra, kết thúc sớm, hủy) và rời giải cần `{confirm: true}`.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Callable, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.contests import ContestError
from wyckoff.league_feed import FeedItemNotFound, LeagueFeed
from wyckoff.league_summary import LeagueSummary
from wyckoff.leagues import (CAPITALS, CRESTS, DESC_MAX, DURATIONS, MEMBERS, NAME_LEN, START_WITHIN_DAYS, WEIGHTS,
                             LeagueNotFound, LeagueStore, NotOwner, first_open_session)
from wyckoff.paper.calendar import TZ, is_trading_day
from wyckoff.paper.quotes import CloseSource
from wyckoff.share_cards import ShareStore

Duration = Literal["week", "month", "quarter"]
Format = Literal["roi", "score"]


class CreateBody(BaseModel):
    name: str = Field(min_length=1, max_length=NAME_LEN[1] + 20)
    description: str | None = Field(default=None, max_length=DESC_MAX + 20)
    duration: Duration = "month"
    start: date | None = None
    capital: int = CAPITALS[0]
    format: Format = "score"
    max_weight_pct: int | None = 30
    late_join: bool = True
    max_members: int = Field(default=MEMBERS[1], ge=MEMBERS[0], le=MEMBERS[1])
    crest: int | None = Field(default=None, ge=0, lt=CRESTS)   # huy hiệu nhóm
    rematch: str | None = Field(default=None, max_length=40)   # mã giải đã kết thúc: mời lại nhóm cũ (#102 bước 5)


class UpdateBody(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=NAME_LEN[1] + 20)
    description: str | None = Field(default=None, max_length=DESC_MAX + 20)
    duration: Duration | None = None
    start: date | None = None
    capital: int | None = None
    format: Format | None = None
    max_weight_pct: int | None = None
    late_join: bool | None = None
    max_members: int | None = Field(default=None, ge=MEMBERS[0], le=MEMBERS[1])
    crest: int | None = Field(default=None, ge=0, lt=CRESTS)


class AcceptBody(BaseModel):
    accept_rules: Literal[True]
    rules_version: int = Field(ge=1)


class ConfirmBody(BaseModel):
    confirm: Literal[True]


class ReactBody(BaseModel):
    key: str = Field(min_length=1, max_length=80)
    kind: str = Field(min_length=1, max_length=10)


class ShowBody(BaseModel):
    show_portfolio: bool


class KickBody(BaseModel):
    confirm: Literal[True]
    nickname: str = Field(min_length=1, max_length=40)


def league_router(*, store: LeagueStore, clock: Callable[[], datetime], current_user: Callable[[], str],
                  throttle: Callable[[str, int, int, str], None], shares: ShareStore, closes: CloseSource) -> APIRouter:
    r = APIRouter()
    feed = LeagueFeed(store)
    summary = LeagueSummary(store, closes)

    def run(fn: Callable[[], Any], status: int = 422) -> Any:
        """Lỗi của store -> HTTP: không thấy giải 404, không phải chủ giải 403, còn lại `status`."""
        try:
            return fn()
        except LeagueNotFound as exc:
            raise HTTPException(404, str(exc)) from None
        except NotOwner as exc:
            raise HTTPException(403, str(exc)) from None
        except ContestError as exc:
            raise HTTPException(status, str(exc)) from None

    def options(user: str, now: datetime) -> dict[str, Any]:
        """Lựa chọn của form tạo giải: ngày bắt đầu là ngày giao dịch từ phiên kế tiếp, trong `START_WITHIN_DAYS` ngày,
        kèm ngày kết thúc và hạn vào muộn của từng thời lượng; `blocked`: lý do đã hết lượt tạo."""
        today = now.astimezone(TZ).date()
        first = first_open_session(now, store.holidays)
        days = [first + timedelta(days=i) for i in range((today + timedelta(days=START_WITHIN_DAYS) - first).days + 1)]
        days = [d for d in days if is_trading_day(d, store.holidays)]
        return {"durations": [{"value": k, "sessions": v} for k, v in DURATIONS.items()],
                "capitals": list(CAPITALS), "weights": list(WEIGHTS), "members": list(MEMBERS),
                "name_len": list(NAME_LEN), "description_max": DESC_MAX,
                "start_days": [d.isoformat() for d in days],
                "schedule": {d.isoformat(): store.schedule(d) for d in days}, "blocked": store.create_issue(user, now),
                "max_owned": store.cfg.league_max_owned, "max_joined": store.cfg.league_max_joined}

    @r.get("/api/leagues")
    def leagues() -> dict[str, Any]:
        user, now = current_user(), clock()
        prof = store.contests.profile(user)
        return {"leagues": store.mine(user, now), "nickname": prof["display"] if prof else None, "options": options(user, now)}

    @r.post("/api/leagues", status_code=201)
    def league_create(body: CreateBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        throttle(f"league-create:{user}", 10, 3600, "Tạo giải quá nhiều lần, thử lại sau.")
        lg = run(lambda: store.create(user, now, name=body.name, description=body.description, duration=body.duration,
                                      start=body.start, capital=body.capital, fmt=body.format,
                                      max_weight_pct=body.max_weight_pct, late_join=body.late_join,
                                      max_members=body.max_members, rematch=body.rematch, crest=body.crest))
        return store.detail(lg.code, user, now)

    # Trang mời: khai báo trước /api/leagues/{code}. Giới hạn tần suất để không dò được mã mời.
    @r.get("/api/leagues/invite/{invite}")
    def league_invite(invite: str) -> dict[str, Any]:
        user = current_user()
        throttle(f"league-invite:{user}", 20, 3600, "Mở mã mời quá nhiều lần, thử lại sau.")
        return run(lambda: store.preview(invite, user, clock()))

    @r.post("/api/leagues/invite/{invite}/join")
    def league_join(invite: str, body: AcceptBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        throttle(f"league-join:{user}", 20, 3600, "Vào giải quá nhiều lần, thử lại sau.")
        lg = run(lambda: store.join(invite, user, now, body.rules_version), 409)
        return store.detail(lg.code, user, now)

    @r.get("/api/leagues/{code}")
    def league_detail(code: str) -> dict[str, Any]:
        return run(lambda: store.detail(code, current_user(), clock()))

    @r.patch("/api/leagues/{code}")
    def league_update(code: str, body: UpdateBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        changes = body.model_dump(exclude_unset=True)
        if "format" in changes:
            changes["fmt"] = changes.pop("format")
        for key in ("name", "duration", "capital", "fmt", "late_join", "max_members"):
            if key in changes and changes[key] is None:
                raise HTTPException(422, "Thiếu giá trị.")
        run(lambda: store.update(code, user, now, **changes))
        return store.detail(code, user, now)

    @r.post("/api/leagues/{code}/rules")
    def league_accept(code: str, body: AcceptBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        run(lambda: store.accept_rules(code, user, body.rules_version), 409)
        return store.detail(code, user, now)

    @r.post("/api/leagues/{code}/invite-code")
    def league_new_code(code: str, body: ConfirmBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"league-code:{user}", 10, 3600, "Tạo mã mời quá nhiều lần, thử lại sau.")
        return {"invite_code": run(lambda: store.regenerate_code(code, user))}

    @r.post("/api/leagues/{code}/kick")
    def league_kick(code: str, body: KickBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        run(lambda: store.kick(code, user, body.nickname, now))
        return store.detail(code, user, now)

    @r.post("/api/leagues/{code}/leave")
    def league_leave(code: str, body: ConfirmBody) -> dict[str, Any]:
        run(lambda: store.leave(code, current_user(), clock()))
        return {"code": code, "joined": False}

    @r.post("/api/leagues/{code}/end")
    def league_end(code: str, body: ConfirmBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        last = run(lambda: store.end_early(code, user, now), 409)
        return {**store.detail(code, user, now), "last_session": last.isoformat()}

    @r.post("/api/leagues/{code}/cancel")
    def league_cancel(code: str, body: ConfirmBody) -> dict[str, Any]:
        run(lambda: store.cancel(code, current_user(), clock()), 409)
        return {"code": code, "status": "canceled"}

    @r.get("/api/leagues/{code}/board")
    def league_board(code: str) -> dict[str, Any]:
        return run(lambda: store.board(code, current_user()))

    # Đường đua (docs/private-league.md#đường-đua): chỉ thành viên, chỉ đọc bảng đã lưu
    @r.get("/api/leagues/{code}/race")
    def league_race(code: str) -> dict[str, Any]:
        return run(lambda: store.race(code, current_user()))

    # Bảng tin (#102 bước 4): tin sinh từ sự kiện, không có chữ tự do; cảm xúc và câu chọn sẵn
    @r.get("/api/leagues/{code}/feed")
    def league_feed(code: str) -> dict[str, Any]:
        return run(lambda: feed.feed(code, current_user()))

    @r.post("/api/leagues/{code}/feed/react")
    def league_react(code: str, body: ReactBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"league-react:{user}", 120, 3600, "Thả cảm xúc quá nhanh, thử lại sau.")
        try:
            return run(lambda: feed.react(code, user, body.key, body.kind, clock()))
        except FeedItemNotFound:
            raise HTTPException(404, "Tin không còn trên bảng tin.") from None

    # Tổng kết, công khai danh mục, thẻ chia sẻ (#102 bước 5)
    @r.get("/api/leagues/{code}/summary")
    def league_summary(code: str) -> dict[str, Any]:
        user = current_user()
        out = run(lambda: summary.summary(code, user), 409)
        return {**out, "shares": [s.own() for s in shares.mine_league(store, code, user)]}

    @r.put("/api/leagues/{code}/me")
    def league_me(code: str, body: ShowBody) -> dict[str, Any]:
        return {"show_portfolio": run(lambda: summary.set_show_portfolio(code, current_user(), body.show_portfolio,
                                                                          clock()))}

    @r.get("/api/leagues/{code}/shares")
    def league_shares(code: str) -> dict[str, Any]:
        user = current_user()
        return {"shares": [s.own() for s in run(lambda: shares.mine_league(store, code, user))]}

    @r.post("/api/leagues/{code}/share", status_code=201)
    def league_share(code: str, body: ConfirmBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"contest-share:{user}", 20, 3600, "Tạo thẻ quá nhiều lần, thử lại sau.")
        return run(lambda: shares.create_league(store, code, user, clock()), 409).own()

    return r
