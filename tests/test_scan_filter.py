"""Bộ lọc chạy ở server (`wyckoff/scan_filter.py`) ra đúng kết quả của trang Lọc cổ phiếu (`web/lib/screener.ts`)."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from wyckoff import scan_filter as sf

FIXTURE = json.loads((Path(__file__).resolve().parents[1] / "web" / "lib" / "fixtures" / "screener-filters.json").read_text(encoding="utf-8"))
CTX = sf.FilterContext(watched=set(FIXTURE["ctx"]["watched"]), held=set(FIXTURE["ctx"]["held"]))


def test_danh_sach_dieu_kien_khop_giao_dien():
    of = {t: [f for f in FIXTURE["fields"] if f["type"] == t] for t in ("range", "set", "event", "flag")}
    assert {f["id"] for f in of["range"]} == set(sf.RANGES)
    assert {f["id"]: tuple(f["options"]) for f in of["set"]} == sf.SETS
    assert [tuple(f["options"]) for f in of["event"]] == [sf.EVENTS]
    assert {f["id"] for f in of["flag"]} == set(sf.FLAGS)
    assert {f["id"] for f in FIXTURE["fields"] if f["rules"]} == sf.RULE_FIELDS


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda c: c["name"])
def test_ket_qua_nhu_giao_dien(case):
    conds = sf.normalize(case["filters"])
    assert conds == case["conds"]
    assert sf.needs_rules(conds) is case["needs_rules"]
    assert [r["symbol"] for r in FIXTURE["rows"] if sf.matches(r, conds, CTX)] == case["matches"]


def test_gia_tri_so_thuc_nguyen_van_khop():
    """JSON đọc ở Python phân biệt 5 và 5.0, JavaScript thì không."""
    conds = sf.normalize({"conds": [{"id": "event", "in": [], "within": 5.0, "confirmed": False}, {"id": "confidence_rank", "in": [3.0]}]})
    assert conds == [{"id": "event", "in": [], "within": 5, "confirmed": False}, {"id": "confidence_rank", "in": ["3"]}]
