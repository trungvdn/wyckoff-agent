"""Tab Danh mục của Đầu tư giả lập (#85): mức chốt trên thước, việc cần xem lại, độ nhạy, số khớp với tab Tài sản."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from tests.test_accounts import new_user
from tests.test_paper_api import client, demo_ref
from tests.test_paper_rules import hold
from wyckoff.db import Database
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.holdings import beta, level_of, portfolio, review, session_volumes
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore
from wyckoff.paper.live import LiveMark
from wyckoff.web.paper_routes import summary

CFG = PaperConfig()
DAY = date(2026, 11, 23)
OFF = {"ready": False, "near": False}


def at(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def rule(side: str, trigger: float | None, met: bool = False, near: bool = False, **kw) -> dict:
    return {"side": side, "trigger": trigger, "met": met, "near": near, "label": f"{side} {trigger}", **kw}


def row(sym: str, *, rules=(), exit_=None, price=20.0, qty=100, loss=None) -> dict:
    return {"symbol": sym, "rules": list(rules), "exit": exit_ or {"profit": OFF, "loss": OFF}, "price": price,
            "quantity": qty, "market_value": round(price * qty * 1000), "loss": loss, "unchecked": False}


def test_muc_chot_lay_quy_tac_dat_truoc_roi_gan_gia_nhat():
    far, close_, met = rule("loss", 18.0), rule("loss", 19.0), rule("loss", 17.0, met=True)
    cost = 2_000_000
    assert level_of([far, close_], "loss", 20.0, cost, 100, CFG)["trigger"] == 19.0
    assert level_of([far, close_, met], "loss", 20.0, cost, 100, CFG)["trigger"] == 17.0
    assert level_of([far], "profit", 20.0, cost, 100, CFG) is None
    assert level_of([rule("loss", None)], "loss", 20.0, cost, 100, CFG) is None      # quy tắc theo số phiên: không có mức giá


def test_lai_lo_o_muc_chot_da_tru_phi_thue():
    lv = level_of([rule("loss", 18.0)], "loss", 20.0, 2_000_000, 100, CFG)
    # 1.800.000 − phí 0,15% (2.700) − thuế 0,1% (1.800) − vốn 2.000.000
    assert lv["pnl_vnd"] == 1_800_000 - 2_700 - 1_800 - 2_000_000
    assert (lv["pct"], lv["gap_pct"]) == (-10.0, -10.0)


def test_can_xem_lai_dat_truoc_gan_dat_sau_chua_co_chot_lo_cuoi():
    on, near = {"ready": True, "near": False}, {"ready": False, "near": True}
    rows = [row("NEA", rules=[rule("profit", 21.0, near=True), rule("loss", 10.0)], exit_={"profit": near, "loss": OFF}),
            row("MET", rules=[rule("loss", 20.5, met=True)], exit_={"profit": OFF, "loss": on}),
            row("TPX", rules=[rule("profit", 19.0, met=True)], exit_={"profit": on, "loss": OFF}), row("BAR")]
    got = [(x["kind"], x["symbols"]) for x in review(rows)]
    assert got == [("loss_met", ["MET"]), ("profit_met", ["TPX"]), ("profit_near", ["NEA"]), ("no_loss", ["TPX", "BAR"])]


def test_chua_cham_duoc_quy_tac_thi_bao_ro():
    r = {**row("ERR", rules=[rule("loss", None)]), "unchecked": True}
    assert [(x["kind"], x["symbols"]) for x in review([r])] == [("unchecked", ["ERR"])]


def test_do_nhay_voi_chi_so():
    days = [date(2026, 1, 1) + timedelta(days=i) for i in range(100)]
    idx, own = [(days[0], 1000.0)], [(days[0], 10.0)]
    for i, d in enumerate(days[1:]):
        r = 0.01 if i % 3 else -0.015
        idx.append((d, idx[-1][1] * (1 + r)))
        own.append((d, own[-1][1] * (1 + 2 * r)))
    assert beta(own, idx) == 2.0
    assert beta(own[:40], idx) is None and beta(own, []) is None


def test_danh_muc_khop_tong_quan(db):
    store = PaperStore(db, "lan", CFG, load_holidays())
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", [MinuteBar(at(DAY, 9, 15), 27.0, 27.0, 27.0, 27.0, 50_000)], now=at(DAY, 15, 30))
    now = at(DAY, 16, 0)
    st = store.state(now)
    closes = {"HPG": [(date(2026, 11, 20), 26.5), (DAY, 28.0)]}
    s = summary(st.balance, st.account.capital, lambda sym: closes[sym][-1][1])
    d = portfolio(summary=s, balance=st.balance, fills=st.fills, states={}, closes=lambda x: closes[x], index=[], cfg=CFG)
    p = d["positions"][0]
    assert (p["quantity"], p["available"], p["pending"], p["sessions"]) == (1_000, 0, 1_000, 1)
    assert p["arrives_at"].startswith("2026-11-26T13:00")       # T+2, 24/11 nghỉ
    assert p["marks"] == [{"date": "2026-11-23", "symbol": "HPG", "side": "buy", "quantity": 1_000, "price": 27.0}]
    assert d["stock_value"] == p["market_value"] == 28_000_000 and p["beta"] is None
    assert sum(x["value"] for x in d["by_symbol"]) == d["total"]
    assert d["review"][0]["kind"] == "no_loss" and d["nav"] == []
    assert d["pnl_vnd"] == d["total"] - d["capital"] and round(d["stock_pct"] + d["cash_pct"], 2) == 100.0


def test_bieu_do_them_gia_dang_dung_cua_phien_chua_co_nen(db):
    store = PaperStore(db, "lan", CFG, load_holidays())
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", [MinuteBar(at(DAY, 9, 15), 27.0, 27.0, 27.0, 27.0, 50_000)], now=at(DAY, 15, 30))
    st = store.state(at(DAY, 16, 0))
    today = DAY + timedelta(days=2)
    s = summary(st.balance, st.account.capital, lambda _: 27.0,
                marks=lambda sym, close: LiveMark(28.5, 27.0, None, today.isoformat(), "live"))
    p = portfolio(summary=s, balance=st.balance, fills=st.fills, states={}, closes=lambda _: [(DAY, 27.0)], index=[], cfg=CFG,
                  exchange_of=lambda _: "HOSE",
                  volumes=lambda _: session_volumes([{"t": DAY.isoformat(), "o": 27.5, "c": 27.0, "v": 50_000}]))["positions"][0]
    assert p["chart"] == [{"date": DAY.isoformat(), "close": 27.0, "volume": 50_000, "up": False},
                          {"date": today.isoformat(), "close": 28.5, "volume": None, "up": None}]
    assert p["exchange"] == "HOSE" and p["sessions"] == 2


def test_tai_khoan_da_dong_dung_o_ngay_dong(db):
    store = PaperStore(db, "lan", CFG, load_holidays())
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", [MinuteBar(at(DAY, 9, 15), 27.0, 27.0, 27.0, 27.0, 50_000)], now=at(DAY, 15, 30))
    st = store.state(at(DAY, 16, 0))
    rows = [(DAY + timedelta(days=i), 27.0) for i in range(10)]
    s = summary(st.balance, st.account.capital, lambda _: 27.0)
    p = portfolio(summary=s, balance=st.balance, fills=st.fills, states={}, closes=lambda _: rows, index=[], cfg=CFG,
                  until=DAY + timedelta(days=2))["positions"][0]
    assert p["sessions"] == 3 and p["chart"][-1]["date"] == "2026-11-25"


def test_ma_mat_du_lieu_van_hien(db):
    store = PaperStore(db, "lan", CFG, load_holidays())
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", [MinuteBar(at(DAY, 9, 15), 27.0, 27.0, 27.0, 27.0, 50_000)], now=at(DAY, 15, 30))
    st = store.state(at(DAY, 16, 0))

    def broken(_: str):
        raise OSError("mất file")
    s = summary(st.balance, st.account.capital, lambda _: None)
    p = portfolio(summary=s, balance=st.balance, fills=st.fills, states={}, closes=broken, index=[], cfg=CFG)["positions"][0]
    assert p["chart"] == [] and p["sessions"] is None and p["price"] is None and p["loss"] is None and p["market_value"] == p["cost_vnd"]


def test_api_can_dang_nhap_va_chi_thay_cua_minh(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    ref = demo_ref(c)
    c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})
    empty = c.get("/api/paper/portfolio").json()
    assert empty["positions"] == [] and empty["review"] == [] and empty["locked"] > 0 and empty["closed"] is False
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/paper/portfolio").json()["locked"] == 0
    c.cookies.clear()
    assert c.get("/api/paper/portfolio").status_code == 401


def test_tai_khoan_giai_khong_ton_tai(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert c.get("/api/paper/portfolio?account=khong-co").status_code == c.get("/api/paper/assets?account=khong-co").status_code >= 400


def test_api_vi_the_va_quy_tac_khop_cac_tab_khac(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    hold(PaperStore(Database(db_url), "lan@vidu.vn", CFG, load_holidays()))
    empty_rules = c.get("/api/paper/portfolio").json()
    assert [x["kind"] for x in empty_rules["review"]] == ["no_loss"]
    # Giá DEMO so với giá vốn 60: đặt một mức chốt lỗ sâu để chưa đạt
    assert c.post("/api/paper/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 90, "side": "loss"}).status_code == 201
    d, over, assets = (c.get(p).json() for p in ("/api/paper/portfolio", "/api/paper", "/api/paper/assets?period=all"))
    p, q = d["positions"][0], over["positions"][0]
    for k in ("symbol", "quantity", "available", "price", "market_value", "unrealized_vnd", "unrealized_pct", "exit", "rule_count"):
        assert p[k] == q[k], k
    assert d["by_symbol"] == assets["allocation"]["by_symbol"] and d["total"] == over["total"] == assets["kpi"]["nav"]
    assert p["loss"]["trigger"] < p["price"] and p["rules"][0]["gap_pct"] < 0 and p["rules_as_of"]
    assert d["review"] == [] and 0 < len(p["chart"]) <= 90
    whole = [x["nav"] for x in assets["series"]]
    assert 0 < len(d["nav"]) <= 30 and d["nav"][-1]["nav"] == d["total"]
    assert [x["nav"] for x in d["nav"]] == whole[-len(d["nav"]):]
