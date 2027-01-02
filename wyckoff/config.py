"""Cấu hình tập trung. Mọi ngưỡng định lượng đều nằm ở đây (override bằng YAML)."""
from __future__ import annotations

from dataclasses import MISSING, dataclass, field, fields, is_dataclass
from pathlib import Path
from typing import Any, TypeVar

import yaml

T = TypeVar("T")


@dataclass(frozen=True)
class DataConfig:
    offline: bool = False               # chỉ đọc CSV đã đồng bộ, không gọi nguồn dữ liệu (server, docs/deploy.md)
    provider: str = "vnstock"           # vnstock | dnse (DNSE Open API trực tiếp, #46; config/v3.yaml dùng dnse)
    vnstock_fallback: bool = True       # provider dnse: DNSE lỗi thì thử vnstock nếu máy có cài
    source: str = "DNSE"                # nguồn vnstock 6 (Open API công ty chứng khoán, cần khóa)
    fallback_sources: tuple[str, ...] = ("SSI",)  # thử thêm khi nguồn chính thiếu lịch sử
    exchange: str = "HOSE"              # quyết định bước giá (tick)
    coverage_tolerance_days: int = 15   # dữ liệu bắt đầu muộn hơn start quá 15 ngày => coi là thiếu
    chunk_days: int = 365               # cỡ mỗi đoạn khi tải chia nhỏ theo năm
    warmup_bars: int = 120              # tải thêm ~120 phiên trước start để khởi động chỉ báo
    price_limit: float = 0.07           # biên độ sàn: HOSE 7%, HNX 10%, UPCoM 15%
    limit_tolerance: float = 0.005      # dung sai làm tròn bước giá
    overlap_days: int = 10              # số ngày chồng lấn khi cập nhật cache
    adjust_check_tolerance: float = 0.001  # lệch close > 0.1% ở vùng chồng lấn => giá đã bị điều chỉnh lại
    market_close_hour: int = 15         # trước 15:00 bỏ nến hôm nay (chưa hoàn tất)
    timezone: str = "Asia/Ho_Chi_Minh"


@dataclass(frozen=True)
class IndicatorConfig:
    atr_period: int = 14
    vol_ma_period: int = 20
    sma_period: int = 50
    ema_fast: int = 9                 # EMA Cross trên biểu đồ, chỉ để tham khảo, không dùng trong phân loại
    ema_slow: int = 21
    ratio_decimals: int = 2           # so ngưỡng trên vol_ratio/spread_atr/close_pos đã làm tròn 2 chữ số


@dataclass(frozen=True)
class SwingConfig:
    left: int = 5
    right: int = 5          # pivot chỉ được xác nhận sau `right` phiên


@dataclass(frozen=True)
class RangeConfig:
    max_height_atr: float = 6.0       # (resistance - support) <= k * ATR
    min_bars: int = 20
    min_swing_highs: int = 2
    min_swing_lows: int = 2
    max_slope_atr: float = 0.1        # |độ dốc hồi quy close| / ATR mỗi phiên
    close_tolerance_atr: float = 0.5  # close trong range được phép lệch khỏi biên tối đa 0.5 ATR
    exit_atr: float = 0.5             # thoát range: close ngoài biên > 0.5 ATR ...
    exit_bars: int = 3                # ... trong 3 phiên liên tiếp
    # Thoát nông chờ xác nhận (16/11/2026, v3: 10 phiên): đủ `exit_bars` phiên ngoài biên mà chưa close nào vượt biên quá
    # `shallow_exit_atr` ATR thì chờ tối đa `shallow_exit_wait` phiên; close quay lại trong range thì không thoát (Spring / UT)
    shallow_exit_wait: int = 0        # 0 = tắt: thoát ngay khi đủ exit_bars như cũ
    shallow_exit_atr: float = 1.5     # close vượt biên từ 1,5 ATR là thoát sâu: xác nhận ngay
    # Phủ định cú thoát sâu (19/11/2026, v3: bật; chỉ có tác dụng khi shallow_exit_wait > 0): phiên thoát sâu chờ phiên sau;
    # phiên sau là phiên cầu (cung với thoát lên) lấy lại toàn bộ thân nến thoát (close >= open phiên thoát, hoặc khóa trần;
    # đối xứng với thoát lên) thì cú thoát sâu được tính như thoát nông, range chờ lấy lại như trên
    deep_exit_negation: bool = False  # False = tắt: thoát sâu xác nhận ngay như cũ
    negation_min_vol_ratio: float = 1.5   # phiên phủ định: volume >= 1,5 x TB20 ...
    negation_close_pos: float = 0.7       # ... close ở 70% trên của biên độ phiên (thoát lên: 30% dưới)
    max_lookback: int = 250
    # Gộp range sau cú thoát thất bại (31/12/2026, v3: bật): range mới mở ngay sau một range vừa thoát mà giá đã trở lại range cũ
    # thì là cùng một cấu trúc; biên lấy lại từ đầu range cũ (docs/stage-definitions.md#gộp-range-sau-cú-thoát-thất-bại)
    merge_failed_exit: bool = False          # False = tắt: range mới chỉ tính từ sau cú thoát như cũ
    merge_max_gap: int = 20                  # range mới bắt đầu cách phiên cuối của range cũ tối đa 20 phiên
    merge_min_inside: float = 0.5            # >= 50% số close của `min_bars` phiên cuối tới phiên xác nhận nằm trong biên range cũ
    merge_max_height_atr: float = 8.0        # range gộp cao tối đa 8 ATR (ATR lớn hơn giữa lúc xác nhận range cũ và phiên t)
    # Neo range vào nhịp phản ứng tự động (31/12/2026, v3: bật): biên gồm cả đáy (đỉnh) của xu hướng trước, nơi mở ra phản ứng tới
    # biên đối diện (docs/stage-definitions.md#neo-range-vào-nhịp-phản-ứng-tự-động)
    anchor_reaction: bool = False            # False = tắt: biên chỉ lấy từ cửa sổ swing như cũ
    anchor_max_bars: int = 30                # đáy (đỉnh) neo cách swing đầu của cửa sổ tối đa 30 phiên
    anchor_trend_bars: int = 60              # và là close thấp nhất (cao nhất) của 60 phiên tới nó
    anchor_max_height_atr: float = 8.0       # range sau khi neo cao tối đa 8 ATR tại phiên xác nhận
    # Bối cảnh range: lợi suất `context_lookback` phiên trước phiên bắt đầu range
    context_lookback: int = 120
    after_decline_max_return: float = -0.15  # <= -15% -> "sau nhịp giảm"
    after_rise_min_return: float = 0.30      # >= +30% -> "sau nhịp tăng"; còn lại "trung tính"
    anchor_sc_ar: bool = False               # H4b: AR xác nhận -> mở range support = đáy SC, resistance = đỉnh AR
    pivot_source: str = "high_low"           # biên range lấy từ pivot của: high_low | close (config/v3.yaml, dashboard)
    # H9 (docs/h9-preregistration.md): điều kiện hình thành range chặt hơn; mặc định tắt để giữ hành vi cũ
    min_boundary_touches: int = 0            # H9a: số swing tối thiểu ở mỗi biên (0 = không xét; H9 dùng 3)
    touch_tolerance_atr: float = 0.5         # swing tính là chạm biên khi cách biên không quá 0,5 ATR
    contraction_lookback: int = 0            # H9b: so với đoạn bao nhiêu phiên trước range (0 = không xét; H9 dùng 60)
    contraction_max_atr_ratio: float = 0.8   # H9b: ATR lúc xác nhận <= 0,8 x ATR trung bình của đoạn trước range
    # #52 (docs/stage-definitions.md#biên-trading-range): pivot = biên là swing cao/thấp nhất của cửa sổ (hành vi cũ);
    # structural = Structural Boundary, biên là High cao nhất và Low thấp nhất của mọi phiên trong cửa sổ;
    # close = close cao nhất và thấp nhất của mọi phiên trong cửa sổ (râu ngoài biên là cú xuyên bị từ chối);
    # close_support = support theo close thấp nhất, resistance theo High cao nhất;
    # cluster = support như close_support, resistance là vùng High cao nhất được chạm từ 2 lần tách biệt (bỏ râu đơn lẻ)
    boundary: str = "pivot"
    cluster_min_gap: int = 5                 # boundary cluster: hai lần chạm cách nhau tối thiểu 5 phiên; sai số touch_tolerance_atr
    acceptance_quantile: float = 0.2         # Acceptance Boundary (chỉ ghi nhận): phân vị 20% và 80% của close trong range


