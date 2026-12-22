"""Tab Lịch sử của Đầu tư giả lập (#85): thương vụ theo FIFO, đường đi giá, số liệu theo kỳ, sao kê, ghi chú."""
from __future__ import annotations

from datetime import date, datetime, time

import pytest

from tests.test_accounts import make, new_user
from tests.test_paper_api import client
from wyckoff.db import Database
from wyckoff.export_csv import paper_trades_csv
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import FillRow, PaperStore
from wyckoff.paper.trades import build_trades, review, sell_rows, statement, trade_detail

TODAY = date(2026, 12, 4)
DAYS = ["2026-11-20", "2026-11-23", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-30", "2026-12-01", "2026-12-02"]
CLOSES = [26.5, 27.0, 28.0, 26.0, 29.0, 30.0, 31.0, 28.0]


def bars(symbol: str) -> list[dict]:
    assert symbol == "HPG"
    return [{"t": d, "o": c, "h": c + 0.3, "l": c - 0.3, "c": c} for d, c in zip(DAYS, CLOSES)]


def fill(fid, oid, side, qty, price, day, symbol="HPG"):
    value = round(price * 1000) * qty
    return FillRow(fid, oid, symbol, side, qty, price, value, round(value * 0.0015), round(value * 0.001) if side == "sell" else 0,
                   f"{day}T10:00:00+07:00", day, f"{day}T13:00:00+07:00")


BUY = fill(1, 1, "buy", 1_000, 27.0, "2026-11-23")
SELL = fill(2, 2, "sell", 1_000, 29.0, "2026-11-27")


def build(fills, rights=(), tags=None, source=bars, today=TODAY, notes=None):
    return build_trades(fills, list(rights), tags or {}, source, today=today, holidays=load_holidays(), notes=notes)


def sold_of(fills):
    """(lãi lỗ, giá vốn) từng lần bán theo giá vốn bình quân, như `Balance.sold` của một mã."""
    out, qty, cost = {}, 0, 0
    for f in fills:
        if f.side == "buy":
            qty, cost = qty + f.quantity, cost + f.value + f.fee
        else:
            part = round(cost * f.quantity / qty)
            out[f.id] = (f.value - f.fee - f.tax - part, part)
            qty, cost = qty - f.quantity, cost - part
    return out


def view(fills, period="all", symbol=None, opened=date(2026, 11, 20), **kw):
    return review(trades=build(fills, **kw), fills=fills, sold=sold_of(fills), period=period, symbol=symbol, opened=opened,
                  today=TODAY)


def test_thuong_vu_ban_het_co_duong_di_va_cac_khoan_cong_dung():
    t, = build([BUY, SELL], tags={1: "accumulate", 2: "take_profit"}, notes={1: "Mua ở hỗ trợ"})
    assert (t["status"], t["held"], t["buy_date"], t["sell_date"]) == ("closed", 3, "2026-11-23", "2026-11-27")
    # Bán 29.000.000 − 43.500 − 29.000; vốn 27.000.000 + 40.500
    assert t["realized_vnd"] == 1_887_000 and t["realized_pct"] == 6.98
    assert t["path"] == [-0.15, 3.55, -3.85, 6.98]                    # phiên mua âm phí mua, phiên bán là % đã chốt
    assert (t["high_pct"], t["low_pct"], t["path_note"]) == (6.98, -3.85, None)
    m = t["money"]
    assert m == {"buy": 27_000_000, "buy_fee": 40_500, "sell": 29_000_000, "sell_fee": 43_500, "tax": 29_000, "rights": 0}
    assert (t["reason"], t["sells"][0]["reason"], t["note"]) == ("Mua tích sản", "Chốt lãi", "Mua ở hỗ trợ")


def test_khong_dung_gia_sau_phien_ban():
    """Đường đi dừng ở phiên bán: đổi giá các phiên sau không đổi thương vụ."""
    late = lambda s: [b if b["t"] <= "2026-11-27" else {**b, "c": 99.0} for b in bars(s)]   # noqa: E731
    assert build([BUY, SELL]) == build([BUY, SELL], source=late)


def test_ban_nhieu_lan_tien_van_cong_khop_tung_dong():
    fills = [fill(1, 1, "buy", 700, 27.0, "2026-11-23"), fill(2, 2, "buy", 600, 28.0, "2026-11-25"),
             fill(3, 3, "sell", 300, 29.0, "2026-11-27"), fill(4, 4, "sell", 900, 30.0, "2026-11-30")]
    a, b = build(fills)
    assert (a["status"], a["sold_quantity"], len(a["sells"])) == ("closed", 700, 2)
    assert (b["status"], b["sold_quantity"], b["quantity"]) == ("partial", 500, 600)
    for t in (a, b):
        m = t["money"]
        assert m["sell"] - m["buy"] - m["buy_fee"] - m["sell_fee"] - m["tax"] == t["realized_vnd"] and m["rights"] == 0


def test_dang_giu_tam_tinh_theo_dong_cua_cuoi():
    t, = build([BUY])
    assert t["status"] == "open" and t["realized_vnd"] is None and t["money"] is None
    assert t["open_pct"] == t["path"][-1] == 3.55 and t["held"] == len(t["path"]) + 1   # 03, 04/12 chưa có nến


def test_dieu_chinh_quyen_hoac_gia_cu_da_doi_thi_khong_ve_duong_di():
    rights = [{"symbol": "HPG", "ex_day": "2026-11-26", "amount": 500_000}]
    t, = build([BUY, SELL], rights=rights)
    assert (t["path"], t["path_note"], t["high_pct"]) == (None, "adjusted", None)
    assert t["money"]["rights"] == 500_000 and t["realized_vnd"] == 1_887_000 + 500_000
    after = [{"symbol": "HPG", "ex_day": "2026-11-30", "amount": 1}]
    assert build([BUY, SELL], rights=after)[0]["path"]                   # quyền sau khi bán không ảnh hưởng
    # Cache bị điều chỉnh sau khi đã bán hết: giá khớp nằm ngoài cao thấp của phiên
    halved = lambda s: [{**b, **{k: b[k] / 2 for k in "ohlc"}} for b in bars(s)]   # noqa: E731
    t, = build([BUY, SELL], source=halved)
    assert (t["path"], t["path_note"]) == (None, "adjusted")
    assert trade_detail(t, halved)["prices"] == []


def test_ma_loi_du_lieu_van_hien_thuong_vu():
    def broken(symbol):
        raise RuntimeError("mất dữ liệu")
    t, = build([BUY, SELL], source=broken)
    assert (t["path"], t["path_note"], t["held"], t["realized_vnd"]) == (None, "no_price", 3, 1_887_000)


def test_ban_trong_phien_chua_co_nen_thi_them_diem_da_chot():
    t, = build([BUY, fill(2, 2, "sell", 1_000, 29.0, "2026-12-03")])
    assert t["path"][-2:] == [3.55, 6.98] and len(t["path"]) == 8


def test_so_lieu_theo_ky_va_ma():
    fills = [BUY, SELL, fill(3, 3, "buy", 100, 31.0, "2026-12-01"), fill(4, 4, "sell", 100, 28.0, "2026-12-02")]
    v = view(fills)
    loss = v["trades"][0]["realized_vnd"]
    assert v["total"]["realized_vnd"] == 1_887_000 + loss and loss < 0 and v["fifo_gap"] == 0
    t = v["total"]
    assert t["gross_vnd"] == (29_000 - 27_000) * 1_000 + (28_000 - 31_000) * 100 == t["realized_vnd"] + t["fee_vnd"] + t["tax_vnd"]
    s = v["stats"]
    assert (s["count"], s["win"]["count"], s["loss"]["count"], s["win_pct"]) == (2, 1, 1, 50.0)
    assert s["payoff"] == round(1_887_000 / -loss, 2)
    assert s["breakeven_win_pct"] == round(-loss / (1_887_000 - loss) * 100, 1)
    assert [c["total"] for c in v["cumulative"]] == [1_887_000, 1_887_000 + loss]
    assert [g["label"] for g in v["by_hold"]] == ["Tới 7 phiên"] and v["by_hold"][0]["wins"] == 1
    assert v["symbols"] == ["HPG"] and v["from"] == "2026-11-20"
    empty = view(fills, symbol="FPT")
    assert empty["trades"] == [] and empty["total"]["realized_pct"] is None and empty["stats"]["win"]["avg_vnd"] is None
    # Kỳ trước lúc mở tài khoản thì bắt đầu từ lúc mở; ngoài kỳ thì không tính lần bán cũ
    assert view(fills, period="quarter")["from"] == "2026-11-20"
    late = view([fill(1, 1, "buy", 100, 27.0, "2026-10-01"), fill(2, 2, "sell", 100, 29.0, "2026-10-08")], period="1m",
                opened=date(2026, 9, 1))
    assert (late["from"], late["trades"], late["total"]["sells"]) == ("2026-11-04", [], 0)


def test_chenh_lech_fifo_voi_gia_von_binh_quan_duoc_bao():
    fills = [BUY, fill(2, 2, "buy", 1_000, 30.0, "2026-11-30"), fill(3, 3, "sell", 1_000, 31.0, "2026-12-01")]
    v = view(fills)
    done = [t for t in v["trades"] if t["sell_date"]]
    assert v["fifo_gap"] == done[0]["realized_vnd"] - v["total"]["realized_vnd"] > 1_000_000
    assert sum(r["fee"] for r in sell_rows(fills, sold_of(fills))) == v["total"]["fee_vnd"]


def test_ban_nhieu_lan_vat_qua_dau_ky():
    """Phần bán trước kỳ báo riêng, không gán cho cách tính giá vốn; bán dở từ trước kỳ mà còn giữ thì vẫn hiện."""
    fills = [fill(1, 1, "buy", 1_000, 27.0, "2026-10-01"), fill(2, 2, "sell", 500, 29.0, "2026-10-08")]
    kept = view(fills, period="1m", opened=date(2026, 9, 1))
    assert [(t["status"], t["sold_quantity"]) for t in kept["trades"]] == [("partial", 500)] and kept["stats"]["count"] == 0
    v = view([*fills, fill(3, 3, "sell", 500, 29.0, "2026-12-01")], period="1m", opened=date(2026, 9, 1))
    assert v["fifo_gap"] == 0 and v["earlier_vnd"] == v["total"]["realized_vnd"] == 943_500
    assert v["trades"][0]["realized_vnd"] == 1_887_000


def test_chi_tiet_co_gia_sau_khi_ban():
    t, = build([BUY, SELL])
    d = trade_detail(t, bars)
    assert [p["date"] for p in d["prices"]] == DAYS
    assert d["after"] == {"sessions": 3, "pct": round((28.0 / 29.0 - 1) * 100, 2)} and d["unit_cost"] == 27.0405


def test_sao_ke_gop_phi_thue_va_co_so_du():
    def row(kind, amount, fid=None):
        return {"at": "2026-11-23T10:00:00+07:00", "kind": kind, "amount": amount, "order_id": None, "fill_id": fid,
                "symbol": "HPG" if fid else None, "side": None, "quantity": None, "price": None, "margin_symbol": None}
    rows = statement([row("capital", 100), row("buy", -50, 1), row("fee", -2, 1), row("margin_draw", 10), row("sell", 60, 2),
                      row("fee", -3, 2), row("tax", -1, 2)])
    assert [(r["kind"], r["amount"], r["costs"], r["balance"]) for r in rows] == \
        [("sell", 56, 4, 114), ("margin_draw", 10, 0, 58), ("buy", -52, 2, 48), ("capital", 100, 0, 100)]


def test_sao_ke_gop_lai_vay_lien_nhau_theo_thang():
    def row(kind, amount, day):
        return {"at": f"{day}T23:59:59+07:00", "kind": kind, "amount": amount, "fill_id": None, "symbol": None, "quantity": None,
                "price": None, "margin_symbol": None}
    ledger = [row("capital", 1_000, "2026-10-29"), row("margin_interest", -1, "2026-10-30"), row("margin_interest", -2, "2026-10-31"),
              row("margin_interest", -3, "2026-11-01"), row("rights", 5, "2026-11-02"), row("margin_interest", -4, "2026-11-02")]
    rows = statement(ledger)
    assert [(r["since"][:10], r["at"][:10], r["days"], r["amount"]) for r in rows if r["kind"] == "margin_interest"] == \
        [("2026-11-02", "2026-11-02", 1, -4), ("2026-11-01", "2026-11-01", 1, -3), ("2026-10-30", "2026-10-31", 2, -3)]
    assert rows[0]["balance"] == sum(r["amount"] for r in ledger)


def test_csv_chan_cong_thuc_o_ghi_chu():
    csv = paper_trades_csv(build([BUY, SELL], notes={1: "=HYPERLINK(1)"})).decode("utf-8-sig")
    assert "'=HYPERLINK(1)" in csv and "Đã đóng" in csv and "1.887.000" in csv


# ------------------------------------------------------------------ database, API

NOW = datetime.combine(date(2026, 11, 23), time(8, 30), TZ)


def buy_demo(store: PaperStore, symbol="DEMO", price=27.0) -> int:
    o = store.place(symbol, "HOSE", "buy", "LO", price, 100, ref_k=price, now=NOW)
    at = datetime.combine(NOW.date(), time(9, 15), TZ)
    store.settle_session(NOW.date(), symbol, [MinuteBar(at, price, price, price, price, 50_000)],
                         now=datetime.combine(NOW.date(), time(15, 30), TZ))
    return o.id


def test_ghi_chu_sua_xoa_va_di_theo_tai_khoan(db):
    lan = PaperStore(db, "lan", PaperConfig(), load_holidays())
    minh = lan.for_user("minh")
    oid = buy_demo(lan)
    minh.account(NOW)
    assert lan.set_trade_note(oid, "Lần đầu", NOW) and lan.set_trade_note(oid, "Sửa lại", NOW)
    assert lan.trade_notes() == {oid: "Sửa lại"} and minh.trade_notes() == {}
    assert not minh.set_trade_note(oid, "của người khác", NOW) and not lan.set_trade_note(999_999, "x", NOW)
    assert minh.claim("lan", NOW)                    # nhận tài khoản chơi thử: ghi chú đi cùng
    assert minh.trade_notes() == {oid: "Sửa lại"} and lan.trade_notes() == {}
    assert minh.set_trade_note(oid, "", NOW) and minh.trade_notes() == {}
    minh.set_trade_note(oid, "còn", NOW)
    minh.purge()
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM paper_trade_notes").fetchone()[0] == 0


@pytest.fixture
def api(tmp_path, db_url):
    """Khách 'lan' đã khớp một lệnh mua DEMO; trả (client, mailer, id lệnh)."""
    c, mailer = client(tmp_path, db_url, now=datetime.combine(NOW.date(), time(16, 0), TZ))
    c.get("/api/paper")
    store = PaperStore(Database(db_url), "", PaperConfig(), load_holidays())
    user, = store.user_keys()
    return c, mailer, buy_demo(store.for_user(user), price=c.get("/api/paper/quote/DEMO").json()["ref"])


def test_api_lich_su_thuong_vu_ghi_chu_csv(api):
    c, mailer, oid = api
    body = c.get("/api/paper/history?period=3m&symbol=demo").json()
    t, = body["review"]["trades"]
    assert (t["id"], t["symbol"], t["status"]) == (oid, "DEMO", "open") and body["review"]["symbol"] == "DEMO"
    assert [r["kind"] for r in body["statement"]] == ["buy", "capital"] and body["statement"][0]["balance"] < 100_000_000
    assert c.get("/api/paper/history?period=5y").status_code == 422
    r = c.put(f"/api/paper/trades/{oid}/note", json={"note": "  Mua ở\x00 hỗ trợ  "})
    assert r.status_code == 200 and r.json()["note"] == "Mua ở hỗ trợ"
    assert c.put(f"/api/paper/trades/{oid}/note", json={"note": "x" * 501}).status_code == 422
    d = c.get(f"/api/paper/trades/{oid}").json()
    assert d["note"] == "Mua ở hỗ trợ" and d["id"] == oid
    csv = c.get("/api/paper/export/trades")
    assert csv.headers["content-type"].startswith("text/csv") and "Mua ở hỗ trợ" in csv.content.decode("utf-8-sig")
    # Người khác không đọc, không sửa được
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get(f"/api/paper/trades/{oid}").status_code == 404
    assert c.put(f"/api/paper/trades/{oid}/note", json={"note": "x"}).status_code == 404
    assert c.get("/api/paper/history").json()["review"]["traded"] is False


def test_api_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper/trades/1").status_code == 401
    assert c.put("/api/paper/trades/1/note", json={"note": "x"}).status_code == 401
    assert c.get("/api/paper/export/trades").status_code == 401
