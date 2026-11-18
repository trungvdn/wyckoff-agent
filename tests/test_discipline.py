"""Kỷ luật bán (#62): chốt khi quy tắc đã đạt (đúng lúc, chậm), chốt trước khi quy tắc đạt, không có quy tắc theo giá,
và vị thế đang giữ đã đạt quy tắc mà chưa chốt. Chỉ mô tả, tính từ dữ liệu đã có."""
from __future__ import annotations

from tests.test_forward_test import CLOSES, LOSS5, OPENS, PROFIT10, bars_of, make_tester, position
from wyckoff.forward_test import MANUAL_RULE, MIN_FOR_MEAN, Sale, Signal, summary

# Phiên: 0 = 05/01, 1 = 06/01, 2 = 07/01 (quy tắc lỗ 5% đạt), 3 = 08/01, 4 = 09/01, 5 = 12/01, 6 = 13/01
DAYS = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-12", "2026-01-13"]


def sold(day: str, price: float, rules=(LOSS5,), side: str = "loss", **kw):
    return position(list(rules), sale=Sale(day, day, price, MANUAL_RULE, side, True), **kw)


def rows_of(*positions):
    return make_tester(bars_of(CLOSES, OPENS)).rows(list(positions))


def test_xep_loai_tung_lenh_chot():
    on_day, next_day, late, early, none = rows_of(
        sold(DAYS[2], 9.4), sold(DAYS[3], 9.2), sold(DAYS[6], 10.5), sold(DAYS[1], 10.0), sold(DAYS[3], 9.2, rules=()))
    assert on_day["discipline"] == {"kind": "after_signal", "side": "loss", "lag": 0}   # chốt ngay phiên quy tắc đạt
    assert next_day["discipline"]["lag"] == 1
    assert late["discipline"] == {"kind": "after_signal", "side": "loss", "lag": 4}
    assert early["discipline"] == {"kind": "before_signal", "side": None, "lag": None}  # quy tắc đạt sau ngày chốt
    assert none["discipline"] == {"kind": "no_rule", "side": None, "lag": None}


def test_tin_hieu_luu_sau_ngay_chot_la_chot_truoc():
    """Tín hiệu đã lưu từ lúc đang giữ nhưng ngày chốt (sửa lại) sớm hơn: vẫn là chốt trước khi quy tắc đạt."""
    p = sold(DAYS[1], 10.0, signal=Signal(DAYS[2], "Lỗ quá 5%", "loss"))
    assert rows_of(p)[0]["discipline"]["kind"] == "before_signal"


def test_dang_giu_da_dat_quy_tac_chua_chot():
    held, quiet = make_tester(bars_of(CLOSES, OPENS)).rows([position([LOSS5]), position([PROFIT10])])
    assert held["discipline"] == {"kind": "pending", "side": "loss", "lag": 4}   # quy tắc đạt 07/01, nay 13/01
    assert quiet["discipline"] is None
    d = summary([held, quiet])["discipline"]
    assert d["pending"] == {"loss": {"n": 1, "max_lag": 4}, "profit": {"n": 0, "max_lag": None}}
    assert d["sold"] == 0 and d["after"]["n"] == 0


def test_tong_hop_ky_luat_ban():
    rows = rows_of(sold(DAYS[2], 9.4), sold(DAYS[3], 9.2), sold(DAYS[6], 10.5), sold(DAYS[1], 10.0),
                   sold(DAYS[3], 9.2, rules=()), position([LOSS5]))
    d = summary(rows)["discipline"]
    assert (d["sold"], d["no_rule"], d["before"]["n"], d["min_for_mean"]) == (5, 1, 1, MIN_FOR_MEAN)
    assert (d["after"]["n"], d["after"]["on_time"], d["after"]["late"]) == (3, 2, 1)
    loss = d["after"]["by_side"]["loss"]
    assert (loss["n"], loss["mean_lag"], loss["max_lag"]) == (3, 1.7, 4)               # (0 + 1 + 4) / 3
    # bán ngay khi quy tắc đạt: mở cửa 08/01 giá 9,2. Lệnh 9,4 hơn, 9,2 bằng, 10,5 hơn
    assert (loss["vs_rule"]["n"], loss["vs_rule"]["better"], loss["vs_rule"]["worse"]) == (3, 2, 0)
    assert loss["vs_rule"]["mean_diff_pct"] == round(((9.4 - 9.2) + 0 + (10.5 - 9.2)) / 10 * 100 / 3, 2)
    assert loss["vs_rule"]["total_diff_value"] == round(100 * 1000 * (0.2 + 1.3))
    assert d["after"]["by_side"]["profit"] == {"n": 0, "on_time": 0, "late": 0, "mean_lag": None, "max_lag": None,
                                               "vs_rule": {"n": 0, "better": 0, "worse": 0, "mean_diff_pct": None,
                                                           "total_diff_value": None}}
    assert d["before"]["vs_hold_now"]["n"] == 1 and d["before"]["vs_hold_now"]["mean_diff_pct"] is None   # dưới 3 lệnh
    assert d["pending"]["loss"] == {"n": 1, "max_lag": 4}


def test_it_lenh_thi_chi_dem():
    d = summary(rows_of(sold(DAYS[2], 9.4), sold(DAYS[6], 10.5)))["discipline"]
    loss = d["after"]["by_side"]["loss"]
    assert loss["n"] == 2 and loss["mean_lag"] is None and loss["max_lag"] == 4
    assert loss["vs_rule"]["mean_diff_pct"] is None and loss["vs_rule"]["total_diff_value"] is None
