"""Sửa lệnh ở Đầu tư giả lập (#85, docs/paper-trading.md#sửa-lệnh): hủy phần chưa khớp của lệnh cũ, đặt lệnh mới từ lúc
sửa; khối lượng mới là tổng, trừ phần lệnh cũ đã khớp trước lúc sửa."""
from __future__ import annotations

from datetime import date, datetime

import pytest

from tests.test_accounts import new_user
from tests.test_paper_api import client, demo_ref
from tests.test_paper_store import CFG, DAY, at, bars
from wyckoff.dnse_trading import to_vnd
from wyckoff.paper.calendar import load_holidays
from wyckoff.paper.matching import Fill, MinuteBar
from wyckoff.paper.rebalance import waiting
from wyckoff.paper.rules import buy_lock_vnd
from wyckoff.paper.store import ModifyError, NeedBars, Order, OrderNotFound, OrderRejected, PaperStore
from wyckoff.web.paper_routes import _order_dicts


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def lock(price: float, qty: int) -> int:
    return buy_lock_vnd("LO", price, qty, 0, CFG)


def fill(store: PaperStore, o: Order, price: float, qty: int, when: datetime) -> Order:
    """Khớp `qty` cổ phiếu trong phiên như luồng tick."""
    after = store.apply_live(o.id, [Fill(when, price, qty)], when)
    assert after is not None
    return after


def give_shares(store: PaperStore, qty: int) -> date:
    """Mua `qty` HPG khớp hết ngày `DAY`; trả ngày T+2 (cổ phiếu về từ 13:00)."""
    store.place("HPG", "HOSE", "buy", "LO", 27.0, qty, ref_k=27.10, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((27.0, 27.3, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    return date(2026, 11, 26)


def test_sua_truoc_phien_huy_lenh_cu_va_phong_toa_theo_lenh_moi(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30), tag=None)
    new = store.modify(old.id, 26.5, 2_000, at(DAY, 8, 45))
    assert (new.status, new.price, new.quantity, new.replaces) == ("pending", 26.5, 2_000, old.id)
    assert (new.session_date, new.ref_price, new.floor_price) == (old.session_date, old.ref_price, old.floor_price)
    cur = {o.id: o for o in store.orders()}
    assert (cur[old.id].status, cur[old.id].reason) == ("canceled", "modified")
    assert store.balance(at(DAY, 8, 46)).locked == lock(26.5, 2_000)


def test_sua_dung_lai_tien_phong_toa_cua_lenh_cu(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_400, ref_k=27.10, now=at(DAY, 8, 30))
    assert store.balance(at(DAY, 8, 31)).available_cash < lock(27.0, 3_600)
    new = store.modify(old.id, 27.0, 3_600, at(DAY, 8, 40))     # vượt tiền còn lại, nhưng không vượt vốn
    assert new.quantity == 3_600
    with pytest.raises(OrderRejected):
        store.modify(new.id, 27.0, 3_800, at(DAY, 8, 41))


def test_sua_trong_phien_tru_phan_lenh_cu_da_khop(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 9, 14))
    with pytest.raises(NeedBars):
        store.modify(old.id, 26.9, 2_500, at(DAY, 9, 16, 30))
    # Sửa trong phiên: lệnh cũ khớp tới phút sửa rồi đóng ngay, phần chưa khớp mở phong tỏa
    new = store.modify(old.id, 26.9, 2_500, at(DAY, 9, 16, 30), bars=bars(*[(26.8, 26.9, 26.7, 26.8, 10_000)] * 2))
    cur = {o.id: o for o in store.orders()}
    assert (cur[old.id].status, cur[old.id].filled, cur[old.id].reason) == ("partial", 1_000, "modified")
    assert store.balance(at(DAY, 9, 17)).locked == lock(26.9, 1_500)    # chỉ phần còn khớp được của lệnh mới
    day = bars(*[(26.8, 26.9, 26.7, 26.8, 10_000)] * 4)          # 9:15 tới 9:18, mỗi phút khớp tối đa 1.000
    done = {o.id: o for o in store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))}
    assert old.id not in done
    assert (done[new.id].status, done[new.id].filled) == ("filled", 1_500)
    assert all(f.filled_at >= "2026-11-23T09:17" for f in store.fills() if f.order_id == new.id)
    bal = store.balance(at(DAY, 15, 31))
    assert bal.locked == 0 and bal.positions["HPG"].quantity == 2_500


