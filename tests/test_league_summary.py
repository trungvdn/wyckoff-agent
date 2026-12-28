"""Giải nhóm (#102 bước 5): tổng kết sau khi giải đóng (bảng chung cuộc, thương vụ tốt nhất, bài học của nhóm, danh mục
người tự bật), thẻ chia sẻ giải nhóm, mời lại nhóm cũ vào giải mới."""
from __future__ import annotations

import json
from datetime import time

import pytest

from tests.test_leagues import (D1, D2, D3, D4, D5, NOW, _league, _rank, at, closes, contests, leagues,  # noqa: F401
                                minute_bars)
from wyckoff.contests import ContestError
from wyckoff.league_summary import LeagueSummary, NotEnded
from wyckoff.leagues import LeagueNotFound, display_code
from wyckoff.notifications import NotificationStore
from wyckoff.share_cards import ShareStore


def _trade(contests, code, user, sell_px, *, tag=None):
    """Mua 1.000 HPG giá 27,0 phiên D1, bán hết phiên D3 (cổ phiếu về 13:00 T+2) ở `sell_px`."""
    acc = contests.account_store(code, user)
    acc.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30), tag=tag)
    acc.settle_session(D1, "HPG", minute_bars(D1, time(9, 15), (27.0, 27.1, 26.9, 27.0, 50_000)), now=at(D1, 15, 30))
    if sell_px is not None:
        acc.place("HPG", "HOSE", "sell", "LO", sell_px, 1_000, ref_k=26.0, now=at(D3, 13, 30))
        acc.settle_session(D3, "HPG", minute_bars(D3, time(13, 31), (sell_px, sell_px, sell_px, sell_px, 50_000)),
                           now=at(D3, 15, 30))


@pytest.fixture
def ended(contests, leagues):
    """Lan (chủ giải) mua rồi bán lỗ; Minh mua có lý do rồi bán lãi; Hà mua rồi giữ tới hết giải. Giải 5 phiên đã đóng."""
    lg = _league(leagues)
    for u in ("minh", "ha"):
        leagues.join(lg.invite_code, u, NOW, rules_version=1)
    _trade(contests, lg.code, "lan", 26.5)
    _trade(contests, lg.code, "minh", 27.6, tag="wyckoff_support")
    _trade(contests, lg.code, "ha", None)
    for d in (D1, D2, D3, D4, D5):
        _rank(leagues, lg.code, d)
    leagues.close(lg.code, at(D5, 17))
    return lg


def test_tong_ket_chi_co_sau_khi_giai_dong(contests, leagues):
    lg = _league(leagues)
    with pytest.raises(NotEnded):
        LeagueSummary(leagues, closes).summary(lg.code, "lan")
    with pytest.raises(LeagueNotFound):
        LeagueSummary(leagues, closes).summary(lg.code, "nam")                    # người ngoài


