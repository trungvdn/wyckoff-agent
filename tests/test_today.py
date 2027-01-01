"""Trang Hôm nay: câu kết luận, việc cần xem, gộp mã, lịch sắp tới và route `/api/today` (quyền, tách người dùng, một phần lỗi)."""
from __future__ import annotations

import json
from datetime import date, datetime

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_paper_api import NOW, client, demo_ref
from wyckoff import today as td
from wyckoff.db import Database
from wyckoff.paper.calendar import TZ
from wyckoff.watchlist import WatchlistStore
from wyckoff.web.paper_routes import price_state

THU = date(2026, 12, 24)
INDEX = {"day": "2026-12-24", "change_pct": -0.86, "current_index": 1605.59, "breadth": {"advances": 60, "declines": 190}}


def at(h: int, m: int = 0, d: date = THU) -> datetime:
    return datetime(d.year, d.month, d.day, h, m, tzinfo=TZ)


def text(h: dict) -> str:
    return "".join(x["text"] for x in h["title"])


# ------------------------------------------------------------------ phiên

@pytest.mark.parametrize("now, phase, live, detail", [
    (at(8, 59), "pre", False, "phiên hôm nay bắt đầu 09:00"),
    (at(9), "open", True, "đóng cửa lúc 14:45"),
    (at(11, 30), "lunch", True, "giao dịch lại lúc 13:00"),
    (at(14, 45), "closed", False, "phiên kế tiếp 09:00 Thứ Sáu 25/12"),
    (at(10, d=date(2026, 12, 26)), "off", False, "phiên kế tiếp 09:00 Thứ Hai 28/12"),
])
def test_trang_thai_phien(now, phase, live, detail):
    s = td.session_state(now)
    assert (s["phase"], s["live"], s["detail"]) == (phase, live, detail)


def test_phien_ke_tiep_bo_ngay_nghi():
    s = td.session_state(at(15, d=date(2026, 12, 31)), [date(2027, 1, 1)])
    assert s["next_day"] == "2027-01-04"


# ------------------------------------------------------------------ câu kết luận

def test_cau_ket_luan_so_voi_chi_so():
    h = td.headline(today=THU, live=False, index=INDEX, paper={"day_pct": -0.92, "day": "2026-12-24"},
                    liquidity={"compare": {"avg_change_pct": -20.4, "avg_sessions": 20, "until": "14:45"}})
    assert text(h) == "Danh mục giả lập giảm 0,92%, VN-Index giảm 0,86%"
    assert [x["tone"] for x in h["title"] if x["tone"]] == ["neg", "neg"]
    assert h["sub"] == ("Danh mục kém hơn chỉ số 0,06 điểm %. 60 mã tăng, 190 mã giảm trên HOSE. "
                        "Khối lượng khớp thấp hơn 20,4% so với trung bình 20 phiên.")


def test_cau_ket_luan_nguoc_chieu_va_dung_gia():
    h = td.headline(today=THU, live=True, index=INDEX, paper={"day_pct": 0.4, "day": "2026-12-24"})
    assert text(h) == "Danh mục giả lập tăng 0,40% trong khi VN-Index giảm 0,86%"
    h = td.headline(today=THU, live=True, index={**INDEX, "change_pct": 0.0}, paper={"day_pct": 0.0, "day": "2026-12-24"})
    assert text(h) == "Danh mục giả lập không đổi, VN-Index đứng giá" and "đi ngang" in h["sub"]


def test_cau_ket_luan_khi_chua_giu_ma_nao_hoac_khac_phien():
    only = "VN-Index giảm 0,86%, 190 mã giảm so với 60 mã tăng"
    assert text(td.headline(today=THU, live=False, index=INDEX, paper=None)) == only
    # Giá danh mục của phiên cũ hơn: không so sánh hai phiên khác nhau
    assert text(td.headline(today=THU, live=False, index=INDEX, paper={"day_pct": 3.0, "day": "2026-12-23"})) == only
    before = td.headline(today=date(2026, 12, 25), live=False, index=INDEX, paper=None)
    assert text(before).startswith("Phiên 24/12: VN-Index giảm")
    none = td.headline(today=THU, live=False, index=None, paper=None)
    assert none["day"] is None and "Chưa có số liệu" in text(none)


# ------------------------------------------------------------------ cần bạn xem

