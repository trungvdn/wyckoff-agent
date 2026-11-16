"""Dựng video bài giảng từ slide và lời giảng (#37), lưu vào data/course/video/<mã bài>.mp4 kèm phụ đề .vtt.

Cần giao diện web đang chạy (trang /khung-slide dùng để chụp slide, không cần đăng nhập):
    cd web && npm run dev

Chỉ bài có slide do AI soạn (có lời giảng) mới dựng được. Giọng đọc gửi lời giảng tới dịch vụ đọc bên ngoài.

    python scripts/build_video.py 1-1 --dry-run         # thời lượng ước tính, không gọi dịch vụ đọc
    python scripts/build_video.py 1-1                   # dựng một bài
    python scripts/build_video.py --chapter 1           # cả chương
    python scripts/build_video.py --check               # video nào còn khớp slide và bảng phát âm hiện tại
    python scripts/build_video.py --say "Composite Man gom hàng." --out output/thu.mp3   # nghe thử một câu

Cần cài thêm (không có trong requirements-prod.txt): edge-tts, playwright (rồi `python -m playwright install chromium`),
imageio-ffmpeg. Xem docs/course.md#video.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from wyckoff.course import CourseStore, Lesson  # noqa: E402
from wyckoff.course_video import (DEFAULT_LEXICON_PATH, DEFAULT_VOICE, HEIGHT, WIDTH, AzureSpeaker, EdgeSpeaker, Lexicon, Speaker,  # noqa: E402
                                  audio_name, azure_ssml, concat_cmd, concat_list, cues, estimate_seconds,
                                  lesson_lexicon_digest, lexicon_stale, load_lexicon, load_video, make_manifest,
                                  probe_duration, segment_cmd, timeline, to_vtt, video_paths)
from wyckoff.web.store import Settings  # noqa: E402


def fmt_secs(s: float) -> str:
    m, s = divmod(int(round(s)), 60)
    return f"{m} phút {s:02d} giây"


def pick(store: CourseStore, args: argparse.Namespace) -> list[Lesson]:
    every = [x for ch in store.chapters() for x in ch.lessons]
    if args.lessons:
        known = {x.id for x in every}
        missing = [i for i in args.lessons if i not in known]
        if missing:
            raise SystemExit(f"Không có bài: {', '.join(missing)}")
        return [x for x in every if x.id in args.lessons]
    if args.chapter is not None:
        return [x for x in every if x.chapter == args.chapter]
    if args.check:
        return every
    raise SystemExit("Chọn bài: mã bài hoặc --chapter N.")


FRAME_WIDTH = 1280      # khung CSS khi chụp; ảnh ra luôn WIDTH×HEIGHT


def env(name: str) -> str:
    """Biến môi trường, không có thì đọc .env ở gốc repo."""
    if os.environ.get(name):
        return os.environ[name].strip()
    from wyckoff.alerts import read_env_file
    return read_env_file(ROOT / ".env").get(name, "").strip()


def make_lexicon(args: argparse.Namespace) -> Lexicon:
    """Mặc định không dùng bảng phát âm (chọn ngày 16/11/2026 sau khi nghe thử, docs/course.md#phát-âm-thuật-ngữ)."""
    if args.lexicon is None:
        return Lexicon()
    try:
        return load_lexicon(args.lexicon)
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Không đọc được bảng phát âm: {exc}") from None


def make_speaker(args: argparse.Namespace, lexicon: Lexicon) -> Speaker:
    if args.tts == "azure":
        try:
            return AzureSpeaker(env("AZURE_SPEECH_KEY"), env("AZURE_SPEECH_REGION"), args.voice, args.rate, lexicon)
        except ValueError as exc:
            raise SystemExit(str(exc)) from None
    return EdgeSpeaker(args.voice, args.rate, lexicon)


def say(args: argparse.Namespace, lexicon: Lexicon) -> int:
    """Đọc một câu ra file để nghe thử cách phát âm, không dựng video."""
    text = " ".join(args.say.split())
    out = Path(args.out or "output/thu-phat-am.mp3")
    out.parent.mkdir(parents=True, exist_ok=True)
    used = lexicon.used(text)
    print(f"Thuật ngữ theo bảng: {', '.join(f'{t} -> {lexicon.terms[t]}' for t in used) if used else 'không có'}")
    if args.tts == "azure":
        print(azure_ssml(text, args.voice, args.rate, lexicon))
    else:
        print(lexicon.spoken(text))
    make_speaker(args, lexicon).synthesize(text, out)
    print(f"Đã ghi {out} ({out.stat().st_size / 1e3:.0f} kB).")
    return 0


def render_slides(web_url: str, frames: list[dict], out_dir: Path) -> list[Path]:
    """Chụp từng slide ở trang /khung-slide: khung 1280×720, tỉ lệ điểm ảnh 1,5 -> ảnh 1920×1080.
    Khung rộng hơn breakpoint `wide` (1080px) nên slide dùng bố cục màn rộng như trang bài học: sơ đồ nằm cạnh chữ."""
    from playwright.sync_api import sync_playwright

    paths = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": FRAME_WIDTH, "height": FRAME_WIDTH * HEIGHT // WIDTH},
                                device_scale_factor=WIDTH / FRAME_WIDTH,
                                color_scheme="dark")
        page.goto(f"{web_url.rstrip('/')}/khung-slide", wait_until="networkidle")
        page.wait_for_selector("body[data-frame-ready='1']", timeout=30_000)
        page.add_style_tag(content="nextjs-portal { display: none !important; }")   # nút "N" của `npm run dev`
        for f in frames:
            page.evaluate("d => window.__showSlide(d)", f)
            page.wait_for_function("k => document.body.dataset.slideReady === k", arg=f["key"], timeout=30_000)
            path = out_dir / f"slide-{f['index']:02d}.png"
            if page.evaluate("k => document.body.dataset.slideOverflow === k", f["key"]):
                print(f"  CẢNH BÁO: slide {f['index']} tràn khung, phần dưới bị cắt", file=sys.stderr)
            page.screenshot(path=str(path))
            paths.append(path)
        browser.close()
    return paths


