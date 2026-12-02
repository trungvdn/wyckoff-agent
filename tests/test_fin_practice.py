"""Thực hành trên số liệu thật của khóa Phân tích cơ bản (#100 giai đoạn 3): đề tất định từ `financial_view`, đáp án
khớp số của trang, chấm phía server, lưu theo người dùng, tính vào tiến độ và Hành trình."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from wyckoff.course import FUNDAMENTAL_CHARTS, FUNDAMENTAL_PRACTICE_ONLY
from wyckoff.course_progress import CourseProgressStore
from wyckoff.fin_practice import (LESSONS, PracticeUnavailable, build_exam, grade_exam, passes, public_exam, valid_answers,
                                  valuation)
from wyckoff.financials import demo_report, financial_view
from wyckoff.fmt import vn_num
from wyckoff.journey import JourneyStore
from wyckoff.web.app import create_app
from wyckoff.web.store import Settings

NOW = datetime(2026, 12, 2, 9, 0)
VAL = valuation(25.3, "2026-11-30", 2179.0, 20358.0)


@pytest.fixture(scope="module")
def view():
    return financial_view(demo_report())


def answer_of(exam, qid: str) -> str:
    q = next(x for x in exam["questions"] if x["id"] == qid)
    return q["options"][q["answer"]]


def test_moi_bai_co_hinh_deu_co_de(view):
    """17 bài có hình ở trang Phân tích cơ bản đều sinh được 3 câu với DEMO; phương án trong một câu không trùng."""
    lessons = {lesson for _, _, lesson in FUNDAMENTAL_CHARTS} | set(FUNDAMENTAL_PRACTICE_ONLY)
    assert set(LESSONS) == lessons and len(lessons) == 17
    for lesson in LESSONS:
        exam = build_exam(lesson, view, VAL)
        assert len(exam["questions"]) == 3, lesson
        for q in exam["questions"]:
            assert 2 <= len(q["options"]) <= 4 and len(set(q["options"])) == len(q["options"])
            assert 0 <= q["answer"] < len(q["options"]) and len(q["notes"]) == len(q["options"])
            assert q["notes"][q["answer"]] == "" and q["chart"] and q["tab"]
            assert "nên mua" not in q["prompt"].lower()


def test_dap_an_khop_so_cua_trang(view):
    """Đáp án là đúng con số `financial_view` hiển thị; phương án sai là lỗi hay gặp (biên ròng, cùng kỳ, giá vốn)."""
    k = view["income"]["kpis"]
    exam = build_exam("2-2", view)
    assert answer_of(exam, "bien-gop") == f"{vn_num(k['gross_margin'])}%" == "17,40%"
    q = exam["questions"][0]
    assert set(q["options"]) == {"17,40%", "7,92%", "19,00%", "82,60%"}
    assert answer_of(exam, "diem-phan-tram") == "-1,60 điểm %"
    assert answer_of(exam, "chieu-bien") == "Thu hẹp"
    assert answer_of(build_exam("3-3", view), "no-tren-von") == "0,49 lần"
    assert answer_of(build_exam("4-1", view), "mau-hinh") == view["cashflow"]["pattern"]["title"]
    assert answer_of(build_exam("5-3", view, VAL), "pe") == "11,61 lần"   # 25.300 ÷ 2.179


def test_de_tat_dinh_va_doi_theo_ky(view):
    """Cùng (bài, mã, kỳ) ra cùng đề và `key`; thứ tự phương án không phải lúc nào cũng để đáp án đầu tiên."""
    a, b = build_exam("2-1", view), build_exam("2-1", view)
    assert a == b and len(a["key"]) == 16
    answers = [q["answer"] for lesson in LESSONS for q in build_exam(lesson, view, VAL)["questions"]]
    assert len(set(answers)) > 1
    v2 = valuation(26.0, "2026-12-01", 2179.0, 20358.0)
    assert build_exam("5-2", view, v2)["key"] != build_exam("5-2", view, VAL)["key"]   # bài định giá đổi theo phiên
    assert build_exam("2-2", view, v2)["key"] == build_exam("2-2", view, VAL)["key"]   # bài khác không phụ thuộc giá


def test_thieu_so_thi_bao_chon_ma_khac(view):
    with pytest.raises(PracticeUnavailable):
        build_exam("2-2", {"available": False})
    with pytest.raises(PracticeUnavailable):
        build_exam("5-3", view, None)                   # không có giá, EPS: bài P/E không đủ câu
    with pytest.raises(KeyError):
        build_exam("1-1", view)


def test_de_cong_khai_khong_lo_dap_an(view):
    pub = public_exam(build_exam("4-2", view))
    assert pub["label"] == "Q3/2026" and pub["symbol"] == "DEMO" and pub["price_day"] is None
    for q in pub["questions"]:
        assert set(q) == {"id", "prompt", "options", "chart", "tab"}


def test_cham_va_ghi_chu_cau_sai(view):
    exam = build_exam("2-2", view)
    right = [q["answer"] for q in exam["questions"]]
    assert valid_answers(exam, right) and not valid_answers(exam, right[:2]) and not valid_answers(exam, [9, 0, 0])
    g = grade_exam(exam, right)
    assert (g["score"], g["total"], g["passed"]) == (3, 3, True)
    q0 = exam["questions"][0]
    wrong = q0["options"].index("7,92%")
    g = grade_exam(exam, [wrong] + right[1:])
    assert (g["score"], g["passed"]) == (2, False)      # 2/3 = 67% < 70%
    assert "biên lợi nhuận ròng" in g["results"][0]["note"] and g["results"][0]["chart"] == "fin-income-margins"
    assert passes(2, 2) and not passes(1, 2) and not passes(0, 0)


def test_luu_theo_nguoi_dung_va_dat_thi_tinh_da_hoc(db):
    s = CourseProgressStore(db, lambda: NOW).for_user("a")
    r = s.add_practice_attempt("co-ban", "2-2", "DEMO", "2026-Q3", [0, 1, 2], 1, 3, False)
    assert r["count"] == 1 and not r["passed"] and s.get("co-ban")["done"] == []
    r = s.add_practice_attempt("co-ban", "2-2", "FPT", "2026-Q3", [0, 1, 2], 3, 3, True)
    assert r == {"count": 2, "symbol": "FPT", "period": "2026-Q3", "score": 3, "total": 3, "passed": True,
                 "passed_symbols": 1, "at": "2026-12-02T09:00:00"}
    r = s.add_practice_attempt("co-ban", "2-2", "DEMO", "2026-Q3", [0, 1, 2], 0, 3, False)
    assert r["passed"] and r["score"] == 0              # đã từng đạt thì giữ, lần gần nhất vẫn hiện
    got = s.get("co-ban")
    assert got["done"] == ["2-2"] and set(got["practice"]) == {"2-2"}
    assert s.for_user("b").get("co-ban")["practice"] == {}


def test_hanh_trinh_dem_bai_thuc_hanh_dat(db):
    s = CourseProgressStore(db, lambda: NOW).for_user("a")
    for lesson, ok in (("2-1", True), ("2-2", True), ("2-2", True), ("3-1", False)):
        s.add_practice_attempt("co-ban", lesson, "DEMO", "2026-Q3", [0], 1 if ok else 0, 1, ok)
    v = JourneyStore(db, lambda: NOW).for_user("a").view()
    mission = next(m for st in v["stages"] for m in st["missions"] if m["id"] == "practice")
    assert (mission["count"], mission["done"]) == (2, False)
    assert v["stages"][4]["id"] == "nha-dau-tu-ky-luat" and mission in v["stages"][4]["missions"]
    assert v["streak"] == 1                             # thực hành hôm nay tính vào chuỗi ngày học
    assert JourneyStore(db, lambda: NOW).for_user("b").view()["streak"] == 0


def app_client(tmp_path) -> TestClient:
    root = Path(__file__).resolve().parents[1] / "docs" / "fundamental"
    return TestClient(create_app(Settings(no_llm=True, no_market=True, course_dir=str(tmp_path / "none"),
                                          course_slides_dir=str(tmp_path / "slides"),
                                          intro_dir=str(tmp_path / "none-intro"), fundamental_dir=str(root))))


def test_api_lam_bai_thuc_hanh(tmp_path, pg_env):
    c = app_client(tmp_path)
    r = c.get("/api/courses/co-ban/2-2/practice", params={"ma": "demo"})
    assert r.status_code == 200
    exam = r.json()
    assert exam["symbol"] == "DEMO" and exam["label"] == "Q3/2026" and exam["result"] is None
    assert "answer" not in exam["questions"][0]
    full = build_exam("2-2", financial_view(demo_report()))
    right = [q["answer"] for q in full["questions"]]
    url = "/api/courses/co-ban/2-2/practice/attempts"
    assert c.post(url, json={"symbol": "DEMO", "key": "cu", "answers": right}).status_code == 409
    assert c.post(url, json={"symbol": "DEMO", "key": exam["key"], "answers": right[:1]}).status_code == 422
    body = c.post(url, json={"symbol": "DEMO", "key": exam["key"], "answers": right}).json()
    assert body["score"] == 3 and body["passed"] and body["result"]["passed"]
    progress = c.get("/api/courses/co-ban/progress").json()
    assert "2-2" in progress["done"] and progress["practice"]["2-2"]["symbol"] == "DEMO"
    assert c.get("/api/courses/co-ban/2-2/practice", params={"ma": "demo"}).json()["result"]["passed"]


def test_api_bai_dinh_gia_va_loi(tmp_path, pg_env):
    c = app_client(tmp_path)
    pe = c.get("/api/courses/co-ban/5-3/practice", params={"ma": "DEMO"}).json()
    assert pe["price_day"] and pe["questions"][0]["chart"] == "ov-pe"
    assert c.get("/api/courses/co-ban/1-1/practice", params={"ma": "DEMO"}).status_code == 404
    assert c.get("/api/courses/wyckoff/2-2/practice", params={"ma": "DEMO"}).status_code == 404
    assert c.get("/api/courses/co-ban/2-2/practice", params={"ma": "KHONGCO"}).status_code == 404
    assert c.get("/api/courses/co-ban/2-2/practice", params={"ma": "!!"}).status_code == 422
