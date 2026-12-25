"""Mở tài khoản thật qua link giới thiệu (#87): đọc config đối tác, token không chứa dữ liệu cá nhân, chuyển hướng,
đối tác tắt thì 404, lượt bấm tách theo người dùng. Không gọi mạng."""
from __future__ import annotations

import os
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import make, new_user
from wyckoff.partners import (BANNER_MIN_FILLED_ORDERS, BANNER_SNOOZE_DAYS, DEFAULT_PARTNERS_PATH, PartnerCatalog, PartnerConfigError, ReferralStore, new_token,
                              parse_partners)

NOW = datetime(2026, 11, 28, 10, 0)
NOW_TZ = NOW.replace(tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))   # PaperStore đọc ngày theo giờ Việt Nam


def cfg(*partners, enabled: bool = True) -> dict:
    return {"referral": {"enabled": enabled}, "partners": list(partners)}


def partner(code: str, name: str, **kw) -> dict:
    return {"code": code, "name": name, "network": "direct", "url": f"https://{code}.vn/mo?sub={{sub_id}}",
            "enabled": True, **kw}


def write(path, text: str) -> None:
    path.write_text(text, encoding="utf-8")


YAML = """referral:
  enabled: true
partners:
  - {code: vps, name: VPS, network: accesstrade, url: "https://vps.vn/?s={sub_id}", enabled: true}
  - {code: dnse, name: DNSE, network: direct, url: "https://dnse.com.vn/?s={sub_id}", enabled: true, syncs: true}
  - {code: tat, name: Đã tắt, network: adpia, url: "https://tat.vn", enabled: false}
"""


def test_config_mac_dinh_doc_duoc():
    assert [p.code for p in PartnerCatalog(DEFAULT_PARTNERS_PATH).partners()] == ["dnse", "vps"]


def test_xep_theo_ten_bo_doi_tac_tat_va_tat_toan_bo():
    ps = parse_partners(cfg(partner("vps", "VPS"), partner("dnse", "DNSE"), partner("ssi", "SSI", enabled=False)))
    assert [p.code for p in ps] == ["dnse", "vps"]
    assert parse_partners(cfg(partner("dnse", "DNSE"), enabled=False)) == []
    assert parse_partners({}) == []
    assert "url" not in ps[0].public()


def test_ten_phap_ly_va_mau_thuong_hieu():
    ps = parse_partners(cfg({**partner("vps", "VPS"), "legal_name": "Công ty Cổ phần Chứng khoán VPS",
                             "brand": {"bg": "#D92027", "fg": "#FFFFFF"}}, partner("dnse", "DNSE")))
    assert ps[1].public()["legal_name"] == "Công ty Cổ phần Chứng khoán VPS"
    assert ps[1].public()["brand"] == {"bg": "#D92027", "fg": "#FFFFFF"}
    assert ps[0].public()["legal_name"] == "" and ps[0].public()["brand"] is None


@pytest.mark.parametrize("bad", [
    {"code": "DNSE"}, {"code": "d n"}, {"code": ""},
    {"network": "khac"}, {"url": "http://dnse.com.vn"}, {"url": "javascript:alert(1)"},
    {"brand": "red"}, {"brand": {"bg": "red"}}, {"brand": {"bg": "#12345"}}, {"brand": {"logo": "#000000"}},
])
def test_config_sai_bi_tu_choi(bad):
    with pytest.raises(PartnerConfigError):
        parse_partners(cfg({**partner("dnse", "DNSE"), **bad}))
    with pytest.raises(PartnerConfigError):
        parse_partners(cfg(partner("dnse", "DNSE"), partner("dnse", "DNSE 2")))


def test_token_ngau_nhien_chi_chu_so():
    tokens = {new_token() for _ in range(200)}
    assert len(tokens) == 200
    assert all(re.fullmatch(r"[0-9a-f]{16}", t) for t in tokens)
    p = parse_partners(cfg(partner("dnse", "DNSE")))[0]
    assert p.link("abc123") == "https://dnse.vn/mo?sub=abc123"
    plain = parse_partners(cfg({**partner("dnse", "DNSE"), "url": "https://dnse.com.vn"}))[0]
    assert plain.link("abc123") == "https://dnse.com.vn"           # mẫu không có {sub_id}: giữ nguyên


