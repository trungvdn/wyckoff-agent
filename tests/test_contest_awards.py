"""Trao thưởng giải đấu phía admin (#86 bước 7a): chỉ admin, bảng phiên cuối, xem lệnh có ghi nhật ký, loại thì người
kế tiếp được chọn, trao thưởng cộng gói một lần, lỗi giữa chừng giữ phần đã cộng, email người thắng."""
from __future__ import annotations

from dataclasses import replace
from datetime import date

import pytest
from fastapi.testclient import TestClient

from tests.test_accounts import new_user
from tests.test_auth import agree, login
from tests.test_contest_api import T, at, client, join
from wyckoff.contests import account_issue_from

END = date(2026, 12, 31)
C = {"confirm": True}


def finished(tmp_path, db_url):
    """Hai người chơi lan, minh; xếp hạng phiên cuối, kết thúc giải. Trả (client admin, client lan, mailer)."""
    lan, mailer = client(tmp_path, db_url)
    assert join(lan, "Lua_mua").status_code == 200
    minh = TestClient(lan.app)
    new_user(minh, mailer, "minh@vidu.vn")
    assert join(minh, "Minh_A").status_code == 200
    store = lan.app.state.contests
    store.cfg = replace(store.cfg, min_active_sessions=0)
    T["now"] = at(END, 16, 45)
    store.rank("2026-12", END, lambda s: [], T["now"], synced_through=END)
    T["now"] = at(END, 17)
    store.close("2026-12", T["now"], account_issue_from(lan.app.state.auth))
    admin = TestClient(lan.app)
    assert login(admin).status_code == 200
    agree(admin)
    return admin, lan, mailer


def prizes(review):
    return {r["login"]: r["prize"] and r["prize"]["label"] for r in review["rows"]}


def test_chi_admin_va_bang_phien_cuoi(tmp_path, db_url):
    admin, lan, _ = finished(tmp_path, db_url)
    assert lan.get("/api/admin/contests").status_code == 403
    assert lan.post("/api/admin/contests/2026-12/prizes", json=C).status_code == 403
    items = admin.get("/api/admin/contests").json()["contests"]
    assert [(x["code"], x["status"], x["winners"], x["granted"]) for x in items] == [("2026-12", "review", 2, 0)]
    rv = admin.get("/api/admin/contests/2026-12").json()
    assert rv["can_award"] and rv["final_ranked"]
    assert prizes(rv) == {"lan@vidu.vn": "Hạng 1", "minh@vidu.vn": "Hạng 2"}
    assert rv["rows"][0]["prize"]["plan_id"] == "year" and rv["rows"][0]["nickname"] == "Lua_mua"
    assert admin.get("/api/admin/contests/2099-01").status_code == 404


def test_xem_lenh_ghi_nhat_ky_va_loai_thi_chon_lai(tmp_path, db_url):
    admin, _, _ = finished(tmp_path, db_url)
    r = admin.get("/api/admin/contests/2026-12/orders", params={"login": "lan@vidu.vn"})
    assert r.status_code == 200 and r.json()["orders"] == []
    assert admin.get("/api/admin/contests/2026-12/orders", params={"login": "ai@vidu.vn"}).status_code == 404
    log = admin.get("/api/admin").json()["log"]
    assert (log[0]["action"], log[0]["target"]) == ("contest_orders", "lan@vidu.vn")

    assert admin.post("/api/admin/contests/2026-12/disqualify", json={"login": "lan@vidu.vn"}).status_code == 422
    r = admin.post("/api/admin/contests/2026-12/disqualify", json={**C, "login": "lan@vidu.vn", "reason": "Lách luật"})
    assert r.status_code == 200
    assert r.json()["removed"] == ["lan@vidu.vn"]
    rv = r.json()["review"]
    assert prizes(rv) == {"lan@vidu.vn": None, "minh@vidu.vn": "Hạng 1"}          # người kế tiếp nhận giải 1
    assert next(x for x in rv["rows"] if x["login"] == "lan@vidu.vn")["issue"] == "Bị loại: Lách luật"
    r = admin.post("/api/admin/contests/2026-12/disqualify", json={**C, "login": "lan@vidu.vn", "reason": ""})
    assert prizes(r.json()["review"])["lan@vidu.vn"] == "Hạng 1"                  # bỏ loại
    actions = [e["action"] for e in admin.get("/api/admin").json()["log"][:2]]
    assert actions == ["contest_reinstate", "contest_disqualify"]


