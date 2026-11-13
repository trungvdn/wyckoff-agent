"""Cảnh báo theo từng người dùng (#44): liên kết Telegram bằng mã một lần, kênh email, gửi đúng người.
Telegram và email đều là bản giả, không gọi mạng."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import make, new_user
from tests.test_alerts import LOSS, Outbox, _row
from tests.test_auth import HASH, USER, agree, login
from wyckoff.alert_channels import LINK_TTL_S, LINKED_TEXT, ChannelStore, sync_telegram_links, user_channels
from wyckoff.alerts import AlertSendError, Channel, deliver, email_channel, run_alerts
from wyckoff.mailer import FakeMailer
from wyckoff.portfolio import PortfolioStore, portfolio_view

HOLDING = {"symbol": "DEMO", "quantity": 12345, "cost": 67.89, "bought_on": "2023-01-02"}


class FakeBot:
    """Bot Telegram giả: giữ tin đã gửi theo chat và các tin người dùng nhắn cho bot."""

    def __init__(self, box: dict | None = None, chat_id: str = "") -> None:
        self.box = box if box is not None else {"sent": [], "updates": [], "offsets": [], "fail": set()}
        self.chat_id = chat_id

    def to(self, chat_id: str) -> "FakeBot":
        return FakeBot(self.box, chat_id)

    def username(self) -> str:
        return "wyckoff_test_bot"

    def updates(self, offset: int | None = None) -> list[dict]:
        if offset is not None:
            self.box["offsets"].append(offset)
            self.box["updates"] = [u for u in self.box["updates"] if u["update_id"] >= offset]
            return []
        return list(self.box["updates"])

    def send(self, text: str) -> None:
        if self.chat_id in self.box["fail"]:
            raise AlertSendError("Telegram báo lỗi 403: Forbidden")
        self.box["sent"].append((self.chat_id, text))

    def start(self, code: str, chat_id: int, kind: str = "private", name: str = "Lan") -> None:
        """Người dùng mở link và bấm Start."""
        uid = len(self.box["updates"]) + 100
        self.box["updates"].append({"update_id": uid, "message": {"text": f"/start {code}",
                                                                  "chat": {"id": chat_id, "type": kind, "first_name": name}}})


class Clock:
    def __init__(self) -> None:
        self.t = 1_800_000_000.0

    def __call__(self) -> float:
        return self.t


# ------------------------------------------------------------------ lưu cài đặt và mã liên kết

def test_mac_dinh_va_doi_cong_tac(db):
    """Chưa cài gì: Telegram bật, email tắt, gần đạt theo mặc định của máy chủ cho tới khi người dùng tự chọn."""
    a = ChannelStore(db, "a", default_near=False)
    cfg = a.settings()
    assert (cfg.telegram_chat_id, cfg.telegram_enabled, cfg.email_enabled, cfg.near_enabled) == (None, True, False, False)
    assert a.update(email_enabled=True).near_enabled is False            # chưa chọn: vẫn theo máy chủ
    assert ChannelStore(db, "a", default_near=True).settings().near_enabled is True
    cfg = a.update(near_enabled=True, telegram_enabled=False)
    assert (cfg.telegram_enabled, cfg.email_enabled, cfg.near_enabled) == (False, True, True)
    assert a.settings().near_enabled is True                             # đã chọn: không theo máy chủ nữa
    assert a.for_user("b").settings().email_enabled is False             # người khác không bị ảnh hưởng


def test_ma_lien_ket_dung_mot_lan_co_han_va_chi_luu_ban_bam(db):
    clock = Clock()
    a = ChannelStore(db, "a", now=clock)
    code = a.issue_link_code()
    with db.connect() as c:
        stored = [r[0] for r in c.execute("SELECT code_hash FROM user_telegram_links").fetchall()]
    assert len(stored) == 1 and code not in stored[0]
    assert a.claim("ma-sai-ma-sai-ma-sai", "1") is None
    # Ai đọc tin của bot cũng hoàn tất được liên kết: mã quyết định tài khoản, không phải người gọi
    assert a.for_user("b").claim(code, "111", "Lan") == "a"
    assert a.claim(code, "222") is None                                  # đã dùng
    cfg = a.settings()
    assert (cfg.telegram_chat_id, cfg.telegram_name) == ("111", "Lan") and cfg.telegram_linked_at
    assert a.for_user("b").settings().telegram_chat_id is None

    old = a.issue_link_code()
    new = a.issue_link_code()
    assert a.claim(old, "333") is None and a.settings().telegram_chat_id == "111"   # xin mã mới thì mã cũ hết hiệu lực
    clock.t += LINK_TTL_S + 1
    assert a.claim(new, "333") is None                                   # hết hạn


def test_huy_lien_ket_xoa_chat_id(db):
    a = ChannelStore(db, "a")
    a.claim(a.issue_link_code(), "111", "Lan")
    a.update(near_enabled=False)
    pending = a.issue_link_code()
    assert a.unlink() is True and a.unlink() is False
    cfg = a.settings()
    assert (cfg.telegram_chat_id, cfg.telegram_name, cfg.telegram_linked_at) == (None, "", None)
    assert cfg.near_enabled is False                                     # công tắc khác giữ nguyên
    assert a.claim(pending, "111") is None                               # mã đang chờ cũng bị hủy


# ------------------------------------------------------------------ đọc tin của bot

def test_sync_chi_nhan_chat_rieng_va_xac_nhan_da_doc(db):
    bot, store = FakeBot(), ChannelStore(db, "admin")
    a, b = store.for_user("a"), store.for_user("b")
    bot.start(a.issue_link_code(), 111)
    bot.start(b.issue_link_code(), -500, kind="group")       # nhóm: không nhận, tin cảnh báo là thông tin riêng
    bot.start("khong-co-ma-nao-nhu-the-nay", 999)
    bot.box["updates"].append({"update_id": 500, "message": {"text": "xin chào", "chat": {"id": 111, "type": "private"}}})
    assert sync_telegram_links(bot, store) == ["a"]
    assert a.settings().telegram_chat_id == "111" and b.settings().telegram_chat_id is None
    assert bot.box["sent"] == [("111", LINKED_TEXT)]
    assert bot.box["offsets"] == [501] and bot.box["updates"] == []
    assert sync_telegram_links(bot, store) == []


def test_sync_van_lien_ket_khi_tin_xac_nhan_loi(db):
    bot, store = FakeBot(), ChannelStore(db, "a")
    bot.box["fail"].add("111")
    bot.start(store.issue_link_code(), 111)
    assert sync_telegram_links(bot, store) == ["a"] and store.settings().telegram_chat_id == "111"


# ------------------------------------------------------------------ chọn kênh và gửi

def test_user_channels(db):
    bot, mailer = FakeBot(), FakeMailer()
    env = bot.to("ENV")
    store = ChannelStore(db, "a")

    def names(**kw):
        base = dict(bot=bot, env_sender=None, mailer=mailer, email="a@vidu.vn")
        return [c.name for c in user_channels(store.settings(), **{**base, **kw})]

    assert names() == []                                                 # chưa liên kết, email chưa bật
    user_channels(store.settings(), bot=bot, env_sender=env, mailer=None, email=None)[0].send("x")
    assert bot.box["sent"] == [("ENV", "x")]                             # chủ hệ thống chưa liên kết: chat trong .env
    store.claim(store.issue_link_code(), "111")
    user_channels(store.settings(), bot=bot, env_sender=env, mailer=None, email=None)[0].send("y")
    assert bot.box["sent"][-1] == ("111", "y")                           # đã liên kết: chat của chính họ
    assert names(bot=None) == []                                         # mất token bot: không gửi nhầm đi đâu
    store.update(email_enabled=True)
    assert names() == ["telegram", "email"]
    assert names(mailer=None) == ["telegram"] and names(email=None) == ["telegram"]
    store.update(telegram_enabled=False)
    assert names(env_sender=env) == ["email"]


def test_deliver_mot_kenh_loi_khong_chan_kenh_khac():
    ok, bad = Outbox(), Outbox(fail=True)
    assert deliver("tin", [Channel("telegram", bad), Channel("email", ok)]) == ["email"] and ok.sent == ["tin"]
    with pytest.raises(AlertSendError):
        deliver("tin", [Channel("telegram", bad)])
    with pytest.raises(AlertSendError):
        deliver("tin", [])


def test_email_channel_bao_loi_smtp_khong_lo_dia_chi():
    class Broken:
        def send(self, to, subject, body):   # bản nuốt lỗi: không được dùng cho cảnh báo
            raise AssertionError("phải gọi send_strict")

        def send_strict(self, to, subject, body):
            raise OSError(f"không kết nối được smtp.vidu.vn cho {to}")

    with pytest.raises(AlertSendError) as err:
        email_channel(Broken(), "a@vidu.vn").send("tin")
    assert "a@vidu.vn" not in str(err.value) and "smtp.vidu.vn" not in str(err.value)
    mailer = FakeMailer()
    email_channel(mailer, "a@vidu.vn").send("tin")
    assert mailer.sent[0][0] == "a@vidu.vn" and mailer.sent[0][2] == "tin"


def test_run_alerts_luu_trang_thai_khi_it_nhat_mot_kenh_gui_duoc(db):
    store = PortfolioStore(db)
    view = portfolio_view([_row(90, rules=[LOSS])])
    ok, bad = Outbox(), Outbox(fail=True)
    with pytest.raises(AlertSendError):
        run_alerts(view, store, None, channels=[Channel("telegram", bad)])
    assert store.alert_states() == {}                                    # lỗi hết: lần sau báo lại
    r = run_alerts(view, store, None, channels=[Channel("telegram", bad), Channel("email", ok)])
    assert r.status == "sent" and len(ok.sent) == 1 and "AAA" in store.alert_states()
    assert run_alerts(view, store, None, channels=[Channel("email", ok)]).status == "quiet"


# ------------------------------------------------------------------ API

@pytest.fixture
def site(tmp_path, db_url, monkeypatch):
    """App có đăng nhập, bot giả; chat trong .env là "ADMIN". Trả (client, mailer, bot, box)."""
    import wyckoff.web.app as web

    bot = FakeBot()
    box = {"env": bot.to("ADMIN"), "bot": bot}
    monkeypatch.setattr(web, "telegram_bot_from_env", lambda: box["bot"])
    monkeypatch.setattr(web, "telegram_from_env", lambda: box["env"])
    c, mailer = make(tmp_path, db_url)
    return c, mailer, bot, box


def _link(c: TestClient, bot: FakeBot, chat_id: int) -> None:
    r = c.post("/api/alerts/telegram/link", json={"confirm": True})
    assert r.status_code == 200 and r.json()["expires_in"] == LINK_TTL_S
    url = r.json()["url"]
    assert url.startswith("https://t.me/wyckoff_test_bot?start=")
    bot.start(url.split("start=")[1], chat_id)
    assert c.post("/api/alerts/telegram/check").json()["telegram"]["linked"] is True


def test_api_gui_tay_chi_toi_kenh_cua_chinh_minh(site):
    """Lỗi trước #44: nút Gửi thông báo của mọi người đều gửi vào chat của admin."""
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    s = c.get("/api/alerts/settings").json()
    assert s["telegram"] == {"can_link": True, "linked": False, "name": "", "linked_at": None, "enabled": True, "via_env": False}
    assert c.get("/api/alerts/preview").json()["configured"] is False
    assert c.post("/api/alerts/send", json={"confirm": True}).status_code == 503
    assert bot.box["sent"] == []                                         # không rơi vào chat của admin

    _link(c, bot, 111)
    r = c.post("/api/alerts/send", json={"confirm": True})
    assert r.status_code == 200 and r.json()["channels"] == ["telegram"]
    chats = [chat for chat, text in bot.box["sent"] if "Tình trạng hiện tại" in text]
    assert chats == ["111"]
    assert all("12345" not in text and "67,89" not in text for _, text in bot.box["sent"])

    assert c.delete("/api/alerts/telegram").json()["telegram"]["linked"] is False
    assert c.post("/api/alerts/send", json={"confirm": True}).status_code == 503


