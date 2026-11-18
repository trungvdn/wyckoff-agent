"""Kiểm tra quy tắc bán (#60): quét quy tắc theo đóng cửa, bán ở mở cửa phiên sau, so với giữ tiếp, tách người dùng."""
from __future__ import annotations

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from tests.test_auth import agree, login
from wyckoff.backtest.exits import make_catalog
from wyckoff.forward_test import (MAX_POSITIONS, ForwardTester, ForwardTestStore, Position, PositionsFull, Sale, SaleError, advance,
                                  comparison, summary)
from wyckoff.portfolio import Rule

CATALOG = make_catalog((12, 26))
COST = 0.3


def bars_of(closes: list[float], opens: list[float] | None = None, start: str = "2026-01-05") -> list[dict]:
    dates = pd.bdate_range(start, periods=len(closes))
    opens = opens or closes
    return [{"t": d.strftime("%Y-%m-%d"), "o": o, "h": max(o, c), "l": min(o, c), "c": c, "v": 1000, "vr": 1.0,
             "ema_fast": c, "ema_slow": c, "rs": None, "rs_sma": None} for d, o, c in zip(dates, opens, closes)]


def position(rules: list[Rule], buy_date: str = "2026-01-05", price: float = 10.0, **kw) -> Position:
    return Position(1, "ABC", 100, price, buy_date, "2026-01-05", rules=tuple(rules), **kw)


LOSS5 = Rule(1, "ABC", "loss_pct", 5, "loss")
PROFIT10 = Rule(2, "ABC", "profit_pct", 10, "profit")


def test_ban_o_mo_cua_phien_sau_tin_hieu():
    closes = [10, 10, 9.4, 9.0, 9.5, 10.2, 10.5]            # phiên 2 đóng cửa 9,4 <= 9,5: tín hiệu
    opens = [10, 10, 9.9, 9.2, 9.0, 9.5, 10.2]
    out = advance(position([LOSS5]), bars_of(closes, opens), CATALOG)
    assert out["new"] and out["pending"] is None
    s: Sale = out["sale"]
    assert (s.signal_date, s.sell_date, s.sell_price, s.side) == ("2026-01-07", "2026-01-08", 9.2, "loss")
    assert s.rule == "Lỗ quá 5%"


def test_tin_hieu_o_phien_cuoi_cho_phien_sau():
    out = advance(position([LOSS5]), bars_of([10, 10, 9.4]), CATALOG)
    assert out["sale"] is None and out["pending"]["signal_date"] == "2026-01-07"
    assert out["checked_through"] == "2026-01-06"           # phiên tín hiệu quét lại lần sau


def test_khong_quy_tac_nao_dat():
    out = advance(position([LOSS5, PROFIT10]), bars_of([10, 10.2, 10.4, 10.6]), CATALOG)
    assert out["sale"] is None and out["pending"] is None and out["checked_through"] == "2026-01-08"


def test_khong_nhin_truoc_va_quet_tiep_tu_checked_through():
    full = bars_of([10, 10, 9.4, 9.0, 9.5, 10.2])
    early = advance(position([LOSS5]), full[:2], CATALOG)    # mới tới phiên 1: chưa có gì
    assert early["sale"] is None
    p = position([LOSS5], checked_through=early["checked_through"])
    resumed = advance(p, full, CATALOG)
    assert resumed["sale"] == advance(position([LOSS5]), full, CATALOG)["sale"]   # quét lại từ đầu cho cùng kết quả
    # cắt bớt phần sau phiên tín hiệu không đổi tín hiệu
    assert advance(position([LOSS5]), full[:4], CATALOG)["sale"].signal_date == "2026-01-07"


def test_ngay_mua_chua_co_phien():
    out = advance(position([LOSS5], buy_date="2026-03-02"), bars_of([10, 9, 8]), CATALOG)
    assert out["sale"] is None and out["pending"] is None


