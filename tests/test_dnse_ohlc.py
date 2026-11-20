"""Nến ngày lấy thẳng từ DNSE (#46): đọc dữ liệu, khóa, lỗi, chọn nguồn. Transport giả, không gọi mạng."""
from __future__ import annotations

import json
import urllib.parse
from datetime import datetime
from zoneinfo import ZoneInfo

import pandas as pd
import pytest

from wyckoff.config import DataConfig
from wyckoff.data import fetcher
from wyckoff.data.cache import cache_path, load_cache
from wyckoff.data.dnse_ohlc import KEY_ENV, SECRET_ENV, DnseDataError, dnse_keys, dnse_ohlcv, parse_ohlc
from wyckoff.data.fetcher import RateLimitError, index_price_source, normalize_ohlcv, price_source
from wyckoff.data.loader import get_ohlcv

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ENV = {KEY_ENV: "khoa-thu", SECRET_ENV: "bi-mat-thu"}
AFTER_CLOSE = datetime(2030, 1, 1, 16, 0, tzinfo=TZ)


def ts(day: str) -> int:
    """Nến ngày của DNSE: 00:00 giờ Việt Nam, giây Unix."""
    return int(datetime.fromisoformat(day).replace(tzinfo=TZ).timestamp())


def bars(days: list[str], base: float = 20.0) -> dict:
    n = len(days)
    return {"t": [ts(d) for d in days], "o": [base + i for i in range(n)], "h": [base + i + 1 for i in range(n)],
            "l": [base + i - 1 for i in range(n)], "c": [base + i + 0.5 for i in range(n)],
            "v": [1_000_000 + i for i in range(n)], "nextTime": 0}


class FakeDnse:
    """Giả `GET /price/ohlc`: lọc nến theo from/to, ghi lại từng yêu cầu."""

    def __init__(self, data: dict | None = None, status: int = 200, body: bytes | None = None) -> None:
        self.data, self.status, self.body = data or {}, status, body
        self.calls: list[tuple[str, dict, dict]] = []

    def __call__(self, url: str, headers: dict[str, str]) -> tuple[int, bytes]:
        parts = urllib.parse.urlsplit(url)
        query = dict(urllib.parse.parse_qsl(parts.query))
        self.calls.append((parts.path, query, headers))
        if self.status != 200:
            return self.status, self.body or b"{}"
        keep = [i for i, t in enumerate(self.data.get("t", [])) if int(query["from"]) <= t <= int(query["to"])]
        out = {k: [v[i] for i in keep] for k, v in self.data.items() if isinstance(v, list)}
        return 200, json.dumps({**out, "nextTime": 0}).encode()


def test_doc_nen_ngay_theo_gio_viet_nam() -> None:
    """t là 00:00 giờ Việt Nam (17:00 UTC hôm trước): ngày phải là ngày giao dịch, không lùi một ngày."""
    df = normalize_ohlcv(parse_ohlc(bars(["2026-11-18", "2026-11-19"])))
    assert list(df.index.strftime("%Y-%m-%d")) == ["2026-11-18", "2026-11-19"]
    assert df.loc["2026-11-19", "close"] == 21.5 and df.loc["2026-11-19", "volume"] == 1_000_001


def test_rong_va_lech_cot() -> None:
    assert parse_ohlc({"t": []}).empty and parse_ohlc(None).empty
    with pytest.raises(DnseDataError):
        parse_ohlc({"t": [1, 2], "o": [1], "h": [1, 2], "l": [1, 2], "c": [1, 2], "v": [1, 2]})


def test_ky_va_gui_dung_tham_so() -> None:
    """Chỉ GET /price/ohlc khung 1D, ký HMAC; chỉ số gửi type=INDEX; khóa không nằm trong URL."""
    fake = FakeDnse(bars(["2026-11-19"]))
    dnse_ohlcv("INDEX", environ=ENV, transport=fake)("vnindex", "2026-11-01", "2026-11-19")
    path, query, headers = fake.calls[0]
    assert path == "/price/ohlc"
    assert query["symbol"] == "VNINDEX" and query["type"] == "INDEX" and query["resolution"] == "1D"
    assert int(query["from"]) == ts("2026-11-01") and int(query["to"]) == ts("2026-11-19") + 86399
    assert headers["X-API-Key"] == "khoa-thu" and "X-Signature" in headers
    assert "bi-mat-thu" not in json.dumps(fake.calls)


