"""Chuông thông báo (docs/notifications.md): store, tin của lệnh và lần khớp giả lập, giải đấu, API, tách người dùng."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest

from tests.test_paper_api import client as paper_client
from tests.test_paper_api import demo_ref
from wyckoff import notifications as nt
from wyckoff.contest_notices import ranked
from wyckoff.contests import ContestStore, load_contest_config
from wyckoff.notifications import NotificationNotFound, NotificationStore
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import Fill, MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import PaperStore

HOL = load_holidays()
DAY = date(2026, 11, 23)       # thứ Hai; T+2 là 26/11
SELL_DAY = date(2026, 11, 26)


def at(d: date, hh: int, mm: int = 0, ss: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm, ss), TZ)


def bars(*rows, day=DAY, start=(9, 15)):
    t0 = at(day, *start)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


@pytest.fixture
def notes(db):
    return NotificationStore(db, "lan", now=lambda: at(DAY, 10))


@pytest.fixture
def paper(db):
    return PaperStore(db, "lan", PaperConfig(), HOL)


def kinds(store: NotificationStore, category: str | None = None) -> list[tuple[str, str]]:
    return [(x["kind"], x["title"]) for x in store.list(category)["items"]]


# ---------------------------------------------------------------------- định dạng

def test_dinh_dang_so_kieu_viet_nam():
    assert nt.qty_text(1200) == "1.200"
    assert nt.money_text(-597314) == "-597.314 đ"
    assert nt.pnl_text(-597314, -9.46) == "-597.314 đ (-9,46%)"
    assert nt.pnl_text(2450000, 12.45) == "+2.450.000 đ (+12,45%)"
    assert nt.pnl_text(0, 0.0) == "0 đ (0,00%)"
    assert nt.pct_text(-1.71) == "-1,71%"
    assert nt.price_text("LO", 25.45) == "25.45" and nt.price_text("ATC", None) == "ATC"


# ---------------------------------------------------------------------- store

def test_ghi_lap_khong_trung_va_ghi_de_danh_dau_chua_doc(notes):
    notes.add("trade", "placed", "Lệnh đã đặt", "Mua 100 HPG", key="k1")
    notes.add("trade", "placed", "Khác", "Khác", key="k1")
    [n] = notes.list()["items"]
    assert (n["title"], n["read"]) == ("Lệnh đã đặt", False)
    notes.mark_read(n["id"])
    notes.add("trade", "partial", "Khớp một phần", "300/1.000", key="k1", replace=True)
    [n] = notes.list()["items"]
    assert (n["kind"], n["body"], n["read"]) == ("partial", "300/1.000", False)
    with pytest.raises(ValueError):
        notes.add("khac", "x", "x", "x", key="k2")


def test_tom_tat_theo_nhom_trang_va_doc_het(notes):
    for i in range(5):
        notes.add("trade", "placed", f"Lệnh {i}", "b", key=f"t{i}")
    notes.add("contest", "ranked", "Kết quả phiên", "b", key="c1")
    s = notes.summary()
    assert s["unread"] == 6
    assert [(g["key"], g["unread"], g["latest"] and g["latest"]["title"]) for g in s["categories"]] == \
        [("trade", 5, "Lệnh 4"), ("risk", 0, None), ("contest", 1, "Kết quả phiên"), ("journey", 0, None),
         ("account", 0, None)]
    page = notes.list("trade", limit=2)
    assert [x["title"] for x in page["items"]] == ["Lệnh 4", "Lệnh 3"] and page["next"] is not None
    rest = notes.list("trade", before=page["next"], limit=10)
    assert [x["title"] for x in rest["items"]] == ["Lệnh 2", "Lệnh 1", "Lệnh 0"] and rest["next"] is None
    assert notes.mark_all_read("trade") == 5
    assert notes.summary()["unread"] == 1
    assert notes.mark_all_read() == 1 and notes.summary()["unread"] == 0


def test_hoan_tac_doc_het_chi_tra_lai_tin_vua_doc(notes):
    for i in range(3):
        notes.add("trade", "placed", f"Lệnh {i}", "b", key=f"t{i}", data={"symbol": "HPG"})
    first = notes.list(oldest=True)["items"][0]
    assert first["symbol"] == "HPG"
    notes.mark_read(first["id"])
    ids = notes.read_all()
    assert len(ids) == 2 and first["id"] not in ids
    assert notes.for_user("minh").mark_unread(ids) == 0 and notes.summary()["unread"] == 0
    assert notes.mark_unread(ids) == 2
    assert {x["id"] for x in notes.list(read=False)["items"]} == set(ids)


def test_moi_nguoi_chi_doc_va_danh_dau_tin_cua_minh(notes):
    notes.add("trade", "placed", "Của Lan", "b", key="k")
    nid = notes.list()["items"][0]["id"]
    minh = notes.for_user("minh")
    assert minh.list()["items"] == [] and minh.summary()["unread"] == 0
    with pytest.raises(NotificationNotFound):
        minh.get(nid)
    with pytest.raises(NotificationNotFound):
        minh.mark_read(nid)
    assert minh.mark_all_read() == 0
    assert notes.get(nid).read is False


def test_don_tin_qua_han_giu(notes):
    notes.add("trade", "placed", "Cũ", "b", key="old", at=at(DAY, 10) - timedelta(days=100))
    notes.add("trade", "placed", "Mới", "b", key="new")
    assert notes.prune(at(DAY, 10), dry_run=True) == 1
    assert notes.prune(at(DAY, 10)) == 1
    assert [x["title"] for x in notes.list()["items"]] == ["Mới"]


# ---------------------------------------------------------------------- Đầu tư giả lập

def test_dat_khop_het_va_ban_co_lai_lo_da_chot(paper, notes):
    paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    assert kinds(notes) == [("placed", "Lệnh đã đặt")]
    assert notes.list()["items"][0]["body"] == "Mua 1.000 HPG giá 27.00"
    paper.settle_session(DAY, "HPG", bars((27.2, 27.3, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    top = notes.list()["items"][0]
    assert (top["kind"], top["title"]) == ("filled", "Khớp toàn bộ")
    assert top["body"] == "Mua 1.000 HPG giá 27.00: khớp 1.000, giá TB 27.00"
    assert top["link"] == "/dau-tu-gia-lap/so-lenh"
    data = notes.get(top["id"]).data
    assert (data["value_vnd"], data["fee_vnd"], data["tax_vnd"], data["avg_price"]) == (27_000_000, 40_500, 0, 27.0)
    assert "realized_vnd" not in data and data["account"] == "Tập luyện"

    paper.place("HPG", "HOSE", "sell", "LO", 28.0, 1_000, ref_k=27.5, now=at(SELL_DAY, 13, 5))
    paper.settle_session(SELL_DAY, "HPG", bars((27.9, 28.2, 27.9, 28.1, 50_000), day=SELL_DAY, start=(13, 10)),
                         now=at(SELL_DAY, 15, 30))
    top = notes.list()["items"][0]
    data = notes.get(top["id"]).data
    net = 28_000_000 - 42_000 - 28_000
    assert (data["realized_vnd"], data["realized_pct"]) == (net - 27_040_500, 3.29)
    assert top["body"].endswith("Lãi lỗ đã chốt +889.500 đ (+3,29%)")
    assert notes.summary()["unread"] == 4


def test_huy_truoc_phien_va_huy_trong_phien(paper, notes):
    o = paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    paper.cancel(o.id, at(DAY, 8, 45))
    assert kinds(notes)[0] == ("canceled", "Lệnh đã hủy")
    o = paper.place("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.10, now=at(DAY, 9, 14))
    day = bars((26.8, 26.9, 26.7, 26.8, 10_000), (26.8, 26.9, 26.7, 26.8, 10_000))
    paper.cancel(o.id, at(DAY, 9, 16, 30), bars=day)
    top = notes.list()["items"][0]                      # hủy trong phiên đóng ngay: báo khớp một phần
    assert (top["kind"], top["title"]) == ("partial_closed", "Khớp một phần")
    assert "khớp 1.000/3.000" in top["body"] and "hủy giữa phiên" in top["body"]


def test_huy_khi_chua_khop_gi_cap_nhat_tin_yeu_cau_huy(paper, notes):
    o = paper.place("HPG", "HOSE", "buy", "LO", 26.0, 1_000, ref_k=27.10, now=at(DAY, 9, 14))
    paper.cancel(o.id, at(DAY, 9, 20), bars=bars((27.0, 27.1, 26.9, 27.0, 50_000), *[(27.0, 27.1, 26.9, 27.0, 50_000)] * 4))
    paper.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    titles = [x["title"] for x in notes.list()["items"]]
    assert titles == ["Lệnh đã hủy", "Lệnh đã đặt"]       # một dòng cho việc hủy, không thêm dòng đóng lệnh


def test_het_han_va_chay_lai_job_khong_ghi_trung(paper, notes):
    paper.place("HPG", "HOSE", "buy", "LO", 26.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    paper.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    paper.settle_session(DAY, "HPG", bars((27.0, 27.1, 26.9, 27.0, 50_000)), now=at(DAY, 16, 40))
    assert kinds(notes) == [("expired", "Lệnh hết hạn"), ("placed", "Lệnh đã đặt")]
    assert "chưa khớp (hết phiên)" in notes.list()["items"][0]["body"]


def test_sua_lenh_co_tin_lenh_da_sua_khong_co_tin_dong_lenh_cu(paper, notes):
    o = paper.place("HPG", "HOSE", "buy", "LO", 26.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    paper.modify(o.id, 26.5, 1_000, at(DAY, 8, 40))
    assert kinds(notes) == [("modified", "Lệnh đã sửa"), ("placed", "Lệnh đã đặt")]
    paper.settle_session(DAY, "HPG", bars((26.6, 26.7, 26.4, 26.5, 50_000)), now=at(DAY, 15, 30))
    assert [k for k, _ in kinds(notes)] == ["filled", "modified", "placed"]


def _sua_sau_khi_khop_400(paper, side="buy", day=DAY, h=10):
    """Lệnh 1.000 giá 27,0 khớp 400 rồi sửa giá 27,05: lệnh mới còn khớp được 600."""
    o = paper.place("HPG", "HOSE", side, "LO", 27.0, 1_000, ref_k=27.10, now=at(day, h, 0))
    paper.apply_live(o.id, [Fill(at(day, h, 1), 27.0, 400)], at(day, h, 1))
    return paper.modify(o.id, 27.05, 1_000, at(day, h, 2), live=True)


def test_lenh_da_sua_ghi_tong_da_khop_ca_phan_o_lenh_truoc(paper, notes):
    new = _sua_sau_khi_khop_400(paper)
    paper.apply_live(new.id, [Fill(at(DAY, 10, 3), 27.05, 200)], at(DAY, 10, 3))
    top = notes.list()["items"][0]
    assert top["body"] == "Mua 1.000 HPG giá 27.05: đã khớp 600/1.000 (400 ở lệnh trước), giá TB lệnh này 27.05"
    data = notes.get(top["id"]).data                     # giá trị, phí là của lệnh này: `filled` không gồm lệnh trước
    assert (data["filled"], data["prior_filled"], data["value_vnd"]) == (200, 400, 5_410_000)
    paper.apply_live(new.id, [Fill(at(DAY, 10, 4), 27.05, 400)], at(DAY, 10, 4))
    top = notes.list()["items"][0]
    assert (top["title"], top["body"]) == ("Khớp toàn bộ", "Mua 1.000 HPG giá 27.05: khớp 1.000 (400 ở lệnh trước), "
                                                           "giá TB lệnh này 27.05")


@pytest.mark.parametrize("filled, title, body", [
    (200, "Khớp một phần", "khớp 600/1.000 (400 ở lệnh trước), giá TB lệnh này 27.05, phần còn lại hết hiệu lực (hết phiên)"),
    (0, "Lệnh hết hạn", "đã khớp 400 ở lệnh trước, phần còn lại hết hiệu lực (hết phiên)")])
def test_lenh_da_sua_het_phien_ghi_phan_khop_o_lenh_truoc(paper, notes, filled, title, body):
    new = _sua_sau_khi_khop_400(paper)
    if filled:
        paper.apply_live(new.id, [Fill(at(DAY, 10, 3), 27.05, filled)], at(DAY, 10, 3))
    paper.settle_session(DAY, "HPG", bars(*[(28.0, 28.1, 27.9, 28.0, 50_000)] * 3, start=(10, 5)), now=at(DAY, 15, 30))
    top = notes.list()["items"][0]
    assert (top["title"], top["body"]) == (title, f"Mua 1.000 HPG giá 27.05: {body}")


@pytest.mark.parametrize("filled, body", [(200, "đã khớp 600 (400 ở lệnh trước), hủy phần còn lại"),
                                          (0, "đã khớp 400 ở lệnh trước, hủy phần còn lại")])
def test_huy_lenh_da_sua_ghi_phan_khop_o_lenh_truoc(paper, notes, filled, body):
    new = _sua_sau_khi_khop_400(paper)
    if filled:
        paper.apply_live(new.id, [Fill(at(DAY, 10, 3), 27.05, filled)], at(DAY, 10, 3))
    paper.cancel(new.id, at(DAY, 10, 4), live=True)
    top = notes.list()["items"][0]
    assert (top["title"], top["body"]) == ("Lệnh đã hủy", f"Mua 1.000 HPG giá 27.05: {body}")


@pytest.mark.parametrize("end", ["no_data", "contest_end"])
@pytest.mark.parametrize("edited, body", [
    (True, "Mua 1.000 HPG giá 27.05: đã khớp 600/1.000 (400 ở lệnh trước), giá TB lệnh này 27.05"),
    (False, "Mua 1.000 HPG giá 27.00: đã khớp 200/1.000, giá TB 27.00")])
def test_lenh_het_han_khi_da_khop_mot_phan_ghi_du_phan_da_khop(paper, notes, edited, body, end):
    """Thiếu nến phút hoặc hết giải thì lệnh đóng `expired` dù đã khớp một phần trong phiên: tin không được ghi "chưa khớp"."""
    o = (_sua_sau_khi_khop_400(paper) if edited
         else paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 10, 0)))
    paper.apply_live(o.id, [Fill(at(DAY, 10, 3), o.price, 200)], at(DAY, 10, 3))
    if end == "no_data":
        paper.settle_session(DAY, "HPG", None, now=at(SELL_DAY, 9, 30))
    else:
        with paper._connect(write=True) as c:
            paper._close_account(c, o.account_id, at(DAY, 15, 30))
    top = notes.list()["items"][0]
    why = {"no_data": "thiếu dữ liệu khớp", "contest_end": "giải đã kết thúc"}[end]
    assert (top["title"], top["body"]) == ("Lệnh hết hạn", f"{body}, phần còn lại hết hiệu lực ({why})")


def test_huy_lenh_da_sua_khong_con_gi_de_khop_thi_khong_ghi_phan_con_lai(paper, notes):
    """Nến phút khớp lệnh cũ vượt tổng mới ngay lúc sửa (cố ý vẫn sửa): lệnh mới không còn phần nào để hủy."""
    o = paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 14))
    new = paper.modify(o.id, 27.05, 800, at(DAY, 9, 16, 30), bars=bars(*[(26.8, 26.9, 26.7, 26.8, 50_000)] * 2))
    assert (new.done, new.remaining) == (1_000, 0)
    paper.cancel(new.id, at(DAY, 9, 17), live=True)
    top = notes.list()["items"][0]
    assert (top["title"], top["body"]) == ("Lệnh đã hủy", "Mua 800 HPG giá 27.05: đã khớp 1.000 ở lệnh trước")


def test_lenh_ban_da_sua_lai_lo_da_chot_chi_cua_lenh_nay(paper, notes):
    paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    paper.settle_session(DAY, "HPG", bars((27.0, 27.3, 26.9, 27.0, 50_000)), now=at(DAY, 15, 30))
    new = _sua_sau_khi_khop_400(paper, "sell", SELL_DAY, 13)
    paper.apply_live(new.id, [Fill(at(SELL_DAY, 13, 3), 27.05, 600)], at(SELL_DAY, 13, 3))
    top = notes.list()["items"][0]
    net = 16_230_000 - 24_345 - 16_230                    # 600 × 27.050 trừ phí 0,15%, thuế 0,1%
    assert notes.get(top["id"]).data["realized_vnd"] == net - 27_040_500 * 600 // 1_000
    assert "khớp 1.000 (400 ở lệnh trước), giá TB lệnh này 27.05. Lãi lỗ đã chốt ở lệnh này " in top["body"]


def test_khop_trong_phien_mot_dong_ghi_de_roi_khop_het(paper, notes):
    o = paper.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 9, 20))
    paper.apply_live(o.id, [Fill(at(DAY, 9, 30), 27.0, 300)], at(DAY, 9, 30))
    paper.apply_live(o.id, [Fill(at(DAY, 9, 40), 27.0, 200)], at(DAY, 9, 40))
    partial = [x for x in notes.list()["items"] if x["kind"] == "partial"]
    assert len(partial) == 1 and "đã khớp 500/1.000" in partial[0]["body"]
    paper.apply_live(o.id, [Fill(at(DAY, 9, 50), 27.0, 500)], at(DAY, 9, 50))
    assert [k for k, _ in kinds(notes)] == ["filled", "partial", "placed"]


def test_chuyen_tin_khi_nhan_phien_choi_thu(db):
    trial = PaperStore(db, "trial:abc", PaperConfig(), HOL)
    trial.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.10, now=at(DAY, 8, 30))
    PaperStore(db, "lan", PaperConfig(), HOL).claim("trial:abc", at(DAY, 9))
    store = NotificationStore(db)
    assert len(store.for_user("lan").list()["items"]) == 1 and store.for_user("trial:abc").list()["items"] == []
    trial2 = PaperStore(db, "trial:xyz", PaperConfig(), HOL)
    trial2.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.10, now=at(DAY, 8, 30))
    trial2.purge()
    assert store.for_user("trial:xyz").list()["items"] == []


# ---------------------------------------------------------------------- giải đấu

D1 = date(2026, 12, 1)


def test_tin_xep_hang_va_nhac_thieu_phien(db):
    contests = ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), load_contest_config(), HOL)
    contests.create_month(2026, 12, at(date(2026, 11, 20), 8))
    for user, nick in (("lan", "Lua_mua"), ("minh", "Minh_A")):
        contests.set_nickname(user, nick, at(date(2026, 11, 25), 9))
        contests.join("2026-12", user, at(date(2026, 11, 25), 9))
    lan = contests.account_store("2026-12", "lan")
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30))
    lan.settle_session(D1, "HPG", bars((27.2, 27.3, 26.9, 27.0, 50_000), day=D1), now=at(D1, 15, 30))
    contests.rank("2026-12", D1, lambda s: [(D1, 27.5)], at(D1, 16, 45), synced_through=D1)
    notes = NotificationStore(db)
    late = at(date(2026, 12, 25), 10)          # còn 5 phiên: có lời nhắc
    assert ranked(contests, notes, "2026-12", D1, late) == 4
    assert ranked(contests, notes, "2026-12", D1, late) == 4      # chạy lại không ghi trùng
    mine = notes.for_user("lan")
    items = mine.list("contest")["items"]
    assert [x["kind"] for x in items] == ["sessions_warning", "ranked"]
    assert items[1]["body"] == "Giải tháng 12/2026, phiên 01/12/2026: ROI +0,46%, hạng 1/2, phiên có lệnh khớp 1/3"
    assert items[0]["body"].startswith("Giải tháng 12/2026: có lệnh khớp ở 1/3 phiên, còn 5 phiên")
    assert items[0]["link"] == "/giai-dau/2026-12"
    # Tin lệnh của tài khoản giải ghi tên giải và mở sổ lệnh của tài khoản giải
    trade = mine.list("trade")["items"][0]
    assert trade["body"].endswith("· Giải tháng 12/2026") and trade["link"] == "/dau-tu-gia-lap/so-lenh?tai-khoan=2026-12"


# ---------------------------------------------------------------------- API

def test_api_chuong_thong_bao(tmp_path, db_url):
    c, _ = paper_client(tmp_path, db_url)
    # Đăng ký và nhập mã mời xong: tin nhóm Tài khoản
    [acc] = c.get("/api/notifications?nhom=account").json()["items"]
    assert (acc["kind"], acc["title"]) == ("activated", "Tài khoản đã kích hoạt")
    assert c.post("/api/notifications/read-all", json={"nhom": "account"}).json() == {"updated": 1, "ids": [acc["id"]]}
    assert c.get("/api/notifications/summary").json()["unread"] == 0
    ref = demo_ref(c)
    assert c.post("/api/paper/orders", json={"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref,
                                             "quantity": 100}).status_code == 201
    s = c.get("/api/notifications/summary").json()
    assert s["unread"] == 1 and s["categories"][0]["latest"]["title"] == "Lệnh đã đặt"
    items = c.get("/api/notifications?nhom=trade").json()["items"]
    nid = items[0]["id"]
    detail = c.get(f"/api/notifications/{nid}").json()
    assert detail["data"]["symbol"] == "DEMO" and detail["read"] is False
    assert c.post(f"/api/notifications/{nid}/read").json()["read"] is True
    assert c.get("/api/notifications/summary").json()["unread"] == 0
    assert c.post("/api/notifications/read-all", json={}).json() == {"updated": 0, "ids": []}
    assert c.post("/api/notifications/unread", json={"ids": [nid]}).json() == {"updated": 1}
    assert c.get("/api/notifications/summary").json()["unread"] == 1
    for bad in ({}, {"ids": []}, {"ids": ["1"]}, {"ids": [True]}, {"ids": [2**63]}):
        assert c.post("/api/notifications/unread", json=bad).status_code == 422
    c.post(f"/api/notifications/{nid}/read")
    assert c.get("/api/notifications?nhom=khac").status_code == 422
    page = c.get("/api/notifications?q=DEMO&trang-thai=da-doc&sap-xep=cu").json()
    assert page["total"] == 1 and page["items"][0]["id"] == nid
    assert c.get("/api/notifications?trang-thai=chua-doc").json()["total"] == 0
    assert c.get("/api/notifications?trang-thai=khac").status_code == 422
    assert c.get("/api/notifications/999999").status_code == 404


# ---------------------------------------------------------------------- giai đoạn 2: Quy tắc và rủi ro

def test_quy_tac_dat_moi_lan_nam_giu_mot_tin(paper, notes):
    from wyckoff.portfolio import Rule
    loss = Rule(7, "HPG", "pct", 7.0, "loss")
    paper.note_rules([("HPG", loss, "Giá giảm 7% so với giá vốn", "2026-11-23", "2026-11-26")], at(SELL_DAY, 16, 25))
    paper.note_rules([("HPG", loss, "Giá giảm 7% so với giá vốn", "2026-11-23", "2026-11-27")], at(SELL_DAY, 16, 26))
    [n] = notes.list("risk")["items"]
    assert (n["kind"], n["title"]) == ("rule_loss", "Đạt quy tắc Chốt lỗ")
    assert n["body"] == "HPG: Giá giảm 7% so với giá vốn · đóng cửa 26/11/2026. Hệ thống không tự bán."
    assert n["link"] == "/dau-tu-gia-lap?ma=HPG"
    # bán hết rồi mua lại: lần nắm giữ mới có tin mới
    paper.note_rules([("HPG", loss, "Giá giảm 7% so với giá vốn", "2026-12-01", "2026-12-03")], at(SELL_DAY, 16, 27))
    assert len(notes.list("risk")["items"]) == 2


def test_call_margin_moi_phien_mot_tin(paper, notes):
    paper.place("HPG", "HOSE", "buy", "LO", 50.0, 3_000, ref_k=50.0, now=at(DAY, 8, 30), margin=True)
    paper.settle_session(DAY, "HPG", bars((50.0, 50.0, 50.0, 50.0, 10_000_000)), now=at(DAY, 15, 30))
    t2 = date(2026, 11, 25)
    closes = {"HPG": [(DAY, 50.0), (t2, 27.0)]}       # Rtt giữa 30% và 40%: Call, chưa bán
    assert paper.margin_calls(t2, closes.get, at(t2, 15, 30), dry_run=True) == []
    assert notes.list("risk")["items"] == []
    paper.margin_calls(t2, closes.get, at(t2, 15, 30))
    paper.margin_calls(t2, closes.get, at(t2, 16, 40))
    [n] = notes.list("risk")["items"]
    assert n["kind"] == "margin_call" and n["link"] == "/dau-tu-gia-lap/tai-san"
    d = notes.get(n["id"]).data
    assert 30 <= d["rtt_pct"] < 40 and d["day"] == "2026-11-25"
    assert "dưới ngưỡng Call 40% · đóng cửa 25/11/2026" in n["body"]
    assert not [o for o in paper.orders() if o.reason == "force_sell"]


# ---------------------------------------------------------------------- giai đoạn 2: Tài khoản

def test_cong_han_goi_co_tin_va_sap_het_han_het_han(db, notes):
    from wyckoff.account_notices import plan_notices
    from wyckoff.billing import BillingStore, Plan
    clock = {"now": at(date(2026, 12, 1), 9)}
    billing = BillingStore(db, now=lambda: clock["now"])
    plan = Plan("month", "Tháng", 30, 199_000)
    p = billing.grant("lan", plan, days=7, source="guest")
    [n] = notes.list("account")["items"]
    assert (n["kind"], n["title"]) == ("plan_granted", f"Gói Tháng: dùng tới {date.fromisoformat(p.end):%d/%m/%Y}")
    assert n["body"].startswith("Gói Khách mời: cộng 7 ngày") and n["link"] == "/goi-dang-ky"

    def run(d: date) -> int:
        clock["now"] = at(d, 16, 25)
        return plan_notices(notes, billing, ["lan"], clock["now"])

    end = date.fromisoformat(p.end)
    assert run(end - timedelta(days=5)) == 0
    assert run(end - timedelta(days=2)) == 1 and run(end - timedelta(days=1)) == 1   # cùng khóa: một tin
    assert run(end + timedelta(days=1)) == 1
    assert run(end + timedelta(days=30)) == 0
    assert [x["kind"] for x in notes.list("account")["items"]] == ["plan_expired", "plan_expiring", "plan_granted"]
    assert notes.list("account")["items"][1]["title"] == "Gói Tháng còn 3 ngày"


# ---------------------------------------------------------------------- giai đoạn 2: Hành trình

def test_chang_xong_co_tin_nhan_thuong_thi_da_doc(db):
    from tests.test_journey import finish_stage_1
    from wyckoff.journey import JourneyStore
    j = JourneyStore(db, lambda: at(DAY, 10)).for_user("a")
    notes = NotificationStore(db, "a", now=lambda: at(DAY, 10))
    assert j.notify() == 0
    finish_stage_1(db)
    assert j.notify() == 1 and j.notify() == 1
    [n] = notes.list("journey")["items"]
    assert (n["title"], n["link"]) == ("Xong chặng 1: Học nền tảng", "/hanh-trinh")
    assert n["body"] == "Đủ nhiệm vụ của chặng. Nhận thưởng +100 XP, +50 Ngọc ở trang Hành trình."
    j.claim("hoc-nen-tang")
    assert notes.get(n["id"]).read and j.notify() == 0


def test_tim_loc_da_doc_va_sap_xep_cu_truoc(notes):
    notes.add("trade", "filled", "Khớp toàn bộ", "Mua 100 HPG giá 27.00", key="a")
    notes.add("trade", "placed", "Lệnh đã đặt", "Mua 100 FPT giá 120.00", key="b")
    notes.add("risk", "rule_loss", "Đạt quy tắc Chốt lỗ", "HPG: Lỗ quá 8%", key="c")
    notes.add("trade", "placed", "Lệnh đã đặt", "Mua 100 X_Y giá 10.00", key="d")
    hpg = notes.list(query="hpg")
    assert [x["title"] for x in hpg["items"]] == ["Đạt quy tắc Chốt lỗ", "Khớp toàn bộ"] and hpg["total"] == 2
    assert notes.list("trade", query="khớp")["total"] == 1
    # % và _ là chữ thường, không phải ký tự đại diện
    assert notes.list(query="8%")["total"] == 1 and notes.list(query="1_0")["total"] == 0
    assert notes.list(query="x_y")["total"] == 1
    nid = notes.list(query="FPT")["items"][0]["id"]
    notes.mark_read(nid)
    assert notes.list(read=True)["total"] == 1 and notes.list(read=False)["total"] == 3
    first = notes.list(oldest=True, limit=2)
    assert [x["title"] for x in first["items"]] == ["Khớp toàn bộ", "Lệnh đã đặt"] and first["total"] == 4
    rest = notes.list(oldest=True, after=first["next"], limit=2)
    assert [x["body"] for x in rest["items"]] == ["HPG: Lỗ quá 8%", "Mua 100 X_Y giá 10.00"] and rest["next"] is None


def test_muc_do_theo_loai_tin(notes):
    notes.add("trade", "filled", "Khớp toàn bộ", "Mua 100 HPG giá 27.00", key="a")
    notes.add("risk", "margin_call", "Call margin", "Tài khoản Tập luyện", key="b")
    notes.add("account", "plan_expiring", "Gói sắp hết hạn", "Còn 3 ngày", key="c")
    page = notes.list()
    assert [x["severity"] for x in page["items"]] == ["warn", "high", None]
    assert notes.get(page["items"][1]["id"]).view(detail=True)["severity"] == "high"
