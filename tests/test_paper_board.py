"""Tab Bảng giá của Đầu tư giả lập (#85): giá cuối phiên từ cache, Trần/Sàn theo sàn, lọc nhóm, cờ đang giữ."""
from __future__ import annotations

from pathlib import Path

from tests.test_accounts import make, new_user
from tests.test_paper_api import NOW
from wyckoff.paper.board import _TAILS, board, finish_row, merge_depth, read_candles, read_tail, volume_averages
from wyckoff.symbols import SymbolInfo
from wyckoff.ticks import TickStore


def write(cache: Path, sym: str, rows: list[tuple[str, float, float]]) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    lines = ["date,open,high,low,close,volume"] + [f"{d},{c},{c},{c},{c},{v}" for d, c, v in rows]
    (cache / f"{sym}_1D.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")


def seed(cache: Path) -> None:
    write(cache, "HPG", [("2026-11-25", 26.0, 1e6), ("2026-11-26", 27.0, 2e6), ("2026-11-27", 28.85, 14_858_100)])
    write(cache, "PVS", [("2026-11-26", 30.0, 5e5), ("2026-11-27", 29.0, 6e5)])
    write(cache, "OLD", [("2026-11-25", 10.0, 1e5), ("2026-11-26", 10.0, 1e5)])     # tạm ngừng: phiên cũ hơn


def test_doc_hai_dong_cuoi_va_dem_theo_mtime(tmp_path):
    seed(tmp_path)
    t = read_tail(tmp_path / "HPG_1D.csv")
    assert t is not None and t.last[1] == 28.85 and t.prev[1] == 27.0 and t.last[3:] == (28.85, 28.85)
    assert read_tail(tmp_path / "ZZZ_1D.csv") is None


def test_bang_gia_tran_san_theo_san_va_phien_cu(tmp_path):
    seed(tmp_path)
    out = board(tmp_path, ["HPG", "PVS", "OLD", "ZZZ"], {"HPG": "HOSE", "PVS": "HNX"}, {"HPG": "Hòa Phát"})
    rows = {r["symbol"]: r for r in out["rows"]}
    assert out["session_day"] == "2026-11-27" and set(rows) == {"HPG", "PVS", "OLD"}
    hpg = rows["HPG"]
    assert (hpg["ref"], hpg["floor"], hpg["ceiling"], hpg["name"]) == (27.0, 25.15, 28.85, "Hòa Phát")   # HOSE ±7%
    assert (hpg["high"], hpg["low"], hpg["bid"], hpg["offer"], hpg["foreign"], hpg["live"]) == (28.85, 28.85, [], [], None, False)
    assert hpg["change"] == 1.85 and hpg["change_pct"] == 6.85 and hpg["volume"] == 14_858_100
    assert (rows["PVS"]["floor"], rows["PVS"]["ceiling"]) == (27.0, 33.0)                              # HNX ±10%
    assert rows["OLD"]["stale"] and not hpg["stale"]
    assert rows["OLD"]["exchange"] is None and rows["OLD"]["ceiling"] is None


def test_tran_san_theo_san_cua_phien_khi_ma_chuyen_san(tmp_path):
    """SHS chuyển HNX sang HOSE từ 28/12/2026: phiên 23/12 giữ biên độ 10% và bước giá HNX, phiên 28/12 là 7%."""
    shs = SymbolInfo("SHS", "HOSE", "SHS", "", "HNX", "2026-12-28")
    days = [("2026-12-22", 11.5, 1e6), ("2026-12-23", 11.5, 1e6)]
    out = []
    for rows in (days, [*days, ("2026-12-28", 11.6, 1e6)]):
        write(tmp_path, "SHS", rows)
        _TAILS.clear()                                          # hai lần ghi có thể cùng mtime
        row = board(tmp_path, ["SHS"], {"SHS": shs.exchange}, exchange_on=lambda s, day: shs.exchange_on(day))["rows"][0]
        out.append((row["session"], row["exchange"], row["floor"], row["ceiling"]))
    assert out == [("2026-12-23", "HOSE", 10.4, 12.6), ("2026-12-28", "HOSE", 10.7, 12.3)]


