"""Giả lập mua bán (#60): chỉ bán thủ công; quy tắc đạt thì hiện nhãn Chốt lãi / Chốt lỗ và ghi tín hiệu (lần đầu đạt theo
đóng cửa, bán theo quy tắc giả định ở mở cửa phiên sau) để so; so với giữ tiếp; tách người dùng."""
from __future__ import annotations

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from tests.test_auth import agree, login
from wyckoff.backtest.exits import make_catalog
from wyckoff.forward_test import (MAX_POSITIONS, MIGRATIONS, ForwardTester, ForwardTestStore, Position, PositionsFull, Sale,
                                  SaleError, Signal, comparison, rule_exit, scan, summary)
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
CLOSES = [10, 10, 9.4, 9.0, 9.5, 10.2, 10.5]            # phiên 2 đóng cửa 9,4 <= 9,5: tín hiệu chốt lỗ
OPENS = [10, 10, 9.9, 9.2, 9.0, 9.5, 10.2]


def make_tester(bars: list[dict]) -> ForwardTester:
    return ForwardTester(lambda s, d: bars, CATALOG, COST)


def test_tin_hieu_lan_dau_dat_va_ban_theo_quy_tac_gia_dinh():
    bars = bars_of(CLOSES, OPENS)
    p = position([LOSS5])
    sig, _ = scan(p, bars, CATALOG)
    assert sig == Signal("2026-01-07", "Lỗ quá 5%", "loss")
    ex = rule_exit(p, sig, bars, COST)
    assert (ex["sell_date"], ex["sell_price"]) == ("2026-01-08", 9.2)
    assert ex["ret_pct"] == pytest.approx((9.2 / 10 - 1) * 100 - COST)


def test_he_thong_khong_tu_ban_chi_hien_nhan():
    """Quy tắc đạt thì vị thế vẫn đang giữ, mang nhãn Chốt lỗ; giá hồi về thì nhãn tắt nhưng tín hiệu vẫn giữ."""
    t = make_tester(bars_of(CLOSES[:4], OPENS[:4]))
    row = t.rows([position([LOSS5, PROFIT10])])[0]
    assert row["status"] == "holding" and row["sale"] is None
    assert row["exit"]["loss"]["ready"] and not row["exit"]["profit"]["ready"]
    assert row["signal"]["date"] == "2026-01-07" and row["signal"]["sell_price"] == 9.2
    later = make_tester(bars_of(CLOSES, OPENS)).rows([position([LOSS5, PROFIT10])])[0]
    assert later["status"] == "holding" and not later["exit"]["loss"]["ready"]
    assert later["signal"]["date"] == "2026-01-07"
    s = summary([row])
    assert (s["holding"], s["sold"], s["loss_ready"], s["profit_ready"]) == (1, 0, 1, 0)


def test_tin_hieu_o_phien_cuoi_chua_co_gia_ban_theo_quy_tac():
    row = make_tester(bars_of([10, 10, 9.4])).rows([position([LOSS5])])[0]
    assert row["signal"]["date"] == "2026-01-07" and row["signal"]["sell_price"] is None and row["signal"]["ret_pct"] is None


def test_khong_quy_tac_nao_dat():
    sig, checked = scan(position([LOSS5, PROFIT10]), bars_of([10, 10.2, 10.4, 10.6]), CATALOG)
    assert sig is None and checked == "2026-01-08"


def test_khong_nhin_truoc_va_quet_tiep_tu_checked_through():
    full = bars_of([10, 10, 9.4, 9.0, 9.5, 10.2])
    sig, checked = scan(position([LOSS5]), full[:2], CATALOG)    # mới tới phiên 1: chưa có gì
    assert sig is None
    resumed, _ = scan(position([LOSS5], checked_through=checked), full, CATALOG)
    assert resumed == scan(position([LOSS5]), full, CATALOG)[0]   # quét tiếp cho cùng kết quả quét từ đầu
    assert scan(position([LOSS5]), full[:4], CATALOG)[0].date == "2026-01-07"   # cắt phần sau không đổi tín hiệu
    stored = Signal("2026-01-05", "đã lưu", "profit")
    assert scan(position([LOSS5], signal=stored), full, CATALOG)[0] == stored   # tín hiệu đã lưu thì không quét lại


def test_ngay_mua_chua_co_phien():
    row = make_tester(bars_of([10, 9, 8])).rows([position([LOSS5], buy_date="2026-03-02")])[0]
    assert row["status"] == "waiting" and row["signal"] is None


