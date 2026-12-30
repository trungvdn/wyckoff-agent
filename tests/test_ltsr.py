"""Mẫu hình LTSR (wyckoff/ltsr, docs/ltsr.md): máy trạng thái, điểm, dữ liệu xấu, không look-ahead, không repaint."""
from __future__ import annotations

from dataclasses import replace
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from wyckoff.config import Config
from wyckoff.detectors.models import TradingRange
from wyckoff.detectors.swings import find_swings
from wyckoff.indicators.core import add_indicators
from wyckoff.ltsr import LtsrConfig, State, engine as en, load_ltsr_config, run_ltsr
from wyckoff.ltsr.config import build_config
from wyckoff.ltsr.score import WEIGHTS, quality
from wyckoff.pipeline import analyze
from wyckoff.scanner import engine_id

CFG = LtsrConfig()
PRE = 80
Bar = tuple[float, float, float, float, float]


def base() -> list[Bar]:
    """80 phiên giảm đều (ATR khoảng 1), khối lượng 1 triệu, rồi năm phiên khối lượng và biên độ co lại. Phiên cuối đóng cửa khoảng 40."""
    out: list[Bar] = []
    c = 56.0
    for i in range(PRE):
        o, c = c, c - 0.2 + (0.35 if i % 3 == 0 else -0.175)
        out.append((o, max(o, c) + 0.35, min(o, c) - 0.35, c, 1_000_000 + 50_000 * (i % 4)))
    for v in (1_200_000, 900_000, 840_000, 800_000, 770_000):
        o, c = c, c - 0.05
        out.append((o, o + 0.32, c - 0.3, c, v))
    return out


PREFIX = base()
P0 = PREFIX[-1][3]
T0: Bar = (P0, P0 + 0.2, P0 - 0.25, P0 - 0.05, 450_000)         # biên độ 0,45
L0 = P0 - 0.25
# Phiên bán mạnh: biên độ 1,5, đóng cửa sát đáy; đáy L1, đỉnh H1
H1, L1 = P0 + 0.1, P0 - 1.4


def t1(vol: float = 1_300_000) -> Bar:
    return (P0, H1, L1, L1 + 0.15, vol)


def frame(bars: list[Bar], start: str = "2024-01-01") -> pd.DataFrame:
    return pd.DataFrame(bars, columns=["open", "high", "low", "close", "volume"], index=pd.bdate_range(start, periods=len(bars), name="date"), dtype=float)


def engine_of(df: pd.DataFrame, cfg: LtsrConfig = CFG, ranges: list | None = None) -> en.Engine:
    ind = add_indicators(df)
    return run_ltsr(SimpleNamespace(df=ind, swings=find_swings(ind), ranges=ranges or [], events=[], cfg=Config()), cfg)


def run(*after: Bar, cfg: LtsrConfig = CFG, ranges: list | None = None) -> en.Engine:
    return engine_of(frame([*PREFIX, T0, *after]), cfg, ranges)


def path(p: en.Pattern) -> list[str]:
    return [t.state.value for t in p.history]


def bar(c: float, *, o: float | None = None, h: float | None = None, lo: float | None = None, v: float = 600_000) -> Bar:
    o = c if o is None else o
    return (o, max(o, c) + 0.1 if h is None else h, min(o, c) - 0.1 if lo is None else lo, c, v)


def flat(n: int, c: float, v: float = 700_000) -> list[Bar]:
    return [bar(c + 0.02 * (k % 2), o=c, h=c + 0.3, lo=c - 0.3, v=v) for k in range(n)]


QUICK = bar(P0 + 0.5, o=L1 + 0.2, h=P0 + 0.6, lo=L1 + 0.1, v=1_600_000)            # một phiên vượt đỉnh phiên bán mạnh
BOUNCE = bar(L1 + 0.95, o=L1 + 0.2, h=L1 + 1.0, lo=L1 + 0.1, v=1_250_000)           # hồi hơn nửa biên độ, đóng cửa gần đỉnh
# Hồi lên với khối lượng chưa đủ là phiên tăng mạnh (dưới 1,3 lần phiên Test) rồi bán mạnh, đáy vẫn trên mọi hỗ trợ đã biết
INSIDE = [bar(P0 + 0.8, o=P0, v=560_000), (P0 + 0.8, P0 + 0.85, P0 - 0.1, P0, 1_300_000)]
RANGE = TradingRange(1, 20, pd.Timestamp("2024-02-01"), 90, pd.Timestamp("2024-05-01"), 60, pd.Timestamp("2024-04-01"), support=P0 - 0.6, resistance=P0 + 6, atr_at_confirm=1.0)


