"""Sinh kịch bản cho trò chơi Bắt Nhịp Sóng Wyckoff (#103).

Mỗi kịch bản là 50 nến tổng hợp (35 nến hiện ban đầu, 15 nến tua sau khi người chơi chọn) dựng tất định từ seed,
không có tên mã hay ngày thật. Giá tính bằng nghìn đồng, khối lượng là số cổ phiếu.

    python scripts/build_replay_scenarios.py            # ghi web/lib/games/replayScenarios.json
    python scripts/build_replay_scenarios.py --dry-run  # chỉ in tóm tắt

Điều kiện từng mẫu hình (Spring thủng hỗ trợ với khối lượng thấp, SOS vượt kháng cự với khối lượng lớn...) được kiểm
tra ở tests/test_replay_scenarios.py, nên sửa kịch bản ở đây thì chạy lại test đó.
"""

from __future__ import annotations

import argparse
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "lib" / "games" / "replayScenarios.json"
INITIAL = 35
FUTURE = 15


def _vn(x: float, digits: int = 1) -> str:
    """Số kiểu Việt Nam cho lời giải thích: 3,1."""
    return f"{x:.{digits}f}".replace(".", ",")


class Tape:
    """Dựng nến lần lượt. Mỗi đoạn nối tiếp giá đóng cửa của nến trước."""

    def __init__(self, start: float, base_volume: int, seed: int):
        self.rng = random.Random(seed)
        self.close = start
        self.base = base_volume
        self.bars: list[dict] = []

    def _bar(self, o: float, c: float, vol: float, wick: float, lo: float | None = None, hi: float | None = None) -> None:
        r = self.rng
        h = max(o, c) * (1 + abs(r.gauss(0, wick)) / 100)
        l = min(o, c) * (1 - abs(r.gauss(0, wick)) / 100)
        if hi is not None:
            h = min(h, hi)
        if lo is not None:
            l = max(l, lo)
        h, l = max(h, o, c), min(l, o, c)
        v = self.base * vol * r.uniform(0.85, 1.15)
        self.bars.append({"o": round(o, 2), "h": round(h, 2), "l": round(l, 2), "c": round(c, 2), "v": int(round(v, -2))})
        self.close = c

    def _open(self) -> float:
        return self.close * (1 + self.rng.gauss(0, 0.25) / 100)

    def trend(self, n: int, end: float, vol: float, noise: float = 0.6, wick: float = 0.6) -> Tape:
        """n nến đi từ giá hiện tại tới `end` (nến cuối đóng cửa đúng `end`), nhiễu theo % giá."""
        start = self.close
        for k in range(1, n + 1):
            target = start + (end - start) * k / n
            c = end if k == n else target * (1 + self.rng.gauss(0, noise) / 100)
            self._bar(self._open(), c, vol, wick)
        return self

    def range(self, n: int, lo: float, hi: float, vol: float, cycles: float = 2.0, phase: float = 0.0,
              fade: float = 0.0) -> Tape:
        """n nến dao động trong [lo, hi]: đóng cửa, bóng nến không ra khỏi biên. `fade` giảm khối lượng dần (0..1)."""
        mid, amp = (lo + hi) / 2, (hi - lo) / 2 * 0.8
        pad = (hi - lo) * 0.04
        for k in range(n):
            wave = math.sin(2 * math.pi * cycles * (k + 1) / n + phase)
            c = mid + amp * wave + self.rng.gauss(0, (hi - lo) * 0.06)
            c = min(max(c, lo + pad), hi - pad)
            o = min(max(self._open(), lo + pad), hi - pad)
            self._bar(o, c, vol * (1 - fade * k / max(n - 1, 1)), 0.8, lo=lo, hi=hi)
        return self

    def bar(self, c: float, vol: float, h: float | None = None, l: float | None = None, o: float | None = None) -> Tape:
        """Một nến định sẵn (cao trào, Spring, SOS...)."""
        o = self.close if o is None else o
        h = max(o, c) if h is None else max(h, o, c)
        l = min(o, c) if l is None else min(l, o, c)
        v = self.base * vol * self.rng.uniform(0.95, 1.05)
        self.bars.append({"o": round(o, 2), "h": round(h, 2), "l": round(l, 2), "c": round(c, 2), "v": int(round(v, -2))})
        self.close = c
        return self


