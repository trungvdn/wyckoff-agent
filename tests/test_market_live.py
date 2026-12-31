"""Giá trong phiên của mọi mã HOSE (wyckoff/market_live.py) và RSI, MACD, Bollinger của biểu đồ VN-Index. Không gọi mạng."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
import pytest

from tests.test_realtime import agree, demo_client, give_plan, new_user
from wyckoff.market import chart_oscillators
from wyckoff.market_live import (BATCH, BIG_EVERY, FIRST_BATCH, REF_EVERY, REF_PAUSE, SMALL_EVERY, LiveBoard, last_mark, matching,
                                 parse_latest)
from wyckoff.realtime import TZ, RealtimeHub, Trade

T0 = datetime(2026, 12, 23, 10, 0, tzinfo=TZ)


class Rest:
    """DNSE giả: tham chiếu 20, giá theo `price`; mã không có trong `price` thì chưa khớp lệnh nào."""

    def __init__(self) -> None:
        self.price: dict[str, float] = {}
        self.at = T0
        self.calls: list[str] = []
        self.down = False
        self.no_ref = False

    def __call__(self, url: str, headers: dict[str, str]) -> tuple[int, bytes]:
        s = url.split("/price/")[1].split("/")[0]
        self.calls.append(("secdef " if "secdef" in url else "gia ") + s)
        if self.down:
            return 500, b""
        if "secdef" in url and self.no_ref:
            return 429, b""
        if "secdef" in url:
            return 200, json.dumps([{"boardId": "G1", "basicPrice": 20.0, "marketId": "STO"}]).encode()
        rows = [{"boardId": "G1", "symbol": s, "matchPrice": self.price[s], "avgPrice": 20,
                 "time": f"{self.at:%Y-%m-%d %H:%M:%S}.120"}] if s in self.price else []
        return 200, json.dumps({"trades": rows}).encode()


def board(n: int = 3, mono: list[float] | None = None):
    rest, now = Rest(), [T0]
    mono = mono or [0.0]
    hub = RealtimeHub("k", "s", transport=rest, clock=lambda: now[0])
    b = LiveBoard(lambda: hub, lambda: now[0], monotonic=lambda: mono[0])
    b.touch({f"M{i}": 20.0 for i in range(n)})
    return b, hub, rest, now


def test_khung_gio_khop_lenh():
    at = lambda h, m: T0.replace(hour=h, minute=m)   # noqa: E731
    assert not matching(at(9, 5)) and matching(at(9, 20)) and not matching(at(12, 0))
    assert matching(at(14, 45)) and not matching(at(14, 50))
    assert last_mark(at(9, 20)) is None and last_mark(at(12, 0)) == at(11, 31) and last_mark(at(15, 30)) == at(14, 46)


def test_ma_trong_danh_sach_dang_mo_chiem_cho_hoi_day():
    """Mã nhỏ người dùng đang mở được hỏi trước và mỗi 20 giây; tổng số mã hỏi dày vẫn là 50."""
    mono = [0.0]
    b, _, rest, now = board(FIRST_BATCH + 56, mono)
    rest.price = {s: 20.1 for s in b.symbols}
    last = b.symbols[-1]
    b.touch(b.closes, [last, "KHONGCO"])
    assert b.due()[0] == last and list(b.symbols)[-1] == last and set(b.focus) == {last}
    while b.step():
        pass
    now[0], asked = T0 + timedelta(seconds=BIG_EVERY + 1), len(rest.calls)
    while b.step():
        pass
    assert {x.split()[1] for x in rest.calls[asked:]} == {last, *b.symbols[:49]}
    mono[0] = 1000.0
    b.touch(b.closes)
    assert b.focus == {}


def test_lenh_khop_hom_truoc_thi_bo():
    row = {"boardId": "G1", "symbol": "HPG", "matchPrice": 19.2, "avgPrice": 19.2, "time": "2026-12-23 09:59:01.648"}
    got = parse_latest({"trades": [row]}, T0)
    assert got and got[0] == 19.2 and got[1].hour == 9 and got[1].minute == 59
    assert parse_latest({"trades": [{**row, "time": "2026-12-22 14:45:00"}]}, T0) is None
    assert parse_latest({"trades": [{**row, "boardId": "G4"}]}, T0) is None
    assert parse_latest({"trades": []}, T0) is None and parse_latest(None, T0) is None


def test_dem_ma_theo_tham_chieu_va_ma_chua_khop():
    b, _, rest, _ = board(4)
    rest.price = {"M0": 21.4, "M1": 19.8, "M2": 20.0}
    assert b.view(None)["status"] == "loading"
    b.step()
    v = b.view(-0.5)
    assert v["status"] == "live" and v["loaded"] == v["total"] == 4
    assert v["stocks"] == {"M0": [21.4, 7.0, "ceiling"], "M1": [19.8, -1.0, "down"], "M2": [20.0, 0.0, "unchanged"],
                           "M3": [20.0, 0.0, "unchanged"]}
    assert v["distribution"] == {"n": 4, "up": 1, "down": 1, "unchanged": 2, "untraded": 1, "median": 0.0, "index": -0.5,
                                 "below_index": 1}


def test_ma_lon_hoi_day_hon_va_nghi_trua_chi_chot_mot_lan():
    b, _, rest, now = board(FIRST_BATCH + 56)
    rest.price = {s: 20.1 for s in b.symbols}
    while b.step():
        pass
    asked = len(rest.calls)
    assert asked == len(b.symbols)                        # mỗi mã một lần, không gọi secdef
    now[0] = T0 + timedelta(seconds=BIG_EVERY + 1)
    big = set()
    while (k := len(rest.calls), b.step())[1]:
        assert len(rest.calls) - k <= BATCH
        big |= {x.split()[1] for x in rest.calls[k:]}
    assert big == set(b.symbols[:50])                     # chỉ nhóm vốn hóa lớn tới hạn
    now[0] = T0 + timedelta(seconds=SMALL_EVERY + 1)
    assert b.due()
    now[0] = T0.replace(hour=12)
    before = len(rest.calls)
    while b.step():
        pass
    assert len(rest.calls) - before == len(b.symbols)     # chốt giá cuối buổi sáng
    now[0] = T0.replace(hour=12, minute=30)
    assert b.step() == 0


def test_ma_dang_nghe_truc_tiep_lay_tu_luong_khong_hoi_lai():
    b, hub, rest, now = board(2)
    rest.price = {"M0": 20.2, "M1": 20.2}
    b.step()
    now[0] = T0 + timedelta(seconds=SMALL_EVERY + 1)
    hub.tick_since["M0"] = T0
    hub.trades["M0"] = Trade(now[0].date(), 19.5, 10, None, None, None, None, None, None, None, now[0])
    assert b.due() == ["M1"]
    assert b.view(None)["stocks"]["M0"][:2] == [19.5, -2.5]


def test_loi_nguon_giu_gia_cu_va_sang_ngay_moi_thi_xoa():
    b, _, rest, now = board(1)
    rest.price = {"M0": 20.4}
    b.step()
    rest.down, now[0] = True, T0 + timedelta(seconds=SMALL_EVERY + 1)
    b.step()
    assert b._fails == 1 and b.view(None)["stocks"]["M0"][0] == 20.4
    now[0] = T0 + timedelta(days=1)
    b.touch({"M0": 20.0})
    assert b.view(None)["status"] == "loading" and b.info == {}


def test_tham_chieu_xac_nhan_cham_va_dung_khi_het_han_muc():
    """secdef có hạn mức thấp dùng chung với Bước giá: mỗi lần một mã, lệch xa hỏi trước, 429 thì nghỉ."""
    mono = [10.0]
    b, hub, rest, _ = board(3, mono)
    b.touch({"M0": 20.0, "M1": 25.0, "M2": 20.0})          # M1 hôm nay không hưởng quyền: tham chiếu thật là 20
    rest.price = {"M0": 20.1, "M1": 20.2, "M2": 20.1}
    b.step()
    assert b.view(None)["stocks"]["M1"][1] == -19.2
    assert b.confirm_ref() == "M1" and b.view(None)["stocks"]["M1"][1] == 1.0
    assert b.confirm_ref() is None                          # chưa tới lượt
    mono[0] += REF_EVERY
    rest.no_ref = True
    assert b.confirm_ref() == "M0" and "M0" not in b.info
    mono[0] += REF_PAUSE - 1
    assert b.confirm_ref() is None
    hub.info["M0"], today = b.info["M1"], b.day
    hub._info_tried.add(("M0", today))
    b.confirm_ref()
    assert "M0" in b.info and [x for x in rest.calls if x.startswith("secdef")] == ["secdef M1", "secdef M0"]


def test_route_can_quyen_realtime_va_khong_vao_phan_tich(tmp_path, db_url):
    c, _, rest, _, _ = demo_client(tmp_path, db_url, enabled=False)
    r = c.get("/api/realtime/market/stocks")
    assert r.status_code == 403 and r.json()["code"] == "realtime_disabled"
    assert rest.calls == []


def test_route_tai_khoan_chua_kich_hoat_bi_chan(tmp_path, db_url):
    """Cùng quyền với nến realtime (#98): tài khoản không thuộc nhóm thử nghiệm nhận 403, không gọi DNSE."""
    c, mailer, rest, _, _ = demo_client(tmp_path, db_url)
    new_user(c, mailer, "lan@vidu.vn")
    give_plan(c, "lan@vidu.vn", "month")
    agree(c)
    assert c.get("/api/realtime/market/stocks").status_code == 200
    with c.app.state.auth._db.connect(write=True) as conn:
        conn.execute("UPDATE accounts SET activated_at = NULL WHERE login = ?", ("lan@vidu.vn",))
    r = c.get("/api/realtime/market/stocks")
    assert r.status_code == 403 and r.json()["code"] == "realtime_members_only" and rest.calls == []


def test_route_uu_tien_ma_cua_danh_sach_dang_mo(tmp_path, db_url, monkeypatch):
    c, _, _, _, _ = demo_client(tmp_path, db_url)
    got: list[tuple[str, ...]] = []
    monkeypatch.setattr(c.app.state.market_live, "touch", lambda closes, focus=(): got.append(tuple(focus)))
    base = {"session_day": "2000-01-03", "stocks": []}
    monkeypatch.setattr("wyckoff.market_breadth.breadth_view", lambda *a, **k: base)
    for q in ("?ds=vn30", "?ds=my-999", ""):
        assert c.get("/api/realtime/market/stocks" + q).status_code == 200
    assert "HPG" in got[0] and got[1:] == [(), ()]


def test_route_ngoai_phien_thi_off(tmp_path, db_url):
    c, _, rest, _, now = demo_client(tmp_path, db_url)
    c.app.state.realtime_clock = lambda: now.replace(hour=8)
    out = c.get("/api/realtime/market/stocks").json()
    assert out["status"] == "off" and out["stocks"] == {} and rest.calls == []


def test_chi_bao_ve_khong_nhin_truoc():
    rng = np.random.default_rng(3)
    close = pd.Series(1000 + np.cumsum(rng.normal(0, 8, 160)))
    full = chart_oscillators(close)
    cut = chart_oscillators(close.iloc[:120])
    for k in full:
        pd.testing.assert_series_equal(full[k].iloc[:120], cut[k], check_names=False)
    rsi = full["rsi"].dropna()
    assert rsi.between(0, 100).all() and len(rsi) == 160 - 14
    assert chart_oscillators(pd.Series(np.arange(1.0, 40)))["rsi"].iloc[-1] == pytest.approx(100)
    assert chart_oscillators(pd.Series([10.0] * 40))["rsi"].iloc[-1] == 50
    assert (full["bb_up"].dropna() >= full["bb_low"].dropna()).all()
