"""Tab Thông tin của Đầu tư giả lập: cache chỉ số cơ bản, chỉ số từ OHLCV, route `/api/stocks/{mã}/summary`."""
from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from tests.test_symbols import listing_file
from wyckoff import fundamentals as fu
from wyckoff.data.cache import cache_path, save_cache
from wyckoff.synthetic import make_wyckoff_accumulation
from wyckoff.web.app import trial_allows

ROOT = Path(__file__).resolve().parents[1]


def frame(closes: list[float], *, start: str = "2026-01-05", spread: float = 1.0) -> pd.DataFrame:
    idx = pd.bdate_range(start, periods=len(closes), name="date")
    c = pd.Series(closes, index=idx, dtype=float)
    return pd.DataFrame({"open": c, "high": c + spread, "low": c - spread, "close": c,
                         "volume": [1000.0 * (i + 1) for i in range(len(c))]}, index=idx)


def test_chi_so_tu_ohlcv():
    closes = [10.0 + i * 0.1 for i in range(100)]
    s = fu.ohlcv_stats(frame(closes))
    last = closes[-1]
    assert s["price"] == round(last, 2) and s["as_of"] == pd.bdate_range("2026-01-05", periods=100)[-1].date().isoformat()
    assert s["low_52w"] == round(closes[0] - 1, 2) and s["high_52w"] == round(last + 1, 2)
    assert s["avg_vol_20d"] == round(sum(1000 * (i + 1) for i in range(80, 100)) / 20)
    assert s["perf_1m"] == round((last / closes[-22] - 1) * 100, 2)
    assert s["perf_3m"] == round((last / closes[-64] - 1) * 100, 2)
    # true range = max(H-L, |H-C trước|, |L-C trước|) = max(2; 1,1; 0,9) = 2
    assert s["atr"] == 2.0 and s["atr_pct"] == pytest.approx(2 / last * 100, abs=0.01)
    gap = fu.ohlcv_stats(frame([10.0] * 20 + [14.0]))          # nhảy giá: |H-C trước| = 5 lớn hơn H-L = 2
    assert gap["atr_pct"] == pytest.approx((13 * 2 + 5) / 14 / 14 * 100, abs=0.01)


def test_bien_do_52_tuan_chi_tinh_365_ngay():
    # 10 phiên đầu (đỉnh 51) cũ hơn 365 ngày so với phiên cuối nên không tính
    s = fu.ohlcv_stats(frame([50.0] * 10 + [20.0] * 300))
    assert s["high_52w"] == 21.0 and s["low_52w"] == 19.0


def test_thieu_phien_thi_khong_co_hieu_suat():
    s = fu.ohlcv_stats(frame([10.0] * 15))
    assert s["perf_1m"] is None and s["perf_3m"] is None and s["avg_vol_20d"] is None
    assert s["atr_pct"] is not None and s["atr"] == 2.0


def test_von_hoa_va_pe():
    df = frame([25.0] * 30, spread=0.5)
    fund = fu.Fundamental("HPG", 1_000_000, "Thép", 2500.0, "Q3/2026", "2026-11-27")
    s = fu.stock_summary("HPG", df, fund, "Hòa Phát", "HOSE")
    assert s["market_cap"] == 25_000 * 1_000_000 and s["pe"] == 10.0 and s["eps_ttm"] == 2500
    assert s["industry"] == "Thép" and s["exchange"] == "HOSE" and s["eps_period"] == "Q3/2026"
    lo = fu.stock_summary("HPG", df, fu.Fundamental("HPG", None, "", -300.0, "", ""))
    assert lo["pe"] is None and lo["eps_ttm"] == -300 and lo["market_cap"] is None and lo["industry"] is None
    none = fu.stock_summary("HPG", df, None)
    assert none["pe"] is None and none["eps_ttm"] is None and none["name"] is None


def test_dung_cache_tu_file_niem_yet_va_file_nhap_tay(tmp_path):
    xlsx = listing_file(tmp_path / "hose.xlsx", [("HPG", "Hòa Phát"), ("VNM", "Vinamilk")])
    manual = tmp_path / "fundamentals.csv"
    manual.write_text("symbol,industry,eps_ttm,eps_period\nhpg,Thép,2500,Q3/2026\nFPT,Công nghệ,,\n", encoding="utf-8")
    rows = fu.build_rows(fu.read_shares(xlsx), fu.read_manual(manual), date(2026, 11, 27))
    fu.write_cache(rows, tmp_path)
    got = fu.load_cache(tmp_path)
    assert set(got) == {"FPT", "HPG", "VNM"}
    assert got["HPG"] == fu.Fundamental("HPG", 100, "Thép", 2500.0, "Q3/2026", "2026-11-27")
    assert got["FPT"].shares is None and got["FPT"].eps_ttm is None and got["VNM"].industry == ""
    assert fu.load_cache(tmp_path / "khong-co") == {}


def test_file_nhap_tay_trong_repo_doc_duoc():
    assert isinstance(fu.read_manual(), dict)


def test_script_dry_run_khong_ghi(tmp_path, capsys):
    spec = importlib.util.spec_from_file_location("sync_fundamentals", ROOT / "scripts" / "sync_fundamentals.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    xlsx = listing_file(tmp_path / "hose.xlsx", [("HPG", "Hòa Phát")])
    args = ["--listing", str(xlsx), "--manual", str(tmp_path / "khong-co.csv"), "--cache-dir", str(tmp_path / "c")]
    assert script.main([*args, "--dry-run"]) == 0
    assert not (tmp_path / "c" / fu.FILE_NAME).exists() and "1 có cổ phiếu lưu hành" in capsys.readouterr().out
    assert script.main(args) == 0
    assert fu.load_cache(tmp_path / "c")["HPG"].shares == 100
    sys.modules.pop("sync_fundamentals", None)


def test_api_tom_tat_ma(tmp_path, db_url):
    cache = tmp_path / "cache"
    df = make_wyckoff_accumulation()
    save_cache(df, cache_path(cache, "HPG"))
    fu.write_cache([fu.Fundamental("HPG", 1_000_000, "Thép", 4000.0, "Q3/2026", "2026-11-27")], cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    assert c.get("/api/stocks/HPG/summary").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/stocks/hpg/summary")
    assert r.status_code == 200, r.text
    s = r.json()
    close = float(df["close"].iloc[-1])
    assert s["symbol"] == "HPG" and s["exchange"] == "HOSE" and "Hòa Phát" in s["name"] and s["industry"] == "Thép"
    assert s["price"] == round(close, 2) and s["market_cap"] == round(close * 1000) * 1_000_000
    assert s["pe"] == round(round(close * 1000) / 4000, 2)
    assert s["low_52w"] <= s["price"] <= s["high_52w"]
    assert c.get("/api/stocks/VNM/summary").status_code == 404
    assert c.get("/api/stocks/x!/summary").status_code == 422
    demo = c.get("/api/stocks/DEMO/summary").json()
    assert demo["pe"] is None and demo["perf_3m"] is not None


def test_phien_choi_thu_doc_duoc_tom_tat_ma():
    assert trial_allows("GET", "/api/stocks/HPG/summary")
    assert not trial_allows("POST", "/api/stocks/HPG/summary") and not trial_allows("GET", "/api/stocks/HPG/x")
