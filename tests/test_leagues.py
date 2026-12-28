"""Giải nhóm (#102): tạo giải, mã mời, vào giải, quyền chủ giải, giới hạn tỷ trọng một mã ở OMS (bước 1); xếp hạng,
Paper2Pro Score, huy hiệu, đóng giải (bước 2)."""
from __future__ import annotations

from dataclasses import replace
from datetime import date, datetime, time, timedelta

import pytest

from wyckoff.contests import ContestError, ContestStore, NotReady, load_contest_config
from wyckoff.leagues import (KICKED, LeagueNotFound, LeagueSettings, LeagueStore, NotOwner, badges_of, discipline,
                             display_code, index_roi, normalize_code, score_parts, text_error)
from wyckoff.paper.calendar import TZ, load_holidays
from wyckoff.paper.matching import Fill, MinuteBar
from wyckoff.paper.settings import PaperConfig
from wyckoff.paper.store import AccountClosed, OrderRejected, PaperStore
from wyckoff.portfolio import Rule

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
    assert mine[0]["owner"] == "Lua_mua" and mine[0]["members"] == 1 and mine[0]["my_rank"] is None   # chưa xếp phiên nào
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


def test_ket_thuc_som_thi_lenh_cho_cua_phien_sau_het_han(contests, leagues):
    """Kết thúc giữa phiên 01/12: lệnh chờ hôm đó hết hạn ngay, không khớp thêm, tiền mở phong tỏa. Lệnh của phiên cuối
    và lệnh ở tài khoản tập luyện, giải khác giữ nguyên."""
    lg, other = _league(leagues, duration="month"), _league(leagues, name="Nhóm khác", duration="month")
    last, today = date(2026, 11, 30), date(2026, 12, 1)
    st = contests.account_store(lg.code, "lan")
    keep = st.place("FPT", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(last, 10))
    drop = st.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(today, 9, 30))
    contests.papers.apply_live(drop.id, [Fill(at(today, 9, 31), 27.0, 200)], at(today, 9, 31))
    o2 = contests.account_store(other.code, "lan").place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(today, 9, 30))
    solo = contests.papers.for_user("lan").place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(today, 9, 30))

    assert leagues.end_early(lg.code, "lan", at(today, 10)) == last
    after = {o.id: o for o in st.orders()}
    assert (after[drop.id].status, after[drop.id].reason, after[drop.id].filled) == ("expired", "contest_end", 200)
    assert after[keep.id].status == "pending" and contests.papers.contest_pending(lg.id, last) == 1
    assert contests.papers.apply_live(drop.id, [Fill(at(today, 10, 1), 27.0, 800)], at(today, 10, 1)) is None
    assert {o.id for o in contests.papers.live_orders(today)} == {o2.id, solo.id}
    assert st.balance(at(today, 10, 2)).locked == 2_704_050             # chỉ còn lệnh FPT của phiên cuối
    # `st` dựng trước lúc kết thúc nên còn giữ phiên cuối cũ: vẫn không nhận lệnh mới của phiên sau
    with pytest.raises(AccountClosed, match="sau phiên cuối"):
        st.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(today, 10, 3))


def test_ket_thuc_som_loi_giua_chung_thi_giu_nguyen_phien_cuoi(contests, leagues, monkeypatch):
    """Hết hạn lệnh lỗi thì phiên cuối cũng không đổi, chủ giải bấm lại được."""
    lg, today = _league(leagues, duration="month"), date(2026, 12, 1)
    st = contests.account_store(lg.code, "lan")
    o = st.place("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=at(today, 9, 30))
    with monkeypatch.context() as m:
        m.setattr("wyckoff.paper.store.pn.closed", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("lỗi ghi tin")))
        with pytest.raises(RuntimeError):
            leagues.end_early(lg.code, "lan", at(today, 10))
    assert leagues.get(lg.code, "lan").end_day == lg.end_day and st.orders()[0].status == "pending"
    assert leagues.end_early(lg.code, "lan", at(today, 10, 1)) == date(2026, 11, 30)
    assert {x.id: x.status for x in st.orders()} == {o.id: "expired"}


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
    live = at(D1, 10)                                                           # MTL tính theo giá trần 107,0
    assert acc.check("FPT", "HOSE", "buy", "MTL", None, 200, ref_k=100.0, now=live).ok      # 21.400.000 đ
    over = acc.check("FPT", "HOSE", "buy", "MTL", None, 300, ref_k=100.0, now=live)         # 32.100.000 đ
    assert not over.ok and "tính theo giá trần" in over.checks[-1]["detail"]
    free = _league(leagues, name="Nhóm không giới hạn", max_weight_pct=None)
    assert contests.account_store(free.code, "lan").check("HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.0,
                                                          now=t).ok
    assert "weight" not in {c["name"] for c in contests.papers.for_user("lan").check(
        "HPG", "HOSE", "buy", "LO", 27.0, 3_000, ref_k=27.0, now=t).checks}     # tập luyện không giới hạn


