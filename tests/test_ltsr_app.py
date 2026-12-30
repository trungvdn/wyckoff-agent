"""Mẫu hình LTSR trong API, lượt quét, bộ lọc đã lưu và chuông thông báo (docs/ltsr.md). Không gọi mạng."""
from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_alert_channels import _link, site  # noqa: F401 - fixture
from tests.test_auth import USER
from tests.test_filter_alerts import DAY, NOW, PREV, pair, row
from tests.test_forward_alerts import _env, _job
from wyckoff.alerts import AlertSendError
from wyckoff.filter_alerts import compare
from wyckoff.ltsr import load_ltsr_config
from wyckoff.ltsr.alerts import check_ltsr, notices, symbol_events
from wyckoff.ltsr.telegram import LtsrAlertStore, send_ltsr, symbol_lines
from wyckoff.notifications import NotificationStore
from wyckoff.portfolio import PortfolioStore
from wyckoff.scan_filter import FilterContext, normalize
from wyckoff.scan_history import build_history
from wyckoff.scanner import ScanStore
from wyckoff.watchlist import WatchlistStore


def ev(state: str, detected: str = DAY, date: str = DAY) -> dict:
    return {"state": state, "detected": detected, "date": date, "reason": f"Lý do {state}.", "score": 50}


def block(*events: dict, past: list | None = None, as_of: str = DAY, pid: str = "LTSR-1") -> dict:
    return {"as_of": as_of, "current": {"id": pid, "events": list(events)} if events else None, "past": past or []}


# ------------------------------------------------------------------ chuông

def test_chi_bao_lan_chuyen_trang_thai_cua_phien_moi_nhat():
    assert symbol_events("HPG", None) == [] and symbol_events("HPG", block()) == []
    assert symbol_events("HPG", block(ev("SELL_OFF", PREV))) == []                                # chuyển trạng thái từ phiên trước
    assert [e["state"] for e in symbol_events("HPG", block(ev("SELL_OFF", PREV), ev("REJECTION"), ev("CONFIRMED")))] == ["CONFIRMED"]
    assert symbol_events("HPG", block(ev("CONTRACTION"), ev("EXPIRED"))) == []                    # không thuộc sáu loại tin
    old = {"id": "LTSR-0", "events": [ev("FAILED")]}
    assert [e["pattern"] for e in symbol_events("HPG", block(ev("LOW_VOLUME_TEST"), past=[old]))] == ["LTSR-1", "LTSR-0"]


def test_gom_theo_trang_thai():
    rows = [e for s in ("SSI", "HPG") for e in symbol_events(s, block(ev("SELL_OFF")))] + symbol_events("FPT", block(ev("FAILED")))
    a, b = notices(rows)
    assert a["kind"] == "ltsr_sell_off_detected" and a["title"].startswith("2 mã") and "HPG, SSI." in a["body"] and "đóng cửa" in a["body"]
    assert a["link"] == "/loc-co-phieu?dk=ltsr_state:SELL_OFF;ltsr_ago:..0"
    assert b["title"].startswith("FPT ") and b["link"] == "/co-phieu/FPT?mau-hinh=1"


def test_chay_lap_khong_bao_trung_va_dry_run(db):
    store = NotificationStore(db, "lan", now=lambda: NOW)
    data = {"HPG": block(ev("SELL_OFF")), "SSI": None}
    assert len(check_ltsr(store, data, data.get, dry_run=True, today=NOW.date())) == 1 and store.list("risk")["items"] == []
    for _ in range(2):
        check_ltsr(store, data, data.get, today=NOW.date())
    assert [n["kind"] for n in store.list("risk")["items"]] == ["ltsr_sell_off_detected"]
    data["HPG"] = block(ev("SELL_OFF"), ev("REJECTION", "2026-12-28"), as_of="2026-12-28")
    check_ltsr(store, data, data.get, today=NOW.date())
    assert [n["kind"] for n in store.list("risk")["items"]] == ["ltsr_rejection_detected", "ltsr_sell_off_detected"]
    assert NotificationStore(db, "minh").list("risk")["items"] == []

    # Mã ngừng cập nhật giá: phiên cuối đã cũ thì không báo lại
    assert check_ltsr(store, data, data.get, today=NOW.date() + timedelta(days=60)) == []

    def broken(_: str) -> dict:
        raise RuntimeError("lỗi")
    assert check_ltsr(store, ["HPG"], broken, today=NOW.date()) == []