def test_doc_lai_khi_file_doi(tmp_path):
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    cat = PartnerCatalog(f)
    assert [p.code for p in cat.partners()] == ["dnse", "vps"]
    write(f, YAML.replace("enabled: true\npartners", "enabled: false\npartners"))
    os.utime(f, (1, 1))                                              # thời gian sửa khác hẳn lần đọc trước
    assert cat.partners() == [] and cat.get("dnse") is None
    assert PartnerCatalog(tmp_path / "khong-co.yaml").partners() == []


def test_store_tach_nguoi_dung(db):
    p = parse_partners(cfg(partner("dnse", "DNSE")))[0]
    a = ReferralStore(db, "a@vidu.vn", lambda: NOW)
    click = a.record_click(p, "sidebar")
    assert (click.partner, click.network, click.placement, click.at) == ("dnse", "direct", "sidebar", "2026-11-28T10:00:00")
    assert "a@vidu.vn" not in click.token and "vidu" not in click.token
    assert [c.token for c in a.clicks()] == [click.token]
    assert a.for_user("b@vidu.vn").clicks() == []
    with pytest.raises(ValueError):
        a.record_click(p, "khac")


def test_api_danh_sach_va_chuyen_huong(tmp_path, db_url):
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    c, mailer = make(tmp_path, db_url, partners_path=str(f), referral_open=True)
    assert c.get("/api/partners").status_code == 401                  # chưa đăng nhập
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/partners").json()
    assert body == {"partners": [{"code": "dnse", "name": "DNSE", "legal_name": "", "description": "", "syncs": True, "brand": None},
                                 {"code": "vps", "name": "VPS", "legal_name": "", "description": "", "syncs": False, "brand": None}],
                    "connected": False, "can_connect": False, "eligible": False, "banner": False}   # chỉ admin thấy phần kết nối DNSE

    r = c.get("/api/partners/go/dnse", params={"vi-tri": "paper_footer"}, follow_redirects=False)
    assert r.status_code == 302 and r.headers["cache-control"] == "no-store"
    token = re.fullmatch(r"https://dnse\.com\.vn/\?s=([0-9a-f]{16})", r.headers["location"]).group(1)
    clicks = ReferralStore(c.app.state.billing.db, "lan@vidu.vn", lambda: NOW).clicks()
    assert [(k.token, k.partner, k.placement) for k in clicks] == [(token, "dnse", "paper_footer")]

    assert c.get("/api/partners/go/tat", params={"vi-tri": "sidebar"}, follow_redirects=False).status_code == 404
    assert c.get("/api/partners/go/khong-co", params={"vi-tri": "sidebar"}, follow_redirects=False).status_code == 404
    assert c.get("/api/partners/go/dnse", params={"vi-tri": "course"}, follow_redirects=False).status_code == 422
    assert c.get("/api/partners/go/dnse", follow_redirects=False).status_code == 422
    assert len(ReferralStore(c.app.state.billing.db, "lan@vidu.vn", lambda: NOW).clicks()) == 1


def test_api_tat_toan_bo(tmp_path, db_url):
    f = tmp_path / "partners.yaml"
    write(f, YAML.replace("enabled: true\npartners", "enabled: false\npartners"))
    c, mailer = make(tmp_path, db_url, partners_path=str(f), referral_open=True)
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get("/api/partners").json()["partners"] == []
    assert c.get("/api/partners/go/dnse", params={"vi-tri": "sidebar"}, follow_redirects=False).status_code == 404


def test_admin_thay_phan_ket_noi(tmp_path, db_url):
    """Admin trong .env thấy phần kết nối DNSE trong hộp; người dùng thường không (test trên đã kiểm)."""
    from tests.test_auth import agree, login
    c, _ = make(tmp_path, db_url)
    login(c)
    agree(c)
    body = c.get("/api/partners").json()
    assert body["can_connect"] is True and body["eligible"] is True   # admin luôn thấy lời mời