def test_api_admin_chua_lien_ket_van_dung_chat_trong_env(site):
    c, _, bot, box = site
    assert login(c).status_code == 200
    agree(c)
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.get("/api/alerts/settings").json()["telegram"]["via_env"] is True
    assert c.post("/api/alerts/send", json={"confirm": True}).status_code == 200
    assert [chat for chat, _ in bot.box["sent"]] == ["ADMIN"]
    _link(c, bot, 777)                                                   # admin tự liên kết: chat mới thay chat trong .env
    assert c.get("/api/alerts/settings").json()["telegram"]["via_env"] is False
    c.post("/api/alerts/send", json={"confirm": True})
    assert bot.box["sent"][-1][0] == "777"
    box["bot"] = None                                                    # chưa có token: không tạo được link
    assert c.post("/api/alerts/telegram/link", json={"confirm": True}).status_code == 503
    assert c.post("/api/alerts/telegram/check").status_code == 503


def test_api_lien_ket_can_confirm_va_co_gioi_han(site):
    c, mailer, _, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    assert c.post("/api/alerts/telegram/link").status_code == 422
    assert c.post("/api/alerts/telegram/link", json={"confirm": False}).status_code == 422
    for _ in range(5):
        assert c.post("/api/alerts/telegram/link", json={"confirm": True}).status_code == 200
    r = c.post("/api/alerts/telegram/link", json={"confirm": True})
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_api_hai_nguoi_dung_khong_nhan_tin_va_cai_dat_cua_nhau(site):
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    a_cookie = dict(c.cookies)
    c.post("/api/portfolio", json=HOLDING)
    _link(c, bot, 111)
    c.put("/api/alerts/settings", json={"near_enabled": False})

    c.cookies.clear()
    new_user(c, mailer, "b@vidu.vn", plan="month")
    s = c.get("/api/alerts/settings").json()
    assert s["telegram"]["linked"] is False and s["near_enabled"] is True and s["email"]["address"] == "b@vidu.vn"
    c.post("/api/portfolio", json={**HOLDING, "quantity": 5})
    _link(c, bot, 222)
    bot.box["sent"].clear()
    assert c.post("/api/alerts/send", json={"confirm": True}).status_code == 200
    assert [chat for chat, _ in bot.box["sent"]] == ["222"]
    assert c.delete("/api/alerts/telegram").status_code == 200           # B hủy liên kết của B

    c.cookies.clear()
    c.cookies.update(a_cookie)
    s = c.get("/api/alerts/settings").json()
    assert s["telegram"]["linked"] is True and s["near_enabled"] is False


