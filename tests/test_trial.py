"""Chơi thử không cần đăng ký (#88): phiên chơi thử chỉ có tên, chỉ dùng được Đầu tư giả lập, hết hạn cuối
ngày; đăng ký từ phiên chơi thử không cần mã mời và nhận dữ liệu khi xác minh; đăng nhập thì nhận nếu chưa có lệnh."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from tests.test_accounts import PW, VERSIONS, activate, make, new_user, token_from
from tests.test_paper_api import NOW
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore
from wyckoff.trial import COOKIE, TrialError, TrialStore, clean_name


def site(tmp_path, db_url, **kw):
    c, mailer = make(tmp_path, db_url, trial_enabled=True, **kw)
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    return c, mailer


def start(c, name="Lan"):
    return c.post("/api/trial/start", json={"name": name, "confirm": True})


def demo_order(c):
    ref = c.get("/api/paper/quote/DEMO").json()["ref"]
    r = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})
    assert r.status_code == 201
    return r.json()


# ------------------------------------------------------------------ store

def test_ten_hien_thi_gon_va_gioi_han_do_dai():
    assert clean_name("  Anh   Tuấn​\n ") == "Anh Tuấn"
    with pytest.raises(TrialError):
        clean_name("   ")
    with pytest.raises(TrialError):
        clean_name("x" * 25)


def test_phien_het_han_cuoi_ngay_va_gioi_han_theo_ip(db):
    t0 = datetime.combine(date(2026, 11, 24), time(10, 0), TZ)
    clock = {"now": t0}
    store = TrialStore(db, lambda: clock["now"], per_ip=2, per_day=3)
    token, trial = store.start("Lan", "1.2.3.4")
    assert trial.user_key.startswith("trial:") and trial.expires == "2026-11-24T23:59:59+07:00"
    assert store.get(token) == trial and store.get("sai") is None
    store.start("Minh", "1.2.3.4")
    with pytest.raises(TrialError, match="nhiều phiên"):
        store.start("Ba", "1.2.3.4")
    store.start("Ba", "5.6.7.8")
    with pytest.raises(TrialError, match="hết lượt"):
        store.start("Tư", "9.9.9.9")
    clock["now"] = t0 + timedelta(hours=14)               # 00:00 ngày sau
    assert store.get(token) is None
    store.start("Lan", "1.2.3.4")                         # ngày mới: đếm lại


def test_don_phien_khong_ai_nhan(db):
    t0 = datetime.combine(date(2026, 11, 10), time(10, 0), TZ)
    store = TrialStore(db, lambda: t0)
    _, old = store.start("Lan", "1.1.1.1")
    _, kept = store.start("Minh", "1.1.1.1")
    store.mark_claimed(kept, "minh@vidu.vn")
    paper = PaperStore(db, old.user_key, PaperConfig(), load_holidays())
    paper.account(t0)
    assert [t.id for t in store.stale(date(2026, 11, 17))] == []           # chưa đủ 7 ngày
    assert [t.id for t in store.stale(date(2026, 11, 18))] == [old.id]     # phiên đã được nhận thì không dọn
    paper.purge()
    store.delete([old.id])
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM paper_accounts WHERE user_key = ?", (old.user_key,)).fetchone()[0] == 0
    assert store.stale(date(2026, 11, 18)) == []


# ------------------------------------------------------------------ API

def test_may_chu_chua_bat_choi_thu(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert start(c).status_code == 404
    assert c.get("/api/auth/session").json()["trial_enabled"] is False


def test_choi_thu_chi_dung_dau_tu_gia_lap(tmp_path, db_url):
    c, _ = site(tmp_path, db_url)
    assert c.get("/api/paper").status_code == 401
    assert start(c, "   ").status_code == 422
    r = start(c, "Lan")
    assert r.status_code == 200 and r.json()["name"] == "Lan" and COOKIE in r.cookies
    s = c.get("/api/auth/session").json()
    assert s["authenticated"] is False and s["trial"]["name"] == "Lan" and s["trial_enabled"] is True
    assert s["trial_capital"] == 100_000_000
    assert c.get("/api/paper").json()["capital"] == 100_000_000      # không cần đồng ý văn bản
    demo_order(c)
    for path in ("/api/portfolio", "/api/watchlist", "/api/analyze/DEMO", "/api/account", "/api/admin",
                 "/api/market", "/api/macro?region=vn", "/api/macro/series/cpi"):
        r = c.get(path)
        assert r.status_code == 401 and r.json()["code"] == "trial_limited", path
    assert c.put("/api/macro/layout", json={"region": "vn", "cards": None}).status_code == 401
    assert c.get("/api/market/indices-intraday").status_code != 401   # thẻ chỉ số ở Bảng giá
    c.post("/api/auth/logout")
    assert c.get("/api/paper").status_code == 401                       # đăng xuất là bỏ phiên chơi thử


def test_hai_phien_choi_thu_khong_thay_lenh_cua_nhau(tmp_path, db_url):
    c, _ = site(tmp_path, db_url)
    start(c, "Lan")
    o = demo_order(c)
    c.cookies.clear()
    start(c, "Minh")
    assert c.get("/api/paper").json()["orders"] == []
    assert c.get("/api/paper/portfolio").json()["locked"] == 0
    assert c.delete(f"/api/paper/orders/{o['id']}").status_code == 404


def test_dang_ky_tu_phien_choi_thu_kich_hoat_bang_ma_tu_gui_va_nhan_du_lieu(tmp_path, db_url):
    """#98: đăng ký từ phiên chơi thử cũng qua bước mã mời tự gửi; dữ liệu chơi thử nhận lúc kích hoạt."""
    c, mailer = site(tmp_path, db_url)
    start(c, "Lan")
    o = demo_order(c)
    r = c.post("/api/auth/signup", json={"email": "lan@vidu.vn", "password": PW, "versions": VERSIONS, "confirm": True})
    assert r.status_code == 202
    assert c.get("/api/paper").status_code == 200                       # chưa xác minh: vẫn chơi thử tiếp
    r = c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    assert r.status_code == 200 and r.json()["activation_required"] is True
    assert c.get("/api/paper").status_code == 200                       # chưa nhập mã: vẫn chơi thử tiếp
    r = activate(c, mailer)
    assert r.json()["trial_claimed"] is True and r.json()["username"] == "lan@vidu.vn"
    body = c.get("/api/paper").json()
    assert [x["id"] for x in body["orders"]] == [o["id"]]
    assert c.get("/api/auth/session").json()["trial"] is None


