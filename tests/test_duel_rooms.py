"""Thách đấu bạn bè của Đấu Trường Nến Mù (#103 giai đoạn 2): chấm lại nhật ký lệnh, phòng DUEL-XXXXX, bóng ma, mỗi người
chơi một lần, hết hạn, gắn giải nhóm (bảng tin, chuông), API."""
from __future__ import annotations

import json
from datetime import datetime, timedelta

import pytest

from tests.test_accounts import make, new_user
from tests.test_leagues import NOW, _league, contests, leagues  # noqa: F401
from wyckoff.duel import LEAD_BARS, TOTAL_BARS, Book, DuelRules, OrderError, outcome_of, score_orders
from wyckoff.duel_bank import DuelBank
from wyckoff.duel_net import net_outcome, play
from wyckoff.duel_rooms import (OPEN_DAYS, DuelConflict, DuelError, DuelNotFound, DuelRoomStore, normalize_code)
from wyckoff.league_feed import LeagueFeed
from wyckoff.leagues import LeagueNotFound
from wyckoff.notifications import NotificationStore
from wyckoff.paper.calendar import TZ

RULES = DuelRules(capital_vnd=100_000_000, fee_pct=0.15, sell_tax_pct=0.1)
SCN = "syn-spring-1"
OUT = "O" * 10                     # đứng ngoài cả trận
HOLD = "O" * 9 + "F"              # chỉ vào ở hiệp cuối: hợp lệ trên mọi biểu đồ


def _bank(tmp_path) -> DuelBank:
    return DuelBank(tmp_path / "khong-co.json", lambda: RULES)      # chưa có file: kịch bản tổng hợp


def _bars(tmp_path):
    return _bank(tmp_path).find(SCN)["bars"]


# ---------------------------------------------------------------------- chấm lại lệnh


def test_cham_lai_khop_voi_book(tmp_path):
    bars = _bars(tmp_path)
    orders = [{"i": 25, "side": "BUY"}, {"i": 40, "side": "SELL"}, {"i": 50, "side": "BUY"}]
    r = score_orders(bars, RULES, orders)
    book = Book(RULES)
    book.buy_all(25, bars[25]["c"])
    book.sell_all(40, bars[40]["c"])
    book.buy_all(50, bars[50]["c"])
    book.sell_all(TOTAL_BARS - 1, bars[-1]["c"], settle=True)
    assert r["fills"] == book.fills and r["finalNavVnd"] == book.cash
    assert [f["side"] for f in r["fills"]] == ["BUY", "SELL", "BUY", "SETTLE"]
    assert all(isinstance(f[k], int) for f in r["fills"] for k in ("value", "fee", "tax", "cash"))
    assert score_orders(bars, RULES, [])["roiPct"] == 0


@pytest.mark.parametrize("orders", [
    [{"i": LEAD_BARS - 1, "side": "BUY"}],                    # trước khi trận chạy
    [{"i": TOTAL_BARS - 1, "side": "BUY"}],                   # nến cuối là tất toán
    [{"i": 30, "side": "BUY"}, {"i": 25, "side": "SELL"}],    # lùi phiên
    [{"i": 30, "side": "SELL"}],                              # bán khi chưa giữ
    [{"i": 30, "side": "BUY"}, {"i": 31, "side": "BUY"}],     # mua khi đang giữ
    [{"i": 30, "side": "HOLD"}],
    [{"i": "30", "side": "BUY"}],
    [{"i": 21 + k, "side": "BUY" if k % 2 == 0 else "SELL"} for k in range(8)],   # quá lượt
])
def test_nhat_ky_sai_bi_tu_choi(tmp_path, orders):
    with pytest.raises(OrderError):
        score_orders(_bars(tmp_path), RULES, orders)


def test_ket_qua_hoa_trong_nguong():
    assert outcome_of(1.0, 1.05) == "draw" and outcome_of(1.2, 1.0) == "win" and outcome_of(-1, 0) == "lose"


def test_chuan_hoa_ma_phong():
    assert normalize_code(" duel-7kq3m ") == "DUEL-7KQ3M" == normalize_code("7KQ3M")


# ---------------------------------------------------------------------- phòng


@pytest.fixture
def clock():
    return {"now": datetime(2026, 12, 5, 20, 0, tzinfo=TZ)}


@pytest.fixture
def rooms(db, tmp_path, clock, leagues):  # noqa: F811
    return DuelRoomStore(db, _bank(tmp_path), lambda: RULES, lambda: clock["now"], leagues=leagues)


