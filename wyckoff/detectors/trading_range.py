"""Phát hiện vùng đi ngang (trading range) theo cách online, không nhìn trước.

Duyệt từng phiên t:
- Chưa có range: xét các swing đã xác nhận đến t (confirmed_idx <= t). Tìm điểm bắt đầu
  sớm nhất s (là một swing) sao cho trên [s, t]:
    * >= min_swing_highs swing high và >= min_swing_lows swing low
    * resistance = max(swing high), support = min(swing low), height <= max_height_atr * ATR_t
    * t - s >= min_bars
    * mọi close nằm trong [support - tol*ATR, resistance + tol*ATR]
    * |độ dốc hồi quy close| / ATR_t <= max_slope_atr
    * H9 (docs/h9-preregistration.md, mặc định tắt): `min_boundary_touches` swing trong `touch_tolerance_atr` ATR quanh mỗi biên;
      `contraction_lookback` > 0 thì thêm ATR_t <= `contraction_max_atr_ratio` x ATR trung bình của đoạn trước s, và volume
      trung bình của [s, t] không cao hơn đoạn trước s
    * `boundary: structural` (#52): resistance = High cao nhất, support = Low thấp nhất của mọi phiên trong [s, t]
      (Structural Boundary); cửa sổ vẫn tìm bằng swing như trên
    * `boundary: close`: resistance = close cao nhất, support = close thấp nhất của mọi phiên trong [s, t]; râu vượt ra
      ngoài là cú xuyên bị từ chối (Spring, UT), không nới biên; cửa sổ vẫn kiểm tra chiều cao và độ lệch close
      bằng High/Low như `structural`, chỉ biên cuối cùng lấy theo close
    * `boundary: cluster`: support như `close_support`; resistance là High cao nhất được một phiên khác, cách tối thiểu
      `cluster_min_gap` phiên, chạm lại trong `touch_tolerance_atr` ATR; không thấp hơn close cao nhất (râu đơn lẻ không nới biên)
    * `boundary: close_support`: như `close` cho support, resistance giữ High cao nhất như `structural`
  -> range được xác nhận tại t, biên cố định từ đây: râu vượt biên về sau mà close không được chấp nhận ngoài biên
  (quy tắc thoát bên dưới) không nới biên. Acceptance Boundary (phân vị close, chỉ ghi nhận) chốt cùng lúc. Bối cảnh (sau nhịp giảm / sau nhịp tăng /
  trung tính / chưa rõ) tính từ lợi suất `context_lookback` phiên trước s.
- Đang có range: nếu close vượt resistance + exit_atr*ATR (hoặc dưới support - exit_atr*ATR)
  exit_bars phiên liên tiếp thì range kết thúc tại phiên trước chuỗi đó, xác nhận tại t.
  `shallow_exit_wait` > 0 (thoát nông chờ xác nhận): nếu chưa close nào trong chuỗi vượt biên quá `shallow_exit_atr` ATR thì
  chưa xác nhận; chờ tối đa `shallow_exit_wait` phiên: close quay lại trong [support, resistance] thì range tiếp tục (cú xuyên là
  Spring / UT), close vượt biên quá `shallow_exit_atr` ATR hoặc hết hạn thì xác nhận thoát tại phiên đó. Trong lúc chờ range vẫn
  hoạt động, biên không đổi.
  `deep_exit_negation` (cùng với `shallow_exit_wait` > 0): phiên close vượt biên quá `shallow_exit_atr` ATR chỉ được tính là thoát
  sâu ở phiên sau, nếu phiên sau không phủ định nó. Phủ định cú thoát xuống: phiên sau có volume >= `negation_min_vol_ratio` x TB20,
  close_pos >= `negation_close_pos`, close > open, và close >= open phiên thoát (hoặc khóa trần); đối xứng với thoát lên. Bị phủ
  định thì cú thoát sâu tính như thoát nông (chờ lấy lại range như trên). Quyết định tại phiên sau, chỉ dùng dữ liệu đến đó.
- Gộp range sau cú thoát thất bại (`merge_failed_exit`): range mới tìm được tại t bắt đầu không quá `merge_max_gap` phiên sau range
  vừa thoát, và từ `merge_min_inside` số close của `min_bars` phiên gần t nằm trong biên range cũ thì hai range là một cấu trúc. Range xác nhận tại t
  lấy support là close thấp nhất, resistance là vùng High được chạm lại (`_cluster_top`) kể từ đầu range cũ; đầu range lùi về
  phiên sớm nhất mà mọi close từ đó còn trong biên. Range cũ giữ nguyên trong nhật ký (đã thoát), không sửa quá khứ.
- Neo vào nhịp phản ứng tự động (`anchor_reaction`): ngay trước cửa sổ có swing low là close thấp nhất `anchor_trend_bars` phiên và
  thấp hơn support thì support dời về đó (đáy của nhịp giảm, nơi bắt đầu phản ứng tự động); sau nhịp tăng thì đối xứng với
  resistance. Chiều cao mới không quá `anchor_max_height_atr` ATR_t. Đầu range lùi như khi gộp, không trước phiên xác nhận thoát
  của range cũ.
- Neo SC–AR (`anchors`): tại phiên AR xác nhận, nếu chưa có range và chiều cao <= max_height_atr * ATR_t thì mở range
  theo đáy SC và đỉnh AR, ưu tiên trước cách dựng từ swing.
"""
from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

