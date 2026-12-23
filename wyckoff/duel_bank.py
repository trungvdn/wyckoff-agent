"""Ngân hàng kịch bản biểu đồ thật cho Đấu Trường Nến Mù (#103, docs/games.md#kịch-bản-đấu-trường).

Mỗi kịch bản là 80 phiên ngày liên tiếp của một mã trong cache/ (20 phiên hiện sẵn, 60 phiên chạy), chọn quanh các sự
kiện engine **xác nhận** trong nhật ký causal (`confirmed_idx`) để trận đấu có diễn biến đáng đọc:

- `spring`, `sos` (không nội bộ), `utad` ở `result.events`; `sow` ở `result.distribution`: sự kiện được xác nhận ở
  phiên chạy thứ 10–40 (độ lệch tất định theo mã và ngày);
- `quiet`: đoạn 60 phiên chạy không có sự kiện nào được xác nhận.

Kèm mã, khoảng ngày, các sự kiện engine xác nhận trong đoạn (vị trí, nhãn), pha ở phiên cuối, % giá 60 phiên chạy: chỉ
công bố ở màn tổng kết, sau khi trận xong. Module chỉ đọc kết quả engine, không đổi ngưỡng, pha hay tin cậy. Dựng bằng
`scripts/build_duel_bank.py`, ghi cạnh slide khóa học (`duel_bank.json`, không commit); server đọc lại khi file đổi.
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

from wyckoff.detectors.models import EventType
from wyckoff.duel import LEAD_BARS, RUN_BARS, TOTAL_BARS, DuelRules, synthetic_scenarios
from wyckoff.duel_net import with_bots

BANK_VERSION = 1
MIN_GAP = 40              # hai kịch bản của cùng mã: phiên đầu cách nhau ít nhất ngần này
OFFSET_MIN, OFFSET_MAX = 10, 40   # sự kiện neo rơi vào phiên chạy thứ 10..40
RALLY_PCT = 15.0          # đoạn có lúc giá đóng cửa tăng từ ngần này so với nến cuối hiện sẵn là "có sóng tăng"
MAX_EVENTS = 8            # số sự kiện liệt kê ở màn tổng kết

FAMILIES = ("spring", "sos", "utad", "sow", "quiet")
NAMES = {"spring": "Tích lũy có Spring", "sos": "Bứt phá SOS", "utad": "Phân phối có UTAD", "sow": "Suy yếu SOW",
         "quiet": "Không có sự kiện rõ"}
_ANCHOR = {EventType.SPRING: "spring", EventType.SOS: "sos", EventType.UTAD: "utad", EventType.SOW: "sow"}
# Sự kiện liệt kê ở màn tổng kết (bỏ Test, SC failed, UT... cho gọn)
_SHOWN = {EventType.PS, EventType.SC, EventType.AR, EventType.ST, EventType.SPRING, EventType.SOS, EventType.LPS,
          EventType.UTAD, EventType.BC, EventType.SOW, EventType.LPSY}
PHASE_NAMES = {"A": "Pha A", "B": "Pha B", "C": "Pha C", "D": "Pha D", "E": "Pha E"}


def _bar(r: Any) -> dict[str, float | int]:
    return {"o": round(float(r.open), 3), "h": round(float(r.high), 3), "l": round(float(r.low), 3),
            "c": round(float(r.close), 3), "v": int(r.volume)}


def _all_events(result: Any) -> list[Any]:
    return [e for e in list(result.events) + list(getattr(result, "distribution", []) or [])
            if e.is_confirmed and e.confirmed_idx >= 0]


def _offset(symbol: str, idx: int) -> int:
    h = int(hashlib.sha1(f"duel-offset:{symbol}:{idx}".encode("utf-8")).hexdigest()[:8], 16)
    return OFFSET_MIN + h % (OFFSET_MAX - OFFSET_MIN + 1)


def make_scenario(result: Any, symbol: str, family: str, start: int) -> dict[str, Any] | None:
    """Kịch bản 80 phiên từ phiên `start`; None khi thiếu dữ liệu."""
    df = result.df
    if start < 0 or start + TOTAL_BARS > len(df):
        return None
    win = df.iloc[start:start + TOTAL_BARS]
    if win[["open", "high", "low", "close", "volume"]].isna().any().any() or (win["close"] <= 0).any():
        return None
    end = start + TOTAL_BARS - 1
    events = sorted((e for e in _all_events(result) if start <= e.confirmed_idx <= end and e.kind in _SHOWN
                     and not (e.kind == EventType.SOS and e.details.get("scope") == "internal")),
                    key=lambda e: e.confirmed_idx)
    events = events[:MAX_EVENTS]
    phase = None
    try:
        p = result.phases.series["phase"].iloc[end]
        phase = PHASE_NAMES.get(str(p)) if isinstance(p, str) else None
    except (AttributeError, KeyError, IndexError):
        pass
    c0, c1 = float(df["close"].iloc[start + LEAD_BARS - 1]), float(df["close"].iloc[end])
    d0: pd.Timestamp = df.index[start]
    d1: pd.Timestamp = df.index[end]
    sid = hashlib.sha1(f"duel:{symbol}:{d0:%Y-%m-%d}".encode("utf-8")).hexdigest()[:10]
    return {
        "id": sid, "source": "real", "family": family, "patternName": NAMES[family], "patternNote": None,
        "symbol": symbol, "startDate": f"{d0:%d/%m/%Y}", "endDate": f"{d1:%d/%m/%Y}",
        "events": [{"i": e.confirmed_idx - start, "kind": e.kind.value, "date": f"{df.index[e.confirmed_idx]:%d/%m/%Y}"}
                   for e in events],
        "phaseEnd": phase, "runChangePct": round((c1 / c0 - 1) * 100, 1),
        "bars": [_bar(r) for r in win.itertuples()],
    }


def _candidates(result: Any, symbol: str) -> Iterable[tuple[str, int]]:
    events = _all_events(result)
    for e in sorted(events, key=lambda x: x.confirmed_idx):
        family = _ANCHOR.get(e.kind)
        if family is None or (e.kind == EventType.SOS and e.details.get("scope") == "internal"):
            continue
        yield family, e.confirmed_idx - LEAD_BARS - _offset(symbol, e.confirmed_idx)
    confirmed = sorted(e.confirmed_idx for e in events)
    n = len(result.df)
    for start in range(0, n - TOTAL_BARS + 1, RUN_BARS):
        lo, hi = start + LEAD_BARS, start + TOTAL_BARS - 1
        if not any(lo <= c <= hi for c in confirmed):
            yield "quiet", start


def scenarios_of(result: Any, symbol: str) -> list[dict[str, Any]]:
    """Mọi kịch bản của một mã; phiên đầu của hai kịch bản cách nhau ít nhất `MIN_GAP` (sự kiện ưu tiên hơn quiet)."""
    kept: list[int] = []
    out: list[dict[str, Any]] = []
    for family, start in _candidates(result, symbol):
        if any(abs(start - s) < MIN_GAP for s in kept):
            continue
        x = make_scenario(result, symbol, family, start)
        if x is not None:
            kept.append(start)
            out.append(x)
    return out


def build_bank(symbols: list[str], analyze: Callable[[str], Any], limit: int,
               on_symbol: Callable[[str, list[dict[str, Any]], str | None], None] | None = None) -> list[dict[str, Any]]:
    """Kịch bản của mọi mã; nhóm nào nhiều hơn `limit` thì lấy rải đều theo danh sách mã và thời gian."""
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
    return [x for x in data.get("scenarios", []) if isinstance(x, dict) and x.get("family") in FAMILIES
            and len(x.get("bars", [])) == TOTAL_BARS]


def has_rally(x: dict[str, Any]) -> bool:
    c0 = x["bars"][LEAD_BARS - 1]["c"]
    return (max(b["c"] for b in x["bars"][LEAD_BARS:]) / c0 - 1) * 100 >= RALLY_PCT


def pick_one(bank: list[dict[str, Any]], seen: set[str], rand: random.Random | None = None) -> dict[str, Any]:
    """Một kịch bản chưa chơi. Một nửa số trận có sóng tăng (`has_rally`), nửa còn lại thì không: ngoài đời đoạn có sóng
    ít hơn, để đúng tỷ lệ đó thì quá nhiều trận chỉ đứng ngoài. Trong phần đã chọn, lấy nhóm ngẫu nhiên rồi lấy trong nhóm
    (để nhóm ít kịch bản vẫn hay gặp); chơi hết thì chọn lại từ cả ngân hàng."""
    rand = rand or random.Random()
    fresh = [x for x in bank if x["id"] not in seen] or bank
    want = rand.random() < 0.5
    fresh = [x for x in fresh if has_rally(x) == want] or fresh
    families = sorted({x["family"] for x in fresh})
    family = rand.choice(families)
    return rand.choice([x for x in fresh if x["family"] == family])


class DuelBank:
    """Kịch bản trong file, nạp lại khi file đổi (như `ReplayBank`). Chưa có file thì dùng kịch bản tổng hợp."""

    def __init__(self, path: str | Path, rules: Callable[[], DuelRules] | None = None) -> None:
        self.path = Path(path)
        self.rules = rules or DuelRules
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
        """Một trận: kịch bản kèm lựa chọn của ba bot, hệ thống và luật. `source`: real (biểu đồ thật) hoặc synthetic (chưa có file).
        `unseen`: số kịch bản chưa chơi trong ngân hàng, trước trận này."""
        seen_set = set(seen)
        bank = self.all()
        source = "real" if bank else "synthetic"
        pool = bank or synthetic_scenarios()
        unseen = sum(1 for x in pool if x["id"] not in seen_set)
        scenario = with_bots(pick_one(pool, seen_set, rand), self.rules())
        return {"source": source, "scenario": scenario, "total": len(pool), "unseen": unseen}

    def find(self, scenario_id: str) -> dict[str, Any] | None:
        """Kịch bản theo mã (cả ngân hàng thật lẫn tổng hợp), không kèm bot; None khi không còn."""
        for x in [*self.all(), *synthetic_scenarios()]:
            if x["id"] == scenario_id:
                return x
        return None
