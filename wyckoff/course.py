"""Khóa học Wyckoff (#37): tách tài liệu Markdown thành bài học, dựng slide và kiểm tra slide do LLM sinh.

Nguồn là các file `chapter-NN-*.md` trong `WYCKOFF_COURSE_DIR` (mặc định `docs/wyckoff`, không commit).
Mỗi mục đánh số (`# 5.24 Spring`, `## 7.1. ...`) là một bài; đoạn mở đầu của mỗi Part (`Part I`, `Phần A – ...`)
là một bài riêng. File trùng số chương hoặc tên không đúng mẫu (bản nháp) bị bỏ qua.
Slide do `scripts/build_course.py` sinh bằng LLM và lưu ở `WYCKOFF_COURSE_SLIDES_DIR/<mã bài>.json`;
bài chưa sinh thì dùng slide theo mẫu (`template_slides`) dựng thẳng từ cấu trúc Markdown, nên trang
khóa học chạy được khi không có LLM.
Quiz trắc nghiệm của bài (#45) nằm ở `WYCKOFF_COURSE_SLIDES_DIR/quiz/<mã bài>.json`, kiểm tra bằng `validate_quiz`;
bài chưa có file quiz hợp lệ thì không có tab Quiz.
"""
from __future__ import annotations

import copy
import json
import os
import math
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from wyckoff.agent.llm import LLMClient, LLMError
from wyckoff.course_video import load_video, remote_mp4_key, video_paths

SLIDES_VERSION = 1      # tăng khi đổi schema slide: file cũ bị bỏ qua, bài quay về slide theo mẫu
PROMPT_VERSION = 1      # tăng khi đổi prompt hoặc OUTPUT_SCHEMA

KINDS = ("title", "bullets", "flow", "compare", "quote", "schematic", "summary")
# Điểm và pha có trên sơ đồ (web/components/course/WyckoffSchematic.tsx phải khớp danh sách này)
DIAGRAM_MARKS: dict[str, tuple[str, ...]] = {
    "accumulation": ("PS", "SC", "AR", "ST", "Spring", "Test", "SOS", "LPS", "A", "B", "C", "D", "E"),
    "distribution": ("PSY", "BC", "AR", "ST", "UT", "UTAD", "SOW", "LPSY", "A", "B", "C", "D", "E"),
}
MIN_SLIDES, MAX_SLIDES = 4, 14
MAX_ITEMS, MAX_ITEM_CHARS, MAX_TITLE_CHARS, MAX_NOTES_CHARS = 6, 180, 90, 700

# Tên chương khi file không có frontmatter `chapter_title`
# Các khóa học hiển thị ở /khoa-hoc, theo thứ tự lộ trình (cơ bản trước). `level`: "basic" hoặc "advanced",
# giao diện đổi thành nhãn Cơ bản / Chuyên sâu.
COURSES: dict[str, dict[str, str]] = {
    "nhap-mon": {
        "title": "Nhập môn chứng khoán",
        "provider": "Paper2Pro",
        "kind": "Khóa học",
        "level": "basic",
        "description": "Bài học siêu nhỏ 3–5 phút cho người mới: cổ phiếu, sàn HOSE, HNX, UPCoM, VN30, cách đặt lệnh, "
                       "đọc bảng giá và quản trị rủi ro, kèm ví dụ thực tế tại Việt Nam.",
    },
    "co-ban": {
        "title": "Phân tích cơ bản doanh nghiệp",
        "provider": "Paper2Pro",
        "kind": "Khóa học",
        "level": "basic",
        "description": "Bài học siêu nhỏ 3–5 phút: đọc báo cáo kết quả kinh doanh, bảng cân đối kế toán, dòng tiền, "
                       "các chỉ số ROE, P/B, P/E và cách so sánh doanh nghiệp cùng ngành, kèm ví dụ tại Việt Nam.",
    },
    "wyckoff": {
        "title": "Phương pháp Wyckoff",
        "provider": "Paper2Pro",
        "kind": "Khóa học",
        "level": "advanced",
        "description": "Tư duy ra quyết định dựa trên bằng chứng, Composite Man, ba định luật, chu kỳ thị trường, "
                       "Accumulation, Distribution, giá và khối lượng.",
    },
}

# Nhãn trên dashboard -> mã bài học (#45). Chỉ trả về bài đang có trong tài liệu (`CourseStore.links`).
# PS chưa có bài riêng trong giáo trình nên không có link. Nhãn sự kiện khớp `EventType` và `INTERNAL_SOS_KIND`
# (viewmodel); loại cấu trúc khớp `structure_type` của lớp đánh giá lại (bỏ tiền tố "Initial ").
COURSE_LINKS: dict[str, dict[str, dict[str, str]]] = {
    "wyckoff": {
        "events": {
            "SC": "5-21", "SC failed": "5-21", "AR": "5-22", "ST": "5-23", "Spring": "5-24", "Test": "5-25",
            "SOS": "5-26", "SOS nội bộ": "5-26", "LPS": "5-27",
            "BC": "6-21", "BC failed": "6-21", "AR(d)": "6-22", "ST(d)": "6-23", "UT": "6-24", "UTAD": "6-25",
            "SOW": "6-26", "SOW nội bộ": "6-26", "LPSY": "6-27",
        },
        "accumulation": {"A": "5-7", "B": "5-8", "C": "5-9", "D": "5-10", "E": "5-11"},
        "distribution": {"A": "6-7", "B": "6-8", "C": "6-9", "D": "6-10", "E": "6-11"},
        "structures": {"Accumulation": "5-6", "Re-accumulation": "5-36", "Distribution": "6-6", "Re-distribution": "6-36"},
    },
}

