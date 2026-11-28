"""Tab Tài sản của Đầu tư giả lập (#85): NAV dựng lại theo phiên, kỳ lọc, MDD, cơ cấu, nguồn gốc lãi lỗ cộng khớp."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from tests.test_paper_api import client
from wyckoff.paper.assets import analytics, max_drawdown_pct, nav_series, period_start, window, Point
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore
from wyckoff.web.paper_routes import summary

CFG = PaperConfig()
DAY = date(2026, 11, 23)           # thứ Hai; 24/11 nghỉ nên T+2 là 26/11
SELL_DAY = date(2026, 11, 27)
CAP = 100_000_000


def at(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def bar(d: date, px: float, start=(9, 15)) -> list[MinuteBar]:
    return [MinuteBar(at(d, *start), px, px, px, px, 50_000)]


CLOSES = {"HPG": [(date(2026, 11, 20), 26.5), (DAY, 27.0), (date(2026, 11, 25), 28.0),
                  (date(2026, 11, 26), 26.0), (SELL_DAY, 29.0)]}
VNI = [(date(2026, 11, 20), 1200.0), (DAY, 1210.0), (date(2026, 11, 25), 1230.0),
       (date(2026, 11, 26), 1220.0), (SELL_DAY, 1260.0)]


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def trade(store: PaperStore) -> None:
    """Mua 1.000 HPG giá 27 ngày 23/11, bán 400 giá 29 ngày 27/11."""
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bar(DAY, 27.0), now=at(DAY, 15, 30))
    store.place("HPG", "HOSE", "sell", "LO", 29.0, 400, ref_k=28.0, now=at(SELL_DAY, 8, 30))
    store.settle_session(SELL_DAY, "HPG", bar(SELL_DAY, 29.0), now=at(SELL_DAY, 15, 30))


def run(store: PaperStore, period: str = "all", now: datetime = at(SELL_DAY, 16, 0)) -> dict:
    acc = store.account(now)
    s = summary(store.balance(now), acc.capital, lambda sym: CLOSES[sym][-1][1])
    return analytics(period=period, capital=acc.capital, opened=date.fromisoformat(acc.created[:10]),
                     today=now.date(), summary=s, ledger=store.ledger(), fills=store.fills(),
                     closes=lambda sym: CLOSES[sym], index=VNI, index_symbol="VNINDEX")


def test_ky_loc():
    end = date(2026, 11, 28)
    assert period_start("7d", end, date(2026, 1, 1)) == date(2026, 11, 21)
    assert period_start("1m", end, date(2026, 1, 1)) == date(2026, 10, 28)
    assert period_start("3m", date(2026, 5, 31), date(2026, 1, 1)) == date(2026, 2, 28)
    assert period_start("quarter", end, date(2026, 1, 1)) == date(2026, 10, 1)
    assert period_start("all", end, date(2026, 1, 1)) == date(2026, 1, 1)


def test_max_drawdown():
    assert max_drawdown_pct([100]) is None
    assert max_drawdown_pct([100, 120, 90, 130, 117]) == -25.0
    assert max_drawdown_pct([100, 101, 102]) == 0.0


def test_moc_truoc_ky_la_phien_truoc_hoac_von_ban_dau():
    pts = [Point(date(2026, 11, d), 100 + d) for d in (23, 25, 26)]
    assert window(pts, date(2026, 11, 25), 100, date(2026, 11, 20))[0] == Point(date(2026, 11, 23), 123)
    assert window(pts, date(2026, 11, 20), 100, date(2026, 11, 20))[0] == Point(date(2026, 11, 20), 100)


def test_nav_dung_lai_theo_phien(store):
    trade(store)
    days = [d for d, _ in VNI if d >= DAY]
    pts = {p.day: p.nav for p in nav_series(store.ledger(), store.fills(), days, lambda s: CLOSES[s])}
    fee_buy = 40_500                                   # 0,15% của 27.000.000
    assert pts[DAY] == CAP - 27_000_000 - fee_buy + 27_000_000
    assert pts[date(2026, 11, 25)] == CAP - fee_buy + 1_000_000       # 1.000 × (28 − 27)
    sell = 11_600_000
    assert pts[SELL_DAY] == CAP - 27_000_000 - fee_buy + sell - 17_400 - 11_600 + 600 * 29_000


def test_nguon_goc_cong_khop_nav_tru_von(store):
    trade(store)
    body = run(store)
    att = body["attribution"]
    assert sum(r["value"] for r in att["rows"]) == att["total"] == body["kpi"]["nav"] - CAP
    rows = {r["key"]: r["value"] for r in att["rows"]}
    assert rows["fees"] == -(40_500 + 17_400 + 11_600)
    assert rows["realized"] == 400 * (29_000 - 27_000)               # trước phí, thuế
    assert rows["unrealized"] == 600 * (29_000 - 27_000)
    assert rows["interest"] == 0
    assert [(r["symbol"], r["held"]) for r in att["by_symbol"]] == [("HPG", True)]


def test_ket_qua_theo_ky_co_vnindex_va_bang_phien(store):
    trade(store)
    body = run(store, "7d")
    # Kỳ từ 20/11, trước ngày mở tài khoản 23/11: mốc là vốn ban đầu, lùi một ngày vì 23/11 có phiên
    assert (body["series"][0]["date"], body["series"][0]["nav"]) == ("2026-11-22", CAP)
    assert body["kpi"]["change"] == body["kpi"]["nav"] - CAP
    first, last = body["series"][0], body["series"][-1]
    assert first["vnindex"] == first["nav"] and last["vnindex"] == round(first["nav"] * 1260 / 1200)
    assert body["kpi"]["index_change_pct"] == 5.0
    assert body["kpi"]["nav"] == last["nav"] and body["kpi"]["peak"] >= last["nav"]
    assert body["kpi"]["max_drawdown_pct"] < 0                      # 25/11 → 26/11 giảm
    assert [d["date"] for d in body["daily"]][0] == "2026-11-27"     # mới nhất trước
    d = body["daily"][0]
    assert d["change"] == last["nav"] - body["series"][-2]["nav"]
    alloc = body["allocation"]
    assert sum(x["value"] for x in alloc["slices"]) == alloc["gross"] and alloc["nav"] == body["kpi"]["nav"]
    assert alloc["holdings"][0]["symbol"] == "HPG" and alloc["holdings"][0]["value"] == 600 * 29_000


def test_api_tai_khoan_moi_va_tach_nguoi_dung(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    r = c.get("/api/paper/assets?period=all")
    assert r.status_code == 200
    body = r.json()
    assert body["kpi"]["nav"] == CAP and body["kpi"]["change"] == 0
    assert body["attribution"]["total"] == 0 and body["allocation"]["slices"][1]["value"] == CAP
    assert c.get("/api/paper/assets?period=10y").status_code == 422


def test_api_can_dang_nhap(tmp_path, db_url):
    from tests.test_accounts import make
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper/assets").status_code == 401


def test_khong_co_lenh_van_co_diem_moc():
    s = {"total": CAP, "cash": CAP, "pending_cash": 0, "locked": 0, "stock_value": 0, "debt": 0, "pnl_vnd": 0,
         "pnl_pct": 0.0, "positions": [], "day_session": None}
    body = analytics(period="1m", capital=CAP, opened=DAY, today=DAY + timedelta(days=3), summary=s, ledger=[],
                     fills=[], closes=lambda s: [], index=[], index_symbol=None)
    assert body["series"][0]["nav"] == CAP and body["index_symbol"] is None and body["kpi"]["max_drawdown_pct"] is None