def test_api_email_can_dia_chi_da_xac_minh_va_khong_co_so_luong_gia_von(site):
    c, mailer, bot, box = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    c.post("/api/portfolio", json=HOLDING)
    s = c.get("/api/alerts/settings").json()
    assert s["email"] == {"address": "a@vidu.vn", "available": True, "enabled": False, "smtp": True}
    assert c.put("/api/alerts/settings", json={"email_enabled": True}).json()["email"]["enabled"] is True
    before = len(mailer.sent)
    r = c.post("/api/alerts/send", json={"confirm": True})
    assert r.status_code == 200 and r.json()["channels"] == ["email"] and bot.box["sent"] == []
    to, subject, body = mailer.sent[-1]
    assert len(mailer.sent) == before + 1 and to == "a@vidu.vn" and "cảnh báo" in subject
    assert "DEMO" in body or "Tình trạng hiện tại" in body
    assert "12345" not in body and "67,89" not in body and "67.89" not in body

    c.cookies.clear()
    assert login(c).status_code == 200                                   # admin trong .env không có email
    agree(c)
    assert c.get("/api/alerts/settings").json()["email"]["available"] is False
    assert c.put("/api/alerts/settings", json={"email_enabled": True}).status_code == 422


def test_api_chua_cau_hinh_smtp_thi_khong_bat_duoc_email(tmp_path, db_url, monkeypatch):
    """LogMailer in email ra log, nên không dùng cho cảnh báo."""
    import wyckoff.web.app as web
    from wyckoff.mailer import LogMailer
    from tests.test_auth import settings

    monkeypatch.setattr(web, "telegram_bot_from_env", lambda: None)
    monkeypatch.setattr(web, "telegram_from_env", lambda: None)
    c = TestClient(web.create_app(settings(tmp_path, db_url, auth_user=USER, auth_password_hash=HASH), mailer_override=LogMailer()))
    login(c)
    agree(c)
    assert c.get("/api/alerts/settings").json()["email"]["smtp"] is False
    assert c.put("/api/alerts/settings", json={"email_enabled": True}).status_code == 422


