"""Bài tập đánh dấu SC, Spring, SOS (#45) và BC, UTAD, SOW (#55): chọn đoạn, đáp án của engine, chấm bài, ngân hàng đề,
API. Dữ liệu là DEMO, dữ liệu tổng hợp phía phân phối hoặc sự kiện giả; không gọi mạng."""
from __future__ import annotations

import json
import os
from types import SimpleNamespace

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from wyckoff.config import Config
from wyckoff.detectors.models import EventType
from wyckoff.exercises import (DEMO_ID, DISTRIBUTION, EXERCISES_VERSION, MAX_MARKS, ExerciseBank, ExerciseNotFound,
                               build_bank, clean_marks, demo_exercise, grade, make_exercise, merge_close, pick_window,
                               public_view, read_bank, save_bank)
from wyckoff.pipeline import analyze
from wyckoff.service import run_analysis
from wyckoff.synthetic import make_wyckoff_distribution
from wyckoff.web.app import Settings, create_app


def ans(kind: str, i: int, status: str = "confirmed", label: str | None = None) -> dict:
    return {"kind": kind, "label": label or kind, "i": i, "date": "", "status": status, "event_id": f"{kind}{i}"}


# ------------------------------------------------------------------ chấm bài

def test_cham_bai_khop_trong_sai_so_va_cung_loai():
    answers = [{**ans("SC", 10), "alts": []}, {**ans("Spring", 50), "alts": []}, {**ans("SOS", 80), "alts": []}]
    marks = [{"i": 12, "kind": "SC"}, {"i": 54, "kind": "Spring"}, {"i": 80, "kind": "SC"}]
    r = grade(answers, marks)
    assert [(m["kind"], m["i"], m["mark_i"], m["offset"]) for m in r["matched"]] == [("SC", 10, 12, 2)]
    assert [a["kind"] for a in r["missed"]] == ["Spring", "SOS"]          # lệch 4 phiên; SOS bị đánh nhầm loại
    assert r["extra"] == [{"i": 54, "kind": "Spring"}, {"i": 80, "kind": "SC"}]
    assert r["counts"] == {"matched": 1, "missed": 2, "extra": 2, "engine": 3}


def test_cham_bai_ghep_cap_gan_nhat_moi_dau_dung_mot_lan():
    answers = [{**ans("Spring", 20), "alts": []}, {**ans("Spring", 23), "alts": []}]
    r = grade(answers, [{"i": 22, "kind": "Spring"}])
    assert [m["i"] for m in r["matched"]] == [23] and [a["i"] for a in r["missed"]] == [20]
    r = grade(answers, [{"i": 21, "kind": "Spring"}, {"i": 23, "kind": "Spring"}])
    assert r["counts"]["matched"] == 2 and not r["extra"]


def test_cham_bai_tinh_ca_phien_da_gop():
    answers = merge_close([ans("SC", 39), ans("SC", 40), ans("SC", 41, "rejected")])
    assert len(answers) == 1 and answers[0]["i"] == 39 and answers[0]["alts"] == [40, 41]
    assert grade(answers, [{"i": 44, "kind": "SC"}])["counts"]["matched"] == 1     # 44 cách phiên 41 đúng 3 phiên
    assert grade(answers, [{"i": 40, "kind": "SC"}])["matched"][0]["offset"] == 0  # đúng một phiên đã gộp: không lệch


def test_gop_su_kien_gan_nhau_uu_tien_xac_nhan_roi_khong_noi_bo():
    merged = merge_close([ans("SOS", 91, label="SOS nội bộ"), ans("SOS", 93), ans("SC", 92), ans("SC", 200, "rejected"),
                          ans("Spring", 10, "rejected"), ans("Spring", 12)])
    assert sorted((a["kind"], a["i"], tuple(a["alts"])) for a in merged) == \
        [("SC", 92, ()), ("SC", 200, ()), ("SOS", 93, (91,)), ("Spring", 12, (10,))]
    # chuỗi nối nhau: 1, 4, 7 cùng một nhóm vì mỗi bước cách nhau 3 phiên
    assert len(merge_close([ans("SC", 1), ans("SC", 4), ans("SC", 7)])) == 1