# Trang Phân tích cơ bản `/co-phieu/<mã>/co-ban` nối hai chiều với khóa Cơ bản (#100 giai đoạn 2, docs/financials.md).
# Mỗi dòng: id thẻ trên trang (khớp `labelledBy` của Card, `id` của thẻ Bức tranh nhanh), tab `?muc=` chứa thẻ, bài.
# Hình -> bài: nhãn ở góc thẻ mở bài trong ngăn bên. Bài -> hình (nút "Xem trên mã thật"): dòng đầu tiên có bài đó,
# nên hình ở tab chi tiết đứng trước thẻ ở Tổng quan.
FUNDAMENTAL_CHARTS: tuple[tuple[str, str, str], ...] = (
    ("fin-income-waterfall", "ket-qua-kinh-doanh", "2-3"),
    ("fin-income-costs", "ket-qua-kinh-doanh", "2-3"),
    ("fin-income-series", "ket-qua-kinh-doanh", "2-4"),
    ("fin-income-margins", "ket-qua-kinh-doanh", "2-2"),
    ("fin-balance", "can-doi-ke-toan", "3-1"),
    ("fin-balance-changes", "can-doi-ke-toan", "3-2"),
    ("fin-balance-series", "can-doi-ke-toan", "3-3"),
    ("fin-balance-short", "can-doi-ke-toan", "3-4"),
    ("fin-cash-bridge", "luu-chuyen-tien-te", "4-1"),
    ("fin-cash-pattern", "luu-chuyen-tien-te", "4-1"),
    ("fin-cash-series", "luu-chuyen-tien-te", "4-2"),
    ("fin-cash-flows", "luu-chuyen-tien-te", "4-3"),
    ("fin-signals", "suc-khoe", "6-2"),
    ("fin-roe", "suc-khoe", "5-1"),
    ("fin-liquidity", "suc-khoe", "3-4"),
    ("ov-growth", "tong-quan", "2-4"),
    ("ov-margin", "tong-quan", "2-2"),
    ("ov-efficiency", "tong-quan", "5-1"),
    ("ov-health", "tong-quan", "6-2"),
    ("ov-pe", "tong-quan", "5-3"),
    ("ov-pb", "tong-quan", "5-2"),
    ("ov-cash", "tong-quan", "4-2"),
    ("ov-implied", "tong-quan", "5-3"),
)
# Bài không có nhãn riêng trên hình nào nhưng vẫn thực hành được ở một hình: bài -> (thẻ, tab)
FUNDAMENTAL_PRACTICE_ONLY: dict[str, tuple[str, str]] = {
    "2-1": ("fin-income-series", "ket-qua-kinh-doanh"),
    "2-5": ("fin-cash-series", "luu-chuyen-tien-te"),
    "6-3": ("ov-pictures", "tong-quan"),
}
FUNDAMENTAL_COURSE = "co-ban"
COURSE_LINKS[FUNDAMENTAL_COURSE] = {"charts": {chart: lesson for chart, _, lesson in FUNDAMENTAL_CHARTS}}
LINK_GROUPS = ("events", "accumulation", "distribution", "structures", "charts")


def practice_target(course_id: str, lesson_id: str) -> dict[str, str] | None:
    """Hình để thực hành một bài trên mã thật: `{tab, chart}`; bài không có hình tương ứng hoặc khóa khác thì None."""
    if course_id != FUNDAMENTAL_COURSE:
        return None
    for chart, tab, lesson in FUNDAMENTAL_CHARTS:
        if lesson == lesson_id:
            return {"tab": tab, "chart": chart}
    if lesson_id in FUNDAMENTAL_PRACTICE_ONLY:
        chart, tab = FUNDAMENTAL_PRACTICE_ONLY[lesson_id]
        return {"tab": tab, "chart": chart}
    return None

CHAPTER_TITLES = {1:"Giới thiệu", 2: "Composite Man", 3: "Ba định luật của Wyckoff", 4: "Chu kỳ thị trường",
                  5: "Accumulation", 6: "Distribution", 7: "Price & Volume", 8: "Market Psychology",
                  9: "Decision Framework"}

# Tên file chỉ gồm chữ thường, số, gạch nối: bản nháp như "chapter-09-markup(draft).md" bị bỏ qua
_FILE_RE = re.compile(r"^chapter-(\d+)-[a-z0-9-]+\.md$")
_HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
_PART_RE = re.compile(r"^(?:Part\s+([IVX]+)|Phần\s+([A-Z]))\b\s*(?:[–:-]\s*(.+))?$", re.I)   # "Part II", "Phần A – Tên"
_LESSON_RE = re.compile(r"^(\d+)\.(\d+)\.?\s+(.+)$")     # "5.24 Spring", "7.1. Hiểu lầm ..."
_FLAT_LESSON_RE = re.compile(r"^(\d+)\.\s+(.+)$")      # chương 1: "## 3. Hạn chế ..."
_CHAPTER_HEADING_RE = re.compile(r"^(?:Chương|Chapter)\s+0*(\d+)\s*[–:-]\s*(.+)$", re.I)
_LESSON_ID_RE = re.compile(r"^\d+-(\d+|p\d+)$")
_MIN_INTRO_CHARS = 400
READING_WPM = 150       # tiếng mỗi phút, ước tính thời lượng đọc một bài (`reading_minutes`)


class CourseNotFound(LookupError):
    pass


@dataclass
class Lesson:
    id: str                 # "5-24", hoặc "5-p2" cho đoạn mở đầu Part II
    number: str             # "5.24"; rỗng với đoạn mở đầu
    title: str
    chapter: int
    part: str               # số La Mã, rỗng khi chương không chia Part
    markdown: str


@dataclass
class Part:
    number: str
    title: str
    lessons: list[Lesson] = field(default_factory=list)


@dataclass
class Chapter:
    number: int
    title: str
    parts: list[Part] = field(default_factory=list)
    summary: str = ""       # mô tả một dòng ở thẻ chương, frontmatter `chapter_summary`

    @property
    def lessons(self) -> list[Lesson]:
        return [x for p in self.parts for x in p.lessons]


# ------------------------------------------------------------------ đọc tài liệu

def _strip_frontmatter(text: str) -> tuple[dict[str, str], str]:
    if not text.startswith("---"):
        return {}, text
    end = text.find("\n---", 3)
    if end < 0:
        return {}, text
    meta = {}
    for line in text[3:end].splitlines():
        key, sep, value = line.partition(":")
        if sep:
            meta[key.strip()] = value.strip()
    return meta, text[end + 4:]


def _clean(md: str) -> str:
    """Bỏ dòng kẻ `---` và dòng trống thừa ở hai đầu."""
    lines = [x.rstrip() for x in md.strip().splitlines()]
    while lines and lines[-1] in ("", "---"):
        lines.pop()
    return "\n".join(lines).strip()


def _plain_len(md: str) -> int:
    return len(re.sub(r"[#>*`\-\s]", "", md))


def reading_minutes(md: str) -> int:
    """Phút đọc ước tính, làm tròn lên, tối thiểu 1: bài 350 tiếng -> 3, 400 tiếng -> 3."""
    return max(1, math.ceil(len(md.split()) / READING_WPM))


