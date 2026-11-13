"""Chi phí LLM và hạn mức hỏi Agent (#41). LLM dùng FakeClient, không gọi API thật."""
from __future__ import annotations

import json
import sys
import threading
import types
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import make, new_user
from tests.test_auth import agree, login
from wyckoff.agent.ask import answer_question
from wyckoff.agent.explain import explain
from wyckoff.agent.llm import DEFAULT_MODEL, AnthropicClient, FakeClient, LLMError, Usage
from wyckoff.access import DEFAULT_TIERS, AccessConfigError, load_tiers
from wyckoff.llm_usage import (AskQuota, Price, QuotaExceeded, UsageConfigError, UsageStore, cost_usd, load_prices,
                               next_month)
from wyckoff.pipeline import analyze
from wyckoff.agent.payload import build_payload
from wyckoff.config import Config

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
PRICES = {"fake-model": Price(2.0, 10.0, 2.5, 0.1)}


@pytest.fixture(scope="module")
def payload():
    from wyckoff.synthetic import make_wyckoff_accumulation
    return build_payload(analyze(make_wyckoff_accumulation(), Config()), "DEMO")


class Clock:
    def __init__(self, t: datetime) -> None:
        self.t = t

    def __call__(self) -> datetime:
        return self.t


# ------------------------------------------------------------------ đếm token

def test_ask_cong_token_qua_cac_lan_thu(payload):
    good = json.dumps({"answer": "DEMO đang ở pha E.", "event_ids": []})
    bad = json.dumps({"answer": "Giá sẽ lên 999,99.", "event_ids": []})
    res = answer_question(payload, "Pha nào?", FakeClient([bad, good], tokens=(1000, 200)))
    assert res.source == "llm" and res.attempts == 2
    assert (res.usage.calls, res.usage.input_tokens, res.usage.output_tokens) == (2, 2000, 400)


def test_ask_loi_api_khong_tinh_token_va_ve_mau(payload):
    res = answer_question(payload, "Pha nào?", FakeClient([LLMError("mạng"), LLMError("mạng")]))
    assert res.source == "template" and res.usage.calls == 0
    bad = json.dumps({"answer": "Giá sẽ lên 999,99.", "event_ids": []})
    res = answer_question(payload, "Pha nào?", FakeClient([bad, bad], tokens=(10, 5)))
    assert res.source == "template" and res.usage.calls == 2 and res.usage.output_tokens == 10


def test_khong_co_client_thi_khong_goi(payload):
    res = answer_question(payload, "Pha nào?", None)
    assert res.source == "template" and res.usage.calls == 0
    assert explain(payload, None).usage.calls == 0


def test_explain_cong_token_va_cache_khong_tinh(payload, tmp_path):
    from tests.test_agent import good_explanation
    good = json.dumps(good_explanation(payload))
    res = explain(payload, FakeClient([good], tokens=(3000, 800)), cache_dir=tmp_path)
    assert res.source == "llm" and res.usage.calls == 1 and res.usage.input_tokens == 3000
    again = explain(payload, FakeClient([]), cache_dir=tmp_path)
    assert again.source == "cache" and again.usage.calls == 0


def test_anthropic_client_ghi_usage_ke_ca_khi_bi_cat(monkeypatch):
    def resp(stop):
        return types.SimpleNamespace(
            content=[types.SimpleNamespace(type="text", text='{"ok": 1}')], stop_reason=stop,
            usage=types.SimpleNamespace(input_tokens=120, output_tokens=30, cache_creation_input_tokens=None,
                                        cache_read_input_tokens=7))
    stops = iter(["end_turn", "max_tokens"])

    class _Anthropic:
        def __init__(self, **_):
            self.messages = types.SimpleNamespace(create=lambda **kw: resp(next(stops)))

    monkeypatch.setitem(sys.modules, "anthropic", types.SimpleNamespace(Anthropic=_Anthropic))
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")
    client, usage = AnthropicClient(), Usage()
    assert client.complete_json("s", "u", {}, usage) == '{"ok": 1}'
    with pytest.raises(LLMError, match="max_tokens"):
        client.complete_json("s", "u", {}, usage)
    assert (usage.calls, usage.input_tokens, usage.output_tokens, usage.cache_write_tokens, usage.cache_read_tokens) == (2, 240, 60, 0, 14)


# ------------------------------------------------------------------ bảng giá, hạn mức

def test_bang_gia_mac_dinh_co_model_mac_dinh():
    prices = load_prices()
    assert DEFAULT_MODEL in prices
    u = Usage()
    u.add(1_000_000, 100_000, 0, 1_000_000)
    p = prices[DEFAULT_MODEL]
    assert cost_usd(prices, DEFAULT_MODEL, u) == pytest.approx(p.input + p.output / 10 + p.cache_read)
    assert cost_usd(prices, "model-la", u) is None


