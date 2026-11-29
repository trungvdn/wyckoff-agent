"""Cảnh báo cho vị thế giả định (#64): vị thế ở trang Giả lập mua bán đạt quy tắc lần đầu thì tin sau phiên có thêm mục
"GIẢ LẬP MUA BÁN", báo một lần, không số lượng hay giá mua; công tắc theo người dùng, mặc định bật."""
from __future__ import annotations

from pathlib import Path

import pytest

from tests.test_accounts import new_user
from tests.test_alert_channels import _job_script, _link, site  # noqa: F401  (fixture dùng lại)
from tests.test_auth import HASH, USER
from tests.test_forward_test import LOSS5, PROFIT10
from wyckoff.alert_channels import ChannelStore
from wyckoff.alerts import Sections, format_message, forward_lines, run_alerts
from wyckoff.forward_test import MIGRATIONS, ForwardTestStore, Signal
from wyckoff.portfolio import PortfolioStore

FT_BODY = {"symbol": "demo", "quantity": 4321, "buy_price": 60.12, "buy_date": "2023-03-01",
           "rules": [{"kind": "loss_pct", "value": 0.1}, {"kind": "profit_pct", "value": 0.1}]}   # giá nhích là đạt


def test_dong_tin_chi_co_ma_quy_tac_va_ngay():
    lines = forward_lines([("FPT", Signal("2026-11-18", "Lỗ quá 5%", "loss")),
                           ("HPG", Signal("2026-11-17", "Lãi trên 10%", "profit"))])
    assert lines == ["🔴 FPT  đạt quy tắc chốt lỗ: Lỗ quá 5% · đóng cửa 18/11/2026",
                     "🟢 HPG  đạt quy tắc chốt lãi: Lãi trên 10% · đóng cửa 17/11/2026"]
    text = format_message("2026-11-18", Sections([], [], [], [], lines), [], None)
    assert "🧪 GIẢ LẬP MUA BÁN" in text and "FPT" in text


def test_run_alerts_chi_co_vi_the_gia_dinh_van_gui(db):
    sent: list[str] = []
    holdings = PortfolioStore(db, "a")
    assert run_alerts({"rows": []}, holdings, sent.append).status == "no_holdings"
    r = run_alerts({"rows": []}, holdings, sent.append, forward=forward_lines([("FPT", Signal("2026-11-18", "Lỗ quá 5%", "loss"))]),
                   forward_as_of="2026-11-18")
    assert r.status == "sent" and len(sent) == 1
    assert "18/11/2026" in sent[0] and "GIẢ LẬP MUA BÁN" in sent[0]


def test_store_tin_hieu_chua_bao_va_danh_dau(db):
    s = ForwardTestStore(db, "a")
    p1 = s.add("ABC", 100, 10.0, "2026-01-05", "2026-01-06", [LOSS5])
    p2 = s.add("XYZ", 100, 10.0, "2026-01-05", "2026-01-06", [PROFIT10])
    p3 = s.add("DEF", 100, 10.0, "2026-01-05", "2026-01-06", [PROFIT10])
    assert s.unalerted_signals() == []
    s.save_scan(p1.id, "2026-01-09", Signal("2026-01-08", "Lỗ quá 5%", "loss"))
    s.save_scan(p2.id, "2026-01-09", Signal("2026-01-07", "Lãi trên 10%", "profit"))
    s.save_scan(p3.id, "2026-01-09", None)
    assert [(sym, sig.date) for _, sym, sig in s.unalerted_signals()] == [("XYZ", "2026-01-07"), ("ABC", "2026-01-08")]
    assert s.for_user("b").unalerted_signals() == []
    s.for_user("b").mark_alerted([p1.id, p2.id])                        # người khác không đánh dấu được
    assert len(s.unalerted_signals()) == 2
    s.mark_alerted([p2.id])
    assert [sym for _, sym, _ in s.unalerted_signals()] == ["ABC"]
    from wyckoff.forward_test import Sale
    s.sell_manually(p1.id, Sale("2026-01-09", "2026-01-09", 9.0, "Bán thủ công", "loss", True))
    assert s.unalerted_signals() == []                                  # đã bán: không báo


def test_migration_coi_tin_hieu_cu_la_da_bao(db):
    db.migrate("forward_test", MIGRATIONS[:4])
    db._migrated.discard("forward_test")
    with db.connect(write=True) as c:
        c.execute("INSERT INTO ft_positions (id, user_key, symbol, quantity, buy_price, buy_date, created, rule_signal_date, "
                  "rule_signal_rule, rule_signal_side) VALUES (1, 'a', 'ABC', 100, 10, '2026-01-05', '2026-01-05', '2026-01-07', "
                  "'Lỗ quá 5%', 'loss'), (2, 'a', 'XYZ', 100, 10, '2026-01-05', '2026-01-05', NULL, NULL, NULL)")
    s = ForwardTestStore(db, "a")
    assert s.unalerted_signals() == []
    s.save_scan(2, "2026-01-09", Signal("2026-01-08", "Lỗ quá 5%", "loss"))
    assert [sym for _, sym, _ in s.unalerted_signals()] == ["XYZ"]


