"""Giấy chứng nhận đầu tư (#104): tiêu chí từ dữ liệu sẵn có, bài thi chấm ở server, cấp một lần, tách người dùng,
trang xác minh công khai không lộ họ tên khi chưa bật."""
from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from wyckoff import arcade
from wyckoff.certificates import (EXAMS, MIN_BANK, Facts, PaperFacts, CertConflict, CertError, CertificateStore,
                                  CertNotFound, criteria, discipline_score, load_scenarios, portfolio_path, quiz_bank,
                                  verify)

NOW = datetime(2026, 12, 7, 10, 0)
CHAPTERS = {"co-ban": [(1, {"1-1"}, True), (2, {"2-1"}, True)], "wyckoff": [(1, {"w-1"}, True)]}


def bank(level: int) -> list[dict]:
    qs = [{"id": f"co-ban/1-1#{i}", "question": f"Câu {i}", "options": ["A", "B", "C", "D"], "answer": i % 4,
           "explain": "Vì vậy."} for i in range(40)]
    if EXAMS[level].scenarios:
        qs += [{"id": f"scenario/sc-{i}", "question": f"Tình huống {i}", "options": ["A", "B", "C", "D"],
                "answer": 1, "explain": ""} for i in range(6)]
    return qs


class Clock:
    def __init__(self) -> None:
        self.t = NOW

    def __call__(self) -> datetime:
        return self.t


def make(db, clock: Clock | None = None, closes=lambda s: []) -> CertificateStore:
    return CertificateStore(db, clock or Clock(), chapters=lambda c: CHAPTERS.get(c, []), bank=bank, closes=closes,
                            rng=random.Random(7))


def finish_level_1(db, user: str = "a") -> None:
    make(db)
    with db.connect(write=True) as c:
        for lesson in ("1-1", "2-1"):
            c.execute("INSERT INTO course_progress (user_key, course, lesson, finished_at) VALUES (?, 'co-ban', ?, ?)",
                      (user, lesson, "2026-11-01"))
        for ch in (1, 2):
            c.execute("INSERT INTO quiz_attempts (user_key, course, lesson, answers, score, total, created_at) "
                      "VALUES (?, 'co-ban', ?, '[]', 5, 5, '2026-11-01')", (user, f"chuong-{ch}"))
        for i in range(8):
            c.execute("INSERT INTO practice_attempts (user_key, course, lesson, symbol, period, answers, score, total, "
                      "passed, created_at) VALUES (?, 'co-ban', ?, 'HPG', '2025', '[]', 3, 3, TRUE, '2026-11-01')",
                      (user, f"p-{i}"))
        for i in range(5):
            arcade.record_play(c, user, "redflag", f"redflag:{user}:{i}", score=50, won=True, seeds=0,
                               detail={"solved": 3, "practice": False}, now=f"2026-11-0{i + 1}T10:00:00")
        arcade.record_play(c, user, "redflag", f"redflag:{user}:p", score=50, won=True, seeds=0,
                           detail={"solved": 5, "practice": True}, now="2026-11-09T10:00:00")
        for i in range(3):
            arcade.record_play(c, user, "valuation", f"valuation:{user}:{i}", score=50, won=True, seeds=0,
                               detail={"correct": 4}, now=f"2026-11-0{i + 1}T11:00:00")


def correct_answers(db, attempt_id: int, wrong: int = 0) -> list[int | None]:
    with db.connect() as c:
        items = json.loads(c.execute("SELECT items FROM cert_exam_attempts WHERE id = ?", (attempt_id,)).fetchone()[0])
    out: list[int | None] = []
    for i, q in enumerate(items):
        right = q["perm"].index(q["answer"])
        out.append((right + 1) % len(q["perm"]) if i < wrong else right)
    return out


def tier(view: dict, level: int) -> dict:
    return view["tiers"][level - 1]


def test_nguoi_moi_chua_dat_gi(db):
    v = make(db).for_user("a").view()
    assert v["issued"] == 0 and v["preview"] is None
    for t in v["tiers"]:
        assert not t["ready"] and t["certificate"] is None and not t["exam"]["can_start"]
    assert v["next"]["level"] == 1
    t3 = tier(v, 3)
    assert [g["title"] for g in t3["groups"]] == ["Điều kiện nền", "Đặt lệnh hiệu quả", "Quản trị danh mục và rủi ro"]


def test_du_tieu_chi_cap_1_moi_duoc_thi(db):
    s = make(db).for_user("a")
    with pytest.raises(CertConflict):
        s.start_exam(1)
    finish_level_1(db)
    t1 = tier(s.view(), 1)
    assert t1["ready"] and t1["remaining"] == 0 and t1["exam"]["can_start"]
    assert {c["id"]: c["value"] for g in t1["groups"] for c in g["criteria"]}["redflag"] == "5/5 ván"