def test_dau_hop_le_bo_trung():
    assert clean_marks([{"i": 5, "kind": "SC"}, {"i": 5, "kind": "SC"}, {"i": 2, "kind": "SOS"}], 10) == \
        [{"i": 2, "kind": "SOS"}, {"i": 5, "kind": "SC"}]
    for bad in ([{"i": 10, "kind": "SC"}], [{"i": 0, "kind": "UTAD"}], [{"i": 1, "kind": "SC"}] * (MAX_MARKS + 1)):
        with pytest.raises(ValueError):
            clean_marks(bad, 10)


# ------------------------------------------------------------------ chọn đoạn và đáp án

def fake_result(n: int, events: list[tuple[str, int, str, dict]]) -> SimpleNamespace:
    """Kết quả giả: `events` là (loại, phiên, trạng thái, details); SC nằm ở nhật ký, BC ở nhật ký phân phối, mọi loại
    có ở lớp đánh giá lại."""
    idx = pd.bdate_range("2024-01-01", periods=n)
    df = pd.DataFrame({"open": 10.0, "high": 11.0, "low": 9.0, "close": 10.5, "volume": 1000}, index=idx)
    evs = [SimpleNamespace(kind=EventType(k), idx=i, date=idx[i], confirmed_idx=i + 2, details=d, event_id=f"{k}-{i}")
           for k, i, _, d in events]
    status = {e.event_id: s for e, (_, _, s, _) in zip(evs, events)}
    rv = SimpleNamespace(events=evs, status_of=lambda e: status[e.event_id])
    return SimpleNamespace(df=df, events=[e for e in evs if e.kind == EventType.SC],
                           distribution=[e for e in evs if e.kind == EventType.BC], revision=rv)


def test_chon_doan_gan_nhat_du_sc_spring_sos():
    r = fake_result(600, [("SC", 100, "confirmed", {}), ("Spring", 150, "confirmed", {}), ("SOS", 180, "confirmed", {"scope": "breakout"}),
                          ("SC", 300, "confirmed", {}), ("Spring", 330, "rejected", {}), ("SOS", 360, "confirmed", {"scope": "breakout"}),
                          ("SC", 400, "confirmed", {}), ("Spring", 420, "confirmed", {}), ("SOS", 430, "confirmed", {"scope": "internal"}),
                          ("SOS", 440, "confirmed", {"scope": "reclaim"})])
    # Đoạn gần nhất bắt đầu từ SC 400 (trừ 40 phiên), kết thúc 10 phiên sau ngày xác nhận SOS 440 (phiên 442);
    # SOS nội bộ 430 không tính, Spring 330 bị bác bỏ không tính
    assert pick_window(r) == (360, 452)
    # Đoạn kết thúc quá gần phiên cuối thì lớp đánh giá lại chưa kịp kết luận: bỏ
    assert pick_window(fake_result(460, [("SC", 400, "confirmed", {}), ("Spring", 420, "confirmed", {}),
                                         ("SOS", 440, "confirmed", {"scope": "breakout"})])) is None


def test_de_chi_co_su_kien_biet_duoc_trong_doan():
    r = fake_result(300, [("SC", 50, "confirmed", {}), ("Spring", 100, "rejected", {}), ("SOS", 149, "confirmed", {})])
    x = make_exercise(r, "AAA", 40, 150)
    assert [(a["kind"], a["i"], a["status"]) for a in x["answers"]] == [("SC", 10, "confirmed"), ("Spring", 60, "rejected")]
    assert len(x["bars"]) == 111 and x["start"] == "2024-02-26" and x["symbol"] == "AAA"   # SOS xác nhận ở phiên 151
    view = public_view(1, x)
    assert view["title"] == "Bài tập tích lũy 1" and view["set"] == "tich-luy" and view["kinds"] == ["SC", "Spring", "SOS"]
    assert set(view["bars"][0]) == {"o", "h", "l", "c", "v"}
    assert "AAA" not in json.dumps(view) and "2024" not in json.dumps(view) and "answers" not in view


