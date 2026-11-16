"""Các kiểu quy tắc bán bổ sung ở #38: đỉnh từ lúc mua, số phiên nắm giữ, lãi dưới mức, hỗ trợ trading range,
khối lượng, khoảng trống kiệt sức, RS yếu, và điều kiện khối lượng / số phiên cho quy tắc "đóng cửa dưới". Không gọi mạng."""
from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from wyckoff import alerts
from wyckoff.portfolio import (Holding, PortfolioStore, Rule, evaluate_rule, normalize_rule_value, rule_catalog,
                               validate_rule)
from wyckoff.web.app import Settings, create_app

CATALOG = rule_catalog((3, 5), (2, 3))
DATES = [f"{d:%Y-%m-%d}" for d in pd.bdate_range("2026-06-01", periods=120)]


def _view(closes, vr=None, vol=None, highs=None, lows=None, rs=None, rs_sma=None, support=None):
    n = len(closes)
    bars = [{"t": DATES[i], "c": c, "h": highs[i] if highs else c, "l": lows[i] if lows else c,
             "v": vol[i] if vol else 1000, "vr": vr[i] if vr else 1.0, "ema_fast": None, "ema_slow": None,
             "rs": rs[i] if rs else None, "rs_sma": rs_sma[i] if rs_sma else None} for i, c in enumerate(closes)]
    return {"as_of": bars[-1]["t"], "bars": bars, "levels": [], "stage": {"title": "Markup"},
            "phase": {"title": "Pha E", "support": support, "resistance": None},
            "stage_segments": [{"kind": "up", "i0": 0, "i1": n - 1}]}


def _eval(kind, value, view, cost=100.0, bought=None, vol_min=0.0, min_sessions=1):
    h = Holding("AAA", 100, cost, bought or DATES[0])
    return evaluate_rule(Rule(1, "AAA", kind, value, vol_min=vol_min, min_sessions=min_sessions), h, view, None, CATALOG, (3, 5))


# ------------------------------------------------------------------ đỉnh, thời gian nắm giữ, giá vốn

def test_trailing_from_peak_since_purchase():
    r = _eval("trailing_pct", 10, _view([100, 110, 120, 108, 107]))
    assert r["met"] and r["threshold"] == 108 and r["reference"] == 120 and r["reference_date"] == DATES[2]
    assert r["since"] == DATES[3] and r["sessions"] == 2 and r["label"] == "Giảm 10% từ đỉnh kể từ lúc mua"
    assert "Đỉnh 120,00" in r["detail"]


def test_trailing_ignores_peak_before_purchase():
    r = _eval("trailing_pct", 10, _view([100, 120, 108, 107]), bought=DATES[2])
    assert not r["met"] and r["reference"] == 108 and r["threshold"] == 97.2


def test_trailing_streak_follows_running_peak():
    r = _eval("trailing_pct", 10, _view([100, 89, 120, 107]))
    assert r["met"] and r["fresh"] and r["since"] == DATES[3] and r["sessions"] == 1


def test_held_sessions():
    view = _view([10.0] * 11)
    near = _eval("held_sessions", 10, view, bought=DATES[2])
    assert not near["met"] and near["near"] and near["now"] == 9 and near["now_type"] == "sessions" and near["detail"] == "9/10 phiên"
    met = _eval("held_sessions", 9, view, bought=DATES[2])
    assert met["met"] and met["fresh"] and met["since"] == DATES[10] and met["label"] == "Nắm giữ đủ 9 phiên"
    assert not _eval("held_sessions", 20, view, bought=DATES[2])["near"]


def test_profit_below_counts_losses_too():
    r = _eval("pl_below", 5, _view([100, 104]))
    assert r["met"] and r["threshold"] == 105 and r["now"] == 4 and r["now_type"] == "pct" and r["label"] == "Lãi dưới 5%"
    zero = _eval("pl_below", 0, _view([100, 104]))
    assert not zero["met"] and zero["threshold"] == 100
    assert _eval("pl_below", 0, _view([100, 99]))["met"]


# ------------------------------------------------------------------ hỗ trợ trading range, điều kiện khối lượng và số phiên

def test_below_support():
    r = _eval("below_support", None, _view([55, 49], support=50))
    assert r["met"] and r["threshold"] == 50
    assert _eval("below_support", None, _view([55, 49]))["note"] == "Không có trading range hiện tại"


def test_below_rule_needs_volume_on_first_session_below():
    view = _view([60, 49, 48], vr=[1.0, 1.6, 0.5])
    r = _eval("close_below", 50, view, vol_min=1.4)
    assert r["met"] and r["since"] == DATES[1] and r["sessions"] == 2 and r["label"] == "Đóng cửa dưới 50,00 · khối lượng từ 1,4 lần"
    weak = _eval("close_below", 50, _view([60, 49, 48], vr=[1.0, 1.2, 3.0]), vol_min=1.4)
    assert not weak["met"] and not weak["near"] and weak["detail"].startswith("Khối lượng phiên") and "cần từ 1,4 lần" in weak["detail"] and weak["gap_pct"] is None