def test_khong_co_phien_choi_thu_van_qua_buoc_ma_moi(tmp_path, db_url):
    """#98: đăng ký không nhập mã; xác minh email xong vẫn phải nhập mã mời mới có phiên đăng nhập."""
    c, mailer = site(tmp_path, db_url)
    r = c.post("/api/auth/signup", json={"email": "lan@vidu.vn", "password": PW, "versions": VERSIONS, "confirm": True})
    assert r.status_code == 202
    r = c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    assert r.json()["activation_required"] is True and r.json()["authenticated"] is False


def test_dang_nhap_tu_phien_choi_thu(tmp_path, db_url):
    c, mailer = site(tmp_path, db_url)
    new_user(c, mailer, "minh@vidu.vn")                                 # tài khoản thật, chưa có lệnh
    c.post("/api/auth/logout")
    start(c, "Minh")
    o = demo_order(c)
    r = c.post("/api/auth/login", json={"username": "minh@vidu.vn", "password": PW})
    assert r.status_code == 200 and r.json()["trial_claimed"] is True
    assert [x["id"] for x in c.get("/api/paper").json()["orders"]] == [o["id"]]

    c.post("/api/auth/logout")                                          # lần sau: tài khoản đã có lệnh
    start(c, "Minh")
    demo_order(c)
    r = c.post("/api/auth/login", json={"username": "minh@vidu.vn", "password": PW})
    assert r.json()["trial_claimed"] is False
    assert [x["id"] for x in c.get("/api/paper").json()["orders"]] == [o["id"]]   # giữ tài khoản thật


