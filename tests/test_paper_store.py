"""Sổ cái Đầu tư giả lập (#85 bước 3): tài khoản, đặt, hủy, khớp sau phiên, T+2, đặt lại vốn, tách người dùng."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import NeedBars, QuoteUnavailable,OrderNotFound, OrderRejected, PaperStore

CFG = PaperConfig()
DAY = date(2026, 11, 23)       # thứ Hai; 24/11 nghỉ nên T+2 là 26/11


def at(d: date, hh: int, mm: int, ss: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm, ss), TZ)


def bars(*rows, day=DAY, start=(9, 15)):
    t0 = at(day, *start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def test_tai_khoan_moi_co_von_ban_dau(store):
    acc = store.account(at(DAY, 8, 0))
    assert acc.capital == 100_000_000
    bal = store.balance(at(DAY, 8, 0))
    assert bal.cash == bal.available_cash == 100_000_000
    assert store.ledger() == [{"at": "2026-11-23T08:00:00+07:00", "kind": "capital", "amount": 100_000_000,
                               "order_id": None, "fill_id": None, "symbol": None, "side": None, "quantity": None, "price": None,
                               "margin_symbol": None}]


def test_dat_lenh_mua_phong_toa_tien(store):
    o = store.place("hpg", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    assert (o.symbol, o.status, o.session_date) == ("HPG", "pending", "2026-11-23")
    bal = store.balance(at(DAY, 8, 31))
    assert bal.locked == 27_000_000 + 40_500
    assert bal.available_cash == 100_000_000 - 27_040_500


def test_lenh_sai_khong_luu_va_bao_dong_kiem_tra(store):
    with pytest.raises(OrderRejected) as err:
        store.place("HPG", "HOSE", "buy", "LO", 27.02, 150, ref_k=27.10, now=at(DAY, 8, 30))
    assert {c["name"] for c in err.value.check.checks if c["status"] == "fail"} == {"lot", "tick"}
    assert store.orders() == []


def test_khop_sau_phien_ghi_so_cai_va_cho_ve_t2(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    done = store.settle_session(DAY, "HPG", bars((27.2, 27.3, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    assert [(o.status, o.filled) for o in done] == [("filled", 1_000)]
    bal = store.balance(at(DAY, 15, 31))
    assert bal.cash == 100_000_000 - 27_000_000 - 40_500 and bal.locked == 0
    pos = bal.positions["HPG"]
    assert (pos.quantity, pos.pending, pos.available) == (1_000, 1_000, 0)
    assert pos.cost_vnd == 27_040_500 and pos.avg_cost_k == 27.0405
    assert store.fills()[0].available_at == "2026-11-26T13:00:00+07:00"
    # Trước 13:00 T+2 chưa bán được
    with pytest.raises(OrderRejected):
        store.place("HPG", "HOSE", "sell", "LO", 27.5, 1_000, ref_k=27.0, now=at(date(2026, 11, 26), 10, 0))
    pos = store.balance(at(date(2026, 11, 26), 13, 0)).positions["HPG"]
    assert (pos.available, pos.pending) == (1_000, 0)


def test_ban_sau_t2_tien_cho_ve_va_lai_lo_da_chot(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    sell_day = date(2026, 11, 26)
    o = store.place("HPG", "HOSE", "sell", "LO", 28.0, 1_000, ref_k=27.5, now=at(sell_day, 13, 5))
    assert store.balance(at(sell_day, 13, 6)).positions["HPG"].locked == 1_000
    store.settle_session(sell_day, "HPG", bars((27.9, 28.2, 27.9, 28.1, 50_000), day=sell_day, start=(13, 10)),
                         now=at(sell_day, 15, 30))
    assert store.orders()[0].id == o.id and store.orders()[0].status == "filled"
    bal = store.balance(at(sell_day, 15, 31))
    net = 28_000_000 - 42_000 - 28_000
    assert bal.pending_cash == net
    assert bal.cash == 100_000_000 - 27_040_500 + net
    # Tiền bán chờ về tính ngay vào sức mua (T+0) nhưng chưa rút được
    assert bal.available_cash == bal.cash
    assert bal.withdrawable_cash == 100_000_000 - 27_040_500
    assert bal.positions["HPG"].realized_vnd == net - 27_040_500
    assert bal.positions["HPG"].sold_cost_vnd == 27_040_500   # mẫu số của % lãi lỗ đã chốt
    assert bal.positions["HPG"].quantity == 0
    # Tổng sổ cái bằng tiền mặt, ghi từng khoản mua, bán, phí, thuế
    kinds = [r["kind"] for r in store.ledger()]
    assert kinds == ["capital", "buy", "fee", "sell", "fee", "tax"]
    assert sum(r["amount"] for r in store.ledger()) == bal.cash
    assert store.balance(at(date(2026, 11, 30), 13, 0)).available_cash == bal.cash
    assert store.balance(at(date(2026, 11, 30), 13, 0)).withdrawable_cash == bal.cash


def test_mua_ngay_bang_tien_ban_cho_ve_khong_rut_duoc(store):
    """Bán hết rồi mua mã khác ngay phiên bán: sức mua gồm tiền chờ về, tiền rút được thì không."""
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    sell_day = date(2026, 11, 26)
    store.place("HPG", "HOSE", "sell", "LO", 28.0, 1_000, ref_k=27.5, now=at(sell_day, 13, 5))
    store.settle_session(sell_day, "HPG", bars((27.9, 28.2, 27.9, 28.1, 50_000), day=sell_day, start=(13, 10)),
                         now=at(sell_day, 15, 30))
    next_day = date(2026, 11, 27)
    bal = store.balance(at(next_day, 8, 30))
    assert bal.pending_cash > 0 and bal.withdrawable_cash < bal.available_cash
    # Lệnh mua lớn hơn tiền đã về nhưng nhỏ hơn tổng tiền mặt: được nhận
    value = bal.withdrawable_cash + 20_000_000
    qty = value // 20_000 // 100 * 100
    o = store.place("DIG", "HOSE", "buy", "LO", 20.0, qty, ref_k=20.0, now=at(next_day, 8, 31))
    after = store.balance(at(next_day, 8, 32))
    assert o.status == "pending" and after.locked > 0
    assert after.withdrawable_cash == max(0, after.cash - after.locked - after.pending_cash)


def test_huy_truoc_phien_mo_phong_toa_ngay(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    o = store.cancel(o.id, at(DAY, 8, 45))
    assert o.status == "canceled"
    assert store.balance(at(DAY, 8, 46)).locked == 0


def test_huy_trong_phien_khop_nen_da_xong_va_mo_phong_toa_ngay(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 9, 14))
    with pytest.raises(NeedBars):                        # chưa có nến: không ghi gì
        store.cancel(o.id, at(DAY, 9, 16, 30))
    assert store.orders()[0].status == "pending" and store.balance(at(DAY, 9, 16, 31)).locked > 0
    day = bars((26.8, 26.9, 26.7, 26.8, 10_000), (26.8, 26.9, 26.7, 26.8, 10_000))   # 9:15 và 9:16 (chưa xét: sau phút hủy)
    o = store.cancel(o.id, at(DAY, 9, 16, 30), bars=day)
    assert (o.status, o.filled, o.reason) == ("partial", 1_000, "canceled")
    assert store.balance(at(DAY, 9, 16, 31)).locked == 0        # phong tỏa mở ngay, không chờ job sau phiên
    assert store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30)) == []


def test_huy_trong_phien_khi_nen_chua_du_thi_giu_lenh(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 9, 14))
    with pytest.raises(QuoteUnavailable):                # nến dừng ở 9:15, hủy lúc 9:20: thiếu
        store.cancel(o.id, at(DAY, 9, 20), bars=bars((26.8, 26.9, 26.7, 26.8, 10_000)))
    assert store.orders()[0].status == "pending" and store.orders()[0].canceled_at is None


def test_huy_atc_trong_phien_khong_can_nen(store):
    o = store.place("HPG", "HOSE", "buy", "ATC", None, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    o = store.cancel(o.id, at(DAY, 10, 1))              # chưa tới giờ đóng cửa: chưa khớp lần nào
    assert o.status == "canceled" and store.balance(at(DAY, 10, 1, 1)).locked == 0


def test_thieu_nen_phut_giu_lenh_toi_phien_sau_roi_het_han(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    assert store.settle_session(DAY, "HPG", None, now=at(DAY, 15, 30))[0].status == "pending"
    assert store.pending_sessions(DAY) == [(DAY, "HPG", "HOSE")]
    [o] = store.settle_session(DAY, "HPG", None, now=at(date(2026, 11, 25), 9, 0))
    assert (o.status, o.reason) == ("expired", "no_data")
    assert store.balance(at(date(2026, 11, 25), 9, 1)).locked == 0


def test_khong_khop_het_thi_phan_con_lai_het_han(store):
    store.place("HPG", "HOSE", "buy", "LO", 26.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    [o] = store.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    assert (o.status, o.filled) == ("expired", 0)


def test_dat_lai_von_mo_tai_khoan_moi_giu_lich_su(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    store.place("FPT", "HOSE", "buy", "LO", 100.0, 100, ref_k=100.0, now=at(DAY, 16, 0))
    old = store.account(at(DAY, 16, 1))
    new = store.reset(at(DAY, 16, 5))
    assert new.id != old.id and store.resets() == 1
    bal = store.balance(at(DAY, 16, 6))
    assert bal.cash == 100_000_000 and bal.positions == {} and bal.locked == 0
    assert store.orders() == [] and store.pending_sessions(date(2026, 11, 25)) == []


def test_moi_nguoi_chi_thay_va_sua_du_lieu_cua_minh(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    other = store.for_user("minh")
    with pytest.raises(OrderNotFound):
        other.cancel(o.id, at(DAY, 8, 40))
    assert other.orders() == []
    assert other.balance(at(DAY, 8, 41)).available_cash == 100_000_000
    assert store.orders()[0].status == "pending"


def test_state_va_held_khop_voi_cach_goi_rieng_le(store):
    """`state` và `held` (ít truy vấn hơn) phải cho đúng kết quả của `account` + `balance` + `fills` và vị thế đang giữ."""
    now = at(DAY, 8, 0)
    st = store.state(now)                      # tài khoản mới: tự tạo, chưa có vị thế
    assert st.account == store.account(now) and st.fills == [] and store.held(now) == []
    store.place("hpg", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.place("fpt", "HOSE", "buy", "LO", 100.0, 100, ref_k=100.0, now=at(DAY, 8, 31))
    store.settle_session(DAY, "HPG", bars((27.0, 27.2, 26.9, 27.0, 5_000)), at(DAY, 15, 30))
    after = at(DAY + timedelta(days=5), 9, 0)
    st = store.state(after)
    assert st.balance == store.balance(after)
    assert st.fills == store.fills() and len(st.fills) == 1
    assert store.held(after) == sorted(s for s, p in store.balance(after).positions.items() if p.quantity) == ["HPG"]
    mine_margin = store.margin_of(st.account, st.balance, lambda s: 27.0)
    assert mine_margin == store.margin(after, lambda s: 27.0)
    assert PaperStore(store.db, "nguoi-khac", CFG, load_holidays()).held(after) == []   # không lẫn người dùng
