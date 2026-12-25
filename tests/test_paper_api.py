"""API Đầu tư giả lập (#85 bước 5): tổng quan, báo giá, kiểm tra, đặt, hủy, đặt lại vốn, biểu đồ, tách người dùng."""
from __future__ import annotations

from datetime import date, datetime, time

from tests.test_accounts import make, new_user
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.quotes import quote
from wyckoff.realtime import Info

NOW = datetime.combine(date(2026, 11, 23), time(8, 30), TZ)      # thứ Hai, trước giờ mở cửa


def client(tmp_path, db_url, now=NOW, secdef=None):
    c, mailer = make(tmp_path, db_url)
    c.app.state.paper_clock = lambda: now
    c.app.state.paper_secdef = secdef or (lambda s: None)          # không gọi DNSE
    new_user(c, mailer, "lan@vidu.vn")
    return c, mailer


def demo_ref(c) -> float:
    return c.get("/api/paper/quote/DEMO").json()["ref"]


def test_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper").status_code == 401


def test_tong_quan_tai_khoan_moi(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    body = c.get("/api/paper").json()
    assert (body["capital"], body["cash"], body["available_cash"], body["total"], body["pnl_vnd"]) == \
        (100_000_000, 100_000_000, 100_000_000, 100_000_000, 0)
    assert body["positions"] == [] and body["orders"] == [] and body["resets"] == 0
    assert body["config"]["fee_pct"] == 0.15


def test_bao_gia_demo_la_hose_theo_dong_cua_cache(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    q = c.get("/api/paper/quote/demo").json()
    assert (q["symbol"], q["exchange"], q["ref_source"], q["session_day"]) == ("DEMO", "HOSE", "close", "2026-11-23")
    assert q["floor"] < q["ref"] < q["ceiling"] and q["kinds"] == ["LO", "MTL", "ATO", "ATC"]
    assert c.get("/api/paper/quote/ZZZ1").status_code == 422      # chưa xác định được sàn


def test_kiem_tra_roi_dat_va_huy_lenh(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    ref = demo_ref(c)
    bad = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 150}
    r = c.post("/api/paper/orders/check", json=bad).json()
    assert not r["ok"] and "lot" in {x["name"] for x in r["checks"] if x["status"] == "fail"}
    assert c.post("/api/paper/orders", json=bad).status_code == 422
    good = {**bad, "quantity": 100}
    assert c.post("/api/paper/orders/check", json=good).json()["ok"]
    o = c.post("/api/paper/orders", json=good)
    assert o.status_code == 201 and o.json()["status"] == "pending" and o.json()["remaining"] == 100
    body = c.get("/api/paper").json()
    assert body["locked"] > 0 and body["available_cash"] == 100_000_000 - body["locked"]
    assert [x["id"] for x in body["orders"]] == [o.json()["id"]]
    assert body["orders"][0]["market_price"] is not None  # thị giá cho cột Giá của tab Lệnh chờ khớp
    assert o.json()["lock_vnd"] == body["locked"] > 0 and o.json()["lock_shares"] == 0  # số hoàn lại khi hủy
    assert c.get("/api/paper/orders?status=open").json()["orders"][0]["id"] == o.json()["id"]
    r = c.delete(f"/api/paper/orders/{o.json()['id']}")
    assert r.status_code == 200 and r.json()["status"] == "canceled"
    assert c.get("/api/paper").json()["locked"] == 0
    assert c.delete("/api/paper/orders/999999").status_code == 404


def test_dat_lai_von_can_xac_nhan(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    c.get("/api/paper")                                             # mở tài khoản
    assert c.post("/api/paper/reset", json={}).status_code == 422
    r = c.post("/api/paper/reset", json={"confirm": True})
    assert r.status_code == 200 and r.json()["resets"] == 1


def test_bieu_do_va_lich_su(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    ref = demo_ref(c)
    c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})
    chart = c.get("/api/paper/chart/DEMO").json()
    full = c.get("/api/analysis/DEMO").json()["bars"]          # cùng độ dài lịch sử với trang Cổ phiếu
    assert [b["t"] for b in chart["bars"]] == [b["t"] for b in full]
    assert set(chart["bars"][0]) == {"t", "o", "h", "l", "c", "v"}
    assert chart["pending"][0]["price"] == ref and chart["fills"] == [] and chart["quote"]["exchange"] == "HOSE"
    hist = c.get("/api/paper/history").json()
    assert [r["kind"] for r in hist["ledger"]] == ["capital"] and hist["fills"] == []


def test_moi_nguoi_chi_thay_lenh_cua_minh(tmp_path, db_url):
    c, mailer = client(tmp_path, db_url)
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get("/api/paper").json()["orders"] == []
    assert c.delete(f"/api/paper/orders/{o.json()['id']}").status_code == 404
    assert c.get("/api/paper/orders").json()["orders"] == []


def test_gia_tham_chieu_phien_hom_nay_lay_tu_secdef_phien_sau_lay_dong_cua():
    closes = lambda s: [(date(2026, 11, 20), 27.0), (date(2026, 11, 23), 27.5)]   # noqa: E731
    secdef = lambda s: Info(27.3, "HOSE")                                           # noqa: E731
    q = quote("HPG", "LO", datetime.combine(date(2026, 11, 23), time(10, 0), TZ), closes=closes, secdef=secdef)
    assert (q.ref_k, q.ref_source) == (27.3, "secdef")
    q = quote("HPG", "LO", datetime.combine(date(2026, 11, 23), time(15, 30), TZ), closes=closes, secdef=secdef,
              holidays=load_holidays())
    assert (q.session_day, q.ref_k, q.ref_source) == (date(2026, 11, 25), 27.5, "close")   # 24/11 nghỉ


def test_chua_dong_bo_gia_phien_truoc_thi_bao_loi():
    import pytest

    from wyckoff.paper.quotes import QuoteError
    closes = lambda s: [(date(2026, 11, 20), 27.0)]          # noqa: E731 - thiếu phiên 23/11
    with pytest.raises(QuoteError, match="23/11/2026"):
        quote("HPG", "LO", datetime.combine(date(2026, 11, 23), time(15, 30), TZ), closes=closes,
              secdef=lambda s: Info(27.3, "HOSE"))


def _minute_bars(n: int, volume: int = 0) -> list:
    """Nến phút DEMO của phiên 23/11/2026 từ 9:15, giá nghìn đồng cố định (không khớp khi volume 0)."""
    from wyckoff.paper.matching import MinuteBar
    t0 = datetime.combine(date(2026, 11, 23), time(9, 15), TZ)
    return [MinuteBar(t0.replace(minute=15 + i), 27.0, 27.1, 26.9, 27.0, volume) for i in range(n)]


def test_huy_trong_phien_mo_phong_toa_ngay(tmp_path, db_url):
    c, _ = client(tmp_path, db_url, now=datetime.combine(date(2026, 11, 23), time(9, 14), TZ))
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})
    assert o.status_code == 201 and c.get("/api/paper").json()["locked"] > 0
    c.app.state.paper_minutes = lambda sym, day: _minute_bars(5)          # 9:15 tới 9:19 đã hoàn tất
    c.app.state.paper_clock = lambda: datetime.combine(date(2026, 11, 23), time(9, 20), TZ)
    r = c.delete(f"/api/paper/orders/{o.json()['id']}")
    assert r.status_code == 200 and r.json()["status"] == "canceled"
    assert c.get("/api/paper").json()["locked"] == 0                       # không chờ phiên sau


