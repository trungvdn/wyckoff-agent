"""Route Hành trình đầu tư (#95, docs/journey.md#api).

Mọi người dùng đã đăng nhập, không phân gói; phiên chơi thử (#88) không gọi được (middleware trả 401 `trial_limited`).
Chỉ trả tiến độ của chính người gọi (`for_user`). Nhận thưởng chỉ ghi vào database của mình, không ra ngoài, nên không
cần `{confirm: true}`.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException

from wyckoff.journey import JourneyStore, StageLocked


def journey_router(*, store: JourneyStore, current_user: Callable[[], str]) -> APIRouter:
    r = APIRouter()

    @r.get("/api/journey")
    def journey() -> dict[str, Any]:
        return store.for_user(current_user()).view()

    @r.post("/api/journey/{stage}/claim")
    def claim(stage: str) -> dict[str, Any]:
        try:
            return store.for_user(current_user()).claim(stage)
        except KeyError:
            raise HTTPException(404, "Không có chặng hay rương này.") from None
        except StageLocked:
            raise HTTPException(409, "Chặng này (hoặc chặng trước rương) chưa hoàn thành nên chưa nhận thưởng được.") from None

    return r