from wyckoff.config import RANGE_BOUNDARIES, RangeConfig
from wyckoff.detectors.models import CTX_AFTER_DECLINE, CTX_AFTER_RISE, CTX_NEUTRAL, CTX_UNKNOWN, Swing, TradingRange


@dataclass(frozen=True)
class RangeAnchor:
    """Biên range lấy từ SC và AR; chỉ được biết tại `confirmed_idx` (phiên AR xác nhận)."""
    start_idx: int
    confirmed_idx: int
    support: float
    resistance: float


# Các kiểu biên đọc High/Low của mọi phiên trong cửa sổ, không chỉ pivot
_BAR_BOUNDARIES = ("structural", "close", "close_support", "cluster")


def _cluster_top(high: np.ndarray, close: np.ndarray, tol: float, gap: int) -> float:
    """High cao nhất được chạm lại bởi một phiên cách tối thiểu `gap` phiên trong sai số `tol`; ít nhất bằng close cao nhất."""
    floor = float(close.max())
    bars = np.arange(len(high))
    for k in np.argsort(-high, kind="stable"):
        if high[k] <= floor:
            break
        if bool(((np.abs(high - high[k]) <= tol) & (np.abs(bars - k) >= gap)).any()):
            return float(high[k])
    return floor


def _slope(values: np.ndarray) -> float:
    x = np.arange(len(values), dtype=float)
    return float(np.polyfit(x, values, 1)[0])


def _try_form_range(
    t: int, swings: list[Swing], close: np.ndarray, atr_t: float, cfg: RangeConfig,
    atr: np.ndarray | None = None, volume: np.ndarray | None = None,
    high: np.ndarray | None = None, low: np.ndarray | None = None,
) -> tuple[int, float, float] | None:
    """`atr`, `volume`: chỉ cần khi bật `contraction_lookback` (H9b); `high`, `low`: chỉ cần khi `boundary` là
    `structural` (#52), `close` hoặc `close_support`. Mọi phép tính chỉ đọc các phiên <= t."""
    for j in range(len(swings)):
        window = swings[j:]
        s_idx = window[0].idx
        if t - s_idx < cfg.min_bars:
            return None  # các điểm bắt đầu sau còn ngắn hơn
        highs = [s.price for s in window if s.kind == "high"]
        lows = [s.price for s in window if s.kind == "low"]
        if len(highs) < cfg.min_swing_highs or len(lows) < cfg.min_swing_lows:
            continue
        if cfg.boundary in _BAR_BOUNDARIES and high is not None and low is not None:
            # Structural Boundary: High cao nhất và Low thấp nhất của mọi phiên trong [s, t], kể cả phiên không phải pivot
            resistance, support = float(high[s_idx:t + 1].max()), float(low[s_idx:t + 1].min())
        else:
            resistance, support = max(highs), min(lows)
        if resistance - support > cfg.max_height_atr * atr_t:
            continue
        if cfg.min_boundary_touches > 0:
            # H9a: mỗi biên phải được kiểm tra nhiều lần; swing tạo ra biên tự nó là một lần chạm
            near = cfg.touch_tolerance_atr * atr_t
            if sum(h >= resistance - near for h in highs) < cfg.min_boundary_touches                     or sum(lo <= support + near for lo in lows) < cfg.min_boundary_touches:
                continue
        if cfg.contraction_lookback > 0:
            # H9b: biến động và volume lắng xuống so với đoạn ngay trước range
            a = s_idx - cfg.contraction_lookback
            if a < 0 or atr is None or volume is None:
                continue
            before = atr[a:s_idx]
            if np.isnan(before).any() or atr_t > cfg.contraction_max_atr_ratio * before.mean():
                continue
            if volume[s_idx:t + 1].mean() > volume[a:s_idx].mean():
                continue
        seg = close[s_idx:t + 1]
        tol = cfg.close_tolerance_atr * atr_t
        if seg.max() > resistance + tol or seg.min() < support - tol:
            continue
        if abs(_slope(seg)) / atr_t > cfg.max_slope_atr:
            continue
        if cfg.boundary == "close":
            # Cửa sổ đã qua kiểm tra bằng High/Low; biên đặt theo close cao nhất, thấp nhất để bỏ râu nến bị từ chối
            return s_idx, float(seg.min()), float(seg.max())
        if cfg.boundary == "close_support":
            # Hỗ trợ theo close thấp nhất (bỏ râu dưới bị từ chối), kháng cự giữ High cao nhất (vượt râu mới là breakout)
            return s_idx, float(seg.min()), resistance
        if cfg.boundary == "cluster" and high is not None:
            return s_idx, float(seg.min()), _cluster_top(high[s_idx:t + 1], seg, cfg.touch_tolerance_atr * atr_t, cfg.cluster_min_gap)
        return s_idx, support, resistance
    return None


