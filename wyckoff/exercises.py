"""Bài tập đánh dấu sự kiện trên biểu đồ thật (roadmap #45, docs/course.md#bài-tập).

Mỗi đề là một đoạn biểu đồ ngày đã ẩn mã và ngày. Người học đánh dấu SC, Spring, SOS; bài được so với sự kiện engine
ghi nhận trong đoạn đó (cùng loại, lệch tối đa `TOLERANCE` phiên) và trạng thái của lớp đánh giá lại. Đây là so với
engine, không phải đáp án đúng/sai: engine chưa vượt placebo ở phần range (docs/h9-preregistration.md).

Ngân hàng đề dựng bằng `scripts/build_exercises.py` từ `cache/` (ghi `data/course/exercises.json`, không commit).
Đề mẫu `demo` dựng lúc chạy từ dữ liệu tổng hợp DEMO, để máy chưa có file đề và test vẫn có bài.

Module chỉ đọc kết quả engine (`result.events`, `result.revision`), không đổi ngưỡng, pha hay tin cậy.
"""
from __future__ import annotations

import hashlib
import json
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import pandas as pd

from wyckoff.detectors.models import EventType

EXERCISES_VERSION = 1           # tăng khi đổi cấu trúc file đề: file cũ bị bỏ qua
KINDS = ("SC", "Spring", "SOS")
TOLERANCE = 3                   # lệch tối đa (phiên) để dấu của người học khớp với sự kiện engine
MAX_MARKS = 30
LEAD_BARS = 40                  # số phiên trước SC đưa vào đề
TAIL_BARS = 10                  # số phiên sau ngày xác nhận SOS
MAX_FOLLOW_BARS = 140           # Spring, SOS phải nằm trong ngần này phiên sau SC
MIN_BARS, MAX_BARS = 80, 240
SETTLE_BARS = 20                # đoạn đề kết thúc trước phiên cuối ít nhất ngần này phiên, để lớp đánh giá lại kịp kết luận
DEMO_ID = "demo"
INTERNAL_SOS = "SOS nội bộ"     # khớp INTERNAL_SOS_KIND của viewmodel


class ExerciseNotFound(LookupError):
    pass


def _date(ts: Any) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


def engine_events(result: Any) -> list[Any]:
    """SC, Spring, SOS mà dashboard vẽ: SC của nhật ký và của lớp đánh giá lại; Spring, SOS theo định nghĩa mới
    (lớp đánh giá lại). Gộp trùng theo (loại, phiên)."""
    rv = result.revision
    picked: dict[tuple[str, int], Any] = {}
    for e in [x for x in result.events if x.kind == EventType.SC] + [x for x in rv.events if x.kind.value in KINDS]:
        picked.setdefault((e.kind.value, e.idx), e)
    return sorted(picked.values(), key=lambda e: (e.idx, KINDS.index(e.kind.value)))


def _label(e: Any) -> str:
    return INTERNAL_SOS if e.kind == EventType.SOS and e.details.get("scope") == "internal" else e.kind.value


def make_exercise(result: Any, symbol: str, start: int, end: int, exercise_id: str | None = None) -> dict[str, Any]:
    """Đề cho đoạn [start, end] của `result.df`. Đáp án: sự kiện có phiên trong đoạn và đã được ghi nhận trước khi đoạn
    kết thúc (không đưa vào sự kiện chỉ biết được nhờ dữ liệu sau đoạn)."""
    df = result.df
    rv = result.revision
    win = df.iloc[start:end + 1]
    bars = [{"t": _date(ts), "o": round(float(r.open), 4), "h": round(float(r.high), 4), "l": round(float(r.low), 4),
             "c": round(float(r.close), 4), "v": int(r.volume)} for ts, r in win.iterrows()]
    raw = [{"kind": e.kind.value, "label": _label(e), "i": e.idx - start, "date": _date(e.date),
            "status": rv.status_of(e), "event_id": e.event_id}
           for e in engine_events(result)
           if start <= e.idx <= end and (e.confirmed_idx < 0 or e.confirmed_idx <= end)]
    answers = merge_close(raw)
    eid =exercise_id or hashlib.sha1(f"{symbol}:{bars[0]['t']}".encode("utf-8")).hexdigest()[:10]
    return {"id": eid, "symbol": symbol, "start": bars[0]["t"], "end": bars[-1]["t"], "bars": bars, "answers": answers}


_STATUS_RANK = {"confirmed": 0, "developing": 1, "potential": 2, "rejected": 3}