def test_so_voi_giu_tiep_va_voi_ban_theo_quy_tac():
    closes = [10, 10, 9.4, 9.0] + [9.0] * 4 + [11.0] * 80   # quy tắc đạt phiên 2, bán thủ công phiên 4, sau đó giá hồi mạnh
    bars = bars_of(closes, [10, 10, 9.9, 9.2] + [9.0] * 84)
    p = position([LOSS5])
    sale = Sale(bars[4]["t"], bars[4]["t"], 9.0, "Bán thủ công", "loss", True)
    by_rule = rule_exit(p, scan(p, bars, CATALOG)[0], bars, COST)
    cmp = comparison(p, sale, bars, COST, by_rule)
    assert cmp["rule_ret_pct"] == pytest.approx((9.0 / 10 - 1) * 100 - COST)
    sixty = cmp["marks"][2]                                   # mốc 60 phiên đóng cửa 11: giữ lãi 10%, bán lỗ 10% → kém 20 điểm
    assert sixty["hold_ret_pct"] == pytest.approx(10 - COST) and sixty["diff_pct"] == pytest.approx(-20.0)
    assert sixty["diff_value"] == round(100 * 10 * 1000 * -20.0 / 100)
    assert cmp["vs_rule"]["sell_price"] == 9.2 and cmp["vs_rule"]["diff_pct"] == pytest.approx(-2.0)   # bán thủ công 9,0 kém 9,2
    assert comparison(p, sale, bars, COST)["vs_rule"] is None


def test_moc_chua_du_phien():
    bars = bars_of([10, 10, 9.4, 9.0, 9.1])
    cmp = comparison(position([LOSS5]), Sale(bars[3]["t"], bars[3]["t"], 9.0, "Bán thủ công", "loss", True), bars, COST)
    assert all(m["diff_pct"] is None for m in cmp["marks"]) and cmp["now"]["diff_pct"] is not None


def test_tong_hop_hieu_suat_va_theo_the():
    """Hai thẻ Đang giữ và Đã chốt; cộng hai thẻ bằng tổng chung; so lệnh chốt với bán theo quy tắc."""
    bars = bars_of(CLOSES[:6], OPENS[:6])
    t = make_tester(bars)
    held = Position(2, "ABC", 50, 9.6, "2026-01-05", "2026-01-05", rules=(PROFIT10,))
    sold = Position(1, "ABC", 100, 10.0, "2026-01-05", "2026-01-05", rules=(LOSS5,),
                    sale=t.manual_sale(position([LOSS5]), "loss", "2026-01-09", 9.5))
    rows = t.rows([sold, held])
    by_id = {r["id"]: r for r in rows}
    assert by_id[1]["status"] == "sold" and by_id[2]["status"] == "holding"
    assert by_id[2]["value"] == 510_000 and by_id[2]["pl"] == round(50 * 0.6 * 1000)
    s = summary(rows)
    assert (s["count"], s["sold"], s["holding"]) == (2, 1, 1)
    assert s["cost"] == 1_000_000 + 480_000 and s["pl"] == s["value"] - s["cost"]
    g = s["groups"]
    assert set(g) == {"holding", "sold"} and g["holding"]["count"] == 1 and g["sold"]["count"] == 1
    assert g["holding"]["vs_hold"] is None and sum(v["pl"] for v in g.values()) == s["pl"]
    assert g["sold"]["vs_hold"] == s["sold_vs_hold"]
    assert s["vs_rule"]["n"] == 1 and s["vs_rule"]["better"] == 1          # bán 9,5 hơn bán theo quy tắc 9,2
    assert s["marks"][-1]["label"] == "Hiện tại" and s["marks"][-1]["n"] == 1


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
    sig = scan(position([SMA9]), sma_bars(2.0), CATALOG)[0]
    assert sig.date == "2026-01-21" and sig.rule == "Đóng cửa dưới SMA9 3% · khối lượng từ 1,5 lần"
    assert scan(position([SMA9]), sma_bars(1.0), CATALOG)[0] is None      # khối lượng 1,0 lần: chưa đạt
    sma5 = Rule(6, "ABC", "below_sma_n", -3, "loss", False, 1.5, 1, 5)       # chu kỳ khác cho đường khác
    assert scan(position([sma5]), sma_bars(2.0), CATALOG)[0] is not None


# ------------------------------------------------------------------ store