def _merge_with_previous(
    prev: TradingRange, floor_idx: int, t: int, s_idx: int, high: np.ndarray, close: np.ndarray, atr_t: float, cfg: RangeConfig,
) -> tuple[int, float, float] | None:
    """Biên gộp của range vừa thoát `prev` với range mới [s_idx, t]; None khi giá chưa trở lại range cũ. Chỉ đọc các phiên <= t.
    `floor_idx`: phiên sớm nhất được lùi tới (ngay sau range trước `prev`)."""
    if s_idx - prev.end_idx > cfg.merge_max_gap or t - prev.start_idx > cfg.max_lookback:
        return None
    # Xét các phiên gần t: điều cần biết là giá đã trở lại range cũ chưa, không phải nó đã ở ngoài bao lâu
    new = close[max(s_idx, t - cfg.min_bars):t + 1]
    if ((new >= prev.support) & (new <= prev.resistance)).mean() < cfg.merge_min_inside:
        return None
    seg = close[prev.start_idx:t + 1]
    support = float(seg.min())
    resistance = _cluster_top(high[prev.start_idx:t + 1], seg, cfg.touch_tolerance_atr * atr_t, cfg.cluster_min_gap)
    if resistance - support > cfg.merge_max_height_atr * max(atr_t, prev.atr_at_confirm):
        return None
    return _extend_back(prev.start_idx, max(floor_idx, t - cfg.max_lookback), close, support, resistance), support, resistance


def _extend_back(start: int, floor_idx: int, close: np.ndarray, support: float, resistance: float) -> int:
    """Lùi đầu range về phiên sớm nhất (không trước `floor_idx`) mà mọi close từ đó còn trong biên."""
    while start - 1 >= floor_idx and support <= close[start - 1] <= resistance:
        start -= 1
    return start


def _anchor_to_reaction(
    found: tuple[int, float, float], floor_idx: int, t: int, swings: list[Swing], high: np.ndarray, close: np.ndarray, atr_t: float,
    cfg: RangeConfig,
) -> tuple[int, float, float]:
    """Dời một biên về đáy (đỉnh) của xu hướng trước, nơi mở ra nhịp phản ứng tự động. `swings`: đã xác nhận tới t.
    Không có điểm neo hợp lệ thì trả nguyên `found`."""
    s_idx, support, resistance = found
    for s in sorted((x for x in swings if s_idx - cfg.anchor_max_bars <= x.idx < s_idx), key=lambda x: -x.idx):
        past = close[max(0, s.idx - cfg.anchor_trend_bars):s.idx + 1]
        if s.kind == "low" and close[s.idx] < support and close[s.idx] <= past.min():
            lo, hi = float(close[s.idx:t + 1].min()), max(resistance, float(high[s.idx:t + 1].max()))
        elif s.kind == "high" and close[s.idx] > resistance and close[s.idx] >= past.max():
            lo, hi = min(support, float(close[s.idx:t + 1].min())), float(high[s.idx:t + 1].max())
        else:
            continue
        if hi - lo > cfg.anchor_max_height_atr * atr_t:
            return found
        return _extend_back(s.idx, max(floor_idx, t - cfg.max_lookback), close, lo, hi), lo, hi
    return found