def test_below_rule_needs_sessions_below():
    r = _eval("close_below", 50, _view([60, 49, 48]), min_sessions=3)
    assert not r["met"] and r["near"] and r["detail"] == "Dưới mức 2/3 phiên" and r["label"].endswith("· 3 phiên")
    met = _eval("close_below", 50, _view([60, 49, 48, 47]), min_sessions=3)
    assert met["met"] and met["fresh"] and met["since"] == DATES[3] and met["sessions"] == 1


def test_below_rule_volume_checked_on_real_cross_before_purchase():
    """Đã xuống dưới mức từ trước ngày mua: khối lượng xét ở phiên thực sự xuống dưới, số phiên tính từ ngày mua."""
    r = _eval("close_below", 50, _view([60, 49, 48, 47], vr=[1, 2.0, 0.5, 0.5]), bought=DATES[2], vol_min=1.5)
    assert r["met"] and r["since"] == DATES[2] and r["sessions"] == 2


def test_ma_rule_with_volume():
    closes, vr = [10, 10, 10, 7], [1, 1, 1, 2]
    assert _eval("below_sma_fast", 0, _view(closes, vr=vr), vol_min=1.5)["met"]
    assert not _eval("below_sma_fast", 0, _view(closes, vr=[1, 1, 1, 1.2]), vol_min=1.5)["met"]


# ------------------------------------------------------------------ khối lượng

def test_volume_down_in_recent_sessions():
    closes = [10, 10, 9.5, 9.6, 9.7, 9.8]
    vr = [1, 1, 2.5, 1, 1, 1]
    r = _eval("volume_down", 2, _view(closes, vr=vr))
    assert r["met"] and r["since"] == DATES[2] and r["now"] == 2.5 and r["now_type"] == "ratio" and r["reference_date"] == DATES[2]
    assert not r["fresh"] and "giảm 5,00%" in r["detail"]
    old = _eval("volume_down", 2, _view(closes + [9.9] * 4, vr=vr + [1] * 4))
    assert not old["met"] and old["near"] is False   # quá 5 phiên: về Chưa đạt
    fresh = _eval("volume_down", 2, _view([10, 9], vr=[1, 3]))
    assert fresh["met"] and fresh["fresh"]


def test_volume_down_ignores_up_sessions_and_before_purchase():
    assert not _eval("volume_down", 2, _view([10, 11, 12], vr=[1, 3, 3]))["met"]
    assert not _eval("volume_down", 2, _view([10, 9, 9.1], vr=[1, 3, 1]), bought=DATES[2])["met"]


def test_max_volume_down():
    closes = [10 + i * 0.1 for i in range(12)]
    vol = [1000] * 12
    closes[5], vol[5] = closes[4] - 0.5, 5000   # phiên giảm có khối lượng lớn nhất
    r = _eval("max_volume_down", None, _view(closes, vol=vol, vr=[1] * 5 + [4.0] + [1] * 6))
    assert r["met"] and r["reference_date"] == DATES[5] and r["now"] == 4.0 and r["since"] == DATES[9]
    vol[8] = 9000   # phiên tăng có khối lượng lớn hơn
    up = _eval("max_volume_down", None, _view(closes, vol=vol))
    assert not up["met"] and up["reference_date"] == DATES[8] and "tăng" in up["detail"]
    short = _eval("max_volume_down", None, _view(closes[:5], vol=vol[:5]))
    assert short["note"] == "Cần nắm giữ từ 10 phiên, đang 5 phiên"


def test_below_low_of_max_volume_down_session():
    closes = [10, 9.5, 9.8, 9.7, 9.2]
    lows = [9.9, 9.0, 9.6, 9.5, 9.1]
    vol = [1000, 5000, 1000, 2000, 1000]
    r = _eval("below_max_volume_down_low", None, _view(closes, vol=vol, lows=lows))
    assert r["threshold"] == 9.0 and r["reference_date"] == DATES[1] and not r["met"]
    r = _eval("below_max_volume_down_low", None, _view(closes[:4] + [8.9], vol=vol, lows=lows))
    assert r["met"] and r["fresh"]
    assert _eval("below_max_volume_down_low", None, _view([10, 11]))["note"] == "Chưa có phiên giảm nào từ ngày mua"


# ------------------------------------------------------------------ khoảng trống kiệt sức

