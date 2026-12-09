"""Lịch lễ trao giải và đóng băng bảng xếp hạng (#86 bước 7c): bảng công khai dừng ở phiên trước 5 phiên cuối, dòng
của mình vẫn có ROI mới; admin đặt lịch, người dùng bấm Nhắc tôi, lời nhắc gửi một lần trong 60 phút trước lễ cho người
bấm và người thắng; lễ đang diễn ra khóa sửa nhân vật; hết lễ hoặc admin bấm thì công bố bảng."""
from __future__ import annotations

from dataclasses import replace
from datetime import date, datetime

from fastapi.testclient import TestClient

from tests.test_accounts import new_user
from tests.test_auth import agree, login
from tests.test_contest_api import T, at, client, join
from wyckoff.ceremonies import CeremonyStore, send_reminders, when_text
from wyckoff.contests import account_issue_from
from wyckoff.mailer import FakeMailer
from wyckoff.paper.calendar import TZ

END = date(2026, 12, 31)
C = {"confirm": True}
CER = {"confirm": True, "starts_at": "2027-01-03T20:00", "palette": "tim-hong", "title": "ĐÊM VINH DANH",
       "subtitle": "Giải tháng 12/2026"}
AV = {"skin": 1, "hair": 3, "cloth": 7, "style": "pony", "outfit": "aodai", "acc": "crown"}


def setup(tmp_path, db_url, *, early: bool = True):
    """lan, minh tham gia; xếp phiên 01/12 (trước đóng băng, nếu `early`) và phiên cuối; kết thúc giải."""
    lan, mailer = client(tmp_path, db_url)
    assert join(lan, "Lua_mua").status_code == 200
    minh = TestClient(lan.app)
    new_user(minh, mailer, "minh@vidu.vn")
    assert join(minh, "Minh_A").status_code == 200
    store = lan.app.state.contests
    store.cfg = replace(store.cfg, min_active_sessions=0)
    if early:
        T["now"] = at(date(2026, 12, 1), 16, 45)
        store.rank("2026-12", date(2026, 12, 1), lambda s: [], T["now"], synced_through=date(2026, 12, 1))
    T["now"] = at(END, 16, 45)
    store.rank("2026-12", END, lambda s: [], T["now"], synced_through=END)
    return lan, minh, mailer


def close_and_admin(lan):
    T["now"] = at(END, 17)
    lan.app.state.contests.close("2026-12", T["now"], account_issue_from(lan.app.state.auth))
    admin = TestClient(lan.app)
    assert login(admin).status_code == 200
    agree(admin)
    return admin


def test_dong_bang_bang_cong_khai_giu_roi_cua_minh(tmp_path, db_url):
    lan, minh, _ = setup(tmp_path, db_url)
    store = lan.app.state.contests
    assert store.freeze_from(store.require("2026-12")) == date(2026, 12, 25)    # 5 phiên cuối: 25, 28 – 31/12
    d = minh.get("/api/contests/2026-12").json()
    assert d["as_of"] == "2026-12-01" and d["frozen"] == {"from_day": "2026-12-25", "as_of": "2026-12-01"}
    assert [r["rank"] for r in d["rows"]] == [1, 2]                              # bảng của phiên 01/12
    assert d["me"]["rank"] == 2 and d["me"]["rank_frozen"]
    assert [h["rank"] for h in d["history"]] == [2, None]                        # hạng phiên cuối bị giấu
    assert d["history"][1]["roi_pct"] == d["me"]["roi_pct"]                      # ROI mới nhất vẫn thấy
    # Thẻ chia sẻ chụp phiên trước đóng băng
    card = lan.post("/api/contests/2026-12/share", json=C).json()
    assert card["day"] == "2026-12-01"


def test_dong_bang_khi_chua_co_phien_truoc_va_admin_cong_bo(tmp_path, db_url):
    lan, minh, _ = setup(tmp_path, db_url, early=False)
    d = minh.get("/api/contests/2026-12").json()
    assert d["as_of"] is None and d["rows"] == [] and d["frozen"]["as_of"] is None
    assert d["me"]["rank"] is None and d["me"]["roi_pct"] == 0 and d["me"]["rank_frozen"]
    assert lan.post("/api/contests/2026-12/share", json=C).status_code == 422
    admin = close_and_admin(lan)
    assert lan.post("/api/admin/contests/2026-12/reveal", json=C).status_code == 403
    rv = admin.get("/api/admin/contests/2026-12").json()
    assert rv["frozen"] and rv["board_revealed_at"] is None and rv["ceremony"] is None
    assert admin.post("/api/admin/contests/2026-12/reveal", json={}).status_code == 422      # thiếu confirm
    rv = admin.post("/api/admin/contests/2026-12/reveal", json=C).json()
    assert rv["frozen"] is None and rv["board_revealed_at"]
    assert admin.post("/api/admin/contests/2026-12/reveal", json=C).status_code == 409
    d = minh.get("/api/contests/2026-12").json()
    assert d["as_of"] == "2026-12-31" and d["frozen"] is None and d["me"]["rank"] == 2 and not d["me"]["rank_frozen"]
    assert [h["rank"] for h in d["history"]] == [2]


