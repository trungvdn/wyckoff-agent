"""Bài tập đánh dấu sự kiện trên biểu đồ thật (roadmap #45, #55; docs/course.md#bài-tập).

Mỗi đề là một đoạn biểu đồ ngày đã ẩn mã và ngày. Có hai bộ đề (`SETS`): tích lũy (đánh dấu SC, Spring, SOS) và phân
phối (đánh dấu BC, UTAD, SOW). Bài được so với sự kiện engine ghi nhận trong đoạn đó (cùng loại, lệch tối đa
`TOLERANCE` phiên) và trạng thái của lớp đánh giá lại. Đây là so với engine, không phải đáp án đúng/sai: engine chưa
vượt placebo ở phần range (docs/h9-preregistration.md).

Ngân hàng đề dựng bằng `scripts/build_exercises.py` từ `cache/` (ghi `data/course/exercises.json`, không commit).
Đề mẫu dựng lúc chạy từ dữ liệu tổng hợp (DEMO cho tích lũy, `make_wyckoff_distribution` cho phân phối), để máy chưa
có file đề và test vẫn có bài.

Module chỉ đọc kết quả engine (`result.events`, `result.distribution`, `result.revision`), không đổi ngưỡng, pha hay
tin cậy.
"""
from __future__ import annotations

import hashlib
import json
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import pandas as pd

from wyckoff.detectors.models import EventType

EXERCISES_VERSION = 2           # tăng khi đổi cấu trúc file đề: file cũ bị bỏ qua
READABLE_VERSIONS = (1, 2)      # bản 1 (trước #55) chỉ có đề tích lũy, không có trường `set`
TOLERANCE = 3                   # lệch tối đa (phiên) để dấu của người học khớp với sự kiện engine
MAX_MARKS = 30
LEAD_BARS = 40                  # số phiên trước cao trào (SC, BC) đưa vào đề
TAIL_BARS = 10                  # số phiên sau ngày xác nhận SOS, SOW
MAX_FOLLOW_BARS = 140           # các sự kiện sau phải nằm trong ngần này phiên sau cao trào
MIN_BARS, MAX_BARS = 80, 240
SETTLE_BARS = 20                # đoạn đề kết thúc trước phiên cuối ít nhất ngần này phiên, để lớp đánh giá lại kịp kết luận
INTERNAL = " nội bộ"            # hậu tố nhãn SOS, SOW trong range ("SOS nội bộ" khớp INTERNAL_SOS_KIND của viewmodel)


@dataclass(frozen=True)
class ExerciseSet:
    """Một bộ đề: loại dấu người học đặt và cách chọn đoạn biểu đồ."""
    id: str
    title: str
    kinds: tuple[str, ...]                  # loại dấu, theo thứ tự trên giao diện
    climax: EventType                       # neo đoạn: SC hoặc BC (lấy cả ở nhật ký và lớp đánh giá lại)
    sign: EventType                         # SOS hoặc SOW (không nội bộ) đã xác nhận, kết thúc đoạn
    middle: EventType | None                # Spring phải có giữa cao trào và SOS; None: không bắt buộc
    aliases: dict[str, str] = field(default_factory=dict)  # loại của engine -> loại dấu
    demo_id: str = ""

    def mark_kind(self, engine_kind: str) -> str | None:
        k = self.aliases.get(engine_kind, engine_kind)
        return k if k in self.kinds else None


ACCUMULATION = ExerciseSet("tich-luy", "Tích lũy", ("SC", "Spring", "SOS"), EventType.SC, EventType.SOS, EventType.SPRING,
                           demo_id="demo")
# UTAD đã xác nhận rất hiếm (engine chỉ gọi UTAD khi có Markup trước range và range đã qua pha B; còn lại là UT):
# dấu UTAD được so với cả UT và UTAD của engine, kết quả ghi đúng nhãn engine
DISTRIBUTION = ExerciseSet("phan-phoi", "Phân phối", ("BC", "UTAD", "SOW"), EventType.BC, EventType.SOW, None,
                           aliases={"UT": "UTAD"}, demo_id="demo-phan-phoi")