def test_ty_trong_lenh_cho_tinh_theo_gia_cua_chinh_no(contests, leagues):
    """Lệnh LO giá trần đang chờ rồi đặt thêm LO giá sàn: phần đang chờ không được tính lại theo giá sàn."""
    acc = contests.account_store(_league(leagues).code, "lan")                  # 30% của 100.000.000
    t = at(D1, 8, 30)
    acc.place("FPT", "HOSE", "buy", "LO", 107.0, 200, ref_k=100.0, now=t)       # giá trần: 21.400.000 đ
    with pytest.raises(OrderRejected) as err:                                   # + 9.300.000 đ giá sàn = 30.700.000 đ
        acc.place("FPT", "HOSE", "buy", "LO", 93.0, 100, ref_k=100.0, now=t)
    assert "chiếm 30,7% tổng tài sản" in err.value.check.checks[-1]["detail"]
    # chiều ngược lại: lệnh chờ giá sàn không bị tính lại theo giá trần của lệnh mới
    acc.place("HPG", "HOSE", "buy", "LO", 25.15, 1_000, ref_k=27.0, now=t)      # giá sàn: 25.150.000 đ
    assert acc.check("HPG", "HOSE", "buy", "LO", 28.85, 100, ref_k=27.0, now=t).ok          # 28.035.000 đ
    assert not acc.check("HPG", "HOSE", "buy", "LO", 28.85, 200, ref_k=27.0, now=t).ok      # 30.920.000 đ


def test_ty_trong_sua_lenh_khi_con_lenh_cho_khac(contests, leagues):
    acc = contests.account_store(_league(leagues).code, "lan")
    t = at(D1, 8, 30)
    acc.place("HPG", "HOSE", "buy", "LO", 28.85, 900, ref_k=27.0, now=t)        # giá trần: 25.965.000 đ
    o = acc.place("HPG", "HOSE", "buy", "LO", 25.15, 100, ref_k=27.0, now=t)    # giá sàn: 28.480.000 đ
    assert acc.check_modify(o.id, 25.2, 100, t).ok
    assert not acc.check_modify(o.id, 25.15, 200, t).ok                         # 30.995.000 đ


def test_ty_trong_lenh_da_sua_chi_tinh_phan_con_khop_duoc(contests, leagues):
    """Sửa lệnh đã khớp một phần: phần đã khớp nằm trong cổ phiếu đang giữ, không tính lại ở lệnh chờ."""
    acc = contests.account_store(_league(leagues).code, "lan")
    o = acc.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 10))
    acc.apply_live(o.id, [Fill(at(D1, 10, 1), 27.0, 400)], at(D1, 10, 1))
    new = acc.modify(o.id, 27.05, 1_000, at(D1, 10, 2), live=True)
    t = at(D1, 10, 3)       # giữ 400 và mua thêm 100 giá 27,0, chờ 600 giá 27,05: 29.730.000 đ, giới hạn 29.995.140 đ
    assert acc.check("HPG", "HOSE", "buy", "LO", 27.0, 100, ref_k=27.0, now=t).ok
    assert not acc.check("HPG", "HOSE", "buy", "LO", 27.0, 200, ref_k=27.0, now=t).ok       # 32.430.000 đ
    acc.apply_live(new.id, [Fill(at(D1, 10, 4), 27.05, 200)], at(D1, 10, 4))
    t = at(D1, 10, 5)       # sửa lần hai: đã khớp 600 của cả chuỗi
    assert acc.check_modify(new.id, 27.0, 1_100, t).ok                          # 1.100 × 27,0 = 29.700.000 đ
    assert not acc.check_modify(new.id, 27.0, 1_200, t).ok                      # 32.400.000 đ


