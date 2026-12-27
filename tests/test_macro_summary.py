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
    # tháng 09 thiếu số: so kỳ trước là đúng tháng 09, không so với tháng 08 (V5.1)
    assert ex["change"]["vs"] == "tháng 09/2026" and "gap" in ex["change"] and "value" not in ex["change"]
    tb = by["vn_trade_balance"]
    assert tb["change"] == {"vs": "tháng 09/2026", "gap": "kỳ liền trước chưa có số, không so"}

    refi = by["vn_refi_rate"]
    assert refi["held_since"] == "19/06/2023" and refi["last_change"] == {"from": "5,00%", "change": "-0,50 điểm %"}
    assert "trend" not in refi

    assert "note" in by["vn_interbank_on"] and "change" not in by["vn_interbank_on"]

    rate = by["vn_central_rate"]["trend"]
    assert rate["basis"] == "cuối tháng" and rate["reversal"] == {"from": "tăng", "prior_run": 3}
    assert rate["partial"] == "tháng 11/2026 mới tính tới 20/11/2026"
    assert "vn_gdp_yoy" not in by                                    # chưa có số thì bỏ khỏi payload


def test_pmi_khong_gui_cho_llm(store):
    """PMI thuộc S&P Global: chỉ hiện trên trang, không vào payload hay bản theo mẫu (docs/macro.md#pmi, #84)."""
    before = sm.payload_json(sm.build_payload(store, "vn", DAY))
    store.save(monthly("vn_pmi", [50.0 + i * 0.1 for i in range(12)], year=2025, month=11, source="spglobal"), fetched="2026-11-06")
    after = sm.build_payload(store, "vn", DAY)
    assert sm.payload_json(after) == before and "PMI" not in before
    assert "PMI" not in json.dumps(sm.template_summary(after), ensure_ascii=False)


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
    assert [x["topic"] for x in t["points"]] == ["rates", "money", "growth", "inflation"]
    assert {x["tone"] for x in t["points"]} == {"neutral"} and t["sentences"] == [x["text"] for x in t["points"]]
    assert sm.validate_summary(t, p) == []
    w = sm.build_payload(store, "world", DAY)
    assert [b["id"] for b in w["indicators"]] == ["us_10y"] and sm.validate_summary(sm.template_summary(w), w) == []
    vn = " ".join(sm.template_summary(sm.build_payload(store, "vn", DAY))["sentences"])
    assert "giữ ở 4,50% từ 19/06/2023" in vn and "dự kiến khoảng 06/12/2026" in vn


def test_kiem_tra_bat_loi(store):
    p = sm.build_payload(store, "vn", DAY)
    ok = sm.template_summary(p)

    def with_text(i: int, text: str, **kw):
        points = [dict(x) for x in ok["points"]]
        points[i] = {**points[i], "text": text, **kw}
        return {"points": points}

    assert sm.validate_summary({"points": ok["points"][:1]}, p)[0].startswith("cần đúng 4 ý")
    assert sm.validate_summary({"points": ok["points"][::-1]}, p)[0].startswith("cần đúng 4 ý")
    assert any("4,37" in e for e in sm.validate_summary(with_text(3, "CPI tháng 11/2026 khoảng 4,37%."), p))
    assert any("01/12/2026" in e for e in sm.validate_summary(with_text(3, "Công bố ngày 01/12/2026."), p))
    assert any("không có trong số liệu: us_10y" in e for e in sm.validate_summary(
        with_text(0, "Tỷ giá đi ngang.", indicators=["us_10y"]), p))
    assert any("dự báo" in e for e in sm.validate_summary(with_text(3, "Dự báo lạm phát sẽ tăng."), p))
    assert any("tone" in e for e in sm.validate_summary(with_text(1, "Xuất khẩu tăng.", tone="tot"), p))
    assert any("quá 4 con số" in e for e in sm.validate_summary(
        with_text(3, "CPI 3,60%, 3,50%, 4,50%, 5,09% và 25.659 đồng.", tone="event"), p))
    assert any("dài" in e for e in sm.validate_summary(with_text(3, "Lạm phát đi ngang. " * 40), p))
    assert sm.validate_summary("không phải object", p)
    assert sm.validate_summary({"sentences": ["A.", "B."], "indicators": []}, p)     # dạng cũ không còn hợp lệ


