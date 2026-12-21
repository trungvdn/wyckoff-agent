"""Lớp database Postgres (#39, #49): store, migration, khóa ghi, chép file SQLite cũ sang Postgres.

Postgres lấy từ fixture `db` / `db_url` trong conftest.py (WYCKOFF_TEST_DATABASE_URL hoặc container Docker tạm).
"""
from __future__ import annotations

import sqlite3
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


def test_database_url_va_mo_ta_khong_lo_mat_khau():
    db = Database.from_url("postgresql://wyckoff:bi-mat@db:5432/wyckoff")
    assert "bi-mat" not in db.describe() and "***@db:5432" in db.describe()
    for bad in ("mysql://x", "sqlite:///data/x.db", ""):
        with pytest.raises(DatabaseConfigError):
            open_database(bad)
    url = "postgresql://u:p@db:5432/x"
    assert open_database(url) is open_database(url)   # một pool cho mọi store của tiến trình


def test_danh_muc_va_quy_tac(db):
    s = PortfolioStore(db)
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


def test_quet_va_bo_loc(db):
    s = ScanStore(db)
    rows = [{"symbol": "HPG", "as_of": "2026-11-12", "close": 22.75}, {"symbol": "FPT", "as_of": "2026-11-12"}]
    assert s.save_scan(rows, [{"symbol": "X", "reason": "lỗi"}], started="a", finished="b", universe=3) == "2026-11-12"
    s.save_scan(rows[:1], [], started="c", finished="d", universe=1)   # quét lại cùng phiên: thay lượt cũ
    data = s.scan()
    assert s.sessions() == ["2026-11-12"] and data["rows"] == rows[:1] and data["universe"] == 1
    s.save_scan(rows, [], started="e", finished="f", universe=2)
    assert [r["symbol"] for r in s.scan(symbols=("HPG", "VNM"))["rows"]] == ["HPG"]   # chỉ đọc dòng của các mã hỏi
    assert s.scan(symbols=())["rows"] == [] and len(s.scan()["rows"]) == 2
    b = s.add_filter("bộ lọc b", {"stage": "Markup"})
    a = s.add_filter("Bộ lọc A", {})
    with pytest.raises(DuplicateFilter):
        s.add_filter("bộ lọc b", {})
    assert [f.name for f in s.filters()] == ["Bộ lọc A", "bộ lọc b"]   # không phân biệt hoa thường
    with pytest.raises(DuplicateFilter):
        s.update_filter(a.id, "bộ lọc b", {})
    assert s.update_filter(a.id, "C", {"x": 1}).filters == {"x": 1}
    assert s.delete_filter(b.id) and s.update_filter(b.id, "D", {}) is None


def test_phien_dang_nhap(db):
    auth = Auth("trung", hash_password("mat-khau-thu-nghiem", n=2 ** 4), db)
    token = auth.login("trung", "mat-khau-thu-nghiem")
    assert token and auth.valid(token)
    auth.logout(token)
    assert not auth.valid(token)


def test_goi_dang_ky_ma_don_lon_hon_int32(db):
    store = BillingStore(db, now=lambda: NOW)
    gw = SandboxGateway()
    order = store.create_order("admin", MONTH, gw.name)
    assert order.code == 202611120001 > 2 ** 31
    notice = gw.parse_webhook(gw.paid_notice(order))
    assert store.apply_payment(gw.name, notice.order_code, notice.amount, notice.reference) == "credited"
    assert store.apply_payment(gw.name, notice.order_code, notice.amount, notice.reference) == "duplicate"
    assert store.subscription("admin")["end"] == "2026-12-11"
    inv = store.invoice("admin", store.order("admin", order.id).invoice_id)
    assert (inv.number, inv.amount, inv.end) == ("HD-2026-000001", 199_000, "2026-12-11")


def test_thong_bao_dong_thoi_chi_cong_han_mot_lan(db):
    store = BillingStore(db, now=lambda: NOW)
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


def test_migration_chay_mot_lan_va_ghi_phien_ban(db):
    PortfolioStore(db).list()
    PortfolioStore(db).list()
    with db.connect() as c:
        rows = c.execute("SELECT area, version FROM schema_version ORDER BY area, version").fetchall()
    assert [tuple(r) for r in rows] == [("portfolio", v) for v in range(1, 17)]


# ------------------------------------------------------------------ chép SQLite sang Postgres

