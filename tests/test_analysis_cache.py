"""Cache phân tích của API (wyckoff/web/store.py::AnalysisStore): hết TTL mà dữ liệu nguồn không đổi thì không phân tích
lại, CSV đổi thì phân tích lại; chỉ số so sánh phân tích một lần cho mọi mã; kết quả giống hệt bản không cache."""
from __future__ import annotations

import os

import pytest

import wyckoff.service as service
import wyckoff.web.store as store_mod
from wyckoff.data.cache import cache_path, save_cache
from wyckoff.market import benchmark_for
from wyckoff.synthetic import make_market_index, make_wyckoff_accumulation
from wyckoff.watchlist import Watch
from wyckoff.web.store import AnalysisStore, Settings, load_app_config


@pytest.fixture
def setup(tmp_path, monkeypatch):
    """Hai mã giả trong cache/ tạm (từ dữ liệu DEMO, dời ngày) và chỉ số so sánh; máy chủ offline."""
    daily = make_wyckoff_accumulation(start="2023-01-02")
    for sym, k in (("AAA", 1.0), ("BBB", 1.5)):
        save_cache(daily * k, cache_path(tmp_path, sym))
    settings = Settings(cache_dir=str(tmp_path), offline=True, no_llm=True)
    cfg = load_app_config(settings)
    save_cache(make_market_index(daily.index), cache_path(tmp_path, benchmark_for(cfg.data.exchange, cfg.market)))
    calls: list[int] = []
    real = store_mod.analyze

    def counting(df, c):
        calls.append(len(df))
        return real(df, c)

    monkeypatch.setattr(store_mod, "analyze", counting)
    monkeypatch.setattr(service, "analyze", counting)
    return settings, cfg, calls, tmp_path


def fresh(settings, cfg) -> AnalysisStore:
    return AnalysisStore(settings, cfg, lambda: (None, "tắt"))


def test_het_ttl_khong_phan_tich_lai_khi_csv_khong_doi(setup):
    settings, cfg, calls, _ = setup
    s = fresh(settings, cfg)
    first = s.watch_row(Watch("AAA", "2026-01-01"))
    assert len(calls) == 3                                   # mã, chỉ số, phiên trước
    settings.ttl_s = 0.0                                     # mọi bản đều đã hết hạn
    assert s.watch_row(Watch("AAA", "2026-01-01")) == first
    assert len(calls) == 3


def test_csv_doi_thi_phan_tich_lai(setup):
    settings, cfg, calls, tmp = setup
    s = fresh(settings, cfg)
    before = s.get("AAA", "1D").view
    settings.ttl_s = 0.0
    path = cache_path(tmp, "AAA")
    df = make_wyckoff_accumulation(start="2023-01-02")
    df.iloc[-1, df.columns.get_loc("close")] *= 1.01
    save_cache(df, path)
    st = os.stat(path)
    os.utime(path, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000_000))
    after = s.get("AAA", "1D").view
    assert after["bars"][-1]["c"] != before["bars"][-1]["c"]
    assert after == fresh(settings, cfg).get("AAA", "1D").view     # như phân tích từ đầu


def test_chi_so_phan_tich_mot_lan_cho_moi_ma(setup):
    settings, cfg, calls, _ = setup
    s = fresh(settings, cfg)
    s.get("AAA", "1D")
    s.get("BBB", "1D")
    assert len(calls) == 3                                   # AAA, BBB và chỉ số một lần


def test_ket_qua_giong_ban_khong_cache(setup, monkeypatch):
    """Dùng chỉ số đã phân tích sẵn cho cùng view như `load_market` tự tải và phân tích (cách cũ)."""
    settings, cfg, _, _ = setup
    s = fresh(settings, cfg)
    s.get("AAA", "1D")
    cached = s.get("BBB", "1D").view
    monkeypatch.setattr(AnalysisStore, "_market_index", lambda self, start: None)
    assert fresh(settings, cfg).get("BBB", "1D").view == cached


def test_khong_offline_so_bang_bam_noi_dung(setup):
    """Không có dấu file (máy có nguồn dữ liệu): đọc lại OHLCV, cùng nội dung thì không phân tích lại."""
    settings, cfg, calls, _ = setup
    s = fresh(settings, cfg)
    s._stamp = lambda symbols: None   # type: ignore[method-assign]
    s.watch_row(Watch("AAA", "2026-01-01"))
    n = len(calls)
    settings.ttl_s = 0.0
    s.watch_row(Watch("AAA", "2026-01-01"))
    assert len(calls) == n


def test_refresh_luon_phan_tich_lai(setup):
    settings, cfg, calls, _ = setup
    s = fresh(settings, cfg)
    s.get("AAA", "1D")
    n = len(calls)
    s.get("AAA", "1D", refresh=True)
    assert len(calls) == n + 1                               # chỉ số không đổi nên không phân tích lại


def test_ma_thieu_du_lieu_van_bao_loi(setup):
    settings, cfg, _, _ = setup
    row = fresh(settings, cfg).watch_row(Watch("ZZZ", "2026-01-01"))
    assert row["error"] and row["symbol"] == "ZZZ"