# ------------------------------------------------------------------ job sau phiên

def _job_script():
    spec = importlib.util.spec_from_file_location("send_alerts", Path(__file__).resolve().parents[1] / "scripts" / "send_alerts.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_job_gui_cho_tung_tai_khoan_theo_kenh_cua_ho(site, tmp_path, db_url, monkeypatch, capsys):
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    c.post("/api/portfolio", json=HOLDING)
    _link(c, bot, 111)
    c.cookies.clear()
    new_user(c, mailer, "b@vidu.vn", plan="month")                                     # có danh mục nhưng chưa có kênh nhận
    c.post("/api/portfolio", json=HOLDING)
    c.cookies.clear()
    login(c)
    agree(c)
    c.post("/api/portfolio", json=HOLDING)                               # admin: chat trong .env
    bot.box["sent"].clear()

    for key, value in {"WYCKOFF_DATABASE_URL": db_url, "WYCKOFF_AUTH_USER": USER, "WYCKOFF_AUTH_PASSWORD_HASH": HASH,
                       "WYCKOFF_NO_MARKET": "1", "WYCKOFF_CACHE_DIR": str(tmp_path), "WYCKOFF_OUT_DIR": str(tmp_path),
                       "WYCKOFF_SMTP_HOST": ""}.items():
        monkeypatch.setenv(key, value)
    job = _job_script()
    monkeypatch.setattr(job, "telegram_bot_from_env", lambda: bot)
    monkeypatch.setattr(job, "telegram_from_env", lambda: bot.to("ADMIN"))

    assert job.run_once(dry_run=True, no_update=True) == 0
    out = capsys.readouterr().out
    assert bot.box["sent"] == [] and "b@vidu.vn (chưa có kênh nhận)" in out and "a@vidu.vn (telegram)" in out

    assert job.run_once(dry_run=False, no_update=True) == 0
    assert sorted(chat for chat, _ in bot.box["sent"]) == ["111", "ADMIN"]
    assert all("Bắt đầu theo dõi 1 mã" in text and "12345" not in text for _, text in bot.box["sent"])
    assert "b@vidu.vn" not in capsys.readouterr().out                    # không có kênh: bỏ qua

    assert job.run_once(dry_run=False, no_update=True) == 0              # không có phiên mới: không báo lặp
    assert len(bot.box["sent"]) == 2

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(job, "telegram_from_env", lambda: None)
        mp.setattr(job, "telegram_bot_from_env", lambda: None)
        assert job.run_once(dry_run=False, no_update=True) == 2          # không còn ai có kênh nhận

def test_job_van_bao_khi_het_goi(site, tmp_path, db_url, monkeypatch, capsys):
    """#43: bản miễn phí có danh mục (1 mã) nên hết gói vẫn nhận cảnh báo; danh mục và liên kết Telegram vẫn giữ.
    Job chỉ bỏ qua tài khoản khi hạng không có `portfolio` (kiểm ở test_job_bo_qua_hang_khong_co_danh_muc)."""
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="day")
    c.post("/api/portfolio", json=HOLDING)
    _link(c, bot, 111)
    bot.box["sent"].clear()
    with c.app.state.billing._connect(write=True) as conn:   # như đã hết hạn: không còn kỳ hạn nào
        conn.execute("DELETE FROM periods")

    for key, value in {"WYCKOFF_DATABASE_URL": db_url, "WYCKOFF_AUTH_USER": USER, "WYCKOFF_AUTH_PASSWORD_HASH": HASH,
                       "WYCKOFF_NO_MARKET": "1", "WYCKOFF_CACHE_DIR": str(tmp_path), "WYCKOFF_OUT_DIR": str(tmp_path),
                       "WYCKOFF_SMTP_HOST": ""}.items():
        monkeypatch.setenv(key, value)
    job = _job_script()
    monkeypatch.setattr(job, "telegram_bot_from_env", lambda: bot)
    monkeypatch.setattr(job, "telegram_from_env", lambda: None)
    job.run_once(dry_run=True, no_update=True)
    out = capsys.readouterr().out
    assert "== a@vidu.vn (telegram) ==" in out and "bỏ qua" not in out
    assert job.run_once(dry_run=False, no_update=True) == 0
    assert bot.box["sent"]
    assert PortfolioStore(c.app.state.billing.db, USER).for_user("a@vidu.vn").list()


