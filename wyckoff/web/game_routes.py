"""Route mục Trò chơi (#103, docs/games.md#api).

`POST /api/games/replay/round`: 5 kịch bản biểu đồ thật cho Bắt Nhịp Sóng Wyckoff. Trình duyệt gửi mã các kịch bản đã
chơi (lưu ở localStorage, server không lưu) để lượt mới không lặp lại; chưa có file ngân hàng thì trả `source: none` và
giao diện dùng kịch bản tổng hợp đi kèm. Chỉ đọc, không tác động ra ngoài nên không cần `confirm`. Kịch bản gồm cả 15
phiên sau và mã thật: trò chơi chỉ tính điểm ở trình duyệt, không có phần thưởng server nên không cần giấu đáp án.
"""
from __future__ import annotations

from typing import Any, Callable

from fastapi import APIRouter
from pydantic import BaseModel, Field

from wyckoff.replay_bank import ReplayBank

SEEN_MAX = 3000


class RoundBody(BaseModel):
    seen: list[str] = Field(default_factory=list, max_length=SEEN_MAX)


def game_router(*, bank: ReplayBank, current_user: Callable[[], str]) -> APIRouter:
    r = APIRouter()

    @r.post("/api/games/replay/round")
    def replay_round(body: RoundBody) -> dict[str, Any]:
        current_user()   # chỉ người đã đăng nhập (middleware chặn trước, gọi lại cho rõ ý)
        return bank.round(s[:32] for s in body.seen)

    return r