def test_lenh_cu_khop_du_truoc_luc_sua_thi_lenh_moi_khong_khop_them(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 14))
    new = store.modify(old.id, 26.9, 1_000, at(DAY, 9, 16, 30), bars=bars(*[(26.8, 26.9, 26.7, 26.8, 50_000)] * 2))
    assert next(o for o in store.orders() if o.id == old.id).status == "filled"    # đã khớp đủ trước lúc sửa
    day = bars(*[(26.8, 26.9, 26.7, 26.8, 50_000)] * 4)
    done = {o.id: o for o in store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))}
    assert (done[new.id].status, done[new.id].filled, done[new.id].reason) == ("canceled", 0, "filled_before_modify")
    assert store.balance(at(DAY, 15, 31)).positions["HPG"].quantity == 1_000


def test_sua_lenh_ban_giu_co_phieu_theo_phan_lon_hon(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.settle_session(DAY, "HPG", bars((27.2, 27.3, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    t2 = date(2026, 11, 26)
    sell = store.place("HPG", "HOSE", "sell", "LO", 27.5, 1_000, ref_k=27.0, now=at(t2, 13, 30))
    store.modify(sell.id, 27.4, 800, at(t2, 13, 31), bars=bars((27.0, 27.1, 26.9, 27.0, 0), day=t2, start=(13, 30)))
    pos = store.balance(at(t2, 13, 32)).positions["HPG"]
    assert (pos.locked, pos.available) == (800, 200)      # lệnh bán cũ đóng ngay, chỉ lệnh mới phong tỏa 800


# ------------------------------------------------------------------ lệnh đã khớp một phần: chỉ phần còn khớp được mới tính


def test_sua_lenh_mua_da_khop_mot_phan_chi_phong_toa_phan_con_lai(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    fill(store, old, 27.0, 400, at(DAY, 10, 1))
    check = store.check_modify(old.id, 27.05, 1_000, at(DAY, 10, 2))
    assert check.ok and check.lock_vnd == lock(27.05, 600)              # chênh lệch phong tỏa ở hộp Sửa lệnh
    new = store.modify(old.id, 27.05, 1_000, at(DAY, 10, 2), live=True)
    assert (new.quantity, new.filled, new.remaining) == (1_000, 0, 600)     # KL vẫn là tổng muốn có
    bal = store.balance(at(DAY, 10, 3))
    assert bal.locked == lock(27.05, 600)
    assert bal.available_cash == 100_000_000 - lock(27.0, 400) - lock(27.05, 600)
    d = {x["id"]: x for x in _order_dicts(store.orders(), CFG)}[new.id]     # số API trả cho Sổ lệnh, hộp Hủy lệnh
    assert (d["quantity"], d["remaining"], d["lock_vnd"]) == (1_000, 600, lock(27.05, 600))
    assert (d["done"], d["prior_filled"], d["filled"]) == (400, 400, 0)         # đã khớp của cả chuỗi, phần ở lệnh trước
    assert waiting([o for o in store.orders() if o.status == "pending"]) == {"HPG": 600}      # Cân tỷ trọng
    done = fill(store, new, 27.05, 900, at(DAY, 10, 5))
    assert (done.status, done.filled, done.remaining) == ("filled", 600, 0)
    assert store.balance(at(DAY, 10, 6)).positions["HPG"].quantity == 1_000


def test_sua_lenh_mua_gan_het_tien_khong_bi_chan_vi_phan_da_khop(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_600, ref_k=27.10, now=at(DAY, 10, 0))     # 97.345.800 đ
    fill(store, old, 27.0, 3_000, at(DAY, 10, 1))
    # Còn 18.878.500 đ kể cả tiền lệnh cũ phong tỏa: đủ cho 600 cổ phiếu còn lại, không đủ cho cả 3.600
    assert store.check_modify(old.id, 27.1, 3_600, at(DAY, 10, 2)).ok
    over = store.check_modify(old.id, 27.1, 3_700, at(DAY, 10, 2))      # 700 × 27.100 đ + phí = 18.998.455 đ
    assert not over.ok and "tiền khả dụng 18.878.500 đ" in next(c for c in over.checks if c["name"] == "power")["detail"]


def test_sua_hai_lan_lien_tiep_tru_phan_da_khop_cua_ca_chuoi(store):
    a = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    fill(store, a, 27.0, 400, at(DAY, 10, 1))
    b = store.modify(a.id, 27.05, 1_000, at(DAY, 10, 2), live=True)
    b = fill(store, b, 27.05, 200, at(DAY, 10, 3))
    assert (b.filled, b.remaining) == (200, 400)
    assert store.balance(at(DAY, 10, 3)).locked == lock(27.05, 400)
    assert store.check_modify(b.id, 27.1, 1_200, at(DAY, 10, 4)).lock_vnd == lock(27.1, 600)
    c = store.modify(b.id, 27.1, 1_200, at(DAY, 10, 4), live=True)
    assert (c.quantity, c.remaining, c.replaces) == (1_200, 600, b.id)
    assert store.balance(at(DAY, 10, 5)).locked == lock(27.1, 600)
    day = bars(*[(26.8, 26.9, 26.7, 26.8, 50_000)] * 3, start=(10, 5))
    # Xem trước (`--dry-run`) cũng chỉ khớp phần còn lại, như lần chạy thật
    assert [(o.id, r.filled) for o, r in store.preview_session(DAY, "HPG", day)] == [(c.id, 600)]
    done = store.settle_session(DAY, "HPG", day, now=at(DAY, 15, 30))
    assert [(o.id, o.status, o.filled) for o in done] == [(c.id, "filled", 600)]
    bal = store.balance(at(DAY, 15, 31))
    assert bal.locked == 0 and bal.positions["HPG"].quantity == 1_200


def test_sua_lenh_ban_da_khop_mot_phan_chi_giu_co_phieu_con_lai(store):
    t2 = give_shares(store, 1_000)
    old = store.place("HPG", "HOSE", "sell", "LO", 27.5, 1_000, ref_k=27.0, now=at(t2, 13, 30))
    fill(store, old, 27.5, 400, at(t2, 13, 31))
    # Đang giữ 600: giữ tổng 1.000 là bán nốt 600, không phải bán thêm 1.000
    check = store.check_modify(old.id, 27.4, 1_000, at(t2, 13, 32))
    assert check.ok and check.lock_shares == 600
    assert not store.check_modify(old.id, 27.4, 1_100, at(t2, 13, 32)).ok       # 700 > 600: không bán khống
    new = store.modify(old.id, 27.4, 800, at(t2, 13, 32), live=True)
    pos = store.balance(at(t2, 13, 33)).positions["HPG"]
    assert (pos.quantity, pos.locked, pos.available) == (600, 400, 200)
    d = {x["id"]: x for x in _order_dicts(store.orders(), CFG)}[new.id]
    assert (d["remaining"], d["lock_shares"]) == (400, 400)
    new = fill(store, new, 27.4, 100, at(t2, 13, 34))
    last = store.modify(new.id, 27.3, 1_000, at(t2, 13, 35), live=True)         # sửa lần hai: 500 đã khớp của cả chuỗi
    pos = store.balance(at(t2, 13, 36)).positions["HPG"]
    assert (last.remaining, pos.quantity, pos.locked, pos.available) == (500, 500, 500, 0)


def test_sua_lenh_margin_da_khop_mot_phan_chi_phong_toa_von_tu_co_cua_phan_con_lai(store):
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 10, 0), margin=True)
    fill(store, old, 27.0, 1_000, at(DAY, 10, 1))
    own = buy_lock_vnd("LO", 27.1, 2_000, 0, CFG, margin_pct=CFG.margin_ratio_pct)      # 27.100.000 + phí 81.300 đ
    check = store.check_modify(old.id, 27.1, 3_000, at(DAY, 10, 2))
    assert (check.ok, check.lock_vnd, check.margin_vnd) == (True, own, 27_100_000)
    new = store.modify(old.id, 27.1, 3_000, at(DAY, 10, 2), live=True)
    assert new.use_margin and store.balance(at(DAY, 10, 3)).locked == own == 27_181_300
    fill(store, new, 27.1, 3_000, at(DAY, 10, 4))
    bal = store.balance(at(DAY, 10, 5))
    assert (bal.positions["HPG"].quantity, bal.locked, bal.debt) == (3_000, 0, 13_500_000 + 27_100_000)


def test_sua_lenh_ban_trong_phien_kiem_tra_lai_theo_so_da_khop(store):
    """Nến phút khớp 400 ngay lúc sửa: còn giữ 600, lệnh mới bán nốt 600 nên vẫn đạt."""
    t2 = give_shares(store, 1_000)
    old = store.place("HPG", "HOSE", "sell", "LO", 27.0, 1_000, ref_k=27.0, now=at(t2, 13, 30))
    day = bars((27.0, 27.0, 27.0, 27.0, 0), (27.0, 27.1, 27.0, 27.0, 4_000), day=t2, start=(13, 30))
    new = store.modify(old.id, 27.5, 1_000, at(t2, 13, 32), bars=day)
    assert (new.prior_filled, new.remaining) == (400, 600)
    pos = store.balance(at(t2, 13, 33)).positions["HPG"]
    assert (pos.quantity, pos.locked, pos.available) == (600, 600, 0)


def test_sua_trong_phien_kiem_tra_lai_sau_khi_lenh_cu_khop(store, db):
    """Nến phút khớp lệnh cũ ngay lúc sửa: lệnh cũ khớp hết 3.600 giá 27,0 rồi mua thêm 200 giá 25,25 là vượt tiền."""
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 3_600, ref_k=27.10, now=at(DAY, 9, 14))
    day = bars(*[(27.0, 27.0, 25.2, 26.8, 50_000)] * 2)
    assert store.check_modify(old.id, 25.25, 3_800, at(DAY, 9, 16, 30)).ok      # chưa biết lệnh cũ khớp: 3.800 × 25,25 đủ tiền

    def notices() -> int:
        with db.connect() as c:
            return int(c.execute("SELECT COUNT(*) FROM user_notifications WHERE user_key = 'lan'").fetchone()[0])

    ledger, sent = store.ledger(), notices()
    with pytest.raises(OrderRejected) as err:
        store.modify(old.id, 25.25, 3_800, at(DAY, 9, 16, 30), bars=day)
    assert [c["name"] for c in err.value.check.checks if c["status"] == "fail"] == ["power"]
    assert [(o.id, o.status, o.filled, o.canceled_at) for o in store.orders()] == [(old.id, "pending", 0, None)]
    assert store.fills() == [] and store.balance(at(DAY, 9, 17)).locked == lock(27.0, 3_600)     # không ghi gì
    assert (store.ledger(), notices()) == (ledger, sent)
    store.modify(old.id, 25.25, 3_700, at(DAY, 9, 16, 30), bars=day)            # thêm 100: 2.528.788 đ, còn đủ
    assert store.balance(at(DAY, 9, 17)).free_cash == 2_654_200 - 2_528_788     # tiền mặt trừ phong tỏa, không chặn ở 0


def test_tong_khong_lon_hon_phan_da_khop_thi_khong_sua_duoc(store):
    """Đã khớp 400, sửa tổng thành 400 hay 300: không còn gì để khớp, phải hủy lệnh chứ không phải sửa."""
    a = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    fill(store, a, 27.0, 400, at(DAY, 10, 1))
    for total in (400, 300):
        with pytest.raises(ModifyError, match="lớn hơn 400 cổ phiếu đã khớp.*mua thêm thì hủy lệnh"):
            store.check_modify(a.id, 27.05, total, at(DAY, 10, 2))
        with pytest.raises(ModifyError, match="lớn hơn 400 cổ phiếu đã khớp"):
            store.modify(a.id, 27.05, total, at(DAY, 10, 2), live=True)
    assert [(o.id, o.status, o.filled, o.canceled_at) for o in store.orders()] == [(a.id, "pending", 400, None)]
    b = store.modify(a.id, 27.05, 500, at(DAY, 10, 2), live=True)       # thêm một lô thì được
    assert (b.prior_filled, b.remaining) == (400, 100)
    with pytest.raises(ModifyError, match="lớn hơn 400 cổ phiếu đã khớp"):      # lệnh mới chưa khớp, lệnh trước đã khớp 400
        store.check_modify(b.id, 27.1, 400, at(DAY, 10, 3))


def test_lenh_ban_tong_khong_lon_hon_phan_da_khop_thi_khong_sua_duoc(store):
    t2 = give_shares(store, 1_000)
    o = store.place("HPG", "HOSE", "sell", "LO", 27.5, 1_000, ref_k=27.0, now=at(t2, 13, 30))
    fill(store, o, 27.5, 400, at(t2, 13, 31))
    with pytest.raises(ModifyError, match="bán thêm thì hủy lệnh"):
        store.check_modify(o.id, 27.4, 400, at(t2, 13, 32))


@pytest.mark.parametrize("total", [1_000, 800])
def test_lenh_cu_khop_du_luc_sua_roi_luong_tick_nhan_lenh_moi(store, db, total):
    """Nến phút khớp hết lệnh cũ ngay lúc sửa, rồi luồng tick nhận lệnh mới: đóng với lý do như job sau phiên, không phải
    "Khớp hết" với 0 cổ phiếu và tin Khớp toàn bộ."""
    old = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 14))
    new = store.modify(old.id, 26.9, total, at(DAY, 9, 16, 30), bars=bars(*[(26.8, 26.9, 26.7, 26.8, 50_000)] * 2))
    assert (new.status, new.prior_filled, new.remaining) == ("pending", 1_000, 0)
    after = store.apply_live(new.id, [], at(DAY, 9, 17), covered=at(DAY, 9, 17))
    assert (after.status, after.filled, after.reason) == ("canceled", 0, "filled_before_modify")
    with db.connect() as c:
        titles = [r[0] for r in c.execute("SELECT title FROM user_notifications WHERE user_key = 'lan' "
                                          "AND dedupe_key LIKE ?", (f"order:{new.id}:%",)).fetchall()]
    assert titles == ["Lệnh đã sửa"]
    assert store.balance(at(DAY, 9, 18)).positions["HPG"].quantity == 1_000