PIVOT_SOURCES = ("close", "high_low")
RANGE_BOUNDARIES = ("pivot", "structural", "close", "close_support", "cluster")


@dataclass(frozen=True)
class SellingClimaxConfig:
    min_vol_ratio: float = 2.0        # volume > 2 x TB20
    min_spread_atr: float = 1.5       # biên độ > 1.5 x ATR
    min_close_pos: float = 0.5        # đóng cửa ở nửa trên nến (xa đáy)
    trend_lookback: int = 60
    min_decline: float = 0.15         # giảm >= 15% từ close cao nhất 60 phiên
    require_below_sma: bool = True    # close < SMA50
    lowest_low_lookback: int = 60     # low là thấp nhất 60 phiên
    cooldown_bars: int = 10           # bỏ SC trùng trong 10 phiên trừ khi tạo đáy thấp hơn
    zone_bars: int = 2                # nến climax đóng cửa thấp vẫn là SC nếu trong 2 phiên sau
                                      # có phiên đóng cửa > điểm giữa nến climax
    zone_undercut_atr: float = 0.0    # H4a: trong các phiên đó được thủng đáy climax tối đa k ATR (climax hai phiên)
    spread_measure: str = "true_range"  # "true_range" (tính cả gap) hoặc "range" (high - low)
    # Dạng Việt Nam: chuỗi giảm sàn rồi phiên rút chân
    floor_chain_min_days: int = 3     # >= 3 phiên giảm sàn ...
    floor_chain_window: int = 10      # ... trong 10 phiên trước phiên rút chân
    # SC thất bại
    fail_atr: float = 0.5             # close < đáy SC - 0.5 ATR ...
    fail_window: int = 30             # ... trong 30 phiên sau xác nhận ...
    ar_min_atr: float = 3.0           # ... và trước khi có AR (close cao nhất >= đáy SC + 3 ATR)


@dataclass(frozen=True)
class SpringConfig:
    min_penetration_atr: float = 0.1  # low < support - max(0.1 ATR, min_penetration_ticks tick)
    min_penetration_ticks: int = 1
    max_recovery_bars: int = 3        # phiên hồi trong tối đa 3 phiên (tính cả phiên thủng)
    recovery_min_ticks: int = 1       # phiên hồi: close >= support + 1 tick ...
    recovery_min_close_pos: float = 0.5  # ... và close_pos >= 0.5
    min_bars_after_confirm: int = 5   # phiên thủng cách phiên xác nhận range >= 5 phiên
    merge_bars: int = 10              # Spring mới cách Spring trước < 10 phiên: chỉ giữ nếu đáy thấp hơn
    max_vol_ratio: float = 1.0        # mọi phiên thủng có volume < 1.0 x TB20 => Spring volume thấp
    # Volume >= max_vol_ratio => Shakeout, chỉ xác nhận khi có Test:
    test_window: int = 15             # Test trong 15 phiên sau phiên hồi
    test_vol_factor: float = 0.6      # volume Test < 0.6 x volume phiên shakeout
    test_proximity_atr: float = 0.1   # low Test <= support + 0.1 ATR (quay về vùng support)
    # Mặc định không lọc theo bối cảnh (nhãn vẫn được ghi; LLM đánh giá bối cảnh ở giai đoạn 2)
    allowed_contexts: tuple[str, ...] = ("sau nhịp giảm", "trung tính", "sau nhịp tăng", "chưa rõ")


@dataclass(frozen=True)
class SOSConfig:
    min_breakout_atr: float = 0.2     # close > resistance + 0.2 ATR
    min_spread_atr: float = 1.2
    min_vol_ratio: float = 1.5
    min_close_pos: float = 0.7
    # H5 (quy chuẩn 04/11/2026 mục 4.7): same_bar = xác nhận ngay phiên breakout (v2);
    # follow_through = chờ <= follow_through_bars phiên: close < resistance -> thất bại, close > high phiên breakout -> xác nhận,
    # giữ >= resistance đủ số phiên -> xác nhận; locked_follow_through = chỉ phiên khóa trần cần follow-through.
    confirm_mode: str = "same_bar"
    follow_through_bars: int = 3


SOS_CONFIRM_MODES = ("same_bar", "follow_through", "locked_follow_through")


@dataclass(frozen=True)
class PSConfig:
    lookback: int = 40                # tìm trong 40 phiên trước SC (lấy phiên gần SC nhất)
    min_vol_ratio: float = 1.5
    min_close_pos: float = 0.5
    min_spread_atr: float = 1.0
    require_below_sma: bool = True


