"""Route La Bàn Dòng Tiền (#103, `wyckoff/compass_game.py`, docs/games.md#la-bàn-dòng-tiền).

- `GET /api/games/compass`: màn mở đầu (lượt thưởng còn trong ngày, kỷ lục, ván đang dở, mốc danh hiệu).
- `POST /api/games/compass/start`: ván mới, trả thẻ tin pha 1 (không có lợi suất, nhóm dẫn dắt).
- `POST /api/games/compass/{id}/place`: chốt 10 đồng xu của một pha; server chấm, trả kết quả pha và thẻ tin pha sau.
  Gửi lại pha đã chốt thì 409. Không tác động ra ngoài nên không cần `confirm`.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StrictInt

from wyckoff.compass_game import CompassConflict, CompassError, CompassStore


class PlaceBody(BaseModel):
    round: int = Field(ge=1, le=4)
    coins: dict[str, StrictInt] = Field(max_length=6)


def compass_router(*, store: CompassStore, current_user: Callable[[], str],
                   throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    @r.get("/api/games/compass")
    def compass_home() -> dict[str, Any]:
        return store.home(current_user())

    @r.post("/api/games/compass/start")
    def compass_start() -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"compass-start:{user}", 60, 3600, "Bắt đầu ván mới quá nhiều lần, thử lại sau.")
        return store.start(user)

    @r.post("/api/games/compass/{run_id}/place")
    def compass_place(run_id: str, body: PlaceBody) -> dict[str, Any]:
        try:
            return store.place(current_user(), run_id, body.round, body.coins)
        except CompassError as exc:
            raise HTTPException(422, str(exc)) from None
        except CompassConflict as exc:
            raise HTTPException(409, str(exc)) from None

    return r
