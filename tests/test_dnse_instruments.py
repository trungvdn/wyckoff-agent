"""Danh sách cổ phiếu từ DNSE /instruments và đo thanh khoản HNX, UPCOM (scripts/sync_liquid.py). Không gọi mạng."""
import json
import sys
from pathlib import Path

import pandas as pd

from wyckoff.data.dnse_instruments import fetch_stocks, parse_stocks

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from sync_liquid import group_of, median_value_bn  # noqa: E402

from wyckoff.symbols import SymbolInfo  # noqa: E402

ROWS = [
    {"symbol": "HPG", "marketId": "STO", "securityGroupId": "ST", "name": "CTCP Tập đoàn Hòa Phát"},
    {"symbol": "ADC", "marketId": "STX", "securityGroupId": "ST", "name": "CTCP  Mỹ thuật"},
    {"symbol": "A32", "marketId": "UPX", "securityGroupId": "ST", "shortName": "CTCP 32"},
    {"symbol": "CHPG2601", "marketId": "STO", "securityGroupId": "EW", "name": "Chứng quyền"},
    {"symbol": "E1VFVN30", "marketId": "STO", "securityGroupId": "EF", "name": "Quỹ ETF"},
    {"symbol": "41I1GC000", "marketId": "DVX", "securityGroupId": "FU", "name": "Phái sinh"},
]


def test_parse_stocks_keeps_only_three_letter_stocks():
    assert parse_stocks(ROWS) == {"HPG": ("HOSE", "CTCP Tập đoàn Hòa Phát"), "ADC": ("HNX", "CTCP Mỹ thuật"),
                                  "A32": ("UPCOM", "CTCP 32")}


def test_fetch_stocks_pages_until_total():
    pages = [{"data": ROWS[:3], "total": 6}, {"data": ROWS[3:], "total": 6}]
    calls = []

    def transport(url, headers):
        calls.append(url)
        return 200, json.dumps(pages[len(calls) - 1]).encode()

    out = fetch_stocks(environ={"WYCKOFF_DNSE_MD_API_KEY": "k", "WYCKOFF_DNSE_MD_API_SECRET": "s"},
                       env_file=Path("khong-co.env"), transport=transport)
    assert len(calls) == 2 and set(out) == {"HPG", "ADC", "A32"}


def test_median_value_bn():
    f = pd.DataFrame({"time": pd.date_range("2026-10-01", periods=20), "close": 10.0, "volume": 100_000.0})
    assert median_value_bn(f, 20, 15) == 1.0           # 10.000 đ × 100.000 cp = 1 tỷ
    assert median_value_bn(f.head(10), 20, 15) is None  # chưa đủ phiên


def test_ma_tu_hnx_sang_hose_van_xet_thanh_khoan():
    assert group_of(SymbolInfo("SHS", "HOSE", "SHS", "", "HNX", "2026-12-28")) == "HNX"
    assert group_of(SymbolInfo("HPG", "HOSE", "HPG")) == "HOSE" and group_of(SymbolInfo("ACV", "UPCOM", "ACV")) == "UPCOM"
