"""Job khớp lệnh Đầu tư giả lập sau phiên (#85 bước 4): nến phút DNSE giả, chỉ phiên đã đóng, thử lại, chạy lặp."""
from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta

import pytest

from wyckoff.data.dnse_ohlc import DnseDataError
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.job import run_match
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.minutes import dnse_minutes, parse_minutes
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore

DAY = date(2026, 11, 23)
ENV = {"WYCKOFF_DNSE_MD_API_KEY": "k", "WYCKOFF_DNSE_MD_API_SECRET": "bi-mat-xyz"}


def at(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def minute_json(d: date, rows, start=(9, 15)) -> dict:
    t0 = at(d, *start)
    ts = [int((t0 + timedelta(minutes=i)).timestamp()) for i in range(len(rows))]
    return {"t": ts, **{k: [r[i] for r in rows] for i, k in enumerate("ohlcv")}}


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", PaperConfig(), load_holidays())


# ------------------------------------------------------------------ nến phút DNSE

def test_doc_nen_phut_chi_giu_ngay_can_va_sap_theo_gio():
    data = minute_json(DAY, [(27.0, 27.1, 26.9, 27.0, 1_000), (27.0, 27.2, 27.0, 27.1, 2_000)])
    data = {k: list(reversed(v)) for k, v in data.items()}
    data["t"].append(int(at(DAY + timedelta(days=1), 9, 15).timestamp()))
    for k in "ohlcv":
        data[k].append(1)
    bars = parse_minutes(data, DAY)
    assert [(b.at.minute, b.volume) for b in bars] == [(15, 1_000), (16, 2_000)]
    assert parse_minutes({"t": []}, DAY) == []


def test_tai_nen_phut_ky_khoa_va_gui_resolution_1():
    seen = []

    def transport(url, headers):
        seen.append((url, headers))
        return 200, json.dumps(minute_json(DAY, [(27.0, 27.1, 26.9, 27.0, 1_000)])).encode()

    bars = dnse_minutes(environ=ENV, env_file=None, transport=transport)("hpg", DAY)
    assert len(bars) == 1
    url, headers = seen[0]
    assert "symbol=HPG" in url and "resolution=1" in url and "type=STOCK" in url
    assert headers and "bi-mat-xyz" not in url                       # có chữ ký, secret không nằm trong URL
    assert not any("bi-mat-xyz" in v for v in headers.values())


def test_tai_nen_phut_bao_loi_khoa():
    with pytest.raises(DnseDataError) as err:
        dnse_minutes(environ=ENV, transport=lambda u, h: (401, b"{}"))("HPG", DAY)
    assert err.value.kind == "auth"


# ------------------------------------------------------------------ job

def fake_fetch(bars_by_symbol, calls=None):
    def fetch(symbol, day):
        if calls is not None:
            calls.append((symbol, day))
        v = bars_by_symbol.get(symbol)
        if isinstance(v, Exception):
            raise v
        return v or []
    return fetch


def bars(*rows, d=DAY):
    t0 = at(d, 9, 15)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


def test_chua_dong_cua_thi_khong_tai_khong_chot(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    calls = []
    assert run_match(store, fake_fetch({}, calls), at(DAY, 14, 48)) == []
    assert calls == [] and store.orders()[0].status == "pending"


def test_khop_moi_ma_mot_lan_tai_va_chay_lap_khong_doi(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.for_user("minh").place("HPG", "HOSE", "buy", "LO", 26.0, 1_000, ref_k=27.10, now=at(DAY, 8, 31))
    calls = []
    fetch = fake_fetch({"HPG": bars((27.0, 27.1, 26.9, 27.0, 50_000))}, calls)
    [r] = run_match(store, fetch, at(DAY, 15, 10))
    assert calls == [("HPG", DAY)]
    assert (r.bars, r.statuses) == (1, {"filled": 1, "expired": 1})
    assert run_match(store, fetch, at(DAY, 16, 40)) == []
    assert len(store.fills()) == 1


def test_thu_khong_ghi(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    [r] = run_match(store, fake_fetch({"HPG": bars((27.0, 27.1, 26.9, 27.0, 50_000))}), at(DAY, 15, 10), dry_run=True)
    assert r.statuses == {"filled": 1}
    assert store.orders()[0].status == "pending" and store.fills() == []


def test_tai_loi_giu_lenh_toi_lan_sau_roi_het_han(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    store.place("FPT", "HOSE", "buy", "LO", 100.0, 100, ref_k=100.0, now=at(DAY, 8, 30))
    fetch = fake_fetch({"HPG": DnseDataError("mạng"), "FPT": bars((100.0, 100.5, 99.5, 100.0, 9_000))})
    res = {r.symbol: r for r in run_match(store, fetch, at(DAY, 15, 10))}
    assert res["HPG"].error and res["HPG"].statuses == {"pending": 1}
    assert res["FPT"].statuses == {"filled": 1}
    # Ngày 25/11 (24/11 nghỉ) trước giờ mở cửa: vẫn chờ; sau giờ mở cửa: hết hạn vì thiếu dữ liệu
    assert run_match(store, fetch, at(date(2026, 11, 25), 8, 50))[0].statuses == {"pending": 1}
    [r] = run_match(store, fake_fetch({}), at(date(2026, 11, 25), 9, 0))
    assert r.statuses == {"expired": 1}
    assert {o.symbol: o.reason for o in store.orders()}["HPG"] == "no_data"


def test_gioi_han_ngay_chot(store):
    store.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    fetch = fake_fetch({"HPG": bars((27.0, 27.1, 26.9, 27.0, 50_000))})
    assert run_match(store, fetch, at(DAY, 15, 10), through=date(2026, 11, 20)) == []
    assert store.orders()[0].status == "pending"
