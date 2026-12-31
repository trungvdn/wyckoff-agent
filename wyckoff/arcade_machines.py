"""Người chơi máy ở bảng xếp hạng của Sảnh Gieo Hạt (#103, docs/games.md#người-chơi-máy).

Mười người chơi máy lấp chỗ trống khi bảng còn ít người, luôn có `machine: true` để giao diện gắn nhãn "Máy":

- Không phải tài khoản: chỉ sinh lúc trả bảng, không ghi database, không tính vào số người chơi.
- Không có hạng (`rank` None), luôn đứng sau mọi người thật; bảng đủ người thật thì không còn dòng máy nào.
- Điểm là mốc đặt sẵn, tất định theo tuần, bảng và tên; bảng tuần tăng dần từ thứ Hai tới Chủ Nhật.
"""
from __future__ import annotations

import hashlib
from datetime import date
from typing import Any

NAMES = ("Lúa Sớm", "Trâu Vàng", "Cô Ba Gieo Hạt", "Bác Tư Ruộng Trên", "Sương Mai",
         "Gió Đồng", "Cò Trắng", "Mạ Non", "Nếp Cái", "Thóc Giống")
TITLE = "Người chơi máy"
WEEK_SEEDS = (70, 210)      # Hạt Mầm cả tuần, một người chơi đều vài ván mỗi ngày là vượt được
SCORES: dict[str, tuple[float, float, float]] = {
    # trò: (thấp nhất, cao nhất, bước điểm), dưới mức tối đa của trò
    "replay": (100, 340, 10), "redflag": (20, 55, 5), "duel": (0.5, 6, 0.1), "cycle": (2, 16, 0.1),
    "valuation": (20, 45, 1), "governor": (15, 40, 5), "signal": (12, 35, 1), "composite": (12, 38, 2),
    "order": (45, 80, 1), "compass": (45, 74, 1), "pulse": (10, 60, 1),
}


def _unit(*parts: object) -> float:
    """Số tất định trong [0, 1) từ các phần của khóa."""
    digest = hashlib.sha256(":".join(map(str, parts)).encode()).digest()
    return int.from_bytes(digest[:8], "big") / 2 ** 64


def _rows(values: dict[str, float], field: str, room: int, extra: dict[str, Any]) -> list[dict[str, Any]]:
    top = sorted(values.items(), key=lambda x: (-x[1], x[0]))[:max(0, room)]
    return [{"rank": None, "name": name, "me": False, "machine": True, field: v, "level": 1, "title": TITLE,
             "streak": 0, "frame": None, **extra} for name, v in top]


def week_rows(monday: date, today: date, room: int) -> list[dict[str, Any]]:
    """Dòng máy của Bảng Vàng tuần, tối đa `room` dòng."""
    lo, hi = WEEK_SEEDS
    share = ((today - monday).days + 1) / 7
    return _rows({n: int((lo + _unit(monday, "tuan", n) * (hi - lo)) * share) for n in NAMES}, "seeds", room, {})


def game_rows(game: str, monday: date, room: int) -> list[dict[str, Any]]:
    """Dòng máy của bảng một trò chơi, tối đa `room` dòng; trò không có trong `SCORES` thì không có máy."""
    if game not in SCORES:
        return []
    lo, hi, step = SCORES[game]
    steps = round((hi - lo) / step)
    values = {n: round(lo + int(_unit(monday, game, n) * (steps + 1)) * step, 1) for n in NAMES}
    return _rows(values, "best", room, {"plays": 0, "wins": 0})
