"""Đưa video Remotion của khóa Nhập môn chứng khoán vào tab Video của bài học (docs/course.md#video-khóa-nhập-môn).

    python scripts/nhap_mon_video.py 1-1 --dry-run   # in thời lượng, các cảnh và phụ đề, không ghi
    python scripts/nhap_mon_video.py 1-1             # chép mp4, ghi .vtt và manifest .json

Đầu vào: `remotion/public/nhap-mon/<mã bài>/scenes.json`, `<cảnh>.mp3`, `<cảnh>.json` và video đã render
`remotion/out/nhap-mon-<mã bài>.mp4` (`npx remotion render NhapMon-<mã bài> out/nhap-mon-<mã bài>.mp4` trong remotion/).
Khóa Phân tích cơ bản doanh nghiệp: thêm `--course co-ban` (`public/co-ban/`, composition `CoBan-<mã bài>`, `out/co-ban-<mã bài>.mp4`).
Khóa Phương pháp Wyckoff: `--course wyckoff` (`public/wyckoff/`, composition `Wyckoff-<mã bài>`), ghi thẳng vào
`<WYCKOFF_COURSE_SLIDES_DIR>/video/` (khóa này không có thư mục con) và thay video dựng từ slide của bài đó.
Đầu ra: `<WYCKOFF_COURSE_SLIDES_DIR>/nhap-mon/video/<mã bài>.{mp4,vtt,json}`, không commit; lên server bằng
`scripts/sync_course.py` (bỏ `--no-video`).
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.course_video import (make_scene_manifest, probe_duration, scene_cues, scene_timeline,  # noqa: E402
                                  to_vtt, video_paths)
from wyckoff.web.store import Settings  # noqa: E402

REMOTION = ROOT / "remotion"
VOICE = "Gemini Zephyr"


def export(course: str, lesson_id: str, slides_dir: Path, ffmpeg: str, dry_run: bool, voice: str = VOICE) -> int:
    src = REMOTION / "public" / course / lesson_id
    mp4 = REMOTION / "out" / f"{course}-{lesson_id}.mp4"
    spec = json.loads((src / "scenes.json").read_text(encoding="utf-8"))
    scenes = spec["scenes"]
    seconds = [probe_duration(ffmpeg, src / f"{s['id']}.mp3") for s in scenes]
    spans = scene_timeline(seconds, [float(s.get("padAfter", 0)) for s in scenes])
    words = [[w for w in json.loads((src / f"{s['id']}.json").read_text(encoding="utf-8")) if w["text"].strip()]
             for s in scenes]
    cues = scene_cues(words, spans)
    manifest = make_scene_manifest(lesson_id, [s["title"] for s in scenes], spans, voice)

    print(f"Bài {lesson_id}: {spec['title']}, {manifest['duration']:.1f} giây, {len(scenes)} cảnh, {len(cues)} dòng phụ đề")
    for s, (a, b) in zip(scenes, spans):
        print(f"  {a:7.2f} - {b:7.2f}  {s['title']}")
    if not mp4.is_file():
        print(f"Chưa có {mp4}: render trong remotion/ trước", file=sys.stderr)
        return 1
    real = probe_duration(ffmpeg, mp4)
    if abs(real - manifest["duration"]) > 0.5:
        print(f"Video dài {real:.2f} giây, lệch dòng thời gian {manifest['duration']:.2f}: render lại", file=sys.stderr)
        return 1
    if dry_run:
        print("--dry-run: không ghi")
        return 0
    p = video_paths(slides_dir, lesson_id)
    p.mp4.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(mp4, p.mp4)
    p.vtt.write_text(to_vtt(cues), encoding="utf-8")
    p.manifest.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Đã ghi {p.mp4}, {p.vtt.name}, {p.manifest.name}")
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Đưa video Remotion của khóa Nhập môn vào tab Video")
    ap.add_argument("--course", default="nhap-mon", choices=["nhap-mon", "co-ban", "wyckoff"],
                    help="khóa học (thư mục remotion/public/<khóa>, slides_dir/<khóa>/video; wyckoff: slides_dir/video)")
    ap.add_argument("lessons", nargs="+", help="mã bài, ví dụ 1-1")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--voice", default=VOICE, help=f"tên giọng ghi vào manifest, mặc định \"{VOICE}\"")
    args = ap.parse_args()
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    slides_dir = Path(Settings(no_llm=True).course_slides_dir)
    if args.course != "wyckoff":
        slides_dir = slides_dir / args.course
    return max(export(args.course, x, slides_dir, ffmpeg, args.dry_run, args.voice) for x in args.lessons)


if __name__ == "__main__":
    raise SystemExit(main())
