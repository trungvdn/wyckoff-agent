"""Ghi chú trên biểu đồ Phương pháp Wyckoff (#113, wyckoff/chart_notes.py)."""
from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import make, new_user
from wyckoff import chart_notes as cn

NOW = datetime(2026, 12, 30, 20, 14, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
SPOT = {"bars": -12.5, "ratio": 1.08}


@pytest.fixture
def store(db):
    return cn.ChartNoteStore(db, "lan")


def test_nhieu_ghi_chu_mot_phien_moi_truoc(store):
    store.add("HPG", "2026-12-28", "cũ", NOW)
    a = store.add("HPG", "2026-12-29", "sáng", NOW)
    b = store.add("HPG", "2026-12-29", "tối", NOW + timedelta(hours=1), pos={"1D": SPOT})
    store.add("FPT", "2026-12-29", "mã khác", NOW)
    assert [n.text for n in store.list("HPG")] == ["tối", "sáng", "cũ"]
    assert a.pos == {} and b.pos == {"1D": SPOT} and b.created.startswith("2026-12-30T21:14:00")


def test_keo_rieng_tung_khung_va_doi_phien_thi_ve_canh_nen_moi(store):
    n = store.add("HPG", "2026-12-29", "a", NOW, pos={"1D": SPOT})
    later = NOW + timedelta(days=1)
    n2 = store.update("HPG", n.id, later, pos={"1W": {"bars": 2.0, "ratio": 0.9}}, collapsed=True)
    assert n2.pos == {"1D": SPOT, "1W": {"bars": 2.0, "ratio": 0.9}} and n2.collapsed
    assert n2.updated == n.updated                              # kéo, thu gọn không phải sửa nội dung
    assert store.update("HPG", n.id, later, day="2026-12-29").pos == n2.pos
    n3 = store.update("HPG", n.id, later, day="2026-12-28", text="b")
    assert (n3.day, n3.text, n3.pos, n3.collapsed) == ("2026-12-28", "b", {}, True) and n3.updated > n.updated and n3.created == n.created


def test_moi_nguoi_chi_dong_toi_ghi_chu_cua_minh(store):
    n = store.add("HPG", "2026-12-29", "của Lan", NOW)
    other = store.for_user("minh")
    assert other.list("HPG") == [] and other.update("HPG", n.id, NOW, text="x") is None
    assert other.delete("HPG", n.id) is False and other.collapse_all("HPG", True) == 0
    assert store.update("FPT", n.id, NOW, text="x") is None and store.delete("FPT", n.id) is False
    assert store.list("HPG") == [n]
    assert store.collapse_all("HPG", True) == 1 and store.list("HPG")[0].collapsed
    assert store.delete("HPG", n.id) and store.list("HPG") == []


def test_tran_so_ghi_chu(store, monkeypatch):
    monkeypatch.setattr(cn, "NOTE_MAX", 2)
    n = store.add("HPG", "2026-12-29", "a", NOW)
    with pytest.raises(cn.NoteLimit):
        store.import_local([("HPG", "2026-12-28", "b"), ("HPG", "2026-12-27", "c")], NOW)
    assert len(store.list("HPG")) == 1                          # vượt trần thì không ghi dòng nào
    store.add("HPG", "2026-12-29", "b", NOW)
    with pytest.raises(cn.NoteLimit):
        store.add("FPT", "2026-12-29", "c", NOW)
    assert store.update("HPG", n.id, NOW, text="vẫn sửa được").text == "vẫn sửa được"
    assert store.for_user("minh").add("HPG", "2026-12-29", "a", NOW).id


def test_chuyen_ghi_chu_cu_khong_tao_trung(store):
    items = [("HPG", "2026-12-28", "máy bàn"), ("FPT", "2026-12-28", "x")]
    assert store.import_local([*items, items[0]], NOW) == 2 and store.import_local(items, NOW) == 0
    assert store.import_local([("HPG", "2026-12-28", "điện thoại")], NOW) == 1      # máy khác ghi khác thì giữ cả hai
    assert {n.text for n in store.list("HPG")} == {"máy bàn", "điện thoại"}
    assert store.for_user("minh").import_local(items, NOW) == 2


URL = "/api/analysis/HPG/notes"
BODY = {"day": "2026-01-05", "text": "  Khối lượng cạn dần  ", "pos": {"1D": SPOT}}


def test_api(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    assert c.get(URL).status_code == 401 and c.post(URL, json=BODY).status_code == 401
    assert c.post("/api/chart-notes/import", json={"notes": []}).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")                          # chưa có gói nào vẫn dùng được
    assert c.get(URL).json() == {"symbol": "HPG", "notes": []}
    for bad in ({**BODY, "text": " "}, {**BODY, "text": "a" * 2001}, {**BODY, "day": "2999-01-01"}, {**BODY, "day": "x"}, {**BODY, "user": "x"},
                {**BODY, "pos": {"5m": SPOT}}, {**BODY, "pos": {"1D": {"bars": "NaN", "ratio": 1}}}, {**BODY, "pos": {"1D": {"bars": 1}}}):
        assert c.post(URL, json=bad).status_code == 422, bad
    r = c.post(URL, json=BODY)
    n = r.json()
    assert r.status_code == 201 and n["text"] == "Khối lượng cạn dần" and n["pos"] == {"1D": SPOT}
    one = f"{URL}/{n['id']}"
    assert c.patch(one, json={"text": ""}).status_code == 422 and c.patch(one, json={"collapsed": True}).json()["collapsed"]
    assert c.put(f"{URL}/collapsed", json={"collapsed": False}).status_code == 204 and not c.get(URL).json()["notes"][0]["collapsed"]
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get(URL).json()["notes"] == [] and c.patch(one, json={"text": "x"}).status_code == 404 and c.delete(one).status_code == 404
    mine = c.post(URL, json={**BODY, "created": "2026-01-05T09:30:00+07:00"}).json()       # hoàn tác giữ giờ viết cũ
    assert mine["created"] == "2026-01-05T09:30:00+07:00"
    assert c.post(URL, json={**BODY, "created": "2999-01-01T00:00:00+07:00"}).json()["created"] < "2999"
    assert c.delete(f"{URL}/{mine['id']}").status_code == 204 and c.delete(f"{URL}/{mine['id']}").status_code == 404
    old = {"notes": [{"symbol": "VNINDEX", "day": "2026-01-05", "text": "cũ"}]}
    assert c.post("/api/chart-notes/import", json=old).json() == {"added": 1} and c.post("/api/chart-notes/import", json=old).json() == {"added": 0}
    assert c.get("/api/analysis/VNINDEX/notes").json()["notes"][0]["text"] == "cũ"


def test_ghi_chu_khong_vao_llm_hay_tin_gui_ra():
    """Ghi chú chỉ đi qua route của chủ ghi chú: không module nào khác đọc bảng này."""
    from pathlib import Path
    root = Path(cn.__file__).resolve().parents[1]
    users = {p.relative_to(root).as_posix() for d in ("wyckoff", "scripts") for p in (root / d).rglob("*.py") if "chart_notes" in p.read_text(encoding="utf-8")}
    assert users == {"wyckoff/chart_notes.py", "wyckoff/web/app.py", "wyckoff/schema_manifest.py"}