def _gap_view(after, gap_vr=2.0):
    """21 phiên tăng từ 10 lên 13, phiên gap mở trên đỉnh trước, rồi các phiên `after`."""
    rise = [10 + i * 0.15 for i in range(21)]
    closes = rise + [13.8] + after
    highs = [c + 0.05 for c in rise] + [14.0] + [c + 0.05 for c in after]
    lows = [c - 0.05 for c in rise] + [13.5] + [c - 0.05 for c in after]
    vr = [1.0] * 21 + [gap_vr] + [1.0] * len(after)
    return _view(closes, vr=vr, highs=highs, lows=lows)


def test_exhaustion_gap_filled():
    edge = 13.05   # đỉnh phiên trước gap
    r = _eval("exhaustion_gap", 20, _gap_view([13.6, 13.0, 12.9]))
    assert r["met"] and r["threshold"] == edge and r["reference_date"] == DATES[21] and r["since"] == DATES[23]
    assert "sau đợt tăng 28,1%" in r["detail"]   # 13,0 so với đáy 10,15 trong 20 phiên trước gap and "lấp ngày" in r["detail"]


def test_exhaustion_gap_pending_is_near_when_close_to_edge():
    r = _eval("exhaustion_gap", 20, _gap_view([13.2]))
    assert not r["met"] and r["near"] and "chưa lấp" in r["detail"]


def test_exhaustion_gap_needs_runup_volume_and_expires():
    assert _eval("exhaustion_gap", 40, _gap_view([13.0]))["detail"] == "Chưa có khoảng trống kiệt sức từ ngày mua"
    assert not _eval("exhaustion_gap", 20, _gap_view([13.0], gap_vr=1.2))["met"]
    expired = _eval("exhaustion_gap", 20, _gap_view([13.6] * 6 + [12.0]))   # không lấp trong 5 phiên
    assert not expired["met"] and expired["reference_date"] is None


# ------------------------------------------------------------------ RS yếu

def _rs_view(rs, rs_sma):
    return _view([10.0] * len(rs), rs=rs, rs_sma=rs_sma)


def test_rs_weak():
    rs = [1.0 - i * 0.002 for i in range(70)]   # RS giảm đều
    sma = [x + 0.01 for x in rs]                 # RS nằm dưới đường trung bình
    r = _eval("rs_weak", 5, _rs_view(rs, sma))
    assert r["met"] and r["now_type"] == "pct" and r["now"] == round((rs[-1] / rs[-61] - 1) * 100, 1)
    assert r["label"] == "RS yếu so với chỉ số, RS 60 phiên giảm quá 5%" and "dưới đường trung bình" in r["detail"]
    strict = _eval("rs_weak", 50, _rs_view(rs, sma))
    assert not strict["met"] and strict["near"]   # dưới đường nhưng chưa giảm đủ
    above = _eval("rs_weak", 0, _rs_view(rs, [x - 0.1 for x in rs]))
    assert not above["met"] and not above["near"]


def test_rs_weak_without_data():
    assert _eval("rs_weak", 0, _view([10.0] * 70))["note"] == "Chưa có dữ liệu RS so với chỉ số"


# ------------------------------------------------------------------ kiểm tra giá trị

@pytest.mark.parametrize("kind,value,vol,sessions", [
    ("trailing_pct", 100, 0, 1), ("trailing_pct", None, 0, 1), ("held_sessions", 2.5, 0, 1), ("held_sessions", 0, 0, 1),
    ("pl_below", -100, 0, 1), ("volume_down", 0, 0, 1), ("exhaustion_gap", 0, 0, 1), ("rs_weak", -1, 0, 1),
    ("below_support", 5, 0, 1), ("loss_pct", 5, 1.5, 1), ("held_sessions", 5, 0, 3), ("close_below", 50, -1, 1),
    ("close_below", 50, 0, 0), ("close_below", 50, 51, 1),
])
def test_validate_rejects(kind, value, vol, sessions):
    assert validate_rule(kind, value, vol, sessions)


def test_validate_accepts_and_normalizes():
    assert validate_rule("rs_weak", None) is None and normalize_rule_value("rs_weak", None) == 0
    assert validate_rule("pl_below", 0) is None and validate_rule("pl_below", -10) is None
    assert validate_rule("below_sma_fast", -2, 1.4, 3) is None and validate_rule("below_max_volume_down_low", None, 2, 2) is None


def test_catalog_has_new_kinds_and_below_options():
    kinds = {k["kind"]: k for g in CATALOG for k in g["kinds"]}
    assert {"trailing_pct", "held_sessions", "pl_below", "below_support", "volume_down", "max_volume_down",
            "below_max_volume_down_low", "exhaustion_gap", "rs_weak"} <= set(kinds)
    assert kinds["below_sma_fast"]["below_options"] and kinds["below_support"]["below_options"]
    assert "below_options" not in kinds["trailing_pct"]