@dataclass(frozen=True)
class ARConfig:
    pivot_bars: int = 3               # đỉnh pivot 3 phiên mỗi bên -> xác nhận sau 3 phiên
    min_rally_atr: float = 3.0        # đỉnh AR >= đáy SC + 3 ATR
    window: int = 30                  # trong 30 phiên sau SC


@dataclass(frozen=True)
class STConfig:
    window: int = 60                  # trong 60 phiên sau AR
    band_below_atr: float = 0.5       # low trong [đáy SC - 0.5 ATR,
    band_above_atr: float = 1.0       #             đáy SC + 1.0 ATR]
    max_vol_vs_sc: float = 0.7        # volume < 0.7 x volume SC
    max_spread_vs_sc: float = 1.0     # biên độ < 1.0 x biên độ SC
    min_gap_bars: int = 10            # các ST cách nhau >= 10 phiên


@dataclass(frozen=True)
class LPSConfig:
    window: int = 20                  # trong 20 phiên sau SOS
    hold_above_res_atr: float = 1.0   # low >= resistance - 1.0 ATR
    min_pullback_atr: float = 0.5     # low <= close cao nhất từ SOS - 0.5 ATR
    max_vol_ratio: float = 1.0
    max_spread_atr: float = 1.0
    confirm_bars: int = 3             # xác nhận: trong 3 phiên sau có close > high phiên LPS


@dataclass(frozen=True)
class UTADConfig:
    min_bars_after_confirm: int = 20
    min_penetration_atr: float = 0.1  # high > resistance + max(0.1 ATR, 1 tick)
    min_penetration_ticks: int = 1
    max_return_bars: int = 3          # trong 3 phiên đóng cửa <= resistance - 1 tick ...
    return_ticks: int = 1
    max_close_pos: float = 0.5        # ... với close_pos <= 0.5
    # H6 (quy chuẩn 04/11/2026 mục 5.5–5.6): v2 = mọi upthrust là UTAD, xác nhận tại phiên quay lại;
    # ut_utad = upthrust đầu tiên trong range là UT, từ lần thứ hai là UTAD; xác nhận khi trong weakness_window phiên
    # sau phiên quay lại có close < giữa range, vô hiệu khi close > đỉnh upthrust hoặc hết thời hạn.
    mode: str = "v2"
    weakness_window: int = 15


UTAD_MODES = ("v2", "ut_utad")


@dataclass(frozen=True)
class ConfidenceConfig:
    """Điểm từng yếu tố tin cậy (v2, hiệu chỉnh theo backtest VN30 03/11/2026 – xem Project
    claude/backtest-diagnostics-2026-11-03.md). Điểm 0 = vẫn ghi nhận nhưng không cộng."""
    sc: int = 1
    st: int = 1
    spring: int = 0              # v1: +1 – backtest: Spring không có lợi thế
    test: int = 0                # v1: +1 – backtest: Test âm ở cả 2 giai đoạn
    sos: int = 1
    sos_reclaim: int = 0         # SOS reclaim: nghiên cứu 04/11/2026 không thấy lợi thế vững so với nền -> không cộng
    lps: int = 1
    after_decline: int = -1      # v1: "accumulation" +1 – backtest: range sau nhịp giảm kém nhất
    after_rise: int = 0          # v1: "distribution" -1 – backtest: không kém range trung tính
    test_max_vol_vs_shakeout: float = 0.5
    # Giả thuyết H7 (docs/h7-preregistration.md), mặc định tắt
    stage_strength: bool = False  # H7a: thêm yếu tố sức mạnh cung cầu trong Markup / Markdown
    prior_stage: bool = False     # H7b: thay điểm nhãn đà giá bằng xu hướng trước range


@dataclass(frozen=True)
class PhaseConfig:
    attach_max_bars: int = 10         # SC gắn vào range: |SC - phiên bắt đầu range| <= 10 phiên
    attach_max_atr: float = 1.0       # và |đáy SC - support| <= 1 ATR
    spring_invalid_atr: float = 0.5   # pha C vô hiệu: close < đáy Spring - 0.5 ATR
    d_invalid_atr: float = 1.0        # pha D, mode lps_or_res_atr: close < resistance - 1 ATR (khi chưa có LPS)
    d_invalid_mode: str = "range_mid"        # lps_or_res_atr (v1) | range_mid | support – range_mid chọn theo backtest v2
    sc_failed_invalidates: bool = False      # v2: SC failed = vùng climax kéo dài, giữ pha A chờ SC mới
    deep_spring_atr: float = 1.0             # cảnh báo khi Spring xuyên >= 1 ATR dưới support
    reclaim_window: int = 30                 # range thoát xuống: 30 phiên chờ SOS lấy lại resistance (0 = tắt, như trước 04/11/2026)


D_INVALID_MODES = ("lps_or_res_atr", "range_mid", "support")


@dataclass(frozen=True)
class MarketConfig:
    enabled: bool = True
    benchmarks: dict[str, str] = field(
        default_factory=lambda: {"HOSE": "VNINDEX", "HNX": "HNXINDEX", "UPCOM": "UPCOMINDEX"}
    )
    index_source: str = "DNSE"         # Market(nguồn).index(...).ohlcv; dự phòng theo data.fallback_sources
    sma_fast: int = 50
    sma_slow: int = 200
    slope_bars: int = 20               # SMA50 tăng/giảm so với 20 phiên trước
    return_windows: tuple[int, ...] = (20, 60, 120)
    drawdown_lookback: int = 250
    rs_windows: tuple[int, ...] = (20, 60)
    rs_sma: int = 50
    divergence_window: int = 20        # phân kỳ đáy: so 20 phiên gần nhất với 20 phiên trước đó
    confidence_rs_window: int = 60     # RS dùng cho điểm tin cậy
    rs_neutral_band_pct: float = 3.0   # |RS 60 phiên| < 3% -> đi ngang so với thị trường (0 điểm)
    # --- giả thuyết kiểm tra ngoài mẫu (mặc định tắt = v2) ---
    trend_up_requires_rs: bool = True          # GT2 (mặc định từ 03/11/2026): uptrend chỉ +1 khi RS 60 phiên > +band, ngược lại 0
    context_benchmark: str | None = None       # GT1: chỉ số dùng cho bối cảnh thị trường (vd. VNSML); None = theo sàn