def test_dat_lich_le_kiem_tra_va_nhac_toi(tmp_path, db_url):
    lan, minh, mailer = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    assert lan.put("/api/admin/contests/2026-12/ceremony", json=CER).status_code == 403
    for bad, word in (({"palette": "cam"}, "Bảng màu"), ({"starts_at": "2026-12-31T17:10"}, "30 phút"),
                      ({"starts_at": "2027-06-01T20:00"}, "60 ngày"), ({"title": "  "}, "Dòng chữ"),
                      ({"starts_at": "ngày mai lúc 8 giờ tối"}, "không hợp lệ")):
        r = admin.put("/api/admin/contests/2026-12/ceremony", json={**CER, **bad})
        assert r.status_code == 422 and word in r.json()["detail"], bad
    rv = admin.put("/api/admin/contests/2026-12/ceremony", json=CER).json()
    cer = rv["ceremony"]
    assert (cer["status"], cer["starts_at"], cer["ends_at"], cer["palette_label"], cer["reminded"]) == \
        ("scheduled", "2027-01-03T20:00:00+07:00", "2027-01-03T20:03:15+07:00", "Tím – hồng", 0)   # kịch bản 195 giây
    assert cer["rsvp_count"] == 2                                                # người thắng luôn được nhắc

    other = TestClient(lan.app)
    new_user(other, mailer, "hoa@vidu.vn")
    view = other.get("/api/contests/2026-12/ceremony").json()
    assert view["ceremony"]["rsvp"] is False and view["ceremony"]["winner"] is False
    assert view["contest"]["code"] == "2026-12" and view["avatar"] is None
    assert other.put("/api/contests/2026-12/ceremony/rsvp", json={"on": True}).json()["ceremony"]["rsvp"]
    assert other.get("/api/contests").json()["ceremonies"][0]["rsvp_count"] == 3
    assert lan.get("/api/contests/2026-12").json()["ceremony"]["winner"] is True


def test_loi_nhac_mot_lan_trong_60_phut_va_doi_gio_thi_nhac_lai(tmp_path, db_url):
    lan, minh, _ = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    admin.put("/api/admin/contests/2026-12/ceremony", json=CER)
    store = CeremonyStore(lan.app.state.contests.db, lan.app.state.contests)
    mailer = FakeMailer()
    sent: list[tuple[str, str]] = []

    class Bot:
        def to(self, chat):
            return type("S", (), {"send": lambda _s, text: sent.append((chat, text))})()

    class Prefs:
        telegram_chat_id, telegram_enabled = "777", True

    class Channels:
        def for_user(self, user):
            return type("U", (), {"settings": lambda _s: Prefs() if user == "lan@vidu.vn" else type(
                "N", (), {"telegram_chat_id": None, "telegram_enabled": True})()})()

    def run(now, **kw):
        return send_reminders(store, now, "https://vidu.vn", email_of=lambda u: u, mailer=mailer, bot=Bot(),
                              channels=Channels(), **kw)

    assert run(datetime(2027, 1, 3, 18, 59, tzinfo=TZ)) == []                    # chưa tới 60 phút trước
    dry = run(datetime(2027, 1, 3, 19, 5, tzinfo=TZ), dry_run=True)
    assert len(dry) == 2 and mailer.sent == [] and sent == []
    res = run(datetime(2027, 1, 3, 19, 5, tzinfo=TZ))
    assert {(x.reminder.user_key, tuple(x.sent), x.reminder.winner) for x in res} == {
        ("lan@vidu.vn", ("email", "telegram"), True), ("minh@vidu.vn", ("email",), True)}
    to, subject, body = mailer.sent[0]
    assert subject == "Lễ trao giải Giải tháng 12/2026 bắt đầu lúc 20:00"
    assert "20:00 Chủ nhật, 03/01/2027" in body and "https://vidu.vn/giai-dau/2026-12/le-trao-giai" in body
    assert "nhân vật của bạn sẽ lên sân khấu" in body and "tiền ảo" in body
    assert sent[0][0] == "777"
    assert run(datetime(2027, 1, 3, 19, 30, tzinfo=TZ)) == []                    # đã nhắc thì thôi
    assert admin.get("/api/admin/contests/2026-12").json()["ceremony"]["reminded"] == 2

    # Đổi giờ: lời nhắc theo giờ mới
    T["now"] = datetime(2027, 1, 3, 19, 40, tzinfo=TZ)
    assert admin.put("/api/admin/contests/2026-12/ceremony",
                     json={**CER, "starts_at": "2027-01-04T20:00"}).status_code == 200
    assert len(run(datetime(2027, 1, 4, 19, 10, tzinfo=TZ))) == 2


