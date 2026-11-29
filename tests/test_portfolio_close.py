"""Chốt lãi, chốt lỗ ở Nắm giữ (#61): mã rời danh mục kèm quy tắc, lịch sử chốt, bỏ lệnh chốt trả lại nguyên trạng."""
from __future__ import annotations

import pytest

from tests.test_accounts import PW, make, new_user
from tests.test_auth import login
from wyckoff.portfolio import BadQuantity, DuplicateHolding, Holding, HoldingGone, PortfolioFull, PortfolioStore


def test_store_chot_luu_quy_tac_va_bo_chot_tra_lai(db):
    s = PortfolioStore(db)
    s.add(Holding("HPG", 2000, 22.4, "2026-08-12", alerts_enabled=False))
    s.add(Holding("FPT", 300, 78.0, "2026-02-10"))
    r1 = s.add_rule("HPG", "loss_pct", 7, "loss")
    s.add_rule("HPG", "below_sma_n", -3, "profit", vol_min=1.5, period=9)
    s.add_rule("FPT", "loss_pct", 5, "loss")
    keep = s.add_rule_set("Bộ A")
    gone = s.add_rule_set("Bộ B")
    assert s.set_symbol_rule_sets("HPG", [keep.id, gone.id])

    assert s.close("ZZZ", "2026-09-01", 25.0, "profit", None, "2026-09-01") is None   # không giữ mã này
    cid = s.close("HPG", "2026-09-01", 25.0, "profit", ("2026-08-20", "Lỗ 7%", "loss"), "2026-09-01")
    assert cid is not None
    assert [h.symbol for h in s.list()] == ["FPT"] and "HPG" not in s.rules()       # rời Nắm giữ, thôi cảnh báo
    assert "HPG" not in next(x for x in s.rule_sets() if x.id == keep.id).symbols

    [c] = s.closed()
    assert (c.symbol, c.quantity, c.cost, c.sell_price, c.side) == ("HPG", 2000, 22.4, 25.0, "profit")
    assert c.signal == ("2026-08-20", "Lỗ 7%", "loss") and not c.alerts_enabled
    assert [(r.kind, r.value, r.period, r.vol_min) for r in c.rules] == [("loss_pct", 7, 0, 0.0), ("below_sma_n", -3, 9, 1.5)]
    assert set(c.set_ids) == {keep.id, gone.id}

    assert s.delete_rule_set(gone.id)
    s.add(Holding("HPG", 1, 1.0, "2026-01-01"))
    with pytest.raises(DuplicateHolding):                                            # đang giữ lại mã đó
        s.reopen(cid)
    s.delete("HPG")
    with pytest.raises(PortfolioFull):
        s.reopen(cid, limit=1)
    assert s.reopen(cid, limit=2) == "HPG" and s.closed() == []
    assert s.reopen(cid) is None
    h = next(x for x in s.list() if x.symbol == "HPG")
    assert (h.quantity, h.cost, h.bought_on, h.alerts_enabled) == (2000, 22.4, "2026-08-12", False)
    assert sorted((r.kind, r.period) for r in s.rules()["HPG"]) == [("below_sma_n", 9), ("loss_pct", 0)]
    assert r1.id not in [r.id for r in s.rules()["HPG"]]                              # quy tắc ghi lại, id mới
    assert [x.id for x in s.rule_sets() if "HPG" in x.symbols] == [keep.id]           # bộ đã xóa thì bỏ qua


def test_store_tach_nguoi_dung(db):
    a, b = PortfolioStore(db, "a@vidu.vn"), PortfolioStore(db, "b@vidu.vn")
    a.add(Holding("HPG", 100, 20.0, "2026-01-02"))
    cid = a.close("HPG", "2026-02-02", 22.0, "profit", None, "2026-02-02")
    assert b.closed() == [] and b.reopen(cid) is None and len(a.closed()) == 1


HOLDING = {"symbol": "DEMO", "quantity": 100, "cost": 60, "bought_on": "2023-03-01"}