def test_job_ghi_chuong_theo_goi(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    c, mailer, bot, _ = site
    monkeypatch.setattr("wyckoff.ltsr.alerts.MAX_AGE_DAYS", 100_000)         # dữ liệu mẫu có ngày cố định
    monkeypatch.setattr("wyckoff.web.store.ltsr_view", lambda result, symbol: block(ev("SELL_OFF")) if symbol == "DEMO" else None)
    new_user(c, mailer, "a@vidu.vn", plan="month")
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code in (200, 201)
    new_user(c, mailer, "b@vidu.vn")                                         # hạng chưa mở tính năng
    c.post("/api/watchlist", json={"symbol": "DEMO"})
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)
    store = NotificationStore(c.app.state.billing.db, USER)
    kinds = lambda u: [n["kind"] for n in store.for_user(u).list("risk")["items"]]  # noqa: E731
    job.run_once(dry_run=True, no_update=True)
    assert "[LTSR] a@vidu.vn" in capsys.readouterr().out and kinds("a@vidu.vn") == []
    for _ in range(2):
        job.run_once(dry_run=False, no_update=True)
    assert kinds("a@vidu.vn") == ["ltsr_sell_off_detected"] and kinds("b@vidu.vn") == []


# ------------------------------------------------------------------ Telegram

def test_telegram_chi_co_r_st_c_va_ghi_du_moc_cung_phien():
    marks = lambda *e, **k: [line.split(" (")[0] for _, line in symbol_lines("HPG", block(*e, **k))]  # noqa: E731
    assert symbol_lines("HPG", None) == [] and marks() == []
    assert marks(ev("LOW_VOLUME_TEST"), ev("SELL_OFF"), ev("FAILED")) == []          # chỉ báo ở chuông
    assert marks(ev("REJECTION", PREV)) == []                                        # biết từ phiên trước
    assert marks(ev("REJECTION"), ev("CONFIRMED")) == ["HPG  R", "HPG  C"]
    assert marks(past=[{"id": "LTSR-0", "events": [ev("CONFIRMED")]}]) == ["HPG  C"]   # vừa xác nhận xong đã sang mẫu hình khác
    [(_, line)] = symbol_lines("HPG", block(ev("RETEST", date=PREV)))
    assert "ST (" in line and "biết ở phiên" in line and "Lý do RETEST." in line


def test_telegram_khong_gui_trung_va_gui_lai_khi_loi(db):
    sent: list[str] = []
    store, data = LtsrAlertStore(db, "lan"), {"HPG": block(ev("REJECTION")), "SSI": None}

    def fail(_: str) -> None:
        raise AlertSendError("lỗi")
    assert "HPG  R" in send_ltsr(store, data, data.get, None, NOW, dry_run=True) and store.known() == set()
    assert send_ltsr(store, data, data.get, None, NOW) is None and store.known() == set()     # chưa liên kết: không dồn tin
    with pytest.raises(AlertSendError):
        send_ltsr(store, data, data.get, fail, NOW)
    data["HPG"] = block(ev("REJECTION"), ev("CONFIRMED", "2026-12-28"), as_of="2026-12-28")   # lần sau đã sang phiên mới
    for _ in range(2):
        send_ltsr(store, data, data.get, sent.append, NOW)
    assert len(sent) == 1 and "HPG  R" in sent[0] and "HPG  C" in sent[0] and "không phải khuyến nghị" in sent[0]
    assert send_ltsr(LtsrAlertStore(db, "minh"), data, data.get, sent.append, NOW) and len(sent) == 2      # mỗi người một sổ
    assert send_ltsr(LtsrAlertStore(db, "ha"), data, data.get, sent.append, NOW + timedelta(days=60)) is None


