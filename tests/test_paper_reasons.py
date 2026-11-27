"""Lý do vào lệnh của Đầu tư giả lập (#85): nhãn theo chiều lệnh, lưu cùng lệnh, lãi lỗ đã chốt theo lý do khớp FIFO."""
from __future__ import annotations

from datetime import date, datetime, time

import pytest

from tests.test_paper_api import client, demo_ref
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.reasons import reason_stats
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import FillRow, PaperStore

DAY = date(2026, 11, 23)


def fill(fid, oid, side, qty, value, fee, tax=0, day="2026-11-23"):
    return FillRow(fid, oid, "HPG", side, qty, value / qty / 1000, value, fee, tax, f"{day}T10:00:00+07:00", day,
                   f"{day}T13:00:00+07:00")


FILLS = [
    fill(1, 1, "buy", 1_000, 27_000_000, 40_000, day="2026-11-23"),
    fill(2, 2, "buy", 1_000, 30_000_000, 45_000, day="2026-11-25"),
    fill(3, 3, "buy", 100, 3_000_000, 4_500, day="2026-11-25"),
    fill(4, 9, "sell", 1_500, 42_000_000, 63_000, 42_000, day="2026-11-30"),
]
TAGS = {1: "wyckoff_support", 2: "practice", 3: None}


def test_ban_khop_vao_lo_mua_cu_nhat_truoc():
    out = reason_stats(TAGS, FILLS, [])
    rows = {r["tag"]: r for r in out["rows"]}
    # Bán 1.500 cp, thu ròng 27.930 đ/cp: lô 1 bán hết, lô 2 bán 500, lô 3 (mã khác lý do) chưa bán
    assert rows["wyckoff_support"] == {"tag": "wyckoff_support", "label": "Mua theo hỗ trợ Wyckoff", "orders": 1,
                                       "closed": 1, "wins": 1, "realized_vnd": 890_000, "realized_pct": 3.29}
    assert (rows["practice"]["closed"], rows["practice"]["wins"], rows["practice"]["realized_vnd"]) == (1, 0, -1_057_500)
    assert (rows["none"]["label"], rows["none"]["orders"], rows["none"]["closed"]) == ("Không ghi", 1, 0)
    assert [r["tag"] for r in out["rows"]] == ["wyckoff_support", "practice", "none"]
    assert out["realized_total"] == 890_000 - 1_057_500
    # % so với giá vốn phần đã bán: lô 1 27.040.000; nửa lô 2 15.022.500
    assert rows["wyckoff_support"]["realized_pct"] == 3.29 and rows["practice"]["realized_pct"] == -7.04
    assert rows["none"]["realized_pct"] is None
    assert out["realized_total_pct"] == -0.4


def test_tien_bu_dieu_chinh_quyen_chia_vao_cac_lo_dang_mo():
    # 26/11 giữ 2.100 cp (lô 3 cũng mở): bù 210.000 đ chia đều 100 đ/cp, giảm giá vốn từng lô
    rights = [{"symbol": "HPG", "ex_day": "2026-11-26", "amount": 210_000}]
    rows = {r["tag"]: r for r in reason_stats(TAGS, FILLS, rights)["rows"]}
    assert rows["wyckoff_support"]["realized_vnd"] == 990_000
    assert rows["practice"]["realized_vnd"] == -1_007_500


def test_nhan_sai_chieu_bi_tu_choi(db):
    store = PaperStore(db, "lan", PaperConfig(), load_holidays())
    now = datetime.combine(DAY, time(8, 30), TZ)
    with pytest.raises(ValueError):
        store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.1, now=now, tag="cut_loss")
    o = store.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.1, now=now, tag="accumulate")
    assert o.tag == "accumulate" and store.orders()[0].tag == "accumulate"


def test_api_luu_ly_do_va_tra_thong_ke(tmp_path, db_url):
    c, _ = client(tmp_path, db_url)
    ref = demo_ref(c)
    body = {"symbol": "DEMO", "side": "buy", "kind": "LO", "price": ref, "quantity": 100}
    assert c.post("/api/paper/orders", json={**body, "tag": "take_profit"}).status_code == 422
    o = c.post("/api/paper/orders", json={**body, "tag": "experiment"})
    assert o.status_code == 201 and o.json()["tag"] == "experiment"
    tags = c.get("/api/paper").json()["config"]["reason_tags"]
    assert [t["id"] for t in tags["buy"]][0] == "wyckoff_support" and "cut_loss" in [t["id"] for t in tags["sell"]]
    assert c.get("/api/paper/history").json()["reasons"] == {"rows": [], "realized_total": 0, "realized_total_pct": None,
                                                           "min_closed": 5}
    csv = c.get("/api/paper/export/orders").content.decode("utf-8-sig")
    assert "Lý do vào lệnh" in csv and "Mua thử nghiệm" in csv
