"""Lõi tính Đầu tư giả lập (#85): lịch giao dịch, T+2, phiên áp dụng, kiểm tra lệnh, khớp theo nến phút."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from wyckoff.paper.calendar import (TZ, add_trading_days, in_continuous, kind_supported, load_holidays, next_trading_day,
                                    session_for, settle_at)
from wyckoff.paper.matching import MinuteBar, OrderSpec, match_order
from wyckoff.paper.rules import (buy_lock_vnd, check_order, market_limit, market_order_issue, pct_of, price_band, ratio_pct,
                                 sell_proceeds_vnd)
from wyckoff.paper.settings import PaperConfig, load_paper_config

CFG = PaperConfig()
HOLIDAYS = load_holidays()


def at(d: str, hh: int, mm: int, ss: int = 0) -> datetime:
    return datetime.combine(date.fromisoformat(d), time(hh, mm, ss), TZ)


# ------------------------------------------------------------------ cấu hình, lịch

def test_cau_hinh_mac_dinh_va_file_yaml_giong_nhau():
    assert load_paper_config() == PaperConfig()
    assert CFG.capital_vnd == 100_000_000


def test_cau_hinh_tu_choi_khoa_sai(tmp_path):
    p = tmp_path / "paper.yaml"
    p.write_text("fee_pct: 0.2\nphi_sai: 1\n", encoding="utf-8")
    with pytest.raises(ValueError, match="phi_sai"):
        load_paper_config(p)


def test_ngay_nghi_tet_2026_khong_phai_ngay_giao_dich():
    assert date(2026, 2, 17) in HOLIDAYS
    # Thứ Sáu 13/02/2026 -> phiên kế tiếp là thứ Hai 23/02/2026 (nghỉ Tết 16 – 20/02)
    assert next_trading_day(date(2026, 2, 13), HOLIDAYS) == date(2026, 2, 23)


def test_t2_bo_qua_cuoi_tuan_va_ngay_nghi():
    assert settle_at(date(2026, 11, 18), HOLIDAYS) == at("2026-11-20", 13, 0)          # thứ Tư -> thứ Sáu
    assert settle_at(date(2026, 11, 20), HOLIDAYS) == at("2026-11-25", 13, 0)          # qua cuối tuần và nghỉ 24/11
    assert add_trading_days(date(2026, 2, 12), 2, HOLIDAYS) == date(2026, 2, 23)       # qua Tết
    assert settle_at(date(2026, 12, 30), HOLIDAYS, at=time(13, 0)) == at("2027-01-04", 13, 0)  # qua 01/01/2027


@pytest.mark.parametrize("placed, exchange, kind, day, not_before", [
    (at("2026-11-23", 8, 30), "HOSE", "LO", "2026-11-23", (9, 0)),       # trước giờ mở cửa
    (at("2026-11-23", 10, 30, 20), "HOSE", "LO", "2026-11-23", (10, 31)),  # trong phiên: phút sau
    (at("2026-11-23", 12, 0), "HOSE", "LO", "2026-11-23", (13, 0)),      # nghỉ trưa
    (at("2026-11-23", 14, 50), "HOSE", "LO", "2026-11-25", (9, 0)),      # sau 14:45, 24/11 nghỉ
    (at("2026-11-23", 14, 50), "UPCOM", "LO", "2026-11-23", (14, 51)),   # UPCOM giao dịch tới 15:00
    (at("2026-11-23", 9, 10), "HOSE", "ATO", "2026-11-23", (9, 0)),      # còn trong đợt ATO
    (at("2026-11-23", 9, 20), "HOSE", "ATO", "2026-11-25", (9, 0)),      # hết đợt ATO -> phiên sau
    (at("2026-11-21", 10, 0), "HNX", "LO", "2026-11-23", (9, 0)),        # thứ Bảy
])
def test_phien_ap_dung_cua_lenh(placed, exchange, kind, day, not_before):
    s = session_for(placed, exchange, kind, HOLIDAYS)
    assert s.day == date.fromisoformat(day)
    assert s.not_before == at(day, *not_before)


def test_loai_lenh_theo_san():
    assert kind_supported("ATO", "HOSE") and not kind_supported("ATO", "HNX") and not kind_supported("ATO", "UPCOM")
    assert kind_supported("ATC", "HNX") and not kind_supported("ATC", "UPCOM")
    assert kind_supported("MTL", "HOSE") and kind_supported("MTL", "HNX") and not kind_supported("MTL", "UPCOM")


@pytest.mark.parametrize("day, hm, exchange, want", [
    ("2026-11-23", (9, 14, 59), "HOSE", False), ("2026-11-23", (9, 15), "HOSE", True),      # hết đợt ATO
    ("2026-11-23", (8, 59, 59), "HNX", False), ("2026-11-23", (9, 0), "HNX", True),         # HNX không có ATO
    ("2026-11-23", (11, 29, 59), "HOSE", True), ("2026-11-23", (11, 30), "HOSE", False),    # nghỉ trưa
    ("2026-11-23", (12, 59, 59), "HNX", False), ("2026-11-23", (13, 0), "HNX", True),
    ("2026-11-23", (14, 29, 59), "HOSE", True), ("2026-11-23", (14, 30), "HOSE", False),    # sang đợt ATC
    ("2026-11-24", (10, 0), "HOSE", False), ("2026-11-21", (10, 0), "HNX", False),          # ngày nghỉ, thứ Bảy
    ("2026-11-23", (10, 0), "UPCOM", False),
])
def test_gio_nhan_lenh_thi_truong(day, hm, exchange, want):
    now = at(day, *hm)
    assert in_continuous(now, exchange, HOLIDAYS) is want
    assert (market_order_issue(now, exchange, HOLIDAYS) is None) is want


def test_bao_gio_nhan_lenh_thi_truong_theo_san():
    assert "HOSE chỉ nhận lệnh MTL lúc 9:15–11:30 và 13:00–14:30." in market_order_issue(at("2026-11-23", 12, 0), "HOSE", HOLIDAYS)
    assert "HNX chỉ nhận lệnh MTL lúc 9:00–11:30 và 13:00–14:30." in market_order_issue(at("2026-11-23", 12, 0), "HNX", HOLIDAYS)


@pytest.mark.parametrize("side, last, exchange, want", [
    ("buy", 27.0, "HOSE", 27.05), ("sell", 27.0, "HOSE", 26.95),
    ("buy", 9.99, "HOSE", 10.0), ("sell", 10.0, "HOSE", 9.99),        # qua mốc 10.000 đ: bước 10 đ ở dưới, 50 đ ở trên
    ("buy", 10.0, "HOSE", 10.05), ("buy", 49.95, "HOSE", 50.0),
    ("buy", 50.0, "HOSE", 50.1), ("sell", 50.0, "HOSE", 49.95),       # qua mốc 50.000 đ: bước 50 đ ở dưới, 100 đ ở trên
    ("buy", 19.9, "HNX", 20.0), ("sell", 9.9, "HNX", 9.8),
])
def test_gia_lo_cua_phan_con_lai_cach_gia_khop_mot_buoc_gia(side, last, exchange, want):
    from wyckoff.paper import reference as ref
    assert market_limit(side, last, exchange, floor_k=0.01, ceiling_k=1_000) == want
    assert ref.after_market(side, ref.vnd(last), exchange, 10, 1_000_000) == ref.vnd(want)


def test_gia_lo_cua_phan_con_lai_khong_vuot_tran_san():
    assert market_limit("buy", 28.95, "HOSE", floor_k=25.25, ceiling_k=28.95) == 28.95
    assert market_limit("sell", 25.25, "HOSE", floor_k=25.25, ceiling_k=28.95) == 25.25


# ------------------------------------------------------------------ kiểm tra lệnh

def test_tran_san_lam_tron_theo_buoc_gia():
    assert price_band(27.10, "HOSE") == (25.25, 28.95)      # 28,997 -> 28,95; 25,203 -> 25,25
    assert price_band(9.50, "HOSE") == (8.84, 10.15)        # trần vượt 10.000đ dùng bước 50đ
    assert price_band(20.0, "UPCOM") == (17.0, 23.0)


def test_lenh_mua_hop_le_phong_toa_gia_dat_cong_phi():
    r = check_order("buy", "LO", 27.0, 500, exchange="HOSE", ref_k=27.10, cash_available_vnd=100_000_000,
                    shares_available=0, open_orders=0, cfg=CFG)
    assert r.ok
    assert r.lock_vnd == 13_500_000 + 20_250
    # Chuỗi hiển thị theo .claude/rules/money.md: giá kiểu bảng điện, tiền đủ đồng
    detail = {c["name"]: c["detail"] for c in r.checks}
    assert detail["band"] == "Trong khoảng sàn 25.25 – trần 28.95"
    assert detail["power"].startswith("Phong tỏa 13.520.250 đ (")


def test_ty_le_lai_lo():
    assert ratio_pct(2_450_000, 19_678_714) == 12.45
    assert ratio_pct(-850_000, 26_562_500) == -3.2
    assert ratio_pct(0, 1_000) == 0.0
    assert ratio_pct(100, 0) is None and ratio_pct(None, 100) is None


@pytest.mark.parametrize("kw, failed", [
    ({"qty": 150}, "lot"),
    ({"price_k": 27.02}, "tick"),
    ({"price_k": 29.5}, "band"),
    ({"cash": 1_000_000}, "power"),
    ({"open_orders": 50}, "open"),
    ({"kind": "ATO", "exchange": "UPCOM", "price_k": None}, "kind"),
    ({"kind": "MTL", "exchange": "UPCOM", "price_k": None}, "kind"),
])
def test_lenh_sai_bao_dung_dong_kiem_tra(kw, failed):
    r = check_order("buy", kw.get("kind", "LO"), kw.get("price_k", 27.0), kw.get("qty", 500),
                    exchange=kw.get("exchange", "HOSE"), ref_k=27.10, cash_available_vnd=kw.get("cash", 100_000_000),
                    shares_available=0, open_orders=kw.get("open_orders", 0), cfg=CFG)
    assert not r.ok
    assert [c["name"] for c in r.checks if c["status"] == "fail"] == [failed]


def test_ato_phong_toa_theo_gia_tran():
    assert buy_lock_vnd("ATO", None, 100, 28.95, CFG) == 2_895_000 + pct_of(2_895_000, 0.15)


def test_lenh_ban_can_co_phieu_kha_dung():
    r = check_order("sell", "LO", 27.0, 500, exchange="HOSE", ref_k=27.10, cash_available_vnd=0,
                    shares_available=300, open_orders=0, cfg=CFG)
    assert [c["name"] for c in r.checks if c["status"] == "fail"] == ["power"]
    big = check_order("sell", "LO", 27.0, 5_000, exchange="HOSE", ref_k=27.10, cash_available_vnd=0,
                      shares_available=1_300, open_orders=0, cfg=CFG)
    assert [c["detail"] for c in big.checks if c["name"] == "power"] == [
        "Chỉ có 1.300 cổ phiếu khả dụng (đã qua T+2, chưa phong tỏa)."]
    assert sell_proceeds_vnd(27.0, 300, CFG) == (8_100_000, 12_150, 8_100)


# ------------------------------------------------------------------ khớp lệnh

def bars(*rows, day="2026-11-23", start=(9, 15)):
    """Mỗi dòng (o, h, l, c, v); nến liên tiếp từ `start`."""
    t0 = at(day, *start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


BAND = {"floor_k": 25.25, "ceiling_k": 28.95}


def lo(side, price, qty, not_before, **kw):
    return OrderSpec(side, "LO", price, qty, not_before, **kw)


def test_khong_khop_nho_gia_truoc_luc_dat_lenh():
    """Giá thấp 26,50 lúc 9:15 không được dùng cho lệnh đặt lúc 9:16."""
    day = bars((27.0, 27.0, 26.5, 26.9, 100_000), (27.1, 27.2, 27.0, 27.1, 100_000))
    r = match_order(lo("buy", 26.8, 500, at("2026-11-23", 9, 16)), day, cfg=CFG, **BAND)
    assert r.fills == [] and r.remaining == 500


def test_lenh_chu_dong_khop_o_gia_mo_cua_phut_dau():
    day = bars((27.0, 27.1, 26.9, 27.0, 100_000))
    r = match_order(lo("buy", 27.5, 500, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in r.fills] == [(27.0, 500)]


def test_lenh_cho_khop_o_gia_dat_khi_gia_di_qua():
    day = bars((27.2, 27.3, 27.1, 27.2, 50_000), (27.1, 27.1, 26.9, 27.0, 50_000))
    r = match_order(lo("buy", 27.0, 1_000, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity, f.at.minute) for f in r.fills] == [(27.0, 1_000, 16)]


def test_gia_cham_dung_gia_dat_chi_khop_mot_phan():
    day = bars((27.2, 27.3, 27.1, 27.2, 50_000), (27.1, 27.1, 27.0, 27.0, 50_000))
    r = match_order(lo("buy", 27.0, 5_000, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert r.filled == 2_500 and r.remaining == 2_500      # 10% × 50.000 × 0,5


def test_gioi_han_thanh_khoan_khop_dan_qua_nhieu_nen():
    day = bars((26.8, 26.9, 26.7, 26.8, 12_340), (26.8, 26.9, 26.7, 26.8, 12_340), (26.8, 26.9, 26.7, 26.8, 500))
    r = match_order(lo("buy", 27.0, 3_000, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert [f.quantity for f in r.fills] == [1_200, 1_200]   # 1.234 -> 1.200; nến 500 cp -> 0
    assert r.remaining == 600


def test_ban_doi_xung_voi_mua():
    day = bars((27.0, 27.0, 26.9, 27.0, 50_000), (27.0, 27.3, 27.0, 27.2, 50_000))
    r = match_order(lo("sell", 27.2, 1_000, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.at.minute) for f in r.fills] == [(27.2, 16)]


@pytest.mark.parametrize("resting", [False, True])
def test_phan_con_lai_khong_khop_o_gia_xau_hon_thi_truong(resting):
    """Đặt mua giá trần, bán giá sàn khi thị trường ở quanh 27,0: phần chờ khớp ở giá mở từng phút, không ở trần, sàn."""
    day = bars((27.0, 27.1, 26.9, 27.0, 5_000), (27.05, 27.1, 26.95, 27.0, 5_000))
    buy = match_order(lo("buy", 28.95, 1_000, at("2026-11-23", 9, 15), resting=resting), day, cfg=CFG, **BAND)
    sell = match_order(lo("sell", 25.25, 1_000, at("2026-11-23", 9, 15), resting=resting), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in buy.fills] == [(27.0, 500), (27.05, 500)]
    assert [(f.price_k, f.quantity) for f in sell.fills] == [(27.0, 500), (27.05, 500)]


def test_tran_khong_con_nguoi_ban_thi_lenh_mua_khong_khop():
    day = bars((28.95, 28.95, 28.95, 28.95, 80_000), (28.95, 28.95, 28.95, 28.95, 10_000))
    r = match_order(lo("buy", 28.95, 1_000, at("2026-11-23", 9, 15)), day, cfg=CFG, **BAND)
    assert r.fills == [] and r.reason == "locked"


def test_ato_atc_khop_gia_mo_cua_dong_cua():
    day = bars((27.0, 27.1, 26.9, 27.0, 20_000), (27.0, 27.4, 27.0, 27.3, 30_000))
    ato = match_order(OrderSpec("buy", "ATO", None, 500, at("2026-11-23", 9, 0)), day, cfg=CFG, **BAND)
    atc = match_order(OrderSpec("sell", "ATC", None, 500, at("2026-11-23", 9, 0)), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in ato.fills] == [(27.0, 500)]
    assert [(f.price_k, f.quantity) for f in atc.fills] == [(27.3, 500)]


def test_huy_lenh_chi_giu_phan_khop_truoc_luc_huy():
    day = bars((26.8, 26.9, 26.7, 26.8, 10_000), (26.8, 26.9, 26.7, 26.8, 10_000))
    r = match_order(lo("buy", 27.0, 5_000, at("2026-11-23", 9, 15), cancel_at=at("2026-11-23", 9, 16, 30)),
                    day, cfg=CFG, **BAND)
    assert [f.at.minute for f in r.fills] == [15] and r.filled == 1_000


def test_khong_co_nen_thi_bao_thieu_du_lieu():
    r = match_order(lo("buy", 27.0, 500, at("2026-11-23", 9, 15)), [], cfg=CFG, **BAND)
    assert r.reason == "no_data" and r.remaining == 500


# ------------------------------------------------------------------ lệnh thị trường MTL

def _mtl(side="buy", qty=1_000, not_before=(10, 0), **kw) -> OrderSpec:
    return OrderSpec(side, "MTL", None, qty, at("2026-11-23", *not_before), exchange="HOSE", **kw)


def _day(*rows, start=(10, 0)) -> list[MinuteBar]:
    t0 = at("2026-11-23", *start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


def test_mtl_khong_khop_nho_gia_truoc_luc_dat():
    day = _day((26.0, 26.0, 26.0, 26.0, 90_000), (27.0, 27.1, 27.0, 27.0, 50_000))
    r = match_order(_mtl(not_before=(10, 1)), day, cfg=CFG, **BAND)
    assert [(f.at, f.price_k, f.quantity) for f in r.fills] == [(at("2026-11-23", 10, 1), 27.0, 1_000)]
    assert r.limit_k == 27.05
    # Bỏ hẳn nến trước lúc đặt, hay thêm nến về sau, không làm đổi lần khớp đã có
    assert match_order(_mtl(not_before=(10, 1)), day[1:], cfg=CFG, **BAND) == r
    later = match_order(_mtl(not_before=(10, 1)), [*day, *_day((20, 20, 20, 20, 9), start=(10, 2))], cfg=CFG, **BAND)
    assert later == r


def test_mtl_gia_chay_xa_thi_phan_con_lai_nam_cho_nhu_lo():
    day = _day((27.0, 27.0, 27.0, 27.0, 5_000), (27.5, 27.6, 27.4, 27.5, 90_000), (27.1, 27.1, 27.0, 27.0, 2_000))
    r = match_order(_mtl(), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in r.fills] == [(27.0, 500), (27.05, 200)] and r.remaining == 300


def test_mtl_ban_doi_xung_va_huy_giua_chung():
    day = _day((27.0, 27.0, 27.0, 27.0, 5_000), (26.95, 27.0, 26.95, 27.0, 5_000))
    r = match_order(_mtl("sell"), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in r.fills] == [(27.0, 500), (26.95, 500)] and r.limit_k == 26.95
    cut = match_order(_mtl("sell", cancel_at=at("2026-11-23", 10, 1)), day, cfg=CFG, **BAND)
    assert [(f.price_k, f.quantity) for f in cut.fills] == [(27.0, 500)]


def test_mtl_khong_co_nen_nao_sau_luc_dat_thi_chua_co_gia():
    r = match_order(_mtl(), [], cfg=CFG, **BAND)
    assert (r.fills, r.remaining, r.limit_k) == ([], 1_000, None)


def test_mtl_thieu_san_thi_bao_loi():
    with pytest.raises(ValueError, match="cần sàn"):
        match_order(OrderSpec("buy", "MTL", None, 100, at("2026-11-23", 10, 0)), _day((27, 27, 27, 27, 9_000)), cfg=CFG, **BAND)