def parse_chapter(number: int, text: str) -> Chapter:
    """Tách một chương thành Part và bài. Heading trong khối ``` không được tính."""
    meta, body = _strip_frontmatter(text.replace("\r\n", "\n"))
    chapter = Chapter(number, meta.get("chapter_title") or "", summary=meta.get("chapter_summary") or "")
    part = Part("", "")
    current: tuple[str, str, str] | None = None     # (id, số, tên) của bài đang gom
    buf: list[str] = []
    awaiting_part_title = False
    flat_chapter = False        # chương đánh số một cấp (chương 1): mục X.Y bên trong chỉ là đề mục con
    in_fence = False

    def flush() -> None:
        nonlocal current, buf
        md = _clean("\n".join(buf))
        buf = []
        if current is None:
            # Đoạn trước bài đầu tiên của Part: đủ dài thì thành bài mở đầu
            if part.number and _plain_len(md) >= _MIN_INTRO_CHARS:
                title = f"Mở đầu Part {part.number}" + (f": {part.title}" if part.title else "")
                part.lessons.append(Lesson(f"{number}-p{len(chapter.parts) + 1}", "", title, number, part.number, md))
            return
        lesson_id, num, title = current
        part.lessons.append(Lesson(lesson_id, num, title, number, part.number, md))
        current = None

    def close_part() -> None:
        if part.lessons:
            chapter.parts.append(part)

    for line in body.splitlines():
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
        m = None if in_fence else _HEADING_RE.match(line)
        if m is None:
            buf.append(line)
            continue
        heading = m.group(2).strip()
        pm = _PART_RE.match(heading)
        if pm:
            flush()
            close_part()
            part = Part((pm.group(1) or pm.group(2)).upper(), (pm.group(3) or "").strip())
            awaiting_part_title = not part.title      # "Part I": tên nằm ở heading kế tiếp
            continue
        lm = _LESSON_RE.match(heading)
        flat = None if lm else _FLAT_LESSON_RE.match(heading)
        if lm and int(lm.group(1)) == number and not flat_chapter:
            flush()
            current = (f"{number}-{int(lm.group(2))}", f"{number}.{int(lm.group(2))}", lm.group(3).strip())
            awaiting_part_title = False
            continue
        if flat and len(m.group(1)) <= 2 and not chapter.parts and not part.number:
            flush()
            flat_chapter = True
            current = (f"{number}-{int(flat.group(1))}", f"{number}.{int(flat.group(1))}", flat.group(2).strip())
            continue
        cm = _CHAPTER_HEADING_RE.match(heading)
        if cm and current is None and not chapter.parts and not part.number and int(cm.group(1)) == number:
            chapter.title = chapter.title or cm.group(2).strip()     # "# Chương 1 – Giới thiệu ..."
            continue
        if awaiting_part_title:
            part.title = heading
            awaiting_part_title = False
            continue
        buf.append(line)
    flush()
    close_part()
    chapter.title = chapter.title or CHAPTER_TITLES.get(number) or f"Chương {number}"
    return chapter


def load_chapters(course_dir: str | Path) -> list[Chapter]:
    root = Path(course_dir)
    chapters = []
    if not root.is_dir():
        return chapters
    for path in sorted(root.iterdir()):
        m = _FILE_RE.match(path.name)
        if m and int(m.group(1)) not in {c.number for c in chapters}:      # trùng số chương: lấy file đầu theo tên
            ch = parse_chapter(int(m.group(1)), path.read_text(encoding="utf-8"))
            if ch.parts:
                chapters.append(ch)
    return sorted(chapters, key=lambda c: c.number)


# ------------------------------------------------------------------ slide theo mẫu

def _slide(kind: str, title: str = "", **kw: Any) -> dict[str, Any]:
    base = {"kind": kind, "title": title, "text": "", "items": [], "left_label": "", "left": [],
            "right_label": "", "right": [], "diagram": "", "highlight": "", "notes": ""}
    return {**base, **kw}


def _inline(text: str) -> str:
    """Bỏ ký hiệu Markdown trong dòng: **đậm**, *nghiêng*, `code`, dấu ngoặc kép bao ngoài."""
    text = re.sub(r"[*_`]+", "", text).strip()
    return text.strip('"“”').strip()


def _short(text: str, limit: int = MAX_ITEM_CHARS) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _sections(md: str, title: str) -> list[tuple[str, list[str]]]:
    """Cắt bài theo heading con: [(tên, các dòng)]. Đoạn trước heading đầu tiên mang tên bài."""
    out: list[tuple[str, list[str]]] = [(title, [])]
    in_fence = False
    for line in md.splitlines():
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
        m = None if in_fence else _HEADING_RE.match(line)
        if m:
            out.append((_inline(m.group(2)), []))
        else:
            out[-1][1].append(line)
    return [(t, lines) for t, lines in out if any(x.strip() and x.strip() != "---" for x in lines)]


def _blocks(lines: list[str]) -> dict[str, list[Any]]:
    """Gom dòng thành: gạch đầu dòng, khối ```, trích dẫn, đoạn văn."""
    lists: list[str] = []
    fences: list[list[str]] = []
    quotes: list[str] = []
    paras: list[str] = []
    fence: list[str] | None = None
    for raw in lines:
        line = raw.strip()
        if line.startswith("```"):
            if fence is None:
                fence = []
            else:
                fences.append(fence)
                fence = None
            continue
        if fence is not None:
            if line:
                fence.append(line)
            continue
        if not line or line == "---":
            continue
        m = re.match(r"^(?:[-*+]|\d+[.)])\s+(.+)$", line)
        if m:
            lists.append(_inline(m.group(1)))
        elif line.startswith(">"):
            q = _inline(line.lstrip("> "))
            if q:
                quotes.append(q)
        elif paras and paras[-1].endswith(","):
            paras[-1] += " " + _inline(line)      # tài liệu ngắt một câu thành nhiều dòng
        else:
            paras.append(_inline(line))
    return {"lists": lists, "fences": fences, "quotes": quotes, "paras": paras}


def _drop_lead_in(text: str) -> str:
    """"Sàn không mở cửa cả ngày. Lấy HOSE làm ví dụ:" -> "Sàn không mở cửa cả ngày."; đoạn chỉ có câu dẫn -> ""."""
    if not text.endswith(":"):
        return text
    cut = max(text.rfind(". ", 0, len(text) - 1), text.rfind("? ", 0, len(text) - 1), text.rfind("! ", 0, len(text) - 1))
    return text[: cut + 1] if cut >= 0 else ""


