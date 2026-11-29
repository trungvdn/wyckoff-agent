"""Mua thêm ở Nắm giữ (#65): giá vốn bình quân gia quyền, ngày mua đầu giữ nguyên, bỏ lệnh mua trả lại trạng thái cũ."""
from __future__ import annotations

import pytest

from tests.test_accounts import PW, make, new_user
from tests.test_auth import login
from wyckoff.portfolio import BadBuyDate, Holding, HoldingChanged, PortfolioStore


def test_store_mua_them_tinh_gia_von_binh_quan_giu_ngay_mua_dau(db):
    s = PortfolioStore(db)
    s.add(Holding("HPG", 1000, 22.0, "2026-08-12", alerts_enabled=False))
    s.add_rule("HPG", "held_sessions", 20, "loss")
    assert s.buy("ZZZ", "2026-09-01", 100, 20.0, "t") is None                       # không giữ mã này
    with pytest.raises(BadBuyDate):
        s.buy("HPG", "2026-08-11", 100, 20.0, "t")                                 # trước ngày mua đầu

    b = s.buy("HPG", "2026-09-01", 500, 25.0, "t")
    assert (b.quantity_before, b.cost_before, b.quantity_after, b.cost_after) == (1000, 22.0, 1500, 23.0)
    h = s.list()[0]
    assert (h.quantity, h.cost, h.bought_on, h.alerts_enabled) == (1500, 23.0, "2026-08-12", False)
    assert [r.kind for r in s.rules()["HPG"]] == ["held_sessions"]                  # quy tắc giữ nguyên

    b2 = s.buy("HPG", "2026-09-05", 300, 20.0, "t")
    assert s.list()[0].cost == pytest.approx(round((1500 * 23 + 300 * 20) / 1800, 4))
    assert [x.id for x in s.buys()["HPG"]] == [b2.id, b.id]                         # mới trước

    with pytest.raises(HoldingChanged):                                             # còn lệnh mua mới hơn
        s.undo_buy(b.id)
    assert s.undo_buy(b2.id) == "HPG" and s.undo_buy(b2.id) is None
    assert s.undo_buy(b.id) == "HPG"
    h = s.list()[0]
    assert (h.quantity, h.cost, h.bought_on) == (1000, 22.0, "2026-08-12") and s.buys() == {}


def test_bo_lenh_mua_bi_chan_khi_ma_da_doi(db):
    s = PortfolioStore(db)
    s.add(Holding("FPT", 1000, 80.0, "2026-02-10"))
    b = s.buy("FPT", "2026-03-01", 1000, 90.0, "t")
    s.close("FPT", "2026-03-05", 95.0, "profit", None, "2026-03-05", 400)          # chốt một phần sau lệnh mua
    with pytest.raises(HoldingChanged):
        s.undo_buy(b.id)

    s.add(Holding("VNM", 100, 60.0, "2026-01-02"))
    b = s.buy("VNM", "2026-01-10", 100, 70.0, "t")
    assert s.update(Holding("VNM", 200, 66.0, "2026-01-02"))                        # sửa tay giá vốn
    with pytest.raises(HoldingChanged):
        s.undo_buy(b.id)

    cid = s.close("VNM", "2026-02-01", 70.0, "profit", None, "2026-02-01")          # chốt hết: lệnh mua còn trong log
    assert len(s.buys()["VNM"]) == 1
    with pytest.raises(HoldingChanged):
        s.undo_buy(b.id)
    assert s.reopen(cid) == "VNM" and len(s.buys()["VNM"]) == 1                     # bỏ chốt: lệnh mua vẫn gắn với mã
    s.delete("VNM")
    s.add(Holding("VNM", 50, 50.0, "2026-05-01"))                                    # vị thế mới: không mang lệnh mua cũ
    assert "VNM" not in s.buys()


def test_store_mua_them_tach_nguoi_dung(db):
    a, b = PortfolioStore(db, "a@vidu.vn"), PortfolioStore(db, "b@vidu.vn")
    a.add(Holding("HPG", 100, 20.0, "2026-01-02"))
    b.add(Holding("HPG", 100, 30.0, "2026-01-02"))
    x = a.buy("HPG", "2026-02-02", 100, 22.0, "t")
    assert b.buys() == {} and b.undo_buy(x.id) is None and b.list()[0].quantity == 100
    assert a.list()[0].quantity == 200


HOLDING = {"symbol": "DEMO", "quantity": 100, "cost": 60, "bought_on": "2023-03-01"}


def test_api_mua_them_va_bo_lenh(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")   # có Danh mục
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    buy = {"buy_date": "2023-06-01", "quantity": 100, "price": 80}
    assert c.post("/api/portfolio/XYZ/buy", json=buy).status_code == 404
    for bad in ({"quantity": 0}, {"quantity": 1.5}, {"price": 0}, {"buy_date": "2999-01-01"}):
        assert c.post("/api/portfolio/DEMO/buy", json={**buy, **bad}).status_code == 422, bad
    r = c.post("/api/portfolio/DEMO/buy", json={**buy, "buy_date": "2023-02-01"})
    assert r.status_code == 422 and "01/03/2023" in r.json()["detail"]

    r = c.post("/api/portfolio/DEMO/buy", json=buy)
    assert r.status_code == 201, r.text
    assert (r.json()["quantity_after"], r.json()["cost_after"]) == (200, 70)
    [h] = c.get("/api/portfolio").json()["rows"]
    assert (h["quantity"], h["cost"], h["bought_on"]) == (200, 70, "2023-03-01")
    assert [x["id"] for x in h["buys"]] == [r.json()["id"]] and h["buys"][0]["price"] == 80

    new_user(c, mailer, "minh@vidu.vn", plan="month")                                # người khác không bỏ được
    assert c.delete(f"/api/portfolio/buys/{r.json()['id']}").status_code == 404

    assert login(c, "lan@vidu.vn", PW).status_code == 200
    assert c.post("/api/portfolio/DEMO/close", json={"side": "profit", "quantity": 50}).status_code == 200
    assert c.delete(f"/api/portfolio/buys/{r.json()['id']}").status_code == 409
