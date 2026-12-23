"""Route Dự Đoán Phiên Mai (#103, `wyckoff/pulse.py`, docs/games.md#dự-đoán-phiên-mai).

- `GET /api/games/pulse`: màn hình chơi (hai luống, 20 phiên qua, phiếu phiên kế tiếp, tỷ lệ cộng đồng, chuỗi, Hạt Mầm, lịch sử 5 phiên,
  phiếu gần nhất đã khóa, Tiên Tri Tuần). Tự chấm phiên đã có nến trong `cache/`.
- `GET /api/games/pulse/summary`: banner nhắc ở trang Hôm nay, Thị trường.
- `GET /api/games/pulse/practice`: vườn tập, 3 phiên thật đã qua kèm kết quả; không cộng Hạt Mầm.
- `POST /api/games/pulse/vote`: gieo hoặc dời hạt trước giờ chốt sổ (409 khi đã khóa). Không tác động ra ngoài nên không
  cần `confirm`.
- `POST /api/games/pulse/simulate`: chỉ khi `WYCKOFF_PULSE_DEV=1`, giả lập đóng cửa và trả thưởng (404 nếu tắt).
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from wyckoff.pulse import PulseClosed, PulseError, PulseStore


class VoteBody(BaseModel):
    plots: list[list[int]] = Field(min_length=2, max_length=2)


def pulse_router(*, store: PulseStore, current_user: Callable[[], str],
                 throttle: Callable[[str, int, int, str], None] | None = None) -> APIRouter:
    r = APIRouter()

    @r.get("/api/games/pulse")
    def pulse_view() -> dict[str, Any]:
        return store.view(current_user())

    @r.get("/api/games/pulse/summary")
    def pulse_summary() -> dict[str, Any]:
        return store.summary(current_user())

    @r.get("/api/games/pulse/practice")
    def pulse_practice() -> dict[str, Any]:
        current_user()
        return store.practice()

    @r.post("/api/games/pulse/vote")
    def pulse_vote(body: VoteBody) -> dict[str, Any]:
        user = current_user()
        if throttle:
            throttle(f"pulse-vote:{user}", 60, 3600, "Đổi phiếu quá nhiều lần, thử lại sau.")
        try:
            return store.vote(user, body.plots)
        except PulseError as exc:
            raise HTTPException(422, str(exc)) from None
        except PulseClosed as exc:
            raise HTTPException(409, str(exc)) from None

    @r.post("/api/games/pulse/simulate")
    def pulse_simulate() -> dict[str, Any]:
        if not store.dev:
            raise HTTPException(404, "Not Found")
        try:
            return store.simulate(current_user())
        except PulseError as exc:
            raise HTTPException(422, str(exc)) from None

    return r
