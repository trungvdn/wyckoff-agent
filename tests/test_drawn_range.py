"""`ranges[].drawn`: khung vẽ trên biểu đồ khi giá đã thoát range và chưa có cấu trúc mới (GEX 12/2026)."""
from __future__ import annotations

from types import SimpleNamespace

import pytest

import wyckoff.web.viewmodel as vm
from tests.test_range_anchor import FAIL, RETEST, V3, _frame
from wyckoff.agent.payload import build_payload
from wyckoff.pipeline import analyze


def _drawn(view: dict) -> list[int]:
    return [r["id"] for r in view["ranges"] if r["drawn"]]


def test_khung_cua_range_vua_thoat(monkeypatch: pytest.MonkeyPatch) -> None:
    res = analyze(_frame(RETEST + FAIL), V3)
    payload = build_payload(res, "AAA")
    view = vm.build_view(res, payload, "AAA", "1D")
    assert _drawn(view) == [r["id"] for r in view["ranges"] if r["current"]]
    # SC mới sau khi thoát: cấu trúc hiện tại chưa có range, khung vẫn là range mà pha E thuộc về
    monkeypatch.setattr(vm, "current_structure", lambda _: SimpleNamespace(events=[], rng=None))
    view = vm.build_view(res, payload, "AAA", "1D")
    assert not any(r["current"] for r in view["ranges"])
    assert _drawn(view) == [res.revision.phase_segments[-1].range_id]