def build(store: CourseStore, lesson: Lesson, speaker: Speaker, ffmpeg: str, web_url: str, slides_dir: str) -> float:
    info = store.lesson(lesson.id)
    slides = info["slides"]
    paths = video_paths(slides_dir, lesson.id)
    paths.work.mkdir(parents=True, exist_ok=True)

    caption = f"{store.meta['title']} · {lesson.number} {lesson.title}".strip()
    frames = [{"key": f"{lesson.id}-{i}-{time.time_ns()}", "slide": s, "caption": caption, "index": i, "total": len(slides)}
              for i, s in enumerate(slides, 1)]
    print(f"  chụp {len(frames)} slide…")
    images = render_slides(web_url, frames, paths.work)

    audio_files: list[Path | None] = []
    durations: list[float | None] = []
    for i, s in enumerate(slides, 1):
        text = " ".join(s["notes"].split())
        if not text:
            audio_files.append(None)
            durations.append(None)
            continue
        f = paths.work / audio_name(speaker, text, i)
        if not f.is_file():
            print(f"  đọc slide {i}/{len(slides)} ({len(text)} ký tự)…")
            speaker.synthesize(text, f)
        audio_files.append(f)
        durations.append(probe_duration(ffmpeg, f))

    spans = timeline(durations)
    segments = []
    for i, (img, aud, (a, b)) in enumerate(zip(images, audio_files, spans), 1):
        seg = paths.work / f"seg-{i:02d}.mp4"
        subprocess.run(segment_cmd(ffmpeg, img, aud, b - a, seg), check=True)
        segments.append(seg)
    lst = paths.work / "segments.txt"
    lst.write_text(concat_list(segments), encoding="utf-8")
    tmp = paths.mp4.with_suffix(".tmp.mp4")
    subprocess.run(concat_cmd(ffmpeg, lst, tmp), check=True)
    tmp.replace(paths.mp4)
    paths.vtt.write_text(to_vtt(cues(slides, spans, durations)), encoding="utf-8")
    doc = make_manifest(lesson.id, slides, spans, speaker.engine, speaker.voice,
                        lesson_lexicon_digest(speaker.lexicon, slides))
    paths.manifest.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return spans[-1][1]


