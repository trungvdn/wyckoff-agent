"""Đối chiếu khớp lệnh giả lập với bộ mẫu tính tay `tests/data/paper_golden.json` (beta kín 1.3).

Ba bên phải cùng ra một số: bộ mẫu (người soạn tính bằng tay theo tài liệu), `PaperStore` (code chạy thật) và
`wyckoff/paper/reference.py` (bản tính độc lập viết lại từ tài liệu). Sai lệch một đồng cũng làm test đỏ.
"""
from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta
from pathlib import Path

import pytest

from wyckoff.paper import reference as ref
from wyckoff.paper.calendar import TZ, load_holidays, session_for, settle_at
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.rights import apply_rights
from wyckoff.paper.rules import pct_of, price_band
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore

GOLD = json.loads((Path(__file__).parent / "data" / "paper_golden.json").read_text(encoding="utf-8"))
CFG = PaperConfig()
HOLIDAYS = load_holidays()


def stamp(day: str, hhmm: str) -> datetime:
    h, m = hhmm.split(":")
    return datetime.combine(date.fromisoformat(day), time(int(h), int(m)), TZ)


def minute_bars(day: str, start: str, rows: list[list[float]]) -> list[MinuteBar]:
    t0 = stamp(day, start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r[:4], int(r[4])) for i, r in enumerate(rows)]


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, HOLIDAYS)


@pytest.mark.parametrize("case", GOLD["orders"], ids=lambda c: c["id"])
def test_lenh_khop_dung_bo_mau_tinh_tay(store, case):
    day, exp = case["day"], case["expect"]
    bars = minute_bars(day, case["start"], case["bars"])
    placed = stamp(day, case["placed"])
    order = store.place(case["symbol"], case["exchange"], case["side"], case["kind"], case["price"], case["qty"],
                        ref_k=case["ref"], now=placed)
    assert store.balance(placed + timedelta(minutes=1)).locked == exp["lock_vnd"]
    assert order.limit_price is None
    done = store.settle_session(date.fromisoformat(day), case["symbol"], bars, now=stamp(day, "15:30"))
    assert [(o.id, o.status, o.reason) for o in done] == [(order.id, exp["status"], exp["reason"])]
    fills = store.fills()
    assert [(f.filled_at[11:16], f.price, f.quantity) for f in fills] == [(t, p, q) for t, p, q in exp["fills"]]
    assert [f.value for f in fills] == exp["values"]
    assert [f.fee for f in fills] == exp["fees"]
    assert [f.tax for f in fills] == exp["taxes"]
    assert done[0].limit_price == exp.get("limit")                            # chỉ lệnh MTL có giá LO sau khi chuyển
    if exp["available_at"]:
        assert {f.available_at[:16] for f in fills} == {exp["available_at"]}
    bal = store.balance(stamp(day, "15:31"))
    assert bal.cash == exp["cash_after"] and bal.locked == 0
    assert sum(r["amount"] for r in store.ledger()) == exp["cash_after"]       # sổ cái cộng ra đúng tiền mặt


@pytest.mark.parametrize("case", GOLD["orders"], ids=lambda c: c["id"])
def test_ban_tinh_doc_lap_ra_cung_so_voi_bo_mau(case):
    exp = case["expect"]
    ceiling = max(ref.band_vnd(ref.vnd(case["ref"]), case["exchange"])[1], 0) / 1000
    floor = ref.band_vnd(ref.vnd(case["ref"]), case["exchange"])[0] / 1000
    bars = ref.to_bars(minute_bars(case["day"], case["start"], case["bars"]))
    res = ref.match(case["side"], case["kind"], case["price"], case["qty"], bars, not_before=stamp(case["day"], "09:00"),
                    floor_k=floor, ceiling_k=ceiling, exchange=case["exchange"])
    assert [(f.at.strftime("%H:%M"), f.price_vnd, f.quantity) for f in res.fills] == \
           [(t, round(p * 1000), q) for t, p, q in exp["fills"]]
    assert res.limit_vnd == (round(exp["limit"] * 1000) if "limit" in exp else None)
    for f, value, fee in zip(res.fills, exp["values"], exp["fees"]):
        assert f.value == value and ref.fee_tax(case["side"], f.value, 0.15, 0.1)[0] == fee
    if exp["reason"] == "locked":
        assert res.reason == "locked"
    # lock_vnd: giá trị theo giá đặt (hoặc giá trần với MTL, ATO, ATC) cộng phí
    px = case["price"] if case["kind"] == "LO" else ceiling
    lock = ref.vnd(px) * case["qty"]
    assert lock + ref.pct_of(lock, 0.15) == exp["lock_vnd"]


