"""Luận điểm của bạn ở trang Phân tích cơ bản (wyckoff/theses.py, docs/financials.md#luận-điểm-của-bạn)."""
from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import make, new_user
from tests.test_alert_channels import site  # noqa: F401 - fixture
from tests.test_auth import USER
from tests.test_forward_alerts import _env, _job
from wyckoff import theses as th
from wyckoff.financials import demo_report, financial_view
from wyckoff.notifications import NotificationStore

NOW = datetime(2026, 12, 23, 16, 25, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
CONDS = [{"metric": "gross_margin", "op": "gte", "value": 17.0}, {"metric": "liabilities_to_equity", "op": "lte", "value": 0.8}]


def view(gm: float | None, period: str = "2026-Q3", debt: float | None = 0.5) -> dict:
    return {"periods": [{"period": period, "label": f"{period[5:]}/{period[:4]}"}], "income": {"series": [{"gross_margin": gm}]},
            "overview": {"liabilities_to_equity": debt}, "cashflow": {"cfo_to_profit": 0.9}}


@pytest.fixture
def store(db):
    return th.ThesisStore(db, "lan")


def check(store, v, days=1, **kw):
    return th.check_theses(store, lambda s: v, NOW + timedelta(days=days), **kw)


def notices(store):
    return NotificationStore(store.db, store.user).list("risk")["items"]


def test_chi_bao_khi_dieu_kien_doi(store):
    store.save("HAG", "ghi chú riêng", CONDS, view(17.4), NOW)
    assert check(store, view(17.4)) == 0 and check(store, view(18.0, "2026-Q4")) == 0
    low = view(16.0, "2027-Q1")
    assert check(store, low, 2, dry_run=True) == 1 and notices(store) == []
    assert check(store, low, 2) == 1 and check(store, low, 3) == 0
    n = notices(store)[0]
    assert n["kind"] == "thesis_broken" and "Biên gộp quý gần nhất 16,00%, không còn đạt mốc ≥ 17%" in n["body"]
    assert "ghi chú riêng" not in str(n)
    assert check(store, view(17.0, "2027-Q2"), 4) == 1 and notices(store)[0]["kind"] == "thesis_met"


def test_thieu_so_giu_ket_qua_cu(store):
    store.save("HAG", "", CONDS, view(17.4), NOW)
    assert check(store, view(None, "2026-Q4")) == 0
    assert check(store, view(15.0, "2027-Q1"), 2) == 1                  # vẫn so với lần có số
    assert check(store, {"available": False}, 3) == 0


def test_moi_nguoi_mot_kho_va_gioi_han(store, monkeypatch):
    store.save("HAG", "a", CONDS, view(17.4), NOW)
    other = store.for_user("minh")
    assert other.get("HAG") is None and other.delete("HAG") is False
    monkeypatch.setattr(th, "THESIS_MAX", 1)
    with pytest.raises(th.ThesisLimit):
        store.save("FPT", "b", [], view(17.4), NOW)
    assert store.save("HAG", "sửa", [], view(17.4), NOW).note == "sửa" and store.users() == ["lan"]


def test_luan_diem_vua_sua_thi_bo_qua_luot_kiem_cu(store):
    t = store.save("HAG", "a", CONDS, view(17.4), NOW)
    store.save("HAG", "b", CONDS, view(17.4), NOW + timedelta(minutes=1))
    assert store.record(t, {**t.state, "period": "2026-Q4"}, None, NOW) is False


def test_nam_giua_moc_va_chi_so_co_du():
    v = financial_view(demo_report())
    m = {x["key"]: x["value"] for x in th.metrics_view(v)["metrics"]}
    assert None not in m.values() and m["gross_margin"] == 17.4
    assert th.holds({"metric": "gross_margin", "op": "gte", "value": 17.4}, m) and th.holds({"metric": "gross_margin", "op": "lte", "value": 17.4}, m)


BODY = {"note": "Bán hàng vẫn tăng", "conditions": CONDS}


def test_api(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    url = "/api/stocks/DEMO/thesis"
    assert c.get(url).status_code == 401 and c.put(url, json=BODY).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    d = c.get(url).json()
    assert d["thesis"] is None and len(d["metrics"]) == 6 and d["label"] == "Q3/2026"
    for bad in ({**BODY, "user": "x"}, {"note": " ", "conditions": []}, {"note": "a" * 2001}, {"conditions": CONDS * 4},
                {"conditions": [{"metric": "price", "op": "gte", "value": 1}]}, {"conditions": [{**CONDS[0], "value": "NaN"}]}):
        assert c.put(url, json=bad).status_code == 422
    assert c.put(url, json=BODY).json()["note"] == "Bán hàng vẫn tăng" and c.get(url).json()["thesis"]["conditions"] == CONDS
    assert c.put("/api/stocks/ZZZ/thesis", json=BODY).status_code == 404
    assert c.put("/api/stocks/VNINDEX/thesis", json=BODY).status_code == 404
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get(url).json()["thesis"] is None and c.delete(url).status_code == 404
    assert c.put(url, json={"note": "của Minh"}).status_code == 200 and c.delete(url).status_code == 204


def test_job_ghi_chuong_khong_can_kenh_nhan(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")
    store = th.ThesisStore(c.app.state.billing.db, USER).for_user("a@vidu.vn")
    store.save("DEMO", "bí mật", CONDS, view(16.0), NOW)                # lần trước chưa đạt, báo cáo DEMO 17,40% nên đạt
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)
    job.run_once(dry_run=True, no_update=True)
    assert notices(store) == []
    job.run_once(dry_run=False, no_update=True)
    assert [n["kind"] for n in notices(store)] == ["thesis_met"] and "bí mật" not in capsys.readouterr().out
    job.run_once(dry_run=False, no_update=True)
    assert len(notices(store)) == 1
