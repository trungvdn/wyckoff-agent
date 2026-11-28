"""Kết nối DNSE chỉ đọc (#19, docs/broker-dnse.md): chữ ký, client chỉ GET, đọc vị thế, xem trước, đồng bộ vào Nắm giữ,
khóa mã hóa, phân quyền và tách người dùng. DNSE được thay bằng transport giả, không gọi mạng."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import urllib.parse
from datetime import date

import pytest

from tests.test_accounts import give_plan, make, new_user
from tests.test_auth import agree, login
from wyckoff import dnse
from wyckoff.broker import BrokerStore, Step, build_preview, open_fills, plan_steps
from wyckoff.dnse import (DnseAuthError, DnseClient, DnseError, Fill, RemoteHolding, parse_balances, parse_fills,
                          parse_positions, sign)
from wyckoff.portfolio import Holding, PortfolioStore
from wyckoff.sealed import Keyring, SecretStore, new_key

KEY = "khoa-dnse-thu-1234"
SECRET = "bi-mat-dnse-thu-5678"
TODAY = date(2026, 11, 19)


def pos(symbol: str, qty: int, cost: float, created: str = "2026-03-23T18:30:00.761151529Z", **kw) -> dict:
    return {"symbol": symbol, "marketType": "STOCK", "status": "OPEN", "openQuantity": qty, "costPrice": cost,
            "createdDate": created, **kw}


class FakeDnse:
    """DNSE giả: kiểm chữ ký bằng KEY, SECRET; ghi lại đường dẫn đã gọi."""

    def __init__(self, positions: list[dict] | None = None) -> None:
        self.positions = positions if positions is not None else [pos("DEMO", 1000, 12500)]
        self.history: list[dict] = []
        self.history_total: int | None = None
        self.calls: list[str] = []
        self.status = 200

    def __call__(self, url: str, headers: dict[str, str]) -> tuple[int, bytes]:
        path = url.removeprefix("https://dnse.test")
        self.calls.append(path)
        if self.status != 200:
            return self.status, b'{"code": "OA-009"}'
        m = re.search(r'keyId="([^"]+)".*signature="([^"]+)",nonce="([^"]+)"', headers["X-Signature"])
        key, sig, nonce = m.groups()
        text = f"(request-target): get {path.split('?')[0]}\nx-aux-date: {headers['X-Aux-Date']}\nnonce: {nonce}"
        want = base64.b64encode(hmac.new(SECRET.encode(), text.encode(), hashlib.sha256).digest()).decode()
        if key != KEY or headers["X-API-Key"] != KEY or urllib.parse.unquote(sig) != want:
            return 401, b'{"code": "OA-001"}'
        if path == "/accounts":
            body = {"name": "Nguyễn Văn A", "accounts": [{"id": "0001", "dealAccount": True}, {"id": "0002", "dealAccount": False}]}
        elif path.startswith("/accounts/0001/positions") or path.startswith("/accounts/0002/positions"):
            body = {"positions": self.positions if "/0001/" in path else []}
        elif path.startswith("/accounts/0001/orders/history") or path.startswith("/accounts/0002/orders/history"):
            items = self.history if "/0001/" in path else []
            body = {"data": items, "total": len(items) if self.history_total is None else self.history_total}
        elif path.endswith("/balances"):
            body = {"stock": {"totalCash": 5_000_000, "availableCash": 4_000_000, "withdrawableCash": 3_000_000,
                              "totalDebt": 0, "cashDividendReceiving": None}}
        else:
            return 404, b"{}"
        return 200, json.dumps(body).encode()


# ------------------------------------------------------------------ client

def test_chu_ky_dung_dinh_dang_sdk():
    h = sign("GET", "/accounts?marketType=STOCK", "k", "s", date_value="Thu, 19 Nov 2026 03:00:00 +0000", nonce="ab" * 16)
    text = "(request-target): get /accounts?marketType=STOCK\nx-aux-date: Thu, 19 Nov 2026 03:00:00 +0000\nnonce: " + "ab" * 16
    sig = urllib.parse.quote(base64.b64encode(hmac.new(b"s", text.encode(), hashlib.sha256).digest()).decode(), safe="")
    assert h["X-API-Key"] == "k" and h["X-Aux-Date"].startswith("Thu, 19 Nov 2026")
    assert h["X-Signature"] == (f'Signature keyId="k",algorithm="hmac-sha256",headers="(request-target) x-aux-date",'
                                f'signature="{sig}",nonce="{"ab" * 16}"')


def test_client_chi_co_lenh_doc():
    public = {n for n in dir(DnseClient) if not n.startswith("_")}
    assert public == {"accounts", "balances", "positions", "order_history"}   # không có hàm đặt, sửa, hủy lệnh hay OTP
    fake = FakeDnse()
    c = DnseClient(KEY, SECRET, "https://dnse.test", fake)
    assert [a for a in c.accounts()["accounts"]][0]["id"] == "0001"
    assert len(c.positions("0001")) == 1
    assert fake.calls[-1] == "/accounts/0001/positions?marketType=STOCK&pageSize=200"
    c.order_history("0001", "2026-01-01", "2026-11-19")
    assert fake.calls[-1] == "/accounts/0001/orders/history?marketType=STOCK&from=2026-01-01&to=2026-11-19"
    assert not any("registration" in p or ("orders" in p and "/orders/history" not in p) for p in fake.calls)
    assert KEY not in repr(c) and SECRET not in repr(c)


def test_transport_that_chi_gui_get(monkeypatch):
    seen = []

    class Resp:
        status = 200

        def read(self):
            return b"{}"

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_urlopen(req, timeout):
        seen.append(req.get_method())
        return Resp()

    monkeypatch.setattr(dnse.urllib.request, "urlopen", fake_urlopen)
    DnseClient(KEY, SECRET).accounts()
    assert seen == ["GET"]


def test_loi_dnse():
    fake = FakeDnse()
    with pytest.raises(DnseAuthError):
        DnseClient(KEY, "sai-secret", "https://dnse.test", fake).accounts()
    for status, code in ((429, "dnse_rate_limited"), (500, "dnse_error")):
        fake.status = status
        with pytest.raises(DnseError) as e:
            DnseClient(KEY, SECRET, "https://dnse.test", fake).accounts()
        assert e.value.code == code and SECRET not in str(e.value)


def test_doc_vi_the_gop_theo_ma_doi_don_vi():
    items = [pos("HPG", 1000, 27200, "2026-03-23T18:30:00.761151529Z"),   # 01:30 ngày 24/03 giờ VN
             pos("hpg", 500, 30200, "2026-05-02T02:00:00Z"),
             pos("FPT", 100, 95.5, "2026-06-01"),                         # giá dưới 500: đã là nghìn đồng
             pos("VN30F2612", 2, 1834500, marketType="DERIVATIVE"),
             pos("VNM", 0, 60000),
             pos("SSI", 300, 25000, status="CLOSED"),
             pos("MWG", 200, 0),
             pos("VIC", 100, 40000, "2027-01-01T00:00:00Z")]             # ngày sau hôm nay: lấy hôm nay
    out = parse_positions(items, TODAY)
    assert out == [RemoteHolding("FPT", 100, 95.5, "2026-06-01"),
                   RemoteHolding("HPG", 1500, round((1000 * 27.2 + 500 * 30.2) / 1500, 4), "2026-03-24"),
                   RemoteHolding("VIC", 100, 40.0, "2026-11-19")]


def test_doc_so_du():
    b = parse_balances({"stock": {"totalCash": 5_000_000, "totalDebt": "x"}})
    assert b["totalCash"] == 5_000_000 and b["totalDebt"] is None and b["availableCash"] is None


def test_xem_truoc():
    local = [Holding("HPG", 1000, 27.2, "2026-01-02"), Holding("FPT", 100, 90, "2026-02-01"), Holding("VNM", 50, 60, "2026-03-01")]
    remote = [RemoteHolding("HPG", 1000, 27.2002, "2026-03-24"), RemoteHolding("FPT", 200, 92, "2026-02-01"),
              RemoteHolding("MWG", 300, 50, "2026-04-01")]
    rows = build_preview(local, remote, {"HPG"})
    assert [(r["symbol"], r["action"]) for r in rows] == [("MWG", "add"), ("FPT", "update"), ("VNM", "missing"), ("HPG", "same")]
    assert rows[0]["local"] is None and rows[2]["remote"] is None and rows[3]["synced"] is True


# ------------------------------------------------------------------ store

def test_store_ma_hoa_va_tach_nguoi_dung(db):
    secrets = SecretStore(db, "a", Keyring.from_values(new_key()))
    s = BrokerStore(db, "a", secrets)
    link = s.connect(KEY, SECRET, "0001", "2026-11-19T10:00:00+07:00")
    assert link.key_tail == "1234" and s.link() == link
    key, secret = s.credentials()
    assert (key.reveal(), secret.reveal()) == (KEY, SECRET) and str(key) != KEY
    with db.connect() as c:
        dump = json.dumps([list(r) for r in c.execute("SELECT * FROM user_secrets").fetchall()] +
                          [list(r) for r in c.execute("SELECT * FROM user_broker").fetchall()])
    assert KEY not in dump and SECRET not in dump
    other = s.for_user("b")
    assert other.link() is None and other.credentials() is None
    s.mark_synced(["HPG"], "2026-11-19T10:01:00+07:00")
    assert s.synced_symbols() == {"HPG"} and other.synced_symbols() == set()
    assert s.disconnect() and s.link() is None and s.credentials() is None and s.synced_symbols() == set()


# ------------------------------------------------------------------ API

def plans_with_broker(tmp_path) -> str:
    """Bản plans.yaml có `broker` trong gói Đầy đủ: config thật tạm chỉ cho admin (28/11/2026), test tách người dùng
    vẫn cần một người dùng thường có quyền."""
    import yaml
    from wyckoff.billing import DEFAULT_PLANS_PATH
    raw = yaml.safe_load(DEFAULT_PLANS_PATH.read_text(encoding="utf-8"))
    raw["tiers"]["paid"]["features"].append("broker")
    path = tmp_path / "plans-broker.yaml"
    path.write_text(yaml.safe_dump(raw, allow_unicode=True), encoding="utf-8")
    return str(path)


def admin(tmp_path, db_url, monkeypatch, *, data_key: bool = True, plans_path: str | None = None):
    if data_key:
        monkeypatch.setenv("WYCKOFF_DATA_KEY", new_key())
    else:   # không đọc .env, /run/secrets thật của máy đang chạy test: máy phát triển có thể đã đặt khóa
        from wyckoff import alerts, secret_files
        monkeypatch.delenv("WYCKOFF_DATA_KEY", raising=False)
        monkeypatch.setattr(alerts, "read_env_file", lambda path: {})
        monkeypatch.setattr(secret_files, "read_secret", lambda name, *a, **kw: None)
    c, mailer = make(tmp_path, db_url, dnse_base_url="https://dnse.test", plans_path=plans_path)
    fake = FakeDnse()
    c.app.state.dnse_transport = fake
    assert login(c).status_code == 200
    agree(c)
    return c, mailer, fake


def connect(c, key: str = KEY, secret: str = SECRET, **kw):
    return c.put("/api/broker/dnse", json={"api_key": key, "api_secret": secret, "confirm": True, **kw})


def test_ket_noi_xem_truoc_dong_bo(tmp_path, db_url, monkeypatch):
    c, _, fake = admin(tmp_path, db_url, monkeypatch)
    assert c.get("/api/broker/dnse").json() == {"connected": False}
    assert c.get("/api/broker/dnse/preview").json()["code"] == "dnse_not_connected"
    r = connect(c, secret="sai-secret-dnse")
    assert r.status_code == 400 and r.json()["code"] == "dnse_auth"
    assert c.get("/api/broker/dnse").json() == {"connected": False}            # key sai: không lưu gì
    assert connect(c, account_no="9999").json()["code"] == "dnse_bad_account"
    r = connect(c)
    body = r.json()
    assert r.status_code == 200 and body["connected"] and body["account_no"] == "0001" and body["key_tail"] == "1234"
    assert [a["id"] for a in body["accounts"]] == ["0001", "0002"]
    assert KEY not in r.text and SECRET not in r.text

    p = c.get("/api/broker/dnse/preview").json()
    assert p["account_no"] == "0001" and p["balances"]["totalCash"] == 5_000_000
    assert [(x["symbol"], x["action"]) for x in p["rows"]] == [("DEMO", "add")]
    assert p["rows"][0]["remote"] == {"quantity": 1000, "cost": 12.5, "bought_on": "2026-03-24"}
    n = len(fake.calls)
    r = c.post("/api/broker/dnse/sync", json={"symbols": ["demo"], "confirm": True})
    assert r.json()["results"] == [{"symbol": "DEMO", "result": "added"}]
    assert len(fake.calls) == n                                                # dùng lại ảnh chụp vừa xem trước
    h = c.get("/api/portfolio").json()["rows"][0]
    assert (h["symbol"], h["quantity"], h["cost"], h["bought_on"]) == ("DEMO", 1000, 12.5, "2026-03-24")
    assert c.get("/api/broker/dnse").json()["synced_at"]

    # DNSE đổi số lượng, giá vốn: cập nhật nhưng giữ ngày mua
    fake.positions = [pos("DEMO", 1500, 13000, "2026-06-01T03:00:00Z")]
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    assert [(x["symbol"], x["action"], x["synced"]) for x in p["rows"]] == [("DEMO", "update", True)]
    assert c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()["results"][0]["result"] == "updated"
    h = c.get("/api/portfolio").json()["rows"][0]
    assert (h["quantity"], h["cost"], h["bought_on"]) == (1500, 13.0, "2026-03-24")

    # Mã không còn trên DNSE: chỉ báo, không xóa; mã không có trong ảnh chụp thì báo lỗi theo dòng
    fake.positions = []
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    assert [(x["symbol"], x["action"]) for x in p["rows"]] == [("DEMO", "missing")]
    r = c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()
    assert r["results"][0]["result"] == "error"
    assert len(c.get("/api/portfolio").json()["rows"]) == 1
    assert c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"]}).status_code == 422   # thiếu confirm

    # Đổi tiểu khoản, ngắt kết nối: Nắm giữ giữ nguyên
    assert c.put("/api/broker/dnse/account", json={"account_no": "0002"}).json()["account_no"] == "0002"
    assert c.get("/api/broker/dnse/preview").json()["rows"][0]["action"] == "missing"
    assert c.put("/api/broker/dnse/account", json={"account_no": "0003"}).json()["code"] == "dnse_bad_account"
    assert c.delete("/api/broker/dnse").status_code == 204
    assert c.get("/api/broker/dnse").json() == {"connected": False}
    assert len(c.get("/api/portfolio").json()["rows"]) == 1
    assert not any("registration" in x or ("orders" in x and "/orders/history" not in x) for x in fake.calls)


def test_ma_khong_co_du_lieu_bao_theo_dong(tmp_path, db_url, monkeypatch):
    c, _, fake = admin(tmp_path, db_url, monkeypatch)
    fake.positions = [pos("DEMO", 100, 12000), pos("ZZZ", 100, 10000)]
    import wyckoff.service as service

    real = service.get_ohlcv

    def only_demo(symbol, *a, **k):
        if symbol != "DEMO":
            raise RuntimeError("không có dữ liệu")
        return real(symbol, *a, **k)

    monkeypatch.setattr(service, "get_ohlcv", only_demo)
    connect(c)
    c.get("/api/broker/dnse/preview")
    res = c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO", "ZZZ"], "confirm": True}).json()["results"]
    assert [(r["symbol"], r["result"]) for r in res] == [("DEMO", "added"), ("ZZZ", "error")]


def test_chua_dat_khoa_du_lieu(tmp_path, db_url, monkeypatch):
    c, _, _ = admin(tmp_path, db_url, monkeypatch, data_key=False)
    r = connect(c)
    assert r.status_code == 503 and r.json()["code"] == "data_key_missing"
    assert c.get("/api/broker/dnse").json() == {"connected": False}


def test_chi_admin_ket_noi_theo_config_that(tmp_path, db_url, monkeypatch):
    """Config thật (28/11/2026): Kết nối DNSE tạm chỉ admin, gói Đầy đủ cũng bị chặn, thông báo không gợi ý mua gói."""
    c, mailer, fake = admin(tmp_path, db_url, monkeypatch)
    assert c.get("/api/broker/dnse").status_code == 200                          # admin vẫn dùng được
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    r = c.get("/api/broker/dnse")
    assert r.status_code == 403 and r.json()["code"] == "plan_required"
    assert r.json()["detail"] == "Kết nối DNSE tạm thời chỉ dành cho admin."
    assert c.get("/api/portfolio").json()["broker"] is False                     # không có nút Đồng bộ DNSE
    assert c.get("/api/partners").json()["can_connect"] is False


def test_phan_quyen_va_tach_nguoi_dung(tmp_path, db_url, monkeypatch):
    c, mailer, fake = admin(tmp_path, db_url, monkeypatch, plans_path=plans_with_broker(tmp_path))
    assert connect(c).status_code == 200
    new_user(c, mailer, "lan@vidu.vn")                                          # bản miễn phí: không có kết nối DNSE
    r = c.get("/api/broker/dnse")
    assert r.status_code == 403 and r.json()["code"] == "plan_required"
    give_plan(c, "lan@vidu.vn", "month")
    assert c.get("/api/broker/dnse").json() == {"connected": False}            # không thấy kết nối của admin
    assert c.get("/api/broker/dnse/preview").json()["code"] == "dnse_not_connected"
    assert c.delete("/api/broker/dnse").status_code == 204
    assert login(c).status_code == 200
    assert c.get("/api/broker/dnse").json()["connected"] is True              # người khác ngắt không ảnh hưởng admin


def test_dnse_base_url_doc_tu_env_file(monkeypatch):
    """serve.py không nạp .env vào os.environ: URL Sandbox ghi trong .env vẫn phải được dùng."""
    from wyckoff import alerts, secret_files
    from wyckoff.web.store import Settings
    monkeypatch.delenv("WYCKOFF_DNSE_BASE_URL", raising=False)
    monkeypatch.setattr(secret_files, "read_secret", lambda name, *a, **kw: None)
    monkeypatch.setattr(alerts, "read_env_file", lambda path: {"WYCKOFF_DNSE_BASE_URL": "https://sb-openapi.dnse.com.vn/"})
    assert Settings().dnse_base_url == "https://sb-openapi.dnse.com.vn"
    monkeypatch.setattr(alerts, "read_env_file", lambda path: {})
    assert Settings().dnse_base_url == "https://openapi.dnse.com.vn"
    monkeypatch.setenv("WYCKOFF_DNSE_BASE_URL", "https://dnse.test")
    assert Settings().dnse_base_url == "https://dnse.test"                   # biến môi trường được ưu tiên


# ------------------------------------------------------------------ khớp với lịch sử lệnh (#69)

def order(oid, symbol: str, side: str, qty: int, price: float, day: str, *, filled: int | None = None,
          status: str = "Filled", **kw) -> dict:
    """Một dòng lịch sử lệnh theo đặc tả DNSE (`transDate` yyyy-mm-dd, giá bằng đồng)."""
    return {"id": oid, "symbol": symbol, "side": side, "orderType": "LO", "price": price, "quantity": qty,
            "fillQuantity": qty if filled is None else filled, "orderStatus": status, "marketType": "STOCK",
            "transDate": day, "createdDate": f"{day}T02:15:00Z", **kw}


def fill(oid: str, side: str, qty: int, price: float, day: str, symbol: str = "HPG") -> Fill:
    return Fill(oid, symbol, side, qty, price, day, f"{day}T02:15:00Z")


def test_doc_lich_su_lenh():
    """Chỉ giữ phần đã khớp của lệnh cổ phiếu; giá khớp trung bình nếu có, không thì giá đặt; xếp theo ngày giao dịch."""
    data = {"total": 7, "data": [
        order("20261112_9", "FPT", "NS", 200, 98000, "2026-11-12", averagePrice=98300),
        order(16110, "HPG", "NB", 1000, 27200, "2026-11-19T00:00:00.000Z", createdDate="2026-11-19T14:55:08.255Z"),           # Sandbox: id số, không có averagePrice
        order("20261110_3", "SSI", "NB", 500, 25000, "2026-11-10", filled=200, status="Canceled"),
        order("20261110_4", "VNM", "NB", 100, 60000, "2026-11-10", filled=0, status="Rejected"),
        order("20261110_5", "VN30F2612", "NB", 1, 1834500, "2026-11-10", marketType="DERIVATIVE"),
        order("20261110_6", "MWG", "XX", 100, 50000, "2026-11-10"),
        order("20261231_1", "HPG", "NS", 100, 28000, "2026-12-31"),                   # sau hôm nay: lấy hôm nay
    ]}
    fills, complete = parse_fills(data, TODAY)
    assert complete
    assert fills == [Fill("20261110_3", "SSI", "buy", 200, 25.0, "2026-11-10", "2026-11-10T02:15:00Z"),
                     Fill("20261112_9", "FPT", "sell", 200, 98.3, "2026-11-12", "2026-11-12T02:15:00Z"),
                     Fill("16110", "HPG", "buy", 1000, 27.2, "2026-11-19", "2026-11-19T14:55:08.255Z"),
                     Fill("20261231_1", "HPG", "sell", 100, 28.0, "2026-11-19", "2026-12-31T02:15:00Z")]
    assert parse_fills({"total": 9, "data": data["data"]}, TODAY)[1] is False   # DNSE trả thiếu dòng


def test_khop_lenh_mua_them_va_chot():
    h = Holding("HPG", 1000, 27.0, "2026-01-02")
    fills = [fill("A1", "buy", 1000, 27.0, "2026-01-02"),     # lệnh mua đầu: đã nằm trong Nắm giữ
             fill("B0", "buy", 100, 20.0, "2025-12-30"),      # trước ngày mua đầu: không xét
             fill("A2", "buy", 500, 30.0, "2026-03-01"),
             fill("A3", "sell", 300, 32.0, "2026-04-01"),
             fill("A4", "sell", 100, 25.0, "2026-05-01")]
    steps, cost = plan_steps(h, 1200, fills[:4])
    assert steps == [Step("buy", "A2", "2026-03-01", 500, 30.0), Step("close", "A3", "2026-04-01", 300, 32.0, "profit")]
    assert cost == 28.0
    steps, _ = plan_steps(h, 1100, fills)
    assert [(s.order_id, s.side) for s in steps] == [("A2", None), ("A3", "profit"), ("A4", "loss")]   # 25 < giá vốn 28
    assert plan_steps(h, 1100, fills[:4]) is None                       # không đoạn lệnh nào giải thích được
    assert plan_steps(h, 1000, fills[:2]) is None                       # không chênh: không có gì để ghi
    assert plan_steps(h, 0, [fill("S1", "sell", 1000, 30.0, "2026-06-01")])[0][0].kind == "close"
    assert plan_steps(h, 0, [fill("S1", "sell", 1500, 30.0, "2026-06-01")]) is None   # bán quá số đang giữ
    assert plan_steps(h, 300, [fill("S1", "sell", 1000, 30.0, "2026-06-01"),
                               fill("S2", "buy", 300, 31.0, "2026-06-02")]) is None   # mua sau khi đã bán hết


def test_lenh_khop_them_chi_con_phan_moi():
    fills = [fill("A1", "buy", 500, 27.0, "2026-03-01"), fill("A2", "buy", 300, 28.0, "2026-03-02")]
    assert open_fills(fills, {"A1": 200, "A2": 300}) == [fill("A1", "buy", 300, 27.0, "2026-03-01")]


def test_xem_truoc_theo_lich_su_lenh():
    local = [Holding("HPG", 1000, 27.0, "2026-01-02"), Holding("FPT", 100, 90, "2026-02-01"), Holding("VNM", 50, 60, "2026-03-01"),
             Holding("SSI", 100, 25, "2026-03-01")]
    remote = [RemoteHolding("HPG", 1500, 28.1, "2026-01-02"), RemoteHolding("FPT", 200, 92, "2026-02-01")]
    fills = [fill("A2", "buy", 500, 30.0, "2026-03-01"), fill("V1", "sell", 50, 70.0, "2026-04-01", "VNM")]
    rows = {r["symbol"]: r for r in build_preview(local, remote, set(), fills)}
    assert rows["HPG"]["method"] == "history" and rows["HPG"]["cost_after"] == 28.0
    assert rows["HPG"]["steps"] == [{"kind": "buy", "side": None, "date": "2026-03-01", "quantity": 500, "price": 30.0,
                                     "order_id": "A2"}]
    assert (rows["FPT"]["method"], rows["FPT"]["steps"]) == ("direct", None)
    assert rows["VNM"]["action"] == "missing" and rows["VNM"]["method"] == "history"
    assert rows["VNM"]["steps"][0]["side"] == "profit"
    assert rows["SSI"]["action"] == "missing" and rows["SSI"]["method"] is None


def test_lenh_khop_da_dung_tach_nguoi_dung(db):
    s = BrokerStore(db, "a", SecretStore(db, "a", Keyring.from_values(new_key())))
    s.record_fills([("A1", "HPG", "absorbed", 1000, None), ("A2", "HPG", "buy", 300, 7)], "2026-11-19T10:00:00+07:00")
    s.record_fills([("A2", "HPG", "buy", 200, 8)], "2026-11-20T10:00:00+07:00")
    assert s.used_fills() == {"A1": 1000, "A2": 500}
    assert s.for_user("b").used_fills() == {}
    s.connect(KEY, SECRET, "0001", "2026-11-19T10:00:00+07:00")
    assert s.disconnect() and s.used_fills() == {"A1": 1000, "A2": 500}   # lịch sử đã ghi vào Nắm giữ, giữ lại


def test_dong_bo_theo_lich_su_lenh(tmp_path, db_url, monkeypatch):
    """Phần chênh số lượng thành lệnh Mua thêm và Chốt với ngày, giá khớp thật; không ghi một lệnh hai lần."""
    c, _, fake = admin(tmp_path, db_url, monkeypatch)
    fake.positions = [pos("DEMO", 1000, 12500, "2023-03-01T03:00:00Z")]
    fake.history = [order("A1", "DEMO", "NB", 1000, 12500, "2023-03-01")]
    connect(c)
    p = c.get("/api/broker/dnse/preview").json()
    assert p["history"] == "ok" and p["rows"][0]["action"] == "add"
    assert c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()["results"][0]["result"] == "added"

    # Mua thêm 500, bán 300: lệnh A1 đã nằm trong lần thêm mới nên không đem ra khớp nữa
    fake.history += [order("A2", "DEMO", "NB", 500, 13000, "2023-06-01", averagePrice=13100),
                     order("A3", "DEMO", "NS", 300, 15000, "2023-06-05")]
    fake.positions = [pos("DEMO", 1200, 12700, "2023-03-01T03:00:00Z")]
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    row = p["rows"][0]
    assert (row["action"], row["method"]) == ("update", "history")
    assert [(s["kind"], s["side"], s["date"], s["quantity"], s["price"]) for s in row["steps"]] == [
        ("buy", None, "2023-06-01", 500, 13.1), ("close", "profit", "2023-06-05", 300, 15.0)]
    r = c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()
    assert r["results"] == [{"symbol": "DEMO", "result": "replayed", "steps": 2}]
    h = c.get("/api/portfolio").json()["rows"][0]
    assert (h["quantity"], h["cost"], h["bought_on"]) == (1200, 12.7, "2023-03-01")   # ngày mua đầu giữ nguyên
    closed = c.get("/api/portfolio/closed").json()["rows"]
    assert [(x["quantity"], x["sale"]["sell_price"], x["sale"]["sell_date"], x["sale"]["side"], x["partial"]) for x in closed] == [
        (300, 15.0, "2023-06-05", "profit", {"sold": 300, "before": 1500})]
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    assert p["rows"][0]["action"] == "same"                                       # không ghi lại A2, A3

    # Bán hết: mã rời Nắm giữ qua lệnh Chốt
    fake.history.append(order("A4", "DEMO", "NS", 1200, 11000, "2023-06-06"))
    fake.positions = []
    row = c.get("/api/broker/dnse/preview?refresh=true").json()["rows"][0]
    assert (row["action"], row["method"], row["steps"][0]["side"]) == ("missing", "history", "loss")
    r = c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()
    assert r["results"][0]["result"] == "replayed"
    assert c.get("/api/portfolio").json()["rows"] == []
    assert len(c.get("/api/portfolio/closed").json()["rows"]) == 2


def test_lich_su_thieu_thi_sua_thang(tmp_path, db_url, monkeypatch):
    c, _, fake = admin(tmp_path, db_url, monkeypatch)
    fake.positions = [pos("DEMO", 1000, 12500, "2023-03-01T03:00:00Z")]
    connect(c)
    c.get("/api/broker/dnse/preview")
    c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True})
    fake.positions = [pos("DEMO", 1500, 12666.7, "2023-03-01T03:00:00Z")]
    fake.history = [order("A2", "DEMO", "NB", 500, 13000, "2023-06-01")]
    fake.history_total = 5                                                        # DNSE trả thiếu dòng
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    assert p["history"] == "incomplete" and p["rows"][0]["method"] == "direct"
    assert c.post("/api/broker/dnse/sync", json={"symbols": ["DEMO"], "confirm": True}).json()["results"][0]["result"] == "updated"
    fake.history_total = None
    p = c.get("/api/broker/dnse/preview?refresh=true").json()
    assert p["history"] == "ok" and p["rows"][0]["action"] == "same"            # đã khớp: không có gì để ghi
