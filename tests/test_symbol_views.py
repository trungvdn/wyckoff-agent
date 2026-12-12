"""Bản miễn phí xem phân tích Wyckoff tối đa `analysis_max` mã mỗi ngày (wyckoff/symbol_views.py,
docs/subscription.md#giới-hạn-mã-xem-phân-tích)."""
from __future__ import annotations

import threading
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree, login
from wyckoff.data.cache import save_cache
from wyckoff.symbol_views import SymbolViewStore, ViewLimitReached
from wyckoff.synthetic import make_wyckoff_distribution

SYMBOLS = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG"]


def views_day() -> str:
    return datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date().isoformat()


def views(c, user: str) -> SymbolViewStore:
    return SymbolViewStore(c.app.state.billing.db, user)


@pytest.fixture
def site(tmp_path, db_url):
    cache = tmp_path / "cache"
    cache.mkdir()
    for sym in SYMBOLS:
        save_cache(make_wyckoff_distribution(), cache / f"{sym}_1D.csv")
    c, mailer = make(tmp_path, db_url, offline=True, cache_dir=str(cache),
                     analysis_demo_only=False)   # giới hạn số mã chỉ có nghĩa khi mở mọi mã
    return c, mailer


def test_store_ca_nhom_cung_duoc_hoac_cung_bi_tu_choi(db):
    s = SymbolViewStore(db, "x").for_user("lan")
    assert s.claim(["AAA", "BBB", "AAA"], "2026-11-29", "t1", 3) == ["AAA", "BBB"]
    assert s.claim(["BBB"], "2026-11-29", "t2", 3) == ["AAA", "BBB"]           # xem lại không tính
    with pytest.raises(ViewLimitReached) as exc:
        s.claim(["CCC", "DDD"], "2026-11-29", "t3", 3)                         # 2 mã mới vượt 3: không ghi mã nào
    assert exc.value.viewed == ["AAA", "BBB"] and s.today("2026-11-29") == ["AAA", "BBB"]
    assert s.claim(["CCC"], "2026-11-29", "t4", 3) == ["AAA", "BBB", "CCC"]
    assert s.claim(["DDD"], "2026-11-30", "t5", 3) == ["DDD"]                   # ngày mới đếm lại
    assert SymbolViewStore(db, "x").for_user("minh").today("2026-11-29") == []  # người khác không đếm chung


def test_store_xoa_dong_qua_30_ngay(db):
    s = SymbolViewStore(db, "x").for_user("lan")
    s.claim(["AAA"], "2026-10-01", "t1", 5)
    s.claim(["BBB"], "2026-11-29", "t2", 5)
    assert s.today("2026-10-01") == []
    assert s.today("2026-11-29") == ["BBB"]


def test_store_hai_yeu_cau_cung_luc_khong_vuot(db):
    s = SymbolViewStore(db, "x").for_user("lan")
    s.claim(["AAA", "BBB", "CCC", "DDD"], "2026-11-29", "t", 5)
    ok: list[str] = []

    def one(sym: str) -> None:
        try:
            s.claim([sym], "2026-11-29", "t", 5)
            ok.append(sym)
        except ViewLimitReached:
            pass

    threads = [threading.Thread(target=one, args=(sym,)) for sym in ("EEE", "FFF", "GGG")]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(ok) == 1 and len(s.today("2026-11-29")) == 5


def test_ban_mien_phi_xem_5_ma_moi_ngay(site):
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    for sym in SYMBOLS[:5]:
        assert c.get(f"/api/analysis/{sym}").status_code == 200, sym
    assert c.get("/api/analysis/AAA?refresh=true").status_code == 200        # mã đã xem: xem lại không tính thêm
    assert c.get("/api/analysis/DEMO").status_code == 200                    # DEMO không tính
    r = c.get("/api/analysis/FFF")
    assert r.status_code == 403 and r.json()["code"] == "view_limit"
    assert r.json()["detail"] == ("Bản miễn phí xem phân tích Wyckoff tối đa 5 mã mỗi ngày (hôm nay: AAA, BBB, CCC, DDD, EEE). "
                                  "Gói tháng hoặc Gói năm cho xem thêm mã.")
    assert c.get("/api/explanation/FFF").status_code == 403
    access = c.get("/api/subscription").json()["access"]
    assert access["analysis_max"] == 5 and access["analysis_today"] == SYMBOLS[:5]
    assert c.get("/api/analysis/ZZZZ").status_code not in (200, 403)         # mã không có dữ liệu: báo lỗi, không tính
    assert views(c, "lan@vidu.vn").today(views_day()) == SYMBOLS[:5]


def test_hoi_agent_tinh_moi_ma_duoc_hoi(site):
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    for sym in SYMBOLS[:4]:
        assert c.get(f"/api/analysis/{sym}").status_code == 200
    r = c.post("/api/ask", json={"symbol": "AAA", "question": "So sánh với FFF và GGG"})
    assert r.status_code == 403 and r.json()["code"] == "view_limit"         # 2 mã mới vượt 5: không ghi mã nào
    assert c.get("/api/usage").json()["day"]["used"] == 0                      # không giữ lượt hỏi
    assert c.post("/api/ask", json={"symbol": "AAA", "question": "So sánh với FFF"}).status_code == 200
    assert c.get("/api/subscription").json()["access"]["analysis_today"] == [*SYMBOLS[:4], "FFF"]


def test_theo_doi_chi_hien_pha_cua_ma_da_xem(site):
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    for sym in ("AAA", "BBB"):
        assert c.post("/api/watchlist", json={"symbol": sym}).status_code == 201   # thêm mã không tính lượt xem
    assert c.get("/api/subscription").json()["access"]["analysis_today"] == []
    rows = {r["symbol"]: r for r in c.get("/api/watchlist").json()["rows"]}
    assert rows["AAA"]["locked"] and rows["AAA"]["stage"] is None and rows["AAA"]["phase"] is None
    assert rows["AAA"]["below"] is None and rows["AAA"]["above"] is None and rows["AAA"]["changes"] is None
    assert rows["AAA"]["last_event"] is None and rows["AAA"]["range_pos"] is None
    assert rows["AAA"]["price"] > 0                                            # giá vẫn hiện
    assert c.get("/api/analysis/AAA").status_code == 200
    rows = {r["symbol"]: r for r in c.get("/api/watchlist").json()["rows"]}
    assert rows["AAA"]["stage"] and not rows["AAA"].get("locked") and rows["BBB"]["locked"]


def test_goi_tra_phi_va_admin_khong_gioi_han(site):
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn", plan="month")
    for sym in SYMBOLS:
        assert c.get(f"/api/analysis/{sym}").status_code == 200
    access = c.get("/api/subscription").json()["access"]
    assert access["analysis_max"] is None and access["analysis_today"] is None
    assert views(c, "lan@vidu.vn").today(views_day()) == []                   # không ghi gì
    assert login(c).status_code == 200
    agree(c)
    for sym in SYMBOLS:
        assert c.get(f"/api/analysis/{sym}").status_code == 200


def test_het_goi_thi_ap_gioi_han(site):
    c, mailer = site
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    for sym in SYMBOLS:
        assert c.get(f"/api/analysis/{sym}").status_code == 200
    with c.app.state.billing._connect(write=True) as conn:                    # như đã hết hạn
        conn.execute("DELETE FROM periods")
    for sym in SYMBOLS[:5]:
        assert c.get(f"/api/analysis/{sym}").status_code == 200
    assert c.get("/api/analysis/FFF").status_code == 403
