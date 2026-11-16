"""Agent hội thoại nhiều lượt, so sánh nhiều mã (roadmap #8). LLM dùng FakeClient, không gọi mạng."""
from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from wyckoff.agent.ask import (MAX_HISTORY, MAX_SYMBOLS, Turn, answer_question, build_ask_payload, find_symbols,
                               validate_answer)
from wyckoff.agent.llm import FakeClient
from wyckoff.agent.payload import build_payload, payload_json
from wyckoff.agent.validate import _matches, allowed_values
from wyckoff.config import Config
from wyckoff.data.cache import save_cache
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution
from wyckoff.web.app import Settings, create_app

KNOWN = {"DEMO", "HPG", "HSG", "VCB", "FPT", "LPS"}


@pytest.fixture(scope="module")
def payloads() -> dict[str, dict]:
    return {"DEMO": build_payload(analyze(make_wyckoff_accumulation(), Config()), "DEMO"),
            "HSG": build_payload(analyze(make_wyckoff_distribution(), Config()), "HSG")}


@pytest.fixture(scope="module")
def ap(payloads) -> dict:
    return build_ask_payload(payloads, ["DEMO", "HSG"], "1D")


def reply(text: str, ids: list[str] | None = None) -> str:
    return json.dumps({"answer": text, "event_ids": ids or []})


# ------------------------------------------------------------------ nhận ra mã

def test_ma_cua_trang_dung_dau_roi_toi_cau_hoi_moi_nhat():
    history = [Turn("HPG thì sao?", "VCB không có trong câu hỏi"), Turn("Còn FPT?", "...")]
    used, dropped = find_symbols("DEMO", "So sánh với HSG", history, KNOWN)
    assert used == ["DEMO", "HSG", "FPT"] and dropped == ["HPG"]          # mới trước; câu trả lời cũ không tính
    assert MAX_SYMBOLS == 3


def test_thuat_ngu_khong_phai_ma_tru_khi_viet_ma():
    used, _ = find_symbols("DEMO", "SOS và LPS của DEMO có mạnh không, ATR bao nhiêu?", [], KNOWN)
    assert used == ["DEMO"]
    used, _ = find_symbols("DEMO", "So với mã LPS thì sao?", [], KNOWN)
    assert used == ["DEMO", "LPS"]
    used, _ = find_symbols("DEMO", "ABC và hpg", [], KNOWN)                # không có trong cache, chữ thường
    assert used == ["DEMO"]


# ------------------------------------------------------------------ payload

def test_payload_tat_dinh_va_bang_so_sanh_theo_thu_tu_nhac(payloads):
    a = build_ask_payload(payloads, ["HSG", "DEMO"], "1D")
    b = build_ask_payload(dict(reversed(list(payloads.items()))), ["HSG", "DEMO"], "1D")
    assert payload_json(a) == payload_json(b)
    assert [r["symbol"] for r in a["comparison"]] == ["HSG", "DEMO"]     # không xếp theo điểm tin cậy
    row = a["comparison"][1]
    assert row["last_close"] == payloads["DEMO"]["recent_bars"]["last_close"]
    assert row["confidence_level"] == payloads["DEMO"]["confidence"]["level"]


# ------------------------------------------------------------------ kiểm tra

def _only_in(payloads: dict, own: str, other: str) -> str:
    """Một con số có trong payload của `own` mà không có trong payload của `other` (viết kiểu VN)."""
    theirs, _ = allowed_values(payloads[other])
    for key in ("last_close", "high_20d", "low_20d"):
        x = payloads[own]["recent_bars"][key]
        if not _matches(x, theirs):
            return f"{x:.2f}".replace(".", ",")
    raise AssertionError("không tìm được số riêng")


def test_cau_nhac_mot_ma_chi_dung_so_cua_ma_do(payloads, ap):
    num = _only_in(payloads, "DEMO", "HSG")
    assert validate_answer({"answer": f"DEMO đóng cửa {num}.", "event_ids": []}, ap, "?") == []
    errs = validate_answer({"answer": f"HSG đóng cửa {num}.", "event_ids": []}, ap, "?")
    assert any(num in e and "câu về HSG" in e for e in errs)
    # câu nhắc cả hai mã: kiểm theo hợp các payload
    assert validate_answer({"answer": f"DEMO và HSG: mức {num}.", "event_ids": []}, ap, "?") == []


