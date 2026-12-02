"""scripts/loadtest.py: phần tính số đo và chặn địa chỉ ngoài máy. Không gửi yêu cầu mạng."""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("loadtest", Path(__file__).resolve().parents[1] / "scripts" / "loadtest.py")
mod = importlib.util.module_from_spec(SPEC)
sys.modules["loadtest"] = mod     # dataclass cần tên module có trong sys.modules
SPEC.loader.exec_module(mod)


def test_percentile():
    assert mod.percentile([], 95) == 0.0
    assert mod.percentile(list(range(1, 101)), 50) in (50, 51)
    assert mod.percentile(list(range(1, 101)), 95) in (95, 96)
    assert mod.percentile([7], 99) == 7


def test_phan_loai_ma_trang_thai():
    assert [mod.classify(c) for c in ("200", "201", "422", "401", "429", "500", "502", "timeout", "error")] == \
        ["ok", "ok", "refused", "refused", "limited", "fail", "fail", "fail", "fail"]


def test_tong_hop_dem_dung_loai():
    s = mod.Stats()
    for ms, code in [(10, "200"), (20, "200"), (30, "422"), (5000, "timeout")]:
        s.add("order", ms, code)
    s.add("board", 40, "429")
    res = mod.summarize(s, 10.0)
    assert (res["requests"], res["ok"], res["refused"], res["limited"], res["fail"]) == (5, 2, 1, 1, 1)
    assert res["rps"] == 0.5
    order = next(r for r in res["rows"] if r["name"] == "order")
    assert order["n"] == 4 and order["fail"] == 1 and order["max"] == 5000


def test_tu_choi_dia_chi_ngoai_may():
    assert mod.main(["--base", "https://wyckoff.example.com", "--dry-run"]) == 2
    assert mod.main(["--base", "http://127.0.0.1:8001", "--dry-run"]) == 0
