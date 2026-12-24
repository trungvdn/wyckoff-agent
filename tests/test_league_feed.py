"""Giải nhóm (#102 bước 4): bảng tin sinh từ sự kiện (vào giải, khớp lệnh, lên hạng, huy hiệu) không lộ mã, giá, tài
khoản; cảm xúc, câu chọn sẵn; thông báo vào giải, đổi luật, xếp hạng, mời ra, hủy, kết thúc."""
from __future__ import annotations

import json
from datetime import time

import pytest

from tests.test_leagues import (D1, D2, D3, D4, D5, NOW, _league, _rank, at, contests, leagues,  # noqa: F401
                                minute_bars)
from wyckoff.contests import ContestError
from wyckoff.league_feed import FeedItemNotFound, LeagueFeed
from wyckoff.league_notices import ended, ranked
from wyckoff.leagues import LeagueNotFound
from wyckoff.notifications import NotificationStore


def _notes(db, user):
    return [(n["kind"], n["body"], n["link"]) for n in NotificationStore(db).for_user(user).list("contest")["items"]]


@pytest.fixture
def played(contests, leagues):
    """Lan tạo giải, Minh vào; Lan mua HPG phiên 1 (hạng 1), phiên 2 HPG giảm nên Minh lên hạng 1."""
    lg = _league(leagues)
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    lan = contests.account_store(lg.code, "lan")
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30))
    lan.settle_session(D1, "HPG", minute_bars(D1, time(9, 15), (27.2, 27.3, 26.9, 27.0, 50_000)), now=at(D1, 15, 30))
    _rank(leagues, lg.code, D1)
    _rank(leagues, lg.code, D2)
    return lg


def test_bang_tin_sinh_tu_su_kien_khong_lo_ma_va_tai_khoan(contests, leagues, played):
    feed = LeagueFeed(leagues).feed(played.code, "minh")
    texts = [(x["kind"], x["text"]) for x in feed["items"]]
    assert texts == [("rank", "Minh_A lên hạng 1"), ("badge", "Lua_mua đạt huy hiệu Kiên nhẫn"),
                     ("fill", "Lua_mua khớp 1 lệnh mua"), ("join", "Minh_A vừa vào giải"), ("join", "Lua_mua vừa vào giải")]
    raw = json.dumps(feed, ensure_ascii=False)
    for secret in ("HPG", "27.0", "27,0", '"lan"', '"minh"', "1.000", "user_key"):
        assert secret not in raw                                  # không mã, giá, khối lượng, tài khoản đăng nhập
    assert [x["you"] for x in feed["items"]] == [True, False, False, True, False]
    assert feed["items"][0]["day"] == D2.isoformat() and len(feed["phrases"]) == 6
    with pytest.raises(LeagueNotFound):
        LeagueFeed(leagues).feed(played.code, "ha")                # người ngoài


def test_cam_xuc_va_cau_chon_san(contests, leagues, played):
    feed = LeagueFeed(leagues)
    key = next(x["key"] for x in feed.feed(played.code, "minh")["items"] if x["kind"] == "fill")
    item = feed.react(played.code, "minh", key, "clap", at(D2, 17))
    assert item["reactions"]["clap"] == {"count": 1, "mine": True}
    item = feed.react(played.code, "lan", key, "clap", at(D2, 17))
    assert item["reactions"]["clap"] == {"count": 2, "mine": True}
    assert feed.react(played.code, "minh", key, "clap", at(D2, 18))["reactions"]["clap"] == {"count": 1, "mine": False}
    feed.react(played.code, "minh", key, "p1", at(D2, 18))
    item = feed.react(played.code, "minh", key, "p3", at(D2, 18))            # chọn câu khác: thay câu cũ
    assert item["replies"] == [{"nickname": "Minh_A", "text": "Phiên mai gỡ", "kind": "p3", "you": True}]
    assert feed.react(played.code, "minh", key, "p3", at(D2, 18))["replies"] == []   # bấm lại: bỏ
    with pytest.raises(ContestError):
        feed.react(played.code, "minh", key, "angry", at(D2, 18))
    with pytest.raises(FeedItemNotFound):
        feed.react(played.code, "minh", "fill:999:2026-11-26:buy", "clap", at(D2, 18))
    leagues.leave(played.code, "minh", at(D2, 19))                             # người đã rời: tin và cảm xúc ẩn
    items = feed.feed(played.code, "lan")["items"]
    assert all("Minh_A" not in x["text"] for x in items)
    assert next(x for x in items if x["key"] == key)["reactions"]["clap"]["count"] == 1


