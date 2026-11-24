"""Route Giải đấu đầu tư giả lập (#86 bước 5, docs/contests.md#api).

Mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử (#88) không gọi được (middleware trả 401 `trial_limited`).
Bảng xếp hạng chỉ có biệt danh, hạng, ROI, số phiên có lệnh; dòng của chính mình thêm mức sụt giảm và ROI theo phiên.
Không route nào trả mã, lệnh, danh mục hay tổng tài sản của người khác. Đặt lệnh trong giải đi qua `/api/paper*` với
`?account=<mã giải>`.

Thẻ chia sẻ (#86 bước 6): tạo, thu hồi ở đây (cần đăng nhập); xem và đếm lượt mở ở `share_router`, công khai dưới tiền
tố `/api/share/` (`PUBLIC_PREFIXES` trong app.py); lượt mở có giới hạn tần suất theo IP.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Callable, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, Field

from wyckoff.contest_awards import ContestAwards
from wyckoff.contests import Contest, ContestError, ContestStore, RulesDoc
from wyckoff.share_cards import ShareStore


class JoinBody(BaseModel):
    accept_rules: Literal[True]
    rules_version: int = Field(ge=1)


class LeaveBody(BaseModel):
    confirm: Literal[True]


class ShareBody(BaseModel):
    confirm: Literal[True]     # tạo link công khai là thao tác ra ngoài (bất biến 5)


class DisqualifyBody(BaseModel):
    confirm: Literal[True]
    login: str = Field(min_length=1, max_length=320)
    reason: str | None = Field(default=None, max_length=200)   # None hoặc rỗng: bỏ loại


class AwardBody(BaseModel):
    confirm: Literal[True]     # cộng gói và gửi email (bất biến 5)


class AvatarBody(BaseModel):
    skin: int = Field(ge=0)
    hair: int = Field(ge=0)
    cloth: int = Field(ge=0)
    style: str = Field(max_length=20)
    outfit: str = Field(max_length=20)
    acc: str = Field(max_length=20)


class NicknameBody(BaseModel):
    nickname: str = Field(min_length=1, max_length=40)


def contest_router(*, store: ContestStore, shares: ShareStore, rules: Callable[[], RulesDoc],
                   clock: Callable[[], datetime], current_user: Callable[[], str],
                   throttle: Callable[[str, int, int, str], None]) -> APIRouter:
    r = APIRouter()

    def require(code: str) -> Contest:
        ct = store.get(code)
        if ct is None:
            raise HTTPException(404, "Không có giải này.")
        return ct

    def rules_dict() -> dict[str, Any]:
        doc = rules()
        return {"title": doc.title, "version": doc.version, "updated": doc.updated, "body": doc.body}

    @r.get("/api/contests")
    def contests_overview() -> dict[str, Any]:
        return {**store.overview(current_user(), clock()), "rules_version": rules().version}

    @r.get("/api/contests/rules")
    def contests_rules() -> dict[str, Any]:
        return rules_dict()

    @r.put("/api/contests/profile")
    def contests_profile(body: NicknameBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"contest-nick:{user}", 20, 3600, "Đổi biệt danh quá nhiều lần, thử lại sau.")
        try:
            prof = store.set_nickname(user, body.nickname, clock())
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        return {"nickname": prof["nickname"], "display": prof["display"], "hidden": prof["hidden"]}

    # Nhân vật ở lễ trao giải (#86 bước 7b): khai báo trước /api/contests/{code}
    @r.get("/api/contests/avatar")
    def contests_avatar() -> dict[str, Any]:
        user = current_user()
        return {"avatar": store.avatar(user), "profile": store.profile(user)}

    @r.put("/api/contests/avatar")
    def contests_avatar_set(body: AvatarBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"contest-avatar:{user}", 60, 3600, "Lưu nhân vật quá nhiều lần, thử lại sau.")
        try:
            avatar = store.set_avatar(user, body.model_dump(), clock())
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        return {"avatar": avatar}

    @r.get("/api/contests/{code}")
    def contest_detail(code: str) -> dict[str, Any]:
        ct, user, now = require(code), current_user(), clock()
        e = store.entry(ct.code, user)
        joined = e is not None and e.left_at is None
        board = store.board(ct.code, user)
        days = store.ranked_days(ct.code)
        return {**store.contest_view(ct, now), "joined": joined, "left": e is not None and e.left_at is not None,
                "entrants": len([x for x in store.entries(ct) if x.left_at is None]),
                "as_of": days[-1].isoformat() if days else None, "rows": board["rows"], "me": board["me"],
                "history": store.history(ct.code, user) if e is not None else [],
                "prizes": store.prize_table(), "min_active_sessions": store.cfg.min_active_sessions,
                "profile": store.profile(user), "rules_version": rules().version,
                "shares": [s.own() for s in shares.mine(ct.code, user)] if joined else []}

    @r.post("/api/contests/{code}/join")
    def contest_join(code: str, body: JoinBody) -> dict[str, Any]:
        ct = require(code)
        if body.rules_version != rules().version:
            raise HTTPException(409, "Thể lệ vừa được cập nhật, đọc lại thể lệ rồi đồng ý.")
        try:
            e = store.join(ct.code, current_user(), clock(), rules_version=body.rules_version)
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        return {"code": ct.code, "joined": e.left_at is None, "joined_at": e.joined_at}

    @r.post("/api/contests/{code}/leave")
    def contest_leave(code: str, body: LeaveBody) -> dict[str, Any]:
        ct = require(code)
        if not store.leave(ct.code, current_user(), clock()):
            raise HTTPException(404, "Bạn chưa tham gia giải này.")
        return {"code": ct.code, "joined": False}

    @r.post("/api/contests/{code}/share", status_code=201)
    def contest_share(code: str, body: ShareBody) -> dict[str, Any]:
        ct, user = require(code), current_user()
        throttle(f"contest-share:{user}", 20, 3600, "Tạo thẻ quá nhiều lần, thử lại sau.")
        try:
            card = shares.create(ct.code, user, clock())
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        return card.own()

    @r.delete("/api/contests/shares/{token}", status_code=204)
    def contest_share_revoke(token: str) -> Response:
        if not shares.revoke(token, current_user(), clock()):
            raise HTTPException(404, "Không có thẻ này.")
        return Response(status_code=204)

    return r


def share_router(*, shares: ShareStore, client_ip: Callable[[Request], str],
                 throttle: Callable[[str, int, int, str], None]) -> APIRouter:
    """Route công khai của thẻ chia sẻ: không cần đăng nhập, không trả người dùng, lượt mở hay lượt đăng ký."""
    r = APIRouter()

    # Không giới hạn theo IP: trang và ảnh xem trước gọi từ server Next (cùng một IP). Tra theo khóa chính, token 128 bit
    @r.get("/api/share/{token}")
    def share_view(token: str) -> dict[str, Any]:
        card = shares.public(token)
        if card is None:
            raise HTTPException(404, "Thẻ không còn hoặc đã bị thu hồi.")
        return card

    @r.post("/api/share/{token}/open", status_code=204)
    def share_open(token: str, request: Request) -> Response:
        throttle(f"share-open:{client_ip(request)}", 30, 3600, "Mở quá nhiều lần.")
        shares.opened(token)
        return Response(status_code=204)

    return r


def contest_admin_router(*, awards: ContestAwards, clock: Callable[[], datetime], require_admin: Callable[[], str],
                         add_log: Callable[[str, str, str, dict[str, Any]], None],
                         send_mail: Callable[[str, str, str], None]) -> APIRouter:
    """Trao thưởng phía admin (#86 bước 7a): bảng phiên cuối, lịch sử lệnh (ghi nhật ký), loại, trao thưởng."""
    r = APIRouter()

    def require(code: str) -> None:
        if awards.contests.get(code) is None:
            raise HTTPException(404, "Không có giải này.")

    @r.get("/api/admin/contests")
    def admin_contests() -> dict[str, Any]:
        require_admin()
        return {"contests": awards.overview(clock())}

    @r.get("/api/admin/contests/{code}")
    def admin_contest(code: str) -> dict[str, Any]:
        require_admin()
        require(code)
        return awards.review(code, clock())

    @r.get("/api/admin/contests/{code}/orders")
    def admin_contest_orders(code: str, login: str) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        try:
            out = awards.orders(code, login)
        except LookupError:
            raise HTTPException(404, "Người này không tham gia giải.") from None
        add_log(actor, "contest_orders", login, {"contest": code})     # xem dữ liệu riêng của người dùng
        return out

    @r.post("/api/admin/contests/{code}/disqualify")
    def admin_contest_disqualify(code: str, body: DisqualifyBody) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        reason = (body.reason or "").strip() or None
        try:
            changed = awards.set_disqualified(code, body.login, reason, clock())
        except LookupError:
            raise HTTPException(404, "Người này không tham gia giải.") from None
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        add_log(actor, "contest_disqualify" if reason else "contest_reinstate", body.login,
                {"contest": code, "reason": reason, **changed})
        return {**changed, "review": awards.review(code, clock())}

    @r.post("/api/admin/contests/{code}/prizes")
    def admin_contest_award(code: str, body: AwardBody, tasks: BackgroundTasks) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        now = clock()
        try:
            done, mails = awards.award(code, now, lambda action, target, detail: add_log(actor, action, target, detail))
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        for m in mails:
            tasks.add_task(send_mail, m.to, m.subject, m.body)
            awards.contests.mark_notified(code, m.user, now)
        return {"granted": done, "emailed": len(mails), "review": awards.review(code, now)}

    return r
