"""scripts/check_macro.py (#83): tóm tắt kết quả và thiếu khóa FRED. Không gọi mạng; bộ tách số test ở
tests/test_macro_sources.py."""
from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path

import pytest

from wyckoff import macro_sources as ms
from wyckoff.macro import Observation

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def cm():
    spec = importlib.util.spec_from_file_location("check_macro", ROOT / "scripts" / "check_macro.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["check_macro"] = module  # @dataclass tra module qua sys.modules
    spec.loader.exec_module(module)
    yield module
    sys.modules.pop("check_macro", None)


def test_thieu_khoa_fred_khong_tinh_la_loi(cm, monkeypatch, tmp_path):
    monkeypatch.delenv("WYCKOFF_FRED_API_KEY", raising=False)
    monkeypatch.setattr(cm, "ENV_FILE", tmp_path / ".env")
    checks = cm.check_fred(date(2026, 11, 20))
    assert len(checks) == len(ms.FRED_SERIES)
    assert all(c.status == "thieu-khoa" and not c.failed for c in checks)


def test_tom_tat_moi_chuoi_mot_dong_ky_moi_nhat(cm):
    obs = [Observation("vn_cpi_yoy", "2026-08-31", 4.9, "imf"), Observation("vn_cpi_yoy", "2026-09-30", 5.0, "imf"),
           Observation("vn_usd_avg", "2026-08-31", 25534.42, "imf")]
    rows = cm.summarize("imf", obs, date(2026, 11, 20))
    assert [(r.series, r.period, r.value, r.note) for r in rows] == [
        ("CPI so cùng kỳ", "2026-09-30", "5,00 %", "2 kỳ, chậm 2 tháng"),
        ("USD/VND bình quân tháng", "2026-08-31", "25.534,42 VND", "1 kỳ, chậm 3 tháng"),
    ]


def test_nguon_loi_thanh_mot_dong_loi(cm):
    def boom():
        raise ValueError("không thấy bài công bố CPI")
    [row] = cm.grouped("nso", "Cục Thống kê", boom, date(2026, 11, 20))
    assert row.failed and "không thấy bài công bố CPI" in row.note
