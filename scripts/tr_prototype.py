"""Bản mẫu của đặc tả Trading Range (#116, docs/trading-range.md#đặc-tả-engine-mới), CHỈ để đo trên tập Development.

Không phải engine của sản phẩm: không file nào trong `wyckoff/` dùng nó, không đọc sự kiện hay pha. Chạy từng phiên từ trái sang phải,
mỗi bước chỉ đọc dữ liệu tới phiên đó.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class SpecConfig:
    reversal_atr: float = 1.5
    zone_tol_atr: float = 0.6
    zone_max_atr: float = 0.8
    min_reactions: int = 2
    min_turns: int = 3
    min_bars: int = 15
    min_inside: float = 0.80
    max_efficiency: float = 0.3
    max_drift: float = 0.5
    min_height: float = 2.0
    max_height: float = 8.0
    max_lookback: int = 250
    max_pivots: int = 40
    same_price_iou: float = 0.7
    developing_max_bars: int = 60
    exit_atr: float = 0.5
    exit_run: int = 3
    accept_m: int = 5
    accept_w: int = 10
    return_bars: int = 3
    recent_bars: int = 20
    min_recent_inside: float = 0.5
    fit_inside: float = 0.75
    reaction_age_max: int = 40
    height_tie: float = 0.10
    hysteresis_bars: int = 3


@dataclass(frozen=True)
class Reaction:
    idx: int
    confirmed_idx: int
    side: int            # 1 = kháng cự (đỉnh), -1 = hỗ trợ (đáy)
    wick: float
    body: float
    locked: bool


@dataclass(frozen=True)
class Zone:
    outer: float
    inner: float
    reactions: tuple[Reaction, ...]


@dataclass
class ExitWatch:
    """Vòng đời của một vùng giá: rời vùng, chờ, biết đã thoát (mục 4 của đặc tả)."""
    support: float
    resistance: float
    atr: float
    cfg: SpecConfig
    status: str = "ACTIVE"
    side: int = 0
    break_idx: int | None = None
    exit_idx: int | None = None
    back: int = 0

    def step(self, t: int, close: np.ndarray) -> None:
        if self.exit_idx is not None:
            return
        c = self.cfg
        side = 1 if close[t] > self.resistance else -1 if close[t] < self.support else 0
        if side and side != self.side:
            self.side, self.break_idx, self.status = side, t, "PENDING_UP" if side > 0 else "PENDING_DOWN"
        if not self.side:
            return
        if side == 0:
            self.back += 1
            if self.back >= c.return_bars:
                self.status, self.side, self.break_idx, self.back = "ACTIVE", 0, None, 0
            return
        self.back = 0
        edge = self.resistance if side > 0 else self.support
        over = side * (close[max(self.break_idx, t - c.accept_w + 1):t + 1] - edge)
        if (len(over) >= c.exit_run and (over[-c.exit_run:] > c.exit_atr * self.atr).all()) or (over > 0).sum() >= c.accept_m:
            self.status, self.exit_idx = "EXITED_UP" if side > 0 else "EXITED_DOWN", t


@dataclass
class Range:
    start_idx: int
    detected_idx: int
    support: Zone
    resistance: Zone
    atr: float
    watch: ExitWatch
    confirmed_idx: int | None = None      # None = DEVELOPING
    invalid_idx: int | None = None

    @property
    def low(self) -> float:
        return self.support.outer

    @property
    def high(self) -> float:
        return self.resistance.outer

    @property
    def height(self) -> float:
        return self.high - self.low

    @property
    def open(self) -> bool:
        return self.invalid_idx is None and self.watch.exit_idx is None

    def end_idx(self, last: int) -> int:
        """Phiên cuối thuộc TR; còn mở thì là phiên cuối dữ liệu."""
        return last if self.watch.exit_idx is None else self.watch.break_idx - 1


@dataclass
class Result:
    confirmed: list[Range]
    developing: list[Range]               # còn mở ở phiên cuối
    primary: list[Range | None]           # từng phiên
    reactions: list[Reaction]
    windows: list[dict] = field(default_factory=list)   # chỉ khi `trace`: mọi cửa sổ đã xét và điều kiện trượt


class ReactionTracker:
    """Zigzag trên High, Low: điểm quay đầu chỉ được biết khi giá đi ngược `reversal_atr` ATR."""

    def __init__(self, df: pd.DataFrame, k: float):
        self.h, self.l, self.c, self.a = (df[x].to_numpy(dtype=float) for x in ("high", "low", "close", "atr"))
        self.up_lock, self.down_lock = (df[x].to_numpy(dtype=bool) for x in ("ceiling_locked", "floor_locked"))
        self.k, self.dir, self.hi, self.lo = k, 0, None, None

    def _make(self, i: int, t: int, side: int) -> Reaction:
        near = self.c[max(0, i - 1):min(i + 1, t) + 1]
        return Reaction(i, t, side, float(self.h[i] if side > 0 else self.l[i]), float(near.max() if side > 0 else near.min()),
                        bool((self.up_lock if side > 0 else self.down_lock)[i]))

    def step(self, t: int) -> Reaction | None:
        h, lo = self.h, self.l
        if self.hi is None:
            self.hi = self.lo = t
            return None
        if self.dir >= 0 and h[t] >= h[self.hi]:
            self.hi = t
        if self.dir <= 0 and lo[t] <= lo[self.lo]:
            self.lo = t
        gap = self.k * self.a[t]
        if self.dir >= 0 and self.hi < t and h[self.hi] - lo[t] >= gap:
            out = self._make(self.hi, t, 1)
            self.dir, self.lo = -1, self.hi + 1 + int(np.argmin(lo[self.hi + 1:t + 1]))
            return out
        if self.dir <= 0 and self.lo < t and h[t] - lo[self.lo] >= gap:
            out = self._make(self.lo, t, -1)
            self.dir, self.hi = 1, self.lo + 1 + int(np.argmax(h[self.lo + 1:t + 1]))
            return out
        return None


def build_zone(reactions: list[Reaction], side: int, atr: float, cfg: SpecConfig, min_size: int) -> Zone | None:
    """Cụm ngoài cùng có ít nhất `min_size` phản ứng; phản ứng vượt ra ngoài cụm là cú bị từ chối, không nới biên."""
    s = sorted((r for r in reactions if r.side == side), key=lambda r: -side * r.wick)
    for i, first in enumerate(s):
        group = [r for r in s[i:] if abs(r.wick - first.wick) <= cfg.zone_tol_atr * atr]
        if len(group) < min_size:
            continue
        if all(r.locked for r in group):
            return None
        cap = first.wick - side * cfg.zone_max_atr * atr
        inner = group[-1].body
        return Zone(first.wick, max(inner, cap) if side > 0 else min(inner, cap), tuple(sorted(group, key=lambda r: r.idx)))
    return None


def iou(a0: float, a1: float, b0: float, b1: float) -> float:
    union = max(a1, b1) - min(a0, b0)
    return max(0.0, min(a1, b1) - max(a0, b0)) / union if union > 0 else 0.0


def check_window(s: int, t: int, sup: Zone, res: Zone, atr: float, close: np.ndarray, path: np.ndarray, cfg: SpecConfig) -> list[str]:
    """Tên các điều kiện trượt của cửa sổ [s, t]; rỗng là đạt hết."""
    low, high, height = sup.outer, res.outer, res.outer - sup.outer
    fails = []
    if len(sup.reactions) < cfg.min_reactions or len(res.reactions) < cfg.min_reactions:
        fails.append("reactions")
    sides = [r.side for r in sorted(sup.reactions + res.reactions, key=lambda r: r.idx)]
    if 1 + sum(x != y for x, y in zip(sides, sides[1:])) < cfg.min_turns:
        fails.append("turns")
    if t - s < cfg.min_bars:
        fails.append("length")
    if height < cfg.min_height * atr or sup.inner >= res.inner:
        fails.append("too_low")
    if height > cfg.max_height * atr:
        fails.append("too_tall")
    seg = close[s:t + 1]
    if ((seg >= low) & (seg <= high)).mean() < cfg.min_inside:
        fails.append("inside")
    if abs(seg[-1] - seg[0]) > cfg.max_efficiency * max(path[t] - path[s], 1e-9):
        fails.append("efficiency")
    x = np.arange(len(seg)) - (len(seg) - 1) / 2
    if height <= 0 or abs(x @ seg / max(x @ x, 1e-9)) * len(seg) > cfg.max_drift * height:
        fails.append("drift")
    watch = ExitWatch(low, high, atr, cfg)
    for u in range(s, t + 1):
        watch.step(u, close)
    if watch.exit_idx is not None:
        fails.append("exited")
    return fails


def _duplicate(r: Range, s: int, low: float, high: float, cfg: SpecConfig) -> bool:
    return iou(low, high, r.low, r.high) >= cfg.same_price_iou and (r.watch.exit_idx is None or s <= r.watch.exit_idx)


def select_primary(ranges: list[Range], reactions: list[Reaction], t: int, close: np.ndarray, cfg: SpecConfig) -> list[Range]:
    """Các TR đủ điều kiện tại `t`, TR thắng đứng đầu."""
    ok = []
    for r in ranges:
        if not r.open:
            continue
        seg = close[max(r.start_idx, t - cfg.recent_bars + 1):t + 1]
        inside = float(((seg >= r.low) & (seg <= r.high)).mean())
        near = cfg.zone_tol_atr * r.atr
        touched = any(t - x.idx < cfg.reaction_age_max and abs(x.wick - (r.high if x.side > 0 else r.low)) <= near for x in reactions)
        if inside >= cfg.min_recent_inside and touched:
            ok.append((r, inside))
    pool = [r for r, inside in ok if inside >= cfg.fit_inside] or [r for r, _ in ok]
    if not pool:
        return []
    lowest = min(r.height for r in pool)
    best = min((r for r in pool if r.height <= lowest * (1 + cfg.height_tie)), key=lambda r: r.confirmed_idx)
    return [best] + [r for r, _ in ok if r is not best]


def run(df: pd.DataFrame, cfg: SpecConfig = SpecConfig(), trace: bool = False) -> Result:
    """`df` có chỉ báo và cờ trần sàn (`tr_compare.prepare`)."""
    close, atr = df["close"].to_numpy(dtype=float), df["atr"].to_numpy(dtype=float)
    path = np.r_[0.0, np.abs(np.diff(close))].cumsum()
    tracker = ReactionTracker(df, cfg.reversal_atr)
    reactions: list[Reaction] = []
    confirmed: list[Range] = []
    developing: list[Range] = []
    windows: list[dict] = []
    primaries: list[Range | None] = []
    primary: Range | None = None
    rival: tuple[Range | None, int] = (None, 0)
    for t in range(len(df)):
        if np.isnan(atr[t]):
            primaries.append(None)
            continue
        for r in confirmed + developing:
            if r.open:
                r.watch.step(t, close)
        for r in developing:
            if r.invalid_idx is None and (r.watch.exit_idx is not None or t - r.start_idx > cfg.developing_max_bars):
                r.invalid_idx = t
        developing = [r for r in developing if r.invalid_idx is None]
        new = tracker.step(t)
        if new is not None:
            reactions.append(new)
            recent = [r for r in reactions[-cfg.max_pivots:] if t - r.idx <= cfg.max_lookback]
            for m, first in enumerate(recent):
                group, a, s = recent[m:], float(atr[t]), first.idx
                sup, res = (build_zone(group, side, a, cfg, cfg.min_reactions) for side in (-1, 1))
                full = sup is not None and res is not None
                if not full:
                    if sup is None and res is None:
                        continue
                    one = [build_zone(group, side, a, cfg, 1) for side in (-1, 1)]
                    sup, res = sup or one[0], res or one[1]
                    if sup is None or res is None:
                        continue
                if first not in sup.reactions + res.reactions:
                    continue
                fails = check_window(s, t, sup, res, a, close, path, cfg)
                if trace:
                    windows.append({"s": s, "t": t, "low": sup.outer, "high": res.outer, "fails": fails})
                if full and not fails:
                    if not any(_duplicate(r, s, sup.outer, res.outer, cfg) for r in confirmed):
                        seen = [r for r in developing if _duplicate(r, s, sup.outer, res.outer, cfg)]
                        developing = [r for r in developing if r not in seen]
                        confirmed.append(Range(s, min((r.detected_idx for r in seen), default=t), sup, res, a,
                                               ExitWatch(sup.outer, res.outer, a, cfg), confirmed_idx=t))
                elif not full and not set(fails) - {"reactions", "turns", "length"}:
                    if not any(_duplicate(r, s, sup.outer, res.outer, cfg) for r in confirmed + developing):
                        developing.append(Range(s, t, sup, res, a, ExitWatch(sup.outer, res.outer, a, cfg)))
        ranked = select_primary(confirmed, reactions, t, close, cfg)
        best = ranked[0] if ranked else None
        if primary is None or not any(r is primary for r in ranked):
            primary, rival = best, (None, 0)
        elif best is not primary:
            rival = (best, rival[1] + 1 if rival[0] is best else 1)
            if rival[1] >= cfg.hysteresis_bars:
                primary, rival = best, (None, 0)
        else:
            rival = (None, 0)
        primaries.append(primary)
    return Result(confirmed, developing, primaries, reactions, windows)


def fail_counts(windows: list[dict]) -> Counter:
    return Counter(f for w in windows for f in w["fails"])