def merge_close(answers: list[dict[str, Any]], tolerance: int = TOLERANCE) -> list[dict[str, Any]]:
    """Gộp sự kiện cùng loại cách nhau tối đa `tolerance` phiên (SC của nhật ký và SC định nghĩa mới ở hai phiên liền
    nhau; SOS nội bộ ngay trước SOS breakout) thành một đáp án. Giữ sự kiện có trạng thái tốt nhất, rồi SOS không nội
    bộ, rồi phiên sớm hơn; các phiên còn lại ghi ở `alts` và cũng được tính khi chấm."""
    def rank(x: dict[str, Any]) -> tuple[int, bool, int]:
        return _STATUS_RANK.get(x["status"], 9), x["label"] == INTERNAL_SOS, x["i"]

    groups: list[list[dict[str, Any]]] = []
    for a in sorted(answers, key=lambda x: x["i"]):
        group = next((g for g in groups if g[0]["kind"] == a["kind"] and a["i"] - g[-1]["i"] <= tolerance), None)
        if group is None:
            groups.append([a])
        else:
            group.append(a)
    out = []
    for g in groups:
        best = min(g, key=rank)
        out.append({**best, "alts": sorted({x["i"] for x in g} - {best["i"]})})
    return sorted(out, key=lambda x: (x["i"], KINDS.index(x["kind"])))


def pick_window(result: Any) -> tuple[int, int] | None:
    """Đoạn gần nhất có SC, rồi Spring, rồi SOS (breakout hoặc reclaim) đều đã xác nhận ở lớp đánh giá lại. None nếu không có."""
    rv = result.revision
    n = len(result.df)
    ok = [e for e in engine_events(result) if rv.status_of(e) == "confirmed"]
    best: tuple[int, int] | None = None
    for sc in (e for e in ok if e.kind == EventType.SC):
        spring = next((e for e in ok if e.kind == EventType.SPRING and sc.idx < e.idx <= sc.idx + MAX_FOLLOW_BARS), None)
        if spring is None:
            continue
        sos = next((e for e in ok if e.kind == EventType.SOS and e.details.get("scope") != "internal"
                    and spring.idx < e.idx <= sc.idx + MAX_FOLLOW_BARS), None)
        if sos is None:
            continue
        start = max(0, sc.idx - LEAD_BARS)
        end = max(sos.idx, sos.confirmed_idx) + TAIL_BARS
        end = max(end, start + MIN_BARS - 1)
        if end > n - 1 - SETTLE_BARS or end - start + 1 > MAX_BARS:
            continue
        best = (start, end)   # sự kiện xếp theo phiên: giữ đoạn gần nhất
    return best


def build_bank(symbols: list[str], analyze: Callable[[str], Any], limit: int,
               on_symbol: Callable[[str, dict[str, Any] | None, str | None], None] | None = None) -> list[dict[str, Any]]:
    """Mỗi mã tối đa một đề (đoạn gần nhất đủ SC, Spring, SOS). Nhiều hơn `limit` đề thì lấy rải đều theo danh sách mã
    để không dồn vào đầu bảng chữ cái. `analyze(symbol)` trả AnalysisResult; lỗi của một mã thì bỏ qua mã đó."""
    found: list[dict[str, Any]] = []
    for sym in symbols:
        try:
            result = analyze(sym)
            window = pick_window(result)
            x = make_exercise(result, sym, *window) if window else None
        except Exception as exc:  # noqa: BLE001 - dữ liệu một mã hỏng không chặn cả ngân hàng đề
            if on_symbol:
                on_symbol(sym, None, str(exc))
            continue
        if on_symbol:
            on_symbol(sym, x, None)
        if x is not None:
            found.append(x)
    if len(found) > limit > 0:
        step = len(found) / limit
        found = [found[int(k * step)] for k in range(limit)]
    return found


def demo_exercise(result: Any) -> dict[str, Any]:
    """Đề mẫu từ dữ liệu tổng hợp DEMO: toàn bộ chuỗi."""
    return make_exercise(result, "DEMO", 0, len(result.df) - 1, DEMO_ID)


# ------------------------------------------------------------------ chấm bài

def grade(answers: list[dict[str, Any]], marks: list[dict[str, Any]], tolerance: int = TOLERANCE) -> dict[str, Any]:
    """So dấu của người học với sự kiện engine cùng loại, lệch tối đa `tolerance` phiên. Ghép cặp gần nhất trước;
    mỗi dấu và mỗi sự kiện chỉ dùng một lần."""
    matched: list[dict[str, Any]] = []
    used_a: set[int] = set()
    used_m: set[int] = set()
    def gap(m: dict[str, Any], a: dict[str, Any]) -> int:
        return min(abs(m["i"] - j) for j in [a["i"], *a.get("alts", [])])

    pairs = sorted((gap(m, a), mi, ai)
                   for mi, m in enumerate(marks) for ai, a in enumerate(answers)
                   if m["kind"] == a["kind"] and gap(m, a) <= tolerance)
    for _, mi, ai in pairs:
        if mi in used_m or ai in used_a:
            continue
        used_m.add(mi)
        used_a.add(ai)
        mi_i, a = marks[mi]["i"], answers[ai]
        nearest = min([a["i"], *a.get("alts", [])], key=lambda j: (abs(mi_i - j), j))
        matched.append({**a, "mark_i": mi_i, "offset": mi_i - nearest})
    matched.sort(key=lambda x: x["i"])
    missed = [a for ai, a in enumerate(answers) if ai not in used_a]
    extra = sorted((m for mi, m in enumerate(marks) if mi not in used_m), key=lambda m: m["i"])
    return {"matched": matched, "missed": missed, "extra": extra,
            "counts": {"matched": len(matched), "missed": len(missed), "extra": len(extra), "engine": len(answers)}}