@dataclass(frozen=True)
class BacktestConfig:
    universe: str = "VN30"              # rổ chỉ số, vnstock Reference(nguồn).equity.list(group=...)
    start: str = "2018-01-01"
    horizons: tuple[int, ...] = (5, 20, 60)
    cost_pct: float = 0.3               # chi phí khứ hồi (phí + thuế bán), %
    min_history_bars: int = 250         # baseline chỉ tính từ khi có đủ lịch sử
    scenario_max_bars: int = 120        # theo dõi kịch bản xác nhận / vô hiệu tối đa 120 phiên
    bootstrap_n: int = 2000
    ci: float = 0.90
    seed: int = 7
    point_in_time: bool = True          # tính lại pha / tin cậy tại ngày xác nhận bằng dữ liệu đến ngày đó
    beta_window: int = 250              # beta point-in-time từ lợi suất ngày 250 phiên trước tín hiệu
    beta_min_periods: int = 120
    split_date: str = "2023-01-01"      # chẩn đoán độ ổn định: 2018–2022 vs 2023–nay
    rate_limit_wait_s: float = 65.0     # hết hạn mức lượt gọi theo phút -> chờ rồi thử lại
    rate_limit_retries: int = 3


@dataclass(frozen=True)
class LifecycleConfig:
    """Vòng đời event (quy chuẩn 04/11/2026): chỉ ghi nhận trạng thái, không đổi pha / tin cậy / backtest.
    Spring dùng phase.spring_invalid_atr, SOS dùng phase.d_invalid_mode để thống nhất với mức vô hiệu của pha."""
    watch_bars: int = 60              # theo dõi vô hiệu hóa Spring / SOS / LPS tối đa 60 phiên sau xác nhận
    lps_invalid_atr: float = 0.5      # LPS vô hiệu: close < đáy LPS - 0.5 ATR