def lesson_summary(lesson: Lesson, limit: int = 200) -> str:
    """Một dòng tóm tắt cho slide bìa: đoạn văn đầu tiên của bài, cắt ở cuối câu trong `limit` ký tự; không có thì rỗng."""
    for _, lines in _sections(lesson.markdown, lesson.title):
        # Câu dẫn kết thúc bằng ":" (trước danh sách) không phải tóm tắt: bỏ câu đó, còn quá ngắn thì xét đoạn sau
        paras = [_drop_lead_in(" ".join(x.split())) for x in _blocks(lines)["paras"]]
        paras = [x for x in paras if len(x) >= 40]
        if not paras:
            continue
        text = paras[0]
        if len(text) <= limit:
            return text
        cut = max(text.rfind(". ", 0, limit), text.rfind("? ", 0, limit), text.rfind("! ", 0, limit))
        return text[: cut + 1] if cut >= 40 else _short(text, limit)
    return ""


def template_slides(lesson: Lesson, chapter_title: str = "") -> list[dict[str, Any]]:
    """Slide dựng thẳng từ cấu trúc Markdown, không dùng LLM: tất định, chỉ chứa chữ có trong bài."""
    where = f"Chương {lesson.chapter}" + (f" · {chapter_title}" if chapter_title else "")
    if lesson.part:
        where += f" · Part {lesson.part}"
    slides = [_slide("title", lesson.title, text=where)]
    headings: list[str] = []
    quoted = False
    for title, lines in _sections(lesson.markdown, lesson.title):
        b = _blocks(lines)
        title = _short(title, MAX_TITLE_CHARS)
        added = False
        if b["quotes"] and not quoted:
            slides.append(_slide("quote", title, text=" ".join(b["quotes"][:3])))
            quoted = True
        flow = next((f for f in b["fences"] if any(x in "↓→" for x in f)), None)
        if flow:
            steps = [_short(x) for x in flow if x not in "↓→"][:MAX_ITEMS]
            if len(steps) >= 2:
                slides.append(_slide("flow", title, items=steps))
                added = True
        items = b["lists"]
        if len(items) < 2 and not added:
            # Không có gạch đầu dòng: lấy câu nhấn trong khối ``` và các đoạn văn ngắn
            items = items + [x for f in b["fences"] for x in f] + [p for p in b["paras"] if len(p) <= MAX_ITEM_CHARS]
        if len(items) >= 2:
            slides.append(_slide("bullets", title, items=[_short(x) for x in items[:MAX_ITEMS]]))
            added = True
        if added and title != lesson.title:
            headings.append(title)
    slides = slides[: MAX_SLIDES - 1]
    if headings:
        slides.append(_slide("summary", "Nội dung chính", items=[_short(h) for h in headings[:MAX_ITEMS]]))
    return slides


# ------------------------------------------------------------------ sinh slide bằng LLM

_STR = {"type": "string"}
_LIST = {"type": "array", "items": _STR}
OUTPUT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["slides"],
    "properties": {"slides": {"type": "array", "items": {
        "type": "object",
        "additionalProperties": False,
        "required": ["kind", "title", "text", "items", "left_label", "left", "right_label", "right",
                     "diagram", "highlight", "notes"],
        "properties": {
            "kind": {"type": "string", "enum": list(KINDS)},
            "title": _STR, "text": _STR, "items": _LIST,
            "left_label": _STR, "left": _LIST, "right_label": _STR, "right": _LIST,
            "diagram": {"type": "string", "enum": ["", *DIAGRAM_MARKS]},
            "highlight": _STR, "notes": _STR,
        },
    }}},
}

SYSTEM_PROMPT = f"""Bạn chuyển một bài trong giáo trình Wyckoff thành slide dạy học.

Đầu ra là JSON {{"slides": [...]}}, từ {MIN_SLIDES} đến {MAX_SLIDES} slide. Mỗi slide có đủ các trường; trường không dùng để chuỗi rỗng hoặc mảng rỗng.

Kiểu slide (`kind`):
- title: slide đầu tiên. `title` là tên bài, `text` là một câu nêu câu hỏi mà bài trả lời.
- bullets: `title` và `items` (2 đến {MAX_ITEMS} ý, mỗi ý một câu ngắn).
- flow: chuỗi bước nối bằng mũi tên. `items` là các bước theo thứ tự (2 đến {MAX_ITEMS}).
- compare: so sánh hai phía. `left_label`, `left`, `right_label`, `right` (mỗi phía 2 đến 4 ý).
- quote: `text` là một câu trích NGUYÊN VĂN từ bài, không sửa chữ nào.
- schematic: sơ đồ trading range. `diagram` là "accumulation" hoặc "distribution"; `highlight` là điểm hoặc pha được tô sáng; `items` là 2 đến 4 ý giải thích. Điểm hợp lệ, accumulation: {", ".join(DIAGRAM_MARKS["accumulation"])}; distribution: {", ".join(DIAGRAM_MARKS["distribution"])}. Chỉ dùng khi bài nói về một sự kiện hoặc một pha trong trading range.
- summary: slide cuối cùng. `items` là 3 đến {MAX_ITEMS} điều cần nhớ.

Quy tắc:
- Viết tiếng Việt, kể cả khi bài gốc viết tiếng Anh. Giữ thuật ngữ Wyckoff và thuật ngữ đầu tư bằng tiếng Anh như bài gốc (Composite Man, Inventory, Spring, SOS...).
- Chỉ dùng nội dung có trong bài. Không thêm ví dụ, con số, tên cổ phiếu hay nhận định mới. Mọi con số trên slide phải có trong bài.
- Không khuyến nghị mua bán. Bài mô tả cách thị trường vận hành, không bảo người học nên mua hay bán.
- `title` tối đa {MAX_TITLE_CHARS} ký tự, mỗi ý tối đa {MAX_ITEM_CHARS} ký tự. Không dùng Markdown.
- `notes` là lời giảng cho slide đó: 2 đến 4 câu văn nói, tối đa {MAX_NOTES_CHARS} ký tự, sẽ dùng làm lời đọc cho video. Slide nào cũng có `notes`.
- Mỗi slide một ý chính. Dùng nhiều kiểu slide khác nhau khi nội dung phù hợp."""


def build_prompt(lesson: Lesson, chapter_title: str) -> str:
    head = f"Chương {lesson.chapter}: {chapter_title}"
    if lesson.part:
        head += f" · Part {lesson.part}"
    name = f"{lesson.number} {lesson.title}".strip()
    return f"{head}\nBài: {name}\n\n--- NỘI DUNG BÀI ---\n{lesson.markdown}"


