"""Ngưỡng của mẫu hình LTSR (docs/ltsr.md). Không đặt trong `wyckoff/config.py`: file đó thuộc bộ quy tắc `engine_id`, thêm trường
là mọi lượt quét cũ không so được với lượt mới dù pha và giai đoạn không đổi. LTSR có mã phiên bản riêng (`version`)."""
from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, fields
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

DEFAULT_PATH = Path(__file__).resolve().parents[2] / "config" / "ltsr.yaml"
RULES = 2                               # tăng khi đổi logic trong gói này mà không đổi ngưỡng


@dataclass(frozen=True)
class LtsrConfig:
    # Chất lượng dữ liệu
    min_bars: int = 60                  # ít hơn thì INVALID_DATA
    zero_volume_window: int = 20        # đếm phiên không khớp lệnh trong chừng này phiên
    zero_volume_max: int = 3            # nhiều hơn: mất thanh khoản, không nhận phiên Test
    bad_bars_max: int = 3               # số phiên hỏng (khối lượng 0, thiếu giá) chịu được khi đang theo dõi một mẫu hình
    gap_days_max: int = 15              # hai phiên liền nhau cách quá chừng này ngày: tạm ngừng giao dịch
    jump_max: float = 0.25              # |Δ đóng cửa| lớn hơn: nghi giá chưa điều chỉnh
    thin_value: float = 1.0             # GTGD trung bình 20 phiên dưới 1 tỷ đồng: thanh khoản thấp
    # A. Bối cảnh
    drawdown_window: int = 60
    drawdown_min: float = 0.10          # giảm từ đỉnh 60 phiên
    downtrend_votes: int = 3            # số dấu hiệu giảm (trên 5) để gọi là xu hướng giảm
    pullback_atr: float = 1.5           # nhịp điều chỉnh: đóng cửa dưới đỉnh 20 phiên từ 1,5 ATR
    range_low_part: float = 0.35        # ở 35% dưới của trading range
    sc_lookback: int = 60               # Selling Climax trong 60 phiên
    sc_near_atr: float = 1.5            # đáy phiên cách đáy SC tối đa 1,5 ATR
    # B. Khối lượng thu hẹp
    contraction_min: int = 3
    contraction_max: int = 10
    vol_short: int = 5
    vol_long: int = 20
    vol_contraction_ratio: float = 0.80
    spread_contraction_ratio: float = 0.90  # biên độ TB5 / TB10 trước đó
    contraction_near_atr: float = 2.0
    contraction_votes: int = 3          # trên 5 tiêu chí, phải có ít nhất một tiêu chí về khối lượng
    contraction_memory: int = 3         # phiên Test được cách phiên thu hẹp gần nhất tối đa 3 phiên
    # C. T0
    t0_vol_ma: float = 0.65
    t0_vol_percentile: float = 0.20     # trong 20 phiên trước
    t0_lowest_of: int = 5               # hoặc thấp nhất 5 phiên
    t0_spread_atr: float = 0.80
    t0_body_atr: float = 0.40           # chỉ cộng điểm
    support_near_atr: float = 1.5
    swing_lookback: int = 60            # đáy swing đã xác nhận trong 60 phiên
    # D. T1
    t1_window: int = 5
    t1_vol_t0: float = 1.30
    t1_spread_t0: float = 1.50
    t1_spread_atr: float = 1.20         # ba dòng dưới chỉ cộng điểm
    t1_vol_ma: float = 1.00
    t1_close_pos: float = 0.35
    gap_atr: float = 0.50               # mở cửa dưới đóng cửa trước từ 0,5 ATR
    high_volume: float = 1.30           # x TB20: khối lượng tương đối lớn
    # E. Từ chối giảm
    rejection_window: int = 5
    max_extension_atr: float = 0.50
    recovery_min: float = 0.50
    demand_close_pos: float = 0.70
    active_vol_ma: float = 0.80         # hoặc cao hơn phiên liền trước
    passive_bars: int = 3
    passive_vol_t1: float = 0.70
    passive_spread_t1: float = 0.70
    # F. Kiểm tra lại
    retest_min: int = 2
    retest_max: int = 15
    retest_vol_t1: float = 0.70
    retest_spread_t1: float = 0.70
    retest_zone_atr: float = 0.50       # đáy phiên cách đáy T1 hoặc hỗ trợ tối đa 0,5 ATR
    retest_bounce_atr: float = 0.50     # trước đó phải có nhịp hồi
    retest_reclaim_bars: int = 2        # xuyên nhẹ đáy T1 thì lấy lại trong 2 phiên
    # G. Xác nhận
    v_window: int = 5                   # V-Reversal: vượt đỉnh T1 trong 5 phiên
    v_vol_ma: float = 1.00
    base_bars: int = 4                  # số phiên tối thiểu của cấu trúc nhỏ sau T1
    demand_vol_prev: float = 1.00       # so với TB5 phiên trước
    demand_spread_prev: float = 1.00
    # H. Thất bại, hết hạn
    fail_atr: float = 1.00              # đóng cửa dưới đáy T1 quá 1 ATR
    fail_wide_downs: int = 2            # số phiên giảm rộng đóng cửa dưới đáy T1
    fail_closes_below: int = 3          # số phiên liên tiếp đóng cửa dưới đáy T1
    reclaim_max: int = 10               # hỗ trợ đã thủng phải lấy lại trong 10 phiên
    supply_vol_t1: float = 1.00
    max_sessions: int = 20              # từ T1 mà chưa xác nhận thì hết hạn
    watch_sessions: int = 20            # theo dõi vô hiệu sau xác nhận
    # Nỗ lực và kết quả (chỉ mô tả, không đổi trạng thái)
    effort_high: float = 1.00           # KL / TB20
    effort_low: float = 0.80
    result_high_atr: float = 0.50       # mức giảm còn giữ được, ATR
    result_window: int = 5              # xét tối đa 5 phiên sau sự kiện, chỉ các phiên đã có
    # Hiển thị, quét
    recent_sessions: int = 10           # mẫu hình vừa kết thúc trong 10 phiên vẫn là mẫu hình hiện tại

    @property
    def version(self) -> str:
        return hashlib.sha256(f"{RULES}|{json.dumps(asdict(self), sort_keys=True)}".encode()).hexdigest()[:8]


def build_config(raw: dict[str, Any] | None) -> LtsrConfig:
    raw = raw or {}
    unknown = set(raw) - {f.name for f in fields(LtsrConfig)}
    if unknown:
        raise ValueError(f"Khóa cấu hình LTSR không hợp lệ: {sorted(unknown)}")
    return LtsrConfig(**raw)


@lru_cache(maxsize=4)
def load_ltsr_config(path: str | Path = DEFAULT_PATH) -> LtsrConfig:
    p = Path(path)
    return build_config(yaml.safe_load(p.read_text(encoding="utf-8")) if p.exists() else None)