def test_bang_gia_va_han_muc_sai_dinh_dang(tmp_path):
    bad = tmp_path / "p.yaml"
    bad.write_text("models:\n  m:\n    input: 1\n", encoding="utf-8")
    with pytest.raises(UsageConfigError):
        load_prices(bad)
    plans = tmp_path / "plans.yaml"
    plans.write_text("plans: []\n", encoding="utf-8")
    assert load_tiers(plans) == DEFAULT_TIERS                     # thiếu tiers: dùng mặc định
    assert load_tiers()["free"].ask_quota == AskQuota(5, 50)       # config/plans.yaml
    assert load_tiers()["basic"].ask_quota == AskQuota(10, 300)    # gói ngày (#36)
    plans.write_text("tiers:\n  free:\n    ask_quota: {per_day: x}\n", encoding="utf-8")
    with pytest.raises(AccessConfigError):
        load_tiers(plans)


# ------------------------------------------------------------------ UsageStore

def used(calls: int = 1) -> Usage:
    u = Usage()
    for _ in range(calls):
        u.add(1000, 200)
    return u


def test_han_muc_ngay_va_tra_lai_luot_khi_khong_goi_duoc(db):
    clock = Clock(datetime(2026, 11, 13, 9, 0, tzinfo=TZ))
    store = UsageStore(db, clock, PRICES)
    quota = AskQuota(per_day=2, per_month=10)
    for _ in range(2):
        store.finish_ask(store.reserve_ask("lan", quota), "fake-model", used(), "llm")
    with pytest.raises(QuotaExceeded) as e:
        store.reserve_ask("lan", quota)
    assert e.value.scope == "day" and e.value.resets.isoformat() == "2026-11-14" and "00:00 ngày 14/11/2026" in str(e.value)
    store.reserve_ask("minh", quota)                                # người khác không bị ảnh hưởng
    view = store.ask_view("lan", quota, "free")
    assert view["day"] == {"used": 2, "limit": 2, "remaining": 0, "resets": "2026-11-14"}
    assert view["month"]["used"] == 2 and view["month"]["resets"] == "2026-12-01"

    clock.t += timedelta(days=1)                                     # sang ngày mới: còn lượt
    row = store.reserve_ask("lan", quota)
    store.finish_ask(row, "fake-model", Usage(), "template")         # LLM lỗi cả hai lần: trả lại lượt
    assert store.ask_view("lan", quota, "free")["day"]["used"] == 0
    assert store.ask_view("lan", None, "admin")["day"]["limit"] is None


def test_han_muc_thang_dat_lai_dau_thang(db):
    clock = Clock(datetime(2026, 11, 28, 9, 0, tzinfo=TZ))
    store = UsageStore(db, clock, PRICES)
    quota = AskQuota(per_day=5, per_month=3)
    for _ in range(3):
        store.finish_ask(store.reserve_ask("lan", quota), "fake-model", used(), "llm")
    with pytest.raises(QuotaExceeded) as e:
        store.reserve_ask("lan", quota)
    assert e.value.scope == "month" and e.value.resets.isoformat() == "2026-12-01"
    clock.t = datetime(2026, 12, 1, 0, 1, tzinfo=TZ)
    store.reserve_ask("lan", quota)
    assert next_month(datetime(2026, 12, 31).date()).isoformat() == "2027-01-01"