_NUM_RE = re.compile(r"\d+(?:[.,]\d+)*")
_ADVICE_RE = re.compile(r"\b(?:nên|hãy|khuyến nghị|cần phải)\s+(?:mua|bán)\b", re.I)


def _norm(text: str) -> str:
    return " ".join(re.sub(r"[*_`>#\"“”]+", " ", text).split()).lower()


def _texts(slide: dict[str, Any]) -> list[str]:
    return [slide["title"], slide["text"], slide["left_label"], slide["right_label"], slide["notes"],
            *slide["items"], *slide["left"], *slide["right"]]


def validate_slides(lesson: Lesson, slides: Any) -> list[str]:
    """Danh sách lỗi (rỗng là đạt). Kiểm tra cấu trúc, trích dẫn nguyên văn, con số có trong bài, không khuyến nghị."""
    if not isinstance(slides, list):
        return ["`slides` phải là một mảng."]
    errors: list[str] = []
    if not MIN_SLIDES <= len(slides) <= MAX_SLIDES:
        errors.append(f"Cần từ {MIN_SLIDES} đến {MAX_SLIDES} slide, đang có {len(slides)}.")
    source = _norm(f"{lesson.number} {lesson.title}\n{lesson.markdown}")
    source_nums = set(_NUM_RE.findall(source)) | {str(lesson.chapter)}
    keys = set(OUTPUT_SCHEMA["properties"]["slides"]["items"]["required"])
    for i, s in enumerate(slides, 1):
        where = f"Slide {i}"
        if not isinstance(s, dict) or set(s) != keys:
            errors.append(f"{where}: thiếu hoặc thừa trường.")
            continue
        if any(not isinstance(s[k], str) for k in ("kind", "title", "text", "left_label", "right_label", "diagram", "highlight", "notes")) \
                or any(not isinstance(s[k], list) or any(not isinstance(x, str) for x in s[k]) for k in ("items", "left", "right")):
            errors.append(f"{where}: sai kiểu dữ liệu.")
            continue
        kind = s["kind"]
        if kind not in KINDS:
            errors.append(f"{where}: kiểu `{kind}` không hợp lệ.")
            continue
        if (i == 1) != (kind == "title"):
            errors.append(f"{where}: chỉ slide đầu tiên dùng kiểu title.")
        if i == len(slides) and kind != "summary":
            errors.append(f"{where}: slide cuối phải là summary.")
        if not s["title"].strip() and kind != "quote":
            errors.append(f"{where}: thiếu tiêu đề.")
        if len(s["title"]) > MAX_TITLE_CHARS:
            errors.append(f"{where}: tiêu đề dài quá {MAX_TITLE_CHARS} ký tự.")
        if len(s["notes"]) > MAX_NOTES_CHARS:
            errors.append(f"{where}: lời giảng dài quá {MAX_NOTES_CHARS} ký tự.")
        if not s["notes"].strip():
            errors.append(f"{where}: thiếu lời giảng (`notes`).")
        for name in ("items", "left", "right"):
            if len(s[name]) > MAX_ITEMS:
                errors.append(f"{where}: `{name}` có quá {MAX_ITEMS} ý.")
            if any(len(x) > MAX_ITEM_CHARS or not x.strip() for x in s[name]):
                errors.append(f"{where}: mỗi ý trong `{name}` phải có chữ và không quá {MAX_ITEM_CHARS} ký tự.")
        if kind in ("bullets", "flow", "summary", "schematic") and len(s["items"]) < 2:
            errors.append(f"{where}: kiểu {kind} cần ít nhất 2 ý trong `items`.")
        if kind == "compare" and (len(s["left"]) < 2 or len(s["right"]) < 2 or not s["left_label"].strip() or not s["right_label"].strip()):
            errors.append(f"{where}: kiểu compare cần nhãn và ít nhất 2 ý cho mỗi phía.")
        if kind == "quote":
            quote = _norm(s["text"])
            if not quote or quote not in source:
                errors.append(f"{where}: trích dẫn không khớp nguyên văn bài gốc.")
        if kind == "schematic":
            marks = DIAGRAM_MARKS.get(s["diagram"])
            if marks is None:
                errors.append(f"{where}: `diagram` phải là accumulation hoặc distribution.")
            elif s["highlight"] not in marks:
                errors.append(f"{where}: `highlight` phải là một trong {', '.join(marks)}.")
        elif s["diagram"] or s["highlight"]:
            errors.append(f"{where}: chỉ kiểu schematic dùng `diagram` và `highlight`.")
        for text in _texts(s):
            for num in _NUM_RE.findall(text):
                # Số một chữ số dùng để đếm ("3 điều cần nhớ") được bỏ qua
                if len(num) > 1 and num not in source_nums:
                    errors.append(f"{where}: con số {num} không có trong bài.")
            advice = _ADVICE_RE.search(text)
            if advice and _norm(advice.group(0)) not in source:
                errors.append(f"{where}: có câu khuyến nghị mua bán (\"{advice.group(0)}\").")
    return errors


@dataclass
class BuildResult:
    slides: list[dict[str, Any]]
    source: str             # "llm" | "template"
    model: str | None
    errors: list[str]


def generate_slides(lesson: Lesson, chapter_title: str, client: LLMClient | None) -> BuildResult:
    """Gọi LLM, kiểm tra; sai thì gửi lỗi cho LLM thử lại 1 lần; vẫn sai thì trả slide theo mẫu."""
    fallback = template_slides(lesson, chapter_title)
    if client is None:
        return BuildResult(fallback, "template", None, ["Không có LLM."])
    user = build_prompt(lesson, chapter_title)
    errors: list[str] = []
    for attempt in range(2):
        prompt = user if not errors else (
            f"{user}\n\n--- LỖI Ở LẦN TRƯỚC, HÃY SỬA ---\n" + "\n".join(f"- {e}" for e in errors))
        try:
            data = json.loads(client.complete_json(SYSTEM_PROMPT, prompt, OUTPUT_SCHEMA))
            slides = data.get("slides") if isinstance(data, dict) else None
        except (LLMError, json.JSONDecodeError) as exc:
            errors = [f"Lần {attempt + 1}: {exc}"]
            continue
        errors = validate_slides(lesson, slides)
        if not errors:
            return BuildResult(slides, "llm", client.model, [])
    return BuildResult(fallback, "template", None, errors)


# ------------------------------------------------------------------ quiz (#45)

