"""Ghi chú lý do chốt và xuất CSV (#66): ghi chú lưu kèm lệnh chốt ở Nắm giữ và Giả lập mua bán, bỏ chốt thì mất theo;
CSV kiểu số Việt Nam, chỉ dữ liệu của người đang đăng nhập, chặn công thức."""
from __future__ import annotations

import csv
import inspect
import io

import pytest

from tests.test_accounts import make, new_user
from wyckoff.export_csv import FORWARD_HEADER, CLOSED_HEADER, HOLDINGS_HEADER, day, num, text, to_csv
from wyckoff.forward_test import MIGRATIONS as FT_MIGRATIONS, ForwardTestStore, Sale
from wyckoff.portfolio import NOTE_MAX_CHARS, Holding, PortfolioStore, clean_note, migrations

HOLDING = {"symbol": "DEMO", "quantity": 1000, "cost": 60, "bought_on": "2023-03-01"}
FT_BODY = {"symbol": "DEMO", "quantity": 1000, "buy_price": 60, "buy_date": "2023-03-01", "rules": [{"kind": "loss_pct", "value": 99}]}


def read_csv(content: bytes) -> list[list[str]]:
    assert content.startswith(b"\xef\xbb\xbf")                       # BOM cho Excel
    return list(csv.reader(io.StringIO(content.decode("utf-8-sig")), delimiter=";"))


# ------------------------------------------------------------------ định dạng

def test_dinh_dang_so_ngay_va_chan_cong_thuc():
    assert num(1725.36) == "1.725,36" and num(-1234567, 0) == "-1.234.567" and num(None) == ""
    assert day("2026-11-19") == "19/11/2026" and day(None) == ""
    assert text("=HYPERLINK(\"x\")") == "'=HYPERLINK(\"x\")" and text("-5% rồi bán") == "'-5% rồi bán"
    assert text("@a") == "'@a" and text("+1") == "'+1" and text("Thủng hỗ trợ") == "Thủng hỗ trợ" and text(None) == ""
    rows = read_csv(to_csv(["A", "B"], [["có; chấm phẩy", "dòng 1\ndòng 2"]]))
    assert rows == [["A", "B"], ["có; chấm phẩy", "dòng 1\ndòng 2"]]


def test_clean_note():
    assert clean_note(None) is None and clean_note("   ") is None
    assert clean_note("  a\r\nb  ") == "a\nb"
    assert clean_note("x" * NOTE_MAX_CHARS) == "x" * NOTE_MAX_CHARS
    with pytest.raises(ValueError):
        clean_note("x" * (NOTE_MAX_CHARS + 1))


# ------------------------------------------------------------------ store

def test_store_nam_giu_ghi_chu_sua_va_bo_chot(db):
    s = PortfolioStore(db, "a")
    s.add(Holding("HPG", 100, 20.0, "2026-01-02"))
    cid = s.close("HPG", "2026-02-02", 22.0, "profit", None, "2026-02-02", note="  Thủng MA20  ")
    assert s.closed()[0].note == "Thủng MA20"
    assert s.set_note(cid, "Đủ mục tiêu") and s.closed()[0].note == "Đủ mục tiêu"
    assert s.set_note(cid, "") and s.closed()[0].note is None
    assert not PortfolioStore(db, "b").set_note(cid, "của người khác")         # người khác không sửa được
    assert s.closed()[0].note is None
    assert s.reopen(cid) == "HPG" and s.closed() == [] and not s.set_note(cid, "x")


def test_store_gia_lap_ghi_chu_va_bo_lenh(db):
    s = ForwardTestStore(db, "a")
    p = s.add("ABC", 100, 10.0, "2026-01-05", "2026-01-05", [])
    assert not s.set_note(p.id, "chưa chốt")                                    # chưa chốt thì chưa có ghi chú
    assert s.sell_manually(p.id, Sale("2026-01-09", "2026-01-09", 11.0, "Bán thủ công", "profit", True, " Chốt sớm "))
    assert s.list()[0].sale.note == "Chốt sớm"
    assert not ForwardTestStore(db, "b").set_note(p.id, "x")
    assert s.set_note(p.id, "Sửa lại") and s.list()[0].sale.note == "Sửa lại"
    assert s.undo_manual_sale(p.id)
    assert s.list()[0].sale is None
    assert s.sell_manually(p.id, Sale("2026-01-09", "2026-01-09", 11.0, "Bán thủ công", "loss", True))
    assert s.list()[0].sale.note is None                                        # ghi chú cũ không quay lại


def test_migration_them_cot_ghi_chu_giu_du_lieu(db):
    """Database trước #66: lệnh chốt cũ còn nguyên, ghi chú để trống."""
    db.migrate("portfolio", migrations("local")[:15])
    db.migrate("forward_test", FT_MIGRATIONS[:5])
    with db.connect(write=True) as c:
        c.execute("INSERT INTO user_closed_positions (user_key, symbol, quantity, cost, bought_on, sell_date, sell_price, side, "
                  "created) VALUES ('a', 'HPG', 100, 20, '2026-01-02', '2026-02-02', 22, 'profit', '2026-02-02')")
        c.execute("INSERT INTO ft_positions (user_key, symbol, quantity, buy_price, buy_date, created, signal_date, sell_date, "
                  "sell_price, sell_rule, sell_side, sell_manual) VALUES ('a', 'ABC', 100, 10, '2026-01-05', '2026-01-05', "
                  "'2026-01-09', '2026-01-09', 9.5, 'Bán thủ công', 'loss', 1)")
    db._migrated.discard("portfolio")
    db._migrated.discard("forward_test")
    [c] = PortfolioStore(db, "a").closed()
    assert (c.symbol, c.sell_price, c.note) == ("HPG", 22.0, None)
    [p] = ForwardTestStore(db, "a").list()
    assert p.sale is not None and p.sale.note is None