def _avg_vol(bars: list[dict]) -> float:
    return sum(b["v"] for b in bars) / len(bars)


def _scenario(sid: str, pattern: str, action: str, support: float, resistance: float, tape: Tape, explanation: str) -> dict:
    bars = tape.bars
    assert len(bars) == INITIAL + FUTURE, f"{sid}: {len(bars)} nến"
    initial, future = bars[:INITIAL], bars[INITIAL:]
    change = (future[-1]["c"] / initial[-1]["c"] - 1) * 100
    return {
        "id": sid,
        "patternName": pattern,
        "correctAction": action,
        "support": support,
        "resistance": resistance,
        "initialCandles": initial,
        "futureCandles": future,
        "priceChangePct": round(change, 1),
        "explanation": explanation,
    }


def spring(sid: str, seed: int, s: float, r: float) -> dict:
    """Spring: thủng hỗ trợ ở phiên cuối, khối lượng thấp, rút chân đóng cửa lại trong vùng."""
    k = s / 22
    t = Tape(s * 1.36, 1_200_000, seed)
    t.trend(8, s * 1.04, 1.3)
    t.bar(s * 1.005, 3.6, h=s * 1.045, l=s * 0.985)                                      # SC
    t.trend(4, r * 0.99, 1.5).trend(4, s * 1.02, 0.95)                                   # AR, ST
    t.range(15, s, r * 0.985, 0.8, cycles=2.2, fade=0.35)
    t.trend(1, s * 1.012, 0.65, noise=0.2)
    t.bar(s * 0.99, 0.6, h=s * 1.012, l=s * 0.982)                                       # thủng nhẹ
    t.bar(s * 1.022, 0.62, o=s * 0.99, h=s * 1.028, l=s - 0.8 * k)                       # Spring rút chân
    t.trend(4, s * 1.07, 1.0).trend(4, r * 1.012, 1.8).trend(3, r * 0.985, 0.8).trend(4, r * 1.04, 1.3)
    ratio = t.bars[INITIAL - 1]["v"] / _avg_vol(t.bars[:INITIAL])
    return _scenario(sid, "Spring", "BUY", s, r, t, _spring_text(ratio))


def _spring_text(ratio: float) -> str:
    return (
        f"Sau cao trào bán (SC) với khối lượng lớn nhất vùng, giá đi ngang trên hỗ trợ và khối lượng cạn dần. Phiên cuối giá "
        f"thủng hỗ trợ nhưng khối lượng chỉ bằng {_vn(ratio)} lần trung bình rồi rút chân đóng cửa lại trong vùng: phía bán "
        f"không còn đủ lực, cú thủng chỉ để rũ bỏ người giữ cổ phiếu non tay. Đây là Spring. Rủi ro thấp vì mức sai rõ ràng "
        f"nằm ngay dưới đáy Spring; khối lượng tăng dần khi giá vượt kháng cự sau đó xác nhận cầu đã vào."
    )


