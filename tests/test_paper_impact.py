"""Ảnh hưởng của lệnh trước khi đặt (wyckoff/paper/impact.py), EMA trên biểu đồ và đường giá nhỏ của trang Đặt lệnh."""
from __future__ import annotations

import pandas as pd
import pytest

from tests.test_paper_api import client, demo_ref
from wyckoff.indicators.ticks import round_to_tick
from wyckoff.paper.board import read_closes, sparks
from wyckoff.paper.impact import breakeven_k, ema_values, order_impact
from wyckoff.paper.margin import repay_plan
from wyckoff.paper.rules import sell_proceeds_vnd
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import Balance, Position

CFG = PaperConfig()


def test_hoa_von_la_gia_hop_le_thap_nhat_khong_lo():
    cost = 20_030_000                    # 1.000 cp giá 20, phí 0,15%
    be = breakeven_k(cost, 1000, "HOSE", CFG)
    assert be == round_to_tick(be, "HOSE", "down")

    def net(p):
        v, f, t = sell_proceeds_vnd(p, 1000, CFG)
        return v - f - t

    assert net(be) >= cost > net(round_to_tick(be, "HOSE", "below"))
    assert breakeven_k(0, 0, "HOSE", CFG) is None


def test_mua_lan_dau():
    bal = Balance(100_000_000, 0, 0)
    r = order_impact(bal, nav_vnd=100_000_000, symbol="HPG", side="buy", price_k=20.0, mark_k=20.0, quantity=1000,
                     lock_vnd=20_030_000, exchange="HOSE", cfg=CFG, loss_pct=7, profit_pct=10)
    assert (r["weight_before"], r["weight_after"]) == (0, 20)
    assert (r["cash_before"], r["cash_after"]) == (100_000_000, 79_970_000)
    assert r["avg_cost_before"] is None and r["avg_cost_after"] == 20.03
    assert r["loss"]["trigger"] == round_to_tick(20.03 * 0.93, "HOSE", "down")
    assert r["loss"]["pnl_vnd"] < 0 < r["profit"]["pnl_vnd"]
    assert r["realized_vnd"] is None


def test_mua_them_binh_quan_gia_von():
    bal = Balance(50_000_000, 0, 0, positions={"HPG": Position("HPG", quantity=1000, available=1000, cost_vnd=30_000_000)})
    r = order_impact(bal, nav_vnd=70_000_000, symbol="HPG", side="buy", price_k=20.0, mark_k=20.0, quantity=1000,
                     lock_vnd=20_030_000, exchange="HOSE", cfg=CFG)
    assert r["avg_cost_before"] == 30 and r["avg_cost_after"] == pytest.approx(25.015)
    assert r["loss"] is None and r["profit"] is None


def test_ban_mot_phan_va_ban_het():
    bal = Balance(0, 0, 0, positions={"HPG": Position("HPG", quantity=1000, available=1000, cost_vnd=20_000_000)})
    kw = dict(nav_vnd=22_000_000, symbol="HPG", side="sell", price_k=22.0, mark_k=22.0, lock_vnd=0, exchange="HOSE", cfg=CFG)
    half = order_impact(bal, quantity=500, **kw)
    v, f, t = sell_proceeds_vnd(22.0, 500, CFG)
    assert half["realized_vnd"] == v - f - t - 10_000_000
    assert half["cash_after"] == v - f - t and half["available_after"] == 500
    assert half["avg_cost_after"] == 20 and half["breakeven"] is None
    full = order_impact(bal, quantity=1000, **kw)
    assert full["weight_after"] == 0 and full["avg_cost_after"] is None
    over = order_impact(bal, quantity=1500, **kw)          # bán vượt: ước tính chỉ tính phần đang giữ
    assert over["available_after"] == 0 and over["realized_vnd"] == full["realized_vnd"]