def test_tao_phong_va_nguoi_nhan_dau(rooms, tmp_path):
    room = rooms.create("lan", SCN, HOLD)
    code = room["code"]
    assert code.startswith("DUEL-") and len(code) == 10 and room["owner"] == {"nickname": "Lua_mua", "you": True, "played": True}
    assert room["played"] and "bots" not in room["scenario"] and len(room["scenario"]["bars"]) == TOTAL_BARS
    assert room["rules"]["capitalVnd"] == RULES.capital_vnd

    # Người chưa chơi: thấy lệnh bóng ma theo nến, không thấy kết quả cuối của ai
    seen = rooms.get(code.lower(), "minh")
    assert not seen["played"] and seen["ghost"]["finalNavVnd"] is None and seen["ghost"]["roiPct"] is None
    assert seen["ghost"]["picks"] == HOLD and seen["system"] is None and seen["myPicks"] is None
    assert seen["entries"] == [{"nickname": "Lua_mua", "role": "owner", "you": False, "roiPct": None,
                                "finalNavVnd": None, "outcome": None, "at": seen["createdAt"]}]

    played = rooms.play(code, "minh", picks=OUT)
    owner_roi = play(_bars(tmp_path), RULES, HOLD)["roiPct"]
    assert played["result"]["roiPct"] == 0 and played["result"]["outcome"] == "lose"      # không vào sân thì không thắng
    assert played["result"]["seeds"] == 0 and played["myPicks"] == OUT and len(played["system"]["picks"]) == 10
    assert played["played"] and played["ghost"]["roiPct"] == pytest.approx(owner_roi)
    assert played["ghost"]["nickname"] == "Lua_mua" and played["result"]["foeRoiPct"] == pytest.approx(owner_roi)
    assert {e["nickname"] for e in played["entries"]} == {"Lua_mua", "Minh_A"}

    with pytest.raises(DuelConflict):
        rooms.play(code, "minh", picks=OUT)                              # mỗi người một lần
    with pytest.raises(DuelConflict):
        rooms.play(code, "lan", picks=OUT)                               # chủ phòng đã đấu lượt của mình
    with pytest.raises(DuelNotFound):
        rooms.get("DUEL-ZZZZZ", "minh")
    with pytest.raises(DuelError):
        rooms.create("lan", "khong-co", OUT)
    with pytest.raises(DuelError):
        rooms.play(code, "ha", picks="H" + "O" * 9)
    with pytest.raises(DuelError, match="Tải lại trang"):
        rooms.play(code, "ha", [])                                # trang bản cũ gửi nhật ký lệnh


def test_het_han_van_xem_duoc(rooms, clock):
    code = rooms.create("lan", SCN, OUT)["code"]
    clock["now"] += timedelta(days=OPEN_DAYS, seconds=1)
    assert rooms.get(code, "minh")["open"] is False
    with pytest.raises(DuelConflict):
        rooms.play(code, "minh", picks=OUT)


def test_chu_phong_nhan_chuong_khi_co_nguoi_dau(db, rooms):
    code = rooms.create("lan", SCN, OUT)["code"]
    rooms.play(code, "minh", picks=OUT)
    items = NotificationStore(db).for_user("lan").list("contest")["items"]
    assert [(n["kind"], n["link"]) for n in items] == [("duel_result", f"/tro-choi/dau-truong-nen-mu?phong={code}")]
    assert "Minh_A" in items[0]["body"] and "hòa" in items[0]["body"]


def test_gan_giai_nhom_bang_tin_va_chuong(db, rooms, leagues):  # noqa: F811
    lg = _league(leagues)
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    with pytest.raises(LeagueNotFound):
        rooms.create("ha", SCN, OUT, league=lg.code)               # người ngoài không gắn được
    code = rooms.create("lan", SCN, HOLD, league=lg.code)["code"]
    assert rooms.get(code, "minh")["league"] == {"code": lg.code, "name": lg.name}
    notes = NotificationStore(db).for_user("minh").list("contest")["items"]
    duel = [n for n in notes if n["kind"] == "duel_challenge"]
    assert len(duel) == 1 and code in duel[0]["body"] and duel[0]["link"].endswith(code)

    rooms.play(code, "minh", picks=OUT)
    feed = LeagueFeed(leagues).feed(lg.code, "minh")["items"]
    duels = {x["text"]: x.get("link") for x in feed if x["kind"] == "duel"}
    assert duels[f"Lua_mua mở phòng thách đấu 1v1 {code}"] == f"/tro-choi/dau-truong-nen-mu?phong={code}"
    assert f"Lua_mua đã đấu lượt chủ phòng ở phòng {code}" in duels
    assert any(t.startswith("Minh_A ") and t.endswith(f"Lua_mua ở phòng {code}") for t in duels) and len(duels) == 3
    raw = json.dumps(feed, ensure_ascii=False)
    for secret in ('"lan"', '"minh"', "roiPct", "finalNav"):
        assert secret not in raw


