"""Sửa lệnh ở Đầu tư giả lập (#85, docs/paper-trading.md#sửa-lệnh): hủy phần chưa khớp của lệnh cũ, đặt lệnh mới từ lúc
sửa; khối lượng mới là tổng, trừ phần lệnh cũ đã khớp trước lúc sửa."""
from __future__ import annotations

from datetime import date

import pytest

from tests.test_accounts import new_user
from tests.test_paper_api import client, demo_ref
from tests.test_paper_store import CFG, DAY, at, bars
from wyckoff.paper.calendar import load_holidays
from wyckoff.paper.rules import buy_lock_vnd
from wyckoff.paper.store import ModifyError, NeedBars, OrderNotFound, OrderRejected, PaperStore


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def lock(price: float, qty: int) -> int:
    return buy_lock_vnd("LO", price, qty, 0, CFG)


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
    assert store.balance(at(DAY, 9, 17)).locked == lock(26.9, 2_500)    # chỉ lệnh mới còn phong tỏa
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

