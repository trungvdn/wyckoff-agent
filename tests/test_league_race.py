"""Đường đua giải nhóm (#102, docs/private-league.md#đường-đua): hàm thuần trên bảng đã lưu."""
from __future__ import annotations

import json
from datetime import date, timedelta

from wyckoff.league_race import build_league_race

DAYS = [date(2026, 12, 7) + timedelta(days=i) for i in range(5)]


def row(user, rank, roi, parts=None, dd=1.0, idx=0.5, badges=()):
    return {"user_key": user, "rank": rank, "roi_pct": roi, "max_drawdown_pct": dd, "active_sessions": 1, "top_pct": 1,
            "entrants": 3, "total_vnd": 123_456_789, "score": round(sum(parts), 2) if parts else None,
            "score_parts": dict(zip(("return", "risk", "discipline"), parts), total=sum(parts)) if parts else None,
            "index_roi_pct": idx, "badges": list(badges)}


def race(boards, me="a@x.vn", fmt="score", people=None):
    people = people or {u: {"nickname": u[0].upper()} for u in ("a@x.vn", "b@x.vn", "c@x.vn")}
    return build_league_race(sessions=DAYS, boards=boards, me=me, fmt=fmt, people=people)


SCORE = {DAYS[0]: [row("a@x.vn", 1, 2.0, (30, 28, 10), badges=["composite_man"]), row("b@x.vn", 2, 1.0, (27, 29, 10)),
                   row("c@x.vn", 3, 0.0, (25, 20, 10))],
         DAYS[1]: [row("b@x.vn", 1, 1.5, (28, 29, 20)), row("a@x.vn", 2, 2.5, (31, 28, 10)),
                   row("c@x.vn", 3, 0.0, (25, 20, 10))]}


def test_the_thuc_diem_khoang_cach_theo_diem_va_phan_kem_nhat():
    r = race(SCORE)
    assert (r["last"], r["public_to"], r["freeze_from"]) == (2, 2, None)
    assert [x["nickname"] for x in r["runners"]] == ["B", "A", "C"]             # theo bảng phiên mới nhất
    first, second = r["mine"]
    assert first["above"] is None and first["below"]["gap"] == 2.0 and first["lagging"] is None
    # ROI cao hơn nhưng đứng sau: khoảng cách tính bằng điểm, kém ở Kỷ luật
    assert second["above"]["nickname"] == "B" and second["above"]["gap"] == 8.0
    assert second["lagging"] == {"part": "discipline", "points": 10}
    assert second["vs_index_pct"] == 2.0
    a = r["runners"][1]["points"]
    assert (a[0]["moved"], a[1]["moved"], a[0]["badges"]) == (None, -1, ["composite_man"])
    assert a[1]["parts"] == {"return": 31, "risk": 28, "discipline": 10}


def test_the_thuc_loi_nhuan_khoang_cach_theo_roi_khong_co_diem():
    r = race({DAYS[0]: [row("b@x.vn", 1, 3.0), row("a@x.vn", 2, 1.25)]}, fmt="roi")
    assert r["mine"][0]["above"]["gap"] == 1.75 and r["mine"][0]["lagging"] is None
    assert "score" not in r["runners"][0]["points"][0]


def test_nguoi_roi_vao_muon_va_phien_ngoai_giai():
    boards = {DAYS[0]: [row("b@x.vn", 1, 3.0), row("a@x.vn", 2, 1.0)],
              DAYS[1]: [row("a@x.vn", 1, 1.0), row("c@x.vn", 2, 0.0)],
              DAYS[-1] + timedelta(days=9): [row("b@x.vn", 1, 9.0)]}             # ngoài lịch giải: bỏ
    r = race(boards, fmt="roi")
    assert [x["nickname"] for x in r["runners"]] == ["A", "C"]                  # b đã rời: không còn đường, không là đối thủ
    assert r["mine"][0]["above"] is None and r["runners"][0]["points"][0]["rank"] == 2
    assert r["frames"] == [{"s": 1, "entrants": 2}, {"s": 2, "entrants": 2}]
    assert [p["s"] for p in r["runners"][1]["points"]] == [2]


def test_khong_lo_tai_khoan_hay_tong_tai_san():
    text = json.dumps(race(SCORE), ensure_ascii=False)
    assert "@x.vn" not in text and "123456789" not in text and "total" not in text and "user_key" not in text


def test_chua_xep_hang_hoac_chua_co_minh():
    r = race({})
    assert (r["runners"], r["frames"], r["mine"], r["index"], r["last"]) == ([], [], [], [], 0)
    r = race({DAYS[0]: [row("b@x.vn", 1, 3.0, idx=None)]}, fmt="roi")          # mới vào, chưa có tên trên bảng
    assert r["mine"] == [] and r["index"] == [] and len(r["runners"]) == 1