@dataclass(frozen=True)
class RevisionConfig:
    """Lớp đánh giá lại (wyckoff/revision.py): tiềm năng -> xác nhận -> bác bỏ, dùng dữ liệu về sau để sửa nhãn trên biểu đồ.
    Chỉ ghi nhận, không đổi pha / tin cậy / backtest. Ngưỡng là khám phá trên mẫu H8, chưa phải kiểm định."""
    # Markup (docs/stage-definitions.md)
    mk_pivot_bars: int = 3            # đỉnh, đáy swing của Markup: 3 phiên mỗi bên (biên range vẫn theo `swings`)
    mk_min_swings: int = 2            # HH-HL qua nhiều nhịp: tối thiểu 2 đỉnh và 2 đáy cao dần
    mk_reclaim_resets: bool = False   # True: "breakout được duy trì" tính từ lần close lấy lại kháng cự gần nhất sau khi
                                      # thủng quá lps_max_depth; False = tính từ breakout đầu tiên (v3: true, 16/11/2026)
    mk_base_lookback: int = 60        # xu hướng theo SMA: nền giá là range kết thúc trong 60 phiên trước
    mk_extended_bars: int = 60        # Extended Markup: từ 60 phiên sau breakout ...
    mk_extended_atr: float = 1.5      # ... hoặc ATR gấp 1,5 lần lúc breakout
    trend_watch_bars: int = 60        # Markdown / Markup: theo dõi bác bỏ tối đa 60 phiên sau xác nhận
    # Markdown: xác nhận khi đủ 5 điều kiện (docs/stage-definitions.md)
    md_min_lower_highs: int = 1       # số đỉnh thấp dần tạo sau khi thủng hỗ trợ
    md_min_lower_lows: int = 2        # số đáy thấp dần tạo sau khi thủng hỗ trợ (đáy đầu tiên luôn thấp hơn hỗ trợ)
    md_max_retrace: float = 0.618     # nhịp hồi gần nhất hồi không quá 61,8% nhịp giảm trước đó
    md_min_side_bars: int = 3         # cần ít nhất 3 phiên tăng và 3 phiên giảm để so cung cầu
    # Phiên có demand (Spring kéo dài, LPS reclaim)
    demand_min_vol_ratio: float = 1.5
    demand_min_close_pos: float = 0.7
    # Spring kéo dài: thoát xuống rồi quay lại với demand
    spring_window: int = 30           # tối đa 30 phiên sau phiên xác nhận thoát
    spring_quick_bars: int = 4        # nhãn Spring hồi phục nhanh: lấy lại hỗ trợ trong 4 phiên, tính cả phiên thủng; lâu hơn là kéo dài
    spring_max_bars: int = 15         # Spring (docs/event-definitions.md): phải lấy lại hỗ trợ trong 15 phiên, tính cả phiên thủng
    early_penetration: bool = False   # Spring, UT/UTAD: cú xuyên bắt đầu trước mốc min_bars_after_confirm và còn diễn ra khi
                                      # cửa sổ mở vẫn được xét, trạng thái chỉ biết từ mốc đó; False = bỏ qua như cũ (v3: true, 16/11/2026)
    spring_new_low_restart: bool = False  # Spring thất bại vì đáy mới sau khi lấy lại hỗ trợ: phiên tạo đáy mới được xét như một cú xuyên
                                          # mới (đối xứng UT/UTAD); False = bỏ qua cú xuyên đó như cũ (v3: true, 16/11/2026)
    spring_at_lowest_low: bool = False    # Spring xuyên nhiều phiên đặt tại phiên low thấp nhất (bằng nhau: volume lớn hơn), tức phiên rũ bỏ;
                                          # False = phiên high thấp nhất như cũ (v3: true, 16/11/2026)
    spring_test_below_support: bool = False  # Spring đã xác nhận còn hiệu lực: cú xuyên hỗ trợ sau đó có đáy trên đáy Spring, trong
                                             # lifecycle.watch_bars phiên, là Spring Test (xuyên hỗ trợ), không phải Spring mới (v3: true)
    spring_reaction_atr: float = 2.0  # xác nhận bằng phản ứng: close cách đáy Spring tối thiểu 2 ATR
    spring_deeper_low_restart: bool = False  # Spring hoặc Spring Test xác nhận khi cú xuyên còn dở (low còn dưới hỗ trợ), các phiên liền sau vẫn dưới hỗ
                                      # trợ: phiên đầu tiên thủng đáy Spring được xét như một cú xuyên mới, thay vì bị bỏ qua không ghi nhãn
    spring_strict: bool = False       # Spring theo quy tắc chặt (#107, docs/h10-preregistration.md): cú xuyên phải thủng Low thấp nhất của
                                      # range lúc hình thành; xác nhận từ phiên sau phiên lấy lại hỗ trợ, bỏ mức 2 ATR ở trên, thay bằng close
                                      # vượt high phiên lấy lại; có phiên cung mạnh thì chỉ Test xác nhận; close lại dưới hỗ trợ thì phải lấy lại lần nữa
    spring_supply_vol_ratio: float = 1.5   # phiên cung mạnh trong cú xuyên (chỉ khi spring_strict): close dưới support, volume >= 1,5x TB20 ...
    spring_supply_spread_atr: float = 1.2  # ... biên độ >= 1,2 ATR ...
    spring_supply_close_pos: float = 0.3   # ... và close_pos <= 0,3
    # AR (docs/event-definitions.md): cửa sổ và pivot theo ar.window, ar.pivot_bars; phía BC theo distribution
    ar_min_spread_atr: float = 1.0    # phiên phản ứng: biên độ (True Range) từ 1 ATR
    ar_min_close_pos: float = 0.5     # phiên phản ứng: đóng cửa ở nửa thuận chiều của phiên
    ar_min_displacement_atr: float = 2.0   # ứng viên: close rời đáy SC / đỉnh BC tối thiểu 2 ATR
    ar_extend: bool = False           # True: sau xác nhận, đỉnh swing cao hơn (đáy thấp hơn với BC) trong cửa sổ AR, trước khi giá
                                      # về vùng SC / BC (dải ST), thì AR dời lên đỉnh mới; False = AR ở pivot đầu tiên (v3: true, 16/11/2026)
    ar_extend_min_atr: float = 0.0    # ... chỉ dời khi đỉnh mới vượt đỉnh AR hiện tại tối thiểu mức này x ATR; 0 = đỉnh cao hơn là đủ (v3: 0,5)
    # ST (docs/event-definitions.md): vùng, volume, biên độ theo st và distribution
    st_reaction_atr: float = 1.0      # xác nhận: close phản ứng tối thiểu 1 ATR khỏi điểm kiểm tra
    st_confirm_bars: int = 10         # trong 10 phiên từ khi bắt đầu kiểm tra
    weak_break_vol_ratio: float = 1.0 # chỉ để mô tả: volume TB dưới support < 1.0 x TB20 là "thoát yếu"
    # LPS (docs/event-definitions.md)
    lps_window: int = 20              # điều chỉnh bắt đầu trong 20 phiên sau SOS hoặc SOS nội bộ
    lps_max_bars: int = 4             # thủng nhẹ: tối đa 4 close liên tiếp dưới hỗ trợ (LPS đã xác nhận luôn dùng ngưỡng này)
    lps_reclaim_bars: int = 0         # ứng viên: > 0 thì xuyên nhẹ chỉ bác bỏ khi chưa lấy lại hỗ trợ trong N phiên (thay lps_max_bars)
                                      # và cửa sổ chờ cầu tính từ phiên lấy lại hỗ trợ; 0 = hành vi cũ (v3: 10, 16/11/2026)
    lps_max_depth: float = 0.03       # thủng nhẹ: close không sâu quá 3% dưới hỗ trợ
    lps_near_atr: float = 1.0         # về vùng hỗ trợ: close <= hỗ trợ + 1 ATR
    lps_confirm_bars: int = 5         # phản ứng của cầu trong 5 phiên sau ứng viên
    lps_supply_vol_ratio: float = 2.0     # phiên giảm volume >= 2x TB20 ...
    lps_supply_spread_atr: float = 1.5    # ... và biên độ >= 1,5 ATR: cung còn mạnh, không phải LPS
    lps_min_value_bn: float = 1.0     # thanh khoản: giá trị giao dịch TB20 >= 1 tỷ đồng
    lps_internal_strength: bool = True    # tính cả SOS nội bộ trong range làm nền cho LPS dưới resistance
    lps_rejection_exempt: bool = False    # True: phiên từ chối giá thấp (nến không giảm, close_pos >= lps_reject_close_pos) có close sâu
                                          # quá lps_max_depth không bác bỏ LPS, trước và sau xác nhận (v3: true, 16/11/2026)
    lps_reject_close_pos: float = 0.5     # phiên từ chối giá thấp: close ở nửa trên của nến
    # Markup trước đó, dùng chung cho Re-accumulation và Distribution
    prior_up_min_rise: float = 0.30   # hoặc đã có HH-HL, hoặc tăng từ 30% so với đáy `context_lookback` phiên trước range
    # Accumulation (docs/stage-definitions.md)
    acc_markdown_context: bool = False    # True: Markdown ngay trước range đủ làm bối cảnh giảm, không đòi mức giảm sc.min_decline
                                          # (mức giảm chỉ bắt buộc khi dựa vào SMA50 dốc xuống hoặc SC; v3: true, 16/11/2026)
    acc_window: int = 20              # so sánh cung cầu trên 20 phiên gần nhất
    acc_absorb_vol_ratio: float = 1.5 # hấp thụ cung: phiên volume >= 1,5x TB20 ở nửa dưới range, giá không giảm tương ứng
    acc_hold_bars: int = 10           # giữ hỗ trợ: tối thiểu 10 phiên sau breakout không sâu quá lps_max_depth dưới resistance
    acc_demand_bars: int = 5          # pha D không cần SOS: 5 phiên liên tiếp cầu chiếm ưu thế, ở nửa trên range, có đáy cao hơn
    # Đồng bộ cấu trúc, pha và giai đoạn (22/12/2026, docs/revision-rules.md#đồng-bộ-cấu-trúc-và-pha); mặc định tắt
    acc_breakdown_rejects: bool = False   # True: `ranges.exit_bars` close liên tiếp dưới support - `ranges.exit_atr` ATR, hoặc close dưới
                                          # support khi có SOW breakdown còn hiệu lực, bác bỏ Accumulation / Re-accumulation chưa xác
                                          # nhận; lấy lại support thì mở lại từ mức tiềm năng (v3: true)
    redistribution: bool = False          # True: range sau Markdown có thêm giả thuyết Re-distribution, đối trọng Accumulation (v3: true)
    phase_alignment: bool = False         # True: pha hiển thị khớp giai đoạn: trong Markdown / Markup là E (chờ xác nhận thì "potential"),
                                          # range đang hoạt động chưa phân định bên vẫn có pha A, B (v3: true)
    phase_c_max_bars: int = 0             # pha C hết hạn sau N phiên từ Spring / Test / UT / UTAD gần nhất mà chưa có D: về pha B;
                                          # 0 = không hết hạn (v3: 60, bằng lifecycle.watch_bars)
    phase_b_first_reaction: bool = False  # True: pha B từ phiên xác nhận nhịp thử lại đầu tiên sau phản ứng tự động (v3: true);
                                          # False: từ phiên xác nhận range hoặc ST như cũ
    phase_c_approach: bool = False        # True: pha C từ swing cuối trước nhịp giá đi vào phép thử biên; phép thử còn tiềm năng cũng
                                          # mở pha C, ghi "chờ xác nhận" (v3: true); False: từ phiên phép thử đã xác nhận như cũ
    phase_c_last_test: bool = False       # True: không có Spring / UT thì pha C là nhịp thử cuối trước pha D (đáy cao hơn ở nửa dưới range
                                          # với tích lũy, đỉnh thấp hơn ở nửa trên với phân phối; v3: true)
    phase_d_swing_break: bool = False     # True: range đã thoát mà chưa có pha D trước pha E: D từ close đầu tiên phá swing cuối cùng trong range
    phase_e_first_break: bool = False     # True: pha E từ close ngoài biên đầu tiên mà các nhịp hồi sau đó chỉ kiểm tra lại biên, không
                                          # đợi phiên xác nhận thoát (v3: true)
    break_retest_max: float = 0.0         # nhịp hồi sau cú phá biên được đi lại vào range tối đa phần này của chiều cao range: SOW chờ
                                          # tiếp thay vì bị bác bỏ, cũng là ngưỡng của phase_e_first_break (0 = như cũ; v3: 0,25)
    phase_d_fades: bool = False           # True: `acc_demand_bars` close liên tiếp ở nửa đối diện của range thì bỏ mốc pha D trước đó (v3: true)
    psy_events: bool = False              # True: nhận diện PSY (Preliminary Supply), đối xứng với PS trước BC (v3: true)
    psy_min_rise: float = 0.20            # PSY, bối cảnh tăng: close cao hơn close thấp nhất 60 phiên từ 20% (BC: 30%); ngưỡng khác theo ps_*
    evidence_high: float = 0.7        # mức bằng chứng cao: tỷ lệ điều kiện đạt từ 70%; đây là độ đầy đủ, không phải xác suất
    evidence_medium: float = 0.5      # mức bằng chứng trung bình: từ 50%
    # SC (docs/event-definitions.md): ngưỡng nhận diện ứng viên dùng chung với `sc`
    sc_max_undercut_atr: float = 1.0  # sau ứng viên, close không được thấp hơn đáy ứng viên quá 1 ATR
    sc_confirm_window: int = 10       # phản ứng tăng mạnh hoặc ổn định trong 10 phiên
    sc_reaction_atr: float = 2.0      # phản ứng tăng mạnh: close >= đáy vùng + 2 ATR
    sc_stabilize_bars: int = 5        # ổn định: tối thiểu 5 phiên không có close dưới đáy ứng viên ...
    sc_stabilize_vol_factor: float = 0.5  # ... và volume TB <= 0,5 x volume ứng viên
    st_spring_conflict: bool = False  # ST cùng phiên với Spring đã xác nhận bị bác bỏ tại phiên Spring xác nhận (v3: true, 16/11/2026)
    sc_multi_bars: int = 0            # SC nhiều phiên: 2..N phiên giảm liên tiếp kết thúc ở phiên volume đột biến; 0 = tắt (v3: 3, 16/11/2026)
    sc_multi_spread_atr: float = 2.5  # ... biên độ gộp (từ close trước chuỗi hoặc high cao nhất tới low thấp nhất) >= 2,5 ATR tại phiên đầu chuỗi
    sc_multi_last_vol_ratio: float = 0.0   # ... volume phiên cuối >= mức này x TB20; 0 = như SC một phiên (> sc.min_vol_ratio) (v3: 1,5)
    sc_multi_total_vol_ratio: float = 0.0  # ... tổng volume cả chuỗi >= mức này x TB20; 0 = không xét (v3: 3,0)
    sc_multi_wide_low_vol: bool = False    # ... xét cả phiên đủ biên độ SC một phiên nhưng thiếu volume; đo 16/11/2026 kém placebo, để tắt
    sc_multi_raw_volume: bool = False      # ... "phiên cuối volume lớn nhất chuỗi" so volume thật thay cho tỷ lệ TB20 (TB20 tăng trong chuỗi bán)
    sc_undercut_reclaim: bool = False # close thủng ngưỡng bác bỏ SC chờ phiên sau: phiên cầu lấy lại ngưỡng thì không bác bỏ, đáy vùng dời xuống
    sc_in_range_spring: bool = False  # SC có đáy dưới hỗ trợ của range đang hoạt động, range lấy lại hỗ trợ (close >= support) trong
                                      # `spring_max_bars` phiên trước khi xác nhận thoát: rũ bỏ trong range (Spring), không phải SC mới,
                                      # bác bỏ tại phiên lấy lại (v3: true, 19/11/2026)
    sc_low_vol_min_ratio: float = 0.0 # SC một phiên đủ biên độ, volume từ mức này x TB20 nhưng chưa vượt `sc.min_vol_ratio`: chỉ xác nhận
                                      # bằng phản ứng tăng mạnh (không qua AR, giá ổn định); 0 = tắt (v3: 1,5)
    # PS (docs/event-definitions.md): close dưới SMA50, cửa sổ đỉnh 60 phiên theo `sc.trend_lookback`, độ dốc SMA theo `stage.slope_bars`
    ps_min_decline: float = 0.10      # bối cảnh giảm: close thấp hơn close cao nhất 60 phiên từ 10% (SC: 15%)
    ps_low_lookback: int = 20         # vùng đáy mới: low <= low thấp nhất 20 phiên trước ...
    ps_low_near_atr: float = 0.5      # ... + 0,5 ATR
    ps_min_vol_ratio: float = 1.5     # volume >= 1,5x TB20
    ps_min_spread_atr: float = 1.0    # True Range >= 1 ATR
    ps_min_close_pos: float = 0.5     # dấu hiệu cầu: close_pos >= 0,5 hoặc bóng dưới >= 1/3 biên độ
    ps_reaction_bars: int = 5         # phản ứng tăng trong 5 phiên: close > high phiên PS ...
    ps_reaction_atr: float = 1.0      # ... hoặc close >= close PS + 1 ATR
    ps_max_undercut_atr: float = 1.0  # trước phản ứng, close thấp hơn low PS quá 1 ATR -> bác bỏ
    ps_min_gap: int = 3               # SC cách PS tối thiểu 3 phiên (gần hơn là cùng nhịp cao trào) ...
    ps_sc_window: int = 40            # ... và tối đa 40 phiên
    # BC (docs/event-definitions.md): đối xứng với SC; ngưỡng nhận diện ứng viên dùng chung với `distribution`
    bc_max_overshoot_atr: float = 0.5 # sau ứng viên, close không được cao hơn đỉnh ứng viên quá 0,5 ATR
    bc_confirm_window: int = 10       # phản ứng giảm mạnh hoặc ngừng tăng trong 10 phiên
    bc_reaction_atr: float = 2.0      # phản ứng giảm mạnh: close <= đỉnh vùng - 2 ATR
    bc_stabilize_bars: int = 5        # ngừng tăng: tối thiểu 5 phiên không có close trên đỉnh ứng viên ...
    bc_stabilize_vol_factor: float = 0.5  # ... và volume TB <= 0,5 x volume ứng viên
    # SOS (docs/event-definitions.md): ngưỡng nến và follow-through dùng chung với `sos`
    sos_merge_bars: int = 10          # phiên đạt ngưỡng trong 10 phiên sau SOS còn hiệu lực của cùng range thì gộp
    sos_watch_bars: int = 60          # sau xác nhận, theo dõi bác bỏ tối đa 60 phiên (mức bác bỏ theo phase.d_invalid_mode)
    # SOW (docs/event-definitions.md): ngưỡng nến và dạng chuỗi khóa sàn dùng chung với `distribution` (sow_*)
    sow_follow_through_bars: int = 3  # trong 3 phiên: close dưới low phiên SOW, hoặc giữ dưới mức đã thủng đủ 3 phiên -> xác nhận
    sow_merge_bars: int = 10          # phiên đạt ngưỡng trong 10 phiên sau SOW còn hiệu lực cùng phạm vi thì gộp
    sow_hold_bars: int = 0            # SOW thủng support: > 0 thì chỉ xác nhận khi đủ N phiên sau phiên thủng không có close nào trên support
                                      # (hết cửa sổ Spring / shakeout), mỗi lần thoát xuống một SOW; thay follow-through và nhịp chờ của
                                      # `break_retest_max`; 0 = như cũ (v3: 15, 02/01/2027)
    sow_watch_bars: int = 60          # sau xác nhận, bác bỏ khi close trên giữa range (nội bộ: trên resistance) trong 60 phiên
    # LPSY (docs/event-definitions.md), đối xứng với LPS
    lpsy_internal_weakness: bool = True   # tính cả SOW nội bộ trong range làm nền cho LPSY trên support
    sow_sc_conflict: bool = False     # True: SOW cùng phiên với SC đã xác nhận bị bác bỏ tại phiên SC xác nhận (cao trào bán,
                                      # cung cạn kiệt) và không làm nền cho LPSY; False = giữ cả hai (v3: true, 16/11/2026)
    lpsy_window: int = 20            # nhịp hồi bắt đầu trong 20 phiên sau SOW
    lpsy_near_atr: float = 1.0        # hồi về kháng cự: close >= kháng cự - 1 ATR ...
    lpsy_min_rally_atr: float = 0.5   # ... và đã hồi >= 0,5 ATR từ đáy
    lpsy_max_bars: int = 4            # vượt nhẹ: tối đa 4 close liên tiếp trên kháng cự
    lpsy_max_depth: float = 0.03      # vượt nhẹ: close không cao quá 3% trên kháng cự
    lpsy_confirm_bars: int = 5        # phản ứng của cung trong 5 phiên sau ứng viên: nến giảm, close dưới low ứng viên ...
    lpsy_supply_close_pos: float = 0.3    # ... close_pos <= 0,3, volume cao hơn phiên ứng viên (hoặc khóa sàn)
    lpsy_demand_vol_ratio: float = 2.0    # phiên tăng volume >= 2x TB20 ...
    lpsy_demand_spread_atr: float = 1.5   # ... và biên độ >= 1,5 ATR: cầu còn mạnh, không phải LPSY
    lpsy_min_value_bn: float = 1.0    # thanh khoản: giá trị giao dịch TB20 >= 1 tỷ đồng
    # UT, UTAD (docs/event-definitions.md): mức xuyên resistance theo utad.min_penetration_atr, utad.min_penetration_ticks
    ut_min_bars_after_confirm: int = 5    # range đã xác nhận tối thiểu 5 phiên
    ut_reject_close_pos: float = 0.5      # ứng viên: trong cú vượt có phiên close_pos <= 0,5 hoặc close <= resistance
    ut_max_return_bars: int = 5           # close <= resistance - 1 tick trong 5 phiên tính cả phiên vượt; lâu hơn là breakout
    ut_weakness_bars: int = 15            # yếu kém trong 15 phiên sau khi quay lại
    ut_reaction_atr: float = 2.0          # yếu kém: close <= đỉnh upthrust - 2 ATR (ATR tại phiên vượt)
    ut_supply_vol_ratio: float = 1.5      # yếu kém: phiên cung là nến giảm, volume >= 1,5x TB20 ...
    ut_supply_close_pos: float = 0.3      # ... và close_pos <= 0,3
    ut_merge_bars: int = 10               # cú vượt cách cú trước dưới 10 phiên: gộp (đỉnh không cao hơn) hoặc thay (cao hơn)
    utad_min_range_bars: int = 30         # UTAD: có Markup trước range, và đã có upthrust xác nhận hoặc range xác nhận từ 30 phiên
    # Xác nhận theo dõi cho SOS và UT/UTAD đã có
    utad_watch_bars: int = 60         # theo dõi close vượt đỉnh upthrust tối đa 60 phiên