def test_phien_test_la_ung_vien_chua_ket_luan():
    e = run()
    p = e.current()
    assert p.state == State.LOW_VOLUME_TEST and path(p) == ["CONTRACTION", "LOW_VOLUME_TEST"]
    assert p.t0 == len(PREFIX) and p.confirmation == en.UNCONFIRMED and p.context == en.DOWNTREND
    assert p.t0_info["vol_ratio"] <= 0.70 and p.t0_info["spread_atr"] <= 0.8
    assert e.invalid_level(p) is None


def test_phien_test_sau_ba_phien_khoi_luong_lon():
    """Ca VIB 23–28/12/2026: khối lượng 0,69 lần TB20, phiên thu hẹp gần nhất cách 4 phiên, xác nhận dạng chữ V không qua kiểm tra lại."""
    busy = [bar(P0 + 0.1 * (k % 2), o=P0, h=P0 + 0.45, lo=P0 - 0.35, v=v) for k, v in enumerate((1_800_000, 2_100_000, 1_300_000))]
    df = frame([*PREFIX, *busy, (*T0[:4], 785_000.0), t1(1_900_000), BOUNCE, (*QUICK[:4], 2_400_000.0)])
    e = engine_of(df)
    p, k = e.patterns[0], len(PREFIX) + len(busy)
    assert p.t0 == k and 0.65 < p.t0_info["vol_ratio"] <= 0.70
    assert e.contraction(k - 4) is not None and all(e.contraction(i) is None for i in range(k - 3, k + 1))
    assert path(p) == ["CONTRACTION", "LOW_VOLUME_TEST", "SELL_OFF", "REJECTION", "CONFIRMED"] and p.confirmation == en.V_REVERSAL
    for old in ({"t0_vol_ma": 0.65}, {"contraction_memory": 3}):              # nới một ngưỡng là chưa đủ
        assert not engine_of(df, replace(CFG, **old)).patterns


def test_1_test_roi_tang_ngay_thi_het_han_khong_co_sell_off():
    e = run(*(bar(P0 + 0.4 * k, o=P0 + 0.4 * (k - 1), v=900_000) for k in range(1, 7)))
    p = e.patterns[0]
    assert p.state == State.EXPIRED and p.cause == en.TIMEOUT and p.t1 is None


RALLY = bar(P0 + 0.7, o=P0 - 0.05, h=P0 + 0.75, lo=P0 - 0.1, v=900_000)          # khối lượng 2 lần, biên độ gần 1,9 lần phiên Test


def test_phien_tang_manh_sau_test_lam_mau_hinh_het_hieu_luc():
    """Ca CTD 23–28/12/2026: phiên giảm đứng sau phiên tăng mạnh không phải phiên bán mạnh."""
    drop = bar(P0 - 0.6, o=P0 + 0.6, v=1_300_000)
    p = run(RALLY, drop, *flat(3, P0)).patterns[0]
    assert path(p) == ["CONTRACTION", "LOW_VOLUME_TEST", "EXPIRED"] and p.cause == en.RALLIED and p.t1 is None and p.end_idx == p.t0 + 1
    # Phiên tăng nhẹ (khối lượng hoặc biên độ chưa đủ) thì phiên bán mạnh sau đó vẫn được nhận
    for mild in (bar(P0 + 0.2, o=P0 - 0.05, v=900_000), (*RALLY[:4], 500_000.0)):
        assert run(mild, drop).patterns[0].t1 is not None
    # Phiên tăng mạnh sau phiên bán mạnh là lực cầu quay lại, không hủy mẫu hình
    assert run(t1(), QUICK).patterns[0].state == State.CONFIRMED


