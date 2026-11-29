import pytest

from wyckoff.indicators.ticks import tick_bands, tick_size


@pytest.mark.parametrize("price,exchange,tick", [
    (9.99, "HOSE", 0.01), (10, "HOSE", 0.05), (49.95, "HOSE", 0.05), (50, "HOSE", 0.1), (20, "HNX", 0.1),
])
def test_tick_size(price: float, exchange: str, tick: float) -> None:
    assert tick_size(price, exchange) == tick


def test_tick_size_unknown_exchange() -> None:
    with pytest.raises(ValueError):
        tick_size(10, "NYSE")


def test_tick_bands_khop_tick_size() -> None:
    assert tick_bands("HOSE") == [[0.0, 0.01], [10.0, 0.05], [50.0, 0.1]]
    assert tick_bands("hnx") == [[0.0, 0.1]]
    for ex in ("HOSE", "HNX", "UPCOM"):
        for price in (5.0, 9.99, 10.0, 49.95, 50.0, 120.0):
            step = [b for a, b in tick_bands(ex) if price >= a][-1]
            assert tick_size(price, ex) == step
