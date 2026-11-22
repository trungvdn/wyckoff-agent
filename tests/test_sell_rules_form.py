"""Trạng thái quy tắc bán trong form lệnh Bán (#77): route `GET /api/portfolio/{symbol}/rules` trả quy tắc riêng và bộ
quy tắc của mã đang nắm giữ, không có số lượng, giá vốn hay lãi lỗ; mã không nắm giữ thì `held` false; theo người dùng;
cần gói có Nắm giữ. Dữ liệu DEMO, không gọi mạng."""
from __future__ import annotations

from fastapi.testclient import TestClient

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree
from wyckoff import access
from wyckoff.web.app import Settings, create_app

HOLDING = {"symbol": "DEMO", "quantity": 1200, "cost": 70.0, "bought_on": "2023-01-02"}


def _client(tmp_path, db_url) -> TestClient:
    c = TestClient(create_app(Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=db_url)))
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    return c


def test_route_can_goi_nam_giu():
    assert access.requirement("/api/portfolio/DEMO/rules") == ("portfolio", None)


def test_quy_tac_rieng_va_bo_quy_tac_cua_ma(tmp_path, db_url):
    c = _client(tmp_path, db_url)
    r = c.get("/api/portfolio/DEMO/rules").json()
    assert (r["held"], r["rules"], r["as_of"] is not None) == (True, [], True)

    assert c.post("/api/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 99}).status_code == 201
    sid = c.post("/api/rule-sets", json={"name": "Ngắn hạn"}).json()["id"]
    assert c.post(f"/api/rule-sets/{sid}/rules", json={"kind": "profit_pct", "value": 1}).status_code == 201
    assert c.put("/api/portfolio/DEMO/rule-sets", json={"set_ids": [sid]}).status_code == 200

    r = c.get("/api/portfolio/DEMO/rules").json()
    row = next(x for x in c.get("/api/portfolio").json()["rows"] if x["symbol"] == "DEMO")
    assert [x["set_name"] for x in r["rules"]] == [None, "Ngắn hạn"]
    assert r["rules"] == row["rules"] and r["exit"] == row["exit"] and r["exit_groups"] == row["exit_groups"]   # khớp Nắm giữ
    for leak in ("quantity", "cost", "cost_value", "value", "pl", "pl_pct", "buys"):
        assert leak not in r


def test_ma_khong_nam_giu(tmp_path, db_url):
    c = _client(tmp_path, db_url)
    assert c.get("/api/portfolio/FPT/rules").json() == {"symbol": "FPT", "held": False, "as_of": None, "rules": [],
                                                        "exit": None, "exit_groups": []}
    assert c.get("/api/portfolio/abc!/rules").status_code in (400, 422)


def test_tach_nguoi_dung(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@vidu.vn")
    agree(c)
    give_plan(c, "an@vidu.vn")
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.get("/api/portfolio/DEMO/rules").json()["held"] is True

    new_user(c, mailer, "binh@vidu.vn")
    agree(c)
    give_plan(c, "binh@vidu.vn")
    assert c.get("/api/portfolio/DEMO/rules").json()["held"] is False     # không thấy mã của người khác