def test_mua_roi_ban_sau_t2_thue_chi_o_chieu_ban(store):
    t = GOLD["round_trip"]
    b, s, exp = t["buy"], t["sell"], t["expect"]
    store.place("HPG", "HOSE", "buy", "LO", b["price"], b["qty"], ref_k=b["ref"], now=stamp(b["day"], b["placed"]))
    store.settle_session(date.fromisoformat(b["day"]), "HPG", minute_bars(b["day"], b["start"], b["bars"]),
                         now=stamp(b["day"], "15:30"))
    store.place("HPG", "HOSE", "sell", "LO", s["price"], s["qty"], ref_k=s["ref"], now=stamp(s["day"], s["placed"]))
    store.settle_session(date.fromisoformat(s["day"]), "HPG", minute_bars(s["day"], s["start"], s["bars"]),
                         now=stamp(s["day"], "15:30"))
    sell = [f for f in store.fills() if f.side == "sell"]
    assert [(f.filled_at[11:16], f.price, f.quantity) for f in sell] == [tuple(exp["sell_fill"])]
    f = sell[0]
    assert (f.value, f.fee, f.tax) == (exp["sell_value"], exp["sell_fee"], exp["sell_tax"])
    assert f.value - f.fee - f.tax == exp["sell_net"]
    assert f.available_at[:16] == exp["sell_available_at"]
    bal = store.balance(stamp(s["day"], "15:31"))
    assert bal.cash == exp["cash_after"]
    assert bal.positions["HPG"].realized_vnd == exp["realized"]
    assert ref.net_cash("sell", f.value, 0.15, 0.1) == exp["sell_net"]
    assert -ref.net_cash("buy", 27_000_000, 0.15, 0.1) == exp["buy_cost"]


@pytest.mark.parametrize("row", GOLD["bands"], ids=lambda r: f"{r['exchange']}-{r['ref']}")
def test_tran_san_theo_bo_mau(row):
    assert price_band(row["ref"], row["exchange"]) == (row["floor"], row["ceiling"])
    floor, ceiling = ref.band_vnd(ref.vnd(row["ref"]), row["exchange"])
    assert (floor / 1000, ceiling / 1000) == (row["floor"], row["ceiling"])


@pytest.mark.parametrize("row", GOLD["fees"], ids=lambda r: str(r["value"]))
def test_phi_thue_lam_tron_nua_dong_len(row):
    assert pct_of(row["value"], CFG.fee_pct) == row["fee"] == ref.pct_of(row["value"], 0.15)
    assert pct_of(row["value"], CFG.sell_tax_pct) == row["tax"] == ref.pct_of(row["value"], 0.1)


@pytest.mark.parametrize("row", GOLD["settle"], ids=lambda r: r["trade_day"])
def test_t_cong_2_theo_ngay_giao_dich(row):
    d = date.fromisoformat(row["trade_day"])
    got = settle_at(d, HOLIDAYS, days=CFG.settle_days, at=CFG.settle_clock)
    assert got.date().isoformat() == row["settle_day"] and (got.hour, got.minute) == (13, 0)
    assert ref.settle_day(d, HOLIDAYS).isoformat() == row["settle_day"]


@pytest.mark.parametrize("row", GOLD["sessions"], ids=lambda r: f"{r['placed']}-{r['kind']}")
def test_phien_ap_dung_cua_lenh(row):
    s = session_for(datetime.fromisoformat(row["placed"]).replace(tzinfo=TZ), row["exchange"], row["kind"], HOLIDAYS)
    assert (s.day.isoformat(), s.not_before.replace(tzinfo=None).isoformat()) == (row["day"], row["not_before"])


@pytest.mark.parametrize("row", GOLD["rights"], ids=lambda r: r["title"])
def test_tien_bu_quyen(row):
    assert ref.rights_amount(row["quantity"], row["mark"], row["adjusted"]) == row["amount"]
    assert round(row["quantity"] * (row["mark"] - row["adjusted"]) * 1000) == row["amount"]