def test_de_mau_demo_tu_du_lieu_tong_hop():
    x = demo_exercise(run_analysis("DEMO", "1D", Config()))
    assert x["id"] == DEMO_ID and len(x["bars"]) > 100
    assert {a["kind"] for a in x["answers"]} <= {"SC", "Spring", "SOS"} and x["answers"]
    assert all(0 <= a["i"] < len(x["bars"]) for a in x["answers"])


def test_ngan_hang_de_moi_ma_mot_de_rai_deu_va_bo_ma_loi():
    good = fake_result(600, [("SC", 400, "confirmed", {}), ("Spring", 420, "confirmed", {}), ("SOS", 440, "confirmed", {})])

    def analyze(sym):
        if sym == "LOI":
            raise ValueError("hỏng")
        return good if sym != "KHONG" else fake_result(600, [])

    seen = []
    bank = build_bank(["A1", "LOI", "KHONG", "A2", "A3", "A4"], analyze, 2, lambda s, xs, e: seen.append((s, len(xs), e)))
    assert [x["symbol"] for x in bank] == ["A1", "A3"] and {x["set"] for x in bank} == {"tich-luy"}
    assert ("LOI", 0, "hỏng") in seen and ("KHONG", 0, None) in seen


def test_ngan_hang_moi_bo_gioi_han_rieng():
    both = fake_result(600, [("SC", 300, "confirmed", {}), ("Spring", 320, "confirmed", {}), ("SOS", 340, "confirmed", {}),
                             ("BC", 400, "confirmed", {}), ("SOW", 440, "confirmed", {"scope": "breakdown"})])
    bank = build_bank(["A1", "A2", "A3"], lambda s: both, 2)
    assert [(x["set"], x["symbol"]) for x in bank] == [("tich-luy", "A1"), ("tich-luy", "A2"), ("phan-phoi", "A1"), ("phan-phoi", "A2")]
    assert len({x["id"] for x in bank}) == 4             # cùng mã, cùng ngày đầu nhưng khác bộ: khác mã đề


def test_ngan_hang_doc_file_va_nap_lai(tmp_path):
    path = tmp_path / "exercises.json"
    demo = {"id": DEMO_ID, "symbol": "DEMO", "start": "", "end": "", "bars": [], "answers": []}
    bank = ExerciseBank(path, lambda: [demo])
    assert [x["id"] for x in bank.all()] == [DEMO_ID]
    one = {"id": "abc", "symbol": "AAA", "start": "", "end": "", "bars": [], "answers": []}
    save_bank(path, [one], {})
    assert [x["id"] for x in bank.all()] == [DEMO_ID, "abc"] and bank.get("abc")[0] == 1
    def rewrite(text: str) -> None:
        # ghi đè tại chỗ (cùng inode) rồi đẩy mtime lên: không phụ thuộc độ phân giải đồng hồ
        before = path.stat().st_mtime_ns
        path.write_text(text, encoding="utf-8")
        os.utime(path, ns=(before + 10**9, before + 10**9))

    rewrite(json.dumps({"version": EXERCISES_VERSION + 1, "exercises": [one]}))
    assert [x["id"] for x in bank.all()] == [DEMO_ID]          # sai phiên bản: bỏ qua
    rewrite("{")
    assert [x["id"] for x in bank.all()] == [DEMO_ID]
    with pytest.raises(ExerciseNotFound):
        bank.get("abc")


# ------------------------------------------------------------------ phía phân phối (#55)