def clean_marks(marks: list[dict[str, Any]], n_bars: int) -> list[dict[str, Any]]:
    """Dấu hợp lệ, bỏ trùng; sai thì ném ValueError (API trả 422)."""
    if len(marks) > MAX_MARKS:
        raise ValueError(f"Tối đa {MAX_MARKS} dấu cho một bài.")
    out: dict[tuple[int, str], dict[str, Any]] = {}
    for m in marks:
        if m["kind"] not in KINDS:
            raise ValueError(f"Chỉ đánh dấu {', '.join(KINDS)}.")
        if not 0 <= m["i"] < n_bars:
            raise ValueError("Dấu nằm ngoài biểu đồ.")
        out[(m["i"], m["kind"])] = {"i": m["i"], "kind": m["kind"]}
    return sorted(out.values(), key=lambda m: (m["i"], KINDS.index(m["kind"])))


# ------------------------------------------------------------------ ngân hàng đề

def save_bank(path: str | Path, exercises: list[dict[str, Any]], meta: dict[str, Any]) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = {"version": EXERCISES_VERSION, **meta, "exercises": exercises}
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)
    return path


@dataclass
class _Loaded:
    signature: tuple[int, int, int] | None
    exercises: list[dict[str, Any]]


class ExerciseBank:
    """Đề mẫu DEMO (dựng lần đầu cần) và các đề trong file; nạp lại khi file đổi."""

    def __init__(self, path: str | Path, demo: Callable[[], dict[str, Any] | None]) -> None:
        self.path = Path(path)
        self._demo_factory = demo
        self._demo: dict[str, Any] | None = None
        self._file = _Loaded(None, [])
        self._lock = threading.Lock()

    def _from_file(self) -> list[dict[str, Any]]:
        try:
            st = self.path.stat()
            # st_ino: save_bank ghi bằng os.replace nên file mới khác inode, kể cả khi
            # mtime chưa kịp đổi (độ phân giải thời gian của hệ điều hành) và cùng kích thước
            signature: tuple[int, int, int] | None = (st.st_mtime_ns, st.st_size, st.st_ino)
        except OSError:
            signature = None
        if signature != self._file.signature:
            exercises: list[dict[str, Any]] = []
            if signature is not None:
                try:
                    doc = json.loads(self.path.read_text(encoding="utf-8"))
                    if doc.get("version") == EXERCISES_VERSION:
                        exercises = [x for x in doc.get("exercises", []) if x.get("id") != DEMO_ID]
                except (OSError, json.JSONDecodeError):
                    exercises = []
            self._file = _Loaded(signature, exercises)
        return self._file.exercises

    def all(self) -> list[dict[str, Any]]:
        with self._lock:
            if self._demo is None:
                self._demo = self._demo_factory()
            return ([self._demo] if self._demo else []) + self._from_file()

    def get(self, exercise_id: str) -> tuple[int, dict[str, Any]]:
        """(số thứ tự từ 1, đề)."""
        for n, x in enumerate(self.all(), start=1):
            if x["id"] == exercise_id:
                return n, x
        raise ExerciseNotFound(exercise_id)


def exercise_title(n: int, x: dict[str, Any]) -> str:
    return "Bài mẫu (dữ liệu tổng hợp)" if x["id"] == DEMO_ID else f"Bài tập {n - 1}"


def public_view(n: int, x: dict[str, Any]) -> dict[str, Any]:
    """Đề gửi cho người học: ẩn mã, ngày và đáp án."""
    return {"id": x["id"], "title": exercise_title(n, x), "bars": [{k: b[k] for k in "ohlcv"} for b in x["bars"]],
            "kinds": list(KINDS), "tolerance": TOLERANCE}


def reveal(x: dict[str, Any]) -> dict[str, Any]:
    """Sau khi nộp: mã, khoảng ngày và ngày từng phiên."""
    return {"symbol": x["symbol"], "start": x["start"], "end": x["end"], "dates": [b["t"] for b in x["bars"]]}