def test_het_hieu_luc_truoc_phien_ban_manh_thi_khong_hien_gi():
    from wyckoff.ltsr.view import build_ltsr, scan_fields

    for e in (run(RALLY), run(*flat(CFG.t1_window + 1, P0))):                      # phiên tăng mạnh, và quá hạn chờ phiên bán mạnh
        assert e.patterns[0].state == State.EXPIRED and e.patterns[0].t1 is None   # engine vẫn giữ lịch sử
        view, row = build_ltsr(e), scan_fields(e)
        assert all(x["id"] != f"LTSR-{e.b.index[e.patterns[0].t0]:%Y%m%d}" for x in filter(None, [view["current"], *view["past"]]))
        assert "T" not in [x["mark"] for x in (view["current"] or {"events": []})["events"]] and row["ltsr_state"] in (None, "CONTRACTION")
    assert build_ltsr(run())["current"]["state"] == "LOW_VOLUME_TEST"              # còn đang chờ thì vẫn hiện


def test_chi_hien_mau_hinh_da_xac_nhan():
    from wyckoff.ltsr.alerts import symbol_events
    from wyckoff.ltsr.view import build_ltsr, scan_fields

    e = run(t1(), bar(L1 - 1.8, o=L1 - 0.8, v=1_600_000))
    view = build_ltsr(e)
    assert e.patterns[0].state == State.FAILED and (view["current"] or {}).get("state") != "FAILED" and view["past"] == []
    assert view["hidden"] == "Không hiện 1 lần thất bại của mã này."
    # Lọc cổ phiếu và chuông vẫn biết lần thất bại của phiên này
    assert scan_fields(e)["ltsr_state"] == "FAILED" and [x["state"] for x in symbol_events("HPG", view)] == ["FAILED"]
    later = build_ltsr(run(t1(), bar(L1 - 1.8, o=L1 - 0.8, v=1_600_000), bar(L1 - 1.7, o=L1 - 1.8, v=900_000)))
    assert later["just_failed"] == [] and later["hidden"]
    ok = build_ltsr(run(t1(), QUICK))
    assert ok["current"]["state"] == "CONFIRMED" and ok["hidden"] is None
    # Xác nhận rồi thất bại thì cũng không hiện, câu đếm ghi rõ
    fall = [bar(P0 + 0.4 - 0.8 * k, o=P0 + 0.5 - 0.8 * (k - 1), v=900_000) for k in range(1, 5)]
    broken = build_ltsr(run(t1(), QUICK, *fall))
    assert broken["past"] == [] and "sau khi đã xác nhận" in broken["hidden"]


def test_chi_hien_phien_test_cuoi():
    from wyckoff.ltsr.view import build_ltsr

    lower = (P0 - 0.05, P0 + 0.1, P0 - 0.25, P0 - 0.1, 400_000)
    e = run(lower, t1())
    p = e.patterns[0]
    assert path(p).count("LOW_VOLUME_TEST") == 2 and p.t0 == len(PREFIX) + 1
    view = build_ltsr(e)["current"]
    tests = [x for x in view["events"] if x["mark"] == "T"]
    assert [x["date"] for x in tests] == [f"{e.b.index[p.t0]:%Y-%m-%d}"] and tests[0]["reason"].startswith("Khối lượng")


def test_2_va_11_v_reversal_khong_can_retest():
    e = run(t1(), QUICK)
    p = e.patterns[0]
    assert path(p) == ["CONTRACTION", "LOW_VOLUME_TEST", "SELL_OFF", "REJECTION", "CONFIRMED"]
    assert p.confirmation == en.V_REVERSAL and p.retest is None and p.rejection_kind == en.ACTIVE
    q = quality(e, p, p.confirmed)
    assert q["profile"] == "v_reversal" and "retest" not in {x["key"] for x in q["parts"]} and sum(x["max"] for x in q["parts"]) == 100


def test_3_tiep_tuc_breakdown():
    e = run(t1(), bar(L1 - 0.8, o=L1 + 0.1, v=1_500_000), bar(L1 - 1.8, o=L1 - 0.8, v=1_600_000))
    p = e.patterns[0]
    assert p.state == State.FAILED and p.cause == en.BREAKDOWN and p.confirmed is None
    assert p.last.close < e.invalid_level(p)


def test_4_sell_off_duoi_ma20_nhung_lon_hon_t0_van_duoc_nhan():
    e = run(t1(700_000))
    p = e.patterns[0]
    assert p.state == State.SELL_OFF and p.t1_info["vol_ratio"] < 1 and p.t1_info["vol_t0"] >= CFG.t1_vol_t0
    assert not next(c for c in p.t1_info["checks"] if c.key == "volume_ma").met
    assert run(t1(560_000)).patterns[0].state == State.LOW_VOLUME_TEST          # 1,24 lần phiên Test: chưa đủ