def classify_context(close: np.ndarray, start_idx: int, cfg: RangeConfig) -> tuple[str, float | None]:
    """Bối cảnh range theo lợi suất `context_lookback` phiên trước phiên bắt đầu (chỉ dùng dữ liệu quá khứ)."""
    if start_idx < cfg.context_lookback:
        return CTX_UNKNOWN, None
    ret = float(close[start_idx] / close[start_idx - cfg.context_lookback] - 1)
    if ret <= cfg.after_decline_max_return:
        return CTX_AFTER_DECLINE, ret
    if ret >= cfg.after_rise_min_return:
        return CTX_AFTER_RISE, ret
    return CTX_NEUTRAL, ret


def detect_trading_ranges(
    df: pd.DataFrame, swings: list[Swing], cfg: RangeConfig | None = None, anchors: list[RangeAnchor] | None = None
) -> list[TradingRange]:
    """`df` phải có cột `atr` (từ add_indicators)."""
    cfg = cfg or RangeConfig()
    if cfg.boundary not in RANGE_BOUNDARIES:
        raise ValueError(f"ranges.boundary không hợp lệ: {cfg.boundary!r}, chọn một trong {RANGE_BOUNDARIES}")
    if not 0 < cfg.acceptance_quantile < 0.5:
        raise ValueError(f"ranges.acceptance_quantile phải trong (0; 0,5): {cfg.acceptance_quantile!r}")
    close = df["close"].to_numpy(dtype=float)
    atr = df["atr"].to_numpy(dtype=float)
    volume = df["volume"].to_numpy(dtype=float) if cfg.contraction_lookback > 0 else None
    structural = cfg.boundary in _BAR_BOUNDARIES
    high = df["high"].to_numpy(dtype=float) if structural or cfg.merge_failed_exit or cfg.anchor_reaction else None
    low = df["low"].to_numpy(dtype=float) if structural else None

    negation = cfg.deep_exit_negation and cfg.shallow_exit_wait > 0
    if negation:
        n_all = len(df)
        opn = df["open"].to_numpy(dtype=float)
        vr = df["vol_ratio"].to_numpy(dtype=float)
        cp = df["close_pos"].to_numpy(dtype=float)
        ceil_lock = df["ceiling_locked"].to_numpy(dtype=bool) if "ceiling_locked" in df.columns else np.zeros(n_all, dtype=bool)
        floor_lock = df["floor_locked"].to_numpy(dtype=bool) if "floor_locked" in df.columns else np.zeros(n_all, dtype=bool)

    def negated(d: int, t: int, direction: str) -> bool:
        """Phiên t phủ định cú thoát sâu ở phiên d (= t - 1) theo chiều `direction`."""
        if not vr[t] >= cfg.negation_min_vol_ratio:
            return False
        if direction == "down":
            return bool(cp[t] >= cfg.negation_close_pos and close[t] > opn[t] and (close[t] >= opn[d] or ceil_lock[t]))
        return bool(cp[t] <= 1 - cfg.negation_close_pos and close[t] < opn[t] and (close[t] <= opn[d] or floor_lock[t]))

    def acceptance(s_idx: int, t: int) -> dict[str, float]:
        seg = close[s_idx:t + 1]
        q = cfg.acceptance_quantile
        return {"upper_acceptance": float(np.quantile(seg, 1 - q)), "lower_acceptance": float(np.quantile(seg, q))}
    dates = df.index
    n = len(df)
    swings = sorted(swings, key=lambda s: s.idx)
    anchor_at = {a.confirmed_idx: a for a in anchors or []}

    ranges: list[TradingRange] = []
    active: TradingRange | None = None
    outside_dir: str | None = None
    outside_count = 0
    pending: int | None = None      # phiên đủ exit_bars của cú thoát nông đang chờ xác nhận
    deep_run = False                # chuỗi ngoài biên hiện tại đã có close vượt biên quá shallow_exit_atr ATR
    deep_cand: tuple[int, str | None] | None = None   # deep_exit_negation: phiên thoát sâu và chiều, chờ phiên sau phủ định
    prev_deep = False
    last_end_idx = -1

    for t in range(n):
        if np.isnan(atr[t]):
            continue
        if active is None:
            anchor = anchor_at.get(t)
            if anchor is not None and 0 < anchor.resistance - anchor.support <= cfg.max_height_atr * atr[t]:
                context, prior_return = classify_context(close, anchor.start_idx, cfg)
                active = TradingRange(
                    range_id=len(ranges), start_idx=anchor.start_idx, start_date=dates[anchor.start_idx],
                    end_idx=t, end_date=dates[t], confirmed_idx=t, confirmed_date=dates[t],
                    support=anchor.support, resistance=anchor.resistance, atr_at_confirm=float(atr[t]),
                    context=context, prior_return=prior_return, anchored=True,  # type: ignore[arg-type]
                    **acceptance(anchor.start_idx, t),
                )
                outside_dir, outside_count = None, 0
                continue
            avail = [
                s for s in swings
                if s.confirmed_idx <= t and s.idx > last_end_idx and s.idx >= t - cfg.max_lookback
            ]
            found = _try_form_range(t, avail, close, atr[t], cfg, atr, volume, high, low)
            if found:
                s_idx, support, resistance = found
                if cfg.merge_failed_exit and ranges:
                    floor_idx = ranges[-2].end_idx + 1 if len(ranges) > 1 else 0
                    merged = _merge_with_previous(ranges[-1], floor_idx, t, s_idx, high, close, atr[t], cfg)
                    s_idx, support, resistance = merged or found
                if cfg.anchor_reaction and (s_idx, support, resistance) == found:
                    floor_idx = (ranges[-1].end_confirmed_idx or 0) if ranges else 0
                    s_idx, support, resistance = _anchor_to_reaction(found, floor_idx, t, avail, high, close, atr[t], cfg)
                context, prior_return = classify_context(close, s_idx, cfg)
                active = TradingRange(
                    range_id=len(ranges), start_idx=s_idx, start_date=dates[s_idx],
                    end_idx=t, end_date=dates[t], confirmed_idx=t, confirmed_date=dates[t],
                    support=support, resistance=resistance, atr_at_confirm=float(atr[t]),
                    context=context, prior_return=prior_return,  # type: ignore[arg-type]
                    **acceptance(s_idx, t),
                )
                outside_dir, outside_count = None, 0
            continue

        thr = cfg.exit_atr * atr[t]
        direction = "up" if close[t] > active.resistance + thr else "down" if close[t] < active.support - thr else None
        deep = cfg.shallow_exit_wait > 0 and (close[t] > active.resistance + cfg.shallow_exit_atr * atr[t]
                                              or close[t] < active.support - cfg.shallow_exit_atr * atr[t])
        if negation:
            # Cú thoát sâu ở phiên trước được tính từ phiên này nếu không bị phủ định; cú thoát sâu ở phiên này chờ phiên sau
            prev_deep = (deep_cand is not None and deep_cand[0] == t - 1 and deep_cand[1] == outside_dir
                         and not negated(deep_cand[0], t, deep_cand[1]))
            deep_cand = (t, direction) if deep else None
        if pending is not None:
            inside = close[t] >= active.support if outside_dir == "down" else close[t] <= active.resistance
            if inside:                          # lấy lại range: thoát nông thất bại, range tiếp tục
                pending, outside_dir, outside_count, deep_run, deep_cand = None, None, 0, False, None
                active = replace(active, end_idx=t, end_date=dates[t])
                continue
            deep = prev_deep if negation else deep and direction == outside_dir
            if not deep and t - pending < cfg.shallow_exit_wait:
                continue                        # vẫn chờ: end_idx giữ ở phiên trước chuỗi ngoài biên
            direction = outside_dir
            outside_count = cfg.exit_bars
        elif direction is None:
            outside_dir, outside_count, deep_run = None, 0, False
            active = replace(active, end_idx=t, end_date=dates[t])
            continue
        else:
            if negation:
                deep = prev_deep and direction == outside_dir
            outside_count = outside_count + 1 if direction == outside_dir else 1
            deep_run = deep or (deep_run and direction == outside_dir)
            outside_dir = direction
            if outside_count >= cfg.exit_bars and cfg.shallow_exit_wait > 0 and not deep_run:
                pending = t                     # thoát nông: chờ xác nhận
                continue
        if outside_count >= cfg.exit_bars:
            ended = replace(
                active, end_confirmed_idx=t, end_confirmed_date=dates[t], exit_direction=direction  # type: ignore[arg-type]
            )
            ranges.append(ended)
            last_end_idx = ended.end_idx
            active, outside_dir, outside_count, pending, deep_run, deep_cand = None, None, 0, None, False, None

    if active is not None:
        ranges.append(replace(active, end_idx=n - 1, end_date=dates[n - 1]))
    return ranges
