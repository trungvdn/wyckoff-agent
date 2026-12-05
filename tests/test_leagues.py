"""Giải nhóm (#102 bước 1): tạo giải, mã mời, vào giải, quyền chủ giải, giới hạn tỷ trọng một mã ở OMS."""
from __future__ import annotations

from dataclasses import replace
from datetime import date, datetime, time

import pytest

from wyckoff.contests import ContestError, ContestStore, load_contest_config
from wyckoff.leagues import (KICKED, LeagueNotFound, LeagueStore, NotOwner, display_code, normalize_code, text_error)
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import AccountClosed, OrderRejected, PaperStore

HOL = load_holidays()
CFG = load_contest_config()
NOW = datetime(2026, 11, 25, 9, 0, tzinfo=TZ)            # thứ Tư; phiên đầu sớm nhất là 26/11
D1 = date(2026, 11, 26)


def at(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


@pytest.fixture
def contests(db):
    return ContestStore(db, PaperStore(db, "job", PaperConfig(), HOL), CFG, HOL)


@pytest.fixture
def leagues(contests):
    for user, nick in (("lan", "Lua_mua"), ("minh", "Minh_A"), ("ha", "Ha_spring"), ("nam", "Nam_ng")):
        contests.set_nickname(user, nick, NOW)
    return LeagueStore(contests)


def _league(leagues, **kw):
    return leagues.create("lan", NOW, name=kw.pop("name", "Hội Săn Spring K12"), duration=kw.pop("duration", "week"), **kw)


def _invite(leagues, lg):
    return display_code(lg.invite_code)


# ---------------------------------------------------------------------- hàm thuần

@pytest.mark.parametrize("text, code", [("MML-7KQ2XD", "7KQ2XD"), ("mml 7kq2xd", "7KQ2XD"), ("7kq2xd", "7KQ2XD"),
                                        ("MML-7KQ2X0", None), ("MML-7KQ2X", None), ("", None), ("MML-7KQ2XDE", None)])
def test_chuan_hoa_ma_moi(text, code):
    assert normalize_code(text) == code


def test_ten_giai_chan_tu_tho_tuc():
    assert text_error("Team Văn Phòng Q7", CFG) is None
    assert text_error("Hội DM chứng khoán", CFG) is not None


# ---------------------------------------------------------------------- tạo, đọc

def test_tao_giai_chu_giai_vao_ngay_va_tach_khoi_giai_thang(contests, leagues):
    lg = _league(leagues, capital=500_000_000)
    assert (lg.kind, lg.owner_key, lg.start_day, lg.end_day) == ("league", "lan", D1, date(2026, 12, 2))  # 5 phiên
    assert lg.settings["return_span_pct"] == CFG.league_return_span_pct and lg.settings["version"] == 1
    assert contests.contests() == [] and contests.get(lg.code) is None   # route, job giải tháng không thấy
    acc = contests.account_store(lg.code, "lan")
    assert acc.balance(at(D1, 8)).cash == 500_000_000 and acc.max_weight_pct == 30
    mine = leagues.mine("lan", NOW)
    assert mine[0]["status"] == "upcoming" and mine[0]["invite_code"] == _invite(leagues, lg)
    assert mine[0]["owner"] == "Lua_mua" and mine[0]["members"] == 1
    with pytest.raises(LeagueNotFound):
        leagues.get(lg.code, "minh")                                  # không phải thành viên: như không có giải


@pytest.mark.parametrize("kw, msg", [({"name": "ab"}, "Tên giải"), ({"capital": 200_000_000}, "Vốn"),
                                     ({"duration": "day"}, "Thời lượng"), ({"max_weight_pct": 40}, "Tỷ trọng"),
                                     ({"max_members": 1}, "Số thành viên"), ({"start": date(2026, 11, 25)}, "Ngày bắt đầu"),
                                     ({"start": date(2026, 11, 28)}, "Ngày bắt đầu"),   # thứ Bảy
                                     ({"start": date(2026, 12, 14)}, "Ngày bắt đầu")])  # quá 14 ngày
def test_tao_giai_sai_luat(leagues, kw, msg):
    with pytest.raises(ContestError, match=msg):
        _league(leagues, **kw)


def test_tao_giai_can_biet_danh_va_gioi_han_so_giai(contests, leagues):
    with pytest.raises(ContestError, match="biệt danh"):
        leagues.create("khach", NOW, name="Nhóm khách")
    with pytest.raises(ContestError, match="chơi thử"):
        leagues.create("trial:abc", NOW, name="Nhóm thử")
    _league(leagues)
    _league(leagues, name="Nhóm thứ hai")
    with pytest.raises(ContestError, match="2 giải tự tạo"):
        _league(leagues, name="Nhóm thứ ba")


# ---------------------------------------------------------------------- vào giải

def test_vao_giai_bang_ma_moi_va_dong_y_luat(contests, leagues):
    lg = _league(leagues)
    code = lg.invite_code.lower()
    p = leagues.preview(code, "minh", NOW)
    assert p["can_join"] and not p["joined"] and "invite_code" not in p
    with pytest.raises(ContestError, match="Luật giải vừa đổi"):
        leagues.join(code, "minh", NOW, rules_version=0)
    leagues.join(code, "minh", NOW, rules_version=1)
    assert leagues.join(code, "minh", NOW, rules_version=1).id == lg.id          # vào lại không lỗi
    assert [m["nickname"] for m in leagues.members(lg.code, "minh")] == ["Lua_mua", "Minh_A"]
    assert "invite_code" not in leagues.mine("minh", NOW)[0]                    # chỉ chủ giải thấy mã mời
    with pytest.raises(LeagueNotFound):
        leagues.preview("MML-AAAAAA", "minh", NOW)
    with pytest.raises(ContestError, match="biệt danh"):
        leagues.join(code, "khach", NOW, rules_version=1)


def test_du_thanh_vien_va_vao_muon(contests, leagues):
    lg = _league(leagues, max_members=2, duration="month")                     # 20 phiên, vào muộn tới phiên 5
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    with pytest.raises(ContestError, match="đủ 2 thành viên"):
        leagues.join(lg.invite_code, "ha", NOW, rules_version=1)
    lg2 = _league(leagues, name="Nhóm đông", duration="month")
    leagues.join(lg2.invite_code, "ha", at(date(2026, 12, 2), 10), rules_version=1)   # phiên thứ 5
    with pytest.raises(ContestError, match="vào muộn"):
        leagues.join(lg2.invite_code, "nam", at(date(2026, 12, 3), 10), rules_version=1)


def test_gioi_han_so_giai_dang_tham_gia(contests, leagues):
    cfg = replace(CFG, league_max_joined=1)
    small = LeagueStore(ContestStore(contests.db, contests.papers, cfg, HOL))
    lg = small.create("lan", NOW, name="Nhóm một")
    with pytest.raises(ContestError, match="tham gia 1 giải"):
        small.create("lan", NOW, name="Nhóm hai")
    other = small.create("minh", NOW, name="Nhóm của Minh")
    with pytest.raises(ContestError, match="tham gia 1 giải"):
        small.join(other.invite_code, "lan", NOW, rules_version=1)
    assert lg.code != other.code


def test_moi_ra_va_roi_giai(contests, leagues):
    lg = _league(leagues)
    for u in ("minh", "ha"):
        leagues.join(lg.invite_code, u, NOW, rules_version=1)
    with pytest.raises(NotOwner):
        leagues.kick(lg.code, "minh", "Ha_spring", NOW)
    assert leagues.kick(lg.code, "lan", "ha_SPRING", NOW)
    with pytest.raises(ContestError, match="mời bạn ra"):
        leagues.join(lg.invite_code, "ha", NOW, rules_version=1)
    with pytest.raises(LeagueNotFound):
        leagues.get(lg.code, "ha")
    with pytest.raises(ContestError, match="Chủ giải không rời"):
        leagues.leave(lg.code, "lan", NOW)
    assert leagues.leave(lg.code, "minh", NOW)
    assert leagues.join(lg.invite_code, "minh", NOW, rules_version=1)          # rời thì vào lại được
    assert contests.account_store(lg.code, "ha").balance(at(D1, 8)).cash == 100_000_000   # giữ tài khoản
    assert leagues._entry(lg, "ha")["reason"] == KICKED


# ---------------------------------------------------------------------- chủ giải

def test_sua_luat_truoc_phien_dau(contests, leagues):
    lg = _league(leagues)
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    lg2 = leagues.update(lg.code, "lan", NOW, name="Hội Săn Spring", capital=1_000_000_000, duration="month")
    assert lg2.settings["version"] == 2 and lg2.end_day == date(2026, 12, 23)
    assert contests.account_store(lg.code, "minh").balance(at(D1, 8)).cash == 1_000_000_000
    agreed = {m["nickname"]: m["agreed"] for m in leagues.members(lg.code, "lan")}
    assert agreed == {"Lua_mua": True, "Minh_A": False}
    leagues.accept_rules(lg.code, "minh", 2)
    assert all(m["agreed"] for m in leagues.members(lg.code, "lan"))
    assert leagues.update(lg.code, "lan", NOW, description="Lớp K12").settings["version"] == 2   # chỉ đổi chữ
    with pytest.raises(NotOwner):
        leagues.update(lg.code, "minh", NOW, name="Của Minh")
    with pytest.raises(ContestError, match="đã khóa"):
        leagues.update(lg.code, "lan", at(D1, 9), name="Muộn rồi")
    old = lg.invite_code
    new = leagues.regenerate_code(lg.code, "lan")
    assert normalize_code(new) != old
    with pytest.raises(LeagueNotFound):
        leagues.preview(old, "ha", NOW)


def test_huy_va_ket_thuc_som(contests, leagues):
    lg = _league(leagues)
    leagues.cancel(lg.code, "lan", NOW)
    assert leagues.mine("lan", NOW)[0]["status"] == "canceled"
    with pytest.raises(AccountClosed):
        contests.account_store(lg.code, "lan").place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0,
                                                     now=at(D1, 8, 30))
    lg2 = _league(leagues, name="Nhóm tháng", duration="month")
    with pytest.raises(ContestError, match="đang diễn ra"):
        leagues.end_early(lg2.code, "lan", NOW)
    assert leagues.end_early(lg2.code, "lan", at(date(2026, 12, 1), 10)) == date(2026, 11, 30)
    assert leagues.end_early(lg2.code, "lan", at(date(2026, 11, 30), 16)) == date(2026, 11, 30)