def test_de_khong_lo_dap_an_va_dat_thi_cap_chung_nhan(db):
    finish_level_1(db)
    s = make(db).for_user("a")
    exam = s.start_exam(1)
    assert len(exam["questions"]) == 35
    assert all("answer" not in q and "explain" not in q for q in exam["questions"])
    assert s.start_exam(1)["id"] == exam["id"]            # mở lại lượt đang làm, không rút đề mới
    res = s.submit_exam(exam["id"], correct_answers(db, exam["id"], wrong=3))
    assert res["passed"] and res["score"] == 91 and res["status"] == "passed"
    code = res["certificate"]["code"]
    assert code.startswith("MMA-2026-") and res["certificate"]["stats"][0] == {"label": "Bài thi tổng hợp",
                                                                               "value": "91/100"}
    assert sum(not r["correct"] for r in res["review"]) == 3
    with pytest.raises(CertConflict):
        s.submit_exam(exam["id"], correct_answers(db, exam["id"]))
    with pytest.raises(CertConflict):
        s.start_exam(1)
    v = s.view()
    assert v["issued"] == 1 and tier(v, 1)["certificate"]["code"] == code
    with db.connect() as c:
        kinds = [r[0] for r in c.execute("SELECT kind FROM user_notifications WHERE user_key = 'a'").fetchall()]
    assert kinds == ["certificate"]


def test_truot_thi_lai_sau_24_gio_toi_da_3_lan(db):
    finish_level_1(db)
    clock = Clock()
    s = make(db, clock).for_user("a")
    for n in range(3):
        exam = s.start_exam(1)
        res = s.submit_exam(exam["id"], [None] * len(exam["questions"]))
        assert res["status"] == "failed" and res["score"] == 0 and res["certificate"] is None
        with pytest.raises(CertConflict, match="24 giờ"):
            s.start_exam(1)
        clock.t += timedelta(hours=25)
    with pytest.raises(CertConflict, match="3 lần"):
        s.start_exam(1)
    clock.t += timedelta(days=5)
    assert s.start_exam(1)["level"] == 1


def test_nop_tre_tinh_het_gio(db):
    finish_level_1(db)
    clock = Clock()
    s = make(db, clock).for_user("a")
    exam = s.start_exam(1)
    clock.t += timedelta(minutes=EXAMS[1].minutes + 5)
    res = s.submit_exam(exam["id"], correct_answers(db, exam["id"]))
    assert res["status"] == "expired" and not res["passed"] and res["certificate"] is None


def test_lua_chon_sai_bi_tu_choi(db):
    finish_level_1(db)
    s = make(db).for_user("a")
    exam = s.start_exam(1)
    with pytest.raises(CertError):
        s.submit_exam(exam["id"], [0])
    with pytest.raises(CertError):
        s.submit_exam(exam["id"], [9] * len(exam["questions"]))


def test_tach_nguoi_dung(db):
    finish_level_1(db, "a")
    a, b = make(db).for_user("a"), make(db).for_user("b")
    exam = a.start_exam(1)
    with pytest.raises(CertNotFound):
        b.submit_exam(exam["id"], correct_answers(db, exam["id"]))
    with pytest.raises(CertNotFound):
        b.exam_result(exam["id"])
    a.submit_exam(exam["id"], correct_answers(db, exam["id"]))
    assert b.view()["issued"] == 0
    with pytest.raises(CertNotFound):
        b.update(1, print_name="Người Khác")


def test_ho_ten_va_trang_xac_minh(db):
    finish_level_1(db)
    s = make(db).for_user("a")
    exam = s.start_exam(1)
    code = s.submit_exam(exam["id"], correct_answers(db, exam["id"]))["certificate"]["code"]
    pub = verify(db, code.lower())
    assert pub["level"] == 1 and pub["holder"] is None and pub["stats"][0]["value"] == "100/100"
    assert s.update(1, print_name="  Nguyễn   Minh Anh ")["print_name"] == "Nguyễn Minh Anh"
    assert verify(db, code)["holder"] is None              # chưa bật hiện tên
    s.update(1, show_name=True)
    assert verify(db, code)["holder"] == "Nguyễn Minh Anh"
    assert verify(db, "MMA-2026-99999") is None and verify(db, "abc") is None
    with pytest.raises(CertError):
        s.update(1, print_name="x" * 41)
    with pytest.raises(CertError):
        s.update(1, print_name="<script>")


def test_xem_truoc_khong_ghi_gi(db):
    s = make(db).for_user("a")
    v = s.view("issued")
    assert v["preview"] == "issued" and v["issued"] == 3
    assert all(t["certificate"]["code"].startswith("MMA-XEM-TRUOC") for t in v["tiers"])
    r = s.view("ready")
    assert all(t["ready"] and t["exam"]["can_start"] and t["certificate"] is None for t in r["tiers"])
    exam = s.start_exam(3, preview=True)
    assert exam["preview"] and len(exam["questions"]) == 24
    res = s.submit_exam(exam["id"], correct_answers(db, exam["id"]))
    assert res["passed"] and res["certificate"] is None   # thi thử không cấp chứng nhận
    assert s.view()["issued"] == 0
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM user_certificates").fetchone()[0] == 0