def test_job_bo_qua_hang_khong_co_danh_muc(site, tmp_path, db_url, monkeypatch, capsys):
    """#36: hạng không có `portfolio` (ở đây sửa bản miễn phí) thì job không gửi, không đổi trạng thái đã báo."""
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="day")
    c.post("/api/portfolio", json=HOLDING)
    _link(c, bot, 111)
    bot.box["sent"].clear()
    with c.app.state.billing._connect(write=True) as conn:
        conn.execute("DELETE FROM periods")
    plans = tmp_path / "plans.yaml"
    text = (Path(__file__).resolve().parents[1] / "config" / "plans.yaml").read_text(encoding="utf-8")
    assert text.count("features: [portfolio]") == 1
    plans.write_text(text.replace("features: [portfolio]", "features: []"), encoding="utf-8")

    for key, value in {"WYCKOFF_DATABASE_URL": db_url, "WYCKOFF_AUTH_USER": USER, "WYCKOFF_AUTH_PASSWORD_HASH": HASH,
                       "WYCKOFF_NO_MARKET": "1", "WYCKOFF_CACHE_DIR": str(tmp_path), "WYCKOFF_OUT_DIR": str(tmp_path),
                       "WYCKOFF_SMTP_HOST": "", "WYCKOFF_PLANS": str(plans)}.items():
        monkeypatch.setenv(key, value)
    job = _job_script()
    monkeypatch.setattr(job, "telegram_bot_from_env", lambda: bot)
    monkeypatch.setattr(job, "telegram_from_env", lambda: None)
    job.run_once(dry_run=True, no_update=True)
    assert "a@vidu.vn: bỏ qua, không có gói mở cảnh báo danh mục" in capsys.readouterr().out
    assert job.run_once(dry_run=False, no_update=True) == 2              # không còn ai nhận
    assert bot.box["sent"] == []