def test_lenh_cu_chua_chot_thi_phong_toa_theo_truong_hop_ton_tien_nhat(store, db):
    """Dữ liệu trước khi lệnh cũ đóng ngay lúc sửa: hai lệnh cùng chờ. Lệnh cũ có thể khớp hết rồi lệnh mới mua phần tăng
    thêm, hoặc lệnh cũ không khớp gì: phong tỏa đủ cho trường hợp tốn hơn."""
    def reopen(oid: int) -> None:
        with db.connect() as c:
            c.execute("UPDATE paper_orders SET status = 'pending', closed_at = NULL, reason = NULL WHERE id = ?", (oid,))

    a = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 10, 0))
    fill(store, a, 27.0, 400, at(DAY, 10, 1))
    b = store.modify(a.id, 26.0, 1_300, at(DAY, 10, 2), live=True)
    reopen(a.id)
    assert store.balance(at(DAY, 10, 3)).locked == lock(27.0, 600) + lock(26.0, 300)       # hơn 900 × 26,0
    assert store.apply_live(b.id, [Fill(at(DAY, 10, 3), 26.0, 100)], at(DAY, 10, 3)) is None    # chờ lệnh cũ chốt
    x = store.place("SSI", "HOSE", "buy", "LO", 30.0, 1_000, ref_k=30.0, now=at(DAY, 10, 4))
    store.modify(x.id, 31.0, 600, at(DAY, 10, 5), live=True)
    before = store.balance(at(DAY, 10, 6)).locked - lock(31.0, 600)
    reopen(x.id)
    assert store.balance(at(DAY, 10, 6)).locked - before == lock(30.0, 1_000)              # hơn 600 × 31,0