def test_so_voi_giu_tiep():
    closes = [10, 10, 9.4, 9.0] + [9.0] * 4 + [11.0] * 80   # sau bán giá hồi mạnh
    bars = bars_of(closes, [10, 10, 9.9, 9.2] + [9.0] * 84)
    p = position([LOSS5])
    sale = advance(p, bars, CATALOG)["sale"]
    cmp = comparison(p, sale, bars, COST)
    assert cmp["rule_ret_pct"] == pytest.approx((9.2 / 10 - 1) * 100 - COST)
    assert cmp["marks"][0]["sessions"] == 5
    # tại mốc 60 phiên giá đóng cửa 11: giữ lãi 10% - chi phí; bán lỗ 8% - chi phí → bán kém hơn 18 điểm
    sixty = cmp["marks"][2]
    assert sixty["hold_ret_pct"] == pytest.approx(10 - COST)
    assert sixty["diff_pct"] == pytest.approx(-18.0)
    assert sixty["diff_value"] == round(100 * 10 * 1000 * -18.0 / 100)
    assert cmp["now"]["diff_pct"] == pytest.approx(-18.0)


def test_moc_chua_du_phien():
    bars = bars_of([10, 10, 9.4, 9.0, 9.1])
    p = position([LOSS5])
    cmp = comparison(p, advance(p, bars, CATALOG)["sale"], bars, COST)
    assert all(m["diff_pct"] is None for m in cmp["marks"]) and cmp["now"]["diff_pct"] is not None


def make_tester(bars: list[dict]) -> ForwardTester:
    return ForwardTester(lambda s, d: bars, CATALOG, COST)


def test_tong_hop_hieu_suat():
    bars = bars_of([10, 10, 9.4, 9.0, 9.5, 10.0], [10, 10, 9.9, 9.2, 9.0, 9.5])
    sold = position([LOSS5])
    open_ = Position(2, "ABC", 50, 9.6, "2026-01-05", "2026-01-05", rules=(PROFIT10,))
    rows = make_tester(bars).rows([sold, open_])
    by_id = {r["id"]: r for r in rows}
    assert by_id[1]["status"] == "sold" and by_id[2]["status"] == "holding"
    assert by_id[1]["cost_value"] == 100 * 10 * 1000
    assert by_id[2]["value"] == 50 * 10.0 * 1000 and by_id[2]["pl"] == round(50 * 0.4 * 1000)
    s = summary(rows)
    assert (s["count"], s["sold"], s["holding"]) == (2, 1, 1)
    assert s["cost"] == 1_000_000 + 480_000
    assert s["pl"] == s["value"] - s["cost"]
    assert s["rule_vs_hold"] == s["value"] - (s["value"] + (round(1_000_000 * ((10 / 10 - 1) * 100 - COST) / 100) - by_id[1]["pl"]))
    assert s["marks"][-1]["label"] == "Hiện tại" and s["marks"][-1]["n"] == 1


def test_tong_loi_nhuan_theo_the():
    """Mỗi thẻ có tổng riêng; cộng ba thẻ bằng tổng chung."""
    bars = bars_of([10, 10, 9.4, 9.0, 9.5, 10.0], [10, 10, 9.9, 9.2, 9.0, 9.5])
    t = make_tester(bars)
    by_rule = position([LOSS5])
    held = Position(2, "ABC", 50, 9.6, "2026-01-05", "2026-01-05", rules=(PROFIT10,))
    manual = Position(3, "ABC", 10, 10.0, "2026-01-05", "2026-01-05", rules=(PROFIT10,),
                      sale=t.manual_sale(Position(3, "ABC", 10, 10.0, "2026-01-05", "2026-01-05", rules=(PROFIT10,)), "loss",
                                         "2026-01-06", 9.8))
    rows = t.rows([by_rule, held, manual])
    by_id = {r["id"]: r for r in rows}
    s = summary(rows)
    g = s["groups"]
    assert {k: v["count"] for k, v in g.items()} == {"holding": 1, "rule": 1, "manual": 1}
    assert g["holding"]["pl"] == by_id[2]["pl"] and g["holding"]["cost"] == 480_000 and g["holding"]["vs_hold"] is None
    assert g["rule"]["pl"] == by_id[1]["pl"] and g["manual"]["pl"] == by_id[3]["pl"]
    assert g["manual"]["pl_pct"] == pytest.approx(by_id[3]["pl"] / by_id[3]["cost_value"] * 100, abs=0.01)
    assert sum(v["pl"] for v in g.values()) == s["pl"]
    assert g["rule"]["vs_hold"] + g["manual"]["vs_hold"] == s["rule_vs_hold"]


