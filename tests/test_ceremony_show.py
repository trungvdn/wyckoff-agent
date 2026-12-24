"""Hội trường lễ trao giải (#86 bước 7d): kịch bản tất định tối đa 10 phút (giải thấp trước, hạng 1 cuối, 3 hạng đầu có
đoạn phát biểu), không lộ đoạn chưa tới hay tài khoản đăng nhập, xem lại đủ khi hết lễ; admin tạm dừng thì lễ kéo dài
thêm; người có mặt, vỗ tay, icon cảm xúc; lời phát biểu admin duyệt; huy chương trên nhân vật; thuyết minh, nhạc."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from tests.test_ceremonies import AV, CER, C, close_and_admin, setup
from tests.test_contest_api import T
from wyckoff.ceremonies import seat_id
from wyckoff.ceremony_show import (ANNOUNCE_S, BOARD_S, INTRO_S, MAX_S, OUTRO_S, PRIZE_S, SPEECH_S, audio_key, board_at,
                                   duration_s, narrate)
from wyckoff.contests import Award
from wyckoff.paper.calendar import TZ

START = datetime(2027, 1, 3, 20, 0, tzinfo=TZ)
URL = "/api/contests/2026-12/ceremony"
TOTAL = INTRO_S + 2 * (PRIZE_S + SPEECH_S) + BOARD_S + OUTRO_S        # 2 người thắng, cả hai trong 3 hạng đầu


def at(seconds: float) -> datetime:
    return START + timedelta(seconds=seconds)


def ready(tmp_path, db_url, cer: dict | None = None):
    lan, minh, _ = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    lan.app.state.ceremonies.media = tmp_path / "ceremony"
    T["now"] = datetime(2027, 1, 3, 19, 0, tzinfo=TZ)
    assert admin.put("/api/admin/contests/2026-12/ceremony", json=cer or CER).status_code == 200
    return admin, lan, minh


def test_kich_ban_toi_da_10_phut_gop_giai_thap():
    def aw(n: int) -> list[Award]:
        return [Award(f"u{i}", "rank", i, "month", 30) for i in range(1, n + 1)]
    assert duration_s(aw(2)) == TOTAL and board_at(aw(2)) == TOTAL - BOARD_S - OUTRO_S
    assert duration_s([]) == INTRO_S + BOARD_S + OUTRO_S
    assert duration_s(aw(8)) == INTRO_S + 8 * PRIZE_S + 3 * SPEECH_S + BOARD_S + OUTRO_S
    assert duration_s(aw(40)) <= MAX_S                                          # giải thấp gộp chung một đoạn


def test_kich_ban_giai_thap_truoc_va_an_doan_chua_toi(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    assert minh.get(URL).json()["show"] is None                                 # chưa tới giờ lễ
    T["now"] = at(20)
    body = minh.get(URL).json()
    show = body["show"]
    kinds = [s["kind"] for s in show["timeline"]]
    assert kinds == ["intro", "prize", "speech", "prize", "speech", "board", "outro"]
    assert [s["at"] for s in show["timeline"]][:3] == [0, INTRO_S, INTRO_S + PRIZE_S]
    assert sum(s["dur"] for s in show["timeline"]) == show["duration_s"] == TOTAL
    assert body["ceremony"]["duration_s"] == TOTAL
    assert show["elapsed_s"] == 20 and not show["paused"] and not show["replay"]
    intro = show["timeline"][0]["data"]
    assert intro["title"] == "ĐÊM VINH DANH" and intro["host"][0]["t"] == 0 and intro["host"][0]["audio"] is None
    assert all(s["data"] is None for s in show["timeline"][1:])                 # người thắng chưa lộ
    assert body["is_admin"] is False and admin.get(URL).json()["is_admin"] is True
    assert body["reactions"][0] == "clap" and body["speech"]["label"] == "Hạng 2"

    T["now"] = at(INTRO_S - 5)                                                  # đoạn sắp tới trong 8 giây thì có
    first = minh.get(URL).json()["show"]["timeline"][1]["data"]
    assert (first["label"], first["medal"], first["nickname"], first["top"]) == ("Hạng 2", "silver", "Minh_A", False)
    assert first["seat"] == seat_id(admin.app.state.contests.require("2026-12").id, "minh@vidu.vn")
    assert "Minh_A" in first["host"][1]["text"] and first["prize"] == "90 ngày dùng gói tháng"
    assert first["announce_s"] == ANNOUNCE_S

    T["now"] = at(TOTAL)
    show = minh.get(URL).json()["show"]
    assert show["replay"] and all(s["data"] is not None for s in show["timeline"])
    top = show["timeline"][3]["data"]
    assert (top["label"], top["medal"], top["nickname"], top["top"], top["prize"]) == \
        ("Hạng 1", "cup", "Lua_mua", True, "1 năm dùng gói năm")
    speech = show["timeline"][4]["data"]
    assert speech["text"] is None and "Lua_mua" in speech["host"][1]["text"]    # chưa viết: câu chúc mừng mặc định
    board = show["timeline"][5]["data"]
    assert [r["nickname"] for r in board["rows"]] == ["Lua_mua", "Minh_A"] and board["entrants"] == 2
    assert "@vidu.vn" not in json.dumps(show)                                   # không có tài khoản đăng nhập
    assert BOARD_S == show["timeline"][5]["dur"]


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
    assert rv["ceremony"]["ends_at"] == (START + timedelta(seconds=TOTAL + 600)).isoformat()
    T["now"] = at(TOTAL + 570)                                                  # vẫn đang diễn ra
    body = minh.get(URL).json()
    assert body["ceremony"]["status"] == "live" and body["show"]["elapsed_s"] == TOTAL - 30
    T["now"] = at(TOTAL + 600)
    assert minh.get(URL).json()["ceremony"]["status"] == "ended"
    T["now"] = at(TOTAL + 601)
    assert admin.post("/api/admin/contests/2026-12/ceremony/pause", json=C).status_code == 409


def test_nguoi_co_mat_vo_tay_va_cam_xuc(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    T["now"] = datetime(2027, 1, 3, 19, 59, tzinfo=TZ)
    assert minh.post(f"{URL}/presence", json={}).status_code == 409             # hội trường chưa mở
    T["now"] = at(10)
    hall = minh.post(f"{URL}/presence", json={}).json()["hall"]
    assert hall["present"] == 1 and hall["seats"][0]["you"] and hall["seats"][0]["nickname"] == "Minh_A"
    assert hall["seats"][0]["clap_ms"] is None and hall["claps"] == 0 and hall["seats"][0]["reaction"] is None
    T["now"] = at(12)
    hall = lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]
    assert [s["nickname"] for s in hall["seats"]] == ["Minh_A", "Lua_mua"]   # vào trước ngồi trước
    assert hall["seats"][1]["clap_ms"] == 0 and hall["claps"] == 1
    T["now"] = at(12.5)
    assert lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]["claps"] == 1   # quá nhanh, không tính
    T["now"] = at(14)
    hall = lan.post(f"{URL}/presence", json={"clap": True}).json()["hall"]
    assert hall["claps"] == 2 and "@vidu.vn" not in json.dumps(hall)

    assert minh.post(f"{URL}/presence", json={"reaction": "bomb"}).status_code == 409
    hall = minh.post(f"{URL}/presence", json={"reaction": "heart"}).json()["hall"]
    assert (hall["seats"][0]["reaction"], hall["seats"][0]["reaction_ms"]) == ("heart", 0)
    T["now"] = at(14.4)
    hall = minh.post(f"{URL}/presence", json={"reaction": "fire"}).json()["hall"]
    assert hall["seats"][0]["reaction"] == "heart"                              # quá nhanh, giữ icon cũ
    T["now"] = at(19)
    assert minh.post(f"{URL}/presence", json={}).json()["hall"]["seats"][0]["reaction"] is None   # hết 4 giây

    T["now"] = at(40)                                                           # minh không gửi tín hiệu 21 giây
    hall = lan.post(f"{URL}/presence", json={}).json()["hall"]
    assert [s["nickname"] for s in hall["seats"]] == ["Lua_mua"] and hall["seats"][0]["clap_ms"] is None
    assert minh.get(URL).json()["hall"]["present"] == 1


def test_loi_phat_bieu_admin_duyet_moi_hien(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    other = admin   # admin không thuộc 3 hạng đầu
    assert other.put(f"{URL}/speech", json={"text": "Xin chào"}).status_code == 422
    for bad, word in (("x" * 201, "200"), ("Xem www.vidu.vn nhé", "link")):
        r = minh.put(f"{URL}/speech", json={"text": bad})
        assert r.status_code == 422 and word in r.json()["detail"]
    sp = minh.put(f"{URL}/speech", json={"text": "  Cảm ơn   mọi người!  "}).json()["speech"]
    assert (sp["label"], sp["text"], sp["status"]) == ("Hạng 2", "Cảm ơn mọi người!", "pending")
    rows = admin.get("/api/admin/contests/2026-12").json()["speeches"]
    assert [(r["login"], r["label"], r["status"]) for r in rows] == [("minh@vidu.vn", "Hạng 2", "pending")]
    assert lan.post("/api/admin/contests/2026-12/ceremony/speech",
                    json={**C, "login": "minh@vidu.vn", "status": "approved"}).status_code == 403
    assert admin.post("/api/admin/contests/2026-12/ceremony/speech",
                      json={**C, "login": "ai@vidu.vn", "status": "approved"}).status_code == 404
    rv = admin.post("/api/admin/contests/2026-12/ceremony/speech",
                    json={**C, "login": "minh@vidu.vn", "status": "approved"}).json()
    assert rv["speeches"][0]["status"] == "approved"
    log = admin.get("/api/admin").json()["log"]
    assert log[0]["action"] == "contest_speech"

    T["now"] = at(TOTAL)
    show = lan.get(URL).json()["show"]
    speech = show["timeline"][2]["data"]
    assert speech["text"] == "Cảm ơn mọi người!" and speech["host"][1] == {
        "t": 3, "text": "Cảm ơn mọi người!", "voice": "guest", "audio": None}
    assert minh.put(f"{URL}/speech", json={"text": "Sửa"}).status_code == 422   # lễ đã diễn ra


def test_huy_chuong_tren_nhan_vat(tmp_path, db_url):
    admin, lan, minh = ready(tmp_path, db_url)
    medals = minh.get("/api/contests/avatar").json()["medals"]
    assert medals == [{"code": "2026-12", "contest": "Giải tháng 12/2026", "kind": "silver",
                       "name": "Huy chương bạc"}]
    assert admin.put("/api/contests/avatar", json={**AV, "medal": "2026-12"}).status_code == 422   # không có giải
    av = minh.put("/api/contests/avatar", json={**AV, "medal": "2026-12"}).json()["avatar"]
    assert av["medal"] == "2026-12"
    got = minh.get("/api/contests/avatar").json()["avatar"]
    assert (got["medal"], got["medal_kind"]) == ("2026-12", "silver")
    assert lan.put("/api/contests/avatar", json={**AV, "medal": "2026-12"}).json()["avatar"]["medal"] == "2026-12"
    T["now"] = at(TOTAL - 1)
    first = lan.get(URL).json()["show"]["timeline"][3]["data"]
    assert first["avatar"]["medal_kind"] == "cup"
    # Thẻ chia sẻ hiện huy chương của giải
    token = lan.post("/api/contests/2026-12/share", json={"confirm": True}).json()["token"]
    assert TestClient(lan.app).get(f"/api/share/{token}").json()["medal"] == "cup"


def test_ao_dai_trao_giai(tmp_path, db_url):
    """Áo dài đổi ở Sảnh Gieo Hạt hiện ở nhân vật, hàng ghế và lúc nhận giải; cất đi thì thôi; không lộ mã tài khoản."""
    admin, lan, minh = ready(tmp_path, db_url)
    arcade = lan.app.state.arcade
    key = lan.app.state.ceremonies.contests.standings("2026-12", lan.app.state.ceremonies.contests.require("2026-12").end_day)[0].user_key
    assert lan.get("/api/contests/avatar").json()["gown"] is False
    arcade.wallet(key)
    with arcade.db.connect() as c:
        c.execute("INSERT INTO game_dew (user_key, source, ref, amount, created) VALUES (?, 'test', 'g', 7, '2026-12-06T10:00:00')", (key,))
    arcade.buy(key, "ao_dai")
    assert lan.get("/api/contests/avatar").json()["gown"] is False
    arcade.equip(key, "ao_dai", True)
    assert lan.get("/api/contests/avatar").json()["gown"] is True and minh.get("/api/contests/avatar").json()["gown"] is False
    T["now"] = at(TOTAL - 1)
    body = lan.get(URL).json()
    assert body["gown"] is True
    prizes = {s["data"]["nickname"]: s["data"]["gown"] for s in body["show"]["timeline"] if s["kind"] in ("prize", "speech")}
    assert sorted(prizes.values()) == [False, True] and key not in json.dumps(body)


def test_thuyet_minh_va_nhac(tmp_path, db_url):
    media = tmp_path / "ceremony"
    (media / "music").mkdir(parents=True)
    (media / "music" / "nen.mp3").write_bytes(b"ID3nen")
    admin, lan, minh = ready(tmp_path, db_url, {**CER, "music_bg": "nen.mp3"})
    review = admin.get("/api/admin/contests/2026-12").json()
    assert review["music_files"] == ["nen.mp3"] and review["ceremony"]["music"] == {"bg": "nen.mp3", "award": None}
    r = admin.put("/api/admin/contests/2026-12/ceremony", json={**CER, "music_award": "khong-co.mp3"})
    assert r.status_code == 422 and "khong-co.mp3" in r.json()["detail"]
    assert minh.get("/api/contests/ceremony/music/nen.mp3").content == b"ID3nen"
    assert minh.get("/api/contests/ceremony/music/..%2F..%2F.env").status_code == 404

    class Fake:
        def __init__(self, voice: str) -> None:
            self.voice = voice

        def synthesize(self, text: str, out) -> None:
            out.write_bytes(f"{self.voice}:{text}".encode())

    store = lan.app.state.ceremonies
    made, kept = narrate(store, "2026-12", Fake, dry_run=True)
    assert made > 0 and kept == 0 and not (media / "2026-12").exists()
    made, kept = narrate(store, "2026-12", Fake)
    assert narrate(store, "2026-12", Fake) == (0, made)                       # chạy lại: không dựng lại
    T["now"] = at(5)
    line = minh.get(URL).json()["show"]["timeline"][0]["data"]["host"][0]
    assert line["audio"] == audio_key("host", line["text"])
    assert minh.get(f"{URL}/audio/{line['audio']}.mp3").content.startswith(b"host:")
    assert minh.get(f"{URL}/audio/xyz.mp3").status_code == 404