# ------------------------------------------------------------------ banner sau 20 lệnh khớp

def filled_orders(db, user: str, n: int, *, contest: int | None = None) -> None:
    """`n` lệnh mua HPG khớp trong phiên 23/11/2026 ở tài khoản tập luyện (hoặc tài khoản giải `contest`)."""
    from datetime import date, time, timedelta
    from wyckoff.paper.calendar import TZ, load_holidays
    from wyckoff.paper.matching import MinuteBar
    from wyckoff.paper.settings import PaperConfig
    from wyckoff.paper.store import PaperStore
    day = date(2026, 11, 23)
    store = PaperStore(db, user, PaperConfig(), load_holidays())
    if contest is not None:
        store.open_contest_account(contest, 100_000_000, datetime.combine(day, time(8, 0), TZ))
        store = store.in_contest(contest, day)
    for _ in range(n):
        store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.10, now=datetime.combine(day, time(8, 30), TZ))
    t0 = datetime.combine(day, time(9, 15), TZ)
    bars = [MinuteBar(t0 + timedelta(minutes=i), 27.0, 27.1, 26.9, 27.0, 5_000_000) for i in range(3)]
    store.settle_session(day, "HPG", bars, now=datetime.combine(day, time(15, 30), TZ))


def open_days(db, user: str, n: int, *, end: datetime | None = None) -> None:
    """`n` ngày liên tiếp (tính lùi từ `end`, mặc định NOW) người dùng mở trang Đầu tư giả lập; mở hai lần một ngày.
    Test gọi API thì truyền `end` là hôm nay: API đếm trong 30 ngày tính tới giờ thật của máy."""
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import PaperConfig
    from wyckoff.paper.store import PaperStore
    store = PaperStore(db, user, PaperConfig(), load_holidays())
    for i in range(n):
        at = (end or NOW_TZ) - timedelta(days=i)
        store.log_event("open", at)
        store.log_event("open", at + timedelta(hours=1))


def test_dem_ngay_mo_trang_trong_cua_so(db):
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import PaperConfig
    from wyckoff.paper.store import PaperStore
    open_days(db, "lan", 3)
    store = PaperStore(db, "lan", PaperConfig(), load_holidays())
    assert store.open_days(30, NOW_TZ) == 3                              # mở nhiều lần một ngày vẫn là một ngày
    assert store.open_days(2, NOW_TZ) == 2                               # ngoài cửa sổ không tính
    assert store.open_days(30, NOW_TZ + timedelta(days=40)) == 0
    assert store.for_user("minh").open_days(30, NOW_TZ) == 0


def test_api_chi_hien_loi_moi_khi_dung_deu(tmp_path, db_url):
    """Người mới thì không; đủ 4 ngày mà chưa có lệnh khớp hoặc có lệnh khớp mà mới 3 ngày thì chưa; đủ cả hai thì hiện."""
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    c, mailer = make(tmp_path, db_url, partners_path=str(f), referral_open=True)
    new_user(c, mailer, "lan@vidu.vn")
    db = c.app.state.billing.db
    assert c.get("/api/partners").json()["eligible"] is False         # người mới đăng ký
    open_days(db, "lan@vidu.vn", 4, end=datetime.now(NOW_TZ.tzinfo))
    assert c.get("/api/partners").json()["eligible"] is False         # đủ ngày, chưa có lệnh khớp
    filled_orders(db, "lan@vidu.vn", 1)
    assert c.get("/api/partners").json()["eligible"] is True


def test_api_co_lenh_khop_nhung_moi_3_ngay(tmp_path, db_url):
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    c, mailer = make(tmp_path, db_url, partners_path=str(f), referral_open=True)
    new_user(c, mailer, "lan@vidu.vn")
    db = c.app.state.billing.db
    open_days(db, "lan@vidu.vn", 3, end=datetime.now(NOW_TZ.tzinfo))
    filled_orders(db, "lan@vidu.vn", 1)
    assert c.get("/api/partners").json()["eligible"] is False


