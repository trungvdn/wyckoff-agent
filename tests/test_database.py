"""Lớp database dùng chung (#39): cùng hành vi trên SQLite và Postgres, migration, chép SQLite sang Postgres.

Phần Postgres chạy khi có WYCKOFF_TEST_DATABASE_URL (fixture `pg_db`, `any_db` trong conftest.py). Không gọi mạng ngoài.
"""
from __future__ import annotations

import threading
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from wyckoff.billing import BillingStore, Plan
from wyckoff.db import Database, DatabaseConfigError, open_database
from wyckoff.migrate import MigrateError, copy_sqlite_to_postgres
from wyckoff.payments import SandboxGateway
from wyckoff.portfolio import DuplicateHolding, DuplicateRule, Holding, PortfolioStore
from wyckoff.scanner import DuplicateFilter, ScanStore
from wyckoff.web.auth import Auth, hash_password

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
NOW = datetime(2026, 11, 12, 14, 5, tzinfo=TZ)
MONTH = Plan("month", "Gói tháng", 30, 199_000)


def test_database_url_va_mo_ta_khong_lo_mat_khau(tmp_path):
    db = Database.from_url("postgresql://wyckoff:bi-mat@db:5432/wyckoff")
    assert db.kind == "postgres" and "bi-mat" not in db.describe() and "***@db:5432" in db.describe()
    assert Database.from_url(f"sqlite:///{tmp_path}/x.db").kind == "sqlite"
    with pytest.raises(DatabaseConfigError):
        Database.from_url("mysql://x")
    # Không có url: mỗi phần một file SQLite; có url: dùng chung một Database
    assert open_database(tmp_path / "a.db").target.endswith("a.db")
    url = f"sqlite:///{tmp_path}/chung.db"
    assert open_database(tmp_path / "a.db", url) is open_database(tmp_path / "b.db", url)


def test_danh_muc_va_quy_tac(any_db):
    s = PortfolioStore(any_db)
    s.add(Holding("HPG", 1_500, 22.75, "2026-01-02"))
    with pytest.raises(DuplicateHolding):
        s.add(Holding("HPG", 1, 1.0, "2026-01-02"))
    assert s.list() == [Holding("HPG", 1_500, 22.75, "2026-01-02", True)]
    assert s.set_alerts("HPG", False) and s.list()[0].alerts_enabled is False
    r1 = s.add_rule("HPG", "profit_pct", 12.5, "profit", True)
    r2 = s.add_rule("HPG", "below_sma", None)
    with pytest.raises(DuplicateRule):
        s.add_rule("HPG", "profit_pct", 12.5, "profit")
    assert r2.id > r1.id and s.rule(r1.id) == r1
    with pytest.raises(DuplicateRule):
        s.update_rule(r2.id, "profit_pct", 12.5, "profit")
    assert s.rules()["HPG"] == [r1, r2]   # giao dịch lỗi không làm hỏng dữ liệu
    s.save_alert_states({"HPG": ({"loss": "near"}, "2026-11-12")})
    assert s.alert_states() == {"HPG": ({"loss": "near"}, "2026-11-12")}
    s.log_alert("2026-11-12", "nội dung")
    assert s.alert_log() == [("2026-11-12", "nội dung")]
    assert s.delete("HPG") and s.rules() == {} and not s.delete("HPG")


def test_quet_va_bo_loc(any_db):
    s = ScanStore(any_db)
    rows = [{"symbol": "HPG", "as_of": "2026-11-12", "close": 22.75}, {"symbol": "FPT", "as_of": "2026-11-12"}]
    assert s.save_scan(rows, [{"symbol": "X", "reason": "lỗi"}], started="a", finished="b", universe=3) == "2026-11-12"
    s.save_scan(rows[:1], [], started="c", finished="d", universe=1)   # quét lại cùng phiên: thay lượt cũ
    data = s.scan()
    assert s.sessions() == ["2026-11-12"] and data["rows"] == rows[:1] and data["universe"] == 1
    b = s.add_filter("bộ lọc b", {"stage": "Markup"})
    a = s.add_filter("Bộ lọc A", {})
    with pytest.raises(DuplicateFilter):
        s.add_filter("bộ lọc b", {})
    assert [f.name for f in s.filters()] == ["Bộ lọc A", "bộ lọc b"]   # không phân biệt hoa thường
    with pytest.raises(DuplicateFilter):
        s.update_filter(a.id, "bộ lọc b", {})
    assert s.update_filter(a.id, "C", {"x": 1}).filters == {"x": 1}
    assert s.delete_filter(b.id) and s.update_filter(b.id, "D", {}) is None


