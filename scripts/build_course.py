"""Sinh slide cho khóa học Wyckoff (#37) từ tài liệu Markdown, lưu vào data/course/<mã bài>.json.

Mỗi bài gọi LLM một lần (sai kiểm tra thì thử lại 1 lần), nên lệnh này tốn tiền API: xem trước bằng --dry-run.
Bài chưa sinh vẫn xem được trên trang khóa học bằng slide theo mẫu.

    python scripts/build_course.py --dry-run --chapter 2 --part I   # chỉ liệt kê, không gọi API
    python scripts/build_course.py --chapter 2 --part I             # sinh một Part
    python scripts/build_course.py 5-24 5-25                        # sinh vài bài theo mã
    python scripts/build_course.py --all                            # mọi bài chưa có slide
    python scripts/build_course.py --check                          # kiểm tra các file slide và quiz đang có, không gọi API

Quiz (#45, `data/course/quiz/<mã bài>.json`) và kiểm tra cuối chương (`data/course/quiz/chuong-N.json`) không sinh bằng
lệnh này; --check kiểm tra cả hai bằng `validate_quiz` và `validate_chapter_quiz`.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.agent.llm import DEFAULT_MODEL, AnthropicClient, LLMError  # noqa: E402
from wyckoff.alerts import read_env_file  # noqa: E402
from wyckoff.course import (QUIZ_VERSION, SLIDES_VERSION, Chapter, Lesson, generate_slides,  # noqa: E402
                            chapter_quiz_key, chapter_quiz_path, load_chapters, quiz_path, save_slides,
                            slides_path, validate_chapter_quiz, validate_quiz, validate_slides)
from wyckoff.web.store import Settings  # noqa: E402

MAX_TOKENS = 8000


def select(chapters: list[Chapter], args: argparse.Namespace) -> list[tuple[Chapter, Lesson]]:
    every = [(ch, x) for ch in chapters for x in ch.lessons]
    if args.lessons:
        known = {x.id for _, x in every}
        missing = [i for i in args.lessons if i not in known]
        if missing:
            raise SystemExit(f"Không có bài: {', '.join(missing)}")
        return [(ch, x) for ch, x in every if x.id in args.lessons]
    if args.chapter is not None:
        return [(ch, x) for ch, x in every
                if ch.number == args.chapter and (not args.part or x.part == args.part.upper())]
    if args.all or args.check:
        return every
    raise SystemExit("Chọn bài: mã bài, --chapter N [--part I], hoặc --all.")


CHECKS = (  # (tên, đường dẫn file, khóa trong file, phiên bản, hàm kiểm tra, đơn vị)
    ("slide", slides_path, "slides", SLIDES_VERSION, validate_slides, "slide"),
    ("quiz", quiz_path, "questions", QUIZ_VERSION, validate_quiz, "câu"),
)


def _check_file(label: str, path: Path, key: str, version: int, validate, unit: str) -> bool:
    """In kết quả kiểm tra một file; trả True nếu đạt. `validate(items)` trả danh sách lỗi."""
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        errors = [f"JSON hỏng: {exc}"]
    else:
        errors = validate(doc.get(key))
        if doc.get("version") != version:
            errors.append(f"Phiên bản {doc.get('version')}, cần {version}.")
    if errors:
        print(f"{label}: SAI")
        for e in errors:
            print(f"    {e}")
        return False
    print(f"{label}: đạt ({len(doc[key])} {unit})")
    return True


def check(picked: list[tuple[Chapter, Lesson]], slides_dir: str) -> int:
    bad = found = 0
    for name, path_of, key, version, validate, unit in CHECKS:
        for _, lesson in picked:
            path = path_of(slides_dir, lesson.id)
            if path.is_file():
                found += 1
                bad += not _check_file(f"{lesson.id} ({name})", path, key, version,
                                       lambda items, x=lesson, v=validate: v(x, items), unit)
    chapters = {ch.number: ch for ch, _ in picked}
    for ch in chapters.values():  # kiểm tra cuối chương: chuong-N.json
        path = chapter_quiz_path(slides_dir, ch.number)
        if path.is_file():
            found += 1
            bad += not _check_file(f"{chapter_quiz_key(ch.number)} (kiểm tra cuối chương)", path, "questions",
                                   QUIZ_VERSION, lambda items, c=ch: validate_chapter_quiz(c, items), "câu")
    print(f"{found} file, {bad} file sai.")
    return 1 if bad else 0


def main() -> int:
    p = argparse.ArgumentParser(description="Sinh slide khóa học Wyckoff bằng LLM")
    p.add_argument("lessons", nargs="*", help="mã bài, ví dụ 5-24")
    p.add_argument("--chapter", type=int, help="số chương")
    p.add_argument("--part", help="Part trong chương (số La Mã), dùng kèm --chapter")
    p.add_argument("--all", action="store_true", help="mọi bài")
    p.add_argument("--force", action="store_true", help="sinh lại cả bài đã có slide")
    p.add_argument("--dry-run", action="store_true", help="chỉ liệt kê bài sẽ sinh, không gọi API")
    p.add_argument("--check", action="store_true", help="kiểm tra các file slide và quiz đang có, không gọi API")
    p.add_argument("--model", default=os.environ.get("WYCKOFF_MODEL", DEFAULT_MODEL))
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    settings = Settings(no_llm=True)
    chapters = load_chapters(settings.course_dir)
    if not chapters:
        raise SystemExit(f"Không thấy tài liệu chapter-NN-*.md trong {settings.course_dir}.")
    picked = select(chapters, args)
    if args.check:
        return check(picked, settings.course_slides_dir)

    todo = [(ch, x) for ch, x in picked if args.force or not slides_path(settings.course_slides_dir, x.id).is_file()]
    print(f"{len(picked)} bài đã chọn, {len(todo)} bài sẽ sinh (model {args.model}).")
    if args.dry_run:
        for _, x in todo:
            print(f"  {x.id}: {x.number} {x.title} ({len(x.markdown)} ký tự)")
        return 0
    if not todo:
        return 0

    key = os.environ.get("ANTHROPIC_API_KEY") or read_env_file(ROOT / ".env").get("ANTHROPIC_API_KEY")
    try:
        client = AnthropicClient(model=args.model, max_tokens=MAX_TOKENS, api_key=key)
    except LLMError as exc:
        raise SystemExit(str(exc)) from None

    failed = 0
    for i, (ch, lesson) in enumerate(todo, 1):
        result = generate_slides(lesson, ch.title, client)
        if result.source == "llm":
            save_slides(settings.course_slides_dir, lesson, result)
            print(f"[{i}/{len(todo)}] {lesson.id}: {len(result.slides)} slide")
        else:
            # Không ghi slide theo mẫu ra file: trang web tự dựng, và lần chạy sau sẽ thử lại bài này
            failed += 1
            print(f"[{i}/{len(todo)}] {lesson.id}: KHÔNG ĐẠT, giữ slide theo mẫu", file=sys.stderr)
            for e in result.errors:
                print(f"    {e}", file=sys.stderr)
    print(f"Xong: {len(todo) - failed} bài đạt, {failed} bài không đạt.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