SETS: dict[str, ExerciseSet] = {s.id: s for s in (ACCUMULATION, DISTRIBUTION)}
DEMO_ID = ACCUMULATION.demo_id
DEMO_IDS = {s.demo_id for s in SETS.values()}
KINDS = ACCUMULATION.kinds
_ORDER = {k: n for n, k in enumerate(k for s in SETS.values() for k in s.kinds)}


class ExerciseNotFound(LookupError):
    pass


def set_of(x: dict[str, Any]) -> ExerciseSet:
    return SETS.get(x.get("set", ACCUMULATION.id), ACCUMULATION)


def _date(ts: Any) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


def engine_events(result: Any, xset: ExerciseSet = ACCUMULATION) -> list[Any]:
    """Sự kiện của bộ đề mà dashboard vẽ: cao trào của nhật ký (SC ở `result.events`, BC ở `result.distribution`) và
    của lớp đánh giá lại; các loại còn lại theo định nghĩa mới (lớp đánh giá lại). Gộp trùng theo (loại, phiên)."""
    rv = result.revision
    log = result.events if xset.climax == EventType.SC else getattr(result, "distribution", [])
    picked: dict[tuple[str, int], Any] = {}
    for e in [x for x in log if x.kind == xset.climax] + [x for x in rv.events if xset.mark_kind(x.kind.value)]:
        picked.setdefault((e.kind.value, e.idx), e)
    return sorted(picked.values(), key=lambda e: (e.idx, _ORDER[xset.mark_kind(e.kind.value)]))


def _label(e: Any) -> str:
    internal = e.kind in (EventType.SOS, EventType.SOW) and e.details.get("scope") == "internal"
    return e.kind.value + INTERNAL if internal else e.kind.value


def make_exercise(result: Any, symbol: str, start: int, end: int, exercise_id: str | None = None,
                  xset: ExerciseSet = ACCUMULATION) -> dict[str, Any]:
    """Đề cho đoạn [start, end] của `result.df`. Đáp án: sự kiện có phiên trong đoạn và đã được ghi nhận trước khi đoạn
    kết thúc (không đưa vào sự kiện chỉ biết được nhờ dữ liệu sau đoạn). `kind` là loại dấu, `label` là nhãn engine."""
    df = result.df
    rv = result.revision
    win = df.iloc[start:end + 1]
    bars = [{"t": _date(ts), "o": round(float(r.open), 4), "h": round(float(r.high), 4), "l": round(float(r.low), 4),
             "c": round(float(r.close), 4), "v": int(r.volume)} for ts, r in win.iterrows()]
    raw = [{"kind": xset.mark_kind(e.kind.value), "label": _label(e), "i": e.idx - start, "date": _date(e.date),
            "status": rv.status_of(e), "event_id": e.event_id}
           for e in engine_events(result, xset)
           if start <= e.idx <= end and (e.confirmed_idx < 0 or e.confirmed_idx <= end)]
    answers = merge_close(raw)
    # Đề tích lũy giữ cách đặt mã cũ để lượt nộp trước #55 vẫn gắn đúng đề
    key = f"{symbol}:{bars[0]['t']}" if xset is ACCUMULATION else f"{xset.id}:{symbol}:{bars[0]['t']}"
    eid = exercise_id or hashlib.sha1(key.encode("utf-8")).hexdigest()[:10]
    return {"id": eid, "set": xset.id, "symbol": symbol, "start": bars[0]["t"], "end": bars[-1]["t"], "bars": bars,
            "answers": answers}


_STATUS_RANK = {"confirmed": 0, "developing": 1, "potential": 2, "rejected": 3}


def merge_close(answers: list[dict[str, Any]], tolerance: int = TOLERANCE) -> list[dict[str, Any]]:
    """Gộp sự kiện cùng loại cách nhau tối đa `tolerance` phiên (SC của nhật ký và SC định nghĩa mới ở hai phiên liền
    nhau; SOS nội bộ ngay trước SOS breakout; UT và UTAD sát nhau) thành một đáp án. Giữ sự kiện có trạng thái tốt
    nhất, rồi sự kiện không nội bộ, rồi phiên sớm hơn; các phiên còn lại ghi ở `alts` và cũng được tính khi chấm."""
    def rank(x: dict[str, Any]) -> tuple[int, bool, int]:
        return _STATUS_RANK.get(x["status"], 9), x["label"].endswith(INTERNAL), x["i"]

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
    return sorted(out, key=lambda x: (x["i"], _ORDER.get(x["kind"], 99)))