def test_do_dai_toi_da_tang_theo_so_ma(payloads, ap):
    from wyckoff.agent.ask import answer_limit
    assert (answer_limit(1), answer_limit(3)) == (1200, 1800)
    one = build_ask_payload(payloads, ["DEMO"], "1D")
    text = "DEMO đang ở pha E. " * 70                                    # khoảng 1.330 ký tự
    assert any("tối đa 1200" in e for e in validate_answer({"answer": text, "event_ids": []}, one, "?"))
    assert not any("ký tự" in e for e in validate_answer({"answer": text, "event_ids": []}, ap, "?"))
    client = FakeClient([reply("DEMO đang ở pha E.")])
    answer_question(ap, "?", client)
    assert "không quá 1500 ký tự" in client.calls[0]["user"]


def test_cam_khuyen_nghi_va_xep_hang(ap):
    errs = validate_answer({"answer": "DEMO là mã tốt nhất, nên mua.", "event_ids": []}, ap, "?")
    assert any("khuyến nghị" in e for e in errs)


def test_so_trong_cau_hoi_cu_duoc_phep_so_trong_cau_tra_loi_cu_thi_khong(ap):
    ans = {"answer": "Hệ thống không có dữ liệu về mức 77,77.", "event_ids": []}
    assert validate_answer(ans, ap, "Còn mức đó?", [Turn("Giá 77,77 thì sao?", "Không có dữ liệu.")]) == []
    assert validate_answer(ans, ap, "Còn mức đó?", [Turn("Thế còn mức kia?", "Mức 77,77 không có.")])


def test_event_id_phai_kem_dung_ma(payloads, ap):
    ev = payloads["HSG"]["evidence_events"][0]["id"]
    assert validate_answer({"answer": "HSG có sự kiện.", "event_ids": [f"HSG:{ev}"]}, ap, "?") == []
    assert validate_answer({"answer": "HSG có sự kiện.", "event_ids": [ev]}, ap, "?")              # nhiều mã: cần mã
    assert validate_answer({"answer": "HSG có sự kiện.", "event_ids": ["VCB:ev_0"]}, ap, "?")


# ------------------------------------------------------------------ trả lời

def test_payload_vao_khoi_cache_lich_su_va_cau_hoi_o_sau(ap):
    history = [Turn(f"Câu {i}?", f"Đáp {i}.") for i in range(MAX_HISTORY + 3)]
    client = FakeClient([reply("DEMO đang ở pha E.")])
    res = answer_question(ap, "So sánh DEMO và HSG", client, history=history)
    assert res.source == "llm" and res.symbols == ["DEMO", "HSG"]
    call = client.calls[0]
    assert call["cached_prefix"].startswith("<payload>") and '"HSG"' in call["cached_prefix"]
    assert "<payload>" not in call["user"] and "<question>" in call["user"]
    assert "Câu 3?" in call["user"] and "Câu 2?" not in call["user"]       # chỉ 6 lượt gần nhất
    again = FakeClient([reply("DEMO đang ở pha E.")])
    answer_question(ap, "Câu khác", again, history=history)
    assert again.calls[0]["cached_prefix"] == call["cached_prefix"]        # cùng prefix giữa các lượt: dùng lại cache


def test_thu_lai_roi_ve_mau_cho_ca_hai_ma(payloads, ap):
    num = _only_in(payloads, "DEMO", "HSG")
    bad = reply(f"HSG đóng cửa {num}.")
    client = FakeClient([bad, bad])
    res = answer_question(ap, "So sánh", client)
    assert res.source == "template" and res.attempts == 2 and len(client.calls) == 2
    assert "Lần trả lời trước KHÔNG đạt" in client.calls[1]["user"]
    assert "DEMO" in res.answer and "HSG" in res.answer
    good = reply("HSG đang có cấu trúc riêng.", [f"HSG:{payloads['HSG']['evidence_events'][0]['id']}"])
    res = answer_question(ap, "So sánh", FakeClient([bad, good]))
    assert res.source == "llm" and res.attempts == 2


def test_khong_co_llm_tra_mau_nhieu_ma(ap):
    res = answer_question(ap, "So sánh", None)
    assert res.source == "template" and "HSG" in res.answer


# ------------------------------------------------------------------ API

