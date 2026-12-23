"""Route mục Trò chơi (#103, docs/games.md#api).

`POST /api/games/replay/round`: 5 kịch bản biểu đồ thật cho Bắt Nhịp Sóng Wyckoff. Trình duyệt gửi mã các kịch bản đã
chơi (lưu ở localStorage, server không lưu) để lượt mới không lặp lại; chưa có file ngân hàng thì trả `source: none` và
giao diện dùng kịch bản tổng hợp đi kèm. Chỉ đọc, không tác động ra ngoài nên không cần `confirm`. Kịch bản gồm cả 15
phiên sau và mã thật: trò chơi chỉ tính điểm ở trình duyệt, không có phần thưởng server nên không cần giấu đáp án.

`POST /api/games/duel/round`: một trận Đấu Trường Nến Mù (80 nến, lựa chọn của ba bot và hệ thống, luật), cũng gửi kèm mã
kịch bản đã chơi; chưa có ngân hàng biểu đồ thật thì trả kịch bản tổng hợp (`source: synthetic`).

Thách đấu bạn bè (#103 giai đoạn 2, `wyckoff/duel_rooms.py`): `POST /api/games/duels` tạo phòng từ trận vừa chơi (nhật ký
lệnh, server chấm lại) hoặc tạo trước ở sảnh (không gửi lệnh, server chọn biểu đồ; chủ phòng đấu sau); gắn giải nhóm thì
báo thành viên nên cần `confirm: true`, `GET /api/games/duels/{mã}` xem phòng,
`POST /api/games/duels/{mã}/play` gửi lựa chọn của một lượt đấu (một lần mỗi người, cả chủ phòng).
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.duel import TOTAL_BARS
from wyckoff.duel_bank import DuelBank
from wyckoff.duel_net import ROUNDS
from wyckoff.duel_rooms import DuelConflict, DuelError, DuelNotFound, DuelRoomStore
from wyckoff.leagues import LeagueNotFound
from wyckoff.replay_bank import ReplayBank

SEEN_MAX = 3000


class RoundBody(BaseModel):
    seen: list[str] = Field(default_factory=list, max_length=SEEN_MAX)


class OrderItem(BaseModel):
    i: int = Field(ge=0, lt=TOTAL_BARS)
    side: str = Field(pattern="^(BUY|SELL)$")


class CreateBody(BaseModel):
    # Có cả hai: tạo từ trận vừa chơi với bot. Không có `picks`: tạo trước, server chọn biểu đồ chưa chơi trong `seen`
    scenarioId: str | None = Field(default=None, min_length=1, max_length=64)
    picks: str | None = Field(default=None, max_length=ROUNDS)
    seen: list[str] = Field(default_factory=list, max_length=SEEN_MAX)
    league: str | None = Field(default=None, max_length=32)
    confirm: bool = False


class PlayBody(BaseModel):
    # Luật 2: 10 lựa chọn, mỗi hiệp một chữ. `orders` chỉ cho phòng tạo trước khi đổi luật (nhật ký lệnh)
    picks: str | None = Field(default=None, max_length=ROUNDS)
    orders: list[OrderItem] | None = Field(default=None, max_length=12)


def game_router(*, bank: ReplayBank, duel_bank: DuelBank, rooms: DuelRoomStore | None = None,
                current_user: Callable[[], str],
                throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    def run(fn: Callable[[], Any]) -> Any:
        """Lỗi của store -> HTTP: không thấy phòng, giải 404, xung đột 409, lệnh sai 422."""
        try:
            return fn()
        except (DuelNotFound, LeagueNotFound):
            raise HTTPException(404, "Không có phòng thách đấu hoặc giải nhóm này.") from None
        except DuelConflict as exc:
            raise HTTPException(409, str(exc)) from None
        except DuelError as exc:
            raise HTTPException(422, str(exc)) from None

    def need_rooms() -> DuelRoomStore:
        if rooms is None:
            raise HTTPException(503, "Thách đấu bạn bè chưa bật.")
        return rooms

    @r.post("/api/games/replay/round")
    def replay_round(body: RoundBody) -> dict[str, Any]:
        current_user()   # chỉ người đã đăng nhập (middleware chặn trước, gọi lại cho rõ ý)
        return bank.round(s[:32] for s in body.seen)

    @r.post("/api/games/duel/round")
    def duel_round(body: RoundBody) -> dict[str, Any]:
        current_user()
        return duel_bank.round(s[:32] for s in body.seen)

    @r.post("/api/games/duels")
    def duel_create(body: CreateBody) -> dict[str, Any]:
        user = current_user()
        store = need_rooms()
        if body.league and not body.confirm:
            raise HTTPException(400, "Gửi lời thách đấu tới giải nhóm cần xác nhận (confirm: true).")
        if throttle:
            throttle(f"duel-create:{user}", 20, 3600, "Tạo phòng quá nhiều lần, thử lại sau.")
        if body.picks is not None and not body.scenarioId:
            raise HTTPException(422, "Thiếu mã biểu đồ của trận vừa chơi.")
        return run(lambda: store.create(user, body.scenarioId, body.picks, league=body.league,
                                        seen=[x[:32] for x in body.seen]))

    @r.get("/api/games/duels/{code}")
    def duel_get(code: str) -> dict[str, Any]:
        user = current_user()
        return run(lambda: need_rooms().get(code[:16], user))

    @r.post("/api/games/duels/{code}/play")
    def duel_play(code: str, body: PlayBody) -> dict[str, Any]:
        user = current_user()
        store = need_rooms()
        orders = None if body.orders is None else [o.model_dump() for o in body.orders]
        return run(lambda: store.play(code[:16], user, orders, body.picks))

    return r