def test_ty_trong_lenh_mtl_dang_cho(contests, leagues):
    """MTL chưa khớp tính theo giá trần; đã chuyển thành LO thì phần còn lại theo giá LO đó."""
    acc = contests.account_store(_league(leagues).code, "lan")
    t = at(D1, 10)
    o = acc.place("FPT", "HOSE", "buy", "MTL", None, 200, ref_k=100.0, now=t)   # giá trần 107,0: 21.400.000 đ
    with pytest.raises(OrderRejected) as err:                                   # + 9.300.000 đ giá sàn
        acc.place("FPT", "HOSE", "buy", "LO", 93.0, 100, ref_k=100.0, now=t)
    assert "chiếm 30,7% tổng tài sản" in err.value.check.checks[-1]["detail"]
    after = acc.apply_live(o.id, [Fill(at(D1, 10, 1), 100.0, 100)], at(D1, 10, 1), limit_k=100.0)
    assert (after.remaining, after.limit) == (100, 100.0)
    # giữ 100 và mua thêm 100 giá 98,0, chờ 100 giá 100,0: 29.600.000 trên 29.935.500 đ (30% của 99.785.000)
    assert acc.check("FPT", "HOSE", "buy", "LO", 98.0, 100, ref_k=100.0, now=at(D1, 10, 2)).ok
    # giá 100,0: 30.000.000 trên 29.995.500 đ
    assert not acc.check("FPT", "HOSE", "buy", "LO", 100.0, 100, ref_k=100.0, now=at(D1, 10, 2)).ok


def test_ty_trong_lenh_ato_atc_dang_cho_theo_gia_tham_chieu(contests, leagues):
    acc = contests.account_store(_league(leagues).code, "lan")
    t = at(D1, 8, 30)
    acc.place("HPG", "HOSE", "buy", "ATO", None, 500, ref_k=27.0, now=t)
    acc.place("HPG", "HOSE", "buy", "ATC", None, 500, ref_k=27.0, now=t)        # cả hai: 27.000.000 đ
    assert acc.check("HPG", "HOSE", "buy", "LO", 28.85, 100, ref_k=27.0, now=t).ok          # 29.885.000 đ
    assert not acc.check("HPG", "HOSE", "buy", "LO", 25.15, 200, ref_k=27.0, now=t).ok      # 32.030.000 đ


# ---------------------------------------------------------------------- bước 2: điểm, huy hiệu (hàm thuần)

def test_mamola_score_tung_phan_va_gioi_han():
    st = LeagueSettings()
    assert score_parts(5.0, 2.0, 4.0, 1, 2, st) == {"return": 32.5, "risk": 24.0, "discipline": 10.0, "total": 66.5}
    assert score_parts(2.0, 2.0, 0.0, 0, 0, st) == {"return": 25.0, "risk": 30.0, "discipline": 10.0, "total": 65.0}
    best = score_parts(40.0, 0.0, 0.0, 3, 3, st)
    worst = score_parts(-40.0, 0.0, 35.0, 0, 2, st)
    assert (best["return"], best["discipline"], worst["return"], worst["risk"], worst["discipline"]) == (50, 20, 0, 0, 0)


def test_roi_vn_index_tu_phien_truoc_phien_dau():
    series = [(date(2026, 11, 25), 1000.0), (D1, 1010.0), (date(2026, 11, 27), 1030.0)]
    assert index_roi(series, D1, date(2026, 11, 27)) == 3.0
    assert index_roi(series, D1, date(2026, 11, 28)) == 3.0          # thứ Bảy: lấy phiên gần nhất
    assert index_roi(series[1:], D1, D1) is None                     # thiếu phiên trước phiên đầu