def test_trao_thuong_cong_goi_mot_lan_va_email(tmp_path, db_url):
    admin, lan, mailer = finished(tmp_path, db_url)
    sent = len(mailer.sent)
    assert admin.post("/api/admin/contests/2026-12/prizes", json={}).status_code == 422
    r = admin.post("/api/admin/contests/2026-12/prizes", json=C)
    assert r.status_code == 200
    body = r.json()
    assert [(g["login"], g["prize"], g["days"]) for g in body["granted"]] == [("lan@vidu.vn", "Hạng 1", 365),
                                                                            ("minh@vidu.vn", "Hạng 2", 90)]
    assert body["emailed"] == 2 and body["review"]["status"] == "awarded" and not body["review"]["can_award"]
    billing = lan.app.state.billing
    assert [p.source for p in billing.periods("lan@vidu.vn")][-1] == "contest"
    mails = mailer.sent[sent:]
    assert {m[0] for m in mails} == {"lan@vidu.vn", "minh@vidu.vn"}
    lan_mail = next(m for m in mails if m[0] == "lan@vidu.vn")
    assert "Hạng 1 Giải tháng 12/2026" in lan_mail[2] and "Gói năm, 365 ngày" in lan_mail[2]
    assert "khuyến nghị" in lan_mail[2] and "VND" not in lan_mail[2] and "đồng" not in lan_mail[2]
    assert admin.post("/api/admin/contests/2026-12/prizes", json=C).status_code == 409           # không cộng lại
    assert sum(p.source == "contest" for p in billing.periods("lan@vidu.vn")) == 1
    r = admin.post("/api/admin/contests/2026-12/disqualify", json={**C, "login": "lan@vidu.vn", "reason": "x"})
    assert r.status_code == 409
    log = [e["action"] for e in admin.get("/api/admin").json()["log"]]
    assert log.count("contest_award") == 2
    assert lan.get("/api/contests").json()["contests"][0]["status"] == "awarded"


def test_loi_giua_chung_giu_phan_da_cong_va_tai_khoan_khoa_chan_trao(tmp_path, db_url, monkeypatch):
    admin, lan, _ = finished(tmp_path, db_url)
    app = lan.app
    auth = app.state.auth
    auth.set_locked("minh@vidu.vn", True)
    rv = admin.get("/api/admin/contests/2026-12").json()
    assert not rv["can_award"] and "minh@vidu.vn: Tài khoản bị khóa" in rv["award_blocker"]
    assert admin.post("/api/admin/contests/2026-12/prizes", json=C).status_code == 409
    auth.set_locked("minh@vidu.vn", False)

    billing = app.state.billing
    real = billing.grant

    def flaky(user, plan, days=None, source="manual"):
        if user == "minh@vidu.vn":
            raise RuntimeError("database bận")
        return real(user, plan, days, source)

    monkeypatch.setattr(billing, "grant", flaky)
    with pytest.raises(RuntimeError):
        admin.post("/api/admin/contests/2026-12/prizes", json=C)
    rv = admin.get("/api/admin/contests/2026-12").json()
    granted = {r["login"]: bool(r["prize"]["granted_at"]) for r in rv["rows"]}
    assert granted == {"lan@vidu.vn": True, "minh@vidu.vn": False} and rv["status"] == "review"
    monkeypatch.setattr(billing, "grant", real)
    r = admin.post("/api/admin/contests/2026-12/prizes", json=C)
    assert [g["login"] for g in r.json()["granted"]] == ["minh@vidu.vn"]                 # chỉ phần còn thiếu
    assert sum(p.source == "contest" for p in billing.periods("lan@vidu.vn")) == 1