def test_quyen_ghi_so_cai_dung_so_tien_tinh_tay(store):
    """Mua 500 HPG ngày 23/11 giá 27,0; cache hạ giá phiên 23/11 từ 27,0 xuống 26,0 (cổ tức tiền 1.000 đ/cp) ->
    ngày 25/11 bù 500 x 1.000 = 500.000 đ vào sổ cái, vốn ban đầu 100.000.000 - 13.520.250 + 500.000."""
    day, ex = date(2026, 11, 23), date(2026, 11, 25)
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 500, ref_k=27.1, now=stamp("2026-11-23", "08:30"))
    store.settle_session(day, "HPG", minute_bars("2026-11-23", "09:15", [[27.2, 27.3, 26.9, 27.0, 50000]]),
                         now=stamp("2026-11-23", "15:30"))
    cache = {"HPG": [(date(2026, 11, 20), 26.5), (day, 27.0)]}
    apply_rights(store, lambda s: cache[s], stamp("2026-11-23", "16:40"))                  # ghi mốc
    cache["HPG"] = [(date(2026, 11, 20), 25.5), (day, 26.0), (ex, 26.2)]
    res = apply_rights(store, lambda s: cache[s], stamp("2026-11-25", "16:40"))
    assert (res[0].ex_day, res[0].amount_vnd) == (ex, 500_000)
    assert store.balance(stamp("2026-11-25", "17:00")).cash == 100_000_000 - 13_520_250 + 500_000


# `compare_order` (dùng bởi scripts/paper_verify.py) trên dữ liệu thật của sổ cái ---------------------------------------

def _stored(store, case):
    """Đặt, chốt một lệnh của bộ mẫu rồi trả (dòng lệnh, các lần khớp, nến) đúng dạng script đọc từ database."""
    day = case["day"]
    bars = minute_bars(day, case["start"], case["bars"])
    store.place(case["symbol"], case["exchange"], case["side"], case["kind"], case["price"], case["qty"],
                ref_k=case["ref"], now=stamp(day, case["placed"]))
    store.settle_session(date.fromisoformat(day), case["symbol"], bars, now=stamp(day, "15:30"))
    o = store.orders()[0]
    row = {"side": o.side, "kind": o.kind, "price": o.price, "quantity": o.quantity, "floor_price": o.floor_price,
           "ceiling_price": o.ceiling_price, "session_date": o.session_date, "not_before": datetime.fromisoformat(o.not_before),
           "exchange": o.exchange, "limit_price": o.limit_price}
    fills = [{"quantity": f.quantity, "price": f.price, "value": f.value, "fee": f.fee, "tax": f.tax,
              "filled_at": datetime.fromisoformat(f.filled_at), "available_at": datetime.fromisoformat(f.available_at)}
             for f in store.fills()]
    return row, fills, bars


@pytest.mark.parametrize("case", GOLD["orders"], ids=lambda c: c["id"])
def test_compare_order_khong_lech_tren_so_cai_that(store, case):
    row, fills, bars = _stored(store, case)
    assert ref.compare_order(row, fills, bars, holidays=HOLIDAYS) == []


def test_khop_sau_phien_hai_ban_tinh_khop_nhau_va_gia_nam_trong_nen():
    """500 phiên ngẫu nhiên có hạt giống: `match_order` và bản độc lập ra cùng từng lần khớp; giá khớp luôn là giá có thật
    trong phút đó (giữa thấp nhất và cao nhất của nến)."""
    import random
    from wyckoff.paper.matching import OrderSpec, match_order
    t0, seen = stamp("2026-12-29", "09:30"), 0
    for seed in range(500):
        rng = random.Random(seed)
        side, kind, resting = rng.choice(["buy", "sell"]), rng.choice(["LO", "LO", "MTL"]), rng.random() < 0.5
        price = None if kind == "MTL" else rng.choice([25.25, 26.8, 26.9, 27.0, 27.1, 27.2, 28.95])
        rows = []
        for _ in range(rng.randint(1, 12)):
            o, h, l, c = (rng.randrange(2670, 2735, 5) / 100 for _ in range(4))
            rows.append([o, max(o, h, l, c), min(o, h, l, c), c, rng.choice([900, 3000, 8000, 20000])])
        bars = minute_bars("2026-12-29", "09:30", rows)
        qty = rng.choice([500, 1000, 3000])
        got = match_order(OrderSpec(side, kind, price, qty, t0, resting=resting, exchange="HOSE"), bars, floor_k=25.25,
                          ceiling_k=28.95, cfg=CFG)
        want = ref.match(side, kind, price, qty, ref.to_bars(bars), not_before=t0, floor_k=25.25, ceiling_k=28.95,
                         resting=resting)
        assert [(f.at, ref.vnd(f.price_k), f.quantity) for f in got.fills] == \
               [(f.at, f.price_vnd, f.quantity) for f in want.fills], f"seed {seed}"
        by_minute = {b.at: b for b in bars}
        assert all(by_minute[f.at].low <= f.price_k <= by_minute[f.at].high for f in got.fills), f"seed {seed}"
        seen += len(got.fills)
    assert seen > 500