QUIZ_VERSION = 1        # tăng khi đổi schema quiz: file cũ bị bỏ qua, bài không có tab Quiz
MIN_QUESTIONS, MAX_QUESTIONS = 3, 5
MIN_OPTIONS, MAX_OPTIONS = 3, 4
MAX_QUESTION_CHARS, MAX_OPTION_CHARS, MAX_EXPLAIN_CHARS, MAX_EVIDENCE_CHARS = 240, 160, 400, 300
QUESTION_KEYS = ("question", "options", "answer", "explain", "evidence")


def quiz_path(slides_dir: str | Path, lesson_id: str) -> Path:
    return Path(slides_dir) / "quiz" / f"{lesson_id}.json"


def _lesson_source(lesson: Lesson) -> tuple[str, set[str]]:
    """Nội dung bài đã chuẩn hóa (để so câu trích) và các con số trong bài."""
    source = _norm(f"{lesson.number} {lesson.title}\n{lesson.markdown}")
    return source, set(_NUM_RE.findall(source)) | {str(lesson.chapter)}


def _check_question(q: dict[str, Any], where: str, source: str, source_nums: set[str]) -> list[str]:
    """Lỗi của một câu đã đúng bộ trường: kiểu dữ liệu, độ dài, đáp án, câu trích, con số, khuyến nghị mua bán."""
    options = q["options"]
    if any(not isinstance(q[k], str) for k in ("question", "explain", "evidence")) \
            or not isinstance(options, list) or any(not isinstance(x, str) for x in options) \
            or not isinstance(q["answer"], int) or isinstance(q["answer"], bool):
        return [f"{where}: sai kiểu dữ liệu."]
    errors: list[str] = []
    if not q["question"].strip() or len(q["question"]) > MAX_QUESTION_CHARS:
        errors.append(f"{where}: câu hỏi phải có chữ và không quá {MAX_QUESTION_CHARS} ký tự.")
    if not MIN_OPTIONS <= len(options) <= MAX_OPTIONS:
        errors.append(f"{where}: cần từ {MIN_OPTIONS} đến {MAX_OPTIONS} lựa chọn.")
    if any(not x.strip() or len(x) > MAX_OPTION_CHARS for x in options):
        errors.append(f"{where}: mỗi lựa chọn phải có chữ và không quá {MAX_OPTION_CHARS} ký tự.")
    if len({_norm(x) for x in options}) != len(options):
        errors.append(f"{where}: có hai lựa chọn giống nhau.")
    if not 0 <= q["answer"] < len(options):
        errors.append(f"{where}: `answer` phải là chỉ số của một lựa chọn.")
    if not q["explain"].strip() or len(q["explain"]) > MAX_EXPLAIN_CHARS:
        errors.append(f"{where}: giải thích phải có chữ và không quá {MAX_EXPLAIN_CHARS} ký tự.")
    evidence = _norm(q["evidence"])
    if not evidence or len(q["evidence"]) > MAX_EVIDENCE_CHARS or evidence not in source:
        errors.append(f"{where}: `evidence` phải trích nguyên văn từ bài, không quá {MAX_EVIDENCE_CHARS} ký tự.")
    for text in (q["question"], q["explain"], q["evidence"], *options):
        for num in _NUM_RE.findall(text):
            if len(num) > 1 and num not in source_nums:
                errors.append(f"{where}: con số {num} không có trong bài.")
        advice = _ADVICE_RE.search(text)
        if advice and _norm(advice.group(0)) not in source:
            errors.append(f"{where}: có câu khuyến nghị mua bán (\"{advice.group(0)}\").")
    return errors


def _question_text(q: dict[str, Any]) -> str:
    return _norm(q["question"]) if isinstance(q["question"], str) else ""


def validate_quiz(lesson: Lesson, questions: Any) -> list[str]:
    """Danh sách lỗi (rỗng là đạt). Mỗi câu: đúng một đáp án (chỉ số trong `options`), các lựa chọn khác nhau,
    `evidence` trích nguyên văn từ bài, con số có trong bài, không khuyến nghị mua bán."""
    if not isinstance(questions, list):
        return ["`questions` phải là một mảng."]
    errors: list[str] = []
    if not MIN_QUESTIONS <= len(questions) <= MAX_QUESTIONS:
        errors.append(f"Cần từ {MIN_QUESTIONS} đến {MAX_QUESTIONS} câu, đang có {len(questions)}.")
    source, source_nums = _lesson_source(lesson)
    seen: set[str] = set()
    for i, q in enumerate(questions, 1):
        where = f"Câu {i}"
        if not isinstance(q, dict) or set(q) != set(QUESTION_KEYS):
            errors.append(f"{where}: thiếu hoặc thừa trường.")
            continue
        if _question_text(q) in seen:
            errors.append(f"{where}: trùng câu hỏi trước.")
        seen.add(_question_text(q))
        errors += _check_question(q, where, source, source_nums)
    return errors


# Kiểm tra cuối chương: câu hỏi phủ nhiều bài, mỗi câu ghi bài nguồn và trích từ đúng bài đó
CHAPTER_MIN_QUESTIONS, CHAPTER_MAX_QUESTIONS = 8, 12
CHAPTER_MIN_LESSONS = 6     # số bài khác nhau tối thiểu (hoặc mọi bài nếu chương ít bài hơn)
CHAPTER_QUESTION_KEYS = (*QUESTION_KEYS, "lesson")


def chapter_quiz_key(chapter: int) -> str:
    """Khóa của bài kiểm tra cuối chương trong tiến độ và bảng `quiz_attempts` (cạnh mã bài như "5-24")."""
    return f"chuong-{chapter}"


def chapter_quiz_path(slides_dir: str | Path, chapter: int) -> Path:
    return Path(slides_dir) / "quiz" / f"{chapter_quiz_key(chapter)}.json"


