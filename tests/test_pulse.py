"""Dự Đoán Phiên Mai (#103): cửa sổ phiếu theo giờ HOSE, chấm từ cache/, thưởng Hạt Mầm, chuỗi, cộng đồng, bảng tuần,
giả lập chỉ ở máy phát triển, API. Dữ liệu nến tổng hợp trong thư mục tạm, không gọi mạng."""
from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

import pytest

from wyckoff.notifications import NotificationStore
from wyckoff.paper.calendar import TZ
from wyckoff.pulse import (MarketReader, PulseClosed, PulseError, PulseStore, bulletin, day_stats, load_config, score,
                           window)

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
    assert s["index"]["change"] == 11.0
    bank = next(x for x in s["sectors"] if x["id"] == "bank")
    assert bank["symbols"] == 1 and bank["price_pct"] == 2.0
    assert day_stats(_market(tmp_path), CFG, date(2026, 12, 5)) is None        # chưa có nến phiên đó
    lines = bulletin(s)
    assert len(lines) == 3 and lines[0].startswith("VN-Index đóng cửa 1.661,00 điểm, tăng 11,00 điểm")


@pytest.mark.parametrize("close, vol, idx, volume", [
    (1652.0, 600e6, "flat", "flat"),     # +2 điểm đúng ngưỡng: đi ngang; khối lượng bằng nhau
    (1647.9, 530e6, "down", "dry"),      # -2,1 điểm; -11,7%
    (1648.0, 541e6, "flat", "flat"),     # -2 điểm; -9,8%
])
def test_nguong_cham(tmp_path, close, vol, idx, volume):
    s = day_stats(_market(tmp_path, idx_close=close, idx_vol=vol), CFG, date(2026, 12, 4))
    assert s["answers"]["index"] == idx and s["answers"]["volume"] == volume


def test_score():
    ans = {"index": "up", "sector": ["bank", "steel"], "volume": "dry"}
    assert score({"index": "up", "sector": "steel", "volume": "boom"}, ans) == {"index": True, "sector": True, "volume": False}


# ---------------------------------------------------------------------- store


class Clock:
    def __init__(self, t: datetime) -> None:
        self.t = t

    def __call__(self) -> datetime:
        return self.t


def _store(db, tmp_path, clock: Clock, *, dev: bool = False, **kw) -> PulseStore:
    return PulseStore(db, lambda: CFG, _market(tmp_path, **kw), clock, dev=dev,
                      names=lambda users: {u: f"Biệt danh {u[:2]}" for u in users if u.startswith("an")})


PICKS = {"index": "up", "sector": "bank", "volume": "boom"}


def test_gieo_doi_khoa_cham(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))       # tối thứ Năm, phiếu phiên thứ Sáu 04/12
    st = _store(db, tmp_path, clock, bank_vol=2e6)
    v = st.vote("an@x", {**PICKS, "volume": "dry"})
    assert v["mine"]["volume"] == "dry" and v["session"]["day"] == "2026-12-04" and v["session"]["status"] == "open"
    st.vote("an@x", PICKS)                       # đổi trước giờ chốt sổ
    st.vote("binh@x", {"index": "down", "sector": "steel", "volume": "boom"})
    assert st.view("an@x")["mine"]["volume"] == "boom"
    clock.t = at(2026, 12, 4, 8, 45)
    with pytest.raises(PulseClosed):
        st.vote("an@x", PICKS)
    with pytest.raises(PulseError):
        clock.t = at(2026, 12, 4, 16, 0)
        st.vote("an@x", {**PICKS, "sector": "xyz"})
    clock.t = at(2026, 12, 4, 15, 10)            # trước 15:15 chưa chấm
    assert st.view("an@x")["last"]["status"] == "pending"
    clock.t = at(2026, 12, 4, 15, 20)
    view = st.view("an@x")
    last = view["last"]
    assert last["status"] == "resolved" and last["correct"] == 3 and last["seeds"] == 30
    assert last["hits"] == {"index": True, "sector": True, "volume": True}
    assert view["seeds"] == 30 and view["oracle"]["count"] == 1 and view["streak"] == 1
    assert st.view("binh@x")["last"]["correct"] == 1 and st.seeds("binh@x") == 5
    assert st.settle(date(2026, 12, 4))["settled"] == 0           # chấm lại không cộng hai lần
    assert st.seeds("an@x") == 30
    notes = NotificationStore(db, now=clock).for_user("an@x").list()
    assert any(n["kind"] == "pulse_result" and "+30 Hạt Mầm" in n["body"] for n in notes["items"])


