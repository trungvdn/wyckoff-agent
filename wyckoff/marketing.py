"""Gói nội dung đăng tay hằng tuần (#105, docs/marketing.md).

Dựng từ kịch bản video bài học đã có (`remotion/public/<khóa>/<bài>/`): không gọi LLM. Mọi hàm ở đây là tất định;
render và ghi file do `scripts/marketing_week.py` làm.
"""
from __future__ import annotations

import csv
import io
import json
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from wyckoff.course_video import SCENE_FPS, scene_timeline

ANSWER_PREFIX = "Đáp án"
_OPTION_RE = re.compile(r"\s+(?=[ABC], )")
# Chữ viết hoa trùng mã niêm yết nhưng trong bài học là thuật ngữ.
_NOT_TICKERS = {"CEO", "CFO", "ETF", "IPO", "EPS", "ROE", "ROA", "ATO", "ATC", "NAV", "GDP", "VND", "USD"}
_TICKER_RE = re.compile(r"\b[A-Z][A-Z0-9]{2}\b")

METRIC_COLUMNS = ["bai", "kenh", "ngay_dang", "link", "view_24h", "view_7d", "like", "binh_luan", "chia_se",
                  "follower_moi", "ghi_chu"]
CHANNELS = ("Facebook", "TikTok", "YouTube")


@dataclass
class Lesson:
    key: str                      # "nhap-mon/1-2"
    title: str
    hook: str
    question: str
    answer: str
    script: str                   # toàn bộ lời đọc, để kiểm tra tuân thủ
    cut_seconds: float            # độ dài bản đăng mạng xã hội: tới trước cảnh đáp án
    blocked: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def last_frame(self) -> int:
        """Frame cuối được render (đánh số từ 0)."""
        return round(self.cut_seconds * SCENE_FPS) - 1


def _hook(text: str) -> str:
    """Câu mở đầu: câu đầu tiên của cảnh 1, kèm câu thứ hai nếu cả hai còn ngắn."""
    parts = re.split(r"(?<=[.?!])\s+", text.strip())
    two = " ".join(parts[:2])
    return two if len(two) <= 160 else parts[0]


def build_lesson(key: str, title: str, texts: list[str], seconds: list[float], pads: list[float]) -> Lesson:
    """`texts`, `seconds`, `pads` theo từng cảnh. Bài phải có cảnh đáp án (mở đầu bằng "Đáp án") sau cảnh câu hỏi."""
    answer_at = next((i for i, t in enumerate(texts) if i > 0 and t.strip().startswith(ANSWER_PREFIX)), None)
    if answer_at is None:
        raise ValueError(f"Bài {key} không có cảnh đáp án để cắt")
    spans = scene_timeline(seconds, pads)
    answer = re.split(r"\s+Giờ ", texts[answer_at].strip())[0]    # bỏ phần giao việc trên app
    return Lesson(key=key, title=title, hook=_hook(texts[0]), question=texts[answer_at - 1].strip(),
                  answer=answer, script=" ".join(t.strip() for t in texts), cut_seconds=spans[answer_at][0])


def check(lesson: Lesson, config: dict[str, Any], tickers: set[str]) -> Lesson:
    """Điền `blocked` (không được đăng) và `warnings` (người duyệt xem lại)."""
    low = lesson.script.casefold()
    lesson.blocked = [p for p in config["chan"] if p.casefold() in low]
    lesson.warnings = [f'nhắc "{p}"' for p in config["canh_bao"] if p.casefold() in low]
    found = sorted((set(_TICKER_RE.findall(lesson.script)) & tickers) - _NOT_TICKERS)
    if found:
        lesson.warnings.append("nêu mã " + ", ".join(found) + ": xem ví dụ không gợi ý mua bán, giá không bị hiểu là giá thật")
    return lesson


def question_lines(question: str) -> str:
    """Tách ba lựa chọn A, B, C ra từng dòng."""
    text = question.removeprefix("Câu hỏi nhanh:").strip()
    return "\n".join(_OPTION_RE.split(text[:1].upper() + text[1:]))


def caption(lesson: Lesson, config: dict[str, Any]) -> str:
    return (f"{lesson.hook}\n\n{question_lines(lesson.question)}\n\nBạn chọn A, B hay C? Bình luận bên dưới.\n\n"
            f"{config['ghi_chu_cuoi']}\n{' '.join(config['hashtag'])}")


def pick(keys: list[str], used: list[str], count: int) -> list[str]:
    """`count` bài kế tiếp chưa dùng, theo thứ tự của `keys`."""
    done = set(used)
    return [k for k in keys if k not in done][:count]


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def next_week(today: date) -> date:
    """Thứ Hai của tuần cần chuẩn bị: hôm nay nếu là thứ Hai, không thì thứ Hai tới."""
    return today if today.weekday() == 0 else monday(today) + timedelta(days=7)


def slot_time(week: date, slot: dict[str, Any]) -> str:
    day = week + timedelta(days=int(slot["thu"]))
    return f"{slot['gio']} {day:%d/%m/%Y}"


def post_sheet(week: date, lessons: list[Lesson], videos: dict[str, str], config: dict[str, Any]) -> str:
    """Nội dung `bai-dang.md` của một tuần."""
    out = [f"# Bài đăng tuần {week:%d/%m/%Y}", "",
           "Xem từng video và caption trước khi hẹn giờ. Trả lời đáp án trong bình luận sau 24 giờ.",
           "Bật nhãn nội dung do AI tạo trên TikTok và YouTube.", ""]
    for lesson, slot in zip(lessons, config["lich"]["video"]):
        out += [f"## {slot_time(week, slot)}: {lesson.title}", "", f"- Video: `{videos[lesson.key]}`",
                f"- Tiêu đề YouTube: {lesson.title}"]
        out += [f"- **Cần xem:** {w}" for w in lesson.warnings]
        out += ["", "```text", caption(lesson, config), "```", "", f"Đáp án để trả lời: {lesson.answer}", ""]
    posts = lessons[: config["bai_chu_moi_tuan"]]
    for lesson, slot in zip(posts, config["lich"]["bai_chu"]):
        out += [f"## {slot_time(week, slot)}: bài câu hỏi Facebook", "", "```text",
                f"Ôn nhanh: {lesson.title}\n\n{question_lines(lesson.question)}\n\nBạn chọn A, B hay C?\n\n"
                f"{config['ghi_chu_cuoi']}", "```", ""]
    return "\n".join(out)


def metrics_csv(week: date, lessons: list[Lesson], config: dict[str, Any]) -> str:
    """Bảng trống để ghi số liệu, mở được bằng Excel tiếng Việt (dấu `;`)."""
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";", lineterminator="\r\n")
    writer.writerow(METRIC_COLUMNS)
    for lesson, slot in zip(lessons, config["lich"]["video"]):
        day = week + timedelta(days=int(slot["thu"]))
        for channel in CHANNELS:
            writer.writerow([lesson.key, channel, f"{day:%d/%m/%Y}"] + [""] * (len(METRIC_COLUMNS) - 3))
    return buf.getvalue()


def load_history(path: Path) -> dict[str, list[str]]:
    """`{ngày thứ Hai ISO: [mã bài]}`."""
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