def test_khoa_bien_moi_truong_thang_env_file(tmp_path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(f"{KEY_ENV}=tu-file\n{SECRET_ENV}=s\nWYCKOFF_DNSE_MD_BASE_URL=https://khac.test/\n", encoding="utf-8")
    assert dnse_keys({}, env_file) == ("tu-file", "s", "https://khac.test")
    assert dnse_keys({KEY_ENV: "tu-env"}, env_file)[0] == "tu-env"


def test_thieu_khoa_khong_goi_mang(tmp_path) -> None:
    fake = FakeDnse(bars(["2026-11-19"]))
    with pytest.raises(DnseDataError) as err:
        dnse_ohlcv(environ={}, env_file=tmp_path / "khong-co", transport=fake)("HPG", "2026-11-01", "2026-11-19")
    assert err.value.kind == "credential" and KEY_ENV in str(err.value)
    assert fake.calls == []


@pytest.mark.parametrize(("status", "body", "expect", "kind"), [
    (401, b'{"message":"API key not found in storage"}', DnseDataError, "auth"),
    (400, b'{"status":400,"code":"BAD_REQUEST","message":"invalid symbol"}', DnseDataError, "unsupported"),
    (429, b"{}", RateLimitError, None),
    (500, b"{}", DnseDataError, "source"),
])
def test_ma_loi(status, body, expect, kind) -> None:
    fake = FakeDnse(status=status, body=body)
    with pytest.raises(expect) as err:
        dnse_ohlcv(environ=ENV, transport=fake)("XYZQ", "2026-11-01", "2026-11-19")
    if kind:
        assert err.value.kind == kind
    assert "khoa-thu" not in str(err.value) and "bi-mat-thu" not in str(err.value)


def test_ma_khong_ton_tai_bao_khong_co_ma() -> None:
    """Thông báo chứa "không có mã" để trang cổ phiếu trả 404 thay vì 502 (service.load_ohlcv)."""
    fake = FakeDnse(status=400, body=b'{"message":"invalid symbol"}')
    with pytest.raises(DnseDataError, match="không có mã XYZQ"):
        dnse_ohlcv(environ=ENV, transport=fake)("XYZQ", "2026-11-01", "2026-11-19")


def test_chia_trang_theo_next_time() -> None:
    """Có nextTime thì gọi tiếp từ mốc đó, gộp và bỏ trùng."""
    first = {**bars(["2026-11-17", "2026-11-18"]), "nextTime": ts("2026-11-18")}
    second = bars(["2026-11-18", "2026-11-19"], base=21.0)
    replies = iter([first, second])
    seen: list[dict] = []

    def transport(url, headers):
        seen.append(dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query)))
        return 200, json.dumps(next(replies)).encode()

    df = normalize_ohlcv(dnse_ohlcv(environ=ENV, transport=transport)("HPG", "2026-11-01", "2026-11-19"))
    assert len(seen) == 2 and int(seen[1]["from"]) == ts("2026-11-18")
    assert list(df.index.strftime("%d")) == ["17", "18", "19"]


# ------------------------------------------------------------ chọn nguồn theo cấu hình

def use_fake(monkeypatch, fake) -> None:
    """price_source tạo dnse_ohlcv() không tham số: thay bằng bản dùng transport giả và khóa thử."""
    from wyckoff.data import dnse_ohlc

    real = dnse_ohlc.dnse_ohlcv
    monkeypatch.setattr(dnse_ohlc, "dnse_ohlcv", lambda kind="STOCK": real(kind, environ=ENV, transport=fake))