@dataclass(frozen=True)
class DistributionConfig:
    """Sự kiện phía phân phối (wyckoff/detectors/distribution.py): chỉ ghi nhận, không đổi pha / tin cậy / backtest.
    Đối xứng với SC, AR, ST, SOS, LPS; khác: `bc_min_rise`, `bc_exclude_ceiling_locked` (hiệu chỉnh theo số đếm, không theo lợi suất)."""
    # BC
    bc_min_vol_ratio: float = 2.0
    bc_min_spread_atr: float = 1.5
    bc_max_close_pos: float = 0.5     # đóng cửa ở nửa dưới nến
    bc_trend_lookback: int = 60
    bc_min_rise: float = 0.30         # tăng >= 30% từ close thấp nhất 60 phiên
    bc_highest_high_lookback: int = 60
    bc_cooldown_bars: int = 10        # bỏ BC trùng trong 10 phiên trừ khi tạo đỉnh cao hơn
    bc_zone_bars: int = 2             # nến đóng cửa cao vẫn là BC nếu trong 2 phiên sau có close < điểm giữa nến
    bc_exclude_ceiling_locked: bool = True  # phiên khóa trần không phải climax: chưa thấy cung hấp thụ cầu
    ceiling_chain_min_days: int = 3   # dạng VN: >= 3 phiên tăng trần ...
    ceiling_chain_window: int = 10    # ... trong 10 phiên trước phiên đảo chiều
    bc_fail_atr: float = 0.5          # BC failed: close > đỉnh BC + 0.5 ATR ...
    bc_fail_window: int = 30          # ... trong 30 phiên, trước khi có AR(d)
    # AR(d)
    ar_min_atr: float = 3.0           # đáy AR(d) <= đỉnh BC - 3 ATR
    ar_pivot_bars: int = 3
    ar_window: int = 30
    # ST(d)
    st_window: int = 60
    st_band_above_atr: float = 0.5    # high trong [đỉnh BC - 1 ATR, đỉnh BC + 0.5 ATR]
    st_band_below_atr: float = 1.0
    st_max_vol_vs_bc: float = 0.7
    st_max_spread_vs_bc: float = 1.0
    st_min_gap_bars: int = 10
    # SOW
    sow_min_breakdown_atr: float = 0.2  # close < support - 0.2 ATR
    sow_min_spread_atr: float = 1.2
    sow_min_vol_ratio: float = 1.5
    sow_max_close_pos: float = 0.3
    sow_floor_chain_min_days: int = 2  # dạng VN: >= 2 phiên khóa sàn ...
    sow_floor_chain_window: int = 3    # ... trong 3 phiên, close dưới support: không xét volume, biên độ (bị khóa sàn chặn)
    # LPSY
    lpsy_window: int = 20
    lpsy_hold_below_sup_atr: float = 1.0  # high <= support + 1 ATR
    lpsy_min_rally_atr: float = 0.5       # high >= close thấp nhất từ SOW + 0.5 ATR
    lpsy_max_vol_ratio: float = 1.0
    lpsy_max_spread_atr: float = 1.0
    lpsy_confirm_bars: int = 3            # xác nhận: trong 3 phiên sau có close < low phiên LPSY
    lpsy_invalid_atr: float = 0.5         # LPSY vô hiệu: close > đỉnh LPSY + 0.5 ATR


