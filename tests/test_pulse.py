"""Dự Đoán Phiên Mai (#103): cửa sổ phiếu theo giờ HOSE, chấm từ cache/, thưởng Hạt Mầm, chuỗi, cộng đồng, bảng tuần,
giả lập chỉ ở máy phát triển, API. Dữ liệu nến tổng hợp trong thư mục tạm, không gọi mạng."""
from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from wyckoff.notifications import NotificationStore
from wyckoff.paper.calendar import TZ
from wyckoff.pulse import MarketReader, PulseClosed, PulseError, PulseStore, bed_view, day_stats, ensure, legacy_score, load_config, window
from wyckoff.pulse_garden import Garden, allocate, harvest, zone_of

CFG = load_config()
HOLIDAY = date(2026, 12, 9)      # thứ Tư giả định là ngày nghỉ


def at(y: int, m: int, d: int, hh: int = 0, mm: int = 0) -> datetime:
    return datetime(y, m, d, hh, mm, tzinfo=TZ)


# ---------------------------------------------------------------------- cửa sổ phiếu


@pytest.mark.parametrize("now, target, is_open", [
    (at(2026, 12, 3, 16, 0), date(2026, 12, 4), True),       # thứ Năm sau giờ đóng cửa -> phiên thứ Sáu
    (at(2026, 12, 4, 7, 0), date(2026, 12, 4), True),        # sáng thứ Sáu trước 08:45 -> vẫn phiên thứ Sáu
    (at(2026, 12, 4, 8, 45), date(2026, 12, 7), False),      # đúng 08:45: khóa, phiếu thứ Hai chưa mở
    (at(2026, 12, 4, 14, 59), date(2026, 12, 7), False),
    (at(2026, 12, 4, 15, 0), date(2026, 12, 7), True),       # thứ Sáu 15:00 mở phiếu thứ Hai
    (at(2026, 12, 5, 10, 0), date(2026, 12, 7), True),       # thứ Bảy
    (at(2026, 12, 6, 23, 0), date(2026, 12, 7), True),       # Chủ nhật
    (at(2026, 12, 7, 8, 44), date(2026, 12, 7), True),
])
def test_cua_so_phieu(now, target, is_open):
    w = window(now, CFG)
    assert w.target == target and w.is_open(now) is is_open
    assert w.lock_at == datetime(target.year, target.month, target.day, 8, 45, tzinfo=TZ)


def test_ngay_nghi_dem_toi_phien_ke_tiep():
    w = window(at(2026, 12, 8, 16, 0), CFG, [HOLIDAY])       # thứ Ba, thứ Tư nghỉ -> phiên thứ Năm
    assert w.target == date(2026, 12, 10) and w.ref == date(2026, 12, 8)
    assert w.is_open(at(2026, 12, 9, 12, 0))


# ---------------------------------------------------------------------- chấm từ cache/


def _csv(dir_: Path, sym: str, rows: list[tuple[str, float, float]]) -> None:
    lines = ["date,open,high,low,close,volume"] + [f"{d},{c},{c},{c},{c},{v}" for d, c, v in rows]
    (dir_ / f"{sym}_1D.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")


def _market(tmp_path: Path, *, idx_close: float = 1661.0, idx_vol: float = 700e6, bank_vol: float = 1e6) -> MarketReader:
    """Phiên 03/12 và 04/12: VN-Index +11 điểm, khối lượng +16,7%, giá trị Ngân hàng tăng mạnh nhất (mặc định)."""
    cache = tmp_path / "cache"
    cache.mkdir(exist_ok=True)
    _csv(cache, "VNINDEX", [("2026-12-03", 1650.0, 600e6), ("2026-12-04", idx_close, idx_vol)])
    _csv(cache, "VCB", [("2026-12-03", 60.0, 1e6), ("2026-12-04", 61.2, bank_vol)])
    _csv(cache, "SSI", [("2026-12-03", 30.0, 1e6), ("2026-12-04", 30.0, 1.1e6)])
    _csv(cache, "VHM", [("2026-12-03", 40.0, 1e6), ("2026-12-04", 39.6, 1e6)])
    _csv(cache, "HPG", [("2026-12-03", 20.0, 1e6), ("2026-12-04", 20.1, 1.2e6)])
    return MarketReader(cache)


