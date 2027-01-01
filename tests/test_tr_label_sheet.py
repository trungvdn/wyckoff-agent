"""Bộ ảnh gán nhãn Trading Range (#116): chọn mẫu, ảnh giấu mã và ngày, kiểm tra file nhãn."""
from __future__ import annotations

import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import tr_label_sheet as ls  # noqa: E402

NAMES = ["DEV-01", "DEV-02"]
HEADER = ";".join(ls.LABEL_COLUMNS)
GOOD = "DEV-01;co;-80;-75;con;95,5;96;104;105,2;chinh;cao;"


def _frame(seed: int, start: str, end: str = "2026-12-31") -> pd.DataFrame:
    idx = pd.bdate_range(start, end)
    close = 20 * np.exp(np.cumsum(np.random.default_rng(seed).normal(0, 0.015, len(idx))))
    return pd.DataFrame({"open": close * 0.995, "high": close * 1.01, "low": close * 0.985, "close": close, "volume": 1e6}, index=idx)


@pytest.fixture(scope="module")
def frames() -> dict[str, pd.DataFrame]:
    starts = {"GEL": "2026-02-06", "DSE": "2024-07-01", "GEE": "2022-03-08"}
    out = {s: _frame(i, starts.get(s, "2016-11-07")) for i, s in enumerate(ls.EXAMPLES)}
    return out | {f"T{i:02d}": _frame(100 + i, "2016-11-07") for i in range(45)}


@pytest.fixture(scope="module")
def sample(frames) -> pd.DataFrame:
    return ls.select(frames)


def test_mau_dung_so_luong_va_khong_ma_nao_o_hai_tap(sample):
    assert sample.groupby("tap")["anh"].nunique().to_dict() == {"dev": 60, "val": 45, "holdout": 45}
    assert (sample.groupby("ma")["tap"].nunique() == 1).all()
    assert set(ls.EXAMPLES) <= set(sample[sample["tap"] == "dev"]["ma"])


def test_ngay_nam_trong_giai_doan_cua_tap(sample):
    for name, split in ls.SPLITS.items():
        g = sample[sample["tap"] == name]
        inside = g["ngay"].between(split.start, split.end)
        example_2026 = g["ma"].isin(ls.EXAMPLES) & g["ngay"].between(*ls.EXAMPLE_YEAR)
        assert (inside | example_2026).all()


def test_cac_ngay_cua_mot_ma_cach_nhau_du_xa(sample, frames):
    for symbol, g in sample.groupby("ma"):
        pos = sorted(frames[symbol].index.get_indexer(pd.to_datetime(g["ngay"])))
        assert min(np.diff(pos)) >= ls.MIN_GAP


def test_cung_hat_giong_cho_cung_mau(sample, frames):
    pd.testing.assert_frame_equal(sample, ls.select(frames))


def test_chi_dung_du_lieu_toi_phien_duoc_chon(frames):
    df = frames["T00"]
    period = [("2018-01-01", "2022-12-31")]
    full, cut = (ls.candidates(d, period, ls.MIN_HISTORY) for d in (df, df.loc[:"2020-06-30"]))
    pd.testing.assert_frame_equal(full.loc[:"2020-06-30"], cut, check_freq=False)


def test_anh_giau_gia_that_va_khong_doi_theo_muc_gia(frames):
    df = frames["T00"].iloc[:400]
    other = df.copy()
    other[["open", "high", "low", "close"]] *= 7
    other.index = other.index + pd.Timedelta(days=900)
    svg = ls.chart_svg("DEV-01", df)
    assert svg == ls.chart_svg("DEV-01", other)
    assert svg.count("<rect") == 1 + 2 * ls.BARS


def test_gia_mo_cua_sai_khong_lam_vo_anh(frames):
    df = frames["T00"].iloc[:400].copy()
    df.iloc[300, df.columns.get_loc("open")] *= 8
    d = ls.scaled(df)
    assert (d["open"] <= d["high"]).all()


def test_render_khong_ghi_de_nhan_da_dien(sample, frames, tmp_path):
    small = sample[sample["tap"] == "dev"].head(2)
    small.to_csv(tmp_path / "mau.csv", index=False)
    for r in small.itertuples():
        ls.save_cache(frames[r.ma], ls.cache_path(tmp_path / "ohlcv", r.ma))
    ls.run_render(tmp_path, "dev")
    labels = tmp_path / "dev" / "nhan.csv"
    assert ls.check_labels(labels.read_text(encoding="utf-8-sig"), list(small["anh"])) == ([], 0)
    labels.write_text("đã điền", encoding="utf-8")
    ls.run_render(tmp_path, "dev")
    assert labels.read_text(encoding="utf-8") == "đã điền"
    page = (tmp_path / "dev" / "xem-anh.html").read_text(encoding="utf-8")
    assert not any(f">{s}<" in page or s + "_1D" in page for s in small["ma"])


def test_khong_chon_lai_mau_da_chot(tmp_path):
    (tmp_path / "mau.csv").write_text("x", encoding="utf-8")
    with pytest.raises(SystemExit):
        ls.run_select(tmp_path, tmp_path)