def test_ma_loi_du_lieu_van_hien():
    def boom(*a):
        raise RuntimeError("không có dữ liệu")
    rows = ForwardTester(boom, CATALOG, COST).rows([position([LOSS5])])
    assert rows[0]["status"] == "error" and "không có dữ liệu" in rows[0]["error"]
    assert summary(rows)["count"] == 1 and summary(rows)["cost"] == 0


def sma_bars(drop_vr: float) -> list[dict]:
    bars = bars_of([10.0] * 12 + [9.5, 9.4, 9.3], [10.0] * 12 + [10.0, 9.5, 9.4])
    bars[12]["vr"] = drop_vr          # phiên đầu tiên đóng cửa dưới đường SMA
    return bars


SMA9 = Rule(5, "ABC", "below_sma_n", -3, "loss", False, 1.5, 1, 9)


def test_dong_cua_duoi_sma_tu_chon_kem_khoi_luong():
    """Đóng cửa dưới SMA9 biên độ -3% và khối lượng từ 1,5 lần TB20 phiên: chỉ đạt khi phiên đầu tiên dưới đường đủ khối lượng."""
    out = advance(position([SMA9]), sma_bars(2.0), CATALOG)
    assert out["sale"].signal_date == "2026-01-21" and out["sale"].rule == "Đóng cửa dưới SMA9 3% · khối lượng từ 1,5 lần"
    assert advance(position([SMA9]), sma_bars(1.0), CATALOG)["sale"] is None      # khối lượng 1,0 lần: chưa đạt
    sma5 = Rule(6, "ABC", "below_sma_n", -3, "loss", False, 1.5, 1, 5)       # chu kỳ khác cho đường khác
    assert advance(position([sma5]), sma_bars(2.0), CATALOG)["sale"] is not None


# ------------------------------------------------------------------ store

def test_store_tach_nguoi_dung_va_gioi_han(db):
    a = ForwardTestStore(db, "a")
    p = a.add("HPG", 100, 25.5, "2026-01-05", "2026-01-06", [LOSS5, PROFIT10])
    assert [r.kind for r in p.rules] == ["loss_pct", "profit_pct"] and p.rules[0].symbol == "HPG"
    assert a.for_user("b").list() == []
    assert not a.for_user("b").delete(p.id)                  # người khác không xóa được
    a.for_user("b").save_progress(p.id, "2026-02-01", Sale("x", "y", 1.0, "r", "loss"))
    assert a.list()[0].sale is None and a.list()[0].checked_through is None   # cũng không ghi được
    a.save_progress(p.id, "2026-02-01", Sale("2026-02-01", "2026-02-02", 9.0, "Lỗ quá 5%", "loss"))
    got = a.list()[0]
    assert got.sale and got.sale.sell_price == 9.0 and got.checked_through == "2026-02-01"
    a.save_progress(p.id, "2026-03-01", Sale("2026-03-01", "2026-03-02", 8.0, "khác", "loss"))
    assert a.list()[0].sale.sell_price == 9.0                # lệnh bán đã ghi thì không đổi
    assert a.delete(p.id) and a.list() == []
    for i in range(3):
        a.add(f"M{i}", 1, 1.0, "2026-01-05", "2026-01-06", [LOSS5], limit=3)
    with pytest.raises(PositionsFull):
        a.add("MX", 1, 1.0, "2026-01-05", "2026-01-06", [LOSS5], limit=3)
    assert MAX_POSITIONS >= 10


