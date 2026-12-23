"""Ngân hàng sóng, luật và cách chấm của Bắt Nhịp Sóng Wyckoff (#103, wyckoff/replay_bank.py, docs/games.md)."""
from __future__ import annotations

import copy
import random

import pandas as pd
import pytest

from tests.test_accounts import make, new_user
from wyckoff import replay_bank as rb
from wyckoff.config import Config
from wyckoff.pipeline import analyze
from wyckoff.synthetic import make_wyckoff_accumulation, make_wyckoff_distribution


def _wave(closes, family="sos", wid="w", atr=1.0, symbol="AAA"):
    """Sóng tối giản: vùng 20–22, giá đóng cửa từ nến vượt biên trở đi là `closes` (11 số)."""
    bars = [{"o": 21, "h": 21.5, "l": 20.5, "c": 21, "v": 1000}] * rb.LEAD_BARS
    bars += [{"o": c, "h": c, "l": c, "c": c, "v": 1000} for c in closes]
    return {"id": wid, "family": family, "symbol": symbol, "date": "01/01/2026", "support": 20.0, "resistance": 22.0,
            "atr": atr, "bars": bars}


def test_diem_theo_so_nen_cho():
    w = _wave([23.0] * 11)
    assert [rb.points_of(w, k, True) for k in range(4)] == [100, 90, 80, 70]
    assert [rb.points_of(w, k, False) for k in range(4)] == [-50] * 4
    back = _wave([21.0] * 11, "utad")
    assert rb.points_of(back, 0, False) == 100 and rb.points_of(back, 0, True) == -50


def test_he_thong_goi_khi_roi_han_mep_bo():
    assert rb.system_call(_wave([22.5] + [30] * 10)) == {"w": 0, "out": True, "near": False}       # đúng nửa độ rung: gọi
    assert rb.system_call(_wave([22.4, 22.1, 21.4] + [30] * 8)) == {"w": 2, "out": False, "near": False}
    assert rb.system_call(_wave([22.1] * 11)) == {"w": 3, "out": True, "near": True}                # hết lượt chờ
    assert rb.system_call(_wave([22.0] * 11)) == {"w": 3, "out": False, "near": True}               # đúng ở biên là trong vùng
    down = _wave([19.0] * 11, "sow")
    assert rb.beyond(down, 0) == 1.0 and rb.system_call(down)["out"] is True


def test_he_thong_khong_nhin_truoc():
    """Đổi mọi nến sau lúc gọi thì lời gọi không đổi."""
    rand = random.Random(3)
    for w in rb.SYNTHETIC:
        call = rb.system_call(w)
        other = copy.deepcopy(w)
        for k in range(rb.LEAD_BARS + call["w"] + 1, rb.TOTAL_BARS):
            other["bars"][k]["c"] = rand.uniform(10, 30)
        assert rb.system_call(other) == call


def test_cham_lai_luot():
    waves = {f"w{k}": _wave([23.0] * 11, wid=f"w{k}") for k in range(5)}
    calls = [{"id": f"w{k}", "w": k % 4, "out": k != 4} for k in range(5)]
    assert rb.judge(waves.get, calls) == {"score": 100 + 90 + 80 + 70 - 50, "wins": 4, "seeds": 40}
    for bad in (None, [], calls[:4], [*calls[:4], calls[0]], [*calls[:4], {"id": "la", "w": 0, "out": True}],
                [*calls[:4], {"id": "w4", "w": 4, "out": True}], [*calls[:4], {"id": "w4", "w": True, "out": True}],
                [*calls[:4], {"id": "w4", "w": 0, "out": 1}], [*calls[:4], "w4"]):
        assert rb.judge(waves.get, bad) is None


@pytest.fixture(scope="module")
def demo():
    """Dữ liệu tổng hợp, nới điều kiện thanh khoản và khoảng cách để có đủ sóng cho phép kiểm."""
    frames = [make_wyckoff_accumulation(), make_wyckoff_distribution()]
    mp = pytest.MonkeyPatch()
    mp.setattr(rb, "MIN_VALUE", 0)
    mp.setattr(rb, "MIN_CLEAR", 0.0)
    mp.setattr(rb, "INSIDE_BARS", 1)
    yield [(df, x) for df in frames for x in rb.waves_of(analyze(df, Config()), "DEMO")]
    mp.undo()


def test_song_tu_du_lieu_demo(demo):
    assert len(demo) >= 3, "dữ liệu DEMO phải sinh được sóng"
    for df, x in demo:
        i = df.index.get_loc(pd.to_datetime(x["date"], format="%d/%m/%Y"))
        assert len(x["bars"]) == rb.TOTAL_BARS and x["family"] in rb.FAMILIES and x["support"] < x["resistance"]
        b = x["bars"][rb.LEAD_BARS]
        assert (b["h"] > x["resistance"]) == rb.is_up(x) and (b["l"] < x["support"]) != rb.is_up(x)
        end = float(df["close"].iloc[i + rb.FUTURE_BARS])
        assert rb.is_real(x) == (end > x["resistance"] if rb.is_up(x) else end < x["support"])


def test_khong_look_ahead(demo):
    """Chạy lại engine trên dữ liệu cắt tại nến vượt biên: range đã có và còn hiệu lực với đúng hai biên đó, độ rung tính
    từ 14 nến trước nên không đổi khi sửa nến vượt biên trở đi."""
    for df, x in demo:
        i = df.index.get_loc(pd.to_datetime(x["date"], format="%d/%m/%Y"))
        part = analyze(df.iloc[:i + 1], Config())
        alive = [(round(r.support, 3), round(r.resistance, 3)) for r in part.ranges if r.known_active_at(i, i)]
        assert (x["support"], x["resistance"]) in alive
        prev = df["close"].shift(1)
        tr = (df[["high"]].assign(p=prev).max(axis=1) - df[["low"]].assign(p=prev).min(axis=1)).iloc[i - rb.ATR_BARS:i]
        assert x["atr"] == pytest.approx(tr.mean(), abs=1e-4)


