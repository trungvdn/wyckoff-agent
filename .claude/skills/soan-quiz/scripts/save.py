"""Kiểm tra và lưu quiz do Claude soạn trong phiên (skill soan-quiz). Không gọi API.

Bản nháp là một trong hai dạng:
    {"lesson": "5-24", "questions": [{question, options, answer, explain, evidence}, ...]}            # quiz theo bài
    {"chapter": 2, "questions": [{lesson, question, options, answer, explain, evidence}, ...]}        # kiểm tra cuối chương

Đạt `validate_quiz` hoặc `validate_chapter_quiz` mới ghi `data/course/quiz/<mã bài>.json` hoặc `quiz/chuong-N.json`
(cùng định dạng với file đang có); sai thì in lỗi, không ghi gì.

    python .claude/skills/soan-quiz/scripts/save.py <nháp.json> --model claude-opus-5-5 --dry-run   # chỉ kiểm tra
    python .claude/skills/soan-quiz/scripts/save.py <nháp.json> --model claude-opus-5-5             # kiểm tra rồi ghi
"""
from __future__ import annotations

import argparse
import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from wyckoff.course import (QUIZ_VERSION, CourseStore, chapter_quiz_path, quiz_path,  # noqa: E402
                            validate_chapter_quiz, validate_quiz)
from wyckoff.web.store import Settings  # noqa: E402


def answer_spread(questions: list[dict]) -> str | None:
    """Cảnh báo (không chặn) khi đáp án dồn vào một vị trí: người học đoán được mà không cần đọc bài."""
    pos = collections.Counter(q.get("answer") for q in questions if isinstance(q, dict))
    if len(questions) >= 4 and pos and pos.most_common(1)[0][1] > len(questions) / 2:
        return f"đáp án dồn vào vị trí {pos.most_common(1)[0][0]} ({pos.most_common(1)[0][1]}/{len(questions)} câu), nên trộn lại"
    return None


def main() -> int:
    p = argparse.ArgumentParser(description="Kiểm tra và lưu quiz soạn trong phiên Claude Code")
    p.add_argument("draft", help="file JSON {lesson, questions} hoặc {chapter, questions}")
    p.add_argument("--model", required=True, help="model đang soạn, ví dụ claude-opus-5-5")
    p.add_argument("--dry-run", action="store_true", help="chỉ kiểm tra, không ghi")
    p.add_argument("--force", action="store_true", help="ghi đè file quiz đã có")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    draft = json.loads(Path(args.draft).read_text(encoding="utf-8"))
    questions = draft.get("questions")
    s = Settings(no_llm=True)
    store = CourseStore(s.course_dir, s.course_slides_dir)
    chapters = store.chapters()

    if "chapter" in draft:
        chapter = next((ch for ch in chapters if ch.number == draft["chapter"]), None)
        if chapter is None:
            raise SystemExit(f"Không có chương `{draft['chapter']}`.")
        label = f"chuong-{chapter.number}"
        errors = validate_chapter_quiz(chapter, questions)
        path = chapter_quiz_path(s.course_slides_dir, chapter.number)
        head = {"version": QUIZ_VERSION, "chapter": chapter.number}
    else:
        lesson = next((x for ch in chapters for x in ch.lessons if x.id == draft.get("lesson")), None)
        if lesson is None:
            raise SystemExit(f"Không có bài `{draft.get('lesson')}`.")
        label = lesson.id
        errors = validate_quiz(lesson, questions)
        path = quiz_path(s.course_slides_dir, lesson.id)
        head = {"version": QUIZ_VERSION, "lesson": lesson.id}

    if errors:
        print(f"{label}: SAI, chưa ghi")
        for e in errors:
            print(f"    {e}")
        return 1
    extra = ""
    if "chapter" in draft:
        extra = f", phủ {len({q['lesson'] for q in questions})} bài"
    print(f"{label}: đạt ({len(questions)} câu{extra})")
    warn = answer_spread(questions)
    if warn:
        print(f"    lưu ý: {warn}")
    if args.dry_run:
        return 0

    if path.is_file() and not args.force:
        print(f"{path} đã có, thêm --force để ghi đè.", file=sys.stderr)
        return 1
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = {**head, "author": f"{args.model} (soạn trong phiên Claude Code)", "questions": questions}
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Đã ghi {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
