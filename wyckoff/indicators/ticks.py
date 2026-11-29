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
