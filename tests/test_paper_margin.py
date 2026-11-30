"""Margin của tài khoản Tập luyện (#85, docs/paper-trading.md#margin): sức mua, giải ngân, trả nợ, lãi vay, Rtt, bán
giải chấp; tài khoản giải không bật được."""
from __future__ import annotations

from dataclasses import replace
from datetime import date, datetime, time, timedelta

import pytest

from tests.test_paper_api import client, demo_ref
from wyckoff.paper import margin as mg
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig, load_paper_config
from wyckoff.paper.store import AccountClosed, OrderRejected, PaperStore

CFG = PaperConfig()
DAY = date(2026, 11, 23)       # thứ Hai; 24/11 nghỉ nên T+2 là 26/11
T2 = date(2026, 11, 26)
DEBT = 75_000_000                       # mua 3.000 HPG giá 50,00 (150 triệu) bằng Margin 50%: vay 75 triệu
CASH_LEFT = 100_000_000 - 75_000_000 - 225_000   # tiền mặt chỉ trừ 75 triệu + phí 0,15%


def at(d: date, hh: int, mm: int, ss: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm, ss), TZ)


def bars(*rows, day=DAY, start=(9, 15)):
    t0 = at(day, *start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def borrow(store: PaperStore) -> None:
    """Lệnh mua dùng Margin: 3.000 HPG giá 50,00 (150 triệu) với vốn 100 triệu."""
    store.place("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    store.settle_session(DAY, "HPG", bars((50.0, 50.0, 50.0, 50.0, 10_000_000)), now=at(DAY, 15, 30))


# ------------------------------------------------------------------ hàm thuần

def test_suc_mua_chi_nhan_doi_tien_kha_dung_hien_tai():
    assert mg.buy_power(100_000_000, CFG, symbol_marginable=True) == 200_000_000
    assert mg.buy_power(100_000_000, CFG, symbol_marginable=False) == 100_000_000
    assert mg.buy_power(60_490_824, CFG, symbol_marginable=True) == 120_981_648
    # đã dùng hết tiền khả dụng (dù đang giữ nhiều cổ phiếu ký quỹ) hay lệnh chờ đang vay: hết sức mua
    assert mg.buy_power(0, CFG, symbol_marginable=True) == 0
    assert mg.buy_power(-5, CFG, symbol_marginable=True) == 0


def test_trang_thai_rtt_va_lai_ngay():
    assert [mg.status_of(x, CFG) for x in (None, 40.0, 39.99, 30.0, 29.99)] == [None, "safe", "call", "call", "force_sell"]
    assert mg.daily_interest(36_500_000, CFG) == 12_000
    assert mg.daily_interest(0, CFG) == 0


def test_ban_giai_chap_dua_rtt_ve_nguong_call():
    nav, m = 15_000_000, 66_000_000          # Rtt 22,7%
    s = mg.force_sell_value(nav, m, CFG)
    cost = (CFG.fee_pct + CFG.sell_tax_pct) / 100
    assert (nav - s * cost) / (m - s) == pytest.approx(0.40, abs=1e-6)
    assert mg.force_sell_value(50_000_000, 100_000_000, CFG) == 0         # đã an toàn
    assert mg.force_sell_value(-1, 10_000_000, CFG) == 10_000_000          # NAV âm: bán hết


def test_thu_tu_tra_no_chinh_ma_truoc():
    debts = {"HPG": 30, "FPT": 50, None: 5, "VNM": 10}
    assert mg.repay_plan(debts, "HPG", 60) == [("HPG", 30), (None, 5), ("FPT", 25)]
    assert mg.repay_plan(debts, "FPT", 20) == [("FPT", 20)]
    assert mg.repay_plan(debts, "DIG", 200) == [(None, 5), ("FPT", 50), ("HPG", 30), ("VNM", 10)]
    assert mg.repay_plan({"HPG": 0}, "HPG", 10) == []


def test_cau_hinh_doc_danh_sach_ma_margin(tmp_path):
    p = tmp_path / "paper.yaml"
    p.write_text("margin_symbols: [hpg, fpt]\nmargin_rate_pct: 10\n", encoding="utf-8")
    cfg = load_paper_config(p)
    assert cfg.margin_symbols == ("HPG", "FPT") and cfg.margin_rate_pct == 10
    assert load_paper_config(None).margin_symbols == CFG.margin_symbols and "HPG" in CFG.margin_symbols


# ------------------------------------------------------------------ sổ cái

def test_lenh_khong_chon_margin_thi_khong_mua_vuot_tien(store):
    with pytest.raises(OrderRejected):
        store.place("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30))
    # lệnh mua không chọn Margin khớp trong tiền khả dụng: không giải ngân
    store.place("HPG", "HOSE", "buy", "LO", 50.0, 1_000, ref_k=50.0, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((50.0, 50.0, 50.0, 50.0, 10_000_000)), now=at(DAY, 15, 30))
    assert store.balance(at(DAY, 15, 31)).debt == 0
    assert not store.orders()[0].use_margin


def test_kiem_tra_lenh_bao_phan_vay_va_ma_ngoai_ro(store):
    chk = store.check("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    assert chk.ok and chk.margin_vnd == DEBT and chk.lock_vnd == 75_225_000
    assert "vay Margin" in next(c["detail"] for c in chk.checks if c["name"] == "power")
    # mã ngoài rổ chỉ giao dịch tiền mặt: chọn Margin thì có dòng không đạt
    out = store.check("DIG", "HOSE", "buy", "LO", 20.0, 1_000, ref_k=20.0, now=at(DAY, 8, 30), margin=True)
    assert not out.ok and out.checks[0]["detail"] == "Mã này chỉ giao dịch tiền mặt."
    # vượt 2 lần tiền khả dụng thì từ chối
    assert not store.check("HPG", "HOSE", "buy", "LO", 50.0, 4_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True).ok
    # lệnh bán bỏ qua cờ Margin
    assert store.check("HPG", "HOSE", "sell", "LO", 50.0, 100, ref_k=50.0, now=at(DAY, 8, 30), margin=True).checks[0][
        "name"] != "margin"


def test_khop_mua_giai_ngan_phan_thieu_gan_voi_ma(store):
    borrow(store)
    assert store.orders()[0].use_margin
    bal = store.balance(at(DAY, 15, 31))
    assert bal.debt == DEBT and bal.debts == {"HPG": DEBT} and bal.cash == CASH_LEFT and bal.available_cash == CASH_LEFT
    rows = store.ledger()
    kinds = [(r["kind"], r["amount"]) for r in rows]
    assert ("margin_draw", DEBT) in kinds and kinds.index(("margin_draw", DEBT)) < kinds.index(("buy", -150_000_000))
    assert next(r for r in rows if r["kind"] == "margin_draw")["margin_symbol"] == "HPG"
    m = store.margin(at(DAY, 15, 31), lambda s: 50.0)
    assert (m.margin_value, m.nav) == (150_000_000, CASH_LEFT + 150_000_000 - DEBT)
    assert m.rtt_pct == pytest.approx(m.nav / 150_000_000 * 100, abs=0.01) and m.status == "safe"
    assert m.power_marginable == mg.buy_power(CASH_LEFT, CFG, symbol_marginable=True)   # chỉ nhân đôi tiền còn lại


def test_khop_ban_tra_no_goc_cua_ma_truoc(store):
    borrow(store)
    store.place("HPG", "HOSE", "sell", "LO", 53.0, 500, ref_k=50.0, now=at(T2, 13, 30))
    store.settle_session(T2, "HPG", bars((53.0, 53.0, 53.0, 53.0, 10_000_000), day=T2, start=(13, 31)),
                         now=at(T2, 15, 30))
    net = 26_500_000 - 39_750 - 26_500
    bal = store.balance(at(T2, 15, 31))
    assert bal.debt == DEBT - net and bal.debts == {"HPG": DEBT - net}
    assert bal.pending_cash == 0 and bal.cash == CASH_LEFT   # tiền bán đã dùng trả nợ, không còn chờ về
    assert ("margin_repay", -net) in [(r["kind"], r["amount"]) for r in store.ledger()]
    # bán tiếp vượt dư nợ: phần còn lại của tiền bán mới chờ về
    store.place("HPG", "HOSE", "sell", "LO", 53.0, 2_500, ref_k=50.0, now=at(T2, 13, 40))
    store.settle_session(T2, "HPG", bars((53.0, 53.0, 53.0, 53.0, 100_000_000), day=T2, start=(13, 41)),
                         now=at(T2, 15, 40))
    net2 = 132_500_000 - 198_750 - 132_500
    bal = store.balance(at(T2, 15, 41))
    assert bal.debt == 0 and bal.debts == {} and bal.pending_cash == net2 - (DEBT - net)
    assert bal.cash == CASH_LEFT + bal.pending_cash


def test_ban_ma_khong_no_tra_no_cua_ma_khac(store):
    """DIG mua bằng tiền mặt, HPG mua dùng Margin phần thiếu; bán DIG thì tiền bán trả nợ của HPG."""
    store.place("DIG", "HOSE", "buy", "LO", 20.0, 1_000, ref_k=20.0, now=at(DAY, 8, 30))
    store.place("HPG", "HOSE", "buy", "LO", 50.0, 2_000, ref_k=50.0, now=at(DAY, 8, 31), margin=True)
    store.settle_session(DAY, "DIG", bars((20.0, 20.0, 20.0, 20.0, 10_000_000)), now=at(DAY, 15, 30))
    store.settle_session(DAY, "HPG", bars((50.0, 50.0, 50.0, 50.0, 10_000_000)), now=at(DAY, 15, 30))
    hpg_debt = 50_000_000          # vay 50% của 100 triệu giá trị khớp
    assert store.balance(at(DAY, 15, 31)).debts == {"HPG": hpg_debt}
    store.place("DIG", "HOSE", "sell", "LO", 21.0, 1_000, ref_k=20.0, now=at(T2, 13, 30))
    store.settle_session(T2, "DIG", bars((21.0, 21.0, 21.0, 21.0, 10_000_000), day=T2, start=(13, 31)),
                         now=at(T2, 15, 30))
    bal = store.balance(at(T2, 15, 31))
    net = 21_000_000 - 31_500 - 21_000
    assert bal.debts == {"HPG": hpg_debt - net} and bal.pending_cash == 0     # tiền bán trả hết vào nợ của HPG
    repay = next(r for r in store.ledger() if r["kind"] == "margin_repay")
    assert (repay["symbol"], repay["margin_symbol"], repay["amount"]) == ("DIG", "HPG", -net)


def test_lai_vay_theo_ngay_lich_chay_lap_an_toan(store):
    borrow(store)
    # còn tiền mặt nên lãi trừ thẳng vào tiền mặt, dư nợ gốc không đổi
    expect = [mg.daily_interest(DEBT, CFG)] * 3
    assert store.charge_interest(DAY + timedelta(days=2), at(DAY + timedelta(days=3), 15, 30)) == [
        (store.account(at(DAY, 8, 0)).id, 3, sum(expect))]
    assert store.charge_interest(DAY + timedelta(days=2), at(DAY + timedelta(days=3), 16, 40)) == []
    rows = [r for r in store.ledger() if r["kind"] == "margin_interest"]
    assert [r["amount"] for r in rows] == [-x for x in expect] and rows[0]["at"] == "2026-11-23T23:59:59+07:00"
    bal = store.balance(at(DAY + timedelta(days=3), 17, 0))
    assert bal.debt == DEBT and bal.cash == CASH_LEFT - sum(expect)


def test_margin_50_chi_tru_von_tu_co_con_lai_van_kha_dung(store):
    """Mua 40 triệu bằng Margin 50%: tiền mặt chỉ trừ 20 triệu + phí, 20 triệu là dư nợ; lệnh chờ chỉ khóa phần tiền mặt."""
    o = store.place("HPG", "HOSE", "buy", "LO", 50.0, 800, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    assert store.balance(at(DAY, 8, 31)).locked == 20_000_000 + 60_000 and o.use_margin
    store.settle_session(DAY, "HPG", bars((50.0, 50.0, 50.0, 50.0, 10_000_000)), now=at(DAY, 15, 30))
    bal = store.balance(at(DAY, 15, 31))
    assert bal.debt == 20_000_000 and bal.cash == 100_000_000 - 20_000_000 - 60_000 and bal.locked == 0


def test_ban_giai_chap_khi_rtt_duoi_nguong(store):
    borrow(store)
    closes = {"HPG": [(DAY, 50.0), (T2, 22.0)]}      # 66 triệu cổ phiếu, NAV ~ 15,8 triệu -> Rtt ~ 23,9%
    now = at(T2, 15, 30)
    assert store.margin_calls(T2, closes.get, now, dry_run=True)[0].rtt_after is None
    assert store.orders()[0].reason != "force_sell"
    [call] = store.margin_calls(T2, closes.get, now)
    assert call.rtt_pct < 30 and call.sold[0][0] == "HPG" and call.sold[0][1] % 100 == 0
    assert call.rtt_after >= 40
    forced = [o for o in store.orders() if o.reason == "force_sell"]
    assert len(forced) == 1 and forced[0].status == "filled" and forced[0].kind == "ATC"
    assert store.margin_calls(T2, closes.get, now) == []          # đã về an toàn: chạy lặp không bán thêm


def test_ban_giai_chap_thieu_gia_thi_khong_doan(store):
    borrow(store)
    [call] = store.margin_calls(T2, {"HPG": [(DAY, 50.0)]}.get, at(T2, 15, 30))
    assert call.sold == [] and "thiếu giá" in call.note


def test_tai_khoan_giai_khong_dung_margin(store):
    contest = store.in_contest(1, DAY + timedelta(days=30))
    store.open_contest_account(1, 100_000_000, at(DAY, 8, 0))
    chk = contest.check("HPG", "HOSE", "buy", "LO", 50.0, 1_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    assert not chk.ok and chk.checks[0]["detail"] == "Tài khoản giải không dùng Margin."
    with pytest.raises(OrderRejected):
        contest.place("HPG", "HOSE", "buy", "LO", 50.0, 1_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    assert contest.margin(at(DAY, 9, 0)).allowed is False and store.margin(at(DAY, 9, 0)).allowed is True


def test_sua_lenh_giu_co_margin(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    new = store.modify(o.id, 49.5, 3_000, at(DAY, 8, 40))
    assert new.use_margin and new.replaces == o.id


def test_mua_vay_bang_khop_trong_phien(store):
    from wyckoff.paper.matching import Fill
    o = store.place("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    store.apply_live(o.id, [Fill(at(DAY, 9, 20), 50.0, 1_000), Fill(at(DAY, 9, 21), 50.0, 2_000)], at(DAY, 9, 22))
    assert store.balance(at(DAY, 9, 23)).debt == DEBT


# ------------------------------------------------------------------ API

def test_api_margin_theo_lenh_va_tong_quan(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    body = c.get("/api/paper").json()
    assert body["margin"]["allowed"] and body["margin"]["debt"] == 0 and body["debt"] == 0
    assert body["margin"]["rtt_pct"] is None and body["margin"]["call_pct"] == 40
    assert body["margin"]["power_marginable"] == 200_000_000 and body["margin"]["daily_interest"] == 0
    assert c.post("/api/paper/margin", json={"enabled": True}).status_code in (404, 405)   # bỏ công tắc chung
    # DEMO ngoài rổ VN30: chọn Margin thì không đạt "Mã này chỉ giao dịch tiền mặt"
    q = c.get("/api/paper/quote/DEMO").json()
    assert q["margin_ratio_pct"] == 0
    ref = demo_ref(c)
    order = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100, "margin": True}
    chk = c.post("/api/paper/orders/check", json=order).json()
    assert not chk["ok"] and chk["checks"][0]["name"] == "margin"
    assert c.post("/api/paper/orders", json=order).status_code == 422
    plain = c.post("/api/paper/orders", json={**order, "margin": False})
    assert plain.status_code == 201 and plain.json()["use_margin"] is False
