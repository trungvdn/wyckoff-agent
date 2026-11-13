"""In bài học để Claude soạn slide (skill soan-slide). Chỉ đọc, không ghi file, không gọi mạng.

    python .claude/skills/soan-slide/scripts/lesson.py --list --chapter 2 --part II   # danh sách bài, nguồn slide, độ dài
    python .claude/skills/soan-slide/scripts/lesson.py --list --todo                  # mọi bài còn dùng slide theo mẫu
    python .claude/skills/soan-slide/scripts/lesson.py 2-5                            # toàn văn một bài kèm bối cảnh

Dùng chung cho skill soan-slide, soan-quiz và dung-video: danh sách có cột slide, video, quiz và dòng kiểm tra cuối chương.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from wyckoff.course import CourseStore  # noqa: E402
from wyckoff.web.store import Settings  # noqa: E402


def suggested_slides(chars: int) -> str:
    """Số slide gợi ý theo độ dài bài, rút từ 17 bài đã soạn (1.000-2.000 ký tự: 6-7 slide; 3.000+: 8-10)."""
    if chars < 1200:
        return "5-6"
    if chars < 2500:
        return "6-8"
    if chars < 5000:
        return "8-10"
    return "10-14"


def main() -> int:
    p = argparse.ArgumentParser(description="In bài học để soạn slide")
    p.add_argument("lessons", nargs="*", help="mã bài, ví dụ 2-5")
    p.add_argument("--list", action="store_true", help="chỉ liệt kê bài, không in nội dung")
    p.add_argument("--chapter", type=int)
    p.add_argument("--part", help="số La Mã hoặc chữ cái của Part, dùng kèm --chapter")
    p.add_argument("--todo", action="store_true", help="chỉ bài còn dùng slide theo mẫu")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    s = Settings(no_llm=True)
    store = CourseStore(s.course_dir, s.course_slides_dir)
    chapters = store.chapters()
    if not chapters:
        raise SystemExit(f"Không thấy tài liệu chapter-NN-*.md trong {s.course_dir}.")
    every = [(ch, x) for ch in chapters for x in ch.lessons]
    if args.lessons:
        known = {x.id for _, x in every}
        missing = [i for i in args.lessons if i not in known]
        if missing:
            raise SystemExit(f"Không có bài: {', '.join(missing)}")
        picked = [(ch, x) for ch, x in every if x.id in args.lessons]
    elif args.chapter is not None:
        picked = [(ch, x) for ch, x in every
                  if ch.number == args.chapter and (not args.part or x.part == args.part.upper())]
    else:
        picked = every
    info = {x.id: store.lesson(x.id) for _, x in picked}
    if args.todo:
        picked = [(ch, x) for ch, x in picked if info[x.id]["source"] != "llm"]

    if args.list or not args.lessons:
        for ch, x in picked:
            d = info[x.id]
            video = "có video" if d["video"] else "chưa video"
            quiz = f"quiz {d['quiz']} câu" if d["quiz"] else "chưa quiz"
            print(f"{x.id:6} ch.{ch.number} Part {x.part or '-':4} {d['source']:8} {len(x.markdown):6} ký tự  "
                  f"gợi ý {suggested_slides(len(x.markdown)):5} slide  {video:10} {quiz:11} {x.number} {x.title}")
        print(f"{len(picked)} bài.")
        for ch in {ch.number: ch for ch, _ in picked}.values():
            last = store.lesson(ch.lessons[-1].id)["chapter"]
            print(f"Kiểm tra cuối chương {ch.number}: " + (f"{last['quiz']} câu" if last["quiz"] else "chưa có"))
        return 0

    for ch, x in picked:
        d = info[x.id]
        siblings = ", ".join(f"{y['id']} {y['title']}" for y in d["siblings"])
        print(f"===== BÀI {x.id} =====")
        print(f"Chương {ch.number}: {ch.title}" + (f" · Part {x.part}: {d['part']['title']}" if d.get("part") else ""))
        print(f"Bài: {x.number} {x.title}")
        print(f"Slide hiện tại: {d['source']} ({len(d['slides'])} slide); video: {'có' if d['video'] else 'chưa'}; "
              f"quiz: {str(d['quiz']) + ' câu' if d['quiz'] else 'chưa'}")
        print(f"Độ dài: {len(x.markdown)} ký tự, gợi ý {suggested_slides(len(x.markdown))} slide")
        print(f"Cùng Part: {siblings}")
        print("--- NỘI DUNG BÀI ---")
        print(x.markdown)
        print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