@dataclass(frozen=True)
class StageConfig:
    """Giai đoạn / loại cấu trúc (wyckoff/stages.py): chỉ ghi nhận, không đổi pha / tin cậy / backtest."""
    slope_bars: int = 20              # SMA tăng / giảm so với 20 phiên trước (như market.slope_bars)
    enter_bars: int = 5               # 5 close liên tiếp đúng phía SMA đang dốc -> có xu hướng
    exit_bars: int = 5                # 5 close liên tiếp sai phía SMA -> mất xu hướng
    prior_max_bars: int = 60          # tìm xu hướng trước range trong tối đa 60 phiên


@dataclass(frozen=True)
class StrengthConfig:
    """Sức mạnh cung cầu trong Markup / Markdown (wyckoff/strength.py): chỉ mô tả, chưa kiểm định bằng backtest."""
    window: int = 20                  # đo tỷ trọng khối lượng trong 20 phiên
    volume_strong_pct: float = 55.0   # phiên cùng chiều xu hướng chiếm >= 55% khối lượng -> +1
    volume_weak_pct: float = 45.0     # <= 45% -> -1
    swing_lookback: int = 60          # chỉ xét đỉnh đáy xác nhận trong 60 phiên
    min_correction_bars: int = 2      # có nhịp điều chỉnh khi cách cực trị >= 2 phiên ...
    min_correction_atr: float = 0.5   # ... và >= 0.5 ATR
    shallow_retrace_pct: float = 38.2 # nông: < 38,2% nhịp trước đó
    deep_retrace_pct: float = 61.8    # sâu: >= 61,8% nhịp trước đó
    low_vol_ratio: float = 1.0        # volume nhịp điều chỉnh < 1.0 x TB20 là thấp
    high_vol_ratio: float = 1.3       # >= 1.3 x TB20 là cao
    strong_score: int = 2             # tổng điểm >= 2: mạnh
    weak_score: int = -1              # tổng điểm <= -1: yếu đi


