"""Máy trạng thái của mẫu hình LTSR: Kiểm tra cung – Rũ bỏ – Đảo chiều (docs/ltsr.md).

Mẫu hình nghiên cứu riêng của Paper2Pro, không phải mẫu hình Wyckoff kinh điển. Lớp chỉ ghi nhận: đọc `AnalysisResult`, không đổi
sự kiện, pha, tin cậy hay backtest của engine.

Chống look-ahead: vòng lặp đi từng phiên `i` và chỉ đọc mảng tới `i`. Swing chỉ dùng từ `confirmed_idx`, range qua `known_active_at`,
SC từ `confirmed_idx`. ATR và khối lượng trung bình tham chiếu tính tới phiên trước (`atr_ref`, `vol_ma`). Mỗi lần chuyển trạng thái
là một dòng `Transition` không sửa về sau, có `event_idx` (phiên của sự kiện) và `detected_idx` (phiên hệ thống biết). Điểm trong dòng
đó cũng chốt tại `detected_idx`. Chạy trên dữ liệu cắt tới phiên `i` cho đúng kết quả như chạy cả chuỗi rồi dừng ở `i`.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import Enum
from typing import TYPE_CHECKING, Any

import numpy as np
import pandas as pd

from wyckoff.detectors.models import EventType
from wyckoff.fmt import vn_g, vn_num
from wyckoff.indicators.core import wilder_atr
from wyckoff.ltsr.config import LtsrConfig

if TYPE_CHECKING:
    from wyckoff.config import IndicatorConfig
    from wyckoff.pipeline import AnalysisResult


class State(str, Enum):
    NONE = "NONE"
    CONTRACTION = "CONTRACTION"
    LOW_VOLUME_TEST = "LOW_VOLUME_TEST"
    SELL_OFF = "SELL_OFF"
    REJECTION = "REJECTION"
    RETEST = "RETEST"
    CONFIRMED = "CONFIRMED"
    FAILED = "FAILED"
    EXPIRED = "EXPIRED"
    INVALID_DATA = "INVALID_DATA"


TERMINAL = (State.CONFIRMED, State.FAILED, State.EXPIRED, State.INVALID_DATA)
AFTER_SELL_OFF = (State.SELL_OFF, State.REJECTION, State.RETEST)

# Bối cảnh
DOWNTREND, PULLBACK, RANGE, SECONDARY = "DOWNTREND_REVERSAL", "PULLBACK_CONTINUATION", "RANGE_SHAKEOUT", "SECONDARY_TEST_CONTEXT"
# Loại phiên bán mạnh
INTERNAL, UNDERCUT, HIGH_VOLUME, GAP_DOWN = "INTERNAL_SELL_OFF", "SUPPORT_UNDERCUT", "HIGH_VOLUME_SHAKEOUT_CANDIDATE", "GAP_DOWN_SELL_OFF"
PASSIVE, ACTIVE = "PASSIVE_REJECTION", "ACTIVE_REJECTION"
HIGHER_LOW, LOWER_LOW = "HIGHER_LOW", "MARGINAL_LOWER_LOW"
# Trạng thái xác nhận
UNCONFIRMED, EARLY, CONFIRMED_REVERSAL, WITH_RETEST, V_REVERSAL = "NONE", "EARLY_REVERSAL", "CONFIRMED_REVERSAL", "CONFIRMED_WITH_RETEST", "V_REVERSAL"
# Nguyên nhân thất bại
BREAKDOWN, NO_DEMAND, FAILED_RECLAIM, SUPPLY_RETURNED, FAILED_RETEST, TIMEOUT, RALLIED = (
    "CONTINUATION_BREAKDOWN", "NO_DEMAND", "FAILED_RECLAIM", "SUPPLY_RETURNED", "FAILED_RETEST", "TIMEOUT", "RALLIED_FIRST")
EXPIRES = (TIMEOUT, RALLIED)            # hết hiệu lực khi chưa thành hình, không phải thất bại


@dataclass(frozen=True)
class Check:
    """Một điều kiện: khóa, tên, đạt hay chưa, số đo."""
    key: str
    label: str
    met: bool
    value: str


@dataclass(frozen=True)
class Transition:
    state: State
    prev: State
    event_idx: int                  # phiên của sự kiện
    detected_idx: int               # phiên hệ thống biết
    close: float                    # tại phiên sự kiện
    volume: float
    reason: str
    checks: tuple[Check, ...]
    score: float                    # điểm chất lượng tính tại `detected_idx`
    invalid_level: float | None


@dataclass
class Pattern:
    pid: str = ""                   # theo ngày của phiên Test đầu tiên nên ổn định khi thêm dữ liệu
    state: State = State.NONE
    start_idx: int = 0              # đầu đoạn khối lượng thu hẹp
    history: list[Transition] = field(default_factory=list)
    context: str = DOWNTREND
    context_checks: tuple[Check, ...] = ()
    contraction: dict[str, Any] = field(default_factory=dict)
    trend: str = "side"             # up | down | side: xu hướng lúc T0, chỉ để chia nhóm backtest
    support: float = math.nan
    support_kind: str = ""
    t0: int | None = None
    t0_info: dict[str, Any] = field(default_factory=dict)
    t1: int | None = None
    t1_info: dict[str, Any] = field(default_factory=dict)
    swing_low: float | None = None
    rejection: int | None = None
    rejection_kind: str | None = None
    reclaim: int | None = None      # phiên đầu tiên đóng cửa lấy lại hỗ trợ đã thủng
    retest: int | None = None
    retest_kind: str | None = None
    early: int | None = None
    confirmed: int | None = None
    confirmation: str = UNCONFIRMED
    confirm_variant: str | None = None
    cause: str | None = None
    end_idx: int | None = None
    bad_bars: int = 0

    @property
    def undercut(self) -> bool:
        return bool(self.t1_info.get("undercut"))

    def reached(self, state: State) -> Transition | None:
        return next((t for t in self.history if t.state == state), None)

    @property
    def last(self) -> Transition:
        return self.history[-1]


def recovery_text(x: float) -> str:
    """Chỗ của giá đóng cửa trong biên độ phiên bán mạnh: "62%", "dưới đáy", "vượt đỉnh"."""
    return "dưới đáy" if x < 0 else "vượt đỉnh" if x > 1 else f"{vn_num(x * 100, 0)}%"


class Bars:
    """Mảng nhân quả của một mã. Giá trị ở `i` chỉ dùng dữ liệu tới `i`."""

    def __init__(self, df: pd.DataFrame, cfg: LtsrConfig, ind: IndicatorConfig) -> None:
        self.index = df.index
        self.o, self.h, self.l, self.c, self.v = (df[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close", "volume"))
        self.n = len(df)
        self.zero = (~(self.v > 0)).astype(float)
        self.usable = np.isfinite(self.o) & np.isfinite(self.h) & np.isfinite(self.l) & np.isfinite(self.c) & (self.l > 0) & (self.h >= self.l) & (self.v > 0)
        # Phiên không khớp lệnh hoặc giá hỏng: giữ giá đóng cửa gần nhất, khối lượng là thiếu (không phải 0) để không bị đọc là cạn cung
        held = pd.Series(np.where(self.usable, self.c, np.nan)).ffill().to_numpy()
        self.o, self.h, self.l, self.c = (np.where(self.usable, x, held) for x in (self.o, self.h, self.l, self.c))
        self.v = np.where(self.usable, self.v, np.nan)
        # Vài phiên trong nguồn giá có mở cửa hoặc đóng cửa nằm ngoài biên độ: nới biên độ cho chứa đủ, nếu không biên độ có thể bằng 0
        self.h, self.l = np.maximum(self.h, np.maximum(self.o, self.c)), np.minimum(self.l, np.minimum(self.o, self.c))
        # Tính lại từ dữ liệu đã làm sạch. Mã không có phiên hỏng thì đúng bằng `atr_ref`, `vol_ma` của pipeline
        clean = pd.DataFrame({"high": self.h, "low": self.l, "close": self.c})
        self.atr = wilder_atr(clean, ind.atr_period).shift(1).to_numpy(dtype=float)     # tới phiên trước
        self.vma = pd.Series(self.v).rolling(ind.vol_ma_period, min_periods=max(1, ind.vol_ma_period - cfg.zero_volume_max)).mean().shift(1).to_numpy()
        self.spread = self.h - self.l
        s_c, s_v, s_s = pd.Series(self.c), pd.Series(self.v), pd.Series(self.spread)
        with np.errstate(divide="ignore", invalid="ignore"):
            self.cp = np.where(self.spread > 0, (self.c - self.l) / np.where(self.spread > 0, self.spread, 1), 0.5)
            self.vol_ratio = np.divide(self.v, self.vma, out=np.full(self.n, np.nan), where=self.vma > 0)
            long = s_v.rolling(cfg.vol_long, min_periods=cfg.vol_long - cfg.zero_volume_max).mean().to_numpy()
            self.vol_shrink = np.divide(s_v.rolling(cfg.vol_short).mean().to_numpy(), long, out=np.full(self.n, np.nan), where=long > 0)
        self.sma20, self.sma50, self.sma200 = (s_c.rolling(k).mean().to_numpy() for k in (20, 50, 200))
        self.vol_prev5 = s_v.rolling(5, min_periods=3).mean().shift(1).to_numpy()
        self.spread_prev5 = s_s.rolling(5).mean().shift(1).to_numpy()
        self.high20 = pd.Series(self.h).rolling(20).max().to_numpy()
        self.high_dd = pd.Series(self.h).rolling(cfg.drawdown_window, min_periods=20).max().to_numpy()
        self.low20_prev = pd.Series(self.l).rolling(20).min().shift(1).to_numpy()
        self.zeros = pd.Series(self.zero).rolling(cfg.zero_volume_window, min_periods=1).sum().to_numpy()
        self.value20 = (s_c * s_v).fillna(0).rolling(20).mean().to_numpy() * 1000 / 1e9       # tỷ đồng (giá nghìn đồng)
        days = np.r_[0, np.diff(df.index.values).astype("timedelta64[D]").astype(int)] if self.n else np.array([])
        prev = np.r_[np.nan, self.c[:-1]] if self.n else np.array([])
        with np.errstate(divide="ignore", invalid="ignore"):
            jump = np.abs(self.c / prev - 1)
        self.break_reason = np.where(days > cfg.gap_days_max, 1, np.where(np.nan_to_num(jump) > cfg.jump_max, 2, 0))

    def down(self, i: int) -> bool:
        return self.c[i] < self.o[i] and self.c[i] < self.c[i - 1]

    def up(self, i: int) -> bool:
        return self.c[i] > self.o[i] and self.c[i] > self.c[i - 1]


BREAK_TEXT = {1: "Dữ liệu ngắt quãng dài, có thể mã bị tạm ngừng giao dịch.", 2: "Giá nhảy bất thường, có thể chưa điều chỉnh chia tách."}


def _day(b: Bars, i: int) -> str:
    return f"{b.index[i]:%d/%m/%Y}"


def _x(v: float | None, d: int = 2) -> str:
    return "chưa đo được" if v is None or not math.isfinite(v) else f"{vn_num(v, d)} lần"


class Engine:
    """Chạy trên cả chuỗi bằng `run()`; mỗi `step(i)` chỉ đọc tới phiên `i`."""

    def __init__(self, result: AnalysisResult, cfg: LtsrConfig) -> None:
        self.cfg, self.b = cfg, Bars(result.df, cfg, result.cfg.indicators)
        self.ranges = result.ranges
        lo = sorted((s for s in result.swings if s.kind == "low"), key=lambda s: s.confirmed_idx)
        hi = sorted((s for s in result.swings if s.kind == "high"), key=lambda s: s.confirmed_idx)
        self._lows, self._highs = lo, hi
        self._lo_conf, self._hi_conf = [np.array([s.confirmed_idx for s in x], dtype=int) for x in (lo, hi)]
        self.sc = [e for e in result.events if e.kind == EventType.SC]
        self.patterns: list[Pattern] = []            # mẫu hình đã có phiên Test, cũ trước mới sau, giữ cả thất bại
        self.active: Pattern | None = None
        self.watching: list[Pattern] = []            # đã xác nhận, còn theo dõi mức vô hiệu
        self._last_contraction: tuple[int, dict[str, Any]] | None = None

    # ------------------------------------------------------------------ đọc cấu trúc đã biết tại i

    def _known(self, kind: str, i: int, count: int) -> list[Any]:
        items, conf = (self._lows, self._lo_conf) if kind == "low" else (self._highs, self._hi_conf)
        k = int(np.searchsorted(conf, i, side="right"))
        return items[max(0, k - count):k]

    def _range(self, i: int) -> Any | None:
        return next((r for r in reversed(self.ranges) if r.known_active_at(i, self.b.n - 1)), None)

    def _swing_low(self, i: int) -> float | None:
        """Đáy swing đã xác nhận gần nhất trong `swing_lookback` phiên."""
        s = [x for x in self._known("low", i, 6) if x.idx >= i - self.cfg.swing_lookback]
        return s[-1].price if s else None

    def support_at(self, i: int) -> tuple[float, str]:
        """Hỗ trợ gần giá nhất tại `i`: hỗ trợ range, đáy swing đã xác nhận, đáy 20 phiên trước."""
        b, cfg = self.b, self.cfg
        rng = self._range(i)
        atr = b.atr[i]
        limit = b.c[i] + 0.25 * atr
        if rng is not None and rng.support <= limit and b.l[i] - rng.support <= cfg.support_near_atr * atr:
            return rng.support, "range"
        out = [(s.price, "swing") for s in self._known("low", i, 6) if s.idx >= i - cfg.swing_lookback and s.price <= limit]
        if math.isfinite(b.low20_prev[i]) and b.low20_prev[i] <= limit:
            out.append((b.low20_prev[i], "low20"))
        # Giá vừa xuống dưới mọi mốc cũ thì chính đáy phiên này là vùng đáy
        return max(out, key=lambda x: x[0]) if out else (b.l[i], "new_low")

    # ------------------------------------------------------------------ A. bối cảnh

    def context(self, i: int) -> tuple[str | None, tuple[Check, ...], str]:
        b, cfg = self.b, self.cfg
        c, atr = b.c[i], b.atr[i]
        lows, highs = self._known("low", i, 2), self._known("high", i, 2)
        falling = len(lows) == 2 and len(highs) == 2 and lows[1].price < lows[0].price and highs[1].price < highs[0].price
        dd = 1 - c / b.high_dd[i] if b.high_dd[i] > 0 else math.nan
        checks = [
            Check("structure", "Đỉnh và đáy sau thấp hơn", falling, "đỉnh, đáy swing đã xác nhận"),
            Check("below_sma50", "Giá dưới SMA50", bool(c < b.sma50[i]), vn_num(b.sma50[i]) if math.isfinite(b.sma50[i]) else "chưa đủ phiên"),
            Check("sma_order", "SMA20 dưới SMA50", bool(b.sma20[i] < b.sma50[i]), ""),
            Check("sma_slope", "SMA20 đang giảm", bool(i >= 5 and b.sma20[i] < b.sma20[i - 5]), "so với 5 phiên trước"),
            Check("drawdown", f"Giảm từ {vn_g(cfg.drawdown_min * 100)}% so với đỉnh {cfg.drawdown_window} phiên", bool(dd >= cfg.drawdown_min),
                  f"{vn_num(dd * 100, 1)}%" if math.isfinite(dd) else "chưa đo được"),
        ]
        votes = sum(x.met for x in checks)
        up_long = bool(c > b.sma200[i] and b.sma50[i] > b.sma200[i])
        trend = "down" if votes >= cfg.downtrend_votes else "up" if up_long else "side"
        sc = next((e for e in reversed(self.sc) if e.confirmed_idx <= i and e.idx >= i - cfg.sc_lookback), None)
        if sc is not None and abs(b.l[i] - sc.low) <= cfg.sc_near_atr * atr:
            return SECONDARY, (*checks, Check("sc", "Gần vùng Selling Climax", True, _day(b, sc.idx))), trend
        rng = self._range(i)
        if rng is not None and rng.height > 0 and (c - rng.support) / rng.height <= cfg.range_low_part:
            return RANGE, (*checks, Check("range", "Gần biên dưới vùng giao dịch", True, f"hỗ trợ {vn_num(rng.support)}")), trend
        dip = bool(b.high20[i] - c >= cfg.pullback_atr * atr)
        if up_long and dip:
            return PULLBACK, (*checks, Check("uptrend", "Giá và SMA50 trên SMA200", True, "nhịp điều chỉnh trong xu hướng tăng")), trend
        if votes >= cfg.downtrend_votes:
            return DOWNTREND, tuple(checks), trend
        return None, tuple(checks), trend

    # ------------------------------------------------------------------ B. khối lượng thu hẹp

    def contraction(self, i: int) -> dict[str, Any] | None:
        b, cfg = self.b, self.cfg
        if i < cfg.vol_long + 1:
            return None
        window = b.v[i - cfg.contraction_max:i + 1]
        if not np.isfinite(window).all():               # có phiên không khớp lệnh: khối lượng thấp là do dữ liệu, không phải thu hẹp
            return None
        length = len(window) - 1 - int(np.argmax(window))           # số phiên từ đỉnh khối lượng gần nhất
        if length < cfg.contraction_min:
            return None
        ratio = float(b.vol_shrink[i])
        ys = b.v[i - length:i + 1]
        slope = float(np.polyfit(np.arange(len(ys)), ys, 1)[0] / ys.mean()) if ys.mean() > 0 else 0.0
        s5, s10 = b.spread[i - 4:i + 1].mean(), b.spread[i - 14:i - 4].mean()
        spread_ratio = float(s5 / s10) if s10 > 0 else math.nan
        move, before = (b.c[i] - b.c[i - 5]) / b.atr[i], (b.c[i - 5] - b.c[i - 10]) / b.atr[i]
        support, _ = self.support_at(i)
        dist = (b.l[i] - support) / b.atr[i]
        checks = (
            Check("volume_ratio", f"KL TB5 / TB20 tối đa {vn_g(cfg.vol_contraction_ratio)}", ratio <= cfg.vol_contraction_ratio, _x(ratio)),
            Check("volume_slope", "Khối lượng giảm dần", slope < 0, f"{vn_num(slope * 100, 1)}% mỗi phiên"),
            Check("spread", "Biên độ thu hẹp", spread_ratio <= cfg.spread_contraction_ratio, _x(spread_ratio)),
            Check("slowing", "Đà giảm chậm lại", bool(move > min(before, 0) and move > -2), f"{vn_num(move, 1)} ATR trong 5 phiên"),
            Check("near", "Giá gần vùng hỗ trợ", dist <= cfg.contraction_near_atr, f"cách {vn_num(dist, 1)} ATR"),
        )
        if not (checks[0].met or checks[1].met) or sum(x.met for x in checks) < cfg.contraction_votes:
            return None
        kind = "supply_drying" if spread_ratio <= 1 else "lack_of_demand"
        return {"start": i - length, "ratio": ratio, "slope": slope, "spread_ratio": spread_ratio, "kind": kind, "checks": checks, "length": length}

    # ------------------------------------------------------------------ C. phiên Test

    def low_volume_test(self, i: int, support: float) -> dict[str, Any] | None:
        """Phiên ứng viên kiểm tra cung. Chỉ là ứng viên: không kết luận nguồn cung đã cạn."""
        b, cfg = self.b, self.cfg
        if not b.vma[i] > 0 or b.zeros[i] > cfg.zero_volume_max or b.spread[i] <= 0:      # High = Low: khóa trần, sàn hoặc gần như không giao dịch
            return None
        prev = b.v[i - 20:i]
        ratio, pct = float(b.vol_ratio[i]), float((prev < b.v[i]).mean())
        lowest = bool(b.v[i] <= b.v[i - cfg.t0_lowest_of + 1:i + 1].min())
        spread_atr, body = b.spread[i] / b.atr[i], abs(b.c[i] - b.o[i]) / b.atr[i]
        dist = (b.l[i] - support) / b.atr[i]
        checks = (
            Check("volume", f"KL tối đa {vn_g(cfg.t0_vol_ma)} lần TB20", ratio <= cfg.t0_vol_ma, _x(ratio)),
            Check("volume_rank", "KL thuộc nhóm thấp nhất gần đây", pct <= cfg.t0_vol_percentile or lowest,
                  f"cao hơn {vn_num(pct * 100, 0)}% số phiên trong 20 phiên trước"),
            Check("spread", f"Biên độ tối đa {vn_g(cfg.t0_spread_atr)} ATR", spread_atr <= cfg.t0_spread_atr, f"{vn_num(spread_atr)} ATR"),
            Check("near", "Giá gần vùng đáy hoặc hỗ trợ", dist <= cfg.support_near_atr, f"cách {vn_num(dist, 1)} ATR"),
            Check("body", "Thân nến nhỏ", body <= cfg.t0_body_atr, f"{vn_num(body)} ATR"),
        )
        if not all(x.met for x in checks[:4]):
            return None
        top, bottom = max(b.o[i], b.c[i]), min(b.o[i], b.c[i])
        return {"vol_ratio": ratio, "percentile": pct, "lowest": lowest, "spread_atr": float(spread_atr), "body_atr": float(body), "distance_atr": float(dist),
                "upper_wick": float((b.h[i] - top) / b.spread[i]), "lower_wick": float((bottom - b.l[i]) / b.spread[i]), "close_pos": float(b.cp[i]),
                "checks": checks}

    def _t0_kind(self, i: int, contraction: dict[str, Any]) -> str:
        if self.b.value20[i] < self.cfg.thin_value:
            return "thin"
        if contraction["kind"] == "lack_of_demand" or self.b.c[i] > self.b.c[i - 1]:
            return "lack_of_demand"
        return "no_supply"

    # ------------------------------------------------------------------ D. phiên bán mạnh

    def sell_off(self, p: Pattern, i: int) -> dict[str, Any] | None:
        b, cfg, t0 = self.b, self.cfg, p.t0
        assert t0 is not None
        gap = max(0.0, (b.c[i - 1] - b.o[i]) / b.atr[i])
        gapped = gap >= cfg.gap_atr
        spread = max(b.spread[i], b.c[i - 1] - b.l[i]) if gapped else b.spread[i]      # gap giảm: tính cả khoảng trống giá
        vol_t0, spread_t0 = b.v[i] / b.v[t0], spread / b.spread[t0]
        ratio = float(b.vol_ratio[i])
        swing = p.swing_low
        core = (
            Check("down", "Đóng cửa dưới mở cửa", bool(b.c[i] < b.o[i]), f"{vn_num(b.o[i])} → {vn_num(b.c[i])}"),
            Check("lower_close", "Đóng cửa dưới phiên trước", bool(b.c[i] < b.c[i - 1]), f"{vn_num((b.c[i] / b.c[i - 1] - 1) * 100)}%"),
            Check("volume_t0", f"KL từ {vn_g(cfg.t1_vol_t0)} lần phiên Test", bool(vol_t0 >= cfg.t1_vol_t0), _x(vol_t0)),
            Check("spread_t0", f"Biên độ từ {vn_g(cfg.t1_spread_t0)} lần phiên Test", bool(spread_t0 >= cfg.t1_spread_t0), _x(spread_t0)),
        )
        if not all(x.met for x in core):
            return None
        below_support, below_swing, below_t0 = bool(b.l[i] < p.support), swing is not None and bool(b.l[i] < swing), bool(b.l[i] < b.l[t0])
        extra = (
            Check("spread_atr", f"Biên độ từ {vn_g(cfg.t1_spread_atr)} ATR", bool(spread / b.atr[i] >= cfg.t1_spread_atr), f"{vn_num(spread / b.atr[i])} ATR"),
            Check("volume_ma", f"KL từ {vn_g(cfg.t1_vol_ma)} lần TB20", ratio >= cfg.t1_vol_ma, _x(ratio)),
            Check("close_low", "Đóng cửa gần đáy phiên", bool(b.cp[i] <= cfg.t1_close_pos), f"{vn_num(b.cp[i] * 100, 0)}% biên độ"),
            Check("below_t0", "Xuyên đáy phiên Test", below_t0, vn_num(b.l[t0])),
            Check("below_support", "Xuyên hỗ trợ", below_support or below_swing, vn_num(p.support)),
        )
        undercut = below_support or below_swing
        kind = GAP_DOWN if gapped else INTERNAL if not undercut else HIGH_VOLUME if ratio >= cfg.high_volume else UNDERCUT
        # Mức phải lấy lại: hỗ trợ lúc Test; chỉ xuyên đáy swing thì là đáy swing đó
        level = p.support if below_support else swing if below_swing else None
        return {"kind": kind, "undercut": undercut, "lost_level": level, "gap_atr": float(gap), "intraday_atr": float(b.spread[i] / b.atr[i]),
                "vol_t0": float(vol_t0), "spread_t0": float(spread_t0), "vol_ratio": ratio, "spread_atr": float(spread / b.atr[i]),
                "close_pos": float(b.cp[i]), "atr": float(b.atr[i]), "below_t0": below_t0, "checks": core + extra}

    def strong_rally(self, p: Pattern, i: int) -> dict[str, float] | None:
        """Phiên tăng mạnh sau phiên Test, đối xứng với bốn điều kiện cốt lõi của `sell_off` và đóng cửa gần đỉnh. Cầu đã vào trước nên
        phiên giảm về sau là nhịp chốt lời của phiên tăng đó, không phải cú rũ bỏ sau kiểm tra cung."""
        b, cfg, t0 = self.b, self.cfg, p.t0
        assert t0 is not None
        spread = max(b.spread[i], b.h[i] - b.c[i - 1]) if (b.o[i] - b.c[i - 1]) / b.atr[i] >= cfg.gap_atr else b.spread[i]      # gap tăng
        vol_t0, spread_t0 = float(b.v[i] / b.v[t0]), float(spread / b.spread[t0])
        if b.c[i] > b.o[i] and b.c[i] > b.c[i - 1] and vol_t0 >= cfg.t1_vol_t0 and spread_t0 >= cfg.t1_spread_t0 and b.cp[i] >= cfg.demand_close_pos:
            return {"vol_t0": vol_t0, "spread_t0": spread_t0}
        return None

    # ------------------------------------------------------------------ E–H. sau phiên bán mạnh

    def metrics(self, p: Pattern, i: int) -> dict[str, Any]:
        """Số đo sau T1 chỉ từ các phiên T1+1..i. Chưa có phiên nào thì `bars` = 0 và các số còn lại là None."""
        b, t1 = self.b, p.t1
        assert t1 is not None
        rng, atr = b.spread[t1], p.t1_info["atr"]
        out: dict[str, Any] = {"bars": i - t1, "midpoint": float((b.h[t1] + b.l[t1]) / 2)}
        if i <= t1 or not b.usable[t1 + 1:i + 1].any():
            return {**out, "bars": 0, "recovery": None, "recovery_best": None, "extension_atr": None, "volume_after": None, "spread_after": None, "low_after": None}
        s = slice(t1 + 1, i + 1)
        low = float(b.l[s].min())
        return {**out, "recovery": float((b.c[i] - b.l[t1]) / rng), "recovery_best": float((b.c[s].max() - b.l[t1]) / rng), "low_after": low,
                "extension_atr": float(max(0.0, b.l[t1] - low) / atr), "volume_after": float(np.nanmean(b.v[s]) / b.v[t1]),
                "spread_after": float(b.spread[s][b.usable[s]].mean() / rng)}

    def invalid_level(self, p: Pattern) -> float | None:
        """Đóng cửa dưới mức này là mẫu hình bị vô hiệu ngay. Trước T1 chưa có mức."""
        return None if p.t1 is None else float(self.b.l[p.t1] - self.cfg.fail_atr * p.t1_info["atr"])

    def _demand(self, i: int) -> tuple[Check, ...]:
        b, cfg = self.b, self.cfg
        vol = b.v[i] / b.vol_prev5[i] if b.vol_prev5[i] > 0 else math.nan
        spread = b.spread[i] / b.spread_prev5[i] if b.spread_prev5[i] > 0 else math.nan
        return (
            Check("up_bar", "Nến tăng", b.up(i), f"{vn_num((b.c[i] / b.c[i - 1] - 1) * 100)}%"),
            Check("close_high", f"Đóng cửa từ {vn_num(cfg.demand_close_pos * 100, 0)}% biên độ", bool(b.cp[i] >= cfg.demand_close_pos), f"{vn_num(b.cp[i] * 100, 0)}%"),
            Check("volume_up", "KL cao hơn TB5 phiên trước", bool(vol >= cfg.demand_vol_prev), _x(vol)),
            Check("spread_up", "Biên độ rộng hơn TB5 phiên trước", bool(spread >= cfg.demand_spread_prev), _x(spread)),
        )

    def _failure(self, p: Pattern, i: int, m: dict[str, Any]) -> tuple[str, str] | None:
        b, cfg, t1 = self.b, self.cfg, p.t1
        assert t1 is not None
        low1, atr = b.l[t1], p.t1_info["atr"]
        rejected = p.rejection is not None
        level = self.invalid_level(p)
        if b.c[i] < level:
            return (FAILED_RETEST if p.state == State.RETEST else BREAKDOWN), f"Đóng cửa {vn_num(b.c[i])} dưới mức vô hiệu {vn_num(level)}."
        after = range(t1 + 1, i + 1)
        wide = [j for j in after if b.down(j) and b.spread[j] >= b.atr[j] and b.c[j] < low1]
        if len(wide) >= cfg.fail_wide_downs:
            return BREAKDOWN, f"{len(wide)} phiên giảm biên độ rộng đóng cửa dưới đáy phiên bán mạnh."
        if i - t1 >= cfg.fail_closes_below and all(b.c[j] < low1 for j in range(i - cfg.fail_closes_below + 1, i + 1)):
            return (FAILED_RETEST if rejected else BREAKDOWN), f"{cfg.fail_closes_below} phiên liên tiếp đóng cửa dưới đáy phiên bán mạnh {vn_num(low1)}."
        if rejected and b.down(i) and b.v[i] >= cfg.supply_vol_t1 * b.v[t1] and b.spread[i] >= cfg.t1_spread_atr * b.atr[i] \
                and b.cp[i] <= cfg.t1_close_pos and b.c[i] < m["midpoint"]:
            return SUPPLY_RETURNED, f"Phiên giảm rộng với khối lượng {_x(b.v[i] / b.v[t1])} phiên bán mạnh."
        lost = p.t1_info["lost_level"]
        if lost is not None and p.reclaim is None and i - t1 >= cfg.reclaim_max:
            ups = [b.v[j] / b.vma[j] for j in after if b.usable[j] and b.c[j] > b.c[j - 1] and b.vma[j] > 0]
            weak = m["recovery_best"] < cfg.recovery_min and (not ups or float(np.nanmean(ups)) < 1)
            why = "nhịp hồi yếu, khối lượng thấp" if weak else "giá không đóng cửa lại trên hỗ trợ"
            return (NO_DEMAND if weak else FAILED_RECLAIM), f"Sau {i - t1} phiên chưa lấy lại hỗ trợ {vn_num(lost)}: {why}."
        if not rejected and i - t1 >= cfg.rejection_window:
            if lost is not None and p.reclaim is None:
                return FAILED_RECLAIM, f"Hết {cfg.rejection_window} phiên, giá vẫn dưới hỗ trợ {vn_num(lost)} và chưa có dấu hiệu từ chối giảm."
            if m["recovery"] >= cfg.recovery_min:
                return TIMEOUT, f"Hết {cfg.rejection_window} phiên: giá đã hồi nhưng chưa đủ điều kiện từ chối giảm."
            return NO_DEMAND, f"Hết {cfg.rejection_window} phiên chưa có dấu hiệu từ chối giảm, giá chỉ ở mức {recovery_text(m['recovery'])} của biên độ phiên bán mạnh."
        return None

    def _rejection(self, p: Pattern, i: int, m: dict[str, Any]) -> tuple[str, tuple[Check, ...]] | None:
        b, cfg, t1 = self.b, self.cfg, p.t1
        assert t1 is not None
        if i <= t1 or i - t1 > cfg.rejection_window or m["extension_atr"] > cfg.max_extension_atr or b.c[i] < b.l[t1]:
            return None
        extension = Check("extension", f"Giảm thêm tối đa {vn_g(cfg.max_extension_atr)} ATR", True, f"{vn_num(m['extension_atr'])} ATR")
        recovery = Check("recovery", f"Hồi từ {vn_num(cfg.recovery_min * 100, 0)}% biên độ phiên bán mạnh", m["recovery"] >= cfg.recovery_min, recovery_text(m['recovery']))
        strong = Check("strong_close", "Nến tăng đóng cửa gần đỉnh", b.up(i) and bool(b.cp[i] >= cfg.demand_close_pos), f"{vn_num(b.cp[i] * 100, 0)}% biên độ")
        # So với phiên liền trước chỉ khi đó không phải chính T1: phiên sau T1 so với TB20
        busy = Check("volume", "Khối lượng tham gia", bool(b.vol_ratio[i] >= cfg.active_vol_ma or (i - 1 > t1 and b.v[i] > b.v[i - 1])), _x(float(b.vol_ratio[i])))
        if recovery.met and strong.met and busy.met:
            return ACTIVE, (extension, recovery, strong, busy)
        quiet = Check("quiet_volume", f"KL sau đó tối đa {vn_g(cfg.passive_vol_t1)} lần phiên bán mạnh", m["volume_after"] <= cfg.passive_vol_t1, _x(m["volume_after"]))
        narrow = Check("narrow", f"Biên độ sau đó tối đa {vn_g(cfg.passive_spread_t1)} lần", m["spread_after"] <= cfg.passive_spread_t1, _x(m["spread_after"]))
        if i - t1 >= cfg.passive_bars and quiet.met and narrow.met:
            return PASSIVE, (extension, quiet, narrow, recovery)
        return None

    def _retest(self, p: Pattern, i: int) -> tuple[int, str, tuple[Check, ...]] | None:
        """(phiên kiểm tra lại, loại, điều kiện). Xuyên nhẹ đáy T1 thì phiên sự kiện là phiên xuyên, biết ở phiên lấy lại."""
        b, cfg, t1 = self.b, self.cfg, p.t1
        assert t1 is not None
        if not cfg.retest_min <= i - t1 <= cfg.retest_max:
            return None
        low1, atr = b.l[t1], p.t1_info["atr"]
        k = i
        if b.c[i - 1] < low1 <= b.c[i]:                 # phiên này đóng cửa lấy lại đáy đã thủng ở 1–2 phiên trước: sự kiện là phiên sâu nhất
            j = i - 1
            while j - 1 > t1 and b.c[j - 1] < low1:
                j -= 1
            if i - j <= cfg.retest_reclaim_bars and j - t1 >= cfg.retest_min:
                k = j + int(np.argmin(b.l[j:i]))
        if (p.retest is not None and k <= p.retest) or (p.rejection is not None and k < p.rejection):
            return None
        if b.c[i] < low1 or b.l[k:i + 1].min() < low1 - cfg.max_extension_atr * atr:
            return None
        lost = p.t1_info["lost_level"]
        zone = b.l[k] <= low1 + cfg.retest_zone_atr * atr or (lost is not None and p.reclaim is not None and p.reclaim < k and abs(b.l[k] - lost) <= cfg.retest_zone_atr * atr)
        bounce = b.h[t1 + 1:k].max() - b.l[k] if k > t1 + 1 else 0.0
        vol, spread = b.v[k] / b.v[t1], b.spread[k] / b.spread[t1]
        pulled = b.l[k] < b.l[k - 1] or b.c[k] < b.c[k - 1]
        checks = (
            Check("zone", "Giá quay lại vùng đáy hoặc hỗ trợ", bool(zone), f"đáy {vn_num(b.l[k])}"),
            Check("volume", f"KL tối đa {vn_g(cfg.retest_vol_t1)} lần phiên bán mạnh", bool(vol <= cfg.retest_vol_t1), _x(vol)),
            Check("spread", f"Biên độ tối đa {vn_g(cfg.retest_spread_t1)} lần phiên bán mạnh", bool(spread <= cfg.retest_spread_t1), _x(spread)),
            Check("holds", "Đóng cửa từ chối giá thấp", bool(b.cp[k] >= 0.5 or k < i or b.c[k] >= b.o[k]), f"{vn_num(b.cp[k] * 100, 0)}% biên độ"),
        )
        if not all(x.met for x in checks) or bounce < cfg.retest_bounce_atr * atr or not pulled:
            return None
        if p.retest is not None and b.l[k] >= b.l[p.retest]:                # chỉ thay bằng lần kiểm tra sâu hơn
            return None
        return k, LOWER_LOW if b.l[k] < low1 else HIGHER_LOW, checks

    def _confirm(self, p: Pattern, i: int, m: dict[str, Any]) -> tuple[str, str, tuple[Check, ...]] | None:
        """(trạng thái xác nhận, biến thể, điều kiện). EARLY_REVERSAL chỉ ghi nhận, không chuyển sang CONFIRMED."""
        b, cfg, t1 = self.b, self.cfg, p.t1
        assert t1 is not None
        demand = self._demand(i)
        if not all(x.met for x in demand):
            return None
        lost = p.t1_info["lost_level"]
        held = Check("support", "Đóng cửa trên hỗ trợ đã thủng", lost is None or bool(b.c[i] >= lost), vn_num(lost) if lost is not None else "không thủng hỗ trợ")
        if not held.met:
            return None
        over_t1 = Check("over_sell_off", "Vượt đỉnh phiên bán mạnh", bool(b.c[i] > b.h[t1]), vn_num(b.h[t1]))
        if p.retest is not None and i > p.retest:
            over = Check("over_retest", "Vượt đỉnh phiên kiểm tra lại", bool(b.c[i] > b.h[p.retest]), vn_num(b.h[p.retest]))
            if over.met and m["recovery"] >= cfg.recovery_min:
                return WITH_RETEST, "over_sell_off" if over_t1.met else "over_retest", (*demand, held, over)
        if over_t1.met:
            if i - t1 <= cfg.v_window:
                heavy = Check("v_volume", f"KL từ {vn_g(cfg.v_vol_ma)} lần TB20", bool(b.vol_ratio[i] >= cfg.v_vol_ma), _x(float(b.vol_ratio[i])))
                return (V_REVERSAL, "v_reversal", (*demand, held, over_t1, heavy)) if heavy.met else (EARLY, "over_sell_off", (*demand, held, over_t1, heavy))
            return CONFIRMED_REVERSAL, "over_sell_off", (*demand, held, over_t1)
        base = b.h[t1 + 1:i]
        if len(base) >= cfg.base_bars and b.c[i] > base.max() and m["recovery"] >= cfg.recovery_min:
            top = t1 + 1 + int(np.argmax(base))
            higher = bool(i - top >= 2 and base.max() - b.l[top + 1:i].min() >= cfg.retest_bounce_atr * p.t1_info["atr"] and b.l[top + 1:i].min() > b.l[t1])
            over = Check("over_base", "Vượt đỉnh cấu trúc nhỏ sau phiên bán mạnh", True, vn_num(float(base.max())))
            heavy = b.vol_ratio[i] >= cfg.v_vol_ma
            return (CONFIRMED_REVERSAL if heavy or higher else EARLY), "higher_low_high" if higher else "small_base", (*demand, held, over)
        return None

    # ------------------------------------------------------------------ chuyển trạng thái

    def _move(self, p: Pattern, state: State, event: int, i: int, reason: str, checks: tuple[Check, ...]) -> None:
        from wyckoff.ltsr.score import quality

        prev, p.state = p.state, state
        if state in TERMINAL:
            p.end_idx = i
        score = quality(self, p, i)["total"]
        p.history.append(Transition(state, prev, event, i, float(self.b.c[event]), float(self.b.v[event]), reason, checks, score, self.invalid_level(p)))

    def _fail(self, p: Pattern, i: int, cause: str, reason: str) -> None:
        p.cause = cause
        self._move(p, State.EXPIRED if cause in EXPIRES else State.FAILED, i, i, reason, ())

    def _close(self) -> None:
        """Rời mẫu hình đang theo dõi. Đoạn thu hẹp chưa có phiên Test thì chưa phải mẫu hình nên không vào lịch sử."""
        p, self.active = self.active, None
        if p is not None and p.state == State.CONFIRMED:
            self.watching.append(p)

    def step(self, i: int) -> None:
        b, cfg = self.b, self.cfg
        if b.break_reason[i]:
            self._last_contraction = None
            for p in [*self.watching, *([self.active] if self.active and self.active.t0 is not None else [])]:
                if p.state != State.CONFIRMED:
                    self._move(p, State.INVALID_DATA, i, i, BREAK_TEXT[int(b.break_reason[i])], ())
            self.active, self.watching = None, []
            return
        if not b.usable[i]:
            p = self.active
            if p is not None and p.t0 is not None:
                p.bad_bars += 1
                if p.bad_bars >= cfg.bad_bars_max:
                    self._move(p, State.INVALID_DATA, i, i, f"{p.bad_bars} phiên không có khớp lệnh hoặc thiếu giá.", ())
                    self.active = None
            return
        if i < cfg.min_bars - 1 or not b.atr[i] > 0 or not b.vma[i] > 0:
            return
        self._watch(i)
        p = self.active
        if p is not None and p.state in AFTER_SELL_OFF:
            self._after_sell_off(p, i)
        elif p is not None and p.state == State.LOW_VOLUME_TEST:
            self._after_test(p, i)
        else:
            self._search(i)

    def _watch(self, i: int) -> None:
        for p in list(self.watching):
            assert p.confirmed is not None
            if i - p.confirmed > self.cfg.watch_sessions:
                self.watching.remove(p)
            elif self.b.c[i] < (level := self.invalid_level(p)):
                p.cause = SUPPLY_RETURNED
                self._move(p, State.FAILED, i, i, f"Sau khi xác nhận, giá đóng cửa {vn_num(self.b.c[i])} dưới mức vô hiệu {vn_num(level)}.", ())
                self.watching.remove(p)

    def _search(self, i: int) -> None:
        cfg = self.cfg
        shrink = self.contraction(i)
        if shrink is not None:
            self._last_contraction = (i, shrink)
        known = self._last_contraction
        if known is None or i - known[0] > cfg.contraction_memory:
            self.active = None
            return
        context, ctx_checks, trend = self.context(i)
        if context is None:
            self.active = None
            return
        p = self.active
        if p is None:
            p = self.active = Pattern(start_idx=known[1]["start"])
        p.context, p.context_checks, p.trend, p.contraction = context, ctx_checks, trend, known[1]
        if p.state == State.NONE:
            self._move(p, State.CONTRACTION, known[1]["start"], i, f"Khối lượng thu hẹp trong {known[1]['length']} phiên.", known[1]["checks"])
        self._try_test(p, i)

    def _try_test(self, p: Pattern, i: int) -> bool:
        support, kind = self.support_at(i)
        info = self.low_volume_test(i, support)
        if info is None:
            return False
        again = p.t0 is not None
        p.t0, p.t0_info, p.support, p.support_kind = i, {**info, "kind": self._t0_kind(i, p.contraction)}, float(support), kind
        swing = self._swing_low(i)
        p.swing_low = swing if swing is not None and swing <= self.b.c[i] else None      # đáy đã thủng từ trước thì không còn là hỗ trợ
        if not again:
            p.pid = f"LTSR-{self.b.index[i]:%Y%m%d}"
            self.patterns.append(p)
        self._move(p, State.LOW_VOLUME_TEST, i, i, f"Khối lượng {_x(info['vol_ratio'])} TB20, biên độ {vn_num(info['spread_atr'])} ATR gần vùng hỗ trợ.", info["checks"])
        return True

    def _after_test(self, p: Pattern, i: int) -> None:
        b, cfg = self.b, self.cfg
        assert p.t0 is not None
        info = self.sell_off(p, i)
        if info is not None:
            p.t1, p.t1_info = i, info
            self._move(p, State.SELL_OFF, i, i, f"Phiên giảm có khối lượng {_x(info['vol_t0'])} và biên độ {_x(info['spread_t0'])} phiên Test.", info["checks"])
            return
        rally = self.strong_rally(p, i)
        if rally is not None:
            self._fail(p, i, RALLIED, f"Phiên tăng mạnh có khối lượng {_x(rally['vol_t0'])} và biên độ {_x(rally['spread_t0'])} phiên Test, trước khi có phiên bán mạnh.")
            self._last_contraction = None
            self._close()
            return
        if b.v[i] <= b.v[p.t0] and self.context(i)[0] is not None and self._try_test(p, i):
            return
        if i - p.t0 >= cfg.t1_window:
            self._fail(p, i, TIMEOUT, f"Hết {cfg.t1_window} phiên sau phiên Test mà không có phiên bán mạnh.")
            self._last_contraction = None
            self._close()

    def _after_sell_off(self, p: Pattern, i: int) -> None:
        assert p.t1 is not None
        cfg, lost = self.cfg, p.t1_info["lost_level"]
        if lost is not None and p.reclaim is None and self.b.c[i] >= lost:
            p.reclaim = i
        m = self.metrics(p, i)
        fail = self._failure(p, i, m) if p.rejection is not None else None
        if p.rejection is None:
            found = self._rejection(p, i, m)
            if found is not None:
                p.rejection, p.rejection_kind = i, found[0]
                text = "Giá hồi mạnh, đóng cửa gần đỉnh phiên." if found[0] == ACTIVE else "Giá ngừng giảm, biên độ và khối lượng thu hẹp."
                self._move(p, State.REJECTION, i, i, text, found[1])
            else:
                fail = self._failure(p, i, m)
        if fail is not None:
            self._fail(p, i, *fail)
            self._close()
            return
        if p.rejection is None:
            return
        done = self._confirm(p, i, m)
        if done is not None and done[0] != EARLY:
            p.confirmation, p.confirm_variant, p.confirmed = done[0], done[1], i
            self._move(p, State.CONFIRMED, i, i, CONFIRM_TEXT[done[1]], done[2])
            self._close()
            return
        if done is not None and p.early is None:
            p.early, p.confirmation = i, EARLY
        again = self._retest(p, i) if i > p.rejection else None
        if again is not None:
            p.retest, p.retest_kind = again[0], again[1]
            self._move(p, State.RETEST, again[0], i, "Giá kiểm tra lại vùng đáy với khối lượng thấp hơn phiên bán mạnh."
                       if again[1] == HIGHER_LOW else "Giá xuyên nhẹ đáy phiên bán mạnh rồi lấy lại.", again[2])
        if i - p.t1 >= cfg.max_sessions:
            self._fail(p, i, TIMEOUT, f"Hết {cfg.max_sessions} phiên sau phiên bán mạnh mà chưa có xác nhận.")
            self._close()

    def run(self) -> "Engine":
        for i in range(self.b.n):
            self.step(i)
        return self

    # ------------------------------------------------------------------ mẫu hình hiện tại

    def current(self) -> Pattern | None:
        """Mẫu hình đang theo dõi; chưa có thì mẫu hình vừa kết thúc trong `recent_sessions` phiên, rồi đoạn thu hẹp."""
        last = self.b.n - 1
        if self.active is not None and self.active.t0 is not None:
            return self.active
        recent = [p for p in self.patterns if p.end_idx is not None and last - p.end_idx <= self.cfg.recent_sessions]
        # Mẫu hình hết hạn ngay sau phiên Test không che đoạn thu hẹp mới
        strong = [p for p in recent if p.t1 is not None]
        if strong:
            return max(strong, key=lambda p: p.end_idx or 0)
        return self.active or (recent[-1] if recent else None)

    def data_problem(self) -> str | None:
        """Lý do dữ liệu phiên cuối không dùng được; None là dùng được."""
        b, cfg, i = self.b, self.cfg, self.b.n - 1
        if b.n < cfg.min_bars:
            return f"Chỉ có {b.n} phiên, cần ít nhất {cfg.min_bars}."
        if not (b.v > 0).any():
            return "Không có dữ liệu khối lượng."
        if b.zeros[i] > cfg.zero_volume_max:
            return f"{int(b.zeros[i])} trong {cfg.zero_volume_window} phiên gần nhất không có khớp lệnh."
        if not b.usable[i]:
            return "Phiên gần nhất không có khớp lệnh hoặc thiếu giá."
        if not b.atr[i] > 0:
            return "Giá không dao động, chưa tính được ATR."
        return None


CONFIRM_TEXT = {
    "over_retest": "Nến tăng vượt đỉnh phiên kiểm tra lại, giá giữ trên hỗ trợ.",
    "over_sell_off": "Nến tăng vượt đỉnh phiên bán mạnh.",
    "small_base": "Giá thoát lên khỏi cấu trúc nhỏ hình thành sau phiên bán mạnh.",
    "higher_low_high": "Đáy sau cao hơn, rồi giá vượt đỉnh nhịp hồi trước.",
    "v_reversal": "Giá hồi nhanh vượt đỉnh phiên bán mạnh, không qua kiểm tra lại.",
}


def run_ltsr(result: AnalysisResult, cfg: LtsrConfig) -> Engine:
    return Engine(result, cfg).run()
