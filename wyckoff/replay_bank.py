"""Ngân hàng kịch bản biểu đồ thật cho trò Bắt Nhịp Sóng Wyckoff (#103, docs/games.md#kịch-bản-từ-biểu-đồ-thật).

Mỗi kịch bản là 35 phiên ngày của một mã trong cache/ tính tới **phiên quyết định**, cộng 15 phiên sau đó để tua. Phiên
quyết định là phiên engine xác nhận sự kiện trong nhật ký causal (`confirmed_idx`), nên phần người chơi nhìn thấy chỉ
có dữ liệu tới phiên đó:

- Spring, SOS (không nội bộ), UTAD ở `result.events`; LPSY ở `result.distribution`;
- Pha B: phiên giữa một đoạn pha B (`result.phases.series`) mà 10 phiên trước đó engine không xác nhận sự kiện nào.

Hỗ trợ, kháng cự là biên của trading range đã xác nhận trước phiên quyết định (range causal theo `test_no_lookahead`).

Đáp án theo **diễn biến thật** 15 phiên sau (người dùng chọn 05/12/2026): tăng từ `MOVE_PCT` là Mua vào, giảm từ
`MOVE_PCT` là Bán / Tránh rủi ro, ở giữa là Đứng ngoài. Ngân hàng giữ cả mẫu hình thất bại; lời giải thích nói rõ thành
công hay thất bại. Lời giải thích dựng theo mẫu từ số của engine, không gọi LLM.

Module chỉ đọc kết quả engine, không đổi ngưỡng, pha hay tin cậy. Dựng bằng `scripts/build_replay_bank.py`, ghi
`data/games/replay_bank.json` (không commit); server đọc lại khi file đổi.
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import threading
from pathlib import Path
from typing import Any, Callable, Iterable

import pandas as pd

from wyckoff.detectors.models import Event, EventType
from wyckoff.fmt import vn_num

BANK_VERSION = 1
LEAD_BARS = 35            # số phiên người chơi thấy, phiên cuối là phiên quyết định
FUTURE_BARS = 15          # số phiên tua sau khi chọn
MOVE_PCT = 5.0            # ngưỡng % của 15 phiên sau: từ +5% là Mua vào, từ -5% là Bán, ở giữa là Đứng ngoài
MIN_GAP = 20              # hai kịch bản của cùng mã cách nhau ít nhất ngần này phiên quyết định
QUIET_BARS = 10           # pha B: số phiên trước phiên quyết định không có sự kiện được xác nhận
MIN_B_RUN = 10            # pha B: đoạn pha B dài ít nhất ngần này phiên
ROUNDS = 5

FAMILIES = ("spring", "sos", "utad", "lpsy", "phase-b")
NAMES = {"spring": "Spring", "sos": "SOS", "utad": "UTAD", "lpsy": "LPSY", "phase-b": "Pha B"}
# Hướng của mẫu hình: +1 kỳ vọng tăng, -1 kỳ vọng giảm, 0 đi ngang
SIDE = {"spring": 1, "sos": 1, "utad": -1, "lpsy": -1, "phase-b": 0}
_KINDS = {EventType.SPRING: "spring", EventType.SOS: "sos", EventType.UTAD: "utad", EventType.LPSY: "lpsy"}


def action_for(pct: float) -> str:
    """Hành động phù hợp với diễn biến thật: 6.2 -> BUY; -5.0 -> SELL; 3.9 -> HOLD."""
    if pct >= MOVE_PCT:
        return "BUY"
    if pct <= -MOVE_PCT:
        return "SELL"
    return "HOLD"


def outcome_of(family: str, pct: float) -> str:
    """success: giá đi đúng hướng mẫu hình (pha B: vẫn đi ngang); failed: đi ngược; flat: chưa đủ ngưỡng."""
    side = SIDE[family]
    action = action_for(pct)
    if side == 0:
        return "success" if action == "HOLD" else "failed"
    if action == "HOLD":
        return "flat"
    return "success" if (action == "BUY") == (side > 0) else "failed"


def _pct(x: float) -> str:
    """6.25 -> '+6,3%'; -5 -> '-5,0%'."""
    return ("+" if x > 0 else "") + vn_num(x, 1) + "%"


def _signal_text(family: str, e: Event | None, support: float, resistance: float, close: float) -> str:
    s, r = vn_num(support), vn_num(resistance)
    vr = f"{vn_num(e.vol_ratio, 1)} lần trung bình 20 phiên" if e is not None else ""
    if family == "spring" and e is not None:
        low = e.details.get("lowest_low", e.low)
        return (f"Giá thủng hỗ trợ {s} xuống {vn_num(low)} rồi đóng cửa lại trong vùng; khối lượng phiên thủng bằng {vr}. "
                "Engine ghi nhận Spring.")
    if family == "sos" and e is not None:
        return f"Nến đóng cửa {vn_num(e.close)} vượt kháng cự {r} với khối lượng {vr}. Engine ghi nhận SOS."
    if family == "utad" and e is not None:
        high = e.details.get("highest_high", e.high)
        return (f"Giá vượt kháng cự {r} lên {vn_num(high)} rồi đóng cửa lại dưới kháng cự; khối lượng {vr}. "
                "Engine ghi nhận UTAD.")
    if family == "lpsy" and e is not None:
        old = e.details.get("support", support)
        return (f"Sau SOW, nhịp hồi lên {vn_num(e.high)} vẫn nằm dưới hỗ trợ cũ {vn_num(old)}, khối lượng {vr}. "
                "Engine ghi nhận LPSY.")
    return (f"Giá đóng cửa {vn_num(close)} trong vùng {s} – {r}; engine xếp vào pha B và {QUIET_BARS} phiên gần nhất "
            "không có sự kiện nào được xác nhận.")


def _outcome_text(family: str, pct: float) -> str:
    name, p, out = NAMES[family], _pct(pct), outcome_of(family, pct)
    move = f"{'tăng' if pct > 0 else 'giảm'} {vn_num(abs(pct), 1)}%"   # "giảm 8,5%", không "giảm -8,5%"
    band = f"±{vn_num(MOVE_PCT, 0)}%"
    if family == "phase-b":
        if out == "success":
            return f"15 phiên sau giá vẫn đi ngang ({p}, chưa tới {band}): Đứng ngoài là hợp lý."
        return f"15 phiên sau giá rời vùng, {move}: pha B kết thúc sớm hơn dự kiến."
    if out == "success":
        return f"{name} thành công: 15 phiên sau giá {move}."
    if out == "failed":
        return f"{name} thất bại: 15 phiên sau giá {move}, ngược hướng mẫu hình. Mẫu hình không phải lúc nào cũng đúng."
    return f"Giá chưa đi tiếp: 15 phiên sau chỉ thay đổi {p}, chưa tới {band} nên Đứng ngoài là hợp lý."


def _bar(r: Any) -> dict[str, float | int]:
    return {"o": round(float(r.open), 3), "h": round(float(r.high), 3), "l": round(float(r.low), 3),
            "c": round(float(r.close), 3), "v": int(r.volume)}


def make_scenario(result: Any, symbol: str, family: str, i: int, support: float, resistance: float,
                  event: Event | None = None) -> dict[str, Any] | None:
    """Kịch bản với phiên quyết định `i`; None nếu không đủ 35 phiên trước hoặc 15 phiên sau, hay dữ liệu thiếu."""
    df = result.df
    if i - LEAD_BARS + 1 < 0 or i + FUTURE_BARS > len(df) - 1:
        return None
    win = df.iloc[i - LEAD_BARS + 1:i + FUTURE_BARS + 1]
    if win[["open", "high", "low", "close", "volume"]].isna().any().any() or (win["close"] <= 0).any():
        return None
    bars = [_bar(r) for r in win.itertuples()]
    c0, c1 = float(df["close"].iloc[i]), float(df["close"].iloc[i + FUTURE_BARS])
    pct = round((c1 / c0 - 1) * 100, 1)
    day: pd.Timestamp = df.index[i]
    eid = hashlib.sha1(f"{family}:{symbol}:{day:%Y-%m-%d}".encode("utf-8")).hexdigest()[:10]
    return {
        "id": eid, "family": family, "patternName": NAMES[family], "correctAction": action_for(pct),
        "outcome": outcome_of(family, pct), "symbol": symbol, "decisionDate": f"{day:%d/%m/%Y}",
        "support": round(float(support), 3), "resistance": round(float(resistance), 3),
        "initialCandles": bars[:LEAD_BARS], "futureCandles": bars[LEAD_BARS:], "priceChangePct": pct,
        "explanation": _signal_text(family, event, support, resistance, c0) + " " + _outcome_text(family, pct),
    }


def _range_at(result: Any, range_id: int | None, i: int) -> Any | None:
    """Range đã xác nhận ở hoặc trước phiên i (biên chốt lúc xác nhận, không đổi về sau)."""
    for rng in result.ranges:
        if rng.range_id == range_id and rng.confirmed_idx <= i:
            return rng
    return None


def _event_candidates(result: Any) -> Iterable[tuple[str, int, Any, Event]]:
    for e in list(result.events) + list(getattr(result, "distribution", []) or []):
        family = _KINDS.get(e.kind)
        if family is None or not e.is_confirmed or e.confirmed_idx < 0:
            continue
        if e.kind == EventType.SOS and e.details.get("scope") == "internal":
            continue
        i = e.confirmed_idx
        rng = _range_at(result, e.range_id, i)
        if rng is not None:
            yield family, i, rng, e


def _phase_b_candidates(result: Any) -> Iterable[tuple[str, int, Any, None]]:
    series = result.phases.series
    phase = series["phase"].tolist()
    # range_id thiếu là NaN (NaN != NaN): đổi về None để so sánh được, nếu không vòng lặp dưới không tiến
    rid = [None if pd.isna(r) else int(r) for r in series["range_id"].tolist()]
    confirmed = sorted(e.confirmed_idx for e in list(result.events) + list(getattr(result, "distribution", []) or [])
                       if e.confirmed_idx >= 0)
    n, k = len(phase), 0
    while k < n:
        if phase[k] != "B":
            k += 1
            continue
        start = k
        k += 1
        while k < n and phase[k] == "B" and rid[k] == rid[start]:
            k += 1
        if k - start < MIN_B_RUN:
            continue
        i = (start + k - 1) // 2
        if any(i - QUIET_BARS < c <= i for c in confirmed):
            continue
        rng = _range_at(result, rid[i], i)
        if rng is not None:
            yield "phase-b", i, rng, None


def scenarios_of(result: Any, symbol: str) -> list[dict[str, Any]]:
    """Mọi kịch bản của một mã; hai kịch bản cách nhau ít nhất `MIN_GAP` phiên (sự kiện ưu tiên hơn pha B)."""
    kept: list[int] = []
    out: list[dict[str, Any]] = []
    for family, i, rng, e in [*sorted(_event_candidates(result), key=lambda x: x[1]), *_phase_b_candidates(result)]:
        if any(abs(i - j) < MIN_GAP for j in kept):
            continue
        x = make_scenario(result, symbol, family, i, rng.support, rng.resistance, e)
        if x is not None:
            kept.append(i)
            out.append(x)
    return out


def build_bank(symbols: list[str], analyze: Callable[[str], Any], limit: int,
               on_symbol: Callable[[str, list[dict[str, Any]], str | None], None] | None = None) -> list[dict[str, Any]]:
    """Kịch bản của mọi mã; mẫu hình nào nhiều hơn `limit` thì lấy rải đều theo danh sách mã và thời gian."""
    found: dict[str, list[dict[str, Any]]] = {f: [] for f in FAMILIES}
    for sym in symbols:
        try:
            made = scenarios_of(analyze(sym), sym)
        except Exception as exc:  # noqa: BLE001 - dữ liệu một mã hỏng không chặn cả ngân hàng
            if on_symbol:
                on_symbol(sym, [], str(exc))
            continue
        if on_symbol:
            on_symbol(sym, made, None)
        for x in made:
            found[x["family"]].append(x)
    out: list[dict[str, Any]] = []
    for xs in found.values():
        if len(xs) > limit > 0:
            step = len(xs) / limit
            xs = [xs[int(k * step)] for k in range(limit)]
        out += xs
    return out


def save_bank(path: str | Path, scenarios: list[dict[str, Any]], meta: dict[str, Any]) -> Path:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps({"version": BANK_VERSION, "meta": meta, "scenarios": scenarios}, ensure_ascii=False,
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
    return [x for x in data.get("scenarios", []) if isinstance(x, dict) and x.get("family") in FAMILIES]


def pick_round(bank: list[dict[str, Any]], seen: set[str], rand: random.Random | None = None) -> list[dict[str, Any]]:
    """5 kịch bản: mỗi mẫu hình một kịch bản chưa chơi (hết thì chơi lại từ đầu mẫu hình đó), thiếu mẫu hình thì bù
    bằng kịch bản chưa chơi của mẫu hình khác; thứ tự xáo trộn."""
    rand = rand or random.Random()
    by_family: dict[str, list[dict[str, Any]]] = {f: [] for f in FAMILIES}
    for x in bank:
        by_family[x["family"]].append(x)
    picks: list[dict[str, Any]] = []
    for group in by_family.values():
        if not group:
            continue
        fresh = [x for x in group if x["id"] not in seen]
        picks.append(rand.choice(fresh or group))
    if len(picks) < ROUNDS:
        taken = {x["id"] for x in picks}
        rest = [x for x in bank if x["id"] not in taken]
        rest_fresh = [x for x in rest if x["id"] not in seen]
        pool = rest_fresh if len(rest_fresh) >= ROUNDS - len(picks) else rest
        picks += rand.sample(pool, min(ROUNDS - len(picks), len(pool)))
    rand.shuffle(picks)
    return picks[:ROUNDS]


class ReplayBank:
    """Kịch bản trong file, nạp lại khi file đổi (mtime, kích thước, inode như `ExerciseStore`)."""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self._sig: tuple[int, int, int] | None = None
        self._items: list[dict[str, Any]] = []
        self._lock = threading.Lock()

    def all(self) -> list[dict[str, Any]]:
        try:
            st = self.path.stat()
            sig: tuple[int, int, int] | None = (st.st_mtime_ns, st.st_size, st.st_ino)
        except OSError:
            sig = None
        with self._lock:
            if sig != self._sig:
                self._items = read_bank(self.path) if sig is not None else []
                self._sig = sig
            return self._items

    def round(self, seen: Iterable[str], rand: random.Random | None = None) -> dict[str, Any]:
        """Một lượt cho trình duyệt. `source`: real (từ file) hoặc none (chưa có file: giao diện dùng kịch bản tổng
        hợp đi kèm). `unseen`: số kịch bản chưa chơi trong ngân hàng, trước lượt này."""
        bank = self.all()
        seen_set = set(seen)
        if not bank:
            return {"source": "none", "scenarios": [], "total": 0, "unseen": 0}
        unseen = sum(1 for x in bank if x["id"] not in seen_set)
        return {"source": "real", "scenarios": pick_round(bank, seen_set, rand), "total": len(bank), "unseen": unseen}