def test_job_gui_telegram_dung_nguoi(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    monkeypatch.setattr("wyckoff.ltsr.telegram.MAX_AGE_DAYS", 100_000)
    monkeypatch.setattr("wyckoff.web.store.ltsr_view", lambda result, symbol: block(ev("REJECTION")) if symbol == "DEMO" else None)
    new_user(c, mailer, "a@vidu.vn", plan="month")
    c.post("/api/watchlist", json={"symbol": "DEMO"})
    _link(c, bot, 111)
    new_user(c, mailer, "b@vidu.vn")                                         # hạng chưa mở tính năng
    c.post("/api/watchlist", json={"symbol": "DEMO"})
    _link(c, bot, 222)
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)
    mine = lambda: [(chat, text) for chat, text in bot.box["sent"] if "LTSR" in text]  # noqa: E731
    job.run_once(dry_run=True, no_update=True)
    assert mine() == []
    bot.box["fail"].add("111")
    assert job.run_once(dry_run=False, no_update=True) == 1 and mine() == []
    bot.box["fail"].clear()
    for _ in range(2):
        assert job.run_once(dry_run=False, no_update=True) == 0
    assert [chat for chat, _ in mine()] == ["111"] and "DEMO  R" in mine()[0][1]


def test_job_bo_ma_da_tat_thong_bao(site, tmp_path, db_url, monkeypatch):  # noqa: F811
    c, mailer, bot, _ = site
    monkeypatch.setattr("wyckoff.ltsr.telegram.MAX_AGE_DAYS", 100_000)
    monkeypatch.setattr("wyckoff.web.store.ltsr_view", lambda result, symbol: block(ev("REJECTION")))
    new_user(c, mailer, "a@vidu.vn", plan="month")
    c.post("/api/portfolio", json={"symbol": "DEMO", "quantity": 100, "cost": 50, "bought_on": "2023-01-02"})
    _link(c, bot, 111)
    holdings = PortfolioStore(c.app.state.billing.db, "a@vidu.vn")
    holdings.set_alerts("DEMO", False)
    bot.box["sent"].clear()
    _env(monkeypatch, tmp_path, db_url)
    job = _job(monkeypatch, bot)
    job.run_once(dry_run=False, no_update=True)
    assert [t for _, t in bot.box["sent"] if "LTSR" in t] == []
    holdings.set_alerts("DEMO", True)
    job.run_once(dry_run=False, no_update=True)
    [text] = [t for _, t in bot.box["sent"] if "LTSR" in t]
    assert "DEMO  R" in text and "nắm giữ" not in text.lower()


def test_job_chi_demo_khong_gioi_han_admin(site, tmp_path, db_url, monkeypatch, capsys):  # noqa: F811
    """WYCKOFF_ANALYSIS_DEMO_ONLY mặc định bật: người dùng thường chỉ có DEMO, admin nhận tin của mọi mã như trên web."""
    c, mailer, bot, _ = site
    monkeypatch.setattr("wyckoff.ltsr.telegram.MAX_AGE_DAYS", 100_000)
    new_user(c, mailer, "a@vidu.vn", plan="month")
    db = c.app.state.billing.db
    for u in (USER, "a@vidu.vn"):
        WatchlistStore(db, u).add("HPG", DAY)
    _env(monkeypatch, tmp_path, db_url, WYCKOFF_ANALYSIS_DEMO_ONLY="1")
    monkeypatch.setattr("wyckoff.web.store.AnalysisStore.get", lambda self, s, tf: SimpleNamespace(ltsr=block(ev("CONFIRMED")), view={}))
    _job(monkeypatch, bot).run_once(dry_run=True, no_update=True)
    out = capsys.readouterr().out
    assert f"== {USER} (LTSR" in out and "HPG  C" in out and "== a@vidu.vn (LTSR" not in out


# ------------------------------------------------------------------ API

