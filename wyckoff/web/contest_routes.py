"""Route Giải đấu đầu tư giả lập (#86 bước 5, docs/contests.md#api).

Mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử (#88) không gọi được (middleware trả 401 `trial_limited`).
Bảng xếp hạng chỉ có biệt danh, hạng, ROI, số phiên có lệnh; dòng của chính mình thêm mức sụt giảm và ROI theo phiên.
Không route nào trả mã, lệnh, danh mục hay tổng tài sản của người khác. Đặt lệnh trong giải đi qua `/api/paper*` với
`?account=<mã giải>`.

Thẻ chia sẻ (#86 bước 6): tạo, thu hồi ở đây (cần đăng nhập); xem và đếm lượt mở ở `share_router`, công khai dưới tiền
tố `/api/share/` (`PUBLIC_PREFIXES` trong app.py); lượt mở có giới hạn tần suất theo IP.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any, Callable, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from wyckoff.ceremonies import PALETTES, REACTIONS, CeremonyStore, music_files, parse_local
from wyckoff.ceremony_show import show_view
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
    medal: str | None = Field(default=None, max_length=20)   # mã giải của huy chương đang đeo


class RsvpBody(BaseModel):
    on: bool


class BeatBody(BaseModel):
    clap: bool = False
    reaction: str | None = Field(default=None, max_length=10)   # icon cảm xúc (REACTIONS)


class SpeechBody(BaseModel):
    text: str = Field(max_length=400)          # chuỗi rỗng: xóa


class SpeechReviewBody(BaseModel):
    confirm: Literal[True]     # lời đã duyệt hiện công khai trong lễ
    login: str = Field(min_length=1, max_length=320)
    status: Literal["approved", "hidden"]


class CeremonyBody(BaseModel):
    confirm: Literal[True]     # người đã bấm Nhắc tôi và người thắng sẽ nhận lời nhắc (bất biến 5)
    starts_at: str = Field(min_length=16, max_length=32)    # giờ Việt Nam, "2026-12-05T20:00"
    palette: str = Field(max_length=20)
    title: str = Field(max_length=60)
    subtitle: str = Field(default="", max_length=160)
    music_bg: str = Field(default="", max_length=90)       # tên file trong thư mục nhạc của lễ, rỗng: không nhạc nền
    music_award: str = Field(default="", max_length=90)


class ConfirmBody(BaseModel):
    confirm: Literal[True]


class NicknameBody(BaseModel):
    nickname: str = Field(min_length=1, max_length=40)


def contest_router(*, store: ContestStore, shares: ShareStore, ceremonies: CeremonyStore, rules: Callable[[], RulesDoc],
                   clock: Callable[[], datetime], current_user: Callable[[], str],
                   throttle: Callable[[str, int, int, str], None],
                   is_admin: Callable[[str], bool] = lambda _u: False,
                   index_closes: Callable[[], list[tuple[date, float]]] = lambda: []) -> APIRouter:
    r = APIRouter()

    def require(code: str) -> Contest:
        ct = store.get(code)
        if ct is None:
            raise HTTPException(404, "Không có giải này.")
        return ct

    def rules_dict() -> dict[str, Any]:
        doc = rules()
        return {"title": doc.title, "version": doc.version, "updated": doc.updated, "body": doc.body}

    def settle(ct: Contest, now: datetime) -> Contest:
        """Lễ đã hết mà bảng chưa công bố (script nhắc lịch chưa chạy) thì công bố ngay."""
        if not ct.board_revealed_at and ceremonies.reveal_ended(now):
            return require(ct.code)
        return ct

    def upcoming(user: str, now: datetime) -> list[dict[str, Any]]:
        return [v for v in (ceremonies.view(c["code"], user, now) for c in ceremonies.upcoming(now)) if v]

    def replayable(code: str, now: datetime) -> bool:
        """Lễ của giải đã kết thúc (không hủy) nên trang lễ chạy được bản xem lại."""
        cer = ceremonies.get(code)
        return cer is not None and cer.status(now) == "ended"

    @r.get("/api/contests")
    def contests_overview() -> dict[str, Any]:
        user, now = current_user(), clock()
        out = store.overview(user, now)
        for item in out["contests"]:     # giải đã qua: nút Xem lại lễ ở bảng Các mùa giải đã qua
            if item["status"] in ("review", "awarded"):
                item["ceremony_replay"] = replayable(item["code"], now)
        return {**out, "rules_version": rules().version, "ceremonies": upcoming(user, now)}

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
        return {"avatar": store.avatar(user), "gown": user in store.gowns([user]), "profile": store.profile(user), "medals": store.medals(user),
                "locked": bool(ceremonies.live_now(clock())),
                "nickname_locked": store.nickname_locked(user, clock())}   # đã đổi biệt danh trong giải này

    # Nhạc của lễ (#86 bước 7d): file admin đặt trong thư mục nhạc, chỉ tên có trong danh sách
    @r.get("/api/contests/ceremony/music/{name}")
    def contests_ceremony_music(name: str) -> FileResponse:
        path = ceremonies.music_path(name)
        if path is None:
            raise HTTPException(404, "Không có file nhạc này.")
        return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})

    @r.put("/api/contests/avatar")
    def contests_avatar_set(body: AvatarBody) -> dict[str, Any]:
        user = current_user()
        throttle(f"contest-avatar:{user}", 60, 3600, "Lưu nhân vật quá nhiều lần, thử lại sau.")
        if ceremonies.live_now(clock()):
            raise HTTPException(409, "Lễ trao giải đang diễn ra: sửa nhân vật sau khi lễ kết thúc.")
        try:
            avatar = store.set_avatar(user, body.model_dump(), clock())
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        return {"avatar": avatar}

    @r.get("/api/contests/{code}")
    def contest_detail(code: str) -> dict[str, Any]:
        user, now = current_user(), clock()
        ct = settle(require(code), now)
        e = store.entry(ct.code, user)
        joined = e is not None and e.left_at is None
        board = store.board(ct.code, user)
        visible = store.visible_day(ct.code)
        return {**store.contest_view(ct, now), "joined": joined, "left": e is not None and e.left_at is not None,
                "entrants": len([x for x in store.entries(ct) if x.left_at is None]),
                "as_of": visible.isoformat() if visible else None, "frozen": store.frozen(ct.code),
                "ceremony": ceremonies.view(ct.code, user, now),
                "rows": board["rows"], "me": board["me"],
                "history": store.history(ct.code, user) if e is not None else [],
                "prizes": store.prize_table(), "min_active_sessions": store.cfg.min_active_sessions,
                "profile": store.profile(user), "rules_version": rules().version,
                "shares": [s.own() for s in shares.mine(ct.code, user)] if joined else []}

    # Đường đua: ROI, hạng qua từng phiên; người khác chỉ tới phiên đang công khai (docs/contests.md#đường-đua)
    @r.get("/api/contests/{code}/race")
    def contest_race(code: str) -> dict[str, Any]:
        user, now = current_user(), clock()
        return store.race(settle(require(code), now).code, user, index_closes())

    # Lễ trao giải (#86 bước 7c): lịch, đếm ngược, Nhắc tôi
    @r.get("/api/contests/{code}/ceremony")
    def contest_ceremony(code: str) -> dict[str, Any]:
        user, now = current_user(), clock()
        ct = settle(require(code), now)
        return {"contest": store.contest_view(ct, now), **hall_state(ct.code, user, now),
                "avatar": store.avatar(user), "gown": user in store.gowns([user]), "profile": store.profile(user), "is_admin": is_admin(user),
                "speech": ceremonies.speech(ct.code, user), "reactions": list(REACTIONS)}

    # Thuyết minh: khóa file chỉ có trong kịch bản đã gửi (đoạn chưa tới không có khóa)
    @r.get("/api/contests/{code}/ceremony/audio/{key}")
    def contest_ceremony_audio(code: str, key: str) -> FileResponse:
        ct = require(code)
        path = ceremonies.narration_path(ct.code, key.removesuffix(".mp3"))
        if path is None:
            raise HTTPException(404, "Không có file thuyết minh này.")
        return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})

    # Lời phát biểu của 3 hạng đầu: viết trước giờ lễ, admin duyệt rồi mới hiện
    @r.put("/api/contests/{code}/ceremony/speech")
    def contest_ceremony_speech(code: str, body: SpeechBody) -> dict[str, Any]:
        ct, user = require(code), current_user()
        throttle(f"ceremony-speech:{user}", 20, 3600, "Sửa lời phát biểu quá nhiều lần, thử lại sau.")
        try:
            return {"speech": ceremonies.set_speech(ct.code, user, body.text, clock())}
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None

    def hall_state(code: str, user: str, now: datetime) -> dict[str, Any]:
        cer = ceremonies.view(code, user, now)
        live = cer is not None and cer["status"] == "live"
        return {"ceremony": cer, "show": show_view(ceremonies, code, now),
                "hall": ceremonies.hall(code, user, now) if live else None}

    # Hội trường (#86 bước 7d): tín hiệu đang xem 5 giây một lần, kèm vỗ tay; trả trạng thái mới của kịch bản
    @r.post("/api/contests/{code}/ceremony/presence")
    def contest_ceremony_presence(code: str, body: BeatBody) -> dict[str, Any]:
        user, now = current_user(), clock()
        ct = require(code)
        throttle(f"ceremony-beat:{user}", 120, 60, "Gửi quá nhanh, thử lại sau ít giây.")
        try:
            ceremonies.beat(ct.code, user, body.clap, now, body.reaction)
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        ct = settle(ct, now)
        return hall_state(ct.code, user, now)

    @r.put("/api/contests/{code}/ceremony/rsvp")
    def contest_ceremony_rsvp(code: str, body: RsvpBody) -> dict[str, Any]:
        ct, user, now = require(code), current_user(), clock()
        throttle(f"contest-rsvp:{user}", 30, 3600, "Bấm Nhắc tôi quá nhiều lần, thử lại sau.")
        try:
            ceremonies.set_rsvp(ct.code, user, body.on, now)
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        return {"ceremony": ceremonies.view(ct.code, user, now)}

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


def contest_admin_router(*, awards: ContestAwards, ceremonies: CeremonyStore, clock: Callable[[], datetime],
                         require_admin: Callable[[], str],
                         add_log: Callable[[str, str, str, dict[str, Any]], None],
                         send_mail: Callable[[str, str, str], None]) -> APIRouter:
    """Trao thưởng phía admin (#86 bước 7a): bảng phiên cuối, lịch sử lệnh (ghi nhật ký), loại, trao thưởng. Lịch lễ
    và công bố bảng xếp hạng sau đóng băng (#86 bước 7c)."""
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
        return review(code, clock())

    def review(code: str, now: datetime) -> dict[str, Any]:
        ct = awards.contests.require(code)
        return {**awards.review(code, now), "ceremony": ceremonies.admin_view(code, now),
                "frozen": awards.contests.frozen(code), "board_revealed_at": ct.board_revealed_at,
                "palettes": [{"id": k, "label": v} for k, v in PALETTES.items()],
                "music_files": music_files(ceremonies.media), "speeches": ceremonies.speeches(code)}

    @r.put("/api/admin/contests/{code}/ceremony")
    def admin_contest_ceremony(code: str, body: CeremonyBody) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        now = clock()
        try:
            cer = ceremonies.schedule(code, parse_local(body.starts_at), body.palette, body.title, body.subtitle, now,
                                      body.music_bg, body.music_award)
        except ContestError as exc:
            raise HTTPException(422, str(exc)) from None
        add_log(actor, "contest_ceremony", code, {"contest": code, "starts_at": cer.starts_at.isoformat(),
                                                  "palette": cer.palette})
        return review(code, now)

    @r.post("/api/admin/contests/{code}/ceremony/cancel")
    def admin_contest_ceremony_cancel(code: str, body: ConfirmBody) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        now = clock()
        try:
            ceremonies.cancel(code, now)
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        add_log(actor, "contest_ceremony_cancel", code, {"contest": code})
        return review(code, now)

    @r.post("/api/admin/contests/{code}/ceremony/speech")
    def admin_contest_ceremony_speech(code: str, body: SpeechReviewBody) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        now = clock()
        try:
            ceremonies.review_speech(code, body.login, body.status, now)
        except ContestError as exc:
            raise HTTPException(404, str(exc)) from None
        add_log(actor, "contest_speech", body.login, {"contest": code, "status": body.status})
        return review(code, now)

    @r.post("/api/admin/contests/{code}/ceremony/pause")
    def admin_contest_ceremony_pause(code: str, body: ConfirmBody) -> dict[str, Any]:
        return pause_resume(code, True)

    @r.post("/api/admin/contests/{code}/ceremony/resume")
    def admin_contest_ceremony_resume(code: str, body: ConfirmBody) -> dict[str, Any]:
        return pause_resume(code, False)

    def pause_resume(code: str, pause: bool) -> dict[str, Any]:
        """Tạm dừng, chạy tiếp kịch bản (#86 bước 7d); thời gian dừng cộng vào giờ kết thúc lễ."""
        actor = require_admin()
        require(code)
        now = clock()
        try:
            cer = ceremonies.pause(code, now) if pause else ceremonies.resume(code, now)
        except ContestError as exc:
            raise HTTPException(409, str(exc)) from None
        add_log(actor, "contest_ceremony_pause" if pause else "contest_ceremony_resume", code,
                {"contest": code, "elapsed_s": round(cer.elapsed(now))})
        return review(code, now)

    @r.post("/api/admin/contests/{code}/reveal")
    def admin_contest_reveal(code: str, body: ConfirmBody) -> dict[str, Any]:
        actor = require_admin()
        require(code)
        now = clock()
        if awards.contests.require(code).status(now) not in ("review", "awarded"):
            raise HTTPException(409, "Chỉ công bố bảng xếp hạng sau khi giải kết thúc.")
        if not awards.contests.reveal(code, now):
            raise HTTPException(409, "Bảng xếp hạng đã công bố.")
        add_log(actor, "contest_reveal", code, {"contest": code})
        return review(code, now)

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
        return {**changed, "review": review(code, clock())}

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
        return {"granted": done, "emailed": len(mails), "review": review(code, now)}

    return r
