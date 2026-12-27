"""Cân tỷ trọng và Thử kịch bản ở tab Danh mục (#85): lệnh lô 100, phí thuế, T+2, lệnh chờ, nấc VN-Index, quyền riêng tư."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from types import SimpleNamespace

from tests.test_accounts import new_user
from tests.test_paper_api import client
from tests.test_paper_rules import hold
from wyckoff.db import Database
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.rebalance import plan
from wyckoff.paper.scenario import SHOCKS, correlation, scenario
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore

CFG = PaperConfig()


def pos(sym: str, qty: int, price: float | None, available: int | None = None) -> dict:
    return {"symbol": sym, "quantity": qty, "available": qty if available is None else available, "price": price,
            "market_value": round((price or 10) * qty * 1000)}


def book(positions: list[dict], cash: int, debt: int = 0) -> dict:
    return {"positions": positions, "available_cash": cash, "debt": debt,
            "total": cash + sum(p["market_value"] for p in positions) - debt}


def order(sym: str, side: str, qty: int, filled: int = 0, price: float | None = 20.0):
    return SimpleNamespace(symbol=sym, side=side, quantity=qty, filled=filled, remaining=qty - filled, price=price, limit=price,
                           ref_price=20.0)


def rows(p: dict) -> dict:
    return {r["symbol"]: r for r in p["rows"]}


def test_lenh_lam_tron_lo_100_va_tinh_phi_thue():
    b = book([pos("AAA", 2_000, 20.0), pos("BBB", 1_000, 10.0)], 50_000_000)      # tổng 100 triệu: 40%, 10%, tiền 50%
    p = plan(b, {"AAA": 25.0, "BBB": 15.5}, [], CFG)
    a, c = rows(p)["AAA"], rows(p)["BBB"]
    assert (a["side"], a["quantity"], a["value"], a["cost"]) == ("sell", 700, 14_000_000, 21_000 + 14_000)
    assert (c["side"], c["quantity"], c["value"], c["cost"]) == ("buy", 500, 5_000_000, 7_500)
    assert p["cash_after"] == 50_000_000 + 14_000_000 - 35_000 - 5_000_000 - 7_500
    assert (p["orders"], p["ok"], p["wait_sell"]) == (2, True, False)
    # các dòng của khung Kiểm tra phương án cộng lại đúng bằng tiền còn lại
    assert p["cash_now"] + p["waiting_sell_vnd"] + p["sell_vnd"] - p["buy_vnd"] - p["cost_vnd"] - p["repay_vnd"] == p["cash_after"]
    assert p["over"] is False and plan(b, {"AAA": 90.0, "BBB": 15.5}, [], CFG)["over"] is True
    assert a["after_pct"] == round(26_000_000 / (100_000_000 - 42_500) * 100, 2)


def test_khong_dat_muc_tieu_hoac_chua_du_mot_lo_thi_khong_co_lenh():
    b = book([pos("AAA", 2_000, 20.0), pos("BBB", 1_000, 10.0)], 50_000_000)
    p = plan(b, {"AAA": 41.0}, [], CFG)
    assert [rows(p)[s]["status"] for s in ("AAA", "BBB")] == ["small", "none"]
    assert p["orders"] == 0 and p["cash_after"] == 50_000_000


def test_co_phieu_chua_ve_thi_khong_ban_hoac_ban_mot_phan():
    b = book([pos("AAA", 1_000, 20.0, available=0), pos("BBB", 1_000, 20.0, available=250)], 60_000_000)
    p = plan(b, {"AAA": 0.0, "BBB": 0.0}, [], CFG)
    assert rows(p)["AAA"]["status"] == "not_arrived"
    assert (rows(p)["BBB"]["quantity"], rows(p)["BBB"]["limited"]) == (200, True)


def test_lenh_dang_cho_khong_dat_trung():
    b = book([pos("AAA", 1_000, 20.0)], 80_000_000)
    p = plan(b, {"AAA": 40.0}, [order("AAA", "buy", 1_200, filled=200)], CFG)
    assert (rows(p)["AAA"]["waiting"], rows(p)["AAA"]["status"]) == (1_000, "small")


def test_vuot_tien_va_can_ban_truoc():
    b = book([pos("AAA", 2_000, 20.0), pos("BBB", 1_000, 10.0)], 0)
    assert plan(b, {"BBB": 60.0}, [], CFG)["ok"] is False
    p = plan(b, {"AAA": 40.0, "BBB": 50.0}, [], CFG)
    assert p["ok"] and p["wait_sell"] and p["cash_after"] >= 0


def test_tien_ban_tra_no_margin_truoc():
    b = book([pos("AAA", 2_000, 20.0), pos("BBB", 1_000, 10.0)], 0, debt=30_000_000)
    p = plan(b, {"AAA": 0.0, "BBB": 60.0}, [], CFG)
    assert p["repay_vnd"] == 30_000_000 and p["ok"] is False                  # bán 40 triệu, trả nợ còn 9,9 triệu, mua 20 triệu
    p = plan(b, {"AAA": 0.0}, [], CFG)
    assert p["cash_after"] == 40_000_000 - 100_000 - 30_000_000
    assert abs(sum(r["after_pct"] for r in p["rows"]) + p["cash_after_pct"] - 100) < 0.05


def test_tien_cua_lenh_ban_dang_cho_duoc_tinh():
    b = book([pos("AAA", 2_000, 20.0, available=0), pos("BBB", 1_000, 10.0)], 0)
    for price in (20.0, None):      # lệnh LO và ATC
        p = plan(b, {"BBB": 60.0}, [order("AAA", "sell", 2_000, price=price)], CFG)
        assert p["ok"] and p["wait_sell"] and p["cash_after"] == 40_000_000 - 100_000 - 20_000_000 - 30_000
        assert abs(sum(r["after_pct"] for r in p["rows"]) + p["cash_after_pct"] - 100) < 0.05


def test_ty_trong_tinh_tren_tai_san_truoc_no_va_thieu_gia():
    b = book([pos("AAA", 2_000, 20.0), pos("BBB", 100, None)], 10_000_000, debt=5_000_000)
    p = plan(b, {"BBB": 5.0}, [], CFG)
    assert rows(p)["AAA"]["current_pct"] == round(40 / 51 * 100, 2)
    assert rows(p)["BBB"]["status"] == "no_price"


def test_gia_dua_ve_buoc_gia():
    b = book([pos("AAA", 1_000, 60.03)], 100_000_000)
    assert rows(plan(b, {"AAA": 50.0}, [], CFG, lambda _: "HOSE"))["AAA"]["price"] == 60.1
    assert rows(plan(b, {"AAA": 10.0}, [], CFG, lambda _: "HOSE"))["AAA"]["price"] == 60.0


DAYS = [date(2026, 1, 1) + timedelta(days=i) for i in range(130)]


def path(k: float) -> list[tuple[date, float]]:
    out = [(DAYS[0], 100.0)]
    for i, d in enumerate(DAYS[1:]):
        out.append((d, out[-1][1] * (1 + k * (0.01 if i % 3 else -0.015))))
    return out


def test_kich_ban_theo_do_nhay_va_khong_lo_qua_gia_tri():
    b = book([pos("AAA", 1_000, 20.0), pos("BBB", 1_000, 10.0), pos("NEW", 100, 10.0)], 10_000_000)
    data = {"AAA": path(2), "BBB": path(-1), "NEW": path(1)[:5]}
    s = scenario(b, data.__getitem__, path(1))
    step = {x["shock"]: x for x in s["steps"]}
    assert len(s["steps"]) == len(SHOCKS) and step[0]["total"] == 0
    assert step[-10]["values"] == [-4_000_000, 1_000_000] and step[-10]["total"] == -3_000_000
    assert step[-10]["nav"] == b["total"] - 3_000_000
    assert s["missing"] == ["NEW"] and [x["symbol"] for x in s["symbols"]] == ["AAA", "BBB"]
    assert s["correlation"]["top"] == {"a": "AAA", "b": "BBB", "value": -1.0}
    steep = scenario(book([pos("AAA", 1_000, 20.0)], 0), lambda _: path(6), path(1))
    assert steep["steps"][0]["values"] == [-20_000_000]                 # độ nhạy 6 × 20% = 120%: chặn ở 100%


def test_kich_ban_khong_dung_du_lieu_sau_ngay_dong_va_ma_loi():
    b = book([pos("AAA", 1_000, 20.0), pos("ERR", 100, 10.0)], 0)

    def closes(sym: str):
        if sym == "ERR":
            raise FileNotFoundError(sym)
        return path(1)

    s = scenario(b, closes, path(1), until=DAYS[100])
    assert s["missing"] == ["ERR"] and s["correlation"]["matrix"][0][1] is None
    assert s["steps"][20]["index_level"] == round(path(1)[100][1], 2)
    assert correlation(path(1), path(1)[:10]) is None


def mine(db_url: str) -> PaperStore:
    return PaperStore(Database(db_url), "lan@vidu.vn", CFG, load_holidays())


def test_api_luu_ty_trong_va_chi_thay_cua_minh(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    hold(mine(db_url), qty=1000)
    before = c.get("/api/paper").json()
    p = c.post("/api/paper/rebalance", json={"targets": {"DEMO": 0, "HPG": 30}}).json()
    assert [r["symbol"] for r in p["rows"]] == ["DEMO"] and p["saved"] == {}             # xem thử: không lưu, bỏ mã không giữ
    assert c.put("/api/paper/rebalance", json={"targets": {"DEMO": 12.5, "HPG": 30}}).json()["saved"] == {"DEMO": 12.5}
    assert c.get("/api/paper/rebalance").json()["rows"][0]["target_pct"] == 12.5
    assert c.get("/api/paper").json()["orders"] == before["orders"]                      # không route nào đặt lệnh
    for bad in (-1, 101, "x"):
        assert c.put("/api/paper/rebalance", json={"targets": {"DEMO": bad}}).status_code == 422
    r = c.put("/api/paper/rebalance", content='{"targets": {"DEMO": NaN}}', headers={"Content-Type": "application/json"})
    assert r.status_code == 422 and c.get("/api/paper/rebalance").json()["saved"] == {"DEMO": 12.5}
    assert c.get("/api/paper/scenario").json()["held"] == 1

    new_user(c, mailer, "minh@vidu.vn")
    r = c.get("/api/paper/rebalance").json()
    assert (r["rows"], r["saved"]) == ([], {})
    c.cookies.clear()
    for call in (c.get("/api/paper/rebalance"), c.get("/api/paper/scenario"), c.post("/api/paper/rebalance", json={"targets": {}}),
                 c.put("/api/paper/rebalance", json={"targets": {}})):
        assert call.status_code == 401


def test_ban_het_roi_mua_lai_thi_bo_ty_trong_cu(db):
    store = PaperStore(db, "lan", CFG, load_holidays())
    store.set_targets({"HPG": 0.0}, datetime(2026, 11, 23, 10, 0, tzinfo=TZ))
    now = datetime(2026, 12, 23, 10, 0, tzinfo=TZ)
    assert store.targets(now, {"HPG": "2026-11-20"}) == {"HPG": 0.0}
    assert store.targets(now, {"HPG": "2026-12-01"}) == {} == store.targets(now, {})


def test_choi_thu_chuyen_va_xoa_ty_trong(db):
    now, held = datetime(2026, 11, 23, 10, 0, tzinfo=TZ), {"HPG": "2026-11-20"}
    trial, lan, minh = (PaperStore(db, u, CFG, load_holidays()) for u in ("trial:x", "lan", "minh"))
    trial.set_targets({"HPG": 15.0}, now)
    assert lan.claim("trial:x", now) and lan.targets(now, held) == {"HPG": 15.0}
    assert minh.targets(now, held) == {}
    lan.purge()
    assert lan.targets(now, held) == {}


def test_dat_lai_von_thi_ty_trong_bat_dau_trong(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    hold(mine(db_url), qty=1000)
    c.put("/api/paper/rebalance", json={"targets": {"DEMO": 10}})
    assert c.post("/api/paper/reset", json={"confirm": True}).status_code == 200
    hold(mine(db_url), qty=1000)
    assert c.get("/api/paper/rebalance").json()["saved"] == {}
    assert c.get("/api/paper/rebalance?account=khong-co").status_code in (404, 409)
