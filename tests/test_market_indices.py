"""Thẻ 4 chỉ số trên Bảng giá (#85): gộp nến phút, tham chiếu, độ rộng, đệm và lùi phiên; nguồn giả, không gọi mạng."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from tests.test_accounts import make, new_user
from tests.test_paper_board import seed
from wyckoff.market_indices import IndexDaily, IndexIntraday, breadth, buckets, candle, daily_view, indices_view, session_day
from wyckoff.paper.calendar import TZ
from wyckoff.paper.matching import MinuteBar

DAY = date(2026, 11, 27)          # thứ Sáu
LIVE = datetime.combine(DAY, time(10, 2), TZ)
AFTER = datetime.combine(DAY, time(16, 0), TZ)


def bar(day: date, hh: int, mm: int, close: float, vol: int = 100) -> MinuteBar:
    return MinuteBar(datetime.combine(day, time(hh, mm), TZ), close, close, close, close, vol)


class Source:
    def __init__(self, days: dict[date, list[MinuteBar]] | None = None, fail: bool = False) -> None:
        self.days = days if days is not None else {DAY: [bar(DAY, 9, 15, 1650.0, 1000), bar(DAY, 9, 16, 1652.5, 200),
                                                        bar(DAY, 9, 21, 1648.0, 300)]}
        self.fail, self.calls, self.ref_calls = fail, [], 0

    def minutes(self, sym: str, day: date) -> list[MinuteBar]:
        self.calls.append((sym, day))
        if self.fail:
            raise RuntimeError("DNSE lỗi")
        return list(self.days.get(day, []))

    def ref(self, sym: str, day: date) -> float | None:
        self.ref_calls += 1
        return 1640.0


def test_gop_nen_5_phut():
    pts = buckets([bar(DAY, 9, 15, 1.0, 10), bar(DAY, 9, 19, 2.0, 5), bar(DAY, 9, 20, 3.0, 1)])
    assert pts == [{"t": "09:15", "open": 1.0, "high": 2.0, "low": 1.0, "close": 2.0, "volume": 15},
                   {"t": "09:20", "open": 3.0, "high": 3.0, "low": 3.0, "close": 3.0, "volume": 1}]


def test_phien_ve():
    assert session_day(datetime.combine(DAY, time(8, 59), TZ)) == date(2026, 11, 26)
    assert session_day(LIVE) == DAY
    assert session_day(datetime.combine(date(2026, 11, 29), time(10), TZ)) == DAY        # Chủ nhật -> thứ Sáu


def test_do_rong_tran_san_va_phien():
    rows = [{"session": "d", "price": 10.7, "ref": 10.0, "ceiling": 10.7, "floor": 9.3, "volume": 100},
            {"session": "d", "price": 10.2, "ref": 10.0, "ceiling": 10.7, "floor": 9.3, "volume": 0},
            {"session": "d", "price": 10.0, "ref": 10.0, "ceiling": 10.7, "floor": 9.3, "volume": 10},
            {"session": "d", "price": 9.3, "ref": 10.0, "ceiling": 10.7, "floor": 9.3, "volume": 10},
            {"session": "cu", "price": 9.5, "ref": 10.0, "ceiling": 10.7, "floor": 9.3, "volume": 10}]
    b = breadth(rows, "d")
    assert (b["advances"], b["ceilings"], b["unchanged"], b["declines"], b["floors"]) == (2, 1, 1, 1, 1)
    assert b["value"] == 10.7 * 1000 * 100 + 10.0 * 1000 * 10 + 9.3 * 1000 * 10


def test_dem_trong_phien_va_giu_sau_phien():
    src = Source()
    idx = IndexIntraday(src.minutes, src.ref)
    day, data = idx.series(LIVE)
    assert day == DAY and len(src.calls) == 4 and {s for s, _ in src.calls} == {"VNINDEX", "VN30", "VN100", "UPCOM"}
    idx.series(LIVE + timedelta(seconds=30))
    assert len(src.calls) == 4                                   # còn trong TTL
    idx.series(LIVE + timedelta(seconds=90))
    assert len(src.calls) == 8 and src.ref_calls == 4            # tải lại nến, tham chiếu đã đệm
    idx.series(AFTER)
    idx.series(AFTER + timedelta(hours=1))
    assert len(src.calls) == 12                                  # phiên đã đóng: giữ luôn


def test_dnse_loi_tra_so_cu_kem_stale():
    src = Source()
    idx = IndexIntraday(src.minutes, src.ref)
    idx.series(LIVE)
    src.fail = True
    _, data = idx.series(LIVE + timedelta(minutes=5))
    entry, stale = data["VNINDEX"]
    assert stale and entry is not None and entry.points[-1]["close"] == 1648.0


def test_hom_nay_chua_co_nen_thi_lui_phien():
    """Từng chỉ số chưa có nến hôm nay thì vẽ phiên liền trước; phiên trả về vẫn là hôm nay."""
    prev = date(2026, 11, 26)
    src = Source({prev: [bar(prev, 14, 45, 1640.0)]})
    day, data = IndexIntraday(src.minutes, src.ref).series(LIVE)
    assert day == DAY and data["VN30"][0].day == prev and data["VN30"][0].points[0]["close"] == 1640.0


def test_lui_rieng_tung_chi_so_roi_tu_ve_hom_nay(tmp_path):
    """09:20: UPCoM đã có nến, VNINDEX chưa (HOSE từ 09:15, DNSE trễ): VNINDEX vẽ phiên trước kèm cờ, số và KL của phiên đó,
    giá trị ước tính có vì bảng giá cũng là phiên trước; nến hôm nay về thì tự chuyển, phiên trước gọi DNSE một lần."""
    seed(tmp_path)
    from wyckoff.paper.board import board
    b = board(tmp_path, ["HPG"], {"HPG": "HOSE"})
    prev = date(2026, 11, 26)
    src = Source({prev: [bar(prev, 14, 40, 1630.0, 700), bar(prev, 14, 45, 1645.0, 300)]})
    src.days[DAY] = []

    class Upcom(Source):
        def minutes(self, sym: str, day: date) -> list[MinuteBar]:
            src.calls.append((sym, day))
            if sym == "UPCOM" and day == DAY:
                return [bar(DAY, 9, 1, 119.7)]
            return list(src.days.get(day, []))

    idx = IndexIntraday(Upcom().minutes, src.ref)
    early = datetime.combine(DAY, time(9, 20), TZ)
    b = {**b, "session_day": prev.isoformat(), "rows": [{**r, "session": prev.isoformat()} for r in b["rows"]]}
    out = indices_view(idx, b, {}, early)
    cards = {c["id"]: c for c in out["indices"]}
    vn = cards["VNINDEX"]
    assert out["session_day"] == DAY.isoformat() and out["session_status"] == "live"
    assert vn["previous_session"] and vn["points_day"] == prev.isoformat() and vn["current_index"] == 1645.0
    assert vn["total_volume"] == 1000 and vn["total_value"] is not None
    assert not cards["UPCOMINDEX"]["previous_session"] and cards["UPCOMINDEX"]["points_day"] == DAY.isoformat()
    before = sum(1 for s, d in src.calls if d == prev)
    src.days[DAY] = [bar(DAY, 9, 15, 1660.0)]
    vn = indices_view(idx, b, {}, early + timedelta(minutes=2))["indices"][0]
    assert not vn["previous_session"] and vn["current_index"] == 1660.0
    assert sum(1 for s, d in src.calls if d == prev) == before                  # phiên trước đã đệm


def test_view_so_va_do_rong_theo_ro(tmp_path):
    seed(tmp_path)
    from wyckoff.paper.board import board
    b = board(tmp_path, ["HPG", "PVS", "OLD"], {"HPG": "HOSE", "PVS": "UPCOM", "OLD": "HOSE"})
    src = Source()
    out = indices_view(IndexIntraday(src.minutes, src.ref), b, {"vn30": ["HPG"], "vn100": ["HPG", "OLD"]}, AFTER)
    items = {x["id"]: x for x in out["indices"]}
    assert out["session_status"] == "closed" and [x["id"] for x in out["indices"]] == ["VNINDEX", "VN30", "VN100",
                                                                                        "UPCOMINDEX"]
    vn = items["VNINDEX"]
    assert (vn["ref_index"], vn["current_index"], vn["change"], vn["change_pct"]) == (1640.0, 1648.0, 8.0, 0.49)
    assert vn["total_volume"] == 1500 and [p["t"] for p in vn["points"]] == ["09:15", "09:20"]
    assert vn["breadth"]["ceilings"] == 1 and vn["breadth"]["advances"] == 1          # OLD phiên cũ không đếm
    assert vn["total_value"] == round(28.85 * 1000 * 14_858_100)
    assert items["VN100"]["breadth"]["ceilings"] == 1 and items["VN100"]["group"] == "vn100"
    assert items["UPCOMINDEX"]["breadth"]["declines"] == 1 and items["UPCOMINDEX"]["group"] == "upcom"
    assert items["VN30"]["group"] == "vn30" and items["VNINDEX"]["group"] == "hose"
    mon = date(2026, 11, 30)
    src.days[mon] = [bar(mon, 9, 15, 1660.0)]
    live = indices_view(IndexIntraday(src.minutes, src.ref), b, {}, datetime.combine(mon, time(10), TZ))
    assert live["session_status"] == "live" and live["indices"][0]["total_value"] is None   # bảng giá phiên cũ hơn


def test_api_dung_nguon_gia(tmp_path, db_url):
    cache = tmp_path / "cache"
    seed(cache)
    c, mailer = make(tmp_path, db_url, cache_dir=str(cache))
    src = Source()
    c.app.state.index_intraday = IndexIntraday(src.minutes, src.ref)
    c.app.state.paper_clock = lambda: AFTER
    new_user(c, mailer, "lan@vidu.vn")
    body = c.get("/api/market/indices-intraday").json()
    assert body["session_day"] == "2026-11-27" and len(body["indices"]) == 4
    assert body["indices"][0]["current_index"] == 1648.0


def test_nen_ngay_tu_nen_phut():
    """Mở cửa lấy nến đầu, đóng cửa nến cuối, cao và thấp nhất trong phiên, KL là tổng."""
    c = candle([bar(DAY, 9, 16, 1652.5, 200), bar(DAY, 9, 15, 1650.0, 1000), bar(DAY, 14, 45, 1648.0, 300)])
    assert c == {"open": 1650.0, "high": 1652.5, "low": 1648.0, "close": 1648.0, "volume": 1500}
    assert candle([]) is None


class Daily:
    """Nguồn nến ngày giả: đếm lượt gọi, có thể lỗi."""

    def __init__(self, rows: list[dict] | None = None) -> None:
        self.rows = rows if rows is not None else [
            {"day": date(2026, 11, d), "open": 1.0, "high": 2.0, "low": 0.5, "close": 1.5, "volume": 10}
            for d in (23, 24, 25, 26)] + [{"day": DAY, "open": 9.0, "high": 9.0, "low": 9.0, "close": 9.0, "volume": 9}]
        self.calls, self.fail = [], False

    def __call__(self, sym: str, start: date, end: date) -> list[dict]:
        self.calls.append((sym, start, end))
        if self.fail:
            raise RuntimeError("DNSE lỗi")
        return list(self.rows)


def test_nen_ngay_phien_hom_nay_lay_tu_nen_phut_va_dem():
    src = Daily()
    idx = IndexDaily(src)
    rows, stale = idx.candles("VNINDEX", DAY, LIVE, candle([bar(DAY, 9, 15, 1650.0, 1000), bar(DAY, 9, 16, 1652.5, 200)]))
    assert not stale and [r["day"] for r in rows] == [date(2026, 11, d) for d in (23, 24, 25, 26)] + [DAY]
    assert rows[-1]["close"] == 1652.5 and rows[-1]["volume"] == 1200          # nến phút ghi đè nến DNSE cùng ngày
    idx.candles("VNINDEX", DAY, LIVE + timedelta(minutes=5), None)
    assert len(src.calls) == 1                                                   # lịch sử còn trong TTL
    idx.candles("VNINDEX", DAY, LIVE + timedelta(hours=2), None)
    assert len(src.calls) == 2


def test_nen_ngay_cat_con_so_phien_va_bo_ngay_sau():
    src = Daily([{"day": date(2026, 11, d), "open": 1.0, "high": 1.0, "low": 1.0, "close": 1.0, "volume": 1}
                 for d in range(1, 31)])
    idx = IndexDaily(src, sessions=5)
    rows, _ = idx.candles("HNX", date(2026, 11, 20), LIVE, None)
    assert [r["day"].day for r in rows] == [16, 17, 18, 19, 20]                  # đúng 5 phiên, không lấy ngày sau 20/11


def test_nen_ngay_dnse_loi_tra_lich_su_cu_kem_stale():
    src = Daily()
    idx = IndexDaily(src)
    idx.candles("VNINDEX", DAY, LIVE, None)
    src.fail = True
    rows, stale = idx.candles("VNINDEX", DAY, LIVE + timedelta(hours=2), None)
    assert stale and rows and rows[0]["open"] == 1.0
    rows, stale = IndexDaily(src).candles("HNX", DAY, LIVE, None)               # chưa đệm gì và DNSE lỗi: rỗng, báo cũ
    assert stale and rows == []


def test_view_nen_ngay_theo_chi_so():
    src = Source()
    intraday = IndexIntraday(src.minutes, src.ref)
    out = daily_view(IndexDaily(Daily()), intraday, LIVE)
    assert out["session_day"] == DAY.isoformat() and out["session_status"] == "live" and len(out["indices"]) == 4
    vn = out["indices"][0]
    assert vn["id"] == "VNINDEX" and not vn["stale"]
    last = vn["candles"][-1]
    assert last["date"] == DAY.isoformat() and last["open"] == 1650.0 and last["close"] == 1648.0 and last["volume"] == 1500
    assert last["high"] == 1652.5 and last["low"] == 1648.0


def test_chua_co_diem_van_tra_tham_chieu():
    """HOSE khớp liên tục từ 09:15 và nến phút chỉ số DNSE về trễ: VNINDEX chưa có điểm nhưng vẫn có tham chiếu để thẻ
    hiện điểm phiên trước và nét đứt, UPCoM đã có điểm thì phiên không lùi."""
    early = datetime.combine(DAY, time(9, 20), TZ)

    class Upcom(Source):
        def minutes(self, sym: str, day: date) -> list[MinuteBar]:
            return [bar(DAY, 9, 1, 119.7)] if sym == "UPCOM" else []

    out = indices_view(IndexIntraday(Upcom().minutes, Upcom().ref), {"rows": [], "session_day": None}, {}, early)
    cards = {c["id"]: c for c in out["indices"]}
    assert out["session_day"] == DAY.isoformat() and out["session_status"] == "live"
    vn = cards["VNINDEX"]
    assert vn["points"] == [] and vn["current_index"] is None and vn["ref_index"] == 1640.0 and not vn["stale"]
    assert cards["UPCOMINDEX"]["current_index"] == 119.7


# --- V4.2: biên độ thật của phiên tách khỏi đường đóng cửa 5 phút -------------------------------------------------

def ohlc_bar(hh: int, mm: int, o: float, h: float, low: float, c: float, vol: int = 100, day: date = DAY) -> MinuteBar:
    return MinuteBar(datetime.combine(day, time(hh, mm), TZ), o, h, low, c, vol)


def test_khung_5_phut_giu_du_mo_cao_thap_dong():
    """Mỗi khung 5 phút mang mở cửa nến đầu, cao/thấp nhất, đóng cửa nến cuối của khung (không chỉ đóng cửa)."""
    pts = buckets([ohlc_bar(9, 15, 10, 12, 9, 11), ohlc_bar(9, 17, 11, 15, 8, 14), ohlc_bar(9, 20, 14, 14, 13, 13)])
    assert pts[0] == {"t": "09:15", "open": 10, "high": 15, "low": 8, "close": 14, "volume": 200}
    assert pts[1]["t"] == "09:20" and pts[1]["low"] == 13


def test_thap_that_duoi_tham_chieu_du_moi_dong_cua_tren_tham_chieu():
    """Lỗi video V4.1: thấp thật của phiên (1.644) dưới tham chiếu (1.648) trong khi mọi đóng cửa 5 phút đều trên
    tham chiếu. `extremes` trả cực trị thật kèm khung chứa nó, không lấy min của chuỗi đóng cửa."""
    from wyckoff.market_indices import extremes
    pts = buckets([ohlc_bar(9, 15, 1653, 1654, 1644.5, 1652), ohlc_bar(9, 20, 1652, 1658.3, 1651, 1657),
                   ohlc_bar(9, 25, 1657, 1657.5, 1650, 1650.2)])
    assert min(p["close"] for p in pts) > 1648 and max(p["close"] for p in pts) < 1658.3
    ex = extremes(pts, {"open": 1653, "high": 1658.3, "low": 1644.5})
    assert ex["low"] == {"value": 1644.5, "t": "09:15"} and ex["high"] == {"value": 1658.3, "t": "09:20"}


def test_cuc_tri_cua_san_khong_co_trong_nen_phut_thi_khong_co_gio():
    """Thấp của sàn (`lowestValueIndexes`, có thể từ trước khi có nến phút) thấp hơn mọi nến phút: không đặt giờ giả."""
    from wyckoff.market_indices import extremes
    pts = buckets([ohlc_bar(9, 15, 1653, 1654, 1650, 1652)])
    ex = extremes(pts, {"open": 1653, "high": 1654, "low": 1644.56})
    assert ex["low"] == {"value": 1644.56, "t": None} and ex["high"]["t"] == "09:15"
    assert extremes([], None) is None


def test_ghep_rest_va_luong_giu_bien_do_rong_hon():
    """Cùng khung: mở cửa của REST (sớm hơn), cao/thấp lấy mức rộng hơn, đóng cửa của luồng (mới hơn)."""
    from wyckoff.market_indices import merge_points
    rest = [{"t": "09:15", "open": 10, "high": 12, "low": 9, "close": 11, "volume": 100}]
    stream = [{"t": "09:15", "open": 11, "high": 13, "low": 10, "close": 12.5, "volume": 40},
              {"t": "09:20", "open": 12.5, "high": 13, "low": 12, "close": 12.8, "volume": 5}]
    out = merge_points(rest, stream)
    assert out[0] == {"t": "09:15", "open": 10, "high": 13, "low": 9, "close": 12.5, "volume": 100}
    assert [p["t"] for p in out] == ["09:15", "09:20"]


def test_view_diem_co_ohlc_va_cuc_tri(tmp_path):
    """Thẻ VN-Index trả `points` có o/h/l và `extremes` khớp `day_ohlc`; thiếu nến đầu phiên thì vẫn đúng khung."""
    days = {DAY: [ohlc_bar(9, 40, 1650, 1651, 1647, 1650.5), ohlc_bar(9, 45, 1650.5, 1655, 1650, 1654)]}
    src = Source(days)
    view = indices_view(IndexIntraday(src.minutes, src.ref), {"rows": []}, {}, LIVE)
    card = next(c for c in view["indices"] if c["id"] == "VNINDEX")
    assert card["points"][0] == {"t": "09:40", "index": 1650.5, "open": 1650, "high": 1651, "low": 1647, "volume": 100}
    assert card["extremes"]["low"] == {"value": 1647, "t": "09:40"}
    assert card["extremes"]["high"] == {"value": 1655, "t": "09:45"}


def test_atc_provisional_index_is_dropped() -> None:
    """14:30 tới 14:45 nguồn ghi chỉ số tạm tính của đợt ATC: chỉ giữ giá mở phút 14:30, khối lượng vẫn cộng đủ."""
    day = date(2026, 12, 18)
    at = lambda m, o, h, lo, c, v: MinuteBar(datetime.combine(day, time(14, m), TZ), o, h, lo, c, v)  # noqa: E731
    bars = [at(29, 1646.72, 1646.72, 1644.44, 1644.44, 10), at(30, 1645.72, 1645.72, 1612.39, 1612.39, 5),
            at(31, 1612.0, 1650.0, 1600.0, 1650.0, 2), at(45, 1643.33, 1643.33, 1643.33, 1643.33, 100)]
    pts = buckets(bars)
    assert [p["t"] for p in pts] == ["14:25", "14:30", "14:45"]
    assert pts[1] == {"t": "14:30", "open": 1645.72, "high": 1645.72, "low": 1645.72, "close": 1645.72, "volume": 7}
    assert pts[2]["close"] == 1643.33
    assert candle(bars) == {"open": 1646.72, "high": 1646.72, "low": 1643.33, "close": 1643.33, "volume": 117}