def test_lenh_da_ghi_so_truoc_ngay_doi_quy_tac_doi_chieu_theo_quy_tac_cu(store):
    """S13 với phiên trước `OPEN_RULE_FROM`: sổ ghi theo quy tắc mới thì lệch, ghi phần chờ ở giá đặt 11,0 thì khớp."""
    case = next(c for c in GOLD["orders"] if c["id"] == "S13")
    row, fills, bars = _stored(store, case)
    old = {**row, "session_date": "2026-12-28"}
    assert ref.compare_order(old, fills, bars, holidays=HOLIDAYS)[0].startswith("lần khớp:")
    price = [(ref.vnd(f.price_vnd / 1000), f.quantity) for f in ref.match(
        "buy", "LO", 11.0, 2500, ref.to_bars(bars), not_before=row["not_before"], floor_k=9.58, ceiling_k=11.0,
        open_rule=False).fills]
    assert price == [(10250, 500), (11000, 1000), (11000, 800), (11000, 200)]


def test_compare_order_bat_duoc_gia_lo_cua_lenh_mtl_sai(store):
    case = next(c for c in GOLD["orders"] if c["id"] == "S10")
    row, fills, bars = _stored(store, case)
    assert ref.compare_order({**row, "limit_price": 27.1}, fills, bars, holidays=HOLIDAYS) == \
        ["giá LO sau khi chuyển: lưu 27100, tính lại 27050"]
    assert ref.compare_order({**row, "limit_price": None}, fills, bars, holidays=HOLIDAYS) == \
        ["giá LO sau khi chuyển: lưu None, tính lại 27050"]


def test_compare_order_bat_duoc_tung_loai_lech(store):
    case = GOLD["orders"][3]       # S04: ba lần khớp
    row, fills, bars = _stored(store, case)
    bad_fee = [dict(f) for f in fills]
    bad_fee[1]["fee"] += 1
    assert ref.compare_order(row, bad_fee, bars, holidays=HOLIDAYS) == ["phí lần khớp 09:16: lưu 42001, tính lại 42000"]
    bad_price = [dict(f) for f in fills]
    bad_price[0]["price"] = 28.0
    assert "lần khớp:" in ref.compare_order(row, bad_price, bars, holidays=HOLIDAYS)[0]
    bad_due = [dict(f, available_at=f["available_at"] + timedelta(days=1)) for f in fills]
    assert all("mốc T+2" in d for d in ref.compare_order(row, bad_due, bars, holidays=HOLIDAYS))
    assert ref.compare_order(row, fills[:2], bars, holidays=HOLIDAYS)           # thiếu một lần khớp


