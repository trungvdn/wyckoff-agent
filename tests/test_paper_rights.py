"""Điều chỉnh quyền cho tài khoản ảo (#86 bước 2): mốc giá, bù tiền, chạy lặp, người mua ngày không hưởng quyền."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.rights import adjustment, apply_rights
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore

CFG = PaperConfig()
DAY = date(2026, 11, 23)       # thứ Hai; 24/11 nghỉ nên phiên sau là 25/11
EX = date(2026, 11, 25)


def at(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def bars(day: date, *rows):
    t0 = at(day, 9, 15)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


def buy(store: PaperStore, day: date, price: float, qty: int = 1_000) -> None:
    store.place("HPG", "HOSE", "buy", "LO", price, qty, ref_k=price, now=at(day, 8, 30))
    store.settle_session(day, "HPG", bars(day, (price, price + 0.1, price - 0.1, price, 50_000)), now=at(day, 15, 30))


def test_nguong_dieu_chinh():
    assert adjustment(27.0, 24.3) and adjustment(27.0, 28.0)
    assert not adjustment(27.0, 26.95)          # lệch 0,19%: sửa số liệu nhỏ


def test_bu_tien_khi_cache_ha_gia_phien_truoc(store):
    buy(store, DAY, 27.0)
    cache = {"HPG": [(date(2026, 11, 20), 26.5), (DAY, 27.0)]}
    first = apply_rights(store, lambda s: cache[s], at(DAY, 16, 40))
    assert [(r.symbol, r.ex_day) for r in first] == [("HPG", None)]          # lần đầu chỉ ghi mốc
    buy(store.for_user("minh"), EX, 24.5)      # mua đúng ngày không hưởng quyền: không được bù
    cache["HPG"] = [(date(2026, 11, 20), 23.85), (DAY, 24.3), (EX, 24.5)]    # cổ tức cổ phiếu 10%: giá cũ x 0,9
    res = apply_rights(store, lambda s: cache[s], at(EX, 16, 40))
    assert (res[0].ex_day, res[0].mark_k, res[0].adjusted_k, res[0].accounts) == (EX, 27.0, 24.3, 1)
    assert res[0].amount_vnd == 2_700_000
    rows = store.ledger()
    assert rows[-1] == {"at": "2026-11-25T15:00:00+07:00", "kind": "rights", "amount": 2_700_000, "order_id": None,
                        "fill_id": None, "symbol": "HPG", "side": None, "quantity": None, "price": None,
                        "margin_symbol": None}
    bought = next(r for r in rows if r["kind"] == "buy")   # dòng của lần khớp kèm mã, chiều, KL, giá cho cột Chi tiết
    assert (bought["symbol"], bought["side"], bought["quantity"]) == ("HPG", "buy", 1_000) and bought["price"] > 0
    bal = store.balance(at(EX, 17, 0))
    assert bal.cash == 100_000_000 - 27_040_500 + 2_700_000
    assert bal.positions["HPG"].cost_vnd == 27_040_500 - 2_700_000      # lãi lỗ chưa chốt không lệch vì quyền
    assert store.for_user("minh").rights() == []
    assert store.rights()[0]["quantity"] == 1_000
    again = apply_rights(store, lambda s: cache[s], at(EX, 17, 0))       # chạy lặp không bù hai lần
    assert again[0].accounts == 0 and len([r for r in store.ledger() if r["kind"] == "rights"]) == 1


def test_thu_khong_ghi(store):
    buy(store, DAY, 27.0)
    cache = {"HPG": [(DAY, 27.0)]}
    apply_rights(store, lambda s: cache[s], at(DAY, 16, 40))
    cache["HPG"] = [(DAY, 13.5), (EX, 13.6)]                              # chia tách 1:2
    res = apply_rights(store, lambda s: cache[s], at(EX, 16, 40), dry_run=True)
    assert res[0].amount_vnd == 13_500_000 and store.rights() == []
    assert store.last_mark("HPG", date(2026, 12, 31))[0] == DAY          # dry-run không ghi mốc mới


def test_thieu_moc_phien_truoc_thi_khong_doan(store):
    buy(store, DAY, 27.0)
    cache = {"HPG": [(date(2026, 11, 20), 26.5)]}
    apply_rights(store, lambda s: cache[s], at(DAY, 9, 0))               # mốc 20/11, job không chạy sau phiên 23/11
    cache["HPG"] = [(date(2026, 11, 20), 23.85), (DAY, 24.3), (EX, 24.5)]
    res = apply_rights(store, lambda s: cache[s], at(EX, 16, 40))
    assert res[0].ex_day is None and "thiếu mốc" in res[0].note
    assert store.rights() == []


def test_dat_lenh_ban_sau_ngay_khong_huong_quyen_van_duoc_bu(store):
    buy(store, DAY, 27.0)
    cache = {"HPG": [(DAY, 27.0)]}
    apply_rights(store, lambda s: cache[s], at(DAY, 16, 40))
    store.place("HPG", "HOSE", "sell", "LO", 27.0, 1_000, ref_k=27.0, now=at(date(2026, 11, 26), 13, 30))
    cache["HPG"] = [(DAY, 24.3), (EX, 24.5)]
    apply_rights(store, lambda s: cache[s], at(EX, 16, 40))
    assert store.rights()[0]["amount"] == 2_700_000                       # còn giữ cuối phiên 23/11 thì được bù