def test_chon_doan_phan_phoi_bc_roi_sow_breakdown():
    r = fake_result(600, [("BC", 100, "confirmed", {}), ("SOW", 150, "confirmed", {"scope": "breakdown"}),
                          ("BC", 400, "confirmed", {}), ("UT", 420, "rejected", {}), ("SOW", 430, "confirmed", {"scope": "internal"}),
                          ("SOW", 440, "rejected", {"scope": "breakdown"}),
                          ("SC", 300, "confirmed", {}), ("Spring", 320, "confirmed", {}), ("SOS", 340, "confirmed", {})])
    # BC 400 không có SOW breakdown xác nhận (SOW nội bộ 430 không tính, SOW 440 bị bác bỏ); UT/UTAD không bắt buộc
    assert pick_window(r, DISTRIBUTION) == (60, 162)       # 40 phiên trước BC 100, 10 phiên sau ngày xác nhận SOW (152)
    assert pick_window(r) == (260, 352)                    # bộ tích lũy không đổi


def test_dau_utad_khop_ca_ut_cua_engine():
    r = fake_result(300, [("BC", 50, "confirmed", {}), ("UT", 80, "rejected", {}), ("UTAD", 82, "confirmed", {}),
                          ("UT", 120, "confirmed", {}), ("SOW", 130, "confirmed", {"scope": "internal"}),
                          ("SOW", 150, "confirmed", {"scope": "breakdown"}), ("SC", 60, "confirmed", {})])
    x = make_exercise(r, "AAA", 10, 170, xset=DISTRIBUTION)
    assert x["set"] == "phan-phoi"
    assert [(a["kind"], a["label"], a["i"], a["alts"]) for a in x["answers"]] == [
        ("BC", "BC", 40, []), ("UTAD", "UTAD", 72, [70]), ("UTAD", "UT", 110, []),
        ("SOW", "SOW nội bộ", 120, []), ("SOW", "SOW", 140, [])]       # SC không thuộc bộ phân phối
    res = grade(x["answers"], [{"i": 70, "kind": "UTAD"}, {"i": 111, "kind": "UTAD"}, {"i": 140, "kind": "SOW"}])
    assert res["counts"] == {"matched": 3, "missed": 2, "extra": 0, "engine": 5}
    assert [(m["label"], m["offset"]) for m in res["matched"]] == [("UTAD", 0), ("UT", 1), ("SOW", 0)]
    tl = make_exercise(r, "AAA", 10, 170)
    assert tl["id"] != x["id"] and [a["kind"] for a in tl["answers"]] == ["SC"]


def test_dau_phan_phoi_chi_nhan_loai_cua_bo():
    assert clean_marks([{"i": 3, "kind": "SOW"}, {"i": 3, "kind": "BC"}], 10, DISTRIBUTION.kinds) ==         [{"i": 3, "kind": "BC"}, {"i": 3, "kind": "SOW"}]
    for kind in ("SC", "UT", "SOS"):
        with pytest.raises(ValueError):
            clean_marks([{"i": 1, "kind": kind}], 10, DISTRIBUTION.kinds)


def test_de_mau_phan_phoi_tu_du_lieu_tong_hop():
    x = demo_exercise(analyze(make_wyckoff_distribution(), Config()), DISTRIBUTION)
    assert x["id"] == "demo-phan-phoi" and x["set"] == "phan-phoi"
    kinds = {a["kind"] for a in x["answers"]}
    assert kinds <= {"BC", "UTAD", "SOW"} and {"BC", "SOW"} <= kinds
    assert public_view(0, x)["title"] == "Bài mẫu phân phối (dữ liệu tổng hợp)"


def test_file_de_ban_1_van_doc_duoc_la_bo_tich_luy(tmp_path):
    path = tmp_path / "exercises.json"
    old = {"id": "cu", "symbol": "AAA", "start": "", "end": "", "bars": [], "answers": []}
    path.write_text(json.dumps({"version": 1, "exercises": [old]}), encoding="utf-8")
    dist = {**old, "id": "pp", "set": "phan-phoi"}
    assert read_bank(path) == [old]
    save_bank(path, [dist, old], {})
    demo = {"id": DEMO_ID, "symbol": "DEMO", "start": "", "end": "", "bars": [], "answers": []}
    bank = ExerciseBank(path, lambda: [demo])
    # tích lũy trước phân phối; số thứ tự đếm trong từng bộ, đề mẫu là 0
    assert [(n, x["id"]) for n, x in bank.numbered()] == [(0, DEMO_ID), (1, "cu"), (1, "pp")]