def test_dap_an_tu_cache(tmp_path):
    s = day_stats(_market(tmp_path, bank_vol=2e6), CFG, date(2026, 12, 4))
    assert s["answers"] == {"index": "up", "sector": ["bank"], "volume": "boom"}
    assert s["index"]["change"] == 11.0 and s["win"] == [3, 3]                # +0,67% là Tăng, +16,7% là Đông lên
    bank = next(x for x in s["sectors"] if x["id"] == "bank")
    assert bank["symbols"] == 1 and bank["price_pct"] == 2.0
    assert day_stats(_market(tmp_path), CFG, date(2026, 12, 5)) is None        # chưa có nến phiên đó


@pytest.mark.parametrize("close, vol, idx, volume", [
    (1652.0, 600e6, "flat", "flat"),     # +2 điểm đúng ngưỡng: đi ngang; khối lượng bằng nhau
    (1647.9, 530e6, "down", "dry"),      # -2,1 điểm; -11,7%
    (1648.0, 541e6, "flat", "flat"),     # -2 điểm; -9,8%
])
def test_nguong_cham(tmp_path, close, vol, idx, volume):
    s = day_stats(_market(tmp_path, idx_close=close, idx_vol=vol), CFG, date(2026, 12, 4))
    assert s["answers"]["index"] == idx and s["answers"]["volume"] == volume


def test_cham_phieu_cu():
    ans = {"index": "up", "sector": ["bank", "steel"], "volume": "dry"}
    assert legacy_score({"index": "up", "sector": "steel", "volume": "boom"}, ans) == {"index": True, "sector": True, "volume": False}


# ---------------------------------------------------------------------- store


class Clock:
    def __init__(self, t: datetime) -> None:
        self.t = t

    def __call__(self) -> datetime:
        return self.t


def _store(db, tmp_path, clock: Clock, *, dev: bool = False, **kw) -> PulseStore:
    return PulseStore(db, lambda: CFG, _market(tmp_path, **kw), clock, dev=dev,
                      names=lambda users: {u: f"Biệt danh {u[:2]}" for u in users if u.startswith("an")})


PLOTS = [[0, 1, 2, 4, 3], [0, 1, 3, 4, 2]]          # trúng [3, 3]: 10 + 10
DOWN = [[5, 5, 0, 0, 0], [0, 0, 0, 10, 0]]          # trượt luống 1, luống 2 dồn cả: 15


def _legacy(db, user: str, day: str, picks=("up", "bank", "boom")) -> None:
    ensure(db)
    with db.connect(write=True) as c:
        c.execute("INSERT INTO pulse_votes (user_key, day, index_pick, sector_pick, volume_pick, created, updated) "
                  "VALUES (?, ?, ?, ?, ?, 'x', 'x')", (user, day, *picks))