def test_cong_tac_mac_dinh_bat(db):
    a = ChannelStore(db, "a")
    assert a.settings().forward_enabled is True
    assert a.update(email_enabled=True).forward_enabled is True
    assert a.update(forward_enabled=False).forward_enabled is False
    assert a.settings().forward_enabled is False and a.for_user("b").settings().forward_enabled is True


def test_api_cai_dat_cong_tac(site):  # noqa: F811
    c, mailer, _, _ = site
    new_user(c, mailer, "a@vidu.vn")
    assert c.get("/api/alerts/settings").json()["forward_enabled"] is True
    assert c.put("/api/alerts/settings", json={"forward_enabled": False}).json()["forward_enabled"] is False
    assert c.get("/api/alerts/settings").json()["forward_enabled"] is False


def _env(monkeypatch, tmp_path, db_url, **extra):
    for key, value in {"WYCKOFF_DATABASE_URL": db_url, "WYCKOFF_AUTH_USER": USER, "WYCKOFF_AUTH_PASSWORD_HASH": HASH,
                       "WYCKOFF_NO_MARKET": "1", "WYCKOFF_CACHE_DIR": str(tmp_path), "WYCKOFF_OUT_DIR": str(tmp_path),
                       "WYCKOFF_SMTP_HOST": "", **extra}.items():
        monkeypatch.setenv(key, value)


def _job(monkeypatch, bot):
    job = _job_script()
    monkeypatch.setattr(job, "telegram_bot_from_env", lambda: bot)
    monkeypatch.setattr(job, "telegram_from_env", lambda: None)
    return job


def test_job_bao_mot_lan_khong_so_luong_gia_mua(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")                                   # bản miễn phí, không có mã ở Nắm giữ
    assert c.post("/api/forward-test", json=FT_BODY).status_code == 201
    _link(c, bot, 111)
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)

    assert job.run_once(dry_run=True, no_update=True) == 0
    assert "GIẢ LẬP MUA BÁN" in capsys.readouterr().out and bot.box["sent"] == []
    ft = ForwardTestStore(c.app.state.billing.db, USER).for_user("a@vidu.vn")
    assert len(ft.unalerted_signals()) == 1                             # chạy thử không đánh dấu

    assert job.run_once(dry_run=False, no_update=True) == 0
    assert [chat for chat, _ in bot.box["sent"]] == ["111"]
    text = bot.box["sent"][0][1]
    assert "GIẢ LẬP MUA BÁN" in text and "DEMO  đạt quy tắc" in text
    assert "4321" not in text and "4.321" not in text and "60,12" not in text and "60.12" not in text
    assert ft.unalerted_signals() == []

    assert job.run_once(dry_run=False, no_update=True) == 0             # đã báo: không gửi lại
    assert len(bot.box["sent"]) == 1


def test_job_gui_loi_thi_khong_danh_dau(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")
    c.post("/api/forward-test", json=FT_BODY)
    _link(c, bot, 111)
    bot.box["fail"].add("111")
    _env(monkeypatch, tmp_path, db_url)
    _job(monkeypatch, bot).run_once(dry_run=False, no_update=True)
    assert len(ForwardTestStore(c.app.state.billing.db, USER).for_user("a@vidu.vn").unalerted_signals()) == 1


def test_job_tat_cong_tac_thi_khong_bao(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")   # có Danh mục: job vẫn chạy cho tài khoản này, chỉ tắt phần giả lập
    c.post("/api/forward-test", json=FT_BODY)
    _link(c, bot, 111)
    c.put("/api/alerts/settings", json={"forward_enabled": False})
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    assert _job(monkeypatch, bot).run_once(dry_run=False, no_update=True) == 0
    assert all("GIẢ LẬP MUA BÁN" not in text for _, text in bot.box["sent"])


def test_job_hang_khong_co_danh_muc_van_nhan_phan_gia_dinh(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    """Hạng không có `portfolio`: không báo phần Nắm giữ nhưng vẫn báo vị thế giả định (Giả lập mua bán mở cho mọi gói)."""
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")
    c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 50, "bought_on": "2023-01-02"})
    c.post("/api/forward-test", json=FT_BODY)
    _link(c, bot, 111)
    bot.box["sent"].clear()
    plans = tmp_path / "plans.yaml"
    text = (Path(__file__).resolve().parents[1] / "config" / "plans.yaml").read_text(encoding="utf-8")
    plans.write_text(text.replace("features: [portfolio]", "features: []"), encoding="utf-8")
    _env(monkeypatch, tmp_path, db_url, WYCKOFF_PLANS=str(plans))
    assert _job(monkeypatch, bot).run_once(dry_run=False, no_update=True) == 0
    [(chat, msg)] = bot.box["sent"]
    assert chat == "111" and "GIẢ LẬP MUA BÁN" in msg and "Bắt đầu theo dõi" not in msg

