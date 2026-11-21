"""Tóm tắt kỳ này của trang Vĩ mô (#83 bước 4, wyckoff/agent/macro_summary.py). Không gọi mạng: LLM là FakeClient."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff.agent import macro_summary as sm
from wyckoff.agent.llm import FakeClient, LLMError
from wyckoff.llm_usage import UsageStore
from wyckoff.macro import MacroStore, Observation, period_end
from wyckoff.web.app import Settings, create_app

ROOT = Path(__file__).resolve().parents[1]
DAY = "2026-11-21"


def monthly(series: str, values: list[float], year: int = 2024, month: int = 1, published: str = "2026-11-06",
            source: str = "nso"):
    out = []
    for i, v in enumerate(values):
        y, m = year + (month - 1 + i) // 12, (month - 1 + i) % 12 + 1
        out.append(Observation(series, period_end(y, m), v, source, published=published))
    return out


@pytest.fixture
def store(db) -> MacroStore:
    s = MacroStore(db)
    # CPI tới 10/2026, tăng các tháng cuối; 22 kỳ nên chưa xét cao nhất 24 tháng
    cpi = [3.0 + 0.05 * i for i in range(19)] + [3.4, 3.5, 3.6]           # 22 tháng 01/2025 – 10/2026
    s.save(monthly("vn_cpi_yoy", cpi, year=2025), fetched="2026-11-06")
    # Xuất khẩu, nhập khẩu 26 tháng tới 10/2026, thiếu 09/2026: so với 08/2026
    exp = [30000 + 500 * i for i in range(26)]
    imp = [29000 + 400 * i for i in range(26)]
    obs = [o for o in monthly("vn_exports", exp, year=2024, month=9) + monthly("vn_imports", imp, year=2024, month=9)
           if o.period != "2026-09-30"]
    s.save(obs, fetched="2026-11-06")
    # Lãi suất tái cấp vốn: hai quyết định
    s.save([Observation("vn_refi_rate", "2020-10-01", 5.0, "sbv", published="2020-10-01"),
            Observation("vn_refi_rate", "2023-06-19", 4.5, "sbv", published="2023-06-16")], fetched=DAY)
    # Liên ngân hàng qua đêm: một ngày
    s.save([Observation("vn_interbank_on", "2026-11-19", 4.1, "sbv", published="2026-11-19")], fetched=DAY)
    # Tỷ giá trung tâm: cuối tháng tăng 3 tháng rồi giảm trong tháng 11 (chưa trọn)
    s.save([Observation("vn_central_rate", d, v, "sbv", published=d) for d, v in
            [("2026-07-31", 25000), ("2026-08-31", 25100), ("2026-09-30", 25200), ("2026-10-31", 25300),
             ("2026-11-20", 25250)]], fetched=DAY)
    # Lợi suất 10 năm Mỹ: ngày, ba tháng
    s.save([Observation("us_10y", d, v, "fred", published=d) for d, v in
            [("2026-09-15", 4.9), ("2026-10-15", 5.1), ("2026-11-18", 5.0)]], fetched=DAY)
    return s


def test_chuoi_hien_tai_va_chuoi_truoc():
    assert sm.runs([1, 2, 3, 2]) == ({"dir": "down", "n": 1}, {"dir": "up", "n": 2})
    assert sm.runs([1, 1, 2]) == ({"dir": "up", "n": 1}, {"dir": "flat", "n": 1})
    assert sm.runs([5]) == (None, None)


def test_payload_viet_nam(store):
    p = sm.build_payload(store, "vn", DAY)
    by = {b["id"]: b for b in p["indicators"]}
    assert p["region"] == "Việt Nam" and p["as_of"] == "21/11/2026"

    cpi = by["vn_cpi_yoy"]
    assert cpi["latest"] == {"period": "tháng 10/2026", "value": "3,60%", "published": "06/11/2026",
                             "published_estimated": False}
    assert cpi["change"] == {"vs": "tháng 09/2026", "value": "+0,10 điểm %"}
    assert cpi["trend"]["direction"] == "tăng" and "extreme" not in cpi["trend"]       # 22 kỳ, chưa đủ 24
    assert cpi["next_release"] == {"period": "tháng 11/2026", "date": "06/12/2026", "estimated": True}

    ex = by["vn_exports"]
    assert ex["latest"]["value"] == "42,50 tỷ USD" and ex["latest"]["value_usd"] == 42_500_000_000
    assert ex["change"]["vs"] == "tháng 08/2026" and "gap" in ex["change"]
    tb = by["vn_trade_balance"]
    assert tb["change"]["value"] == "+0,20 tỷ USD" and tb["change"]["value_usd"] == 200_000_000

    refi = by["vn_refi_rate"]
    assert refi["held_since"] == "19/06/2023" and refi["last_change"] == {"from": "5,00%", "change": "-0,50 điểm %"}
    assert "trend" not in refi

    assert "note" in by["vn_interbank_on"] and "change" not in by["vn_interbank_on"]

    rate = by["vn_central_rate"]["trend"]
    assert rate["basis"] == "cuối tháng" and rate["reversal"] == {"from": "tăng", "prior_run": 3}
    assert rate["partial"] == "tháng 11/2026 mới tính tới 20/11/2026"
    assert "vn_gdp_yoy" not in by                                    # chưa có số thì bỏ khỏi payload


def test_payload_khong_look_ahead(store):
    store.save([Observation("vn_cpi_yoy", "2026-11-30", 3.9, "nso", published="2026-12-06")], fetched="2026-12-06")
    before = {b["id"]: b for b in sm.build_payload(store, "vn", DAY)["indicators"]}
    assert before["vn_cpi_yoy"]["latest"]["period"] == "tháng 10/2026"
    after = {b["id"]: b for b in sm.build_payload(store, "vn", "2026-12-06")["indicators"]}
    assert after["vn_cpi_yoy"]["latest"]["value"] == "3,90%"


def test_ngay_cong_bo_tiep_theo_qua_ngay_thi_bo():
    assert sm._next_release("vn_cpi_yoy", "2026-10-31", "2026-11-21")["date"] == "06/12/2026"
    assert sm._next_release("vn_cpi_yoy", "2026-10-31", "2026-12-07") is None
    assert sm._next_release("vn_gdp_yoy", "2026-09-30", "2026-11-21") == {
        "period": "quý IV/2026", "date": "06/01/2027", "estimated": True}
    assert sm._next_release("us_fed_rate", "2026-11-18", "2026-11-21") is None


def test_hash_bo_qua_ngay_xem(store):
    a = sm.build_payload(store, "vn", DAY)
    b = sm.build_payload(store, "vn", "2026-11-22")
    assert a["as_of"] != b["as_of"]
    assert sm.payload_hash(a, "m") == sm.payload_hash(b, "m") != sm.payload_hash(a, None)


def test_ban_theo_mau_qua_kiem_tra(store):
    p = sm.build_payload(store, "vn", DAY)
    t = sm.template_summary(p)
    assert sm.MIN_SENTENCES <= len(t["sentences"]) <= sm.MAX_SENTENCES
    assert sm.validate_summary(t, p) == []
    w = sm.build_payload(store, "world", DAY)
    assert [b["id"] for b in w["indicators"]] == ["us_10y"] and sm.validate_summary(sm.template_summary(w), w) == []
    vn = " ".join(sm.template_summary(sm.build_payload(store, "vn", DAY))["sentences"])
    assert "giữ ở 4,50% từ 19/06/2023" in vn and "dự kiến khoảng 06/12/2026" in vn


def test_kiem_tra_bat_loi(store):
    p = sm.build_payload(store, "vn", DAY)
    ok = sm.template_summary(p)
    assert sm.validate_summary({"sentences": ["Một câu."], "indicators": []}, p)[0].startswith("cần 2–5 câu")
    bad = sm.validate_summary({"sentences": ok["sentences"] + ["CPI tháng 11/2026 khoảng 4,37%."],
                               "indicators": ["vn_cpi_yoy"]}, p)
    assert any("4,37" in e for e in bad)
    assert any("01/12/2026" in e for e in sm.validate_summary(
        {"sentences": ["CPI 3,60%.", "Công bố ngày 01/12/2026."], "indicators": []}, p))
    assert any("không có trong số liệu: us_10y" in e for e in sm.validate_summary(
        {"sentences": ok["sentences"], "indicators": ["us_10y"]}, p))
    assert any("dự báo" in e for e in sm.validate_summary(
        {"sentences": ["CPI 3,60%.", "Dự báo lạm phát sẽ tăng."], "indicators": []}, p))
    assert sm.validate_summary("không phải object", p)


def test_tom_tat_dung_ngay_lan_dau(store):
    p = sm.build_payload(store, "vn", DAY)
    good = json.dumps(sm.template_summary(p), ensure_ascii=False)
    client = FakeClient([good])
    r = sm.summarize(p, client)
    assert (r.source, r.model, r.attempts, r.usage.calls) == ("llm", "fake-model", 1, 1)
    assert r.summary["sentences"] == sm.template_summary(p)["sentences"]
    assert "Bản trước bị loại" not in client.calls[0]["user"] and "21/11/2026" in client.calls[0]["user"]


def test_tom_tat_thu_lai_khi_sai(store):
    p = sm.build_payload(store, "vn", DAY)
    wrong = json.dumps({"sentences": ["CPI tháng 10/2026 là 8,37%.", "Xuất khẩu tăng."], "indicators": ["vn_cpi_yoy"]})
    good = json.dumps(sm.template_summary(p), ensure_ascii=False)
    client = FakeClient([wrong, good])
    r = sm.summarize(p, client)
    assert (r.source, r.attempts, r.usage.calls) == ("llm", 2, 2)
    assert "Bản trước bị loại" in client.calls[1]["user"] and "8,37" in client.calls[1]["user"]


def test_tom_tat_ve_ban_theo_mau(store):
    p = sm.build_payload(store, "vn", DAY)
    wrong = json.dumps({"sentences": ["Nên mua vào.", "Dự báo tăng."], "indicators": []}, ensure_ascii=False)
    r = sm.summarize(p, FakeClient([wrong, "không phải JSON"]))
    assert r.source == "template" and r.usage.calls == 2 and len(r.errors) == 2
    assert r.summary == sm.template_summary(p)
    r = sm.summarize(p, FakeClient([LLMError("mạng"), LLMError("mạng")]))
    assert r.source == "template" and r.usage.calls == 0
    r = sm.summarize(p, None, no_llm_reason="tắt LLM")
    assert r.source == "template" and r.model is None and r.errors == ["Không gọi LLM: tắt LLM"]


def test_luu_tom_tat_theo_ngay(store):
    store.save_summary("vn", "2026-11-20", "h1", "{}", {"sentences": ["A.", "B."], "indicators": []}, "template",
                       None, "2026-11-20T16:00:00+07:00")
    store.save_summary("vn", "2026-11-21", "h2", "{}", {"sentences": ["C.", "D."], "indicators": ["vn_cpi_yoy"]}, "llm",
                       "m", "2026-11-21T16:00:00+07:00")
    assert store.summary("vn", "2026-11-19") is None
    assert store.summary("vn", "2026-11-20")["sentences"] == ["A.", "B."]
    last = store.summary("vn", "2026-12-01")
    assert (last["day"], last["hash"], last["source"], last["model"]) == ("2026-11-21", "h2", "llm", "m")
    assert store.summary("world", DAY) is None
    # cùng ngày: thay bản cũ
    store.save_summary("vn", "2026-11-21", "h3", "{}", {"sentences": ["E.", "F."], "indicators": []}, "llm", "m", "x")
    assert store.summary("vn", DAY)["hash"] == "h3"


@pytest.fixture
def sync():
    spec = importlib.util.spec_from_file_location("sync_macro_summary", ROOT / "scripts" / "sync_macro.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_sync_viet_tom_tat_va_bo_qua_khi_khong_doi(sync, store, db, pg_env, monkeypatch, capsys):
    monkeypatch.delenv("WYCKOFF_NO_LLM", raising=False)
    monkeypatch.setenv("WYCKOFF_LLM_DAILY_BUDGET_USD", "0")
    payload = sm.build_payload(store, "vn", DAY)
    good = json.dumps(sm.template_summary(payload), ensure_ascii=False)
    world = json.dumps(sm.template_summary(sm.build_payload(store, "world", DAY)), ensure_ascii=False)
    client = FakeClient([good, world])
    monkeypatch.setattr(sync, "make_client", lambda model: (client, ""))

    assert sync.write_summaries(store, DAY) == 0
    out = capsys.readouterr().out
    assert "tóm tắt vn: đã ghi (LLM fake-model, 1 lần)" in out
    s = store.summary("vn", DAY)
    assert s["source"] == "llm" and s["model"] == "fake-model" and s["hash"] == sm.payload_hash(payload, "fake-model")
    spent = UsageStore(db, now=lambda: None, prices={})
    with spent._connect() as c:
        row = c.execute("SELECT user_key, kind, calls FROM llm_usage WHERE kind = 'macro_summary'").fetchall()
    assert [tuple(r) for r in row] == [("system", "macro_summary", 1), ("system", "macro_summary", 1)]

    # ngày sau, số không đổi: không gọi LLM lần nào
    assert sync.write_summaries(store, "2026-11-22") == 0
    assert capsys.readouterr().out.count("giữ bản cũ") == 2 and not client.responses


def test_sync_khong_llm_dung_ban_theo_mau_roi_viet_lai_khi_co_llm(sync, store, pg_env, monkeypatch, capsys):
    monkeypatch.setenv("WYCKOFF_NO_LLM", "1")
    assert sync.write_summaries(store, DAY) == 0
    assert store.summary("vn", DAY)["source"] == "template"
    assert sync.write_summaries(store, DAY) == 0
    assert "giữ bản cũ" in capsys.readouterr().out

    # có LLM: hash khác (bản theo mẫu không gắn model) nên viết lại
    monkeypatch.delenv("WYCKOFF_NO_LLM")
    payload = sm.build_payload(store, "vn", DAY)
    client = FakeClient([json.dumps(sm.template_summary(payload), ensure_ascii=False), LLMError("x"), LLMError("x")])
    monkeypatch.setattr(sync, "make_client", lambda model: (client, ""))
    assert sync.write_summaries(store, DAY) == 0
    assert store.summary("vn", DAY)["source"] == "llm"
    assert store.summary("world", DAY)["source"] == "template"     # LLM lỗi: vẫn bản theo mẫu, lần sau thử lại


def test_sync_dry_run_khong_ghi(sync, store, pg_env, monkeypatch, capsys):
    monkeypatch.setattr(sync, "make_client", lambda model: pytest.fail("dry-run không gọi LLM"))
    assert sync.main(["--summary-only", "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert "chưa ghi (--dry-run)" in out and "giữ ở 4,50% từ 19/06/2023" in out
    assert store.summary("vn", DAY) is None


def test_api_tra_tom_tat(store, pg_env):
    client = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    assert client.get("/api/macro?region=vn").json()["summary"] is None
    store.save_summary("vn", "2020-01-01", "h", "{}", {"sentences": ["A.", "B."], "indicators": ["vn_cpi_yoy"]}, "llm",
                       "m", "2020-01-01T16:00:00+07:00")
    body = client.get("/api/macro?region=vn").json()["summary"]
    assert body == {"day": "2020-01-01", "sentences": ["A.", "B."], "indicators": ["vn_cpi_yoy"], "source": "llm",
                    "model": "m", "created": "2020-01-01T16:00:00+07:00"}
    assert client.get("/api/macro?region=world").json()["summary"] is None