def test_le_dang_dien_ra_khoa_nhan_vat_toi_doan_bang_chung_cuoc_thi_cong_bo(tmp_path, db_url):
    lan, minh, _ = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    admin.put("/api/admin/contests/2026-12/ceremony", json=CER)
    assert minh.put("/api/contests/avatar", json=AV).status_code == 200
    T["now"] = datetime(2027, 1, 3, 20, 2, tzinfo=TZ)
    assert minh.get("/api/contests/avatar").json()["locked"] is True
    r = minh.put("/api/contests/avatar", json=AV)
    assert r.status_code == 409 and "đang diễn ra" in r.json()["detail"]
    assert minh.put("/api/contests/2026-12/ceremony/rsvp", json={"on": True}).status_code == 409
    assert admin.post("/api/admin/contests/2026-12/ceremony/cancel", json=C).status_code == 409   # đã bắt đầu
    d = minh.get("/api/contests/2026-12").json()
    assert d["ceremony"]["status"] == "live" and d["frozen"]                      # chưa tới đoạn bảng chung cuộc
    T["now"] = datetime(2027, 1, 3, 20, 2, 15, tzinfo=TZ)                       # 2 giải: bảng ở giây 130
    d = minh.get("/api/contests/2026-12").json()
    assert d["ceremony"]["status"] == "live" and d["frozen"] is None and d["as_of"] == "2026-12-31"
    assert minh.get("/api/contests").json()["contests"][0]["ceremony_replay"] is False     # đang diễn ra
    T["now"] = datetime(2027, 1, 3, 21, 0, tzinfo=TZ)
    assert minh.get("/api/contests/2026-12").json()["ceremony"]["status"] == "ended"
    assert minh.get("/api/contests").json()["contests"][0]["ceremony_replay"] is True      # xem lại được
    assert minh.put("/api/contests/avatar", json=AV).status_code == 200
    assert admin.put("/api/admin/contests/2026-12/ceremony", json=CER).status_code == 422          # lễ đã diễn ra


def test_huy_le_va_dat_lai(tmp_path, db_url):
    lan, _, _ = setup(tmp_path, db_url)
    admin = close_and_admin(lan)
    admin.put("/api/admin/contests/2026-12/ceremony", json=CER)
    rv = admin.post("/api/admin/contests/2026-12/ceremony/cancel", json=C).json()
    assert rv["ceremony"]["status"] == "canceled"
    assert lan.get("/api/contests").json()["ceremonies"] == []
    assert lan.get("/api/contests").json()["contests"][0]["ceremony_replay"] is False      # lễ hủy: không xem lại
    assert admin.post("/api/admin/contests/2026-12/ceremony/cancel", json=C).status_code == 409
    assert admin.put("/api/admin/contests/2026-12/ceremony", json=CER).json()["ceremony"]["status"] == "scheduled"


def test_chi_dat_lich_sau_khi_giai_ket_thuc_va_noi_dung_nhac(tmp_path, db_url):
    lan, _ = client(tmp_path, db_url)
    admin = TestClient(lan.app)
    assert login(admin).status_code == 200
    agree(admin)
    r = admin.put("/api/admin/contests/2026-12/ceremony", json=CER)
    assert r.status_code == 422 and "sau khi giải kết thúc" in r.json()["detail"]
    assert admin.post("/api/admin/contests/2026-12/reveal", json=C).status_code == 409
    assert when_text(datetime(2026, 12, 5, 20, 0, tzinfo=TZ)) == "20:00 Thứ Bảy, 05/12/2026"


def test_ceremony_demo_khong_tao_biet_danh_bi_bo_loc_chan():
    """Lễ thử (scripts/ceremony_demo.py) từng lỗi vì biệt danh ngẫu nhiên bị `nickname_error` chặn."""
    import importlib.util
    import random
    from pathlib import Path

    from wyckoff.contests import load_contest_config, nickname_error

    spec = importlib.util.spec_from_file_location("ceremony_demo", Path(__file__).resolve().parents[1] / "scripts" / "ceremony_demo.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    cfg = load_contest_config()
    for seed in range(40):
        names = mod.nicknames(random.Random(seed), 60, set(), cfg)
        assert len(set(n.lower() for n in names)) == 60
        assert all(nickname_error(n, cfg) is None for n in names)
