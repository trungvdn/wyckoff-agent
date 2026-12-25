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
    assert requirement("/api/alerts/preview") == ("portfolio", None)
    # Kênh nhận (Telegram, email) mở cho mọi tài khoản: tin Đầu tư giả lập không cần Danh mục
    assert requirement("/api/alerts/telegram/link") is None and requirement("/api/alerts/settings") is None
    assert requirement("/api/alerts/settingsx") == ("portfolio", None)
    for path in ("status", "history", "candles"):
        assert requirement(f"/api/scan/{path}") == ("screener", None)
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
    assert tiers["free"].features == frozenset() and tiers["free"].chapters == {1}   # không có Danh mục từ 29/11/2026
    assert (tiers["free"].portfolio_max, tiers["free"].watchlist_max) == (1, 10)
    assert (tiers["basic"].portfolio_max, tiers["basic"].watchlist_max) == (None, 30)
    assert (tiers["paid"].portfolio_max, tiers["paid"].watchlist_max) == (None, 100)
    assert tiers["free"].analysis_max == 5 and tiers["paid"].analysis_max is None and tiers["guest"].analysis_max is None
    assert tiers["basic"].allows("portfolio") and not tiers["basic"].allows("course", 2)
    assert tiers["paid"].allows("course", 9)
    check_plans(load_plans(include_disabled=True), tiers)
    assert {p.id: p.tier for p in load_plans()} == {"month": "paid", "year": "paid"}   # gói ngày ngừng bán
    assert {p.id: p.tier for p in load_plans(include_disabled=True)}["day"] == "basic"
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
    # Bản miễn phí không có Danh mục (29/11/2026): Nắm giữ, quy tắc, xem trước tin cần gói; kênh nhận vẫn mở
    assert blocked(c.post("/api/portfolio", json=HOLDING), "portfolio")
    assert blocked(c.get("/api/rules"), "portfolio") and blocked(c.get("/api/alerts/preview"), "portfolio")
    assert c.get("/api/alerts/settings").status_code == 200
    assert blocked(c.get("/api/courses/wyckoff/2-1"), "course", 2)
    assert blocked(c.get("/api/courses/wyckoff/chapters/2/quiz"), "course", 2)
    assert c.get("/api/courses/wyckoff/1-1").status_code != 403          # chương 1 mở (404 khi máy không có tài liệu)
    assert c.get("/api/analysis/DEMO").status_code == 200
    sub = c.get("/api/subscription").json()
    assert sub["access"] == {"tier": "free", "tier_name": "Miễn phí", "course_chapters": [1],
                             "features": {"portfolio": False, "screener": False, "exercises": False, "broker": False, "wyckoff_reading": False},
                             "portfolio_max": 1, "watchlist_max": 10, "analysis_max": 5, "analysis_today": []}
    assert c.get("/api/usage").json()["day"]["limit"] == 5
    free = c.get("/api/billing").json()["free"]          # cột Miễn phí của bảng giá
    assert free == {"name": "Miễn phí", "access": {"tier_name": "Miễn phí", "ask_per_day": 5, "features": [],
                                                    "course_chapters": [1], "portfolio_max": 1, "watchlist_max": 10,
                                                    "analysis_max": 5}}


def test_goi_ngay_khong_doc_chuong_2_va_hoi_10_luot(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="day")
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    assert c.get("/api/scan").status_code == 200
    r = c.get("/api/courses/wyckoff/5-24")
    # Gói ngày đã ngừng bán: người đã mua vẫn giữ hạng `basic`; gói đang bán nào cũng mở chương 5
    assert blocked(r, "course", 5) and r.json()["detail"] == "Chương 5 của khóa học cần một gói dịch vụ."
    usage = c.get("/api/usage").json()
    assert usage["tier"] == "basic" and usage["day"]["limit"] == 10 and usage["month"]["limit"] == 300
    plans = {p["id"]: p["access"] for p in c.get("/api/billing").json()["plans"]}
    assert set(plans) == {"month", "year"} and plans["month"]["course_chapters"] is None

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
    assert blocked(c.get("/api/portfolio"), "portfolio")                 # bản miễn phí không có Danh mục
    give_plan(c, "lan@vidu.vn", "month")                                 # gia hạn: dữ liệu cũ còn nguyên
    assert [r["symbol"] for r in c.get("/api/portfolio").json()["rows"]] == ["DEMO", "XYZ"]


def test_admin_dung_moi_phan(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert login(c).status_code == 200
    agree(c)
    for method, path, _feature in PAID_ROUTES:
        assert getattr(c, method)(path).status_code != 403, path
    assert c.get("/api/courses/wyckoff/5-24").status_code != 403
    assert c.get("/api/subscription").json()["access"]["tier"] == "admin"