def test_bo_cau_nha_nong_chi_cho_nguoi_dang_trang_bi(contests, leagues, played):
    feed = LeagueFeed(leagues)
    key = feed.feed(played.code, "minh")["items"][0]["key"]
    with pytest.raises(ContestError, match="Nhà Nông"):
        feed.react(played.code, "minh", key, "p7", at(D2, 18))
    leagues.worn = lambda slot, users: {"minh": "phrases"} if slot == "phrases" and "minh" in users else {}
    assert [p["text"] for p in feed.feed(played.code, "minh")["phrases"]][6:] == [
        "Được mùa!", "Chắc tay cày", "Nước tới chân rồi", "Gieo gì gặt nấy", "Mưa thuận gió hòa", "Lúa trổ bông rồi"]
    assert len(feed.feed(played.code, "lan")["phrases"]) == 6
    feed.react(played.code, "minh", key, "p7", at(D2, 18))
    assert feed.feed(played.code, "lan")["items"][0]["replies"][0]["text"] == "Được mùa!"      # ai trong giải cũng đọc được
    leagues.worn = lambda slot, users: {}
    assert feed.react(played.code, "minh", key, "p7", at(D2, 19))["replies"] == []             # tháo bộ câu rồi vẫn gỡ được


def test_khung_danh_hieu_tren_bang_giai(contests, leagues, played):
    leagues.worn = lambda slot, users: {"lan": {"title": "title_spring", "frame": "lotus_frame"}[slot]}
    want = {"Lua_mua": ("title_spring", "lotus_frame"), "Minh_A": (None, None)}
    for rows in (leagues.board(played.code, "minh")["rows"], leagues.race(played.code, "minh")["runners"]):
        assert {r["nickname"]: (r["honor"], r["frame"]) for r in rows} == want


def test_thong_bao_vao_giai_doi_luat_moi_ra_huy(db, contests, leagues):
    lg = _league(leagues)
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    leagues.join(lg.invite_code, "ha", NOW, rules_version=1)
    assert [k for k, _, _ in _notes(db, "lan")] == ["league_joined", "league_joined"]
    assert _notes(db, "lan")[0][1] == "Ha_spring vừa vào Hội Săn Spring K12"
    assert _notes(db, "lan")[0][2] == f"/giai-dau/nhom/{lg.code}"
    leagues.update(lg.code, "lan", NOW, fmt="roi")
    assert [k for k, _, _ in _notes(db, "minh")] == ["league_rules"] and _notes(db, "lan")[0][0] == "league_joined"
    leagues.kick(lg.code, "lan", "Ha_spring", NOW)
    assert _notes(db, "ha")[0][0] == "league_kicked"
    leagues.cancel(lg.code, "lan", NOW)
    assert _notes(db, "minh")[0][0] == "league_canceled" and _notes(db, "ha")[0][0] == "league_kicked"


def test_thong_bao_xep_hang_va_ket_thuc(db, contests, leagues, played):
    notes = NotificationStore(db)
    assert ranked(leagues, notes, played.code, D2, at(D2, 16, 50)) == 2
    assert ranked(leagues, notes, played.code, D2, at(D2, 16, 55)) == 2            # chạy lại không ghi trùng
    mine = [n for n in _notes(db, "minh") if n[0] == "league_ranked"]
    assert [b for _, b, _ in mine] == ["Hội Săn Spring K12, phiên 27/11/2026: hạng 1/2, 65,00 điểm, ROI 0,00%"]
    for d in (D3, D4, D5):
        _rank(leagues, played.code, d)
    leagues.close(played.code, at(D5, 17))
    assert ended(leagues, notes, played.code, at(D5, 17)) == 2
    assert _notes(db, "lan")[0][0] == "league_ended" and "đã kết thúc: hạng" in _notes(db, "lan")[0][1]