# ---------------------------------------------------------------------- tỷ trọng một mã

def test_gioi_han_ty_trong_mot_ma(contests, leagues):
    lg = _league(leagues)                                                       # 30% của 100.000.000
    acc = contests.account_store(lg.code, "lan")
    t = at(D1, 8, 30)
    ok = acc.check("HPG", "HOSE", "buy", "LO", 27.0, 1_100, ref_k=27.0, now=t)   # 29.700.000 đ
    assert ok.ok and ok.checks[-1]["name"] == "weight"
    o = acc.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=t)
    with pytest.raises(OrderRejected) as err:                                   # chờ 1.000 + 200 = 32.400.000 đ
        acc.place("HPG", "HOSE", "buy", "LO", 27.0, 200, ref_k=27.0, now=t)
    assert "giải giới hạn 30%" in err.value.check.checks[-1]["detail"]
    assert acc.check("FPT", "HOSE", "buy", "LO", 100.0, 300, ref_k=100.0, now=t).ok   # mã khác tính riêng
    assert acc.check_modify(o.id, 27.0, 1_100, t).ok                            # sửa lệnh: thay lệnh cũ
    assert not acc.check_modify(o.id, 27.0, 1_200, t).ok
    assert acc.check("HPG", "HOSE", "sell", "LO", 27.0, 100, ref_k=27.0, now=t).checks[-1]["name"] != "weight"
    free = _league(leagues, name="Nhóm không giới hạn", max_weight_pct=None)
    assert contests.account_store(free.code, "lan").check("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.0,
                                                          now=t).ok
    assert "weight" not in {c["name"] for c in contests.papers.for_user("lan").check(
        "HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.0, now=t).checks}     # tập luyện không giới hạn