def test_tong_ket_thuong_vu_bai_hoc_va_danh_muc(contests, leagues, ended):
    s = LeagueSummary(leagues, closes)
    out = s.summary(ended.code, "minh")
    assert out["day"] == D5.isoformat() and out["sessions"] == 5 and len(out["rows"]) == 3
    assert [r["nickname"] for r in out["rows"]][0] == "Minh_A" and out["rows"][0]["you"]
    best = out["best_trade"]
    assert (best["nickname"], best["you"], best["reason"], best["sessions_held"]) == ("Minh_A", True, "Mua theo hỗ trợ Wyckoff", 3)
    assert best["pct"] > 0 and best["symbol"] == "HPG"                        # của chính mình thì thấy mã
    assert s.summary(ended.code, "lan")["best_trade"]["symbol"] is None        # người khác chưa bật danh mục
    lessons = {x["key"]: x for x in out["lessons"]}
    assert lessons["reasons"] == {"key": "reasons", "enough": False,
                                  "text": "Nhóm mới bán 2 lệnh, chưa đủ để kết luận về lý do vào lệnh."}
    assert lessons["concentration"]["text"] == "0/3 người từng có một mã chiếm hơn 50% vốn ban đầu (tính theo giá vốn)."
    assert "dưới 10%" in lessons["drawdown"]["text"]
    assert out["portfolios"] == [] and out["show_portfolio"] is False

    s.set_show_portfolio(ended.code, "ha", True, at(D5, 18))
    out = s.summary(ended.code, "lan")
    assert [(p["nickname"], [i["symbol"] for i in p["items"]]) for p in out["portfolios"]] == [("Ha_spring", ["HPG"])]
    item = out["portfolios"][0]["items"][0]
    assert item["weight_pct"] == pytest.approx(26.6 * 1_000_000 / out_total(leagues, ended, "ha") * 100, abs=0.01)
    raw = json.dumps(out, ensure_ascii=False)
    for secret in ('"lan"', '"minh"', '"ha"', "1.000", "quantity", "total_vnd", "cost"):
        assert secret not in raw                                               # không tài khoản, khối lượng, giá vốn
    s.set_show_portfolio(ended.code, "ha", False, at(D5, 19))
    assert s.summary(ended.code, "lan")["portfolios"] == []


def test_tong_ket_khong_tinh_lenh_khop_sau_phien_cuoi(contests, leagues):
    """Minh bán lãi ở D3 rồi chủ giải kết thúc sớm ở D2: lệnh bán đó không vào thương vụ tốt nhất hay bài học."""
    lg = _league(leagues)
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    _trade(contests, lg.code, "minh", 27.6)
    assert leagues.end_early(lg.code, "lan", at(D3, 14)) == D2
    for d in (D1, D2):
        _rank(leagues, lg.code, d)
    leagues.close(lg.code, at(D3, 17))
    out = LeagueSummary(leagues, closes).summary(lg.code, "minh")
    assert out["day"] == D2.isoformat() and out["best_trade"] is None
    assert out["lessons"][0]["text"].startswith("Nhóm mới bán 0 lệnh")


def out_total(leagues, lg, user):
    return next(r["total_vnd"] for r in leagues.standings(lg.code, D5) if r["user_key"] == user)


def test_the_chia_se_giai_nhom(db, contests, leagues, ended):
    shares = ShareStore(db, contests)
    card = shares.create_league(leagues, ended.code, "minh", at(D5, 18))
    assert (card.kind, card.rank, card.entrants, card.top_pct, card.sessions) == ("league", 1, 3, None, 5)
    assert shares.create_league(leagues, ended.code, "minh", at(D5, 19)).token == card.token   # cùng phiên: thẻ cũ
    pub = shares.public(card.token)
    assert pub["kind"] == "league" and pub["contest"] == ended.name and pub["medal"] is None
    assert [c.token for c in shares.mine_league(leagues, ended.code, "minh")] == [card.token]
    assert shares.mine(ended.code, "minh") == []                                # không lẫn vào giải tháng
    with pytest.raises(LeagueNotFound):
        shares.create_league(leagues, ended.code, "nam", at(D5, 18))


def test_moi_lai_nhom_cu(db, contests, leagues, ended):
    running = _league(leagues, name="Đang chạy")
    with pytest.raises(ContestError, match="đã kết thúc"):
        leagues.create("lan", NOW, name="Lần hai", rematch=running.code)
    new = leagues.create("lan", at(D5, 18), name="Hội Săn Spring mùa 2", duration="week", rematch=ended.code)
    notes = NotificationStore(db).for_user("minh").list("contest")["items"]
    assert notes[0]["kind"] == "league_rematch"
    assert notes[0]["link"] == f"/giai-dau/vao/{display_code(new.invite_code)}"
    assert "Lua_mua mở Hội Săn Spring mùa 2 cho nhóm Hội Săn Spring K12" in notes[0]["body"]
    assert all(n["kind"] != "league_rematch" for n in NotificationStore(db).for_user("lan").list("contest")["items"])
