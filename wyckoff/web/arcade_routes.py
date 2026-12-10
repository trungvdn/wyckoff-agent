"""Route Sảnh Gieo Hạt (#103, `wyckoff/arcade.py`, docs/games.md#sảnh-gieo-hạt).

- `GET /api/games/wallet`: Hạt Mầm (chỉ tăng, `balance` = `total`), Giọt Sương (`dew`, nhận từ Thử thách Thực chiến), cấp bậc, chuỗi ngày chơi, vật phẩm.
- `GET /api/games/lobby`: ví, nhiệm vụ hôm nay, thành tích từng trò, cửa hàng, Bảng Vàng tuần.
- `GET /api/games/boards/{trò}`: bảng xếp hạng một trò chơi (top 20, kèm dòng của người xem); danh sách loại bảng ở `game_boards` của lobby.
- `POST /api/games/plays`: kết quả một ván của trò chạy ở trình duyệt (Bắt Nhịp Sóng, Thám Tử, Đấu Trường).
- `POST /api/games/quests/{mã}/claim`: nhận thưởng nhiệm vụ đã làm (409 khi chưa làm hoặc đã nhận).
- `POST /api/games/store/buy`: đổi Giọt Sương lấy vật phẩm, cần `{confirm: true}`.
- `POST /api/games/items/magnifier/use`: dùng một kính lúp đã đổi.
- `POST /api/games/items/{món}/activate`: kích hoạt món có thời hạn ở Túi đồ (Thẻ Nhân Đôi 24 giờ), cần `{confirm: true}`.
- `POST /api/games/items/{món}/equip`: trang bị / tháo huy hiệu, khung avatar (`{on: true|false}`), trả `inventory`.
- `POST /api/games/water`: Tưới Cây Hạt Vàng, +5 Hạt Mầm một lần mỗi ngày (409 khi đã tưới).
- `POST /api/games/soon/{trò}/remind`: bật / tắt Nhắc tôi cho trò sắp ra mắt (`{on: true|false}`), trả `reminders`.
- `POST /api/games/order/start`: ba tình huống của Thử Thách Bản Lĩnh Vào Lệnh (ATO, liên tục, ATC), không có đáp án.
- `POST /api/games/order/score`: chấm một lệnh 100 điểm theo 4 trụ cột (`wyckoff/order_drill.py`), không cộng thưởng;
  thưởng cả ván gửi qua `/api/games/plays` (`game: "order"`, `detail.answers`), server chấm lại.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.arcade import ArcadeConflict, ArcadeError, ArcadeStore
from wyckoff.order_drill import DrillError, new_run, score_order


class PlayBody(BaseModel):
    game: str = Field(min_length=1, max_length=16)
    ref: str = Field(min_length=1, max_length=64)
    score: float | None = None
    won: bool = False
    seeds: int = Field(ge=0, le=1000)
    detail: dict[str, Any] = Field(default_factory=dict)


class OrderBody(BaseModel):
    scenario: str = Field(min_length=1, max_length=32)
    side: str | None = Field(default=None, max_length=8)
    kind: str | None = Field(default=None, max_length=8)
    price: float | None = None
    qty: int | None = None
    funding: str | None = Field(default=None, max_length=8)
    thesis: str | None = Field(default=None, max_length=8)
    timeout: bool = False


class RemindBody(BaseModel):
    on: bool = True


class ConfirmBody(BaseModel):
    confirm: bool = False


class BuyBody(BaseModel):
    item: str = Field(min_length=1, max_length=32)
    confirm: bool = False


def arcade_router(*, store: ArcadeStore, current_user: Callable[[], str],
                  throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    def guard(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        try:
            return fn()
        except ArcadeError as exc:
            raise HTTPException(422, str(exc)) from None
        except ArcadeConflict as exc:
            raise HTTPException(409, str(exc)) from None

    @r.get("/api/games/wallet")
    def arcade_wallet() -> dict[str, Any]:
        return store.wallet(current_user())

    @r.get("/api/games/lobby")
    def arcade_lobby() -> dict[str, Any]:
        return store.lobby(current_user())

    @r.get("/api/games/boards/{game}")
    def arcade_game_board(game: str) -> dict[str, Any]:
        return guard(lambda: store.game_board(current_user(), game))

    @r.post("/api/games/plays")
    def arcade_play(body: PlayBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"arcade-play:{user}", 120, 3600, "Gửi kết quả quá nhiều lần, thử lại sau.")
        if len(str(body.detail)) > 2000:
            raise HTTPException(422, "Chi tiết ván quá dài.")
        return guard(lambda: store.report(user, body.game, body.ref, score=body.score, won=body.won,
                                          seeds=body.seeds, detail=body.detail))

    @r.post("/api/games/quests/{quest}/claim")
    def arcade_claim(quest: str) -> dict[str, Any]:
        return guard(lambda: store.claim(current_user(), quest))

    @r.post("/api/games/store/buy")
    def arcade_buy(body: BuyBody) -> dict[str, Any]:
        if not body.confirm:
            raise HTTPException(400, "Cần xác nhận đổi Giọt Sương.")
        user = current_user()
        if throttle:
            throttle(f"arcade-buy:{user}", 30, 3600, "Đổi quà quá nhiều lần, thử lại sau.")
        return guard(lambda: store.buy(user, body.item))

    @r.post("/api/games/items/magnifier/use")
    def arcade_magnifier() -> dict[str, Any]:
        return guard(lambda: store.use_magnifier(current_user()))

    @r.post("/api/games/items/{item}/activate")
    def arcade_activate(item: str, body: ConfirmBody) -> dict[str, Any]:
        if not body.confirm:
            raise HTTPException(400, "Cần xác nhận kích hoạt vật phẩm.")
        user = current_user()
        if throttle:
            throttle(f"arcade-item:{user}", 60, 3600, "Thao tác vật phẩm quá nhiều lần, thử lại sau.")
        return guard(lambda: store.activate(user, item))

    @r.post("/api/games/items/{item}/equip")
    def arcade_equip(item: str, body: RemindBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"arcade-item:{user}", 60, 3600, "Thao tác vật phẩm quá nhiều lần, thử lại sau.")
        return guard(lambda: store.equip(user, item, body.on))

    @r.post("/api/games/water")
    def arcade_water() -> dict[str, Any]:
        return guard(lambda: store.water(current_user()))

    @r.post("/api/games/soon/{game}/remind")
    def arcade_remind(game: str, body: RemindBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"arcade-remind:{user}", 60, 3600, "Đổi nhắc quá nhiều lần, thử lại sau.")
        return guard(lambda: store.remind(user, game, body.on))

    @r.post("/api/games/order/start")
    def order_start() -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"order-start:{user}", 60, 3600, "Bắt đầu ván mới quá nhiều lần, thử lại sau.")
        return {"run": new_run()}

    @r.post("/api/games/order/score")
    def order_score(body: OrderBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"order-score:{user}", 300, 3600, "Chấm lệnh quá nhiều lần, thử lại sau.")
        try:
            return score_order(body.model_dump())
        except DrillError as exc:
            raise HTTPException(422, str(exc)) from None

    return r