def test_phien_dang_nhap(any_db):
    auth = Auth("trung", hash_password("mat-khau-thu-nghiem", n=2 ** 4), any_db)
    token = auth.login("trung", "mat-khau-thu-nghiem")
    assert token and auth.valid(token)
    auth.logout(token)
    assert not auth.valid(token)


def test_goi_dang_ky_ma_don_lon_hon_int32(any_db):
    store = BillingStore(any_db, now=lambda: NOW)
    gw = SandboxGateway()
    order = store.create_order("admin", MONTH, gw.name)
    assert order.code == 202611120001 > 2 ** 31
    notice = gw.parse_webhook(gw.paid_notice(order))
    assert store.apply_payment(gw.name, notice.order_code, notice.amount, notice.reference) == "credited"
    assert store.apply_payment(gw.name, notice.order_code, notice.amount, notice.reference) == "duplicate"
    assert store.subscription("admin")["end"] == "2026-12-11"
    inv = store.invoice("admin", store.order("admin", order.id).invoice_id)
    assert (inv.number, inv.amount, inv.end) == ("HD-2026-000001", 199_000, "2026-12-11")


def test_thong_bao_dong_thoi_chi_cong_han_mot_lan(any_db):
    store = BillingStore(any_db, now=lambda: NOW)
    order = store.create_order("admin", MONTH, "sandbox")
    results: list[str] = []
    barrier = threading.Barrier(4)

    def pay() -> None:
        barrier.wait()
        results.append(store.apply_payment("sandbox", order.code, order.amount, "ref"))

    threads = [threading.Thread(target=pay) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(results) == ["credited", "duplicate", "duplicate", "duplicate"]
    assert len(store.periods("admin")) == 1


def test_migration_chay_mot_lan_va_ghi_phien_ban(any_db):
    PortfolioStore(any_db).list()
    PortfolioStore(any_db).list()
    with any_db.connect() as c:
        rows = c.execute("SELECT area, version FROM schema_version ORDER BY area, version").fetchall()
    assert [tuple(r) for r in rows] == [("portfolio", v) for v in range(1, 7)]


# ------------------------------------------------------------------ chép SQLite sang Postgres

def _fill_sqlite(tmp_path) -> dict[str, str]:
    paths = {a: str(tmp_path / f"{a}.db") for a in ("portfolio", "scanner", "auth", "billing")}
    p = PortfolioStore(paths["portfolio"])
    p.add(Holding("HPG", 100, 22.75, "2026-01-02"))
    p.add_rule("HPG", "profit_pct", 10.0, "profit")
    p.add_rule("HPG", "below_sma", None)
    p.log_alert(None, "tin")
    ScanStore(paths["scanner"]).add_filter("Lọc", {"a": 1})
    ScanStore(paths["scanner"]).save_scan([{"symbol": "HPG", "as_of": "2026-11-12"}], [], started="a", finished="b", universe=1)
    b = BillingStore(paths["billing"], now=lambda: NOW)
    o = b.create_order("admin", MONTH, "sandbox")
    b.apply_payment("sandbox", o.code, o.amount, "ref")
    return paths


def test_chep_sqlite_sang_postgres(tmp_path, pg_db):
    paths = _fill_sqlite(tmp_path)
    dry = copy_sqlite_to_postgres(pg_db, paths, dry_run=True)
    assert dry.counts["user_rules"] == 2 and dry.counts["rules"] == 0 and dry.counts["users"] == 1 and dry.skipped == ["auth"]
    assert pg_db.kind == "postgres"
    with pg_db.connect() as c:
        assert "holdings" not in c.tables()   # dry-run không ghi gì
    report = copy_sqlite_to_postgres(pg_db, paths)
    assert report.counts == dry.counts
    p = PortfolioStore(pg_db)
    assert p.list() == PortfolioStore(paths["portfolio"]).list()
    assert p.rules() == PortfolioStore(paths["portfolio"]).rules()
    new = p.add_rule("HPG", "below_ema", None)   # bộ đếm id đã đặt lại sau khi chép
    assert new.id == max(r.id for r in p.rules()["HPG"][:-1]) + 1
    b = BillingStore(pg_db, now=lambda: NOW)
    assert b.subscription("admin")["end"] == "2026-12-11"
    assert b.create_order("admin", MONTH, "sandbox").code == 202611120002
    assert ScanStore(pg_db).scan()["rows"] == [{"symbol": "HPG", "as_of": "2026-11-12"}]
    with pytest.raises(MigrateError, match="đã có dữ liệu"):
        copy_sqlite_to_postgres(pg_db, paths)


def test_chep_chi_nhan_dich_postgres(tmp_path):
    with pytest.raises(MigrateError):
        copy_sqlite_to_postgres(Database.sqlite(tmp_path / "x.db"), {})


def test_api_tren_postgres(tmp_path, pg_db):
    """Đặt WYCKOFF_DATABASE_URL: mọi phần dữ liệu của API nằm trong Postgres, không tạo file SQLite."""
    from fastapi.testclient import TestClient

    from tests.conftest import PG_TEST_URL
    from wyckoff.web.app import Settings, create_app

    s = Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=PG_TEST_URL,
                 portfolio_db=str(tmp_path / "p.db"), scanner_db=str(tmp_path / "s.db"),
                 auth_db=str(tmp_path / "a.db"), billing_db=str(tmp_path / "b.db"))
    client = TestClient(create_app(s))
    assert client.post("/api/filters", json={"name": "Lọc", "filters": {}}).status_code == 201
    order = client.post("/api/orders", json={"plan_id": "day", "confirm": True}).json()
    assert client.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True}).json()["status"] == "paid"
    assert client.get("/api/subscription").json()["days_left"] == 1   # gói ngày: còn hôm nay
    assert [f["name"] for f in client.get("/api/filters").json()] == ["Lọc"]
    assert client.get("/api/portfolio").status_code == 200
    assert not list(tmp_path.glob("*.db"))
    with pg_db.connect() as c:
        assert {"holdings", "filters", "orders", "schema_version"} <= c.tables()