def test_api_loc_nhom_va_co_dang_giu(tmp_path, db_url):
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/paper/board").json()
    hpg = next(r for r in body["rows"] if r["symbol"] == "HPG")
    assert hpg["price_state"] == "ceiling" and hpg["vn30"] and not hpg["held"]
    assert [r["symbol"] for r in c.get("/api/paper/board?group=vn30").json()["rows"]] == ["HPG"]
    assert [r["symbol"] for r in c.get("/api/paper/board?group=vn100").json()["rows"]] == ["HPG"]   # rổ vn100_symbols
    pvs = next(r for r in c.get("/api/paper/board?group=hose").json()["rows"] if r["symbol"] == "PVS")   # HNX sang HOSE
    assert (pvs["exchange"], pvs["floor"], pvs["ceiling"]) == ("HOSE", 27.0, 33.0)      # phiên 27/11: còn biên độ HNX
    for old in ("hnx", "hnx30"):                                # trang mở từ trước khi đổi: không lỗi, không có mã
        assert c.get(f"/api/paper/board?group={old}").json()["rows"] == []
    assert c.get("/api/paper/board?group=held").json()["rows"] == []
    assert c.get("/api/paper/board?group=abc").status_code == 422
    assert "quantity" not in hpg and "cost_vnd" not in hpg       # không lộ số lượng, giá vốn


def test_api_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper/board").status_code == 401


DEPTH = {"ref": 28.85, "ceiling": 30.85, "floor": 26.85,
         "bid": [{"price": 28.8, "qty": 1000}, {"price": 28.75, "qty": 2000}, {"price": 28.7, "qty": 3000},
                 {"price": 28.65, "qty": 9}],
         "offer": [{"price": 28.85, "qty": 500}], "foreign": {"buy": 1200, "sell": 300, "room": 5_000_000},
         "trade": {"price": 29.5, "volume": 2_000_000, "high": 29.6, "low": 28.9}}


def test_ghep_anh_chup_chi_lay_buoc_gia_va_nuoc_ngoai(tmp_path):
    seed(tmp_path)
    row = board(tmp_path, ["HPG"], {"HPG": "HOSE"})["rows"][0]
    out = merge_depth(row, DEPTH, live=False)
    assert [x["price"] for x in out["bid"]] == [28.8, 28.75, 28.7] and out["offer"][0]["qty"] == 500
    assert out["foreign"] == {"buy": 1200, "sell": 300, "room": 5_000_000}
    assert (out["price"], out["ref"], out["volume"], out["live"]) == (28.85, 27.0, 14_858_100, False)   # giá từ cache
    assert row["bid"] == []                                                                         # không sửa dòng gốc


def test_ghep_truc_tiep_lay_gia_khop_va_tham_chieu_hom_nay(tmp_path):
    seed(tmp_path)
    row = board(tmp_path, ["HPG"], {"HPG": "HOSE"})["rows"][0]
    out = merge_depth(row, {**DEPTH, "session": "2026-11-28"}, live=True)
    assert (out["price"], out["ref"], out["ceiling"], out["floor"]) == (29.5, 28.85, 30.85, 26.85)
    assert (out["change"], out["change_pct"], out["volume"], out["high"], out["low"]) == (0.65, 2.25, 2_000_000, 29.6, 28.9)
    assert out["live"] and out["session"] == "2026-11-28" and not out["stale"]
    no_ref = merge_depth(row, {**DEPTH, "ref": None, "ceiling": None, "floor": None}, live=True)
    assert (no_ref["ref"], no_ref["ceiling"], no_ref["floor"]) == (28.85, 30.85, 26.85)   # TC = đóng cửa cache, biên HOSE


def test_api_bang_gia_ghep_anh_chup_cung_phien(tmp_path, db_url):
    from datetime import date
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    store: TickStore = c.app.state.ticks
    store.save_snapshots([("HPG", date(2026, 11, 27), "2026-11-27T14:45:00+07:00", DEPTH),
                          ("PVS", date(2026, 11, 26), "2026-11-26T14:45:00+07:00", DEPTH)])   # PVS: phiên khác cache
    new_user(c, mailer, "lan@vidu.vn")
    rows = {r["symbol"]: r for r in c.get("/api/paper/board").json()["rows"]}
    hpg = rows["HPG"]
    assert [x["state"] for x in hpg["bid"]] == ["up", "up", "up"] and hpg["offer"][0]["state"] == "ceiling"
    assert hpg["foreign"]["room"] == 5_000_000 and hpg["high_state"] == "ceiling" and not hpg["live"]
    assert rows["PVS"]["bid"] == [] and rows["PVS"]["foreign"] is None


def test_ghep_truc_tiep_chua_khop_la_dong_hom_nay(tmp_path):
    """Trong phiên mã mới có dư mua bán, chưa khớp: Trần, Sàn, TC hôm nay, giá khớp trống, không lẫn giá phiên trước."""
    seed(tmp_path)
    row = board(tmp_path, ["HPG"], {"HPG": "HOSE"})["rows"][0]
    out = merge_depth(row, {**DEPTH, "trade": None, "session": "2026-11-28"}, live=True)
    assert (out["price"], out["ref"], out["ceiling"], out["floor"]) == (None, 28.85, 30.85, 26.85)
    assert (out["change"], out["change_pct"], out["volume"], out["high"], out["low"]) == (None, None, 0, None, None)
    assert out["live"] and out["session"] == "2026-11-28" and [x["price"] for x in out["bid"]] == [28.8, 28.75, 28.7]
    no_ref = merge_depth(row, {**DEPTH, "trade": None, "ref": None, "ceiling": None, "floor": None}, live=True)
    assert no_ref["ref"] == 28.85 and no_ref["price"] is None             # TC = đóng cửa phiên trước trong cache


