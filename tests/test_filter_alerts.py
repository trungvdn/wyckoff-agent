"""Báo ở chuông khi bộ lọc đã lưu có mã mới khớp (wyckoff/filter_alerts.py, docs/screener.md#báo-ở-chuông). Không gọi mạng."""
from __future__ import annotations

import importlib.util
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import make, new_user
from tests.test_auth import HASH, USER
from wyckoff.filter_alerts import FilterAlertStore, compare, check_filters, load_pair, notify_all
from wyckoff.fundamentals import Fundamental
from wyckoff.notifications import NotificationStore
from wyckoff.scan_filter import FilterContext, normalize
from wyckoff.scanner import ScanStore

NOW = datetime(2026, 12, 25, 16, 19, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
DAY, PREV = "2026-12-25", "2026-12-24"
LIQUID = {"v": 2, "conds": [{"id": "value20", "min": 5, "max": None}]}
MARKUP = {"v": 2, "conds": [{"id": "stage_group", "in": ["Markup"]}]}
MINE = {"v": 2, "conds": [{"id": "watched"}, {"id": "not_held"}]}


def row(symbol: str, value20: float, stage: str = "Markup", day: str = DAY) -> dict:
    return {"symbol": symbol, "as_of": day, "close": 20.0, "value20": value20, "stage_group": stage, "events": []}


def save(scans: ScanStore, day: str, rows: list[tuple], engine: str = "e1") -> None:
    scans.save_scan([row(s, v, *rest, day=day) for s, v, *rest in rows], [], started=f"{day}T16:15:00", finished=f"{day}T16:19:00", universe=len(rows), engine=engine)


@pytest.fixture
def scans(db) -> ScanStore:
    s = ScanStore(db, "lan")
    save(s, PREV, [("AAA", 9), ("BBB", 3), ("CCC", 8), ("DDD", 1, "Accumulation")])
    return s


def today(scans: ScanStore, engine: str = "e1") -> None:
    """BBB, DDD mới vượt 5 tỷ; CCC tụt; EEE mới có trong danh sách quét nên không phải mã mới khớp."""
    save(scans, DAY, [("AAA", 9), ("BBB", 6), ("CCC", 2), ("DDD", 40), ("EEE", 90)], engine)


def pair(scans: ScanStore, funds=None):
    return load_pair(scans, {}, [], funds or {})


def bell(scans: ScanStore, user: str = "lan") -> list[dict]:
    return NotificationStore(scans.db, user).list("risk")["items"]


def check(scans: ScanStore, ctx: FilterContext = FilterContext(), **kw) -> list[dict]:
    return check_filters(FilterAlertStore(scans), pair(scans), lambda: ctx, NOW, **kw)


def test_so_hai_luot_quet(scans):
    assert pair(scans) is None                                           # mới có một lượt quét
    today(scans)
    m = compare(pair(scans), normalize(LIQUID), FilterContext())
    assert m.entered == ["DDD", "BBB"] and m.left == ["CCC"] and m.count == 4   # GTGD lớn trước; EEE vẫn được đếm
    mine = compare(pair(scans), normalize({"conds": [*LIQUID["conds"], *MINE["conds"]]}), FilterContext(watched={"AAA", "BBB", "DDD"}, held={"DDD"}))
    assert mine.entered == ["BBB"] and mine.count == 2


def test_khac_bo_quy_tac_thi_chi_so_bo_loc_khong_dung_wyckoff(scans):
    today(scans, "e2")
    p = pair(scans)
    assert not p.same_rules
    assert compare(p, normalize(MARKUP), FilterContext()) is None
    assert compare(p, normalize(LIQUID), FilterContext()).entered == ["DDD", "BBB"]
    save(scans, PREV, [("AAA", 9)], "")
    save(scans, DAY, [("AAA", 9)], "")                                   # lượt quét cũ không ghi bộ quy tắc
    assert not pair(scans).same_rules


def test_von_hoa_tinh_nhu_tren_trang(scans):
    today(scans)
    r = next(r for r in pair(scans, {"AAA": Fundamental("AAA", 1_000_000_000, "", None, "", DAY)}).rows if r["symbol"] == "AAA")
    assert r["cap"] == 20_000.0 and r["turnover_pct"] == 0.045 and r["sector"] == "other" and r["exchange"] is None


def test_moi_phien_mot_tin(scans):
    alerts = FilterAlertStore(scans)
    f = scans.add_filter("Thanh khoản", LIQUID)
    off = scans.add_filter("Không báo", LIQUID)
    assert alerts.set(f.id, True) and set(alerts.enabled()) == {f.id}
    today(scans)
    assert [n["title"] for n in check(scans, dry_run=True)] == ["“Thanh khoản”: 2 mã mới khớp"] and bell(scans) == []
    assert len(check(scans)) == 1 and check(scans) == []                 # chạy lại không ghi thêm
    n = bell(scans)[0]
    assert n["kind"] == "screener_match" and n["link"] == f"/loc-co-phieu?bo-loc={f.id}" and n["severity"] is None
    assert n["body"] == "Phiên 25/12/2026 so với phiên 24/12/2026: DDD, BBB mới khớp, 1 mã không còn khớp. Bộ lọc đang khớp 4 mã."
    data = NotificationStore(scans.db, "lan").get(n["id"]).data
    assert data["entered"] == ["DDD", "BBB"] and data["left"] == ["CCC"] and data["filter_id"] == f.id
    assert off.id not in alerts.enabled()


def test_khong_co_ma_moi_thi_khong_co_tin(scans):
    f = scans.add_filter("Thanh khoản", LIQUID)
    FilterAlertStore(scans).set(f.id, True)
    save(scans, DAY, [("AAA", 9), ("BBB", 3), ("CCC", 2)])                # chỉ có mã rời danh sách
    assert check(scans) == [] and bell(scans) == []


def test_nhieu_ma_thi_rut_gon(scans):
    f = scans.add_filter("Nhiều", LIQUID)
    FilterAlertStore(scans).set(f.id, True)
    names = [f"M{i:02d}" for i in range(70)]
    save(scans, PREV, [(s, 1) for s in names])
    save(scans, DAY, [(s, 100 - i) for i, s in enumerate(names)])
    assert len(check(scans)) == 1
    n = bell(scans)[0]
    assert "M00, M01, M02, M03, M04, M05, M06, M07 và 62 mã khác mới khớp" in n["body"]
    data = NotificationStore(scans.db, "lan").get(n["id"]).data
    assert len(data["entered"]) == 60 and data["entered_n"] == 70


def test_phien_da_thay_tren_trang_thi_khong_bao(scans):
    """Bật sau khi lượt quét của phiên đã có: người dùng vừa xem danh sách đó, chỉ báo từ phiên sau."""
    today(scans)
    f = scans.add_filter("Thanh khoản", LIQUID)
    alerts = FilterAlertStore(scans)
    alerts.set(f.id, True)
    assert alerts.enabled() == {f.id: DAY} and check(scans) == []
    save(scans, "2026-12-28", [("AAA", 9), ("BBB", 6), ("CCC", 7), ("DDD", 40)])
    assert len(check(scans)) == 1 and "CCC mới khớp" in bell(scans)[0]["body"]


def test_moi_nguoi_mot_kho_va_xoa_bo_loc(scans):
    f = scans.add_filter("Của Lan", LIQUID)
    other = FilterAlertStore(scans).for_user("minh")
    assert not other.set(f.id, True) and FilterAlertStore(scans).enabled() == {}
    FilterAlertStore(scans).set(f.id, True)
    assert other.enabled() == {} and not other.set(f.id, False) and FilterAlertStore(scans).users() == ["lan"]
    scans.delete_filter(f.id)
    assert FilterAlertStore(scans).users() == []


def test_mot_tai_khoan_loi_khong_dung_tai_khoan_khac(scans, caplog):
    for user in ("an", "lan", "minh", "hoa"):
        mine = scans.for_user(user)
        FilterAlertStore(mine).set(mine.add_filter("Thanh khoản", LIQUID).id, True)
    today(scans)

    def ctx(user: str) -> FilterContext:
        if user == "lan":
            raise RuntimeError("lỗi đọc danh mục")
        return FilterContext()

    def allows(user: str) -> bool:
        if user == "an":
            raise RuntimeError("lỗi đọc gói")
        return user != "hoa"

    caplog.set_level("ERROR")
    sent, errors = notify_all(FilterAlertStore(scans), pair(scans), allows, ctx, NOW)
    assert "RuntimeError ở test_filter_alerts.py:" in caplog.text and "lỗi đọc danh mục" not in caplog.text
    assert errors == 2 and list(sent) == ["minh"] and len(bell(scans, "minh")) == 1
    assert bell(scans) == [] and bell(scans, "hoa") == []
    assert set(FilterAlertStore(scans).users()) == {"an", "lan", "minh", "hoa"}   # gói hết hạn: công tắc giữ nguyên


# ------------------------------------------------------------------ API

def test_api_bat_tat(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "a@example.com", plan="month")
    plain = c.post("/api/filters", json={"name": "Cũ", "filters": LIQUID}).json()
    f = c.post("/api/filters", json={"name": "Mới", "filters": LIQUID, "notify": True}).json()
    assert plain["notify"] is False and f["notify"] is True
    assert {x["name"]: x["notify"] for x in c.get("/api/filters").json()} == {"Cũ": False, "Mới": True}
    url = f"/api/filters/{f['id']}"
    assert c.put(url, json={"name": "Mới", "filters": MARKUP}).json()["notify"] is True       # không gửi thì giữ nguyên
    assert c.put(url, json={"name": "Mới", "filters": MARKUP, "notify": False}).json()["notify"] is False
    assert c.put(f"{url}/notify", json={"notify": True}).json() == {"id": f["id"], "notify": True}
    assert c.put(f"{url}/notify", json={}).status_code == 422
    c.post("/api/auth/logout")
    assert c.put(f"{url}/notify", json={"notify": True}).status_code == 401
    new_user(c, mailer, "b@example.com")
    assert c.put(f"{url}/notify", json={"notify": True}).status_code == 403                   # gói không mở Lọc cổ phiếu
    c.post("/api/auth/logout")
    new_user(c, mailer, "d@example.com", plan="month")
    assert c.put(f"{url}/notify", json={"notify": False}).status_code == 404                  # bộ lọc của người khác


# ------------------------------------------------------------------ job sau lượt quét

@pytest.fixture
def script():
    spec = importlib.util.spec_from_file_location("scan_market", Path(__file__).resolve().parents[1] / "scripts" / "scan_market.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_job_bao_sau_khi_luu(script, tmp_path, monkeypatch, pg_env, db, capsys):
    monkeypatch.setenv("WYCKOFF_CACHE_DIR", str(tmp_path))
    monkeypatch.setenv("WYCKOFF_NO_MARKET", "1")
    monkeypatch.setenv("WYCKOFF_AUTH_USER", USER)
    monkeypatch.setenv("WYCKOFF_AUTH_PASSWORD_HASH", HASH)
    scans = ScanStore(db, USER, USER)
    save(scans, PREV, [("AAA", 9), ("BBB", 3)])
    alerts = FilterAlertStore(scans)
    alerts.set(scans.add_filter("Thanh khoản", LIQUID).id, True)
    gone = scans.for_user("nguoi-la@example.com")                        # tài khoản không còn: bỏ qua
    FilterAlertStore(gone).set(gone.add_filter("Lạ", LIQUID).id, True)
    rows = [row("AAA", 9), row("BBB", 6)]
    monkeypatch.setattr(script, "scan_runner", lambda *a, **k: lambda progress: (["AAA", "BBB"], None, None))
    monkeypatch.setattr(script, "run_scan", lambda *a, **k: (rows, []))
    assert script.run_once(script.parse_args(["--symbols", "AAA,BBB", "--no-update"])) == 0
    assert bell(scans, USER) == []                                       # quét vài mã thì không báo
    assert script.run_once(script.parse_args(["--notify-only", "--dry-run"])) == 0
    out = capsys.readouterr().out
    assert "== Tài khoản 1 ==\n“Thanh khoản”: 1 mã mới khớp" in out and USER not in out and bell(scans, USER) == []
    assert script.run_once(script.parse_args(["--no-update"])) == 0
    assert [n["title"] for n in bell(scans, USER)] == ["“Thanh khoản”: 1 mã mới khớp"] and bell(scans, "nguoi-la@example.com") == []
    assert "phiên 2026-12-25: 1 tin ở 1 tài khoản" in capsys.readouterr().out


def test_loi_chuong_khong_mat_luot_quet(script, tmp_path, monkeypatch, pg_env, db, capsys):
    monkeypatch.setenv("WYCKOFF_CACHE_DIR", str(tmp_path))
    monkeypatch.setenv("WYCKOFF_AUTH_USER", "")
    monkeypatch.setattr(script, "scan_runner", lambda *a, **k: lambda progress: (["AAA"], None, None))
    monkeypatch.setattr(script, "run_scan", lambda *a, **k: ([row("AAA", 9)], []))

    def broken(*a, **k):
        raise RuntimeError("hỏng")
    monkeypatch.setattr(script, "notify_filters", broken)
    assert script.run_once(script.parse_args(["--no-update"])) == 1
    assert ScanStore(db).sessions() == [DAY] and "không báo được chuông" in capsys.readouterr().err


def test_tin_khong_co_du_lieu_danh_muc(scans):
    """Điều kiện Bỏ mã đang giữ đọc danh mục, nhưng tin không nói mã nào đang giữ."""
    f = scans.add_filter("Của tôi", {"v": 2, "conds": [*LIQUID["conds"], {"id": "not_held"}]})
    FilterAlertStore(scans).set(f.id, True)
    today(scans)
    out = check(scans, FilterContext(held={"DDD"}))
    assert "DDD" not in json.dumps(out, ensure_ascii=False)