def llm_answer(p, **tones):
    """Câu trả lời đúng dạng của LLM: ba ý có giải thích, sắc thái chọn từ `tones` (mặc định event)."""
    heads = {
        "rates": "Lãi suất điều hành đứng yên (4,50%)",
        "money": "Tỷ giá nhích lên (25.250 đồng)",
        "growth": "Xuất khẩu lập mốc mới (42,50 tỷ USD)",
        "inflation": "Giá cả nhích lên (CPI 3,60%)",
    }
    texts = {
        "rates": "Chi phí vốn khá ổn định, thường giúp ngân hàng, chứng khoán và bất động sản ít bị áp lực từ 19/06/2023.",
        "money": "Đồng USD mạnh lên có thể gây áp lực cho doanh nghiệp vay nợ USD, nhưng hỗ trợ xuất khẩu dệt may, thủy sản.",
        "growth": "Hàng xuất đi nhiều thường hỗ trợ nhóm sản xuất, cảng biển và xuất khẩu như dệt may, thủy sản.",
        "inflation": "Giá cả tăng đều thường làm nhà đầu tư chú ý tới lãi suất; số tháng 11/2026 dự kiến khoảng 06/12/2026.",
    }
    return {"points": [{"topic": t, "tone": tones.get(t, "event"), "headline": heads[t], "text": texts[t], "indicators": []}
                       for t in sm.available_topics(p)]}


def test_cau_tra_loi_dung_dang_llm_qua_kiem_tra(store):
    p = sm.build_payload(store, "vn", DAY)
    out = llm_answer(p, rates="stable", money="cautious", growth="positive", inflation="event")
    assert sm.validate_summary(out, p) == []
    saved = sm.normalize_summary(out)
    assert [x["tone"] for x in saved["points"]] == ["stable", "cautious", "positive", "event"]
    assert saved["sentences"] == [f"{x['headline']}: {x['text']}" for x in saved["points"]]
    assert saved["points"][0]["label"] == "Lãi suất & Thanh khoản" and saved["points"][0]["headline"].startswith("Lãi suất")
    assert {b["topic"] for b in p["indicators"]} == {"rates", "money", "growth", "inflation"}
    # headline bắt buộc với bản LLM, và số trong headline cũng phải có trong số liệu
    no_head = llm_answer(p)
    no_head["points"][1]["headline"] = " "
    assert any("thiếu headline" in e for e in sm.validate_summary(no_head, p))
    wrong_num = llm_answer(p)
    wrong_num["points"][2]["headline"] = "Xuất khẩu lập mốc mới (77,70 tỷ USD)"
    assert any("77,70" in e for e in sm.validate_summary(wrong_num, p))
    long_head = llm_answer(p)
    long_head["points"][0]["headline"] = "Lãi suất " * 15
    assert any("headline của ý 1 dài" in e for e in sm.validate_summary(long_head, p))
    # schema gửi cho LLM chỉ cho ba sắc thái, bản theo mẫu dùng thêm "neutral" nhưng LLM không được chọn
    tone = sm.OUTPUT_SCHEMA["properties"]["points"]["items"]["properties"]["tone"]["enum"]
    assert tone == ["positive", "cautious", "stable", "event"]