def test_5_shakeout_xuyen_ho_tro_roi_reclaim():
    e = run(t1(1_500_000), QUICK, ranges=[RANGE])
    p = e.patterns[0]
    assert p.support_kind == "range" and p.support == RANGE.support and p.t1_info["kind"] == en.HIGH_VOLUME and p.undercut
    assert p.reclaim == p.t1 + 1 and p.state == State.CONFIRMED


def test_6_sell_off_khong_xuyen_ho_tro():
    p = run(*INSIDE).patterns[0]
    assert p.t1_info["kind"] == en.INTERNAL and not p.undercut and p.t1_info["lost_level"] is None


def test_7_passive_rejection():
    e = run(t1(), *flat(3, L1 + 0.45, 600_000))
    p = e.patterns[0]
    assert p.state == State.REJECTION and p.rejection_kind == en.PASSIVE and p.rejection == p.t1 + 3


def test_8_active_rejection():
    p = run(t1(), BOUNCE).patterns[0]
    assert p.state == State.REJECTION and p.rejection_kind == en.ACTIVE and p.rejection == p.t1 + 1 and p.confirmed is None


def test_9_retest_day_cao_hon_roi_xac_nhan():
    e = run(t1(), BOUNCE, bar(L1 + 0.6, o=L1 + 0.8, h=L1 + 0.85, lo=L1 + 0.2, v=600_000), bar(P0 + 0.3, o=L1 + 0.6, v=1_200_000), ranges=[RANGE])
    p = e.patterns[0]
    assert path(p)[-2:] == ["RETEST", "CONFIRMED"] and p.retest_kind == en.HIGHER_LOW and p.confirmation == en.WITH_RETEST
    assert e.b.v[p.retest] > e.b.v[p.t0]                    # không bắt buộc thấp hơn phiên Test


def test_10_retest_day_thap_hon_nhe_roi_lay_lai():
    dip = bar(L1 - 0.1, o=L1 + 0.6, h=L1 + 0.65, lo=L1 - 0.2, v=700_000)
    e = run(t1(), BOUNCE, dip)
    assert e.patterns[0].state == State.REJECTION           # chưa lấy lại thì chưa ghi nhận
    p = run(t1(), BOUNCE, dip, bar(L1 + 0.3, o=L1 - 0.05, v=650_000)).patterns[0]
    assert p.state == State.RETEST and p.retest_kind == en.LOWER_LOW
    assert p.last.event_idx == p.t1 + 2 and p.last.detected_idx == p.t1 + 3      # ngày sự kiện khác ngày phát hiện


def test_12_retest_that_bai():
    e = run(t1(), BOUNCE, bar(L1 + 0.6, o=L1 + 0.8, h=L1 + 0.85, lo=L1 + 0.2, v=600_000), bar(L1 - 1.6, o=L1 + 0.4, v=1_000_000))
    p = e.patterns[0]
    assert State.RETEST.value in path(p) and p.state == State.FAILED and p.cause == en.FAILED_RETEST


def test_nguon_cung_quay_lai_sau_tu_choi():
    # Phiên giảm rộng, khối lượng lớn hơn phiên bán mạnh, chưa thủng đáy
    p = run(t1(), BOUNCE, (L1 + 1.4, L1 + 1.45, L1 + 0.02, L1 + 0.1, 1_800_000)).patterns[0]
    assert p.state == State.FAILED and p.cause == en.SUPPLY_RETURNED


def test_khong_lay_lai_ho_tro():
    high = replace(RANGE, support=P0 - 0.3)
    p = run(t1(), *flat(12, L1 + 0.4, 600_000), ranges=[high]).patterns[0]
    assert p.state == State.FAILED and p.cause in (en.NO_DEMAND, en.FAILED_RECLAIM) and p.reclaim is None