def validate_chapter_quiz(chapter: Chapter, questions: Any) -> list[str]:
    """Như `validate_quiz` cho từng câu, thêm: `lesson` là mã một bài trong chương, câu trích và con số lấy từ
    đúng bài đó, câu hỏi phủ ít nhất `CHAPTER_MIN_LESSONS` bài."""
    if not isinstance(questions, list):
        return ["`questions` phải là một mảng."]
    errors: list[str] = []
    if not CHAPTER_MIN_QUESTIONS <= len(questions) <= CHAPTER_MAX_QUESTIONS:
        errors.append(f"Cần từ {CHAPTER_MIN_QUESTIONS} đến {CHAPTER_MAX_QUESTIONS} câu, đang có {len(questions)}.")
    lessons = {x.id: x for x in chapter.lessons}
    seen: set[str] = set()
    covered: set[str] = set()
    for i, q in enumerate(questions, 1):
        where = f"Câu {i}"
        if not isinstance(q, dict) or set(q) != set(CHAPTER_QUESTION_KEYS):
            errors.append(f"{where}: thiếu hoặc thừa trường.")
            continue
        lesson = lessons.get(q["lesson"]) if isinstance(q["lesson"], str) else None
        if lesson is None:
            errors.append(f"{where}: `lesson` phải là mã một bài trong chương {chapter.number}.")
            continue
        covered.add(lesson.id)
        if _question_text(q) in seen:
            errors.append(f"{where}: trùng câu hỏi trước.")
        seen.add(_question_text(q))
        source, source_nums = _lesson_source(lesson)
        errors += _check_question(q, where, source, source_nums)
    need = min(CHAPTER_MIN_LESSONS, len(lessons))
    if len(covered) < need:
        errors.append(f"Câu hỏi cần phủ ít nhất {need} bài khác nhau, đang có {len(covered)}.")
    return errors


def load_chapter_quiz(slides_dir: str | Path, chapter: Chapter) -> list[dict[str, Any]] | None:
    """Câu hỏi kiểm tra cuối chương nếu file có, đúng phiên bản và đạt `validate_chapter_quiz`; không thì None."""
    path = chapter_quiz_path(slides_dir, chapter.number)
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(doc, dict) or doc.get("version") != QUIZ_VERSION or validate_chapter_quiz(chapter, doc.get("questions")):
        return None
    return doc["questions"]


def load_quiz(slides_dir: str | Path, lesson: Lesson) -> list[dict[str, Any]] | None:
    """Câu hỏi của bài nếu file có, đúng phiên bản và đạt `validate_quiz`; không thì None."""
    path = quiz_path(slides_dir, lesson.id)
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(doc, dict) or doc.get("version") != QUIZ_VERSION or validate_quiz(lesson, doc.get("questions")):
        return None
    return doc["questions"]