def test_song_tong_hop_dung_dang():
    assert len(rb.SYNTHETIC) == 20 and len({x["id"] for x in rb.SYNTHETIC}) == 20
    for x in rb.SYNTHETIC:
        b = x["bars"]
        assert len(b) == rb.TOTAL_BARS
        assert all(k["l"] <= min(k["o"], k["c"]) and k["h"] >= max(k["o"], k["c"]) and k["v"] > 0 for k in b)
        assert all(x["support"] <= k["c"] <= x["resistance"] for k in b[:rb.LEAD_BARS])
        assert b[rb.LEAD_BARS]["h"] > x["resistance"] if rb.is_up(x) else b[rb.LEAD_BARS]["l"] < x["support"]
        assert (rb.beyond(x, rb.FUTURE_BARS) > 0) == rb.is_real(x)


def _bank(n):
    return [_wave([23.0] * 11, f, f"{f}-{k}", symbol=f"{f}{k}") for f in rb.FAMILIES for k in range(n)]


def test_chon_luot():
    bank = _bank(5)
    rand = random.Random(1)
    seen: set[str] = set()
    counts = set()
    for _ in range(3):
        picks = rb.pick_round(bank, seen, rand)
        ids = {p["id"] for p in picks}
        assert len(picks) == len(ids) == 5 and not ids & seen
        seen |= ids
    for _ in range(60):
        counts.add(sum(map(rb.is_real, rb.pick_round(bank, set(), rand))))
    assert len(counts) >= 4                                   # số sóng Đi tiếp mỗi lượt một khác, không đếm được
    assert len(rb.pick_round(bank, {x["id"] for x in bank}, rand)) == 5    # chơi hết thì dùng lại
    same = [dict(x, symbol="HPG") for x in bank]
    assert len(rb.pick_round(same, set(), rand)) == 5
    assert len(rb.pick_round(bank[:2], set(), rand)) == 2


def test_lay_rai_deu():
    out = rb.thin(_bank(10), 4)
    assert [x["id"] for x in out if x["family"] == "sos"] == ["sos-0", "sos-2", "sos-5", "sos-7"] and len(out) == 16
    assert len(rb.thin(_bank(3), 0)) == 12


def test_doc_ghi_file(tmp_path):
    p = tmp_path / "replay_bank.json"
    store = rb.ReplayBank(p)
    r = store.round([])
    assert r["source"] == "synthetic" and len(r["waves"]) == 5 and store.find("demo-sos-0")
    rb.save_bank(p, _bank(2) + [{"id": "x", "family": "khac"}], {"built_at": "t"})
    assert len(rb.read_bank(p)) == 8 and store.find("sos-1")["id"] == "sos-1" and store.find("x") is None
    r = store.round(["sos-0"])
    assert r["source"] == "real" and r["total"] == 8 and r["unseen"] == 7 and r["rules"]["points"] == [100, 90, 80, 70]
    w = r["waves"][0]
    assert w["system"]["w"] in range(4) and len(w["beyond"]) == 4 and w["real"] == rb.is_real(w)
    p.write_text('{"version": 1, "scenarios": []}', encoding="utf-8")     # file của luật cũ: dùng sóng tổng hợp
    assert rb.read_bank(p) == [] and store.round([])["source"] == "synthetic"


def test_api_luot_choi(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.post("/api/games/replay/round", json={"seen": []}).status_code == 401   # chưa đăng nhập
    new_user(c, mailer, "lan@example.com")
    c.app.state.replay_bank.path = tmp_path / "bank.json"
    rb.save_bank(tmp_path / "bank.json", _bank(3), {})
    r = c.post("/api/games/replay/round", json={"seen": ["spring-0", "sos-0"]}).json()
    assert r["source"] == "real" and r["total"] == 12 and r["unseen"] == 10
    waves = r["waves"]
    assert len({x["id"] for x in waves}) == 5 and not {x["id"] for x in waves} & {"spring-0", "sos-0"}
    assert c.post("/api/games/replay/round", json={"seen": ["x"] * 3001}).status_code == 422
    # server chấm lại: số trình duyệt tự báo không được dùng
    calls = [{"id": x["id"], "w": 1, "out": x["real"]} for x in waves[:4]] + [{"id": waves[4]["id"], "w": 0, "out": not waves[4]["real"]}]
    body = {"game": "replay", "ref": "r1", "score": 9999, "won": True, "seeds": 50, "detail": {"rules": 2, "wins": 5, "calls": calls}}
    assert c.post("/api/games/plays", json=body).json()["seeds"] == 40
    board = c.get("/api/games/boards/replay").json()
    assert board["rows"][0]["best"] == 4 * 90 - 50 and board["unit"] == "m"
    bad = {**body, "ref": "r2", "detail": {"calls": calls[:3]}}
    assert c.post("/api/games/plays", json=bad).status_code == 422
    # trang còn mở bản cũ: vẫn cộng Hạt Mầm, không vào bảng xếp hạng dù tự ghi luật 2
    old = {"game": "replay", "ref": "r3", "score": 9999, "won": True, "seeds": 50, "detail": {"rules": 2, "wins": 5}}
    assert c.post("/api/games/plays", json=old).json()["seeds"] == 50
    assert c.get("/api/games/boards/replay").json()["rows"][0]["best"] == 310
