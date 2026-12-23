"""Ngân hàng sóng của trò Bắt Nhịp Sóng Wyckoff (#103, docs/games.md#bắt-nhịp-sóng-wyckoff).

Một con sóng là một lần giá vượt biên của trading range đã xác nhận trên biểu đồ thật trong cache/: 30 nến trước, nến
vượt biên, 10 nến sau. Người chơi trả lời một câu: 10 nến sau giá đóng cửa **ngoài** biên vừa vượt (Đi tiếp) hay đã
**về trong vùng** (Quay lại). Gọi ngay được nhiều nhất, chờ thêm tối đa 3 nến thì đọc rõ hơn nhưng điểm giảm dần.

Bốn dáng sóng đặt theo diễn biến thật, chỉ hiện sau khi đã gọi: vượt đỉnh đi tiếp (SOS), vượt đỉnh rơi lại (UTAD), thủng
đáy đi tiếp (SOW), thủng đáy bật lại (Spring). Đây là tên của dáng giá trong trò chơi, không phải sự kiện engine xác nhận.

Biên và độ rung (ATR 14 nến trước) chỉ dùng dữ liệu tới trước nến vượt biên. Module chỉ đọc kết quả engine, không đổi
ngưỡng, pha hay tin cậy. Dựng bằng `scripts/build_replay_bank.py`, ghi `replay_bank.json` cạnh slide khóa học (không
commit); server đọc lại khi file đổi, chưa có file thì dùng sóng tổng hợp.
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import threading
from pathlib import Path
from typing import Any, Callable, Iterable

import numpy as np
import pandas as pd

BANK_VERSION = 2          # 1: 35 + 15 nến theo mẫu hình, đáp án Mua / Đứng ngoài / Bán (tới 23/12/2026)
RULES = 2                 # bản luật ghi ở `detail` của lượt chơi, để kỷ lục không trộn với luật cũ
LEAD_BARS = 30            # số nến trước nến vượt biên; nến vượt biên có chỉ số LEAD_BARS
FUTURE_BARS = 10          # chấm ở nến thứ 10 sau nến vượt biên
TOTAL_BARS = LEAD_BARS + 1 + FUTURE_BARS
INSIDE_BARS = 3           # số nến ngay trước đó đóng cửa trong vùng: đúng là lần vượt mới
ATR_BARS = 14
VOL_BARS = 20
MIN_VALUE = 5e6           # giá trị khớp trung bình 20 phiên, nghìn đồng (5 tỷ đồng)
MIN_PRICE = 5.0           # nghìn đồng
MIN_CLEAR = 0.5           # bỏ sóng mà nến chấm còn cách biên dưới nửa độ rung: kết quả không rõ
NEAR = 0.5                # hệ thống coi giá còn sát mép bờ khi cách biên dưới nửa độ rung
MAX_WAIT = 3
POINTS = (100, 90, 80, 70)   # mét, theo số nến đã chờ
PENALTY = 50
ROUNDS = 5
SEEDS_PER_WIN = 10
WINS_TO_WIN = 3           # lượt được tính là thắng khi đúng từ 3 sóng

FAMILIES = ("sos", "utad", "sow", "spring")


def rules_dict() -> dict[str, Any]:
    return {"version": RULES, "points": list(POINTS), "penalty": PENALTY, "near": NEAR, "rounds": ROUNDS,
            "seeds_per_win": SEEDS_PER_WIN}


# ---------------------------------------------------------------- luật


def is_up(wave: dict[str, Any]) -> bool:
    return wave["family"] in ("sos", "utad")


def is_real(wave: dict[str, Any]) -> bool:
    """Đáp án: True là Đi tiếp."""
    return wave["family"] in ("sos", "sow")


def beyond(wave: dict[str, Any], wait: int) -> float:
    """Giá đóng cửa sau `wait` nến chờ cách biên vừa vượt bao nhiêu độ rung; dương là ở ngoài vùng."""
    c = wave["bars"][LEAD_BARS + wait]["c"]
    gap = c - wave["resistance"] if is_up(wave) else wave["support"] - c
    return gap / wave["atr"]


def system_call(wave: dict[str, Any]) -> dict[str, Any]:
    """Cách gọi của hệ thống: nến đóng cửa rời hẳn mép bờ thì gọi theo phía của nó, còn sát mép thì chờ. Chỉ đọc nến đã
    hiện tới lúc gọi. `near`: hết lượt chờ mà giá vẫn sát mép."""
    for w in range(MAX_WAIT + 1):
        z = beyond(wave, w)
        if abs(z) >= NEAR or w == MAX_WAIT:
            return {"w": w, "out": z > 0, "near": abs(z) < NEAR}
    raise AssertionError("không tới đây")


def points_of(wave: dict[str, Any], wait: int, out: bool) -> int:
    return POINTS[wait] if out == is_real(wave) else -PENALTY


def judge(find: Callable[[str], dict[str, Any] | None], calls: Any) -> dict[str, int] | None:
    """Chấm lại một lượt từ 5 lời gọi `{id, w, out}`; None khi thiếu, trùng sóng, sai kiểu hoặc sóng không còn."""
    if not isinstance(calls, list) or len(calls) != ROUNDS:
        return None
    seen: set[str] = set()
    score = wins = 0
    for x in calls:
        if not isinstance(x, dict):
            return None
        wid, w, out = x.get("id"), x.get("w"), x.get("out")
        if (not isinstance(wid, str) or wid in seen or type(w) is not int or not 0 <= w <= MAX_WAIT
                or not isinstance(out, bool)):
            return None
        wave = find(wid)
        if wave is None:
            return None
        seen.add(wid)
        p = points_of(wave, w, out)
        score += p
        wins += p > 0
    return {"score": score, "wins": wins, "seeds": wins * SEEDS_PER_WIN}


def public(wave: dict[str, Any]) -> dict[str, Any]:
    """Sóng gửi cho trình duyệt: kèm đáp án, khoảng cách tới biên ở từng lượt chờ và lời gọi của hệ thống."""
    return {**wave, "real": is_real(wave), "beyond": [round(beyond(wave, w), 2) for w in range(MAX_WAIT + 1)],
            "system": system_call(wave)}


# ---------------------------------------------------------------- dựng từ biểu đồ


def _bar(r: Iterable[float]) -> dict[str, float | int]:
    o, h, l, c, v = r
    return {"o": round(o, 3), "h": round(h, 3), "l": round(l, 3), "c": round(c, 3), "v": int(v)}


def waves_of(result: Any, symbol: str) -> list[dict[str, Any]]:
    """Mọi con sóng của một mã. Hai sóng cùng mã không chung nến chấm (cách nhau hơn `FUTURE_BARS`)."""
    df: pd.DataFrame = result.df
    b = df[["open", "high", "low", "close", "volume"]].to_numpy(float)
    if len(b) < TOTAL_BARS:
        return []
    o, h, l, c, v = b.T
    prev = np.r_[c[0], c[:-1]]
    tr = np.maximum(h, prev) - np.minimum(l, prev)
    out: list[dict[str, Any]] = []
    last = -TOTAL_BARS
    for rng in result.ranges:
        sup, res = round(float(rng.support), 3), round(float(rng.resistance), 3)
        for i in range(max(rng.confirmed_idx + 1, LEAD_BARS), len(b) - FUTURE_BARS):
            if not rng.known_active_at(i, len(b) - 1):
                break
            if i - last <= FUTURE_BARS or (h[i] > res) == (l[i] < sup):
                continue
            before = c[i - INSIDE_BARS:i]
            if (before > res).any() or (before < sup).any():
                continue
            win = b[i - LEAD_BARS:i + FUTURE_BARS + 1]
            atr = float(tr[i - ATR_BARS:i].mean())
            if np.isnan(win).any() or c[i] < MIN_PRICE or atr <= 0 or (c[i - VOL_BARS:i] * v[i - VOL_BARS:i]).mean() < MIN_VALUE:
                continue
            up = bool(h[i] > res)
            end = (c[i + FUTURE_BARS] - res if up else sup - c[i + FUTURE_BARS]) / atr
            last = i
            if abs(end) < MIN_CLEAR:
                continue
            day: pd.Timestamp = df.index[i]
            out.append({
                "id": hashlib.sha1(f"wave:{symbol}:{day:%Y-%m-%d}".encode("utf-8")).hexdigest()[:10],
                "family": ("sos" if end > 0 else "utad") if up else ("sow" if end > 0 else "spring"),
                "symbol": symbol, "date": f"{day:%d/%m/%Y}", "support": sup, "resistance": res, "atr": round(atr, 4),
                "bars": [_bar(r) for r in win]})
    return out


def thin(waves: list[dict[str, Any]], limit: int) -> list[dict[str, Any]]:
    """Mỗi dáng sóng giữ tối đa `limit` (0: giữ hết), lấy rải đều theo thứ tự mã và thời gian."""
    out: list[dict[str, Any]] = []
    for f in FAMILIES:
        xs = [x for x in waves if x["family"] == f]
        if len(xs) > limit > 0:
            step = len(xs) / limit
            xs = [xs[int(k * step)] for k in range(limit)]
        out += xs
    return out


# ---------------------------------------------------------------- sóng tổng hợp (chưa có file)


def _synthetic(family: str, n: int) -> dict[str, Any]:
    """Sóng tổng hợp tất định theo seed, giá bội số 50 đồng: đi ngang giữa 20 và 22, vượt biên, rồi đi theo dáng."""
    rand = random.Random(f"wave:{family}:{n}")
    up, real = family in ("sos", "utad"), family in ("sos", "sow")
    sup, res, atr = 20.0, 22.0, 0.5
    mid = [21 + 0.75 * np.sin(k / 3.1 + n) + rand.uniform(-0.12, 0.12) for k in range(LEAD_BARS)]
    edge, sg = (res, 1) if up else (sup, -1)
    first = rand.choice((0.15, 0.4)) * sg                       # sát mép hoặc đã rời hẳn
    drift = (0.12 if real else -0.14) * sg
    tail = [edge + first + drift * k + rand.uniform(-0.08, 0.08) for k in range(FUTURE_BARS + 1)]
    bars, prev = [], mid[0]
    for k, c in enumerate(mid + tail):
        c = round(round(c * 20) / 20, 3)
        hi, lo = max(prev, c) + rand.choice((0.05, 0.1, 0.15)), min(prev, c) - rand.choice((0.05, 0.1, 0.15))
        if k < LEAD_BARS:
            hi, lo = min(hi, res), max(lo, sup)
        elif k == LEAD_BARS:
            hi, lo = (max(hi, res + 0.1), lo) if up else (hi, min(lo, sup - 0.1))
        bars.append(_bar((prev, hi, lo, c, rand.randrange(400, 1600) * 1000)))
        prev = c
    return {"id": f"demo-{family}-{n}", "family": family, "symbol": "", "date": "", "support": sup, "resistance": res,
            "atr": atr, "bars": bars}


SYNTHETIC = [_synthetic(f, n) for f in FAMILIES for n in range(5)]


# ---------------------------------------------------------------- file và chọn lượt


def save_bank(path: str | Path, waves: list[dict[str, Any]], meta: dict[str, Any]) -> Path:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps({"version": BANK_VERSION, "meta": meta, "waves": waves}, ensure_ascii=False,
                              separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, p)
    return p


def read_bank(path: str | Path) -> list[dict[str, Any]]:
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if not isinstance(data, dict) or data.get("version") != BANK_VERSION:
        return []
    return [x for x in data.get("waves", []) if isinstance(x, dict) and x.get("family") in FAMILIES]


def pick_round(bank: list[dict[str, Any]], seen: set[str], rand: random.Random | None = None) -> list[dict[str, Any]]:
    """5 sóng: mỗi sóng bốc dáng trước (đều nhau, độc lập) rồi bốc sóng chưa chơi của dáng đó, nên không đếm được còn
    mấy sóng Đi tiếp. Hết sóng chưa chơi thì dùng lại; tránh trùng mã trong lượt khi còn chọn được."""
    rand = rand or random.Random()
    by: dict[str, list[dict[str, Any]]] = {}
    for x in bank:
        by.setdefault(x["family"], []).append(x)
    picks: list[dict[str, Any]] = []
    taken: set[str] = set()
    while len(picks) < min(ROUNDS, len(bank)):
        left = [[x for x in g if x["id"] not in taken] for g in by.values()]
        fresh_groups = [[x for x in g if x["id"] not in seen] for g in left]
        fresh = rand.choice([g for g in fresh_groups if g] or [g for g in left if g])
        symbols = {p["symbol"] for p in picks if p["symbol"]}
        x = rand.choice([y for y in fresh if y["symbol"] not in symbols] or fresh)
        picks.append(x)
        taken.add(x["id"])
    return picks


class ReplayBank:
    """Sóng trong file, nạp lại khi file đổi (mtime, kích thước, inode như `ExerciseStore`)."""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self._sig: tuple[int, int, int] | None = None
        self._items: list[dict[str, Any]] = []
        self._by_id: dict[str, dict[str, Any]] = {}
        self._synthetic = {x["id"]: x for x in SYNTHETIC}
        self._lock = threading.Lock()

    def _load(self) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
        try:
            st = self.path.stat()
            sig: tuple[int, int, int] | None = (st.st_mtime_ns, st.st_size, st.st_ino)
        except OSError:
            sig = None
        with self._lock:
            if sig != self._sig:
                self._items = read_bank(self.path) if sig is not None else []
                self._by_id = {x["id"]: x for x in self._items}
                self._sig = sig
            return self._items, self._by_id

    def find(self, wid: str) -> dict[str, Any] | None:
        return self._load()[1].get(wid) or self._synthetic.get(wid)

    def round(self, seen: Iterable[str], rand: random.Random | None = None) -> dict[str, Any]:
        """Một lượt cho trình duyệt. `source`: real (từ file) hoặc synthetic (chưa có file). `unseen`: số sóng chưa chơi
        trước lượt này."""
        real = self._load()[0]
        bank = real or SYNTHETIC
        seen_set = set(seen)
        return {"source": "real" if real else "synthetic", "rules": rules_dict(),
                "waves": [public(x) for x in pick_round(bank, seen_set, rand)], "total": len(bank),
                "unseen": sum(1 for x in bank if x["id"] not in seen_set)}