def test_phieu_cua_ai_nguoi_ay_doc(db, tmp_path):
    st = _store(db, tmp_path, Clock(at(2026, 12, 3, 20, 0)))
    st.vote("an@x", PICKS)
    other = st.view("binh@x")
    assert other["mine"] is None and other["history"] == [] and other["seeds"] == 0


def test_chuoi_ngay(db, tmp_path):
    clock = Clock(at(2026, 12, 1, 20, 0))
    st = _store(db, tmp_path, clock)
    for t in (at(2026, 12, 1, 20, 0), at(2026, 12, 2, 20, 0), at(2026, 12, 3, 20, 0)):   # phiên 02, 03, 04/12
        clock.t = t
        st.vote("an@x", PICKS)
    assert st.view("an@x")["streak"] == 3
    clock.t = at(2026, 12, 5, 10, 0)             # thứ Bảy chưa gieo phiên thứ Hai: chuỗi vẫn giữ tới phiên thứ Sáu
    assert st.summary("an@x")["streak"] == 3 and st.summary("an@x")["voted"] is False
    assert [h["day"] for h in st.history("an@x")] == ["2026-12-04", "2026-12-03", "2026-12-02"]


def test_ty_le_cong_dong_can_du_phieu(db, tmp_path):
    st = _store(db, tmp_path, Clock(at(2026, 12, 3, 20, 0)))
    for i in range(19):
        st.vote(f"u{i}@x", {**PICKS, "index": "down" if i % 4 == 0 else "up"})
    assert st.crowd(date(2026, 12, 4))["pct"] is None
    st.vote("u19@x", PICKS)
    c = st.crowd(date(2026, 12, 4))
    assert c["total"] == 20 and c["pct"]["index"] == {"up": 75, "flat": 0, "down": 25}
    assert sum(c["pct"]["sector"].values()) == 100


def test_bang_tuan_va_so_lieu_mau(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))
    st = _store(db, tmp_path, clock, bank_vol=2e6)
    assert st.board("an@x")["rows"] == []                  # không phải máy phát triển: không có số liệu mẫu
    assert _store(db, tmp_path, clock, dev=True, bank_vol=2e6).board("an@x")["sample"] is True
    st.vote("an@x", PICKS)
    st.vote("binh@x", {"index": "down", "sector": "steel", "volume": "dry"})
    clock.t = at(2026, 12, 4, 16, 0)
    st.settle_due()
    b = st.board("binh@x")
    assert [r["name"] for r in b["rows"]] == ["Biệt danh an", "Người chơi ẩn danh"]
    assert b["rows"][0]["pct"] == 100 and b["rows"][1]["me"] is True
    assert all("@" not in r["name"] for r in b["rows"])


def test_gia_lap_chi_o_may_phat_trien(db, tmp_path):
    clock = Clock(at(2026, 12, 3, 20, 0))
    with pytest.raises(PulseClosed):
        _store(db, tmp_path, clock).simulate("an@x")
    st = _store(db, tmp_path, clock, dev=True)
    with pytest.raises(PulseError):
        st.simulate("an@x")                    # chưa gieo
    st.vote("an@x", PICKS)
    r = st.simulate("an@x")
    assert r["simulated"] and r["seeds"] == CFG.reward(r["correct"]) and r["total"] == r["seeds"]
    assert st.view("an@x")["mine"] is not None             # phiếu thật giữ nguyên, chưa chấm
    assert st.board("an@x")["sample"] is True               # không vào bảng xếp hạng


# ---------------------------------------------------------------------- API


def test_api(tmp_path, db_url):
    from tests.test_accounts import make, new_user
    c, mailer = make(tmp_path, db_url)
    new_user(c, mailer, "an@example.com")
    c.app.state.pulse.now = lambda: at(2026, 12, 3, 20, 0)
    r = c.get("/api/games/pulse")
    assert r.status_code == 200 and r.json()["session"]["day"] == "2026-12-04" and r.json()["dev"] is False
    assert c.post("/api/games/pulse/vote", json={**PICKS, "sector": "abc"}).status_code == 422
    r = c.post("/api/games/pulse/vote", json=PICKS)
    assert r.status_code == 200 and r.json()["mine"]["index"] == "up"
    assert c.get("/api/games/pulse/summary").json()["voted"] is True
    assert c.post("/api/games/pulse/simulate").status_code == 404
    c.app.state.pulse.now = lambda: at(2026, 12, 4, 9, 0)
    assert c.post("/api/games/pulse/vote", json=PICKS).status_code == 409
