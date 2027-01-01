"""Cách chấm Trading Range (#116) và bản mẫu của đặc tả, trên dữ liệu dựng tay."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import tr_eval as ev  # noqa: E402
from tr_compare import prepare  # noqa: E402
from tr_prototype import run  # noqa: E402

from wyckoff.config import Config  # noqa: E402
from wyckoff.synthetic import make_wyckoff_accumulation  # noqa: E402


def box(start, end, low=100, high=110, **kw):
    return ev.Box(start, end, low, high, end != 0, atr=2.0, **{"sure": "cao", "role": "da-ket-thuc", **kw})


def row(labels, found, primary=None):
    return {"name": "DEV-01", "labels": labels, "found": {"mẫu": found}, "primary": {"mẫu": primary}}


def test_khop_can_ca_gia_va_thoi_gian():
    a = [box(-100, -60)]
    assert ev.match(a, [box(-98, -60)]) == {0: 0}
    assert ev.match(a, [box(-98, -60, 120, 130)]) == {}
    assert ev.match(a, [box(-50, -10)]) == {}


def test_ghep_mot_mot_lay_cap_tot_nhat():
    assert ev.match([box(-100, -60)], [box(-110, -60), box(-100, -60)]) == {0: 1}


def test_khop_nhan_ngoai_nhom_khong_tinh_la_sai():
    labels = [box(-100, -60), box(-40, -10, sure="thap")]
    c = ev.counts([row(labels, [box(-100, -60), box(-40, -10), box(-200, -150)])], "mẫu", ("cao",))
    assert list(c) == [1, 1, 1, 2]


def test_phan_loai_gop_tach_bo_sot():
    two = [box(-100, -70), box(-60, -30)]
    big = [box(-100, -30)]
    assert ev.classify(two, big, ev.match(two, big))[1] == ["gộp nhiều nhãn"]
    assert "gộp" in ev.classify(two, big, {})[0]
    assert ev.classify(big, [box(-100, -72), box(-60, -32)], {})[0] == ["tách"]
    assert ev.classify(two[:1], [], {})[0] == ["không thấy"]


@pytest.mark.parametrize("label, got, expected", [
    (None, None, "đúng: không có"), (None, box(-50, 0), "sai: nhãn không có, engine có"),
    (box(-50, 0, role="chinh"), None, "sai: nhãn có, engine không có"),
    (box(-50, 0, role="chinh"), box(-48, 0), "đúng: khớp TR"),
    (box(-50, 0, role="chinh"), box(-48, 0, 80, 90), "sai: chọn TR khác")])
def test_primary(label, got, expected):
    assert ev.primary_state(row([label] if label else [], [], got), "mẫu") == expected


def test_khong_ro_khac_khong(tmp_path):
    f = tmp_path / "nhan.csv"
    f.write_text("anh;ket_qua;bat_dau_tu;bat_dau_den;ket_thuc;ho_tro_tu;ho_tro_den;khang_cu_tu;khang_cu_den;vai_tro;do_chac;ghi_chu\n"
                 "DEV-01;khong;;;;;;;;;;\nDEV-02;khong-ro;;;;;;;;;;\nDEV-03;co;-80;-75;con;95,5;96;104;105,2;chinh;cao;\n", encoding="utf-8-sig")
    got = ev.read_labels(f, ["DEV-01", "DEV-02", "DEV-03"])
    assert got["DEV-01"] == [] and got["DEV-02"] is None
    assert (got["DEV-03"][0].low, got["DEV-03"][0].high, got["DEV-03"][0].end) == (95.5, 105.2, 0)


def test_trong_vung_nhan_lech_bang_khong():
    assert [ev.gap_to(x, (95, 96)) for x in (94, 95.5, 98)] == [-1, 0, 2]


def test_chinh_theo_quy_uoc_can_du_lan_thu_va_lay_tr_thap_nhat():
    def bars(close):
        c = np.asarray(close, dtype=float)
        return pd.DataFrame({"open": c, "high": c, "low": c, "close": c})
    zones = {"start_span": (-39, -39), "low_zone": (100, 101), "high_zone": (109, 110)}
    small, big = box(-39, 0, **zones), box(-39, 0, 90, 130, **zones)
    wave = bars([100, 110] * 20)
    assert ev.rule_primary([big, small], wave) is small
    assert ev.rule_primary([small], bars([100] * 20 + [110] * 20)) is None
    assert ev.rule_primary([box(-39, -5, **zones)], wave) is None


def test_60_phien_cuoi_chi_tinh_tr_con_nam_trong_doan():
    labels = [box(-200, -150), box(-90, -40)]
    c = ev.recent_counts([row(labels, [box(-200, -150), box(-88, -40), box(-30, 0, 50, 60)])], "mẫu")
    assert list(c) == [1, 1, 1, 2]


@pytest.mark.parametrize("label, got, expected", [
    (None, None, "đúng, không có"), (box(-50, 0, role="dang-hinh-thanh"), box(-48, 0), "đúng, khớp TR"),
    (box(-50, -20), box(-48, 0), "thừa"), (box(-50, 0), None, "sót"), (box(-50, 0), box(-50, 0, 50, 60), "khác chỗ")])
def test_primary_so_voi_tr_con_mo(label, got, expected):
    assert ev.open_state(row([label] if label else [], [], got), "mẫu") == expected


def test_ban_mau_khong_nhin_truoc():
    df, _ = prepare(make_wyckoff_accumulation(), Config())
    def key(r):
        return r and (r.start_idx, r.confirmed_idx, r.low, r.high)
    full = run(df)
    assert full.confirmed
    for t in range(60, len(df), 25):
        cut = run(df.iloc[:t + 1])
        assert [key(r) for r in cut.primary] == [key(r) for r in full.primary[:t + 1]]
        assert [key(r) for r in cut.confirmed] == [key(r) for r in full.confirmed if r.confirmed_idx <= t]


def test_ban_mau_hinh_chu_nhat_va_xu_huong():
    def frame(close):
        c = np.asarray(close, dtype=float)
        return pd.DataFrame({"open": c, "high": c + 0.4, "low": c - 0.4, "close": c, "volume": 1e6}, index=pd.bdate_range("2024-01-01", periods=len(c)))
    wave = 22 + 2 * np.sin(np.arange(100) * 2 * np.pi / 24)
    found = run(prepare(frame(wave), Config())[0]).confirmed
    assert found and abs(found[0].low - 19.6) < 0.3 and abs(found[0].high - 24.4) < 0.3
    assert not run(prepare(frame(20 * 1.01 ** np.arange(100)), Config())[0]).confirmed
