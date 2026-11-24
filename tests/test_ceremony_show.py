"""Hội trường lễ trao giải (#86 bước 7d): kịch bản tất định (giải thấp trước, hạng 1 cuối), không lộ đoạn chưa tới hay
tài khoản đăng nhập, xem lại đủ khi hết lễ; admin tạm dừng thì lễ kéo dài thêm; người có mặt, vỗ tay."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from tests.test_ceremonies import CER, C, close_and_admin, setup
from tests.test_contest_api import T
from wyckoff.ceremonies import seat_id
from wyckoff.ceremony_show import BOARD_S, INTRO_S, PRIZE_S, board_at
from wyckoff.paper.calendar import TZ

START = datetime(2027, 1, 3, 20, 0, tzinfo=TZ)
URL = "/api/contests/2026-12/ceremony"


def at(seconds: float) -> datetime:
    return START + timedelta(seconds=seconds)


def ready(tmp_path, db_url):
    lan, minh, _ = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    assert admin.put("/api/admin/contests/2026-12/ceremony", json=CER).status_code == 200
    return admin, lan, minh


def test_kich_ban_giai_thap_truoc_va_an_doan_chua_toi(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    assert minh.get(URL).json()["show"] is None                                 # chưa tới giờ lễ
    T["now"] = at(60)
    body = minh.get(URL).json()
    show = body["show"]
    kinds = [s["kind"] for s in show["timeline"]]
    assert kinds == ["intro", "prize", "prize", "board", "mingle"]
    assert [s["at"] for s in show["timeline"]][:4] == [0, INTRO_S, INTRO_S + PRIZE_S, board_at(2)]
    assert sum(s["dur"] for s in show["timeline"]) == show["duration_s"] == 3600
    assert show["elapsed_s"] == 60 and not show["paused"] and not show["replay"]
    assert show["timeline"][0]["data"]["title"] == "ĐÊM VINH DANH"
    assert all(s["data"] is None for s in show["timeline"][1:])                 # người thắng chưa lộ
    assert body["is_admin"] is False and admin.get(URL).json()["is_admin"] is True

    T["now"] = at(INTRO_S - 5)                                                  # đoạn sắp tới trong 8 giây thì có
    first = minh.get(URL).json()["show"]["timeline"][1]["data"]
    assert first["label"] == "Hạng 2" and first["nickname"] == "Minh_A" and not first["top"]
    assert first["seat"] == seat_id(admin.app.state.contests.require("2026-12").id, "minh@vidu.vn")
    assert "Minh_A" in first["host"][1] and first["prize"] == "90 ngày dùng gói tháng"

    T["now"] = at(3600)
    show = minh.get(URL).json()["show"]
    assert show["replay"] and all(s["data"] is not None for s in show["timeline"])
    top = show["timeline"][2]["data"]
    assert (top["label"], top["nickname"], top["top"], top["prize"]) == ("Hạng 1", "Lua_mua", True, "1 năm dùng gói năm")
    board = show["timeline"][3]["data"]
    assert [r["nickname"] for r in board["rows"]] == ["Lua_mua", "Minh_A"] and board["entrants"] == 2
    assert "@vidu.vn" not in json.dumps(show)                                   # không có tài khoản đăng nhập
    assert BOARD_S == show["timeline"][3]["dur"]


def test_admin_tam_dung_thi_le_keo_dai(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    T["now"] = at(30)
    assert admin.post("/api/admin/contests/2026-12/ceremony/resume", json=C).status_code == 409   # chưa dừng
    assert minh.post("/api/admin/contests/2026-12/ceremony/pause", json=C).status_code == 403
    assert admin.post("/api/admin/contests/2026-12/ceremony/pause", json={}).status_code == 422
    assert admin.post("/api/admin/contests/2026-12/ceremony/pause", json=C).status_code == 200
    assert admin.post("/api/admin/contests/2026-12/ceremony/pause", json=C).status_code == 409
    T["now"] = at(30 + 600)
    body = minh.get(URL).json()
    assert body["show"]["elapsed_s"] == 30 and body["show"]["paused"] and body["ceremony"]["paused"]
    rv = admin.post("/api/admin/contests/2026-12/ceremony/resume", json=C).json()
    assert rv["ceremony"]["ends_at"] == "2027-01-03T21:10:00+07:00"
    T["now"] = at(3600 + 300)                                                   # 21:05: vẫn đang diễn ra
    body = minh.get(URL).json()
    assert body["ceremony"]["status"] == "live" and body["show"]["elapsed_s"] == 3600 - 300
    T["now"] = at(3600 + 600)
    assert minh.get(URL).json()["ceremony"]["status"] == "ended"
    T["now"] = at(3600 + 601)
    assert admin.post("/api/admin/contests/2026-12/ceremony/pause", json=C).status_code == 409


def test_nguoi_co_mat_va_vo_tay(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    assert minh.post(f"{URL}/presence", json={}).status_code == 409             # hội trường chưa mở
    T["now"] = at(10)
    hall = minh.post(f"{URL}/presence", json={}).json()["hall"]
    assert hall["present"] == 1 and hall["seats"][0]["you"] and hall["seats"][0]["nickname"] == "Minh_A"
    assert hall["seats"][0]["clap_ms"] is None and hall["claps"] == 0
    T["now"] = at(12)
    hall = lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]
    assert [s["nickname"] for s in hall["seats"]] == ["Minh_A", "Lua_mua"]   # vào trước ngồi trước
    assert hall["seats"][1]["clap_ms"] == 0 and hall["claps"] == 1
    T["now"] = at(12.5)
    assert lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]["claps"] == 1   # quá nhanh, không tính
    T["now"] = at(14)
    hall = lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]
    assert hall["claps"] == 2 and "@vidu.vn" not in json.dumps(hall)
    T["now"] = at(30)                                                           # minh không gửi tín hiệu 20 giây
    hall = lan.post(f"{URL}/presence", json={}).json()["hall"]
    assert [s["nickname"] for s in hall["seats"]] == ["Lua_mua"] and hall["seats"][0]["clap_ms"] is None
    assert minh.get(URL).json()["hall"]["present"] == 1