def test_update_ghi_lenh_ban_va_dry_run(db):
    s = ForwardTestStore(db, "a")
    s.add("ABC", 100, 10.0, "2026-01-05", "2026-01-06", [LOSS5])
    bars = bars_of([10, 10, 9.4, 9.0, 9.5], [10, 10, 9.9, 9.2, 9.0])
    t = make_tester(bars)
    dry = t.update(s, dry_run=True)
    assert len(dry) == 1 and s.list()[0].sale is None
    done = t.update(s)
    assert done[0]["sell_price"] == 9.2 and s.list()[0].sale.sell_date == "2026-01-08"
    assert t.update(s) == []                                 # chạy lại không ghi thêm


# ------------------------------------------------------------------ bán thủ công

def test_ban_thu_cong_mac_dinh_phien_moi_nhat_va_so_voi_giu_tiep():
    bars = bars_of([10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5])
    t = make_tester(bars)
    p = position([LOSS5])
    sale = t.manual_sale(p, "profit")
    assert (sale.sell_date, sale.sell_price, sale.side, sale.manual) == (bars[-1]["t"], 13.5, "profit", True)
    early = t.manual_sale(p, "profit", "2026-01-10", 11.2)          # thứ Bảy: lấy phiên kế tiếp
    assert (early.sell_date, early.sell_price) == ("2026-01-12", 11.2)
    row = t.rows([Position(1, "ABC", 100, 10.0, "2026-01-05", "2026-01-05", sale=early, rules=(LOSS5,))])[0]
    assert row["status"] == "sold" and row["sale"]["manual"] and row["sale"]["rule"] == "Bán thủ công"
    assert row["comparison"]["now"]["diff_pct"] == pytest.approx((11.2 - 13.5) / 10 * 100)   # giữ tiếp có lợi hơn
    assert summary([row])["manual"] == 1


def test_ban_thu_cong_bi_tu_choi():
    t = make_tester(bars_of([10, 10, 9.4, 9.0, 9.5], [10, 10, 9.9, 9.2, 9.0]))
    with pytest.raises(SaleError, match="Quy tắc đã bán"):          # quy tắc chốt lỗ đã bán trước đó
        t.manual_sale(position([LOSS5]), "loss")
    with pytest.raises(SaleError, match="trước ngày mua"):
        t.manual_sale(position([PROFIT10]), "loss", "2026-01-01")
    with pytest.raises(SaleError, match="Chưa có dữ liệu"):
        t.manual_sale(position([PROFIT10]), "loss", "2026-03-01")
    with pytest.raises(SaleError, match="đã có lệnh bán"):
        t.manual_sale(position([PROFIT10], sale=Sale("a", "2026-01-06", 10.0, "r", "loss")), "loss")


def test_store_ban_thu_cong_va_huy(db):
    s = ForwardTestStore(db, "a")
    p = s.add("ABC", 100, 10.0, "2026-01-05", "2026-01-06", [PROFIT10])
    manual = Sale("2026-01-08", "2026-01-08", 10.5, "Bán thủ công", "profit", True)
    assert not s.for_user("b").sell_manually(p.id, manual)          # người khác không bán được
    assert s.sell_manually(p.id, manual) and s.list()[0].sale == manual
    assert not s.sell_manually(p.id, manual)                         # đã bán thì không ghi đè
    assert s.user_keys() == []                                       # script sau phiên bỏ qua vị thế đã bán
    assert not s.for_user("b").undo_manual_sale(p.id)
    assert s.undo_manual_sale(p.id) and s.list()[0].sale is None
    s.save_progress(p.id, "2026-01-08", Sale("2026-01-08", "2026-01-09", 11.0, "Lãi đạt 10%", "profit"))
    assert not s.undo_manual_sale(p.id)                              # lệnh bán do quy tắc không bỏ được