def test_13_khoi_luong_bang_0_khong_phai_can_cung():
    zero = (P0, P0 + 0.2, P0 - 0.25, P0 - 0.05, 0.0)
    e = engine_of(frame([*PREFIX, zero]))
    assert not e.patterns and e.data_problem()
    dead = run(t1(), zero, zero, zero).patterns[0]
    assert dead.state == State.INVALID_DATA
    from wyckoff.ltsr.view import build_ltsr, pattern_view
    again = run(t1(), zero, zero, zero, bar(P0 - 1.2), bar(P0 - 1.2))                   # giá khớp lại: vẫn dựng được khối hiển thị
    assert pattern_view(again, again.patterns[0])["absorption"] == [] and build_ltsr(again)["past"] == []
    assert build_ltsr(again)["hidden"] == "Không hiện 1 lần thiếu dữ liệu của mã này."
    assert "khối lượng" in engine_of(frame([(o, h, lo, c, 0.0) for o, h, lo, c, _ in PREFIX])).data_problem()
    nan = frame([*PREFIX, T0])
    nan.iloc[-1, 4] = np.nan
    assert not engine_of(nan).patterns


def test_phien_hong_giua_chung_khong_lam_hong_so_do():
    from wyckoff.ltsr.view import build_ltsr
    # Giá 0 và khối lượng 0 ở vài phiên, như có thật trong cache/
    for bad in ((0.0, 0.0, 0.0, 0.0, 0.0), (P0, P0, P0, P0, np.nan)):
        e = run(t1(), bad, BOUNCE, bad, bar(P0 + 0.5, o=L1 + 0.9, v=1_900_000))
        p = e.patterns[0]
        assert p.bad_bars == 2 and p.confirmed == p.t1 + 4 and e.metrics(p, e.b.n - 1)["extension_atr"] == 0
        assert build_ltsr(e)["current"]["score"] > 0
    df = market(3)
    rng = np.random.default_rng(1)
    k = rng.choice(np.arange(80, len(df)), 25, replace=False)
    df.iloc[k[:12]] = 0.0
    df.iloc[k[12:], 4] = 0.0
    full = run_ltsr(analyze(df, Config()), CFG)
    cut = run_ltsr(analyze(df.iloc[:301], Config()), CFG)
    assert signature(cut, 300) == signature(full, 300)


def test_dong_cua_ngoai_bien_do():
    x = L1 + 0.15
    e = run((P0, x, x, x, 1_300_000), BOUNCE)            # cao = thấp = đóng cửa, mở cửa ở trên: biên độ thật khác 0
    p = e.patterns[0]
    assert p.t1 is not None and e.b.spread[p.t1] == pytest.approx(P0 - x) and np.isfinite(quality(e, p, e.b.n - 1)["total"])


def test_ma_sach_dung_atr_va_tb_khoi_luong_cua_pipeline():
    res = analyze(market(4), Config())
    b = run_ltsr(res, CFG).b
    np.testing.assert_allclose(b.atr[60:], res.df["atr_ref"].to_numpy()[60:])
    np.testing.assert_allclose(b.vma[60:], res.df["vol_ma"].to_numpy()[60:])


def test_high_bang_low_va_atr_bang_0():
    assert not engine_of(frame([*PREFIX, (P0, P0, P0, P0, 300_000)])).patterns
    still = engine_of(frame([(10.0, 10.0, 10.0, 10.0, 1000.0)] * 100))
    assert not still.patterns and "ATR" in still.data_problem()


def test_thieu_lich_su():
    e = engine_of(frame([*PREFIX, T0][-40:]))
    assert not e.patterns and "ít nhất 60" in e.data_problem()


def test_14_gap_giam():
    gap = (P0 - 0.9, P0 - 0.85, P0 - 1.5, P0 - 1.4, 1_200_000)
    p = run(gap).patterns[0]
    assert p.t1_info["kind"] == en.GAP_DOWN and p.t1_info["gap_atr"] >= CFG.gap_atr
    assert p.t1_info["intraday_atr"] < p.t1_info["spread_atr"]                    # tách phần gap và phần trong phiên


def test_15_giam_san_nhieu_phien_khong_thanh_tin_hieu_dao_chieu():
    bars, c = [], P0
    for _ in range(6):
        c *= 0.93
        bars.append((c, c, c, c, 90_000))                    # khóa sàn, High = Low, gần như không khớp
    e = run(*bars)
    assert all(p.confirmed is None and p.rejection is None for p in e.patterns) and len(e.patterns) == 1
    e = run(t1(), *[(x, x, x, x, 90_000) for x in (L1 * 0.94, L1 * 0.88, L1 * 0.82)])
    assert e.patterns[0].state == State.FAILED and e.patterns[0].cause == en.BREAKDOWN