def test_tom_tat_dung_ngay_lan_dau(store):
    p = sm.build_payload(store, "vn", DAY)
    answer = llm_answer(p, growth="positive")
    client = FakeClient([json.dumps(answer, ensure_ascii=False)])
    r = sm.summarize(p, client)
    assert (r.source, r.model, r.attempts, r.usage.calls) == ("llm", "fake-model", 1, 1)
    assert r.summary["sentences"] == [f"{x['headline']}: {x['text']}" for x in answer["points"]]
    assert [x["tone"] for x in r.summary["points"]] == ["event", "event", "positive", "event"]
    assert '"topic":"money"' in client.calls[0]["user"] and "Lạm phát & Sự kiện sắp tới" in client.calls[0]["system"]
    assert "Bản trước bị loại" not in client.calls[0]["user"] and "21/11/2026" in client.calls[0]["user"]


def test_tom_tat_thu_lai_khi_sai(store):
    p = sm.build_payload(store, "vn", DAY)
    bad = llm_answer(p)
    bad["points"][3]["text"] = "CPI tháng 10/2026 là 8,37%."
    wrong = json.dumps(bad, ensure_ascii=False)
    good = json.dumps(llm_answer(p), ensure_ascii=False)
    client = FakeClient([wrong, good])
    r = sm.summarize(p, client)
    assert (r.source, r.attempts, r.usage.calls) == ("llm", 2, 2)
    assert "Bản trước bị loại" in client.calls[1]["user"] and "8,37" in client.calls[1]["user"]


def test_tom_tat_ve_ban_theo_mau(store):
    p = sm.build_payload(store, "vn", DAY)
    bad = llm_answer(p)
    bad["points"][0]["text"] = "Nên mua vào ngân hàng. Dự báo tăng."
    wrong = json.dumps(bad, ensure_ascii=False)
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


def test_api_tra_ba_y_co_nhan_sac_thai(store, pg_env):
    client = TestClient(create_app(Settings(no_llm=True, no_market=True, cache_dir="cache", out_dir="output")))
    points = [{"topic": "money", "tone": "event", "text": "Tỷ giá đi ngang.", "indicators": ["vn_central_rate"]}]
    store.save_summary("vn", "2020-01-01", "h", "{}", {"points": points, "sentences": ["Tỷ giá đi ngang."],
                                                          "indicators": ["vn_central_rate"]}, "llm", "m",
                       "2020-01-01T16:00:00+07:00")
    body = client.get("/api/macro?region=vn").json()["summary"]
    assert body["points"] == points and body["sentences"] == ["Tỷ giá đi ngang."]


class _Resp:
    def __init__(self, data: dict):
        self._raw = json.dumps(data).encode("utf-8")

    def read(self):
        return self._raw

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_gemini_client_goi_rest_va_tinh_token(monkeypatch):
    from wyckoff.agent.llm import GeminiClient, Usage
    seen = {}

    def fake_urlopen(req, timeout):
        seen["url"], seen["key"], seen["body"] = req.full_url, req.get_header("X-goog-api-key"), json.loads(req.data)
        return _Resp({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "{\"points\": []}"}]}}],
                      "usageMetadata": {"promptTokenCount": 120, "candidatesTokenCount": 30, "thoughtsTokenCount": 10}})

    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen", fake_urlopen)
    u = Usage()
    c = GeminiClient(model="gemini-3.5-flash-lite", api_key="khoa-thu")
    assert c.complete_json("hệ thống", "người dùng", {"type": "object"}, u, cached_prefix="đầu ") == '{"points": []}'
    assert (u.calls, u.input_tokens, u.output_tokens) == (1, 120, 40)       # token suy nghĩ tính như token ra
    assert "gemini-3.5-flash-lite:generateContent" in seen["url"] and "khoa-thu" not in seen["url"]
    assert seen["key"] == "khoa-thu"
    assert seen["body"]["contents"][0]["parts"][0]["text"] == "đầu người dùng"
    assert seen["body"]["generationConfig"]["responseJsonSchema"] == {"type": "object"}


