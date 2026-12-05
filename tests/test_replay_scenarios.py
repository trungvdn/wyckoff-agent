"""Kịch bản trò chơi Bắt Nhịp Sóng Wyckoff (#103): file JSON khớp script sinh và đúng điều kiện từng mẫu hình."""

from __future__ import annotations

import importlib.util
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
JSON_PATH = ROOT / "web" / "lib" / "games" / "replayScenarios.json"


def _load_script():
    spec = importlib.util.spec_from_file_location("build_replay_scenarios", ROOT / "scripts" / "build_replay_scenarios.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SCRIPT = _load_script()
ITEMS = json.loads(JSON_PATH.read_text(encoding="utf-8"))["scenarios"]


def _avg(xs):
    return sum(xs) / len(xs)


def test_json_khop_voi_script_sinh():
    """File trong web/ đúng là kết quả của script hiện tại: sửa script thì phải chạy lại."""
    assert SCRIPT.scenarios() == ITEMS


def test_moi_mau_hinh_co_it_nhat_hai_bien_the():
    kinds = [x["id"].rsplit("-", 1)[0] for x in ITEMS]
    for k in ("spring", "utad", "sos", "lpsy", "phase-b"):
        assert kinds.count(k) >= 2
    assert len({x["id"] for x in ITEMS}) == len(ITEMS)


@pytest.mark.parametrize("x", ITEMS, ids=lambda x: x["id"])
def test_cau_truc_va_nen_hop_le(x):
    assert len(x["initialCandles"]) == 35 and len(x["futureCandles"]) == 15
    assert x["correctAction"] in {"BUY", "HOLD", "SELL"}
    assert x["support"] < x["resistance"]
    for b in x["initialCandles"] + x["futureCandles"]:
        assert b["l"] <= min(b["o"], b["c"]) <= max(b["o"], b["c"]) <= b["h"]
        assert b["l"] > 0 and b["v"] > 0
    change = (x["futureCandles"][-1]["c"] / x["initialCandles"][-1]["c"] - 1) * 100
    assert x["priceChangePct"] == pytest.approx(change, abs=0.051)
    assert x["explanation"] and not re.search(r"\d\.\d", x["explanation"])   # số kiểu Việt Nam: 0,6 lần


@pytest.mark.parametrize("x", ITEMS, ids=lambda x: x["id"])
def test_dung_dieu_kien_mau_hinh(x):
    init, fut = x["initialCandles"], x["futureCandles"]
    s, r = x["support"], x["resistance"]
    last = init[-1]
    avg_v = _avg([b["v"] for b in init])
    kind = x["id"].rsplit("-", 1)[0]
    if kind == "spring":
        # Thủng hỗ trợ ở phiên cuối, khối lượng thấp, đóng cửa lại trên hỗ trợ; giá đi lên sau đó
        assert last["l"] < s < last["c"]
        assert last["v"] < avg_v
        assert all(b["l"] >= s for b in init[17:32])          # trước đó giá ở trong vùng
        assert x["priceChangePct"] > 5
    elif kind == "utad":
        # Vượt kháng cự trong 3 phiên cuối với khối lượng dưới trung bình, phiên cuối đóng cửa lại dưới kháng cự
        assert max(b["h"] for b in init[-3:]) > r > last["c"]
        assert all(b["v"] < avg_v for b in init[-3:])
        assert all(b["h"] <= r for b in init[16:31])
        assert x["priceChangePct"] < -5
    elif kind == "sos":
        # Nến tăng thân dài đóng cửa trên kháng cự, khối lượng >= 2 lần trung bình 20 phiên trước
        prev = init[-21:-1]
        assert last["c"] > r and last["c"] > last["o"]
        assert last["v"] >= 2 * _avg([b["v"] for b in prev])
        assert last["h"] - last["l"] > 1.5 * _avg([b["h"] - b["l"] for b in prev])
        assert x["priceChangePct"] > 5
    elif kind == "lpsy":
        # Đã thủng hỗ trợ trước đó; 7 phiên hồi cuối ở dưới hỗ trợ cũ với khối lượng thấp
        assert any(b["c"] < s for b in init[:-7])
        assert all(b["h"] < s for b in init[-7:])
        assert _avg([b["v"] for b in init[-7:]]) < avg_v
        assert x["priceChangePct"] < -5
    else:
        # Giữa pha B: giá ở trong vùng suốt đoạn cuối, kết quả biến động nhỏ
        assert all(s <= b["l"] and b["h"] <= r for b in init[13:])
        assert abs(x["priceChangePct"]) < 4
        assert x["correctAction"] == "HOLD"