def test_hai_cau_hoi_cung_luc_khong_vuot_han_muc(db):
    store = UsageStore(db, Clock(datetime(2026, 11, 13, 9, 0, tzinfo=TZ)), PRICES)
    quota = AskQuota(per_day=3, per_month=100)
    ok, refused = [], []

    def one() -> None:
        try:
            ok.append(store.reserve_ask("lan", quota))
        except QuotaExceeded:
            refused.append(1)

    threads = [threading.Thread(target=one) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(ok) == 3 and len(refused) == 5


def test_ghi_dien_giai_chi_phi_va_bao_cao(db):
    clock = Clock(datetime(2026, 11, 13, 9, 0, tzinfo=TZ))
    store = UsageStore(db, clock, PRICES)
    store.record("lan", "explain", "fake-model", Usage(), "cache")        # không gọi LLM: không ghi
    store.record("lan", "explain", "fake-model", used(2), "llm")
    store.record("minh", "explain", "model-chua-co-gia", used(), "llm")
    store.finish_ask(store.reserve_ask("lan", AskQuota(5, 5)), "fake-model", used(), "llm")
    # fake-model: (1000 × 2 + 200 × 10) / 1e6 = 0,004 USD mỗi lần gọi; 3 lần
    assert store.spent_today() == pytest.approx(0.012)
    assert store.ask_view("lan", AskQuota(5, 5), "free")["day"]["used"] == 1   # diễn giải không tính lượt
    by_user = {r["key"]: r for r in store.report(7, "user")}
    assert by_user["lan"]["asks"] == 1 and by_user["lan"]["explains"] == 1 and by_user["lan"]["calls"] == 3
    assert by_user["minh"]["unpriced"] == 1 and by_user["minh"]["cost_usd"] == 0
    assert [r["key"] for r in store.report(7, "model")] == ["fake-model", "model-chua-co-gia"]
    clock.t += timedelta(days=10)
    assert store.report(7, "day") == [] and store.spent_today() == 0


def test_bang_khong_luu_cau_hoi_hay_ma(db):
    store = UsageStore(db, Clock(datetime(2026, 11, 13, tzinfo=TZ)), PRICES)
    store.spent_today()
    with db.connect() as c:
        cols = c.columns("llm_usage")
    assert not cols & {"question", "answer", "symbol", "prompt"}


# ------------------------------------------------------------------ API

def answer() -> str:
    return json.dumps({"answer": "DEMO đang ở pha E.", "event_ids": []})


def ask(c: TestClient):
    return c.post("/api/ask", json={"symbol": "DEMO", "question": "Pha nào?"})


@pytest.fixture
def plans_file(tmp_path):
    p = tmp_path / "plans.yaml"
    p.write_text("plans:\n  - {id: month, name: Gói tháng, days: 30, price: 199000}\n"
                 "tiers:\n  paid: {ask_quota: {per_day: 3, per_month: 10}, course_chapters: all}\n"
                 "  free: {ask_quota: {per_day: 1, per_month: 10}}\n", encoding="utf-8")
    return str(p)


def test_api_han_muc_theo_goi_va_admin_khong_gioi_han(tmp_path, db_url, plans_file):
    fake = FakeClient([answer()] * 10, model="fake-model")
    c, mailer = make(tmp_path, db_url, plans_path=plans_file)
    c.app.state.store._client = (fake, "")
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    q = c.get("/api/usage").json()
    assert q["tier"] == "free" and q["day"]["limit"] == 1 and q["day"]["remaining"] == 1
    r = ask(c)
    assert r.status_code == 200 and r.json()["source"] == "llm" and r.json()["quota"]["day"]["remaining"] == 0
    r = ask(c)
    assert r.status_code == 429 and r.json()["code"] == "ask_quota_exceeded" and "00:00" in r.json()["detail"]
    assert len(fake.calls) == 1                                          # hết lượt thì không gọi LLM

    from wyckoff.billing import load_plans
    c.app.state.billing.grant("lan@vidu.vn", load_plans(plans_file)[0])  # có gói: hạn mức paid
    assert c.get("/api/usage").json()["tier"] == "paid"
    assert ask(c).status_code == 200

    c.post("/api/auth/logout")
    assert login(c).status_code == 200                                   # admin trong .env
    agree(c)
    for _ in range(4):
        assert ask(c).status_code == 200
    assert c.get("/api/usage").json()["unlimited"] is True


def test_api_tra_loi_theo_mau_khong_tinh_luot(tmp_path, db_url, plans_file):
    c, mailer = make(tmp_path, db_url, plans_path=plans_file)          # no_llm: không có client
    new_user(c, mailer, "lan@vidu.vn")
    agree(c)
    for _ in range(3):
        r = ask(c)
        assert r.status_code == 200 and r.json()["source"] == "template"
    assert c.get("/api/usage").json()["day"]["used"] == 0


def test_api_tran_chi_phi_ngay_chuyen_sang_mau(tmp_path, db_url, plans_file):
    fake = FakeClient([answer()] * 5, model="fake-model")
    c, mailer = make(tmp_path, db_url, plans_path=plans_file, llm_daily_budget_usd=0.001)
    c.app.state.store._client = (fake, "")
    c.app.state.llm_usage.prices = PRICES
    assert login(c).status_code == 200
    agree(c)
    assert ask(c).json()["source"] == "llm"                              # 0,004 USD: vượt trần 0,001
    r = ask(c).json()
    assert r["source"] == "template" and any("trần chi phí" in e for e in r["errors"])
    assert c.get("/api/explanation/DEMO").json()["source"] == "template"
    assert len(fake.calls) == 1


def test_script_bao_cao_in_bang_va_tong(pg_env, db, monkeypatch, capsys):
    import importlib.util
    store = UsageStore(db, lambda: datetime.now(TZ), PRICES)
    store.finish_ask(store.reserve_ask("lan@vidu.vn", None), "fake-model", used(), "llm")
    spec = importlib.util.spec_from_file_location("llm_usage_script", "scripts/llm_usage.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    monkeypatch.setattr(sys, "argv", ["llm_usage.py", "--by", "user", "--days", "1"])
    assert mod.main() == 0
    out = capsys.readouterr().out
    assert "lan@vidu.vn" in out and "1.000" in out and "0,0040" in out and "Tổng" in out

