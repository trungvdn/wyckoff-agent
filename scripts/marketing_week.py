"""Chuẩn bị gói nội dung đăng tay cho một tuần (#106, docs/marketing.md).

    python scripts/marketing_week.py --dry-run       # in bài được chọn và cảnh báo, không ghi
    python scripts/marketing_week.py --render        # ghi output/marketing/<thứ Hai>/ và render video 9:16
    python scripts/marketing_week.py --week 2026-12-21

Chỉ ghi file trên máy này, không đăng gì lên mạng xã hội.
"""
from __future__ import annotations

import argparse
import csv
import json
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff import marketing  # noqa: E402
from wyckoff.course_video import probe_duration  # noqa: E402

REMOTION = ROOT / "remotion"
CONFIG = ROOT / "config" / "marketing.yaml"
HISTORY = ROOT / "data" / "marketing" / "history.json"
OUT = ROOT / "output" / "marketing"
COMPOSITIONS = {"nhap-mon": "NhapMon", "co-ban": "CoBan"}


def read_lesson(key: str, ffmpeg: str) -> marketing.Lesson:
    course, code = key.split("/")
    spec = json.loads((REMOTION / "public" / key / "scenes.json").read_text(encoding="utf-8"))
    scenes = spec["scenes"]
    texts = [(REMOTION / "scripts" / course / code / f"{s['id']}.txt").read_text(encoding="utf-8") for s in scenes]
    seconds = [probe_duration(ffmpeg, REMOTION / "public" / key / f"{s['id']}.mp3") for s in scenes]
    return marketing.build_lesson(key, spec["title"], texts, seconds, [float(s.get("padAfter", 0)) for s in scenes])


def tickers() -> set[str]:
    with (ROOT / "config" / "symbols.csv").open(encoding="utf-8-sig", newline="") as f:
        return {row["symbol"] for row in csv.DictReader(f)}


def render(lesson: marketing.Lesson, out: Path) -> None:
    course, code = lesson.key.split("/")
    npx = shutil.which("npx")
    if not npx:
        raise SystemExit("Không thấy npx: cài Node.js rồi chạy lại")
    subprocess.run([npx, "remotion", "render", f"{COMPOSITIONS[course]}-{code}-doc", str(out),
                    f"--frames=0-{lesson.last_frame}"], cwd=REMOTION, check=True)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Gói nội dung đăng tay hằng tuần")
    ap.add_argument("--week", type=date.fromisoformat, help="ngày bất kỳ trong tuần (YYYY-MM-DD)")
    ap.add_argument("--render", action="store_true", help="render video 9:16 còn thiếu")
    ap.add_argument("--dry-run", action="store_true", help="chỉ in, không ghi, không render")
    args = ap.parse_args()
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    config = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    week = marketing.monday(args.week) if args.week else marketing.next_week(date.today())
    history = marketing.load_history(HISTORY)
    known = tickers()
    count = min(config["video_moi_tuan"], len(config["lich"]["video"]))

    # Tuần đã chuẩn bị thì giữ nguyên bài; tuần mới lấy bài chưa dùng, bỏ bài bị chặn.
    keys = history.get(week.isoformat())
    if keys:
        lessons = [marketing.check(read_lesson(k, ffmpeg), config, known) for k in keys]
    else:
        used = [k for ks in history.values() for k in ks]
        lessons = []
        every = config["bai"]
        for key in marketing.pick(every, used, len(every)):
            lesson = marketing.check(read_lesson(key, ffmpeg), config, known)
            if lesson.blocked:
                print(f"Bỏ {key}: có cụm bị chặn {', '.join(lesson.blocked)}")
                continue
            lessons.append(lesson)
            if len(lessons) == count:
                break
    if not lessons:
        print("Hết bài chưa dùng: dựng thêm bài mới", file=sys.stderr)
        return 1

    for lesson in lessons:
        print(f"{lesson.key:14} {lesson.cut_seconds:5.1f} giây  {lesson.title}")
        for w in lesson.warnings:
            print(f"               cần xem: {w}")
    if args.dry_run:
        print("--dry-run: không ghi")
        return 0

    folder = OUT / week.isoformat()
    folder.mkdir(parents=True, exist_ok=True)
    videos = {x.key: x.key.replace("/", "-") + ".mp4" for x in lessons}
    sheet = folder / "bai-dang.md"
    sheet.write_text(marketing.post_sheet(week, lessons, videos, config), encoding="utf-8")
    metrics = folder / "so-lieu.csv"
    if not metrics.exists():    # không đè số liệu đã ghi
        metrics.write_text(marketing.metrics_csv(week, lessons, config), encoding="utf-8-sig", newline="")
    history[week.isoformat()] = [x.key for x in lessons]
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    HISTORY.write_text(json.dumps(history, ensure_ascii=False, indent=1), encoding="utf-8")

    if args.render:
        for lesson in lessons:
            out = folder / videos[lesson.key]
            if not out.exists():
                print(f"Render {lesson.key}...", flush=True)
                render(lesson, out)
    print(f"Đã ghi {sheet}" + ("" if args.render else " (chưa render video, thêm --render)"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
