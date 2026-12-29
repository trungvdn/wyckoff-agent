"""Script kiểm chứng điểm hỗ trợ (docs/score-evaluation.md): điểm dựng lại phải bằng điểm của trang tại từng thời điểm, cách so mức nền và
cách chấm. Dữ liệu tổng hợp, không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import load_config
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def ev():
    spec = importlib.util.spec_from_file_location("score_eval", ROOT / "scripts" / "score_eval.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.parametrize("make", [make_wyckoff_accumulation, make_wyckoff_distribution])
def test_diem_dung_lai_bang_diem_cua_trang_khi_cat_du_lieu(ev, make):
    df = make()
    cfg = load_config(str(ROOT / "config" / "v3.yaml"))
    f = ev.points_frame(analyze(df, cfg))
    places = set()
    for t in range(40, len(df), 9):
        assert f["score"].iat[t] == ev.product_score(df.iloc[:t + 1], "DEMO", cfg), df.index[t]
        places.add(int(np.sign(f["place"].iat[t])))
    assert len(places) >= 2      # có phiên trong vùng giá và phiên đã ra ngoài


def test_muc_nen_la_moi_phien_cung_nam_va_tru_theo_huong(ev):
    idx = pd.bdate_range("2019-01-01", periods=300)
    close = np.r_[np.linspace(10, 20, 150), np.linspace(20, 10, 150)]
    f = pd.DataFrame({k: 0 for k in ev.FACTORS}, index=idx)
    f["score"] = 50
    f.iloc[160:200, f.columns.get_loc("score")] = 76       # hướng giảm được ưu tiên đúng lúc giá giảm
    x = ev.measure(f, close)
    e = ev.edge(x[(x["group"] == "70–80") & (x["h"] == 5)], boot=False)
    year = pd.Series(close, index=idx).pct_change(5).shift(-5).iloc[ev.WARMUP:].loc["2019"].dropna()
    assert e["n"] == 40 and e["value"] == 100
    assert e["base"] == pytest.approx(100 * (year < 0).mean(), abs=0.1)
    move = ev.edge(x[(x["group"] == "70–80") & (x["h"] == 5)], "move", boot=False)
    assert move["value"] > 0 > -move["D"]                    # giá giảm khi hướng giảm được ưu tiên là số dương
    assert set(x.loc[x["group"] == "70–80", "side"]) == {"giảm"}


def test_phien_can_bang_va_phien_truoc_2018_khong_cham(ev):
    idx = pd.bdate_range("2017-06-01", periods=200)
    f = pd.DataFrame({k: 0 for k in ev.FACTORS}, index=idx)
    f["score"] = np.where(idx < ev.START, 80, 50)
    x = ev.measure(f, np.linspace(10, 12, 200))
    assert x.empty or not len(x[x["group"] != ""])


def test_cham_du_bon_tieu_chi(ev):
    def s(d: float, lo: float = 0.5) -> dict:
        return {"D": d, "lo": lo}
    good = ev.grade(s(3.0), [s(1.0), s(1.0)], [s(0.5)] * 3, s(0.4))
    assert good["accepted"] and good["gap"] == pytest.approx(2.5)
    assert not ev.grade(s(1.9), [s(1.0), s(1.0)], [s(0.5)] * 3, s(0.4))["ok1"]
    assert not ev.grade(s(3.0, lo=-0.1), [s(1.0), s(1.0)], [s(0.5)] * 3, s(0.4))["ok1"]
    assert not ev.grade(s(3.0), [s(1.0), s(-0.1)], [s(0.5)] * 3, s(0.4))["accepted"]
    assert not ev.grade(s(3.0), [s(1.0), s(1.0)], [s(0.5), s(2.5), s(0.0)], s(0.4))["ok3"]
    assert not ev.grade(s(3.0), [s(1.0), s(1.0)], [s(0.5)] * 2, s(0.4))["ok3"]                 # thiếu một bản placebo
    assert not ev.grade(s(3.0), [s(1.0), s(1.0)], [s(0.5)] * 3, s(np.nan))["accepted"]
