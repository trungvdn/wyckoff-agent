"""Đầu tư giả lập bước 6 (#85): quy tắc bán và nhãn chốt, cảnh báo một lần mỗi lần nắm giữ, xuất CSV, sự kiện đo lường."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from tests.test_accounts import new_user
from tests.test_alert_channels import _link, site  # noqa: F401  (fixture dùng lại)
from tests.test_auth import USER
from tests.test_forward_alerts import _env, _job
from tests.test_paper_api import client
from wyckoff.alerts import Sections, format_message, paper_lines
from wyckoff.forward_test import PRICE_KINDS
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.indicators.ticks import round_to_tick, tick_size
from wyckoff.paper.exits import rule_rows, with_trigger
from wyckoff.paper.rules import to_vnd
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig, load_paper_config
from wyckoff.paper.store import MAX_RULES, PaperStore
from wyckoff.portfolio import Rule

CFG = PaperConfig()
BUY_DAY = date(2023, 3, 1)       # DEMO có dữ liệu từ trước ngày này
LOSS = Rule(0, "DEMO", "loss_pct", 0.1, "loss")
PROFIT = Rule(0, "DEMO", "profit_pct", 0.1, "profit")


def at(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def hold(store: PaperStore, symbol: str = "DEMO", day: date = BUY_DAY, price: float = 60.0, qty: int = 100,
         side: str = "buy") -> None:
    """Một lệnh khớp hết ở `price` trong phiên `day` (đặt trước giờ mở cửa, nến phút giả)."""
    store.place(symbol, "HOSE", side, "LO", price, qty, ref_k=price, now=at(day, 8, 30))
    bars = [MinuteBar(at(day, 9, 15) + timedelta(minutes=i), price, price, price, price, 1_000_000) for i in range(3)]
    store.settle_session(day, symbol, bars, now=at(day, 15, 30))


@pytest.fixture
def store(db):
    return PaperStore(db, "lan", CFG, load_holidays())


# ------------------------------------------------------------------ store

def test_them_quy_tac_trung_thi_giu_cu_qua_toi_da_thi_bao_loi(store):
    now = at(date(2026, 11, 23), 9, 0)
    a = store.add_rule(LOSS, now)
    assert store.add_rule(LOSS, now).id == a.id and len(store.rules(now)) == 1
    for i in range(MAX_RULES - 1):
        store.add_rule(Rule(0, "DEMO", "loss_pct", 1.0 + i, "loss"), now)
    with pytest.raises(ValueError, match="Tối đa"):
        store.add_rule(PROFIT, now)
    assert store.add_rule(PROFIT.__class__(0, "HPG", "profit_pct", 5.0, "profit"), now).symbol == "HPG"   # mã khác


def test_quy_tac_tach_nguoi_dung_va_dat_lai_von_thi_trong(store):
    now = at(date(2026, 11, 23), 9, 0)
    r = store.add_rule(LOSS, now)
    other = store.for_user("minh")
    assert other.rules(now) == [] and other.delete_rule(r.id) is False
    assert len(store.rules(now)) == 1
    store.reset(now)
    assert store.rules(now) == []


def test_vi_the_nho_phien_mo_lan_nam_giu_hien_tai(store):
    hold(store)
    later = at(date(2023, 3, 10), 10, 0)
    assert store.balance(later).positions["DEMO"].opened == "2023-03-01"
    hold(store, day=date(2023, 3, 13), side="sell")                  # bán hết
    hold(store, day=date(2023, 3, 15))                               # mua lại: lần nắm giữ mới
    assert store.balance(at(date(2023, 3, 20), 10, 0)).positions["DEMO"].opened == "2023-03-15"


def test_su_kien_moi_ngay_mot_dong_khong_ma_so_tien(store):
    now = at(date(2026, 11, 23), 9, 0)
    store.log_event("open", now)
    store.log_event("open", now + timedelta(hours=2))
    store.log_event("order", now)
    with pytest.raises(ValueError):
        store.log_event("buy_hpg", now)
    with store.db.connect() as c:
        rows = c.execute("SELECT * FROM paper_events ORDER BY kind").fetchall()
    assert [tuple(r) for r in rows] == [("lan", "2026-11-23", "open"), ("lan", "2026-11-23", "order")]


def test_danh_dau_da_bao_theo_lan_nam_giu(store):
    now = at(date(2026, 11, 23), 9, 0)
    acc = store.account(now)
    r = store.add_rule(LOSS, now)
    store.mark_alerted(acc.id, [(r.id, "2023-03-01")], now.date())
    store.mark_alerted(acc.id, [(r.id, "2023-03-01")], now.date())     # lặp không lỗi
    assert store.alerted(acc.id) == {(r.id, "2023-03-01")}
    assert store.for_user("minh").alerted(acc.id) == set()


# ------------------------------------------------------------------ chấm quy tắc

def test_chua_giu_co_phieu_thi_quy_tac_chua_dat(store):
    res = rule_rows(None, [LOSS], [], [], (50, 200))
    assert res["held"] is False and res["rules"][0]["met"] is False and not res["exit"]["loss"]["ready"]


@pytest.mark.parametrize("kind,threshold,exchange,trigger", [
    ("profit_pct", 51.16, "HOSE", 51.2), ("loss_pct", 51.16, "HOSE", 51.1), ("trailing_pct", 9.996, "HOSE", 9.99),
    ("close_below", 51.1, "HOSE", 51.0), ("below_sma_fast", 10.0, "HOSE", 9.99), ("profit_pct", 49.97, "HOSE", 50.0),
    ("loss_pct", 20.04, "HNX", 20.0), ("profit_pct", 20.04, "UPCOM", 20.1),
])
def test_muc_kich_hoat_lam_tron_theo_buoc_gia(kind, threshold, exchange, trigger):
    row = with_trigger({"kind": kind, "threshold": threshold, "now_type": "price"}, exchange)
    assert row["trigger"] == trigger and row["threshold"] == threshold     # số gốc giữ nguyên để chấm đạt, gần đạt


def test_muc_kich_hoat_khong_lam_tron_khi_thieu_san_hoac_khong_phai_gia():
    assert with_trigger({"kind": "loss_pct", "threshold": 51.16, "now_type": "pct"}, None)["trigger"] is None
    assert with_trigger({"kind": "held_sessions", "threshold": 20, "now_type": "sessions"}, "HOSE")["trigger"] is None
    assert with_trigger({"kind": "loss_pct", "threshold": None, "now_type": "pct"}, "HOSE")["trigger_mode"] is None


def test_quy_tac_dat_thi_co_nhan_chot(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    db = c.app.state.billing.db
    hold(PaperStore(db, "lan@vidu.vn", load_paper_config(), load_holidays()), qty=1300)
    for body in ({"symbol": "demo", "kind": "loss_pct", "value": 0.1}, {"symbol": "DEMO", "kind": "profit_pct", "value": 0.1}):
        assert c.post("/api/paper/rules", json=body).status_code == 201
    data = c.get("/api/paper/rules/DEMO").json()
    assert data["held"] and len(data["rules"]) == 2 and data["as_of"] and data["max"] == MAX_RULES
    assert sum(r["met"] for r in data["rules"]) == 1                  # giá đi lên hoặc xuống: đúng một bên đạt
    assert data["exit"]["loss"]["ready"] != data["exit"]["profit"]["ready"]
    assert data["catalog"] and all(k["kind"] in PRICE_KINDS for g in data["catalog"] for k in g["kinds"])
    pos = c.get("/api/paper").json()["positions"][0]
    assert pos["rule_count"] == 2 and pos["exit"] == data["exit"]
    met = [r for r in data["rules"] if r["met"]]
    # Tooltip của nhãn Chốt lãi / Chốt lỗ: tên và ngưỡng của quy tắc đang đạt, không có giá vốn hay khối lượng
    assert [r["label"] for r in pos["exit_rules"] if r["met"]] == [r["label"] for r in met]
    assert set(pos["exit_rules"][0]) == {"side", "label", "met", "near", "threshold", "trigger", "threshold_text", "now_type"}
    for r in data["rules"]:     # mức kích hoạt làm tròn theo bước giá HOSE (DEMO), chiều theo điều kiện đạt
        assert r["trigger_mode"] == ("down" if r["kind"] == "loss_pct" else "up")
        assert r["trigger"] == round_to_tick(r["threshold"], "HOSE", r["trigger_mode"])
        assert to_vnd(r["trigger"]) % to_vnd(tick_size(r["trigger"])) == 0


def test_api_quy_tac_kiem_tra_dau_vao_va_tach_nguoi_dung(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    assert c.post("/api/paper/rules", json={"symbol": "DEMO", "kind": "below_ar"}).status_code == 422
    assert c.post("/api/paper/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": -5}).status_code == 422
    r = c.post("/api/paper/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 7})
    assert r.status_code == 201 and r.json()["side"] == "loss"
    data = c.get("/api/paper/rules/DEMO").json()
    assert data["held"] is False and [x["met"] for x in data["rules"]] == [False]
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/paper/rules/DEMO").json()["rules"] == []
    assert c.delete(f"/api/paper/rules/{r.json()['id']}").status_code == 404


def test_api_xem_truoc_quy_tac_chua_luu(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    q = {"symbol": "DEMO", "min_sessions": 1}
    line = c.get("/api/paper/rules/preview", params={**q, "kind": "below_sma_fast", "value": 0}).json()
    assert line["held"] is False and line["threshold"] is not None and line["note"] is None
    loss = c.get("/api/paper/rules/preview", params={**q, "kind": "loss_pct", "value": 7}).json()
    assert loss["assumed_cost"] == pytest.approx(line["now"])                      # chưa giữ: như mua ở giá đóng cửa
    assert loss["now_type"] == "pct" and loss["now"] == pytest.approx(0)
    assert loss["threshold"] == pytest.approx(loss["assumed_cost"] * 0.93, abs=0.01)
    held = c.get("/api/paper/rules/preview", params={**q, "kind": "held_sessions", "value": 20}).json()
    assert held["note"] and held["threshold"] is None and held["met"] is False      # cần ngày mua thật
    assert c.get("/api/paper/rules/preview", params={**q, "kind": "below_ar"}).status_code == 422
    assert c.get("/api/paper/rules/preview", params={**q, "kind": "loss_pct", "value": -5}).status_code == 422
    assert c.get("/api/paper/rules/DEMO").json()["rules"] == []                    # xem trước không lưu

    hold(PaperStore(c.app.state.billing.db, "lan@vidu.vn", load_paper_config(), load_holidays()), price=60.0)
    mine = c.get("/api/paper/rules/preview", params={**q, "kind": "loss_pct", "value": 7}).json()
    assert mine["held"] is True and mine["assumed_cost"] is None and mine["cost"] == pytest.approx(60.09)
    assert mine["close"] == pytest.approx(line["now"]) and mine["near_pct"] == 2.0     # để hộp tính lại ngay khi đổi %
    assert mine["threshold"] == pytest.approx(60.09 * 0.93, abs=0.01)             # giá vốn gồm phí mua 0,15%: 60,09
    # Mức hiển thị: giá hợp lệ đầu tiên chạm điều kiện (chốt lỗ làm tròn xuống), bảng bước giá cho trình duyệt
    assert mine["trigger"] == round_to_tick(mine["threshold"], "HOSE", "down") and mine["trigger_mode"] == "down"
    assert mine["tick_bands"] == [[0.0, 0.01], [10.0, 0.05], [50.0, 0.1]]
    assert line["trigger"] == round_to_tick(line["threshold"], "HOSE", "below") and line["trigger"] < line["threshold"]
    assert held["trigger"] is None and "tick_bands" not in held


# ------------------------------------------------------------------ CSV

def test_xuat_csv_so_lenh_va_lenh_khop(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    hold(PaperStore(c.app.state.billing.db, "lan@vidu.vn", load_paper_config(), load_holidays()), price=60.5)
    r = c.get("/api/paper/export/orders")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert 'filename="dau-tu-gia-lap-so-lenh-' in r.headers["content-disposition"]
    text = r.content.decode("utf-8-sig")
    assert text.splitlines()[0].startswith("Ngày đặt;Giờ đặt;Phiên;Mã")
    assert "01/03/2023;08:30;01/03/2023;DEMO;HOSE;Mua;LO;60,50;100;100;Khớp hết" in text
    fills = c.get("/api/paper/export/fills").content.decode("utf-8-sig")
    assert "01/03/2023;09:15;DEMO;Mua;100;60,50;6.050.000;9.075;0;03/03/2023 13:00" in fills
    new_user(c, mailer, "minh@vidu.vn")
    assert len(c.get("/api/paper/export/orders").content.decode("utf-8-sig").splitlines()) == 1   # chỉ dòng tiêu đề


# ------------------------------------------------------------------ cảnh báo

def test_dong_tin_chi_co_ma_quy_tac_va_ngay():
    lines = paper_lines([("HPG", "loss", "Lỗ quá 5%", "2026-11-23")])
    assert lines == ["🔴 HPG  đạt quy tắc chốt lỗ: Lỗ quá 5% · đóng cửa 23/11/2026"]
    text = format_message("2026-11-23", Sections([], [], [], [], paper=lines), [], None)
    assert "🎯 ĐẦU TƯ GIẢ LẬP" in text and "HPG" in text


def test_job_bao_mot_lan_moi_lan_nam_giu(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn")
    db = c.app.state.billing.db
    mine = PaperStore(db, USER, load_paper_config(), load_holidays()).for_user("a@vidu.vn")
    hold(mine, qty=1300)
    now = datetime.now(TZ)
    mine.add_rule(LOSS, now)
    mine.add_rule(PROFIT, now)
    _link(c, bot, 111)
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)

    assert job.run_once(dry_run=True, no_update=True) == 0
    assert "ĐẦU TƯ GIẢ LẬP" in capsys.readouterr().out and bot.box["sent"] == []
    assert mine.alerted(mine.account(now).id) == set()                  # chạy thử không đánh dấu

    assert job.run_once(dry_run=False, no_update=True) == 0
    [(chat, text)] = bot.box["sent"]
    assert chat == "111" and "ĐẦU TƯ GIẢ LẬP" in text and "DEMO  đạt quy tắc" in text
    assert "1300" not in text and "1.300" not in text and "60,00" not in text
    assert len(mine.alerted(mine.account(now).id)) == 1

    assert job.run_once(dry_run=False, no_update=True) == 0             # đã báo: không gửi lại
    assert len(bot.box["sent"]) == 1


def test_job_tat_cong_tac_thi_khong_bao_dau_tu_gia_lap(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    new_user(c, mailer, "a@vidu.vn", plan="month")   # có Danh mục: job vẫn chạy cho tài khoản này, chỉ tắt phần giả lập
    mine = PaperStore(c.app.state.billing.db, USER, load_paper_config(), load_holidays()).for_user("a@vidu.vn")
    hold(mine)
    mine.add_rule(LOSS, datetime.now(TZ))
    mine.add_rule(PROFIT, datetime.now(TZ))
    _link(c, bot, 111)
    c.put("/api/alerts/settings", json={"forward_enabled": False})
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    assert _job(monkeypatch, bot).run_once(dry_run=False, no_update=True) == 0
    assert all("ĐẦU TƯ GIẢ LẬP" not in text for _, text in bot.box["sent"])


# ------------------------------------------------------------------ số đo tuần (trang quản trị)

def test_so_do_tuan_kich_hoat_hoat_dong_quay_lai(db):
    from wyckoff.paper.metrics import weekly
    lan = PaperStore(db, "lan", CFG, load_holidays())
    minh = lan.for_user("minh")
    lan.log_event("open", at(date(2026, 11, 2), 9, 0))               # thứ Hai, tuần 02/11
    lan.log_event("order", at(date(2026, 11, 10), 9, 0))             # quay lại sau 8 ngày
    minh.log_event("open", at(date(2026, 11, 18), 9, 0))             # tuần 16/11
    hold(lan, day=date(2026, 11, 3), price=27.0)                     # lệnh khớp đầu tiên của lan
    m = weekly(db, date(2026, 11, 24), weeks=4)
    assert [w["week"] for w in m["weeks"]] == ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]
    w0, w1, w2, w3 = m["weeks"]
    assert (w0["new"], w0["activated"], w0["eligible_7"], w0["returned_7"], w0["eligible_30"]) == (1, 1, 1, 1, 0)
    assert (w2["new"], w2["eligible_7"], w2["returned_7"]) == (1, 0, 0)
    assert w1["active_30d"] == 1 and w3["active_30d"] == 2
    assert (m["opened"], m["activated"], m["activation_pct"], m["conversion"]) == (2, 1, 50.0, None)
    assert "lan" not in str(m) and "minh" not in str(m)              # chỉ số đếm, không danh sách người dùng


# ------------------------------------------------------------------ tab Quy tắc bán: sửa, xóa, trạng thái chuyển

def test_sua_xoa_quy_tac_theo_tai_khoan_va_nguoi_dung(store):
    now = at(date(2026, 11, 23), 9, 0)
    a = store.add_rule(LOSS, now)
    b = store.add_rule(Rule(0, "DEMO", "loss_pct", 5.0, "loss"), now)
    new = store.update_rule(a.id, Rule(0, "DEMO", "loss_pct", 8.0, "loss"), now)
    assert new is not None and new.id == a.id and new.value == 8.0 and new.symbol == "DEMO"
    assert [r.value for r in store.rules(now)] == [8.0, 5.0]
    with pytest.raises(ValueError, match="giống hệt"):
        store.update_rule(a.id, Rule(0, "DEMO", "loss_pct", 5.0, "loss"), now)
    other = store.for_user("minh")
    assert other.update_rule(b.id, LOSS, now) is None and other.delete_rule(b.id, now) is False
    assert store.delete_rule(b.id, now) and [r.id for r in store.rules(now)] == [a.id]


def test_tai_khoan_giai_da_dong_khong_them_sua_xoa(store):
    now = at(date(2026, 11, 23), 9, 0)
    store.open_contest_account(42, 100_000_000, now)
    mine = store.in_contest(42, date(2026, 12, 31))
    r = mine.add_rule(LOSS, now)
    assert store.rules(now) == [] and store.delete_rule(r.id, now) is False     # tài khoản tập luyện không thấy
    store.close_contest(42, now)
    from wyckoff.paper.store import AccountClosed
    with pytest.raises(AccountClosed):
        mine.update_rule(r.id, PROFIT, now)
    with pytest.raises(AccountClosed):
        mine.delete_rule(r.id, now)
    with pytest.raises(AccountClosed):
        mine.add_rule(PROFIT, now)
    assert [x.id for x in mine.rules(now)] == [r.id]


def _risk(store: PaperStore) -> list[tuple[str, str]]:
    with store.db.connect() as c:
        rows = c.execute("SELECT kind, dedupe_key FROM user_notifications WHERE user_key = ? AND category = 'risk' "
                         "ORDER BY id", (store.user,)).fetchall()
    return [(r[0], r[1]) for r in rows]


def test_thong_bao_chi_khi_chuyen_len_gan_dat_hoac_dat(store):
    now = at(date(2026, 11, 23), 16, 25)
    r = store.add_rule(LOSS, now)
    row = lambda state, opened="2023-03-01": ("DEMO", r, "Lỗ quá 0,1%", opened, "2026-11-23", state)  # noqa: E731
    assert store.note_rule_states([row("none")], now) == 0 and _risk(store) == []
    assert store.note_rule_states([row("near")], now) == 1
    assert store.note_rule_states([row("near")], now) == 0                  # chấm lặp: không tin lặp
    assert store.note_rule_states([row("met")], now) == 1
    assert store.note_rule_states([row("met")], now) == 0
    assert store.note_rule_states([row("near")], now) == 0                  # xuống bậc: chỉ ghi nhận
    assert store.note_rule_states([row("met")], now) == 1                   # đạt lại: tin mới
    k = f"rule:{r.id}:2023-03-01"
    assert _risk(store) == [("rule_near", k + ":near"), ("rule_loss", k), ("rule_loss", k + ":met2")]
    assert store.note_rule_states([row("met", "2023-04-01")], now) == 1     # lần nắm giữ mới
    with store.db.connect() as c:
        body, data = c.execute("SELECT body, data FROM user_notifications WHERE dedupe_key = ?", (k + ":near",)).fetchone()
    assert "Hệ thống không tự bán" in body and "DEMO" in body and "23/11/2026" in body
    assert "quantity" not in data and "cost" not in data                      # không khối lượng, giá vốn
    # sửa thông số: quy tắc tính như mới, đạt lại thì có tin
    store.update_rule(r.id, Rule(0, "DEMO", "loss_pct", 3.0, "loss"), now)
    assert store.note_rule_states([row("met")], now) == 1


def test_note_met_cham_va_ghi_trang_thai(store):
    from wyckoff.paper.exits import note_met
    hold(store, qty=1300)
    now = at(date(2023, 3, 20), 16, 25)
    store.add_rule(LOSS, now)
    store.add_rule(PROFIT, now)
    bars = [{"t": f"2023-03-{d:02d}", "o": 60.0, "h": 61.0, "l": 59.0, "c": 60.0 + (d - 1) * 0.5, "v": 1e6}
            for d in range(1, 21)]
    load = lambda sym, day: bars  # noqa: E731
    assert note_met(store, now, load, [], (50, 200)) == 1                  # giá lên: Chốt lãi đạt
    assert note_met(store, now, load, [], (50, 200)) == 1
    assert [k for k, _ in _risk(store)] == ["rule_profit"]                  # chấm lại không ra tin lặp


def test_api_tong_quan_sua_xoa_quy_tac(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    hold(PaperStore(c.app.state.billing.db, "lan@vidu.vn", load_paper_config(), load_holidays()), qty=1300)
    r = c.post("/api/paper/rules", json={"symbol": "DEMO", "kind": "loss_pct", "value": 7}).json()
    c.post("/api/paper/rules", json={"symbol": "HPG", "kind": "profit_pct", "value": 10})   # đặt trước, chưa giữ
    data = c.get("/api/paper/rules").json()
    [pos] = data["positions"]
    assert pos["symbol"] == "DEMO" and "name" in pos and pos["quantity"] == 1300 and pos["held"] and len(pos["rules"]) == 1
    assert pos["avg_cost"] == pytest.approx(60.09) and pos["close"] is not None and pos["pnl_pct"] is not None
    assert [p["symbol"] for p in data["pending"]] == ["HPG"] and data["closed"] is False
    assert data["max"] == MAX_RULES and data["near_pct"] == 2.0 and data["catalog"]
    body = {"symbol": "DEMO", "kind": "loss_pct", "value": 9}
    u = c.put(f"/api/paper/rules/{r['id']}", json=body)
    assert u.status_code == 200 and u.json()["value"] == 9 and u.json()["id"] == r["id"]
    assert c.put(f"/api/paper/rules/{r['id']}", json={**body, "symbol": "HPG"}).status_code == 422
    assert c.put(f"/api/paper/rules/{r['id']}", json={**body, "kind": "below_ar"}).status_code == 422
    assert c.put("/api/paper/rules/999999", json=body).status_code == 404
    new_user(c, mailer, "minh@vidu.vn")
    assert c.put(f"/api/paper/rules/{r['id']}", json=body).status_code == 404
    assert c.delete(f"/api/paper/rules/{r['id']}").status_code == 404
    assert c.get("/api/paper/rules").json()["positions"] == []