def test_viec_can_xem_xep_theo_muc_do():
    review = [{"kind": "loss_met", "symbols": ["HPG"], "label": "Giảm 7%", "trigger": 18.4, "value": 10},
              {"kind": "profit_near", "symbols": ["FPT"], "label": "Tăng 20%", "trigger": None, "value": 10},
              {"kind": "no_loss", "symbols": ["AAA", "BBB", "CCC", "DDD"], "label": None, "trigger": None, "value": 25}]
    pulse = {"status": "open", "voted": False, "day": "2026-12-25", "lock_at": "2026-12-25T08:45:00+07:00"}
    out = td.rank_todos([*td.pulse_todos(pulse, THU), *reversed(td.paper_todos(review, 100))])
    assert [x["kind"] for x in out["items"]] == ["loss_met", "profit_near", "no_loss", "pulse"]
    assert out["items"][0]["title"] == "HPG đã đạt quy tắc chốt lỗ bạn đặt" and out["items"][0]["detail"] == "Giảm 7%, mức 18.40"
    assert out["items"][2]["title"] == "AAA, BBB, CCC và 1 mã khác chưa có mức chốt lỗ"
    assert out["items"][2]["detail"] == "Đang chiếm 25,0% tổng tài sản."
    assert td.pulse_todos({**pulse, "voted": True}, THU) == [] == td.pulse_todos({**pulse, "status": "waiting"}, THU)


def test_viec_can_xem_cat_bot_nhung_bao_du_so():
    out = td.rank_todos([td._todo("no_loss", "warn", str(i), None, "/", "Xem") for i in range(td.TODO_MAX + 3)])
    assert len(out["items"]) == td.TODO_MAX and out["count"] == td.TODO_MAX + 3


def test_lenh_cho_giai_dau_va_hanh_trinh():
    o = {"status": "pending", "side": "buy", "kind": "LO", "symbol": "HPG", "price": 18.5, "quantity": 1000, "remaining": 1000}
    todo = td.order_todo([o, {**o, "side": "sell", "kind": "ATC", "price": None}, o, {**o, "status": "filled"}])[0]
    assert todo["title"] == "3 lệnh đang chờ khớp"
    assert todo["detail"] == "Mua 1.000 HPG giá 18.50; Bán 1.000 HPG ATC và 1 lệnh khác"
    ct = {"code": "2026-12", "name": "Giải tháng 12/2026", "warning": {"active_sessions": 1, "required": 3, "sessions_left": 4, "reachable": True}}
    assert td.contest_todos([ct])[0]["title"] == "Giải tháng 12/2026: cần thêm 2 phiên có lệnh khớp"
    assert td.contest_todos([{**ct, "warning": {**ct["warning"], "reachable": False}}, {**ct, "warning": None}]) == []
    j = {"stages": [{"title": "Học nền tảng", "xp": 100, "gems": 50, "claimable": True}], "chests": []}
    assert td.journey_todos(j)[0]["title"] == "Có thưởng Hành trình chưa nhận: 100 XP và 50 Ngọc"


# ------------------------------------------------------------------ mã của bạn

def test_gop_ma_khong_cong_tien_ao_voi_tien_that():
    p = {"symbol": "HPG", "name": "Hòa Phát", "price": 18.9, "ref": 19.25, "price_state": "down", "unrealized_vnd": -100, "unrealized_pct": -1.0,
         "exit": {"loss": {"ready": True, "near": False}, "profit": {"ready": False, "near": False}}, "rule_count": 1}
    h = {"symbol": "HPG", "price": 18.9, "day_pct": -1.8, "pl": 900, "pl_pct": 9.0, "rules": [], "exit": td.NO_EXIT, "error": None}
    board = {s: {"name": s, "price": 10.0, "change_pct": 0.0, "ref": 10.0, "floor": 9.3, "ceiling": 10.7} for s in ("HPG", "FPT")}
    rows = td.symbol_rows(paper=[p], holdings=[h], watch=["FPT", "HPG", "MAT"], board=board, sparks={"HPG": [1.0, 2.0]},
                          stage_of=lambda s: (None, True) if s == "FPT" else ("Markup", False), price_state=price_state)
    assert [r["symbol"] for r in rows] == ["HPG", "FPT", "MAT"]
    hpg, fpt, lost = rows
    assert hpg["sources"] == ["paper", "holding", "watch"] and hpg["price"] == 18.9 and hpg["change_pct"] == -1.82
    assert [(x["source"], x["pnl_vnd"], x["rule"]) for x in hpg["positions"]] == [("paper", -100, "loss_met"), ("holding", 900, "none")]
    assert (fpt["state"], fpt["stage"], fpt["stage_locked"], fpt["positions"]) == ("ref", None, True, [])
    assert lost["price"] is None and lost["spark"] == []           # mã không có dữ liệu vẫn hiện


