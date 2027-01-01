"""Nét vẽ trên biểu đồ Phương pháp Wyckoff lưu theo tài khoản (#106, wyckoff/chart_drawings.py)."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from tests.test_accounts import make, new_user
from wyckoff import chart_drawings as cd

NOW = datetime(2027, 1, 1, 20, 14, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
A, B = {"t": "2026-01-05", "price": 25.5, "ref": {"t": "2026-01-02", "c": 24.9}}, {"t": "2026-02-10", "price": 23.05}


def box(draw_id: str, **extra) -> dict:
    return {"id": draw_id, "kind": "range", "a": A, "b": B, **extra}


@pytest.fixture
def store(db):
    return cd.ChartDrawingStore(db, "lan")


def ids(store, symbol="HPG", tf="1D"):
    return [x["id"] for x in store.list(symbol, tf)]


def test_luu_sua_xoa_giu_thu_tu_va_gui_lai_khong_trung(store):
    store.apply("HPG", "1D", [box("khung-1"), box("khung-2")], [], NOW)
    store.apply("HPG", "1D", [box("khung-1", plain=True)], [], NOW)
    store.apply("HPG", "1D", [box("khung-1", plain=True)], [], NOW)
    assert store.list("HPG", "1D") == [box("khung-1", plain=True), box("khung-2")]
    store.apply("HPG", "1D", [box("khung-3")], ["khung-1", "khong-co"], NOW)
    assert ids(store) == ["khung-2", "khung-3"]


def test_rieng_tung_nguoi_ma_va_khung(store):
    store.apply("HPG", "1D", [box("khung-1")], [], NOW)
    other = store.for_user("minh")
    other.apply("HPG", "1D", [box("khung-1", plain=True)], [], NOW)           # trùng mã nét vẫn là nét của người khác
    other.apply("HPG", "1D", [], ["khung-1"], NOW)
    store.apply("HPG", "1W", [], ["khung-1"], NOW)
    store.apply("FPT", "1D", [], ["khung-1"], NOW)
    assert ids(store) == ["khung-1"] and ids(store, tf="1W") == ids(store, "FPT") == ids(other) == []


def test_vuot_tran_thi_khong_doi_gi(store, monkeypatch):
    monkeypatch.setattr(cd, "PAGE_MAX", 2)
    monkeypatch.setattr(cd, "USER_MAX", 3)
    store.apply("HPG", "1D", [box("khung-1"), box("khung-2")], [], NOW)
    with pytest.raises(cd.DrawingLimit) as e:
        store.apply("HPG", "1D", [box("khung-3"), box("khung-4")], ["khung-1"], NOW)
    assert e.value.page and ids(store) == ["khung-1", "khung-2"]
    store.apply("HPG", "1D", [box("khung-3")], ["khung-1"], NOW)              # xóa bớt trong cùng lần gửi thì vừa
    with pytest.raises(cd.DrawingLimit) as e:
        store.apply("FPT", "1D", [box("khung-5"), box("khung-6")], [], NOW)
    assert not e.value.page and ids(store, "FPT") == []
    store.apply("HPG", "1D", [], ["khung-2"], NOW)


URL = "/api/analysis/HPG/drawings"


def test_api(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url, analysis_demo_only=False)
    good = {"tf": "1D", "put": [box("khung-1", plain=True), {"id": "ngang-1", "kind": "hline", "a": A}]}
    assert c.get(URL).status_code == 401 and c.post(URL, json=good).status_code == 401
    new_user(c, mailer, "lan@vidu.vn")                                        # chưa có gói nào vẫn dùng được
    assert c.post(URL, json=good).status_code == 204
    assert c.get(URL).json() == {"symbol": "HPG", "timeframe": "1D", "drawings": good["put"]}
    assert c.get(f"{URL}?tf=1W").json()["drawings"] == [] and c.get(f"{URL}?tf=5m").status_code == 422
    for bad in ({**box("khung-2"), "b": None}, {"id": "ngang-2", "kind": "hline", "a": A, "b": B}, box("x"), box("<script>"), box("khung-2", user="minh"),
                box("khung-2", kind="khac"), box("khung-2", a={**A, "price": 0}), box("khung-2", a={**A, "price": "NaN"}), box("khung-2", a={**A, "t": "2999-01-01"}),
                box("khung-2", a={**A, "t": "x"}), box("khung-2", a={**A, "ref": {"t": "2026-01-02", "c": -1}})):
        assert c.post(URL, json={"tf": "1D", "put": [bad]}).status_code == 422, bad
    chu = {"id": "chu-001", "kind": "text", "a": A, "dx": 2.5, "text": "Spring?\nvol cạn", "size": "l", "color": "blue", "box": True}
    assert c.post(URL, json={"tf": "1W", "put": [{**chu, "text": "  Spring?\nvol cạn "}]}).status_code == 204 and c.get(f"{URL}?tf=1W").json()["drawings"] == [chu]
    for bad in ({**chu, "text": "  "}, {**chu, "text": "a" * 201}, {k: v for k, v in chu.items() if k != "text"}, {**chu, "b": B}, {**chu, "dx": 501}, {**chu, "dx": "NaN"},
                {**chu, "color": "#fff"}, {**chu, "size": "xl"}, box("khung-2", text="x")):
        assert c.post(URL, json={"tf": "1W", "put": [bad]}).status_code == 422, bad
    assert c.post(URL, json={"put": []}).status_code == 422
    assert c.post(URL, json={"tf": "1D", "put": [box(f"khung-{i}") for i in range(51)]}).status_code == 422
    r = c.post(URL, json={"tf": "1D", "put": [box(f"them-{i:02}") for i in range(49)]})
    assert r.status_code == 409 and "50 nét vẽ" in r.json()["detail"] and len(c.get(URL).json()["drawings"]) == 2
    new_user(c, mailer, "minh@vidu.vn")
    assert c.get(URL).json()["drawings"] == [] and c.post(URL, json={"tf": "1D", "remove": ["khung-1"]}).status_code == 204
    c.post("/api/auth/logout")
    assert c.get(URL).status_code == 401


def test_net_ve_khong_vao_llm_hay_tin_gui_ra():
    """Nét vẽ chỉ đi qua route của chủ: không module nào khác đọc bảng này."""
    root = Path(cd.__file__).resolve().parents[1]
    users = {p.relative_to(root).as_posix() for d in ("wyckoff", "scripts") for p in (root / d).rglob("*.py") if "chart_drawings" in p.read_text(encoding="utf-8")}
    assert users == {"wyckoff/chart_drawings.py", "wyckoff/web/app.py", "wyckoff/schema_manifest.py"}