def test_tai_khoan_va_tach_du_lieu(any_db):
    """#34 trên cả hai loại database: đăng ký, xác minh, đặt lại mật khẩu; danh mục, bộ lọc theo người dùng."""
    from wyckoff.web.auth import Auth, hash_password
    auth = Auth("admin", hash_password("mat-khau-admin-dai", n=2 ** 4), any_db, hash_cost=2 ** 4)
    code = auth.create_invite(max_uses=2)
    lan, existed = auth.signup("lan@vidu.vn", "mat-khau-cua-lan", code)
    assert not existed and lan.status == "pending" and auth.login("lan@vidu.vn", "mat-khau-cua-lan") is None
    assert auth.verify_email(auth.issue_token(lan, "verify")).active
    token = auth.login("lan@vidu.vn", "mat-khau-cua-lan")
    assert auth.session_account(token).login == "lan@vidu.vn"
    assert auth.signup("LAN@vidu.vn", "mat-khau-khac-han", code)[1] is True
    assert auth.reset_password(auth.issue_token(lan, "reset"), "mat-khau-moi-cua-lan").login == "lan@vidu.vn"
    assert auth.session_account(token) is None                         # phiên cũ bị đăng xuất
    a, b = PortfolioStore(any_db, "admin"), PortfolioStore(any_db, "lan@vidu.vn")
    a.add(Holding("HPG", 100, 22.75, "2026-01-02"))
    b.add(Holding("HPG", 5, 20.0, "2026-01-02"))
    rule = a.add_rule("HPG", "profit_pct", 10.0, "profit")
    assert not b.delete_rule(rule.id) and b.rule(rule.id) is None and b.rules() == {}
    assert [h.quantity for h in a.list()] == [100] and [h.quantity for h in b.list()] == [5]
    sa, sb = ScanStore(any_db, "admin"), ScanStore(any_db, "lan@vidu.vn")
    f = sa.add_filter("Lọc", {})
    sb.add_filter("Lọc", {})
    assert not sb.delete_filter(f.id) and [x.name for x in sa.filters()] == ["Lọc"]