def test_api_khoa_theo_goi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    assert c.get("/api/analysis/DEMO").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    r = c.get("/api/analysis/DEMO")
    assert r.status_code == 200, r.text[:300]
    demo = r.json()["ltsr"]
    assert demo["short"] == "LTSR" and not demo["locked"] and demo["demo"] and demo["data"]["ok"]
    from wyckoff.ltsr.view import lock_ltsr
    locked = lock_ltsr(demo, "Cần gói.")
    assert locked["locked"] and locked["current"] is None and locked["past"] == [] and locked["message"] == "Cần gói."
    entry = c.app.state.store.get("DEMO", "1D")
    monkey = {**entry.ltsr, "current": {"id": "x"}}
    entry.ltsr = monkey
    try:
        from wyckoff.web import app as web
        real, web.DEMO_SYMBOL = web.DEMO_SYMBOL, "KHAC"                      # coi DEMO như một mã thường
        got = c.get("/api/analysis/DEMO").json()["ltsr"]
        assert got["locked"] and got["current"] is None and "cần" in got["message"]
        give_plan(c, "lan@vidu.vn")
        assert c.get("/api/analysis/DEMO").json()["ltsr"]["current"] == {"id": "x"}
    finally:
        web.DEMO_SYMBOL = real


# ------------------------------------------------------------------ lượt quét và bộ lọc

def save(scans: ScanStore, day: str, states: dict[str, str | None], version: str | None = "v1") -> None:
    rows = [{**row(s, 9, day=day), "ltsr_state": st, "ltsr_score": 40 if st else None, "ltsr_ago": 0 if st else None, **({"ltsr": {"v": version}} if version else {})}
            for s, st in states.items()]
    scans.save_scan(rows, [], started=f"{day}T16:15:00", finished=f"{day}T16:19:00", universe=len(rows), engine="e1")


COND = normalize({"conds": [{"id": "ltsr_state", "in": ["SELL_OFF"]}]})


def test_bo_loc_ltsr_chi_so_khi_cung_bo_nguong(db):
    scans = ScanStore(db, "lan")
    save(scans, PREV, {"HPG": "LOW_VOLUME_TEST", "SSI": None})
    save(scans, DAY, {"HPG": "SELL_OFF", "SSI": None})
    assert compare(pair(scans), COND, FilterContext()).entered == ["HPG"]
    save(scans, PREV, {"HPG": None, "SSI": None}, version=None)              # lượt quét trước khi có mẫu hình này
    assert compare(pair(scans), COND, FilterContext()) is None
    assert compare(pair(scans), normalize({"conds": [{"id": "stage_group", "in": ["Markup"]}]}), FilterContext()) is not None
    h = build_history([scans.scan(PREV), scans.scan(DAY)], {}, [], {})["sessions"]
    assert [s["ltsr"] for s in h] == [None, 1] and h[1]["cols"]["ltsr_ago"] == [0, None]


def test_luot_quet_ghi_mau_hinh(tmp_path, monkeypatch):
    from wyckoff.config import Config
    from wyckoff.data.cache import save_cache
    from wyckoff.scanner import ScanProgress
    from wyckoff.synthetic import make_wyckoff_accumulation
    from wyckoff.web.store import Settings, scan_runner
    from dataclasses import replace

    cfg = Config()
    cfg = replace(cfg, data=replace(cfg.data, offline=True))
    df = make_wyckoff_accumulation()
    save_cache(df, tmp_path / "AAA_1D.csv")
    _, analyze_one, _ = scan_runner(Settings(cache_dir=str(tmp_path), no_market=True, no_llm=True), cfg, symbols=["AAA"])(ScanProgress())
    r = analyze_one("AAA")
    assert r["ltsr"]["v"] == load_ltsr_config().version and {"ltsr_state", "ltsr_score", "ltsr_ago"} <= set(r)
    monkeypatch.setattr("wyckoff.web.store.run_ltsr", lambda *_: 1 / 0)
    assert "ltsr" not in analyze_one("AAA")                                  # lỗi LTSR không làm mất dòng quét
