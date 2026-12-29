"""Kế hoạch ở Hồ sơ Wyckoff lưu theo tài khoản, kiểm lại sau phiên (wyckoff/reading_plans.py, docs/wyckoff-reading.md)."""
from __future__ import annotations

import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_alert_channels import _link, site  # noqa: F401 - fixture
from tests.test_auth import USER
from tests.test_forward_alerts import _env, _job
from wyckoff import reading_plans as rp
from wyckoff.notifications import NotificationStore

NOW = datetime(2026, 12, 22, 16, 25, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
ON = {"confirm": True, "stop": True, "change": True}


def view(close: float, day: str = "2026-12-22", *, stage: str = "Accumulation (đang hình thành)", phase: str = "C", old: list[tuple[str, float]] = ()) -> dict:
    bars = [{"t": t, "o": c, "h": c, "l": c, "c": c, "v": 1e6} for t, c in [*old, (day, close)]]
    return {"symbol": "HAG", "as_of": day, "bars": bars, "stage": {"title": stage}, "phase": {"phase": phase, "title": f"Pha {phase}"}, "events": [], "levels": []}


def save(store, v=None, **kw):
    args = {"entry": 13.8, "stop": 13.3, "risk_pct": 1.0, "confirm": 14.9, "notify": ON, "view": v or view(13.8), "engine": "e", "now": NOW, **kw}
    return store.save("HAG", **args)


def check(store, v, engine="e", days=1, **kw):
    return rp.check_plans(store, lambda s: v, engine, NOW + timedelta(days=days), **kw)


@pytest.fixture
def store(db):
    return rp.ReadingPlanStore(db, "lan")


def test_chi_bao_khi_chuyen_trang_thai(store):
    save(store)
    assert check(store, view(13.8)) == []                                  # chưa có phiên mới
    assert check(store, view(13.5, "2026-12-23")) == []
    down = view(13.2, "2026-12-24")
    assert check(store, down, dry_run=True) == ["HAG  Phiên 24/12/2026 đóng cửa 13,20, dưới mức cắt lỗ 13,30 trong kế hoạch của bạn."]
    assert store.list()[0].state["as_of"] == "2026-12-23"                  # chạy thử không ghi
    assert len(check(store, down)) == 1 and check(store, down) == []
    assert check(store, view(13.1, "2026-12-25")) == []                    # vẫn ở dưới: không báo lại
    assert check(store, view(13.4, "2026-12-28")) == []
    assert "14,90" in check(store, view(15.0, "2026-12-29"))[0]
    kinds = [n["kind"] for n in NotificationStore(store.db, "lan").list("risk")["items"]]
    assert kinds == ["wyplan_confirm", "wyplan_stop"]


def test_doi_pha_va_bo_quy_tac_moi(store):
    save(store)
    assert "nay là Accumulation đang hình thành, pha D" in check(store, view(13.8, "2026-12-23", phase="D"))[0]
    assert check(store, view(13.8, "2026-12-24", phase="B"), engine="e2") == []        # engine vừa đổi: chỉ lấy mốc mới
    assert len(check(store, view(13.8, "2026-12-25", phase="C"), engine="e2")) == 1
    v = store.list()[0].view()
    assert v["status"] == "open" and "Trạng thái hiện tại" in v["note"]                # khác engine với lúc lập: không so với lúc lập


def test_cong_tac_tat_thi_khong_bao(store):
    save(store, notify={"confirm": True, "stop": False, "change": False})
    assert check(store, view(13.0, "2026-12-23", phase="D")) == []
    assert store.list()[0].view()["status"] == "stop"


def test_gia_dieu_chinh_thi_muc_doi_theo(store):
    save(store)
    half = view(6.8, "2026-12-23", old=[("2026-12-22", 6.9)])              # chia tách 1:1, giá cũ trong cache còn một nửa
    assert check(store, half) == []
    p = store.list()[0].view()
    assert (p["entry"], p["stop"], p["confirm"], p["status"]) == (6.9, 6.65, 7.45, "open")
    assert len(check(store, view(6.6, "2026-12-24", old=[("2026-12-22", 6.9)]))) == 1


def test_luu_lai_la_moc_moi_va_gioi_han(store, monkeypatch):
    save(store)
    check(store, view(13.0, "2026-12-23"))
    stale = store.list()[0]
    assert len(store.unsent(NOW)) == 1
    save(store, view(13.0, "2026-12-23"), entry=13.5, stop=13.2, now=NOW + timedelta(hours=1))
    assert store.unsent(NOW) == [] and len(store.list()) == 1              # tin chờ của kế hoạch cũ bỏ đi
    assert check(store, view(12.9, "2026-12-24")) == []                    # lúc lưu đã ở dưới mức
    assert store.record(stale, stale.state, [], NOW) is False              # bản đọc trước khi sửa không ghi đè
    monkeypatch.setattr(rp, "PLAN_MAX", 1)
    with pytest.raises(rp.PlanLimit):
        store.save("FPT", entry=10, stop=9, risk_pct=1, confirm=None, notify=ON, view=view(10), engine="e", now=NOW)


def test_chi_doi_cong_tac_thi_khong_lo_tin(store):
    save(store)
    today = view(13.0, "2026-12-23")
    save(store, today, risk_pct=2.0, now=NOW + timedelta(hours=1))         # đã có nến hôm nay nhưng job chưa chạy
    assert store.list()[0].risk_pct == 2.0 and len(check(store, today)) == 1
    save(store, today, notify={**ON, "change": False}, now=NOW + timedelta(hours=2))
    assert len(store.unsent(NOW)) == 1                                     # tin chờ gửi còn nguyên
    save(store, today, confirm=12.9, now=NOW + timedelta(hours=3))
    p = store.list()[0]
    assert p.confirm == 12.9 and p.state["above"] is True and p.state["below"] is True


def test_moi_nguoi_chi_thay_ke_hoach_cua_minh(store):
    save(store)
    other = store.for_user("minh")
    assert other.list() == [] and other.get("HAG") is None and other.delete("HAG") is False
    check(store, view(13.0, "2026-12-23"))
    ids = [i for i, _ in store.unsent(NOW)]
    other.mark_sent(ids, NOW)
    assert len(store.unsent(NOW)) == 1 and store.unsent(NOW + timedelta(days=10)) == []
    assert store.delete("HAG") and store.list() == [] and store.unsent(NOW) == []


BODY = {"entry": 60, "stop": 50, "risk_pct": 1}


def test_api_luu_doc_xoa_theo_goi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    assert c.put("/api/analysis/DEMO/plan", json=BODY).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    first = c.get("/api/analysis/DEMO/plan").json()
    assert first["status"] == "open" and first["my_plan"] is None and first["close"] > 0 and "confirm" in first
    assert c.put("/api/analysis/DEMO/plan", json={**BODY, "capital_vnd": 5}).status_code == 422      # không nhận vốn
    assert c.put("/api/analysis/DEMO/plan", json={**BODY, "stop": 60}).status_code == 422
    saved = c.put("/api/analysis/DEMO/plan", json=BODY).json()
    assert saved["entry"] == 60 and saved["notify"] == ON
    assert c.get("/api/analysis/DEMO/plan").json()["my_plan"]["stop"] == 50
    assert c.get("/api/analysis/HAG/plan").json() == {"symbol": "HAG", "status": "locked"}          # hạng chưa mở, không tính lượt xem
    assert c.get("/api/analysis/VNINDEX/plan").json() == {"symbol": "VNINDEX", "status": "index"}
    assert c.get("/api/billing").json()["access"]["analysis_today"] == []
    r = c.put("/api/analysis/HAG/plan", json=BODY)
    assert r.status_code == 403 and r.json()["code"] == "plan_required"
    d = c.get("/api/wyckoff/overview").json()["plans"]
    assert d == {"locked": True, "count": 1, "rows": []}
    give_plan(c, "lan@vidu.vn")
    assert c.get("/api/wyckoff/overview").json()["plans"]["rows"][0]["symbol"] == "DEMO"
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/analysis/DEMO/plan").json()["my_plan"] is None and c.delete("/api/analysis/DEMO/plan").status_code == 404
    assert c.put("/api/analysis/DEMO/plan", json=BODY).status_code == 200
    assert c.delete("/api/analysis/DEMO/plan").status_code == 204


def test_api_chi_mo_ma_demo_thi_chan_ma_khac(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)                                     # analysis_demo_only mặc định bật
    assert c.get("/api/analysis/DEMO/plan").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/analysis/HAG/plan")
    assert r.status_code == 403 and r.json()["code"] == "demo_only"
    assert c.get("/api/analysis/DEMO/plan").json()["status"] == "open"


def _rewind(store):
    """Đưa lần kiểm gần nhất về trước phiên cuối của DEMO, khi giá còn trên mức cắt lỗ."""
    p = store.list()[0]
    with store.db.connect(write=True) as c:
        c.execute("UPDATE user_wyckoff_plans SET state = ? WHERE id = ?", (json.dumps({**p.state, "as_of": "2000-01-01", "below": False}), p.id))


def test_job_ghi_chuong_va_gui_mot_lan(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")
    assert c.put("/api/analysis/DEMO/plan", json={"entry": 98765.4, "stop": 9999, "risk_pct": 1.37}).status_code == 200
    store = rp.ReadingPlanStore(c.app.state.billing.db, USER).for_user("a@vidu.vn")
    _rewind(store)
    _link(c, bot, 111)
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    monkeypatch.setattr(rp, "SEND_DAYS", 100_000)                          # phiên cuối của DEMO không phải hôm nay
    job = _job(monkeypatch, bot)
    assert job.run_once(dry_run=True, no_update=True) == 0
    assert "KẾ HOẠCH CỦA BẠN" in capsys.readouterr().out and bot.box["sent"] == [] and store.unsent(NOW) == []

    bot.box["fail"].add("111")
    job.run_once(dry_run=False, no_update=True)
    assert len(store.unsent(NOW)) == 1                                     # gửi lỗi: giữ lại để gửi lần sau
    assert [n["kind"] for n in c.get("/api/notifications?nhom=risk").json()["items"]] == ["wyplan_stop"]
    bot.box["fail"].clear()
    job.run_once(dry_run=False, no_update=True)
    text = "".join(t for _, t in bot.box["sent"])
    assert "DEMO  Phiên" in text and "9.999,00" in text and "98.765" not in text and "1,37" not in text      # không giá vào, mức lỗ
    n = len(bot.box["sent"])
    job.run_once(dry_run=False, no_update=True)
    assert len(bot.box["sent"]) == n


def test_job_het_goi_thi_giu_nguyen(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")
    c.put("/api/analysis/DEMO/plan", json={"entry": 99999, "stop": 9999, "risk_pct": 1})
    store = rp.ReadingPlanStore(c.app.state.billing.db, USER).for_user("a@vidu.vn")
    _rewind(store)
    _link(c, bot, 111)
    _env(monkeypatch, tmp_path, db_url)
    _job(monkeypatch, bot).run_once(dry_run=False, no_update=True)
    assert store.list()[0].state["as_of"] == "2000-01-01" and store.unsent(NOW) == []
