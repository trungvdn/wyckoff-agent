"""Tóm tắt vĩ mô viết ở máy phát triển rồi đẩy lên VM (wyckoff/macro_remote.py). Không gọi mạng: LLM là FakeClient,
lệnh ssh là hàm gọi thẳng phía VM."""
from __future__ import annotations

import importlib.util
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from wyckoff import macro_remote as mr
from wyckoff.agent import macro_summary as sm
from wyckoff.agent.llm import FakeClient, LLMError, Usage
from wyckoff.macro import MacroStore, Observation, period_end

ROOT = Path(__file__).resolve().parents[1]
DAY = "2026-11-21"
NOW = datetime(2026, 11, 21, 17, 0, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))


@pytest.fixture
def store(db) -> MacroStore:
    s = MacroStore(db)
    cpi = [3.0 + 0.05 * i for i in range(19)] + [3.4, 3.5, 3.6]            # 22 tháng 01/2025 – 10/2026
    s.save([Observation("vn_cpi_yoy", period_end(2025 + i // 12, i % 12 + 1), v, "nso", published="2026-11-06")
            for i, v in enumerate(cpi)], fetched="2026-11-06")
    s.save([Observation("us_10y", d, v, "fred", published=d) for d, v in
            [("2026-09-15", 4.9), ("2026-10-15", 5.1), ("2026-11-18", 5.0)]], fetched=DAY)
    return s


def good(store: MacroStore, region: str) -> dict:
    """Bản tóm tắt đạt kiểm tra: bản theo mẫu do code viết (con số lấy từ payload)."""
    return sm.template_summary(sm.build_payload(store, region, DAY))


def item(store: MacroStore, region: str = "vn", model: str = "gemini-x", summary: dict | None = None) -> dict:
    return {"region": region, "day": DAY, "model": model, "summary": summary or good(store, region),
            "usage": {"calls": 1, "input_tokens": 2600, "output_tokens": 1500}}


def test_export_moi_vung_co_so_lieu_va_co_up_to_date(store):
    out = mr.export_payloads(store, DAY, "gemini-x")
    assert [(o["region"], o["up_to_date"]) for o in out] == [("vn", False), ("world", False)]
    assert out[0]["payload"]["indicators"] and out[0]["day"] == DAY
    mr.import_summaries(store, [item(store, "vn")], now=NOW)
    again = {o["region"]: o["up_to_date"] for o in mr.export_payloads(store, DAY, "gemini-x")}
    assert again == {"vn": True, "world": False}
    # đổi model thì viết lại
    assert {o["region"]: o["up_to_date"] for o in mr.export_payloads(store, DAY, "gemini-y")}["vn"] is False


def test_import_luu_ban_llm_va_ghi_token(store):
    seen = []
    res = mr.import_summaries(store, [item(store, "vn")], now=NOW, record=lambda r, m, u: seen.append((r, m, u)))
    assert res == [{"region": "vn", "saved": True}]
    s = store.summary("vn", DAY)
    payload = sm.build_payload(store, "vn", DAY)
    assert (s["source"], s["model"], s["hash"]) == ("llm", "gemini-x", sm.payload_hash(payload, "gemini-x"))
    assert s["created"] == "2026-11-21T17:00:00+07:00" and s["sentences"]
    (region, model, usage), = seen
    assert (region, model, usage.input_tokens, usage.output_tokens, usage.calls) == ("vn", "gemini-x", 2600, 1500, 1)


def test_import_tu_choi_con_so_khong_co_trong_so_lieu_cua_vm(store):
    bad = good(store, "vn")
    bad["points"][0]["text"] = "CPI tăng lên 77,77% trong tháng 10/2026."
    res = mr.import_summaries(store, [item(store, "vn", summary=bad)], now=NOW,
                              record=lambda *a: pytest.fail("bản bị từ chối không ghi chi phí"))
    assert res[0]["saved"] is False and "77,77" in res[0]["error"]
    assert store.summary("vn", DAY) is None


@pytest.mark.parametrize("change,message", [
    ({"region": "mars"}, "vùng không hợp lệ"),
    ({"day": "21/11/2026"}, "ngày không hợp lệ"),
    ({"day": "2026-11-22"}, "ở tương lai"),
    ({"model": ""}, "thiếu tên model"),
    ({"summary": "văn bản"}, "points"),
])
def test_import_tu_choi_dau_vao_sai_dang(store, change, message):
    res = mr.import_summaries(store, [{**item(store, "vn"), **change}], now=NOW)
    assert res[0]["saved"] is False and message in res[0]["error"]
    with pytest.raises(mr.ImportRejected):
        mr.import_summaries(store, {"region": "vn"}, now=NOW)
    assert store.summary("vn", DAY) is None


def test_import_mot_vung_loi_khong_chan_vung_khac(store):
    res = mr.import_summaries(store, [item(store, "vn", summary={"points": []}), item(store, "world")], now=NOW)
    assert [r["saved"] for r in res] == [False, True]
    assert store.summary("world", DAY)["source"] == "llm"


def test_usage_bi_ep_ve_khoang_hop_ly(store):
    seen = []
    it = item(store, "vn")
    it["usage"] = {"calls": -5, "input_tokens": 10**12, "output_tokens": 7, "ignored": 1}
    mr.import_summaries(store, [it], now=NOW, record=lambda r, m, u: seen.append(u))
    assert (seen[0].calls, seen[0].input_tokens, seen[0].output_tokens) == (0, 10_000_000, 7)


class Vm:
    """Phía VM giả: gọi thẳng export/import trên store, như macro_summary_remote.py qua ssh."""

    def __init__(self, store: MacroStore) -> None:
        self.store, self.calls = store, []

    def __call__(self, args: str, stdin: str | None) -> str:
        self.calls.append(args.split()[0])
        if args.startswith("export"):
            parts = args.split()
            model, day = parts[parts.index("--model") + 1], parts[parts.index("--day") + 1]
            return json.dumps(mr.export_payloads(self.store, day, model), ensure_ascii=False)
        return json.dumps(mr.import_summaries(self.store, json.loads(stdin), now=NOW), ensure_ascii=False)


def llm_output(store: MacroStore, region: str) -> str:
    return json.dumps(good(store, region), ensure_ascii=False)


def test_push_viet_bang_llm_roi_day_len_va_lan_sau_khong_viet_lai(store):
    vm, logs = Vm(store), []
    client = FakeClient([llm_output(store, "vn"), llm_output(store, "world")], model="gemini-x")
    assert mr.push_summaries(vm, client, DAY, log=logs.append) == 0
    assert vm.calls == ["export", "import"] and store.summary("world", DAY)["source"] == "llm"
    assert any("đã lưu trên VM" in line for line in logs)

    vm.calls.clear()                                                   # số liệu không đổi: không gọi LLM, không import
    assert mr.push_summaries(vm, FakeClient([], model="gemini-x"), DAY, log=logs.append) == 0
    assert vm.calls == ["export"]


def test_push_llm_loi_thi_khong_day_ban_theo_mau_va_bao_loi(store):
    vm = Vm(store)
    client = FakeClient([LLMError("HTTP 400"), LLMError("HTTP 400"), llm_output(store, "world")], model="gemini-x")
    logs: list[str] = []
    assert mr.push_summaries(vm, client, DAY, log=logs.append) == 1     # vn lỗi, world vẫn đẩy
    assert store.summary("vn", DAY) is None and store.summary("world", DAY)["source"] == "llm"
    assert any(line.startswith("vn: LỖI") for line in logs)


def test_push_dry_run_khong_goi_import(store):
    vm, logs = Vm(store), []
    client = FakeClient([llm_output(store, "vn"), llm_output(store, "world")], model="gemini-x")
    assert mr.push_summaries(vm, client, DAY, dry_run=True, log=logs.append) == 0
    assert vm.calls == ["export"] and store.summary("vn", DAY) is None
    assert any(line.startswith("  ") for line in logs)                  # in nội dung từng ý


def test_push_bao_loi_khi_vm_tu_choi(store, monkeypatch):
    """Máy gửi tưởng bản đạt (ví dụ code kiểm tra lệch phiên bản với VM) nhưng VM kiểm lại bằng số của mình và từ chối."""
    bad = good(store, "vn")
    bad["points"][0]["text"] = "CPI 77,77% tháng 10/2026."
    res = sm.SummaryResult(sm.build_payload(store, "vn", DAY), sm.normalize_summary(bad), "llm", "gemini-x", 1, [], Usage())
    monkeypatch.setattr(sm, "summarize", lambda payload, client: res)
    logs: list[str] = []
    assert mr.push_summaries(Vm(store), FakeClient([], model="gemini-x"), DAY, log=logs.append) == 2   # cả hai vùng bị từ chối
    assert store.summary("vn", DAY) is None and any("VM từ chối" in line for line in logs)


@pytest.fixture
def sync():
    spec = importlib.util.spec_from_file_location("sync_macro_remote", ROOT / "scripts" / "sync_macro.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_vm_che_do_remote_khong_goi_llm_va_khong_ghi_de_ban_llm(sync, store, pg_env, monkeypatch, capsys):
    monkeypatch.delenv("WYCKOFF_NO_LLM", raising=False)
    monkeypatch.setenv("WYCKOFF_LLM_DAILY_BUDGET_USD", "0")
    monkeypatch.setenv("WYCKOFF_MACRO_LLM", "remote")
    monkeypatch.setattr(sync, "make_client", lambda model: pytest.fail("chế độ remote không gọi LLM"))
    assert sync.write_summaries(store, DAY) == 0
    assert store.summary("vn", DAY)["source"] == "template"

    mr.import_summaries(store, [item(store, "vn")], now=NOW)            # 17:00 máy phát triển đẩy bản LLM lên
    assert store.summary("vn", DAY)["source"] == "llm"
    capsys.readouterr()
    assert sync.write_summaries(store, "2026-11-22") == 0               # ngày sau, số không đổi: giữ bản LLM
    out = capsys.readouterr().out
    assert "giữ bản cũ (llm)" in out and store.summary("vn", "2026-11-22")["source"] == "llm"

    store.save([Observation("vn_cpi_yoy", "2026-11-30", 3.9, "nso", published="2026-11-23")], fetched="2026-11-23")
    assert sync.write_summaries(store, "2026-11-23") == 0               # số liệu đổi: viết bản theo mẫu tới 17:00
    assert store.summary("vn", "2026-11-23")["source"] == "template"


def test_same_numbers_bo_qua_ngay_xem():
    a = {"version": 1, "as_of": "21/11/2026", "indicators": [{"id": "x", "v": 1}]}
    b = {**a, "as_of": "22/11/2026"}
    assert mr.same_numbers(sm.payload_json(a), b)
    assert not mr.same_numbers(sm.payload_json(a), {**b, "indicators": []})
    assert not mr.same_numbers(None, b) and not mr.same_numbers("không phải json", b)


def test_usage_khong_phai_so_bi_tu_choi(store):
    it = item(store, "vn")
    it["usage"] = {"input_tokens": "nhiều"}
    res = mr.import_summaries(store, [it], now=NOW)
    assert res[0]["saved"] is False and "usage" in res[0]["error"] and store.summary("vn", DAY) is None
