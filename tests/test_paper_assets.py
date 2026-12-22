"""Tab Tài sản của Đầu tư giả lập (#85): NAV dựng lại theo phiên, kỳ lọc, MDD, cơ cấu, nguồn gốc lãi lỗ cộng khớp."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from tests.test_paper_api import client
from wyckoff.export_csv import paper_assets_csv
from wyckoff.paper.assets import (Point, allocation, analytics, drawdowns, incoming, max_drawdown_pct, nav_series,
                                  period_start, risk, window)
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


def run(store: PaperStore, period: str = "all", now: datetime = at(SELL_DAY, 16, 0), index=VNI) -> dict:
    acc = store.account(now)
    s = summary(store.balance(now), acc.capital, lambda sym: CLOSES[sym][-1][1])
    return analytics(period=period, capital=acc.capital, opened=date.fromisoformat(acc.created[:10]),
                     today=now.date(), summary=s, ledger=store.ledger(), fills=store.fills(),
                     closes=lambda sym: CLOSES[sym], index=index, index_symbol="VNINDEX", now=now,
                     name_of=lambda s: {"HPG": "Hòa Phát"}.get(s))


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


def test_sut_giam_tung_diem_khop_max_drawdown():
    navs = [100, 120, 90, 130, 117]
    assert drawdowns(navs) == [0.0, 0.0, -25.0, 0.0, -10.0]
    assert min(drawdowns(navs)) == max_drawdown_pct(navs)


def test_rui_ro_can_du_phien_va_beta_dung():
    """NAV đổi đúng một nửa % chỉ số mỗi phiên thì beta là 0,5 và biến động bằng một nửa chỉ số."""
    d0 = date(2026, 1, 5)
    nav, idx, pts, vni = 1e9, 1000.0, [], []
    for i in range(26):
        if i:
            r = 0.02 if i % 2 else -0.01
            idx, nav = idx * (1 + r), nav * (1 + r / 2)
        pts.append(Point(d0 + timedelta(days=i), round(nav)))
        vni.append((d0 + timedelta(days=i), idx))
    out = risk(pts, vni)
    assert out["beta"] == 0.5 and out["volatility_pct"] == pytest.approx(out["index_volatility_pct"] / 2, abs=0.01)
    assert (out["sessions"], out["up"]) == (25, 13)
    assert out["best"]["pct"] == 1.0 and out["worst"]["pct"] == -0.5
    few = risk(pts[:20], vni)                       # 19 phiên: chưa đủ 20
    assert few["sessions"] == 19 and few["volatility_pct"] is None and few["beta"] is None
    # Phiên cuối chưa có nến chỉ số: không ghép cặp với mức đứng giá
    assert risk(pts[:21], vni[:20])["beta"] is None and risk(pts, [])["beta"] is None


def test_lenh_khop_va_khoan_cho_ve(store):
    trade(store)
    body = run(store)
    assert [(t["date"], t["side"], t["quantity"], t["price"]) for t in body["trades"]] == [
        ("2026-11-23", "buy", 1000, 27.0), ("2026-11-27", "sell", 400, 29.0)]
    inc = body["incoming"]                          # lệnh mua đã về 26/11, còn tiền bán
    assert [(i["symbol"], i["side"], i["quantity"]) for i in inc] == [("HPG", "sell", 400)]
    pending = next(x["value"] for x in body["allocation"]["slices"] if x["key"] == "pending")
    assert inc[0]["cash"] == pending == 11_600_000 - 17_400 - 11_600
    assert incoming(store.fills(), store.ledger(), at(date(2026, 12, 31), 9, 0)) == []


def test_so_lieu_hien_thi_khop_nhau(store):
    trade(store)
    body = run(store)
    k, last = body["kpi"], body["series"][-1]
    assert last["pct"] == k["change_pct"] and last["index_pct"] == k["index_change_pct"]
    assert k["gap_pct"] == round(k["change_pct"] - k["index_change_pct"], 2)
    assert min(p["drawdown_pct"] for p in body["series"]) == k["max_drawdown_pct"]
    assert k["day"] == body["daily"][0] and k["day"]["index_change_pct"] == round((1260 / 1220 - 1) * 100, 2)
    a = body["allocation"]
    assert sum(x["value"] for x in a["by_symbol"]) == a["gross"]
    assert [x["key"] for x in a["by_symbol"]] == ["HPG", "cash"] and a["holdings"][0]["name"] == "Hòa Phát"


def test_bieu_do_tron_gop_ma_nho():
    pos = [{"symbol": f"M{i}", "quantity": 100, "market_value": (10 - i) * 1_000_000} for i in range(8)]
    stock = sum(p["market_value"] for p in pos)
    a = allocation({"cash": 5_000_000, "pending_cash": 0, "locked": 0, "stock_value": stock, "debt": 0,
                    "total": stock + 5_000_000, "positions": pos})
    assert [x["key"] for x in a["by_symbol"]] == ["M0", "M1", "M2", "M3", "M4", "M5", "other", "cash"]
    assert a["by_symbol"][6]["label"] == "2 mã khác" and sum(x["value"] for x in a["by_symbol"]) == a["gross"]


def test_csv_tai_san(store, tmp_path, db_url):
    trade(store)
    body = run(store)
    lines = paper_assets_csv(body).decode("utf-8-sig").strip().split("\r\n")
    assert len(lines) == 1 + len(body["daily"]) and lines[1].startswith("27/11/2026;")
    c, _ = client(tmp_path, db_url)
    r = c.get("/api/paper/export/assets")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")


def test_chenh_lech_so_cung_phien_khi_chi_so_chua_co_nen(store):
    """Trong phiên 27/11 chỉ số mới có tới 26/11: chênh lệch so tại 26/11, không lấy giá hôm nay trừ chỉ số hôm qua."""
    trade(store)
    body = run(store, index=VNI[:-1])
    row = next(p for p in body["series"] if p["date"] == "2026-11-26")
    k = body["kpi"]
    assert body["to"] == "2026-11-27" and k["index_date"] == "2026-11-26"
    assert k["gap_pct"] == round(row["pct"] - row["index_pct"], 2) and k["day"]["index_change_pct"] is None
    assert run(store)["kpi"]["index_date"] == "2026-11-27"


def test_xuat_csv_chi_cua_chinh_nguoi_dang_nhap(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    assert c.get("/api/paper/export/assets?account=giai-khong-co").status_code == 404
    c.cookies.clear()
    assert c.get("/api/paper/export/assets").status_code == 401