def test_huy_trong_phien_khi_chua_co_nen_tra_503_va_giu_lenh(tmp_path, db_url):
    c, _ = client(tmp_path, db_url, now=datetime.combine(date(2026, 11, 23), time(9, 14), TZ))
    ref = demo_ref(c)
    o = c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100})

    def loi_mang(sym, day):
        raise RuntimeError("DNSE không phản hồi")
    c.app.state.paper_minutes = loi_mang
    c.app.state.paper_clock = lambda: datetime.combine(date(2026, 11, 23), time(9, 20), TZ)
    r = c.delete(f"/api/paper/orders/{o.json()['id']}")
    assert r.status_code == 503
    assert c.get("/api/paper").json()["locked"] > 0                       # lệnh và phong tỏa còn nguyên


def test_lenh_mtl_chi_nhan_trong_dot_khop_lien_tuc(tmp_path, db_url):
    c, _ = client(tmp_path, db_url, now=datetime.combine(date(2026, 11, 23), time(12, 0), TZ))
    body = {"symbol": "DEMO", "side": "buy", "kind": "MTL", "price": None, "quantity": 100}
    q = c.get("/api/paper/quote/DEMO?kind=MTL").json()
    assert "9:15–11:30 và 13:00–14:30" in q["kind_issue"]
    assert c.get("/api/paper/quote/DEMO?kind=LO").json()["kind_issue"] is None
    r = c.post("/api/paper/orders/check", json=body).json()
    assert not r["ok"] and [x["name"] for x in r["checks"] if x["status"] == "fail"] == ["session"]
    assert c.post("/api/paper/orders", json=body).status_code == 422
    assert c.get("/api/paper").json()["orders"] == []                    # không giữ lại cho phiên chiều

    c.app.state.paper_clock = lambda: datetime.combine(date(2026, 11, 23), time(13, 0), TZ)
    q = c.get("/api/paper/quote/DEMO?kind=MTL").json()
    assert q["kind_issue"] is None
    r = c.post("/api/paper/orders/check", json=body).json()
    assert r["ok"] and r["impact"] is not None
    o = c.post("/api/paper/orders", json=body)
    assert o.status_code == 201
    got = o.json()
    assert (got["kind"], got["price"], got["limit_price"], got["status"]) == ("MTL", None, None, "pending")
    value = round(q["ceiling"] * 1000) * 100
    assert got["lock_vnd"] == value + round(value * 0.0015)              # tạm giữ theo giá trần cộng phí
    r = c.post(f"/api/paper/orders/{got['id']}/modify/check", json={"price": q["ref"], "quantity": 100})
    assert r.status_code == 409 and "Chỉ sửa được lệnh LO" in r.json()["detail"]
    csv = c.get("/api/paper/export/orders").content.decode("utf-8-sig")
    assert ";MTL;" in csv