def utad(sid: str, seed: int, s: float, r: float) -> dict:
    """UTAD: vượt đỉnh vùng phân phối với khối lượng cạn dần, phiên cuối không giữ được trên kháng cự."""
    t = Tape(s * 0.78, 900_000, seed)
    t.trend(8, r * 0.99, 1.4)
    t.bar(r * 0.995, 3.4, o=r * 0.965, h=r * 1.0, l=r * 0.96)                            # BC
    t.trend(4, s * 1.01, 1.6).trend(4, r * 0.975, 1.0)                                   # AR, ST
    t.range(15, s, r, 0.95, cycles=2.0, phase=0.6, fade=0.2)
    t.trend(1, r * 0.995, 0.75, noise=0.2)
    t.bar(r * 1.022, 0.62, h=r * 1.03, l=r * 0.993)                                      # vượt đỉnh, khối lượng thấp
    t.bar(r * 0.988, 0.55, o=r * 1.02, h=r * 1.038, l=r * 0.984)                         # bóng trên, đóng cửa lại trong vùng
    t.trend(4, (s + r) / 2, 1.1).trend(3, s * 1.01, 1.0).trend(4, s * 0.955, 2.2).trend(4, s * 0.92, 1.4)
    vols = [b["v"] for b in t.bars[INITIAL - 3:INITIAL]]
    ratio = max(vols) / _avg_vol(t.bars[:INITIAL])
    return _scenario(sid, "UTAD (Upthrust After Distribution)", "SELL", s, r, t, (
        f"Sau cao trào mua (BC), giá đi ngang trong vùng phân phối. Ba phiên cuối giá vượt đỉnh vùng nhưng khối lượng lớn nhất "
        f"chỉ bằng {_vn(ratio)} lần trung bình và phiên cuối để lại bóng trên dài, đóng cửa lại dưới kháng cự: cầu đã cạn, "
        f"cú vượt là bẫy kéo người mua đuổi theo. Đây là UTAD. Hành động hợp lý là bán hoặc đứng ngoài; giá thủng hỗ trợ "
        f"với khối lượng lớn (SOW) sau đó xác nhận pha giảm."
    ))


def sos(sid: str, seed: int, s: float, r: float) -> dict:
    """SOS: phiên cuối là nến tăng thân dài vượt kháng cự với khối lượng bùng nổ."""
    t = Tape(s * 1.3, 1_500_000, seed)
    t.trend(7, s * 1.03, 1.3)
    t.bar(s * 1.005, 3.2, h=s * 1.05, l=s * 0.985)                                       # SC
    t.trend(4, r * 0.985, 1.4).trend(4, s * 1.025, 0.9)
    t.range(12, s, r, 0.75, cycles=2.3, phase=0.3, fade=0.4)
    t.trend(2, s * 1.03, 0.6, noise=0.3)
    t.bar(s * 1.01, 0.45, h=s * 1.035, l=s * 0.992)                                      # Spring nhỏ, cạn cung
    t.trend(3, r * 0.975, 0.75, noise=0.3)
    t.bar(r * 1.065, 3.3, o=r * 0.978, h=r * 1.072, l=r * 0.975)                          # SOS
    t.trend(2, r * 1.085, 1.3).trend(4, r * 1.025, 0.6, noise=0.3).trend(9, r * 1.17, 1.5)
    last = t.bars[INITIAL - 1]
    ratio = last["v"] / _avg_vol(t.bars[INITIAL - 21:INITIAL - 1])
    return _scenario(sid, "SOS (Sign of Strength)", "BUY", s, r, t, (
        f"Vùng tích lũy kéo dài với khối lượng cạn dần cho thấy nguồn cung đã được hấp thụ. Phiên cuối là nến tăng thân dài "
        f"đóng cửa trên kháng cự, khối lượng gấp {_vn(ratio)} lần trung bình 20 phiên trước: cầu thật đã vào và giá rời vùng "
        f"tích lũy. Đây là SOS. Nhịp chỉnh về gần kháng cự cũ với khối lượng thấp sau đó (LPS) là dấu hiệu xu hướng tăng bền."
    ))