@dataclass(frozen=True)
class PnfConfig:
    box_atr: float = 0.5                # ô P&F = 0.5 ATR lúc range xác nhận (làm tròn lên theo tick)
    reversal: int = 3                   # đảo chiều 3 ô
    phases: tuple[str, ...] = ("C", "D", "E")   # chỉ tính mục tiêu khi đã có Spring / SOS


@dataclass(frozen=True)
class Config:
    data: DataConfig = field(default_factory=DataConfig)
    indicators: IndicatorConfig = field(default_factory=IndicatorConfig)
    swings: SwingConfig = field(default_factory=SwingConfig)
    ranges: RangeConfig = field(default_factory=RangeConfig)
    sc: SellingClimaxConfig = field(default_factory=SellingClimaxConfig)
    spring: SpringConfig = field(default_factory=SpringConfig)
    sos: SOSConfig = field(default_factory=SOSConfig)
    confidence: ConfidenceConfig = field(default_factory=ConfidenceConfig)
    ps: PSConfig = field(default_factory=PSConfig)
    ar: ARConfig = field(default_factory=ARConfig)
    st: STConfig = field(default_factory=STConfig)
    lps: LPSConfig = field(default_factory=LPSConfig)
    utad: UTADConfig = field(default_factory=UTADConfig)
    phase: PhaseConfig = field(default_factory=PhaseConfig)
    market: MarketConfig = field(default_factory=MarketConfig)
    backtest: BacktestConfig = field(default_factory=BacktestConfig)
    pnf: PnfConfig = field(default_factory=PnfConfig)
    lifecycle: LifecycleConfig = field(default_factory=LifecycleConfig)
    stage: StageConfig = field(default_factory=StageConfig)
    strength: StrengthConfig = field(default_factory=StrengthConfig)
    distribution: DistributionConfig = field(default_factory=DistributionConfig)
    revision: RevisionConfig = field(default_factory=RevisionConfig)


def _build(cls: type[T], values: dict[str, Any] | None) -> T:
    values = values or {}
    known = {f.name: f for f in fields(cls)}  # type: ignore[arg-type]
    unknown = set(values) - set(known)
    if unknown:
        raise ValueError(f"Khóa cấu hình không hợp lệ cho {cls.__name__}: {sorted(unknown)}")
    kwargs: dict[str, Any] = {}
    for name, f in known.items():
        if name not in values:
            continue
        sub_cls = f.default_factory if f.default_factory is not MISSING else None
        if sub_cls is not None and is_dataclass(sub_cls):
            kwargs[name] = _build(sub_cls, values[name])  # type: ignore[arg-type]
        else:
            value = values[name]
            kwargs[name] = tuple(value) if isinstance(value, list) else value
    return cls(**kwargs)


def load_config(path: str | Path | None = None) -> Config:
    """Đọc YAML (nếu có) và ghi đè lên giá trị mặc định."""
    if path is None:
        return Config()
    with open(path, encoding="utf-8") as fh:
        raw = yaml.safe_load(fh) or {}
    return _build(Config, raw)