def main() -> int:
    p = argparse.ArgumentParser(description="Dựng video bài giảng từ slide và lời giảng")
    p.add_argument("lessons", nargs="*", help="mã bài, ví dụ 1-1")
    p.add_argument("--chapter", type=int, help="số chương")
    p.add_argument("--dry-run", action="store_true", help="chỉ in thời lượng ước tính, không gọi dịch vụ đọc")
    p.add_argument("--check", action="store_true", help="liệt kê video đang có và còn khớp slide hay không")
    p.add_argument("--force", action="store_true", help="dựng lại cả bài đã có video khớp slide")
    p.add_argument("--tts", choices=["edge", "azure"], default="azure",
                   help="dịch vụ đọc: azure (mặc định, AZURE_SPEECH_KEY và AZURE_SPEECH_REGION trong .env) hoặc edge (nghe thử, không cần khóa)")
    p.add_argument("--voice", default=DEFAULT_VOICE, help="giọng đọc, mặc định vi-VN-NamMinhNeural, giọng nữ vi-VN-HoaiMyNeural")
    p.add_argument("--rate", default="+0%", help="tốc độ đọc của edge-tts, ví dụ -5%%")
    p.add_argument("--web-url", default="http://localhost:3000", help="địa chỉ giao diện web đang chạy")
    p.add_argument("--keep-work", action="store_true", help="giữ ảnh và âm thanh tạm trong video/.work")
    p.add_argument("--lexicon", nargs="?", const=str(DEFAULT_LEXICON_PATH), metavar="FILE",
                   help="đọc thuật ngữ tiếng Anh theo bảng phát âm (mặc định không dùng; không ghi FILE thì "
                        "dùng config/pronunciation.yaml)")
    p.add_argument("--say", help="chỉ đọc câu này ra file để nghe thử phát âm, không dựng video")
    p.add_argument("--out", help="file mp3 cho --say, mặc định output/thu-phat-am.mp3")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    lexicon = make_lexicon(args)
    if args.say:
        return say(args, lexicon)

    settings = Settings(no_llm=True)
    store = CourseStore(settings.course_dir, settings.course_slides_dir)
    if not store.chapters():
        raise SystemExit(f"Không thấy tài liệu chapter-NN-*.md trong {settings.course_dir}.")
    picked = pick(store, args)

    if args.check:
        found = 0
        for x in picked:
            p_ = video_paths(settings.course_slides_dir, x.id)
            if not p_.manifest.is_file():
                continue
            found += 1
            slides = store.lesson(x.id)["slides"]
            v = load_video(settings.course_slides_dir, x.id, slides)
            if not v:
                print(f"{x.id}: LỖI THỜI hoặc thiếu file, cần dựng lại")
            elif lexicon_stale(settings.course_slides_dir, x.id, slides, lexicon):
                print(f"{x.id}: khớp slide, {fmt_secs(v['duration'])}, PHÁT ÂM CŨ (bảng phát âm đã đổi), nên dựng lại")
            else:
                print(f"{x.id}: khớp slide, {fmt_secs(v['duration'])}")
        print(f"{found} video.")
        return 0

    todo, total = [], 0.0
    for x in picked:
        info = store.lesson(x.id)
        if info["source"] != "llm":
            print(f"{x.id}: bỏ qua, slide theo mẫu chưa có lời giảng")
            continue
        if (not args.force and load_video(settings.course_slides_dir, x.id, info["slides"])
                and not lexicon_stale(settings.course_slides_dir, x.id, info["slides"], lexicon)):
            print(f"{x.id}: đã có video khớp slide và bảng phát âm (--force để dựng lại)")
            continue
        est = estimate_seconds(info["slides"])
        total += est
        todo.append(x)
        print(f"{x.id}: {len(info['slides'])} slide, {sum(len(s['notes']) for s in info['slides'])} ký tự lời giảng, "
              f"ước tính {fmt_secs(est)}")
    print(f"{len(todo)} bài sẽ dựng, tổng ước tính {fmt_secs(total)}.")
    if args.dry_run or not todo:
        return 0

    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    speaker = make_speaker(args, lexicon)
    failed = 0
    for i, x in enumerate(todo, 1):
        print(f"[{i}/{len(todo)}] {x.id}: {x.number} {x.title}")
        try:
            secs = build(store, x, speaker, ffmpeg, args.web_url, settings.course_slides_dir)
        except Exception as exc:     # một bài lỗi (mạng, web chưa chạy) không chặn các bài sau
            failed += 1
            print(f"  LỖI: {exc}", file=sys.stderr)
            continue
        out = video_paths(settings.course_slides_dir, x.id)
        print(f"  xong: {out.mp4} ({fmt_secs(secs)}, {out.mp4.stat().st_size / 1e6:.1f} MB)")
        if not args.keep_work:
            shutil.rmtree(out.work, ignore_errors=True)
    print(f"Xong: {len(todo) - failed} bài, {failed} bài lỗi.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