def quiz_public(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Câu hỏi gửi cho trình duyệt trước khi nộp: không có đáp án, giải thích, trích dẫn."""
    return [{"question": q["question"], "options": q["options"]} for q in questions]


def grade_quiz(questions: list[dict[str, Any]], answers: list[int]) -> dict[str, Any]:
    """Chấm: `answers[i]` là chỉ số lựa chọn của câu i. Gọi sau khi đã kiểm tra số câu và chỉ số."""
    results = [{"chosen": a, "answer": q["answer"], "correct": a == q["answer"],
                "explain": q["explain"], "evidence": q["evidence"]} for q, a in zip(questions, answers)]
    return {"score": sum(r["correct"] for r in results), "total": len(questions), "results": results}


# ------------------------------------------------------------------ kho đọc cho API

def slides_path(slides_dir: str | Path, lesson_id: str) -> Path:
    return Path(slides_dir) / f"{lesson_id}.json"


def save_slides(slides_dir: str | Path, lesson: Lesson, result: BuildResult) -> Path:
    path = slides_path(slides_dir, lesson.id)
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = {"version": SLIDES_VERSION, "prompt_version": PROMPT_VERSION, "lesson": lesson.id,
           "model": result.model, "slides": result.slides}
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return path


class CourseStore:
    """Đọc tài liệu và slide cho API; nạp lại khi file `.md` thay đổi."""

    def __init__(self, course_dir: str | Path, slides_dir: str | Path, course_id: str = "wyckoff",
                 remote_video: bool = False) -> None:
        """`remote_video`: app đã cấu hình R2, mp4 của bài có trong `video/r2.json` không cần nằm trên đĩa."""
        self.course_dir, self.slides_dir = Path(course_dir), Path(slides_dir)
        self.id = course_id
        self.remote_video = remote_video
        self.meta = {"id": course_id, **COURSES[course_id]}
        self._signature: tuple[Any, ...] | None = None
        self._chapters: list[Chapter] = []
        self._summary: tuple[Any, dict[str, Any]] | None = None

    def chapters(self) -> list[Chapter]:
        files = sorted(self.course_dir.glob("chapter-*.md")) if self.course_dir.is_dir() else []
        signature = tuple((p.name, p.stat().st_mtime_ns, p.stat().st_size) for p in files)
        if signature != self._signature:
            self._chapters = load_chapters(self.course_dir)
            self._signature = signature
        return self._chapters

    def _slides(self, lesson: Lesson, chapter: Chapter) -> tuple[list[dict[str, Any]], str]:
        """Slide đã sinh nếu file hợp lệ và đúng phiên bản; không thì slide theo mẫu."""
        path = slides_path(self.slides_dir, lesson.id)
        if path.is_file():
            try:
                doc = json.loads(path.read_text(encoding="utf-8"))
                if doc.get("version") == SLIDES_VERSION and not validate_slides(lesson, doc.get("slides")):
                    return doc["slides"], "llm"
            except (OSError, json.JSONDecodeError):
                pass
        return template_slides(lesson, chapter.title), "template"

    def outline(self) -> dict[str, Any]:
        chapters = []
        for ch in self.chapters():
            parts = []
            for p in ch.parts:
                lessons = []
                for x in p.lessons:
                    slides, source = self._slides(x, ch)
                    quiz = load_quiz(self.slides_dir, x)
                    video = load_video(self.slides_dir, x.id, slides, scenes_only=source != "llm", remote=self.remote_video)
                    lessons.append({"id": x.id, "number": x.number, "title": x.title,
                                    "slides": len(slides), "source": source, "quiz": len(quiz) if quiz else 0,
                                    "minutes": reading_minutes(x.markdown), "video": video is not None})
                parts.append({"number": p.number, "title": p.title, "lessons": lessons})
            cq = load_chapter_quiz(self.slides_dir, ch)
            chapters.append({"number": ch.number, "title": ch.title, "summary": ch.summary, "parts": parts,
                             "quiz": len(cq) if cq else 0})
        return {**self.meta, "chapters": chapters, "total_lessons": sum(len(c.lessons) for c in self.chapters())}

    def _files_signature(self) -> tuple[Any, ...]:
        """Tên, giờ sửa, kích thước của slide, quiz, video: đổi file nào thì `summary` tính lại."""
        out: list[tuple[str, int, int]] = []
        for folder in (self.slides_dir, self.slides_dir / "quiz", self.slides_dir / "video"):
            if folder.is_dir():
                with os.scandir(folder) as it:
                    for e in it:
                        if e.is_file():
                            st = e.stat()
                            out.append((f"{folder.name}/{e.name}", st.st_mtime_ns, st.st_size))
        return tuple(sorted(out))

    def _video_brief(self, lesson: Lesson, chapter: Chapter) -> dict[str, float] | None:
        """Thời lượng và giây của khung hình minh họa: ngay trước khi hết cảnh giữa bài, lúc hình trong cảnh đã đủ."""
        slides, source = self._slides(lesson, chapter)
        video = load_video(self.slides_dir, lesson.id, slides, scenes_only=source != "llm", remote=self.remote_video)
        if not video:
            return None
        starts, duration = video["slides"], float(video["duration"])
        k = len(starts) // 2 + 1
        end = float(starts[k]) if k < len(starts) else duration
        return {"duration": duration, "still": round(max(0.0, end - 0.5), 2)}

    def summary(self) -> dict[str, Any]:
        """Một khóa ở trang danh sách: thông tin chung, số chương, số bài, tổng phút đọc ước tính, từng chương và từng
        bài (mã để tính tiến độ, số câu quiz, video). Giữ trong RAM tới khi tài liệu hoặc file khóa học đổi."""
        chapters = self.chapters()
        key = (self._signature, self._files_signature())
        if self._summary is not None and self._summary[0] == key:
            return copy.deepcopy(self._summary[1])
        lessons, listing = [], []
        for c in chapters:
            for x in c.lessons:
                lessons.append({"id": x.id, "number": x.number, "title": x.title, "chapter": c.number,
                                "chapter_title": c.title, "minutes": reading_minutes(x.markdown),
                                "quiz": len(load_quiz(self.slides_dir, x) or []), "video": self._video_brief(x, c)})
            listing.append({"number": c.number, "title": c.title, "lessons": len(c.lessons),
                            "quiz": len(load_chapter_quiz(self.slides_dir, c) or [])})
        out = {**self.meta, "chapters": len(chapters), "total_lessons": len(lessons),
               "minutes": sum(x["minutes"] for x in lessons), "chapter_list": listing, "lessons": lessons}
        self._summary = (key, out)
        return copy.deepcopy(out)

    def lesson_ids(self) -> set[str]:
        return {x.id for c in self.chapters() for x in c.lessons}

    def links(self) -> dict[str, dict[str, dict[str, str]]]:
        """Nhãn trên dashboard -> bài học `{id, title}`, theo nhóm của `LINK_GROUPS`. Bài chưa có trong tài liệu
        (máy chưa có `docs/wyckoff/`, đổi số bài) thì bỏ, để giao diện hiện nhãn như chữ thường."""
        titles = {x.id: x.title for c in self.chapters() for x in c.lessons}
        mapping = COURSE_LINKS.get(self.id, {})
        return {g: {label: {"id": lid, "title": titles[lid]} for label, lid in mapping.get(g, {}).items() if lid in titles}
                for g in LINK_GROUPS}

    def _find(self, lesson_id: str) -> Lesson:
        if _LESSON_ID_RE.match(lesson_id):
            for ch in self.chapters():
                for x in ch.lessons:
                    if x.id == lesson_id:
                        return x
        raise CourseNotFound(lesson_id)

    def quiz(self, lesson_id: str) -> tuple[Lesson, list[dict[str, Any]]]:
        """Bài và câu hỏi quiz (có đáp án, chỉ dùng phía server). Không có bài hoặc chưa có quiz: CourseNotFound."""
        lesson = self._find(lesson_id)
        questions = load_quiz(self.slides_dir, lesson)
        if not questions:
            raise CourseNotFound(lesson_id)
        return lesson, questions

    def chapter_quiz(self, number: int) -> tuple[Chapter, list[dict[str, Any]]]:
        """Chương và câu hỏi kiểm tra cuối chương (có đáp án, chỉ dùng phía server). Không có: CourseNotFound."""
        chapter = next((c for c in self.chapters() if c.number == number), None)
        questions = load_chapter_quiz(self.slides_dir, chapter) if chapter else None
        if not chapter or not questions:
            raise CourseNotFound(chapter_quiz_key(number))
        return chapter, questions

    def lesson(self, lesson_id: str) -> dict[str, Any]:
        if not _LESSON_ID_RE.match(lesson_id):
            raise CourseNotFound(lesson_id)
        flat = [(ch, x) for ch in self.chapters() for x in ch.lessons]
        idx = next((i for i, (_, x) in enumerate(flat) if x.id == lesson_id), None)
        if idx is None:
            raise CourseNotFound(lesson_id)
        ch, x = flat[idx]
        part = next(p for p in ch.parts if x in p.lessons)
        slides, source = self._slides(x, ch)
        quiz = load_quiz(self.slides_dir, x)
        chapter_quiz = load_chapter_quiz(self.slides_dir, ch)

        def link(i: int) -> dict[str, str] | None:
            if not 0 <= i < len(flat):
                return None
            y = flat[i][1]
            return {"id": y.id, "number": y.number, "title": y.title}

        return {"id": x.id, "number": x.number, "title": x.title,
                "course": {"id": self.id, "title": self.meta["title"]},
                "chapter": {"number": ch.number, "title": ch.title, "quiz": len(chapter_quiz) if chapter_quiz else 0,
                            "last": x is ch.lessons[-1]},
                "part": {"number": part.number, "title": part.title},
                "siblings": [{"id": y.id, "number": y.number, "title": y.title} for y in part.lessons],
                "slides": slides, "source": source, "summary": lesson_summary(x), "markdown": x.markdown, "quiz": len(quiz) if quiz else 0,
                "video": load_video(self.slides_dir, x.id, slides, scenes_only=source != "llm", remote=self.remote_video),
                "prev": link(idx - 1), "next": link(idx + 1)}

    def video_file(self, lesson_id: str, kind: Literal["mp4", "vtt"]) -> Path:
        """File video hoặc phụ đề của bài nếu còn khớp slide hiện tại; không thì CourseNotFound."""
        info = self.lesson(lesson_id)
        if not info["video"]:
            raise CourseNotFound(lesson_id)
        p = video_paths(self.slides_dir, lesson_id)
        return p.mp4 if kind == "mp4" else p.vtt

    def video_key(self, lesson_id: str) -> str | None:
        """Key trên R2 của mp4 (chỉ khi app bật R2 và bài đã tải lên); None thì trả file trên đĩa như cũ."""
        return remote_mp4_key(self.slides_dir, lesson_id) if self.remote_video else None