def test_gieo_doi_khoa_cham(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))       # tối thứ Năm, phiếu phiên thứ Sáu 04/12
    st = _store(db, tmp_path, clock)
    v = st.vote("an@x", DOWN)
    assert v["mine"]["plots"] == DOWN and v["session"]["day"] == "2026-12-04" and v["session"]["status"] == "open"
    st.vote("an@x", PLOTS)                       # dời hạt trước giờ chốt sổ
    st.vote("binh@x", DOWN)
    assert st.view("an@x")["mine"]["plots"] == PLOTS
    clock.t = at(2026, 12, 4, 8, 45)
    with pytest.raises(PulseClosed):
        st.vote("an@x", PLOTS)
    clock.t = at(2026, 12, 4, 15, 10)            # trước 15:15 chưa chấm
    last = st.view("an@x")["last"]
    assert last["status"] == "pending" and "win" not in last["round"]
    clock.t = at(2026, 12, 4, 15, 20)
    view = st.view("an@x")
    last = view["last"]
    assert last["status"] == "resolved" and last["seeds"] == 20 and last["legacy"] is False
    assert last["round"]["win"] == [3, 3] and last["round"]["pct"] == [0.67, 16.67] and last["round"]["plots"] == PLOTS
    assert view["seeds"] == 20 and view["streak"] == 1 and view["history"][0]["seeds"] == 20
    assert st.view("binh@x")["last"]["correct"] == 1 and st.seeds("binh@x") == 15
    assert st.settle(date(2026, 12, 4))["settled"] == 0           # chấm lại không cộng hai lần
    assert st.seeds("an@x") == 20
    notes = NotificationStore(db, now=clock).for_user("an@x").list()
    assert any(n["kind"] == "pulse_result" and "+20 Hạt Mầm" in n["body"] and "Đông lên" in n["body"] for n in notes["items"])


@pytest.mark.parametrize("bad", [
    [[10, 0, 0, 0, 0]], [[10, 0, 0, 0], [10, 0, 0, 0, 0]], [[9, 0, 0, 0, 0], [10, 0, 0, 0, 0]],
    [[11, -1, 0, 0, 0], [10, 0, 0, 0, 0]], [[20, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
])
def test_phieu_sai_so_hat(db, tmp_path, bad):
    with pytest.raises(PulseError):
        _store(db, tmp_path, Clock(at(2026, 12, 3, 20, 0))).vote("an@x", bad)


def test_phieu_cu_van_duoc_cham_hoac_thay(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))
    st = _store(db, tmp_path, clock, bank_vol=2e6)
    for u in ("an@x", "binh@x"):
        _legacy(db, u, "2026-12-04")
    v = st.view("an@x")
    assert v["mine"]["plots"] is None and v["crowd"] is None and st.summary("an@x")["voted"] is True
    st.vote("binh@x", PLOTS)                                       # gieo lại thì theo luật mới
    clock.t = at(2026, 12, 4, 16, 0)
    last = st.view("an@x")["last"]
    assert last["legacy"] is True and last["correct"] == 3 and last["seeds"] == 30 and last["round"] is None
    assert st.view("binh@x")["last"]["seeds"] == 20


def test_ket_qua_ghi_truoc_khi_doi_luat(db, tmp_path):
    """`pulse_results` cũ chưa có ô trúng: tính từ số đo đã lưu."""
    clock = Clock(at(2026, 12, 3, 20, 0))
    st = _store(db, tmp_path, clock)
    st.vote("an@x", PLOTS)
    old = day_stats(st.market, CFG, date(2026, 12, 4))
    old.pop("win")
    with db.connect(write=True) as c:
        c.execute("INSERT INTO pulse_results (day, data, created) VALUES ('2026-12-04', ?, 'x')", (json.dumps(old),))
    clock.t = at(2026, 12, 4, 16, 0)
    assert st.view("an@x")["last"]["round"]["win"] == [3, 3]


def test_phieu_cua_ai_nguoi_ay_doc(db, tmp_path):
    st = _store(db, tmp_path, Clock(at(2026, 12, 3, 20, 0)))
    st.vote("an@x", PLOTS)
    other = st.view("binh@x")
    assert other["mine"] is None and other["history"] == [] and other["seeds"] == 0 and other["crowd"] is None


def test_chuoi_ngay(db, tmp_path):
    clock = Clock(at(2026, 12, 1, 20, 0))
    st = _store(db, tmp_path, clock)
    for t in (at(2026, 12, 1, 20, 0), at(2026, 12, 2, 20, 0), at(2026, 12, 3, 20, 0)):   # phiên 02, 03, 04/12
        clock.t = t
        st.vote("an@x", PLOTS)
    assert st.view("an@x")["streak"] == 3
    clock.t = at(2026, 12, 5, 10, 0)             # thứ Bảy chưa gieo phiên thứ Hai: chuỗi vẫn giữ tới phiên thứ Sáu
    assert st.summary("an@x")["streak"] == 3 and st.summary("an@x")["voted"] is False
    assert [h["day"] for h in st.history("an@x")] == ["2026-12-04", "2026-12-03", "2026-12-02"]


def test_ty_le_cong_dong_can_du_phieu(db, tmp_path):
    st = _store(db, tmp_path, Clock(at(2026, 12, 3, 20, 0)))
    _legacy(db, "cu@x", "2026-12-04")                              # phiếu cũ không tính
    for i in range(19):
        st.vote(f"u{i}@x", PLOTS)
    assert st.crowd(date(2026, 12, 4)) == {"total": 19, "sample": False, "pct": None}
    st.vote("u19@x", PLOTS)
    c = st.view("u19@x")["crowd"]
    assert c["total"] == 20 and c["pct"] == [[0, 10, 20, 40, 30], [0, 10, 30, 40, 20]]


def test_bang_tuan_va_so_lieu_mau(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))
    st = _store(db, tmp_path, clock)
    assert st.board("an@x")["rows"] == []                  # không phải máy phát triển: không có số liệu mẫu
    assert _store(db, tmp_path, clock, dev=True).board("an@x")["sample"] is True
    st.vote("an@x", PLOTS)
    st.vote("binh@x", DOWN)
    clock.t = at(2026, 12, 4, 16, 0)
    st.settle_due()
    b = st.board("binh@x")
    assert [(r["name"], r["avg"]) for r in b["rows"]] == [("Biệt danh an", 20.0), ("Người chơi ẩn danh", 15.0)]
    assert b["rows"][1]["me"] is True and all("@" not in r["name"] for r in b["rows"])


