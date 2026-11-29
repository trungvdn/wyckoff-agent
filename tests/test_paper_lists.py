"""Danh mục tự tạo ở Bảng giá (#85): tạo, đổi tên, thêm bớt mã, giới hạn, Nắm giữ bị khóa, tách người dùng."""
from __future__ import annotations

import pytest

from tests.test_accounts import make, new_user
from tests.test_paper_api import NOW
from tests.test_paper_board import seed
from wyckoff.paper.lists import MAX_LISTS, MAX_SYMBOLS, ListError, ListStore


def test_store_tao_trung_ten_va_gioi_han(db):
    s = ListStore(db, "a")
    ds = s.create("  Ngân   hàng ", "2026-11-27")
    assert ds.name == "Ngân hàng"
    with pytest.raises(ListError) as e:
        s.create("ngân hàng", "2026-11-27")
    assert e.value.code == "name_taken"
    with pytest.raises(ListError):
        s.create("Nắm giữ", "2026-11-27")             # tên dành cho danh mục hệ thống
    with pytest.raises(ListError) as e:
        s.create("   ", "2026-11-27")
    assert e.value.code == "invalid"
    for i in range(MAX_LISTS - 1):
        s.create(f"L{i}", "2026-11-27")
    with pytest.raises(ListError) as e:
        s.create("Thừa", "2026-11-27")
    assert e.value.code == "full"


def test_store_them_bot_ma_va_doi_ten(db):
    s = ListStore(db, "a")
    lst = s.create("Thép", "2026-11-27")
    s.add_symbol(lst.id, "HPG", "2026-11-27")
    with pytest.raises(ListError) as e:
        s.add_symbol(lst.id, "HPG", "2026-11-28")
    assert e.value.code == "duplicate"
    assert s.rename(lst.id, "Thép & VLXD").symbols == ("HPG",)
    assert s.remove_symbol(lst.id, "HPG").symbols == ()
    with pytest.raises(ListError):
        s.remove_symbol(lst.id, "HPG")
    for i in range(MAX_SYMBOLS):
        s.add_symbol(lst.id, f"M{i:03d}", "2026-11-27")
    with pytest.raises(ListError) as e:
        s.add_symbol(lst.id, "ZZZ", "2026-11-27")
    assert e.value.code == "full"
    s.delete(lst.id)
    assert s.all() == []


def test_store_tach_nguoi_dung(db):
    a, b = ListStore(db, "a"), ListStore(db, "b")
    lst = a.create("Của A", "2026-11-27")
    a.add_symbol(lst.id, "HPG", "2026-11-27")
    assert b.all() == []
    for call in (lambda: b.get(lst.id), lambda: b.rename(lst.id, "Hack"), lambda: b.delete(lst.id),
                 lambda: b.add_symbol(lst.id, "FPT", "2026-11-27"), lambda: b.remove_symbol(lst.id, "HPG")):
        with pytest.raises(ListError) as e:
            call()
        assert e.value.code == "not_found"
    assert a.get(lst.id).symbols == ("HPG",) and a.get(lst.id).name == "Của A"
    b.create("Của A", "2026-11-27")                      # tên chỉ trùng trong cùng người dùng


def api(tmp_path, db_url):
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    c.app.state.paper_clock = lambda: NOW
    c.app.state.paper_secdef = lambda s: None
    new_user(c, mailer, "lan@vidu.vn")
    return c


def test_api_nam_giu_dau_danh_sach_va_bi_khoa(tmp_path, db_url):
    c = api(tmp_path, db_url)
    body = c.get("/api/paper/lists").json()
    assert [(x["id"], x["locked"]) for x in body["lists"]] == [("held", True)] and body["lists"][0]["name"] == "Nắm giữ"
    mine = c.post("/api/paper/lists", json={"name": "Dầu khí"})
    assert mine.status_code == 201
    lid = mine.json()["id"]
    assert [x["id"] for x in c.get("/api/paper/lists").json()["lists"]] == ["held", lid]      # Nắm giữ luôn đầu
    assert c.put("/api/paper/lists/held", json={"name": "Khác"}).status_code == 409
    assert c.delete("/api/paper/lists/held").status_code == 409
    assert c.post("/api/paper/lists/held/symbols", json={"symbol": "HPG"}).status_code == 409
    assert c.delete("/api/paper/lists/held/symbols/HPG").status_code == 409
    assert c.post("/api/paper/lists", json={"name": "nắm giữ"}).status_code == 409


def test_api_them_ma_loc_bang_va_xoa(tmp_path, db_url):
    c = api(tmp_path, db_url)
    lid = c.post("/api/paper/lists", json={"name": "Dầu khí"}).json()["id"]
    assert c.post(f"/api/paper/lists/{lid}/symbols", json={"symbol": "pvs"}).json()["symbols"] == ["PVS"]
    assert c.post(f"/api/paper/lists/{lid}/symbols", json={"symbol": "PVS"}).status_code == 409
    assert c.post(f"/api/paper/lists/{lid}/symbols", json={"symbol": "ZZZ"}).status_code == 422     # không có trong bảng giá
    rows = c.get(f"/api/paper/board?group=list&list={lid}").json()
    assert [r["symbol"] for r in rows["rows"]] == ["PVS"] and rows["list"] == lid
    assert c.get("/api/paper/board?group=list&list=held").json()["rows"] == []
    assert c.get("/api/paper/board?group=list").status_code == 422
    assert c.get("/api/paper/board?group=list&list=999999").status_code == 404
    assert c.put(f"/api/paper/lists/{lid}", json={"name": "Năng lượng"}).json()["name"] == "Năng lượng"
    assert c.delete(f"/api/paper/lists/{lid}/symbols/PVS").json()["symbols"] == []
    assert c.delete(f"/api/paper/lists/{lid}").status_code == 204
    assert c.get(f"/api/paper/board?group=list&list={lid}").status_code == 404


def test_api_can_dang_nhap(tmp_path, db_url):
    c, _ = make(tmp_path, db_url)
    assert c.get("/api/paper/lists").status_code == 401
    assert c.post("/api/paper/lists", json={"name": "X"}).status_code == 401
