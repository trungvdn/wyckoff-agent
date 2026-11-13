"""Kiểm tra và lưu slide do Claude soạn trong phiên (skill soan-slide). Không gọi API.

Bản nháp là JSON `{"lesson": "2-5", "slides": [...]}`. Mỗi slide chỉ cần các trường đang dùng; trường thiếu được
điền rỗng ("" hoặc []). Đạt `validate_slides` mới ghi `data/course/<mã bài>.json` (cùng định dạng với
`build_course.py`); sai thì in lỗi, không ghi gì.

    python .claude/skills/soan-slide/scripts/save.py <nháp.json> --model claude-opus-5-5           # kiểm tra rồi ghi
    python .claude/skills/soan-slide/scripts/save.py <nháp.json> --model claude-opus-5-5 --dry-run # chỉ kiểm tra
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from wyckoff.course import (OUTPUT_SCHEMA, PROMPT_VERSION, SLIDES_VERSION, CourseStore,  # noqa: E402
                            slides_path, validate_slides)
from wyckoff.web.store import Settings  # noqa: E402

LIST_KEYS = ("items", "left", "right")


def fill(slide: dict) -> dict:
    """Điền trường thiếu bằng giá trị rỗng, giữ thứ tự trường như OUTPUT_SCHEMA. Trường lạ được giữ để validate báo lỗi."""
    keys = OUTPUT_SCHEMA["properties"]["slides"]["items"]["required"]
    out = {k: slide.get(k, [] if k in LIST_KEYS else "") for k in keys}
    out.update({k: v for k, v in slide.items() if k not in out})
    return out


def main() -> int:
    p = argparse.ArgumentParser(description="Kiểm tra và lưu slide soạn trong phiên Claude Code")
    p.add_argument("draft", help="file JSON {lesson, slides}")
    p.add_argument("--model", required=True, help="model đang soạn, ví dụ claude-opus-5-5")
    p.add_argument("--dry-run", action="store_true", help="chỉ kiểm tra, không ghi")
    p.add_argument("--force", action="store_true", help="ghi đè file slide do AI soạn đã có")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    draft = json.loads(Path(args.draft).read_text(encoding="utf-8"))
    lesson_id, slides = draft.get("lesson"), draft.get("slides")
    if not isinstance(slides, list):
        raise SystemExit("Bản nháp cần trường `slides` là một mảng.")
    slides = [fill(s) if isinstance(s, dict) else s for s in slides]

    s = Settings(no_llm=True)
    store = CourseStore(s.course_dir, s.course_slides_dir)
    lesson = next((x for ch in store.chapters() for x in ch.lessons if x.id == lesson_id), None)
    if lesson is None:
        raise SystemExit(f"Không có bài `{lesson_id}`.")

    errors = validate_slides(lesson, slides)
    if errors:
        print(f"{lesson_id}: SAI, chưa ghi")
        for e in errors:
            print(f"    {e}")
        return 1
    chars = sum(len(x["notes"]) for x in slides)
    print(f"{lesson_id}: đạt ({len(slides)} slide, {chars} ký tự lời giảng)")
    if args.dry_run:
        return 0

    path = slides_path(s.course_slides_dir, lesson.id)
    if path.is_file() and not args.force:
        print(f"{path} đã có, thêm --force để ghi đè (video cũ của bài sẽ thành lỗi thời).", file=sys.stderr)
        return 1
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = {"version": SLIDES_VERSION, "prompt_version": PROMPT_VERSION, "lesson": lesson.id,
           "model": f"{args.model} (soạn trong phiên Claude Code)", "slides": slides}
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Đã ghi {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
