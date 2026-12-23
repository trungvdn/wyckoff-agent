"""Luật gieo hạt của Dự Đoán Phiên Mai (#103, docs/games.md#dự-đoán-phiên-mai): ô kết quả, phần hái được theo số hạt, cách
gieo của hệ thống. Toàn hàm tất định trên nến VN-Index đã có, không gọi mạng, không database.

Không look-ahead: `scene` của phiên `day` chỉ đọc nến **trước** `day`; đếm tần suất cũng chỉ trên cặp phiên đã đóng.
"""
from __future__ import annotations

import random
from bisect import bisect_left
from datetime import date
from typing import Any, Sequence

Row = tuple[date, float, float]          # ngày, giá đóng cửa, khối lượng

ZONES = 5
STRIP = 20                # số phiên trên dải lịch sử
NEIGHBOURS = 150          # số phiên cũ giống nhất dùng để đếm
WARMUP = 40               # bỏ những phiên đầu file, trung bình chưa ổn định
EWM_SPAN = 10             # độ rung: trung bình mũ của |% thay đổi|
PRACTICE_BACK = 700       # vườn tập lấy trong 700 phiên gần nhất
PRACTICE_GAP = 12         # và bỏ các phiên vừa qua, người chơi còn nhớ

BEDS = (
    {"id": "index", "title": "VN-Index mai đi đâu?", "labels": ("Rơi mạnh", "Rơi", "Quanh đây", "Tăng", "Tăng mạnh")},
    {"id": "volume", "title": "Chợ mai đông hay vắng?", "labels": ("Vắng hẳn", "Vắng bớt", "Như nay", "Đông lên", "Đông hẳn")},
)

Plots = list[list[int]]


def zone_of(pct: float, edges: Sequence[float]) -> int:
    """Ô chứa mức thay đổi `pct`; đúng mốc thì thuộc ô bên trái."""
    return bisect_left(edges, pct)


def harvest(plots: Plots, win: Sequence[int], yields: Sequence[int]) -> int:
    """Hạt Mầm hái được: mỗi luống lấy theo số hạt ở ô trúng."""
    return sum(yields[bed[w]] for bed, w in zip(plots, win))


def allocate(weights: Sequence[float], yields: Sequence[int], seeds: int) -> list[int]:
    """Chia hạt để phần hái trung bình cao nhất: từng hạt vào ô có phần thêm lớn nhất (`yields` lõm nên cách này tối ưu)."""
    n = [0] * len(weights)
    for _ in range(seeds):
        gain = [w * (yields[n[i] + 1] - yields[n[i]]) for i, w in enumerate(weights)]
        n[gain.index(max(gain))] += 1
    return n


class Garden:
    """Dải lịch sử, tần suất và cách gieo của hệ thống cho từng phiên, tính một lần từ `rows` rồi giữ lại."""

    def __init__(self, rows: Sequence[Row], edges: Sequence[Sequence[float]], yields: Sequence[int], seeds: int) -> None:
        self.rows = [r for r in rows if r[1] > 0]
        self.edges = edges
        self.yields = yields
        self.seeds = seeds
        n = len(self.rows)
        self.days = [r[0] for r in self.rows]
        vol = [r[2] for r in self.rows]
        self.change: list[tuple[float | None, float | None]] = [(None, None)] * n
        self.swing: list[float] = [0.0] * n              # độ rung tới phiên i
        self.busy: list[float | None] = [None] * n       # khối lượng phiên i so với trung bình 20 phiên tới i
        decay = 1 - 2 / (EWM_SPAN + 1)
        num = den = 0.0
        for i in range(1, n):
            r = round((self.rows[i][1] / self.rows[i - 1][1] - 1) * 100, 2)
            v = round((vol[i] / vol[i - 1] - 1) * 100, 2) if vol[i - 1] else None
            self.change[i] = (r, v)
            num, den = abs(r) + decay * num, 1 + decay * den
            self.swing[i] = num / den
        for i in range(STRIP - 1, n):
            mean = sum(vol[i - STRIP + 1:i + 1]) / STRIP
            self.busy[i] = vol[i] / mean if mean else None
        self._memo: dict[int, dict[str, Any]] = {}

    def before(self, day: date) -> int:
        """Chỉ số nến cuối cùng trước `day`, -1 nếu không có."""
        return bisect_left(self.days, day) - 1

    def strip(self, day: date) -> dict[str, Any] | None:
        """20 phiên trước `day`: % thay đổi VN-Index và khối lượng so với trung bình 20 phiên."""
        t = self.before(day)
        if t < STRIP:
            return None
        mean = sum(r[2] for r in self.rows[t - STRIP + 1:t + 1]) / STRIP
        return {"day": self.days[t].isoformat(), "index": [self.change[i][0] for i in range(t - STRIP + 1, t + 1)],
                "volume": [round(self.rows[i][2] / mean, 2) if mean else 0 for i in range(t - STRIP + 1, t + 1)]}

    def machine(self, day: date) -> dict[str, Any] | None:
        """Cách gieo của hệ thống cho `day`: đếm phiên hôm sau của 150 phiên cũ giống nhất (luống chỉ số theo độ rung, luống
        khối lượng theo mức đông vắng) rồi chia hạt. `chances`: số lần trên 100. Chưa đủ lịch sử thì None."""
        t = self.before(day)
        if t < WARMUP + NEIGHBOURS or self.busy[t] is None:
            return None
        if t not in self._memo:
            plots, chances = [], []
            for bed, feat in enumerate((self.swing, self.busy)):
                now = feat[t]
                past = [i for i in range(WARMUP, t) if feat[i] is not None and self.change[i + 1][bed] is not None]
                near = sorted(past, key=lambda i: abs(feat[i] - now))[:NEIGHBOURS]     # type: ignore[operator]
                count = [0] * ZONES
                for i in near:
                    count[zone_of(self.change[i + 1][bed], self.edges[bed])] += 1      # type: ignore[arg-type]
                plots.append(allocate([c + 1 for c in count], self.yields, self.seeds))
                chances.append([round(c * 100 / len(near)) for c in count])
            self._memo[t] = {"plots": plots, "chances": chances}
        return self._memo[t]

    def practice(self, n: int, rnd: random.Random) -> list[dict[str, Any]]:
        """`n` phiên thật đã qua cho vườn tập, kèm kết quả và cách gieo của hệ thống (không có thưởng nên gửi luôn)."""
        last = len(self.rows) - PRACTICE_GAP
        pool = [i for i in range(max(WARMUP + NEIGHBOURS + 1, last - PRACTICE_BACK), last) if self.change[i][1] is not None]
        out = []
        for i in sorted(rnd.sample(pool, min(n, len(pool))), key=lambda _: rnd.random()):
            day = self.days[i]
            pct = list(self.change[i])
            out.append({"day": day.isoformat(), "strip": self.strip(day), "machine": self.machine(day), "pct": pct,
                        "win": [zone_of(p, e) for p, e in zip(pct, self.edges)]})      # type: ignore[arg-type]
        return out