def test_tao_phong_truoc_chu_phong_dau_sau(db, rooms, tmp_path):
    """Không cần đấu bot trước: server chọn biểu đồ, bạn bè đấu một mình (kết quả chờ), chủ phòng đấu sau với bóng ma là
    người đấu trước nhất, kết quả của người nhận được điền và báo."""
    room = rooms.create("lan", seen=[])
    code = room["code"]
    assert not room["played"] and room["ghost"] is None and room["entries"] == [] and room["owner"]["played"] is False
    assert len(room["scenario"]["bars"]) == TOTAL_BARS and "bots" not in room["scenario"]

    first = rooms.play(code, "minh", picks=OUT)
    assert first["ghost"] is None and first["result"]["outcome"] is None and first["entries"][0]["outcome"] is None
    assert [n["body"] for n in NotificationStore(db).for_user("lan").list("contest")["items"]] == [
        f"Minh_A đã đấu phòng {code}, tới lượt bạn đấu"]
    rooms.play(code, "ha", picks=HOLD)                                    # người thứ hai cũng chờ chủ phòng

    seen = rooms.get(code, "lan")
    assert seen["ghost"]["nickname"] == "Minh_A" and seen["ghost"]["roiPct"] is None   # chưa đấu: không lộ kết quả
    bars = room["scenario"]["bars"]
    mine = rooms.play(code, "lan", picks=HOLD)
    roi = play(bars, RULES, HOLD)["roiPct"]
    assert mine["result"]["outcome"] == "win" and mine["mine"]["role"] == "owner"       # Minh không vào sân
    assert {e["nickname"]: e["outcome"] for e in mine["entries"] if e["role"] == "guest"} == {
        "Minh_A": "lose", "Ha_spring": net_outcome(roi, roi, True)}
    body = NotificationStore(db).for_user("minh").list("contest")["items"][0]["body"]
    assert body.startswith(f"Lua_mua đã đấu phòng {code}: bạn ")
    with pytest.raises(DuelConflict):
        rooms.play(code, "lan", picks=OUT)


def test_phong_luat_cu_van_dau_va_cham_theo_luat_cu(db, rooms, tmp_path):
    """Phòng tạo trước 23/12/2026 (rules không có `version`, chủ phòng có nhật ký lệnh): vẫn đấu bằng Mua, Bán."""
    code = rooms.create("lan", SCN, OUT)["code"]
    bars, orders = _bars(tmp_path), [{"i": 25, "side": "BUY"}]
    own = score_orders(bars, RULES, orders)
    with db.connect(write=True) as c:
        c.execute("UPDATE game_duels SET rules = ? WHERE code = ?", (json.dumps(RULES.as_dict()), code))
        c.execute("UPDATE game_duel_entries SET orders = ?, fills = ?, roi_pct = ?, final_nav = ?",
                  (json.dumps(orders), json.dumps(own["fills"]), own["roiPct"], own["finalNavVnd"]))
    seen = rooms.get(code, "minh")
    assert seen["ghost"]["picks"] is None and [f["side"] for f in seen["ghost"]["fills"]] == ["BUY", "SETTLE"]
    with pytest.raises(DuelError):
        rooms.play(code, "minh", picks=OUT)
    r = rooms.play(code, "minh", [])
    assert r["result"]["outcome"] == outcome_of(0, own["roiPct"]) and r["system"] is None


# ---------------------------------------------------------------------- API


def test_api_thach_dau(tmp_path, db_url):
    c, mailer = make(tmp_path, db_url)
    assert c.post("/api/games/duels", json={"scenarioId": SCN, "picks": OUT}).status_code == 401
    new_user(c, mailer, "an@example.com")
    c.app.state.duel_bank.path = tmp_path / "duel.json"
    room = c.post("/api/games/duels", json={"scenarioId": SCN, "picks": HOLD}).json()
    code = room["code"]
    assert room["played"] and c.get(f"/api/games/duels/{code}").json()["owner"]["you"]
    assert c.post(f"/api/games/duels/{code}/play", json={"picks": OUT}).status_code == 409
    assert c.get("/api/games/duels/DUEL-ZZZZZ").status_code == 404
    bad = c.post("/api/games/duels", json={"scenarioId": SCN, "picks": "H" + "O" * 9})
    assert bad.status_code == 422
    assert c.post("/api/games/duels", json={"scenarioId": SCN, "picks": OUT, "league": "ABC"}).status_code == 400
    assert c.post("/api/games/duels", json={"picks": OUT}).status_code == 422
    fresh = c.post("/api/games/duels", json={"seen": []}).json()            # tạo trước, chưa đấu
    assert not fresh["played"] and fresh["ghost"] is None
    assert c.post(f"/api/games/duels/{fresh['code']}/play", json={"picks": OUT}).json()["mine"]["role"] == "owner"

    c.post("/api/auth/logout", json={})
    new_user(c, mailer, "binh@example.com")
    got = c.get(f"/api/games/duels/{code.lower()}").json()
    assert not got["played"] and got["ghost"]["roiPct"] is None
    r = c.post(f"/api/games/duels/{code}/play", json={"picks": HOLD})
    assert r.status_code == 200 and r.json()["result"]["outcome"] in ("win", "draw", "lose")
    assert c.post(f"/api/games/duels/{code}/play", json={"picks": OUT}).status_code == 409