# ------------------------------------------------------------------ cảnh báo

def test_alert_lines_for_new_rule_types():
    held = _eval("held_sessions", 9, _view([10.0] * 11), bought=DATES[2])
    assert alerts._rule_detail(held) == "Nắm giữ đủ 9 phiên: đã nắm giữ 9 phiên"
    near = _eval("held_sessions", 10, _view([10.0] * 11), bought=DATES[2])
    assert alerts._near_detail(near) == "Nắm giữ đủ 10 phiên: 9/10 phiên"
    trailing = _eval("trailing_pct", 10, _view([100, 120, 107]))
    assert alerts._rule_detail(trailing).startswith("Giảm 10% từ đỉnh kể từ lúc mua: 107,00 (ngưỡng 108,00) · Đỉnh 120,00")
    rs = [1.0 - i * 0.002 for i in range(70)]
    line = alerts._rule_detail(_eval("rs_weak", 0, _rs_view(rs, [x + 0.01 for x in rs])))
    assert line.startswith("RS yếu so với chỉ số: RS 60 phiên -")
    below = _eval("close_below", 50, _view([60, 49, 48]), min_sessions=3)
    assert alerts._near_detail(below) == "Đóng cửa dưới 50,00 · 3 phiên: Dưới mức 2/3 phiên"


# ------------------------------------------------------------------ lưu trữ, migrate, API

def test_store_keeps_volume_and_sessions(db):
    store = PortfolioStore(db, "a")
    rule = store.add_rule("AAA", "close_below", 50, vol_min=1.4, min_sessions=3)
    assert store.rules()["AAA"] == [rule] and rule.vol_min == 1.4 and rule.min_sessions == 3
    assert store.update_rule(rule.id, "close_below", 50, vol_min=0, min_sessions=2)
    assert store.rule(rule.id).min_sessions == 2 and store.rule(rule.id).vol_min == 0
    assert store.for_user("b").rule(rule.id) is None   # người khác không đọc được


def test_old_rules_get_defaults_after_migrate(db):
    """Bảng user_rules tạo trước #38 (chưa có vol_min, min_sessions): quy tắc cũ còn nguyên, không xét điều kiện thêm."""
    with db.connect(write=True) as c:
        c.execute("""CREATE TABLE user_rules (id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_key TEXT NOT NULL,
                     symbol TEXT NOT NULL, kind TEXT NOT NULL, value DOUBLE PRECISION, side TEXT NOT NULL DEFAULT 'loss',
                     sufficient INTEGER NOT NULL DEFAULT 0)""")
        c.execute("INSERT INTO user_rules (id, user_key, symbol, kind, value, side, sufficient) VALUES (5, 'a', 'AAA', 'loss_pct', 7, 'loss', 1)")
    assert PortfolioStore(db, "a").rules()["AAA"] == [Rule(5, "AAA", "loss_pct", 7.0, "loss", True, 0.0, 1)]


@pytest.fixture
def client(tmp_path, db_url) -> TestClient:
    c = TestClient(create_app(Settings(no_llm=True, no_market=False, out_dir=str(tmp_path), database_url=db_url)))
    assert c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 70.0, "bought_on": "2023-01-02"}).status_code == 201
    return c


def test_api_saves_volume_and_sessions(client: TestClient):
    body = {"symbol": "DEMO", "kind": "below_sma_fast", "value": -2, "vol_min": 1.4, "min_sessions": 2}
    r = client.post("/api/rules", json=body)
    assert r.status_code == 201 and r.json()["vol_min"] == 1.4 and r.json()["min_sessions"] == 2
    item = client.get("/api/portfolio").json()["rows"][0]["rules"][0]
    assert item["label"] == "Đóng cửa dưới SMA50 2% · khối lượng từ 1,4 lần · 2 phiên"
    assert client.put(f"/api/rules/{r.json()['id']}", json={**body, "min_sessions": 1}).json()["min_sessions"] == 1
    bad = client.post("/api/rules", json={"symbol": "DEMO", "kind": "trailing_pct", "value": 10, "vol_min": 2})
    assert bad.status_code == 422


def test_api_preview_rs_uses_index_series(client: TestClient):
    """DEMO có chỉ số tổng hợp: view model mang chuỗi RS, quy tắc RS yếu tính được."""
    r = client.get("/api/rules/preview", params={"symbol": "DEMO", "kind": "rs_weak"}).json()
    assert r["note"] is None and r["now"] is not None and r["detail"].startswith("RS 60 phiên")
    p = client.get("/api/rules/preview", params={"symbol": "DEMO", "kind": "close_below", "value": 1000, "min_sessions": 3}).json()
    assert p["label"].endswith("· 3 phiên")