def test_ky_luat_ban_trong_hai_phien_sau_khi_quy_tac_dat():
    hits = [("HPG", "2026-11-27"), ("FPT", "2026-11-27"), ("VNM", "2026-11-30")]
    sells = {("HPG", "2026-12-01"), ("FPT", "2026-11-27"), ("FPT", "2026-12-02")}
    # HPG bán phiên 2 sau khi đạt (thứ Sáu -> thứ Ba); FPT bán cùng phiên (chưa đạt lúc bán) rồi quá cửa sổ
    assert discipline(hits, sells, date(2026, 11, 30), HOL) == (0, 0)
    assert discipline(hits, sells, date(2026, 12, 1), HOL) == (1, 2)
    assert discipline(hits, sells, date(2026, 12, 2), HOL) == (1, 3)


def test_huy_hieu_theo_phien():
    rows = [{"user_key": u, "rank": i, "roi_pct": roi, "max_drawdown_pct": dd, "active_sessions": act, "orders": o,
             "tagged": t, "followed": f, "resolved": r}
            for i, (u, roi, dd, act, o, t, f, r) in enumerate([
                ("a", 9.0, 6.0, 4, 12, 3, 0, 0), ("b", 4.0, 1.0, 3, 6, 5, 2, 2), ("c", 1.0, 0.5, 2, 1, 1, 0, 1),
                ("d", 2.0, 1.0, 3, 2, 0, 1, 1)], start=1)]
    assert badges_of(rows) == {"a": ["composite_man"], "b": ["steel_shield", "analyst", "on_plan"], "c": ["patient"],
                               "d": []}
    assert badges_of([]) == {}


# ---------------------------------------------------------------------- bước 2: xếp hạng thật

D2, D3, D4, D5 = date(2026, 11, 27), date(2026, 11, 30), date(2026, 12, 1), date(2026, 12, 2)
INDEX = [(date(2026, 11, 25), 1000.0), (D1, 1010.0), (D2, 1000.0), (D3, 1005.0), (D4, 1005.0), (D5, 1020.0)]
HPG = [(D1, 27.5), (D2, 26.0), (D3, 26.5), (D4, 26.5), (D5, 26.6)]


def closes(sym: str):
    return {"VNINDEX": INDEX, "HPG": HPG}[sym]


def load_bars(sym: str, since: str):
    """Nến ngày có cả phiên tương lai: xếp hạng phải tự cắt tới phiên đang xếp."""
    return [{"t": d.isoformat(), "o": c, "h": c, "l": c, "c": c, "v": 1_000_000} for d, c in HPG]


def minute_bars(day: date, start: time, *rows):
    t0 = datetime.combine(day, start, TZ)
    return [MinuteBar(t0 + timedelta(minutes=i), *r) for i, r in enumerate(rows)]


def _rank(leagues, code, day, **kw):
    return leagues.rank(code, day, closes, at(day, 16, 45), synced_through=day, load_bars=load_bars, catalog=[],
                        sma_periods=(50, 200), **kw)