def test_khong_sua_duoc(store):
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    with pytest.raises(ModifyError, match="chưa đổi"):
        store.modify(o.id, 27.0, 1_000, at(DAY, 8, 31))
    with pytest.raises(OrderNotFound):
        store.for_user("minh").modify(o.id, 26.0, 1_000, at(DAY, 8, 31))
    new = store.modify(o.id, 26.0, 1_000, at(DAY, 8, 32))
    with pytest.raises(ModifyError, match="đã sửa"):
        store.modify(o.id, 25.0, 1_000, at(DAY, 8, 33))           # lệnh cũ đã thay bằng lệnh mới
    with pytest.raises(ModifyError, match="Phiên của lệnh đã đóng"):
        store.modify(new.id, 25.5, 1_000, at(DAY, 15, 10))        # sau giờ đóng cửa, chờ khớp sau phiên
    ato = store.place("HPG", "HOSE", "buy", "ATO", None, 100, ref_k=27.10, now=at(DAY, 8, 34))
    with pytest.raises(ModifyError, match="Chỉ sửa được lệnh LO"):
        store.modify(ato.id, 27.0, 100, at(DAY, 8, 35))
    store.settle_session(DAY, "HPG", bars((27.2, 27.3, 25.0, 27.0, 50_000)), now=at(DAY, 15, 30))
    with pytest.raises(ModifyError, match="đã khớp xong"):
        store.modify(new.id, 25.5, 1_000, at(DAY, 15, 40))


