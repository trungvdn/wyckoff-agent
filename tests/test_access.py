"""Phân quyền theo gói (#36): hạng free, basic (gói ngày), paid; chặn theo đường dẫn API, hết hạn giữ dữ liệu."""
from __future__ import annotations

from datetime import timedelta

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree, login
from wyckoff.access import AccessConfigError, check_plans, load_tiers, requirement
from wyckoff.billing import Plan, load_plans
from wyckoff.portfolio import Holding, PortfolioStore

HOLDING = {"symbol": "DEMO", "quantity": 100, "cost": 10, "bought_on": "2026-01-02"}
PAID_ROUTES = (("get", "/api/scan", "screener"), ("get", "/api/filters", "screener"),
               ("get", "/api/courses/wyckoff/exercises", "exercises"))


def blocked(r, feature: str, chapter: int | None = None) -> bool:
    body = r.json()
    return r.status_code == 403 and body["code"] == "plan_required" and body["feature"] == feature and body["chapter"] == chapter


def test_duong_dan_va_yeu_cau():
    assert requirement("/api/portfolio") == ("portfolio", None)
    assert requirement("/api/portfolio/DEMO/alerts") == ("portfolio", None)
    assert requirement("/api/rules/3") == ("portfolio", None)
    assert requirement("/api/alerts/telegram/link") == ("portfolio", None)
    assert requirement("/api/scan/status") == ("screener", None)
    assert requirement("/api/filters/2") == ("screener", None)
    assert requirement("/api/courses/wyckoff/exercises/demo/attempts") == ("exercises", None)
    assert requirement("/api/courses/wyckoff/5-24") == ("course", 5)
    assert requirement("/api/courses/wyckoff/5-p2/quiz/attempts") == ("course", 5)
    assert requirement("/api/courses/nhap-mon/2-4") is None                 # khóa Nhập môn mở cho mọi tài khoản
    assert requirement("/api/courses/nhap-mon/chapters/2/quiz") is None
    assert requirement("/api/courses/wyckoff/12-1/video.mp4") == ("course", 12)
    assert requirement("/api/courses/wyckoff/chapters/3/quiz") == ("course", 3)
    for free in ("/api/courses", "/api/courses/wyckoff", "/api/courses/wyckoff/links", "/api/courses/wyckoff/progress",
                 "/api/analysis/DEMO", "/api/market", "/api/ask", "/api/subscription", "/api/scanner", "/api/admin"):
        assert requirement(free) is None, free


def test_cau_hinh_hang(tmp_path):
    tiers = load_tiers()
    assert tiers["free"].features == frozenset({"portfolio"}) and tiers["free"].chapters == {1}
    assert (tiers["free"].portfolio_max, tiers["free"].watchlist_max) == (1, 10)
    assert (tiers["basic"].portfolio_max, tiers["basic"].watchlist_max) == (None, 30)
    assert (tiers["paid"].portfolio_max, tiers["paid"].watchlist_max) == (None, 100)
    assert tiers["basic"].allows("portfolio") and not tiers["basic"].allows("course", 2)
    assert tiers["paid"].allows("course", 9)
    check_plans(load_plans(include_disabled=True), tiers)
    assert {p.id: p.tier for p in load_plans()} == {"day": "basic", "month": "paid", "year": "paid"}
    with pytest.raises(AccessConfigError):
        check_plans([Plan("x", "X", 1, 1000, "vip")], tiers)
    bad = tmp_path / "plans.yaml"
    for text in ("tiers:\n  paid: {ask_quota: {per_day: 1, per_month: 1}}\n",                       # thiếu free
                 "tiers:\n  free: {ask_quota: {per_day: 1, per_month: 1}, features: [chat]}\n",      # tính năng lạ
                 "tiers:\n  free: {ask_quota: {per_day: 1, per_month: 1}, course_chapters: abc}\n",
                 "tiers:\n  free: {ask_quota: {per_day: 1, per_month: 1}, portfolio_max: -1}\n",
                 "tiers:\n  free: {ask_quota: {per_day: 1, per_month: 1}, watchlist_max: abc}\n"):
        bad.write_text(text, encoding="utf-8")
        with pytest.raises(AccessConfigError):
            load_tiers(bad)