# ------------------------------------------------------------------ API

BODY = {"symbol": "demo", "quantity": 100, "buy_price": 60, "buy_date": "2023-03-01",
        "rules": [{"kind": "loss_pct", "value": 5}, {"kind": "profit_pct", "value": 10}]}


def test_api_them_xem_xoa_mien_phi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")                       # bản miễn phí dùng được, không cần gói
    r = c.post("/api/forward-test", json=BODY)
    assert r.status_code == 201, r.text
    body = c.get("/api/forward-test").json()
    row = body["rows"][0]
    assert row["symbol"] == "DEMO" and row["error"] is None and row["cost_value"] == 6_000_000
    assert row["status"] in ("holding", "pending", "sold") and body["summary"]["count"] == 1
    assert body["cost_pct"] == 0.3 and body["limit"] == MAX_POSITIONS
    assert all(k["kind"] not in ("stage_distribution", "rs_weak") for g in body["rule_catalog"] for k in g["kinds"])
    rec = c.post("/api/forward-test/refresh", json={"confirm": True}).json()
    assert isinstance(rec["recorded"], list)
    assert c.post("/api/forward-test/refresh", json={}).status_code == 422   # cần xác nhận
    assert c.delete(f"/api/forward-test/{row['id']}").status_code == 204
    assert c.delete(f"/api/forward-test/{row['id']}").status_code == 404
    assert c.get("/api/forward-test").json()["rows"] == []


def test_api_quy_tac_khong_co_chu_ky_gui_null(tmp_path, db_url):
    """Quy tắc không phải SMA tự chọn mà gửi `period: null` (giao diện cũ) vẫn lưu được, chu kỳ coi là 0."""
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    rule = {"kind": "below_ema_slow", "value": -5, "side": "profit", "period": None, "vol_min": 1.5, "min_sessions": 5}
    r = c.post("/api/forward-test", json={**BODY, "rules": [rule]})
    assert r.status_code == 201, r.text
    assert c.get("/api/forward-test").json()["rows"][0]["rules"][0]["period"] == 0