def test_gia_lap_chi_o_may_phat_trien(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))
    with pytest.raises(PulseClosed):
        _store(db, tmp_path, clock).simulate("an@x")
    st = _store(db, tmp_path, clock, dev=True)
    with pytest.raises(PulseError):
        st.simulate("an@x")                    # chưa gieo
    st.vote("an@x", PLOTS)
    r = st.simulate("an@x")
    assert r["seeds"] == harvest(PLOTS, r["round"]["win"], CFG.yields) == r["total"]
    assert st.view("an@x")["mine"]["plots"] == PLOTS       # phiếu thật giữ nguyên, chưa chấm
    assert st.board("an@x")["sample"] is True               # không vào bảng xếp hạng


# ---------------------------------------------------------------------- luật gieo hạt, cách gieo của hệ thống


def _rows(n: int = 500, seed: int = 3) -> list[tuple[date, float, float]]:
    rnd = random.Random(seed)
    close, vol, out = 1000.0, 5e8, []
    for i in range(n):
        close *= 1 + rnd.gauss(0, 0.9) / 100
        vol = max(1e8, 0.6 * vol + 2e8 + rnd.gauss(0, 6e7))
        out.append((date(2025, 1, 1) + timedelta(days=i), round(close, 2), vol))
    return out


def _garden(rows) -> Garden:
    return Garden(rows, CFG.edges, CFG.yields, CFG.seeds_per_bed)


def test_o_va_nhan():
    assert [zone_of(x, CFG.index_edges_pct) for x in (-1.21, -1.2, -0.4, 0.0, 0.4, 0.41, 1.2, 1.21)] == [0, 0, 1, 2, 2, 3, 3, 4]
    assert [z["range"] for z in bed_view(CFG)[0]["zones"]] == ["dưới -1,2%", "tới -0,4%", "±0,4%", "tới 1,2%", "trên 1,2%"]
    assert [z["range"] for z in bed_view(CFG)[1]["zones"]] == ["dưới -25%", "tới -10%", "±10%", "tới 25%", "trên 25%"]