def test_ma_chi_o_nam_giu_co_mau_tran_san():
    h = {"symbol": "NVL", "price": 8.0, "day_pct": -6.98, "pl": 1, "pl_pct": 1.0, "rules": [], "exit": td.NO_EXIT, "error": None}
    state = lambda **k: td.symbol_rows(paper=[], holdings=[{**h, **k}], watch=[], board={}, sparks={}, stage_of=lambda s: (None, False),   # noqa: E731
                                       price_state=price_state)[0]["state"]
    assert [state(day_state="floor"), state(day_state="ceiling", day_pct=6.9), state(day_state="down"), state(), state(day_pct=0)] == ["floor", "ceiling", "down", "down", "ref"]


# ------------------------------------------------------------------ sắp tới

def test_sap_toi_theo_ngay_bo_viec_da_qua():
    macro = [{"past": True, "date": "2026-12-24", "time": "08:00", "name": "cũ", "region": "vn", "estimated": False},
             {"past": False, "date": "2026-12-24", "time": "09:30", "name": "vừa qua giờ", "region": "vn", "estimated": False},
             {"past": False, "date": "2027-01-06", "time": None, "name": "CPI", "region": "vn", "estimated": True},
             {"past": False, "date": "2027-06-01", "time": None, "name": "xa", "region": "vn", "estimated": True}]
    inc = [{"at": "2026-12-25T13:00:00+07:00", "side": "buy", "symbol": "HPG", "quantity": 1000, "cash": None},
           {"at": "2026-12-25T13:00:00+07:00", "side": "sell", "symbol": "FPT", "quantity": 100, "cash": 4_700_000}]
    cts = [{"status": "running", "joined": True, "left": False, "end_day": "2026-12-31", "name": "Giải", "code": "x"},
           {"status": "running", "joined": False, "left": False, "end_day": "2026-12-31", "name": "Không vào", "code": "y"}]
    hol = [date(2027, 1, 1), date(2027, 1, 4), date(2027, 1, 20)]
    rows = td.upcoming(now=at(10), holidays=hol, incoming=inc, macro=macro, contests=cts)
    assert [(r["kind"], r["date"]) for r in rows] == [("settle", "2026-12-25"), ("settle", "2026-12-25"), ("contest", "2026-12-31"),
                                                      ("holiday", "2027-01-01"), ("macro", "2027-01-06"), ("holiday", "2027-01-20")]
    assert rows[0]["title"] == "1.000 HPG về tài khoản giả lập" and rows[1]["detail"] == "4.700.000 đ"
    assert rows[3]["detail"] == "Đến hết Thứ Hai 04/01."                # Thứ Sáu và Thứ Hai nghỉ liền qua cuối tuần
    assert rows[4]["estimated"] and rows[4]["days"] == 13


def test_toan_canh_ma_cua_ban_len_truoc():
    ch = lambda s, v: {"symbol": s, "from": "a", "to": "b", "zone": "acc", "day_pct": 1.0, "value20": v}   # noqa: E731
    view = {"as_of": "2026-12-24", "locked": False, "liquid_bn": 10.0, "totals": {"scanned": {"liquid": 5, "all": 9}},
            "zones": [{"id": "acc", "name": "Accumulation", "side": 1, "count": {"liquid": 5, "all": 9}}],
            "changes": {"since": "2026-12-23", "reason": None, "count": {"liquid": 2, "all": 4},
                        "rows": [ch("AAA", 500.0), ch("BBB", 20.0), ch("NHO", 1.0), ch("CUA", 0.5)]}}
    out = td.cycle_brief(view, {"CUA"})
    assert [(c["symbol"], c["mine"]) for c in out["changes"]] == [("CUA", True), ("AAA", False), ("BBB", False)]
    assert out["groups"] == [{"id": "acc", "name": "Accumulation", "side": 1, "count": 5, "pct": 100.0}] and "rows" not in out
    assert out["lead"] == "5 trong 5 mã đủ thanh khoản đang ở Accumulation."
    assert td.cycle_brief({"zones": [], "locked": True, "liquid_bn": 10.0}, set())["groups"] == []


# ------------------------------------------------------------------ route

def test_can_dang_nhap_va_chan_choi_thu(tmp_path, db_url):
    c, _ = make(tmp_path, db_url, trial_enabled=True)
    assert c.get("/api/today").status_code == 401
    assert c.post("/api/trial/start", json={"name": "Lan", "confirm": True}).status_code in (200, 201)
    r = c.get("/api/today")
    assert r.status_code == 401 and r.json().get("code") == "trial_limited"