def test_ngan_hang_cau_hoi(tmp_path: Path):
    q = tmp_path / "quiz"
    q.mkdir()
    (q / "1-1.json").write_text(json.dumps({"questions": [
        {"question": "Đúng dạng", "options": ["A", "B"], "answer": 1, "explain": "x"},
        {"question": "Sai đáp án", "options": ["A", "B"], "answer": 2},
        {"question": "", "options": ["A", "B"], "answer": 0}]}), encoding="utf-8")
    (q / "hong.json").write_text("{", encoding="utf-8")
    assert [x["id"] for x in quiz_bank("co-ban", tmp_path)] == ["co-ban/1-1#0"]
    assert quiz_bank("co-ban", tmp_path / "khong-co") == []
    scen = load_scenarios("config/cert_scenarios.json")
    assert len(scen) >= EXAMS[3].scenarios * 2 and all(x["id"].startswith("scenario/") for x in scen)


def test_ngan_hang_thieu_thi_chua_mo(db):
    finish_level_1(db)
    s = CertificateStore(db, Clock(), chapters=lambda c: CHAPTERS.get(c, []), bank=lambda lv: bank(lv)[:MIN_BANK - 1],
                         closes=lambda s: []).for_user("a")
    with pytest.raises(CertConflict, match="Ngân hàng"):
        s.start_exam(1)


def test_duong_nav_va_ty_trong():
    ledger = [("2026-11-02", 100_000_000, "deposit")]
    fills = [("2026-11-02", "HPG", "buy", 1000, 30.0), ("2026-11-02", "FPT", "buy", 100, 100.0)]
    closes = {"HPG": [(date(2026, 11, 2), 30.0), (date(2026, 11, 3), 24.0)], "FPT": [(date(2026, 11, 2), 100.0)]}
    days = [date(2026, 11, 2), date(2026, 11, 3)]
    # Tiền ghi trong sổ cái theo dòng riêng: mua trừ tiền ở dòng sổ cái, ở đây giả định tiền còn nguyên để kiểm tỷ trọng
    navs, worst = portfolio_path(ledger, fills, days, lambda s: closes[s])
    assert navs == [140_000_000, 134_000_000]
    assert worst == pytest.approx(30_000_000 / 140_000_000 * 100)


def test_tieu_chi_dau_tu_gia_lap():
    f = Facts(paper=PaperFacts(sessions=40, filled_orders=40, fill_rate=74.0, reason_rate=100.0, ceiling_rate=3.0,
                               drawdown=6.4, max_weight=31.0, positions=2, covered=2, stop_hits=5, stop_on_time=4),
              issued={1: {}, 2: {}}, seeds_total=1200)
    got = {c["id"]: c for g in criteria(3, f) for c in g["criteria"]}
    assert got["drawdown"]["done"] and got["drawdown"]["value"] == "6,4%"
    assert not got["weight"]["done"] and got["weight"]["value"] == "Cao nhất 31,0%"
    assert not got["stop"]["done"] and got["stop"]["value"] == "80% / 90%"
    assert got["seeds"]["done"] and got["levels"]["done"] and got["fill-rate"]["done"]
    assert discipline_score(f.paper) == 90


def test_chot_lo_dung_hen_tu_lan_quy_tac_dat(db):
    s = make(db).for_user("a")
    with db.connect(write=True) as c:
        aid = c.insert("INSERT INTO paper_accounts (user_key, capital, created) VALUES ('a', 100000000, "
                       "'2026-11-02T09:00:00+07:00')")
        for rid, sym, met in ((1, "HPG", "2026-11-03"), (2, "FPT", "2026-11-03")):
            c.execute("INSERT INTO paper_rule_hits (account_id, user_key, rule_id, symbol, side, opened, met_day, created) "
                      "VALUES (?, 'a', ?, ?, 'loss', '2026-11-02', ?, ?)", (aid, rid, sym, met, met))
        oid = c.insert("INSERT INTO paper_orders (account_id, user_key, symbol, exchange, side, kind, price, quantity, "
                       "filled, status, ref_price, floor_price, ceiling_price, session_date, not_before, placed_at) "
                       "VALUES (?, 'a', 'HPG', 'HOSE', 'sell', 'LO', 25.0, 100, 100, 'filled', 25.0, 23.25, 26.75, "
                       "'2026-11-04', '2026-11-04', '2026-11-04')", (aid,))
        c.execute("INSERT INTO paper_fills (order_id, account_id, user_key, symbol, side, quantity, price, value, fee, "
                  "tax, filled_at, session_date, available_at) VALUES (?, ?, 'a', 'HPG', 'sell', 100, 25.0, 2500000, "
                  "3750, 2500, '2026-11-04', '2026-11-04', '2026-11-06')", (oid, aid))
        f = s.facts(c)
    assert (f.paper.stop_hits, f.paper.stop_on_time) == (2, 1)