def test_nhan_dung_va_anh_chua_gan():
    text = f"{HEADER}\n{GOOD}\nDEV-01;co;−200;-190;-90;80;81;99;100;boi-canh;vua;\nDEV-02;;;;;;;;;;;\n"
    assert ls.check_labels(text, NAMES) == ([], 1)


@pytest.mark.parametrize("line,message", [
    (GOOD.replace("DEV-01", "DEV-99"), "tên ảnh"),
    (GOOD.replace(";co;", ";có;"), "ket_qua phải"),
    (GOOD.replace("-80", "-300"), "phải từ -249"),
    (GOOD.replace("-80", "-60"), "bat_dau_tu <="),
    (GOOD.replace(";con;", ";-90;"), "bat_dau_tu <="),
    (GOOD.replace("104", "95"), "hỗ trợ từ"),
    (GOOD.replace("95,5", "abc"), "ho_tro_tu phải là số"),
    (GOOD.replace("chinh", "major"), "vai_tro"),
    (GOOD + "\n" + GOOD, "một range chính"),
    (GOOD + "\nDEV-01;khong;;;;;;;;;;", "vừa có range"),
    (GOOD.replace(";co;", ";;"), "chưa ghi ket_qua"),
])
def test_bat_loi_dien_nhan(line, message):
    errors, _ = ls.check_labels(f"{HEADER}\n{line}\n", NAMES)
    assert any(message in e for e in errors), errors


def _bars(close) -> pd.DataFrame:
    c = np.asarray(close, dtype=float)
    return pd.DataFrame({"open": c, "high": c, "low": c, "close": c})


def test_lan_thu_rieng_phai_ve_qua_giua():
    assert ls.tests_of(_bars([100, 101, 100, 110, 109, 110, 100, 110]), 101, 109) == (2, 2)
    assert ls.tests_of(_bars([100, 102, 100, 102, 100]), 101, 109) == (1, 0)


@pytest.mark.parametrize("close, line, message", [
    ([100, 110] * 20, "DEV-01;co;-39;-39;con;99;101;109;111;chinh;cao;", None),
    ([100, 110] * 20, "DEV-01;co;-39;-39;con;99;101;109;111;boi-canh;cao;", "không có TR chính"),
    ([100, 110] * 20, "DEV-01;co;-39;-39;con;99;101;109;111;dang-hinh-thanh;cao;", None),
    ([100] * 20 + [110] * 20, "DEV-01;co;-39;-39;con;99;101;109;111;chinh;cao;", "cần 2 mỗi phía"),
    ([100, 110] * 20 + [120] * 3, "DEV-01;co;-42;-42;con;99;101;109;111;chinh;cao;", "đều ngoài vùng"),
    ([100, 110] * 20 + [120] * 2, "DEV-01;co;-41;-41;-2;99;101;109;111;da-ket-thuc;cao;", "chưa đủ 3 close"),
    ([100, 110] * 20 + [120] * 70, "DEV-01;co;-109;-109;-70;99;101;109;111;da-ket-thuc;cao;", "60 phiên cuối")])
def test_doi_chieu_quy_uoc(close, line, message):
    notes = ls.review_notes(f"{HEADER}\n{line}\n", {"DEV-01": _bars(close)})
    assert notes == [] if message is None else len(notes) == 1 and message in notes[0]


def test_trang_ve_nhan_dung_cot_va_du_phan_thay_the(frames):
    html = ls.draw_page([ls.chart_svg("DEV-02", frames["T00"].iloc[:180])], "nhan-lan2.csv")
    assert not re.search(r"__[A-Z]+__", html)
    assert f'"{";".join(ls.LABEL_COLUMNS)}"' in html and 'data-n="180"' in html
    assert all(f'"{v}"' in html for v in (*ls.ROLES, *ls.CERTAINTY, *ls.RESULTS))


def test_trang_phan_xu_giu_du_hai_ban_va_dien_san_anh_giong_nhau():
    line = "{};co;-39;-39;con;99;101;109;111;chinh;cao;{}"
    names = [f"DEV-{i:02d}" for i in range(1, 9)]
    first, second = ("\n".join([HEADER, *(line.format(n, who) for n in names)]) for who in ("một", "hai"))
    order, refs = ls.compare_rounds(first, second, names, {"DEV-01"})
    assert order[-1] == "DEV-01" and sorted(order) == names
    a, b, preset = (ls.rows_of(refs[k], names) for k in ("A", "B", "preset"))
    assert all({a[n][0][-1], b[n][0][-1]} == {"một", "hai"} for n in names)
    assert len({a[n][0][-1] for n in names}) == 2
    assert [n for n in names if preset[n]] == ["DEV-01"] and preset["DEV-01"][0][-1] == "hai"
    assert "</script><b>" not in ls.draw_page([], "x.csv", {"A": "</script><b>", "B": "", "preset": ""})


def test_luot_hai_chon_co_dinh_trong_development(sample):
    names = ls.second_round(sample)
    assert len(set(names)) == ls.SECOND_ROUND and not set(names) & set(ls.REVEALED) and names == ls.second_round(sample)
    assert set(names) <= set(sample.loc[sample["tap"] == "dev", "anh"])
    rest = ls.rest_of(sample)
    assert len(rest) == 36 and not set(rest) & set(names)