def test_ghi_chu_khong_vao_llm_va_canh_bao():
    import scripts.send_alerts as send_alerts
    import wyckoff.agent.ask as ask
    import wyckoff.agent.payload as payload
    import wyckoff.alerts as alerts
    for mod in (payload, ask, alerts, send_alerts):
        src = inspect.getsource(mod)
        assert "sell_note" not in src and "user_closed_positions" not in src and "set_note" not in src
    src = inspect.getsource(ForwardTestStore.unalerted_signals)                 # tin #64 chỉ đọc mã và tín hiệu
    assert "sell_note" not in src


# ------------------------------------------------------------------ API

def test_api_nam_giu_ghi_chu_va_csv(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn", plan="month")   # có Danh mục
    assert c.post("/api/portfolio", json=HOLDING).status_code == 201
    r = c.get("/api/portfolio/export/holdings")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "danh-muc-" in r.headers["content-disposition"] and r.headers["cache-control"] == "no-store"
    head, row = read_csv(r.content)
    assert head == HOLDINGS_HEADER
    assert row[:4] == ["DEMO", "1.000", "60,00", "01/03/2023"] and row[6] == "60.000.000" and row[12] == "Bật"

    too_long = {"side": "profit", "sell_date": "2023-06-01", "note": "x" * (NOTE_MAX_CHARS + 1)}
    assert c.post("/api/portfolio/DEMO/close", json=too_long).status_code == 422
    r = c.post("/api/portfolio/DEMO/close", json={"side": "profit", "sell_date": "2023-06-01", "sell_price": 80,
                                                  "note": "=Đủ mục tiêu; chốt"})
    assert r.status_code == 200, r.text
    [closed] = c.get("/api/portfolio/closed").json()["rows"]
    assert closed["sale"]["note"] == "=Đủ mục tiêu; chốt"
    head, row = read_csv(c.get("/api/portfolio/export/closed").content)
    assert head == CLOSED_HEADER
    assert row[1:5] == ["DEMO", "Chốt lãi", "Không", "1.000"] and row[7] == "80,00" and row[-1] == "'=Đủ mục tiêu; chốt"
    assert row[0] >= "01/06/2023" and row[10] == "33,03"                       # 80/60 - 1 trừ chi phí 0,3%

    assert c.put(f"/api/portfolio/closed/{closed['id']}/note", json={"note": "Sửa"}).json()["note"] == "Sửa"
    assert c.put("/api/portfolio/closed/999999/note", json={"note": "x"}).status_code == 404
    assert c.put(f"/api/portfolio/closed/{closed['id']}/note", json={"note": "y" * (NOTE_MAX_CHARS + 1)}).status_code == 422

    new_user(c, mailer, "minh@vidu.vn", plan="month")                            # người khác: không thấy, không sửa được
    assert c.put(f"/api/portfolio/closed/{closed['id']}/note", json={"note": "x"}).status_code == 404
    assert read_csv(c.get("/api/portfolio/export/closed").content) == [CLOSED_HEADER]
    assert read_csv(c.get("/api/portfolio/export/holdings").content) == [HOLDINGS_HEADER]


def test_api_gia_lap_ghi_chu_va_csv(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.get("/api/forward-test/export").status_code == 401
    new_user(c, mailer, "lan@vidu.vn")
    held = c.post("/api/forward-test", json=FT_BODY).json()["id"]
    sold = c.post("/api/forward-test", json=FT_BODY).json()["id"]
    assert c.put(f"/api/forward-test/{sold}/note", json={"note": "x"}).status_code == 404          # chưa chốt
    r = c.post(f"/api/forward-test/{sold}/sell", json={"side": "loss", "sell_date": "2023-06-01", "sell_price": 55,
                                                       "note": "Thủng hỗ trợ"})
    assert r.status_code == 200, r.text
    rows = {x["id"]: x for x in c.get("/api/forward-test").json()["rows"]}
    assert rows[sold]["sale"]["note"] == "Thủng hỗ trợ" and rows[held]["sale"] is None
    assert c.put(f"/api/forward-test/{sold}/note", json={"note": None}).json()["note"] is None
    assert c.put(f"/api/forward-test/{sold}/note", json={"note": "Lý do mới"}).status_code == 200

    r = c.get("/api/forward-test/export")
    assert r.status_code == 200 and "gia-lap-mua-ban-" in r.headers["content-disposition"]
    head, *body = read_csv(r.content)
    assert head == FORWARD_HEADER and len(body) == 2
    by_status = {row[1]: row for row in body}
    assert by_status["Đã chốt"][6:9] == ["Chốt lỗ", by_status["Đã chốt"][7], "55,00"] and by_status["Đã chốt"][-1] == "Lý do mới"
    assert by_status["Đang giữ"][6:9] == ["", "", ""] and by_status["Đang giữ"][9] != ""

    assert c.delete(f"/api/forward-test/{sold}/sell").status_code == 204
    assert next(x for x in c.get("/api/forward-test").json()["rows"] if x["id"] == sold)["sale"] is None

    new_user(c, mailer, "minh@vidu.vn")
    assert read_csv(c.get("/api/forward-test/export").content) == [FORWARD_HEADER]
    assert c.put(f"/api/forward-test/{sold}/note", json={"note": "x"}).status_code == 404