def test_script_bo_qua_lenh_khong_doi_chieu_duoc():
    import importlib.util
    spec = importlib.util.spec_from_file_location("paper_verify", Path(__file__).parents[1] / "scripts" / "paper_verify.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    base = {"replaces": None, "replaced": 0, "canceled_at": None, "live_until": None, "reason": None}
    assert mod.skip_reason(base) is None
    assert mod.skip_reason({**base, "replaces": 5}) == "modified" and mod.skip_reason({**base, "replaced": 1}) == "modified"
    assert mod.skip_reason({**base, "canceled_at": "x"}) == "canceled"
    assert mod.skip_reason({**base, "live_until": "x"}) == "live"
    assert mod.skip_reason({**base, "reason": "no_data"}) == "no_data"
    assert mod.skip_reason({**base, "reason": "contest_end"}) == mod.skip_reason({**base, "reason": "contest_left"}) == "contest"


# Khớp trong phiên theo tick (WYCKOFF_PAPER_LIVE=1): bộ mẫu tính tay, LiveMatcher và bản độc lập ------------------------

def _ticks(day: str, rows):
    return [ref.Tick(stamp(day, r[0][:5]).replace(second=int(r[0][6:8])), r[1], r[2], r[3]) for r in rows]


def _run_live_matcher(case):
    from wyckoff.paper.live import LiveMatcher, LiveOrder
    day = "2026-11-23"
    m = LiveMatcher(CFG)
    m.sync([LiveOrder(1, "HPG", case["side"], case["limit"], case["qty"], stamp(day, case["since"][:5]), case["floor"],
                      case["ceiling"], exchange="HOSE")])
    out, low, high = [], None, None
    for t in _ticks(day, [[r[0], r[1], r[2], r[3]] for r in case["ticks"]]):
        low = t.price if low is None else min(low, t.price)
        high = t.price if high is None else max(high, t.price)
        out += m.on_trade("HPG", t.price, t.qty, t.at, volume=t.volume, low=low, high=high)
    assert (m.converted[1][0] if case["limit"] is None else None) == case.get("limit_after")
    return [(f.fill.at.strftime("%H:%M:%S"), f.fill.price_k, f.fill.quantity) for f in out]


@pytest.mark.parametrize("case", GOLD["live"], ids=lambda c: c["id"])
def test_khop_trong_phien_dung_bo_mau_tinh_tay(case):
    want = [tuple(x) for x in case["expect"]]
    assert _run_live_matcher(case) == want
    got = ref.replay_order(case["side"], case["limit"], case["qty"], _ticks("2026-11-23", case["ticks"]),
                           since=stamp("2026-11-23", case["since"][:5]), floor_k=case["floor"], ceiling_k=case["ceiling"])
    assert [(f.at.strftime("%H:%M:%S"), f.price_vnd / 1000, f.quantity) for f in got.fills] == want
    assert got.limit_vnd == (round(case["limit_after"] * 1000) if case["limit"] is None else None)


def test_khop_trong_phien_bo_mau_va_ban_doc_lap_khop_tren_du_lieu_ngau_nhien():
    """500 ngày giả lập có hạt giống cố định: lệnh mua, bán ngẫu nhiên, lệnh khớp lặp, lẻ, chạm trần sàn. LiveMatcher
    và bản tính độc lập phải ra cùng từng lần khớp (giờ, giá, khối lượng)."""
    import random
    from wyckoff.paper.live import LiveMatcher, LiveOrder
    for seed in range(500):
        rng = random.Random(seed)
        side = rng.choice(["buy", "sell"])
        limit = round(rng.choice(range(2680, 2720, 5)) / 100, 2)               # 26,80 – 27,15, bước 0,05
        if seed % 3 == 0:
            limit = None                                                       # một phần ba là lệnh thị trường MTL
        qty = rng.choice([100, 300, 500, 1000, 2000])
        floor, ceiling = 25.25, 28.95
        t0 = stamp("2026-11-23", "09:30")
        vol, ticks = 0.0, []
        for i in range(rng.randint(5, 60)):
            vol += rng.choice([0, 0, 50, 120, 300, 1000, 5000]) if rng.random() < 0.1 else rng.choice([50, 120, 300, 1000, 5000, 20000])
            price = round(rng.choice(range(2670, 2730, 5)) / 100, 2)
            if rng.random() < 0.03:
                price = ceiling if side == "buy" else floor
            ticks.append(ref.Tick(t0 + timedelta(seconds=i * 3), price, float(rng.choice([50, 120, 300, 1000, 5000])), vol))
        since = t0 + timedelta(seconds=rng.choice([0, 0, 15]))
        m = LiveMatcher(CFG)
        m.sync([LiveOrder(1, "HPG", side, limit, qty, since, floor, ceiling, exchange="HOSE")])
        got, low, high = [], None, None
        for t in ticks:
            low = t.price if low is None else min(low, t.price)
            high = t.price if high is None else max(high, t.price)
            got += m.on_trade("HPG", t.price, t.qty, t.at, volume=t.volume, low=low, high=high)
        res = ref.replay_order(side, limit, qty, ticks, since=since, floor_k=floor, ceiling_k=ceiling)
        want = res.fills
        assert (round(m.converted[1][0] * 1000) if 1 in m.converted else None) == res.limit_vnd, f"seed {seed}"
        assert [(f.fill.at, round(f.fill.price_k * 1000), f.fill.quantity) for f in got] == \
               [(f.at, f.price_vnd, f.quantity) for f in want], f"seed {seed}"


def _live_fixture():
    """Lệnh mua 500 đặt 09:30:00, giá 27,0, ba lệnh khớp thật như L02 của bộ mẫu; trả (lệnh, các lần khớp đã lưu, ticks)."""
    case = next(c for c in GOLD["live"] if c["id"] == "L02")
    ticks = _ticks("2026-11-23", case["ticks"])
    order = {"side": "buy", "kind": "LO", "price": 27.0, "quantity": 500, "floor_price": 25.25, "ceiling_price": 28.95,
             "session_date": "2026-11-23", "not_before": stamp("2026-11-23", "09:30")}
    fills = []
    for hh, price, qty in case["expect"]:
        at = stamp("2026-11-23", hh[:5]).replace(second=int(hh[6:8]))
        value = round(price * 1000) * qty
        fills.append({"quantity": qty, "price": price, "value": value, "fee": ref.pct_of(value, 0.15), "tax": 0,
                      "filled_at": at, "available_at": stamp("2026-11-26", "13:00")})
    return order, fills, ticks


def test_compare_live_khong_lech_va_bat_duoc_khop_hai_lan():
    order, fills, ticks = _live_fixture()
    placed, until = stamp("2026-11-23", "09:30"), stamp("2026-11-23", "09:31")
    args = dict(placed_at=placed, live_until=until, holidays=HOLIDAYS)
    assert ref.compare_live(order, fills, ticks, None, **args) == ([], [])
    doubled = [dict(f, quantity=f["quantity"] * 2, value=f["value"] * 2, fee=f["fee"] * 2) for f in fills]
    diffs, _ = ref.compare_live({**order, "quantity": 1000}, doubled, ticks, None, **args)
    assert diffs and diffs[0].startswith("lần khớp:")                  # khớp gấp đôi so với lệnh khớp thật: bị bắt
    late = [dict(f, available_at=stamp("2026-11-23", "13:00")) for f in fills]
    assert any("mốc T+2" in d for d in ref.compare_live(order, late, ticks, None, **args)[0])


def test_compare_live_lenh_mtl_doi_chieu_ca_gia_lo_va_phan_khop_sau_phien():
    """L07 khớp 800 trong phiên tới 09:30:10 rồi luồng tick dừng; 200 còn lại job sau phiên khớp như LO ở 26,95."""
    case = next(c for c in GOLD["live"] if c["id"] == "L07")
    order = {"side": "buy", "kind": "MTL", "price": None, "quantity": 1000, "floor_price": 25.25, "ceiling_price": 28.95,
             "session_date": "2026-11-23", "not_before": stamp("2026-11-23", "09:31"), "exchange": "HOSE", "limit_price": 26.95}

    def row(at, price, qty):
        value = round(price * 1000) * qty
        return {"quantity": qty, "price": price, "value": value, "fee": ref.pct_of(value, 0.15), "tax": 0, "filled_at": at,
                "available_at": stamp("2026-11-26", "13:00")}

    t0 = stamp("2026-11-23", "09:30")
    fills = [row(t0 + timedelta(seconds=5), 26.9, 500), row(t0 + timedelta(seconds=10), 26.95, 300),
             row(stamp("2026-11-23", "09:31"), 26.95, 200)]
    bars = minute_bars("2026-11-23", "09:31", [[26.9, 27.0, 26.85, 26.9, 5000]])
    args = dict(placed_at=t0, live_until=t0 + timedelta(seconds=15), holidays=HOLIDAYS)
    ticks = _ticks("2026-11-23", case["ticks"])
    assert ref.compare_live(order, fills, ticks, bars, **args) == ([], [])
    wrong = ref.compare_live({**order, "limit_price": 27.0}, fills, ticks, bars, **args)[0]
    assert wrong == ["giá LO sau khi chuyển: lưu 27000, tính lại 26950"]


def test_compare_live_chap_nhan_lenh_vao_so_cham_vai_giay():
    order, fills, ticks = _live_fixture()
    late = _ticks("2026-11-23", [["09:30:02", 27.0, 1000, 500]]) + ticks            # lệnh khớp 2 giây sau lúc đặt
    placed, until = stamp("2026-11-23", "09:30"), stamp("2026-11-23", "09:31")
    # Lệnh vào sổ sau lệnh khớp 09:30:02 (trễ 2 giây) vẫn là một cách vào sổ hợp lệ trong 10 giây
    assert ref.compare_live(order, fills, late, None, placed_at=placed, live_until=until, holidays=HOLIDAYS)[0] == []
    far = ref.compare_live(order, fills, late, None, placed_at=placed - timedelta(seconds=30), live_until=until,
                           holidays=HOLIDAYS)[0]
    assert far                                                                       # vào sổ chậm quá 10 giây thì lệch