def test_so_do_tuan_dem_phien_choi_thu(tmp_path, db_url):
    from wyckoff.paper.metrics import weekly
    c, mailer = site(tmp_path, db_url)
    start(c, "Lan")
    demo_order(c)
    c.post("/api/auth/signup", json={"email": "lan@vidu.vn", "password": PW, "versions": VERSIONS, "confirm": True})
    c.post("/api/auth/verify", json={"token": token_from(mailer.sent[-1])})
    activate(c, mailer)
    c.cookies.clear()                                                   # phiên thứ hai không đăng ký
    start(c, "Minh")
    today = datetime.now(TZ).date()
    last = weekly(c.app.state.billing.db, today, weeks=1)["weeks"][-1]
    assert (last["trials"], last["trial_claimed"]) == (2, 1)


def test_bat_choi_thu_bang_file_env(monkeypatch):
    """`WYCKOFF_TRIAL` đặt trong .env có hiệu lực như biến đăng nhập (lỗi: chỉ đọc biến môi trường nên .env bị bỏ qua)."""
    from wyckoff.web.store import Settings
    monkeypatch.delenv("WYCKOFF_TRIAL", raising=False)
    monkeypatch.delenv("WYCKOFF_TRIAL_PER_IP", raising=False)
    monkeypatch.setattr("wyckoff.alerts.read_env_file", lambda path: {"WYCKOFF_TRIAL": "1", "WYCKOFF_TRIAL_PER_IP": "3"})
    s = Settings()
    assert s.trial_enabled is True and s.trial_per_ip == 3
    monkeypatch.setattr("wyckoff.alerts.read_env_file", lambda path: {})
    assert Settings().trial_enabled is False


# ------------------------------------------------------------------ Bước giá realtime cho phiên chơi thử

def realtime_site(tmp_path, db_url, *, trial_flag: bool):
    c, _ = site(tmp_path, db_url, realtime=True, realtime_trial=trial_flag,
                dnse_md_api_key="k", dnse_md_api_secret="s")
    c.app.state.realtime_autostart = False
    c.app.state.realtime_transport = lambda url, headers: (200, b"[]")
    assert start(c).status_code == 200
    return c


def test_buoc_gia_chua_mo_cho_choi_thu_khi_cong_tat(tmp_path, db_url):
    c = realtime_site(tmp_path, db_url, trial_flag=False)
    for path in ("/api/realtime", "/api/realtime/DEMO/depth", "/api/realtime/DEMO/trades"):
        r = c.get(path)
        assert r.status_code == 401 and r.json()["code"] == "trial_limited", path


def test_buoc_gia_mo_cho_choi_thu_khi_cong_bat_nhung_khong_co_nen(tmp_path, db_url):
    c = realtime_site(tmp_path, db_url, trial_flag=True)
    assert c.get("/api/realtime").json()["enabled"] is True
    assert c.get("/api/realtime/DEMO/depth").status_code == 200
    assert c.get("/api/realtime/DEMO/trades").status_code == 200
    r = c.get("/api/realtime/DEMO")                       # nến realtime vẫn chỉ dành cho admin
    assert r.status_code == 401 and r.json()["code"] == "trial_limited"
    assert c.post("/api/realtime/DEMO/depth").status_code == 401   # chỉ GET


def test_buoc_gia_choi_thu_gioi_han_tan_suat(tmp_path, db_url):
    c = realtime_site(tmp_path, db_url, trial_flag=True)
    codes = [c.get("/api/realtime/DEMO/depth").status_code for _ in range(62)]
    assert codes[0] == 200 and codes[-1] == 429


def test_dang_ky_google_tu_phien_choi_thu_sang_thang_kich_hoat_va_nhan_du_lieu(tmp_path, db_url):
    """#98: chơi thử rồi đăng ký bằng Google: sang thẳng /kich-hoat, đồng ý điều khoản lúc nhập mã, nhận lệnh đã đặt."""
    from tests.test_google_login import FakeGoogle, google, person
    c, mailer = site(tmp_path, db_url)
    fake = FakeGoogle()
    c.app.state.google = fake
    start(c, "Lan")
    o = demo_order(c)
    person(fake, "ma", "g-lan", "lan@vidu.vn")
    assert google(c, "ma").headers["location"] == "/kich-hoat"
    assert c.get("/api/paper").status_code == 200                       # chưa nhập mã: vẫn chơi thử tiếp
    r = activate(c, mailer, VERSIONS)
    assert r.json()["trial_claimed"] is True and r.json()["consent_pending"] is False
    assert [x["id"] for x in c.get("/api/paper").json()["orders"]] == [o["id"]]