def pick_window(result: Any, xset: ExerciseSet = ACCUMULATION) -> tuple[int, int] | None:
    """Đoạn gần nhất có cao trào, rồi (Spring nếu bộ đề bắt buộc), rồi SOS / SOW không nội bộ, đều đã xác nhận ở lớp
    đánh giá lại. None nếu không có."""
    rv = result.revision
    n = len(result.df)
    ok = [e for e in engine_events(result, xset) if rv.status_of(e) == "confirmed"]
    best: tuple[int, int] | None = None
    for climax in (e for e in ok if e.kind == xset.climax):
        after = climax.idx
        if xset.middle is not None:
            mid = next((e for e in ok if e.kind == xset.middle and climax.idx < e.idx <= climax.idx + MAX_FOLLOW_BARS), None)
            if mid is None:
                continue
            after = mid.idx
        sign = next((e for e in ok if e.kind == xset.sign and e.details.get("scope") != "internal"
                     and after < e.idx <= climax.idx + MAX_FOLLOW_BARS), None)
        if sign is None:
            continue
        start = max(0, climax.idx - LEAD_BARS)
        end = max(sign.idx, sign.confirmed_idx) + TAIL_BARS
        end = max(end, start + MIN_BARS - 1)
        if end > n - 1 - SETTLE_BARS or end - start + 1 > MAX_BARS:
            continue
        best = (start, end)   # sự kiện xếp theo phiên: giữ đoạn gần nhất
    return best


def build_bank(symbols: list[str], analyze: Callable[[str], Any], limit: int,
               on_symbol: Callable[[str, list[dict[str, Any]], str | None], None] | None = None,
               sets: tuple[ExerciseSet, ...] = (ACCUMULATION, DISTRIBUTION)) -> list[dict[str, Any]]:
    """Mỗi mã tối đa một đề cho mỗi bộ (đoạn gần nhất đủ điều kiện), phân tích mỗi mã một lần. Bộ nào nhiều hơn `limit`
    đề thì lấy rải đều theo danh sách mã để không dồn vào đầu bảng chữ cái. `analyze(symbol)` trả AnalysisResult;
    lỗi của một mã thì bỏ qua mã đó."""
    found: dict[str, list[dict[str, Any]]] = {s.id: [] for s in sets}
    for sym in symbols:
        try:
            result = analyze(sym)
            made = []
            for xset in sets:
                window = pick_window(result, xset)
                if window:
                    made.append(make_exercise(result, sym, *window, xset=xset))
        except Exception as exc:  # noqa: BLE001 - dữ liệu một mã hỏng không chặn cả ngân hàng đề
            if on_symbol:
                on_symbol(sym, [], str(exc))
            continue
        if on_symbol:
            on_symbol(sym, made, None)
        for x in made:
            found[x["set"]].append(x)
    out: list[dict[str, Any]] = []
    for xs in found.values():
        if len(xs) > limit > 0:
            step = len(xs) / limit
            xs = [xs[int(k * step)] for k in range(limit)]
        out += xs
    return out


def demo_exercise(result: Any, xset: ExerciseSet = ACCUMULATION) -> dict[str, Any]:
    """Đề mẫu từ dữ liệu tổng hợp: toàn bộ chuỗi."""
    return make_exercise(result, "DEMO", 0, len(result.df) - 1, xset.demo_id, xset)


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