def test_16_het_han_khi_khong_co_xac_nhan():
    e = run(*INSIDE, *(bar(P0 + 0.25, h=P0 + 0.4, lo=P0 + 0.05, v=600_000) for _ in range(22)))
    p = e.patterns[0]
    assert p.state == State.EXPIRED and p.cause == en.TIMEOUT and p.end_idx == p.t1 + CFG.max_sessions


def test_sau_xac_nhan_van_ghi_that_bai_va_giu_lich_su():
    fall = [bar(P0 + 0.4 - 0.8 * k, o=P0 + 0.5 - 0.8 * (k - 1), v=900_000) for k in range(1, 5)]
    p = run(t1(), QUICK, *fall).patterns[0]
    assert path(p)[-2:] == ["CONFIRMED", "FAILED"] and p.confirmation == en.V_REVERSAL and p.last.detected_idx > p.confirmed


def test_ngung_giao_dich_dai_va_gia_nhay():
    df = frame([*PREFIX, T0, t1(), BOUNCE])
    late = df.index.tolist()
    late[-1] = late[-1] + pd.Timedelta(days=40)
    df.index = pd.DatetimeIndex(late)
    assert engine_of(df).patterns[0].state == State.INVALID_DATA
    assert run(t1(), bar(L1 / 2)).patterns[0].state == State.INVALID_DATA         # chia tách chưa điều chỉnh


def test_diem_khong_tu_doi_trang_thai_va_cong_du_100():
    assert sum(WEIGHTS.values()) == 100 and max(WEIGHTS, key=WEIGHTS.get) == "follow_through"
    e = run(t1(), BOUNCE)
    q = quality(e, e.patterns[0], e.b.n - 1)
    assert q["total"] == round(sum(x["points"] for x in q["parts"])) and all(0 <= x["points"] <= x["max"] for x in q["parts"])
    assert e.patterns[0].state == State.REJECTION


def test_moi_lan_chuyen_trang_thai_luu_du_thong_tin():
    p = run(t1(), BOUNCE).patterns[0]
    for a, b in zip(p.history, p.history[1:]):
        assert b.prev == a.state and b.event_idx <= b.detected_idx and b.detected_idx >= a.detected_idx and b.reason
    assert p.reached(State.SELL_OFF).invalid_level is not None


def test_cau_hinh_khoa_sai_va_phien_ban():
    with pytest.raises(ValueError):
        build_config({"khong_co": 1})
    assert build_config({"t0_vol_ma": 0.6}).version != CFG.version == load_ltsr_config().version


def test_khong_doi_engine_id():
    from wyckoff.scanner import _ENGINE_FILES
    from pathlib import Path
    root = Path(en.__file__).resolve().parents[1]
    files = {p for g in _ENGINE_FILES for p in root.glob(g)}
    assert not any("ltsr" in str(p.relative_to(root)) for p in files) and engine_id(Config())


# ------------------------------------------------------------------ không look-ahead, không repaint, không trùng

def market(seed: int, n: int = 420) -> pd.DataFrame:
    """Chuỗi ngẫu nhiên có cụm biến động và khối lượng co giãn, đủ để sinh nhiều mẫu hình ở mọi trạng thái."""
    rng = np.random.default_rng(seed)
    c, out = 30.0, []
    level = 1.0
    for i in range(n):
        level = max(0.25, 0.85 * level + 0.15 * rng.gamma(2, 0.5))
        o = c * (1 + rng.normal(0, 0.003))
        c = max(3.0, o * (1 + rng.normal(-0.0005, 0.016) * np.sqrt(level)))
        w = abs(rng.normal(0, 0.006, 2)) * np.sqrt(level)
        out.append((o, max(o, c) * (1 + w[0]), min(o, c) * (1 - w[1]), c, 1e6 * level * rng.uniform(0.5, 1.6)))
    return frame(out, "2022-01-03")


def signature(e: en.Engine, upto: int) -> list:
    """Mọi lần chuyển trạng thái đã biết tới phiên `upto`, kèm điểm và mức vô hiệu lúc đó."""
    # Mẫu hình chỉ tính từ khi có phiên Test: đoạn thu hẹp chưa có phiên Test không vào lịch sử
    return [(p.pid, t) for p in e.patterns if p.reached(State.LOW_VOLUME_TEST).detected_idx <= upto for t in p.history if t.detected_idx <= upto]


