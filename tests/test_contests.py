"""Giải đấu đầu tư giả lập (#86 bước 3): lịch giải, biệt danh, tham gia, tài khoản giải, xếp hạng, người thắng."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

import pytest
from dataclasses import replace

from wyckoff.contests import (ContestConfig, avatar_error, ContestError, ContestStore, NotReady, Row, Standing, load_contest_config,
                              month_window, nickname_error, order_rows, pick_winners, sessions_between, top_pct)
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import AccountClosed, PaperStore

HOL = load_holidays()
CFG = load_contest_config()
D1, D2 = date(2026, 12, 1), date(2026, 12, 2)


def at(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


def bars(day: date, *rows):
    t0 = at(day, 9, 15)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


@pytest.fixture
def contests(db):
    return ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), CFG, HOL)


@pytest.fixture
def dec(contests):
    ct, created = contests.create_month(2026, 12, at(date(2026, 11, 20), 8))
    assert created
    return ct


def joined(contests, user: str, nick: str, now: datetime | None = None):
    contests.set_nickname(user, nick, now or at(date(2026, 11, 25), 9))
    return contests.join("2026-12", user, now or at(date(2026, 11, 25), 9))


# ---------------------------------------------------------------------- hàm thuần

def test_lich_giai_thang():
    assert month_window(2026, 12, HOL) == (D1, date(2026, 12, 31))
    assert sessions_between(D1, date(2026, 12, 7), HOL) == 5        # 1, 2, 3, 4, 7/12


def test_config_that_nap_duoc_va_khoa_sai_bao_loi(tmp_path):
    assert CFG.capital_vnd == 100_000_000 and CFG.prizes[0].plan == "year" and CFG.stable_prize.days == 30
    bad = tmp_path / "c.yaml"
    bad.write_text("von: 1\n", encoding="utf-8")
    with pytest.raises(ValueError, match="von"):
        load_contest_config(bad)


@pytest.mark.parametrize("name, ok", [("Lúa_mùa", True), ("song_vang_99", True), ("ab", False), ("có cách", False),
                                      ("admin_1", False), ("Wyckoff", False), ("SSI_pro", False), ("dm_ok", False),
                                      ("a" * 21, False)])
def test_bieu_danh_hop_le(name, ok):
    assert (nickname_error(name, CFG) is None) is ok


def test_sap_hang_bang_roi_thi_sut_giam_thap_hon_dung_tren():
    rows = [Row("b", "2026-11-26", 0, 5.0, 0, 3.0, 5), Row("a", "2026-11-25", 0, 5.0, 0, 3.0, 5),
            Row("c", "2026-11-27", 0, 5.0, 0, 1.0, 5), Row("d", "2026-11-20", 0, 7.0, 0, 9.0, 5)]
    assert [r.user_key for r in order_rows(rows)] == ["d", "c", "a", "b"]
    assert (top_pct(1, 412), top_pct(37, 412), top_pct(412, 412)) == (1, 9, 100)


def test_nguoi_thang_bo_qua_nguoi_chua_du_dieu_kien_va_giai_on_dinh():
    final = [Standing(u, i, roi, dd, act, 0, 12, 0) for i, (u, roi, dd, act) in enumerate([
        ("u1", 20.0, 9.0, 6), ("u2", 18.0, 8.0, 3), ("u3", 15.0, 7.0, 5), ("u4", 10.0, 6.0, 5),
        ("u5", 9.0, 1.0, 5), ("u6", 8.0, 0.5, 5), ("u7", -1.0, 0.0, 5)], start=1)]
    cfg = ContestConfig(prizes=CFG.prizes[:2])                       # hạng 1 và hạng 2 – 3
    awards = pick_winners(final, cfg, lambda s: "ít phiên" if s.active_sessions < 5 else None)
    assert [(a.user_key, a.prize, a.days) for a in awards] == [
        ("u1", "rank", 365), ("u3", "rank", 90), ("u4", "rank", 90), ("u6", "stable", 30)]   # u7 ROI âm


# ---------------------------------------------------------------------- lưu trữ

def test_tao_giai_lap_lai_khong_tao_moi(contests, dec):
    assert (dec.code, dec.name, dec.open_day, dec.capital) == ("2026-12", "Giải tháng 12/2026", date(2026, 11, 24),
                                                               100_000_000)
    again, created = contests.create_month(2026, 12, at(date(2026, 11, 21), 8))
    assert again.id == dec.id and not created
    assert dec.status(at(date(2026, 11, 30), 9)) == "upcoming" and dec.status(at(D2, 9)) == "running"
    assert dec.status(at(date(2027, 1, 4), 9)) == "review"


def test_bieu_danh_trung_va_doi_mot_lan_moi_giai(contests, dec):
    now = at(date(2026, 11, 25), 9)
    contests.set_nickname("lan", "Lúa_mùa", now)
    with pytest.raises(ContestError, match="đã có người"):
        contests.set_nickname("minh", "lúa_MÙA", now)
    contests.set_nickname("lan", "Lua_moi", now)                    # đổi lần một trong giải
    with pytest.raises(ContestError, match="một lần"):
        contests.set_nickname("lan", "Lua_ba", now)
    contests.hide_nickname("lan")
    assert contests.profile("lan")["display"].startswith("Nhà đầu tư #")


def test_khoa_doi_bieu_danh_sau_lan_doi_trong_giai(contests, dec):
    """Đặt lần đầu chưa khóa; đổi trong giải hiện hành thì khóa tới giải sau (trang Nhân vật tắt ô biệt danh)."""
    now = at(date(2026, 11, 25), 9)
    assert not contests.nickname_locked("lan", now)                  # chưa có biệt danh
    contests.set_nickname("lan", "Lua_mua", now)
    assert not contests.nickname_locked("lan", now)
    contests.set_nickname("lan", "Lua_moi", now)
    assert contests.nickname_locked("lan", now)
    assert not contests.nickname_locked("lan", at(date(2027, 1, 20), 9))   # giải sau (chưa tạo) thì không khóa


def test_tham_gia_can_bieu_danh_va_dung_thoi_gian(contests, dec):
    with pytest.raises(ContestError, match="biệt danh"):
        contests.join("2026-12", "lan", at(date(2026, 11, 25), 9))
    contests.set_nickname("lan", "Lua_mua", at(date(2026, 11, 20), 9))
    with pytest.raises(ContestError, match="không nhận"):
        contests.join("2026-12", "lan", at(date(2026, 11, 23), 9))  # trước ngày mở đăng ký
    with pytest.raises(ContestError, match="chơi thử"):
        contests.join("2026-12", "trial:abc", at(date(2026, 11, 25), 9))
    e = contests.join("2026-12", "lan", at(date(2026, 12, 7), 14))   # vào muộn trong phiên thứ 5
    assert contests.join("2026-12", "lan", at(date(2026, 12, 8), 9)) == e      # lặp lại trả như cũ
    contests.set_nickname("minh", "Minh_A", at(date(2026, 12, 8), 9))
    with pytest.raises(ContestError, match="không nhận"):
        contests.join("2026-12", "minh", at(date(2026, 12, 8), 9))  # quá phiên thứ 5


def test_tai_khoan_giai_rieng_khong_dat_lai_von(contests, dec):
    joined(contests, "lan", "Lua_mua")
    acc = contests.account_store("2026-12", "lan")
    assert acc.balance(at(D1, 8)).cash == 100_000_000
    assert acc.practice().balance(at(D1, 8)).cash == 100_000_000     # tập luyện vẫn riêng
    assert acc.account(at(D1, 8)).contest_id == dec.id
    with pytest.raises(AccountClosed):
        acc.reset(at(D1, 8))
    with pytest.raises(AccountClosed, match="phiên cuối"):
        acc.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(date(2026, 12, 31), 16))
    with pytest.raises(AccountClosed, match="Chưa tham gia"):
        contests.account_store("2026-12", "minh").balance(at(D1, 8))


def _two_players(contests):
    joined(contests, "lan", "Lua_mua")
    joined(contests, "minh", "Minh_A")
    lan = contests.account_store("2026-12", "lan")
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30))
    lan.settle_session(D1, "HPG", bars(D1, (27.2, 27.3, 26.9, 27.0, 50_000)), now=at(D1, 15, 30))
    return lan


def test_xep_hang_roi_sut_giam_va_tai_lap(contests, dec):
    _two_players(contests)
    cache = {"HPG": [(D1, 27.5)]}
    r1 = contests.rank("2026-12", D1, lambda s: cache[s], at(D1, 16, 45), synced_through=D1)
    assert [(s.user_key, s.rank, s.roi_pct) for s in r1.rows] == [("lan", 1, 0.4595), ("minh", 2, 0.0)]
    cache["HPG"] = [(D1, 27.5), (D2, 26.0)]
    r2 = contests.rank("2026-12", D2, lambda s: cache[s], at(D2, 16, 45), synced_through=D2)
    lan = next(s for s in r2.rows if s.user_key == "lan")
    assert (lan.rank, lan.roi_pct, lan.max_drawdown_pct, lan.active_sessions) == (2, -1.0405, 1.4931, 1)
    cache["HPG"] = [(D1, 13.75), (D2, 13.0)]                          # cache điều chỉnh về sau
    again = contests.rank("2026-12", D2, lambda s: cache[s], at(D2, 17, 0), synced_through=D2)
    assert not again.created and again.rows == r2.rows               # phiên đã xếp không tính lại
    board = contests.board("2026-12", "lan")
    assert board["me"]["rank"] == 2 and board["rows"][0]["nickname"] == "Minh_A"
    assert board["rows"][0]["top_pct"] is None                       # dưới 50 người thì không hiện phân vị
    assert not {"total_vnd", "user_key", "symbol"} & set(board["rows"][0]) and "total_vnd" not in board["me"]
    assert [h["rank"] for h in contests.history("2026-12", "lan")] == [1, 2]


def test_chua_xep_hang_khi_con_lenh_cho_hoac_cache_chua_dong_bo(contests, dec):
    joined(contests, "lan", "Lua_mua")
    lan = contests.account_store("2026-12", "lan")
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(D1, 8, 30))
    with pytest.raises(NotReady, match="Cache"):
        contests.rank("2026-12", D1, lambda s: [], at(D1, 15, 30), synced_through=date(2026, 11, 30))
    with pytest.raises(NotReady, match="lệnh chờ"):
        contests.rank("2026-12", D1, lambda s: [], at(D1, 15, 30), synced_through=D1)
    with pytest.raises(ContestError, match="không phải phiên"):
        contests.rank("2026-12", date(2026, 12, 5), lambda s: [], at(D1, 15, 30), synced_through=D1)


def test_ket_thuc_giai_ghi_nguoi_thang_va_tai_khoan_chi_xem(db, dec):
    from dataclasses import replace
    contests = ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), replace(CFG, min_active_sessions=1), HOL)
    lan = _two_players(contests)
    end = date(2026, 12, 31)
    with pytest.raises(ContestError, match="chưa tới"):
        contests.close("2026-12", at(D2, 16), lambda u: None)
    lan.place("HPG", "HOSE", "sell", "LO", 29.0, 1_000, ref_k=27.5, now=at(end, 8, 30))
    lan.settle_session(end, "HPG", bars(end, (27.0, 27.1, 26.9, 27.0, 50_000)), now=at(end, 15, 30))   # không khớp
    with pytest.raises(NotReady, match="phiên cuối"):
        contests.close("2026-12", at(end, 16), lambda u: None)
    cache = {"HPG": [(D1, 27.5), (end, 27.0)]}
    contests.rank("2026-12", end, lambda s: cache[s], at(end, 16, 45), synced_through=end)
    issue = lambda u: None if u == "lan" else "Chưa xác minh email"   # noqa: E731
    preview, _ = contests.close("2026-12", at(end, 17), issue, dry_run=True)
    assert contests.get("2026-12").closed_at is None and contests.prizes("2026-12") == []
    awards, expired = contests.close("2026-12", at(end, 17), issue)
    assert awards == preview and expired == 0
    assert [(a.user_key, a.prize, a.plan) for a in awards] == [("lan", "rank", "year")]   # minh: không đủ phiên
    assert contests.prizes("2026-12") == awards and contests.get("2026-12").closed_at is not None
    with pytest.raises(AccountClosed, match="kết thúc"):
        lan.place("HPG", "HOSE", "sell", "LO", 27.0, 100, ref_k=27.0, now=at(end, 9))
    assert lan.balance(at(end, 18)).positions["HPG"].quantity == 1_000          # vẫn xem được


def test_nhan_vat_hop_le():
    ok = {"skin": 0, "hair": 5, "cloth": 0, "style": "short", "outfit": "vest", "acc": "glasses"}
    assert avatar_error(ok) is None
    assert avatar_error({**ok, "extra": 1}) == "Nhân vật thiếu hoặc thừa lựa chọn."
    assert avatar_error({k: v for k, v in ok.items() if k != "acc"}) is not None
    assert avatar_error({**ok, "skin": True}) is not None and avatar_error({**ok, "cloth": 8}) is not None
    assert avatar_error({**ok, "outfit": "<script>"}) is not None



# ---------------------------------------------------------------------- trang /giai-dau: ghi danh, bảng rút gọn, quán quân

AV = {"skin": 1, "hair": 2, "cloth": 3, "style": "bun", "outfit": "vest", "acc": "hat"}


def test_tong_quan_giai_sap_mo_co_danh_sach_ghi_danh(contests, dec):
    joined(contests, "lan", "Lua_mua")
    joined(contests, "minh", "Minh_A")
    contests.set_avatar("minh", AV, at(date(2026, 11, 25), 10))
    item = contests.overview("minh", at(date(2026, 11, 26), 9))["contests"][0]
    assert item["status"] == "upcoming" and "board" not in item and "champion" not in item
    assert item["roster"] == [{"nickname": "Minh_A", "you": True, "avatar": {"skin": 1, "hair": 2, "cloth": 3}},
                              {"nickname": "Lua_mua", "you": False, "avatar": None}]
    contests.leave("2026-12", "lan", at(date(2026, 11, 26), 10))
    assert [r["nickname"] for r in contests.overview("minh", at(date(2026, 11, 26), 11))["contests"][0]["roster"]] == ["Minh_A"]


def test_tong_quan_giai_dang_dien_ra_co_bang_rut_gon(contests, dec):
    _two_players(contests)
    item = contests.overview("lan", at(D1, 12))["contests"][0]
    assert item["status"] == "running" and item["board"] == {"rows": [], "me": None, "as_of": None, "frozen": None}
    contests.rank("2026-12", D1, lambda s: [(D1, 27.5)], at(D1, 16, 45), synced_through=D1)
    board = contests.overview("lan", at(D1, 17))["contests"][0]["board"]
    assert board["as_of"] == "2026-12-01" and [r["nickname"] for r in board["rows"]] == ["Lua_mua", "Minh_A"]
    assert board["me"]["rank"] == 1 and not {"total_vnd", "user_key"} & set(board["rows"][0])


def test_nhac_thieu_phien_co_lenh_chi_khi_giai_sap_het(contests, dec):
    """Cảnh báo chỉ hiện khi giải Đang diễn ra còn không quá 5 phiên mà người tham gia chưa đủ 3 phiên có lệnh khớp."""
    assert contests.cfg.min_active_sessions == 3
    _two_players(contests)
    contests.rank("2026-12", D1, lambda s: [(D1, 27.5)], at(D1, 16, 45), synced_through=D1)
    ct = contests.require("2026-12")
    assert contests.session_warning(ct, "lan", at(D1, 17)) is None                         # còn nhiều phiên
    assert contests.sessions_left(ct, at(date(2026, 12, 24), 10)) == 6                    # 24, 25, 28 – 31/12
    assert contests.session_warning(ct, "lan", at(date(2026, 12, 24), 10)) is None
    assert contests.sessions_left(ct, at(date(2026, 12, 24), 15, 30)) == 5                # qua giờ đóng cửa
    w = contests.session_warning(ct, "lan", at(date(2026, 12, 25), 10))
    assert w == {"active_sessions": 1, "required": 3, "sessions_left": 5, "reachable": True}
    late = contests.session_warning(ct, "lan", at(date(2026, 12, 30), 16))
    assert late == {"active_sessions": 1, "required": 3, "sessions_left": 1, "reachable": False}
    assert contests.session_warning(ct, "khach", at(date(2026, 12, 25), 10)) is None      # không tham gia
    item = contests.overview("minh", at(date(2026, 12, 28), 10))["contests"][0]
    assert item["warning"]["active_sessions"] == 0 and item["warning"]["sessions_left"] == 4
    acc = contests.accounts("minh", at(date(2026, 12, 28), 10))[0]
    assert acc["warning"] == item["warning"]
    contests.cfg = replace(contests.cfg, min_active_sessions=1)                            # đã đủ: ẩn hẳn
    assert contests.session_warning(ct, "lan", at(date(2026, 12, 28), 10)) is None


def test_tong_quan_giai_da_qua_quan_quan_sau_khi_cong_bo(db, dec):
    from dataclasses import replace
    contests = ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), replace(CFG, min_active_sessions=1), HOL)
    _two_players(contests)
    end = date(2026, 12, 31)
    contests.rank("2026-12", end, lambda s: [(D1, 27.5), (end, 27.0)], at(end, 16, 45), synced_through=end)
    contests.close("2026-12", at(end, 17), lambda u: None if u == "lan" else "Chưa xác minh email")
    item = contests.overview("lan", at(end, 18))["contests"][0]
    assert item["status"] == "review" and item["champion"] is None          # đang đóng băng tới lễ trao giải
    contests.reveal("2026-12", at(end, 19))
    champ = contests.overview("lan", at(end, 20))["contests"][0]["champion"]
    # minh có ROI cao nhất nhưng không nhận giải: quán quân là người nhận giải Hạng 1
    assert champ["nickname"] == "Lua_mua" and champ["top_nickname"] == "Minh_A"
    assert champ["top_roi_pct"] == 0.0 and champ["roi_pct"] < 0


def test_giai_thuong_theo_dong_du_kien_roi_that(db, dec):
    from dataclasses import replace
    contests = ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), replace(CFG, min_active_sessions=1), HOL)
    _two_players(contests)
    contests.set_avatar("lan", AV, at(D1, 18))
    contests.rank("2026-12", D1, lambda s: [(D1, 27.5)], at(D1, 16, 45), synced_through=D1)
    rows = {r["nickname"]: r for r in contests.board("2026-12", "lan")["rows"]}
    # minh chưa có lệnh khớp nên giải Hạng 1 đôn cho lan, minh không có giải; dự kiến khi giải chưa kết thúc
    assert rows["Lua_mua"]["prize"] == {"kind": "rank", "label": "Hạng 1", "plan": "year", "days": 365, "medal": "cup",
                                        "projected": True}
    assert rows["Minh_A"]["prize"] is None and rows["Lua_mua"]["avatar"] == {"skin": 1, "hair": 2, "cloth": 3}
    end = date(2026, 12, 31)
    contests.rank("2026-12", end, lambda s: [(D1, 27.5), (end, 27.0)], at(end, 16, 45), synced_through=end)
    contests.close("2026-12", at(end, 17), lambda u: None if u == "lan" else "Chưa xác minh email")
    contests.reveal("2026-12", at(end, 19))
    rows = {r["nickname"]: r for r in contests.board("2026-12", "lan")["rows"]}
    assert rows["Lua_mua"]["prize"]["projected"] is False and rows["Lua_mua"]["prize"]["medal"] == "cup"
    assert rows["Minh_A"]["prize"] is None
    contests.disqualify("2026-12", "lan", "Nhiều tài khoản")             # bảng công khai: người bị loại không có giải
    assert all(r["prize"] is None for r in contests.board("2026-12", "lan")["rows"])


def test_giai_hang_chi_cho_5_nguoi_du_dieu_kien_va_don_hang():
    """Cơ cấu 27/11/2026: Hạng 1, 2 – 3, 4 – 5 và Giải Ổn định; người chưa đủ phiên vẫn có hạng nhưng giải đôn xuống."""
    final = [Standing(f"u{i}", i, 20.0 - i, 10.0 - i, 2 if i == 2 else 5, 0, 8, 0) for i in range(1, 9)]
    awards = pick_winners(final, CFG, lambda s: "ít phiên" if s.active_sessions < CFG.min_active_sessions else None)
    ranked = [(a.user_key, a.plan, a.days) for a in awards if a.prize == "rank"]
    assert ranked == [("u1", "year", 365), ("u3", "month", 90), ("u4", "month", 90), ("u5", "month", 30),
                      ("u6", "month", 30)]                                   # u2 chưa đủ phiên, u7 ngoài Top 5
    assert [(a.user_key, a.prize) for a in awards if a.prize == "stable"] == [("u8", "stable")]   # sụt giảm thấp nhất