def test_api_chot_lich_su_va_bo_chot(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")         # Nắm giữ cần gói (bản miễn phí không có Danh mục)
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.post("/api/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 99}).status_code == 201
    assert c.post("/api/rules", json={"symbol": "DEMO", "kind": "stage_markdown"}).status_code == 201

    assert c.post("/api/portfolio/XYZ/close", json={"side": "profit"}).status_code == 404
    assert c.post("/api/portfolio/DEMO/close", json={"side": "profit", "sell_date": "2999-01-01"}).status_code == 422
    assert c.post("/api/portfolio/DEMO/close", json={"side": "khac"}).status_code == 422
    assert c.post("/api/portfolio/DEMO/close", json={"side": "profit", "sell_date": "2023-01-01"}).status_code == 409
    r = c.post("/api/portfolio/DEMO/close", json={"side": "profit", "sell_date": "2023-06-01", "sell_price": 80})
    assert r.status_code == 200, r.text
    assert r.json()["sell_price"] == 80 and r.json()["sell_date"] >= "2023-06-01"
    assert c.get("/api/portfolio").json()["rows"] == []

    body = c.get("/api/portfolio/closed").json()
    [row] = body["rows"]
    assert row["symbol"] == "DEMO" and row["status"] == "sold" and row["sale"]["manual"] and row["sale"]["side"] == "profit"
    assert [x["kind"] for x in row["rules"]] == ["loss_pct"]                          # chỉ quy tắc theo giá
    assert row["comparison"]["marks"][0]["diff_pct"] is not None and row["cost_value"] == 6_000_000
    assert body["summary"]["groups"]["sold"]["count"] == 1 and body["cost_pct"] == 0.3

    assert c.post("/api/portfolio", json=HOLDING).status_code == 201                 # mua lại DEMO: bỏ chốt bị chặn
    assert c.delete(f"/api/portfolio/closed/{row['id']}").status_code == 409          # (đủ số mã của gói: test store)
    assert c.delete("/api/portfolio/DEMO").status_code == 204

    new_user(c, mailer, "minh@vidu.vn", plan="month")                                 # người khác không thấy, không bỏ được
    assert c.get("/api/portfolio/closed").json()["rows"] == []
    assert c.delete(f"/api/portfolio/closed/{row['id']}").status_code == 404

    assert login(c, "lan@vidu.vn", PW).status_code == 200
    assert c.delete(f"/api/portfolio/closed/{row['id']}").status_code == 204
    assert [h["symbol"] for h in c.get("/api/portfolio").json()["rows"]] == ["DEMO"]
    assert c.get("/api/portfolio/closed").json()["rows"] == []
    assert c.delete(f"/api/portfolio/closed/{row['id']}").status_code == 404


# ------------------------------------------------------------------ chốt một phần (#63)

def test_store_chot_mot_phan_roi_ban_not(db):
    s = PortfolioStore(db)
    s.add(Holding("HPG", 2000, 22.4, "2026-08-12", alerts_enabled=False))
    s.add_rule("HPG", "loss_pct", 7, "loss")
    sid = s.add_rule_set("Bộ A").id
    s.set_symbol_rule_sets("HPG", [sid])
    for bad in (0, 2001):
        with pytest.raises(BadQuantity):
            s.close("HPG", "2026-09-01", 25.0, "profit", None, "2026-09-01", bad)

    first = s.close("HPG", "2026-09-01", 25.0, "profit", None, "2026-09-01", 500)
    h = s.list()[0]
    assert (h.quantity, h.cost, h.bought_on, h.alerts_enabled) == (1500, 22.4, "2026-08-12", False)   # giữ nguyên trừ số lượng
    assert [r.kind for r in s.rules()["HPG"]] == ["loss_pct"] and "HPG" in s.rule_sets()[0].symbols   # quy tắc ở lại
    [c] = s.closed()
    assert (c.quantity, c.quantity_before, c.partial) == (500, 2000, True) and [r.kind for r in c.rules] == ["loss_pct"]

    rest = s.close("HPG", "2026-09-05", 26.0, "profit", None, "2026-09-05")   # bán nốt: như #61
    assert s.list() == [] and "HPG" not in s.rules()
    last, earlier = s.closed()
    assert (last.id, last.quantity, last.quantity_before, last.partial) == (rest, 1500, 1500, False)
    assert earlier.id == first

    with pytest.raises(HoldingGone):        # bán hết rồi: phải bỏ lệnh chốt phần còn lại trước
        s.reopen(first)
    assert s.reopen(rest) == "HPG" and s.list()[0].quantity == 1500
    assert s.reopen(first) == "HPG"
    h = s.list()[0]
    assert (h.quantity, h.cost) == (2000, 22.4) and s.closed() == []
    assert [r.kind for r in s.rules()["HPG"]] == ["loss_pct"] and "HPG" in s.rule_sets()[0].symbols


def test_bo_chot_mot_phan_tinh_lai_gia_von_binh_quan(db):
    s = PortfolioStore(db)
    s.add(Holding("FPT", 1000, 80.0, "2026-02-10"))
    cid = s.close("FPT", "2026-03-01", 90.0, "profit", None, "2026-03-01", 400)
    assert s.update(Holding("FPT", 1600, 85.0, "2026-02-10"))      # mua thêm 1.000 cp giá 88,33: bình quân 85
    assert s.reopen(cid) == "FPT"
    h = s.list()[0]
    assert h.quantity == 2000 and h.cost == pytest.approx((1600 * 85 + 400 * 80) / 2000)   # 84


def test_lenh_chot_cu_la_ban_toan_bo(db):
    """Lệnh chốt ghi trước migration #63 (chưa có cột mới) đọc ra là bán toàn bộ, bỏ chốt như #61."""
    s = PortfolioStore(db)
    s.add(Holding("HPG", 100, 20.0, "2026-01-02"))
    cid = s.close("HPG", "2026-02-02", 22.0, "profit", None, "2026-02-02")
    with db.connect() as conn:
        conn.execute("UPDATE user_closed_positions SET quantity_before = NULL, partial = 0")
    [c] = s.closed()
    assert (c.quantity_before, c.partial) == (None, False)
    assert s.reopen(cid) == "HPG" and s.list()[0].quantity == 100


def test_api_chot_mot_phan(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")   # có Danh mục
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.post("/api/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 99}).status_code == 201
    for bad in (0, 101, -5, 1.5):
        assert c.post("/api/portfolio/DEMO/close", json={"side": "profit", "quantity": bad}).status_code == 422, bad
    r = c.post("/api/portfolio/DEMO/close", json={"side": "profit", "sell_date": "2023-06-01", "sell_price": 80, "quantity": 40})
    assert r.status_code == 200, r.text
    assert (r.json()["quantity"], r.json()["remaining"]) == (40, 60)
    [h] = c.get("/api/portfolio").json()["rows"]
    assert (h["symbol"], h["quantity"], h["cost"]) == ("DEMO", 60, 60) and len(h["rules"]) == 1

    body = c.get("/api/portfolio/closed").json()
    [row] = body["rows"]
    assert row["partial"] == {"sold": 40, "before": 100} and row["quantity"] == 40 and row["cost_value"] == 2_400_000
    assert row["status"] == "sold" and row["discipline"]["kind"] in ("after_signal", "before_signal")

    r = c.post("/api/portfolio/DEMO/close", json={"side": "loss"})       # bán nốt 60 cp
    assert r.status_code == 200 and r.json()["quantity"] == 60 and r.json()["remaining"] == 0
    assert c.get("/api/portfolio").json()["rows"] == []
    rows = c.get("/api/portfolio/closed").json()["rows"]
    full = next(x for x in rows if x["partial"] is None)
    assert r.json()["id"] == full["id"] and full["quantity"] == 60

    r = c.delete(f"/api/portfolio/closed/{row['id']}")                  # phần đầu: mã đã bán hết
    assert r.status_code == 409 and "phần còn lại" in r.json()["detail"]
    assert c.delete(f"/api/portfolio/closed/{full['id']}").status_code == 204
    assert c.delete(f"/api/portfolio/closed/{row['id']}").status_code == 204
    [h] = c.get("/api/portfolio").json()["rows"]
    assert h["quantity"] == 100 and h["cost"] == 60 and len(h["rules"]) == 1
