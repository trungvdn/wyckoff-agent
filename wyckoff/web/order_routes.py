"""Route Thử Thách Bản Lĩnh Vào Lệnh (#103, `wyckoff/order_drill.py`, docs/games.md#thử-thách-bản-lĩnh-vào-lệnh).

- `GET /api/games/order`: sảnh (ván đang dở, ba phiên, mức thưởng).
- `POST /api/games/order/start`: ván mới, trả nhịp 1 của phiên 1 (không có diễn biến sắp tới).
- `POST /api/games/order/{id}/place`: đặt lệnh một nhịp, `step` là bậc giá so với bậc đầu tiên có hàng (LO), bỏ trống là MP.
  Server khớp, trả `result` của nhịp và nhịp kế tiếp; hết phiên có `reviews`, hết ván thì ghi thưởng. Gửi lại nhịp đã đặt
  thì 409. Không tác động ra ngoài nên không cần `confirm`.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.order_drill import OrderDrillConflict, OrderDrillError, OrderStore


class PlaceBody(BaseModel):
    session: int = Field(ge=1, le=3)
    beat: int = Field(ge=1, le=4)
    step: int | None = None


def order_router(*, store: OrderStore, current_user: Callable[[], str],
                 throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    @r.get("/api/games/order")
    def order_home() -> dict[str, Any]:
        return store.home(current_user())

    @r.post("/api/games/order/start")
    def order_start() -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"order-start:{user}", 60, 3600, "Bắt đầu ván mới quá nhiều lần, thử lại sau.")
        return store.start(user)

    @r.post("/api/games/order/{run_id}/place")
    def order_place(run_id: str, body: PlaceBody) -> dict[str, Any]:
        try:
            return store.place(current_user(), run_id, body.session, body.beat, body.step)
        except OrderDrillError as exc:
            raise HTTPException(422, str(exc)) from None
        except OrderDrillConflict as exc:
            raise HTTPException(409, str(exc)) from None

    return r
