"""Phần tách số liệu của scripts/check_macro.py (#83). Không gọi mạng."""
from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def cm():
    spec = importlib.util.spec_from_file_location("check_macro", ROOT / "scripts" / "check_macro.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["check_macro"] = module  # @dataclass tra module qua sys.modules
    spec.loader.exec_module(module)
    yield module
    sys.modules.pop("check_macro", None)


def test_vn_number(cm):
    assert cm.vn_number("25.659") == 25659
    assert cm.vn_number("26.891,00") == 26891.0
    assert cm.vn_number("5,09") == 5.09


def test_sbv_central_rate(cm):
    page = """<div><p>Ngân hàng Nhà nước Việt Nam công bố tỷ giá trung tâm của Đồng Việt Nam với Đô la Mỹ,
    áp dụng cho ngày 20/11/2026 như sau:</p><td>Tỷ giá</td><td>1 Đô la Mỹ = 25.659 VND</td>
    <script>var x = "1 Đô la Mỹ = 1 VND";</script></div>"""
    assert cm.parse_sbv_central_rate(page) == ("2026-11-20", 25659.0)


def test_sbv_central_rate_missing(cm):
    with pytest.raises(ValueError):
        cm.parse_sbv_central_rate("<p>Trang bảo trì</p>")


def test_vcb_usd(cm):
    xml = """<ExrateList><DateTime>11/20/2026 8:44:23 PM</DateTime>
    <Exrate CurrencyCode="AUD" CurrencyName="AUSTRALIAN DOLLAR" Buy="16,743.86" Transfer="16,912.99" Sell="17,455.16" />
    <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,570.00" Transfer="25,600.00" Sell="25,980.00" />
    </ExrateList>"""
    assert cm.parse_vcb_usd(xml) == ("11/20/2026 8:44:23 PM", 25600.0, 25980.0)


def test_nso_links_keep_order_and_dedupe(cm):
    page = '<a href="https://x/a.xlsx">1</a><a href="https://x/b.pdf">2</a><a href="https://x/a.xlsx">3</a>'
    assert cm.nso_links(page, r"\.(xlsx?|pdf)$") == ["https://x/a.xlsx", "https://x/b.pdf"]


def test_nso_cpi_table(cm):
    # Rút gọn từ sheet "Cả nước" của file CPI tháng 10/2026 (Cục Thống kê).
    rows = [
        ["Biểu 1", None, None, None, None, None],
        ["CHỈ SỐ GIÁ TIÊU DÙNG,", None, None, None, None, None],
        ["Tháng 10 năm 2026", None, None, None, None, None],
        [None, "CHỈ SỐ GIÁ THÁNG 10 NĂM 2026 SO VỚI:", None, None, None, "Bình quân 10 tháng"],
        [None, "Kỳ gốc\nnăm 2024", "Tháng 10\nnăm 2025", "Tháng 12\nnăm 2025", "Tháng 9\nnăm 2026", None],
        ["CHỈ SỐ GIÁ TIÊU DÙNG", 108.878355, 105.085098, 104.410323, 100.204, 104.574565],
        ["I. Hàng ăn và dịch vụ ăn uống", 107.05, 103.58, 101.84, 99.76, 104.61],
    ]
    assert cm.parse_nso_cpi_table(rows) == ("2026-10", 5.09)


def test_nso_cpi_table_without_yoy_column(cm):
    rows = [["Tháng 10 năm 2026"], [None, "Tháng 9\nnăm 2026"], ["CHỈ SỐ GIÁ TIÊU DÙNG", 100.2]]
    with pytest.raises(ValueError):
        cm.parse_nso_cpi_table(rows)


def test_imf_latest_observation(cm):
    data = {
        "dataSets": [{"series": {"0:0:0": {"observations": {"0": ["107.5"], "2": ["108.66"], "1": ["107.99"]}}}}],
        "structure": {"dimensions": {"observation": [{"values": [
            {"id": "2026-M07"}, {"id": "2026-M08"}, {"id": "2026-M09"}]}]}},
    }
    assert cm.parse_imf(data) == ("2026-M09", 108.66)
    assert cm.parse_imf({"data": data}) == ("2026-M09", 108.66)


def test_imf_empty(cm):
    with pytest.raises(ValueError):
        cm.parse_imf({"dataSets": [{"series": {}}], "structure": {}})


def test_fred_skips_missing_values(cm):
    data = {"observations": [{"date": "2026-11-17", "value": "4.10"}, {"date": "2026-11-18", "value": "."}]}
    assert cm.parse_fred(data) == ("2026-11-17", 4.10)


def test_months_behind(cm):
    today = date(2026, 11, 20)
    assert cm.months_behind("2026-M09", today) == 2
    assert cm.months_behind("2026-08", today) == 3
    assert cm.months_behind("2026-11-20", today) == 0
    assert cm.months_behind("2026-Q2", today) == 5
    assert cm.months_behind("2025", today) == 11
    assert cm.months_behind("không rõ", today) is None


def test_fred_without_key_is_not_failure(cm, monkeypatch, tmp_path):
    monkeypatch.delenv(cm.FRED_KEY_ENV, raising=False)
    monkeypatch.setattr(cm, "ENV_FILE", tmp_path / ".env")
    checks = cm.check_fred(date(2026, 11, 20))
    assert len(checks) == len(cm.FRED_SERIES)
    assert all(c.status == "thieu-khoa" and not c.failed for c in checks)