def test_api_ban_thu_cong(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    pid = c.post("/api/forward-test", json={**BODY, "rules": [{"kind": "loss_pct", "value": 99}]}).json()["id"]
    assert c.post(f"/api/forward-test/{pid}/sell", json={"side": "profit", "sell_date": "2999-01-01"}).status_code == 422
    assert c.post(f"/api/forward-test/{pid}/sell", json={"side": "khac"}).status_code == 422
    r = c.post(f"/api/forward-test/{pid}/sell", json={"side": "profit", "sell_date": "2023-06-01", "sell_price": 80})
    assert r.status_code == 200, r.text
    assert r.json()["sell_price"] == 80 and r.json()["sell_date"] >= "2023-06-01"
    row = c.get("/api/forward-test").json()["rows"][0]
    assert row["status"] == "sold" and row["sale"]["manual"] and row["sale"]["side"] == "profit"
    assert row["comparison"]["marks"][0]["diff_pct"] is not None
    assert c.post(f"/api/forward-test/{pid}/sell", json={"side": "loss"}).status_code == 409   # đã bán
    new_user(c, mailer, "minh@vidu.vn")                                                        # người khác
    assert c.post(f"/api/forward-test/{pid}/sell", json={"side": "loss"}).status_code == 404
    assert c.delete(f"/api/forward-test/{pid}/sell").status_code == 404


def test_api_kiem_tra_dau_vao(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.post("/api/forward-test", json={**BODY, "rules": []}).status_code == 422
    assert c.post("/api/forward-test", json={**BODY, "rules": [{"kind": "stage_markdown"}]}).status_code == 422
    assert c.post("/api/forward-test", json={**BODY, "rules": [{"kind": "loss_pct", "value": 0}]}).status_code == 422
    assert c.post("/api/forward-test", json={**BODY, "buy_date": "2999-01-01"}).status_code == 422
    assert c.post("/api/forward-test", json={**BODY, "buy_price": -1}).status_code == 422
    assert c.post("/api/forward-test", json={**BODY, "rule_set_id": 99999}).status_code == 404


def test_api_sma_tu_chon_va_khoi_luong(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    sma = {"kind": "below_sma_n", "period": 9, "value": -3, "vol_min": 1.5}
    assert c.post("/api/forward-test", json={**BODY, "rules": [sma]}).status_code == 201
    row = c.get("/api/forward-test").json()["rows"][0]
    got = row["rules"][0]
    assert got["label"].startswith("Đóng cửa dưới SMA9 3%") and "khối lượng từ 1,5 lần" in got["label"]
    assert (got["period"], got["vol_min"], got["min_sessions"], got["kind"]) == (9, 1.5, 1, "below_sma_n")
    kinds = [k["kind"] for g in c.get("/api/forward-test").json()["rule_catalog"] for k in g["kinds"]]
    assert "below_sma_n" in kinds and "below_sma_fast" in kinds
    for bad in ({**sma, "period": 1}, {**sma, "period": 999}, {"kind": "below_sma_n", "value": -3}, {**sma, "period": 0},
                {"kind": "loss_pct", "value": 5, "period": 9}):
        assert c.post("/api/forward-test", json={**BODY, "rules": [bad]}).status_code == 422
    two = [sma, {**sma, "period": 20}, sma]                                     # trùng hoàn toàn thì gộp, khác chu kỳ thì giữ
    assert c.post("/api/forward-test", json={**BODY, "rules": two}).status_code == 201
    assert len(c.get("/api/forward-test").json()["rows"][0]["rules"]) == 2


def test_api_chep_bo_quy_tac(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    sid = c.post("/api/rule-sets", json={"name": "Bộ A"}).json()["id"]
    assert c.post(f"/api/rule-sets/{sid}/rules", json={"kind": "loss_pct", "value": 7}).status_code in (200, 201)
    assert c.post(f"/api/rule-sets/{sid}/rules", json={"kind": "stage_markdown"}).status_code in (200, 201)
    assert c.get("/api/forward-test").json()["rule_sets"] == [{"id": sid, "name": "Bộ A", "usable": 1, "total": 2}]
    assert c.post("/api/forward-test", json={**BODY, "rules": [], "rule_set_id": sid}).status_code == 201
    assert [r["label"] for r in c.get("/api/forward-test").json()["rows"][0]["rules"]] == ["Lỗ quá 7%"]


def test_api_moi_nguoi_chi_thay_cua_minh(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    pid = c.post("/api/forward-test", json=BODY).json()["id"]
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/forward-test").json()["rows"] == []
    assert c.delete(f"/api/forward-test/{pid}").status_code == 404
    assert len(ForwardTestStore(c.app.state.billing.db, "lan@vidu.vn").list()) == 1


def test_api_gioi_han_va_dang_nhap(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.get("/api/forward-test").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    s = ForwardTestStore(c.app.state.billing.db, "lan@vidu.vn")
    for i in range(MAX_POSITIONS):
        s.add(f"M{i:03d}", 1, 1.0, "2026-01-05", "2026-01-06", [LOSS5])
    r = c.post("/api/forward-test", json=BODY)
    assert r.status_code == 409 and r.json()["code"] == "forward_full"


def test_khong_lo_sang_llm_va_canh_bao():
    import inspect

    import wyckoff.agent.payload as payload
    import wyckoff.alerts as alerts
    for mod in (payload, alerts):
        assert "forward_test" not in inspect.getsource(mod) and "ft_positions" not in inspect.getsource(mod)


def test_admin_cung_dung_duoc(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    assert c.post("/api/forward-test", json=BODY).status_code == 201