def test_ban_ma_vay_margin_tra_no_truoc():
    bal = Balance(0, 0, 0, debt=8_000_000, debts={"HPG": 8_000_000},
                  positions={"HPG": Position("HPG", quantity=1000, available=1000, cost_vnd=20_000_000)})
    r = order_impact(bal, nav_vnd=12_000_000, symbol="HPG", side="sell", price_k=20.0, mark_k=20.0, quantity=1000,
                     lock_vnd=0, exchange="HOSE", cfg=CFG)
    v, f, t = sell_proceeds_vnd(20.0, 1000, CFG)
    assert r["cash_after"] == v - f - t - 8_000_000


def test_ban_ma_khong_vay_van_tra_no_cua_ma_khac_nhu_khi_khop():
    debts = {"FPT": 5_000_000, None: 1_000_000}
    bal = Balance(0, 0, 0, debt=6_000_000, debts=debts,
                  positions={"HPG": Position("HPG", quantity=1000, available=1000, cost_vnd=20_000_000)})
    r = order_impact(bal, nav_vnd=14_000_000, symbol="HPG", side="sell", price_k=20.0, mark_k=20.0, quantity=1000,
                     lock_vnd=0, exchange="HOSE", cfg=CFG)
    v, f, t = sell_proceeds_vnd(20.0, 1000, CFG)
    assert r["cash_after"] == v - f - t - sum(x for _, x in repay_plan(debts, "HPG", v - f - t))


def test_ema_cung_cong_thuc_engine_va_khong_look_ahead():
    line = [20 + (i * 7 % 11) / 10 for i in range(80)]
    want = pd.Series(line).ewm(span=20, adjust=False, min_periods=20).mean()
    got = ema_values(line, 20)
    assert got[:19] == [None] * 19
    assert got[19:] == pytest.approx(want[19:].tolist(), abs=1e-4)
    assert ema_values(line[:50], 20) == got[:50]
    assert ema_values([], 20) == []


def test_duong_gia_nho_doc_dung_so_phien(tmp_path):
    rows = [f"2026-{1 + i // 28:02d}-{1 + i % 28:02d},1,1,1,{10 + i},{1000 + i}.0" for i in range(60)]
    (tmp_path / "AAA_1D.csv").write_text("date,open,high,low,close,volume\n" + "\n".join(rows) + "\n")
    (tmp_path / "BBB_1D.csv").write_text("date,open,high,low,close,volume\n" + "\n".join(rows[:3]) + "\n")
    assert read_closes(tmp_path / "AAA_1D.csv") == [float(x) for x in range(40, 70)]
    assert read_closes(tmp_path / "BBB_1D.csv") == [10, 11, 12]
    assert set(sparks(tmp_path, ["AAA", "BBB", "KHONGCO"])) == {"AAA", "BBB"}


def test_api_kiem_tra_tra_anh_huong_va_bieu_do_co_ema(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    ref = demo_ref(c)
    body = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100, "loss_pct": 7}
    r = c.post("/api/paper/orders/check", json=body).json()
    im = r["impact"]
    assert im["nav_vnd"] == 100_000_000 and im["cash_after"] == 100_000_000 - r["lock_vnd"]
    assert im["loss"]["pct"] == 7 and im["profit"] is None and im["breakeven"] > ref
    assert c.post("/api/paper/orders/check", json={**body, "loss_pct": 200}).status_code == 422
    for bad in (ref * 2, ref + 0.003):                          # ngoài trần, sai bước giá: không ước tính
        assert c.post("/api/paper/orders/check", json={**body, "price": bad}).json()["impact"] is None
    assert c.get("/api/paper").json()["orders"] == []          # kiểm tra không lưu gì
    d = c.get("/api/paper/chart/DEMO").json()
    assert [e["period"] for e in d["ema"]] == [20, 50] and all(len(e["values"]) == len(d["bars"]) for e in d["ema"])
    assert c.get("/api/paper/sparks?symbols=DEMO,../x").status_code == 200


def test_duong_gia_nho_can_dang_nhap(tmp_path, db_url):
    from tests.test_accounts import make
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper/sparks?symbols=HPG").status_code == 401