def lpsy(sid: str, seed: int, s: float, r: float) -> dict:
    """LPSY: sau SOW thủng hỗ trợ, nhịp hồi yếu dưới hỗ trợ cũ với khối lượng thấp."""
    t = Tape(s * 0.82, 700_000, seed)
    t.trend(6, r * 0.99, 1.4)
    t.bar(r * 0.99, 3.0, o=r * 0.96, h=r * 1.0, l=r * 0.955)                              # BC
    t.trend(3, s * 1.01, 1.5).trend(3, r * 0.97, 1.0)
    t.range(10, s, r, 0.95, cycles=1.6, phase=1.2)
    t.trend(2, s * 1.02, 1.2)
    t.bar(s * 0.94, 3.1, o=s * 1.02, h=s * 1.025, l=s * 0.935)                            # SOW
    t.trend(2, s * 0.93, 1.5)
    t.trend(7, s * 0.975, 0.5, noise=0.35, wick=0.35)                                    # hồi yếu, LPSY
    t.trend(4, s * 0.93, 1.5).trend(3, s * 0.91, 1.0).trend(8, s * 0.86, 1.6)
    hold = t.bars[INITIAL - 7:INITIAL]
    ratio = _avg_vol(hold) / _avg_vol(t.bars[:INITIAL])
    return _scenario(sid, "LPSY (Last Point of Supply)", "SELL", s, r, t, (
        f"Giá đã thủng hỗ trợ vùng phân phối bằng phiên giảm mạnh, khối lượng lớn (SOW). Bảy phiên hồi sau đó biên độ hẹp, "
        f"khối lượng trung bình chỉ bằng {_vn(ratio)} lần mức chung và giá không lấy lại được hỗ trợ cũ, nay đã thành kháng cự: "
        f"phía mua yếu. Đây là LPSY, điểm cung cuối cùng trước nhịp giảm tiếp. Hành động hợp lý là bán, tránh rủi ro."
    ))


def phase_b(sid: str, seed: int, s: float, r: float) -> dict:
    """Giữa pha B: dao động lỏng lẻo trong vùng, chưa có tín hiệu ở biên."""
    t = Tape(s * 1.25, 1_000_000, seed)
    t.trend(6, s * 1.03, 1.2)
    t.bar(s * 1.01, 2.6, h=s * 1.04, l=s * 0.99)                                         # SC
    t.trend(3, r * 0.98, 1.3).trend(3, s * 1.03, 1.0)
    t.range(22, s, r, 1.0, cycles=3.3, phase=0.2)
    t.range(15, s, r, 0.95, cycles=2.0, phase=-0.8)
    mid = (s + r) / 2
    # Nến cuối của tương lai về gần giữa vùng: biến động nhỏ so với phiên ra quyết định
    last_c = t.bars[INITIAL - 1]["c"]
    t.bars[-1]["c"] = round(min(max(last_c * (1 + (mid - last_c) / last_c * 0.3), s * 1.01), r * 0.99), 2)
    b = t.bars[-1]
    b["h"], b["l"] = max(b["h"], b["o"], b["c"]), min(b["l"], b["o"], b["c"])
    return _scenario(sid, "Giữa pha B (đi ngang chưa rõ xu hướng)", "HOLD", s, r, t, (
        "Giá dao động lỏng lẻo giữa vùng đi ngang sau cao trào bán: chưa có Spring ở hỗ trợ, chưa có SOS ở kháng cự, khối "
        "lượng lên xuống không cho thấy bên nào áp đảo. Đây là giữa pha B, khi dòng tiền lớn còn đang gom hoặc phân phối và "
        "xu hướng chưa rõ. Mua ở giữa vùng có rủi ro và lợi nhuận kỳ vọng ngang nhau; đứng ngoài, chờ tín hiệu ở biên vùng "
        "là lựa chọn kỷ luật."
    ))


def scenarios() -> list[dict]:
    return [
        spring("spring-1", 11, 22.0, 25.5),
        spring("spring-2", 12, 48.0, 55.0),
        utad("utad-1", 21, 40.0, 46.0),
        utad("utad-2", 22, 15.0, 17.2),
        sos("sos-1", 31, 18.0, 20.5),
        sos("sos-2", 32, 64.0, 72.0),
        lpsy("lpsy-1", 41, 50.0, 56.0),
        lpsy("lpsy-2", 42, 27.0, 30.5),
        phase_b("phase-b-1", 51, 30.0, 33.0),
        phase_b("phase-b-2", 52, 85.0, 94.0),
    ]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dry-run", action="store_true", help="chỉ in tóm tắt, không ghi file")
    args = ap.parse_args()
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")   # console Windows mặc định cp1252
    items = scenarios()
    for x in items:
        print(f"{x['id']:<10} {x['correctAction']:<4} {x['priceChangePct']:+6.1f}%  {x['patternName']}")
    if args.dry_run:
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"version": 1, "scenarios": items}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Đã ghi {len(items)} kịch bản vào {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