def _old_sqlite_files(tmp_path) -> dict[str, str]:
    """File SQLite như trước #34/#49: danh mục một người dùng (chưa có cột side, sufficient, alerts_enabled),
    bộ lọc, kết quả quét, gói đăng ký, đồng ý điều khoản, phiên cũ."""
    paths = {a: str(tmp_path / f"{a}.db") for a in ("portfolio", "scanner", "auth", "billing", "legal")}
    with sqlite3.connect(paths["portfolio"]) as c:
        c.execute("CREATE TABLE holdings (symbol TEXT PRIMARY KEY, quantity INTEGER NOT NULL, cost REAL NOT NULL, bought_on TEXT NOT NULL)")
        c.execute("INSERT INTO holdings VALUES ('HPG', 100, 22.75, '2026-01-02')")
        c.execute("CREATE TABLE rules (id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, kind TEXT NOT NULL, value REAL)")
        c.executemany("INSERT INTO rules VALUES (?, ?, ?, ?)", [(3, "HPG", "profit_pct", 10.0), (5, "HPG", "below_sma", None)])
        c.execute("CREATE TABLE alert_log (id INTEGER PRIMARY KEY, sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, as_of TEXT, message TEXT NOT NULL)")
        c.execute("INSERT INTO alert_log (as_of, message) VALUES (NULL, 'tin')")
    with sqlite3.connect(paths["scanner"]) as c:
        c.execute("CREATE TABLE scans (as_of TEXT PRIMARY KEY, started TEXT NOT NULL, finished TEXT NOT NULL, universe INTEGER NOT NULL, failed TEXT NOT NULL)")
        c.execute("INSERT INTO scans VALUES ('2026-11-12', 'a', 'b', 1, '[]')")
        c.execute("CREATE TABLE scan_rows (as_of TEXT NOT NULL, symbol TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (as_of, symbol))")
        c.execute("""INSERT INTO scan_rows VALUES ('2026-11-12', 'HPG', '{"symbol": "HPG", "as_of": "2026-11-12"}')""")
        c.execute("CREATE TABLE filters (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, filters TEXT NOT NULL, updated TEXT NOT NULL)")
        c.execute("""INSERT INTO filters VALUES (4, 'Lọc', '{"a": 1}', '2026-11-10T09:00:00')""")
    with sqlite3.connect(paths["auth"]) as c:
        c.execute("CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, cred TEXT NOT NULL, created REAL NOT NULL, expires REAL NOT NULL)")
        c.execute("INSERT INTO sessions VALUES ('abc', 'cred', 1.0, 2.0)")
    with sqlite3.connect(paths["billing"]) as c:
        c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, created TEXT NOT NULL)")
        c.execute("INSERT INTO users VALUES (1, 'admin', '2026-11-12T14:00:00+07:00')")
        c.execute('CREATE TABLE periods (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, order_id INTEGER UNIQUE, plan_id TEXT NOT NULL, '
                  'plan_name TEXT NOT NULL, start TEXT NOT NULL, "end" TEXT NOT NULL, source TEXT NOT NULL, created TEXT NOT NULL)')
        c.execute("INSERT INTO periods VALUES (1, 1, NULL, 'month', 'Gói tháng', '2026-11-12', '2026-12-11', 'manual', 'x')")
    with sqlite3.connect(paths["legal"]) as c:
        c.execute("CREATE TABLE consents (id INTEGER PRIMARY KEY, username TEXT NOT NULL, doc TEXT NOT NULL, version INTEGER NOT NULL, "
                  "accepted_at TEXT NOT NULL, UNIQUE (username, doc, version))")
        c.execute("INSERT INTO consents VALUES (1, 'admin', 'dieu-khoan', 1, 'x')")
    return paths


def test_chep_sqlite_sang_postgres(tmp_path, db):
    paths = _old_sqlite_files(tmp_path)
    dry = copy_sqlite_to_postgres(db, paths, dry_run=True, owner="admin")
    assert dry.counts["rules"] == 2 and dry.counts["users"] == 1 and dry.counts["filters"] == 1 and dry.skipped == []
    with db.connect() as c:
        assert "holdings" not in c.tables()   # dry-run không ghi gì
    report = copy_sqlite_to_postgres(db, paths, owner="admin")
    assert report.counts == dry.counts
    p = PortfolioStore(db, "admin")
    assert p.list() == [Holding("HPG", 100, 22.75, "2026-01-02", True)]   # cột thiếu được điền như migration
    assert [(r.id, r.side, r.sufficient) for r in p.rules()["HPG"]] == [(3, "profit", False), (5, "loss", False)]
    assert p.add_rule("HPG", "below_ema", None).id == 6                    # bộ đếm id đã đặt lại
    assert p.alert_log() == [(None, "tin")]
    assert PortfolioStore(db, "lan@vidu.vn").list() == []                  # dữ liệu cũ chỉ thuộc về admin
    s = ScanStore(db, "admin")
    assert s.scan()["rows"] == [{"symbol": "HPG", "as_of": "2026-11-12"}]
    assert [(f.id, f.name, f.filters) for f in s.filters()] == [(4, "Lọc", {"a": 1})]
    assert s.add_filter("Mới", {}).id == 5
    assert BillingStore(db, now=lambda: NOW).subscription("admin")["end"] == "2026-12-11"
    with pytest.raises(MigrateError, match="đã có dữ liệu"):
        copy_sqlite_to_postgres(db, paths, owner="admin")
    for path in paths.values():   # file SQLite chỉ được đọc
        with sqlite3.connect(path) as c:
            assert "schema_version" not in {r[0] for r in c.execute("SELECT name FROM sqlite_master")}


