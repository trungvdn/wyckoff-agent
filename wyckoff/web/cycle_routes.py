"""Route Vòng Quay Khủng Hoảng (#103, `wyckoff/cycle_game.py`, docs/games.md#vòng-quay-khủng-hoảng).

- `GET /api/games/cycle`: sảnh (Hạt Mầm, lượt thưởng còn trong ngày, kỷ lục, ván đang dở).
- `POST /api/games/cycle/start`: ván mới, trả bản tin quý 1 (không có pha, lợi suất).
- `POST /api/games/cycle/{id}/allocate`: chốt tỷ trọng một quý; server tự tính NAV, trả kết quả quý và bản tin quý sau;
  quý có cú sốc thì trả `shock`, chưa có kết quả.
- `POST /api/games/cycle/{id}/shock`: chọn cách xử lý cú sốc (`cut`, `hold`, `buy`) trong 10 giây theo giờ server.
  Gửi lại quý đã chốt thì 409. Không tác động ra ngoài nên không cần `confirm`.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.cycle_game import CycleConflict, CycleError, CycleStore


class AllocateBody(BaseModel):
    quarter: int = Field(ge=1, le=8)
    weights: dict[str, int]
    guess: str | None = Field(default=None, max_length=20)


class ShockBody(BaseModel):
    quarter: int = Field(ge=1, le=8)
    choice: str = Field(max_length=10)


def _call(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
    try:
        return fn()
    except CycleError as exc:
        raise HTTPException(422, str(exc)) from None
    except CycleConflict as exc:
        raise HTTPException(409, str(exc)) from None


def cycle_router(*, store: CycleStore, current_user: Callable[[], str],
                 throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    @r.get("/api/games/cycle")
    def cycle_home() -> dict[str, Any]:
        return store.home(current_user())

    @r.post("/api/games/cycle/start")
    def cycle_start() -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"cycle-start:{user}", 60, 3600, "Bắt đầu ván mới quá nhiều lần, thử lại sau.")
        return store.start(user)

    @r.post("/api/games/cycle/{run_id}/allocate")
    def cycle_allocate(run_id: str, body: AllocateBody) -> dict[str, Any]:
        return _call(lambda: store.allocate(current_user(), run_id, body.quarter, body.weights, body.guess))

    @r.post("/api/games/cycle/{run_id}/shock")
    def cycle_shock(run_id: str, body: ShockBody) -> dict[str, Any]:
        return _call(lambda: store.resolve(current_user(), run_id, body.quarter, body.choice))

    return r