def test_17_18_19_cat_du_lieu_cho_cung_ket_qua():
    seen = set()
    for seed in range(3):
        df = market(seed)
        full = run_ltsr(analyze(df, Config()), CFG)
        seen |= {t.state for p in full.patterns for t in p.history}
        for k in range(90, len(df), 11):
            cut = run_ltsr(analyze(df.iloc[:k + 1], Config()), CFG)
            assert signature(cut, k) == signature(full, k), (seed, k)
    assert {State.LOW_VOLUME_TEST, State.SELL_OFF, State.REJECTION, State.CONFIRMED, State.FAILED, State.EXPIRED} <= seen


def test_19_chay_tung_phien_giong_chay_ca_chuoi():
    result = analyze(market(7), Config())
    a, b = en.Engine(result, CFG), run_ltsr(result, CFG)
    for i in range(len(result.df)):
        a.step(i)
    assert signature(a, 10**6) == signature(b, 10**6)


def test_18_du_lieu_ve_sau_khong_doi_qua_khu():
    df = market(1)
    before = run_ltsr(analyze(df, Config()), CFG)
    broken = df.copy()
    broken.iloc[300:, :4] *= 1.15
    broken.iloc[300:, 4] *= 7
    assert signature(run_ltsr(analyze(broken, Config()), CFG), 299) == signature(before, 299)


def test_20_khong_trung_mau_hinh():
    for seed in range(4):
        e = run_ltsr(analyze(market(seed), Config()), CFG)
        ids = [p.pid for p in e.patterns]
        sells = [p.t1 for p in e.patterns if p.t1 is not None]
        assert len(ids) == len(set(ids)) and len(sells) == len(set(sells))
        for p in e.patterns:                                  # xác nhận không gắn ngược về ngày T0, T1
            if p.confirmed is not None:
                t = p.reached(State.CONFIRMED)
                assert t.event_idx == t.detected_idx == p.confirmed > p.t1 > p.t0


# ------------------------------------------------------------------ hiển thị

def test_view_du_phan_va_khong_khuyen_nghi():
    import json
    import re

    from wyckoff.ltsr.view import build_ltsr, pattern_view, scan_fields
    cases = [run(), run(t1()), run(t1(), BOUNCE), run(t1(), QUICK), run(*INSIDE)]
    for e in cases:
        v = build_ltsr(e)
        text = json.dumps(v, ensure_ascii=False, allow_nan=False)
        assert not re.search(r"nên mua|nên bán|khuyến nghị|tạo lập|gom hàng|xác suất thắng", text, re.I)
        c = v["current"]
        assert c["score"] == round(sum(x["points"] for x in c["score_parts"])) and len(c["checklist"]) == 6
        row = scan_fields(e)
        assert row["ltsr_state"] == c["state"] and row["ltsr_score"] == c["score"] and row["ltsr"]["v"] == CFG.version
        json.dumps(row, allow_nan=False)
    assert build_ltsr(cases[1])["current"]["effort"][1]["kind"] == "pending"         # chưa có phiên sau thì chưa kết luận
    v = build_ltsr(cases[3])["current"]
    assert next(x for x in v["checklist"] if x["key"] == "RETEST")["status"] == "skipped"
    assert v["effort"][1]["kind"] == "absorption" and v["effort"][-1]["kind"] == "demand"
    failed = run(t1(), bar(L1 - 1.8, o=L1 - 0.8, v=1_600_000))
    assert pattern_view(failed, failed.patterns[0])["effort"][1]["kind"] == "supply"


def test_view_du_lieu_xau():
    from wyckoff.ltsr.view import build_ltsr, scan_fields
    e = engine_of(frame([*PREFIX, T0][-40:]))
    v = build_ltsr(e)
    assert not v["data"]["ok"] and v["current"] is None and scan_fields(e)["ltsr_state"] is None


def test_view_moi_mau_hinh_tren_chuoi_ngau_nhien():
    import json

    from wyckoff.ltsr.view import build_ltsr, pattern_view
    for seed in range(3):
        e = run_ltsr(analyze(market(seed), Config()), CFG)
        json.dumps([build_ltsr(e), [pattern_view(e, p) for p in e.patterns]], allow_nan=False)