def test_mac_dinh_van_la_vnstock(monkeypatch) -> None:
    """Config() giữ hành vi cũ cho backtest: provider vnstock, không đụng DNSE trực tiếp."""
    assert DataConfig().provider == "vnstock"
    called = []
    monkeypatch.setattr(fetcher, "vnstock_source", lambda *a, **k: called.append(a) or (lambda *x: None))
    price_source(DataConfig())
    assert called


def test_v3_dung_dnse() -> None:
    from pathlib import Path

    from wyckoff.config import load_config

    cfg = load_config(Path(__file__).resolve().parents[1] / "config" / "v3.yaml")
    assert cfg.data.provider == "dnse"


def test_dnse_ma_niem_yet_muon_khong_roi_sang_vnstock(monkeypatch) -> None:
    """DNSE có dữ liệu thì dùng luôn dù không phủ từ start (mã niêm yết sau start), không lấy vnstock."""
    use_fake(monkeypatch, FakeDnse(bars(["2018-05-17", "2018-05-18"])))
    monkeypatch.setattr(fetcher, "_vnstock_installed", lambda: True)
    monkeypatch.setattr(fetcher, "_equity_ohlcv", lambda src: (lambda *a: pytest.fail("không được gọi vnstock")))
    df = normalize_ohlcv(price_source(DataConfig(provider="dnse"))("VHM", "2016-01-01", "2018-05-18"))
    assert df.index[0] == pd.Timestamp("2018-05-17")


def test_dnse_loi_khoa_du_phong_vnstock(monkeypatch) -> None:
    use_fake(monkeypatch, FakeDnse(status=401, body=b'{"message":"API key not found in storage"}'))
    monkeypatch.setattr(fetcher, "_vnstock_installed", lambda: True)
    monkeypatch.setattr(fetcher, "_equity_ohlcv", lambda src: (lambda s, a, b: parse_ohlc(bars(["2026-11-19"]))))
    df = normalize_ohlcv(price_source(DataConfig(provider="dnse"))("HPG", "2026-11-19", "2026-11-19"))
    assert len(df) == 1


def test_tat_du_phong_thi_bao_loi_dnse(monkeypatch) -> None:
    use_fake(monkeypatch, FakeDnse(status=401, body=b"{}"))
    monkeypatch.setattr(fetcher, "_vnstock_installed", lambda: True)
    with pytest.raises(RuntimeError, match="WYCKOFF_DNSE_MD_API_KEY"):
        price_source(DataConfig(provider="dnse", vnstock_fallback=False))("HPG", "2026-11-01", "2026-11-19")


def test_chi_so_qua_dnse(monkeypatch) -> None:
    fake = FakeDnse(bars(["2026-11-18", "2026-11-19"], base=1700.0))
    use_fake(monkeypatch, fake)
    monkeypatch.setattr(fetcher, "_vnstock_installed", lambda: False)
    df = normalize_ohlcv(index_price_source(DataConfig(provider="dnse"))("VNINDEX", "2026-11-18", "2026-11-19"))
    assert fake.calls[0][1]["type"] == "INDEX" and df.iloc[-1]["close"] == 1701.5


def test_cap_nhat_cache_tang_dan_qua_dnse(tmp_path, monkeypatch) -> None:
    """get_ohlcv với provider dnse: lần sau chỉ tải phần mới, vùng chồng lấn khớp thì nối vào cache."""
    days = [d.strftime("%Y-%m-%d") for d in pd.bdate_range("2024-01-01", periods=60)]
    fake = FakeDnse(bars(days))
    use_fake(monkeypatch, fake)
    monkeypatch.setattr(fetcher, "_vnstock_installed", lambda: False)
    cfg = DataConfig(provider="dnse")
    get_ohlcv("HPG", "2024-01-01", days[40], cache_dir=tmp_path, cfg=cfg, now=AFTER_CLOSE)
    out = get_ohlcv("HPG", "2024-01-01", days[-1], cache_dir=tmp_path, cfg=cfg, now=AFTER_CLOSE)
    assert len(fake.calls) == 2 and int(fake.calls[1][1]["from"]) > ts("2024-02-01")
    assert len(out) == 60
    pd.testing.assert_frame_equal(load_cache(cache_path(tmp_path, "HPG")), out, check_freq=False)