def test_api_kiem_tra_roi_sua_lenh(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100}).json()
    path = f"/api/paper/orders/{o['id']}/modify"
    r = c.post(f"{path}/check", json={"price": ref, "quantity": 150}).json()
    assert not r["ok"] and "lot" in {x["name"] for x in r["checks"] if x["status"] == "fail"}
    assert c.post(path, json={"price": ref, "quantity": 200}).status_code == 422          # thiếu confirm
    new = c.post(path, json={"price": ref, "quantity": 200, "confirm": True})
    assert new.status_code == 201 and new.json()["replaces"] == o["id"] and new.json()["quantity"] == 200
    orders = {x["id"]: x for x in c.get("/api/paper").json()["orders"]}
    assert orders[o["id"]]["replaced_by"] == new.json()["id"] and orders[o["id"]]["reason"] == "modified"
    assert c.post(path, json={"price": ref, "quantity": 300, "confirm": True}).status_code == 409
    new_user(c, mailer, "minh@vidu.vn")
    assert c.post(f"/api/paper/orders/{new.json()['id']}/modify",
                  json={"price": ref, "quantity": 300, "confirm": True}).status_code == 404


def test_api_tong_khong_lon_hon_phan_da_khop_tra_409(tmp_path, db_url, db):
    c, _ = client(tmp_path, db_url, now=at(DAY, 9, 20))
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 1_000}).json()
    PaperStore(db, "job", CFG, load_holidays()).apply_live(o["id"], [Fill(at(DAY, 9, 21), ref, 400)], at(DAY, 9, 21))
    path = f"/api/paper/orders/{o['id']}/modify"
    body = {"price": ref, "quantity": 400}
    for r in (c.post(f"{path}/check", json=body), c.post(path, json={**body, "confirm": True})):
        assert r.status_code == 409 and "400 cổ phiếu đã khớp" in r.json()["detail"]
    assert [(x["id"], x["status"], x["filled"]) for x in c.get("/api/paper").json()["orders"]] == [(o["id"], "pending", 400)]