def test_khong_co_goi_chi_dung_phan_mien_phi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    for method, path, feature in PAID_ROUTES:
        assert blocked(getattr(c, method)(path), feature), path
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201       # bản miễn phí giữ được 1 mã
    assert c.get("/api/alerts/settings").status_code == 200
    r = c.post("/api/portfolio", json={**HOLDING, "symbol": "XYZ"})
    assert r.status_code == 409 and r.json()["code"] == "portfolio_full"
    assert r.json()["detail"] == "Bản miễn phí cho tối đa 1 mã ở Nắm giữ. Gói ngày, Gói tháng hoặc Gói năm cho thêm mã."
    assert c.put("/api/portfolio/DEMO", json={"quantity": 200, "cost": 11, "bought_on": "2026-01-02"}).status_code == 200
    assert blocked(c.get("/api/courses/wyckoff/2-1"), "course", 2)
    assert blocked(c.get("/api/courses/wyckoff/chapters/2/quiz"), "course", 2)
    assert c.get("/api/courses/wyckoff/1-1").status_code != 403          # chương 1 mở (404 khi máy không có tài liệu)
    assert c.get("/api/analysis/DEMO").status_code == 200
    sub = c.get("/api/subscription").json()
    assert sub["access"] == {"tier": "free", "tier_name": "Miễn phí", "course_chapters": [1],
                             "features": {"portfolio": True, "screener": False, "exercises": False, "broker": False},
                             "portfolio_max": 1, "watchlist_max": 10}
    assert c.get("/api/usage").json()["day"]["limit"] == 5


def test_goi_ngay_khong_doc_chuong_2_va_hoi_10_luot(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="day")
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.get("/api/scan").status_code == 200
    r = c.get("/api/courses/wyckoff/5-24")
    assert blocked(r, "course", 5) and r.json()["detail"] == "Chương 5 của khóa học cần Gói tháng hoặc Gói năm."
    usage = c.get("/api/usage").json()
    assert usage["tier"] == "basic" and usage["day"]["limit"] == 10 and usage["month"]["limit"] == 300
    plans = {p["id"]: p["access"] for p in c.get("/api/billing").json()["plans"]}
    assert plans["day"] == {"tier_name": "Gói ngày", "ask_per_day": 10, "course_chapters": [1],
                            "features": ["portfolio", "screener", "exercises"], "portfolio_max": None, "watchlist_max": 30}
    assert plans["month"]["course_chapters"] is None

    give_plan(c, "lan@vidu.vn", "month")           # gói tháng nối sau gói ngày: hôm nay vẫn là hạng của gói ngày
    assert c.get("/api/usage").json()["tier"] == "basic"


def test_goi_thang_mo_moi_chuong(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")
    assert c.get("/api/courses/wyckoff/9-1").status_code != 403
    assert c.get("/api/courses/wyckoff/chapters/9/quiz").status_code != 403
    assert c.get("/api/subscription").json()["access"]["course_chapters"] is None


def test_het_han_chan_nhung_giu_du_lieu(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="day")
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    PortfolioStore(c.app.state.billing.db, "x").for_user("lan@vidu.vn").add(Holding("XYZ", 100, 10, "2026-01-02"))
    assert c.get("/api/scan").status_code == 200
    billing = c.app.state.billing
    real_now = billing.now
    billing.now = lambda: real_now() + timedelta(days=3)                # gói ngày đã hết hạn
    assert blocked(c.get("/api/scan"), "screener")
    assert c.get("/api/subscription").json()["access"]["tier"] == "free"
    # quá số mã của bản miễn phí: vẫn xem, sửa, xóa được, chỉ không thêm
    assert [r["symbol"] for r in c.get("/api/portfolio").json()["rows"]] == ["DEMO", "XYZ"]
    r = c.post("/api/portfolio", json={**HOLDING, "symbol": "ABC"})
    assert r.status_code == 409 and r.json()["code"] == "portfolio_full"
    assert c.delete("/api/portfolio/XYZ").status_code == 204
    give_plan(c, "lan@vidu.vn", "month")                                 # gia hạn: dữ liệu cũ còn nguyên
    assert [r["symbol"] for r in c.get("/api/portfolio").json()["rows"]] == ["DEMO"]


def test_admin_dung_moi_phan(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    for method, path, _feature in PAID_ROUTES:
        assert getattr(c, method)(path).status_code != 403, path
    assert c.get("/api/courses/wyckoff/5-24").status_code != 403
    assert c.get("/api/subscription").json()["access"]["tier"] == "admin"