def test_tai_khoan_moi(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    r = c.get("/api/today")
    assert r.status_code == 200
    d = r.json()
    assert d["session"]["phase"] == "pre" and d["as_of"].startswith(NOW.date().isoformat())
    acc = d["account"]["data"]
    assert (acc["total"], acc["positions"], acc["traded"], acc["nav"]) == (100_000_000, 0, False, None)
    assert d["symbols"]["data"]["rows"] == [] and d["learn"]["data"]["mission"]["href"]
    assert {e["source"]: e["code"] for e in d["symbols"]["data"]["errors"]} == {"holding": "plan_required"}   # Nắm giữ cần gói
    assert d["todos"]["partial"] is False                                 # thiếu gói không phải lỗi tải


def test_lenh_cho_theo_doi_va_tach_nguoi_dung(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    order = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": demo_ref(c), "quantity": 100}
    assert c.post("/api/paper/orders", json=order).status_code == 201
    assert c.post("/api/watchlist", json={"symbol": "DEMO"}).status_code == 201
    d = c.get("/api/today").json()
    assert "orders" in [x["kind"] for x in d["todos"]["items"]]
    row = d["symbols"]["data"]["rows"][0]
    assert (row["symbol"], row["sources"], row["positions"]) == ("DEMO", ["watch"], [])
    c.post("/api/auth/logout")
    new_user(c, mailer, "minh@vidu.vn")
    other = c.get("/api/today").json()
    assert "orders" not in [x["kind"] for x in other["todos"]["items"]] and other["symbols"]["data"]["rows"] == []


def test_mot_phan_loi_khong_lam_hong_trang_va_khong_lo_chi_tiet(tmp_path, db_url, monkeypatch):
    c, _ = client(tmp_path, db_url)

    def boom(*a, **k):
        raise RuntimeError("postgresql://wyckoff:bi-mat@db")
    monkeypatch.setattr(c.app.state.contests, "overview", boom)
    monkeypatch.setattr(c.app.state.pulse, "summary", boom)
    r = c.get("/api/today")
    assert r.status_code == 200 and "bi-mat" not in r.text
    d = r.json()
    assert d["contest"]["ok"] is False and d["pulse"]["ok"] is False and d["learn"]["ok"] and d["account"]["ok"]
    assert d["todos"]["partial"] and d["upcoming"]["partial"]


def test_khong_co_loi_khuyen_mua_ban(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    body = json.dumps(c.get("/api/today").json(), ensure_ascii=False).lower()
    for word in ("nên mua", "nên bán", "khuyến nghị", "mã tốt nhất"):
        assert word not in body


def test_loi_khi_ghep_so_chi_hong_phan_do(tmp_path, db_url, monkeypatch):
    """Nguồn tải được nhưng ghép số lỗi: phần đó báo, trang vẫn trả 200 và khung việc nói là chưa kiểm được hết."""
    c, _ = client(tmp_path, db_url)

    def boom(*a, **k):
        raise KeyError("zones")
    for name in ("cycle_brief", "learn_brief", "journey_todos", "upcoming"):
        monkeypatch.setattr(td, name, boom)
    r = c.get("/api/today")
    assert r.status_code == 200
    d = r.json()
    assert not d["cycle"]["ok"] and not d["learn"]["ok"] and d["account"]["ok"]
    assert d["upcoming"] == {"rows": [], "partial": True} and d["todos"]["partial"] is True


def test_giai_doan_khoa_theo_ma_da_xem(tmp_path, db_url):
    """Hạng có `analysis_max`: mã theo dõi chưa xem phân tích hôm nay thì không trả giai đoạn; DEMO luôn mở."""
    c, _ = client(tmp_path, db_url)
    watch = WatchlistStore(Database(db_url), "lan@vidu.vn")
    for sym in ("DEMO", "HPG"):
        watch.add(sym, "2026-12-24")
    rows = {x["symbol"]: x for x in c.get("/api/today").json()["symbols"]["data"]["rows"]}
    assert rows["DEMO"]["stage_locked"] is False
    assert (rows["HPG"]["stage_locked"], rows["HPG"]["stage"]) == (True, None)


def test_nam_giu_khong_lan_giua_hai_nguoi_co_goi(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    give_plan(c, "lan@vidu.vn")
    body = {"symbol": "DEMO", "quantity": 700, "cost": 80.0, "bought_on": "2023-05-04"}
    assert c.post("/api/portfolio", json=body).status_code == 201
    mine = c.get("/api/today").json()["symbols"]["data"]
    assert mine["errors"] == [] and [(r["symbol"], r["positions"][0]["source"]) for r in mine["rows"]] == [("DEMO", "holding")]
    c.post("/api/auth/logout")
    new_user(c, mailer, "minh@vidu.vn", plan="month")
    assert c.get("/api/today").json()["symbols"]["data"] == {"rows": [], "errors": []}