def test_api_sua_trong_phien_khong_con_du_tien_tra_422_va_giu_lenh(tmp_path, db_url):
    c, _ = client(tmp_path, db_url, now=at(DAY, 9, 14))
    q = c.get("/api/paper/quote/DEMO").json()
    ref, floor = q["ref"], q["floor"]
    old = 100_000_000 * 10_000 // (to_vnd(ref) * 10_015) // 100 * 100           # KL tối đa ở giá tham chiếu, gồm phí 0,15%
    total = 100_000_000 * 10_000 // (to_vnd(floor) * 10_015) // 100 * 100       # KL tối đa ở giá sàn
    assert total > old
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": old}).json()
    before = c.get("/api/paper").json()
    c.app.state.paper_minutes = lambda sym, day: [MinuteBar(at(DAY, 9, 15 + i), ref, ref, floor, ref, 90_000_000) for i in range(5)]
    c.app.state.paper_clock = lambda: at(DAY, 9, 20)
    path = f"/api/paper/orders/{o['id']}/modify"
    assert c.post(f"{path}/check", json={"price": floor, "quantity": total}).json()["ok"]
    r = c.post(path, json={"price": floor, "quantity": total, "confirm": True})
    assert r.status_code == 422 and "tiền khả dụng" in r.json()["detail"]
    after = c.get("/api/paper").json()
    assert (after["cash"], after["locked"]) == (before["cash"], before["locked"])
    assert [(x["id"], x["status"], x["filled"], x["prior_filled"]) for x in after["orders"]] == [(o["id"], "pending", 0, 0)]