def test_gemini_client_thu_lai_khi_qua_tai(monkeypatch):
    import urllib.error
    from wyckoff.agent.llm import GeminiClient
    calls = []

    def fake_urlopen(req, timeout):
        calls.append(1)
        if len(calls) < 3:
            raise urllib.error.HTTPError(req.full_url, 503, "UNAVAILABLE", {}, __import__("io").BytesIO(b"high demand"))
        return _Resp({"candidates": [{"content": {"parts": [{"text": "{}"}]}}]})

    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen", fake_urlopen)
    waits = []
    monkeypatch.setattr("wyckoff.agent.llm.time.sleep", waits.append)
    assert GeminiClient(api_key="k", retry_wait=1.5).complete_json("s", "u", {}) == "{}"
    assert len(calls) == 3 and waits == [1.5, 1.5]
    calls.clear()
    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen",
                        lambda req, timeout: (calls.append(1), (_ for _ in ()).throw(
                            urllib.error.HTTPError(req.full_url, 404, "x", {}, __import__("io").BytesIO(b"no model"))))[1])
    with pytest.raises(LLMError, match="HTTP 404"):
        GeminiClient(api_key="k").complete_json("s", "u", {})
    assert len(calls) == 1                                     # lỗi khác 429/500/503 không thử lại


def test_gemini_client_loi_thanh_llmerror(monkeypatch):
    from wyckoff.agent.llm import GeminiClient
    monkeypatch.delenv("WYCKOFF_GEMINI_API_KEY", raising=False)
    with pytest.raises(LLMError, match="WYCKOFF_GEMINI_API_KEY"):
        GeminiClient()
    c = GeminiClient(api_key="k")
    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen",
                        lambda req, timeout: _Resp({"candidates": [{"finishReason": "MAX_TOKENS", "content": {"parts": []}}]}))
    with pytest.raises(LLMError, match="bị cắt"):
        c.complete_json("s", "u", {})
    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen", lambda req, timeout: _Resp({"candidates": []}))
    with pytest.raises(LLMError, match="không trả câu trả lời"):
        c.complete_json("s", "u", {})


def test_sync_chon_gemini_khi_co_khoa(sync, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)     # test khác có thể để lại khóa Claude trong os.environ
    monkeypatch.setattr(sync, "env_value", lambda name: {"WYCKOFF_GEMINI_API_KEY": "k"}.get(name, ""))
    client, reason = sync.make_client("claude-sonnet-5-5")
    assert (client.model, reason) == ("gemini-3.5-flash-lite", "")
    monkeypatch.setattr(sync, "env_value", lambda name: {"WYCKOFF_GEMINI_API_KEY": "k", "WYCKOFF_MACRO_LLM": "claude",
                                                         "WYCKOFF_GEMINI_MODEL": "x"}.get(name, ""))
    client, reason = sync.make_client("claude-sonnet-5-5")
    assert client is None and "ANTHROPIC_API_KEY" in reason          # ép Claude, không có khóa Claude
    monkeypatch.setattr(sync, "env_value", lambda name: {"WYCKOFF_GEMINI_API_KEY": "k", "WYCKOFF_GEMINI_MODEL": "gemini-x"}.get(name, ""))
    assert sync.make_client("m")[0].model == "gemini-x"


def test_gemini_client_dung_dia_chi_trung_chuyen_khi_co_cau_hinh(monkeypatch):
    from wyckoff.agent.llm import GeminiClient
    seen = []
    monkeypatch.setattr("wyckoff.agent.llm.urllib.request.urlopen",
                        lambda req, timeout: (seen.append(req.full_url),
                                              _Resp({"candidates": [{"content": {"parts": [{"text": "{}"}]}}]}))[1])
    monkeypatch.delenv("WYCKOFF_GEMINI_BASE_URL", raising=False)
    GeminiClient(model="m1", api_key="k").complete_json("s", "u", {})
    monkeypatch.setenv("WYCKOFF_GEMINI_BASE_URL", "https://relay.vidu.vn/gemini/")     # dấu / cuối bị bỏ
    GeminiClient(model="m1", api_key="k").complete_json("s", "u", {})
    assert seen == ["https://generativelanguage.googleapis.com/v1beta/models/m1:generateContent",
                    "https://relay.vidu.vn/gemini/v1beta/models/m1:generateContent"]