# ------------------------------------------------------------------ API

@pytest.fixture
def client(tmp_path, pg_env):
    return TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                          course_slides_dir=str(tmp_path / "slides"))))


def test_api_bai_tap_an_dap_an_roi_cham_va_luu(client):
    body = client.get("/api/courses/wyckoff/exercises").json()
    assert [(s["id"], s["kinds"]) for s in body["sets"]] == [("tich-luy", ["SC", "Spring", "SOS"]), ("phan-phoi", ["BC", "UTAD", "SOW"])]
    assert [(x["id"], x["set"], x["title"], x["attempt"]) for x in body["exercises"]] == [
        (DEMO_ID, "tich-luy", "Bài mẫu tích lũy (dữ liệu tổng hợp)", None),
        ("demo-phan-phoi", "phan-phoi", "Bài mẫu phân phối (dữ liệu tổng hợp)", None)]
    r = client.get(f"/api/courses/wyckoff/exercises/{DEMO_ID}").json()
    assert "answers" not in r and "symbol" not in r and r["kinds"] == ["SC", "Spring", "SOS"] and r["tolerance"] == 3
    answers = client.app.state.exercises["wyckoff"].get(DEMO_ID)[1]["answers"]
    marks = [{"i": a["i"] + 1, "kind": a["kind"]} for a in answers] + [{"i": 0, "kind": "Spring"}]
    res = client.post(f"/api/courses/wyckoff/exercises/{DEMO_ID}/attempts", json={"marks": marks}).json()
    assert res["counts"] == {"matched": len(answers), "missed": 0, "extra": 1, "engine": len(answers)}
    assert res["reveal"]["symbol"] == "DEMO" and len(res["reveal"]["dates"]) == len(r["bars"])
    assert res["attempt"]["count"] == 1 and res["attempt"]["matched"] == len(answers)
    client.post(f"/api/courses/wyckoff/exercises/{DEMO_ID}/attempts", json={"marks": []})
    after = client.get("/api/courses/wyckoff/exercises").json()["exercises"][0]["attempt"]
    assert after["count"] == 2 and after["matched"] == 0 and after["missed"] == len(answers)


def test_api_bai_tap_phan_phoi(client):
    r = client.get("/api/courses/wyckoff/exercises/demo-phan-phoi").json()
    assert r["kinds"] == ["BC", "UTAD", "SOW"] and r["set"] == "phan-phoi" and "answers" not in r
    url = "/api/courses/wyckoff/exercises/demo-phan-phoi/attempts"
    assert client.post(url, json={"marks": [{"i": 1, "kind": "SC"}]}).status_code == 422
    answers = client.app.state.exercises["wyckoff"].get("demo-phan-phoi")[1]["answers"]
    res = client.post(url, json={"marks": [{"i": a["i"], "kind": a["kind"]} for a in answers]}).json()
    assert res["counts"]["matched"] == len(answers) and res["counts"]["extra"] == 0
    listing = client.get("/api/courses/wyckoff/exercises").json()["exercises"]
    assert [x["attempt"] is not None for x in listing] == [False, True]


def test_api_bai_tap_tu_choi_dau_sai_va_ma_la(client):
    url = f"/api/courses/wyckoff/exercises/{DEMO_ID}/attempts"
    assert client.post(url, json={"marks": [{"i": 99999, "kind": "SC"}]}).status_code == 422
    assert client.post(url, json={"marks": [{"i": 1, "kind": "UTAD"}]}).status_code == 422
    assert client.post(url, json={"marks": [{"i": -1, "kind": "SC"}]}).status_code == 422
    assert client.get("/api/courses/wyckoff/exercises/khong-co").status_code == 404
    assert client.post("/api/courses/wyckoff/exercises/khong-co/attempts", json={"marks": []}).status_code == 404
    assert client.get("/api/courses/khong-co/exercises").status_code == 404