def test_xep_hang_giai_nhom_mamola_score_ky_luat_va_dong_giai(contests, leagues):
    lg = _league(leagues)                                                       # Wyckoff và Kỷ luật, 5 phiên
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    lan = contests.account_store(lg.code, "lan")
    lan.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30))
    lan.settle_session(D1, "HPG", minute_bars(D1, time(9, 15), (27.2, 27.3, 26.9, 27.0, 50_000)), now=at(D1, 15, 30))
    lan.add_rule(Rule(0, "HPG", "loss_pct", 3.0, "loss"), at(D1, 16))

    t1, created = _rank(leagues, lg.code, D1)
    assert created and [(r["user_key"], r["rank"]) for r in t1] == [("lan", 1), ("minh", 2)]
    assert t1[0]["index_roi_pct"] == 1.0 and t1[0]["score_parts"]["discipline"] == 10.0
    assert t1[0]["badges"] == ["composite_man", "patient"] and t1[1]["badges"] == []
    assert _rank(leagues, lg.code, D1)[1] is False                              # phiên đã xếp không tính lại
    assert contests.contests() == []                                            # vẫn tách khỏi giải tháng

    t2, _ = _rank(leagues, lg.code, D2)                                          # HPG 26,0: lỗ quá 3% -> quy tắc đạt
    with contests._connect() as c:
        hits = c.execute("SELECT user_key, symbol, met_day FROM league_rule_hits").fetchall()
    assert [tuple(h) for h in hits] == [("lan", "HPG", D2.isoformat())]
    assert {r["user_key"]: r["rank"] for r in t2} == {"minh": 1, "lan": 2}      # minh MDD 0, lan lỗ

    lan.place("HPG", "HOSE", "sell", "LO", 26.0, 1_000, ref_k=26.0, now=at(D3, 13, 30))   # cổ phiếu về 13:00 T+2
    lan.settle_session(D3, "HPG", minute_bars(D3, time(13, 31), (26.5, 26.6, 26.4, 26.5, 50_000)), now=at(D3, 15, 30))
    t3, _ = _rank(leagues, lg.code, D3)
    me = next(r for r in t3 if r["user_key"] == "lan")
    assert (me["followed"], me["resolved"], me["score_parts"]["discipline"]) == (1, 1, 20.0)
    assert me["score"] == round(sum(me["score_parts"][k] for k in ("return", "risk", "discipline")), 2)

    with pytest.raises(ContestError, match="chưa tới phiên cuối"):
        leagues.close(lg.code, at(D4, 16))
    _rank(leagues, lg.code, D4)
    with pytest.raises(NotReady, match="phiên cuối"):
        leagues.close(lg.code, at(D5, 16))
    dry, created = _rank(leagues, lg.code, D5, dry_run=True)
    assert dry and not created and D5 not in contests.ranked_days(lg.code)
    _rank(leagues, lg.code, D5)
    assert leagues.standings(lg.code)[0]["entrants"] == 2
    assert leagues.close(lg.code, at(D5, 17)) == 0
    assert leagues.mine("lan", at(D5, 17))[0]["status"] == "ended" and leagues.due(at(D5, 17)) == []
    race = leagues.race(lg.code, "lan")                                          # Đường đua đọc đúng bản đã lưu
    lan_run = next(r for r in race["runners"] if r["you"])
    assert [p["s"] for p in lan_run["points"]] == [1, 2, 3, 4, 5] and race["index"][0] == {"s": 1, "roi_pct": 1.0}
    assert lan_run["points"][2]["score"] == me["score"] and lan_run["points"][1]["moved"] == -1
    with pytest.raises(LeagueNotFound):
        leagues.race(lg.code, "ha")
    lan_rank = next(r["rank"] for r in leagues.standings(lg.code) if r["user_key"] == "lan")
    assert (leagues.mine("lan", at(D5, 17))[0]["my_rank"], leagues.mine("lan", at(D5, 17))[0]["ranked"]) == (lan_rank, 2)
    with pytest.raises(AccountClosed):
        lan.place("HPG", "HOSE", "buy", "LO", 26.6, 100, ref_k=26.6, now=at(D5, 17))


def test_the_thuc_loi_nhuan_xep_theo_roi_khong_co_diem(contests, leagues):
    lg = _league(leagues, fmt="roi")
    leagues.join(lg.invite_code, "minh", NOW, rules_version=1)
    minh = contests.account_store(lg.code, "minh")
    minh.place("HPG", "HOSE", "buy", "LO", 27.0, 1_000, ref_k=27.0, now=at(D1, 8, 30))
    minh.settle_session(D1, "HPG", minute_bars(D1, time(9, 15), (27.2, 27.3, 26.9, 27.0, 50_000)), now=at(D1, 15, 30))
    t1, _ = _rank(leagues, lg.code, D1)
    assert [r["user_key"] for r in t1] == ["minh", "lan"] and all(r["score"] is None for r in t1)
    with pytest.raises(LeagueNotFound):
        _rank(leagues, "nhom-khongco", D1)