def test_store_tach_nguoi_dung_va_gioi_han(db):
    a = ForwardTestStore(db, "a")
    p = a.add("HPG", 100, 25.5, "2026-01-05", "2026-01-06", [LOSS5, PROFIT10])
    assert [r.kind for r in p.rules] == ["loss_pct", "profit_pct"] and p.rules[0].symbol == "HPG"
    assert a.for_user("b").list() == []
    assert not a.for_user("b").delete(p.id)                  # người khác không xóa được
    a.for_user("b").save_scan(p.id, "2026-02-01", Signal("2026-02-01", "r", "loss"))
    assert a.list()[0].signal is None and a.list()[0].checked_through is None   # cũng không ghi được
    a.save_scan(p.id, "2026-01-31", None)
    assert a.list()[0].checked_through == "2026-01-31" and a.list()[0].signal is None
    a.save_scan(p.id, "2026-02-01", Signal("2026-02-02", "Lỗ quá 5%", "loss"))
    assert a.list()[0].signal == Signal("2026-02-02", "Lỗ quá 5%", "loss")
    a.save_scan(p.id, "2026-03-01", Signal("2026-03-02", "khác", "loss"))
    assert a.list()[0].signal.date == "2026-02-02"           # tín hiệu đã lưu thì không đổi
    assert a.delete(p.id) and a.list() == []
    for i in range(3):
        a.add(f"M{i}", 1, 1.0, "2026-01-05", "2026-01-06", [LOSS5], limit=3)
    with pytest.raises(PositionsFull):
        a.add("MX", 1, 1.0, "2026-01-05", "2026-01-06", [LOSS5], limit=3)
    assert MAX_POSITIONS >= 10


def test_rows_luu_dem_tin_hieu(db):
    s = ForwardTestStore(db, "a")
    s.add("ABC", 100, 10.0, "2026-01-05", "2026-01-06", [LOSS5])
    t = make_tester(bars_of(CLOSES, OPENS))
    assert t.rows(s.list())[0]["signal"]["date"] == "2026-01-07" and s.list()[0].signal is None   # không có store: không ghi
    t.rows(s.list(), s)
    assert s.list()[0].signal == Signal("2026-01-07", "Lỗ quá 5%", "loss")


def test_migration_mo_lai_lenh_ban_tu_dong(db):
    """Lệnh bán do hệ thống tự ghi trước đây thành tín hiệu, vị thế mở lại; lệnh bán thủ công giữ nguyên."""
    db.migrate("forward_test", MIGRATIONS[:3])
    db._migrated.discard("forward_test")                    # cho chạy tiếp bước 4 như khi nâng cấp
    with db.connect(write=True) as c:
        c.execute("INSERT INTO ft_positions (id, user_key, symbol, quantity, buy_price, buy_date, created, signal_date, sell_date, "
                  "sell_price, sell_rule, sell_side, sell_manual) VALUES (1, 'a', 'ABC', 100, 10, '2026-01-05', '2026-01-05', "
                  "'2026-01-07', '2026-01-08', 9.2, 'Lỗ quá 5%', 'loss', 0), (2, 'a', 'ABC', 100, 10, '2026-01-05', '2026-01-05', "
                  "'2026-01-09', '2026-01-09', 9.5, 'Bán thủ công', 'loss', 1)")
    got = {p.id: p for p in ForwardTestStore(db, "a").list()}
    assert got[1].sale is None and got[1].signal == Signal("2026-01-07", "Lỗ quá 5%", "loss")
    assert got[2].sale is not None and got[2].sale.manual and got[2].signal is None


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
    assert row["comparison"]["vs_rule"] is None                      # quy tắc chưa đạt trước ngày bán
    assert summary([row])["sold"] == 1


def test_ban_thu_cong_khi_quy_tac_da_dat_hoac_bi_tu_choi():
    t = make_tester(bars_of(CLOSES[:5], OPENS[:5]))
    assert t.manual_sale(position([LOSS5]), "loss").manual          # quy tắc đã đạt: vẫn bán thủ công được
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
    assert s.user_keys() == []                                       # script bỏ qua vị thế đã bán
    assert not s.for_user("b").undo_manual_sale(p.id)
    assert s.undo_manual_sale(p.id) and s.list()[0].sale is None
    assert not s.undo_manual_sale(p.id)                              # không còn lệnh để bỏ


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
    assert row["status"] == "holding" and row["sale"] is None and body["summary"]["count"] == 1   # không tự bán
    assert set(row["exit"]) == {"profit", "loss"} and "signal" in row
    assert body["cost_pct"] == 0.3 and body["limit"] == MAX_POSITIONS
    assert all(k["kind"] not in ("stage_distribution", "rs_weak") for g in body["rule_catalog"] for k in g["kinds"])
    assert c.post("/api/forward-test/refresh", json={"confirm": True}).status_code in (404, 405, 422)   # không còn ghi lệnh tự động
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
    new_user(c, mailer, "lan@vidu.vn", plan="month")   # có Danh mục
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