@pytest.fixture
def api(tmp_path, pg_env):
    save_cache(make_wyckoff_distribution(), tmp_path / "HSG_1D.csv")
    for sym in ("HPG", "VCB"):
        save_cache(make_wyckoff_distribution(), tmp_path / f"{sym}_1D.csv")
    short = make_wyckoff_distribution().iloc[:10]
    save_cache(short, tmp_path / "XYZ_1D.csv")                            # quá ít nến: không phân tích được
    fake = FakeClient([reply("DEMO đang ở pha E.")] * 5, model="fake-model")
    app = create_app(Settings(no_market=True, offline=True, cache_dir=str(tmp_path)), client_factory=lambda: (fake, ""))
    return TestClient(app), fake


def test_api_so_sanh_hai_ma_tinh_mot_luot(api):
    c, fake = api
    history = [{"question": "Pha nào?", "answer": "DEMO đang ở pha E."}]
    r = c.post("/api/ask", json={"symbol": "DEMO", "question": "So sánh với HSG", "history": history})
    assert r.status_code == 200
    body = r.json()
    assert body["symbols"] == ["DEMO", "HSG"] and body["history_used"] == 1 and body["dropped_symbols"] == []
    assert body["quota"]["day"]["used"] == 1
    assert '"HSG"' in fake.calls[0]["cached_prefix"] and "<history>" in fake.calls[0]["user"]
    # câu tiếp theo không nhắc mã: vẫn dùng HSG từ câu hỏi trước
    history.append({"question": "So sánh với HSG", "answer": body["answer"]})
    r = c.post("/api/ask", json={"symbol": "DEMO", "question": "Còn khối lượng?", "history": history}).json()
    assert r["symbols"] == ["DEMO", "HSG"] and r["quota"]["day"]["used"] == 2


def test_api_qua_ba_ma_bo_bot(api):
    c, _ = api
    r = c.post("/api/ask", json={"symbol": "DEMO", "question": "So sánh HSG, HPG và VCB"}).json()
    assert r["symbols"] == ["DEMO", "HSG", "HPG"] and r["dropped_symbols"] == ["VCB"] and r["max_symbols"] == 3


def test_api_ma_khong_du_lieu_khong_goi_llm_khong_tinh_luot(api):
    c, fake = api
    r = c.post("/api/ask", json={"symbol": "DEMO", "question": "So với XYZ?"})
    assert r.status_code == 422 and r.json()["code"] == "unknown_symbol" and "XYZ" in r.json()["detail"]
    assert fake.calls == [] and c.get("/api/usage").json()["day"]["used"] == 0


def test_api_gioi_han_lich_su(api):
    c, _ = api
    turn = {"question": "x", "answer": "y"}
    assert c.post("/api/ask", json={"symbol": "DEMO", "question": "?", "history": [turn] * 21}).status_code == 422
    long = {"question": "x", "answer": "y" * 1801}
    assert c.post("/api/ask", json={"symbol": "DEMO", "question": "?", "history": [long]}).status_code == 422
    r = c.post("/api/ask", json={"symbol": "DEMO", "question": "?", "history": [turn] * 20}).json()
    assert r["history_used"] == MAX_HISTORY


def test_payload_mot_ma_khong_doi_khi_dung_trong_hoi_dap(payloads):
    p = payloads["DEMO"]
    before = payload_json(p)
    build_ask_payload(payloads, ["DEMO"], "1D")
    assert payload_json(p) == before


def test_anthropic_client_gan_cache_control_cho_khoi_payload(monkeypatch):
    import sys
    import types

    from wyckoff.agent.llm import AnthropicClient
    sent = []

    def create(**kw):
        sent.append(kw)
        return types.SimpleNamespace(content=[types.SimpleNamespace(type="text", text="{}")], stop_reason="end_turn",
                                     usage=types.SimpleNamespace(input_tokens=1, output_tokens=1))

    class _Anthropic:
        def __init__(self, **_):
            self.messages = types.SimpleNamespace(create=create)

    monkeypatch.setitem(sys.modules, "anthropic", types.SimpleNamespace(Anthropic=_Anthropic))
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")
    client = AnthropicClient()
    client.complete_json("s", "câu hỏi", {}, cached_prefix="<payload>")
    client.complete_json("s", "câu hỏi", {})
    first, second = (k["messages"][0]["content"] for k in sent)
    assert first == [{"type": "text", "text": "<payload>", "cache_control": {"type": "ephemeral"}},
                     {"type": "text", "text": "câu hỏi"}]
    assert second == "câu hỏi"                                            # không có prefix: như cũ