def test_chia_hat_theo_kha_nang():
    assert max(CFG.yields) * 2 == 30                                # trần thưởng mỗi phiên
    assert allocate([1, 1, 1, 1, 1], CFG.yields, 10) == [2] * 5     # không biết gì thì rải đều
    assert allocate([0, 0, 1, 0, 0], CFG.yields, 10)[2] >= 9        # chắc chắn thì dồn
    n = allocate([5, 20, 45, 20, 10], CFG.yields, 10)
    assert sum(n) == 10 and n[2] == max(n)


def test_he_thong_khong_nhin_truoc():
    """Cách gieo cho phiên i không đổi khi xóa hoặc sửa mọi nến từ i trở đi."""
    rows = _rows()
    full = _garden(rows)
    for i in (260, 333, 480):
        day = rows[i][0]
        cut = _garden(rows[:i])
        changed = _garden(rows[:i] + [(d, c * 3, v * 9) for d, c, v in rows[i:]])
        assert full.machine(day) == cut.machine(day) == changed.machine(day) is not None
        assert full.strip(day) == cut.strip(day) and full.strip(day)["day"] == rows[i - 1][0].isoformat()
    assert full.machine(rows[100][0]) is None                       # chưa đủ lịch sử


def test_vuon_tap():
    g = _garden(_rows())
    rounds = g.practice(3, random.Random(1))
    assert len({r["day"] for r in rounds}) == 3
    for r in rounds:
        assert r["strip"]["day"] < r["day"] < g.days[-10].isoformat()
        assert [sum(b) for b in r["machine"]["plots"]] == [10, 10] and len(r["strip"]["index"]) == 20
        assert r["win"] == [zone_of(p, e) for p, e in zip(r["pct"], CFG.edges)]


def test_khong_gui_cach_gieo_cua_phien_dang_mo(db, tmp_path):
    cache = tmp_path / "dai"
    cache.mkdir()
    rows = _rows(400)
    shift = date(2026, 12, 3) - rows[-1][0]
    _csv(cache, "VNINDEX", [((d + shift).isoformat(), c, v) for d, c, v in rows])
    clock = Clock(at(2026, 12, 3, 20, 0))
    st = PulseStore(db, lambda: CFG, MarketReader(cache), clock)
    v = st.vote("an@x", PLOTS)
    assert "machine" not in json.dumps(v) and v["strip"]["day"] == "2026-12-03"
    clock.t = at(2026, 12, 4, 9, 0)                                 # đã chốt sổ
    assert sum(st.view("an@x")["last"]["round"]["machine"]["plots"][0]) == 10


# ---------------------------------------------------------------------- API


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    c.app.state.pulse.now = lambda: at(2026, 12, 3, 20, 0)
    r = c.get("/api/games/pulse")
    assert r.status_code == 200 and r.json()["session"]["day"] == "2026-12-04" and r.json()["dev"] is False
    assert c.get("/api/games/pulse/practice").json()["yields"][-1] == 15
    assert c.post("/api/games/pulse/vote", json={"plots": [[1] * 5, [2] * 5]}).status_code == 422
    assert c.post("/api/games/pulse/vote", json={"index": "up", "sector": "bank", "volume": "boom"}).status_code == 422
    r = c.post("/api/games/pulse/vote", json={"plots": PLOTS})
    assert r.status_code == 200 and r.json()["mine"]["plots"] == PLOTS
    assert c.get("/api/games/pulse/summary").json()["voted"] is True
    assert c.post("/api/games/pulse/simulate").status_code == 404
    c.app.state.pulse.now = lambda: at(2026, 12, 4, 9, 0)
    assert c.post("/api/games/pulse/vote", json={"plots": PLOTS}).status_code == 409