def test_chep_bo_qua_file_khong_co(tmp_path, db):
    report = copy_sqlite_to_postgres(db, {"portfolio": str(tmp_path / "khong-co.db")})
    assert report.skipped == ["portfolio"] and report.counts == {}
    with pytest.raises(MigrateError):
        copy_sqlite_to_postgres(db, {"la": str(tmp_path / "x.db")})


def test_api_tren_postgres(tmp_path, db, db_url):
    """Mọi phần dữ liệu của API nằm trong Postgres, không tạo file nào trong thư mục làm việc."""
    from fastapi.testclient import TestClient

    from wyckoff.web.app import Settings, create_app

    s = Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=db_url)
    client = TestClient(create_app(s))
    assert client.post("/api/filters", json={"name": "Lọc", "filters": {}}).status_code == 201
    order = client.post("/api/orders", json={"plan_id": "month", "confirm": True}).json()
    assert client.post(f"/api/orders/{order['id']}/simulate-paid", json={"confirm": True}).json()["status"] == "paid"
    assert client.get("/api/subscription").json()["days_left"] == 30   # gói tháng: tính cả hôm nay
    assert [f["name"] for f in client.get("/api/filters").json()] == ["Lọc"]
    assert client.get("/api/portfolio").status_code == 200
    assert not list(tmp_path.glob("*.db"))
    with db.connect() as c:
        assert {"user_holdings", "user_filters", "orders", "schema_version"} <= c.tables()


def test_create_app_can_postgres(tmp_path):
    from wyckoff.web.app import Settings, create_app

    with pytest.raises(DatabaseConfigError, match="WYCKOFF_DATABASE_URL"):
        create_app(Settings(no_llm=True, no_market=True, out_dir=str(tmp_path), database_url=""))


def test_tai_khoan_va_tach_du_lieu(db):
    """#34: đăng ký, xác minh, đặt lại mật khẩu; danh mục, bộ lọc theo người dùng."""
    from wyckoff.web.auth import Auth, hash_password
    auth = Auth("admin", hash_password("mat-khau-admin-dai", n=2 ** 4), db, hash_cost=2 ** 4)
    code = auth.create_invite(max_uses=2)
    lan, existed = auth.signup("lan@vidu.vn", "mat-khau-cua-lan", code)
    assert not existed and lan.status == "pending" and auth.login("lan@vidu.vn", "mat-khau-cua-lan") is None
    assert auth.verify_email(auth.issue_token(lan, "verify")).active
    token = auth.login("lan@vidu.vn", "mat-khau-cua-lan")
    assert auth.session_account(token).login == "lan@vidu.vn"
    assert auth.signup("LAN@vidu.vn", "mat-khau-khac-han", code)[1] is True
    assert auth.reset_password(auth.issue_token(lan, "reset"), "mat-khau-moi-cua-lan").login == "lan@vidu.vn"
    assert auth.session_account(token) is None                         # phiên cũ bị đăng xuất
    a, b = PortfolioStore(db, "admin"), PortfolioStore(db, "lan@vidu.vn")
    a.add(Holding("HPG", 100, 22.75, "2026-01-02"))
    b.add(Holding("HPG", 5, 20.0, "2026-01-02"))
    rule = a.add_rule("HPG", "profit_pct", 10.0, "profit")
    assert not b.delete_rule(rule.id) and b.rule(rule.id) is None and b.rules() == {}
    assert [h.quantity for h in a.list()] == [100] and [h.quantity for h in b.list()] == [5]
    sa, sb = ScanStore(db, "admin"), ScanStore(db, "lan@vidu.vn")
    f = sa.add_filter("Lọc", {})
    sb.add_filter("Lọc", {})
    assert not sb.delete_filter(f.id) and [x.name for x in sa.filters()] == ["Lọc"]