def clean_marks(marks: list[dict[str, Any]], n_bars: int, kinds: tuple[str, ...] = KINDS) -> list[dict[str, Any]]:
    """Dấu hợp lệ với loại dấu của đề, bỏ trùng; sai thì ném ValueError (API trả 422)."""
    if len(marks) > MAX_MARKS:
        raise ValueError(f"Tối đa {MAX_MARKS} dấu cho một bài.")
    out: dict[tuple[int, str], dict[str, Any]] = {}
    for m in marks:
        if m["kind"] not in kinds:
            raise ValueError(f"Bài này chỉ đánh dấu {', '.join(kinds)}.")
        if not 0 <= m["i"] < n_bars:
            raise ValueError("Dấu nằm ngoài biểu đồ.")
        out[(m["i"], m["kind"])] = {"i": m["i"], "kind": m["kind"]}
    return sorted(out.values(), key=lambda m: (m["i"], kinds.index(m["kind"])))


# ------------------------------------------------------------------ ngân hàng đề

def save_bank(path: str | Path, exercises: list[dict[str, Any]], meta: dict[str, Any]) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = {"version": EXERCISES_VERSION, **meta, "exercises": exercises}
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)
    return path


def read_bank(path: str | Path) -> list[dict[str, Any]]:
    """Đề trong file (không gồm đề mẫu); file thiếu, hỏng hoặc sai phiên bản thì trả danh sách rỗng."""
    try:
        doc = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(doc, dict) or doc.get("version") not in READABLE_VERSIONS:
        return []
    return [x for x in doc.get("exercises", []) if x.get("id") not in DEMO_IDS and x.get("set", ACCUMULATION.id) in SETS]


@dataclass
class _Loaded:
    signature: tuple[int, int, int] | None
    exercises: list[dict[str, Any]]


class ExerciseBank:
    """Đề mẫu (dựng lần đầu cần) và các đề trong file; nạp lại khi file đổi. Thứ tự: theo bộ đề (`SETS`), trong mỗi
    bộ đề mẫu đứng đầu."""

    def __init__(self, path: str | Path, demos: Callable[[], list[dict[str, Any]]]) -> None:
        self.path = Path(path)
        self._demo_factory = demos
        self._demos: list[dict[str, Any]] | None = None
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
            self._file = _Loaded(signature, read_bank(self.path) if signature is not None else [])
        return self._file.exercises

    def all(self) -> list[dict[str, Any]]:
        with self._lock:
            if self._demos is None:
                self._demos = self._demo_factory()
            items = self._demos + self._from_file()
        order = list(SETS)
        return sorted(items, key=lambda x: order.index(set_of(x).id))   # sắp xếp ổn định: giữ thứ tự trong bộ

    def numbered(self) -> list[tuple[int, dict[str, Any]]]:
        """(số thứ tự trong bộ, đề); đề mẫu là 0."""
        out: list[tuple[int, dict[str, Any]]] = []
        seen: dict[str, int] = {}
        for x in self.all():
            if x["id"] in DEMO_IDS:
                out.append((0, x))
                continue
            sid = set_of(x).id
            seen[sid] = seen.get(sid, 0) + 1
            out.append((seen[sid], x))
        return out

    def get(self, exercise_id: str) -> tuple[int, dict[str, Any]]:
        """(số thứ tự trong bộ, đề)."""
        for n, x in self.numbered():
            if x["id"] == exercise_id:
                return n, x
        raise ExerciseNotFound(exercise_id)


def exercise_title(n: int, x: dict[str, Any]) -> str:
    name = set_of(x).title.lower()
    return f"Bài mẫu {name} (dữ liệu tổng hợp)" if x["id"] in DEMO_IDS else f"Bài tập {name} {n}"


def set_info(xset: ExerciseSet) -> dict[str, Any]:
    return {"id": xset.id, "title": xset.title, "kinds": list(xset.kinds)}


def public_view(n: int, x: dict[str, Any]) -> dict[str, Any]:
    """Đề gửi cho người học: ẩn mã, ngày và đáp án."""
    xset = set_of(x)
    return {"id": x["id"], "set": xset.id, "title": exercise_title(n, x),
            "bars": [{k: b[k] for k in "ohlcv"} for b in x["bars"]], "kinds": list(xset.kinds), "tolerance": TOLERANCE}


def reveal(x: dict[str, Any]) -> dict[str, Any]:
    """Sau khi nộp: mã, khoảng ngày và ngày từng phiên."""
    return {"symbol": x["symbol"], "start": x["start"], "end": x["end"], "dates": [b["t"] for b in x["bars"]]}