def test_api_bang_gia_lay_anh_chup_moi_nhat_khi_cache_chua_co_phien_vua_dong(tmp_path, db_url):
    """Sau 15:00, cache/ chưa có giá phiên vừa đóng: bảng giá vẫn hiện 3 bước giá của ảnh chụp mới nhất (ngày mới hơn cache)."""
    from datetime import date
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    c.app.state.ticks.save_snapshots([("HPG", date(2026, 11, 30), "2026-11-30T14:45:00+07:00", DEPTH)])
    new_user(c, mailer, "lan@vidu.vn")
    rows = {r["symbol"]: r for r in c.get("/api/paper/board").json()["rows"]}
    assert len(rows["HPG"]["bid"]) == 3 and rows["HPG"]["foreign"]["room"] == 5_000_000
    assert rows["PVS"]["bid"] == []


def test_api_bang_gia_truc_tiep_cho_thanh_vien_ma_moi(tmp_path, db_url):
    """#98: thành viên kích hoạt bằng mã mời xem 3 bước giá trực tiếp trên Bảng giá như ở tab Đặt lệnh (trước đây chỉ
    admin và phiên chơi thử); tài khoản chưa kích hoạt không được xem dữ liệu trực tiếp."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from tests.test_realtime import KEY, SECRET
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache), realtime=True, dnse_md_api_key=KEY, dnse_md_api_secret=SECRET)
    now = datetime(2026, 11, 30, 10, 30, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))      # thứ 2, trong phiên
    c.app.state.paper_clock = lambda: now
    c.app.state.paper_secdef = lambda s: None
    c.app.state.realtime_clock = lambda: now
    c.app.state.realtime_autostart = False
    new_user(c, mailer, "lan@vidu.vn")
    from wyckoff.realtime import RealtimeHub
    hub = c.app.state.realtime_hub = RealtimeHub(KEY, SECRET, clock=lambda: now)    # không nối mạng: chỉ nhận message giả
    stamp = {"Seconds": int(now.timestamp()), "Nanos": 0}
    hub.on_message({"T": "q", "boardId": "G1", "marketId": "STO", "symbol": "HPG", "time": stamp,
                    "bid": [{"price": 28.8, "qtty": 100}], "offer": [{"price": 28.85, "qtty": 50}]})

    def hpg() -> dict:
        return next(r for r in c.get("/api/paper/board").json()["rows"] if r["symbol"] == "HPG")

    row = hpg()
    assert row["live"] and row["bid"][0]["price"] == 28.8
    with c.app.state.auth._db.connect(write=True) as conn:
        conn.execute("UPDATE accounts SET activated_at = NULL WHERE login = ?", ("lan@vidu.vn",))
    r = c.get("/api/paper/board")
    assert r.status_code != 200 or not next(x for x in r.json()["rows"] if x["symbol"] == "HPG")["live"]


def test_api_anh_chup_buoc_gia_cho_moi_tai_khoan(tmp_path, db_url):
    """Tài khoản thường (không có realtime) đọc ảnh chụp cuối phiên của mã; mã chưa có thì trống, không lỗi."""
    from datetime import date
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    c.app.state.paper_clock = lambda: NOW.replace(day=28)      # sau phiên 27/11: ảnh chụp là phiên gần nhất
    c.app.state.ticks.save_snapshots([("HPG", date(2026, 11, 27), "2026-11-27T14:45:00+07:00", DEPTH)])
    new_user(c, mailer, "lan@vidu.vn")
    out = c.get("/api/paper/depth-snapshot/HPG").json()
    assert out["status"] == "closed" and out["session_day"] == "2026-11-27"
    assert [x["price"] for x in out["bid"][:3]] == [28.8, 28.75, 28.7] and out["foreign"]["room"] == 5_000_000   # đủ mức đã lưu, giao diện lấy 3 mức đầu
    assert out["trade"]["low"] == 28.9
    none = c.get("/api/paper/depth-snapshot/PVS").json()
    assert none["session_day"] is None and none["bid"] == [] and none["trade"] is None



def test_api_bang_gia_dung_chung_ket_qua_trong_ttl_roi_doc_lai(tmp_path, db_url):
    """Mở Bảng giá liên tiếp không đọc lại file; hết TTL (đặt 0) thì thấy giá mới, và dòng bộ đệm không bị route làm hỏng."""
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    new_user(c, mailer, "lan@vidu.vn")
    assert c.app.state.board_ttl == 5.0                                  # mặc định có bộ đệm
    first = c.get("/api/paper/board").json()
    hpg = next(r for r in first["rows"] if r["symbol"] == "HPG")
    write(cache, "HPG", [("2026-11-26", 27.0, 2e6), ("2026-11-27", 28.85, 14_858_100), ("2026-11-28", 29.5, 1e6)])
    again = c.get("/api/paper/board").json()
    assert next(r for r in again["rows"] if r["symbol"] == "HPG")["price"] == hpg["price"]   # còn trong TTL: chưa đổi
    c.app.state.board_ttl = 0                                            # hết hạn: đọc lại
    fresh = c.get("/api/paper/board").json()
    assert next(r for r in fresh["rows"] if r["symbol"] == "HPG")["price"] == 29.5
    assert c.get("/api/paper/board?group=vn30").json()["rows"][0]["bid"] == []   # lọc nhóm không làm đổi dữ liệu dùng chung


def ngay(n: int) -> list[str]:
    from datetime import date, timedelta
    return [(date(2026, 10, 1) + timedelta(days=i)).isoformat() for i in range(n)]


def test_khoi_luong_trung_binh_20_phien_khong_tinh_phien_dang_so(tmp_path):
    """Giá cuối phiên so với 20 phiên trước nó; phiên hôm nay đang chạy so với 20 phiên cuối của cache. Thiếu phiên thì trống."""
    days = ngay(21)
    write(tmp_path, "HPG", [(d, 27.0, 1000 if i < 20 else 3000) for i, d in enumerate(days)])
    write(tmp_path, "NEW", [(d, 10.0, 1000) for d in days[-5:]])
    assert volume_averages(tmp_path / "HPG_1D.csv") == (1000, 1100)
    assert volume_averages(tmp_path / "NEW_1D.csv") == (None, None) == volume_averages(tmp_path / "ZZZ_1D.csv")
    rows = {r["symbol"]: r for r in board(tmp_path, ["HPG", "NEW"], {"HPG": "HOSE"}, sector_of={"HPG": "Thép"})["rows"]}
    closed = finish_row(rows["HPG"], days[-1])
    assert (closed["volume_pct"], closed["value"], closed["sector"], closed["stale"]) == (300, 81_000_000, "Thép", False)
    assert finish_row(rows["NEW"], days[-1])["volume_pct"] is None and rows["NEW"]["sector"] is None
    live = finish_row(merge_depth(rows["HPG"], {**DEPTH, "session": "2026-11-28"}, live=True), "2026-11-28")
    assert live["volume_pct"] == round(2_000_000 / 1100 * 100)
    assert not {"avg_volume", "avg_volume_next", "cache_session"} & set(live)


def test_dong_hoan_chinh_du_mua_ban_nuoc_ngoai_rong_va_phien_cu(tmp_path):
    """Trong phiên, mã chưa có giá hôm nay phải bị đánh dấu phiên cũ dù cùng phiên với mọi mã khác trong cache."""
    seed(tmp_path)
    rows = {r["symbol"]: r for r in board(tmp_path, ["HPG", "PVS"], {"HPG": "HOSE", "PVS": "HNX"})["rows"]}
    hpg = finish_row(merge_depth(rows["HPG"], {**DEPTH, "session": "2026-11-28"}, live=True), "2026-11-28")
    pvs = finish_row(rows["PVS"], "2026-11-28")
    assert (hpg["bid_total"], hpg["offer_total"], hpg["foreign_net"], hpg["stale"]) == (6000, 500, 900, False)
    assert pvs["stale"] and (pvs["bid_total"], pvs["offer_total"], pvs["foreign_net"]) == (None, None, None)
    chua_khop = finish_row(merge_depth(rows["HPG"], {**DEPTH, "trade": None, "session": "2026-11-28"}, live=True), "2026-11-28")
    assert chua_khop["value"] is None


def test_api_nen_ngay_cho_ngan_chi_tiet(tmp_path, db_url):
    cache = tmp_path / "cache"
    write(cache, "HPG", [(d, 27.0, 1000) for d in ngay(70)])
    assert read_candles(cache / "HPG_1D.csv", 2)[0] == {"t": ngay(70)[-2], "o": 27.0, "h": 27.0, "l": 27.0, "c": 27.0, "v": 1000}
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    assert c.get("/api/paper/candles/HPG").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    assert len(c.get("/api/paper/candles/hpg").json()["candles"]) == 60
    assert c.get("/api/paper/candles/ZZZ").status_code == 404
