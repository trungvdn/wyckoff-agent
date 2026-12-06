"""Bước giá (tick) theo sàn. Giá tính bằng nghìn đồng (như vnstock)."""
from __future__ import annotations


# Bậc bước giá theo sàn: (giá từ, bước), nghìn đồng. Một nguồn cho `tick_size` và nút +/- ở form Đặt lệnh (`tick_bands`).
_BANDS: dict[str, tuple[tuple[float, float], ...]] = {
    "HOSE": ((0.0, 0.01), (10.0, 0.05), (50.0, 0.1)),
    "HNX": ((0.0, 0.1),),
    "UPCOM": ((0.0, 0.1),),
}


def tick_bands(exchange: str = "HOSE") -> list[list[float]]:
    """Các bậc bước giá của sàn dạng [[giá từ, bước], ...] (nghìn đồng).
    HOSE: [[0, 0.01], [10, 0.05], [50, 0.1]]; HNX, UPCoM: [[0, 0.1]]."""
    try:
        return [[a, b] for a, b in _BANDS[exchange.upper()]]
    except KeyError:
        raise ValueError(f"Sàn không hỗ trợ: {exchange}") from None


def tick_size(price: float, exchange: str = "HOSE") -> float:
    """HOSE: < 10.000đ -> 10đ; 10.000-49.950đ -> 50đ; >= 50.000đ -> 100đ.
    HNX / UPCoM: 100đ."""
    step = 0.0
    for start, step_k in tick_bands(exchange):
        if price >= start:
            step = step_k
    return step


def round_to_tick(price: float, exchange: str = "HOSE", mode: str = "down") -> float:
    """Giá hợp lệ theo bước giá của sàn gần `price` (nghìn đồng), tính trên đồng nguyên để không lệch số thực.
    `up`: nhỏ nhất >= price; `down`: lớn nhất <= price; `below`: lớn nhất < price (giá đúng lưới thì lùi một bước của
    bậc dưới). Bước giá theo bậc chứa chính mức đó (`tick_bands`).

    >>> round_to_tick(51.16, "HOSE", "up"), round_to_tick(51.16, "HOSE", "down"), round_to_tick(51.1, "HOSE", "below")
    (51.2, 51.1, 51.0)
    >>> round_to_tick(49.97, "HOSE", "up"), round_to_tick(10.0, "HOSE", "below"), round_to_tick(9.996, "HOSE", "down")
    (50.0, 9.99, 9.99)
    >>> round_to_tick(20.04, "HNX", "up"), round_to_tick(20.04, "HNX", "down")
    (20.1, 20.0)
    """
    if mode not in ("up", "down", "below"):
        raise ValueError(f"Chiều làm tròn không hợp lệ: {mode}")
    bands = [(round(a * 1000), round(b * 1000)) for a, b in tick_bands(exchange)]
    v = round(price * 1000, 3)            # đồng; bỏ phần lẻ số thực như 51160.000000000004

    def step_at(x: float) -> int:
        return [b for a, b in bands if x >= a][-1] if x >= bands[0][0] else bands[0][1]

    def floor_grid(x: float) -> int:     # lớn nhất <= x; mốc bậc là bội số của bước bậc dưới nên luôn nằm trên lưới
        s = step_at(x)
        return int((x + 1e-6) // s) * s

    if mode == "up":
        s = step_at(v)
        out = -int(-(v - 1e-6) // s) * s  # trần; không vượt mốc bậc kế (mốc là bội số của bước bậc này)
    elif mode == "down":
        out = floor_grid(v)
    else:
        out = floor_grid(v)
        if abs(out - v) < 1e-6:
            out = floor_grid(v - 1)
    return round(out / 1000, 2)