def test_nguong_doc_tu_config():
    from wyckoff.partners import Eligibility, parse_eligibility
    assert parse_eligibility({}) == Eligibility(4, 30, 1)
    assert parse_eligibility({"referral": {"eligibility": {"min_active_days": 3}}}) == Eligibility(3, 30, 1)
    with pytest.raises(PartnerConfigError):
        parse_eligibility({"referral": {"eligibility": {"window_days": 0}}})


def test_dem_lenh_khop_chi_tai_khoan_tap_luyen(db):
    from wyckoff.paper.calendar import load_holidays
    from wyckoff.paper.settings import PaperConfig
    from wyckoff.paper.store import PaperStore
    filled_orders(db, "lan", 3)
    filled_orders(db, "lan", 2, contest=7)                           # lệnh ở giải đấu không tính
    store = PaperStore(db, "lan", PaperConfig(), load_holidays())
    assert store.practice_filled_orders() == 3
    assert store.for_user("minh").practice_filled_orders() == 0


def test_dong_banner_30_ngay(db):
    now = [NOW]
    a = ReferralStore(db, "a@vidu.vn", lambda: now[0])
    assert not a.banner_snoozed()
    a.dismiss_banner()
    assert a.banner_snoozed() and not a.for_user("b@vidu.vn").banner_snoozed()
    now[0] = NOW + timedelta(days=BANNER_SNOOZE_DAYS - 1)
    assert a.banner_snoozed()
    now[0] = NOW + timedelta(days=BANNER_SNOOZE_DAYS)
    assert not a.banner_snoozed()


def test_api_banner_sau_20_lenh_khop(tmp_path, db_url):
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    c, mailer = make(tmp_path, db_url, partners_path=str(f), referral_open=True)
    new_user(c, mailer, "lan@vidu.vn")
    db = c.app.state.billing.db
    open_days(db, "lan@vidu.vn", 4, end=datetime.now(NOW_TZ.tzinfo))
    filled_orders(db, "lan@vidu.vn", BANNER_MIN_FILLED_ORDERS - 1)
    assert c.get("/api/partners").json()["banner"] is False
    filled_orders(db, "lan@vidu.vn", 1)
    assert c.get("/api/partners").json()["banner"] is True
    assert c.post("/api/partners/banner/dismiss").status_code == 204
    assert c.get("/api/partners").json()["banner"] is False
    assert c.get("/api/partners/go/dnse", params={"vi-tri": "paper_banner"}, follow_redirects=False).status_code == 302


def test_chua_mo_ban_nguoi_dung_thuong_khong_thay_loi_moi_admin_van_thay(tmp_path, db_url):
    """Chưa đặt WYCKOFF_SALES_OPEN, WYCKOFF_REFERRAL_OPEN: người dùng thường không có đối tác, banner, link; admin vẫn đủ để kiểm thử."""
    from tests.test_auth import agree, login
    f = tmp_path / "partners.yaml"
    write(f, YAML)
    c, mailer = make(tmp_path, db_url, partners_path=str(f))
    new_user(c, mailer, "lan@vidu.vn")
    assert c.get("/api/partners").json() == {"partners": [], "connected": False, "can_connect": False, "eligible": False, "banner": False}
    assert c.get("/api/partners/go/dnse", params={"vi-tri": "sidebar"}, follow_redirects=False).status_code == 404
    assert c.get("/api/subscription").json()["sales_open"] is False
    assert c.get("/api/billing").json()["sales_open"] is False
    r = c.post("/api/orders", json={"plan_id": "month", "confirm": True})
    assert r.status_code == 403 and r.json()["code"] == "sales_closed"
    c.post("/api/auth/logout")
    login(c)
    agree(c)
    assert [p["code"] for p in c.get("/api/partners").json()["partners"]] == ["dnse", "vps"]
    assert c.get("/api/subscription").json()["sales_open"] is True
    assert c.post("/api/orders", json={"plan_id": "month", "confirm": True}).status_code == 201
