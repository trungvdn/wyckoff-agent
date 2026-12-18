"""Thanh khoản lũy kế cùng giờ và nhận định trong phiên của trang VN-Index (wyckoff/market_session.py). Không gọi mạng."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from wyckoff.market_indices import IndexIntraday
from wyckoff.market_session import (MIN_SESSIONS, VolumeHistory, bucket_end, cumulative, day_position, live_brief,
                                    liquidity_profile, multi_day_view, regroup, session_view, vs_base)
from wyckoff.paper.calendar import TZ
from wyckoff.paper.matching import MinuteBar

DAY = date(2026, 12, 18)    # thứ Sáu


def pts(vols: list[int], start: str = "09:15") -> list[dict]:
    h, m = map(int, start.split(":"))
    out = []
    for i, v in enumerate(vols):
        t = h * 60 + m + 5 * i
        out.append({"t": f"{t // 60:02d}:{t % 60:02d}", "close": 1.0, "volume": v})
    return out


def test_cong_don_khong_keo_dai_sau_diem_cuoi():
    labels = ["09:15", "09:20", "09:25", "09:30"]
    assert cumulative(pts([10, 20]), labels) == [10, 30, None, None]
    # Khung thiếu ở giữa (nghỉ trưa) giữ số đã cộng, không cộng lặp
    assert cumulative([{"t": "09:15", "volume": 5}, {"t": "09:30", "volume": 7}], labels) == [5, 5, 5, 12]


def test_trung_binh_cung_gio_va_ty_le():
    hist = {DAY - timedelta(days=i + 1): pts([100, 100, 100]) for i in range(MIN_SESSIONS)}
    out = liquidity_profile(pts([50, 50]), hist, DAY - timedelta(days=1))
    assert out["avg"] == [100, 200, 300]
    assert out["today"] == [50, 100, None]
    # So tại cùng mốc 09:20 (100 so với 200), không so với tổng cả ngày (300); "tới 09:25" là giờ kết thúc khung
    c = out["compare"]
    assert c == {"t": "09:20", "until": "09:25", "volume": 100, "avg": 200, "prev": 200, "avg_sessions": MIN_SESSIONS,
                 "ratio_pct": 50.0, "vs_prev_pct": 50.0, "avg_change_pct": -50.0, "prev_change_pct": -50.0,
                 "diff_avg": -100, "diff_prev": -100}
    assert out["live"] == {"t": "09:20", "until": "09:25", "volume": 100, "complete": True}
    assert out["sessions"] == MIN_SESSIONS and out["sessions_target"] == 20


def test_so_sanh_cung_moc_khong_dung_khung_dang_chay():
    """Lỗi V4 (video 13:18): KPI lấy khung đang chạy, tỷ lệ lấy khung đã đủ nên 272,4 / 321,5 khác 87,0%. Ba số so sánh
    phải cùng một mốc đã hoàn tất, tỷ lệ bằng đúng phép chia của các số đó; khối lượng mới nhất tách riêng ở `live`."""
    hist = {DAY - timedelta(days=i + 1): pts([100, 100, 100]) for i in range(MIN_SESSIONS)}
    hist[DAY - timedelta(days=1)] = pts([80, 80, 80])
    out = liquidity_profile(pts([90, 90, 30]), hist, DAY - timedelta(days=1), complete_until="09:20")
    c = out["compare"]
    i = out["labels"].index(c["t"])
    assert c["t"] == "09:20" and c["until"] == "09:25"
    assert (c["volume"], c["avg"], c["prev"]) == (out["today"][i], out["avg"][i], out["prev"][i])
    assert c["ratio_pct"] == round(c["volume"] / c["avg"] * 100, 1)
    assert c["vs_prev_pct"] == round(c["volume"] / c["prev"] * 100, 1)
    # Khung 09:25 đang chạy: có trong đường hôm nay và `live`, không vào phép so sánh
    assert out["live"] == {"t": "09:25", "until": "09:30", "volume": 210, "complete": False}


def test_dau_phien_chua_co_khung_hoan_tat():
    hist = {DAY - timedelta(days=i + 1): pts([100, 100]) for i in range(MIN_SESSIONS)}
    out = liquidity_profile(pts([40]), hist, None, complete_until="09:13")
    assert out["compare"] is None and out["live"]["volume"] == 40


def test_it_phien_thi_khong_co_trung_binh():
    hist = {DAY - timedelta(days=i + 1): pts([100]) for i in range(MIN_SESSIONS - 1)}
    out = liquidity_profile(pts([50]), hist, None)
    assert out["avg"] is None and out["compare"]["ratio_pct"] is None and out["compare"]["avg_sessions"] == 0
    assert out["sessions"] == MIN_SESSIONS - 1


def test_mau_so_bang_khong_khong_chia():
    hist = {DAY - timedelta(days=i + 1): pts([0, 0]) for i in range(MIN_SESSIONS)}
    out = liquidity_profile(pts([10, 10]), hist, DAY - timedelta(days=1))
    assert out["compare"]["ratio_pct"] is None and out["compare"]["vs_prev_pct"] is None


def test_gio_ket_thuc_khung():
    assert bucket_end("09:15") == "09:20" and bucket_end("11:25") == "11:30" and bucket_end("13:55") == "14:00"
    assert bucket_end("14:45") == "14:45"     # ATC khớp một lần lúc 14:45


def card(change=8.0, pct=0.5, up=150, down=90, same=True, current=1656.0):
    return {"change": change, "change_pct": pct, "current_index": current, "points_day": "2026-12-18",
            "breadth_session": "2026-12-18" if same else "2026-12-17", "updated": "2026-12-18T10:00:00+07:00",
            "breadth": {"advances": up, "declines": down}, "day_ohlc": {"open": 1650.0, "high": 1660.0, "low": 1645.0}}


def liq(ratio, until="10:05", n=20):
    return {"sessions": n, "compare": {"t": "10:00", "until": until, "ratio_pct": ratio,
                                       "avg_change_pct": round(ratio - 100, 1), "avg_sessions": n}}


def test_nhan_dinh_theo_so_trong_phien():
    b = live_brief(card(), liq(125.0))
    assert b["tone"] == "pos" and b["title"] == "Chỉ số tăng, độ rộng ủng hộ"
    assert "+8,00 điểm (+0,50%)" in b["summary"] and "150 mã tăng, 90 mã giảm" in b["summary"]
    assert "Khối lượng tới 10:05 đạt 125,0% trung bình 20 phiên cùng giờ, cao hơn 25,0%." in b["summary"]
    a = {x["id"]: x for x in b["assess"]}
    assert a["index"]["value"] == "Tích cực" and a["breadth"]["value"] == "Tốt"
    assert a["liquidity"]["value"] == "Trên trung bình" and a["liquidity"]["detail"] == "đạt 125,0% TB20, cao hơn 25,0% tới 10:05"


def test_nhan_dinh_tang_nhung_do_rong_yeu_va_diem_theo_doi():
    b = live_brief(card(pct=0.4, up=112, down=172, current=1646.0), liq(84.7))
    assert b["title"] == "Chỉ số tăng, độ rộng còn yếu"
    assert "nhưng số mã giảm (172) nhiều hơn số mã tăng (112)" in b["summary"]
    w = b["watch"]
    assert w[0] == "Độ rộng: khoảng cách giữa 112 mã tăng và 172 mã giảm có thu hẹp ở phiên kế tiếp không?"
    assert w[1] == ("Thanh khoản: khối lượng tới 10:05 đạt 84,7% trung bình 20 phiên cùng giờ, thấp hơn 15,3%; "
                    "có tiến gần mức trung bình (100%) ở phiên kế tiếp không?")
    assert w[2].startswith("Kỹ thuật: chỉ số đang sát mức thấp nhất phiên (1.645,00)") and len(w) <= 3


def test_nhan_dinh_khong_dung_do_rong_cua_phien_khac():
    b = live_brief(card(same=False), None)
    assert "mã tăng" not in b["summary"] and all(i["id"] != "breadth" for i in b["assess"])
    assert b["title"] == "Chỉ số tăng" and all(i["id"] != "liquidity" for i in b["assess"])


def test_nhan_dinh_phan_hoa_va_giang_co():
    assert live_brief(card(pct=0.5, up=100, down=110), None)["title"] == "Chỉ số tăng, độ rộng cân bằng"
    assert live_brief(card(change=0.5, pct=0.03), None)["title"] == "Giằng co quanh tham chiếu, số mã tăng nhiều hơn"
    assert live_brief({**card(), "change": None}, None) is None


def test_cau_so_thanh_khoan_dung_chung():
    """P0-3: tỷ lệ = hiện tại ÷ mốc × 100, mức chênh = tỷ lệ − 100; không viết "thấp hơn 87,6%"."""
    assert vs_base(87.6, -12.4, "TB20 cùng giờ") == "đạt 87,6% TB20 cùng giờ, thấp hơn 12,4%"
    assert vs_base(104.7, 4.7, "phiên trước cùng giờ") == "đạt 104,7% phiên trước cùng giờ, cao hơn 4,7%"
    assert vs_base(100.0, 0.0, "TB20") == "đạt 100,0% TB20, tương đương"
    assert vs_base(None, None, "TB20") is None


def test_muc_chenh_tinh_tu_so_goc():
    hist = {DAY - timedelta(days=i + 1): pts([300]) for i in range(MIN_SESSIONS)}
    c = liquidity_profile(pts([263]), hist, DAY - timedelta(days=1))["compare"]
    assert c["ratio_pct"] == 87.7 and c["avg_change_pct"] == -12.3     # 263 / 300 = 87,666…%


def test_diem_theo_doi_trong_phien_va_moc_ky_thuat():
    c = {**card(pct=0.4, up=112, down=172, current=1646.0), "session_status": "live", "previous_session": False}
    levels = [{"id": "ref", "label": "Tham chiếu", "value": 1640.0}, {"id": "ema9", "label": "EMA9", "value": 1660.0},
              {"id": "sma50", "label": "SMA50", "value": 1720.0}]
    w = live_brief(c, liq(84.7), levels)["watch"]
    assert w[0].endswith("có thu hẹp tới cuối phiên không?")
    assert "tới cuối phiên" in w[1] and "phiên chiều" not in " ".join(w)
    # (1660 − 1646) ÷ 1646 = 0,85%; SMA50 xa quá 3% không đưa vào; tham chiếu bỏ qua
    assert w[2] == "Kỹ thuật: VN-Index có vượt EMA9 tại 1.660,00 điểm không? Mốc ở phía trên, cách điểm hiện tại 0,85%."
    assert not any(x.startswith(("Chỉ số tăng", "Chỉ số giảm")) for x in w)


def test_vi_tri_trong_bien_do_ngay():
    assert day_position(1659.0, 1660.0, 1645.0) == "high"
    assert day_position(1646.0, 1660.0, 1645.0) == "low"
    assert day_position(1652.0, 1660.0, 1645.0) == "mid"
    assert day_position(1650.0, 1650.0, 1650.0) is None


def bars(day: date, n: int, vol: float = 1000.0) -> list[MinuteBar]:
    t0 = datetime.combine(day, time(9, 15), TZ)
    return [MinuteBar(t0 + timedelta(minutes=i), 1.0, 1.0, 1.0, 1.0, vol) for i in range(n)]


def test_session_view_trong_phien_so_cung_gio():
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return bars(day, 30 if day == DAY else 200)

    intraday = IndexIntraday(minutes, lambda s, d: 1000.0)
    history = VolumeHistory(minutes)
    now = datetime.combine(DAY, time(9, 47), TZ)
    view = session_view(intraday, history, now)
    liq = view["liquidity"]
    assert view["session_status"] == "live" and view["first_t"] == "09:15"
    assert liq["sessions"] == 20 and view["prev_day"] == "2026-12-17"
    # 09:45 chạy tới 09:50 nên chưa đủ: so ở khung 09:40 (tới 09:45), mỗi phiên cùng 5.000 mỗi khung -> 100%
    assert liq["compare"]["t"] == "09:40" and liq["compare"]["until"] == "09:45" and liq["compare"]["ratio_pct"] == 100.0
    assert liq["live"]["t"] == "09:40" and liq["live"]["complete"] is True
    # Phiên đã đóng được đệm: gọi lại không tải lại
    calls = []
    history.minutes = lambda s, d: calls.append(d) or []
    session_view(intraday, history, now)
    assert calls == []


def session_bars(day: date, until: time, vol: float = 1000.0) -> list[MinuteBar]:
    """Nến phút theo giờ giao dịch thật: 09:15–11:29, nghỉ trưa, 13:00–14:29, ATC 14:45; cắt tại `until`."""
    out, t = [], datetime.combine(day, time(9, 15), TZ)
    end = datetime.combine(day, until, TZ)
    while t < end:
        hm = (t.hour, t.minute)
        if (9, 15) <= hm < (11, 30) or (13, 0) <= hm < (14, 30) or hm == (14, 45):
            out.append(MinuteBar(t, 1.0, 1.0, 1.0, 1.0, vol))
        t += timedelta(minutes=1)
    return out


def test_session_view_buoi_chieu_va_nghi_trua():
    """13:18: khung 13:15 đang chạy nên so ở 13:10 (tới 13:15); nghỉ trưa không có khung, không cộng lặp."""
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return session_bars(day, time(13, 18) if day == DAY else time(15, 0), 2000.0 if day == DAY else 1000.0)

    view = session_view(IndexIntraday(minutes, lambda s, d: 1000.0), VolumeHistory(minutes),
                        datetime.combine(DAY, time(13, 18), TZ))
    liq = view["liquidity"]
    c = liq["compare"]
    assert c["t"] == "13:10" and c["until"] == "13:15"
    assert "12:00" not in liq["labels"]
    # 135 phút sáng + 15 phút chiều, mỗi phút 2.000 so với 1.000 -> 200%
    assert c["volume"] == 150 * 2000 and c["avg"] == 150 * 1000 and c["ratio_pct"] == 200.0
    assert liq["live"] == {"t": "13:15", "until": "13:20", "volume": 153 * 2000, "complete": False}


def test_session_view_nghi_trua_so_o_khung_cuoi_buoi_sang():
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return session_bars(day, time(12, 30) if day == DAY else time(15, 0))

    view = session_view(IndexIntraday(minutes, lambda s, d: 1000.0), VolumeHistory(minutes),
                        datetime.combine(DAY, time(12, 30), TZ))
    c = view["liquidity"]["compare"]
    assert c["t"] == "11:25" and c["until"] == "11:30" and c["ratio_pct"] == 100.0


def test_session_view_sau_dong_cua_lay_khung_cuoi():
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return session_bars(day, time(15, 0))

    view = session_view(IndexIntraday(minutes, lambda s, d: 1000.0), VolumeHistory(minutes),
                        datetime.combine(DAY, time(16, 0), TZ))
    c = view["liquidity"]["compare"]
    assert view["session_status"] == "closed" and c["t"] == "14:45" and c["until"] == "14:45" and c["ratio_pct"] == 100.0


def test_gop_khung_15_phut_giu_ohlc():
    pts = [{"t": "09:15", "open": 10, "high": 12, "low": 9, "close": 11, "volume": 5},
           {"t": "09:20", "open": 11, "high": 15, "low": 10, "close": 14, "volume": 5},
           {"t": "09:25", "close": 13, "volume": 2},
           {"t": "09:30", "open": 13, "high": 13, "low": 7, "close": 8, "volume": 1}]
    assert regroup(pts, 15) == [{"t": "09:15", "open": 10, "high": 15, "low": 9, "close": 13, "volume": 12},
                                {"t": "09:30", "open": 13, "high": 13, "low": 7, "close": 8, "volume": 1}]


def test_khung_5_phien_gom_hom_nay_va_4_phien_truoc():
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return session_bars(day, time(10, 0) if day == DAY else time(15, 0))

    intraday = IndexIntraday(minutes, lambda s, d: 1000.0)
    v = multi_day_view(intraday, VolumeHistory(minutes), datetime.combine(DAY, time(10, 2), TZ))
    days = [s["day"] for s in v["sessions"]]
    assert days == ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"] and v["complete"]
    assert v["bucket_minutes"] == 15 and v["session_status"] == "live"
    # Phiên đã đóng: 09:15–11:15 (9 khung), 13:00–14:15 (6 khung), ATC 14:45; không có khung nghỉ trưa
    full = [p["t"] for p in v["sessions"][0]["points"]]
    assert full[0] == "09:15" and "11:30" not in full and "12:00" not in full and full[-1] == "14:45" and len(full) == 16
    # Hôm nay chỉ tới khung đang có số, không điền phần chưa tới
    assert v["sessions"][-1]["points"][-1]["t"] == "09:45"


def test_khung_5_phien_thieu_phien_thi_khong_tu_dien():
    def minutes(sym: str, day: date) -> list[MinuteBar]:
        return [] if day == date(2026, 12, 16) else session_bars(day, time(15, 0))

    v = multi_day_view(IndexIntraday(minutes, lambda s, d: 1000.0), VolumeHistory(minutes), datetime.combine(DAY, time(8, 0), TZ))
    assert "2026-12-16" not in [s["day"] for s in v["sessions"]] and not v["complete"]
    assert v["session_status"] == "closed"
